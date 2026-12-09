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
  Loader2,
  Star,
  Store,
  Tag,
  X,
} from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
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

export function StorefrontCatalog({
  store,
  storeSlug,
  loading,
  isDark,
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
  const accent = store.storefrontConfig?.brandColor || "#0083FE";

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
      {/* Dynamic Store Hero Banner */}
      {showHeroBanner && (
        <section
          className={`relative overflow-hidden rounded-3xl border p-6 sm:p-10 ${
            isDark
              ? "bg-gradient-to-br from-[#0a0f1f] via-[#070a12] to-[#050608] border-white/[0.08]"
              : "bg-gradient-to-br from-blue-50 via-white to-slate-50 border-slate-200"
          }`}
        >
          {store.bannerUrl && (
            <div className="absolute inset-0 pointer-events-none">
              <img
                src={store.bannerUrl}
                alt={store.name}
                className="w-full h-full object-cover opacity-25"
              />
              <div
                className={`absolute inset-0 ${
                  isDark
                    ? "bg-gradient-to-r from-[#050608]/95 via-[#050608]/75 to-transparent"
                    : "bg-gradient-to-r from-white/95 via-white/80 to-transparent"
                }`}
              />
            </div>
          )}

          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {dict.hero.verifiedMerchant}
                </span>
                {store.category && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      isDark
                        ? "bg-white/[0.04] border-white/[0.1] text-white/75"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    {store.category}
                  </span>
                )}
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    isDark
                      ? "bg-white/[0.04] border-white/[0.1] text-white/75"
                      : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  {store.products.length} {dict.hero.productsCount} · {store.currency}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
                {store.name}
              </h1>
              <p className={`text-sm sm:text-base max-w-xl ${isDark ? "text-white/70" : "text-slate-600"}`}>
                {tagline}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href="#catalog-grid"
                  style={{ backgroundColor: accent }}
                  className="px-5 py-2.5 rounded-xl text-white text-xs font-black hover:brightness-110 transition-all"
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
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 ${
                      isDark
                        ? "bg-white/[0.05] border-white/15 hover:bg-white/10"
                        : "bg-white border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5 text-rose-500" />
                    <span>{dict.hero.viewOffers}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Real Merchant Fulfillment Highlights */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${
                  isDark ? "bg-white/[0.04] border-white/[0.08]" : "bg-white border-slate-200"
                }`}
              >
                <Truck className="w-4 h-4 text-[#0083FE]" />
                <span>
                  {freeShippingThreshold > 0
                    ? isAr
                      ? `شحن مجاني فوق ${formatStorefrontPrice(freeShippingThreshold, store.currency, "ar")}`
                      : `Free shipping over ${formatStorefrontPrice(freeShippingThreshold, store.currency, "en")}`
                    : dict.hero.fastDelivery}
                </span>
              </div>
              <div
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${
                  isDark ? "bg-white/[0.04] border-white/[0.08]" : "bg-white border-slate-200"
                }`}
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>{dict.hero.secureCheckout}</span>
              </div>
              {store.fulfillmentConfig?.pickupEnabled && (
                <div
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${
                    isDark ? "bg-white/[0.04] border-white/[0.08]" : "bg-white border-slate-200"
                  }`}
                >
                  <Store className="w-4 h-4 text-amber-400" />
                  <span>{dict.hero.storePickup}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Special Offers Highlight Row (only when real discounted products exist & no filters active) */}
      {!hasActiveFilters && discountedHighlights.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
              <Tag className="w-4 h-4 text-rose-500" />
              <span>{dict.sections.specialOffers}</span>
            </h2>
            <button
              type="button"
              onClick={onToggleOnSaleOnly}
              className="text-xs font-bold text-[#0083FE] hover:underline"
            >
              {dict.hero.viewOffers}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {discountedHighlights.map((prod) => (
              <div
                key={`offer_${prod.id}`}
                onClick={() => onOpenProduct(prod)}
                className={`cursor-pointer rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                  isDark
                    ? "bg-white/[0.03] border-white/[0.08] hover:border-rose-500/40"
                    : "bg-white border-slate-200 hover:border-rose-400"
                }`}
              >
                <img
                  src={prod.image}
                  alt={prod.title}
                  loading="lazy"
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-800"
                />
                <div className="min-w-0 flex-1">
                  {prod.discountPercent && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black mb-1">
                      -{prod.discountPercent}%
                    </span>
                  )}
                  <p className="text-xs font-bold truncate">
                    {isAr && prod.nameAr ? prod.nameAr : prod.title}
                  </p>
                  <p className="text-xs font-black text-[#0083FE] mt-0.5">
                    {formatStorefrontPrice(prod.price, prod.currency, locale)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Sort Toolbar */}
      <section id="catalog-grid" className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Categories */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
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
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    active
                      ? "text-white shadow-sm"
                      : isDark
                        ? "bg-white/[0.04] border-white/[0.08] text-white/75 hover:text-white"
                        : "bg-white border-slate-200 text-slate-600 hover:text-slate-900"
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
              className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                inStockOnly
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                  : isDark
                    ? "bg-white/[0.04] border-white/[0.08] text-white/75"
                    : "bg-white border-slate-200 text-slate-600"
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
              className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                onSaleOnly
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-400"
                  : isDark
                    ? "bg-white/[0.04] border-white/[0.08] text-white/75"
                    : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              {dict.filters.onSaleOnly}
            </button>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
                showAdvancedFilters
                  ? "border-[#0083FE] text-[#0083FE] bg-[#0083FE]/10"
                  : isDark
                    ? "bg-white/[0.04] border-white/[0.08] text-white/75"
                    : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{dict.filters.filtersBtn}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as StorefrontSortOption)}
              aria-label={dict.filters.sortBy}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border focus:outline-none focus:border-[#0083FE] ${
                isDark
                  ? "bg-[#0b0e14] border-white/[0.1] text-white"
                  : "bg-white border-slate-200 text-slate-800"
              }`}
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
          <div
            className={`p-4 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-3 ${
              isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-white border-slate-200"
            }`}
          >
            {brands.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold opacity-70 mb-1">
                  {dict.filters.brand}
                </label>
                <select
                  value={selectedBrand}
                  onChange={(e) => {
                    onSelectBrand(e.target.value);
                    setPage(1);
                  }}
                  className={`w-full h-9 px-3 rounded-xl text-xs border ${
                    isDark ? "bg-[#0b0e14] border-white/10 text-white" : "bg-slate-50 border-slate-200"
                  }`}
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
              <label className="block text-[11px] font-bold opacity-70 mb-1">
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
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-slate-50 border-slate-200"
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold opacity-70 mb-1">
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
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-slate-50 border-slate-200"
                }`}
              />
            </div>
          </div>
        )}

        {/* Active Filter Summary & Clear All */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-75">
          <span>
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
              className="inline-flex items-center gap-1 text-rose-400 font-bold hover:underline"
            >
              <X className="w-3.5 h-3.5" />
              <span>{dict.filters.clearAll}</span>
            </button>
          )}
        </div>
      </section>

      {/* Product Grid */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-70">
          <Loader2 className="w-8 h-8 animate-spin text-[#0083FE]" />
          <p className="text-sm font-semibold">{dict.states.loadingCatalog}</p>
        </div>
      ) : paginatedProducts.length === 0 ? (
        <div
          className={`rounded-3xl border py-20 px-6 text-center space-y-3 ${
            isDark ? "bg-white/[0.02] border-white/[0.08]" : "bg-white border-slate-200"
          }`}
        >
          <Package className="w-10 h-10 mx-auto opacity-40" />
          <h2 className="text-base font-bold">
            {store.products.length === 0 ? dict.states.noProductsTitle : dict.states.noMatchesTitle}
          </h2>
          <p className={`text-xs max-w-md mx-auto ${isDark ? "text-white/50" : "text-slate-500"}`}>
            {store.products.length === 0 ? dict.states.noProductsDesc : dict.states.noMatchesDesc}
          </p>
          {store.products.length > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0083FE] text-white text-xs font-bold hover:brightness-110"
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
                  className={`group rounded-2xl border overflow-hidden flex flex-col transition-all duration-200 ${
                    isDark
                      ? "bg-[#0a0c12] border-white/[0.08] hover:border-[#0083FE]/45"
                      : "bg-white border-slate-200 hover:border-[#0083FE]/50 shadow-sm hover:shadow-md"
                  }`}
                >
                  {/* Image */}
                  <div className="relative aspect-square overflow-hidden bg-slate-900/30">
                    <Link href={pdpHref} className="block w-full h-full">
                      <img
                        src={prod.image}
                        alt={displayTitle}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </Link>

                    {/* Badges */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-2 pointer-events-none">
                      <div className="flex flex-col gap-1">
                        {prod.discountPercent && prod.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black shadow-sm">
                            -{prod.discountPercent}%
                          </span>
                        )}
                        {isOutOfStock && (
                          <span className="px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-bold">
                            {dict.product.outOfStock}
                          </span>
                        )}
                        {!isOutOfStock && prod.freeDelivery && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[9px] font-bold">
                            {dict.product.freeDelivery}
                          </span>
                        )}
                      </div>

                      {showFavorites && (
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(prod.id)}
                          aria-label={dict.header.favorites}
                          className="pointer-events-auto w-8 h-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-transform active:scale-90"
                        >
                          <Heart className={`w-4 h-4 ${isFav ? "fill-rose-500 text-rose-500" : ""}`} />
                        </button>
                      )}
                    </div>

                    {/* Quick View */}
                    <button
                      type="button"
                      onClick={() => onOpenProduct(prod)}
                      className="absolute bottom-2.5 end-2.5 px-2.5 py-1.5 rounded-lg bg-black/75 backdrop-blur-md text-white text-[10px] font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{dict.product.quickView}</span>
                    </button>
                  </div>

                  {/* Details */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className={isDark ? "text-white/45" : "text-slate-500"}>
                          {prod.category}
                        </span>
                        {prod.brand && (
                          <span className="font-semibold text-[#0083FE] truncate max-w-[90px]">
                            {prod.brand}
                          </span>
                        )}
                      </div>
                      <Link
                        href={pdpHref}
                        className="block text-xs sm:text-sm font-bold line-clamp-2 hover:text-[#0083FE] transition-colors"
                      >
                        {displayTitle}
                      </Link>
                      {prod.ratingAverage && prod.reviewCount && (
                        <div className="flex items-center gap-1 text-[11px]">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span className="font-bold">{prod.ratingAverage}</span>
                          <span className="opacity-50">({prod.reviewCount})</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        {prod.hidePrice || prod.askForPrice ? (
                          <span className="text-xs font-bold text-[#0083FE]">
                            {dict.product.askForPrice}
                          </span>
                        ) : (
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-sm sm:text-base font-black tabular-nums">
                              {formatStorefrontPrice(prod.price, prod.currency, locale)}
                            </span>
                            {prod.originalPrice && prod.originalPrice > prod.price && (
                              <span className="text-[11px] line-through opacity-45 tabular-nums">
                                {formatStorefrontPrice(prod.originalPrice, prod.currency, locale)}
                              </span>
                            )}
                          </div>
                        )}
                        {!isOutOfStock && prod.stock <= 5 && (
                          <span className="text-[10px] font-bold text-amber-400">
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
                          className={`w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            isOutOfStock || prod.hidePrice || prod.askForPrice
                              ? isDark
                                ? "bg-white/[0.05] text-white/30 cursor-not-allowed"
                                : "bg-slate-100 text-slate-400 cursor-not-allowed"
                              : "hover:brightness-110 text-white active:scale-[0.98]"
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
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
                className={`h-9 px-3.5 rounded-xl border text-xs font-bold disabled:opacity-40 ${
                  isDark ? "border-white/10 hover:bg-white/5" : "border-slate-200 hover:bg-slate-100"
                }`}
              >
                {dict.filters.prevPage}
              </button>
              <span className="text-xs font-bold px-2 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`h-9 px-3.5 rounded-xl border text-xs font-bold disabled:opacity-40 ${
                  isDark ? "border-white/10 hover:bg-white/5" : "border-slate-200 hover:bg-slate-100"
                }`}
              >
                {dict.filters.nextPage}
              </button>
            </nav>
          )}
        </>
      )}

      {/* Recently Viewed Strip (only when customer has viewed products) */}
      {recentlyViewed.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-white/10">
          <h2 className="text-base font-black">{dict.sections.recentlyViewed}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {recentlyViewed.slice(0, 4).map((prod) => (
              <Link
                key={`recent_${prod.id}`}
                href={`/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(prod.slug || prod.id)}`}
                className={`rounded-2xl border p-2.5 flex items-center gap-3 transition-colors ${
                  isDark
                    ? "bg-white/[0.02] border-white/[0.08] hover:border-[#0083FE]/40"
                    : "bg-white border-slate-200 hover:border-[#0083FE]"
                }`}
              >
                <img
                  src={prod.image}
                  alt={prod.title}
                  loading="lazy"
                  className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-800"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {isAr && prod.nameAr ? prod.nameAr : prod.title}
                  </p>
                  <p className="text-[11px] font-black text-[#0083FE]">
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
