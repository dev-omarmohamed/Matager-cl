import {
  MarketplaceCategoryConfig,
  MarketplaceConfig,
  SupplierDeliveryZone,
} from '../wholesalers.types';
import {
  WholesaleDeliveryModel,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
} from '../wholesalers.enums';

export interface EgyptGovernorate {
  id: string;
  name: string;
  nameAr: string;
  region: 'GREATER_CAIRO' | 'DELTA' | 'CANAL' | 'UPPER_EGYPT' | 'FRONTIER';
}

export const EGYPT_GOVERNORATES: EgyptGovernorate[] = [
  { id: 'cairo', name: 'Cairo', nameAr: 'القاهرة', region: 'GREATER_CAIRO' },
  { id: 'giza', name: 'Giza', nameAr: 'الجيزة', region: 'GREATER_CAIRO' },
  { id: 'qalyubia', name: 'Qalyubia', nameAr: 'القليوبية', region: 'GREATER_CAIRO' },
  { id: 'alexandria', name: 'Alexandria', nameAr: 'الإسكندرية', region: 'DELTA' },
  { id: 'dakahlia', name: 'Dakahlia', nameAr: 'الدقهلية', region: 'DELTA' },
  { id: 'sharqia', name: 'Sharqia', nameAr: 'الشرقية', region: 'DELTA' },
  { id: 'gharbia', name: 'Gharbia', nameAr: 'الغربية', region: 'DELTA' },
  { id: 'monufia', name: 'Monufia', nameAr: 'المنوفية', region: 'DELTA' },
  { id: 'beheira', name: 'Beheira', nameAr: 'البحيرة', region: 'DELTA' },
  { id: 'kafr-el-sheikh', name: 'Kafr El-Sheikh', nameAr: 'كفر الشيخ', region: 'DELTA' },
  { id: 'damietta', name: 'Damietta', nameAr: 'دمياط', region: 'DELTA' },
  { id: 'port-said', name: 'Port Said', nameAr: 'بورسعيد', region: 'CANAL' },
  { id: 'ismailia', name: 'Ismailia', nameAr: 'الإسماعيلية', region: 'CANAL' },
  { id: 'suez', name: 'Suez', nameAr: 'السويس', region: 'CANAL' },
  { id: 'fayoum', name: 'Fayoum', nameAr: 'الفيوم', region: 'UPPER_EGYPT' },
  { id: 'beni-suef', name: 'Beni Suef', nameAr: 'بني سويف', region: 'UPPER_EGYPT' },
  { id: 'minya', name: 'Minya', nameAr: 'المنيا', region: 'UPPER_EGYPT' },
  { id: 'asyut', name: 'Asyut', nameAr: 'أسيوط', region: 'UPPER_EGYPT' },
  { id: 'sohag', name: 'Sohag', nameAr: 'سوهاج', region: 'UPPER_EGYPT' },
  { id: 'qena', name: 'Qena', nameAr: 'قنا', region: 'UPPER_EGYPT' },
  { id: 'luxor', name: 'Luxor', nameAr: 'الأقصر', region: 'UPPER_EGYPT' },
  { id: 'aswan', name: 'Aswan', nameAr: 'أسوان', region: 'UPPER_EGYPT' },
  { id: 'red-sea', name: 'Red Sea', nameAr: 'البحر الأحمر', region: 'FRONTIER' },
  { id: 'matrouh', name: 'Matrouh', nameAr: 'مطروح', region: 'FRONTIER' },
  { id: 'new-valley', name: 'New Valley', nameAr: 'الوادي الجديد', region: 'FRONTIER' },
  { id: 'north-sinai', name: 'North Sinai', nameAr: 'شمال سيناء', region: 'FRONTIER' },
  { id: 'south-sinai', name: 'South Sinai', nameAr: 'جنوب سيناء', region: 'FRONTIER' },
];

