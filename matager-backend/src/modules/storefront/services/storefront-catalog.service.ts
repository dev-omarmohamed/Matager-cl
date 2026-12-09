import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { buildPaginationMeta } from '../../../common/dto/pagination.dto';
import { DiscountsService } from '../../discounts/discounts.service';
import { StorefrontResolverService } from './storefront-resolver.service';
import { normalizeSearchText, scoreProductMatch } from '../utils/arabic-search.util';
import {
  isProductStorefrontVisible,
  PublicProductPayload,
  sanitizePublicProduct,
} from '../utils/storefront-sanitizer.util';
import { calculateStorefrontShippingAndPayments } from '../utils/shipping-calculator.util';
import { StorefrontCatalogQueryDto, StorefrontCheckoutQuoteDto } from '../dto/storefront.dto';

@Injectable()
export class StorefrontCatalogService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly resolver: StorefrontResolverService,
    private readonly discounts: DiscountsService,
  ) {}

  private async loadVisibleStoreProducts(storeId: string, currency: string): Promise<PublicProductPayload[]> {
    const raw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 1000,
    });
    return raw
      .filter((p) => isProductStorefrontVisible(p))
      .map((p) => sanitizePublicProduct(p, currency));
  }

  async listProducts(storeKey: string, query: StorefrontCatalogQueryDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const allProducts = await this.loadVisibleStoreProducts(store.id, store.currency || 'EGP');

    const availableCategories = Array.from(new Set(allProducts.map((p) => p.category).filter(Boolean))).sort();
    const availableBrands = Array.from(
      new Set(allProducts.map((p) => p.brand).filter((b): b is string => Boolean(b))),
    ).sort();
    const availableColors = Array.from(
      new Set(
        allProducts.flatMap((p) =>
          p.variants.map((v) => v.color).filter((c): c is string => Boolean(c)),
        ),
      ),
    ).sort();
    const availableSizes = Array.from(
      new Set(
        allProducts.flatMap((p) =>
          p.variants.map((v) => v.size || v.attribute).filter((s): s is string => Boolean(s)),
        ),
      ),
    ).sort();
    const priceBounds = allProducts.reduce(
      (acc, p) => ({
        min: Math.min(acc.min, p.effectivePrice),
        max: Math.max(acc.max, p.effectivePrice),
      }),
      { min: allProducts.length > 0 ? allProducts[0].effectivePrice : 0, max: 0 },
    );

    let filtered = [...allProducts];
    const searchScores = new Map<string, number>();

    if (query.q?.trim()) {
      filtered = filtered.filter((p) => {
        const s = scoreProductMatch(p, query.q!);
        if (s > 0) {
          searchScores.set(p.id, s);
          return true;
        }
        return false;
      });
    }

    if (query.category && query.category !== 'All') {
      const targetCat = normalizeSearchText(query.category);
      filtered = filtered.filter(
        (p) =>
          normalizeSearchText(p.category) === targetCat ||
          normalizeSearchText(p.subCategory) === targetCat ||
          normalizeSearchText(p.baseCategory) === targetCat,
      );
    }

    if (query.brand) {
      const targetBrand = normalizeSearchText(query.brand);
      filtered = filtered.filter((p) => normalizeSearchText(p.brand) === targetBrand);
    }

    if (typeof query.minPrice === 'number') {
      filtered = filtered.filter((p) => p.effectivePrice >= query.minPrice!);
    }

    if (typeof query.maxPrice === 'number') {
      filtered = filtered.filter((p) => p.effectivePrice <= query.maxPrice!);
    }

    if (query.inStock === 'true' || query.inStock === '1') {
      filtered = filtered.filter((p) => p.inStock);
    }

    if (query.onSale === 'true' || query.onSale === '1') {
      filtered = filtered.filter(
        (p) =>
          (p.promoDiscountPercent && p.promoDiscountPercent > 0) ||
          (p.originalPrice && p.originalPrice > p.effectivePrice),
      );
    }

    if (query.color) {
      const targetColor = normalizeSearchText(query.color);
      filtered = filtered.filter((p) =>
        p.variants.some((v) => normalizeSearchText(v.color) === targetColor),
      );
    }

    if (query.size) {
      const targetSize = normalizeSearchText(query.size);
      filtered = filtered.filter((p) =>
        p.variants.some(
          (v) =>
            normalizeSearchText(v.size) === targetSize ||
            normalizeSearchText(v.attribute) === targetSize,
        ),
      );
    }

    const sortBy = query.sortBy || (query.q?.trim() ? undefined : 'featured');
    if (sortBy === 'price_asc') {
      filtered.sort((a, b) => a.effectivePrice - b.effectivePrice);
    } else if (sortBy === 'price_desc') {
      filtered.sort((a, b) => b.effectivePrice - a.effectivePrice);
    } else if (sortBy === 'discount') {
      filtered.sort((a, b) => (b.promoDiscountPercent || 0) - (a.promoDiscountPercent || 0));
    } else if (sortBy === 'highest_rated') {
      filtered.sort((a, b) => (b.ratingAverage || 0) - (a.ratingAverage || 0));
    } else if (sortBy === 'newest') {
      filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    } else if (query.q?.trim()) {
      filtered.sort((a, b) => (searchScores.get(b.id) || 0) - (searchScores.get(a.id) || 0));
    }

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(60, Math.max(1, Number(query.limit || 24)));
    const total = filtered.length;
    const start = (page - 1) * limit;

    return {
      items: filtered.slice(start, start + limit),
      meta: buildPaginationMeta(page, limit, total),
      facets: {
        categories: availableCategories,
        brands: availableBrands,
        colors: availableColors,
        sizes: availableSizes,
        priceBounds,
      },
    };
  }

  async getProductDetail(storeKey: string, productIdOrSlug: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const products = await this.loadVisibleStoreProducts(store.id, store.currency || 'EGP');
    const needle = productIdOrSlug.trim().toLowerCase();

    const product = products.find(
      (p) => p.id.toLowerCase() === needle || p.slug.toLowerCase() === needle,
    );
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const [reviewsRaw, questionsRaw] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'productId', op: '==', value: product.id },
        ],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'productId', op: '==', value: product.id },
        ],
        limit: 30,
      }),
    ]);

    const approvedReviews = reviewsRaw
      .filter((r) => String(r.status || 'APPROVED').toUpperCase() === 'APPROVED')
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const ratingAverage =
      approvedReviews.length > 0
        ? Number(
            (
              approvedReviews.reduce((s, r) => s + Number(r.rating || 0), 0) /
              approvedReviews.length
            ).toFixed(1),
          )
        : undefined;

    const publicQuestions = questionsRaw
      .filter((q) => q.isPublic !== false)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const relatedProducts = products
      .filter(
        (p) =>
          p.id !== product.id &&
          p.inStock &&
          (p.category === product.category || (product.brand && p.brand === product.brand)),
      )
      .slice(0, 8);

    return {
      product: {
        ...product,
        ...(ratingAverage !== undefined
          ? { ratingAverage, reviewCount: approvedReviews.length }
          : {}),
      },
      reviews: approvedReviews,
      questions: publicQuestions,
      relatedProducts,
    };
  }

  async listCategories(storeKey: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const products = await this.loadVisibleStoreProducts(store.id, store.currency || 'EGP');

    const map = new Map<
      string,
      { name: string; slug: string; productCount: number; inStockCount: number; image?: string | null }
    >();
    for (const p of products) {
      const cat = p.category || 'General';
      const prev = map.get(cat) || {
        name: cat,
        slug: cat
          .toLowerCase()
          .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
          .replace(/^-|-$/g, ''),
        productCount: 0,
        inStockCount: 0,
        image: p.primaryImage || null,
      };
      prev.productCount += 1;
      if (p.inStock) prev.inStockCount += 1;
      if (!prev.image && p.primaryImage) prev.image = p.primaryImage;
      map.set(cat, prev);
    }

    return Array.from(map.values()).sort((a, b) => b.productCount - a.productCount);
  }

  async searchSuggest(storeKey: string, q: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey, {
      requiredFeature: 'storefront.search',
    });
    const products = await this.loadVisibleStoreProducts(store.id, store.currency || 'EGP');
    const clean = (q || '').trim();

    if (!clean) {
      const categories = await this.listCategories(storeKey);
      return {
        query: '',
        products: products.filter((p) => p.inStock).slice(0, 5),
        categories: categories.slice(0, 6),
      };
    }

    const matchedProducts = products
      .map((p) => ({ product: p, score: scoreProductMatch(p, clean) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.product);

    const normQ = normalizeSearchText(clean);
    const uniqueCats = Array.from(new Set(products.map((p) => p.category)))
      .filter((c) => normalizeSearchText(c).includes(normQ))
      .slice(0, 5)
      .map((name) => ({ name }));

    return {
      query: clean,
      products: matchedProducts,
      categories: uniqueCats,
    };
  }

  async calculateCheckoutQuote(storeKey: string, dto: StorefrontCheckoutQuoteDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey, {
      requiredFeature: 'storefront.cart_checkout',
    });

    const currency = String(store.currency || 'EGP');
    let subtotal = 0;
    let allItemsFreeDelivery = dto.items.length > 0;
    const warnings: Array<{ productId: string; type: 'PRICE_CHANGED' | 'STOCK_ADJUSTED' | 'UNAVAILABLE'; message: string }> = [];
    const pricedItems: Array<{
      productId: string;
      variantId: string | null;
      title: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
      availableStock: number;
    }> = [];

    for (const item of dto.items) {
      const raw = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, item.productId);
      if (!raw || raw.storeId !== store.id || !isProductStorefrontVisible(raw)) {
        warnings.push({
          productId: item.productId,
          type: 'UNAVAILABLE',
          message: `Product "${item.productId}" is no longer available`,
        });
        continue;
      }

      if (!raw.freeDelivery) allItemsFreeDelivery = false;
      let matchedVariant: any = null;
      if (Array.isArray(raw.variants) && (item.variantId || item.size || item.color)) {
        matchedVariant = raw.variants.find((v: any) => {
          if (!v || typeof v !== 'object') return false;
          if (item.variantId && String(v.id || '') === String(item.variantId)) return true;
          const sizeMatch =
            !item.size ||
            String(v.size || v.attribute || '').trim().toLowerCase() === item.size.trim().toLowerCase();
          const colorMatch =
            !item.color ||
            String(v.color || '').trim().toLowerCase() === item.color.trim().toLowerCase();
          return (item.size || item.color) && sizeMatch && colorMatch;
        });
      }

      const availableStock = Math.max(
        0,
        matchedVariant && matchedVariant.stockQty !== undefined
          ? Math.min(Number(raw.stockQty ?? 0), Number(matchedVariant.stockQty))
          : Number(raw.stockQty ?? 0),
      );
      if (availableStock < item.quantity) {
        warnings.push({
          productId: item.productId,
          type: 'STOCK_ADJUSTED',
          message: `Only ${availableStock} unit(s) of "${raw.name}" available`,
        });
      }

      const basePrice =
        matchedVariant && matchedVariant.price !== undefined && matchedVariant.price !== null && matchedVariant.price !== ''
          ? Number(matchedVariant.price)
          : Number(raw.price || 0);
      const promoPct = Number(raw.promoDiscountPercent || 0);
      const unitPrice = promoPct > 0 ? Math.round(basePrice * (1 - promoPct / 100)) : basePrice;

      if (typeof item.clientUnitPrice === 'number' && Math.abs(item.clientUnitPrice - unitPrice) > 0.01) {
        warnings.push({
          productId: item.productId,
          type: 'PRICE_CHANGED',
          message: `Price for "${raw.name}" updated to ${unitPrice} ${currency}`,
        });
      }

      const effectiveQty = Math.min(item.quantity, Math.max(1, availableStock));
      const lineTotal = unitPrice * effectiveQty;
      subtotal += lineTotal;

      pricedItems.push({
        productId: raw.id,
        variantId: matchedVariant?.id || item.variantId || null,
        title: String(raw.name || 'Product'),
        quantity: item.quantity,
        unitPrice,
        lineTotal,
        availableStock,
      });
    }

    if (pricedItems.length === 0) {
      throw new BadRequestException('No available items in cart');
    }

    let discountAmount = 0;
    let promoIsFreeShipping = false;
    let promoApplied: { code: string; discountType: string; discountAmount: number } | null = null;
    let promoError: string | null = null;

    if (dto.promoCode?.trim()) {
      try {
        const promoRes = await this.discounts.validateCode(store.id, dto.promoCode, subtotal);
        discountAmount = promoRes.discountAmount;
        promoIsFreeShipping = promoRes.discountType === 'FREE_SHIPPING';
        promoApplied = {
          code: promoRes.code,
          discountType: promoRes.discountType,
          discountAmount: promoRes.discountAmount,
        };
      } catch (err: any) {
        promoError = err?.message || 'Invalid promo code';
      }
    }

    const taxableBase = Math.max(0, subtotal - discountAmount);
    const shipping = calculateStorefrontShippingAndPayments({
      store,
      subtotalAfterDiscount: taxableBase,
      allItemsFreeDelivery,
      promoIsFreeShipping,
      deliveryMethod: dto.deliveryMethod,
      deliveryZoneId: dto.deliveryZoneId,
      governorate: dto.governorate,
      shippingAddress: dto.shippingAddress,
      paymentMethod: dto.paymentMethod,
    });

    const resolveVatRate = (): number => {
      if (typeof store.taxRate === 'number' && Number.isFinite(store.taxRate) && store.taxRate >= 0) {
        return store.taxRate > 1 ? Math.min(store.taxRate, 100) / 100 : store.taxRate;
      }
      const cur = currency.toUpperCase();
      if (cur === 'SAR') return 0.15;
      if (cur === 'AED' || cur === 'OMR' || cur === 'BHD') return 0.05;
      if (cur === 'KWD' || cur === 'QAR') return 0;
      return 0.14;
    };

    const vatRate = resolveVatRate();
    const taxAmount = Math.round(taxableBase * vatRate);
    const totalAmount = taxableBase + taxAmount + shipping.shippingFee + shipping.codFee;

    return {
      currency,
      items: pricedItems,
      subtotal,
      discountAmount,
      promoApplied,
      promoError,
      vatRate,
      taxAmount,
      shippingFee: shipping.shippingFee,
      codFee: shipping.codFee,
      totalAmount,
      shipping,
      warnings,
    };
  }
}
