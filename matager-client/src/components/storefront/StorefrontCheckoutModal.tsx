"use client";

import React, { useState } from "react";
import {
  X,
  Banknote,
  CreditCard,
  Wallet,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  Package,
} from "lucide-react";
import { validateStorefrontCheckout } from "@/lib/validation";
import { getStorefrontVatRate, submitStorefrontOrder } from "./storefront-service";
import type { StorefrontOrder, StorefrontStore, UniversalCart } from "./types";

interface StorefrontCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  store: StorefrontStore;
  cart: UniversalCart;
  promoCode: string;
  promoDiscount: number;
  onOrderComplete: (order: StorefrontOrder) => void;
  onOpenOrders: () => void;
}

export function StorefrontCheckoutModal({
  isOpen,
  onClose,
  isDark,
  isAr,
  store,
  cart,
  promoCode,
  promoDiscount,
  onOrderComplete,
  onOpenOrders,
}: StorefrontCheckoutModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Cash on Delivery" | "Card" | "Mobile Wallet">(
    "Cash on Delivery",
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StorefrontOrder | null>(null);

  if (!isOpen) return null;

  const flatItems = Object.values(cart).flatMap((grp) => grp.items);
  const totalItems = flatItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = Object.values(cart).reduce((sum, grp) => sum + grp.subtotal, 0);
  const effectiveDiscount = Math.min(subtotal, promoDiscount);
  const taxable = Math.max(0, subtotal - effectiveDiscount);
  const vatAmount = Math.round(taxable * getStorefrontVatRate(store.currency));
  const grandTotal = taxable + vatAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || totalItems === 0) return;

    const validation = validateStorefrontCheckout(
      {
        customerName,
        customerPhone,
        shippingAddress,
        itemsCount: totalItems,
      },
      isAr ? "ar" : "en",
    );
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors).find(Boolean);
      setErrorMsg(firstErr || (isAr ? "يرجى استكمال بيانات التوصيل" : "Please complete delivery details."));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await submitStorefrontOrder({
        storeKey: store.id,
        customerName,
        customerPhone,
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress,
        paymentMethod,
        promoCode: promoDiscount > 0 ? promoCode : undefined,
        locale: isAr ? "ar" : "en",
        items: flatItems.map((it) => ({
          productId: it.id,
          title: it.title,
          quantity: it.qty,
          unitPrice: it.price,
          size: it.size,
          color: it.color,
        })),
        fallbackTotal: grandTotal,
        currency: store.currency,
      });

      const orderRecord: StorefrontOrder = {
        id: result.orderId,
        orderNumber: result.orderNumber,
        date: new Date().toISOString(),
        status: "Pending",
        itemsCount: totalItems,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: shippingAddress.trim(),
        paymentMethod,
        subtotal,
        discountAmount: effectiveDiscount,
        taxAmount: vatAmount,
        totalAmount: result.totalAmount,
        currency: store.currency,
        storeId: store.id,
        storeName: store.name,
        items: flatItems.map((it) => ({
          id: it.id,
          title: it.title,
          qty: it.qty,
          price: it.price,
          size: it.size,
          color: it.color,
        })),
      };

      onOrderComplete(orderRecord);

      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }

      setConfirmedOrder(orderRecord);
    } catch (err: any) {
      setErrorMsg(err?.message || (isAr ? "تعذر إرسال الطلب." : "Failed to place order."));
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = `w-full h-10 px-3 rounded-xl text-xs border focus:outline-none focus:border-[#0083FE] ${
    isDark
      ? "bg-white/[0.04] border-white/[0.1] text-white placeholder:text-white/35"
      : "bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400"
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className={`relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border p-6 shadow-2xl ${
          isDark
            ? "bg-[#090b10] border-white/[0.1] text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-black">
              {confirmedOrder
                ? isAr
                  ? "تم تأكيد طلبك بنجاح"
                  : "Order Confirmed"
                : isAr
                  ? "إتمام الطلب"
                  : "Checkout"}
            </h2>
            <p className="text-[11px] opacity-55">{store.name}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            className="p-2 rounded-xl hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <p className="text-xs opacity-60">{isAr ? "رقم الطلب" : "Order Reference"}</p>
              <p className="text-lg font-black text-[#0083FE]">{confirmedOrder.orderNumber}</p>
            </div>
            <p className="text-xs opacity-70 max-w-sm mx-auto">
              {isAr
                ? `تم استلام طلبك بقيمة ${confirmedOrder.totalAmount.toLocaleString()} ${confirmedOrder.currency} وجاري تجهيزه.`
                : `Your order of ${confirmedOrder.totalAmount.toLocaleString()} ${confirmedOrder.currency} has been received and sent to ${store.name}.`}
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                  onOpenOrders();
                }}
                className="flex-1 h-10 rounded-xl bg-gradient-to-r from-[#0052FF] to-[#0083FE] text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Package className="w-4 h-4" />
                {isAr ? "تتبع الطلب" : "Track Order"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className={`flex-1 h-10 rounded-xl border text-xs font-bold ${
                  isDark ? "border-white/15 hover:bg-white/5" : "border-slate-300 hover:bg-slate-100"
                }`}
              >
                {isAr ? "متابعة التسوق" : "Continue Shopping"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold opacity-70 mb-1">
                  {isAr ? "الاسم الكامل *" : "Full Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isAr ? "أحمد محمد" : "Ahmed Mohamed"}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold opacity-70 mb-1">
                  {isAr ? "رقم الهاتف *" : "Phone Number *"}
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+20 100 000 0000"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold opacity-70 mb-1">
                {isAr ? "البريد الإلكتروني (اختياري لإيصال الطلب)" : "Email (optional for order receipt)"}
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold opacity-70 mb-1">
                {isAr ? "عنوان التوصيل بالتفصيل *" : "Delivery Address *"}
              </label>
              <input
                type="text"
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder={isAr ? "الشارع، المبنى، المنطقة، المدينة" : "Street, Building, District, City"}
                className={inputCls}
              />
            </div>

            {/* Payment Method */}
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold opacity-70">
                {isAr ? "طريقة الدفع" : "Payment Method"}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "Cash on Delivery", labelEn: "Cash (COD)", labelAr: "عند الاستلام", icon: Banknote },
                    { id: "Card", labelEn: "Card", labelAr: "بطاقة بنكية", icon: CreditCard },
                    { id: "Mobile Wallet", labelEn: "Wallet", labelAr: "محفظة إلكترونية", icon: Wallet },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                        active
                          ? "bg-[#0083FE]/15 border-[#0083FE] text-[#0083FE]"
                          : isDark
                            ? "bg-white/[0.03] border-white/[0.08] opacity-75 hover:opacity-100"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px] font-bold">{isAr ? m.labelAr : m.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Totals */}
            <div
              className={`rounded-2xl border p-4 space-y-1.5 text-xs ${
                isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="flex justify-between opacity-70">
                <span>
                  {isAr ? `المنتجات (${totalItems})` : `Items (${totalItems})`}
                </span>
                <span>
                  {subtotal.toLocaleString()} {store.currency}
                </span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-emerald-400 font-semibold">
                  <span>{isAr ? "الخصم" : "Discount"}</span>
                  <span>
                    -{effectiveDiscount.toLocaleString()} {store.currency}
                  </span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex justify-between opacity-70">
                  <span>{isAr ? "الضريبة" : "VAT"}</span>
                  <span>
                    {vatAmount.toLocaleString()} {store.currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black pt-2 border-t border-white/10">
                <span>{isAr ? "الإجمالي المستحق" : "Total Due"}</span>
                <span className="text-[#0083FE]">
                  {grandTotal.toLocaleString()} {store.currency}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || totalItems === 0}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#0052FF] to-[#0083FE] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? isAr
                    ? "جاري تأكيد الطلب..."
                    : "Placing Order..."
                  : isAr
                    ? `تأكيد الطلب · ${grandTotal.toLocaleString()} ${store.currency}`
                    : `Place Order · ${grandTotal.toLocaleString()} ${store.currency}`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