export const DEFAULT_MARKETPLACE_CATEGORIES: MarketplaceCategoryConfig[] = [
  {
    id: 'food-beverages',
    name: 'Food & Beverages',
    nameAr: 'الأغذية والمشروبات',
    icon: 'bi-cup-straw',
    active: true,
    sortOrder: 1,
    subCategories: [
      { id: 'grocery-fmcg', name: 'Grocery & FMCG', nameAr: 'البقالة والسلع الاستهلاكية' },
      { id: 'beverages', name: 'Beverages & Juices', nameAr: 'المشروبات والعصائر' },
      { id: 'snacks-confectionery', name: 'Snacks & Confectionery', nameAr: 'المقرمشات والحلويات' },
    ],
  },
  {
    id: 'household-cleaning',
    name: 'Household & Cleaning',
    nameAr: 'المنظفات والمنتجات المنزلية',
    icon: 'bi-house-heart',
    active: true,
    sortOrder: 2,
    subCategories: [
      { id: 'detergents', name: 'Detergents & Cleaning', nameAr: 'المنظفات والمطهرات' },
      { id: 'paper-goods', name: 'Paper & Disposables', nameAr: 'الورقيات والمستلزمات' },
    ],
  },
  {
    id: 'personal-care-cosmetics',
    name: 'Personal Care & Cosmetics',
    nameAr: 'العناية الشخصية ومستحضرات التجميل',
    icon: 'bi-stars',
    active: true,
    sortOrder: 3,
    subCategories: [
      { id: 'skincare', name: 'Skincare & Haircare', nameAr: 'العناية بالبشرة والشعر' },
      { id: 'fragrances', name: 'Cosmetics & Fragrances', nameAr: 'التجميل والعطور' },
    ],
  },
  {
    id: 'fashion-apparel',
    name: 'Clothing & Fashion',
    nameAr: 'الملابس والأزياء',
    icon: 'bi-bag',
    active: true,
    sortOrder: 4,
    subCategories: [
      { id: 'mens-apparel', name: "Men's Apparel", nameAr: 'ملابس رجالي' },
      { id: 'womens-apparel', name: "Women's Apparel", nameAr: 'ملابس حريمي' },
      { id: 'shoes-accessories', name: 'Shoes & Accessories', nameAr: 'الأحذية والإكسسوارات' },
    ],
  },
  {
    id: 'electronics-mobile',
    name: 'Electronics & Mobile Accessories',
    nameAr: 'الإلكترونيات وإكسسوارات الموبايل',
    icon: 'bi-phone',
    active: true,
    sortOrder: 5,
    subCategories: [
      { id: 'mobile-accessories', name: 'Mobile Accessories', nameAr: 'إكسسوارات الموبايل' },
      { id: 'home-appliances', name: 'Home Appliances', nameAr: 'الأجهزة المنزلية' },
    ],
  },
  {
    id: 'packaging-supplies',
    name: 'Packaging & Industrial Supplies',
    nameAr: 'مواد التعبئة والتغليف والمستلزمات الصناعية',
    icon: 'bi-box-seam',
    active: true,
    sortOrder: 6,
    subCategories: [
      { id: 'cartons-bags', name: 'Cartons, Bags & Wrapping', nameAr: 'الكراتين والأكياس والتغليف' },
      { id: 'office-supplies', name: 'Office & Stationery', nameAr: 'الأدوات المكتبية' },
    ],
  },
  {
    id: 'furniture-home',
    name: 'Furniture & Home Supplies',
    nameAr: 'الأثاث ومستلزمات المنزل',
    icon: 'bi-lamp',
    active: true,
    sortOrder: 7,
  },
  {
    id: 'building-materials',
    name: 'Building & Hardware Materials',
    nameAr: 'مواد البناء والعدد والأدوات',
    icon: 'bi-tools',
    active: true,
    sortOrder: 8,
  },
];

