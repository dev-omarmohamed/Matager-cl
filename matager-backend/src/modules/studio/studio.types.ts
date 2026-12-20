export type StudioBlockType =
  // Navigation
  | 'announcement_bar'
  | 'header_nav'
  | 'footer_bar'
  // Hero & Marketing
  | 'hero_banner'
  | 'featured_banner'
  | 'countdown_banner'
  | 'trust_badges'
  | 'newsletter_capture'
  // E-commerce (Live Data-Bound)
  | 'product_grid'
  | 'product_carousel'
  | 'category_strip'
  | 'collection_grid'
  // Content & Custom Data
  | 'image_with_text'
  | 'faq_accordion'
  | 'testimonials_grid'
  | 'video_embed'
  | 'social_links'
  | 'custom_collection_view'
  | 'rich_text'
  // Layout
  | 'spacer_divider'
  // Third-Party Marketplace UI Extension (Declarative, Sandboxed)
  | 'third_party_extension';

export interface StudioThemeTokens {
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
}

export interface StudioBlock {
  id: string;
  type: StudioBlockType;
  label: string;
  visible: boolean;
  locked?: boolean;
  props: Record<string, unknown>;
  style?: {
    paddingY?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
    background?: 'canvas' | 'surface' | 'accent' | 'dark';
    maxWidth?: 'full' | 'xl' | 'lg' | 'md';
    align?: 'start' | 'center' | 'end';
    hideOnDesktop?: boolean;
    hideOnTablet?: boolean;
    hideOnMobile?: boolean;
  };
  visibilityRule?: {
    authState?: 'all' | 'guest' | 'authenticated';
    minItemsRequired?: boolean;
  };
  dataBinding?: {
    source: 'none' | 'products' | 'categories' | 'custom_schema';
    schemaSlug?: string;
    limit?: number;
    sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'featured';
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

export interface StudioPageDocument {
  id: string;
  storeId: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  pageType: 'home' | 'catalog' | 'landing' | 'about' | 'contact' | 'faq' | 'custom';
  status: 'DRAFT' | 'PUBLISHED';
  version: number;
  publishedVersion: number;
  themeTokens: StudioThemeTokens;
  publishedThemeTokens?: StudioThemeTokens;
  draftBlocks: StudioBlock[];
  publishedBlocks: StudioBlock[];
  seo?: StudioPageSeo;
  updatedBy?: string;
  publishedBy?: string;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRevisionDocument {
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

export interface StudioTemplateDocument {
  id: string;
  storeId: string;
  kind: 'section' | 'page';
  nameEn: string;
  nameAr: string;
  category: string;
  blocks: StudioBlock[];
  themeTokens?: StudioThemeTokens;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioPosReceiptConfig {
  paperWidth: '80mm' | '58mm';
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
}

export interface StudioPosQuickTile {
  id: string;
  labelEn: string;
  labelAr: string;
  color: string;
  productId?: string;
  categoryId?: string;
  actionType: 'product' | 'category' | 'discount' | 'note';
  value?: string;
}

export interface StudioPosConfigDocument {
  id: string;
  storeId: string;
  layoutMode: 'grid_left' | 'cart_left' | 'compact_kiosk';
  gridColumns: number;
  tileSize: 'compact' | 'comfortable' | 'touch_xl';
  showProductImages: boolean;
  showStockBadges: boolean;
  enableBarcodeFocusLock: boolean;
  enableSoundFeedback: boolean;
  autoPrintReceipt: boolean;
  blindShiftClose: boolean;
  requireManagerPinAboveDiscountPercent: number;
  maxCashierDiscountPercent: number;
  quickCashDenominations: number[];
  enabledPaymentMethods: Array<'CASH' | 'CARD' | 'WALLET' | 'INSTAPAY' | 'SPLIT'>;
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
  receipt: StudioPosReceiptConfig;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type StudioFieldType =
  | 'text'
  | 'richtext'
  | 'number'
  | 'decimal'
  | 'currency'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multiselect'
  | 'color'
  | 'image_url'
  | 'file_url'
  | 'url'
  | 'email'
  | 'phone'
  | 'json'
  | 'relation';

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
  relationTarget?: 'Product' | 'Category' | 'Order' | string;
  relationCardinality?: 'one_to_one' | 'one_to_many' | 'many_to_many';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  defaultValue?: unknown;
  placeholderEn?: string;
  placeholderAr?: string;
}

export interface StudioSchemaDocument {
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
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRecordDocument {
  id: string;
  storeId: string;
  schemaId: string;
  schemaSlug: string;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  data: Record<string, unknown>;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type StudioWorkflowTrigger =
  | 'order.created'
  | 'order.status_changed'
  | 'pos.checkout_completed'
  | 'pos.shift_closed'
  | 'inventory.low_stock'
  | 'customer.created'
  | 'studio.record_created'
  | 'studio.record_updated'
  | 'manual.trigger';

export type StudioConditionOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'in';

export interface StudioWorkflowCondition {
  id: string;
  field: string;
  operator: StudioConditionOperator;
  value: string | number | boolean;
}

export type StudioWorkflowActionType =
  | 'create_record'
  | 'update_record'
  | 'add_tag'
  | 'send_notification'
  | 'webhook_dispatch'
  | 'apply_pos_alert'
  | 'log_audit';

export interface StudioWorkflowAction {
  id: string;
  type: StudioWorkflowActionType;
  label: string;
  config: Record<string, unknown>;
}

export interface StudioWorkflowDocument {
  id: string;
  storeId: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  trigger: StudioWorkflowTrigger;
  triggerSchemaSlug?: string;
  conditionLogic: 'AND' | 'OR';
  conditions: StudioWorkflowCondition[];
  actions: StudioWorkflowAction[];
  isActive: boolean;
  runCount: number;
  lastRunAt?: string | null;
  lastRunStatus?: 'SUCCESS' | 'SKIPPED' | 'FAILED' | null;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioWorkflowRunStepResult {
  actionId: string;
  type: StudioWorkflowActionType;
  label: string;
  status: 'EXECUTED' | 'SIMULATED' | 'SKIPPED' | 'FAILED';
  output?: Record<string, unknown>;
  error?: string;
}

export interface StudioWorkflowRunDocument {
  id: string;
  storeId: string;
  workflowId: string;
  workflowNameEn: string;
  trigger: StudioWorkflowTrigger;
  dryRun: boolean;
  matched: boolean;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  inputPayload: Record<string, unknown>;
  conditionResults: Array<{
    conditionId: string;
    field: string;
    operator: StudioConditionOperator;
    expected: unknown;
    actual: unknown;
    passed: boolean;
  }>;
  stepResults: StudioWorkflowRunStepResult[];
  durationMs: number;
  executedBy: string;
  createdAt: string;
}

export interface StudioLiveProductSummary {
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

export interface StudioLiveCategorySummary {
  id: string;
  name: string;
  nameAr?: string;
  slug?: string;
  productCount?: number;
}

export interface StudioMediaAssetSummary {
  id: string;
  fileName: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  folder?: string;
  createdAt: string;
}

export const DEFAULT_STUDIO_THEME_TOKENS: StudioThemeTokens = {
  primaryColor: '#2563eb',
  accentColor: '#53a7ff',
  canvasColor: '#080b12',
  surfaceColor: '#121827',
  textColor: '#f8fafc',
  radius: 'md',
  density: 'comfortable',
  headingFont: 'jakarta',
  bodyFont: 'inter',
  headerStyle: 'split',
};

export function buildDefaultHomeBlocks(storeName: string): StudioBlock[] {
  return [
    {
      id: 'blk_announcement_1',
      type: 'announcement_bar',
      label: 'Announcement Bar',
      visible: true,
      props: {
        textEn: `Free same-day delivery across Cairo & Giza on orders over 1,500 EGP`,
        textAr: `شحن مجاني في نفس اليوم داخل القاهرة والجيزة للطلبات فوق 1,500 ج.م`,
        badgeEn: 'NEW SEASON',
        badgeAr: 'الموسم الجديد',
        linkUrl: '#catalog',
      },
      style: { paddingY: 'sm', background: 'accent', maxWidth: 'full', align: 'center' },
      dataBinding: { source: 'none' },
    },
    {
      id: 'blk_hero_1',
      type: 'hero_banner',
      label: 'Editorial Hero',
      visible: true,
      props: {
        eyebrowEn: storeName || 'MATAGER FLAGSHIP',
        eyebrowAr: storeName || 'متجر متاجر الرسمي',
        headlineEn: 'Precision Commerce, Crafted for Your Brand',
        headlineAr: 'تجارة إلكترونية دقيقة مصممة لهوية علامتك',
        subtitleEn:
          'Discover curated essentials, real-time stock availability, and seamless checkout tailored for MENA shoppers.',
        subtitleAr:
          'اكتشف منتجات مختارة بعناية مع توفر فوري للمخزون وتجربة دفع سلسة مصممة للسوق العربي.',
        primaryCtaEn: 'Shop Collection',
        primaryCtaAr: 'تسوق المجموعة',
        primaryCtaHref: '#products',
        secondaryCtaEn: 'Explore Branches',
        secondaryCtaAr: 'فروعنا',
        secondaryCtaHref: '#branches',
        layout: 'split',
      },
      style: { paddingY: 'xl', background: 'canvas', maxWidth: 'xl', align: 'start' },
      dataBinding: { source: 'none' },
    },
    {
      id: 'blk_categories_1',
      type: 'category_strip',
      label: 'Category Strip',
      visible: true,
      props: {
        titleEn: 'Shop by Category',
        titleAr: 'تسوق حسب القسم',
        displayStyle: 'pills',
      },
      style: { paddingY: 'md', background: 'surface', maxWidth: 'xl', align: 'start' },
      dataBinding: { source: 'categories', limit: 8 },
    },
    {
      id: 'blk_products_1',
      type: 'product_grid',
      label: 'Featured Products Grid',
      visible: true,
      props: {
        titleEn: 'Featured Catalog',
        titleAr: 'المنتجات المميزة',
        subtitleEn: 'Synced directly with your live Matager inventory and POS stock.',
        subtitleAr: 'مرتبطة مباشرة بمخزون متجرك ونقاط البيع في الوقت الفعلي.',
        columns: 4,
        showPrice: true,
        showQuickAdd: true,
        showStockBadge: true,
      },
      style: { paddingY: 'lg', background: 'canvas', maxWidth: 'xl', align: 'start' },
      dataBinding: { source: 'products', limit: 8, sortBy: 'newest' },
    },
    {
      id: 'blk_trust_1',
      type: 'trust_badges',
      label: 'Trust & Guarantees',
      visible: true,
      props: {
        badge1TitleEn: 'Fast MENA Delivery',
        badge1TitleAr: 'توصيل سريع',
        badge2TitleEn: '14-Day Easy Returns',
        badge2TitleAr: 'استرجاع خلال 14 يوماً',
        badge3TitleEn: 'Secure Checkout',
        badge3TitleAr: 'دفع آمن 100%',
      },
      style: { paddingY: 'md', background: 'surface', maxWidth: 'xl', align: 'center' },
      dataBinding: { source: 'none' },
    },
    {
      id: 'blk_newsletter_1',
      type: 'newsletter_capture',
      label: 'VIP Newsletter',
      visible: true,
      props: {
        titleEn: 'Join the Insider List',
        titleAr: 'انضم لقائمة العملاء المميزين',
        subtitleEn: 'Early access to seasonal drops and exclusive store vouchers.',
        subtitleAr: 'أولوية الوصول للعروض الموسمية وكوبونات الخصم الحصرية.',
        buttonEn: 'Subscribe',
        buttonAr: 'اشترك الآن',
      },
      style: { paddingY: 'lg', background: 'canvas', maxWidth: 'lg', align: 'center' },
      dataBinding: { source: 'none' },
    },
  ];
}

export function buildDefaultPosConfig(storeId: string, storeName: string): StudioPosConfigDocument {
  const now = new Date().toISOString();
  return {
    id: `pos_cfg_${storeId}`,
    storeId,
    layoutMode: 'grid_left',
    gridColumns: 4,
    tileSize: 'comfortable',
    showProductImages: true,
    showStockBadges: true,
    enableBarcodeFocusLock: true,
    enableSoundFeedback: true,
    autoPrintReceipt: false,
    blindShiftClose: false,
    requireManagerPinAboveDiscountPercent: 15,
    maxCashierDiscountPercent: 25,
    quickCashDenominations: [50, 100, 200, 500],
    enabledPaymentMethods: ['CASH', 'CARD', 'WALLET', 'INSTAPAY', 'SPLIT'],
    enabledActions: {
      holdCart: true,
      splitPayment: true,
      applyDiscount: true,
      customerLookup: true,
      returnsExchange: true,
      cashDrawer: true,
      customPriceOverride: false,
      shiftSummary: true,
    },
    quickTiles: [
      {
        id: 'qt_1',
        labelEn: '10% VIP Off',
        labelAr: 'خصم 10% VIP',
        color: '#2563eb',
        actionType: 'discount',
        value: '10',
      },
      {
        id: 'qt_2',
        labelEn: 'Gift Wrap',
        labelAr: 'تغليف هدية',
        color: '#0ea5e9',
        actionType: 'note',
        value: 'Gift wrap requested',
      },
    ],
    receipt: {
      paperWidth: '80mm',
      showLogo: true,
      showStoreAddress: true,
      showCashierName: true,
      showTerminalCode: true,
      showTaxBreakdown: true,
      showBarcode: true,
      showQrCode: true,
      headerEn: storeName || 'Matager Store',
      headerAr: storeName || 'متجر متاجر',
      footerEn: 'Thank you for shopping with us!',
      footerAr: 'شكراً لتسوقك معنا!',
      legalNoticeEn: 'Returns accepted within 14 days with original receipt.',
      legalNoticeAr: 'الاسترجاع متاح خلال 14 يوماً بأصل الفاتورة.',
    },
    createdAt: now,
    updatedAt: now,
  };
}
