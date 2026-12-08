"use client";

import React from "react";
import { X, Package, Clock, Truck, Home, CheckCircle2 } from "lucide-react";
import type { StorefrontOrder } from "./types";

interface StorefrontOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  orders: StorefrontOrder[];
  onCancelOrder: (orderId: string) => void;
}

const STEPS = [
  { key: "Pending", en: "Pending", ar: "قيد الانتظار", icon: Clock },
  { key: "Accepted", en: "Preparing", ar: "قيد التحضير", icon: Package },
  { key: "Shipped", en: "Shipped", ar: "قيد الشحن", icon: Truck },
  { key: "Delivered", en: "Delivered", ar: "تم التوصيل", icon: Home },
] as const;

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
  orders,
  onCancelOrder,
}: StorefrontOrdersModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className={`relative z-10 w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
          isDark
            ? "bg-[#090b10] border-white/[0.1] text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? "border-white/[0.08]" : "border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[#0083FE]" />
            <div>
              <h2 className="text-sm font-black">{isAr ? "طلباتي وتتبع الشحن" : "My Orders & Tracking"}</h2>
              <p className="text-[11px] opacity-55">
                {orders.length} {isAr ? "طلب" : orders.length === 1 ? "order" : "orders"}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/[0.08]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {orders.length === 0 ? (
            <div className="py-16 text-center space-y-2 opacity-60">
              <Package className="w-10 h-10 mx-auto" />
              <p className="text-sm font-bold">
                {isAr ? "لا توجد طلبات حتى الآن" : "No orders placed yet"}
              </p>
              <p className="text-xs">
                {isAr
                  ? "ستظهر جميع طلباتك هنا مع حالة التوصيل لحظة بلحظة."
                  : "Orders you place will appear here with real-time delivery status."}
              </p>
            </div>
          ) : (
            orders.map((ord) => {
              const stepIdx = statusIndex(ord.status);
              const isCancelled = ord.status.toLowerCase().includes("cancel");
              const canCancel = ord.status === "Pending" || ord.status === "Accepted";

              return (
                <div
                  key={ord.id}
                  className={`rounded-2xl border p-4 space-y-4 ${
                    isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-[#0083FE]">{ord.orderNumber}</p>
                      <p className="text-[11px] opacity-60">
                        {ord.storeName} · {new Date(ord.date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-sm font-black">
                        {ord.totalAmount.toLocaleString()} {ord.currency}
                      </p>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isCancelled
                            ? "bg-rose-500/15 text-rose-400"
                            : stepIdx === 3
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-blue-500/15 text-blue-400"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  </div>

                  {/* 4-Stop Timeline */}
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
                                  ? "bg-[#0083FE] border-[#0083FE] text-white"
                                  : isDark
                                    ? "bg-white/[0.04] border-white/10 text-white/35"
                                    : "bg-white border-slate-200 text-slate-400"
                              }`}
                            >
                              {reached && idx < stepIdx ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Icon className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <span className={`text-[10px] font-semibold ${reached ? "" : "opacity-45"}`}>
                              {isAr ? st.ar : st.en}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Line Items */}
                  <div className="space-y-1 text-xs border-t border-white/10 pt-3">
                    {ord.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between opacity-80">
                        <span className="truncate">
                          {it.qty}× {it.title}
                        </span>
                        <span className="font-semibold shrink-0">
                          {(it.price * it.qty).toLocaleString()} {ord.currency}
                        </span>
                      </div>
                    ))}
                  </div>

                  {canCancel && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onCancelOrder(ord.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 text-[11px] font-bold hover:bg-rose-500/10"
                      >
                        {isAr ? "إلغاء الطلب" : "Cancel Order"}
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
