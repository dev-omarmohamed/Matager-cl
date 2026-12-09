import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  StoreStatus,
  UserRole,
} from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FirebaseAdminService } from '../../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { MailService } from '../../mail/mail.service';
import { generateOpaqueToken } from '../../../common/utils/crypto.util';
import { AdminAuditService } from './admin-audit.service';
import {
  ImpersonationSessionDoc,
  MerchantNoteDoc,
  PaginatedResult,
  PaymentDoc,
  ProductDoc,
  StoreDoc,
  SubscriptionDoc,
  SupportTicketDoc,
  TransactionDoc,
  UserDoc,
} from '../admin.types';
import {
  CreateMerchantNoteDto,
  ProvisionStoreDto,
  StartImpersonationDto,
  UpdateStoreProfileDto,
  UpdateStoreStatusDto,
} from '../dto/admin.dto';

export type MerchantHealthStatus =
  | 'HEALTHY'
  | 'NEEDS_ATTENTION'
  | 'AT_RISK'
  | 'INACTIVE'
  | 'PAYMENT_ISSUE';

export function computeMerchantHealth(input: {
  store: StoreDoc;
  productsCount: number;
  ordersCount: number;
  posCount: number;
  failedPaymentsCount: number;
  openTicketsCount: number;
}): {
  status: MerchantHealthStatus;
  score: number;
  reasons: string[];
  onboarding: {
    completedSteps: number;
    totalSteps: number;
    percent: number;
    milestones: Array<{ key: string; completed: boolean }>;
  };
} {
  const milestones = [
    { key: 'account_registered', completed: Boolean(input.store.ownerId || input.store.email) },
    { key: 'business_profile', completed: Boolean(input.store.name && input.store.city) },
    { key: 'store_created', completed: Boolean(input.store.id) },
    { key: 'products_added', completed: input.productsCount > 0 },
    { key: 'storefront_published', completed: input.store.isPublished !== false && input.store.status !== StoreStatus.PENDING },
    { key: 'pos_configured', completed: input.posCount > 0 },
    { key: 'first_order', completed: input.ordersCount > 0 || Number(input.store.orders30d || 0) > 0 },
  ];
  const completedSteps = milestones.filter((m) => m.completed).length;
  const percent = Math.round((completedSteps / milestones.length) * 100);

  const reasons: string[] = [];
  let score = 100;
  const statusUpper = String(input.store.status || '').toUpperCase();

  if (statusUpper === StoreStatus.PAST_DUE || input.failedPaymentsCount > 0) {
    score -= 40;
    reasons.push('Past-due status or failed payment recorded');
  }
  if (statusUpper === StoreStatus.SUSPENDED) {
    score -= 50;
    reasons.push('Store account is currently suspended');
  }
  if (input.productsCount === 0) {
    score -= 15;
    reasons.push('No products added to catalog');
  }
  if (input.ordersCount === 0 && Number(input.store.orders30d || 0) === 0) {
    score -= 20;
    reasons.push('No orders recorded yet');
  }
  if (input.openTicketsCount >= 2) {
    score -= 15;
    reasons.push(`${input.openTicketsCount} open support tickets`);
  }

  score = Math.max(0, Math.min(100, score));

  let status: MerchantHealthStatus = 'HEALTHY';
  if (statusUpper === StoreStatus.PAST_DUE || input.failedPaymentsCount > 0) {
    status = 'PAYMENT_ISSUE';
  } else if (statusUpper === StoreStatus.SUSPENDED || score < 40) {
    status = 'AT_RISK';
  } else if (input.ordersCount === 0 && input.productsCount === 0) {
    status = 'INACTIVE';
  } else if (score < 75) {
    status = 'NEEDS_ATTENTION';
  }

  return {
    status,
    score,
    reasons,
    onboarding: {
      completedSteps,
      totalSteps: milestones.length,
      percent,
      milestones,
    },
  };
}

