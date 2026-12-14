"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CreditCard,
  DollarSign,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingUp,
} from "lucide-react";
import { adminApi, type ExecutiveOverviewResponse } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
  KpiTile,
  SimpleBarChart,
  SimpleTrendChart,
  StatusBadge,
} from "@/components/admin/AdminUi";

const RANGE_OPTIONS = [
  { value: "today", en: "Today", ar: "اليوم" },
  { value: "yesterday", en: "Yesterday", ar: "أمس" },
  { value: "7d", en: "Last 7 Days", ar: "آخر 7 أيام" },
  { value: "30d", en: "Last 30 Days", ar: "آخر 30 يوماً" },
  { value: "90d", en: "Last 90 Days", ar: "آخر 90 يوماً" },
  { value: "month", en: "This Month", ar: "هذا الشهر" },
  { value: "prev_month", en: "Previous Month", ar: "الشهر السابق" },
  { value: "year", en: "Current Year", ar: "العام الحالي" },
];

export default function AdminExecutiveOverviewPage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<ExecutiveOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await adminApi.overview({ range, refresh: forceRefresh });
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : tr("Failed to load platform executive overview", "تعذر تحميل النظرة التنفيذية للمنصة"),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range, tr],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={tr("Executive Platform Dashboard", "لوحة القيادة التنفيذية للمنصة")}
        subtitle={tr(
          "Real-time operational, financial, and commerce telemetry across the Matager EG ecosystem.",
          "مؤشرات التشغيل والمالية والتجارة الفعلية عبر منظومة متاجر مصر.",
        )}
        actions={
          <>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] transition-[border-color,box-shadow]"
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {tr(opt.en, opt.ar)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-btn-primary-bg)] hover:bg-[var(--color-primary-dark)] disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {tr("Refresh", "تحديث")}
            </button>
          </>
        }
      />

      {error ? <AdminErrorBanner message={error} onRetry={() => void load(true)} /> : null}

      {loading && !data ? (
        <AdminLoadingState label={tr("Aggregating live platform metrics...", "جاري تجميع مؤشرات المنصة الفعلية...")} />
      ) : data ? (
        <div className="space-y-6">
          {/* Operational Alerts */}
          {data.alerts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {data.alerts.map((alert) => (
                <Link
                  key={alert.id}
                  href={alert.href}
                  className="group rounded-[10px] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] p-3.5 flex items-center justify-between gap-3 hover:brightness-110 transition-[filter]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-[var(--color-status-amber)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <StatusBadge status={alert.severity} />
                      </div>
                      <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                        {tr(alert.titleEn, alert.titleAr)}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[var(--color-text-muted)] group-hover:text-[var(--color-text-primary)] shrink-0 transition-colors" />
                </Link>
              ))}
            </div>
          ) : null}

          {/* Row 1: Core Platform KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiTile
              label={tr("Total Platform Revenue", "إجمالي إيرادات المنصة")}
              value={fmtMoney(data.financial.totalPlatformRevenue)}
              hint={tr(
                `MRR: ${fmtMoney(data.financial.monthlyRecurringRevenue)} · Commissions: ${fmtMoney(data.financial.marketplaceCommissionRevenue + data.financial.storeCommissionRevenue)}`,
                `الإيراد الشهري المتكرر: ${fmtMoney(data.financial.monthlyRecurringRevenue)}`,
              )}
              icon={<DollarSign className="w-4 h-4" />}
              tone="success"
            />
            <KpiTile
              label={tr("Merchant Ecosystem GMV", "إجمالي مبيعات التجار (GMV)")}
              value={fmtMoney(data.financial.totalMerchantGmv)}
              hint={tr(
                `${fmtNum(data.commerce.totalOrders)} orders · AOV ${fmtMoney(data.commerce.averageOrderValue)}`,
                `${fmtNum(data.commerce.totalOrders)} طلب · متوسط الطلب ${fmtMoney(data.commerce.averageOrderValue)}`,
              )}
              icon={<TrendingUp className="w-4 h-4" />}
              tone="info"
            />
            <KpiTile
              label={tr("Active Merchants & Stores", "التجار والمتاجر النشطة")}
              value={`${fmtNum(data.merchants.active)} / ${fmtNum(data.merchants.total)}`}
              hint={tr(
                `Trial: ${data.merchants.trial} · Past Due: ${data.merchants.pastDue} · Suspended: ${data.merchants.suspended}`,
                `تجريبي: ${data.merchants.trial} · متأخر: ${data.merchants.pastDue} · موقوف: ${data.merchants.suspended}`,
              )}
              icon={<Store className="w-4 h-4" />}
            />
            <KpiTile
              label={tr("Payments & Refunds", "المدفوعات والاستردادات")}
              value={`${fmtNum(data.financial.successfulPaymentsCount)} ${tr("Captured", "ناجحة")}`}
              hint={tr(
                `Failed: ${data.financial.failedPaymentsCount} · Refunds: ${fmtMoney(data.financial.refundsTotal)}`,
                `فاشلة: ${data.financial.failedPaymentsCount} · استردادات: ${fmtMoney(data.financial.refundsTotal)}`,
              )}
              icon={<CreditCard className="w-4 h-4" />}
              tone={data.financial.failedPaymentsCount > 0 ? "warning" : "default"}
            />
          </div>

          {/* Row 2: Secondary Operational Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiTile label={tr("New Merchants", "تجار جدد")} value={fmtNum(data.merchants.newlyRegistered)} />
            <KpiTile label={tr("Published Storefronts", "متاجر منشورة")} value={fmtNum(data.stores.publishedStorefronts)} />
            <KpiTile label={tr("Custom Domains", "نطاقات مخصصة")} value={fmtNum(data.stores.customDomains)} />
            <KpiTile label={tr("Active POS Nodes", "نقاط بيع نشطة")} value={fmtNum(data.stores.activePosNodes)} />
            <KpiTile label={tr("POS Sales", "مبيعات نقاط البيع")} value={fmtMoney(data.commerce.posSales)} />
            <KpiTile label={tr("B2B Wholesale", "مبيعات سوق الجملة")} value={fmtMoney(data.commerce.wholesaleSales)} />
          </div>

          {/* Row 3: Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <AdminCard
              className="lg:col-span-2"
              title={tr("Ecosystem GMV Trend", "اتجاه إجمالي المبيعات")}
              subtitle={tr(
                `Updated ${fmtDate(data.generatedAt, true)} · Real transaction ledger`,
                `آخر تحديث ${fmtDate(data.generatedAt, true)} · من سجل المعاملات الفعلي`,
              )}
            >
              <SimpleTrendChart
                points={data.charts.revenueTrend.map((pt) => ({ label: pt.date, value: pt.gmv }))}
                valueFormatter={(v) => fmtMoney(v)}
                emptyLabel={tr("No order volume recorded in this date range", "لا توجد مبيعات مسجلة في هذه الفترة")}
              />
            </AdminCard>

            <AdminCard
              title={tr("Orders & Sales by Channel", "الطلبات والمبيعات حسب القناة")}
              subtitle={tr("POS vs Storefront vs B2B Marketplace", "نقاط البيع مقابل المتجر الإلكتروني وسوق الجملة")}
            >
              <SimpleBarChart
                data={data.charts.ordersByChannel.map((c) => ({
                  label: c.channel,
                  value: c.sales,
                  secondary: `${fmtNum(c.orders)} ${tr("orders", "طلب")}`,
                }))}
                valueFormatter={(v) => fmtMoney(v)}
              />
            </AdminCard>
          </div>

          {/* Row 4: Plan Distribution & Payment Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AdminCard
              title={tr("Subscription Plan Distribution", "توزيع باقات الاشتراك")}
              subtitle={tr("Active stores grouped by assigned plan code", "المتاجر النشطة مصنفة حسب الباقة")}
              action={
                <Link
                  href="/admin/subscriptions"
                  className="text-xs font-semibold text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)] hover:underline"
                >
                  {tr("Manage Plans →", "إدارة الباقات ←")}
                </Link>
              }
            >
              <SimpleBarChart
                data={data.charts.planDistribution.map((p) => ({
                  label: p.planCode,
                  value: p.count,
                }))}
                valueFormatter={(v) => `${fmtNum(v)} ${tr("stores", "متجر")}`}
              />
            </AdminCard>

            <AdminCard
              title={tr("Payments by Status", "المدفوعات حسب الحالة")}
              subtitle={tr("Kashier & cash payment outcomes in selected period", "نتائج المدفوعات في الفترة المحددة")}
              action={
                <Link
                  href="/admin/finance"
                  className="text-xs font-semibold text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)] hover:underline"
                >
                  {tr("Open Finance Center →", "فتح المركز المالي ←")}
                </Link>
              }
            >
              <SimpleBarChart
                data={data.charts.paymentsByStatus.map((p) => ({
                  label: p.status,
                  value: p.count,
                }))}
                valueFormatter={(v) => fmtNum(v)}
              />
            </AdminCard>
          </div>

          {/* Quick Command Links */}
          <AdminCard title={tr("Quick Governance Actions", "إجراءات الحوكمة السريعة")}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link
                href="/admin/merchants"
                className="p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] flex items-center gap-2.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                <Store className="w-4 h-4 text-[var(--color-primary-light)]" />
                {tr("Provision & Manage Stores", "إدارة وإنشاء المتاجر")}
              </Link>
              <Link
                href="/admin/finance"
                className="p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] flex items-center gap-2.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                <CreditCard className="w-4 h-4 text-[var(--color-status-green)]" />
                {tr("Kashier Reconciliation", "مطابقة مدفوعات كاشير")}
              </Link>
              <Link
                href="/admin/marketplace"
                className="p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] flex items-center gap-2.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                <ShoppingBag className="w-4 h-4 text-[var(--color-status-purple)]" />
                {tr("Verify B2B Suppliers", "توثيق موردي الجملة")}
              </Link>
              <Link
                href="/admin/security"
                className="p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] flex items-center gap-2.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                <AlertTriangle className="w-4 h-4 text-[var(--color-status-amber)]" />
                {tr("Review Approvals & Audit", "مراجعة الاعتمادات والتدقيق")}
              </Link>
            </div>
          </AdminCard>
        </div>
      ) : null}
    </div>
  );
}
