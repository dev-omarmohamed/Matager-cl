import { Injectable, NotFoundException } from '@nestjs/common';
import {
  FIRESTORE_COLLECTIONS,
  OrderStatus,
} from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { AdminAuditService } from './admin-audit.service';
import {
  PaginatedResult,
  ProductDoc,
  PromotionalCampaignDoc,
  StoreDoc,
  TransactionDoc,
} from '../admin.types';
import {
  CreateCampaignDto,
  ModerateProductDto,
  RecordOrderInterventionDto,
  UpdateLeadRequestDto,
} from '../dto/admin.dto';

@Injectable()
export class AdminCommerceService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly audit: AdminAuditService,
  ) {}

  async getCatalogOverview(query: {
    storeId?: string;
    category?: string;
    status?: string;
    integrityOnly?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const [products, stores] = await Promise.all([
      this.firestore.query<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, { limit: 600 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
    ]);

    const storeMap = new Map<string, string>();
    for (const s of stores) storeMap.set(s.id, s.name);

    const active = products.filter((p) => !p.deletedAt);
    const skuCounts = new Map<string, number>();
    for (const p of active) {
      if (p.sku) {
        const key = `${p.storeId}:${p.sku.trim().toLowerCase()}`;
        skuCounts.set(key, (skuCounts.get(key) || 0) + 1);
      }
    }

    const enriched = active.map((p) => {
      const issues: string[] = [];
      if (!p.imageUrl && (!Array.isArray(p.images) || p.images.length === 0)) {
        issues.push('MISSING_IMAGE');
      }
      if (Number(p.price ?? 0) <= 0) {
        issues.push('INVALID_PRICE');
      }
      if (!p.category) {
        issues.push('MISSING_CATEGORY');
      }
      if (p.sku && (skuCounts.get(`${p.storeId}:${p.sku.trim().toLowerCase()}`) || 0) > 1) {
        issues.push('DUPLICATE_SKU');
      }
      return {
        ...p,
        storeName: storeMap.get(p.storeId) || p.storeId,
        integrityIssues: issues,
      };
    });

    let list = enriched;
    if (query.storeId) list = list.filter((p) => p.storeId === query.storeId);
    if (query.category && query.category !== 'all') {
      list = list.filter((p) => String(p.category || '').toLowerCase() === query.category!.toLowerCase());
    }
    if (query.status && query.status !== 'all') {
      list = list.filter(
        (p) => String(p.moderationStatus || 'APPROVED').toUpperCase() === query.status!.toUpperCase(),
      );
    }
    if (query.integrityOnly) {
      list = list.filter((p) => p.integrityIssues.length > 0);
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q) ||
          String(p.storeName || '').toLowerCase().includes(q),
      );
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));

    return {
      summary: {
        totalProducts: active.length,
        activeProducts: active.filter((p) => p.isActive !== false && !p.isDraft).length,
        draftProducts: active.filter((p) => Boolean(p.isDraft)).length,
        pendingModeration: active.filter((p) => p.moderationStatus === 'PENDING').length,
        rejectedOrSuspended: active.filter((p) =>
          ['REJECTED', 'SUSPENDED'].includes(String(p.moderationStatus || '')),
        ).length,
        withIntegrityIssues: enriched.filter((p) => p.integrityIssues.length > 0).length,
      },
      items: list.slice((page - 1) * limit, page * limit),
      total: list.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(list.length / limit)),
    };
  }

  async moderateProduct(
    actor: AuthenticatedUser,
    productId: string,
    dto: ModerateProductDto,
  ) {
    const product = await this.firestore.getById<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!product || product.deletedAt) throw new NotFoundException('Product not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, productId, {
      moderationStatus: dto.moderationStatus,
      moderationReason: dto.reason?.trim() || null,
      isActive: dto.moderationStatus === 'APPROVED',
    });

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_MODERATE_PRODUCT',
      entityType: 'Product',
      entityId: productId,
      targetStoreId: product.storeId,
      reason: dto.reason || null,
      details: { previousStatus: product.moderationStatus || 'APPROVED', newStatus: dto.moderationStatus },
    });

    return this.firestore.getById<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
  }

  async getInventoryMonitor(query: { storeId?: string; lowStockOnly?: boolean }) {
    const [products, movements, stores] = await Promise.all([
      this.firestore.query<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, { limit: 600 }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS, { limit: 200 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
    ]);

    const storeMap = new Map<string, string>();
    for (const s of stores) storeMap.set(s.id, s.name);

    let tracked = products.filter((p) => !p.deletedAt);
    if (query.storeId) tracked = tracked.filter((p) => p.storeId === query.storeId);

    const lowStock = tracked.filter((p) => {
      const qty = Number(p.stockQty ?? 0);
      const threshold = Number(p.lowStockThreshold ?? 5);
      return qty > 0 && qty <= threshold;
    });
    const outOfStock = tracked.filter((p) => Number(p.stockQty ?? 0) <= 0);

    const filteredItems = query.lowStockOnly
      ? [...outOfStock, ...lowStock]
      : tracked.slice(0, 100);

    return {
      summary: {
        totalTrackedProducts: tracked.length,
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        recentMovementsCount: movements.length,
      },
      items: filteredItems.slice(0, 100).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku || null,
        storeId: p.storeId,
        storeName: storeMap.get(p.storeId) || p.storeId,
        stockQty: Number(p.stockQty ?? 0),
        lowStockThreshold: Number(p.lowStockThreshold ?? 5),
      })),
      recentMovements: movements
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 50)
        .map((m) => ({
          ...m,
          storeName: storeMap.get(String(m.storeId || '')) || String(m.storeId || ''),
        })),
    };
  }

  async getPosMonitor(query: { storeId?: string }) {
    const [terminals, shifts, transactions, stores] = await Promise.all([
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.POS_TERMINALS, { limit: 500 }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.SHIFTS, { limit: 300 }),
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 500 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
    ]);

    const storeMap = new Map<string, string>();
    for (const s of stores) storeMap.set(s.id, s.name);

    const posTx = transactions.filter(
      (t) =>
        String(t.channel || '').toUpperCase() === 'POS' &&
        (!query.storeId || t.storeId === query.storeId),
    );
    const filteredTerminals = terminals.filter(
      (t) => !query.storeId || t.storeId === query.storeId,
    );
    const filteredShifts = shifts.filter(
      (s) => !query.storeId || s.storeId === query.storeId,
    );

    const activeMerchantsUsingPos = new Set(filteredTerminals.map((t) => String(t.storeId || ''))).size;
    const cashSales = posTx
      .filter((t) => String(t.paymentMethod || '').toUpperCase() === 'CASH')
      .reduce((s, t) => s + Number(t.totalAmount ?? t.amount ?? 0), 0);
    const electronicSales = posTx
      .filter((t) => String(t.paymentMethod || '').toUpperCase() !== 'CASH')
      .reduce((s, t) => s + Number(t.totalAmount ?? t.amount ?? 0), 0);

    const varianceShifts = filteredShifts.filter((s) => Math.abs(Number(s.variance || 0)) > 0.01);

    return {
      summary: {
        activeMerchantsUsingPos,
        totalTerminals: filteredTerminals.length,
        activeTerminals: filteredTerminals.filter((t) => String(t.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length,
        posTransactionsCount: posTx.length,
        cancelledOrVoidedCount: posTx.filter((t) =>
          [OrderStatus.CANCELLED, OrderStatus.VOIDED, OrderStatus.RETURNED].includes(
            String(t.status).toUpperCase() as OrderStatus,
          ),
        ).length,
        cashSales: Number(cashSales.toFixed(2)),
        electronicSales: Number(electronicSales.toFixed(2)),
        openShiftsCount: filteredShifts.filter((s) => String(s.status || '').toUpperCase() === 'OPEN').length,
        cashVarianceAlerts: varianceShifts.length,
      },
      terminals: filteredTerminals.slice(0, 100).map((t) => {
        const copy = { ...t, storeName: storeMap.get(String(t.storeId || '')) || String(t.storeId || '') };
        delete (copy as Record<string, unknown>).pinHash;
        return copy;
      }),
      recentShifts: filteredShifts
        .sort((a, b) => String(b.openedAt || b.createdAt || '').localeCompare(String(a.openedAt || a.createdAt || '')))
        .slice(0, 50)
        .map((s) => ({
          ...s,
          storeName: storeMap.get(String(s.storeId || '')) || String(s.storeId || ''),
        })),
      recentPosTransactions: posTx
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 50)
        .map((t) => ({
          ...t,
          storeName: storeMap.get(t.storeId) || t.storeId,
        })),
    };
  }

  async getStorefrontMonitor() {
    const [stores, events] = await Promise.all([
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.STOREFRONT_EVENTS, { limit: 300 }),
    ]);

    const active = stores.filter((s) => !s.deletedAt);
    const domainCounts = new Map<string, number>();
    for (const s of active) {
      if (s.customDomain) {
        const d = s.customDomain.trim().toLowerCase();
        domainCounts.set(d, (domainCounts.get(d) || 0) + 1);
      }
    }

    const storefronts = active.map((s) => ({
      id: s.id,
      name: s.name,
      subdomain: s.subdomain || null,
      customDomain: s.customDomain || null,
      customDomainVerified: Boolean(s.customDomainVerified),
      domainConflict: s.customDomain
        ? (domainCounts.get(s.customDomain.trim().toLowerCase()) || 0) > 1
        : false,
      status: s.status,
      isPublished: s.isPublished !== false,
      planCode: s.planCode || null,
      orders30d: Number(s.orders30d || 0),
      gmv30d: Number(s.gmv30d || 0),
      updatedAt: s.updatedAt || null,
    }));

    return {
      summary: {
        totalStorefronts: storefronts.length,
        publishedStorefronts: storefronts.filter((s) => s.isPublished && s.status !== 'SUSPENDED').length,
        unpublishedStorefronts: storefronts.filter((s) => !s.isPublished || s.status === 'SUSPENDED').length,
        customDomainsCount: storefronts.filter((s) => Boolean(s.customDomain)).length,
        domainConflictsCount: storefronts.filter((s) => s.domainConflict).length,
        trackedEventsCount: events.length,
      },
      storefronts,
    };
  }

  async listUnifiedOrders(query: {
    channel?: string;
    status?: string;
    storeId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Record<string, unknown>>> {
    const [retailOrders, wholesaleOrders, stores] = await Promise.all([
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 400 }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, { limit: 300 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
    ]);

    const storeMap = new Map<string, string>();
    for (const s of stores) storeMap.set(s.id, s.name);

    const unified: Array<Record<string, unknown>> = [
      ...retailOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber || o.id,
        channel: String(o.channel || 'ONLINE').toUpperCase() === 'POS' ? 'POS' : 'STOREFRONT',
        storeId: o.storeId,
        storeName: storeMap.get(o.storeId) || o.storeId,
        customerName: o.customerName || 'Walk-in / Guest',
        amount: Number(o.totalAmount ?? o.amount ?? 0),
        currency: o.currency || 'EGP',
        status: o.status,
        paymentStatus: o.paymentStatus || 'PENDING',
        shippingProvider: o.shippingProvider || null,
        shippingStatus: o.shippingStatus || null,
        trackingNumber: o.trackingNumber || null,
        createdAt: o.createdAt || null,
      })),
      ...wholesaleOrders.map((w) => ({
        id: String(w.id),
        orderNumber: String(w.orderNumber || w.id),
        channel: 'MARKETPLACE',
        storeId: String(w.buyerStoreId || ''),
        storeName: storeMap.get(String(w.buyerStoreId || '')) || String(w.buyerStoreName || w.buyerStoreId || 'B2B Buyer'),
        supplierId: String(w.wholesalerId || ''),
        customerName: String(w.buyerStoreName || 'B2B Buyer'),
        amount: Number(w.totalAmount || 0),
        currency: String(w.currency || 'EGP'),
        status: String(w.status || 'PENDING'),
        paymentStatus: String(w.paymentStatus || 'PENDING'),
        shippingProvider: w.shippingProvider || null,
        shippingStatus: w.fulfillmentStatus || null,
        trackingNumber: w.trackingNumber || null,
        createdAt: w.createdAt || null,
      })),
    ];

    let list = unified;
    if (query.channel && query.channel !== 'all') {
      list = list.filter((o) => String(o.channel).toUpperCase() === query.channel!.toUpperCase());
    }
    if (query.status && query.status !== 'all') {
      list = list.filter((o) => String(o.status).toUpperCase() === query.status!.toUpperCase());
    }
    if (query.storeId) {
      list = list.filter((o) => o.storeId === query.storeId);
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          String(o.orderNumber || '').toLowerCase().includes(q) ||
          String(o.storeName || '').toLowerCase().includes(q) ||
          String(o.customerName || '').toLowerCase().includes(q) ||
          String(o.trackingNumber || '').toLowerCase().includes(q),
      );
    }

    list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));

    return {
      items: list.slice((page - 1) * limit, page * limit),
      total: list.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(list.length / limit)),
    };
  }

  async recordOrderIntervention(
    actor: AuthenticatedUser,
    orderId: string,
    dto: RecordOrderInterventionDto,
  ) {
    const order = await this.firestore.getById<TransactionDoc>(
      FIRESTORE_COLLECTIONS.TRANSACTIONS,
      orderId,
    );
    const storeId = order?.storeId || null;

    await this.audit.recordAudit({
      actor,
      action: `ADMIN_ORDER_${dto.action}`,
      entityType: 'Order',
      entityId: orderId,
      targetStoreId: storeId,
      reason: dto.note.trim(),
    });

    if (storeId) {
      await this.firestore.create(FIRESTORE_COLLECTIONS.MERCHANT_NOTES, {
        storeId,
        authorId: actor.id,
        authorName: actor.name,
        category: 'SUPPORT',
        content: `[Order ${order?.orderNumber || orderId} — ${dto.action}] ${dto.note.trim()}`,
        isResolved: false,
      });
    }

    return { recorded: true, orderId, action: dto.action };
  }

  async getShippingOverview() {
    const transactions = await this.firestore.query<TransactionDoc>(
      FIRESTORE_COLLECTIONS.TRANSACTIONS,
      { limit: 500 },
    );
    const shipments = transactions.filter(
      (t) => String(t.channel || '').toUpperCase() !== 'POS',
    );

    const statusCounts = {
      total: shipments.length,
      pending: shipments.filter((s) => ['PENDING', 'ACCEPTED'].includes(String(s.status).toUpperCase())).length,
      inTransit: shipments.filter((s) => String(s.status).toUpperCase() === OrderStatus.SHIPPED).length,
      delivered: shipments.filter((s) => [OrderStatus.DELIVERED, OrderStatus.COMPLETED].includes(String(s.status).toUpperCase() as OrderStatus)).length,
      failedOrReturned: shipments.filter((s) => [OrderStatus.RETURNED, OrderStatus.CANCELLED].includes(String(s.status).toUpperCase() as OrderStatus)).length,
    };

    const carriers = [
      {
        code: 'BOSTA',
        name: 'Bosta Egypt',
        status: process.env.BOSTA_API_KEY ? 'CONFIGURED' : 'AWAITING_CREDENTIALS',
        shipmentsCount: shipments.filter((s) => String(s.shippingProvider || '').toUpperCase().includes('BOSTA')).length,
      },
      {
        code: 'MYLERZ',
        name: 'Mylerz Egypt',
        status: process.env.MYLERZ_API_KEY ? 'CONFIGURED' : 'AWAITING_CREDENTIALS',
        shipmentsCount: shipments.filter((s) => String(s.shippingProvider || '').toUpperCase().includes('MYLERZ')).length,
      },
      {
        code: 'SHIPBLU',
        name: 'ShipBlu Egypt',
        status: process.env.SHIPBLU_API_KEY ? 'CONFIGURED' : 'AWAITING_CREDENTIALS',
        shipmentsCount: shipments.filter((s) => String(s.shippingProvider || '').toUpperCase().includes('SHIPBLU')).length,
      },
      {
        code: 'INTERNAL_FLEET',
        name: 'Merchant Internal Fleet / Local Courier',
        status: 'ACTIVE',
        shipmentsCount: shipments.filter((s) => !s.shippingProvider || String(s.shippingProvider).toUpperCase().includes('INTERNAL')).length,
      },
    ];

    return {
      summary: statusCounts,
      carriers,
      recentShipments: shipments
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 50),
    };
  }

  async listCampaigns(): Promise<PromotionalCampaignDoc[]> {
    const items = await this.firestore.query<PromotionalCampaignDoc>(
      FIRESTORE_COLLECTIONS.PROMOTIONAL_CAMPAIGNS,
      { limit: 100 },
    );
    return items
      .filter((c) => !c.deletedAt)
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
  }

  async createCampaign(actor: AuthenticatedUser, dto: CreateCampaignDto) {
    const created = (await this.firestore.create(FIRESTORE_COLLECTIONS.PROMOTIONAL_CAMPAIGNS, {
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      descriptionEn: dto.descriptionEn?.trim() || '',
      descriptionAr: dto.descriptionAr?.trim() || '',
      placement: dto.placement,
      targetAudience: dto.targetAudience,
      startDate: dto.startDate,
      endDate: dto.endDate,
      priority: dto.priority ?? 10,
      isActive: dto.isActive ?? true,
      discountCapPercent: dto.discountCapPercent ?? null,
      fundingSource: dto.fundingSource || 'PLATFORM',
      createdBy: actor.id,
      deletedAt: null,
    })) as PromotionalCampaignDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_CAMPAIGN',
      entityType: 'PromotionalCampaign',
      entityId: created.id,
      details: { nameEn: created.nameEn, placement: created.placement },
    });
    return created;
  }

  async toggleCampaign(actor: AuthenticatedUser, campaignId: string, isActive: boolean) {
    const existing = await this.firestore.getById<PromotionalCampaignDoc>(
      FIRESTORE_COLLECTIONS.PROMOTIONAL_CAMPAIGNS,
      campaignId,
    );
    if (!existing || existing.deletedAt) throw new NotFoundException('Campaign not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.PROMOTIONAL_CAMPAIGNS, campaignId, {
      isActive,
    });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_TOGGLE_CAMPAIGN',
      entityType: 'PromotionalCampaign',
      entityId: campaignId,
      details: { isActive },
    });
    return this.firestore.getById<PromotionalCampaignDoc>(
      FIRESTORE_COLLECTIONS.PROMOTIONAL_CAMPAIGNS,
      campaignId,
    );
  }

  async listLeadRequests(status?: string) {
    const all = await this.firestore.query<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.LEAD_REQUESTS,
      { limit: 200 },
    );
    let list = all.sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
    if (status && status !== 'all') {
      list = list.filter((r) => String(r.status || 'PENDING').toUpperCase() === status.toUpperCase());
    }
    return list;
  }

  async updateLeadRequest(actor: AuthenticatedUser, leadId: string, dto: UpdateLeadRequestDto) {
    const existing = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.LEAD_REQUESTS,
      leadId,
    );
    if (!existing) throw new NotFoundException('Lead request not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, leadId, {
      status: dto.status,
      adminNotes: dto.notes?.trim() || existing.adminNotes || null,
      reviewedBy: actor.id,
      reviewedAt: new Date().toISOString(),
    });

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_LEAD_REQUEST',
      entityType: 'LeadRequest',
      entityId: leadId,
      details: { status: dto.status },
    });

    return this.firestore.getById(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, leadId);
  }
}
