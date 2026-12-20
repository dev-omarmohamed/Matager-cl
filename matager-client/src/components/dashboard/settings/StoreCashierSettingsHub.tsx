"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { buildCashierUrl, buildStorefrontUrl } from "@/config/routes";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDash } from "@/lib/useDash";
import { btnGhost, btnPrimary, focusRing, scrollNone } from "../ui/styles";
import { BusinessProfileTab } from "./BusinessProfileTab";
import { BranchesPosTab } from "./BranchesPosTab";
import { CashierPolicyTab } from "./CashierPolicyTab";
import { StorefrontDeliveryTab } from "./StorefrontDeliveryTab";
import { TeamRbacTab } from "./TeamRbacTab";
import { AdTrackingTab } from "./AdTrackingTab";
import { PlanQuotaTab } from "./PlanQuotaTab";
import { SecurityDevicesTab } from "./SecurityDevicesTab";
import { FeatureConfigPanel } from "../FeatureConfigPanel";

export type SettingsTabId =
  | "overview"
  | "profile"
  | "pos"
  | "cashier"
  | "storefront"
  | "team"
  | "access"
  | "tracking"
  | "security"
  | "plan";

interface SettingsTabMeta {
  id: SettingsTabId;
  icon: string;
  label: string;
  badge?: number;
}

