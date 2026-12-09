import { PaymentStatus } from '../../common/enums/domain.enums';
import {
  MarketplaceNotificationType,
  QuotationStatus,
  RfqStatus,
  RfqVisibility,
  SupplierBusinessType,
  SupplierVerificationLevel,
  SupplierVerificationStatus,
  WholesaleDeliveryModel,
  WholesaleDisputeCategory,
  WholesaleDisputeStatus,
  WholesaleOfferStatus,
  WholesaleOfferType,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
  WholesaleProductStatus,
  WholesaleUnit,
} from './wholesalers.enums';

export interface PriceTier {
  minQty: number;
  price: number;
}

export interface WholesaleVariant {
  id: string;
  name: string;
  nameAr?: string;
  sku: string;
  barcode?: string;
  attributes: Record<string, string>;
  basePrice: number;
  moq: number;
  stock: number;
  unitsPerPack?: number;
  leadTimeDays?: number;
  tiers?: PriceTier[];
}

export interface SupplierDeliveryZone {
  id: string;
  name: string;
  nameAr: string;
  governorates: string[];
  fee: number;
  minOrderValue?: number;
  freeDeliveryThreshold?: number;
  etaDays: string;
  codAllowed: boolean;
}

export interface SupplierVerificationDocument {
  id: string;
  type: 'COMMERCIAL_REGISTER' | 'TAX_CARD' | 'NATIONAL_ID' | 'FACTORY_LICENSE' | 'OTHER';
  fileId?: string;
  fileUrl: string;
  fileName: string;
  uploadedAt: string;
}

export interface SupplierTrustMetrics {
  completedOrders: number;
  totalOrders: number;
  fulfillmentRate: number | null;
  responseRate: number | null;
  avgResponseHours: number | null;
  ratingAverage: number | null;
  reviewCount: number;
}

