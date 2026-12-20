import { apiClient, API_BASE_URL } from "./api-client";

export type StudioBlockType =
  | "announcement_bar"
  | "header_nav"
  | "footer_bar"
  | "hero_banner"
  | "featured_banner"
  | "countdown_banner"
  | "trust_badges"
  | "newsletter_capture"
  | "product_grid"
  | "product_carousel"
  | "category_strip"
  | "collection_grid"
  | "image_with_text"
  | "faq_accordion"
  | "testimonials_grid"
  | "video_embed"
  | "social_links"
  | "custom_collection_view"
  | "rich_text"
  | "spacer_divider"
  | "third_party_extension";

export interface StudioThemeTokens {
  primaryColor: string;
  accentColor: string;
  canvasColor: string;
  surfaceColor: string;
  textColor: string;
  radius: "none" | "sm" | "md" | "lg" | "full";
  density: "compact" | "comfortable" | "spacious";
  headingFont: "jakarta" | "inter" | "ibm_arabic";
  bodyFont: "inter" | "ibm_arabic" | "system";
  headerStyle: "minimal" | "centered" | "split";
}

export interface StudioBlock {
  id: string;
  type: StudioBlockType;
  label: string;
  visible: boolean;
  locked?: boolean;
  props: Record<string, unknown>;
  style?: {
    paddingY?: "none" | "sm" | "md" | "lg" | "xl";
    background?: "canvas" | "surface" | "accent" | "dark";
    maxWidth?: "full" | "xl" | "lg" | "md";
    align?: "start" | "center" | "end";
    hideOnDesktop?: boolean;
    hideOnTablet?: boolean;
    hideOnMobile?: boolean;
  };
  visibilityRule?: {
    authState?: "all" | "guest" | "authenticated";
    minItemsRequired?: boolean;
  };
  dataBinding?: {
    source: "none" | "products" | "categories" | "custom_schema";
    schemaSlug?: string;
    limit?: number;
    sortBy?: "newest" | "price_asc" | "price_desc" | "featured";
    filterField?: string;
    filterValue?: string;
  };
}

export interface StudioPageSeo {
  metaTitleEn?: string;
  metaTitleAr?: string;
  metaDescriptionEn?: string;
  metaDescriptionAr?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
}