export const StoreCashierSettingsHub: React.FC = () => {
  const { tr } = useDash();
  const { storeConfig, storeId, uid, branches, posNodes, teamMembers } = useStoreOwnerData();
  const [activeTab, setActiveTab] = useState<SettingsTabId>("overview");

  useEffect(() => {
    const onSelectTab = (event: Event) => {
      const detail = (event as CustomEvent<SettingsTabId>).detail;
      if (detail) setActiveTab(detail);
    };
    window.addEventListener("matager:select-settings-tab", onSelectTab);
    return () => window.removeEventListener("matager:select-settings-tab", onSelectTab);
  }, []);

  const resolvedStoreId = storeId || (uid ? `store_${uid.replace(/^store_/, "")}` : undefined);

  const tabs: SettingsTabMeta[] = [
    { id: "overview", icon: "bi-grid-1x2", label: tr("Control center", "مركز التحكم") },
    { id: "access", icon: "bi-shield-check", label: tr("Feature permissions", "صلاحيات الميزات") },
    { id: "profile", icon: "bi-building-gear", label: tr("Business Profile & Tax", "هوية المتجر والضريبة") },
    { id: "pos", icon: "bi-pc-display", label: tr("Branches & POS", "الفروع ونقاط البيع"), badge: posNodes.length },
    { id: "cashier", icon: "bi-receipt-cutoff", label: tr("Cashier & Shifts", "سياسات الكاشير والورديات") },
    { id: "storefront", icon: "bi-shop", label: tr("Storefront & Delivery", "المتجر الإلكتروني والشحن") },
    { id: "team", icon: "bi-people", label: tr("Team & RBAC", "الفريق والصلاحيات"), badge: teamMembers.length },
    { id: "tracking", icon: "bi-bullseye", label: tr("Ad Tracking & CAPI", "التتبع والإعلانات") },
    { id: "security", icon: "bi-shield-lock", label: tr("Security & Devices", "الأمان والأجهزة") },
    { id: "plan", icon: "bi-award", label: tr("Plan & Quotas", "الباقة والحصص") },
  ];

  return (
    <section
      aria-label={tr("Store experience and operations control center", "مركز التحكم في تجربة المتجر والعمليات")}
      className="space-y-4 sm:space-y-5"
    >
      {/* Unified Header */}
      <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 shadow-[var(--shadow-glass-card)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] text-[var(--color-primary-light)]">
              <i className="bi bi-sliders2 text-lg" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)]">
                  {tr("Store experience & operations", "تجربة المتجر والعمليات")}
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border border-[var(--color-status-green-border)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-status-green)] animate-pulse" />
                  {tr("Omnichannel Synced", "متزامن عبر القنوات")}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {tr(
                  `${storeConfig.store_name || "My Store"} · ${branches.length} branch(es) · ${posNodes.length} POS terminal(s) · ${storeConfig.currency || "EGP"}`,
                  `${storeConfig.store_name || "متجري"} · ${branches.length} فرع · ${posNodes.length} نقطة بيع · ${storeConfig.currency || "EGP"}`,
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={buildCashierUrl(resolvedStoreId)}
              target="_blank"
              className={btnGhost}
            >
              <i className="bi bi-pc-display text-[var(--color-primary-light)]" aria-hidden="true" />
              <span>{tr("POS Cashier", "شاشة الكاشير")}</span>
            </Link>
            <Link
              href={buildStorefrontUrl(resolvedStoreId)}
              target="_blank"
              className={btnPrimary}
            >
              <i className="bi bi-globe2" aria-hidden="true" />
              <span>{tr("Live Storefront", "معاينة المتجر")}</span>
            </Link>
          </div>
        </div>

        {/* Domain Sub-Navigation Tabs */}
        <div
          role="tablist"
          aria-label={tr("Settings categories", "أقسام الإعدادات")}
          className={`flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-[var(--color-border-subtle)] ${scrollNone}`}
        >
          {tabs.map((tab) => {
            const on = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${focusRing} ${
                  on
                    ? "bg-[var(--color-primary-light)] text-white shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                }`}
              >
                <i className={`bi ${tab.icon} text-[13px]`} aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`min-w-4 h-4 px-1 rounded-full text-[9px] leading-4 text-center font-bold ${
                      on
                        ? "bg-white/20 text-white"
                        : "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Domain Panel */}
      <div key={activeTab} className="animate-in fade-in duration-150">
        {activeTab === "overview" && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { id: "storefront" as const, icon: "bi-shop", title: tr("Online store experience", "تجربة المتجر الإلكتروني"), detail: tr("Storefront presentation, theme, brand, payments, shipping and customer-facing notices.", "واجهة المتجر والمظهر والعلامة التجارية والدفع والشحن والإعلانات للعملاء.") },
              { id: "cashier" as const, icon: "bi-receipt-cutoff", title: tr("POS & cashier", "نقاط البيع والكاشير"), detail: tr("Checkout rules, shifts, receipts, scanner behavior and cashier policies.", "قواعد الدفع والورديات والفواتير وإعدادات الماسح وسياسات الكاشير.") },
              { id: "profile" as const, icon: "bi-database-gear", title: tr("Business data", "بيانات النشاط التجاري"), detail: tr("Business identity, tax, currency, branches, terminals and store profile.", "هوية النشاط والضرائب والعملة والفروع وأجهزة نقاط البيع وبيانات المتجر.") },
              { id: "team" as const, icon: "bi-people", title: tr("Team & roles", "الفريق والأدوار"), detail: tr("Manage staff accounts, role assignments and terminal scope.", "إدارة حسابات الفريق وتعيين الأدوار ونطاق أجهزة نقاط البيع.") },
              { id: "access" as const, icon: "bi-shield-check", title: tr("Feature permissions", "صلاحيات الميزات"), detail: tr("Control which dashboard and POS capabilities each role can use.", "تحديد إمكانات لوحة التحكم ونقاط البيع المتاحة لكل دور.") },
              { id: "security" as const, icon: "bi-shield-lock", title: tr("Security & devices", "الأمان والأجهزة"), detail: tr("Review active sessions and protect access to your store.", "مراجعة الجلسات النشطة وحماية الوصول إلى متجرك.") },
              { id: "plan" as const, icon: "bi-award", title: tr("Plan & limits", "الباقة والحدود"), detail: tr("Review subscription, usage and available capacity.", "مراجعة الاشتراك والاستخدام والسعة المتاحة.") },
            ].map((item) => (
              <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} className={`text-start rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 hover:border-[var(--color-primary-light)] hover:bg-[var(--color-surface-elevated)] transition-colors ${focusRing}`}>
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]"><i className={`bi ${item.icon} text-[var(--color-primary-light)]`} aria-hidden="true" />{item.title}</span>
                <span className="mt-2 block text-xs leading-relaxed text-[var(--color-text-secondary)]">{item.detail}</span>
              </button>
            ))}
          </div>
        )}
        {activeTab === "profile" && <BusinessProfileTab />}
        {activeTab === "pos" && <BranchesPosTab />}
        {activeTab === "cashier" && <CashierPolicyTab />}
        {activeTab === "storefront" && <StorefrontDeliveryTab />}
        {activeTab === "team" && <TeamRbacTab />}
        {activeTab === "access" && <FeatureConfigPanel />}
        {activeTab === "tracking" && <AdTrackingTab />}
        {activeTab === "security" && <SecurityDevicesTab />}
        {activeTab === "plan" && <PlanQuotaTab />}
      </div>
    </section>
  );
};
