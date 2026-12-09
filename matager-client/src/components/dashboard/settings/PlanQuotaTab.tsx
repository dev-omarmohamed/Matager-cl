"use client";

import React, { useEffect, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { apiClient } from "@/lib/api-client";
import { useDash } from "@/lib/useDash";
import { TONES } from "../ui/tones";
import { divider, eyebrow } from "../ui/styles";

interface SubscriptionEntry {
  id: string;
  planId?: string;
  billingCycle?: string;
  status?: string;
  price?: number;
  currency?: string;
  posCount?: number;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
}

export const PlanQuotaTab: React.FC = () => {
  const { tr } = useDash();
  const {
    storeId,
    storeRecord,
    storeConfig,
    subscription,
    posNodes,
    branches,
    teamMembers,
    products,
  } = useStoreOwnerData();

  const [history, setHistory] = useState<SubscriptionEntry[]>([]);

  useEffect(() => {
    if (!storeId) return;
    apiClient
      .get<SubscriptionEntry[]>(`/subscriptions/store/${encodeURIComponent(storeId)}`)
      .then((res) => setHistory(Array.isArray(res) ? res : []))
      .catch(() => setHistory([]));
  }, [storeId]);

  const currency = subscription.currency || storeConfig.currency || "EGP";
  const planName = String(subscription.plan_id || storeConfig.plan || "Starter").toUpperCase();
  const status = String(subscription.status || storeConfig.status || "Active");

  const maxPos = Math.max(1, Number(storeRecord?.posCount || 6));
  const maxTeam = Math.max(6, Number(storeRecord?.maxTeamSeats || 15));

  const meters = [
    {
      label: tr("POS Cashier Terminals", "نقاط بيع الكاشير"),
      used: posNodes.length,
      limit: maxPos,
      icon: "bi-pc-display",
    },
    {
      label: tr("Team Members & Cashiers", "أعضاء الفريق والكاشير"),
      used: teamMembers.length,
      limit: maxTeam,
      icon: "bi-people",
    },
    {
      label: tr("Physical Branches", "الفروع الفعلية"),
      used: branches.length,
      limit: Math.max(branches.length, maxPos),
      icon: "bi-building",
    },
    {
      label: tr("Active Catalog Products", "المنتجات النشطة بالكتالوج"),
      used: products.length,
      limit: 1000,
      icon: "bi-box-seam",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Current Plan Summary */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className={eyebrow}>{tr("Active Merchant Subscription", "الاشتراك الحالي للتاجر")}</p>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">{planName}</h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${TONES.green.box} ${TONES.green.text}`}
            >
              {status}
            </span>
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">
            {subscription.end_date
              ? tr(`Renews / ends on ${String(subscription.end_date).slice(0, 10)}`, `يتجدد / ينتهي في ${String(subscription.end_date).slice(0, 10)}`)
              : tr("Managed via Matager Billing", "مُدار عبر فواتير ماتجر")}
          </p>
        </div>

        <div className="text-end">
          <p className="text-xl font-bold font-mono text-[var(--color-text-primary)]">
            {Number(subscription.price || 0).toLocaleString()} {currency}
          </p>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {tr("Server-verified tier pricing", "تسعير الباقة المعتمد من الخادم")}
          </p>
        </div>
      </div>

      {/* Resource Quotas */}
      <div className="grid gap-3 sm:grid-cols-2">
        {meters.map((m) => {
          const pct = Math.min(100, Math.round((m.used / Math.max(1, m.limit)) * 100));
          return (
            <div
              key={m.label}
              className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold text-[var(--color-text-primary)]">
                  <i className={`bi ${m.icon} text-[var(--color-primary-light)]`} aria-hidden="true" />
                  {m.label}
                </span>
                <span className="text-xs font-mono font-bold text-[var(--color-text-secondary)]">
                  {m.used} / {m.limit}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    pct >= 90 ? "bg-[var(--color-status-red)]" : "bg-[var(--color-primary-light)]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Subscription History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
          <div className={`px-4 py-3 border-b ${divider}`}>
            <p className={eyebrow}>{tr("Subscription Ledger", "سجل الاشتراكات")}</p>
          </div>
          <ul className={`divide-y ${divider}`}>
            {history.map((sub) => (
              <li key={sub.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[var(--color-text-primary)]">
                    {String(sub.planId || "Plan").toUpperCase()} · {sub.billingCycle || "monthly"}
                  </p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    {sub.posCount ? `${sub.posCount} POS · ` : ""}
                    {sub.createdAt ? new Date(sub.createdAt).toLocaleDateString() : ""}
                  </p>
                </div>
                <div className="text-end">
                  <p className="font-mono font-bold text-[var(--color-text-primary)]">
                    {Number(sub.price || 0).toLocaleString()} {sub.currency || currency}
                  </p>
                  <p className="text-[10px] text-[var(--color-status-green)] font-semibold">
                    {sub.status || "ACTIVE"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
