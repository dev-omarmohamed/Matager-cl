/**
 * Public Storefront Data Sanitizers
 *
 * Strictly enforces the public/private boundary so internal merchant financials,
 * owner IDs, cost prices, minimum selling prices, POS configs, and CAPI secrets
 * are NEVER exposed on public storefront endpoints.
 */

export interface PublicStoreSummary {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  customDomain?: string;
  tagline?: string;
  taglineAr?: string;
  category?: string;
  currency: string;
  logoUrl?: string;
  bannerUrl?: string;
  status: string;
}

export interface PublicProductVariant {
  id?: string;
  sku?: string;
  attributeName?: string;
  attribute?: string;
  size?: string;
  color?: string;
  colorHex?: string;
  price?: number;
  stockQty: number;
  mainImage?: string;
  imageUrl?: string;
  imageUrls?: string[];
}

export interface PublicProductPayload {
  id: string;
  storeId: string;
  slug: string;
  name: string;
  nameAr?: string | null;
  sku?: string | null;
  brand?: string | null;
  category: string;
  baseCategory?: string | null;
  subCategory?: string | null;
  description?: string | null;
  price: number;
  effectivePrice: number;
  originalPrice?: number | null;
  promoDiscountPercent?: number | null;
  currency: string;
  stockQty: number;
  inStock: boolean;
  primaryImage?: string | null;
  images: string[];
  variants: PublicProductVariant[];
  bundlesEnabled: boolean;
  bundles?: unknown;
  freeDelivery: boolean;
  hidePrice: boolean;
  askForPrice: boolean;
  taxExempt: boolean;
  unitOfMeasure?: string;
  ratingAverage?: number;
  reviewCount?: number;
  seoTitle?: string | null;
  seoDescription?: string | null;
  createdAt?: string | null;
}

export function isStorePubliclyActive(store: Record<string, any> | null | undefined): boolean {
  if (!store || store.deletedAt) return false;
  const status = String(store.status || 'ACTIVE').trim().toUpperCase();
  return status === 'ACTIVE' || status === 'TRIAL';
}

export function isProductStorefrontVisible(product: Record<string, any> | null | undefined): boolean {
  if (!product || product.deletedAt || product.isDraft === true || product.isActive === false) {
    return false;
  }
  const ch = String(product.sellingChannel || product.channel || 'BOTH')
    .trim()
    .toUpperCase();
  return ch === 'BOTH' || ch === 'STOREFRONT' || ch === 'ONLINE' || ch === 'ALL';
}

export function sanitizePublicStoreSummary(store: Record<string, any>): PublicStoreSummary {
  const sf = (store.storefrontConfig && typeof store.storefrontConfig === 'object'
    ? store.storefrontConfig
    : {}) as Record<string, any>;

  return {
    id: String(store.id),
    ...(store.legacyId ? { legacyId: String(store.legacyId) } : {}),
    name: String(store.name || 'Matager Store'),
    ...(store.subdomain ? { subdomain: String(store.subdomain) } : {}),
    ...(sf.customDomain ? { customDomain: String(sf.customDomain) } : {}),
    ...(store.tagline ? { tagline: String(store.tagline) } : {}),
    ...(store.taglineAr ? { taglineAr: String(store.taglineAr) } : {}),
    category: String(store.category || 'Retail'),
    currency: String(store.currency || 'EGP'),
    ...(store.logoUrl ? { logoUrl: String(store.logoUrl) } : {}),
    ...(store.bannerUrl ? { bannerUrl: String(store.bannerUrl) } : {}),
    status: String(store.status || 'ACTIVE').toUpperCase(),
  };
}

