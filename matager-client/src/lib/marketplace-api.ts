"use client";

import { apiClient } from "./api-client";

export interface PriceTier {
  minQty: number;
  price: number;
}

export interface MarketplaceCategory {
  id: string;
  name: string;
  nameAr: string;
  icon?: string;
  subCategories?: Array<{ id: string; name: string; nameAr: string }>;
  commissionRateOverride?: number | null;
  active: boolean;
  sortOrder: number;
}

export interface EgyptGovernorate {
  id: string;
  name: string;
  nameAr: string;
  region: string;
}

export interface MarketplaceBanner {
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

export interface SupplierSummary {
  id: string;
  name: string;
  nameAr: string;
  city?: string;
  governorate?: string;
  verified: boolean;
  verificationLevel?: string;
  verificationStatus?: string;
  businessType?: string;
  featured?: boolean;
  categories?: string[];
  minOrderValue?: number;
  productCount?: number;
  logoUrl?: string | null;
  description?: string;
  descriptionAr?: string;
  paymentTerms?: string;
  pickupAvailable?: boolean;
  deliveryPolicy?: string | null;
  deliveryPolicyAr?: string | null;
  returnPolicy?: string | null;
  returnPolicyAr?: string | null;
  trustMetrics?: {
    completedOrders: number;
    totalOrders: number;
    fulfillmentRate: number | null;
    ratingAverage: number | null;
    reviewCount: number;
  } | null;
}

export interface MarketplaceProduct {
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
  imageUrl?: string | null;
  images?: string[];
  specifications?: Record<string, string>;
  basePrice: number;
  msrp: number;
  moq: number;
  maxOrderQty?: number | null;
  unit: string;
  unitsPerPack: number;
  stepMultiple: number;
  leadTimeDays?: number;
  tiers: PriceTier[];
  variants?: Array<{
    id: string;
    name: string;
    nameAr?: string;
    sku: string;
    basePrice: number;
    moq: number;
    stock: number;
    unitsPerPack?: number;
    tiers?: PriceTier[];
  }>;
  stock: number;
  status: string;
  supplier?: SupplierSummary;
  activeOffer?: {
    id: string;
    title: string;
    titleAr: string;
    promoPrice: number | null;
    moq?: number;
    endsAt: string;
    type: string;
  } | null;
}

export interface MarketplaceHomeData {
  banners: MarketplaceBanner[];
  categories: MarketplaceCategory[];
  featuredSuppliers: SupplierSummary[];
  popularOffers: MarketplaceProduct[];
  newArrivals: MarketplaceProduct[];
  stats: {
    totalSuppliers: number;
    verifiedSuppliers: number;
    totalProducts: number;
    activeOffers: number;
  };
  governorates: EgyptGovernorate[];
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface EnrichedCartGroup {
  supplier: {
    id: string;
    name: string;
    nameAr: string;
    minOrderValue: number;
    paymentTerms: string;
    verified: boolean;
    pickupAvailable: boolean;
    acceptedPaymentMethods: string[];
  };
  items: Array<{
    itemKey: string;
    productId: string;
    variantId?: string | null;
    variantName?: string | null;
    sku: string;
    name: string;
    nameAr: string;
    imageUrl?: string | null;
    unit: string;
    unitsPerPack: number;
    stepMultiple: number;
    moq: number;
    availableStock: number;
    quantity: number;
    baseUnitPrice: number;
    appliedUnitPrice: number;
    pricingSource: string;
    discountPerUnit: number;
    lineSubtotal: number;
    issues: string[];
  }>;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  shippingZone: string;
  etaDays: string;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  minOrderValueMet: boolean;
  issues: string[];
}

export interface EnrichedCart {
  storeId: string;
  groups: EnrichedCartGroup[];
  summary: {
    supplierCount: number;
    itemCount: number;
    subtotal: number;
    discountAmount: number;
    shippingFee: number;
    taxAmount: number;
    grandTotal: number;
    currency: string;
    canCheckout: boolean;
    enabledPaymentMethods: string[];
    kashierConfigured: boolean;
  };
}

export interface WholesaleOrderDto {
  id: string;
  orderNumber: string;
  checkoutId?: string | null;
  rfqId?: string | null;
  quotationId?: string | null;
  buyerStoreId: string;
  buyerStoreName: string;
  wholesalerId: string;
  wholesalerName: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    nameAr?: string;
    imageUrl?: string | null;
    quantity: number;
    unit: string;
    unitsPerPack: number;
    baseUnitPrice: number;
    appliedUnitPrice: number;
    pricingSource: string;
    lineSubtotal: number;
    mappedStoreProductId?: string | null;
  }>;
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
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference?: string | null;
  deliveryModel: string;
  deliveryAddress: {
    recipientName: string;
    phone: string;
    governorate: string;
    city: string;
    district?: string;
    addressLine: string;
    notes?: string;
  };
  shipments: Array<{
    id: string;
    carrier?: string;
    trackingNumber?: string;
    driverPhone?: string;
    dispatchedAt: string;
  }>;
  timeline: Array<{
    status: string;
    actorRole: string;
    note?: string;
    timestamp: string;
  }>;
  receivedIntoInventory: boolean;
  receivedAt?: string | null;
  buyerReviewed?: boolean;
  createdAt?: string;
}

export interface WholesaleRfqDto {
  id: string;
  rfqNumber: string;
  buyerStoreId: string;
  buyerStoreName: string;
  title: string;
  category: string;
  items: Array<{
    id: string;
    productId?: string | null;
    productName: string;
    category: string;
    specifications?: string;
    quantity: number;
    preferredUnit: string;
    targetUnitPrice?: number | null;
  }>;
  deliveryGovernorate: string;
  deliveryCity?: string;
  requiredDeliveryDate?: string | null;
  additionalRequirements?: string | null;
  visibility: string;
  expiresAt: string;
  status: string;
  quotationCount: number;
  createdAt?: string;
  quotations?: WholesaleQuotationDto[];
  myQuotation?: WholesaleQuotationDto | null;
}

export interface WholesaleQuotationDto {
  id: string;
  quotationNumber: string;
  rfqId: string;
  buyerStoreId: string;
  wholesalerId: string;
  wholesalerName: string;
  wholesalerVerified: boolean;
  items: Array<{
    rfqItemId: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    unit: string;
    unitsPerPack: number;
    moq: number;
    lineTotal: number;
    inStock: boolean;
  }>;
  subtotal: number;
  shippingFee: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  leadTimeDays: number;
  deliveryModel: string;
  paymentTerms: string;
  validUntil: string;
  notes?: string | null;
  status: string;
  revisionNumber: number;
  convertedOrderId?: string | null;
  isExpired?: boolean;
  totalBaseUnits?: number;
  landedCostPerBaseUnit?: number;
  createdAt?: string;
}

export interface WholesaleMessageDto {
  id: string;
  threadType: string;
  threadId: string;
  senderRole: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface MarketplaceNotificationDto {
  id: string;
  type: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  href?: string | null;
  read: boolean;
  createdAt: string;
}

export interface WholesaleOfferDto {
  id: string;
  wholesalerId: string;
  title: string;
  titleAr?: string;
  type: string;
  productId: string;
  productName?: string;
  sku?: string;
  moq: number;
  promoPrice?: number | null;
  startsAt: string;
  endsAt: string;
  status: string;
  terms?: string | null;
}

export interface WholesaleDisputeDto {
  id: string;
  disputeNumber: string;
  orderId: string;
  orderNumber: string;
  buyerStoreId: string;
  wholesalerId: string;
  openedByRole: string;
  category: string;
  description: string;
  requestedResolution: string;
  status: string;
  resolutionNotes?: string | null;
  refundAmount?: number | null;
  createdAt?: string;
}

export function formatEgp(amount: number, locale: "en" | "ar" = "en"): string {
  const num = Number(amount || 0).toLocaleString(locale === "ar" ? "ar-EG" : "en-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return locale === "ar" ? `${num} ج.م` : `EGP ${num}`;
}

export const marketplaceApi = {
  // Public discovery
  getHome: () => apiClient.get<MarketplaceHomeData>("/marketplace/home", { skipAuth: true }),
  getPublicConfig: () =>
    apiClient.get<{
      categories: MarketplaceCategory[];
      banners: MarketplaceBanner[];
      enabledPaymentMethods: string[];
      enabledDeliveryModels: string[];
      vatEnabled: boolean;
      defaultVatRate: number;
      returnWindowDays: number;
      governorates: EgyptGovernorate[];
    }>("/marketplace/config", { skipAuth: true }),
  searchProducts: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) qs.set(k, String(v));
    });
    return apiClient.get<PaginatedResult<MarketplaceProduct>>(
      `/marketplace/products${qs.toString() ? `?${qs.toString()}` : ""}`,
      { skipAuth: true },
    );
  },
  getProductDetail: (productId: string) =>
    apiClient.get<{
      product: MarketplaceProduct;
      supplier: SupplierSummary;
      activeOffers: WholesaleOfferDto[];
      reviews: Array<{
        id: string;
        buyerStoreName: string;
        overallRating: number;
        comment: string;
        createdAt?: string;
      }>;
    }>(`/marketplace/products/${encodeURIComponent(productId)}`, { skipAuth: true }),
  listSuppliers: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) qs.set(k, String(v));
    });
    return apiClient.get<PaginatedResult<SupplierSummary>>(
      `/marketplace/suppliers${qs.toString() ? `?${qs.toString()}` : ""}`,
      { skipAuth: true },
    );
  },
  getSupplierProfile: (supplierId: string) =>
    apiClient.get<{
      supplier: SupplierSummary;
      products: MarketplaceProduct[];
      offers: WholesaleOfferDto[];
      reviews: Array<{
        id: string;
        buyerStoreName: string;
        overallRating: number;
        qualityRating: number;
        deliveryRating: number;
        comment: string;
        createdAt?: string;
      }>;
    }>(`/marketplace/suppliers/${encodeURIComponent(supplierId)}`, { skipAuth: true }),

  // Cart & Checkout
  getCart: (storeId: string, governorate?: string, deliveryModel?: string) => {
    const qs = new URLSearchParams({ storeId });
    if (governorate) qs.set("governorate", governorate);
    if (deliveryModel) qs.set("deliveryModel", deliveryModel);
    return apiClient.get<EnrichedCart>(`/marketplace/cart?${qs.toString()}`);
  },
  upsertCartItem: (body: {
    storeId: string;
    productId: string;
    variantId?: string;
    quantity: number;
    offerId?: string;
  }) => apiClient.post<EnrichedCart>("/marketplace/cart/items", body),
  removeCartItem: (storeId: string, itemKey: string) =>
    apiClient.delete<EnrichedCart>(
      `/marketplace/cart/items/${encodeURIComponent(itemKey)}?storeId=${encodeURIComponent(storeId)}`,
    ),
  checkout: (body: {
    storeId: string;
    paymentMethod: string;
    deliveryModel: string;
    deliveryAddress: WholesaleOrderDto["deliveryAddress"];
    idempotencyKey: string;
  }) =>
    apiClient.post<{
      checkoutId: string;
      grandTotal: number;
      currency: string;
      orders: WholesaleOrderDto[];
      paymentSession?: { checkoutUrl: string; orderId: string } | null;
    }>("/marketplace/checkout", body),

  // Buyer Orders, Inventory Receiving, Reorder, Favorites, Reviews, Disputes
  listBuyerOrders: (storeId: string) =>
    apiClient.get<WholesaleOrderDto[]>(`/marketplace/orders/buyer/${encodeURIComponent(storeId)}`),
  getBuyerAnalytics: (storeId: string) =>
    apiClient.get<{
      totalSpend: number;
      totalOrders: number;
      outstandingOrders: number;
      completedOrders: number;
      activeRfqs: number;
      favoriteSuppliersCount: number;
      savedProductsCount: number;
      averageOrderValue: number;
      spendingBySupplier: Array<{ wholesalerId: string; name: string; total: number; orders: number }>;
    }>(`/marketplace/analytics/buyer/${encodeURIComponent(storeId)}`),
  updateOrderStatus: (
    orderId: string,
    body: {
      status: string;
      note?: string;
      shipment?: { carrier?: string; trackingNumber?: string; driverPhone?: string };
    },
  ) => apiClient.patch<WholesaleOrderDto>(`/marketplace/orders/${encodeURIComponent(orderId)}/status`, body),
  submitPaymentProof: (orderId: string, body: { reference: string; proofUrl?: string }) =>
    apiClient.post<WholesaleOrderDto>(
      `/marketplace/orders/${encodeURIComponent(orderId)}/payment-proof`,
      body,
    ),
  receiveToInventory: (
    orderId: string,
    body: {
      branchId?: string;
      mappings?: Array<{ sku: string; retailPrice?: number; receivedQty?: number }>;
    },
  ) =>
    apiClient.post<{
      orderId: string;
      receivedIntoInventory: boolean;
      receivedSummary: Array<{ sku: string; storeProductId: string; unitsAdded: number; createdNewProduct: boolean }>;
    }>(`/marketplace/orders/${encodeURIComponent(orderId)}/receive-to-inventory`, body),
  reorder: (orderId: string) =>
    apiClient.post<{ added: string[]; skipped: Array<{ sku: string; reason: string }>; cart: EnrichedCart }>(
      `/marketplace/orders/${encodeURIComponent(orderId)}/reorder`,
      {},
    ),
  toggleFavorite: (body: { storeId: string; targetType: "PRODUCT" | "SUPPLIER"; targetId: string }) =>
    apiClient.post<{ saved: boolean; targetId: string }>("/marketplace/favorites/toggle", body),
  listFavorites: (storeId: string) =>
    apiClient.get<Array<{ id: string; targetType: "PRODUCT" | "SUPPLIER"; targetId: string }>>(
      `/marketplace/favorites/${encodeURIComponent(storeId)}`,
    ),
  submitReview: (body: {
    orderId: string;
    overallRating: number;
    qualityRating: number;
    accuracyRating: number;
    packagingRating: number;
    deliveryRating: number;
    communicationRating: number;
    comment: string;
  }) => apiClient.post("/marketplace/reviews", body),
  openDispute: (body: {
    orderId: string;
    category: string;
    description: string;
    requestedResolution: string;
  }) => apiClient.post<WholesaleDisputeDto>("/marketplace/disputes", body),
  listBuyerDisputes: (storeId: string) =>
    apiClient.get<WholesaleDisputeDto[]>(`/marketplace/disputes/buyer/${encodeURIComponent(storeId)}`),

  // RFQs, Quotations & Negotiation
  createRfq: (body: {
    storeId: string;
    title: string;
    category: string;
    items: Array<{
      productId?: string;
      productName: string;
      specifications?: string;
      quantity: number;
      preferredUnit?: string;
      targetUnitPrice?: number;
    }>;
    deliveryGovernorate: string;
    deliveryCity?: string;
    requiredDeliveryDate?: string;
    additionalRequirements?: string;
    visibility?: string;
    invitedSupplierIds?: string[];
  }) => apiClient.post<WholesaleRfqDto>("/marketplace/rfqs", body),
  listBuyerRfqs: (storeId: string) =>
    apiClient.get<WholesaleRfqDto[]>(`/marketplace/rfqs/buyer/${encodeURIComponent(storeId)}`),
  listSupplierRfqs: (wholesalerId?: string) =>
    apiClient.get<WholesaleRfqDto[]>(
      `/marketplace/rfqs/supplier${wholesalerId ? `?wholesalerId=${encodeURIComponent(wholesalerId)}` : ""}`,
    ),
  submitQuotation: (
    rfqId: string,
    body: {
      wholesalerId?: string;
      items: Array<{
        rfqItemId: string;
        productName: string;
        unitPrice: number;
        quantity: number;
        unit?: string;
        unitsPerPack?: number;
        moq?: number;
        inStock?: boolean;
      }>;
      shippingFee: number;
      leadTimeDays: number;
      deliveryModel?: string;
      paymentTerms?: string;
      notes?: string;
    },
  ) => apiClient.post<WholesaleQuotationDto>(`/marketplace/rfqs/${encodeURIComponent(rfqId)}/quotations`, body),
  compareQuotations: (rfqId: string) =>
    apiClient.get<{ rfq: WholesaleRfqDto; comparisons: WholesaleQuotationDto[] }>(
      `/marketplace/rfqs/${encodeURIComponent(rfqId)}/compare`,
    ),
  acceptQuotation: (
    quotationId: string,
    body: { paymentMethod: string; deliveryAddress: WholesaleOrderDto["deliveryAddress"] },
  ) =>
    apiClient.post<{ quotation: WholesaleQuotationDto; order: WholesaleOrderDto }>(
      `/marketplace/quotations/${encodeURIComponent(quotationId)}/accept`,
      body,
    ),
  rejectQuotation: (quotationId: string) =>
    apiClient.post<WholesaleQuotationDto>(`/marketplace/quotations/${encodeURIComponent(quotationId)}/reject`, {}),
  sendMessage: (body: {
    threadType: "RFQ" | "QUOTATION" | "ORDER" | "DISPUTE";
    threadId: string;
    buyerStoreId: string;
    wholesalerId: string;
    body: string;
  }) => apiClient.post<WholesaleMessageDto>("/marketplace/messages", body),
  listMessages: (threadId: string) =>
    apiClient.get<WholesaleMessageDto[]>(`/marketplace/messages/${encodeURIComponent(threadId)}`),

  // Supplier Workspace
  getSupplierWorkspace: (wholesalerId: string) =>
    apiClient.get<SupplierSummary & { products: MarketplaceProduct[]; crNumber?: string; taxNumber?: string; phone?: string; whatsapp?: string; email?: string; verificationDocuments?: Array<{ id: string; type: string; fileName: string; fileUrl: string }>; rejectionReason?: string | null }>(
      `/marketplace/supplier/${encodeURIComponent(wholesalerId)}/workspace`,
    ),
  updateSupplierProfile: (wholesalerId: string, body: Record<string, unknown>) =>
    apiClient.patch(`/marketplace/supplier/${encodeURIComponent(wholesalerId)}/profile`, body),
  submitVerification: (wholesalerId: string, body: Record<string, unknown>) =>
    apiClient.post(`/marketplace/supplier/${encodeURIComponent(wholesalerId)}/verification`, body),
  upsertSupplierProduct: (wholesalerId: string, body: Record<string, unknown>) =>
    apiClient.post<MarketplaceProduct>(
      `/marketplace/supplier/${encodeURIComponent(wholesalerId)}/products`,
      body,
    ),
  deleteSupplierProduct: (wholesalerId: string, productId: string) =>
    apiClient.delete(`/wholesalers/${encodeURIComponent(wholesalerId)}/products/${encodeURIComponent(productId)}`),
  listSupplierOffers: (wholesalerId: string) =>
    apiClient.get<WholesaleOfferDto[]>(`/marketplace/supplier/${encodeURIComponent(wholesalerId)}/offers`),
  createSupplierOffer: (wholesalerId: string, body: Record<string, unknown>) =>
    apiClient.post<WholesaleOfferDto>(
      `/marketplace/supplier/${encodeURIComponent(wholesalerId)}/offers`,
      body,
    ),
  updateSupplierOfferStatus: (wholesalerId: string, offerId: string, status: string) =>
    apiClient.patch(
      `/marketplace/supplier/${encodeURIComponent(wholesalerId)}/offers/${encodeURIComponent(offerId)}/status`,
      { status },
    ),
  listSupplierOrders: (wholesalerId: string) =>
    apiClient.get<WholesaleOrderDto[]>(
      `/marketplace/supplier/${encodeURIComponent(wholesalerId)}/orders`,
    ),
  getSupplierAnalytics: (wholesalerId: string) =>
    apiClient.get<{
      kpis: {
        totalWholesaleSales: number;
        supplierNetPayable: number;
        totalOrders: number;
        pendingOrders: number;
        completedOrders: number;
        cancelledOrders: number;
        averageOrderValue: number;
        activeProducts: number;
        totalProducts: number;
        lowStockProducts: number;
        openRfqsCount: number;
        quotationsSubmitted: number;
        quotationAcceptanceRate: number | null;
        uniqueBuyers: number;
        fulfillmentRate: number | null;
      };
      topProducts: Array<{ sku: string; name: string; qty: number; revenue: number }>;
      geographicDemand: Array<{ governorate: string; orders: number; revenue: number }>;
      verificationStatus: string;
      verificationLevel: string;
    }>(`/marketplace/supplier/${encodeURIComponent(wholesalerId)}/analytics`),

  // Notifications
  listNotifications: () =>
    apiClient.get<{ items: MarketplaceNotificationDto[]; unreadCount: number }>(
      "/marketplace/notifications",
    ),
  markNotificationRead: (id: string) =>
    apiClient.patch(`/marketplace/notifications/${encodeURIComponent(id)}/read`, {}),
  markAllNotificationsRead: () => apiClient.post("/marketplace/notifications/read-all", {}),

  // Super Admin Governance
  adminOverview: () =>
    apiClient.get<{
      suppliers: { total: number; verified: number; pendingVerification: number; suspended: number };
      products: { total: number; published: number; pendingReview: number };
      orders: { total: number; gmv: number; platformCommission: number };
      rfqs: { total: number; active: number };
      disputes: { total: number; open: number };
    }>("/marketplace/admin/overview"),
  adminListSuppliers: () => apiClient.get<Array<SupplierSummary & { status: string; crNumber?: string; taxNumber?: string; commissionRateOverride?: number | null; verificationDocuments?: Array<{ id: string; type: string; fileName: string; fileUrl: string }> }>>("/marketplace/admin/suppliers"),
  adminReviewSupplier: (wholesalerId: string, body: Record<string, unknown>) =>
    apiClient.patch(`/marketplace/admin/suppliers/${encodeURIComponent(wholesalerId)}/review`, body),
  adminListProducts: () => apiClient.get<MarketplaceProduct[]>("/marketplace/admin/products"),
  adminModerateProduct: (productId: string, body: { status: string; moderationNotes?: string }) =>
    apiClient.patch(`/marketplace/admin/products/${encodeURIComponent(productId)}/moderate`, body),
  adminListOrders: () => apiClient.get<WholesaleOrderDto[]>("/marketplace/admin/orders"),
  adminListDisputes: () => apiClient.get<WholesaleDisputeDto[]>("/marketplace/admin/disputes"),
  adminResolveDispute: (
    disputeId: string,
    body: { status: string; resolutionNotes: string; refundAmount?: number },
  ) => apiClient.patch(`/marketplace/admin/disputes/${encodeURIComponent(disputeId)}/resolve`, body),
  adminGetConfig: () => apiClient.get<Record<string, unknown>>("/marketplace/admin/config"),
  adminUpdateConfig: (body: Record<string, unknown>) =>
    apiClient.patch<Record<string, unknown>>("/marketplace/admin/config", body),
};
