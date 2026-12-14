"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Plus, RefreshCw } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  KpiTile,
  StatusBadge,
} from "@/components/admin/AdminUi";

type CommerceTab = "orders" | "catalog" | "inventory" | "pos" | "storefronts" | "shipping" | "marketing";

export default function AdminCommercePage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<CommerceTab>("orders");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [orderChannel, setOrderChannel] = useState("all");
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof adminApi.catalog>> | null>(null);
  const [integrityOnly, setIntegrityOnly] = useState(false);
  const [inventory, setInventory] = useState<Awaited<ReturnType<typeof adminApi.inventory>> | null>(null);
  const [posData, setPosData] = useState<Awaited<ReturnType<typeof adminApi.pos>> | null>(null);
  const [storefronts, setStorefronts] = useState<Awaited<ReturnType<typeof adminApi.storefronts>> | null>(null);
  const [shipping, setShipping] = useState<Awaited<ReturnType<typeof adminApi.shipping>> | null>(null);
  const [campaigns, setCampaigns] = useState<Array<Record<string, unknown>>>([]);

  const [campOpen, setCampOpen] = useState(false);
  const [campForm, setCampForm] = useState({
    nameEn: "",
    nameAr: "",
    placement: "PLATFORM_BANNER",
    targetAudience: "ALL",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    priority: 10,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "orders") {
        const res = await adminApi.orders({ channel: orderChannel });
        setOrders(res.items || []);
      } else if (tab === "catalog") {
        setCatalog(await adminApi.catalog({ integrityOnly }));
      } else if (tab === "inventory") {
        setInventory(await adminApi.inventory({ lowStockOnly: false }));
      } else if (tab === "pos") {
        setPosData(await adminApi.pos());
      } else if (tab === "storefronts") {
        setStorefronts(await adminApi.storefronts());
      } else if (tab === "shipping") {
        setShipping(await adminApi.shipping());
      } else if (tab === "marketing") {
        setCampaigns(await adminApi.listCampaigns());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load commerce telemetry", "فشل تحميل بيانات التجارة"));
    } finally {
      setLoading(false);
    }
  }, [tab, orderChannel, integrityOnly, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createCampaign(campForm);
      setCampOpen(false);
      setNotice(tr("Promotional campaign created.", "تم إنشاء الحملة الترويجية."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create campaign", "تعذر إنشاء الحملة"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Commerce, POS, Storefronts & Logistics Oversight", "إدارة التجارة ونقاط البيع والمتاجر والشحن")}
        subtitle={tr(
          "Centralized cross-tenant monitoring over existing Matager orders, products, inventory, POS terminals, storefronts, and Egyptian logistics.",
          "مراقبة مركزية للطلبات والمنتجات والمخزون ونقاط البيع والمتاجر الإلكترونية وشركات الشحن في مصر.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => void adminApi.downloadCsv("/admin/reports/export/orders", "matager-orders.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              {tr("Export Orders CSV", "تصدير الطلبات")}
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="p-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)]"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "orders", en: "Unified Orders", ar: "الطلبات الموحدة" },
          { id: "catalog", en: "Products & Integrity", ar: "المنتجات وسلامة البيانات" },
          { id: "inventory", en: "Inventory Monitor", ar: "مراقبة المخزون" },
          { id: "pos", en: "POS Operations", ar: "نقاط البيع POS" },
          { id: "storefronts", en: "Storefronts & Domains", ar: "المتاجر والنطاقات" },
          { id: "shipping", en: "Shipping & Carriers", ar: "الشحن واللوجستيات" },
          { id: "marketing", en: "Campaigns", ar: "الحملات الترويجية" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as CommerceTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              tab === t.id
                ? "bg-[var(--color-primary)] text-white"
                : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10"
            }`}
          >
            {tr(t.en, t.ar)}
          </button>
        ))}
      </div>

      {loading ? (
        <AdminLoadingState />
      ) : tab === "orders" ? (
        <AdminCard
          title={tr("Unified Platform Orders (POS + Storefront + B2B)", "جميع طلبات المنصة")}
          action={
            <select
              value={orderChannel}
              onChange={(e) => setOrderChannel(e.target.value)}
              className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">{tr("All Channels", "كل القنوات")}</option>
              <option value="POS">POS</option>
              <option value="STOREFRONT">STOREFRONT</option>
              <option value="MARKETPLACE">MARKETPLACE</option>
            </select>
          }
        >
          {orders.length === 0 ? (
            <AdminEmptyState title={tr("No orders found", "لا توجد طلبات")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("Order #", "رقم الطلب")}</th>
                    <th className="py-3 px-3 text-start">{tr("Channel", "القناة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Store", "المتجر")}</th>
                    <th className="py-3 px-3 text-end">{tr("Amount", "المبلغ")}</th>
                    <th className="py-3 px-3 text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Payment", "الدفع")}</th>
                    <th className="py-3 ps-3 text-start">{tr("Date", "التاريخ")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {orders.map((o) => (
                    <tr key={String(o.id)}>
                      <td className="py-3 pe-3 font-mono font-bold">{String(o.orderNumber || o.id)}</td>
                      <td className="py-3 px-3"><StatusBadge status={String(o.channel)} /></td>
                      <td className="py-3 px-3 font-semibold">{String(o.storeName || o.storeId)}</td>
                      <td className="py-3 px-3 text-end font-bold">{fmtMoney(Number(o.amount || 0), String(o.currency || "EGP"))}</td>
                      <td className="py-3 px-3"><StatusBadge status={String(o.status)} /></td>
                      <td className="py-3 px-3"><StatusBadge status={String(o.paymentStatus)} /></td>
                      <td className="py-3 ps-3 text-[var(--color-text-muted)]">{fmtDate(String(o.createdAt || ""), true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      ) : tab === "catalog" && catalog ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiTile label={tr("Total Products", "إجمالي المنتجات")} value={fmtNum(catalog.summary.totalProducts)} />
            <KpiTile label={tr("Active", "نشطة")} value={fmtNum(catalog.summary.activeProducts)} tone="success" />
            <KpiTile label={tr("Drafts", "مسودات")} value={fmtNum(catalog.summary.draftProducts)} />
            <KpiTile label={tr("Pending Review", "بانتظار المراجعة")} value={fmtNum(catalog.summary.pendingModeration)} tone="warning" />
            <KpiTile label={tr("Suspended", "موقوفة")} value={fmtNum(catalog.summary.rejectedOrSuspended)} tone="danger" />
            <KpiTile label={tr("Data Integrity Issues", "مشاكل بيانات")} value={fmtNum(catalog.summary.withIntegrityIssues)} tone="warning" />
          </div>
          <AdminCard
            title={tr("Platform Product Catalog", "كتالوج منتجات المنصة")}
            action={
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={integrityOnly} onChange={(e) => setIntegrityOnly(e.target.checked)} />
                {tr("Show integrity issues only", "عرض مشاكل البيانات فقط")}
              </label>
            }
          >
            {catalog.items.length === 0 ? (
              <AdminEmptyState title={tr("No products matching filter", "لا توجد منتجات مطابقة")} />
            ) : (
              <div className="space-y-2 text-xs">
                {catalog.items.map((p) => (
                  <div key={String(p.id)} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                    <div>
                      <div className="font-bold">{String(p.name)} <span className="text-[var(--color-text-muted)] font-normal">({String(p.storeName)})</span></div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        SKU: {String(p.sku || "—")} · {fmtMoney(Number(p.price || 0))}
                        {Array.isArray(p.integrityIssues) && p.integrityIssues.length > 0
                          ? ` · Issues: ${(p.integrityIssues as string[]).join(", ")}`
                          : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={String(p.moderationStatus || "APPROVED")} />
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.moderateProduct(String(p.id), {
                            moderationStatus: p.moderationStatus === "SUSPENDED" ? "APPROVED" : "SUSPENDED",
                            reason: "Catalog governance moderation action",
                          });
                          await load();
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[var(--color-border)] dark:border-white/10 font-semibold hover:bg-[var(--color-surface-hover)] dark:hover:bg-white/10"
                      >
                        {p.moderationStatus === "SUSPENDED" ? tr("Approve", "اعتماد") : tr("Suspend", "إيقاف")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      ) : tab === "inventory" && inventory ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("Tracked Products", "منتجات مراقبة")} value={fmtNum(inventory.summary.totalTrackedProducts)} />
            <KpiTile label={tr("Low Stock", "مخزون منخفض")} value={fmtNum(inventory.summary.lowStockCount)} tone="warning" />
            <KpiTile label={tr("Out of Stock", "نفد المخزون")} value={fmtNum(inventory.summary.outOfStockCount)} tone="danger" />
            <KpiTile label={tr("Recent Movements", "حركات المخزون")} value={fmtNum(inventory.summary.recentMovementsCount)} />
          </div>
          <AdminCard title={tr("Read-Only Inventory Health (Direct Stock Mutation Disabled)", "مراقبة المخزون (للقراءة فقط لحماية دقة الجرد)")}>
            <div className="space-y-2 text-xs">
              {inventory.items.slice(0, 30).map((item) => (
                <div key={String(item.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(item.name)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{String(item.storeName)} · SKU {String(item.sku || "—")}</div>
                  </div>
                  <StatusBadge status={Number(item.stockQty) <= 0 ? "CRITICAL" : Number(item.stockQty) <= Number(item.lowStockThreshold || 5) ? "NEEDS_ATTENTION" : "HEALTHY"} />
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : tab === "pos" && posData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("POS Merchants", "تجار نقاط البيع")} value={fmtNum(posData.summary.activeMerchantsUsingPos)} />
            <KpiTile label={tr("Active Terminals", "الأجهزة النشطة")} value={`${fmtNum(posData.summary.activeTerminals)} / ${fmtNum(posData.summary.totalTerminals)}`} />
            <KpiTile label={tr("Cash vs Electronic", "نقدي / إلكتروني")} value={fmtMoney(posData.summary.cashSales)} hint={`${tr("Electronic", "إلكتروني")}: ${fmtMoney(posData.summary.electronicSales)}`} />
            <KpiTile label={tr("Cash Variance Alerts", "تنبيهات فروق الصندوق")} value={fmtNum(posData.summary.cashVarianceAlerts)} tone={posData.summary.cashVarianceAlerts > 0 ? "warning" : "success"} />
          </div>
          <AdminCard title={tr("POS Terminals Directory", "دليل أجهزة نقاط البيع")}>
            <div className="space-y-2 text-xs">
              {posData.terminals.slice(0, 30).map((t) => (
                <div key={String(t.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(t.name)} · {String(t.storeName)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{String(t.branchName || "—")} · {String(t.deviceSerial || "")}</div>
                  </div>
                  <StatusBadge status={String(t.status || "ACTIVE")} />
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : tab === "storefronts" && storefronts ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("Total Storefronts", "إجمالي المتاجر")} value={fmtNum(storefronts.summary.totalStorefronts)} />
            <KpiTile label={tr("Published", "منشورة")} value={fmtNum(storefronts.summary.publishedStorefronts)} tone="success" />
            <KpiTile label={tr("Custom Domains", "نطاقات مخصصة")} value={fmtNum(storefronts.summary.customDomainsCount)} />
            <KpiTile label={tr("Domain Conflicts", "تعارض نطاقات")} value={fmtNum(storefronts.summary.domainConflictsCount)} tone={storefronts.summary.domainConflictsCount > 0 ? "danger" : "success"} />
          </div>
          <AdminCard title={tr("Customer Storefronts", "واجهات المتاجر الإلكترونية")}>
            <div className="space-y-2 text-xs">
              {storefronts.storefronts.map((s) => (
                <div key={String(s.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(s.name)}</div>
                    <div className="font-mono text-[11px] text-[var(--color-text-muted)]">{String(s.customDomain || s.subdomain || "—")}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={s.isPublished ? "ACTIVE" : "SUSPENDED"} />
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : tab === "shipping" && shipping ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("Total Shipments", "إجمالي الشحنات")} value={fmtNum(shipping.summary.total)} />
            <KpiTile label={tr("In Transit", "قيد التوصيل")} value={fmtNum(shipping.summary.inTransit)} tone="info" />
            <KpiTile label={tr("Delivered", "تم التسليم")} value={fmtNum(shipping.summary.delivered)} tone="success" />
            <KpiTile label={tr("Failed / Returned", "مرتجع / فاشل")} value={fmtNum(shipping.summary.failedOrReturned)} tone="warning" />
          </div>
          <AdminCard title={tr("Egyptian Logistics & Carrier Integrations", "شركات الشحن المصرية")}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {shipping.carriers.map((c) => (
                <div key={c.code} className="p-3.5 rounded-xl border border-[var(--color-border)] dark:border-white/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold">{c.name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <div className="text-[var(--color-text-muted)]">{fmtNum(c.shipmentsCount)} {tr("shipments", "شحنة")}</div>
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : (
        <AdminCard
          title={tr("Platform & Marketplace Promotional Campaigns", "الحملات الترويجية للمنصة وسوق الجملة")}
          action={
            <button
              type="button"
              onClick={() => setCampOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr("New Campaign", "حملة جديدة")}
            </button>
          }
        >
          {campaigns.length === 0 ? (
            <AdminEmptyState title={tr("No promotional campaigns yet", "لا توجد حملات ترويجية بعد")} />
          ) : (
            <div className="space-y-2 text-xs">
              {campaigns.map((c) => (
                <div key={String(c.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{tr(String(c.nameEn), String(c.nameAr || c.nameEn))}</div>
                    <div className="text-[var(--color-text-muted)]">{String(c.placement)} · {String(c.startDate)} → {String(c.endDate)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.toggleCampaign(String(c.id), !c.isActive);
                      await load();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[var(--color-border)] dark:border-white/10 font-semibold"
                  >
                    <StatusBadge status={c.isActive ? "ACTIVE" : "SUSPENDED"} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      )}

      <AdminModal open={campOpen} onClose={() => setCampOpen(false)} title={tr("Create Promotional Campaign", "إنشاء حملة ترويجية")}>
        <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Name (EN)", "الاسم (إنجليزي)")} *</label>
              <input required value={campForm.nameEn} onChange={(e) => setCampForm({ ...campForm, nameEn: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Name (AR)", "الاسم (عربي)")} *</label>
              <input required value={campForm.nameAr} onChange={(e) => setCampForm({ ...campForm, nameAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Start Date", "تاريخ البدء")}</label>
              <input type="date" value={campForm.startDate} onChange={(e) => setCampForm({ ...campForm, startDate: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("End Date", "تاريخ الانتهاء")}</label>
              <input type="date" value={campForm.endDate} onChange={(e) => setCampForm({ ...campForm, endDate: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCampOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Create Campaign", "إنشاء الحملة")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
