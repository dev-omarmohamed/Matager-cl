"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Heart,
  ShoppingBag,
  Eye,
  Sparkles,
  Package,
  SlidersHorizontal,
  Truck,
  CheckCircle2,
  Star,
  Store,
  Tag,
  X,
} from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import type { StorefrontProduct, StorefrontSortOption, StorefrontStore } from "./types";

interface StorefrontCatalogProps {
  store: StorefrontStore;
  storeSlug: string;
  loading: boolean;
  isDark: boolean;
  isAr: boolean;
  categories: string[];
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedBrand: string;
  onSelectBrand: (brand: string) => void;
  minPrice: string;
  maxPrice: string;
  onMinPriceChange: (v: string) => void;
  onMaxPriceChange: (v: string) => void;
  sortBy: StorefrontSortOption;
  onSortChange: (sort: StorefrontSortOption) => void;
  inStockOnly: boolean;
  onToggleInStockOnly: () => void;
  onSaleOnly: boolean;
  onToggleOnSaleOnly: () => void;
  showFavoritesOnly: boolean;
  onResetFilters: () => void;
  products: StorefrontProduct[];
  recentlyViewed?: StorefrontProduct[];
  favorites: string[];
  onToggleFavorite: (productId: string) => void;
  onOpenProduct: (product: StorefrontProduct) => void;
  onAddToCart: (product: StorefrontProduct) => void;
  showHeroBanner?: boolean;
  showFavorites?: boolean;
  showCart?: boolean;
}

const PAGE_SIZE = 16;

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--store-accent,var(--color-primary-light))_55%,transparent)]";

