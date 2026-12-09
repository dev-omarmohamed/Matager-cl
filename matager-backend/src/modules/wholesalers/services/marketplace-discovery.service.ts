import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { normalizeSearchText } from '../../storefront/utils/arabic-search.util';
import {
  SupplierBusinessType,
  SupplierVerificationLevel,
  SupplierVerificationStatus,
  WholesaleOfferStatus,
  WholesaleOrderStatus,
  WholesaleProductStatus,
} from '../wholesalers.enums';
import {
  SupplierTrustMetrics,
  WholesaleOffer,
  WholesaleOrder,
  WholesaleProduct,
  WholesaleReview,
  WholesalerProfile,
} from '../wholesalers.types';
import { isOfferActiveForBuyer } from '../utils/wholesale-pricing.util';
import { MarketplaceConfigService } from './marketplace-config.service';

export interface MarketplaceProductQuery {
  q?: string;
  category?: string;
  subCategory?: string;
  wholesalerId?: string;
  verifiedOnly?: boolean;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  maxMoq?: number;
  inStockOnly?: boolean;
  hasTiers?: boolean;
  hasActiveOffer?: boolean;
  originCountry?: string;
  governorate?: string;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'moq_asc' | 'newest' | 'popular';
  page?: number;
  limit?: number;
}

