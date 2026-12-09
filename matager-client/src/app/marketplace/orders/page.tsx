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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{tr("My Wholesale Orders & Procurement", "طلبات الجملة والمشتريات")}</h1>
            <p className="text-sm text-slate-500">
              {tr("Track supplier fulfillment, sync received stock into Matager POS/Storefront, and reorder.", "تابع شحن الموردين، وأضف البضاعة المستلمة مباشرة لمخزون متجرك ونقطة البيع.")}
            </p>
          </div>
        </div>

        {/* Buyer KPIs */}
        {analytics && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">{tr("Total Procurement Spend", "إجمالي المشتريات")}</div>
              <div className="mt-1 text-xl font-extrabold text-blue-600">{formatEgp(analytics.totalSpend, locale)}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">{tr("Outstanding Orders", "طلبات قيد التنفيذ")}</div>
              <div className="mt-1 text-xl font-extrabold">{analytics.outstandingOrders}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">{tr("Completed Orders", "طلبات مكتملة")}</div>
              <div className="mt-1 text-xl font-extrabold text-emerald-600">{analytics.completedOrders}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">{tr("Avg. Order Value", "متوسط قيمة الطلب")}</div>
              <div className="mt-1 text-xl font-extrabold">{formatEgp(analytics.averageOrderValue, locale)}</div>
            </div>
          </div>
        )}

        {actionMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>{actionMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {tr("No wholesale orders placed yet.", "لم تقم بإنشاء أي طلبات جملة بعد.")}
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold">{order.orderNumber}</span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                        {order.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {order.paymentMethod} • {order.paymentStatus}
                      </span>
                      {order.receivedIntoInventory && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          <PackageCheck className="h-3.5 w-3.5" />
                          {tr("Synced to Store Inventory", "تمت الإضافة للمخزون")}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {tr("Supplier:", "المورد:")} <strong>{order.wholesalerName}</strong> • {order.deliveryAddress.governorate}, {order.deliveryAddress.city}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-lg font-extrabold text-blue-600">{formatEgp(order.totalAmount, locale)}</div>
                    <div className="text-[11px] text-slate-500">
                      {order.createdAt ? new Date(order.createdAt).toLocaleDateString(locale) : ""}
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="mt-3 space-y-2">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                      <div>
                        <span className="font-bold">{isAr ? item.nameAr || item.name : item.name}</span>
                        <span className="ms-2 text-slate-500">
                          {item.quantity} {item.unit} × {formatEgp(item.appliedUnitPrice, locale)}
                          {item.unitsPerPack > 1 ? ` (${item.quantity * item.unitsPerPack} pcs)` : ""}
                        </span>
                      </div>
                      <span className="font-bold">{formatEgp(item.lineSubtotal, locale)}</span>
                    </div>
                  ))}
                </div>

                {/* Tracking */}
                {order.shipments && order.shipments.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
                    <Truck className="h-4 w-4" />
                    <span>
                      {tr("Shipment:", "الشحنة:")} {order.shipments[order.shipments.length - 1].carrier} —{" "}
                      {order.shipments[order.shipments.length - 1].trackingNumber || tr("Dispatched", "تم الشحن")}
                    </span>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {(order.status === "DELIVERED" || order.status === "COMPLETED") && !order.receivedIntoInventory && (
                    <button
                      type="button"
                      onClick={() => handleReceiveToInventory(order.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <PackageCheck className="h-4 w-4" />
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
                      className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      {tr("Submit Transfer Proof", "تأكيد مرجع التحويل")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleReorder(order.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {tr("Reorder", "إعادة الطلب")}
                  </button>

                  {(order.status === "DELIVERED" || order.status === "COMPLETED") && !order.buyerReviewed && (
                    <button
                      type="button"
                      onClick={() => setReviewOrder(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
                    >
                      <Star className="h-3.5 w-3.5" />
                      {tr("Rate Supplier", "تقييم المورد")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDisputeOrder(order)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    {tr("Report Issue / Dispute", "فتح شكوى / نزاع")}
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {tr("Print PO", "طباعة أمر الشراء")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 dark:bg-slate-900">
            <h3 className="text-base font-bold">{tr("Review Supplier", "تقييم المورد")}: {reviewOrder.wholesalerName}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold">{tr("Overall Rating (1–5)", "التقييم العام (1–5)")}</label>
              <input
                type="number"
                min={1}
                max={5}
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <textarea
              rows={3}
              placeholder={tr("Share feedback on product quality, packaging, and delivery...", "شارك تجربتك حول جودة البضاعة والتغليف والالتزام بالتوصيل...")}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewOrder(null)} className="rounded-xl border px-4 py-2 text-xs font-semibold">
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
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
              >
                {tr("Submit Review", "إرسال التقييم")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 dark:bg-slate-900">
            <h3 className="text-base font-bold">{tr("Open Dispute", "فتح نزاع")} ({disputeOrder.orderNumber})</h3>
            <select
              value={disputeCategory}
              onChange={(e) => setDisputeCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="DAMAGED_GOODS">{tr("Damaged Goods", "بضاعة تالفة")}</option>
              <option value="MISSING_QUANTITY">{tr("Missing Quantity", "نقص في الكمية")}</option>
              <option value="WRONG_PRODUCT">{tr("Incorrect Product", "منتج غير مطابق")}</option>
              <option value="DELIVERY_DELAY">{tr("Delivery Delay", "تأخير في التوصيل")}</option>
            </select>
            <textarea
              rows={3}
              placeholder={tr("Describe the issue in detail...", "اشرح المشكلة بالتفصيل...")}
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              placeholder={tr("Requested resolution (e.g. replacement, partial refund)", "الحل المطلوب (استبدال، استرداد جزئي...)")}
              value={disputeRes}
              onChange={(e) => setDisputeRes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisputeOrder(null)} className="rounded-xl border px-4 py-2 text-xs font-semibold">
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
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white"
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
