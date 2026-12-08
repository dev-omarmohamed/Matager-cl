import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  StoreStatus,
  UserRole,
} from '../../common/enums/domain.enums';
import { FirebaseAdminService } from '../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import { MailService } from '../mail/mail.service';
import { generateOpaqueToken } from '../../common/utils/crypto.util';

@Injectable()
export class AdminService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly cache: CacheService,
    private readonly mail: MailService,
  ) {}

  async getOverview() {
    const [stores, posNodes, requests] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, { limit: 1000 }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, {
        filters: [{ field: 'status', op: '==', value: 'PENDING' }],
        limit: 500,
      }),
    ]);

    const active = stores.filter((s) => !s.deletedAt);
    return {
      totalStores: active.length,
      activeCount: active.filter((s) => String(s.status).toUpperCase() === StoreStatus.ACTIVE).length,
      trialCount: active.filter((s) => String(s.status).toUpperCase() === StoreStatus.TRIAL).length,
      pendingCount: active.filter((s) => String(s.status).toUpperCase() === StoreStatus.PENDING).length,
      suspendedCount: active.filter((s) =>
        [StoreStatus.SUSPENDED, StoreStatus.PAST_DUE].includes(String(s.status).toUpperCase() as StoreStatus),
      ).length,
      totalGmv: active.reduce((acc, s) => acc + Number(s.gmv30d || 0), 0),
      totalOrders: active.reduce((acc, s) => acc + Number(s.orders30d || 0), 0),
      totalPosNodes: posNodes.length,
      pendingRequests: requests.length,
    };
  }

  async listStores(filters: { status?: string; country?: string; plan?: string; search?: string }) {
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 });
    let list = all.filter((s) => !s.deletedAt);

    if (filters.status && filters.status !== 'all') {
      list = list.filter(
        (s) => String(s.status).toUpperCase() === filters.status!.toUpperCase().replace(/\s+/g, '_'),
      );
    }
    if (filters.country && filters.country !== 'all') {
      list = list.filter((s) => String(s.country || '').toLowerCase() === filters.country!.toLowerCase());
    }
    if (filters.plan && filters.plan !== 'all') {
      list = list.filter((s) => String(s.planCode || '').toLowerCase() === filters.plan!.toLowerCase());
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          String(s.name || '').toLowerCase().includes(q) ||
          String(s.subdomain || '').toLowerCase().includes(q) ||
          String(s.email || '').toLowerCase().includes(q) ||
          String(s.id || '').toLowerCase().includes(q),
      );
    }
    return list;
  }

  async provisionStore(adminId: string, data: Record<string, any>) {
    const ownerEmail = String(data.ownerEmail).trim().toLowerCase();
    const slug = String(data.subdomain || data.storeName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const subdomain = `${slug || 'store'}-${Date.now().toString(36).slice(-3)}.matager.com`;
    const posCount = Number(data.posNodesCount) || 2;

    let ownerId = `owner_${Date.now()}`;
    if (this.firebaseAdmin.isConfigured) {
      try {
        const fbUser = await this.firebaseAdmin.auth.createUser({
          email: ownerEmail,
          password: generateOpaqueToken(18),
          displayName: data.ownerName,
        });
        await this.firebaseAdmin.auth
          .setCustomUserClaims(fbUser.uid, { role: UserRole.STORE_OWNER })
          .catch(() => null);
        ownerId = fbUser.uid;
      } catch {
        const existing = await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', ownerEmail);
        if (existing) ownerId = existing.id;
      }
    }

    const existingOwner = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, ownerId);
    if (!existingOwner) {
      const nowIso = new Date().toISOString();
      await this.firestore.set(
        FIRESTORE_COLLECTIONS.USERS,
        ownerId,
        {
          id: ownerId,
          email: ownerEmail,
          name: String(data.ownerName || data.storeName).trim(),
          phone: data.ownerPhone || null,
          role: UserRole.STORE_OWNER,
          status: AccountStatus.ACTIVE,
          emailVerified: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        true,
      );
    }

    const store = await this.firestore.create(FIRESTORE_COLLECTIONS.STORES, {
      ownerId,
      owner_id: ownerId,
      name: String(data.storeName).trim(),
      subdomain,
      email: ownerEmail,
      phone: data.ownerPhone || null,
      country: data.country || 'Egypt',
      city: data.city || 'Cairo',
      currency: data.country === 'Saudi Arabia' ? 'SAR' : data.country === 'UAE' ? 'AED' : 'EGP',
      planCode: data.plan || 'tier_3',
      status: StoreStatus.ACTIVE,
      commissionRate: 5.0,
      gmv30d: 0,
      orders30d: 0,
      deletedAt: null,
    });

    for (let i = 1; i <= posCount; i++) {
      await this.firestore.create(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
        legacyId: `TERM-0${i}`,
        storeId: store.id,
        name: `Register ${i}`,
        branchName: `${store.name} — Flagship Branch`,
        deviceSerial: `POS-${1000 + i}`,
        terminalNumber: i,
        staffName: data.ownerName,
        status: 'ACTIVE',
        todaySales: 0,
        todayOrders: 0,
      });
    }

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: adminId,
      action: 'ADMIN_PROVISION_STORE',
      targetStoreId: store.id,
      details: { storeName: store.name, subdomain, posCount },
    });

    await this.cache.delByPrefix('storefront:');
    return store;
  }

  async updateStoreStatus(adminId: string, storeId: string, status: StoreStatus) {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, { status });
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: adminId,
      action: 'ADMIN_UPDATE_STORE_STATUS',
      targetStoreId: store.id,
      details: { from: store.status, to: status },
    });
    await this.cache.delByPrefix('storefront:');
    if (store.email) {
      void this.mail.sendStoreStatusEmail({
        to: store.email,
        storeName: store.name || 'Your Store',
        previousStatus: String(store.status || 'UNKNOWN'),
        newStatus: String(status),
      });
    }
    return this.firestore.getById(FIRESTORE_COLLECTIONS.STORES, store.id);
  }

  async updateStoreCommission(adminId: string, storeId: string, commissionRate: number) {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, { commissionRate });
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: adminId,
      action: 'ADMIN_UPDATE_COMMISSION',
      targetStoreId: store.id,
      details: { commissionRate },
    });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.STORES, store.id);
  }

  async deleteStore(adminId: string, storeId: string) {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, {
      deletedAt: new Date().toISOString(),
      status: StoreStatus.SUSPENDED,
    });
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: adminId,
      action: 'ADMIN_DELETE_STORE',
      targetStoreId: store.id,
      details: { storeName: store.name },
    });
    await this.cache.delByPrefix('storefront:');
    return { deleted: true, id: store.id };
  }

  listLeadRequests() {
    return this.firestore.query(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, { limit: 100 });
  }

  listAuditLogs() {
    return this.firestore.query(FIRESTORE_COLLECTIONS.AUDIT_LOGS, { limit: 100 });
  }

  listFeatureFlags() {
    return this.firestore.query(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, { limit: 100 });
  }

  async updateFeatureFlag(id: string, data: { isEnabled?: boolean; rolloutPercentage?: number }) {
    await this.firestore.update(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, id, data);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, id);
  }
}
