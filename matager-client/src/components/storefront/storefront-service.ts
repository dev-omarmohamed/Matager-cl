"use client";

import { ref as rtdbRef, get as rtdbGet } from "firebase/database";
import { rtdb } from "@/lib/firebase";
import { apiClient } from "@/lib/api-client";
import { getAllRegisteredStores, getStoreProfile } from "@/lib/store-registry";
import type {
  CustomerSavedAddress,
  ProductQuestionItem,
  ProductReviewItem,
  StorefrontCheckoutQuote,
  StorefrontDirectoryItem,
  StorefrontProduct,
  StorefrontStore,
  StructuredShippingAddress,
} from "./types";

export const STOREFRONT_PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#0b1120"/><g fill="none" stroke="#334155" stroke-width="8"><rect x="190" y="190" width="220" height="220" rx="28"/><path d="M230 350l52-58 40 42 36-42 46 58"/><circle cx="262" cy="256" r="16"/></g></svg>`,
  );

export function getStorefrontVatRate(currency = "EGP", storeTaxRate?: number): number {
  if (typeof storeTaxRate === "number" && Number.isFinite(storeTaxRate) && storeTaxRate >= 0) {
    return storeTaxRate > 1 ? Math.min(storeTaxRate, 100) / 100 : storeTaxRate;
  }
  const cur = String(currency || "EGP").toUpperCase();
  if (cur === "SAR") return 0.15;
  if (cur === "AED" || cur === "OMR" || cur === "BHD") return 0.05;
  if (cur === "KWD" || cur === "QAR") return 0;
  return 0.14;
}

export function normalizeStorefrontProduct(
  raw: Record<string, any>,
  storeId: string,
  storeName: string,
  defaultCurrency: string,
  fallbackKey?: string,
): StorefrontProduct | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (raw.deletedAt || raw.isDraft === true || raw.isActive === false) return null;

  const channel = String(raw.sellingChannel || raw.channel || "BOTH").toUpperCase();
  if (channel === "POS") return null;

  const images: string[] = Array.isArray(raw.images)
    ? raw.images.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0)
    : [];
  const primaryImage =
    (typeof raw.primaryImage === "string" && raw.primaryImage.trim()) ||
    (typeof raw.image === "string" && raw.image.trim()) ||
    (typeof raw.imageUrl === "string" && raw.imageUrl.trim()) ||
    images[0] ||
    STOREFRONT_PLACEHOLDER_IMAGE;

  const gallery = Array.from(new Set([primaryImage, ...images].filter(Boolean)));

  const basePrice = Number(raw.price || 0);
  const promoPct = Number(raw.promoDiscountPercent || 0);
  const effectivePrice =
    typeof raw.effectivePrice === "number"
      ? raw.effectivePrice
      : promoPct > 0
        ? Math.round(basePrice * (1 - promoPct / 100))
        : basePrice;
  const originalPrice =
    promoPct > 0
      ? basePrice
      : raw.originalPrice && Number(raw.originalPrice) > effectivePrice
        ? Number(raw.originalPrice)
        : undefined;

  const variants = Array.isArray(raw.variants) ? raw.variants : [];
  const stockQty =
    raw.stockQty !== undefined
      ? Number(raw.stockQty)
      : raw.stock !== undefined
        ? Number(raw.stock)
        : variants.length > 0
          ? variants.reduce((s: number, v: any) => s + (Number(v?.stockQty) || 0), 0)
          : 0;

  const sizes = Array.from(
    new Set(
      variants
        .map((v: any) =>
          typeof v?.size === "string"
            ? v.size.trim()
            : typeof v?.attribute === "string"
              ? v.attribute.trim()
              : "",
        )
        .filter(Boolean),
    ),
  ) as string[];

  const colorsMap = new Map<string, { name: string; hex: string }>();
  for (const v of variants) {
    if (v?.color) {
      const name = String(v.color).trim();
      if (name && !colorsMap.has(name.toLowerCase())) {
        colorsMap.set(name.toLowerCase(), {
          name,
          hex: typeof v.colorHex === "string" && v.colorHex ? v.colorHex : "#111827",
        });
      }
    }
  }

  return {
    id: String(raw.id || fallbackKey || ""),
    slug: raw.slug ? String(raw.slug) : String(raw.id || fallbackKey || ""),
    title: String(raw.name || raw.title || "Product"),
    nameAr: raw.nameAr ? String(raw.nameAr) : null,
    sku: raw.sku ? String(raw.sku) : undefined,
    brand: raw.brand ? String(raw.brand) : undefined,
    category: String(raw.category || raw.subCategory || raw.baseCategory || "General"),
    description: String(raw.description || ""),
    storeId,
    storeName,
    price: effectivePrice,
    originalPrice,
    discountPercent: promoPct > 0 ? promoPct : undefined,
    stock: Math.max(0, Number.isFinite(stockQty) ? stockQty : 0),
    image: primaryImage,
    gallery,
    currency: String(raw.currency || defaultCurrency || "EGP"),
    badge:
      promoPct > 0
        ? `-${promoPct}%`
        : stockQty <= 0
          ? "OUT OF STOCK"
          : raw.freeDelivery
            ? "FREE DELIVERY"
            : raw.badge || undefined,
    sizes: sizes.length > 0 ? sizes : undefined,
    colors: colorsMap.size > 0 ? Array.from(colorsMap.values()) : undefined,
    variants: variants.length > 0 ? variants : undefined,
    freeDelivery: Boolean(raw.freeDelivery),
    hidePrice: Boolean(raw.hidePrice),
    askForPrice: Boolean(raw.askForPrice),
    ratingAverage:
      typeof raw.ratingAverage === "number" && Number(raw.reviewCount || 0) > 0
        ? raw.ratingAverage
        : undefined,
    reviewCount:
      typeof raw.reviewCount === "number" && raw.reviewCount > 0 ? raw.reviewCount : undefined,
    seoTitle: raw.seoTitle ? String(raw.seoTitle) : null,
    seoDescription: raw.seoDescription ? String(raw.seoDescription) : null,
    createdAt: String(raw.createdAt || raw.created_at || ""),
  };
}

