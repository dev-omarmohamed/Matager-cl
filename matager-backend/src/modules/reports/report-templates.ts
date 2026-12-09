import { ReportType } from './dto/report.dto';

export type ReportColumnFormat = 'text' | 'currency' | 'number' | 'percent' | 'date' | 'badge';

export interface ReportColumnDef {
  key: string;
  label: string;
  labelAr: string;
  format: ReportColumnFormat;
  align?: 'left' | 'right' | 'center';
  width?: number;
}

export interface ReportTemplateMeta {
  type: ReportType;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  category: 'operations' | 'finance' | 'catalog' | 'crm' | 'governance';
  defaultOrientation: 'portrait' | 'landscape';
  supportsDateRange: boolean;
  supportsChannelFilter: boolean;
  supportsStatusFilter: boolean;
  supportsCategoryFilter: boolean;
  columns: ReportColumnDef[];
}

export const REPORT_TEMPLATES: ReportTemplateMeta[] = [
  {
    type: ReportType.EXECUTIVE_SUMMARY,
    title: 'Executive Business Summary',
    titleAr: 'الملخص التنفيذي للأداء',
    subtitle: 'High-level revenue, channel mix, fulfillment rate, and top-performing products',
    subtitleAr: 'ملخص الإيرادات وتوزيع القنوات ومعدل التنفيذ وأكثر المنتجات مبيعاً',
    category: 'operations',
    defaultOrientation: 'portrait',
    supportsDateRange: true,
    supportsChannelFilter: true,
    supportsStatusFilter: false,
    supportsCategoryFilter: false,
    columns: [
      { key: 'metric', label: 'Performance Indicator', labelAr: 'مؤشر الأداء', format: 'text', width: 34 },
      { key: 'category', label: 'Domain', labelAr: 'المجال', format: 'badge', width: 18 },
      { key: 'value', label: 'Current Value', labelAr: 'القيمة الحالية', format: 'text', align: 'right', width: 22 },
      { key: 'share', label: 'Share / Rate', labelAr: 'النسبة / المعدل', format: 'text', align: 'right', width: 18 },
    ],
  },
  {
    type: ReportType.SALES_ORDERS,
    title: 'Sales & Orders Ledger',
    titleAr: 'سجل المبيعات والطلبات',
    subtitle: 'Detailed order-by-order breakdown across Online Storefront and POS terminals',
    subtitleAr: 'تفاصيل كل طلب عبر المتجر الإلكتروني ونقاط البيع',
    category: 'operations',
    defaultOrientation: 'landscape',
    supportsDateRange: true,
    supportsChannelFilter: true,
    supportsStatusFilter: true,
    supportsCategoryFilter: false,
    columns: [
      { key: 'orderNumber', label: 'Order #', labelAr: 'رقم الطلب', format: 'text', width: 16 },
      { key: 'createdAt', label: 'Date', labelAr: 'التاريخ', format: 'date', width: 18 },
      { key: 'customerName', label: 'Customer', labelAr: 'العميل', format: 'text', width: 20 },
      { key: 'channel', label: 'Channel', labelAr: 'القناة', format: 'badge', width: 12 },
      { key: 'paymentMethod', label: 'Payment', labelAr: 'طريقة الدفع', format: 'text', width: 14 },
      { key: 'status', label: 'Status', labelAr: 'الحالة', format: 'badge', width: 14 },
      { key: 'itemsCount', label: 'Items', labelAr: 'الأصناف', format: 'number', align: 'right', width: 10 },
      { key: 'subtotal', label: 'Subtotal', labelAr: 'المجموع الفرعي', format: 'currency', align: 'right', width: 15 },
      { key: 'discountAmount', label: 'Discount', labelAr: 'الخصم', format: 'currency', align: 'right', width: 13 },
      { key: 'taxAmount', label: 'VAT / Tax', labelAr: 'الضريبة', format: 'currency', align: 'right', width: 13 },
      { key: 'totalAmount', label: 'Net Total', labelAr: 'الإجمالي الصافي', format: 'currency', align: 'right', width: 16 },
    ],
  },
  {
    type: ReportType.INVENTORY_VALUATION,
    title: 'Inventory & Stock Valuation',
    titleAr: 'تقييم المخزون والمنتجات',
    subtitle: 'Complete stock audit with SKU, channel availability, cost, retail price, and valuation',
    subtitleAr: 'جرد شامل للمخزون مع رمز SKU والتكلفة وسعر البيع والقيمة الإجمالية',
    category: 'catalog',
    defaultOrientation: 'landscape',
    supportsDateRange: false,
    supportsChannelFilter: true,
    supportsStatusFilter: true,
    supportsCategoryFilter: true,
    columns: [
      { key: 'sku', label: 'SKU', labelAr: 'رمز المنتج', format: 'text', width: 16 },
      { key: 'name', label: 'Product Name', labelAr: 'اسم المنتج', format: 'text', width: 28 },
      { key: 'category', label: 'Category', labelAr: 'التصنيف', format: 'text', width: 16 },
      { key: 'sellingChannel', label: 'Channel', labelAr: 'القناة', format: 'badge', width: 14 },
      { key: 'stockQty', label: 'Stock Qty', labelAr: 'الكمية', format: 'number', align: 'right', width: 12 },
      { key: 'stockStatus', label: 'Stock Status', labelAr: 'حالة المخزون', format: 'badge', width: 14 },
      { key: 'costPrice', label: 'Unit Cost', labelAr: 'سعر التكلفة', format: 'currency', align: 'right', width: 14 },
      { key: 'price', label: 'Retail Price', labelAr: 'سعر البيع', format: 'currency', align: 'right', width: 14 },
      { key: 'retailValue', label: 'Retail Value', labelAr: 'القيمة البيعية', format: 'currency', align: 'right', width: 16 },
    ],
  },
  {
    type: ReportType.FINANCIAL_LEDGER,
    title: 'Financial & Tax Statement',
    titleAr: 'الكشف المالي والضريبي',
    subtitle: 'Revenue reconciliation, VAT collected, gateway fees, platform commission, and net proceeds',
    subtitleAr: 'مطابقة الإيرادات والضريبة المحصلة ورسوم الدفع والعمولة وصافي العائد',
    category: 'finance',
    defaultOrientation: 'landscape',
    supportsDateRange: true,
    supportsChannelFilter: true,
    supportsStatusFilter: true,
    supportsCategoryFilter: false,
    columns: [
      { key: 'orderNumber', label: 'Reference', labelAr: 'المرجع', format: 'text', width: 16 },
      { key: 'createdAt', label: 'Date', labelAr: 'التاريخ', format: 'date', width: 18 },
      { key: 'paymentMethod', label: 'Method', labelAr: 'الوسيلة', format: 'badge', width: 14 },
      { key: 'paymentStatus', label: 'Payment Status', labelAr: 'حالة الدفع', format: 'badge', width: 15 },
      { key: 'grossAmount', label: 'Gross Sales', labelAr: 'إجمالي المبيعات', format: 'currency', align: 'right', width: 15 },
      { key: 'taxAmount', label: 'VAT / Tax', labelAr: 'الضريبة', format: 'currency', align: 'right', width: 13 },
      { key: 'gatewayFee', label: 'Gateway Fee', labelAr: 'رسوم البوابة', format: 'currency', align: 'right', width: 14 },
      { key: 'commissionEarned', label: 'Platform Fee', labelAr: 'عمولة المنصة', format: 'currency', align: 'right', width: 14 },
      { key: 'netMerchant', label: 'Net Merchant', labelAr: 'صافي التاجر', format: 'currency', align: 'right', width: 16 },
    ],
  },
  {
    type: ReportType.POS_SHIFTS,
    title: 'POS Terminals & Cash Shifts',
    titleAr: 'نقاط البيع والورديات النقدية',
    subtitle: 'Cash drawer reconciliation, opening/closing floats, expected cash, and variance audit',
    subtitleAr: 'جرد درج النقدية والرصيد الافتتاحي والختامي والفروقات المالية',
    category: 'operations',
    defaultOrientation: 'landscape',
    supportsDateRange: true,
    supportsChannelFilter: false,
    supportsStatusFilter: true,
    supportsCategoryFilter: false,
    columns: [
      { key: 'terminalName', label: 'Terminal', labelAr: 'نقطة البيع', format: 'text', width: 20 },
      { key: 'staffName', label: 'Cashier', labelAr: 'الكاشير', format: 'text', width: 18 },
      { key: 'status', label: 'Shift Status', labelAr: 'حالة الوردية', format: 'badge', width: 14 },
      { key: 'openedAt', label: 'Opened At', labelAr: 'وقت الفتح', format: 'date', width: 18 },
      { key: 'closedAt', label: 'Closed At', labelAr: 'وقت الإغلاق', format: 'date', width: 18 },
      { key: 'openingFloat', label: 'Opening Float', labelAr: 'العهدة الافتتاحية', format: 'currency', align: 'right', width: 15 },
      { key: 'expectedCash', label: 'Expected Cash', labelAr: 'النقد المتوقع', format: 'currency', align: 'right', width: 15 },
      { key: 'closingFloat', label: 'Closing Count', labelAr: 'الجرد الفعلي', format: 'currency', align: 'right', width: 15 },
      { key: 'variance', label: 'Variance', labelAr: 'الفرق', format: 'currency', align: 'right', width: 14 },
    ],
  },
  {
    type: ReportType.CUSTOMERS_CRM,
    title: 'Customer Intelligence & Retention',
    titleAr: 'تحليل العملاء والاحتفاظ',
    subtitle: 'Top buyers, lifetime spend, order frequency, average order value, and last order date',
    subtitleAr: 'أبرز العملاء وإجمالي الإنفاق وعدد الطلبات ومتوسط الطلب وآخر شراء',
    category: 'crm',
    defaultOrientation: 'landscape',
    supportsDateRange: true,
    supportsChannelFilter: true,
    supportsStatusFilter: false,
    supportsCategoryFilter: false,
    columns: [
      { key: 'name', label: 'Customer Name', labelAr: 'اسم العميل', format: 'text', width: 24 },
      { key: 'phone', label: 'Phone', labelAr: 'الهاتف', format: 'text', width: 18 },
      { key: 'email', label: 'Email', labelAr: 'البريد الإلكتروني', format: 'text', width: 24 },
      { key: 'ordersCount', label: 'Orders', labelAr: 'عدد الطلبات', format: 'number', align: 'right', width: 12 },
      { key: 'totalSpent', label: 'Total Spent', labelAr: 'إجمالي الإنفاق', format: 'currency', align: 'right', width: 16 },
      { key: 'avgOrderValue', label: 'Avg. Order', labelAr: 'متوسط الطلب', format: 'currency', align: 'right', width: 15 },
      { key: 'segment', label: 'Segment', labelAr: 'الشريحة', format: 'badge', width: 14 },
      { key: 'lastOrderAt', label: 'Last Order', labelAr: 'آخر طلب', format: 'date', width: 18 },
    ],
  },
  {
    type: ReportType.DISCOUNTS_PROMOS,
    title: 'Promotions & Discount Impact',
    titleAr: 'تأثير العروض وأكواد الخصم',
    subtitle: 'Promo code redemption counts, usage limits, status, and discount efficiency',
    subtitleAr: 'معدلات استخدام أكواد الخصم والحدود القصوى والحالة والتأثير',
    category: 'catalog',
    defaultOrientation: 'landscape',
    supportsDateRange: false,
    supportsChannelFilter: false,
    supportsStatusFilter: true,
    supportsCategoryFilter: false,
    columns: [
      { key: 'code', label: 'Promo Code', labelAr: 'كود الخصم', format: 'text', width: 16 },
      { key: 'title', label: 'Campaign Title', labelAr: 'اسم الحملة', format: 'text', width: 24 },
      { key: 'discountType', label: 'Type', labelAr: 'النوع', format: 'badge', width: 16 },
      { key: 'discountValue', label: 'Value', labelAr: 'القيمة', format: 'number', align: 'right', width: 12 },
      { key: 'usedCount', label: 'Redemptions', labelAr: 'مرات الاستخدام', format: 'number', align: 'right', width: 14 },
      { key: 'usageLimit', label: 'Limit', labelAr: 'الحد الأقصى', format: 'number', align: 'right', width: 12 },
      { key: 'minOrderAmount', label: 'Min. Order', labelAr: 'الحد الأدنى للطلب', format: 'currency', align: 'right', width: 15 },
      { key: 'status', label: 'Status', labelAr: 'الحالة', format: 'badge', width: 14 },
    ],
  },
  {
    type: ReportType.TEAM_ACTIVITY,
    title: 'Team Roster & Permissions Audit',
    titleAr: 'تدقيق فريق العمل والصلاحيات',
    subtitle: 'Staff directory, assigned roles, POS terminal scope, shift schedules, and custom overrides',
    subtitleAr: 'دليل الموظفين والأدوار ونطاق نقاط البيع وجداول الورديات والاستثناءات',
    category: 'governance',
    defaultOrientation: 'landscape',
    supportsDateRange: false,
    supportsChannelFilter: false,
    supportsStatusFilter: true,
    supportsCategoryFilter: false,
    columns: [
      { key: 'employeeId', label: 'Employee ID', labelAr: 'رقم الموظف', format: 'text', width: 15 },
      { key: 'name', label: 'Full Name', labelAr: 'الاسم الكامل', format: 'text', width: 22 },
      { key: 'email', label: 'Email', labelAr: 'البريد الإلكتروني', format: 'text', width: 24 },
      { key: 'role', label: 'Role', labelAr: 'الدور', format: 'badge', width: 16 },
      { key: 'posNodeScope', label: 'POS Scope', labelAr: 'نطاق نقطة البيع', format: 'text', width: 16 },
      { key: 'shiftWindow', label: 'Shift Hours', labelAr: 'ساعات الوردية', format: 'text', width: 16 },
      { key: 'customOverridesCount', label: 'Custom Rules', labelAr: 'صلاحيات مخصصة', format: 'number', align: 'right', width: 14 },
      { key: 'status', label: 'Status', labelAr: 'الحالة', format: 'badge', width: 13 },
    ],
  },
];

export const REPORT_TEMPLATE_BY_TYPE = new Map<ReportType, ReportTemplateMeta>(
  REPORT_TEMPLATES.map((t) => [t.type, t]),
);
