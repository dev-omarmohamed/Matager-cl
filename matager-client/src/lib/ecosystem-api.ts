import { apiClient } from "./api-client";

export type DeveloperAccountType =
  | "INDIVIDUAL"
  | "DEVELOPMENT_AGENCY"
  | "TECHNOLOGY_PARTNER"
  | "MARKETING_PARTNER"
  | "INTEGRATION_PROVIDER";

export type EcosystemAppType =
  | "BACKEND_INTEGRATION"
  | "STOREFRONT_UI_EXTENSION"
  | "THEME_PACKAGE"
  | "MARKETING_APP"
  | "DATA_ANALYTICS"
  | "BUSINESS_MANAGEMENT"
  | "AUTOMATION"
  | "SHIPPING_LOGISTICS"
  | "PAYMENT_INTEGRATION"
  | "ERP_CRM";

export type EcosystemAppCategory =
  | "store_design"
  | "themes"
  | "ui_components"
  | "marketing"
  | "analytics"
  | "customer_experience"
  | "payments"
  | "shipping"
  | "inventory"
  | "erp_crm"
  | "automation"
  | "productivity"
  | "ai_apps"
  | "business_management";

export type EcosystemPricingModel =
  | "FREE"
  | "ONE_TIME"
  | "MONTHLY_SUBSCRIPTION"
  | "ANNUAL_SUBSCRIPTION"
  | "USAGE_BASED"
  | "TIERED"
  | "FREEMIUM"
  | "CUSTOM_SERVICE";

export const ALL_ECOSYSTEM_SCOPES = [
  "products:read",
  "products:write",
  "orders:read",
  "orders:write",
  "customers:read",
  "customers:write",
  "inventory:read",
  "inventory:write",
  "marketing:read",
  "marketing:write",
  "storefront:read",
  "storefront:write",
  "webhooks:manage",
] as const;

export const ALL_WEBHOOK_EVENTS = [
  "product.created",
  "product.updated",
  "product.deleted",
  "order.created",
  "order.updated",
  "order.paid",
  "order.cancelled",
  "customer.created",
  "customer.updated",
  "cart.abandoned",
  "inventory.updated",
  "discount.created",
  "checkout.completed",
  "payment.succeeded",
  "payment.failed",
  "refund.created",
] as const;

export interface DeveloperAccount {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  accountType: DeveloperAccountType;
  companyName?: string;
  country: string;
  phone?: string;
  websiteUrl?: string;
  portfolioUrl?: string;
  bioEn?: string;
  bioAr?: string;
  verificationStatus: "PENDING" | "IN_REVIEW" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  canSubmitApps: boolean;
  sandboxStoreId?: string | null;
  createdAt: string;
}

export interface EcosystemApp {
  id: string;
  slug: string;
  developerId: string;
  developerName: string;
  nameEn: string;
  nameAr: string;
  taglineEn: string;
  taglineAr: string;
  descriptionEn: string;
  descriptionAr: string;
  logoUrl?: string;
  appType: EcosystemAppType;
  category: EcosystemAppCategory;
  status: "DRAFT" | "IN_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "PUBLISHED" | "SUSPENDED" | "UNPUBLISHED";
  featured: boolean;
  requestedScopes: string[];
  approvedScopes: string[];
  hasSensitiveScopes: boolean;
  pricingModel: EcosystemPricingModel;
  priceEgp: number;
  currentVersion: string;
  oauthClientId: string;
  oauthClientSecretPrefix: string;
  installCount: number;
  activeInstallCount: number;
  ratingAvg: number;
  reviewCount: number;
  reviewNotes?: string | null;
  builderExtension?: any;
  themePackage?: any;
  createdAt: string;
  updatedAt: string;
}

export interface InstalledBuilderExtension {
  installationId: string;
  appId: string;
  appNameEn: string;
  appNameAr: string;
  developerName: string;
  version: string;
  manifest: {
    extensionKey: string;
    nameEn: string;
    nameAr: string;
    descriptionEn?: string;
    descriptionAr?: string;
    category: "navigation" | "marketing" | "ecommerce" | "content" | "layout";
    renderPreset: string;
    supportsDataBinding: boolean;
    allowedDataSources: string[];
    propsSchema: Array<{
      key: string;
      labelEn: string;
      labelAr: string;
      type: string;
      defaultValue?: unknown;
    }>;
    defaultProps: Record<string, unknown>;
  };
}

