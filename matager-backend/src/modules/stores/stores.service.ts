import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, StoreStatus } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class StoresService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  async listPublicStores() {
    const cacheKey = 'storefront:public:stores';
    const cached = await this.cache.get<unknown[]>(cacheKey);
    if (cached) return cached;

    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, {
      filters: [{ field: 'status', op: 'in', value: [StoreStatus.ACTIVE, StoreStatus.TRIAL, 'Active', 'Trial'] }],
      limit: 50,
    });
    const active = all.filter((s) => !s.deletedAt);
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
            (subSlug && (subSlug === keyLower || subSlug === cleanLower))
          );
        }) || null;
    }

    if (!store || store.deletedAt) {
      throw new NotFoundException(`Store "${storeKey}" was not found`);
    }

    const products = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters: [{ field: 'storeId', op: '==', value: store.id }],
      limit: 1000,
    });

    const visibleProducts = products.filter(
      (p) =>
        !p.deletedAt &&
        !p.isDraft &&
        p.isActive !== false &&
        ['BOTH', 'STOREFRONT', 'both', 'storefront'].includes(String(p.sellingChannel || 'BOTH')),
    );

    const payload = { ...store, products: visibleProducts };
    await this.cache.set(cacheKey, payload, 60);
    return payload;
  }

  async getStoreOverview(storeId: string) {
    const [store, products, orders, subs, branches, team] = await Promise.all([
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
    ]);

    if (!store) throw new NotFoundException('Store not found');

    const activeProducts = products.filter((p) => !p.deletedAt && !p.isDraft);
    const nonCancelledOrders = orders.filter((o) => String(o.status).toUpperCase() !== 'CANCELLED');
    const totalRevenue = nonCancelledOrders.reduce((acc, o) => acc + Number(o.totalAmount || o.amount || 0), 0);
    const posOrders = nonCancelledOrders.filter((o) => String(o.channel || '').toUpperCase() === 'POS');
    const totalPosRevenue = posOrders.reduce((acc, o) => acc + Number(o.totalAmount || o.amount || 0), 0);
    const uniqueCustomers = new Set(
      orders.map((o) => o.customerPhone || o.customerEmail || o.customerName).filter(Boolean),
    ).size;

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
}
