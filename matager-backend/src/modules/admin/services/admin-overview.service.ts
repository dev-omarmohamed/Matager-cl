import { Injectable } from '@nestjs/common';
import {
  FIRESTORE_COLLECTIONS,
  OrderStatus,
  PaymentStatus,
  StoreStatus,
} from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  AdminApprovalDoc,
  OperationalIncidentDoc,
  PaymentDoc,
  PaymentWebhookDoc,
  StoreDoc,
  SubscriptionDoc,
  SupportTicketDoc,
  TransactionDoc,
} from '../admin.types';

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | '90d'
  | 'month'
  | 'prev_month'
  | 'year'
  | 'custom';

function resolveDateRange(
  preset?: string,
  fromParam?: string,
  toParam?: string,
): { from: Date; to: Date; label: string } {
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (preset === 'custom' && fromParam && toParam) {
    const f = new Date(fromParam);
    const t = new Date(toParam);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      t.setHours(23, 59, 59, 999);
      return { from: f, to: t, label: 'custom' };
    }
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  switch (preset) {
    case 'today':
      return { from: start, to: endOfToday, label: 'today' };
    case 'yesterday': {
      const yStart = new Date(start);
      yStart.setDate(yStart.getDate() - 1);
      const yEnd = new Date(yStart);
      yEnd.setHours(23, 59, 59, 999);
      return { from: yStart, to: yEnd, label: 'yesterday' };
    }
    case '7d':
      start.setDate(start.getDate() - 6);
      return { from: start, to: endOfToday, label: '7d' };
    case '90d':
      start.setDate(start.getDate() - 89);
      return { from: start, to: endOfToday, label: '90d' };
    case 'month':
      start.setDate(1);
      return { from: start, to: endOfToday, label: 'month' };
    case 'prev_month': {
      const pmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const pmEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { from: pmStart, to: pmEnd, label: 'prev_month' };
    }
    case 'year':
      start.setMonth(0, 1);
      return { from: start, to: endOfToday, label: 'year' };
    case '30d':
    default:
      start.setDate(start.getDate() - 29);
      return { from: start, to: endOfToday, label: '30d' };
  }
}

function inRange(iso: string | undefined, from: Date, to: Date): boolean {
  if (!iso) return false;
  const ts = new Date(iso).getTime();
  return !Number.isNaN(ts) && ts >= from.getTime() && ts <= to.getTime();
}

