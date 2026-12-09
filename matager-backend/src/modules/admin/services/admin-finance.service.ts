import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FIRESTORE_COLLECTIONS,
  PaymentStatus,
} from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { PaymentsService } from '../../payments/payments.service';
import { AdminAuditService } from './admin-audit.service';
import {
  AdminApprovalDoc,
  CommissionRuleDoc,
  FinancialAdjustmentDoc,
  PaginatedResult,
  PaymentDoc,
  PaymentWebhookDoc,
  PlatformSettingDoc,
  StoreDoc,
  TransactionDoc,
} from '../admin.types';
import {
  AdminRefundDto,
  CreateCommissionRuleDto,
  CreateFinancialAdjustmentDto,
  ResolveReconciliationDto,
} from '../dto/admin.dto';

@Injectable()
export class AdminFinanceService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly paymentsService: PaymentsService,
    private readonly audit: AdminAuditService,
  ) {}

  private async getThresholds(): Promise<{ refundThreshold: number; adjustmentThreshold: number }> {
    const settings = await this.firestore.getById<PlatformSettingDoc>(
      FIRESTORE_COLLECTIONS.PLATFORM_SETTINGS,
      'default',
    );
    return {
      refundThreshold: Number(settings?.refundApprovalThresholdEgp ?? 5000),
      adjustmentThreshold: Number(settings?.adjustmentApprovalThresholdEgp ?? 2500),
    };
  }

  async listPayments(query: {
    storeId?: string;
    provider?: string;
    status?: string;
    search?: string;
    minAmount?: number;
    maxAmount?: number;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<PaymentDoc & { storeName?: string }>> {
    const [payments, stores] = await Promise.all([
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 }),
      this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 }),
    ]);

    const storeMap = new Map<string, string>();
    for (const s of stores) storeMap.set(s.id, s.name);

    let list = payments.map((p) => ({
      ...p,
      storeName: p.storeId ? storeMap.get(p.storeId) || p.storeId : 'Platform',
    }));

    if (query.storeId) list = list.filter((p) => p.storeId === query.storeId);
    if (query.provider && query.provider !== 'all') {
      list = list.filter((p) => String(p.provider || '').toUpperCase() === query.provider!.toUpperCase());
    }
    if (query.status && query.status !== 'all') {
      list = list.filter((p) => String(p.status || '').toUpperCase() === query.status!.toUpperCase());
    }
    if (query.minAmount !== undefined && !Number.isNaN(Number(query.minAmount))) {
      list = list.filter((p) => Number(p.amount || 0) >= Number(query.minAmount));
    }
    if (query.maxAmount !== undefined && !Number.isNaN(Number(query.maxAmount))) {
      list = list.filter((p) => Number(p.amount || 0) <= Number(query.maxAmount));
    }
    if (query.from) {
      const f = new Date(query.from).getTime();
      if (!Number.isNaN(f)) list = list.filter((p) => new Date(p.createdAt || 0).getTime() >= f);
    }
    if (query.to) {
      const t = new Date(query.to).getTime();
      if (!Number.isNaN(t)) list = list.filter((p) => new Date(p.createdAt || 0).getTime() <= t);
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          String(p.id || '').toLowerCase().includes(q) ||
          String(p.orderNumber || '').toLowerCase().includes(q) ||
          String(p.gatewayTransactionId || '').toLowerCase().includes(q) ||
          String(p.storeName || '').toLowerCase().includes(q),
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

  async listKashierWebhooks(limit = 100): Promise<PaymentWebhookDoc[]> {
    const events = await this.firestore.query<PaymentWebhookDoc>(
      FIRESTORE_COLLECTIONS.PAYMENT_WEBHOOKS,
      { limit: Math.min(300, limit) },
    );
    return events.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async getReconciliationReport() {
    const [payments, webhooks] = await Promise.all([
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 }),
      this.firestore.query<PaymentWebhookDoc>(FIRESTORE_COLLECTIONS.PAYMENT_WEBHOOKS, { limit: 500 }),
    ]);

    const webhooksByPayment = new Map<string, PaymentWebhookDoc[]>();
    for (const w of webhooks) {
      const key = w.paymentId || w.orderId || '';
      if (!key) continue;
      const arr = webhooksByPayment.get(key) || [];
      arr.push(w);
      webhooksByPayment.set(key, arr);
    }

    const refCounts = new Map<string, number>();
    for (const p of payments) {
      if (p.gatewayTransactionId) {
        refCounts.set(p.gatewayTransactionId, (refCounts.get(p.gatewayTransactionId) || 0) + 1);
      }
    }

    const now = Date.now();
    const discrepancies: Array<{
      paymentId: string;
      storeId: string | null;
      orderNumber: string | null;
      amount: number;
      currency: string;
      paymentStatus: string;
      issueType: string;
      explanation: string;
      reconciliationStatus: string;
      reconciliationNotes: string | null;
      createdAt: string | null;
    }> = [];

    for (const p of payments) {
      const status = String(p.status || '').toUpperCase();
      const matchedHooks = [
        ...(webhooksByPayment.get(p.id) || []),
        ...(p.orderId ? webhooksByPayment.get(p.orderId) || [] : []),
      ];

      if (p.gatewayTransactionId && (refCounts.get(p.gatewayTransactionId) || 0) > 1) {
        discrepancies.push({
          paymentId: p.id,
          storeId: p.storeId || null,
          orderNumber: p.orderNumber || null,
          amount: Number(p.amount || 0),
          currency: p.currency || 'EGP',
          paymentStatus: status,
          issueType: 'DUPLICATE_GATEWAY_REFERENCE',
          explanation: `Duplicate gatewayTransactionId "${p.gatewayTransactionId}" detected across multiple payment records.`,
          reconciliationStatus: p.reconciliationStatus || 'DISCREPANCY',
          reconciliationNotes: p.reconciliationNotes || null,
          createdAt: p.createdAt || null,
        });
      }

      if (
        String(p.provider || '').toUpperCase() === 'KASHIER' &&
        status === PaymentStatus.CAPTURED &&
        matchedHooks.length === 0
      ) {
        discrepancies.push({
          paymentId: p.id,
          storeId: p.storeId || null,
          orderNumber: p.orderNumber || null,
          amount: Number(p.amount || 0),
          currency: p.currency || 'EGP',
          paymentStatus: status,
          issueType: 'MISSING_GATEWAY_WEBHOOK',
          explanation: 'Kashier payment marked CAPTURED without a matching verified PaymentWebhookEvent record.',
          reconciliationStatus: p.reconciliationStatus || 'DISCREPANCY',
          reconciliationNotes: p.reconciliationNotes || null,
          createdAt: p.createdAt || null,
        });
      }

      const amountMismatchHook = matchedHooks.find(
        (h) => h.amount !== undefined && Math.abs(Number(h.amount) - Number(p.amount || 0)) > 0.01,
      );
      if (amountMismatchHook) {
        discrepancies.push({
          paymentId: p.id,
          storeId: p.storeId || null,
          orderNumber: p.orderNumber || null,
          amount: Number(p.amount || 0),
          currency: p.currency || 'EGP',
          paymentStatus: status,
          issueType: 'AMOUNT_MISMATCH',
          explanation: `Internal amount (${p.amount}) differs from webhook amount (${amountMismatchHook.amount}).`,
          reconciliationStatus: p.reconciliationStatus || 'DISCREPANCY',
          reconciliationNotes: p.reconciliationNotes || null,
          createdAt: p.createdAt || null,
        });
      }

      const ageHours = p.createdAt ? (now - new Date(p.createdAt).getTime()) / (1000 * 60 * 60) : 0;
      if (status === PaymentStatus.PENDING && ageHours > 24) {
        discrepancies.push({
          paymentId: p.id,
          storeId: p.storeId || null,
          orderNumber: p.orderNumber || null,
          amount: Number(p.amount || 0),
          currency: p.currency || 'EGP',
          paymentStatus: status,
          issueType: 'STALE_PENDING_PAYMENT',
          explanation: `Payment has remained PENDING for ${Math.round(ageHours)} hours (>24h threshold).`,
          reconciliationStatus: p.reconciliationStatus || 'PENDING',
          reconciliationNotes: p.reconciliationNotes || null,
          createdAt: p.createdAt || null,
        });
      }
    }

    return {
      summary: {
        totalPaymentsChecked: payments.length,
        totalWebhooksChecked: webhooks.length,
        discrepanciesCount: discrepancies.length,
        unresolvedCount: discrepancies.filter((d) => d.reconciliationStatus !== 'RESOLVED' && d.reconciliationStatus !== 'MATCHED').length,
      },
      discrepancies,
    };
  }

  async resolveReconciliation(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: ResolveReconciliationDto,
  ) {
    const payment = await this.firestore.getById<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId);
    if (!payment) throw new NotFoundException('Payment not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId, {
      reconciliationStatus: dto.status,
      reconciliationNotes: dto.notes.trim(),
    });

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_RESOLVE_RECONCILIATION',
      entityType: 'Payment',
      entityId: paymentId,
      targetStoreId: payment.storeId || null,
      reason: dto.notes.trim(),
      details: { reconciliationStatus: dto.status },
    });

    return this.firestore.getById<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId);
  }

  async initiateRefund(actor: AuthenticatedUser, paymentId: string, dto: AdminRefundDto) {
    const payment = await this.firestore.getById<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId);
    if (!payment) throw new NotFoundException('Payment not found');

    const refundAmount = dto.amount !== undefined ? Number(dto.amount) : Number(payment.amount || 0);
    if (refundAmount <= 0 || refundAmount > Number(payment.amount || 0)) {
      throw new BadRequestException('Refund amount must be positive and cannot exceed original payment amount');
    }

    const { refundThreshold } = await this.getThresholds();
    if (refundAmount >= refundThreshold) {
      const approval = (await this.firestore.create(FIRESTORE_COLLECTIONS.ADMIN_APPROVALS, {
        actionType: 'PAYMENT_REFUND',
        status: 'PENDING',
        requestedBy: actor.id,
        requestedByName: actor.name,
        targetStoreId: payment.storeId || null,
        entityId: payment.id,
        amount: refundAmount,
        currency: payment.currency || 'EGP',
        reason: dto.reason.trim(),
        payload: { paymentId: payment.id, amount: refundAmount, reason: dto.reason.trim() },
      })) as AdminApprovalDoc;

      await this.audit.recordAudit({
        actor,
        action: 'ADMIN_REQUEST_REFUND_APPROVAL',
        entityType: 'AdminApproval',
        entityId: approval.id,
        targetStoreId: payment.storeId || null,
        reason: dto.reason.trim(),
        details: { paymentId: payment.id, refundAmount, threshold: refundThreshold },
      });

      return {
        requiresApproval: true,
        approval,
        message: `Refund of ${refundAmount} ${payment.currency || 'EGP'} exceeds the ${refundThreshold} EGP dual-control threshold and has been queued for approval.`,
      };
    }

    const result = await this.paymentsService.refundPayment(actor, paymentId);
    await this.firestore.update(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId, {
      refundedAmount: refundAmount,
      refundReason: dto.reason.trim(),
      refundedAt: new Date().toISOString(),
    });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_EXECUTE_REFUND',
      entityType: 'Payment',
      entityId: paymentId,
      targetStoreId: payment.storeId || null,
      reason: dto.reason.trim(),
      details: { refundAmount, currency: payment.currency || 'EGP' },
    });
    return { requiresApproval: false, refund: result };
  }

  async listFinancialAdjustments(): Promise<FinancialAdjustmentDoc[]> {
    const items = await this.firestore.query<FinancialAdjustmentDoc>(
      FIRESTORE_COLLECTIONS.FINANCIAL_ADJUSTMENTS,
      { limit: 200 },
    );
    return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async createFinancialAdjustment(actor: AuthenticatedUser, dto: CreateFinancialAdjustmentDto) {
    const store = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, dto.storeId);
    if (!store || store.deletedAt) throw new NotFoundException('Target store not found');

    const { adjustmentThreshold } = await this.getThresholds();
    const requiresApproval = dto.amount >= adjustmentThreshold;
    const referenceNumber = `ADJ-${Date.now().toString(36).toUpperCase()}`;

    const adjustment = (await this.firestore.create(FIRESTORE_COLLECTIONS.FINANCIAL_ADJUSTMENTS, {
      referenceNumber,
      storeId: store.id,
      storeName: store.name,
      type: dto.type,
      amount: dto.amount,
      currency: dto.currency || store.currency || 'EGP',
      reason: dto.reason.trim(),
      supportingReference: dto.supportingReference?.trim() || null,
      status: requiresApproval ? 'PENDING_APPROVAL' : 'APPLIED',
      createdBy: actor.id,
      approvedBy: requiresApproval ? null : actor.id,
    })) as FinancialAdjustmentDoc;

    if (requiresApproval) {
      await this.firestore.create(FIRESTORE_COLLECTIONS.ADMIN_APPROVALS, {
        actionType: 'FINANCIAL_ADJUSTMENT',
        status: 'PENDING',
        requestedBy: actor.id,
        requestedByName: actor.name,
        targetStoreId: store.id,
        entityId: adjustment.id,
        amount: dto.amount,
        currency: adjustment.currency,
        reason: dto.reason.trim(),
        payload: { adjustmentId: adjustment.id, referenceNumber },
      });
    }

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_FINANCIAL_ADJUSTMENT',
      entityType: 'FinancialAdjustment',
      entityId: adjustment.id,
      targetStoreId: store.id,
      reason: dto.reason.trim(),
      details: { referenceNumber, type: dto.type, amount: dto.amount, requiresApproval },
    });

    return adjustment;
  }

  async listCommissionRules(): Promise<CommissionRuleDoc[]> {
    const rules = await this.firestore.query<CommissionRuleDoc>(
      FIRESTORE_COLLECTIONS.COMMISSION_RULES,
      { limit: 100 },
    );
    return rules
      .filter((r) => !r.deletedAt)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async createCommissionRule(actor: AuthenticatedUser, dto: CreateCommissionRuleDto) {
    const rule = (await this.firestore.create(FIRESTORE_COLLECTIONS.COMMISSION_RULES, {
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      scope: dto.scope,
      targetId: dto.targetId || null,
      ratePercent: dto.ratePercent,
      minCommissionEgp: dto.minCommissionEgp ?? null,
      maxCommissionEgp: dto.maxCommissionEgp ?? null,
      effectiveFrom: dto.effectiveFrom,
      effectiveTo: dto.effectiveTo || null,
      isActive: dto.isActive ?? true,
      createdBy: actor.id,
      deletedAt: null,
    })) as CommissionRuleDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_COMMISSION_RULE',
      entityType: 'CommissionRule',
      entityId: rule.id,
      details: { scope: dto.scope, ratePercent: dto.ratePercent, effectiveFrom: dto.effectiveFrom },
    });
    return rule;
  }

  async getRevenueBreakdown() {
    const [payments, transactions, wholesaleOrders, adjustments] = await Promise.all([
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 }),
      this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 500 }),
      this.firestore.query<{
        id: string;
        totalAmount?: number;
        commissionAmount?: number;
        supplierPayoutAmount?: number;
        status?: string;
      }>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, { limit: 500 }),
      this.firestore.query<FinancialAdjustmentDoc>(FIRESTORE_COLLECTIONS.FINANCIAL_ADJUSTMENTS, { limit: 200 }),
    ]);

    const captured = payments.filter((p) => String(p.status).toUpperCase() === PaymentStatus.CAPTURED);
    const subscriptionRevenue = captured
      .filter((p) => Boolean(p.subscriptionId))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const gatewayFees = captured.reduce((s, p) => s + Number(p.gatewayFee || 0), 0);
    const refundsTotal = payments
      .filter((p) => ['REFUNDED', 'PARTIALLY_REFUNDED'].includes(String(p.status).toUpperCase()))
      .reduce((s, p) => s + Number(p.refundedAmount || p.amount || 0), 0);

    const merchantSalesGross = transactions.reduce((s, t) => s + Number(t.totalAmount ?? t.amount ?? 0), 0);
    const storeCommissions = transactions.reduce((s, t) => s + Number(t.commissionEarned || 0), 0);
    const taxCollectedByMerchants = transactions.reduce((s, t) => s + Number(t.taxAmount || 0), 0);

    const marketplaceGmv = wholesaleOrders.reduce((s, w) => s + Number(w.totalAmount || 0), 0);
    const marketplaceCommissions = wholesaleOrders.reduce((s, w) => s + Number(w.commissionAmount || 0), 0);
    const supplierPayables = wholesaleOrders.reduce(
      (s, w) => s + Number(w.supplierPayoutAmount ?? Math.max(0, Number(w.totalAmount || 0) - Number(w.commissionAmount || 0))),
      0,
    );

    const appliedAdjustmentsNet = adjustments
      .filter((a) => a.status === 'APPLIED')
      .reduce((s, a) => s + (a.type === 'CREDIT' || a.type === 'FEE_WAIVER' ? -Number(a.amount) : Number(a.amount)), 0);

    return {
      currency: 'EGP',
      platformRevenue: {
        saasSubscriptions: Number(subscriptionRevenue.toFixed(2)),
        marketplaceCommissions: Number(marketplaceCommissions.toFixed(2)),
        storeCommissions: Number(storeCommissions.toFixed(2)),
        netAdjustments: Number(appliedAdjustmentsNet.toFixed(2)),
        totalPlatformRevenue: Number(
          (subscriptionRevenue + marketplaceCommissions + storeCommissions + appliedAdjustmentsNet).toFixed(2),
        ),
      },
      ecosystemVolume: {
        merchantRetailSales: Number(merchantSalesGross.toFixed(2)),
        marketplaceTransactionValue: Number(marketplaceGmv.toFixed(2)),
        supplierPayableAmounts: Number(supplierPayables.toFixed(2)),
        merchantTaxesCollected: Number(taxCollectedByMerchants.toFixed(2)),
        gatewayFees: Number(gatewayFees.toFixed(2)),
        refundsTotal: Number(refundsTotal.toFixed(2)),
      },
    };
  }
}