export const DEFAULT_SUPPLIER_DELIVERY_ZONES: SupplierDeliveryZone[] = [
  {
    id: 'greater-cairo',
    name: 'Greater Cairo (Cairo, Giza, Qalyubia)',
    nameAr: 'القاهرة الكبرى (القاهرة، الجيزة، القليوبية)',
    governorates: ['cairo', 'giza', 'qalyubia', 'القاهرة', 'الجيزة', 'القليوبية'],
    fee: 150,
    freeDeliveryThreshold: 15000,
    etaDays: '1-2 business days',
    codAllowed: true,
  },
  {
    id: 'alex-delta-canal',
    name: 'Alexandria, Delta & Canal Cities',
    nameAr: 'الإسكندرية والدلتا ومدن القناة',
    governorates: [
      'alexandria', 'dakahlia', 'sharqia', 'gharbia', 'monufia', 'beheira',
      'kafr-el-sheikh', 'damietta', 'port-said', 'ismailia', 'suez',
      'الإسكندرية', 'الدقهلية', 'الشرقية', 'الغربية', 'المنوفية', 'البحيرة',
      'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس',
    ],
    fee: 250,
    freeDeliveryThreshold: 25000,
    etaDays: '2-4 business days',
    codAllowed: true,
  },
  {
    id: 'upper-egypt-frontier',
    name: 'Upper Egypt, Red Sea & Sinai',
    nameAr: 'الصعيد والبحر الأحمر وسيناء',
    governorates: [
      'fayoum', 'beni-suef', 'minya', 'asyut', 'sohag', 'qena', 'luxor', 'aswan',
      'red-sea', 'matrouh', 'new-valley', 'north-sinai', 'south-sinai',
      'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
      'البحر الأحمر', 'مطروح', 'الوادي الجديد', 'شمال سيناء', 'جنوب سيناء',
    ],
    fee: 350,
    freeDeliveryThreshold: 35000,
    etaDays: '3-6 business days',
    codAllowed: false,
  },
];

export const DEFAULT_MARKETPLACE_CONFIG: MarketplaceConfig = {
  id: 'default',
  defaultCommissionRate: 3.5,
  minCommissionAmount: 0,
  maxCommissionAmount: null,
  defaultVatRate: 14,
  vatEnabled: false,
  requireProductModeration: false,
  requireSupplierVerificationToPublish: false,
  enabledPaymentMethods: [
    WholesalePaymentMethod.KASHIER,
    WholesalePaymentMethod.BANK_TRANSFER,
    WholesalePaymentMethod.COD,
  ],
  enabledDeliveryModels: [
    WholesaleDeliveryModel.SUPPLIER_DELIVERY,
    WholesaleDeliveryModel.BUYER_PICKUP,
    WholesaleDeliveryModel.NEGOTIATED,
  ],
  categories: DEFAULT_MARKETPLACE_CATEGORIES,
  banners: [
    {
      id: 'b2b-hero-1',
      title: 'Source Direct from Verified Egyptian Wholesalers & Factories',
      titleAr: 'اطلب بضاعتك مباشرة من تجار الجملة والمصانع المعتمدين في مصر',
      subtitle: 'Compare tiered carton pricing, request custom RFQs, and receive stock directly into your Matager inventory.',
      subtitleAr: 'قارن أسعار الجملة المتدرجة، اطلب عروض أسعار خاصة، واستلم البضاعة مباشرة في مخزون متجرك.',
      ctaLabel: 'Request Custom Quote (RFQ)',
      ctaLabelAr: 'اطلب عرض سعر (RFQ)',
      ctaHref: '/marketplace/rfq',
      badge: 'Matager B2B Procurement',
      badgeAr: 'سوق الجملة من متاجر',
      active: true,
    },
  ],
  returnWindowDays: 7,
};

/**
 * Valid wholesale order state transitions enforced on the backend.
 */
