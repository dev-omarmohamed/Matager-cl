import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  EcosystemCommissionRuleDocument,
  EcosystemPayoutDocument,
  EcosystemRevenueLedgerDocument,
} from '../ecosystem.types';
import { AdminReviewPayoutDto, AdminUpsertCommissionRuleDto, RequestPayoutDto } from '../dto/ecosystem.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

export const DEFAULT_PLATFORM_COMMISSION_PERCENT = 15;

@Injectable()
export class MonetizationService {
  constructor(private readonly firestore: FirestoreService) {}

  /**
   * Resolves effective commission rate with strict priority:
   * PROMOTIONAL (if active & unexpired) -> DEVELOPER -> CATEGORY -> GLOBAL -> default 15%.
   */
  async resolveCommissionRate(params: {
    developerId: string;
    category?: string;
  }): Promise<number> {
    const rules = await this.firestore.query<EcosystemCommissionRuleDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_COMMISSION_RULES,
      { filters: [{ field: 'active', op: '==', value: true }], limit: 100 },
    );

    const nowMs = Date.now();
    const valid = rules.filter((r) => !r.validUntil || new Date(r.validUntil).getTime() > nowMs);

    const promo = valid.find(
      (r) =>
        r.scope === 'PROMOTIONAL' &&
        (!r.targetKey || r.targetKey === params.developerId || r.targetKey === params.category),
    );
    if (promo) return promo.commissionRatePercent;

    const devRule = valid.find(
      (r) => r.scope === 'DEVELOPER' && r.targetKey === params.developerId,
    );
    if (devRule) return devRule.commissionRatePercent;

    if (params.category) {
      const catRule = valid.find(
        (r) => r.scope === 'CATEGORY' && r.targetKey === params.category,
      );
      if (catRule) return catRule.commissionRatePercent;
    }

    const globalRule = valid.find((r) => r.scope === 'GLOBAL');
    if (globalRule) return globalRule.commissionRatePercent;

