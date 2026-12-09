import { apiClient } from "./api-client";

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminMeProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  adminRoleId: string | null;
  effectivePermissions: string[];
  isPlatformAdmin: boolean;
}

export interface GlobalSearchResultItem {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface ExecutiveOverviewResponse {
  period: { preset: string; from: string; to: string };
  generatedAt: string;
  fromCache?: boolean;
  currency: string;
  merchants: {
    total: number;
    active: number;
    trial: number;
    pendingVerification: number;
    pastDue: number;
    suspended: number;
    newlyRegistered: number;
    expiredSubscriptions: number;
  };
  stores: {
    total: number;
    active: number;
    publishedStorefronts: number;
    disabledStorefronts: number;
    customDomains: number;
    activePosNodes: number;
    totalPosNodes: number;
  };
  financial: {
    monthlyRecurringRevenue: number;
    subscriptionRevenueCollected: number;
    marketplaceCommissionRevenue: number;
    storeCommissionRevenue: number;
    totalPlatformRevenue: number;
    totalMerchantGmv: number;
    totalPaymentVolume: number;
    successfulPaymentsCount: number;
    failedPaymentsCount: number;
    pendingPaymentsCount: number;
    refundsTotal: number;
    refundsCount: number;
  };
  commerce: {
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    posSales: number;
    posOrdersCount: number;
    storefrontSales: number;
    storefrontOrdersCount: number;
    wholesaleSales: number;
    wholesaleOrdersCount: number;
    averageOrderValue: number;
  };
  charts: {
    revenueTrend: Array<{
      date: string;
      gmv: number;
      orders: number;
      platformRevenue: number;
      newMerchants: number;
    }>;
    planDistribution: Array<{ planCode: string; count: number }>;
    ordersByChannel: Array<{ channel: string; orders: number; sales: number }>;
    paymentsByStatus: Array<{ status: string; count: number }>;
  };
  alerts: Array<{
    id: string;
    severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
    titleEn: string;
    titleAr: string;
    count: number;
    href: string;
  }>;
}

export interface AdminStoreItem {
  id: string;
  name: string;
  subdomain?: string;
  customDomain?: string | null;
  customDomainVerified?: boolean;
  customDomainConflict?: boolean;
  email?: string;
  phone?: string | null;
  country?: string;
  city?: string;
  governorate?: string;
  currency?: string;
  planCode?: string;
  status: string;
  commissionRate?: number;
  gmv30d?: number;
  orders30d?: number;
  isPublished?: boolean;
  commercialRegister?: string | null;
  taxId?: string | null;
  suspensionReason?: string | null;
  suspensionScope?: string | null;
  createdAt?: string;
}

export interface Merchant360Profile {
  store: AdminStoreItem;
  owner: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    status: string;
    emailVerified: boolean;
    lastLoginAt: string | null;
    createdAt: string | null;
  } | null;
  health: {
    status: string;
    score: number;
    reasons: string[];
    onboarding: {
      completedSteps: number;
      totalSteps: number;
      percent: number;
      milestones: Array<{ key: string; completed: boolean }>;
    };
  };
  counts: {
    products: number;
    orders: number;
    posTerminals: number;
    employees: number;
    payments: number;
    openTickets: number;
  };
  subscriptions: Array<Record<string, unknown>>;
  employees: Array<Record<string, unknown>>;
  posTerminals: Array<Record<string, unknown>>;
  recentOrders: Array<Record<string, unknown>>;
  recentPayments: Array<Record<string, unknown>>;
  supportTickets: Array<Record<string, unknown>>;
  notes: Array<{
    id: string;
    authorName: string;
    category: string;
    content: string;
    followUpDate?: string | null;
    createdAt?: string;
  }>;
  auditHistory: Array<Record<string, unknown>>;
}