export function StorefrontCatalog({
  store,
  storeSlug,
  loading,
  isAr,
  categories,
  activeCategory,
  onSelectCategory,
  selectedBrand,
  onSelectBrand,
  minPrice,
  maxPrice,
  onMinPriceChange,
  onMaxPriceChange,
  sortBy,
  onSortChange,
  inStockOnly,
  onToggleInStockOnly,
  onSaleOnly,
  onToggleOnSaleOnly,
  showFavoritesOnly,
  onResetFilters,
  products,
  recentlyViewed = [],
  favorites,
  onToggleFavorite,
  onOpenProduct,
  onAddToCart,
  showHeroBanner = true,
  showFavorites = true,
  showCart = true,
}: StorefrontCatalogProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const [page, setPage] = useState(1);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const locale = isAr ? "ar" : "en";
  const accent = store.storefrontConfig?.brandColor || "var(--color-primary)";

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const p of store.products) {
      if (p.brand) set.add(p.brand);
    }
    return Array.from(set).sort();
  }, [store.products]);

  const discountedHighlights = useMemo(
    () =>
      store.products
        .filter((p) => p.stock > 0 && ((p.discountPercent || 0) > 0 || (p.originalPrice || 0) > p.price))
        .slice(0, 4),
    [store.products],
  );

  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = products.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasActiveFilters =
    activeCategory !== "All" ||
    Boolean(selectedBrand) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly ||
    onSaleOnly ||
    showFavoritesOnly;

  const tagline = isAr
    ? store.taglineAr || store.tagline || "تسوّق أحدث المنتجات المختارة مع توصيل سريع ودفع آمن."
    : store.tagline || "Discover curated products with fast delivery and secure checkout.";

  const freeShippingThreshold = store.fulfillmentConfig?.freeShippingThreshold || 0;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      {/* Editorial Store Hero Banner */}
      {showHeroBanner && (
        <section className="relative overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-10 shadow-[var(--shadow-glass-card)]">
          {/* Subtle architectural dot/grid scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 dot-grid opacity-60"
          />

          {store.bannerUrl && (
            <div className="absolute inset-0 pointer-events-none">
              <img
                src={store.bannerUrl}
                alt={store.name}
                className="w-full h-full object-cover opacity-20"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-surface)] via-[color-mix(in_srgb,var(--color-surface)_85%,transparent)] to-transparent rtl:bg-gradient-to-l" />
            </div>
          )}

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border border-[var(--color-status-green-border)]">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {dict.hero.verifiedMerchant}
                </span>
                {store.category && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]">
                    {store.category}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full font-mono text-[11px] font-medium tabular-nums border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
                  {store.products.length} {dict.hero.productsCount} · {store.currency}
                </span>
              </div>

              <h1 className="font-heading text-2xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.1] text-[var(--color-text-primary)]">
                {store.name}
              </h1>
              <p className="text-sm sm:text-base max-w-xl text-[var(--color-text-secondary)] leading-relaxed">
                {tagline}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href="#catalog-grid"
                  style={{ backgroundColor: accent }}
                  className={`px-5 py-2.5 rounded-[var(--radius-buttons)] text-white text-xs font-semibold hover:brightness-110 transition-[filter] ${focusRing}`}
                >
                  {dict.hero.shopNow}
                </a>
                {discountedHighlights.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!onSaleOnly) onToggleOnSaleOnly();
                      document.getElementById("catalog-grid")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`px-4 py-2.5 rounded-[var(--radius-buttons)] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1.5 transition-colors ${focusRing}`}
                  >
                    <Tag className="w-3.5 h-3.5 text-[var(--color-status-red)]" aria-hidden="true" />
                    <span>{dict.hero.viewOffers}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Merchant Fulfillment Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]">
                <Truck className="w-4 h-4 text-[var(--store-accent,var(--color-primary-light))] shrink-0" aria-hidden="true" />
                <span>
                  {freeShippingThreshold > 0
                    ? isAr
                      ? `شحن مجاني فوق ${formatStorefrontPrice(freeShippingThreshold, store.currency, "ar")}`
                      : `Free shipping over ${formatStorefrontPrice(freeShippingThreshold, store.currency, "en")}`
                    : dict.hero.fastDelivery}
                </span>
              </div>
              <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]">
                <Sparkles className="w-4 h-4 text-[var(--color-status-green)] shrink-0" aria-hidden="true" />
                <span>{dict.hero.secureCheckout}</span>
              </div>
              {store.fulfillmentConfig?.pickupEnabled && (
                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]">
                  <Store className="w-4 h-4 text-[var(--color-status-amber)] shrink-0" aria-hidden="true" />
                  <span>{dict.hero.storePickup}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Special Offers Highlight Row */}
      {!hasActiveFilters && discountedHighlights.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2.5">
            <h2 className="font-heading text-base sm:text-lg font-semibold flex items-center gap-2 text-[var(--color-text-primary)]">
              <Tag className="w-4 h-4 text-[var(--color-status-red)]" aria-hidden="true" />
              <span>{dict.sections.specialOffers}</span>
            </h2>
            <button
              type="button"
              onClick={onToggleOnSaleOnly}
              className="text-xs font-semibold text-[var(--store-accent,var(--color-primary-light))] hover:underline"
            >
              {dict.hero.viewOffers}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {discountedHighlights.map((prod) => (
              <button
                key={`offer_${prod.id}`}
                type="button"
                onClick={() => onOpenProduct(prod)}
                className={`text-start rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex items-center gap-3 transition-colors hover:border-[var(--color-status-red-border)] hover:bg-[var(--color-surface-elevated)] ${focusRing}`}
              >
                <img
                  src={prod.image}
                  alt={prod.title}
                  loading="lazy"
                  className="w-16 h-16 rounded-[var(--radius-md)] object-cover shrink-0 bg-[var(--color-surface-elevated)]"
                />
                <div className="min-w-0 flex-1">
                  {prod.discountPercent && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[var(--color-status-red-solid)] text-white text-[9px] font-mono font-bold mb-1">
                      -{prod.discountPercent}%
                    </span>
                  )}
                  <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                    {isAr && prod.nameAr ? prod.nameAr : prod.title}
                  </p>
                  <p className="numeric text-xs font-semibold text-[var(--store-accent,var(--color-primary-light))] mt-0.5">
                    {formatStorefrontPrice(prod.price, prod.currency, locale)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Sort Toolbar */}
      <section id="catalog-grid" className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Categories */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat);
                    setPage(1);
                  }}
                  style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                  className={`shrink-0 px-3.5 py-2 rounded-[var(--radius-md)] text-xs font-semibold border transition-colors ${focusRing} ${
                    active
                      ? "text-white shadow-[var(--shadow-xs)]"
                      : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  {cat === "All" ? dict.filters.all : cat}
                </button>
              );
            })}
          </div>

          {/* Filter Toggles & Sort */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onToggleInStockOnly();
                setPage(1);
              }}
              aria-pressed={inStockOnly}
              className={`h-9 px-3 rounded-[var(--radius-md)] text-xs font-semibold border transition-colors ${focusRing} ${
                inStockOnly
                  ? "bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)] text-[var(--color-status-green)]"
                  : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {dict.filters.inStockOnly}
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleOnSaleOnly();
                setPage(1);
              }}
              aria-pressed={onSaleOnly}
              className={`h-9 px-3 rounded-[var(--radius-md)] text-xs font-semibold border transition-colors ${focusRing} ${
                onSaleOnly
                  ? "bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
                  : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {dict.filters.onSaleOnly}
            </button>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              aria-expanded={showAdvancedFilters}
              className={`h-9 px-3 rounded-[var(--radius-md)] text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${focusRing} ${
                showAdvancedFilters
                  ? "border-[var(--store-accent,var(--color-primary-light))] text-[var(--store-accent,var(--color-primary-light))] bg-[color-mix(in_srgb,var(--store-accent,var(--color-primary-light))_10%,transparent)]"
                  : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{dict.filters.filtersBtn}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as StorefrontSortOption)}
              aria-label={dict.filters.sortBy}
              className={`h-9 px-3 rounded-[var(--radius-md)] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--store-accent,var(--color-primary-light))] ${focusRing}`}
            >
              <option value="featured">{dict.filters.sortFeatured}</option>
              <option value="newest">{dict.filters.sortNewest}</option>
              <option value="price_asc">{dict.filters.sortPriceAsc}</option>
              <option value="price_desc">{dict.filters.sortPriceDesc}</option>
              <option value="sale">{dict.filters.sortDiscount}</option>
              <option value="highest_rated">{dict.filters.sortRating}</option>
            </select>
          </div>
        </div>

        {/* Advanced Filter Panel (Brand + Price Range) */}
        {showAdvancedFilters && (
          <div className="p-4 rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] grid grid-cols-1 sm:grid-cols-3 gap-3">
            {brands.length > 0 && (
              <div>
                <label className="field-label">{dict.filters.brand}</label>
                <select
                  value={selectedBrand}
                  onChange={(e) => {
                    onSelectBrand(e.target.value);
                    setPage(1);
                  }}
                  className="field h-9 py-1.5"
                >
                  <option value="">{dict.filters.allBrands}</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="field-label">
                {dict.filters.minPrice} ({store.currency})
              </label>
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => {
                  onMinPriceChange(e.target.value);
                  setPage(1);
                }}
                placeholder="0"
                className="field h-9 py-1.5"
              />
            </div>
            <div>
              <label className="field-label">
                {dict.filters.maxPrice} ({store.currency})
              </label>
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => {
                  onMaxPriceChange(e.target.value);
                  setPage(1);
                }}
                placeholder="100000"
                className="field h-9 py-1.5"
              />
            </div>
          </div>
        )}

        {/* Active Filter Summary & Clear All */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
          <span className="font-mono tabular-nums">
            {dict.filters.showing} {paginatedProducts.length} {dict.filters.of} {products.length}{" "}
            {dict.filters.items}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                onResetFilters();
                setPage(1);
              }}
              className="inline-flex items-center gap-1 text-[var(--color-status-red)] font-semibold hover:underline"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{dict.filters.clearAll}</span>
            </button>
          )}
        </div>
      </section>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5" aria-busy="true">
          <span className="sr-only">{dict.states.loadingCatalog}</span>
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
            >
              <SkeletonBlock className="aspect-square w-full rounded-none" />
              <div className="p-3.5 space-y-2.5">
                <SkeletonBlock className="h-2.5 w-16" />
                <SkeletonBlock className="h-3.5 w-3/4" />
                <SkeletonBlock className="h-4 w-24" />
                <SkeletonBlock className="h-9 w-full rounded-[var(--radius-md)]" />
              </div>
            </div>
          ))}
        </div>
      ) : paginatedProducts.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] py-20 px-6 text-center space-y-3">
          <span className="w-11 h-11 rounded-[var(--radius-cards)] mx-auto flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
            <Package className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="font-heading text-base font-semibold text-[var(--color-text-primary)]">
            {store.products.length === 0 ? dict.states.noProductsTitle : dict.states.noMatchesTitle}
          </h2>
          <p className="text-xs max-w-md mx-auto text-[var(--color-text-muted)]">
            {store.products.length === 0 ? dict.states.noProductsDesc : dict.states.noMatchesDesc}
          </p>
          {store.products.length > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-buttons)] bg-[var(--store-accent,var(--color-primary))] text-white text-xs font-semibold hover:brightness-110 transition-[filter]"
            >
              {dict.filters.clearAll}
            </button>
          )}
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {paginatedProducts.map((prod) => {
              const isFav = favorites.includes(prod.id);
              const isOutOfStock = prod.stock <= 0;
              const displayTitle = isAr && prod.nameAr ? prod.nameAr : prod.title;
              const pdpHref = `/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(prod.slug || prod.id)}`;

              return (
                <article
                  key={prod.id}
                  className="group rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden flex flex-col transition-[border-color,box-shadow] duration-200 hover:border-[var(--color-border-hover)] hover:shadow-[var(--shadow-card-hover)]"
                >
                  {/* Image */}
                  <div className="relative aspect-square overflow-hidden bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-subtle)]">
                    <Link href={pdpHref} className="block w-full h-full">
                      <img
                        src={prod.image}
                        alt={displayTitle}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </Link>

                    {/* Badges */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-2 pointer-events-none">
                      <div className="flex flex-col gap-1">
                        {prod.discountPercent && prod.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--color-status-red-solid)] text-white text-[10px] font-mono font-semibold shadow-sm">
                            -{prod.discountPercent}%
                          </span>
                        )}
                        {isOutOfStock && (
                          <span className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--color-void-black)]/85 text-white text-[10px] font-semibold">
                            {dict.product.outOfStock}
                          </span>
                        )}
                        {!isOutOfStock && prod.freeDelivery && (
                          <span className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--color-status-green-solid)] text-white text-[9.5px] font-semibold">
                            {dict.product.freeDelivery}
                          </span>
                        )}
                      </div>

                      {showFavorites && (
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(prod.id)}
                          aria-label={dict.header.favorites}
                          className={`pointer-events-auto w-8 h-8 rounded-full bg-[var(--color-void-black)]/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-[var(--color-void-black)]/80 transition-transform active:scale-90 ${focusRing}`}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? "fill-[var(--color-status-red)] text-[var(--color-status-red)]" : ""}`} />
                        </button>
                      )}
                    </div>

                    {/* Quick View */}
                    <button
                      type="button"
                      onClick={() => onOpenProduct(prod)}
                      className={`absolute bottom-2.5 end-2.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--color-void-black)]/75 backdrop-blur-md text-white text-[10px] font-semibold flex items-center gap-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity ${focusRing}`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{dict.product.quickView}</span>
                    </button>
                  </div>

                  {/* Details */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-[var(--color-text-muted)] truncate">{prod.category}</span>
                        {prod.brand && (
                          <span className="font-semibold text-[var(--store-accent,var(--color-primary-light))] truncate max-w-[90px]">
                            {prod.brand}
                          </span>
                        )}
                      </div>
                      <Link
                        href={pdpHref}
                        className="block text-xs sm:text-sm font-semibold text-[var(--color-text-primary)] line-clamp-2 hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors"
                      >
                        {displayTitle}
                      </Link>
                      {prod.ratingAverage && prod.reviewCount && (
                        <div className="flex items-center gap-1 text-[11px] text-[var(--color-text-secondary)]">
                          <Star className="w-3 h-3 fill-[var(--color-status-amber)] text-[var(--color-status-amber)]" aria-hidden="true" />
                          <span className="font-mono font-semibold tabular-nums">{prod.ratingAverage}</span>
                          <span className="text-[var(--color-text-muted)] font-mono tabular-nums">({prod.reviewCount})</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        {prod.hidePrice || prod.askForPrice ? (
                          <span className="text-xs font-semibold text-[var(--store-accent,var(--color-primary-light))]">
                            {dict.product.askForPrice}
                          </span>
                        ) : (
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="numeric text-sm sm:text-base font-semibold text-[var(--color-text-primary)]">
                              {formatStorefrontPrice(prod.price, prod.currency, locale)}
                            </span>
                            {prod.originalPrice && prod.originalPrice > prod.price && (
                              <span className="text-[11px] line-through text-[var(--color-text-muted)] font-mono tabular-nums">
                                {formatStorefrontPrice(prod.originalPrice, prod.currency, locale)}
                              </span>
                            )}
                          </div>
                        )}
                        {!isOutOfStock && prod.stock <= 5 && (
                          <span className="text-[10px] font-semibold text-[var(--color-status-amber)]">
                            {dict.product.lowStock.replace("{count}", String(prod.stock))}
                          </span>
                        )}
                      </div>

                      {showCart && (
                        <button
                          type="button"
                          disabled={isOutOfStock || prod.hidePrice || prod.askForPrice}
                          onClick={() =>
                            prod.variants && prod.variants.length > 0
                              ? onOpenProduct(prod)
                              : onAddToCart(prod)
                          }
                          style={
                            !isOutOfStock && !prod.hidePrice && !prod.askForPrice
                              ? { backgroundColor: accent }
                              : undefined
                          }
                          className={`w-full h-9 rounded-[var(--radius-buttons)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-[filter,transform] ${focusRing} ${
                            isOutOfStock || prod.hidePrice || prod.askForPrice
                              ? "bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] cursor-not-allowed"
                              : "hover:brightness-110 text-white active:scale-[0.98]"
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isOutOfStock ? dict.product.soldOut : dict.product.addToCart}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`h-9 px-3.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40 transition-colors ${focusRing}`}
              >
                {dict.filters.prevPage}
              </button>
              <span className="font-mono text-xs font-semibold px-2 tabular-nums text-[var(--color-text-secondary)]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`h-9 px-3.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40 transition-colors ${focusRing}`}
              >
                {dict.filters.nextPage}
              </button>
            </nav>
          )}
        </>
      )}

      {/* Recently Viewed Strip */}
      {recentlyViewed.length > 0 && (
        <section className="space-y-3 pt-5 border-t border-[var(--color-border)]">
          <h2 className="font-heading text-base font-semibold text-[var(--color-text-primary)]">
            {dict.sections.recentlyViewed}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {recentlyViewed.slice(0, 4).map((prod) => (
              <Link
                key={`recent_${prod.id}`}
                href={`/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(prod.slug || prod.id)}`}
                className={`rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 flex items-center gap-3 transition-colors hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-elevated)] ${focusRing}`}
              >
                <img
                  src={prod.image}
                  alt={prod.title}
                  loading="lazy"
                  className="w-12 h-12 rounded-[var(--radius-md)] object-cover shrink-0 bg-[var(--color-surface-elevated)]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                    {isAr && prod.nameAr ? prod.nameAr : prod.title}
                  </p>
                  <p className="numeric text-[11px] font-semibold text-[var(--store-accent,var(--color-primary-light))]">
                    {formatStorefrontPrice(prod.price, prod.currency, locale)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