    return DEFAULT_PLATFORM_COMMISSION_PERCENT;
  }

  /**
   * Decimal-safe integer piastre calculation for revenue sharing.
   */
  computeSplitPiastres(grossEgp: number, commissionRatePercent: number): {
    grossAmountPiastres: number;
    platformCommissionPiastres: number;
    netDeveloperPiastres: number;
  } {
    const grossAmountPiastres = Math.round(grossEgp * 100);
    const platformCommissionPiastres = Math.round(
      (grossAmountPiastres * commissionRatePercent) / 100,
    );
    const netDeveloperPiastres = grossAmountPiastres - platformCommissionPiastres;
    return { grossAmountPiastres, platformCommissionPiastres, netDeveloperPiastres };
  }

  async recordRevenueEvent(params: {
    developerId: string;
    appId?: string | null;
    serviceOrderId?: string | null;
    storeId: string;
    category?: string;
    type: EcosystemRevenueLedgerDocument['type'];
    grossEgp: number;
    currency?: string;
    referenceId?: string;
  }): Promise<EcosystemRevenueLedgerDocument> {
    if (params.grossEgp <= 0) {
      throw new BadRequestException('Revenue amount must be positive');
    }
    const rate = await this.resolveCommissionRate({
      developerId: params.developerId,
      category: params.category,
    });
    const split = this.computeSplitPiastres(params.grossEgp, rate);
    const id = genId('rev');

    return this.firestore.create<EcosystemRevenueLedgerDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_REVENUE_LEDGER,
      {
        id,
        developerId: params.developerId,
        appId: params.appId || null,
        serviceOrderId: params.serviceOrderId || null,
        storeId: params.storeId,
        type: params.type,
        grossAmountPiastres: split.grossAmountPiastres,
        commissionRatePercent: rate,
        platformCommissionPiastres: split.platformCommissionPiastres,
        netDeveloperPiastres: split.netDeveloperPiastres,
        currency: params.currency || 'EGP',
        status: 'AVAILABLE',
        referenceId: params.referenceId || null,
      } as EcosystemRevenueLedgerDocument,
      id,
    );
  }

  async getDeveloperFinancialSummary(developerId: string) {
    const [ledger, payouts] = await Promise.all([
      this.firestore.query<EcosystemRevenueLedgerDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_REVENUE_LEDGER,
        { filters: [{ field: 'developerId', op: '==', value: developerId }], limit: 250 },
      ),
      this.firestore.query<EcosystemPayoutDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
        { filters: [{ field: 'developerId', op: '==', value: developerId }], limit: 100 },
      ),
    ]);

    const grossPiastres = ledger.reduce((s, r) => s + r.grossAmountPiastres, 0);
    const commissionPiastres = ledger.reduce((s, r) => s + r.platformCommissionPiastres, 0);
    const netPiastres = ledger.reduce((s, r) => s + r.netDeveloperPiastres, 0);
    const refundedPiastres = ledger
      .filter((r) => r.type === 'REFUND_ADJUSTMENT' || r.status === 'REFUNDED')
      .reduce((s, r) => s + Math.abs(r.netDeveloperPiastres), 0);

    const paidOrPendingPayoutsPiastres = payouts
      .filter((p) => p.status !== 'REJECTED')
      .reduce((s, p) => s + p.amountPiastres, 0);

    const availableBalancePiastres = Math.max(0, netPiastres - paidOrPendingPayoutsPiastres);

    return {
      grossRevenueEgp: Number((grossPiastres / 100).toFixed(2)),
      platformCommissionEgp: Number((commissionPiastres / 100).toFixed(2)),
      netEarningsEgp: Number((netPiastres / 100).toFixed(2)),
      refundAdjustmentsEgp: Number((refundedPiastres / 100).toFixed(2)),
      availableBalanceEgp: Number((availableBalancePiastres / 100).toFixed(2)),
      totalPaidOutEgp: Number(
        (
          payouts
            .filter((p) => p.status === 'PAID')
            .reduce((s, p) => s + p.amountPiastres, 0) / 100
        ).toFixed(2),
      ),
      transactions: ledger.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      payouts: payouts.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    };
  }

  async requestPayout(developerId: string, dto: RequestPayoutDto): Promise<EcosystemPayoutDocument> {
    const summary = await this.getDeveloperFinancialSummary(developerId);
    const requestedPiastres = Math.round(dto.amountEgp * 100);
    const availablePiastres = Math.round(summary.availableBalanceEgp * 100);

    if (requestedPiastres > availablePiastres) {
      throw new BadRequestException(
        `Requested payout (${dto.amountEgp} EGP) exceeds available balance (${summary.availableBalanceEgp} EGP)`,
      );
    }

    const id = genId('pay');
    return this.firestore.create<EcosystemPayoutDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
      {
        id,
        developerId,
        amountPiastres: requestedPiastres,
        currency: 'EGP',
        method: dto.method,
        status: 'REQUESTED',
        reviewedBy: null,
        reviewedAt: null,
        payoutReference: null,
        notes: dto.notes?.trim() || null,
      } as EcosystemPayoutDocument,
      id,
    );
  }

  async listCommissionRules() {
    return this.firestore.query<EcosystemCommissionRuleDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_COMMISSION_RULES,
      { limit: 100 },
    );
  }

  async upsertCommissionRule(
    actorId: string,
    dto: AdminUpsertCommissionRuleDto,
  ): Promise<EcosystemCommissionRuleDocument> {
    const id = genId('comm');
    const rule = await this.firestore.create<EcosystemCommissionRuleDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_COMMISSION_RULES,
      {
        id,
        scope: dto.scope,
        targetKey: dto.targetKey?.trim() || null,
        commissionRatePercent: dto.commissionRatePercent,
        active: dto.active,
        validUntil: dto.validUntil || null,
        updatedBy: actorId,
      } as EcosystemCommissionRuleDocument,
      id,
    );

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId,
      action: 'ECOSYSTEM_COMMISSION_RULE_UPSERTED',
      entityType: 'EcosystemCommissionRule',
      entityId: id,
      metadata: { scope: dto.scope, targetKey: dto.targetKey, rate: dto.commissionRatePercent },
    });

    return rule;
  }

  async reviewPayout(
    actorId: string,
    payoutId: string,
    dto: AdminReviewPayoutDto,
  ): Promise<EcosystemPayoutDocument> {
    const payout = await this.firestore.getById<EcosystemPayoutDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
      payoutId,
    );
    if (!payout) throw new NotFoundException('Payout request not found');
    if (payout.status === 'PAID' || payout.status === 'REJECTED') {
      throw new BadRequestException(`Payout is already in terminal state ${payout.status}`);
    }

    await this.firestore.update<EcosystemPayoutDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
      payoutId,
      {
        status: dto.status,
        reviewedBy: actorId,
        reviewedAt: new Date().toISOString(),
        payoutReference: dto.payoutReference?.trim() || payout.payoutReference,
        notes: dto.notes?.trim() || payout.notes,
      },
    );

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId,
      action: 'ECOSYSTEM_PAYOUT_REVIEWED',
      entityType: 'EcosystemPayout',
      entityId: payoutId,
      metadata: { status: dto.status, payoutReference: dto.payoutReference },
    });

    return (await this.firestore.getById<EcosystemPayoutDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
      payoutId,
    ))!;
  }
}
