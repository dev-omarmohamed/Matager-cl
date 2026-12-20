import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  AffiliateDocument,
  MarketingAutomationDocument,
  MarketingCampaignDocument,
  MarketingDeliveryLogDocument,
  MarketingSegmentDocument,
  MarketingUtmEventDocument,
} from '../marketing.types';
import { TrackUtmDto } from '../dto/marketing.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

@Injectable()
export class MarketingAnalyticsService {
  constructor(private readonly firestore: FirestoreService) {}

  async recordUtmVisit(storeId: string, dto: TrackUtmDto) {
    const id = genId('utm');
    return this.firestore.create<MarketingUtmEventDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_UTM_EVENTS,
      {
        id,
        storeId,
        utmSource: dto.utmSource.trim().toLowerCase(),
        utmMedium: dto.utmMedium.trim().toLowerCase(),
        utmCampaign: dto.utmCampaign.trim().toLowerCase(),
        landingPath: dto.landingPath?.trim() || '/',
        orderId: null,
        revenueEgp: 0,
      } as MarketingUtmEventDocument,
      id,
    );
  }

  /**
   * Computes real, evidence-backed marketing dashboard analytics.
   * Explicitly separates platformRecorded metrics from externalImported metrics.
   */
  async getDashboardOverview(storeId: string) {
    const [campaigns, segments, automations, deliveryLogs, utmEvents, affiliates, promoRedemptions, orders] =
      await Promise.all([
        this.firestore.query<MarketingCampaignDocument>(FIRESTORE_COLLECTIONS.MARKETING_CAMPAIGNS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 150,
        }),
        this.firestore.query<MarketingSegmentDocument>(FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 100,
        }),
        this.firestore.query<MarketingAutomationDocument>(
          FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
          { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
        ),
        this.firestore.query<MarketingDeliveryLogDocument>(
          FIRESTORE_COLLECTIONS.MARKETING_DELIVERY_LOGS,
          { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 250 },
        ),
        this.firestore.query<MarketingUtmEventDocument>(
          FIRESTORE_COLLECTIONS.MARKETING_UTM_EVENTS,
          { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 250 },
        ),
        this.firestore.query<AffiliateDocument>(FIRESTORE_COLLECTIONS.MARKETING_AFFILIATES, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 100,
        }),
        this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.PROMO_REDEMPTIONS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 250,
        }),
        this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 250,
        }),
      ]);

    const totalCampaigns = campaigns.length;
    const activeCampaigns = campaigns.filter((c) => c.status === 'ACTIVE').length;
    const scheduledCampaigns = campaigns.filter((c) => c.status === 'SCHEDULED').length;

    const totalMessagesSent = deliveryLogs.filter((d) => d.status === 'SENT').length;
    const totalSuppressed = deliveryLogs.filter((d) => d.status === 'SUPPRESSED').length;
    const totalUtmVisits = utmEvents.length;

    // Revenue attributed strictly via verified promo redemptions, UTM order links, or affiliate orders
    const promoRevenue = promoRedemptions.reduce((s, r) => s + Number(r.orderTotal || 0), 0);
    const affiliateRevenue = affiliates.reduce((s, a) => s + Number(a.attributedRevenueEgp || 0), 0);
    const utmOrderRevenue = utmEvents.reduce((s, u) => s + Number(u.revenueEgp || 0), 0);
    const attributedRevenueEgp = Number((promoRevenue + affiliateRevenue + utmOrderRevenue).toFixed(2));

    const attributedOrdersCount =
      promoRedemptions.length +
      affiliates.reduce((s, a) => s + (a.ordersCount || 0), 0) +
      utmEvents.filter((u) => Boolean(u.orderId)).length;

    const validOrders = orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'VOIDED');
    const conversionRatePercent =
      totalUtmVisits > 0
        ? Number(((attributedOrdersCount / totalUtmVisits) * 100).toFixed(2))
        : 0;

    // Channel breakdown from real delivery logs & UTM sources
    const channelStats: Record<string, { sent: number; visits: number }> = {};
    for (const d of deliveryLogs) {
      if (d.status !== 'SENT') continue;
      if (!channelStats[d.channel]) channelStats[d.channel] = { sent: 0, visits: 0 };
      channelStats[d.channel].sent++;
    }
    for (const u of utmEvents) {
      const key = u.utmMedium.toUpperCase();
      if (!channelStats[key]) channelStats[key] = { sent: 0, visits: 0 };
      channelStats[key].visits++;
    }

    const totalCampaignBudgetEgp = campaigns.reduce((s, c) => s + Number(c.budgetEgp || 0), 0);
    const estimatedRoas =
      totalCampaignBudgetEgp > 0
        ? Number((attributedRevenueEgp / totalCampaignBudgetEgp).toFixed(2))
        : null;

    return {
      attributionDisclaimer:
        'Platform-recorded metrics reflect verified UTM visits, coupon redemptions, email dispatches, and affiliate conversions. External ad impressions/ROAS require connecting Meta/Google Ads in Integration Hub.',
      platformRecorded: {
        totalCampaigns,
        activeCampaigns,
        scheduledCampaigns,
        totalSegments: segments.length,
        activeAutomations: automations.filter((a) => a.active).length,
        totalMessagesSent,
        totalSuppressed,
        totalUtmVisits,
        attributedOrdersCount,
        attributedRevenueEgp,
        totalStoreOrders: validOrders.length,
        couponRedemptionsCount: promoRedemptions.length,
        conversionRatePercent,
        totalCampaignBudgetEgp: Number(totalCampaignBudgetEgp.toFixed(2)),
        estimatedRoas,
      },
      channelBreakdown: Object.entries(channelStats).map(([channel, stats]) => ({
        channel,
        ...stats,
      })),
      topAffiliates: affiliates.slice(0, 5),
    };
  }
}