export function sanitizePublicStore(
  store: Record<string, any>,
  extras?: {
    products?: Record<string, any>[];
    branches?: Record<string, any>[];
    storefrontFeatures?: Record<string, boolean>;
    trackingPixels?: Record<string, any>[];
  },
) {
  const sf = (store.storefrontConfig && typeof store.storefrontConfig === 'object'
    ? store.storefrontConfig
    : {}) as Record<string, any>;
  const ff = (store.fulfillmentConfig && typeof store.fulfillmentConfig === 'object'
    ? store.fulfillmentConfig
    : {}) as Record<string, any>;

  const publicStorefrontConfig = {
    mode: sf.mode === 'gallery' ? 'gallery' : 'fastCart',
    universalCart: sf.universalCart !== false,
    theme: typeof sf.theme === 'string' ? sf.theme : 'midnight',
    brandColor: typeof sf.brandColor === 'string' ? sf.brandColor : '#0083FE',
    customDomain: typeof sf.customDomain === 'string' ? sf.customDomain : undefined,
    announcementBar: sf.announcementBar && typeof sf.announcementBar === 'object' ? sf.announcementBar : undefined,
    heroBanners: Array.isArray(sf.heroBanners) ? sf.heroBanners : undefined,
    homepageSections: Array.isArray(sf.homepageSections) ? sf.homepageSections : undefined,
    whatsappNumber: typeof sf.whatsappNumber === 'string' ? sf.whatsappNumber : undefined,
    socialLinks: sf.socialLinks && typeof sf.socialLinks === 'object' ? sf.socialLinks : undefined,
    policies: sf.policies && typeof sf.policies === 'object' ? sf.policies : undefined,
    aboutText: typeof sf.aboutText === 'string' ? sf.aboutText : undefined,
    aboutTextAr: typeof sf.aboutTextAr === 'string' ? sf.aboutTextAr : undefined,
    workingHours: typeof sf.workingHours === 'string' ? sf.workingHours : undefined,
    workingHoursAr: typeof sf.workingHoursAr === 'string' ? sf.workingHoursAr : undefined,
    allowGuestCheckout: sf.allowGuestCheckout !== false,
    allowCustomerCancellation: sf.allowCustomerCancellation !== false,
    returnWindowDays: typeof sf.returnWindowDays === 'number' ? sf.returnWindowDays : 14,
  };

  const publicFulfillmentConfig = {
    onlinePayments: {
      cod: ff.onlinePayments?.cod !== false,
      kashier: ff.onlinePayments?.kashier !== false,
      wallet: ff.onlinePayments?.wallet !== false,
      instapay: Boolean(ff.onlinePayments?.instapay),
      bankTransfer: Boolean(ff.onlinePayments?.bankTransfer),
      instapayHandle:
        typeof ff.onlinePayments?.instapayHandle === 'string'
          ? ff.onlinePayments.instapayHandle
          : undefined,
      bankTransferDetails:
        typeof ff.onlinePayments?.bankTransferDetails === 'string'
          ? ff.onlinePayments.bankTransferDetails
          : undefined,
      codFee: typeof ff.onlinePayments?.codFee === 'number' ? Math.max(0, ff.onlinePayments.codFee) : 0,
      codMaxAmount:
        typeof ff.onlinePayments?.codMaxAmount === 'number' && ff.onlinePayments.codMaxAmount > 0
          ? ff.onlinePayments.codMaxAmount
          : undefined,
    },
    freeShippingThreshold:
      typeof ff.freeShippingThreshold === 'number' && ff.freeShippingThreshold >= 0
        ? ff.freeShippingThreshold
        : 0,
    deliveryZones: Array.isArray(ff.deliveryZones)
      ? ff.deliveryZones
          .filter((z: any) => z && typeof z === 'object' && z.name)
          .map((z: any) => ({
            id: String(z.id || z.name),
            name: String(z.name),
            nameAr: z.nameAr ? String(z.nameAr) : undefined,
            governorates: Array.isArray(z.governorates) ? z.governorates.map(String) : undefined,
            fee: Math.max(0, Number(z.fee || 0)),
            eta: String(z.eta || '2-3 days'),
            codAllowed: z.codAllowed !== false,
          }))
      : [],
    pickupEnabled: Boolean(ff.pickupEnabled),
  };

  const publicBranches = Array.isArray(extras?.branches)
    ? extras!.branches
        .filter((b) => b && b.isActive !== false && !b.deletedAt)
        .map((b) => ({
          id: String(b.id),
          name: String(b.name || 'Main Branch'),
          address: b.address ? String(b.address) : undefined,
          city: b.city ? String(b.city) : undefined,
          country: b.country ? String(b.country) : undefined,
          phone: b.phone ? String(b.phone) : undefined,
        }))
    : [];

  const publicPixels = Array.isArray(extras?.trackingPixels)
    ? extras!.trackingPixels
        .filter((p) => p && p.isActive !== false && p.pixelId)
        .map((p) => ({
          platform: String(p.platform || ''),
          pixelId: String(p.pixelId),
        }))
    : [];

  return {
    ...sanitizePublicStoreSummary(store),
    taxRate: typeof store.taxRate === 'number' ? store.taxRate : undefined,
    phone: store.phone ? String(store.phone) : undefined,
    email: store.email ? String(store.email) : undefined,
    city: store.city ? String(store.city) : undefined,
    country: store.country ? String(store.country) : 'EG',
    address: store.address ? String(store.address) : undefined,
    storefrontConfig: publicStorefrontConfig,
    fulfillmentConfig: publicFulfillmentConfig,
    branches: publicBranches,
    ...(publicPixels.length > 0 ? { trackingPixels: publicPixels } : {}),
    ...(extras?.storefrontFeatures ? { storefrontFeatures: extras.storefrontFeatures } : {}),
    ...(extras?.products ? { products: extras.products.map((p) => sanitizePublicProduct(p, store.currency)) } : {}),
  };
}

