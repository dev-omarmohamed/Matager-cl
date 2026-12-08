"use client";

import React, { useState } from "react";
import { X, ShoppingBag, Plus, Minus, Trash2, Tag, ArrowRight, Loader2 } from "lucide-react";
import type { UniversalCart } from "./types";
import { getStorefrontVatRate } from "./storefront-service";

interface StorefrontCartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  cart: UniversalCart;
  currency: string;
  promoCode: string;
  promoDiscount: number;
  promoMessage: string;
  onApplyPromo: (code: string) => Promise<void>;
  onClearPromo: () => void;
  onUpdateQty: (storeId: string, itemSku: string, delta: number) => void;
  onRemoveItem: (storeId: string, itemSku: string) => void;
  onProceedToCheckout: () => void;
}

export function StorefrontCartDrawer({
  isOpen,
  onClose,
  isDark,
  isAr,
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
  const [promoInput, setPromoInput] = useState(promoCode);
  const [checkingPromo, setCheckingPromo] = useState(false);

  if (!isOpen) return null;

  const storeEntries = Object.entries(cart);
  const subtotal = storeEntries.reduce((sum, [, grp]) => sum + grp.subtotal, 0);
  const effectiveDiscount = Math.min(subtotal, promoDiscount);
  const taxable = Math.max(0, subtotal - effectiveDiscount);
  const vatRate = getStorefrontVatRate(currency);
  const vatAmount = Math.round(taxable * vatRate);
  const total = taxable + vatAmount;

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setCheckingPromo(true);
    try {
      await onApplyPromo(promoInput.trim());
    } finally {
      setCheckingPromo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
      />
      <aside
        className={`relative z-10 w-full max-w-md h-full flex flex-col border-s shadow-2xl ${
          isDark
            ? "bg-[#080a0f] border-white/[0.1] text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between ${
            isDark ? "border-white/[0.08]" : "border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0083FE]" />
            <div>
              <h2 className="text-sm font-bold">{isAr ? "سلة التسوق السريعة" : "FastCart"}</h2>
              <p className="text-[11px] opacity-55">
                {storeEntries.length} {isAr ? "متجر" : storeEntries.length === 1 ? "store" : "stores"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            className="p-2 rounded-xl hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {storeEntries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3 opacity-60 py-16">
              <ShoppingBag className="w-10 h-10" />
              <p className="text-sm font-bold">{isAr ? "سلة التسوق فارغة" : "Your cart is empty"}</p>
              <p className="text-xs max-w-xs">
                {isAr
                  ? "أضف المنتجات التي تعجبك للبدء في الطلب."
                  : "Browse the store and add items to get started."}
              </p>
            </div>
          ) : (
            storeEntries.map(([storeId, group]) => (
              <div
                key={storeId}
                className={`rounded-2xl border p-3.5 space-y-3 ${
                  isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#0083FE]">{group.name}</span>
                  <span>
                    {group.subtotal.toLocaleString()} {group.currency}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {group.items.map((item) => (
                    <div
                      key={item.sku}
                      className={`flex gap-3 p-2.5 rounded-xl border ${
                        isDark ? "bg-black/30 border-white/[0.06]" : "bg-white border-slate-200"
                      }`}
                    >
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 bg-black/30"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold truncate">{item.title}</p>
                        {(item.size || item.color) && (
                          <p className="text-[10px] opacity-60">
                            {[item.size, item.color].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <p className="text-xs font-bold text-[#0083FE] mt-1">
                          {(item.price * item.qty).toLocaleString()} {item.currency}
                        </p>
                      </div>

                      <div className="flex flex-col items-end justify-between">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(storeId, item.sku)}
                          aria-label={isAr ? "حذف" : "Remove"}
                          className="p-1 text-rose-400 hover:bg-rose-500/10 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(storeId, item.sku, -1)}
                            className={`w-6 h-6 rounded-md border flex items-center justify-center ${
                              isDark ? "border-white/15 hover:bg-white/10" : "border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold w-5 text-center tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(storeId, item.sku, 1)}
                            className={`w-6 h-6 rounded-md border flex items-center justify-center ${
                              isDark ? "border-white/15 hover:bg-white/10" : "border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Promo & Summary Footer */}
        {storeEntries.length > 0 && (
          <div
            className={`p-5 border-t space-y-4 ${
              isDark ? "border-white/[0.08] bg-[#06080d]" : "border-slate-200 bg-slate-50"
            }`}
          >
            <form onSubmit={handlePromoSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={isAr ? "كود الخصم..." : "Promo code..."}
                  className={`w-full h-9 pl-8 pr-3 rounded-xl text-xs border focus:outline-none focus:border-[#0083FE] ${
                    isDark
                      ? "bg-white/[0.04] border-white/[0.1] text-white"
                      : "bg-white border-slate-300 text-slate-900"
                  }`}
                />
              </div>
              {promoDiscount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPromoInput("");
                    onClearPromo();
                  }}
                  className="px-3 h-9 rounded-xl border border-rose-500/30 text-rose-400 text-xs font-bold"
                >
                  {isAr ? "إزالة" : "Remove"}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={checkingPromo}
                  className="px-3.5 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-1"
                >
                  {checkingPromo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isAr ? "تطبيق" : "Apply"}
                </button>
              )}
            </form>
            {promoMessage && (
              <p className={`text-[11px] font-semibold ${promoDiscount > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {promoMessage}
              </p>
            )}

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between opacity-70">
                <span>{isAr ? "المجموع الفرعي" : "Subtotal"}</span>
                <span>
                  {subtotal.toLocaleString()} {currency}
                </span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-emerald-400 font-semibold">
                  <span>{isAr ? `خصم (${promoCode})` : `Discount (${promoCode})`}</span>
                  <span>
                    -{effectiveDiscount.toLocaleString()} {currency}
                  </span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex justify-between opacity-70">
                  <span>{isAr ? `ضريبة القيمة المضافة (${Math.round(vatRate * 100)}%)` : `VAT (${Math.round(vatRate * 100)}%)`}</span>
                  <span>
                    {vatAmount.toLocaleString()} {currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black pt-2 border-t border-white/10">
                <span>{isAr ? "الإجمالي" : "Total"}</span>
                <span className="text-[#0083FE]">
                  {total.toLocaleString()} {currency}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#0052FF] to-[#0083FE] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 active:scale-[0.98]"
            >
              <span>{isAr ? "إتمام الطلب" : "Proceed to Checkout"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