@Injectable()
export class AdminMerchantsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly cache: CacheService,
    private readonly mail: MailService,
    private readonly audit: AdminAuditService,
  ) {}

  async listStores(filters: {
    status?: string;
    country?: string;
    plan?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<StoreDoc & { customDomainConflict?: boolean }>> {
    const all = await this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 });
    let list = all.filter((s) => !s.deletedAt);

    // Detect conflicting custom domains
    const domainCounts = new Map<string, number>();
    for (const s of list) {
      if (s.customDomain) {
        const d = s.customDomain.trim().toLowerCase();
        domainCounts.set(d, (domainCounts.get(d) || 0) + 1);
      }
    }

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
          String(s.customDomain || '').toLowerCase().includes(q) ||
          String(s.email || '').toLowerCase().includes(q) ||
          String(s.id || '').toLowerCase().includes(q),
      );
    }

    if (filters.sortBy === 'gmv_desc') {
      list.sort((a, b) => Number(b.gmv30d || 0) - Number(a.gmv30d || 0));
    } else if (filters.sortBy === 'orders_desc') {
      list.sort((a, b) => Number(b.orders30d || 0) - Number(a.orders30d || 0));
    } else if (filters.sortBy === 'name_asc') {
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    } else {
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    }

    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
    const total = list.length;
    const items = list.slice((page - 1) * limit, page * limit).map((s) => ({
      ...s,
      customDomainConflict: s.customDomain
        ? (domainCounts.get(s.customDomain.trim().toLowerCase()) || 0) > 1
        : false,
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getMerchantProfile(storeId: string) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) {
      throw new NotFoundException('Merchant store not found');
    }

    const ownerId = store.ownerId || store.owner_id || null;
    const [
      owner,
      employees,
      subscriptions,
      payments,
      transactions,
      products,
      posTerminals,
      tickets,
      notes,
      auditLogs,
    ] = await Promise.all([
      ownerId ? this.firestore.getById<UserDoc>(FIRESTORE_COLLECTIONS.USERS, ownerId) : Promise.resolve(null),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 100,
      }),
      this.firestore.query<SubscriptionDoc>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 50,
      }),
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 100,
      }),
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 100,
      }),
      this.firestore.query<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 200,
      }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 50,
      }),
      this.firestore.query<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 50,
      }),
      this.firestore.query<MerchantNoteDoc>(FIRESTORE_COLLECTIONS.MERCHANT_NOTES, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 50,
      }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
        filters: [{ field: 'targetStoreId', op: '==', value: store.id }],
        limit: 50,
      }),
    ]);

    const activeProducts = products.filter((p) => !p.deletedAt);
    const failedPaymentsCount = payments.filter((p) => String(p.status).toUpperCase() === 'FAILED').length;
    const openTicketsCount = tickets.filter(
      (t) => !['RESOLVED', 'CLOSED'].includes(String(t.status || '').toUpperCase()),
    ).length;

    const health = computeMerchantHealth({
      store,
      productsCount: activeProducts.length,
      ordersCount: transactions.length,
      posCount: posTerminals.length,
      failedPaymentsCount,
      openTicketsCount,
    });

    const sanitizedEmployees = employees.map((e) => {
      const copy = { ...e };
      delete copy.pinHash;
      return copy;
    });

    return {
      store,
      owner: owner
        ? {
            id: owner.id,
            name: owner.name,
            email: owner.email,
            phone: owner.phone || null,
            status: owner.status,
            emailVerified: Boolean(owner.emailVerified),
            lastLoginAt: owner.lastLoginAt || null,
            createdAt: owner.createdAt || null,
          }
        : null,
      health,
      counts: {
        products: activeProducts.length,
        orders: transactions.length,
        posTerminals: posTerminals.length,
        employees: sanitizedEmployees.length,
        payments: payments.length,
        openTickets: openTicketsCount,
      },
      subscriptions: subscriptions.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
      employees: sanitizedEmployees,
      posTerminals: posTerminals.map((t) => {
        const copy = { ...t };
        delete copy.pinHash;
        return copy;
      }),
      recentOrders: transactions
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 25),
      recentPayments: payments
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 25),
      supportTickets: tickets.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
      notes: notes.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
      auditHistory: auditLogs.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
    };
  }

  async provisionStore(actor: AuthenticatedUser, data: ProvisionStoreDto) {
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
        const existing = await this.firestore.findOne<UserDoc>(FIRESTORE_COLLECTIONS.USERS, 'email', ownerEmail);
        if (existing) ownerId = existing.id;
      }
    }

    const existingOwner = await this.firestore.getById<UserDoc>(FIRESTORE_COLLECTIONS.USERS, ownerId);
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
          deletedAt: null,
        },
        true,
      );
    }

    const store = (await this.firestore.create(FIRESTORE_COLLECTIONS.STORES, {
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
      isPublished: true,
      commissionRate: 5.0,
      gmv30d: 0,
      orders30d: 0,
      deletedAt: null,
    })) as StoreDoc;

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

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_PROVISION_STORE',
      entityType: 'Store',
      entityId: store.id,
      targetStoreId: store.id,
      details: { storeName: store.name, subdomain, posCount, plan: store.planCode },
    });

    await this.cache.delByPrefix('storefront:');
    await this.cache.delByPrefix('admin:overview:');
    return store;
  }

  async updateStoreStatus(actor: AuthenticatedUser, storeId: string, dto: UpdateStoreStatusDto) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    if (dto.status === StoreStatus.SUSPENDED && (!dto.reason || dto.reason.trim().length < 3)) {
      throw new BadRequestException('A suspension reason is required when suspending a merchant store');
    }

    const patch: Record<string, unknown> = {
      status: dto.status,
      suspensionReason: dto.status === StoreStatus.SUSPENDED ? dto.reason?.trim() || null : null,
      suspensionScope: dto.status === StoreStatus.SUSPENDED ? dto.suspensionScope || 'FULL' : null,
      suspensionExpiresAt: dto.status === StoreStatus.SUSPENDED ? dto.suspensionExpiresAt || null : null,
    };

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, patch);

    if (dto.internalNote) {
      await this.firestore.create(FIRESTORE_COLLECTIONS.MERCHANT_NOTES, {
        storeId: store.id,
        authorId: actor.id,
        authorName: actor.name,
        category: dto.status === StoreStatus.SUSPENDED ? 'RISK' : 'GENERAL',
        content: dto.internalNote.trim(),
        isResolved: false,
      });
    }

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_STORE_STATUS',
      entityType: 'Store',
      entityId: store.id,
      targetStoreId: store.id,
      reason: dto.reason || null,
      details: {
        from: store.status,
        to: dto.status,
        suspensionScope: patch.suspensionScope,
        suspensionExpiresAt: patch.suspensionExpiresAt,
      },
    });

    await this.cache.delByPrefix('storefront:');
    await this.cache.delByPrefix('admin:overview:');

    if (store.email && dto.notifyMerchant !== false) {
      void this.mail.sendStoreStatusEmail({
        to: store.email,
        storeName: store.name || 'Your Store',
        previousStatus: String(store.status || 'UNKNOWN'),
        newStatus: String(dto.status),
      });
    }
    return this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, store.id);
  }

  async updateStoreProfile(actor: AuthenticatedUser, storeId: string, dto: UpdateStoreProfileDto) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    if (dto.customDomain) {
      const normalized = dto.customDomain.trim().toLowerCase();
      const existing = await this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, {
        filters: [{ field: 'customDomain', op: '==', value: normalized }],
        limit: 5,
      });
      if (existing.some((s) => s.id !== store.id && !s.deletedAt)) {
        throw new BadRequestException(`Custom domain "${normalized}" is already mapped to another store`);
      }
      dto.customDomain = normalized;
    }

    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.city !== undefined) patch.city = dto.city.trim();
    if (dto.governorate !== undefined) patch.governorate = dto.governorate.trim();
    if (dto.country !== undefined) patch.country = dto.country.trim();
    if (dto.phone !== undefined) patch.phone = dto.phone.trim();
    if (dto.commercialRegister !== undefined) patch.commercialRegister = dto.commercialRegister.trim();
    if (dto.taxId !== undefined) patch.taxId = dto.taxId.trim();
    if (dto.customDomain !== undefined) patch.customDomain = dto.customDomain;
    if (dto.customDomainVerified !== undefined) patch.customDomainVerified = dto.customDomainVerified;
    if (dto.isPublished !== undefined) patch.isPublished = dto.isPublished;

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_STORE_PROFILE',
      entityType: 'Store',
      entityId: store.id,
      targetStoreId: store.id,
      details: { updatedFields: Object.keys(patch) },
    });
    await this.cache.delByPrefix('storefront:');
    return this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, store.id);
  }

  async updateStoreCommission(
    actor: AuthenticatedUser,
    storeId: string,
    commissionRate: number,
    reason?: string,
  ) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, { commissionRate });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_COMMISSION',
      entityType: 'Store',
      entityId: store.id,
      targetStoreId: store.id,
      reason: reason || null,
      details: { previousRate: store.commissionRate ?? 5, newRate: commissionRate },
    });
    return this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, store.id);
  }

  async deleteStore(actor: AuthenticatedUser, storeId: string) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, store.id, {
      deletedAt: new Date().toISOString(),
      status: StoreStatus.SUSPENDED,
      isPublished: false,
    });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_DELETE_STORE',
      entityType: 'Store',
      entityId: store.id,
      targetStoreId: store.id,
      details: { storeName: store.name },
    });
    await this.cache.delByPrefix('storefront:');
    await this.cache.delByPrefix('admin:overview:');
    return { deleted: true, id: store.id };
  }

  async addMerchantNote(actor: AuthenticatedUser, storeId: string, dto: CreateMerchantNoteDto) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    const note = (await this.firestore.create(FIRESTORE_COLLECTIONS.MERCHANT_NOTES, {
      storeId: store.id,
      authorId: actor.id,
      authorName: actor.name,
      category: dto.category,
      content: dto.content.trim(),
      followUpDate: dto.followUpDate || null,
      isResolved: false,
    })) as MerchantNoteDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_ADD_MERCHANT_NOTE',
      entityType: 'MerchantNote',
      entityId: note.id,
      targetStoreId: store.id,
      details: { category: dto.category },
    });
    return note;
  }

  async startImpersonation(
    actor: AuthenticatedUser,
    storeId: string,
    dto: StartImpersonationDto,
  ) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    const mode = dto.mode || 'READ_ONLY';
    if (mode === 'ELEVATED' && actor.role !== UserRole.SUPER_ADMIN) {
      throw new BadRequestException('Elevated support impersonation requires Super Admin authorization');
    }

    const durationMinutes = Math.min(60, Math.max(5, dto.durationMinutes || 30));
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);

    const session = (await this.firestore.create(FIRESTORE_COLLECTIONS.IMPERSONATION_SESSIONS, {
      adminId: actor.id,
      adminEmail: actor.email,
      adminName: actor.name,
      targetStoreId: store.id,
      targetStoreName: store.name,
      reason: dto.reason.trim(),
      mode,
      status: 'ACTIVE',
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      revokedAt: null,
      revokedBy: null,
    })) as ImpersonationSessionDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_START_IMPERSONATION',
      entityType: 'ImpersonationSession',
      entityId: session.id,
      targetStoreId: store.id,
      reason: dto.reason.trim(),
      details: { mode, durationMinutes, expiresAt: session.expiresAt },
    });

    return {
      session,
      launchUrl: `/dashboard?storeId=${encodeURIComponent(store.id)}&impersonationSession=${encodeURIComponent(session.id)}&mode=${mode}`,
    };
  }

  async listImpersonationSessions() {
    const sessions = await this.firestore.query<ImpersonationSessionDoc>(
      FIRESTORE_COLLECTIONS.IMPERSONATION_SESSIONS,
      { limit: 200 },
    );
    const now = Date.now();
    return sessions
      .map((s) => ({
        ...s,
        status:
          s.status === 'ACTIVE' && new Date(s.expiresAt).getTime() < now ? 'EXPIRED' : s.status,
      }))
      .sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));
  }

  async revokeImpersonation(actor: AuthenticatedUser, sessionId: string) {
    const session = await this.firestore.getById<ImpersonationSessionDoc>(
      FIRESTORE_COLLECTIONS.IMPERSONATION_SESSIONS,
      sessionId,
    );
    if (!session) throw new NotFoundException('Impersonation session not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.IMPERSONATION_SESSIONS, sessionId, {
      status: 'REVOKED',
      revokedAt: new Date().toISOString(),
      revokedBy: actor.id,
    });

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_REVOKE_IMPERSONATION',
      entityType: 'ImpersonationSession',
      entityId: sessionId,
      targetStoreId: session.targetStoreId,
    });

    return { revoked: true, id: sessionId };
  }

  async getMerchantSuccessBoard() {
    const [stores, products, transactions, posTerminals, payments, tickets] = await Promise.all([
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 400 }),
      this.firestore.query<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, { limit: 1000 }),
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 1000 }),
      this.firestore.query<{ id: string; storeId?: string }>(FIRESTORE_COLLECTIONS.POS_TERMINALS, { limit: 1000 }),
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 }),
      this.firestore.query<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, { limit: 300 }),
    ]);

    const activeStores = stores.filter((s) => !s.deletedAt);
    const prodByStore = new Map<string, number>();
    for (const p of products) {
      if (!p.deletedAt) prodByStore.set(p.storeId, (prodByStore.get(p.storeId) || 0) + 1);
    }
    const txByStore = new Map<string, number>();
    for (const t of transactions) {
      txByStore.set(t.storeId, (txByStore.get(t.storeId) || 0) + 1);
    }
    const posByStore = new Map<string, number>();
    for (const n of posTerminals) {
      if (n.storeId) posByStore.set(n.storeId, (posByStore.get(n.storeId) || 0) + 1);
    }
    const failedPayByStore = new Map<string, number>();
    for (const p of payments) {
      if (p.storeId && String(p.status).toUpperCase() === 'FAILED') {
        failedPayByStore.set(p.storeId, (failedPayByStore.get(p.storeId) || 0) + 1);
      }
    }
    const openTicketsByStore = new Map<string, number>();
    for (const t of tickets) {
      if (t.storeId && !['RESOLVED', 'CLOSED'].includes(String(t.status || '').toUpperCase())) {
        openTicketsByStore.set(t.storeId, (openTicketsByStore.get(t.storeId) || 0) + 1);
      }
    }

    const evaluated = activeStores.map((store) => {
      const health = computeMerchantHealth({
        store,
        productsCount: prodByStore.get(store.id) || 0,
        ordersCount: txByStore.get(store.id) || 0,
        posCount: posByStore.get(store.id) || 0,
        failedPaymentsCount: failedPayByStore.get(store.id) || 0,
        openTicketsCount: openTicketsByStore.get(store.id) || 0,
      });
      return {
        storeId: store.id,
        storeName: store.name,
        email: store.email || null,
        planCode: store.planCode || 'unassigned',
        storeStatus: store.status,
        healthStatus: health.status,
        healthScore: health.score,
        reasons: health.reasons,
        onboardingPercent: health.onboarding.percent,
        onboardingCompleted: health.onboarding.completedSteps,
        onboardingTotal: health.onboarding.totalSteps,
        productsCount: prodByStore.get(store.id) || 0,
        ordersCount: txByStore.get(store.id) || 0,
      };
    });

    return {
      summary: {
        total: evaluated.length,
        healthy: evaluated.filter((e) => e.healthStatus === 'HEALTHY').length,
        needsAttention: evaluated.filter((e) => e.healthStatus === 'NEEDS_ATTENTION').length,
        atRisk: evaluated.filter((e) => e.healthStatus === 'AT_RISK').length,
        inactive: evaluated.filter((e) => e.healthStatus === 'INACTIVE').length,
        paymentIssue: evaluated.filter((e) => e.healthStatus === 'PAYMENT_ISSUE').length,
        averageOnboardingPercent:
          evaluated.length > 0
            ? Math.round(evaluated.reduce((s, e) => s + e.onboardingPercent, 0) / evaluated.length)
            : 0,
      },
      merchants: evaluated.sort((a, b) => a.healthScore - b.healthScore),
    };
  }
}