export const ecosystemApi = {
  // Developer Portal
  getDeveloperAccount: () => apiClient.get<DeveloperAccount | null>("/developer/account"),
  registerDeveloper: (payload: Record<string, unknown>) =>
    apiClient.post<DeveloperAccount>("/developer/register", payload),
  updateDeveloperProfile: (payload: Record<string, unknown>) =>
    apiClient.patch<DeveloperAccount>("/developer/profile", payload),
  provisionSandboxStore: () =>
    apiClient.post<{ sandboxStoreId: string; subdomain: string }>("/developer/sandbox/provision"),
  getDeveloperDashboard: () => apiClient.get<any>("/developer/dashboard"),
  listDeveloperOrgs: () => apiClient.get<any[]>("/developer/organizations"),
  createDeveloperOrg: (payload: { name: string; websiteUrl?: string; description?: string }) =>
    apiClient.post<any>("/developer/organizations", payload),
  inviteOrgMember: (orgId: string, payload: { email: string; name?: string; role: string }) =>
    apiClient.post<any>(`/developer/organizations/${orgId}/members`, payload),
  revokeOrgMember: (orgId: string, memberId: string) =>
    apiClient.delete<any>(`/developer/organizations/${orgId}/members/${memberId}`),

  // Developer Apps, Versions, Keys & Webhooks
  listDeveloperApps: () => apiClient.get<EcosystemApp[]>("/developer/apps"),
  createApp: (payload: Record<string, unknown>) =>
    apiClient.post<{ app: EcosystemApp; clientSecret: string }>("/developer/apps", payload),
  updateApp: (appId: string, payload: Record<string, unknown>) =>
    apiClient.patch<EcosystemApp>(`/developer/apps/${appId}`, payload),
  submitAppForReview: (appId: string) => apiClient.post<EcosystemApp>(`/developer/apps/${appId}/submit`),
  publishApp: (appId: string) => apiClient.post<EcosystemApp>(`/developer/apps/${appId}/publish`),
  unpublishApp: (appId: string) => apiClient.post<EcosystemApp>(`/developer/apps/${appId}/unpublish`),
  rotateClientSecret: (appId: string) =>
    apiClient.post<{ clientId: string; clientSecret: string; prefix: string }>(
      `/developer/apps/${appId}/rotate-secret`,
    ),
  listAppVersions: (appId: string) => apiClient.get<any[]>(`/developer/apps/${appId}/versions`),
  createAppVersion: (appId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/developer/apps/${appId}/versions`, payload),
  listApiKeys: (appId: string) => apiClient.get<any[]>(`/developer/apps/${appId}/api-keys`),
  createApiKey: (appId: string, payload: Record<string, unknown>) =>
    apiClient.post<{ keyRecord: any; apiKey: string }>(`/developer/apps/${appId}/api-keys`, payload),
  revokeApiKey: (appId: string, keyId: string) =>
    apiClient.delete<any>(`/developer/apps/${appId}/api-keys/${keyId}`),
  listApiLogs: (appId: string) => apiClient.get<any[]>(`/developer/apps/${appId}/api-logs`),
  listWebhooks: (appId: string) => apiClient.get<any[]>(`/developer/apps/${appId}/webhooks`),
  createWebhook: (appId: string, payload: Record<string, unknown>) =>
    apiClient.post<{ webhook: any; signingSecret: string }>(`/developer/apps/${appId}/webhooks`, payload),
  deleteWebhook: (webhookId: string) => apiClient.delete<any>(`/developer/webhooks/${webhookId}`),
  listWebhookDeliveries: (appId: string) =>
    apiClient.get<any[]>(`/developer/apps/${appId}/webhook-deliveries`),
  retryWebhookDelivery: (deliveryId: string) =>
    apiClient.post<any>(`/developer/webhook-deliveries/${deliveryId}/retry`),
  createServiceListing: (payload: Record<string, unknown>) =>
    apiClient.post<any>("/developer/services", payload),
  getDeveloperFinance: () => apiClient.get<any>("/developer/finance"),
  requestDeveloperPayout: (payload: { amountEgp: number; method: string; notes?: string }) =>
    apiClient.post<any>("/developer/payouts", payload),
  getOpenApiDocs: () => apiClient.get<any>("/open-api/v1/docs"),

  // App Marketplace, Integration Hub & Design Services (Merchant)
  discoverApps: (params?: Record<string, string>) => {
    const qs = params ? new URLSearchParams(params).toString() : "";
    return apiClient.get<EcosystemApp[]>(`/app-marketplace/apps${qs ? `?${qs}` : ""}`);
  },
  getAppDetails: (appIdOrSlug: string) =>
    apiClient.get<{ app: EcosystemApp; versions: any[]; reviews: any[] }>(
      `/app-marketplace/apps/${encodeURIComponent(appIdOrSlug)}`,
    ),
  getIntegrationCatalog: () => apiClient.get<any[]>("/app-marketplace/integrations/catalog"),
  listServices: (category?: string) =>
    apiClient.get<any[]>(
      `/app-marketplace/services${category ? `?category=${encodeURIComponent(category)}` : ""}`,
    ),
  listStoreApps: (storeId: string) => apiClient.get<any[]>(`/stores/${storeId}/apps`),
  listBuilderExtensions: (storeId: string) =>
    apiClient.get<InstalledBuilderExtension[]>(`/stores/${storeId}/apps/builder-extensions`),
  installApp: (storeId: string, appId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/apps/${appId}/install`, payload),
  updateInstallation: (storeId: string, installationId: string, payload: Record<string, unknown>) =>
    apiClient.patch<any>(`/stores/${storeId}/apps/${installationId}`, payload),
  uninstallApp: (storeId: string, installationId: string) =>
    apiClient.delete<any>(`/stores/${storeId}/apps/${installationId}`),
  applyThemeToStudio: (storeId: string, appId: string) =>
    apiClient.post<any>(`/stores/${storeId}/apps/${appId}/apply-theme`),
  reviewApp: (storeId: string, appId: string, payload: { rating: number; title?: string; comment: string }) =>
    apiClient.post<any>(`/stores/${storeId}/apps/${appId}/reviews`, payload),
  listStoreIntegrations: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/integrations`),
  connectIntegration: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/integrations/connect`, payload),
  testIntegration: (storeId: string, integrationId: string) =>
    apiClient.post<any>(`/stores/${storeId}/integrations/${integrationId}/test`),
  disconnectIntegration: (storeId: string, integrationId: string) =>
    apiClient.delete<any>(`/stores/${storeId}/integrations/${integrationId}`),
  listIntegrationLogs: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/integrations/logs`),
  listServiceOrders: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/services/orders`),
  createServiceOrder: (storeId: string, payload: { serviceId: string; packageId?: string; brief: string }) =>
    apiClient.post<any>(`/stores/${storeId}/services/orders`, payload),

  // Marketing Ecosystem (Merchant)
  getMarketingOverview: (storeId: string) =>
    apiClient.get<any>(`/stores/${storeId}/marketing/overview`),
  listCampaigns: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/campaigns`),
  createCampaign: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/campaigns`, payload),
  updateCampaignStatus: (storeId: string, campaignId: string, status: string) =>
    apiClient.patch<any>(`/stores/${storeId}/marketing/campaigns/${campaignId}/status`, { status }),
  launchCampaign: (storeId: string, campaignId: string) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/campaigns/${campaignId}/launch`),
  duplicateCampaign: (storeId: string, campaignId: string) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/campaigns/${campaignId}/duplicate`),
  listSegments: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/segments`),
  createSegment: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/segments`, payload),
  evaluateSegment: (storeId: string, segmentId: string) =>
    apiClient.get<any>(`/stores/${storeId}/marketing/segments/${segmentId}/evaluate`),
  deleteSegment: (storeId: string, segmentId: string) =>
    apiClient.delete<any>(`/stores/${storeId}/marketing/segments/${segmentId}`),
  listAutomations: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/automations`),
  createAutomation: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/automations`, payload),
  toggleAutomation: (storeId: string, automationId: string, active: boolean) =>
    apiClient.patch<any>(`/stores/${storeId}/marketing/automations/${automationId}/toggle`, { active }),
  testAutomation: (storeId: string, automationId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/automations/${automationId}/test`, payload),
  listAutomationRuns: (storeId: string, automationId?: string) =>
    apiClient.get<any[]>(
      `/stores/${storeId}/marketing/automation-runs${automationId ? `?automationId=${automationId}` : ""}`,
    ),
  listConsents: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/consents`),
  upsertConsent: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/consents`, payload),
  listAffiliatePrograms: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/affiliate-programs`),
  createAffiliateProgram: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/affiliate-programs`, payload),
  listAffiliates: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/affiliates`),
  inviteAffiliate: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.post<any>(`/stores/${storeId}/marketing/affiliates`, payload),
  listAffiliateEvents: (storeId: string) =>
    apiClient.get<any[]>(`/stores/${storeId}/marketing/affiliate-events`),
  approveAffiliateEvent: (storeId: string, eventId: string, markPaid = false) =>
    apiClient.patch<any>(`/stores/${storeId}/marketing/affiliate-events/${eventId}/approve`, {
      markPaid,
    }),

  // Super Admin Ecosystem Control Center
  adminGetOverview: () => apiClient.get<any>("/admin/ecosystem/overview"),
  adminListDevelopers: (status?: string) =>
    apiClient.get<DeveloperAccount[]>(
      `/admin/ecosystem/developers${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  adminReviewDeveloper: (developerId: string, payload: { status: string; reason?: string }) =>
    apiClient.patch<any>(`/admin/ecosystem/developers/${developerId}/review`, payload),
  adminListApps: (status?: string) =>
    apiClient.get<EcosystemApp[]>(
      `/admin/ecosystem/apps${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  adminReviewApp: (appId: string, payload: { decision: string; notes?: string; approvedScopes?: string[] }) =>
    apiClient.patch<any>(`/admin/ecosystem/apps/${appId}/review`, payload),
  adminToggleFeatured: (appId: string, featured: boolean) =>
    apiClient.patch<any>(`/admin/ecosystem/apps/${appId}/featured`, { featured }),
  adminListCommissionRules: () => apiClient.get<any[]>("/admin/ecosystem/commission-rules"),
  adminUpsertCommissionRule: (payload: Record<string, unknown>) =>
    apiClient.post<any>("/admin/ecosystem/commission-rules", payload),
  adminListPayouts: () => apiClient.get<any[]>("/admin/ecosystem/payouts"),
  adminReviewPayout: (payoutId: string, payload: { status: string; payoutReference?: string; notes?: string }) =>
    apiClient.patch<any>(`/admin/ecosystem/payouts/${payoutId}/review`, payload),
  adminListAuditLogs: () => apiClient.get<any[]>("/admin/ecosystem/audit-logs"),
};
