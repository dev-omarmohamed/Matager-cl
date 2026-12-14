"use client";

import React, { useMemo, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { normalizeSearchText } from "@/lib/dashboard-search";
import { OrderDetailsModal } from "./OrderDetailsModal";
import { UniversalScannerModal } from "@/components/barcode/UniversalScannerModal";
import { barcodeApi } from "@/lib/barcode-api";
import { btnPrimary, btnGhost, btnIcon, focusRing, scrollNone } from "./ui/styles";

type Stage = "Pending" | "Accepted" | "Shipped" | "Delivered" | "Cancelled";
type Tone = "amber" | "blue" | "purple" | "green" | "red";
type ChannelFilter = "all" | "ONLINE" | "POS";
type SortOption = "newest" | "oldest" | "highest" | "lowest";

const PAGE_SIZE = 10;

const inStage = (status: string, stage: Stage) =>
  stage === "Delivered"
    ? status === "Delivered" || status === "Completed"
    : status === stage;

const getOrderTone = (status: string): Tone => {
  switch (status) {
    case "Accepted":
      return "blue";
    case "Shipped":
      return "purple";
    case "Delivered":
    case "Completed":
      return "green";
    case "Cancelled":
      return "red";
    case "Pending":
    default:
      return "amber";
  }
};

const statusToVariant: Record<Stage, string> = {
  Pending: "pending",
  Accepted: "info",
  Shipped: "info",
  Delivered: "success",
  Cancelled: "danger",
};

const pillToneClasses: Record<Tone, string> = {
  amber:
    "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]",
  blue:
    "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]",
  purple:
    "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)] border-[var(--color-status-purple-border)]",
  green:
    "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]",
  red:
    "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]",
};

const dotToneClasses: Record<Tone, string> = {
  amber: "bg-[var(--color-status-amber)]",
  blue: "bg-[var(--color-status-blue)]",
  purple: "bg-[var(--color-status-purple)]",
  green: "bg-[var(--color-status-green)]",
  red: "bg-[var(--color-status-red)]",
};

const getInitials = (name: string) => {
  const parts = (name || "GC").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

interface RecentOrdersProps {
  externalFilter?: string;
}

export const RecentOrders: React.FC<RecentOrdersProps> = ({
  externalFilter = "",
}) => {
  const { t, tr, isRtl } = useDash();
  const { orders, storeConfig, storeId, addOrder, editOrder, removeOrder } = useStoreOwnerData();
  const { openCrudModal, closeCrudModal } = useDashboardModal();

  const [query, setQuery] = useState("");
  const [orderScannerOpen, setOrderScannerOpen] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);

  const currency = storeConfig?.currency || "EGP";

  const openCreate = () =>
    openCrudModal({
      mode: "create",
      entity: "order",
      title: tr("Create New Order", "إنشاء طلب جديد"),
      onSubmit: async (d) => {
        await addOrder({
          customer: d.customer,
          phone: d.phone,
          email: d.email,
          address: d.address,
          amount: Number(d.amount) || 0,
          status: d.status || "Pending",
          total: `${currency} ${Number(d.amount || 0).toLocaleString()}`,
        });
      },
    });

  const openEdit = (ord: any) =>
    openCrudModal({
      mode: "edit",
      entity: "order",
      title: tr(`Edit Order ${ord.id}`, `تعديل الطلب ${ord.id}`),
      initialData: {
        customer: ord.customer,
        phone: ord.phone,
        email: ord.email,
        address: ord.address,
        amount: ord.amount,
        status: ord.status,
      },
      onSubmit: async (d) => {
        await editOrder(ord.id, {
          customer: d.customer,
          phone: d.phone,
          email: d.email,
          address: d.address,
          amount: Number(d.amount) || ord.amount,
          status: d.status,
          total: `${currency} ${Number(d.amount || ord.amount).toLocaleString()}`,
        });
      },
    });

  const openDelete = (ord: any) =>
    openCrudModal({
      mode: "delete",
      entity: "order",
      title: tr(`Confirm Deleting Order ${ord.id}`, `تأكيد حذف الطلب ${ord.id}`),
      initialData: { id: ord.id, name: `${ord.customer} (${ord.total})` },
      onDelete: async () => {
        await removeOrder(ord.id);
      },
    });

  const cancelOrder = (ord: any) =>
    editOrder(ord.id, { status: "Cancelled", variant: "danger" as any });

  const updateOrderStatus = (ord: any, nextStatus: Stage) =>
    editOrder(ord.id, {
      status: nextStatus,
      variant: (statusToVariant[nextStatus] || "pending") as any,
    });

  const openDetails = (ord: any) =>
    openCrudModal({
      mode: "view",
      entity: "order",
      title: tr(`Order ${ord.id}`, `الطلب ${ord.id}`),
      description: ord.created_at
        ? new Date(ord.created_at).toLocaleString(isRtl ? "ar-EG" : "en-US", {
            dateStyle: "medium",
            timeStyle: "short",
          })
        : tr("Order details & fulfillment status.", "تفاصيل الطلب وحالة التنفيذ."),
      hideFooter: true,
      children: (
        <OrderDetailsModal
          order={ord}
          onClose={closeCrudModal}
          onEdit={openEdit}
          onCancel={cancelOrder}
          onDelete={openDelete}
          onStatusChange={updateOrderStatus}
        />
      ),
    });

  const stages = useMemo<{ id: Stage; label: string; tone: Tone }[]>(
    () => [
      { id: "Pending", label: t.recentOrders.summary.pending, tone: "amber" },
      { id: "Accepted", label: t.recentOrders.summary.accepted, tone: "blue" },
      { id: "Shipped", label: t.recentOrders.summary.shipped, tone: "purple" },
      { id: "Delivered", label: t.recentOrders.summary.delivered, tone: "green" },
      { id: "Cancelled", label: t.recentOrders.summary.returned, tone: "red" },
    ],
    [t]
  );

  const stageLabelMap = useMemo(
    () =>
      Object.fromEntries(stages.map((s) => [s.id, s.label])) as Record<Stage, string>,
    [stages]
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(
        stages.map((s) => [
          s.id,
          orders.filter((o) => inStage(o.status, s.id)).length,
        ])
      ) as Record<Stage, number>,
    [orders, stages]
  );

  const metrics = useMemo(() => {
    const total = orders.length;
    const activeOrders = orders.filter((o) => o.status !== "Cancelled");
    const revenue = activeOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const avgValue = activeOrders.length > 0 ? Math.round(revenue / activeOrders.length) : 0;
    const awaiting = counts.Pending + counts.Accepted;
    const fulfillmentPct = total > 0 ? Math.round((counts.Delivered / total) * 100) : 0;
    return { total, revenue, avgValue, awaiting, fulfillmentPct, delivered: counts.Delivered };
  }, [orders, counts]);

  const filtered = useMemo(() => {
    const matchesText = (o: any, needle: string) => {
      const n = normalizeSearchText(needle);
      if (!n) return true;
      const itemsText = Array.isArray(o.items)
        ? o.items.map((it: any) => it?.name || "").join(" ")
        : "";
      return (
        normalizeSearchText(o.customer).includes(n) ||
        normalizeSearchText(o.id).includes(n) ||
        normalizeSearchText(o.orderNumber).includes(n) ||
        normalizeSearchText(o.phone).includes(n) ||
        normalizeSearchText(o.email).includes(n) ||
        normalizeSearchText(o.status).includes(n) ||
        normalizeSearchText(itemsText).includes(n)
      );
    };

    const list = orders.filter((o: any) => {
      if (!matchesText(o, externalFilter) || !matchesText(o, query)) return false;
      if (stage && !inStage(o.status, stage)) return false;
      if (channelFilter !== "all") {
        const ch = String(o.channel || "ONLINE").toUpperCase();
        if (ch !== channelFilter) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "oldest") {
        return String(a.created_at || "").localeCompare(String(b.created_at || ""));
      }
      if (sortBy === "highest") {
        return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      }
      if (sortBy === "lowest") {
        return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      }
      return String(b.created_at || "").localeCompare(String(a.created_at || ""));
    });
  }, [orders, externalFilter, query, stage, channelFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const shown = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  const hasActiveFilters = Boolean(query.trim() || stage || channelFilter !== "all");

  const resetFilters = () => {
    setQuery("");
    setStage(null);
    setChannelFilter("all");
    setSortBy("newest");
    setPage(1);
  };

  const formatDateParts = (iso?: string) => {
    if (!iso) return { date: "—", time: "" };
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { date: "—", time: "" };
    const locale = isRtl ? "ar-EG" : "en-US";
    return {
      date: d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" }),
      time: d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
    };
  };

  const getLocalizedStatus = (status: string) => {
    if (status === "Completed") return stageLabelMap.Delivered || status;
    return stageLabelMap[status as Stage] || status;
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
              {t.recentOrders.title}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              {metrics.total}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
            {tr(
              "Track fulfillment pipelines, verify customer payments, and manage storefront & POS orders.",
              "تتبّع مراحل تنفيذ الطلبات، راجع مدفوعات العملاء، وأدِر طلبات المتجر ونقاط البيع."
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOrderScannerOpen(true)}
            className={btnGhost}
            title={tr("Scan Order or Shipment QR", "امسح رمز QR للطلب أو الشحنة")}
          >
            <i className="bi bi-qr-code-scan" aria-hidden="true" />
            <span>{tr("Scan Order QR", "مسح QR الطلب")}</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            aria-label={tr("New Order", "طلب جديد")}
            className={btnPrimary}
          >
            <i className="bi bi-plus-lg" aria-hidden="true" />
            <span>{tr("New Order", "طلب جديد")}</span>
          </button>
        </div>

        <UniversalScannerModal
          open={orderScannerOpen}
          onClose={() => setOrderScannerOpen(false)}
          title="Scan Order or Shipment QR"
          titleAr="امسح رمز QR للطلب أو الشحنة"
          onScan={async (code, src) => {
            if (storeId) {
              try {
                const res = await barcodeApi.processScan(storeId, {
                  rawValue: code,
                  source: src,
                  context: "ORDER",
                });
                if (res.found && res.order) {
                  const found = orders.find(
                    (o) => o.id === res.order?.id || o.id === res.order?.orderNumber,
                  );
                  setQuery(String(res.order.orderNumber || res.order.id || code));
                  return String(found?.id || res.order.orderNumber || code);
                }
              } catch {
                // Fall back to search filter
              }
            }
            setQuery(code);
            return code;
          }}
        />
      </div>

      {/* ── Executive KPI Strip ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)] shadow-[var(--shadow-glass-card)]">
        <div className="bg-[var(--color-surface)] p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Total Orders", "إجمالي الطلبات")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-primary-light)]">
              <i className="bi bi-bag-check text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.total.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums">
              {counts.Cancelled > 0
                ? tr(`${counts.Cancelled} cancelled`, `${counts.Cancelled} ملغى`)
                : tr("All active", "جميعها نشطة")}
            </span>
          </div>
        </div>

        <div className="bg-[var(--color-surface)] p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Order Volume", "حجم المبيعات")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-status-green)]">
              <i className="bi bi-cash-stack text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span dir="ltr" className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)] truncate">
              {currency} {metrics.revenue.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums shrink-0">
              {tr("Avg", "متوسط")} {metrics.avgValue.toLocaleString()}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setStage((cur) => (cur === "Pending" ? null : "Pending"));
            setPage(1);
          }}
          className={`p-4 sm:p-5 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${
            stage === "Pending"
              ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-status-amber)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Needs Attention", "بانتظار التنفيذ")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)]">
              <i className="bi bi-clock-history text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.awaiting}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                counts.Pending > 0
                  ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                  : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
              }`}
            >
              {counts.Pending} {tr("pending", "معلق")}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStage((cur) => (cur === "Delivered" ? null : "Delivered"));
            setPage(1);
          }}
          className={`p-4 sm:p-5 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${
            stage === "Delivered"
              ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-status-green)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Fulfillment Rate", "نسبة الإتمام")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)]">
              <i className="bi bi-check2-circle text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.fulfillmentPct}%
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums">
              {metrics.delivered} {tr("delivered", "مكتمل")}
            </span>
          </div>
        </button>
      </div>

      {/* ── Main Orders Data Table Container ── */}
      <section className="rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-glass-card)] overflow-hidden">
        {/* Stage Filter Tabs */}
        <div
          role="tablist"
          aria-label={tr("Order status filter", "تصفية حالة الطلبات")}
          className={`flex items-center gap-1 px-3 sm:px-4 pt-2.5 border-b border-[var(--color-border-subtle)] overflow-x-auto ${scrollNone}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={stage === null}
            onClick={() => {
              setStage(null);
              setPage(1);
            }}
            className={`relative shrink-0 flex items-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
              stage === null
                ? "text-[var(--color-primary-light)]"
                : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            <span>{tr("All Orders", "الكل")}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                stage === null
                  ? "bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)]"
                  : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]"
              }`}
            >
              {metrics.total}
            </span>
            {stage === null && (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-primary-light)]" />
            )}
          </button>

          {stages.map((s) => {
            const active = stage === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStage((cur) => (cur === s.id ? null : s.id));
                  setPage(1);
                }}
                className={`relative shrink-0 flex items-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
                  active
                    ? "text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${dotToneClasses[s.tone]}`} />
                <span>{s.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                    active
                      ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
                      : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]"
                  }`}
                >
                  {counts[s.id]}
                </span>
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-primary-light)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Filters Toolbar */}
        <div className="p-3 sm:p-4 border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_30%,transparent)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <i
              className="bi bi-search absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={tr(
                "Search order ID, customer, phone, or email…",
                "ابحث برقم الطلب أو العميل أو الهاتف…"
              )}
              aria-label={tr(
                "Search order ID, customer, phone, or email",
                "ابحث برقم الطلب أو العميل أو الهاتف"
              )}
              className="w-full rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] py-2 ps-9 pe-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] font-ui transition-all focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label={tr("Clear search", "مسح البحث")}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer p-0.5"
              >
                <i className="bi bi-x-lg text-[10px]" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Channel Segmented Filter */}
            <div className="inline-flex items-center rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] p-0.5">
              {(
                [
                  { id: "all", label: tr("All", "الكل") },
                  { id: "ONLINE", label: tr("Online", "أونلاين") },
                  { id: "POS", label: tr("POS", "كاشير") },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChannelFilter(ch.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    channelFilter === ch.id
                      ? "bg-[var(--color-primary-light)] text-white shadow-xs"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              aria-label={tr("Sort orders", "ترتيب الطلبات")}
              className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)] cursor-pointer"
            >
              <option value="newest">{tr("Newest first", "الأحدث أولاً")}</option>
              <option value="oldest">{tr("Oldest first", "الأقدم أولاً")}</option>
              <option value="highest">{tr("Highest total", "الأعلى قيمة")}</option>
              <option value="lowest">{tr("Lowest total", "الأقل قيمة")}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className={`${btnGhost} !rounded-xl !py-1.5`}
              >
                <i className="bi bi-arrow-counterclockwise text-xs" aria-hidden="true" />
                <span>{tr("Reset", "إعادة ضبط")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        {shown.length === 0 ? (
          <div className="px-6 py-14 flex flex-col items-center justify-center text-center gap-2.5">
            <span className="w-11 h-11 rounded-[var(--radius-cards)] flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
              <i className="bi bi-bag text-xl" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">
              {hasActiveFilters
                ? tr("No matching orders found", "لا توجد طلبات مطابقة")
                : tr("No orders recorded yet", "لا توجد طلبات مسجلة بعد")}
            </p>
            <p className="text-xs text-[var(--color-text-muted)] max-w-xs">
              {hasActiveFilters
                ? tr(
                    "Try adjusting your search query, status tab, or channel filter.",
                    "جرّب تعديل البحث أو حالة الطلب أو قناة البيع."
                  )
                : tr(
                    "Orders placed through your storefront or POS terminals will appear here in real time.",
                    "الطلبات الواردة من متجرك الإلكتروني أو نقاط البيع ستظهر هنا فور إتمامها."
                  )}
            </p>
            <div className="mt-2">
              {hasActiveFilters ? (
                <button type="button" onClick={resetFilters} className={btnGhost}>
                  <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                  <span>{tr("Reset Filters", "إعادة ضبط التصفية")}</span>
                </button>
              ) : (
                <button type="button" onClick={openCreate} className={btnPrimary}>
                  <i className="bi bi-plus-circle" aria-hidden="true" />
                  <span>{tr("Create First Order", "إنشاء أول طلب")}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_50%,transparent)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="py-3 px-4 text-start font-semibold">
                      {t.recentOrders.originalTable.thOrderId}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {t.recentOrders.originalTable.thCustomer}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("Items", "المنتجات")}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("Date", "التاريخ")}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {t.recentOrders.originalTable.thStatus}
                    </th>
                    <th className="py-3 px-4 text-end font-semibold">
                      {t.recentOrders.originalTable.thTotal}
                    </th>
                    <th className="py-3 px-4 text-end font-semibold w-[96px]">
                      {tr("Actions", "إجراءات")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {shown.map((ord: any) => {
                    const tone = getOrderTone(ord.status);
                    const { date, time } = formatDateParts(ord.created_at);
                    const channel = String(ord.channel || "ONLINE").toUpperCase();
                    const payment = String(ord.paymentMethod || "Cash");
                    const itemsList = Array.isArray(ord.items) ? ord.items : [];
                    const totalQty = itemsList.reduce((acc: number, it: any) => acc + (Number(it.qty) || 1), 0);
                    const firstItemName = itemsList[0]?.name || tr("Order Item", "منتج");
                    const extraItemsCount = Math.max(0, itemsList.length - 1);

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => openDetails(ord)}
                        className="group transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_45%,transparent)] cursor-pointer"
                      >
                        {/* Order ID & Channel */}
                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              dir="ltr"
                              className="text-xs font-mono font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-primary-light)] transition-colors text-start"
                            >
                              {ord.orderNumber || ord.id}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--color-text-muted)]">
                              <i
                                className={`bi ${channel === "POS" ? "bi-pc-display" : "bi-globe2"} text-[10px]`}
                                aria-hidden="true"
                              />
                              <span>{channel === "POS" ? tr("POS Terminal", "نقطة بيع") : tr("Online Store", "متجر إلكتروني")}</span>
                            </span>
                          </div>
                        </td>

                        {/* Customer */}
                        <td className="py-3.5 px-4 align-middle max-w-[220px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold bg-[color-mix(in_srgb,var(--color-primary-light)_12%,transparent)] text-[var(--color-primary-light)] border border-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)]">
                              {getInitials(ord.customer)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                                {ord.customer}
                              </p>
                              <p dir="ltr" className="text-[11px] text-[var(--color-text-muted)] truncate text-start">
                                {ord.phone || ord.email || tr("Walk-in / Direct", "عميل مباشر")}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Items */}
                        <td className="py-3.5 px-4 align-middle max-w-[200px]">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                              {firstItemName}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                              {totalQty} {tr(totalQty === 1 ? "unit" : "units", "قطعة")}
                              {extraItemsCount > 0 && ` · +${extraItemsCount} ${tr("more", "أخرى")}`}
                            </p>
                          </div>
                        </td>

                        {/* Date */}
                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <p className="text-xs font-medium text-[var(--color-text-primary)] tabular-nums">
                            {date}
                          </p>
                          {time && (
                            <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                              {time}
                            </p>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border leading-none select-none ${pillToneClasses[tone]}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${dotToneClasses[tone]}`} />
                            <span>{getLocalizedStatus(ord.status)}</span>
                          </span>
                        </td>

                        {/* Total & Payment */}
                        <td className="py-3.5 px-4 align-middle text-end whitespace-nowrap">
                          <p dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                            {ord.total}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {payment}
                          </p>
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3.5 px-4 align-middle text-end whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetails(ord)}
                              className={btnIcon}
                              title={tr("View details", "عرض التفاصيل")}
                              aria-label={tr(`View order ${ord.id}`, `عرض الطلب ${ord.id}`)}
                            >
                              <i className="bi bi-eye" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(ord)}
                              className={btnIcon}
                              title={tr("Edit order", "تعديل الطلب")}
                              aria-label={tr(`Edit order ${ord.id}`, `تعديل الطلب ${ord.id}`)}
                            >
                              <i className="bi bi-pencil" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-[var(--color-border-subtle)]">
              {shown.map((ord: any) => {
                const tone = getOrderTone(ord.status);
                const { date, time } = formatDateParts(ord.created_at);
                const channel = String(ord.channel || "ONLINE").toUpperCase();
                const itemsList = Array.isArray(ord.items) ? ord.items : [];
                const totalQty = itemsList.reduce((acc: number, it: any) => acc + (Number(it.qty) || 1), 0);

                return (
                  <li key={ord.id}>
                    <button
                      type="button"
                      onClick={() => openDetails(ord)}
                      className={`w-full p-3.5 text-start hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_40%,transparent)] transition-colors space-y-2.5 ${focusRing}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span dir="ltr" className="text-xs font-mono font-bold text-[var(--color-text-primary)] truncate">
                            {ord.orderNumber || ord.id}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] text-[10px] font-medium text-[var(--color-text-muted)]">
                            <i className={`bi ${channel === "POS" ? "bi-pc-display" : "bi-globe2"}`} aria-hidden="true" />
                            {channel}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${pillToneClasses[tone]}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${dotToneClasses[tone]}`} />
                          {getLocalizedStatus(ord.status)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold bg-[color-mix(in_srgb,var(--color-primary-light)_12%,transparent)] text-[var(--color-primary-light)]">
                            {getInitials(ord.customer)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                              {ord.customer}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                              {totalQty} {tr(totalQty === 1 ? "item" : "items", "منتج")} · {date} {time}
                            </p>
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <p dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                            {ord.total}
                          </p>
                          <span className="text-[10px] text-[var(--color-primary-light)] font-medium">
                            {tr("Details", "التفاصيل")} <i className="bi bi-chevron-right rtl:rotate-180 text-[9px]" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_25%,transparent)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[var(--color-text-muted)] tabular-nums">
                {tr(
                  `Showing ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, filtered.length)} of ${filtered.length} orders`,
                  `عرض ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, filtered.length)} من ${filtered.length} طلب`
                )}
              </span>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`${btnGhost} !px-2.5 !py-1`}
                  >
                    <i className="bi bi-chevron-left rtl:rotate-180 text-[10px]" aria-hidden="true" />
                    <span>{tr("Prev", "السابق")}</span>
                  </button>
                  <span className="px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-secondary)] tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`${btnGhost} !px-2.5 !py-1`}
                  >
                    <span>{tr("Next", "التالي")}</span>
                    <i className="bi bi-chevron-right rtl:rotate-180 text-[10px]" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
