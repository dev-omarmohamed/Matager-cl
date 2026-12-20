"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Package, Search, Truck, CheckCircle2, Clock, Home } from "lucide-react";
import { useTheme } from "@/theme/useTheme";
import { useDashboardLanguage } from "@/lib/i18n";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import {
  cancelCustomerOrder,
  submitReturnRequest,
  trackLiveOrder,
} from "@/components/storefront/storefront-service";

export default function StoreOrderTrackingPage() {
  const params = useParams<{ storeSlug: string }>();
  const searchParams = useSearchParams();
  const storeSlug = params?.storeSlug || "store";
  const initialOrder = searchParams.get("order") || searchParams.get("track") || "";

  const { theme } = useTheme();
  const isDark = theme !== "light";
  const { locale } = useDashboardLanguage();
  const isAr = locale === "ar";
  const dict = getStorefrontDict(isAr ? "ar" : "en");

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [showReturnForm, setShowReturnForm] = useState(false);

  const performLookup = async (num: string, ph?: string) => {
    if (!num.trim()) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await trackLiveOrder(num.trim(), { phone: ph?.trim() || undefined });
      setOrder(res);
    } catch (err: any) {
      setOrder(null);
      setError(err?.message || (isAr ? "لم يتم العثور على الطلب" : "Order not found"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrder) {
      void performLookup(initialOrder);
    }
  }, [initialOrder]);

  const statusSteps = [
    { key: "PENDING", label: dict.orders.statusPending, icon: Clock },
    { key: "ACCEPTED", label: dict.orders.statusAccepted, icon: Package },
    { key: "SHIPPED", label: dict.orders.statusShipped, icon: Truck },
    { key: "DELIVERED", label: dict.orders.statusDelivered, icon: Home },
  ];

  const currentIdx = order
    ? ["PENDING", "ACCEPTED", "SHIPPED", "DELIVERED"].indexOf(
        String(order.status || "").toUpperCase() === "COMPLETED"
          ? "DELIVERED"
          : String(order.status || "").toUpperCase(),
      )
    : -1;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`min-h-screen py-10 px-4 ${
        isDark ? "bg-[var(--color-canvas)] text-white" : "bg-[var(--color-canvas)] text-[var(--color-text-primary)]"
      }`}
    >
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href={`/store/${encodeURIComponent(storeSlug)}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--store-accent,#0877da)] hover:underline"
        >
          <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
          <span>{dict.cart.continueShopping}</span>
        </Link>

        <div
          className={`rounded-3xl border p-6 space-y-4 ${
            isDark ? "bg-[var(--color-surface)] border-white/10" : "bg-white border-[var(--color-border)]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[var(--store-accent,#0877da)]" />
            <h1 className="text-lg font-black">{dict.orders.title}</h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void performLookup(orderNumber, phone);
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder={dict.orders.lookupPlaceholder}
              className={`h-10 px-3 rounded-xl text-xs border ${
                isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
              }`}
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={dict.orders.phonePlaceholder}
              className={`h-10 px-3 rounded-xl text-xs border ${
                isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
              }`}
            />
            <button
              type="submit"
              disabled={loading}
              className="h-10 rounded-xl bg-[var(--store-accent,#0877da)] text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              <span>{dict.orders.lookupCta}</span>
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-semibold">
              {error}
            </div>
          )}
          {message && (
            <div className="p-3 rounded-xl bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)] text-xs font-semibold">
              {message}
            </div>
          )}

          {order && (
            <div className="pt-4 border-t border-white/10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-[var(--store-accent,#0877da)]">{order.orderNumber}</p>
                  <p className="text-xs opacity-65">
                    {order.paymentMethod} · {order.paymentStatus}
                    {order.estimatedDelivery ? ` · ${order.estimatedDelivery}` : ""}
                  </p>
                </div>
                <div className="text-end">
                  <p className="text-base font-black">
                    {formatStorefrontPrice(order.totalAmount, order.currency, isAr ? "ar" : "en")}
                  </p>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary)] text-[var(--store-accent,#0877da)] text-[11px] font-bold">
                    {order.status}
                  </span>
                </div>
              </div>

              {currentIdx >= 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {statusSteps.map((s, idx) => {
                    const Icon = s.icon;
                    const reached = currentIdx >= idx;
                    return (
                      <div key={s.key} className="flex flex-col items-center gap-1.5 text-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                            reached
                              ? "bg-[var(--store-accent,#0877da)] border-[var(--store-accent,#0877da)] text-white"
                              : "border-white/15 opacity-40"
                          }`}
                        >
                          {reached && idx < currentIdx ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Icon className="w-4 h-4" />
                          )}
                        </div>
                        <span className="text-[11px] font-semibold">{s.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-1.5 text-xs border-t border-white/10 pt-3">
                {(order.items || []).map((it: any, idx: number) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {it.quantity}× {it.nameSnapshot}
                    </span>
                    <span className="font-bold">
                      {formatStorefrontPrice(it.total, order.currency, isAr ? "ar" : "en")}
                    </span>
                  </div>
                ))}
              </div>

              {["PENDING", "ACCEPTED"].includes(String(order.status).toUpperCase()) && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await cancelCustomerOrder(storeSlug, order.orderNumber, {
                        customerPhone: phone.trim() || undefined,
                      });
                      setMessage(isAr ? "تم إلغاء الطلب بنجاح." : "Order cancelled successfully.");
                      void performLookup(order.orderNumber, phone);
                    } catch (err: any) {
                      setError(
                        err?.message ||
                          (isAr
                            ? "أدخل رقم الهاتف المسجل في الطلب للتحقق قبل الإلغاء."
                            : "Enter the phone number used on the order to verify cancellation."),
                      );
                    }
                  }}
                  className="px-4 py-2 rounded-xl border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-bold hover:bg-[var(--color-status-red-bg)]"
                >
                  {dict.orders.cancelOrder}
                </button>
              )}

              {["DELIVERED", "COMPLETED"].includes(String(order.status).toUpperCase()) && (
                <div className="space-y-2">
                  {!showReturnForm ? (
                    <button
                      type="button"
                      onClick={() => setShowReturnForm(true)}
                      className="px-4 py-2 rounded-xl border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)] text-xs font-bold"
                    >
                      {dict.orders.requestReturn}
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder={dict.orders.returnReason}
                        className="flex-1 h-9 px-3 rounded-xl text-xs bg-white/[0.04] border border-white/15"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await submitReturnRequest(storeSlug, order.orderNumber, {
                              items: (order.items || []).map((i: any) => ({
                                productId: i.productId || "item",
                                nameSnapshot: i.nameSnapshot,
                                quantity: i.quantity,
                              })),
                              reason: returnReason.trim() || "Customer return request",
                              customerPhone: phone.trim() || undefined,
                            });
                            setShowReturnForm(false);
                            setMessage(dict.orders.returnSubmitted);
                          } catch (err: any) {
                            setError(err?.message || "Failed to submit return request");
                          }
                        }}
                        className="h-9 px-4 rounded-xl bg-[var(--color-status-amber-solid)] text-black text-xs font-black"
                      >
                        {dict.orders.requestReturn}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