export interface AdminUserItem {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  status: string;
  emailVerified: boolean;
  storeIds: string[];
  wholesalerId: string | null;
  adminRoleId: string | null;
  adminRoleName: string | null;
  effectivePermissions: string[];
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface AdminRoleItem {
  id: string;
  role?: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  isSystem?: boolean;
  isActive?: boolean;
  permissions: string[];
}

export interface SubscriptionPlanItem {
  id: string;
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
  posEnabled?: boolean;
  storefrontEnabled?: boolean;
  marketplaceEnabled?: boolean;
  customDomainEnabled?: boolean;
  advancedReportsEnabled?: boolean;
  supportLevel?: string;
  isActive?: boolean;
  displayOrder?: number;
}

export interface SubscriptionRecordItem {
  id: string;
  storeId: string;
  storeName?: string;
  storeEmail?: string;
  planCode: string;
  billingCycle?: string;
  status: string;
  amount?: number;
  currency?: string;
  posCount?: number;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string;
  createdAt?: string;
}

export interface PaymentRecordItem {
  id: string;
  storeId?: string;
  storeName?: string;
  orderId?: string;
  orderNumber?: string;
  provider?: string;
  amount: number;
  currency?: string;
  status: string;
  gatewayTransactionId?: string | null;
  gatewayFee?: number;
  refundedAmount?: number;
  reconciliationStatus?: string;
  reconciliationNotes?: string | null;
  createdAt?: string;
}

export interface SupportTicketItem {
  id: string;
  ticketNumber: string;
  storeId?: string | null;
  storeName?: string | null;
  requesterName: string;
  requesterEmail: string;
  category: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: string;
  subject: string;
  description: string;
  assignedToName?: string | null;
  resolution?: string | null;
  createdAt?: string;
  replies: Array<{
    id: string;
    authorName: string;
    authorRole: string;
    message: string;
    isInternal: boolean;
    createdAt: string;
  }>;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  targetStoreId?: string | null;
  result?: string;
  reason?: string | null;
  correlationId?: string | null;
  details?: Record<string, unknown>;
  createdAt?: string;
}

export interface AdminApprovalItem {
  id: string;
  actionType: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedBy: string;
  requestedByName?: string;
  reviewedByName?: string | null;
  reviewNote?: string | null;
  targetStoreId?: string | null;
  entityId?: string | null;
  amount?: number | null;
  currency?: string | null;
  reason: string;
  createdAt?: string;
}

export interface PlatformSettingsData {
  id: string;
  platformNameEn: string;
  platformNameAr: string;
  supportEmail: string;
  supportPhone: string;
  defaultCurrency: string;
  defaultVatRate: number;
  vatEnabled: boolean;
  defaultStoreCommissionRate: number;
  defaultMarketplaceCommissionRate: number;
  maxUploadSizeMb: number;
  maxPosTerminalsPerStore: number;
  maintenanceMode: boolean;
  maintenanceMessageEn?: string;
  maintenanceMessageAr?: string;
  refundApprovalThresholdEgp: number;
  adjustmentApprovalThresholdEgp: number;
  impersonationMaxMinutes: number;
}

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && v !== "all") {
      sp.set(k, String(v));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const adminApi = {
  // Profile & Search
  me: () => apiClient.get<AdminMeProfile>("/admin/me"),
  globalSearch: (q: string) =>
    apiClient.get<{ query: string; results: GlobalSearchResultItem[] }>(`/admin/search${qs({ q })}`),

  // Executive Dashboard
  overview: (params?: { range?: string; from?: string; to?: string; refresh?: boolean }) =>
    apiClient.get<ExecutiveOverviewResponse>(`/admin/overview${qs(params || {})}`),

  // Merchants & Stores
  listStores: (params?: {
    status?: string;
    country?: string;
    plan?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  }) => apiClient.get<PaginatedResponse<AdminStoreItem>>(`/admin/stores${qs(params || {})}`),

  getMerchantProfile: (storeId: string) =>
    apiClient.get<Merchant360Profile>(`/admin/stores/${encodeURIComponent(storeId)}`),

  provisionStore: (payload: {
    storeName: string;
    subdomain?: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone?: string;
    country?: string;
    city?: string;
    plan?: string;
    posNodesCount?: number;
  }) => apiClient.post<AdminStoreItem>("/admin/stores", payload),

  updateStoreStatus: (
    storeId: string,
    payload: {
      status: string;
      reason?: string;
      suspensionScope?: string;
      suspensionExpiresAt?: string;
      internalNote?: string;
      notifyMerchant?: boolean;
    },
  ) => apiClient.patch<AdminStoreItem>(`/admin/stores/${encodeURIComponent(storeId)}/status`, payload),

  updateStoreProfile: (storeId: string, payload: Record<string, unknown>) =>
    apiClient.patch<AdminStoreItem>(`/admin/stores/${encodeURIComponent(storeId)}/profile`, payload),

  updateStoreCommission: (storeId: string, commissionRate: number, reason?: string) =>
    apiClient.patch<AdminStoreItem>(`/admin/stores/${encodeURIComponent(storeId)}/commission`, {
      commissionRate,
      reason,
    }),

  deleteStore: (storeId: string) =>
    apiClient.delete<{ deleted: boolean; id: string }>(`/admin/stores/${encodeURIComponent(storeId)}`),

  addMerchantNote: (
    storeId: string,
    payload: { category: string; content: string; followUpDate?: string },
  ) => apiClient.post(`/admin/stores/${encodeURIComponent(storeId)}/notes`, payload),

  merchantSuccess: () =>
    apiClient.get<{
      summary: {
        total: number;
        healthy: number;
        needsAttention: number;
        atRisk: number;
        inactive: number;
        paymentIssue: number;
        averageOnboardingPercent: number;
      };
      merchants: Array<{
        storeId: string;
        storeName: string;
        email: string | null;
        planCode: string;
        storeStatus: string;
        healthStatus: string;
        healthScore: number;
        reasons: string[];
        onboardingPercent: number;
        onboardingCompleted: number;
        onboardingTotal: number;
        productsCount: number;
        ordersCount: number;
      }>;
    }>("/admin/merchant-success"),

  // Impersonation
  startImpersonation: (
    storeId: string,
    payload: { reason: string; mode?: "READ_ONLY" | "ELEVATED"; durationMinutes?: number },
  ) =>
    apiClient.post<{ session: Record<string, unknown>; launchUrl: string }>(
      `/admin/stores/${encodeURIComponent(storeId)}/impersonate`,
      payload,
    ),
  listImpersonationSessions: () =>
    apiClient.get<Array<Record<string, unknown>>>("/admin/impersonation-sessions"),
  revokeImpersonation: (sessionId: string) =>
    apiClient.post(`/admin/impersonation-sessions/${encodeURIComponent(sessionId)}/revoke`),

  // Users & RBAC
  listRoles: () =>
    apiClient.get<{
      allPermissions: string[];
      builtInRoles: AdminRoleItem[];
      customRoles: AdminRoleItem[];
    }>("/admin/roles"),
  createRole: (payload: {
    nameEn: string;
    nameAr: string;
    descriptionEn?: string;
    descriptionAr?: string;
    permissions: string[];
  }) => apiClient.post<AdminRoleItem>("/admin/roles", payload),
  updateRole: (roleId: string, payload: Record<string, unknown>) =>
    apiClient.patch<AdminRoleItem>(`/admin/roles/${encodeURIComponent(roleId)}`, payload),
  deleteRole: (roleId: string) =>
    apiClient.delete(`/admin/roles/${encodeURIComponent(roleId)}`),
  listUsers: (params?: {
    scope?: "all" | "admins" | "merchants";
    role?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => apiClient.get<PaginatedResponse<AdminUserItem>>(`/admin/users${qs(params || {})}`),
  createAdminUser: (payload: {
    name: string;
    email: string;
    phone?: string;
    role: string;
    adminRoleId?: string;
    initialPassword?: string;
  }) => apiClient.post("/admin/admin-users", payload),
  updateUserAccess: (userId: string, payload: Record<string, unknown>) =>
    apiClient.patch(`/admin/users/${encodeURIComponent(userId)}/access`, payload),
  revokeUserSessions: (userId: string, reason?: string) =>
    apiClient.post(`/admin/users/${encodeURIComponent(userId)}/revoke-sessions`, { reason }),

  // Subscriptions & Plans
  listPlans: () => apiClient.get<SubscriptionPlanItem[]>("/admin/plans"),
  upsertPlan: (payload: Record<string, unknown>) =>
    apiClient.post<SubscriptionPlanItem>("/admin/plans", payload),
  listSubscriptions: (params?: {
    status?: string;
    planCode?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) =>
    apiClient.get<PaginatedResponse<SubscriptionRecordItem>>(`/admin/subscriptions${qs(params || {})}`),
  updateSubscription: (subscriptionId: string, payload: Record<string, unknown>) =>
    apiClient.patch(`/admin/subscriptions/${encodeURIComponent(subscriptionId)}`, payload),

  // Finance, Payments, Kashier, Reconciliation & Commissions
  revenueBreakdown: () =>
    apiClient.get<{
      currency: string;
      platformRevenue: {
        saasSubscriptions: number;
        marketplaceCommissions: number;
        storeCommissions: number;
        netAdjustments: number;
        totalPlatformRevenue: number;
      };
      ecosystemVolume: {
        merchantRetailSales: number;
        marketplaceTransactionValue: number;
        supplierPayableAmounts: number;
        merchantTaxesCollected: number;
        gatewayFees: number;
        refundsTotal: number;
      };
    }>("/admin/finance/revenue"),
  listPayments: (params?: {
    provider?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => apiClient.get<PaginatedResponse<PaymentRecordItem>>(`/admin/finance/payments${qs(params || {})}`),
  listKashierWebhooks: () =>
    apiClient.get<Array<Record<string, unknown>>>("/admin/finance/kashier-webhooks"),
  reconciliation: () =>
    apiClient.get<{
      summary: {
        totalPaymentsChecked: number;
        totalWebhooksChecked: number;
        discrepanciesCount: number;
        unresolvedCount: number;
      };
      discrepancies: Array<{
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
      }>;
    }>("/admin/finance/reconciliation"),
  resolveReconciliation: (paymentId: string, payload: { status: string; notes: string }) =>
    apiClient.patch(`/admin/finance/reconciliation/${encodeURIComponent(paymentId)}`, payload),
  initiateRefund: (paymentId: string, payload: { reason: string; amount?: number }) =>
    apiClient.post<{ requiresApproval: boolean; message?: string }>(
      `/admin/finance/payments/${encodeURIComponent(paymentId)}/refund`,
      payload,
    ),
  listAdjustments: () => apiClient.get<Array<Record<string, unknown>>>("/admin/finance/adjustments"),
  createAdjustment: (payload: {
    storeId: string;
    type: string;
    amount: number;
    currency?: string;
    reason: string;
    supportingReference?: string;
  }) => apiClient.post("/admin/finance/adjustments", payload),
  listCommissionRules: () =>
    apiClient.get<Array<Record<string, unknown>>>("/admin/finance/commission-rules"),
  createCommissionRule: (payload: Record<string, unknown>) =>
    apiClient.post("/admin/finance/commission-rules", payload),

  // Commerce Oversight
  catalog: (params?: { search?: string; status?: string; integrityOnly?: boolean; page?: number }) =>
    apiClient.get<{
      summary: Record<string, number>;
      items: Array<Record<string, unknown>>;
      total: number;
      page: number;
      totalPages: number;
    }>(`/admin/commerce/catalog${qs(params || {})}`),
  moderateProduct: (productId: string, payload: { moderationStatus: string; reason?: string }) =>
    apiClient.patch(`/admin/commerce/catalog/${encodeURIComponent(productId)}/moderate`, payload),
  inventory: (params?: { lowStockOnly?: boolean }) =>
    apiClient.get<{
      summary: Record<string, number>;
      items: Array<Record<string, unknown>>;
      recentMovements: Array<Record<string, unknown>>;
    }>(`/admin/commerce/inventory${qs(params || {})}`),
  pos: () =>
    apiClient.get<{
      summary: Record<string, number>;
      terminals: Array<Record<string, unknown>>;
      recentShifts: Array<Record<string, unknown>>;
      recentPosTransactions: Array<Record<string, unknown>>;
    }>("/admin/commerce/pos"),
  storefronts: () =>
    apiClient.get<{
      summary: Record<string, number>;
      storefronts: Array<Record<string, unknown>>;
    }>("/admin/commerce/storefronts"),
  orders: (params?: { channel?: string; status?: string; search?: string; page?: number }) =>
    apiClient.get<PaginatedResponse<Record<string, unknown>>>(`/admin/commerce/orders${qs(params || {})}`),
  orderIntervention: (orderId: string, payload: { action: string; note: string }) =>
    apiClient.post(`/admin/commerce/orders/${encodeURIComponent(orderId)}/intervention`, payload),
  shipping: () =>
    apiClient.get<{
      summary: Record<string, number>;
      carriers: Array<{ code: string; name: string; status: string; shipmentsCount: number }>;
      recentShipments: Array<Record<string, unknown>>;
    }>("/admin/commerce/shipping"),
  listCampaigns: () => apiClient.get<Array<Record<string, unknown>>>("/admin/marketing/campaigns"),
  createCampaign: (payload: Record<string, unknown>) =>
    apiClient.post("/admin/marketing/campaigns", payload),
  toggleCampaign: (campaignId: string, isActive: boolean) =>
    apiClient.patch(`/admin/marketing/campaigns/${encodeURIComponent(campaignId)}/toggle`, { isActive }),

  // Support, Leads, Notifications
  listRequests: (status?: string) =>
    apiClient.get<Array<Record<string, unknown>>>(`/admin/requests${qs({ status })}`),
  updateLeadRequest: (leadId: string, payload: { status: string; notes?: string }) =>
    apiClient.patch(`/admin/requests/${encodeURIComponent(leadId)}`, payload),
  listTickets: (params?: { status?: string; priority?: string; search?: string }) =>
    apiClient.get<SupportTicketItem[]>(`/admin/tickets${qs(params || {})}`),
  createTicket: (payload: Record<string, unknown>) =>
    apiClient.post<SupportTicketItem>("/admin/tickets", payload),
  updateTicket: (ticketId: string, payload: Record<string, unknown>) =>
    apiClient.patch<SupportTicketItem>(`/admin/tickets/${encodeURIComponent(ticketId)}`, payload),
  replyTicket: (ticketId: string, payload: { message: string; isInternal?: boolean }) =>
    apiClient.post<SupportTicketItem>(
      `/admin/tickets/${encodeURIComponent(ticketId)}/replies`,
      payload,
    ),
  listNotifications: () => apiClient.get<Array<Record<string, unknown>>>("/admin/notifications"),
  sendNotification: (payload: Record<string, unknown>) =>
    apiClient.post("/admin/notifications/send", payload),

  // Security, Audit, Approvals
  securityOverview: () =>
    apiClient.get<{
      summary: Record<string, number>;
      alerts: Array<{
        id: string;
        severity: string;
        category: string;
        title: string;
        count: number;
        latestAt: string | null;
      }>;
      recentPrivilegedActions: AuditLogItem[];
    }>("/admin/security/overview"),
  listAuditLogs: (params?: {
    search?: string;
    action?: string;
    result?: string;
    page?: number;
    limit?: number;
  }) => apiClient.get<PaginatedResponse<AuditLogItem>>(`/admin/audit-logs${qs(params || {})}`),
  listApprovals: (status?: string) =>
    apiClient.get<AdminApprovalItem[]>(`/admin/approvals${qs({ status })}`),
  reviewApproval: (approvalId: string, payload: { decision: "APPROVED" | "REJECTED"; reviewNote: string }) =>
    apiClient.post(`/admin/approvals/${encodeURIComponent(approvalId)}/review`, payload),

  // System Health, Incidents, Feature Flags, Settings, Exports
  systemHealth: () =>
    apiClient.get<{
      status: string;
      timestamp: string;
      runtime: Record<string, string | number>;
      dependencies: Record<string, string>;
      signals: Record<string, number>;
      incidents: Array<Record<string, unknown>>;
    }>("/admin/system/health"),
  createIncident: (payload: Record<string, unknown>) =>
    apiClient.post("/admin/system/incidents", payload),
  updateIncident: (incidentId: string, payload: Record<string, unknown>) =>
    apiClient.patch(`/admin/system/incidents/${encodeURIComponent(incidentId)}`, payload),
  listFeatureFlags: () => apiClient.get<Array<Record<string, unknown>>>("/admin/feature-flags"),
  createFeatureFlag: (payload: Record<string, unknown>) =>
    apiClient.post("/admin/feature-flags", payload),
  updateFeatureFlag: (id: string, payload: Record<string, unknown>) =>
    apiClient.patch(`/admin/feature-flags/${encodeURIComponent(id)}`, payload),
  getSettings: () => apiClient.get<PlatformSettingsData>("/admin/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    apiClient.patch<PlatformSettingsData>("/admin/settings", payload),

  downloadCsv: async (path: string, filename: string) => {
    const { blob, filename: serverFilename } = await apiClient.downloadBlob(path);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = serverFilename || filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
