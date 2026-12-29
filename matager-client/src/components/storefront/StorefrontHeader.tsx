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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]";

const toolBtn = `relative w-9 h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] flex items-center justify-center hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] active:translate-y-px transition-[background-color,border-color,color] duration-150 ${focusRing}`;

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

  const accent = store.storefrontConfig?.brandColor || "var(--color-primary)";

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-canvas)_90%,transparent)] backdrop-blur-xl">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
        {/* Store Brand & Optional Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          {showStoreSwitcher ? (
            <button
              type="button"
              onClick={onOpenStoreSwitcher}
              aria-label={dict.header.switchStore}
              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] transition-colors min-w-0 ${focusRing}`}
            >
              <div
                style={{ backgroundColor: accent }}
                className="w-8 h-8 rounded-md text-white flex items-center justify-center shrink-0 overflow-hidden"
              >
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
                ) : (
                  <Store className="w-4 h-4" />
                )}
              </div>
              <div className="text-start min-w-0 hidden sm:block">
                <p className="text-xs font-semibold truncate max-w-[160px] leading-tight text-[var(--color-text-primary)]">
                  {store.name}
                </p>
                <p className="text-[10px] truncate text-[var(--color-text-muted)]">
                  {store.category || dict.header.onlineStore}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
            </button>
          ) : (
            <Link
              href={`/store/${encodeURIComponent(storeSlug)}`}
              className={`flex items-center gap-2.5 min-w-0 rounded-md ${focusRing}`}
            >
              <div
                style={{ backgroundColor: accent }}
                className="w-8 h-8 rounded-md text-white flex items-center justify-center shrink-0 overflow-hidden"
              >
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
                ) : (
                  <Store className="w-4 h-4" />
                )}
              </div>
              <span className="text-sm font-heading font-bold truncate max-w-[160px] text-[var(--color-text-primary)]">
                {store.name}
              </span>
            </Link>
          )}
        </div>

        {/* Bilingual Search Input with Instant Autocomplete */}
        {showSearch && (
          <div ref={searchWrapRef} className="order-last sm:order-none basis-full sm:basis-auto sm:flex-1 sm:max-w-md relative">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none text-[var(--color-text-muted)]"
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
              className="w-full h-10 rounded-md text-base sm:text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] ps-9 pe-8 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] hover:border-[var(--color-border-hover)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  setSuggestOpen(false);
                }}
                aria-label={dict.header.clearSearch}
                className={`absolute top-1/2 -translate-y-1/2 end-2 p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] ${focusRing}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {suggestOpen && normQ.length >= 1 && (
              <div className="absolute top-full mt-2 inset-x-0 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-pop)] overflow-hidden z-50">
                {instantProducts.length === 0 && instantCategories.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--color-text-muted)] text-center">{dict.header.noSuggestions}</p>
                ) : (
                  <div className="divide-y divide-[var(--color-border-subtle)]">
                    {instantCategories.length > 0 && (
                      <div className="p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--color-text-muted)] px-2 mb-1.5">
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
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-border)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {instantProducts.length > 0 && (
                      <div className="p-2">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--color-text-muted)] px-2 mb-1">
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
                            className={`w-full flex items-center gap-3 p-2 rounded-md text-start transition-colors hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                          >
                            <img
                              src={p.image}
                              alt={p.title}
                              className="w-9 h-9 rounded object-cover shrink-0 bg-[var(--color-surface-elevated)]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate text-[var(--color-text-primary)]">
                                {isAr && p.nameAr ? p.nameAr : p.title}
                              </p>
                              <p className="text-[11px] font-semibold text-[var(--color-primary-light)]">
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
            className={`h-9 px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold text-[var(--color-text-secondary)] flex items-center gap-1 hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] transition-[background-color,border-color,color] duration-150 ${focusRing}`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{isAr ? dict.header.switchToEn : dict.header.switchToAr}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className={toolBtn}
          >
            {isDark ? <Sun className="w-4 h-4 text-[var(--color-status-amber)]" /> : <Moon className="w-4 h-4 text-[var(--color-text-secondary)]" />}
          </button>

          <Link
            href={`/store/${encodeURIComponent(storeSlug)}/account`}
            aria-label={dict.header.account}
            className={toolBtn}
          >
            <User className="w-4 h-4" />
          </Link>

          {showFavorites && (
            <button
              type="button"
              onClick={onToggleFavoritesOnly}
              aria-label={dict.header.favorites}
              className={`relative w-9 h-9 rounded-md border flex items-center justify-center transition-[background-color,border-color,color] duration-150 ${focusRing} ${showFavoritesOnly
                  ? "bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)]"
                }`}
            >
              <Heart className={`w-4 h-4 ${showFavoritesOnly ? "fill-current" : ""}`} />
              {favoritesCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--color-status-red)] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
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
              className={`relative h-9 px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-secondary)] flex items-center gap-1.5 hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] transition-[background-color,border-color,color] duration-150 ${focusRing}`}
            >
              <Package className="w-4 h-4" />
              <span className="hidden lg:inline">{dict.header.orders}</span>
              {ordersCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--color-status-green)] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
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
              className={`relative h-9 px-3 rounded-md hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-[filter,transform] active:translate-y-px ${focusRing}`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{dict.header.cart}</span>
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/20 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}