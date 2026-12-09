import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FIRESTORE_COLLECTIONS, UserRole } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  MarketplaceNotificationType,
  SupplierVerificationLevel,
  SupplierVerificationStatus,
  WholesaleOfferStatus,
  WholesaleOfferType,
  WholesaleOrderStatus,
  WholesaleProductStatus,
} from '../wholesalers.enums';
import {
  PriceTier,
  SupplierVerificationDocument,
  WholesaleOffer,
  WholesaleOrder,
  WholesaleProduct,
  WholesaleQuotation,
  WholesaleRfq,
  WholesalerProfile,
} from '../wholesalers.types';
import { validatePricingTiers } from '../utils/wholesale-pricing.util';
import { MarketplaceConfigService } from './marketplace-config.service';
import { MarketplaceNotificationsService } from './marketplace-notifications.service';

@Injectable()
export class SupplierManagementService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly configService: MarketplaceConfigService,
    private readonly notifications: MarketplaceNotificationsService,
    private readonly cache?: CacheService,
  ) {}

  async assertSupplierOwner(
    user: AuthenticatedUser,
    wholesalerId: string,
  ): Promise<WholesalerProfile> {
    const profile =
      (await this.firestore.getById<WholesalerProfile>(
        FIRESTORE_COLLECTIONS.WHOLESALERS,
        wholesalerId,
      )) ||
      (await this.firestore.findOne<WholesalerProfile>(
        FIRESTORE_COLLECTIONS.WHOLESALERS,
        'legacyId',
        wholesalerId,
      ));
    if (!profile) throw new NotFoundException('Supplier profile not found');
    if (user.role !== UserRole.SUPER_ADMIN && profile.userId !== user.id) {
      throw new ForbiddenException('You can only manage your own supplier workspace');
    }
    return profile;
  }

  private async invalidateDiscoveryCache() {
    if (this.cache) {
      await this.cache.delByPrefix('marketplace:home');
    }
  }

  async getSupplierWorkspaceProfile(user: AuthenticatedUser, wholesalerId: string) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const products = await this.firestore.query<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      { filters: [{ field: 'wholesalerId', op: '==', value: profile.id }], limit: 300 },
    );
    return { ...profile, products };
  }

  async updateSupplierProfile(
    user: AuthenticatedUser,
    wholesalerId: string,
    updates: Partial<WholesalerProfile>,
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    // Strip protected admin-only fields
    const safeUpdates: Record<string, unknown> = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.userId;
    delete safeUpdates.verificationStatus;
    delete safeUpdates.verificationLevel;
    delete safeUpdates.featured;
    delete safeUpdates.commissionRateOverride;
    delete safeUpdates.status;

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALERS, profile.id, safeUpdates);
    await this.invalidateDiscoveryCache();
    return this.getSupplierWorkspaceProfile(user, profile.id);
  }

  async submitVerification(
    user: AuthenticatedUser,
    wholesalerId: string,
    payload: {
      crNumber?: string;
      taxNumber?: string;
      businessType?: string;
      contactPerson?: string;
      governorate?: string;
      city?: string;
      address?: string;
      documents: SupplierVerificationDocument[];
      notes?: string;
    },
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    if (!Array.isArray(payload.documents) || payload.documents.length === 0) {
      throw new BadRequestException('At least one verification document is required');
    }

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALERS, profile.id, {
      crNumber: payload.crNumber ?? profile.crNumber ?? null,
      taxNumber: payload.taxNumber ?? profile.taxNumber ?? null,
      businessType: payload.businessType ?? profile.businessType,
      contactPerson: payload.contactPerson ?? profile.contactPerson ?? null,
      governorate: payload.governorate ?? profile.governorate ?? null,
      city: payload.city ?? profile.city ?? null,
      address: payload.address ?? profile.address ?? null,
      verificationDocuments: payload.documents,
      verificationNotes: payload.notes || null,
      verificationStatus: SupplierVerificationStatus.SUBMITTED,
      verificationSubmittedAt: now,
      rejectionReason: null,
    });

    await this.notifications.notify({
      recipientUserId: profile.userId,
      recipientRole: 'SUPPLIER',
      type: MarketplaceNotificationType.SUPPLIER_VERIFICATION_SUBMITTED,
      title: 'Verification Application Submitted',
      titleAr: 'تم إرسال طلب توثيق الحساب',
      body: 'Your supplier verification documents have been submitted and are queued for admin review.',
      bodyAr: 'تم استلام مستندات توثيق حسابك وهي الآن قيد المراجعة من إدارة سوق الجملة.',
      href: '/wholesaler?tab=verification',
      entityId: profile.id,
    });

    return this.firestore.getById<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, profile.id);
  }

  async upsertCatalogProduct(
    user: AuthenticatedUser,
    wholesalerId: string,
    data: Partial<WholesaleProduct> & { sku: string; name: string; category: string; basePrice: number; moq: number; stock: number },
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const config = await this.configService.getConfig();

    if (
      config.requireSupplierVerificationToPublish &&
      profile.verificationStatus !== SupplierVerificationStatus.APPROVED &&
      data.status === WholesaleProductStatus.PUBLISHED
    ) {
      throw new ForbiddenException(
        'Supplier account must be verified before publishing products to the marketplace',
      );
    }

    const tiers = (data.tiers || []) as PriceTier[];
    validatePricingTiers(tiers);

    if (Array.isArray(data.variants)) {
      for (const v of data.variants) {
        if (Array.isArray(v.tiers) && v.tiers.length > 0) {
          validatePricingTiers(v.tiers);
        }
      }
    }

    const cleanSku = String(data.sku).trim();
    const prodId =
      data.id || `${profile.id}_${cleanSku.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    let resolvedStatus = data.status || WholesaleProductStatus.PUBLISHED;
    if (
      config.requireProductModeration &&
      resolvedStatus === WholesaleProductStatus.PUBLISHED &&
      user.role !== UserRole.SUPER_ADMIN
    ) {
      resolvedStatus = WholesaleProductStatus.PENDING_REVIEW;
    }

    const record: WholesaleProduct = {
      id: prodId,
      wholesalerId: profile.id,
      sku: cleanSku,
      barcode: data.barcode || null,
      name: String(data.name).trim(),
      nameAr: (data.nameAr || data.name).trim(),
      shortDescription: data.shortDescription || null,
      shortDescriptionAr: data.shortDescriptionAr || null,
      description: data.description || null,
      descriptionAr: data.descriptionAr || null,
      category: data.category,
      subCategory: data.subCategory || null,
      brand: data.brand || null,
      manufacturer: data.manufacturer || null,
      originCountry: data.originCountry || 'Egypt',
      condition: data.condition || 'NEW',
      imageUrl: data.imageUrl || (data.images && data.images[0]) || null,
      images: Array.isArray(data.images) ? data.images : data.imageUrl ? [data.imageUrl] : [],
      videoUrl: data.videoUrl || null,
      specifications: data.specifications || {},
      basePrice: Number(data.basePrice),
      msrp: Number(data.msrp || data.basePrice),
      moq: Math.max(1, Number(data.moq || 1)),
      maxOrderQty: data.maxOrderQty ? Number(data.maxOrderQty) : null,
      unit: data.unit || 'carton',
      customUnitLabel: data.customUnitLabel || null,
      unitsPerPack: Math.max(1, Number(data.unitsPerPack || 1)),
      stepMultiple: Math.max(1, Number(data.stepMultiple || 1)),
      taxIncluded: Boolean(data.taxIncluded),
      leadTimeDays: Math.max(0, Number(data.leadTimeDays ?? 2)),
      tiers,
      variants: Array.isArray(data.variants) ? data.variants : [],
      stock: Math.max(0, Number(data.stock || 0)),
      status: resolvedStatus,
      updatedAt: new Date().toISOString(),
    };

    const saved = await this.firestore.set<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      prodId,
      record,
      true,
    );
    await this.invalidateDiscoveryCache();
    return saved;
  }

  async bulkUpdateProducts(
    user: AuthenticatedUser,
    wholesalerId: string,
    updates: Array<{
      productId: string;
      basePrice?: number;
      stock?: number;
      moq?: number;
      status?: WholesaleProductStatus;
    }>,
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const results: Array<{ productId: string; success: boolean; error?: string }> = [];

    for (const row of updates) {
      try {
        const existing = await this.firestore.getById<WholesaleProduct>(
          FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
          row.productId,
        );
        if (!existing || existing.wholesalerId !== profile.id) {
          results.push({ productId: row.productId, success: false, error: 'Product not found' });
          continue;
        }
        const patch: Record<string, unknown> = {};
        if (typeof row.basePrice === 'number') {
          if (row.basePrice <= 0) throw new BadRequestException('basePrice must be > 0');
          patch.basePrice = row.basePrice;
        }
        if (typeof row.stock === 'number') {
          if (row.stock < 0) throw new BadRequestException('stock cannot be negative');
          patch.stock = Math.floor(row.stock);
        }
        if (typeof row.moq === 'number') {
          if (row.moq < 1) throw new BadRequestException('moq must be >= 1');
          patch.moq = Math.floor(row.moq);
        }
        if (row.status) patch.status = row.status;

        await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, existing.id, patch);
        results.push({ productId: row.productId, success: true });
      } catch (err) {
        results.push({
          productId: row.productId,
          success: false,
          error: err instanceof Error ? err.message : 'Update failed',
        });
      }
    }

    await this.invalidateDiscoveryCache();
    return {
      total: updates.length,
      succeeded: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      results,
    };
  }

  async listOffers(user: AuthenticatedUser, wholesalerId: string) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const offers = await this.firestore.query<WholesaleOffer>(
      FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
      { filters: [{ field: 'wholesalerId', op: '==', value: profile.id }], limit: 150 },
    );
    return offers.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async createOffer(
    user: AuthenticatedUser,
    wholesalerId: string,
    dto: {
      title: string;
      titleAr?: string;
      type: WholesaleOfferType;
      productId: string;
      variantId?: string;
      availableQty?: number;
      moq: number;
      maxOrderQty?: number;
      promoPrice?: number;
      tiers?: PriceTier[];
      targetStoreIds?: string[];
      startsAt: string;
      endsAt: string;
      status?: WholesaleOfferStatus;
      deliveryConditions?: string;
      packagingNotes?: string;
      terms?: string;
    },
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const product = await this.firestore.getById<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      dto.productId,
    );
    if (!product || product.wholesalerId !== profile.id) {
      throw new NotFoundException('Product not found in your wholesale catalog');
    }
    if (Date.parse(dto.endsAt) <= Date.parse(dto.startsAt)) {
      throw new BadRequestException('Offer end date must be after start date');
    }
    if (Array.isArray(dto.tiers) && dto.tiers.length > 0) {
      validatePricingTiers(dto.tiers);
    }

    const created = (await this.firestore.create<Omit<WholesaleOffer, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
      {
        wholesalerId: profile.id,
        title: dto.title.trim(),
        titleAr: (dto.titleAr || dto.title).trim(),
        type: dto.type,
        productId: product.id,
        variantId: dto.variantId || null,
        productName: product.name,
        sku: product.sku,
        imageUrl: product.imageUrl || null,
        availableQty: dto.availableQty ?? null,
        moq: Math.max(1, Number(dto.moq || product.moq || 1)),
        maxOrderQty: dto.maxOrderQty ?? null,
        promoPrice: dto.promoPrice ?? null,
        tiers: dto.tiers || [],
        targetStoreIds: dto.targetStoreIds || [],
        startsAt: dto.startsAt,
        endsAt: dto.endsAt,
        status: dto.status || WholesaleOfferStatus.ACTIVE,
        featured: false,
        deliveryConditions: dto.deliveryConditions || null,
        packagingNotes: dto.packagingNotes || null,
        terms: dto.terms || null,
      },
    )) as WholesaleOffer;
    await this.invalidateDiscoveryCache();
    return created;
  }

  async updateOfferStatus(
    user: AuthenticatedUser,
    wholesalerId: string,
    offerId: string,
    status: WholesaleOfferStatus,
  ) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const existing = await this.firestore.getById<WholesaleOffer>(
      FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
      offerId,
    );
    if (!existing || existing.wholesalerId !== profile.id) {
      throw new NotFoundException('Wholesale offer not found');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS, existing.id, { status });
    await this.invalidateDiscoveryCache();
    return { ...existing, status };
  }

  async getSupplierAnalytics(user: AuthenticatedUser, wholesalerId: string) {
    const profile = await this.assertSupplierOwner(user, wholesalerId);
    const [products, orders, quotations, openRfqs] = await Promise.all([
      this.firestore.query<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
        filters: [{ field: 'wholesalerId', op: '==', value: profile.id }],
        limit: 500,
      }),
      this.firestore.query<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, {
        filters: [{ field: 'wholesalerId', op: '==', value: profile.id }],
        limit: 500,
      }),
      this.firestore.query<WholesaleQuotation>(FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS, {
        filters: [{ field: 'wholesalerId', op: '==', value: profile.id }],
        limit: 300,
      }),
      this.firestore.query<WholesaleRfq>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, {
        limit: 200,
      }),
    ]);

    const nonCancelledOrders = orders.filter(
      (o) =>
        o.status !== WholesaleOrderStatus.CANCELLED && o.status !== WholesaleOrderStatus.REFUNDED,
    );
    const totalGrossSales = nonCancelledOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const totalSupplierPayable = nonCancelledOrders.reduce(
      (s, o) => s + Number(o.supplierPayableAmount || 0),
      0,
    );
    const completedOrders = orders.filter(
      (o) =>
        o.status === WholesaleOrderStatus.DELIVERED || o.status === WholesaleOrderStatus.COMPLETED,
    );
    const pendingOrders = orders.filter(
      (o) =>
        o.status === WholesaleOrderStatus.PENDING_CONFIRMATION ||
        o.status === WholesaleOrderStatus.CONFIRMED ||
        o.status === WholesaleOrderStatus.PROCESSING ||
        o.status === WholesaleOrderStatus.PREPARING,
    );
    const cancelledOrders = orders.filter(
      (o) => o.status === WholesaleOrderStatus.CANCELLED || o.status === WholesaleOrderStatus.REFUNDED,
    );

    const uniqueBuyerIds = new Set(orders.map((o) => o.buyerStoreId));
    const lowStockProducts = products.filter((p) => Number(p.stock || 0) <= Math.max(10, Number(p.moq || 1) * 2));
    const activeProducts = products.filter(
      (p) => p.status === WholesaleProductStatus.PUBLISHED || p.status === 'active',
    );

    const acceptedQuotations = quotations.filter(
      (q) => q.status === 'ACCEPTED' || q.status === 'CONVERTED',
    );
    const eligibleOpenRfqs = openRfqs.filter(
      (r) =>
        (r.status === 'PUBLISHED' || r.status === 'RECEIVING_QUOTATIONS') &&
        (r.visibility === 'PUBLIC' || (r.invitedSupplierIds || []).includes(profile.id)),
    );

    // Best-selling SKUs from real order lines
    const skuTotals = new Map<string, { sku: string; name: string; qty: number; revenue: number }>();
    for (const o of nonCancelledOrders) {
      for (const item of o.items || []) {
        const prev = skuTotals.get(item.sku) || {
          sku: item.sku,
          name: item.name,
          qty: 0,
          revenue: 0,
        };
        prev.qty += Number(item.quantity || 0);
        prev.revenue += Number(item.lineSubtotal || 0);
        skuTotals.set(item.sku, prev);
      }
    }
    const topProducts = Array.from(skuTotals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Geographic demand by governorate
    const govDemand = new Map<string, { governorate: string; orders: number; revenue: number }>();
    for (const o of nonCancelledOrders) {
      const gov = o.deliveryAddress?.governorate || 'Unknown';
      const prev = govDemand.get(gov) || { governorate: gov, orders: 0, revenue: 0 };
      prev.orders += 1;
      prev.revenue += Number(o.totalAmount || 0);
      govDemand.set(gov, prev);
    }

    return {
      kpis: {
        totalWholesaleSales: Math.round(totalGrossSales * 100) / 100,
        supplierNetPayable: Math.round(totalSupplierPayable * 100) / 100,
        totalOrders: orders.length,
        pendingOrders: pendingOrders.length,
        completedOrders: completedOrders.length,
        cancelledOrders: cancelledOrders.length,
        averageOrderValue:
          nonCancelledOrders.length > 0
            ? Math.round((totalGrossSales / nonCancelledOrders.length) * 100) / 100
            : 0,
        activeProducts: activeProducts.length,
        totalProducts: products.length,
        lowStockProducts: lowStockProducts.length,
        openRfqsCount: eligibleOpenRfqs.length,
        quotationsSubmitted: quotations.length,
        quotationAcceptanceRate:
          quotations.length > 0
            ? Math.round((acceptedQuotations.length / quotations.length) * 100)
            : null,
        uniqueBuyers: uniqueBuyerIds.size,
        fulfillmentRate:
          completedOrders.length + cancelledOrders.length > 0
            ? Math.round(
                (completedOrders.length / (completedOrders.length + cancelledOrders.length)) * 100,
              )
            : null,
      },
      topProducts,
      geographicDemand: Array.from(govDemand.values()).sort((a, b) => b.revenue - a.revenue),
      verificationStatus: profile.verificationStatus || SupplierVerificationStatus.NOT_SUBMITTED,
      verificationLevel: profile.verificationLevel || SupplierVerificationLevel.REGISTERED,
    };
  }
}
