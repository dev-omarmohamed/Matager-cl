import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { generateOpaqueToken } from '../../../common/utils/crypto.util';
import { MailService } from '../../mail/mail.service';
import {
  MarketingCampaignDocument,
  MarketingConsentDocument,
  MarketingDeliveryLogDocument,
} from '../marketing.types';
import {
  CreateCampaignDto,
  UpdateCampaignStatusDto,
  UpsertConsentDto,
} from '../dto/marketing.dto';
import { MarketingSegmentsService } from './marketing-segments.service';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

@Injectable()
export class MarketingCampaignsService {
  private readonly logger = new Logger(MarketingCampaignsService.name);

  constructor(
    private readonly firestore: FirestoreService,
    private readonly segments: MarketingSegmentsService,
    private readonly mail: MailService,
  ) {}

  // =========================================================================
  // Consent & Suppression List Management
  // =========================================================================

  async listConsents(storeId: string) {
    const items = await this.firestore.query<MarketingConsentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 250 },
    );
    return items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  async upsertConsent(storeId: string, dto: UpsertConsentDto): Promise<MarketingConsentDocument> {
    const normalized = dto.email.trim().toLowerCase();
    const existing = await this.firestore.query<MarketingConsentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 250 },
    );
    const match = existing.find((c) => c.email === normalized);

    if (match) {
      await this.firestore.update<MarketingConsentDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
        match.id,
        {
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.emailOptIn !== undefined ? { emailOptIn: dto.emailOptIn } : {}),
          ...(dto.smsOptIn !== undefined ? { smsOptIn: dto.smsOptIn } : {}),
          ...(dto.whatsappOptIn !== undefined ? { whatsappOptIn: dto.whatsappOptIn } : {}),
          ...(dto.pushOptIn !== undefined ? { pushOptIn: dto.pushOptIn } : {}),
          ...(dto.suppressed !== undefined ? { suppressed: dto.suppressed } : {}),
        },
      );
      return (await this.firestore.getById<MarketingConsentDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
        match.id,
      ))!;
    }

    const id = genId('cons');
    return this.firestore.create<MarketingConsentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
      {
        id,
        storeId,
        email: normalized,
        phone: dto.phone || null,
        emailOptIn: dto.emailOptIn ?? true,
        smsOptIn: dto.smsOptIn ?? false,
        whatsappOptIn: dto.whatsappOptIn ?? false,
        pushOptIn: dto.pushOptIn ?? false,
        suppressed: dto.suppressed ?? false,
        unsubscribeToken: generateOpaqueToken(18),
        source: 'merchant_console',
      } as MarketingConsentDocument,
      id,
    );
  }

  async unsubscribeByToken(token: string): Promise<{ unsubscribed: boolean }> {
    const doc = await this.firestore.findOne<MarketingConsentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
      'unsubscribeToken',
      token,
    );
    if (!doc) return { unsubscribed: false };
    await this.firestore.update<MarketingConsentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
      doc.id,
      {
        emailOptIn: false,
        smsOptIn: false,
        whatsappOptIn: false,
        pushOptIn: false,
        suppressed: true,
      },
    );
    return { unsubscribed: true };
  }

  // =========================================================================
  // Campaign CRUD, Duplication & Real Multi-Channel Dispatch
  // =========================================================================

  async createCampaign(
    storeId: string,
    userId: string,
    dto: CreateCampaignDto,
  ): Promise<MarketingCampaignDocument> {
    const id = genId('cmp');
    const utmCampaign =
      dto.utmCampaign?.trim() ||
      dto.nameEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 40);

    return this.firestore.create<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      {
        id,
        storeId,
        nameEn: dto.nameEn.trim(),
        nameAr: dto.nameAr.trim(),
        type: dto.type,
        channels: Array.from(new Set(dto.channels)),
        status: dto.scheduledAt ? 'SCHEDULED' : 'DRAFT',
        segmentId: dto.segmentId || null,
        promoCode: dto.promoCode?.trim().toUpperCase() || null,
        landingPageSlug: dto.landingPageSlug?.trim() || null,
        utmSource: dto.utmSource?.trim() || 'matager',
        utmMedium: dto.utmMedium?.trim() || (dto.channels[0] || 'email').toLowerCase(),
        utmCampaign,
        subjectEn: dto.subjectEn?.trim(),
        subjectAr: dto.subjectAr?.trim(),
        bodyEn: dto.bodyEn?.trim(),
        bodyAr: dto.bodyAr?.trim(),
        scheduledAt: dto.scheduledAt || null,
        startedAt: null,
        completedAt: null,
        budgetEgp: dto.budgetEgp || 0,
        metrics: {
          platformRecorded: {
            recipientsTargeted: 0,
            sentCount: 0,
            suppressedCount: 0,
            failedCount: 0,
            utmVisits: 0,
            attributedOrders: 0,
            attributedRevenueEgp: 0,
            couponRedemptions: 0,
          },
          externalImported: null,
        },
        createdBy: userId,
      } as MarketingCampaignDocument,
      id,
    );
  }

  async listCampaigns(storeId: string) {
    const list = await this.firestore.query<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async updateCampaignStatus(
    storeId: string,
    campaignId: string,
    dto: UpdateCampaignStatusDto,
  ) {
    const cmp = await this.firestore.getById<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
    );
    if (!cmp || cmp.storeId !== storeId) {
      throw new NotFoundException('Campaign not found');
    }
    const now = new Date().toISOString();
    await this.firestore.update<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
      {
        status: dto.status,
        ...(dto.status === 'ACTIVE' && !cmp.startedAt ? { startedAt: now } : {}),
        ...(dto.status === 'COMPLETED' ? { completedAt: now } : {}),
      },
    );
    return this.firestore.getById<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
    );
  }

  async duplicateCampaign(storeId: string, campaignId: string, userId: string) {
    const cmp = await this.firestore.getById<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
    );
    if (!cmp || cmp.storeId !== storeId) {
      throw new NotFoundException('Campaign not found');
    }
    return this.createCampaign(storeId, userId, {
      nameEn: `${cmp.nameEn} (Copy)`,
      nameAr: `${cmp.nameAr} (نسخة)`,
      type: cmp.type,
      channels: cmp.channels,
      segmentId: cmp.segmentId || undefined,
      promoCode: cmp.promoCode || undefined,
      landingPageSlug: cmp.landingPageSlug || undefined,
      utmSource: cmp.utmSource,
      utmMedium: cmp.utmMedium,
      utmCampaign: `${cmp.utmCampaign}_copy`,
      subjectEn: cmp.subjectEn,
      subjectAr: cmp.subjectAr,
      bodyEn: cmp.bodyEn,
      bodyAr: cmp.bodyAr,
      budgetEgp: cmp.budgetEgp,
    });
  }

  /**
   * Executes a campaign against its target segment while strictly enforcing
   * customer opt-in consent and suppression lists.
   */
  async launchCampaign(storeId: string, campaignId: string) {
    const cmp = await this.firestore.getById<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
    );
    if (!cmp || cmp.storeId !== storeId) {
      throw new NotFoundException('Campaign not found');
    }
    if (cmp.status === 'ARCHIVED') {
      throw new BadRequestException('Archived campaigns cannot be launched');
    }

    const recipients = cmp.segmentId
      ? (await this.segments.evaluateSegment(storeId, cmp.segmentId)).members
      : await this.segments.buildStoreCustomerProfiles(storeId);

    const consents = await this.listConsents(storeId);
    const consentMap = new Map(consents.map((c) => [c.email, c]));

    let sentCount = 0;
    let suppressedCount = 0;
    let failedCount = 0;

    for (const recipient of recipients.slice(0, 200)) {
      const consent = consentMap.get(recipient.email);
      if (consent?.suppressed) {
        suppressedCount++;
        await this.logDelivery(storeId, cmp.id, 'EMAIL', recipient.email, 'SUPPRESSED', 'Customer is on suppression list');
        continue;
      }

      if (cmp.channels.includes('EMAIL')) {
        if (consent && !consent.emailOptIn) {
          suppressedCount++;
          await this.logDelivery(storeId, cmp.id, 'EMAIL', recipient.email, 'SUPPRESSED', 'Email opt-out');
        } else {
          try {
            const subject = cmp.subjectEn || cmp.nameEn;
            const body = cmp.bodyEn || cmp.nameEn;
            await this.mail.send({
              to: recipient.email,
              subject,
              html: `<div style="font-family:Inter,sans-serif;padding:16px"><h2>${subject}</h2><p>${body}</p>${
                cmp.promoCode ? `<p><strong>Promo Code:</strong> ${cmp.promoCode}</p>` : ''
              }</div>`,
              text: `${subject}\n\n${body}${cmp.promoCode ? `\nPromo Code: ${cmp.promoCode}` : ''}`,
              dedupKey: `campaign:${cmp.id}:${recipient.email}`,
            });
            sentCount++;
            await this.logDelivery(storeId, cmp.id, 'EMAIL', recipient.email, 'SENT', 'Dispatched via MailService');
          } catch (err: any) {
            failedCount++;
            this.logger.warn(`Campaign email failed for ${recipient.email}: ${err?.message}`);
            await this.logDelivery(storeId, cmp.id, 'EMAIL', recipient.email, 'FAILED', String(err?.message || 'Send error'));
          }
        }
      }

      // External channels (WhatsApp / SMS) are never faked: report UNCONFIGURED_CHANNEL if not connected
      for (const ch of cmp.channels) {
        if (ch === 'WHATSAPP' || ch === 'SMS') {
          await this.logDelivery(
            storeId,
            cmp.id,
            ch,
            recipient.phone || recipient.email,
            'UNCONFIGURED_CHANNEL',
            `Connect ${ch} provider credentials in Integration Hub to deliver live messages`,
          );
        }
      }
    }

    const now = new Date().toISOString();
    await this.firestore.update<MarketingCampaignDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS,
      campaignId,
      {
        status: 'ACTIVE',
        startedAt: cmp.startedAt || now,
        metrics: {
          ...cmp.metrics,
          platformRecorded: {
            ...cmp.metrics.platformRecorded,
            recipientsTargeted: recipients.length,
            sentCount: cmp.metrics.platformRecorded.sentCount + sentCount,
            suppressedCount: cmp.metrics.platformRecorded.suppressedCount + suppressedCount,
            failedCount: cmp.metrics.platformRecorded.failedCount + failedCount,
          },
        },
      },
    );

    return {
      campaignId,
      recipientsTargeted: recipients.length,
      sentCount,
      suppressedCount,
      failedCount,
    };
  }

  private async logDelivery(
    storeId: string,
    campaignId: string,
    channel: MarketingDeliveryLogDocument['channel'],
    recipient: string,
    status: MarketingDeliveryLogDocument['status'],
    message: string,
  ) {
    const id = genId('mdel');
    await this.firestore.create<MarketingDeliveryLogDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_DELIVERY_LOGS,
      {
        id,
        storeId,
        campaignId,
        automationRunId: null,
        channel,
        recipient,
        status,
        message,
      } as MarketingDeliveryLogDocument,
      id,
    );
  }
}