export interface StudioPage {
  id: string;
  storeId: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  pageType: "home" | "catalog" | "landing" | "about" | "contact" | "faq" | "custom";
  status: "DRAFT" | "PUBLISHED";
  version: number;
  publishedVersion: number;
  themeTokens: StudioThemeTokens;
  draftBlocks: StudioBlock[];
  publishedBlocks: StudioBlock[];
  seo?: StudioPageSeo;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRevision {
  id: string;
  storeId: string;
  pageId: string;
  slug: string;
  version: number;
  note?: string;
  themeTokens: StudioThemeTokens;
  blocks: StudioBlock[];
  createdBy: string;
  createdAt: string;
}

export interface StudioTemplate {
  id: string;
  storeId: string;
  kind: "section" | "page";
  nameEn: string;
  nameAr: string;
  category: string;
  blocks: StudioBlock[];
  themeTokens?: StudioThemeTokens;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioPosQuickTile {
  id: string;
  labelEn: string;
  labelAr: string;
  color: string;
  productId?: string;
  categoryId?: string;
  actionType: "product" | "category" | "discount" | "note";
  value?: string;
}

export interface StudioPosConfig {
  id: string;
  storeId: string;
  layoutMode: "grid_left" | "cart_left" | "compact_kiosk";
  gridColumns: number;
  tileSize: "compact" | "comfortable" | "touch_xl";
  showProductImages: boolean;
  showStockBadges: boolean;
  enableBarcodeFocusLock: boolean;
  enableSoundFeedback: boolean;
  autoPrintReceipt: boolean;
  blindShiftClose: boolean;
  requireManagerPinAboveDiscountPercent: number;
  maxCashierDiscountPercent: number;
  quickCashDenominations: number[];
  enabledPaymentMethods: Array<"CASH" | "CARD" | "WALLET" | "INSTAPAY" | "SPLIT">;
  enabledActions: {
    holdCart: boolean;
    splitPayment: boolean;
    applyDiscount: boolean;
    customerLookup: boolean;
    returnsExchange: boolean;
    cashDrawer: boolean;
    customPriceOverride: boolean;
    shiftSummary: boolean;
  };
  quickTiles: StudioPosQuickTile[];
  receipt: {
    paperWidth: "80mm" | "58mm";
    showLogo: boolean;
    showStoreAddress: boolean;
    showCashierName: boolean;
    showTerminalCode: boolean;
    showTaxBreakdown: boolean;
    showBarcode: boolean;
    showQrCode: boolean;
    headerEn: string;
    headerAr: string;
    footerEn: string;
    footerAr: string;
    legalNoticeEn: string;
    legalNoticeAr: string;
  };
  updatedAt: string;
}

export type StudioFieldType =
  | "text"
  | "richtext"
  | "number"
  | "decimal"
  | "currency"
  | "boolean"
  | "date"
  | "datetime"
  | "select"
  | "multiselect"
  | "color"
  | "image_url"
  | "file_url"
  | "url"
  | "email"
  | "phone"
  | "json"
  | "relation";

export interface StudioSchemaField {
  key: string;
  labelEn: string;
  labelAr: string;
  type: StudioFieldType;
  required?: boolean;
  unique?: boolean;
  searchable?: boolean;
  showInTable?: boolean;
  localized?: boolean;
  options?: string[];
  relationTarget?: string;
  relationCardinality?: "one_to_one" | "one_to_many" | "many_to_many";
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  defaultValue?: unknown;
  placeholderEn?: string;
  placeholderAr?: string;
}

export interface StudioSchema {
  id: string;
  storeId: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  icon: string;
  isPublicRead: boolean;
  version?: number;
  fields: StudioSchemaField[];
  recordCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRecord {
  id: string;
  storeId: string;
  schemaId: string;
  schemaSlug: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  data: Record<string, unknown>;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioSchemaImpactReport {
  totalRecords: number;
  isDestructive: boolean;
  removedFields: Array<{ key: string; affectedRecords: number }>;
  typeChanges: Array<{ key: string; from: string; to: string; affectedRecords: number }>;
  newlyRequired: Array<{ key: string; missingInRecords: number }>;
}

export interface StudioImportReport {
  dryRun: boolean;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  createdCount: number;
  errors: Array<{ rowIndex: number; message: string }>;
}

export type StudioWorkflowTrigger =
  | "order.created"
  | "order.status_changed"
  | "pos.checkout_completed"
  | "pos.shift_closed"
  | "inventory.low_stock"
  | "customer.created"
  | "studio.record_created"
  | "studio.record_updated"
  | "manual.trigger";

export type StudioConditionOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "in";

export interface StudioWorkflowCondition {
  id: string;
  field: string;
  operator: StudioConditionOperator;
  value: string | number | boolean;
}

export type StudioWorkflowActionType =
  | "create_record"
  | "update_record"
  | "add_tag"
  | "send_notification"
  | "webhook_dispatch"
  | "apply_pos_alert"
  | "log_audit";

export interface StudioWorkflowAction {
  id: string;
  type: StudioWorkflowActionType;
  label: string;
  config: Record<string, unknown>;
}

export interface StudioWorkflow {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  trigger: StudioWorkflowTrigger;
  triggerSchemaSlug?: string;
  conditionLogic: "AND" | "OR";
  conditions: StudioWorkflowCondition[];
  actions: StudioWorkflowAction[];
  isActive: boolean;
  runCount: number;
  lastRunAt?: string | null;
  lastRunStatus?: "SUCCESS" | "SKIPPED" | "FAILED" | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioWorkflowRun {
  id: string;
  storeId: string;
  workflowId: string;
  workflowNameEn: string;
  trigger: StudioWorkflowTrigger;
  dryRun: boolean;
  matched: boolean;
  status: "SUCCESS" | "SKIPPED" | "FAILED";
  inputPayload: Record<string, unknown>;
  conditionResults: Array<{
    conditionId: string;
    field: string;
    operator: StudioConditionOperator;
    expected: unknown;
    actual: unknown;
    passed: boolean;
  }>;
  stepResults: Array<{
    actionId: string;
    type: StudioWorkflowActionType;
    label: string;
    status: "EXECUTED" | "SIMULATED" | "SKIPPED" | "FAILED";
    output?: Record<string, unknown>;
    error?: string;
  }>;
  durationMs: number;
  createdAt: string;
}

export interface StudioLiveProduct {
  id: string;
  name: string;
  nameAr?: string;
  sku?: string;
  price: number;
  compareAtPrice?: number | null;
  stockQty: number;
  categoryId?: string | null;
  categoryName?: string | null;
  imageUrl?: string | null;
  featured?: boolean;
}

export interface StudioLiveCategory {
  id: string;
  name: string;
  nameAr?: string;
  slug?: string;
  productCount?: number;
}

export interface StudioMediaAsset {
  id: string;
  fileName: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  folder?: string;
  createdAt: string;
}

export interface StudioOverviewResponse {
  storeId: string;
  storeName: string;
  storeSubdomain: string;
  currency: string;
  pages: StudioPage[];
  posConfig: StudioPosConfig;
  schemas: StudioSchema[];
  workflows: StudioWorkflow[];
  recentRuns: StudioWorkflowRun[];
  templates: StudioTemplate[];
  liveProducts: StudioLiveProduct[];
  liveCategories: StudioLiveCategory[];
  schemaRecordsPreview: Record<string, StudioRecord[]>;
  mediaAssets: StudioMediaAsset[];
  stats: {
    totalPages: number;
    publishedPages: number;
    totalSchemas: number;
    totalRecords: number;
    totalWorkflows: number;
    activeWorkflows: number;
  };
}

export interface StudioPublicPageResponse {
  storeId: string;
  storeName: string;
  storeSubdomain: string;
  currency: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  publishedVersion: number;
  publishedAt?: string | null;
  hasMerchantPublish?: boolean;
  themeTokens: StudioThemeTokens;
  blocks: StudioBlock[];
  seo?: StudioPageSeo;
  liveProducts: StudioLiveProduct[];
  liveCategories: StudioLiveCategory[];
  boundCollections: Record<string, { schema: StudioSchema; records: StudioRecord[] }>;
}

export async function fetchPublicStudioPageServer(
  storeKey: string,
  slug: string,
): Promise<StudioPublicPageResponse | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/studio/public/${encodeURIComponent(storeKey)}/pages/${encodeURIComponent(slug)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? json) as StudioPublicPageResponse;
  } catch {
    return null;
  }
}

export const studioApi = {
  getOverview: (storeId: string) =>
    apiClient.get<StudioOverviewResponse>(`/stores/${encodeURIComponent(storeId)}/studio/overview`),

  listMedia: (storeId: string) =>
    apiClient.get<StudioMediaAsset[]>(`/stores/${encodeURIComponent(storeId)}/studio/media`),

  uploadMedia: (storeId: string, file: File) =>
    apiClient.upload(file, { storeId, folder: "studio" }),

  // Pages & Templates
  listPages: (storeId: string) =>
    apiClient.get<StudioPage[]>(`/stores/${encodeURIComponent(storeId)}/studio/pages`),

  createPage: (
    storeId: string,
    body: {
      slug: string;
      titleEn: string;
      titleAr: string;
      pageType?: StudioPage["pageType"];
      draftBlocks?: StudioBlock[];
      themeTokens?: StudioThemeTokens;
      seo?: StudioPageSeo;
    },
  ) => apiClient.post<StudioPage>(`/stores/${encodeURIComponent(storeId)}/studio/pages`, body),

  duplicatePage: (
    storeId: string,
    pageId: string,
    body: { slug: string; titleEn?: string; titleAr?: string },
  ) =>
    apiClient.post<StudioPage>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}/duplicate`,
      body,
    ),

  updatePage: (
    storeId: string,
    pageId: string,
    body: Partial<Pick<StudioPage, "titleEn" | "titleAr" | "draftBlocks" | "themeTokens" | "seo">>,
  ) =>
    apiClient.put<StudioPage>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}`,
      body,
    ),

