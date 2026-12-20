import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { sha256Hex } from '../../../common/utils/crypto.util';
import {
  AffiliateDocument,
  AffiliateEventDocument,
  AffiliateProgramDocument,
} from '../marketing.types';
import { CreateAffiliateProgramDto, InviteAffiliateDto } from '../dto/marketing.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

@Injectable()
export class MarketingAffiliatesService {
  constructor(private readonly firestore: FirestoreService) {}

  async createProgram(
    storeId: string,
    dto: CreateAffiliateProgramDto,
  ): Promise<AffiliateProgramDocument> {
    if (dto.commissionType === 'PERCENTAGE' && dto.commissionValue > 60) {
      throw new BadRequestException('Percentage affiliate commission cannot exceed 60%');
    }
    const id = genId('affp');
    return this.firestore.create<AffiliateProgramDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_PROGRAMS,
      {
        id,
        storeId,
        nameEn: dto.nameEn.trim(),
        nameAr: dto.nameAr.trim(),
        commissionType: dto.commissionType,
        commissionValue: dto.commissionValue,
        cookieWindowDays: dto.cookieWindowDays ?? 30,
        minPayoutEgp: dto.minPayoutEgp ?? 100,
        active: true,
      } as AffiliateProgramDocument,
      id,
    );
  }

  async listPrograms(storeId: string) {
    return this.firestore.query<AffiliateProgramDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_PROGRAMS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 50 },
    );
  }

  async inviteAffiliate(storeId: string, dto: InviteAffiliateDto): Promise<AffiliateDocument> {
    const program = await this.firestore.getById<AffiliateProgramDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_PROGRAMS,
      dto.programId,
    );
    if (!program || program.storeId !== storeId) {
      throw new NotFoundException('Affiliate program not found');
    }

    const existing = await this.firestore.query<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 200 },
    );
    const email = dto.email.trim().toLowerCase();
    if (existing.some((a) => a.email === email && a.programId === dto.programId)) {
      throw new ConflictException('Affiliate already enrolled in this program');
    }

    const referralCode = `${dto.name
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 6)
      .toUpperCase() || 'REF'}${randomBytes(2).toString('hex').toUpperCase()}`;

    const id = genId('aff');
    return this.firestore.create<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      {
        id,
        storeId,
        programId: dto.programId,
        name: dto.name.trim(),
        email,
        referralCode,
        linkedPromoCode: dto.linkedPromoCode?.trim().toUpperCase() || null,
        status: 'ACTIVE',
        clicksCount: 0,
        ordersCount: 0,
        attributedRevenueEgp: 0,
        pendingCommissionPiastres: 0,
        approvedCommissionPiastres: 0,
        paidCommissionPiastres: 0,
      } as AffiliateDocument,
      id,
    );
  }

  async listAffiliates(storeId: string) {
    const items = await this.firestore.query<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 200 },
    );
    return items.sort((a, b) => (b.attributedRevenueEgp || 0) - (a.attributedRevenueEgp || 0));
  }

  async recordClick(storeId: string, referralCode: string, ipAddress?: string) {
    const affiliates = await this.firestore.query<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 200 },
    );
    const aff = affiliates.find(
      (a) => a.referralCode.toUpperCase() === referralCode.trim().toUpperCase() && a.status === 'ACTIVE',
    );
    if (!aff) return { tracked: false };

    const id = genId('affe');
    await this.firestore.create<AffiliateEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_EVENTS,
      {
        id,
        storeId,
        affiliateId: aff.id,
        referralCode: aff.referralCode,
        eventType: 'CLICK',
        status: 'RECORDED',
        ipHash: ipAddress ? sha256Hex(ipAddress) : null,
      } as AffiliateEventDocument,
      id,
    );

    await this.firestore.update<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      aff.id,
      { clicksCount: (aff.clicksCount || 0) + 1 },
    );

    return { tracked: true, affiliateId: aff.id, referralCode: aff.referralCode };
  }

  /**
   * Attributes a verified order conversion to an affiliate with self-referral fraud guard.
   * Commissions start in PENDING_APPROVAL and are NEVER auto-paid without merchant verification.
   */
  async recordConversion(params: {
    storeId: string;
    referralCode: string;
    orderId: string;
    orderAmountEgp: number;
    customerEmail?: string;
  }) {
    const affiliates = await this.firestore.query<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      { filters: [{ field: 'storeId', op: '==', value: params.storeId }], limit: 200 },
    );
    const aff = affiliates.find(
      (a) =>
        a.referralCode.toUpperCase() === params.referralCode.trim().toUpperCase() &&
        a.status === 'ACTIVE',
    );
    if (!aff) return null;

    const program = await this.firestore.getById<AffiliateProgramDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_PROGRAMS,
      aff.programId,
    );
    if (!program || !program.active) return null;

    // Fraud check: prevent self-referral
    const isSelfReferral =
      Boolean(params.customerEmail) &&
      params.customerEmail!.trim().toLowerCase() === aff.email.toLowerCase();

    const commissionPiastres = isSelfReferral
      ? 0
      : program.commissionType === 'PERCENTAGE'
      ? Math.round((params.orderAmountEgp * 100 * program.commissionValue) / 100)
      : Math.round(program.commissionValue * 100);

    const id = genId('affe');
    const event = await this.firestore.create<AffiliateEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_EVENTS,
      {
        id,
        storeId: params.storeId,
        affiliateId: aff.id,
        referralCode: aff.referralCode,
        eventType: 'CONVERSION',
        orderId: params.orderId,
        orderAmountEgp: params.orderAmountEgp,
        commissionPiastres,
        status: isSelfReferral ? 'FLAGGED_FRAUD' : 'PENDING_APPROVAL',
        fraudReason: isSelfReferral ? 'Self-referral email match detected' : null,
      } as AffiliateEventDocument,
      id,
    );

    if (!isSelfReferral) {
      await this.firestore.update<AffiliateDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
        aff.id,
        {
          ordersCount: (aff.ordersCount || 0) + 1,
          attributedRevenueEgp: Number(((aff.attributedRevenueEgp || 0) + params.orderAmountEgp).toFixed(2)),
          pendingCommissionPiastres: (aff.pendingCommissionPiastres || 0) + commissionPiastres,
        },
      );
    }

    return event;
  }

  async approveCommissionEvent(storeId: string, eventId: string, markPaid = false) {
    const evt = await this.firestore.getById<AffiliateEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_EVENTS,
      eventId,
    );
    if (!evt || evt.storeId !== storeId || evt.eventType !== 'CONVERSION') {
      throw new NotFoundException('Affiliate conversion event not found');
    }
    if (evt.status === 'FLAGGED_FRAUD') {
      throw new BadRequestException('Cannot approve a fraud-flagged conversion');
    }

    const aff = await this.firestore.getById<AffiliateDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
      evt.affiliateId,
    );
    if (!aff) throw new NotFoundException('Affiliate not found');

    const comm = evt.commissionPiastres || 0;
    const nextStatus = markPaid ? 'PAID' : 'APPROVED';
    await this.firestore.update<AffiliateEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_EVENTS,
      eventId,
      { status: nextStatus },
    );

    if (evt.status === 'PENDING_APPROVAL' && nextStatus === 'APPROVED') {
      await this.firestore.update<AffiliateDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
        aff.id,
        {
          pendingCommissionPiastres: Math.max(0, (aff.pendingCommissionPiastres || 0) - comm),
          approvedCommissionPiastres: (aff.approvedCommissionPiastres || 0) + comm,
        },
      );
    } else if (evt.status === 'APPROVED' && nextStatus === 'PAID') {
      await this.firestore.update<AffiliateDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES,
        aff.id,
        {
          approvedCommissionPiastres: Math.max(0, (aff.approvedCommissionPiastres || 0) - comm),
          paidCommissionPiastres: (aff.paidCommissionPiastres || 0) + comm,
        },
      );
    }

    return { eventId, status: nextStatus };
  }

  async listEvents(storeId: string) {
    const items = await this.firestore.query<AffiliateEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AFFILIATE_EVENTS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
}
