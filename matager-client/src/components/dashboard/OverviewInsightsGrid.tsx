"use client";

import React from "react";
import { useDash } from "@/lib/useDash";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { OrderDetailsModal } from "./OrderDetailsModal";
import type { DashboardSectionId, OverviewAnalytics } from "./overview-analytics";
import type { LiveOrder } from "@/lib/storeowner-service";
import { surface, divider, eyebrow, btnGhost, focusRing } from "./ui/styles";

const BLUE_PRIMARY = "var(--color-primary-light)";
const BLUE_TINT_BG = "color-mix(in srgb, var(--color-primary-light) 12%, transparent)";
const BLUE_TINT_BORDER = "color-mix(in srgb, var(--color-primary-light) 28%, transparent)";

interface OverviewInsightsGridProps {
  analytics: OverviewAnalytics;
  currency: string;
  onNavigate?: (section: DashboardSectionId) => void;
}

const statusToneStyle = (status: string): React.CSSProperties => {
  switch (status) {
    case "Delivered":
    case "Completed":
      return {
        color: BLUE_PRIMARY,
        backgroundColor: "color-mix(in srgb, var(--color-primary-light) 16%, transparent)",
        borderColor: "color-mix(in srgb, var(--color-primary-light) 35%, transparent)",
      };
    case "Accepted":
    case "Shipped":
      return {
        color: BLUE_PRIMARY,
        backgroundColor: BLUE_TINT_BG,
        borderColor: BLUE_TINT_BORDER,
      };
    case "Cancelled":
      return {
        color: "color-mix(in srgb, var(--color-primary-light) 70%, var(--color-text-muted))",
        backgroundColor: "color-mix(in srgb, var(--color-primary-light) 6%, transparent)",
        borderColor: "var(--color-border-subtle)",
      };
    default:
      return {
        color: BLUE_PRIMARY,
        backgroundColor: "color-mix(in srgb, var(--color-primary-light) 9%, transparent)",
        borderColor: BLUE_TINT_BORDER,
      };
  }
};

