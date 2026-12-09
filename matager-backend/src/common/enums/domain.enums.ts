export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  SUPPORT = 'SUPPORT',
  FINANCE = 'FINANCE',
  STORE_OWNER = 'STORE_OWNER',
  MANAGER = 'MANAGER',
  CASHIER = 'CASHIER',
  STOCK_KEEPER = 'STOCK_KEEPER',
  WHOLESALER = 'WHOLESALER',
  CUSTOMER = 'CUSTOMER',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  PENDING = 'PENDING',
  SUSPENDED = 'SUSPENDED',
  TERMINATED = 'TERMINATED',
}

export enum StoreStatus {
  ACTIVE = 'ACTIVE',
  TRIAL = 'TRIAL',
  PAST_DUE = 'PAST_DUE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
}

export enum OrderStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  RETURNED = 'RETURNED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  AUTHORIZED = 'AUTHORIZED',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}

export enum WholesalerInquiryStatus {
  NEW = 'NEW',
  QUOTED = 'QUOTED',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
}

export const FIRESTORE_COLLECTIONS = {
  USERS: 'User',
  REFRESH_TOKENS: 'RefreshToken',
  EMAIL_VERIFICATION_TOKENS: 'EmailVerificationToken',
  STORES: 'Store',
  BRANCHES: 'Branch',
  POS_TERMINALS: 'PosTerminal',
  SHIFTS: 'Shift',
  EMPLOYEES: 'Employee',
  CATEGORIES: 'Category',
  PRODUCTS: 'Product',
  TRANSACTIONS: 'Transaction',
  TRANSACTION_ITEMS: 'TransactionItem',
  PROMO_CODES: 'PromoCode',
  PROMO_REDEMPTIONS: 'PromoCodeRedemption',
  PAYMENTS: 'Payment',
  PAYMENT_WEBHOOKS: 'PaymentWebhookEvent',
  PAYOUTS: 'Payout',
  SUBSCRIPTION_PLANS: 'SubscriptionPlan',
  SUBSCRIPTIONS: 'Subscription',
  WHOLESALERS: 'Wholesaler',
  WHOLESALER_PRODUCTS: 'WholesalerProduct',
  WHOLESALER_INQUIRIES: 'WholesalerInquiry',
  TRACKING_PIXELS: 'AdTrackingPixel',
  STORED_FILES: 'StoredFile',
  LEAD_REQUESTS: 'LeadRequest',
  FEATURE_FLAGS: 'FeatureFlag',
  STORE_FEATURE_CONFIGS: 'StoreFeatureConfig',
  AUDIT_LOGS: 'AuditLog',
} as const;
