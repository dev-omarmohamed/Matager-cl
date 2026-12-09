import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { DEFAULT_PLANS, SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { AdminAuditService } from './admin-audit.service';
import {
  PaginatedResult,
  StoreDoc,
  SubscriptionDoc,
  SubscriptionPlanDoc,
} from '../admin.types';
import { UpdateSubscriptionDto, UpsertSubscriptionPlanDto } from '../dto/admin.dto';

@Injectable()
export class AdminSubscriptionsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly audit: AdminAuditService,
  ) {}

  async listPlans(): Promise<SubscriptionPlanDoc[]> {
    const dbPlans = await this.firestore.query<SubscriptionPlanDoc>(
      FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS,
      { limit: 50 },
    );
    const activeDb = dbPlans.filter((p) => !p.deletedAt);
    if (activeDb.length > 0) {
      return activeDb.sort((a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0));
    }
    return DEFAULT_PLANS.map((p, idx) => ({
      id: p.code,
      code: p.code,
      name: p.name,
      nameAr: p.name,
      productRange: p.productRange,
      monthlyBasePrice: p.monthlyBasePrice,
      yearlyPrice: Math.round(p.monthlyBasePrice * 12 * 0.9),
      currency: 'EGP',
      trialDays: 14,
      freePosCount: p.freePosCount,
      maxStores: idx >= 4 ? 5 : 1,
      maxUsers: (idx + 1) * 3,
      maxProducts: idx === 0 ? 20 : idx === 1 ? 50 : idx === 2 ? 100 : idx === 3 ? 300 : 550,
      maxStorageMb: (idx + 1) * 512,
      posEnabled: true,
      storefrontEnabled: true,
      marketplaceEnabled: true,
      customDomainEnabled: idx >= 2,
      advancedReportsEnabled: idx >= 3,
      supportLevel: idx >= 4 ? 'PRIORITY' : 'STANDARD',
      isActive: true,
      displayOrder: idx + 1,
    }));
  }

  async upsertPlan(actor: AuthenticatedUser, dto: UpsertSubscriptionPlanDto) {
    const code = dto.code.trim().toLowerCase();
    const existing = await this.firestore.findOne<SubscriptionPlanDoc>(
      FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS,
      'code',
      code,
    );

    const payload = {
      code,
      name: dto.name.trim(),
      nameAr: dto.nameAr?.trim() || dto.name.trim(),
      description: dto.description?.trim() || '',
      descriptionAr: dto.descriptionAr?.trim() || '',
      productRange: dto.productRange?.trim() || '',
      monthlyBasePrice: dto.monthlyBasePrice,
      yearlyPrice: dto.yearlyPrice ?? Math.round(dto.monthlyBasePrice * 12 * 0.9),
      currency: dto.currency || 'EGP',
      trialDays: dto.trialDays ?? 14,
      freePosCount: dto.freePosCount ?? 0,
      maxStores: dto.maxStores ?? 1,
      maxUsers: dto.maxUsers ?? 5,
      maxProducts: dto.maxProducts ?? 100,
      maxStorageMb: dto.maxStorageMb ?? 1024,
      features: dto.features || [],
      posEnabled: dto.posEnabled ?? true,
      storefrontEnabled: dto.storefrontEnabled ?? true,
      marketplaceEnabled: dto.marketplaceEnabled ?? true,
      customDomainEnabled: dto.customDomainEnabled ?? false,
      advancedReportsEnabled: dto.advancedReportsEnabled ?? false,
      supportLevel: dto.supportLevel || 'STANDARD',
      isActive: dto.isActive ?? true,
      displayOrder: dto.displayOrder ?? 10,
      deletedAt: null,
    };

    let saved: SubscriptionPlanDoc;
    if (existing) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS, existing.id, payload);
      saved = (await this.firestore.getById<SubscriptionPlanDoc>(
        FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS,
        existing.id,
      )) as SubscriptionPlanDoc;
    } else {
      saved = (await this.firestore.create(
        FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS,
        payload,
      )) as SubscriptionPlanDoc;
    }

    await this.cache.del('subscriptions:plans:v1');
    await this.audit.recordAudit({
      actor,
      action: existing ? 'ADMIN_UPDATE_SUBSCRIPTION_PLAN' : 'ADMIN_CREATE_SUBSCRIPTION_PLAN',
      entityType: 'SubscriptionPlan',
      entityId: saved.id,
      details: { code, monthlyBasePrice: payload.monthlyBasePrice, isActive: payload.isActive },
    });
    return saved;
  }

  async listSubscriptions(query: {
    status?: string;
    planCode?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<SubscriptionDoc & { storeName?: string; storeEmail?: string }>> {
    const [subs, stores] = await Promise.all([
      this.firestore.query<SubscriptionDoc>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, { limit: 500 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 }),
    ]);

    const storeMap = new Map<string, StoreDoc>();
    for (const s of stores) storeMap.set(s.id, s);

    let list = subs.map((sub) => {
      const st = storeMap.get(sub.storeId);
      return {
        ...sub,
        storeName: st?.name || sub.storeId,
        storeEmail: st?.email || undefined,
      };
    });

    if (query.status && query.status !== 'all') {
      list = list.filter((s) => String(s.status || '').toUpperCase() === query.status!.toUpperCase());
    }
    if (query.planCode && query.planCode !== 'all') {
      list = list.filter((s) => String(s.planCode || '').toLowerCase() === query.planCode!.toLowerCase());
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          String(s.storeName || '').toLowerCase().includes(q) ||
          String(s.storeEmail || '').toLowerCase().includes(q) ||
          String(s.planCode || '').toLowerCase().includes(q) ||
          String(s.id || '').toLowerCase().includes(q),
      );
    }

    list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const total = list.length;

    return {
      items: list.slice((page - 1) * limit, page * limit),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async updateSubscription(
    actor: AuthenticatedUser,
    subscriptionId: string,
    dto: UpdateSubscriptionDto,
  ) {
    const existing = await this.firestore.getById<SubscriptionDoc>(
      FIRESTORE_COLLECTIONS.SUBSCRIPTIONS,
      subscriptionId,
    );
    if (!existing) throw new NotFoundException('Subscription not found');

    const patch: Record<string, unknown> = {};
    const historyEntry = {
      action: 'ADMIN_UPDATE',
      fromPlan: existing.planCode,
      toPlan: dto.planCode || existing.planCode,
      fromStatus: existing.status,
      toStatus: dto.status || existing.status,
      actorId: actor.id,
      reason: dto.reason.trim(),
      at: new Date().toISOString(),
    };

    if (dto.planCode && dto.planCode !== existing.planCode) {
      const calc = await this.subscriptionsService.calculatePlanTotal({
        planId: dto.planCode,
        billing: dto.billingCycle || existing.billingCycle || 'monthly',
        posCount: Number(existing.posCount || 0),
      });
      patch.planCode = dto.planCode;
      patch.amount =
        (dto.billingCycle || existing.billingCycle) === 'yearly'
          ? calc.yearlyNetTotal
          : calc.netMonthlyTotal;
      if (existing.storeId) {
        await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, existing.storeId, {
          planCode: dto.planCode,
        });
      }
    }

    if (dto.billingCycle) patch.billingCycle = dto.billingCycle;
    if (dto.status) {
      patch.status = dto.status;
      if (dto.status === 'CANCELLED') patch.cancelledAt = new Date().toISOString();
    }
    if (dto.extendTrialDays) {
      const base = existing.trialEndsAt ? new Date(existing.trialEndsAt) : new Date();
      base.setDate(base.getDate() + dto.extendTrialDays);
      patch.trialEndsAt = base.toISOString();
      patch.status = 'TRIAL';
    }

    const prevHistory = Array.isArray(existing.history) ? existing.history : [];
    patch.history = [...prevHistory, historyEntry];

    await this.firestore.update(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, subscriptionId, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_SUBSCRIPTION',
      entityType: 'Subscription',
      entityId: subscriptionId,
      targetStoreId: existing.storeId,
      reason: dto.reason.trim(),
      details: historyEntry,
    });
    await this.cache.delByPrefix('admin:overview:');

    return this.firestore.getById<SubscriptionDoc>(
      FIRESTORE_COLLECTIONS.SUBSCRIPTIONS,
      subscriptionId,
    );
  }

  async getStoreEntitlements(storeId: string) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');
    const plans = await this.listPlans();
    const matched = plans.find((p) => p.code === store.planCode) || plans[0];
    return {
      storeId: store.id,
      planCode: matched?.code || store.planCode || 'tier_1',
      limits: {
        maxStores: matched?.maxStores ?? 1,
        maxUsers: matched?.maxUsers ?? 5,
        maxProducts: matched?.maxProducts ?? 100,
        maxStorageMb: matched?.maxStorageMb ?? 1024,
        freePosCount: matched?.freePosCount ?? 0,
      },
      features: {
        posEnabled: matched?.posEnabled ?? true,
        storefrontEnabled: matched?.storefrontEnabled ?? true,
        marketplaceEnabled: matched?.marketplaceEnabled ?? true,
        customDomainEnabled: matched?.customDomainEnabled ?? false,
        advancedReportsEnabled: matched?.advancedReportsEnabled ?? false,
      },
    };
  }
}
