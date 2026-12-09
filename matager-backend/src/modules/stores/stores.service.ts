import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, StoreStatus } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import { FeatureConfigService } from '../feature-config/feature-config.service';
import {
  isProductStorefrontVisible,
  isStorePubliclyActive,
  sanitizePublicStore,
  sanitizePublicStoreSummary,
} from '../storefront/utils/storefront-sanitizer.util';

@Injectable()
export class StoresService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    @Optional() private readonly featureConfig?: FeatureConfigService,
  ) {}

  async listPublicStores() {
    const cacheKey = 'storefront:public:stores';
    const cached = await this.cache.get<unknown[]>(cacheKey);
    if (cached) return cached;

    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, {
      filters: [{ field: 'status', op: 'in', value: [StoreStatus.ACTIVE, StoreStatus.TRIAL, 'Active', 'Trial'] }],
      limit: 50,
    });
    const active = all.filter((s) => isStorePubliclyActive(s)).map((s) => sanitizePublicStoreSummary(s));
    await this.cache.set(cacheKey, active, 60);
    return active;
  }

  async getPublicStorefront(storeKey: string) {
    const clean = storeKey.replace(/^store_/, '').trim();
    const prefixed = storeKey.startsWith('store_') ? storeKey : `store_${clean}`;
    const cacheKey = `storefront:store:${clean.toLowerCase()}`;
    const cached = await this.cache.get<unknown>(cacheKey);
    if (cached) return cached;

    let store =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeKey)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, clean)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, prefixed)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', storeKey)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', prefixed)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'ownerId', clean)) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        storeKey.toLowerCase(),
      )) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        clean.toLowerCase(),
      )) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        `${clean.toLowerCase()}.matager.com`,
      ));

    // Case-insensitive fallback for storeId / legacyId / ownerId / subdomain slug
    if (!store) {
      const allStores = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, { limit: 200 });
      const keyLower = storeKey.trim().toLowerCase();
      const cleanLower = clean.toLowerCase();
      const prefixedLower = prefixed.toLowerCase();
      store =
        allStores.find((s) => {
          if (s.deletedAt) return false;
          const idL = String(s.id || '').toLowerCase();
          const legacyL = String(s.legacyId || '').toLowerCase();
          const ownerL = String(s.ownerId || '').toLowerCase();
          const subL = String(s.subdomain || '').toLowerCase();
          const subSlug = subL.split('.')[0];
          const customDomL = String(s.storefrontConfig?.customDomain || '').toLowerCase();
          return (
            idL === keyLower ||
            idL === cleanLower ||
            idL === prefixedLower ||
            legacyL === keyLower ||
            legacyL === cleanLower ||
            legacyL === prefixedLower ||
            ownerL === cleanLower ||
            subL === keyLower ||
            subL === cleanLower ||
            (customDomL && (customDomL === keyLower || customDomL === cleanLower)) ||
            (subSlug && (subSlug === keyLower || subSlug === cleanLower))
          );
        }) || null;
    }

    if (!isStorePubliclyActive(store)) {
      throw new NotFoundException(`Store "${storeKey}" was not found or is not publicly available`);
    }

    const [products, branches, trackingPixels] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 1000,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.BRANCHES, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 20,
      }),
    ]);

    const visibleProducts = products.filter((p) => isProductStorefrontVisible(p));

    const storefrontFeatures = this.featureConfig
      ? await this.featureConfig.getPublicStorefrontFeatures(store.id)
      : undefined;

    const payload = sanitizePublicStore(store, {
      products: visibleProducts,
      branches,
      trackingPixels,
      storefrontFeatures,
    });
    await this.cache.set(cacheKey, payload, 60);
    return payload;
  }

  async getStoreOverview(storeId: string) {
    const [store, products, orders, subs, branches, team, posTerminals, discounts] = await Promise.all([
      this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 1000,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 500,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 5,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.BRANCHES, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PROMO_CODES, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      }),
    ]);

    if (!store) throw new NotFoundException('Store not found');

    const activeProducts = products.filter((p) => !p.deletedAt && !p.isDraft);
    const lowStockCount = activeProducts.filter((p) => {
      const qty = Number(p.stockQty ?? p.stock ?? 0);
      return qty > 0 && qty <= 5;
    }).length;
    const outOfStockCount = activeProducts.filter((p) => Number(p.stockQty ?? p.stock ?? 0) <= 0).length;
    const inventoryValue = activeProducts.reduce(
      (acc, p) => acc + Math.max(0, Number(p.price || 0)) * Math.max(0, Number(p.stockQty ?? p.stock ?? 0)),
      0,
    );

    const statusOf = (o: any) => String(o.status || 'PENDING').toUpperCase();
    const cancelledOrders = orders.filter((o) => ['CANCELLED', 'CANCELED', 'RETURNED'].includes(statusOf(o)));
    const nonCancelledOrders = orders.filter((o) => !['CANCELLED', 'CANCELED', 'RETURNED'].includes(statusOf(o)));
    const pendingOrdersCount = orders.filter((o) => statusOf(o) === 'PENDING').length;
    const fulfilledOrdersCount = nonCancelledOrders.filter((o) =>
      ['DELIVERED', 'COMPLETED'].includes(statusOf(o)),
    ).length;
    const fulfillmentRate =
      nonCancelledOrders.length > 0
        ? Math.round((fulfilledOrdersCount / nonCancelledOrders.length) * 100)
        : 0;

    const totalRevenue = nonCancelledOrders.reduce((acc, o) => acc + Number(o.totalAmount || o.amount || 0), 0);
    const posOrders = nonCancelledOrders.filter((o) => String(o.channel || '').toUpperCase() === 'POS');
    const onlineOrdersList = nonCancelledOrders.filter((o) => String(o.channel || '').toUpperCase() !== 'POS');
    const totalPosRevenue = posOrders.reduce((acc, o) => acc + Number(o.totalAmount || o.amount || 0), 0);
    const onlineRevenue = onlineOrdersList.reduce((acc, o) => acc + Number(o.totalAmount || o.amount || 0), 0);

    const customerOrderCounts = new Map<string, number>();
    for (const o of orders) {
      const key = String(o.customerPhone || o.customerEmail || o.customerName || '')
        .trim()
        .toLowerCase();
      if (key) {
        customerOrderCounts.set(key, (customerOrderCounts.get(key) || 0) + 1);
      }
    }
    const uniqueCustomers = customerOrderCounts.size;
    const repeatCustomersCount = Array.from(customerOrderCounts.values()).filter((c) => c > 1).length;

    const activePosCount = posTerminals.filter(
      (t) => !t.deletedAt && String(t.status || 'ACTIVE').toUpperCase() === 'ACTIVE',
    ).length;
    const activeDiscountsCount = discounts.filter(
      (d) => d.isActive !== false && String(d.status || 'ACTIVE').toUpperCase() === 'ACTIVE',
    ).length;

    return {
      store,
      subscription: subs[0] || null,
      branches,
      metrics: {
        totalRevenue,
        totalOrders: nonCancelledOrders.length,
        totalProducts: activeProducts.length,
        totalCustomers: uniqueCustomers,
        averageCartValue:
          nonCancelledOrders.length > 0 ? Math.round(totalRevenue / nonCancelledOrders.length) : 0,
        totalPosRevenue,
        totalPosOrders: posOrders.length,
        onlineRevenue,
        onlineOrders: onlineOrdersList.length,
        pendingOrdersCount,
        fulfilledOrdersCount,
        cancelledOrdersCount: cancelledOrders.length,
        fulfillmentRate,
        lowStockCount,
        outOfStockCount,
        inventoryValue: Math.round(inventoryValue),
        repeatCustomersCount,
        activePosCount,
        totalPosCount: posTerminals.filter((t) => !t.deletedAt).length,
        activeDiscountsCount,
        activeTeamCount: team.filter((t) => String(t.status || '').toUpperCase() === 'ACTIVE').length,
      },
    };
  }

  async updateStore(storeId: string, data: Record<string, unknown>) {
    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, storeId, data);
    await this.cache.delByPrefix('storefront:');
    return this.firestore.getById(FIRESTORE_COLLECTIONS.STORES, storeId);
  }

  async listBranches(storeId: string) {
    return this.firestore.query(FIRESTORE_COLLECTIONS.BRANCHES, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 50,
    });
  }

  async createBranch(
    storeId: string,
    data: { name: string; address?: string; city?: string; country?: string; phone?: string },
  ) {
    return this.firestore.create(FIRESTORE_COLLECTIONS.BRANCHES, {
      storeId,
      name: data.name.trim(),
      address: data.address || null,
      city: data.city || null,
      country: data.country || null,
      phone: data.phone || null,
      isDefault: false,
      isActive: true,
    });
  }

  async updateBranch(
    storeId: string,
    branchId: string,
    data: { name?: string; address?: string; city?: string; country?: string; phone?: string; isActive?: boolean },
  ) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.BRANCHES, branchId);
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Branch not found');
    }
    const patch: Record<string, unknown> = {};
    if (data.name !== undefined) patch.name = data.name.trim();
    if (data.address !== undefined) patch.address = data.address;
    if (data.city !== undefined) patch.city = data.city;
    if (data.country !== undefined) patch.country = data.country;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.isActive !== undefined) patch.isActive = data.isActive;
    await this.firestore.update(FIRESTORE_COLLECTIONS.BRANCHES, existing.id, patch);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.BRANCHES, existing.id);
  }

  async deleteBranch(storeId: string, branchId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.BRANCHES, branchId);
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Branch not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.BRANCHES, existing.id);
    return { deleted: true, id: existing.id };
  }
}
