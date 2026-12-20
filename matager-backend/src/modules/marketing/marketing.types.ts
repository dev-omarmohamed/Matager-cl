export type MarketingCampaignType =
  | 'PRODUCT_PROMOTION'
  | 'SEASONAL'
  | 'DISCOUNT'
  | 'NEW_PRODUCT_LAUNCH'
  | 'FLASH_SALE'
  | 'ABANDONED_CART'
  | 'CUSTOMER_RETENTION'
  | 'CUSTOMER_REACTIVATION'
  | 'UPSELL'
  | 'CROSS_SELL'
  | 'LOYALTY';

export type MarketingChannel = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PUSH' | 'SOCIAL' | 'ADS';

export type MarketingCampaignStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'ARCHIVED';

export type SegmentRuleOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'in';

export type SegmentRuleField =
  | 'totalSpent'
  | 'orderCount'
  | 'avgOrderValue'
  | 'daysSinceLastOrder'
  | 'city'
  | 'tag'
  | 'categoryPurchased'
  | 'emailSubscribed'
  | 'hasAbandonedCart';

export interface SegmentCondition {
  field: SegmentRuleField;
  operator: SegmentRuleOperator;
  value: string | number | boolean | string[];
}

export interface SegmentRuleGroup {
  logic: 'AND' | 'OR';
  conditions: SegmentCondition[];
  groups?: SegmentRuleGroup[];
}

export interface MarketingSegmentDocument {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  description?: string;
  mode: 'DYNAMIC' | 'MANUAL';
  ruleGroup?: SegmentRuleGroup | null;
  manualCustomerEmails?: string[];
  estimatedCount: number;
  lastEvaluatedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingCampaignDocument {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  type: MarketingCampaignType;
  channels: MarketingChannel[];
  status: MarketingCampaignStatus;
  segmentId?: string | null;
  promoCode?: string | null;
  landingPageSlug?: string | null;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  subjectEn?: string;
  subjectAr?: string;
  bodyEn?: string;
  bodyAr?: string;
  scheduledAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  budgetEgp: number;
  metrics: {
    platformRecorded: {
      recipientsTargeted: number;
      sentCount: number;
      suppressedCount: number;
      failedCount: number;
      utmVisits: number;
      attributedOrders: number;
      attributedRevenueEgp: number;
      couponRedemptions: number;
    };
    externalImported?: {
      impressions?: number;
      clicks?: number;
      adSpendEgp?: number;
      source?: string;
      syncedAt?: string;
    } | null;
  };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AutomationTriggerType =
  | 'cart.abandoned'
  | 'customer.created'
  | 'order.created'
  | 'order.paid'
  | 'payment.failed'
  | 'first_purchase'
  | 'customer.inactive'
  | 'back_in_stock';

export interface AutomationNode {
  id: string;
  kind: 'condition' | 'delay' | 'action';
  labelEn: string;
  labelAr: string;
  // Condition
  field?: string;
  operator?: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
  value?: unknown;
  // Delay
  delayMinutes?: number;
  // Action
  actionType?: 'send_email' | 'send_whatsapp' | 'send_sms' | 'tag_customer' | 'trigger_webhook';
  subjectEn?: string;
  subjectAr?: string;
  messageEn?: string;
  messageAr?: string;
  tag?: string;
  webhookUrl?: string;
}

export interface MarketingAutomationDocument {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  trigger: AutomationTriggerType;
  active: boolean;
  nodes: AutomationNode[];
  maxExecutionsPerCustomerPerDay: number;
  stats: {
    totalRuns: number;
    completedRuns: number;
    failedRuns: number;
    skippedRuns: number;
  };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingAutomationRunDocument {
  id: string;
  automationId: string;
  storeId: string;
  trigger: AutomationTriggerType;
  idempotencyKey: string;
  customerEmail?: string | null;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'WAITING_DELAY' | 'COMPLETED' | 'SKIPPED' | 'FAILED';
  currentNodeIndex: number;
  nextRunAt?: string | null;
  stepResults: Array<{
    nodeId: string;
    kind: string;
    status: 'OK' | 'SKIPPED' | 'FAILED' | 'WAITING';
    message: string;
    at: string;
  }>;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingConsentDocument {
  id: string;
  storeId: string;
  email: string;
  phone?: string | null;
  emailOptIn: boolean;
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  pushOptIn: boolean;
  suppressed: boolean;
  unsubscribeToken: string;
  source: string;
  updatedAt: string;
  createdAt: string;
}

export interface MarketingDeliveryLogDocument {
  id: string;
  storeId: string;
  campaignId?: string | null;
  automationRunId?: string | null;
  channel: MarketingChannel;
  recipient: string;
  status: 'SENT' | 'SUPPRESSED' | 'FAILED' | 'UNCONFIGURED_CHANNEL';
  message?: string;
  createdAt: string;
}

export interface AffiliateProgramDocument {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  commissionType: 'PERCENTAGE' | 'FIXED_EGP';
  commissionValue: number;
  cookieWindowDays: number;
  minPayoutEgp: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateDocument {
  id: string;
  storeId: string;
  programId: string;
  name: string;
  email: string;
  referralCode: string;
  linkedPromoCode?: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'SUSPENDED';
  clicksCount: number;
  ordersCount: number;
  attributedRevenueEgp: number;
  pendingCommissionPiastres: number;
  approvedCommissionPiastres: number;
  paidCommissionPiastres: number;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateEventDocument {
  id: string;
  storeId: string;
  affiliateId: string;
  referralCode: string;
  eventType: 'CLICK' | 'CONVERSION';
  orderId?: string | null;
  orderAmountEgp?: number;
  commissionPiastres?: number;
  status: 'RECORDED' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID' | 'FLAGGED_FRAUD';
  fraudReason?: string | null;
  ipHash?: string | null;
  createdAt: string;
}

export interface MarketingUtmEventDocument {
  id: string;
  storeId: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  landingPath?: string;
  orderId?: string | null;
  revenueEgp?: number;
  createdAt: string;
}
