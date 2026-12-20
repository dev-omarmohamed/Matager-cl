export type DeveloperAccountType =
  | 'INDIVIDUAL'
  | 'DEVELOPMENT_AGENCY'
  | 'TECHNOLOGY_PARTNER'
  | 'MARKETING_PARTNER'
  | 'INTEGRATION_PROVIDER';

export type DeveloperVerificationStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'SUSPENDED';

export type DeveloperOrgRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'ANALYST' | 'BILLING';

export type EcosystemAppType =
  | 'BACKEND_INTEGRATION'
  | 'STOREFRONT_UI_EXTENSION'
  | 'THEME_PACKAGE'
  | 'MARKETING_APP'
  | 'DATA_ANALYTICS'
  | 'BUSINESS_MANAGEMENT'
  | 'AUTOMATION'
  | 'SHIPPING_LOGISTICS'
  | 'PAYMENT_INTEGRATION'
  | 'ERP_CRM';

export type EcosystemAppCategory =
  | 'store_design'
  | 'themes'
  | 'ui_components'
  | 'marketing'
  | 'analytics'
  | 'customer_experience'
  | 'payments'
  | 'shipping'
  | 'inventory'
  | 'erp_crm'
  | 'automation'
  | 'productivity'
  | 'ai_apps'
  | 'business_management';

export type EcosystemAppStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'SUSPENDED'
  | 'UNPUBLISHED';

export type EcosystemPricingModel =
  | 'FREE'
  | 'ONE_TIME'
  | 'MONTHLY_SUBSCRIPTION'
  | 'ANNUAL_SUBSCRIPTION'
  | 'USAGE_BASED'
  | 'TIERED'
  | 'FREEMIUM'
  | 'CUSTOM_SERVICE';

export type AppEnvironment = 'development' | 'sandbox' | 'production';

export const ECOSYSTEM_SCOPES = [
  'products:read',
  'products:write',
  'orders:read',
  'orders:write',
  'customers:read',
  'customers:write',
  'inventory:read',
  'inventory:write',
  'marketing:read',
  'marketing:write',
  'storefront:read',
  'storefront:write',
  'webhooks:manage',
] as const;

export type EcosystemScope = (typeof ECOSYSTEM_SCOPES)[number];

/** Scopes that trigger elevated security review in Super Admin */
export const SENSITIVE_ECOSYSTEM_SCOPES: readonly EcosystemScope[] = [
  'orders:write',
  'customers:write',
  'inventory:write',
  'storefront:write',
  'webhooks:manage',
] as const;

export const ECOSYSTEM_WEBHOOK_EVENTS = [
  'product.created',
  'product.updated',
  'product.deleted',
  'order.created',
  'order.updated',
  'order.paid',
  'order.cancelled',
  'customer.created',
  'customer.updated',
  'cart.abandoned',
  'inventory.updated',
  'discount.created',
  'checkout.completed',
  'payment.succeeded',
  'payment.failed',
  'refund.created',
] as const;

export type EcosystemWebhookEvent = (typeof ECOSYSTEM_WEBHOOK_EVENTS)[number];