export function normalizeStorefrontPayload(data: Record<string, any>): StorefrontStore {
  const currency = String(data.currency || "EGP");
  const storeName = String(data.name || "Matager Store");
  const rawList = Array.isArray(data.products) ? data.products : [];
  const products: StorefrontProduct[] = [];
  for (const raw of rawList) {
    const parsed = normalizeStorefrontProduct(raw, String(data.id), storeName, currency);
    if (parsed) products.push(parsed);
  }

  return {
    id: String(data.id),
    legacyId: data.legacyId ? String(data.legacyId) : undefined,
    name: storeName,
    subdomain: data.subdomain ? String(data.subdomain) : undefined,
    customDomain: data.customDomain ? String(data.customDomain) : undefined,
    tagline: data.tagline ? String(data.tagline) : undefined,
    taglineAr: data.taglineAr ? String(data.taglineAr) : undefined,
    category: data.category ? String(data.category) : "General",
    currency,
    taxRate: typeof data.taxRate === "number" ? data.taxRate : undefined,
    phone: data.phone ? String(data.phone) : undefined,
    email: data.email ? String(data.email) : undefined,
    city: data.city ? String(data.city) : undefined,
    country: data.country ? String(data.country) : "EG",
    address: data.address ? String(data.address) : undefined,
    logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
    bannerUrl: data.bannerUrl ? String(data.bannerUrl) : undefined,
    status: String(data.status || "ACTIVE"),
    branches: Array.isArray(data.branches) ? data.branches : [],
    storefrontConfig:
      data.storefrontConfig && typeof data.storefrontConfig === "object"
        ? data.storefrontConfig
        : undefined,
    fulfillmentConfig:
      data.fulfillmentConfig && typeof data.fulfillmentConfig === "object"
        ? data.fulfillmentConfig
        : undefined,
    storefrontFeatures:
      data.storefrontFeatures && typeof data.storefrontFeatures === "object"
        ? data.storefrontFeatures
        : undefined,
    products,
    isLiveBackend: true,
  };
}