@Injectable()
export class AdminOverviewService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  async getExecutiveOverview(params: {
    range?: string;
    from?: string;
    to?: string;
    refresh?: boolean;
  }) {
    const resolved = resolveDateRange(params.range, params.from, params.to);
    const cacheKey = `admin:overview:${resolved.label}:${resolved.from.toISOString().slice(0, 10)}:${resolved.to.toISOString().slice(0, 10)}`;

    if (!params.refresh) {
      const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
      if (cached) return { ...cached, fromCache: true };
    }

    const [
      stores,
      posNodes,
      subscriptions,
      payments,
      transactions,
      wholesaleOrders,
      suppliers,
      disputes,
      requests,
      tickets,
      incidents,
      webhooks,
      approvals,
    ] = await Promise.all([
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 }),
      this.firestore.query<{ id: string; status?: string }>(FIRESTORE_COLLECTIONS.POS_TERMINALS, { limit: 1000 }),
      this.firestore.query<SubscriptionDoc>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, { limit: 500 }),
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 }),
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 500 }),
      this.firestore.query<{ id: string; totalAmount?: number; commissionAmount?: number; status?: string; createdAt?: string }>(
        FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
        { limit: 500 },
      ),
      this.firestore.query<{ id: string; verificationStatus?: string; status?: string }>(
        FIRESTORE_COLLECTIONS.WHOLESALERS,
        { limit: 500 },
      ),
      this.firestore.query<{ id: string; status?: string }>(
        FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES,
        { limit: 300 },
      ),
      this.firestore.query<{ id: string; status?: string }>(
        FIRESTORE_COLLECTIONS.LEAD_REQUESTS,
        { limit: 500 },
      ),
      this.firestore.query<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, { limit: 300 }),
      this.firestore.query<OperationalIncidentDoc>(FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS, { limit: 200 }),
      this.firestore.query<PaymentWebhookDoc>(FIRESTORE_COLLECTIONS.PAYMENT_WEBHOOKS, { limit: 300 }),
      this.firestore.query<AdminApprovalDoc>(FIRESTORE_COLLECTIONS.ADMIN_APPROVALS, { limit: 200 }),
    ]);

    const activeStores = stores.filter((s) => !s.deletedAt);
    const storesInPeriod = activeStores.filter((s) => inRange(s.createdAt, resolved.from, resolved.to));
    const txInPeriod = transactions.filter((t) => inRange(t.createdAt, resolved.from, resolved.to));
    const paymentsInPeriod = payments.filter((p) => inRange(p.createdAt, resolved.from, resolved.to));
    const wholesaleInPeriod = wholesaleOrders.filter((w) => inRange(w.createdAt, resolved.from, resolved.to));

    // Merchant & Store metrics
    const activeCount = activeStores.filter((s) => String(s.status).toUpperCase() === StoreStatus.ACTIVE).length;
    const trialCount = activeStores.filter((s) => String(s.status).toUpperCase() === StoreStatus.TRIAL).length;
    const pendingCount = activeStores.filter((s) => String(s.status).toUpperCase() === StoreStatus.PENDING).length;
    const pastDueCount = activeStores.filter((s) => String(s.status).toUpperCase() === StoreStatus.PAST_DUE).length;
    const suspendedCount = activeStores.filter((s) => String(s.status).toUpperCase() === StoreStatus.SUSPENDED).length;
    const publishedStorefronts = activeStores.filter(
      (s) => s.isPublished !== false && String(s.status).toUpperCase() !== StoreStatus.SUSPENDED,
    ).length;
    const customDomainStores = activeStores.filter((s) => Boolean(s.customDomain)).length;

    // Subscription & SaaS Revenue metrics (strictly separated from merchant sales)
    const activeSubs = subscriptions.filter((sub) =>
      ['ACTIVE', 'TRIAL'].includes(String(sub.status || '').toUpperCase()),
    );
    const expiredSubs = subscriptions.filter((sub) =>
      ['EXPIRED', 'PAST_DUE', 'CANCELLED'].includes(String(sub.status || '').toUpperCase()),
    );
    const monthlyRecurringRevenue = activeSubs.reduce((sum, sub) => {
      const amt = Number(sub.amount || 0);
      return sum + (sub.billingCycle === 'yearly' ? amt / 12 : amt);
    }, 0);

    // Payments metrics
    const capturedPayments = paymentsInPeriod.filter(
      (p) => String(p.status).toUpperCase() === PaymentStatus.CAPTURED,
    );
    const failedPayments = paymentsInPeriod.filter(
      (p) => String(p.status).toUpperCase() === PaymentStatus.FAILED,
    );
    const pendingPayments = paymentsInPeriod.filter(
      (p) => String(p.status).toUpperCase() === PaymentStatus.PENDING,
    );
    const refundedPayments = paymentsInPeriod.filter((p) =>
      [PaymentStatus.REFUNDED, PaymentStatus.PARTIALLY_REFUNDED].includes(
        String(p.status).toUpperCase() as PaymentStatus,
      ),
    );
    const subscriptionPaymentsRevenue = capturedPayments
      .filter((p) => Boolean(p.subscriptionId))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalPaymentVolume = capturedPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalRefunds = refundedPayments.reduce(
      (sum, p) => sum + Number(p.refundedAmount || p.amount || 0),
      0,
    );

    // Commerce & Channel metrics
    const completedStatuses = new Set<string>([OrderStatus.COMPLETED, OrderStatus.DELIVERED]);
    const cancelledStatuses = new Set<string>([OrderStatus.CANCELLED, OrderStatus.VOIDED, OrderStatus.RETURNED]);
    const posTx = txInPeriod.filter((t) => String(t.channel || '').toUpperCase() === 'POS');
    const storefrontTx = txInPeriod.filter((t) => String(t.channel || '').toUpperCase() !== 'POS');

    const posSales = posTx
      .filter((t) => !cancelledStatuses.has(String(t.status).toUpperCase()))
      .reduce((sum, t) => sum + Number(t.totalAmount ?? t.amount ?? 0), 0);
    const storefrontSales = storefrontTx
      .filter((t) => !cancelledStatuses.has(String(t.status).toUpperCase()))
      .reduce((sum, t) => sum + Number(t.totalAmount ?? t.amount ?? 0), 0);
    const wholesaleGmv = wholesaleInPeriod
      .filter((w) => !cancelledStatuses.has(String(w.status || '').toUpperCase()))
      .reduce((sum, w) => sum + Number(w.totalAmount || 0), 0);
    const marketplaceCommissionRevenue = wholesaleInPeriod
      .filter((w) => !cancelledStatuses.has(String(w.status || '').toUpperCase()))
      .reduce((sum, w) => sum + Number(w.commissionAmount || 0), 0);
    const storeCommissionEarned = txInPeriod
      .filter((t) => !cancelledStatuses.has(String(t.status).toUpperCase()))
      .reduce((sum, t) => sum + Number(t.commissionEarned || 0), 0);

    const totalOrdersCount = txInPeriod.length + wholesaleInPeriod.length;
    const totalMerchantGmv = posSales + storefrontSales + wholesaleGmv;
    const avgOrderValue = totalOrdersCount > 0 ? totalMerchantGmv / totalOrdersCount : 0;

    // Plan distribution
    const planDistMap = new Map<string, number>();
    for (const s of activeStores) {
      const key = String(s.planCode || 'unassigned');
      planDistMap.set(key, (planDistMap.get(key) || 0) + 1);
    }
    const planDistribution = Array.from(planDistMap.entries())
      .map(([planCode, count]) => ({ planCode, count }))
      .sort((a, b) => b.count - a.count);

    // Daily trend buckets (up to 30 buckets)
    const trendMap = new Map<string, { date: string; gmv: number; orders: number; platformRevenue: number; newMerchants: number }>();
    for (const t of txInPeriod) {
      const day = String(t.createdAt || '').slice(0, 10);
      if (!day) continue;
      const cur = trendMap.get(day) || { date: day, gmv: 0, orders: 0, platformRevenue: 0, newMerchants: 0 };
      cur.gmv += Number(t.totalAmount ?? t.amount ?? 0);
      cur.orders += 1;
      cur.platformRevenue += Number(t.commissionEarned || 0);
      trendMap.set(day, cur);
    }
    for (const w of wholesaleInPeriod) {
      const day = String(w.createdAt || '').slice(0, 10);
      if (!day) continue;
      const cur = trendMap.get(day) || { date: day, gmv: 0, orders: 0, platformRevenue: 0, newMerchants: 0 };
      cur.gmv += Number(w.totalAmount || 0);
      cur.orders += 1;
      cur.platformRevenue += Number(w.commissionAmount || 0);
      trendMap.set(day, cur);
    }
    for (const s of storesInPeriod) {
      const day = String(s.createdAt || '').slice(0, 10);
      if (!day) continue;
      const cur = trendMap.get(day) || { date: day, gmv: 0, orders: 0, platformRevenue: 0, newMerchants: 0 };
      cur.newMerchants += 1;
      trendMap.set(day, cur);
    }
    const revenueTrend = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Operational Alerts (derived strictly from real data)
    const pendingSuppliers = suppliers.filter(
      (s) => String(s.verificationStatus || '').toUpperCase() === 'PENDING',
    ).length;
    const openDisputes = disputes.filter(
      (d) => !['RESOLVED', 'CLOSED', 'REJECTED'].includes(String(d.status || '').toUpperCase()),
    ).length;
    const openTickets = tickets.filter(
      (t) => !['RESOLVED', 'CLOSED'].includes(String(t.status || '').toUpperCase()),
    ).length;
    const openIncidents = incidents.filter(
      (i) => String(i.status || '').toUpperCase() !== 'RESOLVED',
    ).length;
    const failedWebhooks = webhooks.filter((w) => w.processed === false || Boolean(w.errorMessage)).length;
    const pendingApprovals = approvals.filter((a) => a.status === 'PENDING').length;
    const pendingRequests = requests.filter((r) => String(r.status || 'PENDING').toUpperCase() === 'PENDING').length;

    const alerts: Array<{
      id: string;
      severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
      titleEn: string;
      titleAr: string;
      count: number;
      href: string;
    }> = [];

    if (failedWebhooks > 0 || failedPayments.length > 0) {
      alerts.push({
        id: 'alert_payments',
        severity: failedWebhooks > 0 ? 'CRITICAL' : 'HIGH',
        titleEn: `${failedPayments.length} failed payments & ${failedWebhooks} webhook errors`,
        titleAr: `${failedPayments.length} دفعات فاشلة و ${failedWebhooks} أخطاء webhook`,
        count: failedPayments.length + failedWebhooks,
        href: '/admin/finance',
      });
    }
    if (pastDueCount > 0 || expiredSubs.length > 0) {
      alerts.push({
        id: 'alert_subscriptions',
        severity: 'HIGH',
        titleEn: `${pastDueCount} past-due stores & ${expiredSubs.length} expired/past-due subscriptions`,
        titleAr: `${pastDueCount} متاجر متأخرة السداد و ${expiredSubs.length} اشتراكات منتهية`,
        count: pastDueCount + expiredSubs.length,
        href: '/admin/subscriptions',
      });
    }
    if (pendingSuppliers > 0 || openDisputes > 0) {
      alerts.push({
        id: 'alert_marketplace',
        severity: openDisputes > 0 ? 'HIGH' : 'MEDIUM',
        titleEn: `${pendingSuppliers} suppliers awaiting verification & ${openDisputes} open B2B disputes`,
        titleAr: `${pendingSuppliers} موردين بانتظار التوثيق و ${openDisputes} نزاعات مفتوحة`,
        count: pendingSuppliers + openDisputes,
        href: '/admin/marketplace',
      });
    }
    if (openIncidents > 0) {
      alerts.push({
        id: 'alert_incidents',
        severity: 'CRITICAL',
        titleEn: `${openIncidents} active operational incidents require attention`,
        titleAr: `${openIncidents} حوادث تشغيلية نشطة تتطلب المتابعة`,
        count: openIncidents,
        href: '/admin/system',
      });
    }
    if (openTickets > 0 || pendingRequests > 0) {
      alerts.push({
        id: 'alert_support',
        severity: 'MEDIUM',
        titleEn: `${openTickets} open support tickets & ${pendingRequests} pending enterprise leads`,
        titleAr: `${openTickets} تذاكر دعم مفتوحة و ${pendingRequests} طلبات انضمام معلقة`,
        count: openTickets + pendingRequests,
        href: '/admin/operations',
      });
    }
    if (pendingApprovals > 0) {
      alerts.push({
        id: 'alert_approvals',
        severity: 'HIGH',
        titleEn: `${pendingApprovals} sensitive actions awaiting dual-control approval`,
        titleAr: `${pendingApprovals} إجراءات حساسة بانتظار الاعتماد`,
        count: pendingApprovals,
        href: '/admin/security',
      });
    }

    const result = {
      // Backwards-compatible flat keys for legacy callers
      totalStores: activeStores.length,
      activeCount,
      trialCount,
      pendingCount,
      suspendedCount: suspendedCount + pastDueCount,
      totalGmv: totalMerchantGmv || activeStores.reduce((acc, s) => acc + Number(s.gmv30d || 0), 0),
      totalOrders: totalOrdersCount || activeStores.reduce((acc, s) => acc + Number(s.orders30d || 0), 0),
      totalPosNodes: posNodes.length,
      pendingRequests,

      // Structured Enterprise Executive KPIs
      period: {
        preset: resolved.label,
        from: resolved.from.toISOString(),
        to: resolved.to.toISOString(),
      },
      generatedAt: new Date().toISOString(),
      currency: 'EGP',
      merchants: {
        total: activeStores.length,
        active: activeCount,
        trial: trialCount,
        pendingVerification: pendingCount,
        pastDue: pastDueCount,
        suspended: suspendedCount,
        newlyRegistered: storesInPeriod.length,
        expiredSubscriptions: expiredSubs.length,
      },
      stores: {
        total: activeStores.length,
        active: activeCount,
        publishedStorefronts,
        disabledStorefronts: activeStores.length - publishedStorefronts,
        customDomains: customDomainStores,
        activePosNodes: posNodes.filter((n) => String(n.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length,
        totalPosNodes: posNodes.length,
      },
      financial: {
        monthlyRecurringRevenue: Number(monthlyRecurringRevenue.toFixed(2)),
        subscriptionRevenueCollected: Number(subscriptionPaymentsRevenue.toFixed(2)),
        marketplaceCommissionRevenue: Number(marketplaceCommissionRevenue.toFixed(2)),
        storeCommissionRevenue: Number(storeCommissionEarned.toFixed(2)),
        totalPlatformRevenue: Number(
          (subscriptionPaymentsRevenue + marketplaceCommissionRevenue + storeCommissionEarned).toFixed(2),
        ),
        totalMerchantGmv: Number(totalMerchantGmv.toFixed(2)),
        totalPaymentVolume: Number(totalPaymentVolume.toFixed(2)),
        successfulPaymentsCount: capturedPayments.length,
        failedPaymentsCount: failedPayments.length,
        pendingPaymentsCount: pendingPayments.length,
        refundsTotal: Number(totalRefunds.toFixed(2)),
        refundsCount: refundedPayments.length,
      },
      commerce: {
        totalOrders: totalOrdersCount,
        completedOrders: txInPeriod.filter((t) => completedStatuses.has(String(t.status).toUpperCase())).length,
        pendingOrders: txInPeriod.filter((t) => String(t.status).toUpperCase() === OrderStatus.PENDING).length,
        cancelledOrders: txInPeriod.filter((t) => cancelledStatuses.has(String(t.status).toUpperCase())).length,
        posSales: Number(posSales.toFixed(2)),
        posOrdersCount: posTx.length,
        storefrontSales: Number(storefrontSales.toFixed(2)),
        storefrontOrdersCount: storefrontTx.length,
        wholesaleSales: Number(wholesaleGmv.toFixed(2)),
        wholesaleOrdersCount: wholesaleInPeriod.length,
        averageOrderValue: Number(avgOrderValue.toFixed(2)),
      },
      charts: {
        revenueTrend,
        planDistribution,
        ordersByChannel: [
          { channel: 'POS', orders: posTx.length, sales: Number(posSales.toFixed(2)) },
          { channel: 'STOREFRONT', orders: storefrontTx.length, sales: Number(storefrontSales.toFixed(2)) },
          { channel: 'MARKETPLACE', orders: wholesaleInPeriod.length, sales: Number(wholesaleGmv.toFixed(2)) },
        ],
        paymentsByStatus: [
          { status: 'CAPTURED', count: capturedPayments.length },
          { status: 'PENDING', count: pendingPayments.length },
          { status: 'FAILED', count: failedPayments.length },
          { status: 'REFUNDED', count: refundedPayments.length },
        ],
      },
      alerts,
    };

    await this.cache.set(cacheKey, result, 45);
    return { ...result, fromCache: false };
  }
}