export interface MarketplaceSupplierQuery {
  q?: string;
  businessType?: SupplierBusinessType;
  verifiedOnly?: boolean;
  category?: string;
  governorate?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class MarketplaceDiscoveryService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly configService: MarketplaceConfigService,
    private readonly cache?: CacheService,
  ) {}

  private isSupplierPublic(supplier: WholesalerProfile): boolean {
    return supplier.status === 'active' && supplier.verificationStatus !== SupplierVerificationStatus.SUSPENDED;
  }

  private isSupplierVerified(supplier: WholesalerProfile): boolean {
    return supplier.verificationStatus === SupplierVerificationStatus.APPROVED;
  }

  private isProductPublic(product: WholesaleProduct, supplier?: WholesalerProfile): boolean {
    if (!supplier || !this.isSupplierPublic(supplier)) return false;
    return product.status === WholesaleProductStatus.PUBLISHED || product.status === 'active';
  }

  private matchesGovernorate(supplier: WholesalerProfile, gov?: string): boolean {
    if (!gov) return true;
    const normGov = normalizeSearchText(gov);
    if (!normGov) return true;
    if (supplier.governorate && normalizeSearchText(supplier.governorate).includes(normGov)) {
      return true;
    }
    if (supplier.city && normalizeSearchText(supplier.city).includes(normGov)) {
      return true;
    }
    if (Array.isArray(supplier.serviceAreas)) {
      if (supplier.serviceAreas.some((area) => normalizeSearchText(area).includes(normGov))) {
        return true;
      }
    }
    if (Array.isArray(supplier.deliveryZones)) {
      return supplier.deliveryZones.some((z) =>
        (z.governorates || []).some((g) => normalizeSearchText(g).includes(normGov)),
      );
    }
    return false;
  }

  async computeSupplierTrustMetrics(wholesalerId: string): Promise<SupplierTrustMetrics> {
    const [orders, reviews] = await Promise.all([
      this.firestore.query<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, {
        filters: [{ field: 'wholesalerId', op: '==', value: wholesalerId }],
        limit: 500,
      }),
      this.firestore.query<WholesaleReview>(FIRESTORE_COLLECTIONS.WHOLESALE_REVIEWS, {
        filters: [
          { field: 'wholesalerId', op: '==', value: wholesalerId },
          { field: 'status', op: '==', value: 'APPROVED' },
        ],
        limit: 500,
      }),
    ]);

    const totalOrders = orders.length;
    const completedOrders = orders.filter(
      (o) =>
        o.status === WholesaleOrderStatus.DELIVERED || o.status === WholesaleOrderStatus.COMPLETED,
    ).length;
    const cancelledOrders = orders.filter(
      (o) => o.status === WholesaleOrderStatus.CANCELLED || o.status === WholesaleOrderStatus.REFUNDED,
    ).length;
    const closedDenominator = completedOrders + cancelledOrders;

    const reviewCount = reviews.length;
    const ratingAverage =
      reviewCount > 0
        ? Math.round(
            (reviews.reduce((sum, r) => sum + Number(r.overallRating || 0), 0) / reviewCount) * 10,
          ) / 10
        : null;

    return {
      completedOrders,
      totalOrders,
      fulfillmentRate:
        closedDenominator > 0 ? Math.round((completedOrders / closedDenominator) * 100) : null,
      responseRate: null,
      avgResponseHours: null,
      ratingAverage,
      reviewCount,
    };
  }

  private sanitizePublicSupplier(
    supplier: WholesalerProfile,
    productCount?: number,
    metrics?: SupplierTrustMetrics,
  ) {
    return {
      id: supplier.id,
      name: supplier.name,
      nameAr: supplier.nameAr || supplier.name,
      slug: supplier.slug || supplier.id,
      logoUrl: supplier.logoUrl || null,
      coverUrl: supplier.coverUrl || null,
      description: supplier.description || '',
      descriptionAr: supplier.descriptionAr || supplier.description || '',
      businessType: supplier.businessType || SupplierBusinessType.WHOLESALER,
      governorate: supplier.governorate || supplier.city || '',
      city: supplier.city || '',
      country: supplier.country || 'Egypt',
      serviceAreas: supplier.serviceAreas || [],
      categories: supplier.categories || [],
      yearsInBusiness: supplier.yearsInBusiness || null,
      minOrderValue: Number(supplier.minOrderValue || 0),
      paymentTerms: supplier.paymentTerms || 'Cash on Delivery / Bank Transfer',
      returnPolicy: supplier.returnPolicy || null,
      returnPolicyAr: supplier.returnPolicyAr || null,
      deliveryPolicy: supplier.deliveryPolicy || null,
      deliveryPolicyAr: supplier.deliveryPolicyAr || null,
      pickupAvailable: Boolean(supplier.pickupAvailable),
      deliveryModels: supplier.deliveryModels || [],
      deliveryZones: supplier.deliveryZones || [],
      acceptedPaymentMethods: supplier.acceptedPaymentMethods || [],
      currency: supplier.currency || 'EGP',
      featured: Boolean(supplier.featured),
      verificationStatus: supplier.verificationStatus || SupplierVerificationStatus.NOT_SUBMITTED,
      verificationLevel: supplier.verificationLevel || SupplierVerificationLevel.REGISTERED,
      verified: this.isSupplierVerified(supplier),
      productCount: productCount ?? 0,
      trustMetrics: metrics || supplier.trustMetrics || null,
      createdAt: supplier.createdAt || null,
    };
  }

  async getHomepage() {
    const cacheKey = 'marketplace:home:v1';
    if (this.cache) {
      const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
      if (cached) return cached;
    }

    const [config, allSuppliers, allProducts, allOffers] = await Promise.all([
      this.configService.getConfig(),
      this.firestore.query<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, {
        filters: [{ field: 'status', op: '==', value: 'active' }],
        limit: 150,
      }),
      this.firestore.query<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
        limit: 400,
      }),
      this.firestore.query<WholesaleOffer>(FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS, {
        filters: [{ field: 'status', op: '==', value: WholesaleOfferStatus.ACTIVE }],
        limit: 100,
      }),
    ]);

    const supplierMap = new Map<string, WholesalerProfile>();
    const productCounts = new Map<string, number>();

    for (const s of allSuppliers) {
      if (this.isSupplierPublic(s)) {
        supplierMap.set(s.id, s);
      }
    }

    const publicProducts = allProducts.filter((p) => {
      const sup = supplierMap.get(p.wholesalerId);
      const ok = this.isProductPublic(p, sup);
      if (ok) {
        productCounts.set(p.wholesalerId, (productCounts.get(p.wholesalerId) || 0) + 1);
      }
      return ok;
    });

    const nowMs = Date.now();
    const activeOffers = allOffers.filter(
      (o) => supplierMap.has(o.wholesalerId) && isOfferActiveForBuyer(o, undefined, nowMs),
    );
    const offerByProductId = new Map<string, WholesaleOffer>();
    for (const o of activeOffers) {
      if (!offerByProductId.has(o.productId)) offerByProductId.set(o.productId, o);
    }

    const enrichProduct = (p: WholesaleProduct) => {
      const sup = supplierMap.get(p.wholesalerId)!;
      const offer = offerByProductId.get(p.id) || null;
      return {
        ...p,
        supplier: {
          id: sup.id,
          name: sup.name,
          nameAr: sup.nameAr || sup.name,
          city: sup.city || sup.governorate || '',
          verified: this.isSupplierVerified(sup),
          verificationLevel: sup.verificationLevel || SupplierVerificationLevel.REGISTERED,
          businessType: sup.businessType || SupplierBusinessType.WHOLESALER,
        },
        activeOffer: offer
          ? {
              id: offer.id,
              title: offer.title,
              titleAr: offer.titleAr || offer.title,
              promoPrice: offer.promoPrice || null,
              endsAt: offer.endsAt,
              type: offer.type,
            }
          : null,
      };
    };

    const publicSuppliers = Array.from(supplierMap.values());
    const featuredSuppliers = publicSuppliers
      .sort((a, b) => {
        const scoreA = (a.featured ? 4 : 0) + (this.isSupplierVerified(a) ? 2 : 0);
        const scoreB = (b.featured ? 4 : 0) + (this.isSupplierVerified(b) ? 2 : 0);
        return scoreB - scoreA;
      })
      .slice(0, 8)
      .map((s) => this.sanitizePublicSupplier(s, productCounts.get(s.id) || 0));

    const popularOffers = [...publicProducts]
      .sort((a, b) => {
        const aScore =
          (offerByProductId.has(a.id) ? 10 : 0) +
          ((a.tiers || []).length > 0 ? 5 : 0) +
          Number(a.orderCount || 0);
        const bScore =
          (offerByProductId.has(b.id) ? 10 : 0) +
          ((b.tiers || []).length > 0 ? 5 : 0) +
          Number(b.orderCount || 0);
        return bScore - aScore;
      })
      .slice(0, 12)
      .map(enrichProduct);

    const newArrivals = [...publicProducts]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 12)
      .map(enrichProduct);

    const payload = {
      banners: (config.banners || []).filter((b) => b.active),
      categories: (config.categories || [])
        .filter((c) => c.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      featuredSuppliers,
      popularOffers,
      newArrivals,
      activeCampaignOffers: activeOffers.slice(0, 8),
      stats: {
        totalSuppliers: publicSuppliers.length,
        verifiedSuppliers: publicSuppliers.filter((s) => this.isSupplierVerified(s)).length,
        totalProducts: publicProducts.length,
        activeOffers: activeOffers.length,
      },
      governorates: this.configService.getGovernorates(),
    };

    if (this.cache) {
      await this.cache.set(cacheKey, payload, 60);
    }
    return payload;
  }

  async searchProducts(query: MarketplaceProductQuery) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(60, Math.max(1, Number(query.limit || 24)));

    const [allSuppliers, allProducts, allOffers] = await Promise.all([
      this.firestore.query<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, {
        filters: [{ field: 'status', op: '==', value: 'active' }],
        limit: 200,
      }),
      this.firestore.query<WholesaleProduct>(
        FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
        query.wholesalerId
          ? { filters: [{ field: 'wholesalerId', op: '==', value: query.wholesalerId }], limit: 500 }
          : { limit: 600 },
      ),
      this.firestore.query<WholesaleOffer>(FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS, {
        filters: [{ field: 'status', op: '==', value: WholesaleOfferStatus.ACTIVE }],
        limit: 200,
      }),
    ]);

    const supplierMap = new Map<string, WholesalerProfile>();
    for (const s of allSuppliers) {
      if (this.isSupplierPublic(s)) supplierMap.set(s.id, s);
    }

    const nowMs = Date.now();
    const offerByProduct = new Map<string, WholesaleOffer>();
    for (const o of allOffers) {
      if (isOfferActiveForBuyer(o, undefined, nowMs) && !offerByProduct.has(o.productId)) {
        offerByProduct.set(o.productId, o);
      }
    }

    const normQ = query.q ? normalizeSearchText(query.q) : '';
    const normCat = query.category ? normalizeSearchText(query.category) : '';
    const normSubCat = query.subCategory ? normalizeSearchText(query.subCategory) : '';
    const normBrand = query.brand ? normalizeSearchText(query.brand) : '';
    const normOrigin = query.originCountry ? normalizeSearchText(query.originCountry) : '';

    const scored: Array<{ item: Record<string, unknown>; score: number; product: WholesaleProduct }> = [];

    for (const product of allProducts) {
      const supplier = supplierMap.get(product.wholesalerId);
      if (!this.isProductPublic(product, supplier) || !supplier) continue;

      if (query.verifiedOnly && !this.isSupplierVerified(supplier)) continue;
      if (query.inStockOnly && Number(product.stock || 0) <= 0) continue;
      if (query.hasTiers && (!Array.isArray(product.tiers) || product.tiers.length === 0)) continue;

      const activeOffer = offerByProduct.get(product.id) || null;
      if (query.hasActiveOffer && !activeOffer) continue;

      if (normCat) {
        const pCat = normalizeSearchText(product.category || '');
        if (!pCat.includes(normCat) && normCat !== pCat) continue;
      }
      if (normSubCat) {
        const pSub = normalizeSearchText(product.subCategory || '');
        if (!pSub.includes(normSubCat)) continue;
      }
      if (normBrand) {
        const pBrand = normalizeSearchText(product.brand || '');
        if (!pBrand.includes(normBrand)) continue;
      }
      if (normOrigin) {
        const pOrigin = normalizeSearchText(product.originCountry || '');
        if (!pOrigin.includes(normOrigin)) continue;
      }
      if (query.governorate && !this.matchesGovernorate(supplier, query.governorate)) continue;

      const effectiveMinPrice = activeOffer?.promoPrice
        ? Math.min(product.basePrice, activeOffer.promoPrice)
        : product.basePrice;
      if (typeof query.minPrice === 'number' && effectiveMinPrice < query.minPrice) continue;
      if (typeof query.maxPrice === 'number' && effectiveMinPrice > query.maxPrice) continue;
      if (typeof query.maxMoq === 'number' && Number(product.moq || 1) > query.maxMoq) continue;

      let relevance = 0;
      if (normQ) {
        const haystackName = normalizeSearchText(`${product.name} ${product.nameAr || ''}`);
        const haystackSku = normalizeSearchText(`${product.sku} ${product.barcode || ''}`);
        const haystackBrand = normalizeSearchText(`${product.brand || ''} ${product.manufacturer || ''}`);
        const haystackSupplier = normalizeSearchText(`${supplier.name} ${supplier.nameAr || ''}`);
        const haystackDesc = normalizeSearchText(
          `${product.shortDescription || ''} ${product.description || ''} ${product.category || ''}`,
        );

        if (haystackSku.includes(normQ)) relevance += 100;
        if (haystackName.startsWith(normQ)) relevance += 80;
        else if (haystackName.includes(normQ)) relevance += 60;
        if (haystackBrand.includes(normQ)) relevance += 40;
        if (haystackSupplier.includes(normQ)) relevance += 30;
        if (haystackDesc.includes(normQ)) relevance += 15;

        if (relevance === 0) continue;
      } else {
        relevance = (this.isSupplierVerified(supplier) ? 10 : 0) + (activeOffer ? 5 : 0);
      }

      scored.push({
        score: relevance,
        product,
        item: {
          ...product,
          supplier: {
            id: supplier.id,
            name: supplier.name,
            nameAr: supplier.nameAr || supplier.name,
            city: supplier.city || supplier.governorate || '',
            verified: this.isSupplierVerified(supplier),
            verificationLevel: supplier.verificationLevel || SupplierVerificationLevel.REGISTERED,
            businessType: supplier.businessType || SupplierBusinessType.WHOLESALER,
          },
          activeOffer: activeOffer
            ? {
                id: activeOffer.id,
                title: activeOffer.title,
                titleAr: activeOffer.titleAr || activeOffer.title,
                promoPrice: activeOffer.promoPrice || null,
                moq: activeOffer.moq,
                endsAt: activeOffer.endsAt,
                type: activeOffer.type,
              }
            : null,
        },
      });
    }

    const sort = query.sort || 'relevance';
    scored.sort((a, b) => {
      switch (sort) {
        case 'price_asc':
          return Number(a.product.basePrice) - Number(b.product.basePrice);
        case 'price_desc':
          return Number(b.product.basePrice) - Number(a.product.basePrice);
        case 'moq_asc':
          return Number(a.product.moq || 1) - Number(b.product.moq || 1);
        case 'newest':
          return String(b.product.createdAt || '').localeCompare(String(a.product.createdAt || ''));
        case 'popular':
          return Number(b.product.orderCount || 0) - Number(a.product.orderCount || 0);
        case 'relevance':
        default:
          return b.score - a.score;
      }
    });

    const total = scored.length;
    const start = (page - 1) * limit;
    const items = scored.slice(start, start + limit).map((s) => s.item);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getProductDetail(productId: string) {
    const product = await this.firestore.getById<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      productId,
    );
    if (!product) throw new NotFoundException('Wholesale product not found');

    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      product.wholesalerId,
    );
    if (!supplier || !this.isProductPublic(product, supplier)) {
      throw new NotFoundException('Wholesale product is not available');
    }

    const [offers, reviews, metrics] = await Promise.all([
      this.firestore.query<WholesaleOffer>(FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS, {
        filters: [
          { field: 'productId', op: '==', value: product.id },
          { field: 'status', op: '==', value: WholesaleOfferStatus.ACTIVE },
        ],
        limit: 10,
      }),
      this.firestore.query<WholesaleReview>(FIRESTORE_COLLECTIONS.WHOLESALE_REVIEWS, {
        filters: [
          { field: 'wholesalerId', op: '==', value: supplier.id },
          { field: 'status', op: '==', value: 'APPROVED' },
        ],
        limit: 20,
      }),
      this.computeSupplierTrustMetrics(supplier.id),
    ]);

    const activeOffers = offers.filter((o) => isOfferActiveForBuyer(o));
    const productReviews = reviews.filter((r) => !r.productId || r.productId === product.id);

    return {
      product,
      supplier: this.sanitizePublicSupplier(supplier, undefined, metrics),
      activeOffers,
      reviews: productReviews.slice(0, 10),
    };
  }

  async listSuppliers(query: MarketplaceSupplierQuery) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(60, Math.max(1, Number(query.limit || 20)));

    const [allSuppliers, allProducts] = await Promise.all([
      this.firestore.query<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, {
        filters: [{ field: 'status', op: '==', value: 'active' }],
        limit: 200,
      }),
      this.firestore.query<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
        limit: 600,
      }),
    ]);

    const productCounts = new Map<string, number>();
    for (const p of allProducts) {
      if (p.status === WholesaleProductStatus.PUBLISHED || p.status === 'active') {
        productCounts.set(p.wholesalerId, (productCounts.get(p.wholesalerId) || 0) + 1);
      }
    }

    const normQ = query.q ? normalizeSearchText(query.q) : '';
    const normCat = query.category ? normalizeSearchText(query.category) : '';

    const filtered = allSuppliers.filter((s) => {
      if (!this.isSupplierPublic(s)) return false;
      if (query.verifiedOnly && !this.isSupplierVerified(s)) return false;
      if (query.businessType && (s.businessType || SupplierBusinessType.WHOLESALER) !== query.businessType) {
        return false;
      }
      if (query.governorate && !this.matchesGovernorate(s, query.governorate)) return false;
      if (normCat) {
        const cats = (s.categories || []).map((c) => normalizeSearchText(c));
        if (!cats.some((c) => c.includes(normCat))) return false;
      }
      if (normQ) {
        const text = normalizeSearchText(
          `${s.name} ${s.nameAr || ''} ${s.description || ''} ${s.city || ''} ${s.governorate || ''} ${(s.categories || []).join(' ')}`,
        );
        if (!text.includes(normQ)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const scoreA = (a.featured ? 4 : 0) + (this.isSupplierVerified(a) ? 2 : 0);
      const scoreB = (b.featured ? 4 : 0) + (this.isSupplierVerified(b) ? 2 : 0);
      return scoreB - scoreA;
    });

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered
      .slice(start, start + limit)
      .map((s) => this.sanitizePublicSupplier(s, productCounts.get(s.id) || 0));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSupplierPublicProfile(supplierId: string) {
    const supplier =
      (await this.firestore.getById<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, supplierId)) ||
      (await this.firestore.findOne<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, 'slug', supplierId));
    if (!supplier || !this.isSupplierPublic(supplier)) {
      throw new NotFoundException('Supplier not found');
    }

    const [products, offers, reviews, metrics] = await Promise.all([
      this.firestore.query<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
        filters: [{ field: 'wholesalerId', op: '==', value: supplier.id }],
        limit: 200,
      }),
      this.firestore.query<WholesaleOffer>(FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS, {
        filters: [
          { field: 'wholesalerId', op: '==', value: supplier.id },
          { field: 'status', op: '==', value: WholesaleOfferStatus.ACTIVE },
        ],
        limit: 50,
      }),
      this.firestore.query<WholesaleReview>(FIRESTORE_COLLECTIONS.WHOLESALE_REVIEWS, {
        filters: [
          { field: 'wholesalerId', op: '==', value: supplier.id },
          { field: 'status', op: '==', value: 'APPROVED' },
        ],
        limit: 50,
      }),
      this.computeSupplierTrustMetrics(supplier.id),
    ]);

    const publishedProducts = products.filter(
      (p) => p.status === WholesaleProductStatus.PUBLISHED || p.status === 'active',
    );
    const activeOffers = offers.filter((o) => isOfferActiveForBuyer(o));

    return {
      supplier: this.sanitizePublicSupplier(supplier, publishedProducts.length, metrics),
      products: publishedProducts,
      offers: activeOffers,
      reviews: reviews.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
    };
  }
}