export const OverviewInsightsGrid: React.FC<OverviewInsightsGridProps> = ({
  analytics,
  currency,
  onNavigate,
}) => {
  const { tr, locale } = useDash();
  const { orders, posNodes, discounts, editOrder, removeOrder } = useStoreOwnerData();
  const { openCrudModal, closeCrudModal } = useDashboardModal();

  const recentFive = orders.slice(0, 5);
  const { topProducts, categoryMix, inventory } = analytics;

  const openOrderPreview = (order: LiveOrder) => {
    openCrudModal({
      mode: "edit",
      entity: "order",
      title: `${tr("Order", "طلب")} ${(order as any).orderNumber || order.id}`,
      hideFooter: true,
      children: (
        <OrderDetailsModal
          order={order}
          onClose={closeCrudModal}
          onEdit={() => {
            closeCrudModal();
            onNavigate?.("orders");
          }}
          onCancel={async (o) => {
            await editOrder(o.id, { status: "Cancelled", variant: "danger" });
          }}
          onDelete={async (o) => {
            await removeOrder(o.id);
            closeCrudModal();
          }}
          onStatusChange={async (o, nextStatus) => {
            const variant =
              nextStatus === "Delivered"
                ? "success"
                : nextStatus === "Cancelled"
                  ? "danger"
                  : nextStatus === "Pending"
                    ? "pending"
                    : "info";
            await editOrder(o.id, { status: nextStatus, variant });
          }}
        />
      ),
    });
  };

  const formatShortDate = (raw?: string) => {
    if (!raw) return tr("Just now", "الآن");
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return tr("Just now", "الآن");
    return d.toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Row 1: Combined Top Selling Products & Inventory Health */}
      <section className={`${surface} overflow-hidden`}>
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[var(--color-border-subtle)]">
          {/* Top Selling Products + Category Mix */}
          <div className="p-3.5 sm:p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="min-w-0">
                  <h3 className={eyebrow}>{tr("Top Selling Products", "المنتجات الأكثر مبيعاً")}</h3>
                  <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                    {tr(
                      "Ranked by revenue in the selected period",
                      "مرتبة حسب الإيرادات خلال الفترة المحددة",
                    )}
                  </p>
                </div>
                {onNavigate && (
                  <button type="button" onClick={() => onNavigate("catalog")} className={btnGhost}>
                    {tr("Catalog", "الكتالوج")}
                  </button>
                )}
              </div>

              {topProducts.length === 0 ? (
                <div className="py-6 text-center rounded-lg bg-[var(--color-surface-elevated)] border border-dashed border-[var(--color-border)]">
                  <i className="bi bi-trophy text-lg text-[var(--color-primary-light)]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] mt-1.5">
                    {tr("No product sales recorded in this period", "لا توجد مبيعات منتجات في هذه الفترة")}
                  </p>
                  <p className="text-[10.5px] text-[var(--color-text-muted)] mt-0.5">
                    {tr(
                      "Best-selling items and category shares will appear automatically.",
                      "ستظهر المنتجات الأكثر مبيعاً وتوزيع الفئات تلقائياً.",
                    )}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border-subtle)] border border-[var(--color-border-subtle)] rounded-lg overflow-hidden">
                  {topProducts.map((item, index) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 bg-[var(--color-surface)] flex items-center gap-2.5"
                    >
                      <span
                        className="w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: BLUE_TINT_BG,
                          borderColor: BLUE_TINT_BORDER,
                          color: BLUE_PRIMARY,
                        }}
                      >
                        {index + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                            {item.name}
                          </p>
                          <span className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums shrink-0">
                            {currency} {item.revenue.toLocaleString()}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
                          <span className="truncate">
                            {item.unitsSold} {tr("sold", "مباع")}
                            {item.category ? ` · ${item.category}` : ""}
                            {item.stockQty !== undefined
                              ? ` · ${item.stockQty} ${tr("left", "متبقي")}`
                              : ""}
                          </span>
                          <span className="font-mono font-semibold text-[var(--color-primary-light)] shrink-0">
                            {item.sharePct}%
                          </span>
                        </div>

                        <div className="mt-1 h-1 w-full rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--color-primary-light)] transition-[width] duration-500"
                            style={{ width: `${Math.max(item.sharePct, 4)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {categoryMix.length > 0 && (
              <div className={`mt-3 pt-2.5 border-t ${divider}`}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  {tr("Category Revenue Share", "حصة الفئات من المبيعات")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {categoryMix.map((c) => (
                    <span
                      key={c.category}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10.5px] bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                    >
                      <span className="font-medium truncate max-w-[120px]">{c.category}</span>
                      <span className="font-bold text-[var(--color-primary-light)] tabular-nums">
                        {c.sharePct}%
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Inventory Health & Restock Alerts */}
          <div className="p-3.5 sm:p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="min-w-0">
                  <h3 className={eyebrow}>{tr("Inventory Health & Valuation", "صحة المخزون وقيمته")}</h3>
                  <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                    {tr("Total Stock Value:", "إجمالي قيمة المخزون:")}{" "}
                    <strong className="text-[var(--color-text-primary)] tabular-nums">
                      {currency} {inventory.inventoryValue.toLocaleString()}
                    </strong>
                  </p>
                </div>
                {onNavigate && (
                  <button type="button" onClick={() => onNavigate("catalog")} className={btnGhost}>
                    {tr("Manage Stock", "إدارة المخزون")}
                  </button>
                )}
              </div>

              {/* 3 Combined Blue-Unified Health Counters */}
              <div className="grid grid-cols-3 gap-px bg-[var(--color-border-subtle)] border border-[var(--color-border-subtle)] rounded-lg overflow-hidden mb-3">
                <div
                  className="p-2.5"
                  style={{ backgroundColor: "color-mix(in srgb, var(--color-primary-light) 13%, var(--color-surface))" }}
                >
                  <p className="text-[9.5px] font-bold uppercase text-[var(--color-primary-light)]">
                    {tr("Healthy", "متوفر")}
                  </p>
                  <p className="text-lg font-bold font-heading text-[var(--color-text-primary)] tabular-nums mt-0.5">
                    {inventory.healthyCount}
                  </p>
                </div>
                <div
                  className="p-2.5"
                  style={{ backgroundColor: "color-mix(in srgb, var(--color-primary-light) 7%, var(--color-surface))" }}
                >
                  <p className="text-[9.5px] font-bold uppercase text-[var(--color-primary-light)]">
                    {tr("Low (≤5)", "منخفض (≤5)")}
                  </p>
                  <p className="text-lg font-bold font-heading text-[var(--color-text-primary)] tabular-nums mt-0.5">
                    {inventory.lowStockCount}
                  </p>
                </div>
                <div className="p-2.5 bg-[var(--color-surface)]">
                  <p className="text-[9.5px] font-bold uppercase text-[var(--color-text-muted)]">
                    {tr("Out of Stock", "نفد المخزون")}
                  </p>
                  <p className="text-lg font-bold font-heading text-[var(--color-text-primary)] tabular-nums mt-0.5">
                    {inventory.outOfStockCount}
                  </p>
                </div>
              </div>

              {/* Restock Alert List */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  {tr("Restock Priority Queue", "أولوية إعادة التزويد")}
                </p>

                {inventory.restockAlerts.length === 0 ? (
                  <div className="py-5 text-center rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
                    <i
                      className="bi bi-check-circle text-base text-[var(--color-primary-light)]"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-semibold text-[var(--color-text-primary)] mt-1">
                      {inventory.totalProducts > 0
                        ? tr("All SKUs are well stocked", "جميع المنتجات متوفرة بكميات آمنة")
                        : tr("Add your first product to track stock", "أضف منتجك الأول لمتابعة المخزون")}
                    </p>
                  </div>
                ) : (
                  <ul className={`divide-y ${divider} rounded-lg border border-[var(--color-border-subtle)] overflow-hidden`}>
                    {inventory.restockAlerts.map((prod) => {
                      const isOut = Number(prod.stockQty ?? 0) <= 0;
                      return (
                        <li
                          key={prod.id}
                          className="px-3 py-2 bg-[var(--color-surface)] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                              {prod.name}
                            </p>
                            <p className="text-[10px] text-[var(--color-text-muted)] font-mono truncate">
                              {prod.sku} · {currency} {Number(prod.price || 0).toLocaleString()}
                            </p>
                          </div>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 tabular-nums"
                            style={statusToneStyle(isOut ? "Cancelled" : "Pending")}
                          >
                            {isOut
                              ? tr("0 left", "نفد")
                              : tr(`${prod.stockQty} left`, `متبقي ${prod.stockQty}`)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Combined Recent Orders Feed & POS / Promos / Staff */}
      <section className={`${surface} overflow-hidden`}>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[var(--color-border-subtle)]">
          {/* Recent Orders Live Feed */}
          <div className="p-3.5 sm:p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="min-w-0">
                  <h3 className={eyebrow}>{tr("Recent Orders", "أحدث الطلبات")}</h3>
                  <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                    {tr("Click any order to inspect or update status", "اضغط على أي طلب للمعاينة أو تحديث الحالة")}
                  </p>
                </div>
                {onNavigate && (
                  <button type="button" onClick={() => onNavigate("orders")} className={btnGhost}>
                    {tr("View All", "عرض الكل")}
                  </button>
                )}
              </div>

              {recentFive.length === 0 ? (
                <div className="py-6 text-center rounded-lg bg-[var(--color-surface-elevated)] border border-dashed border-[var(--color-border)]">
                  <i className="bi bi-bag text-lg text-[var(--color-primary-light)]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] mt-1.5">
                    {tr("No orders yet", "لا توجد طلبات حتى الآن")}
                  </p>
                  <p className="text-[10.5px] text-[var(--color-text-muted)] mt-0.5">
                    {tr(
                      "Storefront and POS orders will stream here in real time.",
                      "ستظهر طلبات المتجر الإلكتروني والكاشير هنا فوراً.",
                    )}
                  </p>
                </div>
              ) : (
                <div className={`rounded-lg border border-[var(--color-border-subtle)] overflow-hidden divide-y ${divider}`}>
                  {recentFive.map((order) => {
                    const isPos =
                      String((order as any).channel || "").toUpperCase() === "POS" ||
                      String(order.id).toUpperCase().startsWith("POS");
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => openOrderPreview(order)}
                        className={`w-full px-3 py-2 bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-colors flex items-center justify-between gap-3 text-start ${focusRing}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                              {order.customer}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase"
                              style={{
                                backgroundColor: BLUE_TINT_BG,
                                color: BLUE_PRIMARY,
                              }}
                            >
                              {isPos ? "POS" : tr("Online", "أونلاين")}
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 truncate">
                            <span className="font-mono">{(order as any).orderNumber || order.id}</span>{" "}
                            · {order.items?.length || 1} {tr("items", "قطع")} ·{" "}
                            {formatShortDate(order.created_at)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold font-heading text-[var(--color-text-primary)] tabular-nums">
                            {order.total}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border"
                            style={statusToneStyle(order.status)}
                          >
                            {order.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Live POS Terminals, Active Discounts & Team */}
          <div className="divide-y divide-[var(--color-border-subtle)] flex flex-col justify-between">
            <div className="p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <h3 className={eyebrow}>{tr("POS Terminals", "نقاط البيع POS")}</h3>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-bold border"
                    style={{
                      backgroundColor: BLUE_TINT_BG,
                      borderColor: BLUE_TINT_BORDER,
                      color: BLUE_PRIMARY,
                    }}
                  >
                    {analytics.activePosCount}/{analytics.totalPosCount} {tr("online", "نشط")}
                  </span>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate("store")}
                    className="text-[11px] font-semibold text-[var(--color-primary-light)] hover:underline"
                  >
                    {tr("Manage", "إدارة")}
                  </button>
                )}
              </div>

              {posNodes.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)] py-2">
                  {tr("No POS terminals configured yet.", "لم يتم إعداد نقاط بيع بعد.")}
                </p>
              ) : (
                <div className="divide-y divide-[var(--color-border-subtle)] border border-[var(--color-border-subtle)] rounded-lg overflow-hidden">
                  {posNodes.slice(0, 3).map((node) => {
                    const isOnline = node.status === "Active";
                    return (
                      <div
                        key={node.id}
                        className="px-3 py-2 bg-[var(--color-surface)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor: isOnline
                                  ? BLUE_PRIMARY
                                  : "var(--color-text-muted)",
                              }}
                            />
                            <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                              {node.name}
                            </p>
                          </div>
                          <p className="text-[10px] text-[var(--color-text-muted)] truncate mt-0.5">
                            {node.branch} · {node.staffName}
                          </p>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                            {currency} {Number(node.todaySales || 0).toLocaleString()}
                          </p>
                          <p className="text-[10px] text-[var(--color-text-muted)] tabular-nums">
                            {node.todayOrders || 0} {tr("today", "اليوم")}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Combined Active Promos & Staff Strip */}
            <div className="grid grid-cols-2 divide-x rtl:divide-x-reverse divide-[var(--color-border-subtle)]">
              <button
                type="button"
                onClick={() => onNavigate?.("catalog")}
                className={`p-3 bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-start transition-colors ${focusRing}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                    {tr("Active Promos", "العروض النشطة")}
                  </span>
                  <i className="bi bi-tag text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
                </div>
                <p className="text-lg font-bold font-heading text-[var(--color-text-primary)] mt-1 tabular-nums">
                  {analytics.activeDiscountsCount}
                </p>
                <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 truncate">
                  {discounts.length > 0
                    ? tr(
                      `${analytics.totalDiscountRedemptions} total uses`,
                      `${analytics.totalDiscountRedemptions} استخدام`,
                    )
                    : tr("Create promo code", "إنشاء كود خصم")}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate?.("store")}
                className={`p-3 bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] text-start transition-colors ${focusRing}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                    {tr("Active Staff", "الفريق النشط")}
                  </span>
                  <i className="bi bi-person-badge text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
                </div>
                <p className="text-lg font-bold font-heading text-[var(--color-text-primary)] mt-1 tabular-nums">
                  {analytics.activeTeamCount}
                </p>
                <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 truncate">
                  {tr("Cashiers & managers", "كاشير ومديرون")}
                </p>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};