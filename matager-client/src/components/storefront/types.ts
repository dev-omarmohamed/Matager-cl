"use client";

import type { ProductColor } from "@/lib/store-registry";

export interface StorefrontProductVariant {
  id?: string;
  sku?: string;
  attributeName?: string;
  attribute?: string;
  size?: string;
  color?: string;
  colorHex?: string;
  price?: number | string;
  stockQty?: number | string;
  mainImage?: string;
  imageUrl?: string;
  imageUrls?: string[];
}

export interface StorefrontProduct {
  id: string;
  slug?: string;
  title: string;
  nameAr?: string | null;
  sku?: string;
  brand?: string;
  category: string;
  description?: string;
  storeId: string;
  storeName: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  image: string;
  gallery: string[];
  currency: string;
  badge?: string;
  sizes?: string[];
  colors?: ProductColor[];
  variants?: StorefrontProductVariant[];
  freeDelivery?: boolean;
  hidePrice?: boolean;
  askForPrice?: boolean;
  ratingAverage?: number;
  reviewCount?: number;
  seoTitle?: string | null;
  seoDescription?: string | null;
  createdAt?: string;
}

export interface StorefrontDeliveryZone {
  id: string;
  name: string;
  nameAr?: string;
  governorates?: string[];
  fee: number;
  eta: string;
  codAllowed?: boolean;
}

export interface StorefrontConfig {
  mode?: "fastCart" | "gallery";
  universalCart?: boolean;
  theme?: "midnight" | "crystal" | "boutique" | string;
  brandColor?: string;
  customDomain?: string;
  announcementBar?: {
    enabled?: boolean;
    textEn?: string;
    textAr?: string;
    linkUrl?: string;
  };
  heroBanners?: Array<{
    active?: boolean;
    titleEn?: string;
    titleAr?: string;
    subtitleEn?: string;
    subtitleAr?: string;
    imageUrl?: string;
    ctaTextEn?: string;
    ctaTextAr?: string;
    ctaUrl?: string;
  }>;
  whatsappNumber?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    website?: string;
  };
  policies?: {
    shippingEn?: string;
    shippingAr?: string;
    returnsEn?: string;
    returnsAr?: string;
    privacyEn?: string;
    privacyAr?: string;
    termsEn?: string;
    termsAr?: string;
  };
  aboutText?: string;
  aboutTextAr?: string;
  workingHours?: string;
  workingHoursAr?: string;
  allowGuestCheckout?: boolean;
  allowCustomerCancellation?: boolean;
  returnWindowDays?: number;
}

export interface StorefrontFulfillmentConfig {
  onlinePayments?: {
    cod?: boolean;
    kashier?: boolean;
    wallet?: boolean;
    instapay?: boolean;
    bankTransfer?: boolean;
    instapayHandle?: string;
    bankTransferDetails?: string;
    codFee?: number;
    codMaxAmount?: number;
  };
  freeShippingThreshold?: number;
  deliveryZones?: StorefrontDeliveryZone[];
  pickupEnabled?: boolean;
}

export interface StorefrontBranch {
  id: string;
  name: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
}

export interface StorefrontStore {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  customDomain?: string;
  tagline?: string;
  taglineAr?: string;
  category?: string;
  currency: string;
  taxRate?: number;
  phone?: string;
  email?: string;
  city?: string;
  country?: string;
  address?: string;
  logoUrl?: string;
  bannerUrl?: string;
  status?: string;
  products: StorefrontProduct[];
  branches?: StorefrontBranch[];
  storefrontConfig?: StorefrontConfig;
  fulfillmentConfig?: StorefrontFulfillmentConfig;
  isLiveBackend: boolean;
  storefrontFeatures?: Record<string, boolean>;
}

export interface StorefrontDirectoryItem {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  category?: string;
  currency: string;
  logoUrl?: string;
  status?: string;
}

export interface StorefrontCartItem {
  id: string;
  sku: string;
  variantId?: string;
  title: string;
  nameAr?: string | null;
  price: number;
  originalPrice?: number;
  image: string;
  qty: number;
  maxStock: number;
  size?: string;
  color?: string;
  currency: string;
}

export interface StorefrontCartGroup {
  name: string;
  currency: string;
  items: StorefrontCartItem[];
  subtotal: number;
}

export type UniversalCart = Record<string, StorefrontCartGroup>;

export interface StructuredShippingAddress {
  governorate: string;
  city: string;
  district?: string;
  street: string;
  building?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  instructions?: string;
}

export interface StorefrontCheckoutQuote {
  currency: string;
  subtotal: number;
  discountAmount: number;
  promoApplied?: { code: string; discountType: string; discountAmount: number } | null;
  promoError?: string | null;
  vatRate: number;
  taxAmount: number;
  shippingFee: number;
  codFee: number;
  totalAmount: number;
  shipping: {
    zoneId: string | null;
    zoneName: string;
    eta: string;
    baseShippingFee: number;
    shippingFee: number;
    freeShippingApplied: boolean;
    freeShippingReason?: string;
    freeShippingThreshold: number;
    freeShippingRemaining: number;
    codFee: number;
    availablePaymentMethods: Array<{
      id: "Cash on Delivery" | "Card" | "Mobile Wallet" | "InstaPay" | "Bank Transfer";
      enabled: boolean;
      codFee?: number;
      reason?: string;
      instructions?: string;
    }>;
    deliveryZones: StorefrontDeliveryZone[];
  };
  warnings: Array<{ productId: string; type: string; message: string }>;
}

export interface StorefrontOrder {
  id: string;
  orderNumber: string;
  date: string;
  status: string;
  paymentStatus?: string;
  manualTransferStatus?: string | null;
  itemsCount: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  deliveryMethod?: string;
  deliveryZoneName?: string | null;
  estimatedDelivery?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  shippingFee?: number;
  codFee?: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  storeId: string;
  storeName: string;
  guestAccessToken?: string;
  statusHistory?: Array<{ status: string; at: string }>;
  items: Array<{
    id: string;
    title: string;
    qty: number;
    price: number;
    size?: string;
    color?: string;
  }>;
}

export interface ProductReviewItem {
  id: string;
  authorName: string;
  rating: number;
  title?: string | null;
  body: string;
  verifiedPurchase: boolean;
  merchantReply?: string | null;
  createdAt?: string;
}

export interface ProductQuestionItem {
  id: string;
  authorName: string;
  question: string;
  answer?: string | null;
  answeredAt?: string | null;
  createdAt?: string;
}

export interface CustomerSavedAddress {
  id: string;
  label?: string;
  recipientName: string;
  phone: string;
  governorate: string;
  city: string;
  district?: string | null;
  street: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  instructions?: string | null;
  isDefault?: boolean;
}

export type StorefrontSortOption =
  | "featured"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "sale"
  | "highest_rated";
