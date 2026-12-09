"use client";

import { ref as rtdbRef, get as rtdbGet } from "firebase/database";
import { rtdb } from "@/lib/firebase";
import { apiClient } from "@/lib/api-client";
import { createLiveOrder } from "@/lib/storeowner-service";
import { getAllRegisteredStores, getStoreProfile } from "@/lib/store-registry";
import type {
  StorefrontDirectoryItem,
  StorefrontProduct,
  StorefrontStore,
} from "./types";

export const STOREFRONT_PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#0b1120"/><g fill="none" stroke="#334155" stroke-width="8"><rect x="190" y="190" width="220" height="220" rx="28"/><path d="M230 350l52-58 40 42 36-42 46 58"/><circle cx="262" cy="256" r="16"/></g></svg>`
  );

export function getStorefrontVatRate(currency = "EGP"): number {
  const cur = String(currency || "EGP").toUpperCase();
  if (cur === "SAR") return 0.15;
  if (cur === "AED" || cur === "OMR" || cur === "BHD") return 0.05;
  if (cur === "KWD" || cur === "QAR") return 0;
  return 0.14;
}

function normalizeProduct(
  raw: any,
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
    ? raw.images.filter((u: unknown) => typeof u === "string" && u.trim().length > 0)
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
    promoPct > 0 ? Math.round(basePrice * (1 - promoPct / 100)) : basePrice;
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
        .map((v: any) => (typeof v?.attribute === "string" ? v.attribute.trim() : ""))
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
    title: String(raw.name || raw.title || "Product"),
    sku: raw.sku ? String(raw.sku) : undefined,
    brand: raw.brand ? String(raw.brand) : undefined,
    category: String(raw.category || raw.subCategory || raw.baseCategory || "General"),
    description: String(raw.description || raw.notes || ""),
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
    createdAt: String(raw.createdAt || raw.created_at || ""),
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

/**
 * Fetches the public directory of active stores from NestJS backend (`GET /stores/public`),
 * with graceful fallback to static demo registry only if backend returns nothing.
 */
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

/**
 * Loads a storefront profile and its live visible catalog from the NestJS backend
 * (`GET /stores/public/:storeKey`) merged with any legacy RTDB store products.
 */
export async function fetchLiveStorefront(storeKey: string): Promise<StorefrontStore> {
  const cleanKey = String(storeKey || "").trim();
  const byId = new Map<string, StorefrontProduct>();
  const bySku = new Set<string>();

  let storeMeta: Partial<StorefrontStore> | null = null;
  let isLiveBackend = false;

  // 1. Primary: Backend API (`GET /stores/public/:storeKey`)
  if (cleanKey) {
    try {
      const data = await apiClient.get<any>(
        `/stores/public/${encodeURIComponent(cleanKey)}`,
        { skipAuth: true },
      );
      if (data && data.id) {
        isLiveBackend = true;
        const currency = String(data.currency || "EGP");
        const storeName = String(data.name || "Matager Store");
        storeMeta = {
          id: String(data.id),
          legacyId: data.legacyId ? String(data.legacyId) : undefined,
          name: storeName,
          subdomain: data.subdomain ? String(data.subdomain) : undefined,
          tagline: data.tagline ? String(data.tagline) : undefined,
          taglineAr: data.taglineAr ? String(data.taglineAr) : undefined,
          category: data.category ? String(data.category) : "General",
          currency,
          phone: data.phone ? String(data.phone) : undefined,
          email: data.email ? String(data.email) : undefined,
          logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
          bannerUrl: data.bannerUrl ? String(data.bannerUrl) : undefined,
          status: String(data.status || "ACTIVE"),
          storefrontFeatures:
            data.storefrontFeatures && typeof data.storefrontFeatures === "object"
              ? data.storefrontFeatures
              : undefined,
        };

        const rawList = Array.isArray(data.products) ? data.products : [];
        for (const raw of rawList) {
          const parsed = normalizeProduct(raw, String(data.id), storeName, currency);
          if (parsed) {
            byId.set(parsed.id, parsed);
            if (parsed.sku) bySku.add(parsed.sku.toLowerCase());
          }
        }
      }
    } catch {
      // Fall through to legacy RTDB lookup
    }
  }

  // 2. Merge legacy RTDB store data (supports merchants whose products live under stores/<uid>)
  const rtdbLookupKey = storeMeta?.legacyId || cleanKey;
  const rtdbStore = rtdbLookupKey ? await fetchRtdbStoreFallback(rtdbLookupKey) : null;
  if (rtdbStore) {
    const cfg = rtdbStore.storeConfig || {};
    const currency = storeMeta?.currency || String(cfg.currency || "EGP");
    const storeName = storeMeta?.name || String(cfg.store_name || "Matager Store");
    const resolvedId = storeMeta?.id || String(cfg.store_id || cleanKey);

    if (!storeMeta) {
      storeMeta = {
        id: resolvedId,
        name: storeName,
        subdomain: cfg.subdomain ? String(cfg.subdomain) : undefined,
        category: cfg.category ? String(cfg.category) : "General",
        currency,
        phone: cfg.phone ? String(cfg.phone) : undefined,
        email: cfg.email ? String(cfg.email) : undefined,
        status: String(cfg.status || "Active"),
      };
    }

    const ignored = new Set(["_initialized", "total", "max-products", "category", "categories"]);
    for (const [key, raw] of Object.entries(rtdbStore.products)) {
      if (ignored.has(key)) continue;
      const parsed = normalizeProduct(raw, resolvedId, storeName, currency, key);
      if (!parsed) continue;
      if (byId.has(parsed.id) || (parsed.sku && bySku.has(parsed.sku.toLowerCase()))) continue;
      byId.set(parsed.id, parsed);
      if (parsed.sku) bySku.add(parsed.sku.toLowerCase());
    }
  }

  // 3. Final fallback to static demo profile ONLY if neither backend nor RTDB matched
  if (!storeMeta) {
    const fallback = getStoreProfile(cleanKey || "peacock_store");
    const fallbackProducts: StorefrontProduct[] = (fallback.products || []).map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category || "General",
      storeId: fallback.id,
      storeName: fallback.name,
      price: Number(p.price || 0),
      stock: Number(p.stock ?? 10),
      image: p.image || STOREFRONT_PLACEHOLDER_IMAGE,
      gallery: p.gallery && p.gallery.length > 0 ? p.gallery : [p.image || STOREFRONT_PLACEHOLDER_IMAGE],
      currency: p.currency || fallback.currency || "EGP",
      badge: p.badge,
      sizes: p.sizes,
      colors: p.colors,
    }));
    return {
      id: fallback.id,
      name: fallback.name,
      subdomain: fallback.subdomain,
      tagline: fallback.tagline,
      taglineAr: fallback.taglineAr,
      category: (fallback as any).category || "Retail",
      currency: fallback.currency || "EGP",
      products: fallbackProducts,
      isLiveBackend: false,
    };
  }

  return {
    id: storeMeta.id || cleanKey,
    legacyId: storeMeta.legacyId,
    name: storeMeta.name || "Matager Store",
    subdomain: storeMeta.subdomain,
    tagline: storeMeta.tagline,
    taglineAr: storeMeta.taglineAr,
    category: storeMeta.category || "General",
    currency: storeMeta.currency || "EGP",
    phone: storeMeta.phone,
    email: storeMeta.email,
    logoUrl: storeMeta.logoUrl,
    bannerUrl: storeMeta.bannerUrl,
    status: storeMeta.status || "ACTIVE",
    products: Array.from(byId.values()),
    isLiveBackend,
  };
}