  publishPage: (storeId: string, pageId: string, note?: string) =>
    apiClient.post<{ page: StudioPage; revision: StudioRevision }>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}/publish`,
      { note },
    ),

  listRevisions: (storeId: string, pageId: string) =>
    apiClient.get<StudioRevision[]>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}/revisions`,
    ),

  rollbackRevision: (storeId: string, pageId: string, revisionId: string) =>
    apiClient.post<StudioPage>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}/revisions/${encodeURIComponent(revisionId)}/rollback`,
      {},
    ),

  deletePage: (storeId: string, pageId: string) =>
    apiClient.delete<{ deleted: true; id: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/pages/${encodeURIComponent(pageId)}`,
    ),

  listTemplates: (storeId: string) =>
    apiClient.get<StudioTemplate[]>(`/stores/${encodeURIComponent(storeId)}/studio/templates`),

  createTemplate: (
    storeId: string,
    body: {
      kind: "section" | "page";
      nameEn: string;
      nameAr: string;
      category?: string;
      blocks: StudioBlock[];
      themeTokens?: StudioThemeTokens;
    },
  ) => apiClient.post<StudioTemplate>(`/stores/${encodeURIComponent(storeId)}/studio/templates`, body),

  deleteTemplate: (storeId: string, templateId: string) =>
    apiClient.delete<{ deleted: true; id: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/templates/${encodeURIComponent(templateId)}`,
    ),

  // POS Operations
  getPosConfig: (storeId: string) =>
    apiClient.get<StudioPosConfig>(`/stores/${encodeURIComponent(storeId)}/studio/pos-config`),

  updatePosConfig: (storeId: string, body: Partial<StudioPosConfig>) => {
    const {
      id: _id,
      storeId: _storeId,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      updatedBy: _updatedBy,
      ...payload
    } = body as Partial<StudioPosConfig> & { createdAt?: string; updatedBy?: string };
    return apiClient.put<StudioPosConfig>(
      `/stores/${encodeURIComponent(storeId)}/studio/pos-config`,
      payload,
    );
  },

  resetPosConfig: (storeId: string) =>
    apiClient.post<StudioPosConfig>(`/stores/${encodeURIComponent(storeId)}/studio/pos-config/reset`, {}),

  // Data Schemas & Records
  listSchemas: (storeId: string) =>
    apiClient.get<StudioSchema[]>(`/stores/${encodeURIComponent(storeId)}/studio/schemas`),

  createSchema: (
    storeId: string,
    body: {
      slug: string;
      nameEn: string;
      nameAr: string;
      descriptionEn?: string;
      descriptionAr?: string;
      icon?: string;
      isPublicRead?: boolean;
      fields: StudioSchemaField[];
    },
  ) => apiClient.post<StudioSchema>(`/stores/${encodeURIComponent(storeId)}/studio/schemas`, body),

  analyzeSchemaImpact: (storeId: string, schemaId: string, fields: StudioSchemaField[]) =>
    apiClient.post<StudioSchemaImpactReport>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/impact`,
      { fields },
    ),

  updateSchema: (storeId: string, schemaId: string, body: Partial<StudioSchema>) =>
    apiClient.put<StudioSchema>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}`,
      body,
    ),

  deleteSchema: (storeId: string, schemaId: string) =>
    apiClient.delete<{ deleted: true; id: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}`,
    ),

  listRecords: (
    storeId: string,
    schemaId: string,
    params?: {
      search?: string;
      status?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
      page?: number;
      pageSize?: number;
    },
  ) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.sortBy) qs.set("sortBy", params.sortBy);
    if (params?.sortDir) qs.set("sortDir", params.sortDir);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiClient.get<{
      schema: StudioSchema;
      records: StudioRecord[];
      total: number;
      page: number;
      pageSize: number;
    }>(`/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records${suffix}`);
  },

  createRecord: (
    storeId: string,
    schemaId: string,
    body: { status?: StudioRecord["status"]; data: Record<string, unknown> },
  ) =>
    apiClient.post<StudioRecord>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records`,
      body,
    ),

  updateRecord: (
    storeId: string,
    schemaId: string,
    recordId: string,
    body: { status?: StudioRecord["status"]; data?: Record<string, unknown> },
  ) =>
    apiClient.patch<StudioRecord>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records/${encodeURIComponent(recordId)}`,
      body,
    ),

  deleteRecord: (storeId: string, schemaId: string, recordId: string) =>
    apiClient.delete<{ deleted: true; id: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records/${encodeURIComponent(recordId)}`,
    ),

  bulkRecords: (
    storeId: string,
    schemaId: string,
    body: { action: "delete" | "set_status"; recordIds: string[]; status?: StudioRecord["status"] },
  ) =>
    apiClient.post<{ affectedCount: number; action: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records/bulk`,
      body,
    ),

  importRecords: (
    storeId: string,
    schemaId: string,
    body: { dryRun?: boolean; rows: Array<Record<string, unknown>> },
  ) =>
    apiClient.post<StudioImportReport>(
      `/stores/${encodeURIComponent(storeId)}/studio/schemas/${encodeURIComponent(schemaId)}/records/import`,
      body,
    ),

  // Workflows
  listWorkflows: (storeId: string) =>
    apiClient.get<StudioWorkflow[]>(`/stores/${encodeURIComponent(storeId)}/studio/workflows`),

  createWorkflow: (
    storeId: string,
    body: Omit<StudioWorkflow, "id" | "storeId" | "runCount" | "lastRunAt" | "lastRunStatus" | "createdAt" | "updatedAt">,
  ) => apiClient.post<StudioWorkflow>(`/stores/${encodeURIComponent(storeId)}/studio/workflows`, body),

  updateWorkflow: (storeId: string, workflowId: string, body: Partial<StudioWorkflow>) =>
    apiClient.put<StudioWorkflow>(
      `/stores/${encodeURIComponent(storeId)}/studio/workflows/${encodeURIComponent(workflowId)}`,
      body,
    ),

  deleteWorkflow: (storeId: string, workflowId: string) =>
    apiClient.delete<{ deleted: true; id: string }>(
      `/stores/${encodeURIComponent(storeId)}/studio/workflows/${encodeURIComponent(workflowId)}`,
    ),

  executeWorkflow: (
    storeId: string,
    workflowId: string,
    body: { dryRun?: boolean; payload: Record<string, unknown> },
  ) =>
    apiClient.post<StudioWorkflowRun>(
      `/stores/${encodeURIComponent(storeId)}/studio/workflows/${encodeURIComponent(workflowId)}/execute`,
      body,
    ),

  listWorkflowRuns: (storeId: string, workflowId?: string) => {
    const qs = workflowId ? `?workflowId=${encodeURIComponent(workflowId)}` : "";
    return apiClient.get<StudioWorkflowRun[]>(
      `/stores/${encodeURIComponent(storeId)}/studio/workflow-runs${qs}`,
    );
  },
};