export interface DeveloperAccountDocument {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  accountType: DeveloperAccountType;
  companyName?: string;
  businessRegNumber?: string;
  taxId?: string;
  country: string;
  phone?: string;
  websiteUrl?: string;
  portfolioUrl?: string;
  bioEn?: string;
  bioAr?: string;
  logoUrl?: string;
  verificationStatus: DeveloperVerificationStatus;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  rejectionReason?: string | null;
  canSubmitApps: boolean;
  acceptedTermsAt: string;
  termsVersion: string;
  sandboxStoreId?: string | null;
  payoutDetails?: {
    method: 'BANK_TRANSFER' | 'INSTAPAY' | 'WALLET';
    accountHolder: string;
    accountNumberMasked: string;
    bankName?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperOrgDocument {
  id: string;
  name: string;
  slug: string;
  ownerDeveloperId: string;
  ownerUserId: string;
  websiteUrl?: string;
  description?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperOrgMemberDocument {
  id: string;
  orgId: string;
  userId?: string | null;
  email: string;
  name?: string;
  role: DeveloperOrgRole;
  status: 'INVITED' | 'ACTIVE' | 'REVOKED';
  invitedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioExtensionPropSchema {
  key: string;
  labelEn: string;
  labelAr: string;
  type: 'text' | 'textarea' | 'number' | 'boolean' | 'color' | 'select' | 'url';
  defaultValue?: unknown;
  options?: Array<{ value: string; labelEn: string; labelAr: string }>;
  required?: boolean;
}

export interface StudioExtensionManifest {
  extensionKey: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  category: 'navigation' | 'marketing' | 'ecommerce' | 'content' | 'layout';
  renderPreset:
    | 'product_showcase'
    | 'promo_banner'
    | 'countdown_strip'
    | 'testimonial_cards'
    | 'comparison_grid'
    | 'brand_marquee'
    | 'lead_capture'
    | 'trust_ribbon';
  supportsDataBinding: boolean;
  allowedDataSources: Array<'none' | 'products' | 'categories' | 'custom_schema'>;
  propsSchema: StudioExtensionPropSchema[];
  defaultProps: Record<string, unknown>;
}

export interface ThemePackageManifest {
  themeKey: string;
  nameEn: string;
  nameAr: string;
  previewImageUrl?: string;
  themeTokens: {
    primaryColor: string;
    accentColor: string;
    canvasColor: string;
    surfaceColor: string;
    textColor: string;
    radius: 'none' | 'sm' | 'md' | 'lg' | 'full';
    density: 'compact' | 'comfortable' | 'spacious';
    headingFont: 'jakarta' | 'inter' | 'ibm_arabic';
    bodyFont: 'inter' | 'ibm_arabic' | 'system';
    headerStyle: 'minimal' | 'centered' | 'split';
  };
  defaultBlocks: Array<{
    id: string;
    type: string;
    label: string;
    visible: boolean;
    props: Record<string, unknown>;
    dataBinding?: Record<string, unknown>;
  }>;
}

export interface EcosystemAppDocument {
  id: string;
  slug: string;
  developerId: string;
  developerUserId: string;
  developerName: string;
  orgId?: string | null;
  nameEn: string;
  nameAr: string;
  taglineEn: string;
  taglineAr: string;
  descriptionEn: string;
  descriptionAr: string;
  logoUrl?: string;
  screenshots: string[];
  videoUrl?: string;
  appType: EcosystemAppType;
  category: EcosystemAppCategory;
  status: EcosystemAppStatus;
  featured: boolean;
  featuredRank?: number;
  websiteUrl?: string;
  supportUrl?: string;
  docsUrl?: string;
  privacyPolicyUrl?: string;
  termsUrl?: string;
  requestedScopes: EcosystemScope[];
  approvedScopes: EcosystemScope[];
  hasSensitiveScopes: boolean;
  pricingModel: EcosystemPricingModel;
  priceEgp: number;
  annualPriceEgp?: number;
  usageUnitLabel?: string;
  pricingTiers?: Array<{
    id: string;
    nameEn: string;
    nameAr: string;
    priceEgp: number;
    featuresEn: string[];
    featuresAr: string[];
  }>;
  supportedLanguages: string[];
  minPlatformVersion: string;
  currentVersion: string;
  environments: {
    development: { redirectUris: string[]; appUrl?: string; enabled: boolean };
    sandbox: { redirectUris: string[]; appUrl?: string; enabled: boolean };
    production: { redirectUris: string[]; appUrl?: string; enabled: boolean };
  };
  oauthClientId: string;
  oauthClientSecretHash: string;
  oauthClientSecretPrefix: string;
  allowClientCredentials: boolean;
  rateLimitPerMinute: number;
  builderExtension?: StudioExtensionManifest | null;
  themePackage?: ThemePackageManifest | null;
  installCount: number;
  activeInstallCount: number;
  ratingAvg: number;
  reviewCount: number;
  reviewNotes?: string | null;
  securityDocSummary?: string | null;
  submittedAt?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemAppVersionDocument {
  id: string;
  appId: string;
  version: string;
  releaseNotesEn: string;
  releaseNotesAr: string;
  compatibilityNote?: string;
  scopes: EcosystemScope[];
  builderExtension?: StudioExtensionManifest | null;
  themePackage?: ThemePackageManifest | null;
  status: 'DRAFT' | 'PUBLISHED' | 'DEPRECATED';
  breakingChange: boolean;
  publishedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemOAuthCodeDocument {
  id: string;
  codeHash: string;
  appId: string;
  clientId: string;
  storeId: string;
  userId: string;
  redirectUri: string;
  scopes: EcosystemScope[];
  codeChallenge?: string | null;
  codeChallengeMethod?: 'S256' | null;
  environment: AppEnvironment;
  used: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface EcosystemOAuthTokenDocument {
  id: string;
  accessTokenHash: string;
  refreshTokenHash?: string | null;
  appId: string;
  clientId: string;
  storeId: string;
  installationId?: string | null;
  grantType: 'authorization_code' | 'client_credentials' | 'refresh_token';
  scopes: EcosystemScope[];
  environment: AppEnvironment;
  revoked: boolean;
  revokedAt?: string | null;
  expiresAt: string;
  refreshExpiresAt?: string | null;
  lastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemApiKeyDocument {
  id: string;
  appId: string;
  developerId: string;
  storeId?: string | null;
  name: string;
  keyHash: string;
  keyPrefix: string;
  scopes: EcosystemScope[];
  environment: AppEnvironment;
  revoked: boolean;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemApiLogDocument {
  id: string;
  appId: string;
  developerId: string;
  storeId?: string | null;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  environment: AppEnvironment;
  authType: 'oauth_token' | 'api_key';
  scopeUsed?: string;
  errorCode?: string;
  createdAt: string;
}

export interface EcosystemWebhookDocument {
  id: string;
  appId: string;
  developerId: string;
  storeId?: string | null;
  installationId?: string | null;
  url: string;
  events: EcosystemWebhookEvent[];
  secretEncrypted: string;
  secretPrefix: string;
  apiVersion: string;
  environment: AppEnvironment;
  active: boolean;
  failureCount: number;
  lastDeliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemWebhookDeliveryDocument {
  id: string;
  webhookId: string;
  appId: string;
  storeId: string;
  event: EcosystemWebhookEvent;
  eventId: string;
  idempotencyKey: string;
  url: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'DELIVERED' | 'RETRYING' | 'FAILED';
  attempts: number;
  maxAttempts: number;
  httpStatus?: number | null;
  responseSnippet?: string | null;
  errorMessage?: string | null;
  nextRetryAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemInstallationDocument {
  id: string;
  appId: string;
  appSlug: string;
  appNameEn: string;
  appNameAr: string;
  appType: EcosystemAppType;
  developerId: string;
  storeId: string;
  installedBy: string;
  installedVersion: string;
  grantedScopes: EcosystemScope[];
  status: 'ACTIVE' | 'DISABLED' | 'UNINSTALLED';
  pricingModel: EcosystemPricingModel;
  billingStatus: 'FREE' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
  priceEgp: number;
  configPublic: Record<string, unknown>;
  configSecretsEncrypted?: string | null;
  hasSecretConfig: boolean;
  lastSyncAt?: string | null;
  lastSyncStatus?: 'OK' | 'ERROR' | 'PENDING' | null;
  installedAt: string;
  uninstalledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemAppReviewDocument {
  id: string;
  appId: string;
  storeId: string;
  userId: string;
  reviewerName: string;
  rating: number;
  title?: string;
  comment: string;
  status: 'PUBLISHED' | 'HIDDEN' | 'FLAGGED';
  developerReply?: string | null;
  developerRepliedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemIntegrationDocument {
  id: string;
  storeId: string;
  providerKey: string;
  providerNameEn: string;
  providerNameAr: string;
  category: 'business_systems' | 'marketing' | 'commerce_ops' | 'automation';
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  configPublic: Record<string, unknown>;
  credentialsEncrypted?: string | null;
  hasCredentials: boolean;
  syncEnabled: boolean;
  syncIntervalMinutes: number;
  lastTestedAt?: string | null;
  lastTestSuccess?: boolean | null;
  lastSyncAt?: string | null;
  lastError?: string | null;
  connectedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemIntegrationLogDocument {
  id: string;
  integrationId: string;
  storeId: string;
  providerKey: string;
  action: 'CONNECT' | 'TEST' | 'SYNC' | 'DISCONNECT' | 'ERROR';
  success: boolean;
  message: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface EcosystemServiceListingDocument {
  id: string;
  developerId: string;
  developerName: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  serviceCategory:
    | 'storefront_design'
    | 'store_redesign'
    | 'landing_page'
    | 'theme_customization'
    | 'cro_optimization'
    | 'store_migration'
    | 'performance'
    | 'branding'
    | 'custom_integration';
  startingPriceEgp: number;
  deliveryDays: number;
  portfolioUrls: string[];
  packages: Array<{
    id: string;
    nameEn: string;
    nameAr: string;
    priceEgp: number;
    deliveryDays: number;
    deliverablesEn: string[];
    deliverablesAr: string[];
  }>;
  status: 'PUBLISHED' | 'PAUSED' | 'ARCHIVED';
  ratingAvg: number;
  reviewCount: number;
  completedOrders: number;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemServiceOrderDocument {
  id: string;
  serviceId: string;
  serviceTitleEn: string;
  serviceTitleAr: string;
  developerId: string;
  storeId: string;
  merchantUserId: string;
  packageId?: string | null;
  quotedPriceEgp: number;
  brief: string;
  status: 'INQUIRY' | 'QUOTED' | 'IN_PROGRESS' | 'DELIVERED' | 'COMPLETED' | 'DISPUTED' | 'CANCELLED';
  disputeReason?: string | null;
  rating?: number | null;
  reviewComment?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemCommissionRuleDocument {
  id: string;
  scope: 'GLOBAL' | 'CATEGORY' | 'DEVELOPER' | 'PROMOTIONAL';
  targetKey?: string | null;
  commissionRatePercent: number;
  active: boolean;
  validUntil?: string | null;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemRevenueLedgerDocument {
  id: string;
  developerId: string;
  appId?: string | null;
  serviceOrderId?: string | null;
  storeId: string;
  type: 'APP_SUBSCRIPTION' | 'APP_ONE_TIME' | 'USAGE_CHARGE' | 'SERVICE_ORDER' | 'REFUND_ADJUSTMENT';
  grossAmountPiastres: number;
  commissionRatePercent: number;
  platformCommissionPiastres: number;
  netDeveloperPiastres: number;
  currency: string;
  status: 'PENDING' | 'AVAILABLE' | 'PAID_OUT' | 'REFUNDED';
  referenceId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EcosystemPayoutDocument {
  id: string;
  developerId: string;
  amountPiastres: number;
  currency: string;
  method: 'BANK_TRANSFER' | 'INSTAPAY' | 'WALLET';
  status: 'REQUESTED' | 'APPROVED' | 'PAID' | 'REJECTED';
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  payoutReference?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationProviderCatalogItem {
  providerKey: string;
  nameEn: string;
  nameAr: string;
  category: 'business_systems' | 'marketing' | 'commerce_ops' | 'automation';
  descriptionEn: string;
  descriptionAr: string;
  credentialFields: Array<{
    key: string;
    labelEn: string;
    labelAr: string;
    secret: boolean;
    required: boolean;
    placeholder?: string;
  }>;
  supportedFeatures: string[];
}

export const INTEGRATION_PROVIDER_CATALOG: IntegrationProviderCatalogItem[] = [
  {
    providerKey: 'google_analytics_4',
    nameEn: 'Google Analytics 4',
    nameAr: 'تحليلات جوجل GA4',
    category: 'marketing',
    descriptionEn: 'Track storefront sessions, product views, checkout funnels, and UTM attribution via Measurement Protocol.',
    descriptionAr: 'تتبع جلسات المتجر ومشاهدات المنتجات ومسار الدفع وإسناد UTM عبر Measurement Protocol.',
    credentialFields: [
      { key: 'measurementId', labelEn: 'Measurement ID (G-XXXX)', labelAr: 'معرف القياس (G-XXXX)', secret: false, required: true, placeholder: 'G-XXXXXXXXXX' },
      { key: 'apiSecret', labelEn: 'Measurement Protocol API Secret', labelAr: 'مفتاح API السري', secret: true, required: true },
    ],
    supportedFeatures: ['utm_attribution', 'server_events', 'ecommerce_funnel'],
  },
  {
    providerKey: 'meta_ads_capi',
    nameEn: 'Meta Ads & Conversions API',
    nameAr: 'إعلانات ميتا وواجهة التحويلات CAPI',
    category: 'marketing',
    descriptionEn: 'Synchronize product catalogs and server-side purchase/cart conversions with Meta Business.',
    descriptionAr: 'مزامنة كتالوج المنتجات وأحداث الشراء والسلة من الخادم مع Meta Business.',
    credentialFields: [
      { key: 'pixelId', labelEn: 'Meta Pixel ID', labelAr: 'معرف بكسل ميتا', secret: false, required: true },
      { key: 'accessToken', labelEn: 'System User Access Token', labelAr: 'رمز وصول النظام', secret: true, required: true },
      { key: 'catalogId', labelEn: 'Product Catalog ID', labelAr: 'معرف كتالوج المنتجات', secret: false, required: false },
    ],
    supportedFeatures: ['capi_events', 'product_feed', 'roas_sync'],
  },
  {
    providerKey: 'whatsapp_business',
    nameEn: 'WhatsApp Business Cloud API',
    nameAr: 'واتساب للأعمال Cloud API',
    category: 'marketing',
    descriptionEn: 'Send approved order updates, abandoned cart reminders, and promotional templates over WhatsApp Business.',
    descriptionAr: 'إرسال تحديثات الطلبات وتذكيرات السلة المتروكة والقوالب التسويقية المعتمدة عبر واتساب.',
    credentialFields: [
      { key: 'phoneNumberId', labelEn: 'Phone Number ID', labelAr: 'معرف رقم الهاتف', secret: false, required: true },
      { key: 'wabaId', labelEn: 'WhatsApp Business Account ID', labelAr: 'معرف حساب واتساب للأعمال', secret: false, required: true },
      { key: 'accessToken', labelEn: 'Permanent Access Token', labelAr: 'رمز الوصول الدائم', secret: true, required: true },
    ],
    supportedFeatures: ['order_notifications', 'abandoned_cart', 'approved_templates'],
  },
  {
    providerKey: 'odoo_erp',
    nameEn: 'Odoo ERP Connector',
    nameAr: 'ربط نظام Odoo ERP',
    category: 'business_systems',
    descriptionEn: 'Bi-directional SKU stock synchronization, invoice export, and warehouse fulfillment sync with Odoo.',
    descriptionAr: 'مزامنة المخزون والفواتير والمستودعات ثنائية الاتجاه مع نظام Odoo ERP.',
    credentialFields: [
      { key: 'baseUrl', labelEn: 'Odoo Instance URL (HTTPS)', labelAr: 'رابط نظام Odoo (HTTPS)', secret: false, required: true, placeholder: 'https://erp.example.com' },
      { key: 'database', labelEn: 'Database Name', labelAr: 'اسم قاعدة البيانات', secret: false, required: true },
      { key: 'apiKey', labelEn: 'Odoo API Key', labelAr: 'مفتاح API', secret: true, required: true },
    ],
    supportedFeatures: ['inventory_sync', 'order_export', 'accounting_ledger'],
  },
  {
    providerKey: 'bosta_shipping',
    nameEn: 'Bosta Logistics',
    nameAr: 'شحن بوسطة Bosta',
    category: 'commerce_ops',
    descriptionEn: 'Automated waybill generation, COD reconciliation, and live shipment status webhooks across Egypt.',
    descriptionAr: 'إصدار بوالص الشحن تلقائياً ومطابقة الدفع عند الاستلام وتحديثات الشحن الفورية في مصر.',
    credentialFields: [
      { key: 'apiKey', labelEn: 'Bosta API Key', labelAr: 'مفتاح Bosta API', secret: true, required: true },
      { key: 'pickupLocationId', labelEn: 'Default Pickup Location ID', labelAr: 'معرف موقع الاستلام الافتراضي', secret: false, required: false },
    ],
    supportedFeatures: ['waybill_creation', 'tracking_webhooks', 'cod_reconciliation'],
  },
  {
    providerKey: 'aramex_shipping',
    nameEn: 'Aramex Express',
    nameAr: 'شحن أرامكس Aramex',
    category: 'commerce_ops',
    descriptionEn: 'Domestic and GCC express shipping rates, AWB printing, and delivery tracking.',
    descriptionAr: 'أسعار الشحن المحلي والخليجي وطباعة البوالص وتتبع التوصيل.',
    credentialFields: [
      { key: 'accountNumber', labelEn: 'Aramex Account Number', labelAr: 'رقم حساب أرامكس', secret: false, required: true },
      { key: 'accountPin', labelEn: 'Account PIN', labelAr: 'الرقم السري للحساب', secret: true, required: true },
      { key: 'username', labelEn: 'API Username', labelAr: 'اسم مستخدم API', secret: false, required: true },
      { key: 'password', labelEn: 'API Password', labelAr: 'كلمة مرور API', secret: true, required: true },
    ],
    supportedFeatures: ['rate_calculator', 'awb_labels', 'gcc_shipping'],
  },
  {
    providerKey: 'webhook_automation_bridge',
    nameEn: 'Make / Zapier / n8n Automation Bridge',
    nameAr: 'جسر الأتمتة Make / Zapier / n8n',
    category: 'automation',
    descriptionEn: 'Trigger external automation scenarios on orders, inventory thresholds, and marketing events with HMAC-signed webhooks.',
    descriptionAr: 'تشغيل سيناريوهات الأتمتة الخارجية عند الطلبات والمخزون وأحداث التسويق عبر Webhooks موقّعة بـ HMAC.',
    credentialFields: [
      { key: 'webhookUrl', labelEn: 'Target HTTPS Webhook URL', labelAr: 'رابط Webhook المستهدف (HTTPS)', secret: false, required: true, placeholder: 'https://hooks.example.com/matager' },
      { key: 'signingSecret', labelEn: 'Optional Shared Secret', labelAr: 'مفتاح توقيع مشترك (اختياري)', secret: true, required: false },
    ],
    supportedFeatures: ['custom_triggers', 'hmac_signing', 'retry_logs'],
  },
  {
    providerKey: 'sms_misr_gateway',
    nameEn: 'SMS Gateway (Egypt & MENA)',
    nameAr: 'بوابة الرسائل القصيرة SMS',
    category: 'marketing',
    descriptionEn: 'Connect your authorized MENA SMS provider endpoint for transactional OTPs and opt-in promotional SMS.',
    descriptionAr: 'ربط مزود الرسائل القصيرة المعتمد لإرسال رسائل الطلبات والحملات التسويقية للمشتركين.',
    credentialFields: [
      { key: 'endpointUrl', labelEn: 'Provider HTTPS Endpoint', labelAr: 'رابط المزود (HTTPS)', secret: false, required: true },
      { key: 'senderId', labelEn: 'Approved Sender ID', labelAr: 'اسم المرسل المعتمد', secret: false, required: true },
      { key: 'apiKey', labelEn: 'API Key / Token', labelAr: 'مفتاح API', secret: true, required: true },
    ],
    supportedFeatures: ['transactional_sms', 'campaign_sms', 'delivery_receipts'],
  },
];
