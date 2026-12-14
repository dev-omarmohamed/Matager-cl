"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Save, XCircle } from "lucide-react";
import { marketplaceApi } from "@/lib/marketplace-api";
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

export default function AdminMarketplacePage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"suppliers" | "products" | "orders" | "disputes" | "config">("suppliers");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [suppliers, setSuppliers] = useState<Array<Record<string, unknown>>>([]);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [disputes, setDisputes] = useState<Array<Record<string, unknown>>>([]);
  const [config, setConfig] = useState<Record<string, unknown> | null>(null);

  // Action modal (replaces blocking window.prompt!)
  const [actionModal, setActionModal] = useState<{
    type: "reject_supplier" | "resolve_dispute";
    id: string;
    title: string;
  } | null>(null);
  const [actionNotes, setActionNotes] = useState("");
  const [actionStatus, setActionStatus] = useState("RESOLVED");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, sups, prods, ords, disps, cfg] = await Promise.all([
        marketplaceApi.adminOverview(),
        marketplaceApi.adminListSuppliers(),
        marketplaceApi.adminListProducts(),
        marketplaceApi.adminListOrders(),
        marketplaceApi.adminListDisputes(),
        marketplaceApi.adminGetConfig(),
      ]);
      setOverview(ov as unknown as Record<string, unknown>);
      setSuppliers((sups || []) as unknown as Array<Record<string, unknown>>);
      setProducts((prods || []) as unknown as Array<Record<string, unknown>>);
      setOrders((ords || []) as unknown as Array<Record<string, unknown>>);
      setDisputes((disps || []) as unknown as Array<Record<string, unknown>>);
      setConfig((cfg || null) as unknown as Record<string, unknown> | null);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load B2B marketplace governance", "فشل تحميل بيانات سوق الجملة"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    try {
      if (actionModal.type === "reject_supplier") {
        await marketplaceApi.adminReviewSupplier(actionModal.id, {
          verificationStatus: "REJECTED",
          rejectionReason: actionNotes,
        });
        setNotice(tr("Supplier application rejected.", "تم رفض طلب المورد."));
      } else {
        await marketplaceApi.adminResolveDispute(actionModal.id, {
          status: actionStatus,
          resolutionNotes: actionNotes,
        });
        setNotice(tr("Dispute resolution recorded.", "تم تسجيل حل النزاع."));
      }
      setActionModal(null);
      setActionNotes("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Action failed", "فشل الإجراء"));
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    try {
      await marketplaceApi.adminUpdateConfig(config);
      setNotice(tr("Marketplace commission and policy config saved.", "تم حفظ إعدادات وسياسات سوق الجملة."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to save config", "تعذر حفظ الإعدادات"));
    }
  };

  const ovSuppliers = (overview?.suppliers as Record<string, number>) || {};
  const ovOrders = (overview?.orders as Record<string, number>) || {};
  const ovDisputes = (overview?.disputes as Record<string, number>) || {};

  return (
    <div>
      <AdminPageHeader
        title={tr("Wholesaler B2B Marketplace Administration", "إدارة سوق الجملة B2B")}
        subtitle={tr(
          "Supplier verification, wholesale product moderation, B2B orders, dispute resolution, and marketplace commission policies.",
          "توثيق الموردين، مراجعة منتجات الجملة، متابعة طلبات B2B، حل النزاعات، وسياسات العمولات.",
        )}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {tr("Refresh", "تحديث")}
          </button>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        <KpiTile label={tr("Verified Suppliers", "موردون موثقون")} value={`${fmtNum(ovSuppliers.verified)} / ${fmtNum(ovSuppliers.total)}`} tone="success" />
        <KpiTile label={tr("Pending Verification", "بانتظار التوثيق")} value={fmtNum(ovSuppliers.pending)} tone={ovSuppliers.pending > 0 ? "warning" : "default"} />
        <KpiTile label={tr("B2B GMV", "حجم معاملات الجملة")} value={fmtMoney(ovOrders.totalGmv)} tone="info" />
        <KpiTile label={tr("Platform Commission", "عمولة المنصة")} value={fmtMoney(ovOrders.platformCommission)} tone="success" />
        <KpiTile label={tr("Open Disputes", "نزاعات مفتوحة")} value={fmtNum(ovDisputes.open)} tone={ovDisputes.open > 0 ? "danger" : "default"} />
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "suppliers", en: `Suppliers (${suppliers.length})`, ar: `الموردون (${suppliers.length})` },
          { id: "products", en: `Products (${products.length})`, ar: `المنتجات (${products.length})` },
          { id: "orders", en: `Wholesale Orders (${orders.length})`, ar: `طلبات الجملة (${orders.length})` },
          { id: "disputes", en: `Disputes (${disputes.length})`, ar: `النزاعات (${disputes.length})` },
          { id: "config", en: "Commission & Policy Config", ar: "إعدادات العمولة والسياسات" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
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
      ) : tab === "suppliers" ? (
        <AdminCard title={tr("Supplier Verification Queue", "طلبات توثيق الموردين")}>
          {suppliers.length === 0 ? (
            <AdminEmptyState title={tr("No suppliers registered yet", "لا يوجد موردون مسجلون بعد")} />
          ) : (
            <div className="space-y-3 text-xs">
              {suppliers.map((s) => (
                <div key={String(s.id)} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold text-sm">{String(s.companyName || s.name || s.id)}</div>
                    <div className="text-[var(--color-text-muted)]">
                      {String(s.email || "—")} · {String(s.city || "Cairo")} · CR: {String(s.commercialRegister || "—")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={String(s.verificationStatus || "PENDING")} />
                    <button
                      type="button"
                      onClick={async () => {
                        await marketplaceApi.adminReviewSupplier(String(s.id), {
                          verificationStatus: "VERIFIED",
                          verificationLevel: "VERIFIED",
                          status: "active",
                        });
                        setNotice(tr("Supplier verified.", "تم توثيق المورد."));
                        await load();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-status-green-solid)] text-white font-semibold hover:bg-[var(--color-status-green-solid)]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> {tr("Verify", "توثيق")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionModal({
                          type: "reject_supplier",
                          id: String(s.id),
                          title: tr(`Reject Supplier — ${String(s.companyName || s.name || "")}`, `رفض المورد — ${String(s.companyName || s.name || "")}`),
                        });
                        setActionNotes("");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-status-red-solid)] text-white font-semibold hover:bg-[var(--color-status-red-solid)]"
                    >
                      <XCircle className="w-3.5 h-3.5" /> {tr("Reject", "رفض")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : tab === "products" ? (
        <AdminCard title={tr("Wholesale Product Moderation", "مراجعة منتجات الجملة")}>
          {products.length === 0 ? (
            <AdminEmptyState title={tr("No wholesale products submitted", "لا توجد منتجات جملة")} />
          ) : (
            <div className="space-y-2 text-xs">
              {products.map((p) => (
                <div key={String(p.id)} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(p.name || p.title || p.id)}</div>
                    <div className="text-[var(--color-text-muted)]">MOQ: {String(p.moq ?? 1)} · {fmtMoney(Number(p.basePrice || p.price || 0))}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={String(p.status || "PENDING")} />
                    <button
                      type="button"
                      onClick={async () => {
                        await marketplaceApi.adminModerateProduct(String(p.id), { status: "PUBLISHED" });
                        await load();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--color-status-green-solid)] text-white font-semibold"
                    >
                      {tr("Approve", "اعتماد")}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await marketplaceApi.adminModerateProduct(String(p.id), { status: "REJECTED" });
                        await load();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--color-status-red-solid)] text-white font-semibold"
                    >
                      {tr("Reject", "رفض")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : tab === "orders" ? (
        <AdminCard title={tr("Wholesale B2B Orders", "طلبات الجملة")}>
          {orders.length === 0 ? (
            <AdminEmptyState title={tr("No wholesale orders placed yet", "لا توجد طلبات جملة بعد")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("Order #", "الطلب")}</th>
                    <th className="py-3 px-3 text-start">{tr("Buyer", "المشتري")}</th>
                    <th className="py-3 px-3 text-end">{tr("Total", "الإجمالي")}</th>
                    <th className="py-3 px-3 text-end">{tr("Commission", "العمولة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 ps-3 text-start">{tr("Date", "التاريخ")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {orders.map((o) => (
                    <tr key={String(o.id)}>
                      <td className="py-3 pe-3 font-mono font-bold">{String(o.orderNumber || o.id)}</td>
                      <td className="py-3 px-3">{String(o.buyerStoreName || o.buyerStoreId || "—")}</td>
                      <td className="py-3 px-3 text-end font-bold">{fmtMoney(Number(o.totalAmount || 0))}</td>
                      <td className="py-3 px-3 text-end text-[var(--color-status-green)] font-semibold">{fmtMoney(Number(o.commissionAmount || 0))}</td>
                      <td className="py-3 px-3"><StatusBadge status={String(o.status || "PENDING")} /></td>
                      <td className="py-3 ps-3 text-[var(--color-text-muted)]">{fmtDate(String(o.createdAt || ""), true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      ) : tab === "disputes" ? (
        <AdminCard title={tr("B2B Marketplace Disputes", "نزاعات سوق الجملة")}>
          {disputes.length === 0 ? (
            <AdminEmptyState title={tr("No disputes opened", "لا توجد نزاعات مفتوحة")} />
          ) : (
            <div className="space-y-3 text-xs">
              {disputes.map((d) => (
                <div key={String(d.id)} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(d.category || "DISPUTE")} · Order {String(d.orderId || "")}</div>
                    <p className="text-[var(--color-text-secondary)] mt-0.5">{String(d.description || "")}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={String(d.status || "OPEN")} />
                    <button
                      type="button"
                      onClick={() => {
                        setActionModal({
                          type: "resolve_dispute",
                          id: String(d.id),
                          title: tr("Resolve Marketplace Dispute", "حل نزاع سوق الجملة"),
                        });
                        setActionStatus("RESOLVED");
                        setActionNotes("");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]"
                    >
                      {tr("Resolve", "معالجة")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : config ? (
        <AdminCard title={tr("Marketplace Commission & Policy Settings", "إعدادات العمولة والسياسات")}>
          <form onSubmit={handleSaveConfig} className="space-y-4 text-xs max-w-xl">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{tr("Default Commission Rate (%)", "نسبة العمولة الافتراضية (%)")}</label>
                <input
                  type="number"
                  step="0.1"
                  value={Number(config.defaultCommissionRate ?? 3)}
                  onChange={(e) => setConfig({ ...config, defaultCommissionRate: Number(e.target.value) })}
                  className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Default VAT Rate (%)", "نسبة الضريبة الافتراضية (%)")}</label>
                <input
                  type="number"
                  step="0.1"
                  value={Number(config.defaultVatRate ?? 14)}
                  onChange={(e) => setConfig({ ...config, defaultVatRate: Number(e.target.value) })}
                  className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
                />
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(config.requireProductModeration)}
                onChange={(e) => setConfig({ ...config, requireProductModeration: e.target.checked })}
              />
              {tr("Require admin moderation before wholesale products publish", "اشتراط مراجعة الإدارة قبل نشر منتجات الجملة")}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(config.requireSupplierVerificationToPublish)}
                onChange={(e) => setConfig({ ...config, requireSupplierVerificationToPublish: e.target.checked })}
              />
              {tr("Require supplier business verification to publish offers", "اشتراط توثيق المورد قبل نشر العروض")}
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">
              <Save className="w-3.5 h-3.5" /> {tr("Save Marketplace Config", "حفظ الإعدادات")}
            </button>
          </form>
        </AdminCard>
      ) : null}

      <AdminModal open={Boolean(actionModal)} onClose={() => setActionModal(null)} title={actionModal?.title || ""}>
        <form onSubmit={handleActionSubmit} className="space-y-3 text-xs">
          {actionModal?.type === "resolve_dispute" ? (
            <div>
              <label className="block font-semibold mb-1">{tr("Resolution Status", "حالة الحل")}</label>
              <select value={actionStatus} onChange={(e) => setActionStatus(e.target.value)} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                <option value="RESOLVED">RESOLVED</option>
                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
          ) : null}
          <div>
            <label className="block font-semibold mb-1">{tr("Notes / Reason", "الملاحظات / السبب")} *</label>
            <textarea required rows={3} value={actionNotes} onChange={(e) => setActionNotes(e.target.value)} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActionModal(null)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Confirm", "تأكيد")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
