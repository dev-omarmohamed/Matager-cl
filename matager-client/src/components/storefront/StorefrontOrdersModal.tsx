"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Package,
  Clock,
  Truck,
  Home,
  CheckCircle2,
  Search,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import {
  cancelCustomerOrder,
  submitReturnRequest,
  trackLiveOrder,
} from "./storefront-service";
import type { StorefrontOrder } from "./types";

interface StorefrontOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  storeId: string;
  initialTrackNumber?: string;
  orders: StorefrontOrder[];
  onCancelOrder: (orderId: string) => void;
  onUpdateOrderStatus?: (orderNumber: string, status: string, paymentStatus?: string) => void;
}

function statusIndex(status: string): number {
  const s = status.toLowerCase();
  if (s === "pending") return 0;
  if (s === "accepted" || s === "processing") return 1;
  if (s === "shipped") return 2;
  if (s === "delivered" || s === "completed") return 3;
  return -1;
}

export function StorefrontOrdersModal({
  isOpen,
  onClose,
  isDark,
  isAr,
  storeId,
  initialTrackNumber,
  orders,
  onCancelOrder,
  onUpdateOrderStatus,
}: StorefrontOrdersModalProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const locale = isAr ? "ar" : "en";

  const [lookupNumber, setLookupNumber] = useState(initialTrackNumber || "");
  const [lookupPhone, setLookupPhone] = useState("");
  const [trackedLive, setTrackedLive] = useState<any | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [returnOrderNumber, setReturnOrderNumber] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isOpen && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && initialTrackNumber) {
      setLookupNumber(initialTrackNumber);
      setLoadingLookup(true);
      trackLiveOrder(initialTrackNumber)
        .then((res) => {
          setTrackedLive(res);
          setLookupError(null);
        })
        .catch((err) => setLookupError(err?.message || "Order not found"))
        .finally(() => setLoadingLookup(false));
    }
  }, [isOpen, initialTrackNumber]);

  if (!isOpen) return null;

  const STEPS = [
    { key: "Pending", label: dict.orders.statusPending, icon: Clock },
    { key: "Accepted", label: dict.orders.statusAccepted, icon: Package },
    { key: "Shipped", label: dict.orders.statusShipped, icon: Truck },
    { key: "Delivered", label: dict.orders.statusDelivered, icon: Home },
  ];

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupNumber.trim()) return;
    setLoadingLookup(true);
    setLookupError(null);
    setActionMsg(null);
    try {
      const res = await trackLiveOrder(lookupNumber.trim(), {
        phone: lookupPhone.trim() || undefined,
      });
      setTrackedLive(res);
      onUpdateOrderStatus?.(res.orderNumber, res.status, res.paymentStatus);
    } catch (err: any) {
      setTrackedLive(null);
      setLookupError(err?.message || (isAr ? "لم يتم العثور على الطلب" : "Order not found"));
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleServerCancel = async (ord: StorefrontOrder) => {
    setActionMsg(null);
    try {
      await cancelCustomerOrder(ord.storeId || storeId, ord.orderNumber, {
        guestAccessToken: ord.guestAccessToken,
        customerPhone: ord.customerPhone,
      });
      onCancelOrder(ord.id);
      setActionMsg(isAr ? "تم إلغاء الطلب بنجاح وإعادة المخزون." : "Order cancelled successfully.");
    } catch (err: any) {
      setActionMsg(err?.message || (isAr ? "تعذر إلغاء الطلب." : "Unable to cancel order."));
    }
  };

  const handleReturnSubmit = async (ord: StorefrontOrder) => {
    if (!returnReason.trim()) return;
    try {
      await submitReturnRequest(ord.storeId || storeId, ord.orderNumber, {
        items: ord.items.map((it) => ({
          productId: it.id,
          nameSnapshot: it.title,
          quantity: it.qty,
        })),
        reason: returnReason.trim(),
        guestAccessToken: ord.guestAccessToken,
        customerPhone: ord.customerPhone,
      });
      setReturnOrderNumber(null);
      setReturnReason("");
      setActionMsg(dict.orders.returnSubmitted);
    } catch (err: any) {
      setActionMsg(err?.message || (isAr ? "تعذر إرسال طلب الإرجاع." : "Failed to submit return request."));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.orders.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div onClick={onClose} className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm" />
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="relative z-10 w-full max-w-2xl max-h-[88vh] flex flex-col rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-pop)] overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[var(--store-accent,var(--color-primary-light))]" />
            <h2 className="font-heading text-sm font-semibold">{dict.orders.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close orders"
            className="p-2 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Order Lookup Bar */}
        <form
          onSubmit={handleTrackLookup}
          className="px-6 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={lookupNumber}
            onChange={(e) => setLookupNumber(e.target.value)}
            placeholder={dict.orders.lookupPlaceholder}
            className="flex-1 min-w-[160px] h-9 px-3 rounded-[var(--radius-inputs)] text-xs bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
          />
          <input
            type="tel"
            value={lookupPhone}
            onChange={(e) => setLookupPhone(e.target.value)}
            placeholder={dict.orders.phonePlaceholder}
            className="w-40 h-9 px-3 rounded-[var(--radius-inputs)] text-xs bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
          />
          <button
            type="submit"
            disabled={loadingLookup}
            className="h-9 px-4 rounded-[var(--radius-buttons)] bg-[var(--store-accent,var(--color-primary))] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition-[filter]"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{dict.orders.lookupCta}</span>
          </button>
        </form>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {lookupError && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-semibold">
              {lookupError}
            </div>
          )}
          {actionMsg && (
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-badge-bg)] border border-[var(--color-badge-border)] text-[var(--color-badge-text)] text-xs font-semibold">
              {actionMsg}
            </div>
          )}

          {/* Live Tracked Order Result */}
          {trackedLive && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                isDark ? "bg-[color-mix(in_srgb,var(--store-accent,#2f5bff)_10%,transparent)] border-[color-mix(in_srgb,var(--store-accent,#2f5bff)_30%,transparent)]" : "bg-[var(--color-status-blue-bg)] border-[var(--color-primary-light)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-[var(--store-accent,#2f5bff)]">{trackedLive.orderNumber}</p>
                  <p className="text-[11px] opacity-70">
                    {trackedLive.paymentMethod} · {trackedLive.paymentStatus}
                    {trackedLive.estimatedDelivery ? ` · ${trackedLive.estimatedDelivery}` : ""}
                  </p>
                </div>
                <div className="text-end">
                  <p className="text-sm font-black">
                    {formatStorefrontPrice(trackedLive.totalAmount, trackedLive.currency, locale)}
                  </p>
                  <span className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--color-badge-bg)] border border-[var(--color-badge-border)] text-[var(--color-badge-text)] text-[10px] font-semibold">
                    {trackedLive.status}
                  </span>
                </div>
              </div>
              {trackedLive.trackingUrl && (
                <a
                  href={trackedLive.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-[var(--store-accent,#2f5bff)] underline"
                >
                  {isAr ? "تتبع الشحنة عبر شركة الشحن" : "Open Courier Tracking"}
                </a>
              )}
            </div>
          )}

          {orders.length === 0 && !trackedLive ? (
            <div className="py-16 text-center space-y-2 opacity-60">
              <Package className="w-10 h-10 mx-auto" />
              <p className="text-sm font-bold">{dict.orders.empty}</p>
            </div>
          ) : (
            orders.map((ord) => {
              const stepIdx = statusIndex(ord.status);
              const sUpper = ord.status.toUpperCase();
              const isCancelled = sUpper.includes("CANCEL");
              const canCancel = sUpper === "PENDING" || sUpper === "ACCEPTED";
              const canReturn = sUpper === "DELIVERED" || sUpper === "COMPLETED";

              return (
                <div
                  key={ord.id}
                  className={`rounded-2xl border p-4 space-y-4 ${
                    isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-[var(--store-accent,#2f5bff)]">{ord.orderNumber}</p>
                      <p className="text-[11px] opacity-60">
                        {ord.storeName} · {new Date(ord.date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-end flex items-center gap-2">
                      <button
                        type="button"
                        title="Refresh status"
                        onClick={async () => {
                          try {
                            const live = await trackLiveOrder(ord.orderNumber, {
                              token: ord.guestAccessToken,
                              phone: ord.customerPhone,
                            });
                            onUpdateOrderStatus?.(ord.orderNumber, live.status, live.paymentStatus);
                          } catch {}
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <div>
                        <p className="text-sm font-black tabular-nums">
                          {formatStorefrontPrice(ord.totalAmount, ord.currency, locale)}
                        </p>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isCancelled
                              ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                              : stepIdx === 3
                                ? "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                                : "bg-[var(--color-primary)] text-[var(--color-primary-light)]"
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!isCancelled && (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {STEPS.map((st, idx) => {
                        const Icon = st.icon;
                        const reached = stepIdx >= idx;
                        return (
                          <div key={st.key} className="flex flex-col items-center gap-1 text-center">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                                reached
                                  ? "bg-[var(--store-accent,#2f5bff)] border-[var(--store-accent,#2f5bff)] text-white"
                                  : isDark
                                    ? "bg-white/[0.04] border-white/10 text-white/35"
                                    : "bg-white border-[var(--color-border)] text-[var(--color-text-muted)]"
                              }`}
                            >
                              {reached && idx < stepIdx ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Icon className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <span className={`text-[10px] font-semibold ${reached ? "" : "opacity-45"}`}>
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-1 text-xs border-t border-white/10 pt-3">
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between opacity-80">
                        <span className="truncate">
                          {it.qty}× {it.title}
                        </span>
                        <span className="font-semibold shrink-0 tabular-nums">
                          {formatStorefrontPrice(it.price * it.qty, ord.currency, locale)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleServerCancel(ord)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-[11px] font-bold hover:bg-[var(--color-status-red-bg)]"
                      >
                        {dict.orders.cancelOrder}
                      </button>
                    )}
                    {canReturn && (
                      <button
                        type="button"
                        onClick={() => setReturnOrderNumber(ord.orderNumber)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)] text-[11px] font-bold hover:bg-[var(--color-status-amber-bg)] inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{dict.orders.requestReturn}</span>
                      </button>
                    )}
                  </div>

                  {returnOrderNumber === ord.orderNumber && (
                    <div className="pt-2 border-t border-white/10 flex gap-2">
                      <input
                        type="text"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder={dict.orders.returnReason}
                        className={`flex-1 h-9 px-3 rounded-xl text-xs border ${
                          isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-white border-[var(--color-border)]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleReturnSubmit(ord)}
                        className="h-9 px-4 rounded-xl bg-[var(--color-status-amber-solid)] text-black text-xs font-black"
                      >
                        {dict.orders.requestReturn}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