async function fetchRtdbStoreFallback(storeKey: string): Promise<{
  storeConfig?: any;
  products: Record<string, any>;
} | null> {
  if (!rtdb || !storeKey) return null;
  const clean = storeKey.replace(/^store_/, "").trim();
  const prefixed = storeKey.startsWith("store_") ? storeKey : `store_${clean}`;
  const paths = [`stores/${clean}`, `stores/${prefixed}`, `store/${clean}`];

  for (const path of paths) {
    try {
      const snap = await rtdbGet(rtdbRef(rtdb, path));
      if (snap.exists()) {
        const val = snap.val();
        if (val && typeof val === "object") {
          return {
            storeConfig: val.storeconfig || val,
            products: val.products && typeof val.products === "object" ? val.products : {},
          };
        }
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

export async function fetchPublicStoresDirectory(): Promise<StorefrontDirectoryItem[]> {
  try {
    const res = await apiClient.get<any[]>("/stores/public", { skipAuth: true });
    if (Array.isArray(res) && res.length > 0) {
      return res.map((s) => ({
        id: String(s.id),
        legacyId: s.legacyId ? String(s.legacyId) : undefined,
        name: String(s.name || "Store"),
        subdomain: s.subdomain ? String(s.subdomain) : undefined,
        category: s.category ? String(s.category) : "Retail",
        currency: String(s.currency || "EGP"),
        logoUrl: s.logoUrl ? String(s.logoUrl) : undefined,
        status: String(s.status || "ACTIVE"),
      }));
    }
  } catch {
    // Fall back to static registry
  }

  return getAllRegisteredStores().map((s) => ({
    id: s.id,
    name: s.name,
    subdomain: s.subdomain,
    category: (s as any).category || "Retail",
    currency: s.currency,
    status: "ACTIVE",
  }));
}

export async function fetchLiveStorefront(storeKey: string): Promise<StorefrontStore> {
  const cleanKey = String(storeKey || "").trim();

  // 1. Primary: NestJS Backend (`GET /stores/public/:storeKey`)
  if (cleanKey) {
    try {
      const data = await apiClient.get<any>(
        `/stores/public/${encodeURIComponent(cleanKey)}`,
        { skipAuth: true },
      );
      if (data && data.id) {
        return normalizeStorefrontPayload(data);
      }
    } catch {
      // Fall through to legacy RTDB lookup only when backend didn't match
    }
  }

  // 2. Legacy RTDB fallback
  const rtdbStore = cleanKey ? await fetchRtdbStoreFallback(cleanKey) : null;
  if (rtdbStore) {
    const cfg = rtdbStore.storeConfig || {};
    const currency = String(cfg.currency || "EGP");
    const storeName = String(cfg.store_name || "Matager Store");
    const resolvedId = String(cfg.store_id || cleanKey);
    const ignored = new Set(["_initialized", "total", "max-products", "category", "categories"]);
    const products: StorefrontProduct[] = [];
    for (const [key, raw] of Object.entries(rtdbStore.products)) {
      if (ignored.has(key)) continue;
      const parsed = normalizeStorefrontProduct(raw, resolvedId, storeName, currency, key);
      if (parsed) products.push(parsed);
    }
    return {
      id: resolvedId,
      name: storeName,
      subdomain: cfg.subdomain ? String(cfg.subdomain) : undefined,
      category: cfg.category ? String(cfg.category) : "General",
      currency,
      phone: cfg.phone ? String(cfg.phone) : undefined,
      email: cfg.email ? String(cfg.email) : undefined,
      status: String(cfg.status || "ACTIVE"),
      products,
      isLiveBackend: false,
    };
  }

  // 3. Final static fallback for local preview when offline
  const fallback = getStoreProfile(cleanKey || "peacock_store");
  return {
    id: fallback.id,
    name: fallback.name,
    subdomain: fallback.subdomain,
    tagline: fallback.tagline,
    taglineAr: fallback.taglineAr,
    category: (fallback as any).category || "Retail",
    currency: fallback.currency || "EGP",
    products: (fallback.products || []).map((p) => ({
      id: p.id,
      slug: p.id,
      title: p.title,
      category: p.category || "General",
      storeId: fallback.id,
      storeName: fallback.name,
      price: Number(p.price || 0),
      stock: Number(p.stock ?? 10),
      image: p.image || STOREFRONT_PLACEHOLDER_IMAGE,
      gallery:
        p.gallery && p.gallery.length > 0 ? p.gallery : [p.image || STOREFRONT_PLACEHOLDER_IMAGE],
      currency: p.currency || fallback.currency || "EGP",
      badge: p.badge,
      sizes: p.sizes,
      colors: p.colors,
    })),
    isLiveBackend: false,
  };
}

export async function fetchSearchSuggestions(
  storeKey: string,
  q: string,
): Promise<{
  products: Array<{ id: string; slug: string; name: string; nameAr?: string; effectivePrice: number; primaryImage?: string; currency: string }>;
  categories: Array<{ name: string }>;
}> {
  try {
    const res = await apiClient.get<any>(
      `/storefront/${encodeURIComponent(storeKey)}/search/suggest?q=${encodeURIComponent(q)}`,
      { skipAuth: true },
    );
    return {
      products: Array.isArray(res?.products) ? res.products : [],
      categories: Array.isArray(res?.categories) ? res.categories : [],
    };
  } catch {
    return { products: [], categories: [] };
  }
}

export async function validateStorefrontPromo(
  storeKey: string,
  code: string,
  subtotal: number,
): Promise<{
  valid: boolean;
  discountAmount: number;
  discountType?: string;
  code: string;
  message?: string;
}> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, discountAmount: 0, code: "", message: "Enter a promo code." };
  }
  try {
    const res = await apiClient.post<any>(
      `/stores/${encodeURIComponent(storeKey)}/discounts/validate`,
      { code: cleanCode, subtotal: Math.max(0, subtotal) },
      { skipAuth: true },
    );
    return {
      valid: true,
      discountAmount: Number(res?.discountAmount || 0),
      discountType: res?.discountType ? String(res.discountType) : undefined,
      code: String(res?.code || cleanCode),
      message:
        res?.discountType === "FREE_SHIPPING"
          ? `${cleanCode} (Free Shipping)`
          : `${cleanCode} applied`,
    };
  } catch (err: any) {
    return {
      valid: false,
      discountAmount: 0,
      code: cleanCode,
      message: err?.message || "Invalid or expired promo code.",
    };
  }
}

export async function fetchCheckoutQuote(
  storeKey: string,
  payload: {
    items: Array<{
      productId: string;
      variantId?: string;
      size?: string;
      color?: string;
      quantity: number;
      clientUnitPrice?: number;
    }>;
    promoCode?: string;
    deliveryMethod?: "DELIVERY" | "PICKUP";
    deliveryZoneId?: string;
    governorate?: string;
    shippingAddress?: string;
    paymentMethod?: string;
  },
): Promise<StorefrontCheckoutQuote | null> {
  try {
    return await apiClient.post<StorefrontCheckoutQuote>(
      `/storefront/${encodeURIComponent(storeKey)}/checkout/quote`,
      payload,
      { skipAuth: true },
    );
  } catch {
    return null;
  }
}

export async function submitStorefrontOrder(params: {
  storeKey: string;
  storeSlug?: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  shippingAddressDetails?: StructuredShippingAddress;
  deliveryMethod?: "DELIVERY" | "PICKUP";
  deliveryZoneId?: string;
  paymentMethod: string;
  promoCode?: string;
  manualTransferReference?: string;
  giftMessage?: string;
  locale: "en" | "ar";
  items: Array<{
    productId: string;
    variantId?: string;
    title: string;
    quantity: number;
    unitPrice: number;
    size?: string;
    color?: string;
  }>;
}): Promise<{
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  codFee: number;
  taxAmount: number;
  deliveryZoneName?: string | null;
  estimatedDelivery?: string | null;
  manualTransferStatus?: string | null;
  guestAccessToken?: string;
  checkoutUrl?: string;
}> {
  const created = await apiClient.post<any>(
    `/stores/${encodeURIComponent(params.storeKey)}/orders/storefront`,
    {
      customerName: params.customerName.trim(),
      customerPhone: params.customerPhone.trim(),
      ...(params.customerEmail?.trim() ? { customerEmail: params.customerEmail.trim() } : {}),
      shippingAddress: params.shippingAddress.trim(),
      ...(params.shippingAddressDetails ? { shippingAddressDetails: params.shippingAddressDetails } : {}),
      ...(params.deliveryMethod ? { deliveryMethod: params.deliveryMethod } : {}),
      ...(params.deliveryZoneId ? { deliveryZoneId: params.deliveryZoneId } : {}),
      paymentMethod: params.paymentMethod,
      ...(params.promoCode ? { promoCode: params.promoCode } : {}),
      ...(params.manualTransferReference?.trim()
        ? { manualTransferReference: params.manualTransferReference.trim() }
        : {}),
      ...(params.giftMessage?.trim() ? { giftMessage: params.giftMessage.trim() } : {}),
      items: params.items,
    },
    {
      headers: { "Idempotency-Key": params.idempotencyKey },
    },
  );

  const orderId = String(created.id);
  const orderNumber = String(created.orderNumber || created.id);
  const totalAmount = Number(created.totalAmount || 0);

  const isOnlinePayment =
    params.paymentMethod.toLowerCase().includes("card") ||
    params.paymentMethod.toLowerCase().includes("wallet");

  let checkoutUrl: string | undefined;
  if (orderId && isOnlinePayment && typeof window !== "undefined") {
    const returnTarget = params.storeSlug
      ? `${window.location.origin}/store/${encodeURIComponent(params.storeSlug)}/track?order=${encodeURIComponent(orderNumber)}`
      : `${window.location.origin}/storefront?storeId=${encodeURIComponent(params.storeKey)}&track=${encodeURIComponent(orderNumber)}`;

    const payRes = await apiClient.post<{ checkoutUrl?: string }>(
      "/payments/initiate",
      {
        orderId,
        provider: "KASHIER",
        display: params.locale,
        redirectUrl: returnTarget,
      },
      {
        skipAuth: true,
        headers: { "Idempotency-Key": `pay_${orderId}` },
      },
    );
    checkoutUrl = payRes?.checkoutUrl;
  }

  return {
    orderId,
    orderNumber,
    totalAmount,
    subtotal: Number(created.subtotal || 0),
    discountAmount: Number(created.discountAmount || 0),
    shippingFee: Number(created.shippingFee || 0),
    codFee: Number(created.codFee || 0),
    taxAmount: Number(created.taxAmount || 0),
    deliveryZoneName: created.deliveryZoneName || null,
    estimatedDelivery: created.estimatedDelivery || null,
    manualTransferStatus: created.manualTransferStatus || null,
    guestAccessToken: created.guestAccessToken || undefined,
    checkoutUrl,
  };
}

export async function trackLiveOrder(
  orderNumber: string,
  opts?: { phone?: string; token?: string },
) {
  const qs = new URLSearchParams();
  if (opts?.phone) qs.set("phone", opts.phone);
  if (opts?.token) qs.set("token", opts.token);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiClient.get<any>(`/orders/track/${encodeURIComponent(orderNumber.trim())}${suffix}`, {
    skipAuth: true,
  });
}

export async function cancelCustomerOrder(
  storeKey: string,
  orderNumber: string,
  payload: { reason?: string; guestAccessToken?: string; customerPhone?: string },
) {
  return apiClient.post<{ cancelled: boolean; status: string }>(
    `/storefront/${encodeURIComponent(storeKey)}/orders/${encodeURIComponent(orderNumber)}/cancel`,
    payload,
  );
}

export async function submitReturnRequest(
  storeKey: string,
  orderNumber: string,
  payload: {
    items: Array<{ productId: string; nameSnapshot: string; quantity: number }>;
    reason: string;
    description?: string;
    guestAccessToken?: string;
    customerPhone?: string;
  },
) {
  return apiClient.post<any>(
    `/storefront/${encodeURIComponent(storeKey)}/orders/${encodeURIComponent(orderNumber)}/returns`,
    payload,
  );
}

export async function submitProductReview(
  storeKey: string,
  productId: string,
  payload: {
    rating: number;
    title?: string;
    body: string;
    authorName?: string;
    orderNumber?: string;
    customerPhone?: string;
  },
): Promise<ProductReviewItem> {
  return apiClient.post<ProductReviewItem>(
    `/storefront/${encodeURIComponent(storeKey)}/products/${encodeURIComponent(productId)}/reviews`,
    payload,
  );
}

export async function submitProductQuestion(
  storeKey: string,
  productId: string,
  payload: { question: string; authorName?: string },
): Promise<ProductQuestionItem> {
  return apiClient.post<ProductQuestionItem>(
    `/storefront/${encodeURIComponent(storeKey)}/products/${encodeURIComponent(productId)}/questions`,
    payload,
  );
}

export async function subscribeNewsletter(storeKey: string, email: string, locale: "en" | "ar") {
  return apiClient.post<{ subscribed: boolean }>(
    `/storefront/${encodeURIComponent(storeKey)}/newsletter`,
    { email, locale },
    { skipAuth: true },
  );
}

export async function subscribeBackInStock(
  storeKey: string,
  payload: { productId: string; variantId?: string; email?: string; phone?: string },
) {
  return apiClient.post<any>(
    `/storefront/${encodeURIComponent(storeKey)}/back-in-stock`,
    payload,
    { skipAuth: true },
  );
}

export function trackStorefrontEvent(
  storeKey: string,
  payload: {
    eventType:
      | "store_view"
      | "product_view"
      | "search"
      | "search_click"
      | "category_view"
      | "add_to_wishlist"
      | "add_to_cart"
      | "checkout_start"
      | "checkout_complete";
    productId?: string;
    category?: string;
    searchQuery?: string;
    resultCount?: number;
  },
) {
  if (!storeKey) return;
  void apiClient
    .post(`/storefront/${encodeURIComponent(storeKey)}/events`, payload, { skipAuth: true })
    .catch(() => null);
}

// ─── Customer Account Helpers ────────────────────────────────────────

export async function registerStorefrontCustomer(payload: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  storeId?: string;
}) {
  return apiClient.post<any>("/auth/register/customer", payload, { skipAuth: true });
}

