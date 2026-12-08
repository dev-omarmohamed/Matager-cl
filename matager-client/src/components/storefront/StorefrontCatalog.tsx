"use client";

import React from "react";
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
} from "lucide-react";
import type { StorefrontProduct, StorefrontSortOption, StorefrontStore } from "./types";

interface StorefrontCatalogProps {
  store: StorefrontStore;
  loading: boolean;
  isDark: boolean;
  isAr: boolean;
  categories: string[];
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  sortBy: StorefrontSortOption;
  onSortChange: (sort: StorefrontSortOption) => void;
  inStockOnly: boolean;
  onToggleInStockOnly: () => void;
  showFavoritesOnly: boolean;
  onResetFilters: () => void;
  products: StorefrontProduct[];
  favorites: string[];
  onToggleFavorite: (productId: string) => void;
  onOpenProduct: (product: StorefrontProduct) => void;
  onAddToCart: (product: StorefrontProduct) => void;
}

export function StorefrontCatalog({
  store,
  loading,
  isDark,
  isAr,
  categories,
  activeCategory,
  onSelectCategory,
  sortBy,
  onSortChange,
  inStockOnly,
  onToggleInStockOnly,
  showFavoritesOnly,
  onResetFilters,
  products,
  favorites,
  onToggleFavorite,
  onOpenProduct,
  onAddToCart,
}: StorefrontCatalogProps) {
  const tagline = isAr
    ? store.taglineAr || store.tagline || "تسوّق أحدث المنتجات المختارة مع توصيل سريع ودفع آمن."
    : store.tagline || "Discover curated products with fast delivery and secure checkout.";

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Store Hero Banner */}
      <section
        className={`relative overflow-hidden rounded-3xl border p-6 sm:p-8 ${
          isDark
            ? "bg-gradient-to-br from-[#0a0f1f] via-[#070a12] to-[#050608] border-white/[0.08]"
            : "bg-gradient-to-br from-blue-50 via-white to-slate-50 border-slate-200"
        }`}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? "متجر موثّق" : "Verified Merchant"}
              </span>
              {store.category && (
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    isDark
                      ? "bg-white/[0.04] border-white/[0.1] text-white/70"
                      : "bg-white border-slate-200 text-slate-600"
                  }`}
                >
                  {store.category}
                </span>
              )}
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  isDark
                    ? "bg-white/[0.04] border-white/[0.1] text-white/70"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {store.products.length} {isAr ? "منتج" : "products"} · {store.currency}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
              {store.name}
            </h1>
            <p className={`text-sm sm:text-base max-w-xl ${isDark ? "text-white/65" : "text-slate-600"}`}>
              {tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${
                isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-white border-slate-200"
              }`}
            >
              <Truck className="w-4 h-4 text-[#0083FE]" />
              <span>{isAr ? "توصيل سريع للمنزل" : "Fast Doorstep Delivery"}</span>
            </div>
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border ${
                isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-white border-slate-200"
              }`}
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>{isAr ? "دفع عند الاستلام أو إلكترونياً" : "COD & Secure Online Pay"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Sort Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? "bg-[#0083FE] border-[#0083FE] text-white shadow-sm shadow-blue-500/25"
                    : isDark
                      ? "bg-white/[0.04] border-white/[0.08] text-white/70 hover:text-white hover:bg-white/[0.08]"
                      : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                {cat === "All" ? (isAr ? "الكل" : "All") : cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleInStockOnly}
            className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors ${
              inStockOnly
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                : isDark
                  ? "bg-white/[0.04] border-white/[0.08] text-white/70 hover:text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-900"
            }`}
          >
            {isAr ? "المتوفر فقط" : "In Stock Only"}
          </button>

          <div className="relative flex items-center">
            <SlidersHorizontal
              className={`w-3.5 h-3.5 absolute pointer-events-none opacity-60 ${
                isAr ? "right-2.5" : "left-2.5"
              }`}
            />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as StorefrontSortOption)}
              aria-label={isAr ? "ترتيب المنتجات" : "Sort products"}
              className={`h-9 rounded-xl text-xs font-semibold border focus:outline-none focus:border-[#0083FE] ${
                isAr ? "pr-8 pl-3" : "pl-8 pr-3"
              } ${
                isDark
                  ? "bg-[#0b0e14] border-white/[0.1] text-white"
                  : "bg-white border-slate-200 text-slate-800"
              }`}
            >
              <option value="featured">{isAr ? "المميزة" : "Featured"}</option>
              <option value="price_asc">{isAr ? "السعر: الأقل للأعلى" : "Price: Low to High"}</option>
              <option value="price_desc">{isAr ? "السعر: الأعلى للأقل" : "Price: High to Low"}</option>
              <option value="sale">{isAr ? "العروض والخصومات" : "On Sale"}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Product Grid */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-70">
          <Loader2 className="w-8 h-8 animate-spin text-[#0083FE]" />
          <p className="text-sm font-semibold">
            {isAr ? "جاري تحميل منتجات المتجر..." : "Loading store catalog..."}
          </p>
        </div>
      ) : products.length === 0 ? (
        <div
          className={`rounded-3xl border py-20 px-6 text-center space-y-3 ${
            isDark ? "bg-white/[0.02] border-white/[0.08]" : "bg-white border-slate-200"
          }`}
        >
          <Package className="w-10 h-10 mx-auto opacity-40" />
          <h2 className="text-base font-bold">
            {showFavoritesOnly
              ? isAr
                ? "لا توجد منتجات في المفضلة بعد"
                : "No favorite items yet"
              : store.products.length === 0
                ? isAr
                  ? "لا توجد منتجات منشورة في هذا المتجر حالياً"
                  : "No products published in this store yet"
                : isAr
                  ? "لم يتم العثور على منتجات مطابقة"
                  : "No matching products found"}
          </h2>
          <p className={`text-xs max-w-md mx-auto ${isDark ? "text-white/50" : "text-slate-500"}`}>
            {store.products.length === 0
              ? isAr
                ? "أضف منتجات من لوحة تحكم التاجر مع تفعيل قناة المتجر الإلكتروني لتظهر هنا فوراً."
                : "Add products in the Merchant Dashboard with the Storefront channel enabled to display them here."
              : isAr
                ? "جرّب تعديل كلمات البحث أو إزالة الفلاتر الحالية."
                : "Try adjusting your search query or clearing active filters."}
          </p>
          {store.products.length > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0083FE] text-white text-xs font-bold hover:brightness-110"
            >
              {isAr ? "إعادة تعيين الفلاتر" : "Reset Filters"}
            </button>
          )}
        </div>
      ) : (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {products.map((prod) => {
            const isFav = favorites.includes(prod.id);
            const isOutOfStock = prod.stock <= 0;

            return (
              <article
                key={prod.id}
                className={`group rounded-2xl border overflow-hidden flex flex-col transition-all duration-200 ${
                  isDark
                    ? "bg-[#0a0c12] border-white/[0.08] hover:border-[#0083FE]/45"
                    : "bg-white border-slate-200 hover:border-[#0083FE]/50 shadow-sm hover:shadow-md"
                }`}
              >
                {/* Product Image */}
                <div
                  onClick={() => onOpenProduct(prod)}
                  className="relative aspect-square overflow-hidden cursor-pointer bg-slate-900/40"
                >
                  <img
                    src={prod.image}
                    alt={prod.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Top Badges */}
                  <div className="absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      {prod.discountPercent && prod.discountPercent > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black shadow-sm">
                          -{prod.discountPercent}%
                        </span>
                      )}
                      {isOutOfStock && (
                        <span className="px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-bold">
                          {isAr ? "نفد المخزون" : "Out of Stock"}
                        </span>
                      )}
                      {!isOutOfStock && prod.freeDelivery && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[9px] font-bold">
                          {isAr ? "شحن مجاني" : "Free Delivery"}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(prod.id);
                      }}
                      aria-label={isAr ? "إضافة للمفضلة" : "Toggle favorite"}
                      className="w-8 h-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-transform active:scale-90"
                    >
                      <Heart className={`w-4 h-4 ${isFav ? "fill-rose-500 text-rose-500" : ""}`} />
                    </button>
                  </div>

                  {/* Quick View Pill */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenProduct(prod);
                    }}
                    className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-black/70 backdrop-blur-md text-white text-[10px] font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isAr ? "معاينة" : "Quick View"}</span>
                  </button>
                </div>

                {/* Product Details */}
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
                    <h3
                      onClick={() => onOpenProduct(prod)}
                      className="text-xs sm:text-sm font-bold line-clamp-2 cursor-pointer hover:text-[#0083FE] transition-colors"
                    >
                      {prod.title}
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      {prod.hidePrice || prod.askForPrice ? (
                        <span className="text-xs font-bold text-[#0083FE]">
                          {isAr ? "اسأل عن السعر" : "Ask for Price"}
                        </span>
                      ) : (
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-sm sm:text-base font-black tabular-nums">
                            {prod.price.toLocaleString()}{" "}
                            <span className="text-[10px] font-semibold opacity-60">
                              {prod.currency}
                            </span>
                          </span>
                          {prod.originalPrice && prod.originalPrice > prod.price && (
                            <span className="text-[11px] line-through opacity-45 tabular-nums">
                              {prod.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                      )}
                      {!isOutOfStock && prod.stock <= 5 && (
                        <span className="text-[10px] font-bold text-amber-400">
                          {isAr ? `متبقي ${prod.stock}` : `${prod.stock} left`}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => onAddToCart(prod)}
                      className={`w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        isOutOfStock
                          ? isDark
                            ? "bg-white/[0.05] text-white/30 cursor-not-allowed"
                            : "bg-slate-100 text-slate-400 cursor-not-allowed"
                          : "bg-gradient-to-r from-[#0052FF] to-[#0083FE] hover:brightness-110 text-white active:scale-[0.98]"
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>
                        {isOutOfStock
                          ? isAr
                            ? "غير متوفر"
                            : "Sold Out"
                          : isAr
                            ? "أضف للسلة"
                            : "Add to Cart"}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