export const ALLOWED_WHOLESALE_ORDER_TRANSITIONS: Record<WholesaleOrderStatus, WholesaleOrderStatus[]> = {
  [WholesaleOrderStatus.PENDING_CONFIRMATION]: [
    WholesaleOrderStatus.CONFIRMED,
    WholesaleOrderStatus.AWAITING_PAYMENT,
    WholesaleOrderStatus.CANCELLED,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
  ],
  [WholesaleOrderStatus.CONFIRMED]: [
    WholesaleOrderStatus.AWAITING_PAYMENT,
    WholesaleOrderStatus.PAYMENT_PENDING,
    WholesaleOrderStatus.PAID,
    WholesaleOrderStatus.PROCESSING,
    WholesaleOrderStatus.PREPARING,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
    WholesaleOrderStatus.CANCELLED,
  ],
  [WholesaleOrderStatus.AWAITING_PAYMENT]: [
    WholesaleOrderStatus.PAYMENT_PENDING,
    WholesaleOrderStatus.PAID,
    WholesaleOrderStatus.CANCELLED,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
  ],
  [WholesaleOrderStatus.PAYMENT_PENDING]: [
    WholesaleOrderStatus.PAID,
    WholesaleOrderStatus.AWAITING_PAYMENT,
    WholesaleOrderStatus.CANCELLED,
  ],
  [WholesaleOrderStatus.PAID]: [
    WholesaleOrderStatus.PROCESSING,
    WholesaleOrderStatus.PREPARING,
    WholesaleOrderStatus.READY_FOR_PICKUP,
    WholesaleOrderStatus.SHIPPED,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
    WholesaleOrderStatus.REFUNDED,
  ],
  [WholesaleOrderStatus.PROCESSING]: [
    WholesaleOrderStatus.PREPARING,
    WholesaleOrderStatus.READY_FOR_PICKUP,
    WholesaleOrderStatus.SHIPPED,
    WholesaleOrderStatus.PARTIALLY_FULFILLED,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
  ],
  [WholesaleOrderStatus.PREPARING]: [
    WholesaleOrderStatus.READY_FOR_PICKUP,
    WholesaleOrderStatus.SHIPPED,
    WholesaleOrderStatus.PARTIALLY_FULFILLED,
    WholesaleOrderStatus.CANCELLATION_REQUESTED,
  ],
  [WholesaleOrderStatus.READY_FOR_PICKUP]: [
    WholesaleOrderStatus.SHIPPED,
    WholesaleOrderStatus.DELIVERED,
    WholesaleOrderStatus.PARTIALLY_FULFILLED,
  ],
  [WholesaleOrderStatus.SHIPPED]: [
    WholesaleOrderStatus.IN_TRANSIT,
    WholesaleOrderStatus.PARTIALLY_FULFILLED,
    WholesaleOrderStatus.DELIVERED,
  ],
  [WholesaleOrderStatus.IN_TRANSIT]: [
    WholesaleOrderStatus.PARTIALLY_FULFILLED,
    WholesaleOrderStatus.DELIVERED,
  ],
  [WholesaleOrderStatus.PARTIALLY_FULFILLED]: [
    WholesaleOrderStatus.SHIPPED,
    WholesaleOrderStatus.IN_TRANSIT,
    WholesaleOrderStatus.DELIVERED,
    WholesaleOrderStatus.COMPLETED,
    WholesaleOrderStatus.RETURN_REQUESTED,
  ],
  [WholesaleOrderStatus.DELIVERED]: [
    WholesaleOrderStatus.COMPLETED,
    WholesaleOrderStatus.RETURN_REQUESTED,
  ],
  [WholesaleOrderStatus.COMPLETED]: [
    WholesaleOrderStatus.RETURN_REQUESTED,
  ],
  [WholesaleOrderStatus.CANCELLATION_REQUESTED]: [
    WholesaleOrderStatus.CANCELLED,
    WholesaleOrderStatus.CONFIRMED,
    WholesaleOrderStatus.PROCESSING,
  ],
  [WholesaleOrderStatus.CANCELLED]: [
    WholesaleOrderStatus.REFUNDED,
  ],
  [WholesaleOrderStatus.RETURN_REQUESTED]: [
    WholesaleOrderStatus.RETURNED,
    WholesaleOrderStatus.DELIVERED,
    WholesaleOrderStatus.COMPLETED,
  ],
  [WholesaleOrderStatus.RETURNED]: [
    WholesaleOrderStatus.REFUNDED,
  ],
  [WholesaleOrderStatus.REFUNDED]: [],
};