export interface WholesalerProfile {
  id: string;
  userId: string;
  name: string;
  nameAr?: string;
  slug?: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  description?: string;
  descriptionAr?: string;
  businessType: SupplierBusinessType;
  email?: string;
  phone?: string;
  whatsapp?: string;
  contactPerson?: string;
  governorate?: string;
  city?: string;
  district?: string;
  address?: string;
  country?: string;
  serviceAreas?: string[];
  categories: string[];
  crNumber?: string;
  taxNumber?: string;
  yearsInBusiness?: number;
  minOrderValue: number;
  paymentTerms?: string;
  returnPolicy?: string;
  returnPolicyAr?: string;
  deliveryPolicy?: string;
  deliveryPolicyAr?: string;
  pickupAvailable?: boolean;
  deliveryModels?: WholesaleDeliveryModel[];
  deliveryZones?: SupplierDeliveryZone[];
  acceptedPaymentMethods?: WholesalePaymentMethod[];
  bankDetails?: {
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
    iban?: string;
    instapayHandle?: string;
  };
  commissionRateOverride?: number | null;
  currency: string;
  status: 'active' | 'pending' | 'suspended';
  featured?: boolean;
  verificationStatus: SupplierVerificationStatus;
  verificationLevel: SupplierVerificationLevel;
  verificationDocuments?: SupplierVerificationDocument[];
  verificationSubmittedAt?: string | null;
  verificationReviewedAt?: string | null;
  verificationReviewedBy?: string | null;
  verificationNotes?: string | null;
  rejectionReason?: string | null;
  trustMetrics?: SupplierTrustMetrics;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleProduct {
  id: string;
  wholesalerId: string;
  sku: string;
  barcode?: string | null;
  name: string;
  nameAr: string;
  shortDescription?: string | null;
  shortDescriptionAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  category: string;
  subCategory?: string | null;
  brand?: string | null;
  manufacturer?: string | null;
  originCountry?: string | null;
  condition?: 'NEW' | 'REFURBISHED' | 'SURPLUS';
  imageUrl?: string | null;
  images?: string[];
  videoUrl?: string | null;
  specifications?: Record<string, string>;
  basePrice: number;
  msrp: number;
  moq: number;
  maxOrderQty?: number | null;
  unit: WholesaleUnit | string;
  customUnitLabel?: string | null;
  unitsPerPack: number;
  stepMultiple: number;
  taxIncluded?: boolean;
  leadTimeDays?: number;
  tiers: PriceTier[];
  variants?: WholesaleVariant[];
  stock: number;
  reservedStock?: number;
  status: WholesaleProductStatus | string;
  moderationNotes?: string | null;
  orderCount?: number;
  ratingAverage?: number | null;
  reviewCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleOffer {
  id: string;
  wholesalerId: string;
  title: string;
  titleAr?: string;
  type: WholesaleOfferType;
  productId: string;
  variantId?: string | null;
  productName?: string;
  sku?: string;
  imageUrl?: string | null;
  availableQty?: number | null;
  moq: number;
  maxOrderQty?: number | null;
  promoPrice?: number | null;
  tiers?: PriceTier[];
  targetStoreIds?: string[];
  startsAt: string;
  endsAt: string;
  status: WholesaleOfferStatus;
  featured?: boolean;
  deliveryConditions?: string | null;
  packagingNotes?: string | null;
  terms?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface RfqItem {
  id: string;
  productId?: string | null;
  productName: string;
  category: string;
  specifications?: string;
  quantity: number;
  preferredUnit: WholesaleUnit | string;
  targetUnitPrice?: number | null;
}

export interface WholesaleRfq {
  id: string;
  rfqNumber: string;
  buyerUserId: string;
  buyerStoreId: string;
  buyerStoreName: string;
  title: string;
  category: string;
  items: RfqItem[];
  deliveryGovernorate: string;
  deliveryCity?: string;
  requiredDeliveryDate?: string | null;
  additionalRequirements?: string | null;
  attachments?: string[];
  visibility: RfqVisibility;
  invitedSupplierIds?: string[];
  expiresAt: string;
  status: RfqStatus;
  acceptedQuotationId?: string | null;
  convertedOrderId?: string | null;
  quotationCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuotationLineItem {
  rfqItemId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  unit: WholesaleUnit | string;
  unitsPerPack: number;
  moq: number;
  lineTotal: number;
  tiers?: PriceTier[];
  inStock: boolean;
}

export interface QuotationRevision {
  revisionNumber: number;
  subtotal: number;
  shippingFee: number;
  taxAmount: number;
  totalAmount: number;
  leadTimeDays: number;
  note?: string;
  createdAt: string;
}

export interface WholesaleQuotation {
  id: string;
  quotationNumber: string;
  rfqId: string;
  buyerStoreId: string;
  buyerUserId: string;
  wholesalerId: string;
  wholesalerName: string;
  wholesalerVerified: boolean;
  items: QuotationLineItem[];
  subtotal: number;
  shippingFee: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  leadTimeDays: number;
  deliveryModel: WholesaleDeliveryModel;
  paymentTerms: string;
  validUntil: string;
  notes?: string | null;
  status: QuotationStatus;
  revisionNumber: number;
  revisions: QuotationRevision[];
  convertedOrderId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleMessage {
  id: string;
  threadType: 'RFQ' | 'QUOTATION' | 'ORDER' | 'DISPUTE';
  threadId: string;
  buyerStoreId: string;
  buyerUserId: string;
  wholesalerId: string;
  senderUserId: string;
  senderRole: 'BUYER' | 'SUPPLIER' | 'ADMIN';
  senderName: string;
  body: string;
  attachmentUrl?: string | null;
  referencedProductId?: string | null;
  referencedQuotationId?: string | null;
  readByBuyer: boolean;
  readBySupplier: boolean;
  createdAt: string;
}

export interface WholesaleCartItem {
  itemKey: string;
  wholesalerId: string;
  productId: string;
  variantId?: string | null;
  sku: string;
  quantity: number;
  offerId?: string | null;
  addedAt: string;
}

export interface WholesaleCart {
  id: string;
  storeId: string;
  userId: string;
  items: WholesaleCartItem[];
  updatedAt: string;
}

export interface WholesaleOrderItem {
  productId: string;
  variantId?: string | null;
  sku: string;
  name: string;
  nameAr?: string;
  imageUrl?: string | null;
  quantity: number;
  fulfilledQty: number;
  receivedQty: number;
  unit: string;
  unitsPerPack: number;
  baseUnitPrice: number;
  appliedUnitPrice: number;
  pricingSource: 'BASE' | 'TIER' | 'OFFER' | 'QUOTATION';
  offerId?: string | null;
  lineSubtotal: number;
  mappedStoreProductId?: string | null;
}

export interface WholesaleOrderTimelineEvent {
  status: WholesaleOrderStatus | string;
  actorId: string;
  actorRole: string;
  note?: string;
  timestamp: string;
}

export interface WholesaleShipmentRecord {
  id: string;
  carrier?: string;
  trackingNumber?: string;
  driverPhone?: string;
  dispatchedAt: string;
  deliveredAt?: string | null;
  items: Array<{ sku: string; quantity: number }>;
  notes?: string;
}

export interface WholesaleOrder {
  id: string;
  orderNumber: string;
  checkoutId?: string | null;
  rfqId?: string | null;
  quotationId?: string | null;
  buyerUserId: string;
  buyerStoreId: string;
  buyerStoreName: string;
  wholesalerId: string;
  wholesalerName: string;
  items: WholesaleOrderItem[];
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  commissionRate: number;
  commissionAmount: number;
  supplierPayableAmount: number;
  currency: string;
  status: WholesaleOrderStatus;
  paymentMethod: WholesalePaymentMethod;
  paymentStatus: PaymentStatus;
  paymentId?: string | null;
  paymentProofUrl?: string | null;
  paymentReference?: string | null;
  deliveryModel: WholesaleDeliveryModel;
  deliveryAddress: {
    recipientName: string;
    phone: string;
    governorate: string;
    city: string;
    district?: string;
    addressLine: string;
    notes?: string;
  };
  shipments: WholesaleShipmentRecord[];
  timeline: WholesaleOrderTimelineEvent[];
  receivedIntoInventory: boolean;
  receivedAt?: string | null;
  cancellationReason?: string | null;
  returnReason?: string | null;
  buyerReviewed?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleDispute {
  id: string;
  disputeNumber: string;
  orderId: string;
  orderNumber: string;
  buyerStoreId: string;
  buyerUserId: string;
  wholesalerId: string;
  openedByRole: 'BUYER' | 'SUPPLIER';
  openedByUserId: string;
  category: WholesaleDisputeCategory;
  description: string;
  requestedResolution: string;
  evidenceUrls: string[];
  status: WholesaleDisputeStatus;
  resolutionNotes?: string | null;
  refundAmount?: number | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface WholesaleReview {
  id: string;
  orderId: string;
  buyerStoreId: string;
  buyerStoreName: string;
  buyerUserId: string;
  wholesalerId: string;
  productId?: string | null;
  overallRating: number;
  qualityRating: number;
  accuracyRating: number;
  packagingRating: number;
  deliveryRating: number;
  communicationRating: number;
  comment: string;
  supplierReply?: string | null;
  supplierRepliedAt?: string | null;
  status: 'APPROVED' | 'HIDDEN';
  createdAt?: string;
}

export interface MarketplaceCategoryConfig {
  id: string;
  name: string;
  nameAr: string;
  icon?: string;
  subCategories?: Array<{ id: string; name: string; nameAr: string }>;
  commissionRateOverride?: number | null;
  active: boolean;
  sortOrder: number;
}

export interface MarketplaceBannerConfig {
  id: string;
  title: string;
  titleAr: string;
  subtitle?: string;
  subtitleAr?: string;
  ctaLabel?: string;
  ctaLabelAr?: string;
  ctaHref?: string;
  badge?: string;
  badgeAr?: string;
  active: boolean;
}

export interface MarketplaceConfig {
  id: string;
  defaultCommissionRate: number;
  minCommissionAmount: number;
  maxCommissionAmount: number | null;
  defaultVatRate: number;
  vatEnabled: boolean;
  requireProductModeration: boolean;
  requireSupplierVerificationToPublish: boolean;
  enabledPaymentMethods: WholesalePaymentMethod[];
  enabledDeliveryModels: WholesaleDeliveryModel[];
  categories: MarketplaceCategoryConfig[];
  banners: MarketplaceBannerConfig[];
  returnWindowDays: number;
  updatedAt?: string;
}

export interface MarketplaceNotification {
  id: string;
  recipientUserId: string;
  recipientRole: 'BUYER' | 'SUPPLIER' | 'ADMIN';
  type: MarketplaceNotificationType;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  href?: string | null;
  entityId?: string | null;
  read: boolean;
  dedupKey?: string | null;
  createdAt: string;
}
