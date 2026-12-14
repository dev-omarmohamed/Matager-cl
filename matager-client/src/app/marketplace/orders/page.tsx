"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  PackageCheck,
  Printer,
  RefreshCw,
  Star,
  Truck,
} from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { formatEgp, marketplaceApi, WholesaleOrderDto } from "@/lib/marketplace-api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const btnOutline = `inline-flex items-center gap-1.5 rounded-[var(--radius-buttons)] border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] transition-[background-color,border-color,color] duration-150 hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`;

const pill = "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em]";

export default function MarketplaceBuyerOrdersPage() {
  const router = useRouter();
  const { activeStoreId, isAuthenticated } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [orders, setOrders] = useState<WholesaleOrderDto[]>([]);
  const [analytics, setAnalytics] = useState<{
    totalSpend: number;
    totalOrders: number;
    outstandingOrders: number;
    completedOrders: number;
    averageOrderValue: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [reviewOrder, setReviewOrder] = useState<WholesaleOrderDto | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [disputeOrder, setDisputeOrder] = useState<WholesaleOrderDto | null>(null);
  const [disputeCategory, setDisputeCategory] = useState("DAMAGED_GOODS");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeRes, setDisputeRes] = useState("");

  const loadData = async () => {
    if (!activeStoreId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ords, an] = await Promise.all([
        marketplaceApi.listBuyerOrders(activeStoreId),
        marketplaceApi.getBuyerAnalytics(activeStoreId),
      ]);
      setOrders(ords || []);
      setAnalytics(an);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && activeStoreId) loadData();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeStoreId]);

  const handleReceiveToInventory = async (orderId: string) => {
    setActionMsg(null);
    try {
      const res = await marketplaceApi.receiveToInventory(orderId, {});
      setActionMsg(
        tr(
          `Received ${res.receivedSummary.length} SKU(s) into your Matager store inventory!`,
          `تم استلام ${res.receivedSummary.length} صنف وإضافتها إلى مخزون متجرك بنجاح!`,
        ),
      );
      await loadData();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to receive inventory");
    }
  };

  const handleReorder = async (orderId: string) => {
    try {
      await marketplaceApi.reorder(orderId);
      router.push("/marketplace/cart");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Reorder failed");
    }
  };

  const kpis = analytics
    ? [
        {
          label: tr("Total Procurement Spend", "إجمالي المشتريات"),
          value: formatEgp(analytics.totalSpend, locale),
          tone: "text-[var(--color-primary-light)]",
        },
        {
          label: tr("Outstanding Orders", "طلبات قيد التنفيذ"),
          value: String(analytics.outstandingOrders),
          tone: "text-[var(--color-text-primary)]",
        },
        {
          label: tr("Completed Orders", "طلبات مكتملة"),
          value: String(analytics.completedOrders),
          tone: "text-[var(--color-status-green)]",
        },
        {
          label: tr("Avg. Order Value", "متوسط قيمة الطلب"),
          value: formatEgp(analytics.averageOrderValue, locale),
          tone: "text-[var(--color-text-primary)]",
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-8 border-b border-[var(--color-border)] pb-6">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
            <span className="eyebrow !text-[var(--color-text-muted)]">
              {tr("Wholesale / Procurement", "الجملة / المشتريات")}
            </span>
          </div>
          <h1 className="font-heading text-[24px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[32px]">
            {tr("My Wholesale Orders", "طلبات الجملة")}
          </h1>
          <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
            {tr(
              "Track supplier fulfillment, sync received stock into Matager POS/Storefront, and reorder.",
              "تابع شحن الموردين، وأضف البضاعة المستلمة مباشرة لمخزون متجرك ونقطة البيع.",
            )}
          </p>
        </header>

        {/* Buyer KPIs */}
        {analytics && (
          <section
            aria-label={tr("Procurement metrics", "مؤشرات المشتريات")}
            className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-4"
          >
            {kpis.map((k) => (
              <div key={k.label} className="bg-[var(--color-surface)] p-4">
                <div className="font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                  {k.label}
                </div>
                <div className={`numeric mt-1.5 text-xl font-semibold ${k.tone}`}>{k.value}</div>
              </div>
            ))}
          </section>
        )}

        {actionMsg && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-status-blue-border)] bg-[var(--color-status-blue-bg)] px-4 py-3 text-xs font-medium text-[var(--color-primary-light)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionMsg}</span>
          </div>
        )}

        {loading ? (
          <div aria-busy="true" className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
              />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold">{tr("No wholesale orders placed yet", "لم تقم بإنشاء أي طلبات جملة بعد")}</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-xs text-[var(--color-text-secondary)]">
              {tr(
                "Your procurement history and supplier tracking will appear here.",
                "سيظهر هنا سجل مشترياتك ومتابعة شحنات الموردين.",
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <article
                key={order.id}
                className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="numeric text-sm font-semibold text-[var(--color-text-primary)]">
                        {order.orderNumber}
                      </span>
                      <span className={`${pill} border-[var(--color-status-blue-border)] bg-[var(--color-status-blue-bg)] text-[var(--color-status-blue)]`}>
                        {order.status}
                      </span>
                      <span className={`${pill} border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]`}>
                        {order.paymentMethod} · {order.paymentStatus}
                      </span>
                      {order.receivedIntoInventory && (
                        <span className={`${pill} border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]`}>
                          <PackageCheck className="h-3 w-3" aria-hidden="true" />
                          {tr("Synced to Store Inventory", "تمت الإضافة للمخزون")}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--color-text-muted)]">
                      {tr("Supplier:", "المورد:")}{" "}
                      <strong className="font-medium text-[var(--color-text-secondary)]">{order.wholesalerName}</strong>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {order.deliveryAddress.governorate}, {order.deliveryAddress.city}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="numeric text-lg font-semibold text-[var(--color-primary-light)]">
                      {formatEgp(order.totalAmount, locale)}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {order.createdAt ? new Date(order.createdAt).toLocaleDateString(locale) : ""}
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="divide-y divide-[var(--color-border-subtle)] px-5">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--color-text-primary)]">
                          {isAr ? item.nameAr || item.name : item.name}
                        </span>
                        <span className="ms-2 numeric text-[10.5px] text-[var(--color-text-muted)]">
                          {item.quantity} {item.unit} × {formatEgp(item.appliedUnitPrice, locale)}
                          {item.unitsPerPack > 1 ? ` (${item.quantity * item.unitsPerPack} pcs)` : ""}
                        </span>
                      </div>
                      <span className="numeric shrink-0 font-semibold text-[var(--color-text-secondary)]">
                        {formatEgp(item.lineSubtotal, locale)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Tracking */}
                {order.shipments && order.shipments.length > 0 && (
                  <div className="mx-5 mt-3 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-status-blue-border)] bg-[var(--color-status-blue-bg)] px-3 py-2 text-xs text-[var(--color-primary-light)]">
                    <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {tr("Shipment:", "الشحنة:")} {order.shipments[order.shipments.length - 1].carrier} —{" "}
                      <span className="numeric">
                        {order.shipments[order.shipments.length - 1].trackingNumber || tr("Dispatched", "تم الشحن")}
                      </span>
                    </span>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border-subtle)] px-5 py-3.5">
                  {(order.status === "DELIVERED" || order.status === "COMPLETED") && !order.receivedIntoInventory && (
                    <button
                      type="button"
                      onClick={() => handleReceiveToInventory(order.id)}
                      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-buttons)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-solid)] px-3.5 py-2 text-xs font-semibold text-white transition-[filter] duration-150 hover:brightness-110 ${focusRing}`}
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      {tr("Receive into Matager Store Inventory", "استلام وإضافة لمخزون متجري")}
                    </button>
                  )}

                  {order.paymentMethod === "BANK_TRANSFER" && order.status === "AWAITING_PAYMENT" && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ref = window.prompt(tr("Enter bank transfer / InstaPay reference number:", "أدخل رقم مرجع التحويل البنكي / إنستا باي:"));
                        if (!ref) return;
                        await marketplaceApi.submitPaymentProof(order.id, { reference: ref });
                        await loadData();
                      }}
                      className={`btn btn-primary text-xs ${focusRing}`}
                    >
                      {tr("Submit Transfer Proof", "تأكيد مرجع التحويل")}
                    </button>
                  )}

                  <button type="button" onClick={() => handleReorder(order.id)} className={btnOutline}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr("Reorder", "إعادة الطلب")}
                  </button>

                  {(order.status === "DELIVERED" || order.status === "COMPLETED") && !order.buyerReviewed && (
                    <button
                      type="button"
                      onClick={() => setReviewOrder(order)}
                      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-buttons)] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-status-amber)] transition-colors duration-150 hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      {tr("Rate Supplier", "تقييم المورد")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDisputeOrder(order)}
                    className={`inline-flex items-center gap-1.5 rounded-[var(--radius-buttons)] border border-[var(--color-status-red-border)] px-3 py-2 text-xs font-semibold text-[var(--color-status-red)] transition-colors duration-150 hover:bg-[var(--color-status-red-bg)] ${focusRing}`}
                  >
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr("Report Issue / Dispute", "فتح شكوى / نزاع")}
                  </button>

                  <button type="button" onClick={() => window.print()} className={btnOutline}>
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr("Print PO", "طباعة أمر الشراء")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("Review Supplier", "تقييم المورد")}
            className="w-full max-w-md space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-pop)]"
          >
            <h3 className="font-heading text-base font-semibold tracking-[-0.01em]">
              {tr("Review Supplier", "تقييم المورد")}
              <span className="ms-1.5 font-normal text-[var(--color-text-muted)]">{reviewOrder.wholesalerName}</span>
            </h3>
            <label className="block">
              <span className="field-label">{tr("Overall Rating (1–5)", "التقييم العام (1–5)")}</span>
              <input
                type="number"
                min={1}
                max={5}
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="field numeric"
              />
            </label>
            <label className="block">
              <span className="field-label">{tr("Comment", "تعليق")}</span>
              <textarea
                rows={3}
                placeholder={tr("Share feedback on product quality, packaging, and delivery...", "شارك تجربتك حول جودة البضاعة والتغليف والالتزام بالتوصيل...")}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="field resize-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setReviewOrder(null)} className="btn btn-secondary text-xs">
                {tr("Cancel", "إلغاء")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await marketplaceApi.submitReview({
                    orderId: reviewOrder.id,
                    overallRating: reviewRating,
                    qualityRating: reviewRating,
                    accuracyRating: reviewRating,
                    packagingRating: reviewRating,
                    deliveryRating: reviewRating,
                    communicationRating: reviewRating,
                    comment: reviewComment || "Great B2B experience",
                  });
                  setReviewOrder(null);
                  setReviewComment("");
                  await loadData();
                }}
                className="btn btn-primary text-xs"
              >
                {tr("Submit Review", "إرسال التقييم")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("Open Dispute", "فتح نزاع")}
            className="w-full max-w-md space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-pop)]"
          >
            <h3 className="font-heading text-base font-semibold tracking-[-0.01em]">
              {tr("Open Dispute", "فتح نزاع")}
              <span className="ms-1.5 font-mono text-[11px] font-normal text-[var(--color-text-muted)]">
                ({disputeOrder.orderNumber})
              </span>
            </h3>
            <label className="block">
              <span className="field-label">{tr("Issue category", "نوع المشكلة")}</span>
              <select
                value={disputeCategory}
                onChange={(e) => setDisputeCategory(e.target.value)}
                className="field"
              >
                <option value="DAMAGED_GOODS">{tr("Damaged Goods", "بضاعة تالفة")}</option>
                <option value="MISSING_QUANTITY">{tr("Missing Quantity", "نقص في الكمية")}</option>
                <option value="WRONG_PRODUCT">{tr("Incorrect Product", "منتج غير مطابق")}</option>
                <option value="DELIVERY_DELAY">{tr("Delivery Delay", "تأخير في التوصيل")}</option>
              </select>
            </label>
            <label className="block">
              <span className="field-label">{tr("Description", "الوصف")}</span>
              <textarea
                rows={3}
                placeholder={tr("Describe the issue in detail...", "اشرح المشكلة بالتفصيل...")}
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                className="field resize-none"
              />
            </label>
            <label className="block">
              <span className="field-label">{tr("Requested resolution", "الحل المطلوب")}</span>
              <input
                placeholder={tr("e.g. replacement, partial refund", "استبدال، استرداد جزئي...")}
                value={disputeRes}
                onChange={(e) => setDisputeRes(e.target.value)}
                className="field"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDisputeOrder(null)} className="btn btn-secondary text-xs">
                {tr("Cancel", "إلغاء")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await marketplaceApi.openDispute({
                    orderId: disputeOrder.id,
                    category: disputeCategory,
                    description: disputeDesc,
                    requestedResolution: disputeRes || "Review by marketplace admin",
                  });
                  setDisputeOrder(null);
                  setDisputeDesc("");
                  setDisputeRes("");
                  setActionMsg(tr("Dispute submitted for marketplace review.", "تم تسجيل النزاع للمراجعة من إدارة السوق."));
                }}
                className="btn btn-danger text-xs"
              >
                {tr("Submit Dispute", "إرسال النزاع")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
