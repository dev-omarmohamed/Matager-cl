"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  ShoppingBag,
  Heart,
  Package,
  Store,
  Sun,
  Moon,
  Globe,
  ChevronDown,
  X,
  User,
} from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import type { StorefrontProduct, StorefrontStore } from "./types";

interface StorefrontHeaderProps {
  store: StorefrontStore;
  storeSlug: string;
  isDark: boolean;
  isAr: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectCategory?: (cat: string) => void;
  onSelectProduct?: (product: StorefrontProduct) => void;
  cartCount: number;
  favoritesCount: number;
  ordersCount: number;
  showFavoritesOnly: boolean;
  showSearch?: boolean;
  showFavorites?: boolean;
  showOrders?: boolean;
  showCart?: boolean;
  showStoreSwitcher?: boolean;
  onToggleFavoritesOnly: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenStoreSwitcher: () => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
}

export function StorefrontHeader({
  store,
  storeSlug,
  isDark,
  isAr,
  searchQuery,
  onSearchChange,
  onSelectCategory,
  onSelectProduct,
  cartCount,
  favoritesCount,
  ordersCount,
  showFavoritesOnly,
  showSearch = true,
  showFavorites = true,
  showOrders = true,
  showCart = true,
  showStoreSwitcher = true,
  onToggleFavoritesOnly,
  onOpenCart,
  onOpenOrders,
  onOpenStoreSwitcher,
  onToggleTheme,
  onToggleLocale,
}: StorefrontHeaderProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const normQ = searchQuery.trim().toLowerCase();
  const instantProducts =
    normQ.length >= 1
      ? store.products
          .filter((p) => {
            const hay = `${p.title} ${p.nameAr || ""} ${p.brand || ""} ${p.category} ${p.sku || ""}`.toLowerCase();
            return hay.includes(normQ);
          })
          .slice(0, 5)
      : [];

  const instantCategories =
    normQ.length >= 1
      ? Array.from(new Set(store.products.map((p) => p.category)))
          .filter((c) => c.toLowerCase().includes(normQ))
          .slice(0, 4)
      : [];

  const accent = store.storefrontConfig?.brandColor || "#0083FE";

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors ${
        isDark
          ? "bg-[#050608]/92 border-white/[0.08] text-white"
          : "bg-white/95 border-slate-200 text-slate-900"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Store Brand & Optional Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          {showStoreSwitcher ? (
            <button
              type="button"
              onClick={onOpenStoreSwitcher}
              aria-label={dict.header.switchStore}
              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border transition-colors min-w-0 ${
                isDark
                  ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]"
                  : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
              }`}
            >
              <div
                style={{ backgroundColor: accent }}
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 overflow-hidden"
              >
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
                ) : (
                  <Store className="w-4 h-4" />
                )}
              </div>
              <div className="text-start min-w-0 hidden sm:block">
                <p className="text-xs font-bold truncate max-w-[160px] leading-tight">{store.name}</p>
                <p className={`text-[10px] truncate ${isDark ? "text-white/50" : "text-slate-500"}`}>
                  {store.category || dict.header.onlineStore}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>
          ) : (
            <Link
              href={`/store/${encodeURIComponent(storeSlug)}`}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div
                style={{ backgroundColor: accent }}
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 overflow-hidden"
              >
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
                ) : (
                  <Store className="w-4 h-4" />
                )}
              </div>
              <span className="text-sm font-black truncate max-w-[160px]">{store.name}</span>
            </Link>
          )}
        </div>

        {/* Bilingual Search Input with Instant Autocomplete */}
        {showSearch && (
          <div ref={searchWrapRef} className="flex-1 max-w-md relative">
            <Search
              className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isAr ? "right-3" : "left-3"
              } ${isDark ? "text-white/40" : "text-slate-400"}`}
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSuggestOpen(true)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setSuggestOpen(true);
              }}
              placeholder={dict.header.searchPlaceholder}
              aria-label={dict.header.searchPlaceholder}
              className={`w-full h-10 rounded-xl text-xs border transition-all focus:outline-none focus:ring-2 focus:ring-[#0083FE]/40 focus:border-[#0083FE] ${
                isAr ? "pr-9 pl-8" : "pl-9 pr-8"
              } ${
                isDark
                  ? "bg-white/[0.05] border-white/[0.1] text-white placeholder:text-white/35"
                  : "bg-slate-100 border-slate-200 text-slate-900 placeholder:text-slate-400"
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  setSuggestOpen(false);
                }}
                aria-label={dict.header.clearSearch}
                className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-md opacity-60 hover:opacity-100 ${
                  isAr ? "left-2" : "right-2"
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {suggestOpen && normQ.length >= 1 && (
              <div
                className={`absolute top-full mt-2 inset-x-0 rounded-2xl border shadow-2xl overflow-hidden z-50 ${
                  isDark
                    ? "bg-[#0b0f18] border-white/[0.12] text-white"
                    : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                {instantProducts.length === 0 && instantCategories.length === 0 ? (
                  <p className="p-4 text-xs opacity-60 text-center">{dict.header.noSuggestions}</p>
                ) : (
                  <div className="divide-y divide-white/10">
                    {instantCategories.length > 0 && (
                      <div className="p-2.5">
                        <p className="text-[10px] font-bold uppercase opacity-50 px-2 mb-1.5">
                          {dict.header.suggestedCategories}
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-1">
                          {instantCategories.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                onSelectCategory?.(cat);
                                setSuggestOpen(false);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                isDark
                                  ? "bg-white/[0.04] border-white/10 hover:bg-white/10"
                                  : "bg-slate-100 border-slate-200 hover:bg-slate-200"
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {instantProducts.length > 0 && (
                      <div className="p-2">
                        <p className="text-[10px] font-bold uppercase opacity-50 px-2 mb-1">
                          {dict.header.suggestedProducts}
                        </p>
                        {instantProducts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              onSelectProduct?.(p);
                              setSuggestOpen(false);
                            }}
                            className={`w-full flex items-center gap-3 p-2 rounded-xl text-start transition-colors ${
                              isDark ? "hover:bg-white/[0.06]" : "hover:bg-slate-100"
                            }`}
                          >
                            <img
                              src={p.image}
                              alt={p.title}
                              className="w-9 h-9 rounded-lg object-cover shrink-0 bg-slate-800"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold truncate">
                                {isAr && p.nameAr ? p.nameAr : p.title}
                              </p>
                              <p className="text-[11px] text-[#0083FE] font-bold">
                                {p.hidePrice || p.askForPrice
                                  ? dict.product.askForPrice
                                  : formatStorefrontPrice(p.price, p.currency, isAr ? "ar" : "en")}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLocale}
            title={isAr ? "Switch to English" : "التبديل للعربية"}
            className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-colors ${
              isDark
                ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{isAr ? dict.header.switchToEn : dict.header.switchToAr}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
              isDark
                ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          <Link
            href={`/store/${encodeURIComponent(storeSlug)}/account`}
            aria-label={dict.header.account}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
              isDark
                ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            <User className="w-4 h-4" />
          </Link>

          {showFavorites && (
            <button
              type="button"
              onClick={onToggleFavoritesOnly}
              aria-label={dict.header.favorites}
              className={`relative w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                showFavoritesOnly
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-400"
                  : isDark
                    ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                    : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
              }`}
            >
              <Heart className={`w-4 h-4 ${showFavoritesOnly ? "fill-rose-500 text-rose-500" : ""}`} />
              {favoritesCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {favoritesCount}
                </span>
              )}
            </button>
          )}

          {showOrders && (
            <button
              type="button"
              onClick={onOpenOrders}
              aria-label={dict.header.orders}
              className={`relative h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isDark
                  ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                  : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
              }`}
            >
              <Package className="w-4 h-4" />
              <span className="hidden lg:inline">{dict.header.orders}</span>
              {ordersCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {ordersCount}
                </span>
              )}
            </button>
          )}

          {showCart && (
            <button
              type="button"
              onClick={onOpenCart}
              style={{ backgroundColor: accent }}
              className="relative h-9 px-3 rounded-xl hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{dict.header.cart}</span>
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/20 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