export async function fetchCustomerOrders(storeKey: string) {
  return apiClient.get<any[]>(`/storefront/${encodeURIComponent(storeKey)}/me/orders`);
}

export async function fetchCustomerReturns(storeKey: string) {
  return apiClient.get<any[]>(`/storefront/${encodeURIComponent(storeKey)}/me/returns`);
}

export async function fetchCustomerAddresses(storeKey: string) {
  return apiClient.get<CustomerSavedAddress[]>(
    `/storefront/${encodeURIComponent(storeKey)}/me/addresses`,
  );
}

export async function createCustomerAddress(
  storeKey: string,
  payload: Omit<CustomerSavedAddress, "id">,
) {
  return apiClient.post<CustomerSavedAddress>(
    `/storefront/${encodeURIComponent(storeKey)}/me/addresses`,
    payload,
  );
}

export async function deleteCustomerAddress(storeKey: string, addressId: string) {
  return apiClient.delete<{ deleted: boolean }>(
    `/storefront/${encodeURIComponent(storeKey)}/me/addresses/${encodeURIComponent(addressId)}`,
  );
}

export async function mergeCustomerCart(
  storeKey: string,
  items: Array<{
    productId: string;
    variantId?: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPriceSnapshot?: number;
  }>,
) {
  return apiClient.post<any>(`/storefront/${encodeURIComponent(storeKey)}/me/cart/merge`, { items });
}

export async function syncCustomerWishlist(storeKey: string, productIds: string[]) {
  return apiClient.post<{ productIds: string[] }>(
    `/storefront/${encodeURIComponent(storeKey)}/me/wishlist/sync`,
    { productIds },
  );
}