export function sanitizePublicProduct(
  raw: Record<string, any>,
  defaultCurrency = 'EGP',
): PublicProductPayload {
  const basePrice = Math.max(0, Number(raw.price || 0));
  const promoPct =
    typeof raw.promoDiscountPercent === 'number' && raw.promoDiscountPercent > 0
      ? Math.min(99, raw.promoDiscountPercent)
      : 0;
  const effectivePrice = promoPct > 0 ? Math.round(basePrice * (1 - promoPct / 100)) : basePrice;
  const originalPrice =
    promoPct > 0
      ? basePrice
      : raw.originalPrice && Number(raw.originalPrice) > effectivePrice
        ? Number(raw.originalPrice)
        : null;

  const variants: PublicProductVariant[] = Array.isArray(raw.variants)
    ? raw.variants
        .filter((v: any) => v && typeof v === 'object')
        .map((v: any, idx: number) => ({
          id: v.id ? String(v.id) : `var_${idx}`,
          ...(v.sku ? { sku: String(v.sku) } : {}),
          ...(v.attributeName ? { attributeName: String(v.attributeName) } : {}),
          ...(v.attribute ? { attribute: String(v.attribute) } : {}),
          ...(v.size ? { size: String(v.size) } : {}),
          ...(v.color ? { color: String(v.color) } : {}),
          ...(v.colorHex ? { colorHex: String(v.colorHex) } : {}),
          ...(v.price !== undefined && v.price !== null && v.price !== ''
            ? { price: Math.max(0, Number(v.price)) }
            : {}),
          stockQty: Math.max(0, Number(v.stockQty ?? v.stock ?? 0)),
          ...(v.mainImage ? { mainImage: String(v.mainImage) } : {}),
          ...(v.imageUrl ? { imageUrl: String(v.imageUrl) } : {}),
          ...(Array.isArray(v.imageUrls)
            ? { imageUrls: v.imageUrls.filter((u: unknown) => typeof u === 'string') }
            : {}),
        }))
    : [];

  const computedStock =
    raw.stockQty !== undefined && raw.stockQty !== null
      ? Math.max(0, Number(raw.stockQty))
      : raw.stock !== undefined && raw.stock !== null
        ? Math.max(0, Number(raw.stock))
        : variants.reduce((s, v) => s + v.stockQty, 0);

  const images = Array.isArray(raw.images)
    ? raw.images.filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];
  const primaryImage =
    (typeof raw.primaryImage === 'string' && raw.primaryImage.trim()) || images[0] || null;

  return {
    id: String(raw.id),
    storeId: String(raw.storeId || ''),
    slug: String(raw.slug || raw.id),
    name: String(raw.name || raw.title || 'Product'),
    nameAr: raw.nameAr ? String(raw.nameAr) : null,
    sku: raw.sku ? String(raw.sku) : null,
    brand: raw.brand ? String(raw.brand) : null,
    category: String(raw.category || raw.subCategory || raw.baseCategory || 'General'),
    baseCategory: raw.baseCategory ? String(raw.baseCategory) : null,
    subCategory: raw.subCategory ? String(raw.subCategory) : null,
    description: raw.description ? String(raw.description) : null,
    price: basePrice,
    effectivePrice,
    originalPrice,
    promoDiscountPercent: promoPct > 0 ? promoPct : null,
    currency: String(raw.currency || defaultCurrency || 'EGP'),
    stockQty: computedStock,
    inStock: computedStock > 0,
    primaryImage,
    images: Array.from(new Set([primaryImage, ...images].filter((x): x is string => Boolean(x)))),
    variants,
    bundlesEnabled: Boolean(raw.bundlesEnabled),
    ...(raw.bundlesEnabled && raw.bundles ? { bundles: raw.bundles } : {}),
    freeDelivery: Boolean(raw.freeDelivery),
    hidePrice: Boolean(raw.hidePrice),
    askForPrice: Boolean(raw.askForPrice),
    taxExempt: Boolean(raw.taxExempt),
    unitOfMeasure: raw.unitOfMeasure ? String(raw.unitOfMeasure) : 'piece',
    ...(typeof raw.ratingAverage === 'number' && raw.reviewCount > 0
      ? { ratingAverage: Number(raw.ratingAverage.toFixed(1)), reviewCount: Number(raw.reviewCount) }
      : {}),
    seoTitle: raw.seoTitle ? String(raw.seoTitle) : null,
    seoDescription: raw.seoDescription ? String(raw.seoDescription) : null,
    createdAt: raw.createdAt ? String(raw.createdAt) : null,
  };
}
