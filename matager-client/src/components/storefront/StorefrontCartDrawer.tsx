"use client";

import React, { useEffect, useState } from "react";
import { X, ShoppingBag, Plus, Minus, Trash2, Tag, ArrowRight, Truck } from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import { getStorefrontVatRate } from "./storefront-service";
import type { StorefrontStore, UniversalCart } from "./types";

interface StorefrontCartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  store?: StorefrontStore;
  cart: UniversalCart;
  currency: string;
  promoCode: string;
  promoDiscount: number;
  promoMessage: string;
  onApplyPromo: (code: string) => Promise<void>;
  onClearPromo: () => void;
  onUpdateQty: (storeId: string, sku: string, delta: number) => void;
  onRemoveItem: (storeId: string, sku: string) => void;
  onProceedToCheckout: () => void;
}

export function StorefrontCartDrawer({
  isOpen,
  onClose,
  isDark,
  isAr,
  store,
  cart,
  currency,
  promoCode,
  promoDiscount,
  promoMessage,
  onApplyPromo,
  onClearPromo,
  onUpdateQty,
  onRemoveItem,
  onProceedToCheckout,
}: StorefrontCartDrawerProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const locale = isAr ? "ar" : "en";
  const [promoInput, setPromoInput] = useState(promoCode);
  const [applyingPromo, setApplyingPromo] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isOpen && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const groups = Object.entries(cart).filter(([, g]) => g.items.length > 0);
  const activeGroup = store?.id ? cart[store.id] : undefined;
  const subtotal = activeGroup
    ? activeGroup.subtotal
    : groups.reduce((s, [, g]) => s + g.subtotal, 0);
  const effectiveDiscount = Math.min(subtotal, promoDiscount);
  const taxable = Math.max(0, subtotal - effectiveDiscount);
  const vatRate = getStorefrontVatRate(currency, store?.taxRate);
  const vatAmount = Math.round(taxable * vatRate);
  const grandTotal = taxable + vatAmount;

  const freeShippingThreshold = store?.fulfillmentConfig?.freeShippingThreshold || 0;
  const freeShippingRemaining =
    freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - taxable) : 0;
  const freeShippingPct =
    freeShippingThreshold > 0 ? Math.min(100, Math.round((taxable / freeShippingThreshold) * 100)) : 0;

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim() || applyingPromo) return;
    setApplyingPromo(true);
    try {
      await onApplyPromo(promoInput.trim());
    } finally {
      setApplyingPromo(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.cart.title}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div onClick={onClose} className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm" />
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="relative z-10 w-full max-w-md h-full flex flex-col border-s border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-pop)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[var(--store-accent,var(--color-primary-light))]" />
            <h2 className="font-heading text-sm font-semibold">{dict.cart.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-2 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free Shipping Progress Bar */}
        {freeShippingThreshold > 0 && groups.length > 0 && (
          <div
            className={`px-5 py-3 border-b text-xs space-y-1.5 ${
              isDark ? "bg-white/[0.02] border-white/[0.06]" : "bg-[var(--color-status-blue-bg)] border-[var(--color-border)]"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <Truck className="w-3.5 h-3.5 text-[var(--color-status-green)] shrink-0" />
              <span>
                {freeShippingRemaining === 0
                  ? dict.cart.freeShippingUnlocked
                  : dict.cart.freeShippingRemaining.replace(
                      "{amount}",
                      formatStorefrontPrice(freeShippingRemaining, currency, locale),
                    )}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                style={{ width: `${freeShippingPct}%` }}
                className="h-full bg-[var(--color-status-green-solid)] transition-all duration-300"
              />
            </div>
          </div>
        )}

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {groups.length === 0 ? (
            <div className="py-20 text-center space-y-3 opacity-65">
              <ShoppingBag className="w-10 h-10 mx-auto" />
              <p className="text-sm font-bold">{dict.cart.emptyTitle}</p>
              <p className="text-xs max-w-xs mx-auto">{dict.cart.emptyDesc}</p>
            </div>
          ) : (
            groups.map(([storeId, grp]) => (
              <div key={storeId} className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-55">
                  {grp.name}
                </p>
                {grp.items.map((item) => (
                  <div
                    key={item.sku}
                    className={`p-3 rounded-2xl border flex gap-3 ${
                      isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                    }`}
                  >
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[var(--color-surface-elevated)]"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold line-clamp-2">
                          {isAr && item.nameAr ? item.nameAr : item.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(storeId, item.sku)}
                          aria-label="Remove item"
                          className="p-1 rounded-lg opacity-50 hover:opacity-100 hover:text-[var(--color-status-red)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {(item.size || item.color) && (
                        <p className="text-[10px] opacity-60">
                          {[item.color, item.size].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-black text-[var(--store-accent,#0877da)] tabular-nums">
                          {formatStorefrontPrice(item.price * item.qty, item.currency, locale)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => onUpdateQty(storeId, item.sku, -1)}
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                              isDark ? "border-white/15 hover:bg-white/10" : "border-[var(--color-border)]"
                            }`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => onUpdateQty(storeId, item.sku, 1)}
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                              isDark ? "border-white/15 hover:bg-white/10" : "border-[var(--color-border)]"
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        {/* Footer Totals & Promo */}
        {groups.length > 0 && (
          <div
            className={`p-5 border-t space-y-3.5 ${
              isDark ? "border-white/[0.08] bg-[#0b0e15]" : "border-[var(--color-border)] bg-[var(--color-canvas)]"
            }`}
          >
            {/* Promo Form */}
            <form onSubmit={handlePromoSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder={dict.cart.promoPlaceholder}
                  aria-label={dict.cart.promoPlaceholder}
                  className={`w-full h-9 ps-8 pe-3 rounded-xl text-xs border focus:outline-none focus:border-[var(--store-accent,#0877da)] ${
                    isDark
                      ? "bg-white/[0.04] border-white/10 text-white"
                      : "bg-white border-[var(--color-border)] text-[var(--color-text-primary)]"
                  }`}
                />
              </div>
              {promoCode ? (
                <button
                  type="button"
                  onClick={() => {
                    setPromoInput("");
                    onClearPromo();
                  }}
                  className="h-9 px-3 rounded-xl border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-bold"
                >
                  {dict.cart.removePromo}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={applyingPromo || !promoInput.trim()}
                  className="h-9 px-4 rounded-xl bg-[var(--store-accent,#0877da)] text-white text-xs font-bold disabled:opacity-50"
                >
                  {dict.cart.applyPromo}
                </button>
              )}
            </form>
            {promoMessage && (
              <p className={`text-[11px] font-semibold ${promoCode ? "text-[var(--color-status-green)]" : "text-[var(--color-status-red)]"}`}>
                {promoMessage}
              </p>
            )}

            {/* Totals */}
            <div className="space-y-1 text-xs">
              <div className="flex justify-between opacity-75">
                <span>{dict.cart.subtotal}</span>
                <span className="tabular-nums">{formatStorefrontPrice(subtotal, currency, locale)}</span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-[var(--color-status-green)] font-semibold">
                  <span>{dict.cart.discount}</span>
                  <span className="tabular-nums">
                    -{formatStorefrontPrice(effectiveDiscount, currency, locale)}
                  </span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex justify-between opacity-75">
                  <span>{dict.cart.estimatedVat}</span>
                  <span className="tabular-nums">{formatStorefrontPrice(vatAmount, currency, locale)}</span>
                </div>
              )}
              <div className="flex justify-between opacity-65">
                <span>{dict.checkout.shippingFee}</span>
                <span>{dict.cart.shippingCalculated}</span>
              </div>
              <div className="flex justify-between text-sm font-black pt-2 border-t border-white/10">
                <span>{dict.cart.total}</span>
                <span className="text-[var(--store-accent,#0877da)] tabular-nums">
                  {formatStorefrontPrice(grandTotal, currency, locale)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full h-11 rounded-xl bg-[var(--color-primary)] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-2"
            >
              <span>{dict.cart.checkout}</span>
              <ArrowRight className={`w-4 h-4 ${isAr ? "rotate-180" : ""}`} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
