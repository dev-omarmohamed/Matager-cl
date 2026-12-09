import {
  AccountStatus,
  AdminPermission,
  OrderStatus,
  PaymentStatus,
  StoreStatus,
  UserRole,
} from '../../common/enums/domain.enums';

export interface BaseDoc {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface UserDoc extends BaseDoc {
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  status: AccountStatus | string;
  emailVerified?: boolean;
  storeIds?: string[];
  storeId?: string;
  wholesalerId?: string | null;
  adminRoleId?: string | null;
  adminPermissions?: AdminPermission[];
  lastLoginAt?: string | null;
  failedLoginCount?: number;
  mfaEnabled?: boolean;
}

export interface StoreDoc extends BaseDoc {
  ownerId?: string;
  owner_id?: string;
  name: string;
  subdomain?: string;
  customDomain?: string | null;
  customDomainVerified?: boolean;
  email?: string;
  phone?: string | null;
  country?: string;
  city?: string;
  governorate?: string;
  currency?: string;
  category?: string;
  planCode?: string;
  status: StoreStatus | string;
  commissionRate?: number;
  gmv30d?: number;
  orders30d?: number;
  taxRate?: number;
  commercialRegister?: string | null;
  taxId?: string | null;
  isPublished?: boolean;
  suspensionReason?: string | null;
  suspensionScope?: string | null;
  suspensionExpiresAt?: string | null;
  storefrontConfig?: Record<string, unknown>;
}

export interface SubscriptionPlanDoc extends BaseDoc {
  code: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  productRange?: string;
  monthlyBasePrice: number;
  yearlyPrice?: number;
  currency?: string;
  trialDays?: number;
  freePosCount?: number;
  maxStores?: number;
  maxUsers?: number;
  maxProducts?: number;
  maxStorageMb?: number;
  features?: string[];
  posEnabled?: boolean;
  storefrontEnabled?: boolean;
  marketplaceEnabled?: boolean;
  customDomainEnabled?: boolean;
  advancedReportsEnabled?: boolean;
  supportLevel?: string;
  isActive?: boolean;
  displayOrder?: number;
}

export interface SubscriptionDoc extends BaseDoc {
  storeId: string;
  planCode: string;
  planName?: string;
  billingCycle?: 'monthly' | 'yearly';
  status: string;
  amount?: number;
  currency?: string;
  posCount?: number;
  startDate?: string;
  currentPeriodEnd?: string;
  trialEndsAt?: string | null;
  cancelledAt?: string | null;
  history?: Array<{
    action: string;
    fromPlan?: string;
    toPlan?: string;
    fromStatus?: string;
    toStatus?: string;
    actorId?: string;
    reason?: string;
    at: string;
  }>;
}

export interface PaymentDoc extends BaseDoc {
  storeId?: string;
  orderId?: string;
  orderNumber?: string;
  subscriptionId?: string;
  provider?: string;
  paymentMethod?: string;
  amount: number;
  currency?: string;
  status: PaymentStatus | string;
  gatewayTransactionId?: string | null;
  gatewayReference?: string | null;
  gatewayFee?: number;
  idempotencyKey?: string | null;
  refundedAmount?: number;
  refundedAt?: string | null;
  refundReason?: string | null;
  reconciliationStatus?: 'MATCHED' | 'DISCREPANCY' | 'RESOLVED' | 'PENDING';
  reconciliationNotes?: string | null;
}

export interface PaymentWebhookDoc extends BaseDoc {
  paymentId?: string;
  orderId?: string;
  provider?: string;
  eventType?: string;
  status?: string;
  amount?: number;
  currency?: string;
  signatureValid?: boolean;
  processed?: boolean;
  errorMessage?: string | null;
}

export interface TransactionDoc extends BaseDoc {
  storeId: string;
  orderNumber?: string;
  channel?: string;
  status: OrderStatus | string;
  paymentStatus?: PaymentStatus | string;
  paymentMethod?: string;
  totalAmount?: number;
  amount?: number;
  subtotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  shippingFee?: number;
  commissionEarned?: number;
  gatewayFee?: number;
  currency?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  shippingProvider?: string;
  trackingNumber?: string;
  shippingStatus?: string;
  terminalId?: string;
  shiftId?: string;
  items?: Array<{ productId?: string; name?: string; qty?: number; unitPrice?: number }>;
}

export interface ProductDoc extends BaseDoc {
  storeId: string;
  name: string;
  sku?: string;
  barcode?: string;
  category?: string;
  price?: number;
  stockQty?: number;
  lowStockThreshold?: number;
  sellingChannel?: string;
  isActive?: boolean;
  isDraft?: boolean;
  moderationStatus?: 'APPROVED' | 'PENDING' | 'REJECTED' | 'SUSPENDED';
  moderationReason?: string | null;
  images?: string[];
  imageUrl?: string | null;
}

export interface AuditLogDoc extends BaseDoc {
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  targetStoreId?: string | null;
  result?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  reason?: string | null;
  correlationId?: string | null;
  details?: Record<string, unknown>;
}

export interface AdminRoleDoc extends BaseDoc {
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  permissions: AdminPermission[];
  isActive: boolean;
  createdBy?: string;
}

export interface SupportTicketReply {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  message: string;
  isInternal: boolean;
  createdAt: string;
}

export interface SupportTicketDoc extends BaseDoc {
  ticketNumber: string;
  storeId?: string | null;
  storeName?: string | null;
  requesterId?: string | null;
  requesterName: string;
  requesterEmail: string;
  category: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status:
    | 'OPEN'
    | 'ASSIGNED'
    | 'IN_PROGRESS'
    | 'WAITING_MERCHANT'
    | 'WAITING_INTERNAL'
    | 'ESCALATED'
    | 'RESOLVED'
    | 'CLOSED';
  subject: string;
  description: string;
  relatedModule?: string | null;
  relatedEntityId?: string | null;
  assignedToId?: string | null;
  assignedToName?: string | null;
  resolution?: string | null;
  resolvedAt?: string | null;
  replies: SupportTicketReply[];
}

export interface AdminNotificationDoc extends BaseDoc {
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  category: string;
  channels: string[];
  audience: {
    targetAll?: boolean;
    planCodes?: string[];
    storeStatuses?: string[];
    roles?: string[];
    storeIds?: string[];
  };
  sentBy: string;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  status: 'SENT' | 'PARTIAL' | 'FAILED' | 'SCHEDULED';
  dedupKey?: string;
}

export interface PlatformSettingDoc extends BaseDoc {
  platformNameEn: string;
  platformNameAr: string;
  supportEmail: string;
  supportPhone: string;
  defaultCurrency: string;
  supportedCurrencies: string[];
  supportedLanguages: string[];
  defaultVatRate: number;
  vatEnabled: boolean;
  defaultStoreCommissionRate: number;
  defaultMarketplaceCommissionRate: number;
  maxUploadSizeMb: number;
  maxPosTerminalsPerStore: number;
  maintenanceMode: boolean;
  maintenanceMessageEn?: string;
  maintenanceMessageAr?: string;
  termsUrl?: string;
  privacyUrl?: string;
  refundApprovalThresholdEgp: number;
  adjustmentApprovalThresholdEgp: number;
  impersonationMaxMinutes: number;
}

export interface OperationalIncidentDoc extends BaseDoc {
  incidentNumber: string;
  title: string;
  module: string;
  category: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';
  affectedStoreId?: string | null;
  correlationId?: string | null;
  assignedToId?: string | null;
  summary: string;
  postMortem?: string | null;
  resolvedAt?: string | null;
  createdBy: string;
}

export interface AdminApprovalDoc extends BaseDoc {
  actionType:
    | 'PAYMENT_REFUND'
    | 'FINANCIAL_ADJUSTMENT'
    | 'MERCHANT_SUSPENSION'
    | 'COMMISSION_OVERRIDE'
    | 'SUBSCRIPTION_OVERRIDE';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedBy: string;
  requestedByName?: string;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  targetStoreId?: string | null;
  entityId?: string | null;
  amount?: number | null;
  currency?: string | null;
  reason: string;
  payload: Record<string, unknown>;
}

export interface FinancialAdjustmentDoc extends BaseDoc {
  referenceNumber: string;
  storeId: string;
  storeName?: string;
  type: 'CREDIT' | 'DEBIT' | 'FEE_WAIVER' | 'SETTLEMENT_CORRECTION';
  amount: number;
  currency: string;
  reason: string;
  supportingReference?: string | null;
  status: 'APPLIED' | 'PENDING_APPROVAL' | 'REJECTED';
  createdBy: string;
  approvedBy?: string | null;
}

export interface CommissionRuleDoc extends BaseDoc {
  nameEn: string;
  nameAr: string;
  scope: 'GLOBAL' | 'MARKETPLACE' | 'CATEGORY' | 'SUPPLIER' | 'STORE';
  targetId?: string | null;
  ratePercent: number;
  minCommissionEgp?: number | null;
  maxCommissionEgp?: number | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
  createdBy: string;
}

export interface PromotionalCampaignDoc extends BaseDoc {
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  placement: 'PLATFORM_BANNER' | 'MARKETPLACE_HERO' | 'FEATURED_SUPPLIER' | 'CATEGORY_SPOTLIGHT' | 'ANNOUNCEMENT';
  targetAudience: 'ALL' | 'MERCHANTS' | 'SUPPLIERS' | 'BUYERS';
  startDate: string;
  endDate: string;
  priority: number;
  isActive: boolean;
  associatedEntityIds?: string[];
  discountCapPercent?: number | null;
  fundingSource?: 'PLATFORM' | 'SHARED' | 'MERCHANT';
  createdBy: string;
}

export interface ImpersonationSessionDoc extends BaseDoc {
  adminId: string;
  adminEmail: string;
  adminName: string;
  targetStoreId: string;
  targetStoreName: string;
  reason: string;
  mode: 'READ_ONLY' | 'ELEVATED';
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  startedAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
}

export interface MerchantNoteDoc extends BaseDoc {
  storeId: string;
  authorId: string;
  authorName: string;
  category: 'GENERAL' | 'SUCCESS_FOLLOWUP' | 'RISK' | 'FINANCE' | 'SUPPORT';
  content: string;
  followUpDate?: string | null;
  isResolved?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