export async function validateStorefrontPromo(
  storeKey: string,
  code: string,
  subtotal: number,
): Promise<{ valid: boolean; discountAmount: number; code: string; message?: string }> {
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
      code: String(res?.code || cleanCode),
      message: `${cleanCode} applied`,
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

export async function submitStorefrontOrder(params: {
  storeKey: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  paymentMethod: string;
  promoCode?: string;
  locale: "en" | "ar";
  items: Array<{
    productId: string;
    title: string;
    quantity: number;
    unitPrice: number;
    size?: string;
    color?: string;
  }>;
  fallbackTotal: number;
  currency: string;
}): Promise<{
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  checkoutUrl?: string;
}> {
  let orderId = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;
  let orderNumber = orderId;
  let totalAmount = params.fallbackTotal;

  try {
    const created = await apiClient.post<any>(
      `/stores/${encodeURIComponent(params.storeKey)}/orders/storefront`,
      {
        customerName: params.customerName.trim(),
        customerPhone: params.customerPhone.trim(),
        ...(params.customerEmail?.trim() ? { customerEmail: params.customerEmail.trim() } : {}),
        shippingAddress: params.shippingAddress.trim(),
        paymentMethod: params.paymentMethod,
        ...(params.promoCode ? { promoCode: params.promoCode } : {}),
        items: params.items,
      },
      { skipAuth: true },
    );

    if (created?.id) orderId = String(created.id);
    if (created?.orderNumber) orderNumber = String(created.orderNumber);
    if (created?.totalAmount !== undefined) totalAmount = Number(created.totalAmount);

    const isOnlinePayment =
      params.paymentMethod.toLowerCase().includes("card") ||
      params.paymentMethod.toLowerCase().includes("wallet");

    if (created?.id && isOnlinePayment && typeof window !== "undefined") {
      const payRes = await apiClient
        .post<{ checkoutUrl?: string }>(
          "/payments/initiate",
          {
            orderId: created.id,
            provider: "KASHIER",
            display: params.locale,
            redirectUrl: `${window.location.origin}/storefront?storeId=${encodeURIComponent(params.storeKey)}&track=${encodeURIComponent(orderNumber)}`,
          },
          {
            skipAuth: true,
            headers: { "Idempotency-Key": `pay_${created.id}` },
          },
        )
        .catch(() => null);

      if (payRes?.checkoutUrl) {
        return { orderId, orderNumber, totalAmount, checkoutUrl: payRes.checkoutUrl };
      }
    }
  } catch {
    const cleanUid = params.storeKey.replace(/^store_/, "").trim();
    if (cleanUid) {
      try {
        await createLiveOrder(cleanUid, {
          id: orderNumber,
          customer: params.customerName.trim(),
          phone: params.customerPhone.trim(),
          email: params.customerEmail?.trim() || "",
          address: params.shippingAddress.trim(),
          amount: params.fallbackTotal,
          total: `${params.currency} ${params.fallbackTotal.toLocaleString()}`,
          status: "Pending",
          created_at: new Date().toISOString(),
          items: params.items.map((it) => ({
            name: it.title,
            qty: it.quantity,
            price: it.unitPrice,
          })),
        });
      } catch {
        // Ignore fallback failure
      }
    }
  }

  return { orderId, orderNumber, totalAmount };
}
