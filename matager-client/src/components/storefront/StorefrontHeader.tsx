"use client";

import React from "react";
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
} from "lucide-react";
import type { StorefrontStore } from "./types";

interface StorefrontHeaderProps {
  store: StorefrontStore;
  isDark: boolean;
  isAr: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  favoritesCount: number;
  ordersCount: number;
  showFavoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenStoreSwitcher: () => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
}

export function StorefrontHeader({
  store,
  isDark,
  isAr,
  searchQuery,
  onSearchChange,
  cartCount,
  favoritesCount,
  ordersCount,
  showFavoritesOnly,
  onToggleFavoritesOnly,
  onOpenCart,
  onOpenOrders,
  onOpenStoreSwitcher,
  onToggleTheme,
  onToggleLocale,
}: StorefrontHeaderProps) {
  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors ${
        isDark
          ? "bg-[#050608]/90 border-white/[0.08] text-white"
          : "bg-white/90 border-slate-200 text-slate-900"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Store Brand & Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenStoreSwitcher}
            className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border transition-colors min-w-0 ${
              isDark
                ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]"
                : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0052FF] to-[#0083FE] text-white flex items-center justify-center shrink-0 overflow-hidden">
              {store.logoUrl ? (
                <img src={store.logoUrl} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                <Store className="w-4 h-4" />
              )}
            </div>
            <div className="text-start min-w-0 hidden sm:block">
              <p className="text-xs font-bold truncate max-w-[160px] leading-tight">{store.name}</p>
              <p className={`text-[10px] truncate ${isDark ? "text-white/50" : "text-slate-500"}`}>
                {store.category || (isAr ? "متجر إلكتروني" : "Online Store")}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
          </button>
        </div>

        {/* Search Input */}
        <div className="flex-1 max-w-md relative">
          <Search
            className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
              isAr ? "right-3" : "left-3"
            } ${isDark ? "text-white/40" : "text-slate-400"}`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={isAr ? "ابحث عن المنتجات، العلامات، الفئات..." : "Search products, brands, categories..."}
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
              onClick={() => onSearchChange("")}
              aria-label={isAr ? "مسح البحث" : "Clear search"}
              className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-md opacity-60 hover:opacity-100 ${
                isAr ? "left-2" : "right-2"
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Actions */}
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
            <span className="hidden md:inline">{isAr ? "EN" : "عربي"}</span>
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

          <button
            type="button"
            onClick={onToggleFavoritesOnly}
            aria-label={isAr ? "المفضلة" : "Favorites"}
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
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {favoritesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenOrders}
            aria-label={isAr ? "طلباتي" : "My Orders"}
            className={`relative h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isDark
                ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09]"
                : "bg-slate-100 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            <Package className="w-4 h-4" />
            <span className="hidden lg:inline">{isAr ? "طلباتي" : "Orders"}</span>
            {ordersCount > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
                {ordersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative h-9 px-3 rounded-xl bg-gradient-to-r from-[#0052FF] to-[#0083FE] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-blue-500/25 transition-all active:scale-95"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">{isAr ? "السلة" : "Cart"}</span>
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/20 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          </button>

          <Link
            href="/"
            className={`hidden xl:inline-flex items-center text-[11px] font-semibold px-2.5 h-9 rounded-xl border transition-colors ${
              isDark
                ? "border-white/[0.08] text-white/60 hover:text-white"
                : "border-slate-200 text-slate-600 hover:text-slate-900"
            }`}
          >
            Matager
          </Link>
        </div>
      </div>
    </header>
  );
}
