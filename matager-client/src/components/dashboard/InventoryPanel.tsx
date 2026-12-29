"use client";

import React, { useMemo, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { resolveRealStoreOwnerUid } from "@/lib/storeowner-service";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { normalizeSearchText } from "@/lib/dashboard-search";
import { btnPrimary, btnGhost, btnIcon, btnIconDanger, focusRing, scrollNone } from "./ui/styles";
import { ProductWizardModal } from "./ProductWizardModal";
import { ProductBarcodeManagerModal, type ManagedProduct } from "@/components/barcode/ProductBarcodeManagerModal";
import { LabelPrintModal, type PrintableLabelItem } from "@/components/barcode/LabelPrintModal";
import { InventoryScanOperationsModal } from "@/components/barcode/InventoryScanOperationsModal";
import { UniversalScannerModal } from "@/components/barcode/UniversalScannerModal";
import { barcodeApi } from "@/lib/barcode-api";

type StockFilter = "all" | "in_stock" | "low" | "out";
type ViewMode = "table" | "grid";
type SortOption = "default" | "name_asc" | "price_asc" | "price_desc" | "stock_asc";

const CAPACITY = 500;
const PAGE_SIZE_TABLE = 10;
const PAGE_SIZE_GRID = 12;

const BLUE_PRIMARY = "var(--color-primary-light)";
const BLUE_TINT_BG = "color-mix(in srgb, var(--color-primary-light) 12%, transparent)";
const BLUE_TINT_BORDER = "color-mix(in srgb, var(--color-primary-light) 28%, transparent)";

const getStockState = (qty: number): "in_stock" | "low" | "out" => {
  if (qty <= 0) return "out";
  if (qty < 5) return "low";
  return "in_stock";
};

const stockPillStyle = (state: "in_stock" | "low" | "out"): React.CSSProperties => {
  if (state === "in_stock") {
    return {
      color: BLUE_PRIMARY,
      backgroundColor: "color-mix(in srgb, var(--color-primary-light) 15%, transparent)",
      borderColor: "color-mix(in srgb, var(--color-primary-light) 35%, transparent)",
    };
  }
  if (state === "low") {
    return {
      color: BLUE_PRIMARY,
      backgroundColor: BLUE_TINT_BG,
      borderColor: BLUE_TINT_BORDER,
    };
  }
  return {
    color: "color-mix(in srgb, var(--color-primary-light) 72%, var(--color-text-muted))",
    backgroundColor: "color-mix(in srgb, var(--color-primary-light) 6%, transparent)",
    borderColor: "var(--color-border-subtle)",
  };
};

const stockDotStyle = (state: "in_stock" | "low" | "out"): React.CSSProperties => ({
  backgroundColor:
    state === "in_stock"
      ? BLUE_PRIMARY
      : state === "low"
        ? "color-mix(in srgb, var(--color-primary-light) 65%, transparent)"
        : "color-mix(in srgb, var(--color-primary-light) 35%, transparent)",
});

export const InventoryPanel: React.FC<{
  externalFilter?: string;
  storeOwnerUid?: string;
}> = ({ externalFilter = "", storeOwnerUid }) => {
  const { t, tr } = useDash();
  const { products, removeProduct, refresh, uid, storeConfig } = useStoreOwnerData(storeOwnerUid);
  const { openCrudModal, closeCrudModal } = useDashboardModal();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StockFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [page, setPage] = useState(1);
  const [barcodeProduct, setBarcodeProduct] = useState<ManagedProduct | null>(null);
  const [printItems, setPrintItems] = useState<PrintableLabelItem[] | null>(null);
  const [scanOpsOpen, setScanOpsOpen] = useState(false);
  const [findScannerOpen, setFindScannerOpen] = useState(false);

  const activeStoreId = resolveRealStoreOwnerUid(storeOwnerUid || uid || "");
  const currency = storeConfig?.currency || "EGP";

  const metrics = useMemo(() => {
    const total = products.length;
    const inStock = products.filter((p) => p.stockQty >= 5).length;
    const lowStock = products.filter((p) => p.stockQty > 0 && p.stockQty < 5).length;
    const depleted = products.filter((p) => p.stockQty <= 0).length;
    const totalUnits = products.reduce((sum, p) => sum + Math.max(0, Number(p.stockQty) || 0), 0);
    const inventoryValue = products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.price) || 0) * Math.max(0, Number(p.stockQty) || 0),
      0
    );
    const usagePct = total > 0 ? Math.min(100, Math.round((total / CAPACITY) * 100)) : 0;
    return { total, inStock, lowStock, depleted, totalUnits, inventoryValue, usagePct };
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filtered = useMemo(() => {
    const matchesNeedle = (p: any, raw: string) => {
      const n = normalizeSearchText(raw);
      if (!n) return true;
      return (
        normalizeSearchText(p.name).includes(n) ||
        normalizeSearchText(p.sku).includes(n) ||
        normalizeSearchText(p.barcode).includes(n) ||
        normalizeSearchText(p.category).includes(n) ||
        normalizeSearchText(p.brand).includes(n)
      );
    };

    const list = products.filter((p: any) => {
      if (!matchesNeedle(p, externalFilter) || !matchesNeedle(p, search)) return false;
      if (hideOutOfStock && p.stockQty <= 0 && filter !== "out") return false;
      if (filter === "in_stock" && p.stockQty < 5) return false;
      if (filter === "low" && !(p.stockQty > 0 && p.stockQty < 5)) return false;
      if (filter === "out" && p.stockQty > 0) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;

      if (channelFilter !== "all") {
        const ch = String(p.sellingChannel || "both").toLowerCase();
        if (channelFilter === "online" && ch !== "online" && ch !== "both") return false;
        if (channelFilter === "pos" && ch !== "pos" && ch !== "both") return false;
      }
      return true;
    });

    if (sortBy === "default") return list;

    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return a.name.localeCompare(b.name);
      if (sortBy === "price_asc") return (Number(a.price) || 0) - (Number(b.price) || 0);
      if (sortBy === "price_desc") return (Number(b.price) || 0) - (Number(a.price) || 0);
      if (sortBy === "stock_asc") return (Number(a.stockQty) || 0) - (Number(b.stockQty) || 0);
      return 0;
    });
  }, [products, search, externalFilter, filter, categoryFilter, channelFilter, hideOutOfStock, sortBy]);

  const pageSize = viewMode === "grid" ? PAGE_SIZE_GRID : PAGE_SIZE_TABLE;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const shown = filtered.slice(startIndex, startIndex + pageSize);

  const hasActiveFilters = Boolean(
    search.trim() || filter !== "all" || categoryFilter !== "all" || channelFilter !== "all" || hideOutOfStock
  );

  const resetFilters = () => {
    setSearch("");
    setFilter("all");
    setCategoryFilter("all");
    setChannelFilter("all");
    setHideOutOfStock(false);
    setSortBy("default");
    setPage(1);
  };

  const resolvedOwnerUid =
    resolveRealStoreOwnerUid(storeOwnerUid || uid, "A3ireYsqqIMJ5ORmeRxuWeg1EqM2") ||
    "A3ireYsqqIMJ5ORmeRxuWeg1EqM2";

  const openAdd = () =>
    openCrudModal({
      mode: "create",
      entity: "product",
      title: tr("Add New Product", "إضافة منتج جديد"),
      description: tr(
        "Complete the 5-step wizard to configure your product, media, variants, and bundles.",
        "أكمل المعالج المكون من 5 خطوات لتكوين منتجك والوسائط والمتغيرات والباقات."
      ),
      hideFooter: true,
      children: (
        <ProductWizardModal
          storeOwnerUid={resolvedOwnerUid}
          targetUid={resolvedOwnerUid}
          sellingRoute={storeConfig?.category}
          onClose={closeCrudModal}
          onSaved={() => void refresh()}
        />
      ),
    });

  const openEdit = (p: any) =>
    openCrudModal({
      mode: "edit",
      entity: "product",
      title: tr(`Edit Product: ${p.name}`, `تعديل منتج: ${p.name}`),
      description: tr(
        "Update product basics, media gallery, variants, and publishing bundles.",
        "تحديث أساسيات المنتج ومعرض الوسائط والمتغيرات وباقات النشر."
      ),
      hideFooter: true,
      children: (
        <ProductWizardModal
          initialData={p}
          storeOwnerUid={resolvedOwnerUid}
          targetUid={resolvedOwnerUid}
          sellingRoute={storeConfig?.category}
          onClose={closeCrudModal}
          onSaved={() => void refresh()}
        />
      ),
    });

  const openDelete = (p: any) =>
    openCrudModal({
      mode: "delete",
      entity: "product",
      title: tr(`Confirm Deleting ${p.name}`, `تأكيد حذف المنتج ${p.name}`),
      initialData: { id: p.id, name: `${p.name} (${p.sku})` },
      onDelete: async () => {
        await removeProduct(p.id);
      },
    });

  const renderChannelBadge = (channelRaw?: string) => {
    const ch = String(channelRaw || "both").toLowerCase();
    const label =
      ch === "pos"
        ? tr("POS Only", "كاشير فقط")
        : ch === "online"
          ? tr("Online", "أونلاين")
          : tr("Online + POS", "أونلاين وكاشير");
    const icon = ch === "pos" ? "bi-pc-display" : ch === "online" ? "bi-globe2" : "bi-layers";

    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border"
        style={{
          backgroundColor: BLUE_TINT_BG,
          borderColor: BLUE_TINT_BORDER,
          color: BLUE_PRIMARY,
        }}
      >
        <i className={`bi ${icon} text-[10px]`} aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  };

  const renderStockLabel = (qty: number) => {
    if (qty <= 0) return tr("Out of Stock", "نفد المخزون");
    if (qty < 5) return tr(`Low (${qty})`, `منخفض (${qty})`);
    return tr(`${qty} in stock`, `${qty} متوفر`);
  };

  const stockTabs: { id: StockFilter; label: string; count: number; alpha: number }[] = [
    { id: "all", label: tr("All Products", "جميع المنتجات"), count: metrics.total, alpha: 1 },
    { id: "in_stock", label: tr("In Stock", "متوفر"), count: metrics.inStock, alpha: 0.9 },
    { id: "low", label: tr("Low Stock", "مخزون منخفض"), count: metrics.lowStock, alpha: 0.55 },
    { id: "out", label: tr("Out of Stock", "نفد المخزون"), count: metrics.depleted, alpha: 0.3 },
  ];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ── Header + Combined Action Group ── */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
              {t.inventory.title}
            </h1>
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums border"
              style={{
                backgroundColor: BLUE_TINT_BG,
                borderColor: BLUE_TINT_BORDER,
                color: BLUE_PRIMARY,
              }}
            >
              {metrics.total}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-0.5">
            {t.inventory.subtitle}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center divide-x rtl:divide-x-reverse divide-[var(--color-border)] rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden shadow-[var(--shadow-xs)]">
          <button
            type="button"
            onClick={() => setFindScannerOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-primary-light)] transition-colors ${focusRing}`}
          >
            <i className="bi bi-upc-scan text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
            <span>{tr("Scan to Find", "مسح للبحث")}</span>
          </button>
          <button
            type="button"
            onClick={() => setScanOpsOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-primary-light)] transition-colors ${focusRing}`}
          >
            <i className="bi bi-box-arrow-in-down text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
            <span>{tr("Stock Ops", "عمليات المخزون")}</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => {
              const bulk: PrintableLabelItem[] = filtered.slice(0, 100).map((p: any) => ({
                id: String(p.id),
                productName: String(p.name || ""),
                productNameAr: p.nameAr,
                sku: p.sku,
                barcode: String(p.barcode || p.sku || p.id),
                price: typeof p.price === "number" ? p.price : Number(p.price || 0),
                currency: p.currency || currency,
                copies: 1,
              }));
              setPrintItems(bulk);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-primary-light)] disabled:opacity-40 transition-colors ${focusRing}`}
          >
            <i className="bi bi-printer text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
            <span>{tr("Labels", "الملصقات")}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[var(--color-btn-primary-bg)] text-[var(--color-btn-primary-text)] hover:brightness-110 transition-all ${focusRing}`}
          >
            <i className="bi bi-plus-lg text-xs" aria-hidden="true" />
            <span>{tr("Add Product", "إضافة منتج")}</span>
          </button>
        </div>
      </div>

      {/* ── Combined 4-Tile KPI Strip (Blue-Unified) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)] shadow-[var(--shadow-glass-card)]">
        <button
          type="button"
          onClick={() => {
            setFilter("all");
            setPage(1);
          }}
          className={`p-4 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${filter === "all"
              ? "bg-[color-mix(in_srgb,var(--color-primary-light)_7%,var(--color-surface-elevated))] shadow-[inset_0_2px_0_var(--color-primary-light)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Catalog SKUs", "منتجات الكتالوج")}
            </span>
            <i className="bi bi-box-seam text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
          </div>
          <div className="mt-3 w-full space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
                {metrics.total}
                <span className="text-xs font-normal text-[var(--color-text-muted)]"> / {CAPACITY}</span>
              </span>
              <span className="text-[11px] font-semibold text-[var(--color-primary-light)] tabular-nums">
                {metrics.usagePct}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--color-primary-light)] transition-[width] duration-300"
                style={{ width: `${metrics.usagePct}%` }}
              />
            </div>
          </div>
        </button>

        <div className="bg-[var(--color-surface)] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Inventory Value", "قيمة المخزون")}
            </span>
            <i className="bi bi-wallet2 text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span dir="ltr" className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)] truncate">
              {currency} {metrics.inventoryValue.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums shrink-0">
              {metrics.totalUnits.toLocaleString()} {tr("units", "قطعة")}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFilter((cur) => (cur === "low" ? "all" : "low"));
            setPage(1);
          }}
          className={`p-4 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${filter === "low"
              ? "bg-[color-mix(in_srgb,var(--color-primary-light)_7%,var(--color-surface-elevated))] shadow-[inset_0_2px_0_var(--color-primary-light)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Low Stock", "مخزون منخفض")}
            </span>
            <i className="bi bi-exclamation-triangle text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.lowStock}
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
              style={stockPillStyle(metrics.lowStock > 0 ? "low" : "in_stock")}
            >
              {metrics.lowStock > 0 ? tr("Restock soon", "تعبئة قريبة") : tr("Healthy", "مستقر")}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilter((cur) => (cur === "out" ? "all" : "out"));
            setPage(1);
          }}
          className={`p-4 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${filter === "out"
              ? "bg-[color-mix(in_srgb,var(--color-primary-light)_7%,var(--color-surface-elevated))] shadow-[inset_0_2px_0_var(--color-primary-light)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Out of Stock", "نفد المخزون")}
            </span>
            <i className="bi bi-x-octagon text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.depleted}
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
              style={stockPillStyle(metrics.depleted > 0 ? "out" : "in_stock")}
            >
              {metrics.depleted > 0 ? tr("Unavailable", "غير متاح") : tr("All stocked", "متوفر")}
            </span>
          </div>
        </button>
      </div>

      {/* ── Main Catalog Workspace ── */}
      <section className="rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-glass-card)] overflow-hidden divide-y divide-[var(--color-border-subtle)]">
        {/* Tabs + View Switcher */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 pt-2">
          <div
            role="tablist"
            aria-label={tr("Inventory status filter", "تصفية حالة المخزون")}
            className={`flex items-center gap-1 overflow-x-auto ${scrollNone}`}
          >
            {stockTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setFilter(tab.id);
                    setPage(1);
                  }}
                  className={`relative shrink-0 flex items-center gap-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${active
                      ? "text-[var(--color-primary-light)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${BLUE_PRIMARY} ${Math.round(tab.alpha * 100)}%, transparent)`,
                    }}
                  />
                  <span>{tab.label}</span>
                  <span
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums"
                    style={
                      active
                        ? { backgroundColor: BLUE_TINT_BG, color: BLUE_PRIMARY }
                        : undefined
                    }
                  >
                    {tab.count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-primary-light)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden sm:inline-flex items-center rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] p-0.5 mb-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode("table");
                setPage(1);
              }}
              aria-label={tr("Table view", "عرض جدول")}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${viewMode === "table"
                  ? "bg-[var(--color-primary-light)] text-white font-semibold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                }`}
            >
              <i className="bi bi-list-ul" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("grid");
                setPage(1);
              }}
              aria-label={tr("Grid view", "عرض بطاقات")}
              className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${viewMode === "grid"
                  ? "bg-[var(--color-primary-light)] text-white font-semibold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                }`}
            >
              <i className="bi bi-grid" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-3 sm:px-4 bg-[color-mix(in_srgb,var(--color-primary-light)_3%,var(--color-surface))] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <i
              className="bi bi-search absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t.inventory.liveList.searchPlaceholder}
              className="w-full rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] py-1.5 ps-9 pe-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary-light)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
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
            {categories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)] max-w-[160px]"
              >
                <option value="all">{tr("All Categories", "كل الفئات")}</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <select
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)]"
            >
              <option value="all">{tr("All Channels", "كل القنوات")}</option>
              <option value="online">{tr("Online Store", "المتجر الإلكتروني")}</option>
              <option value="pos">{tr("POS Terminal", "نقاط البيع")}</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)]"
            >
              <option value="default">{tr("Default order", "الترتيب الافتراضي")}</option>
              <option value="name_asc">{tr("Name (A–Z)", "الاسم (أ–ي)")}</option>
              <option value="price_asc">{tr("Price: Low to High", "السعر: الأقل للأعلى")}</option>
              <option value="price_desc">{tr("Price: High to Low", "السعر: الأعلى للأقل")}</option>
              <option value="stock_asc">{tr("Stock: Lowest first", "المخزون: الأقل أولاً")}</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideOutOfStock}
                onChange={(e) => {
                  setHideOutOfStock(e.target.checked);
                  setPage(1);
                }}
                className="rounded accent-[var(--color-primary-light)]"
              />
              <span>{tr("In-stock only", "المتوفر فقط")}</span>
            </label>

            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className={`${btnGhost} !rounded-lg !py-1.5`}>
                <i className="bi bi-arrow-counterclockwise text-xs" aria-hidden="true" />
                <span>{tr("Reset", "إعادة ضبط")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        {shown.length === 0 ? (
          <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center border"
              style={{ backgroundColor: BLUE_TINT_BG, borderColor: BLUE_TINT_BORDER, color: BLUE_PRIMARY }}
            >
              <i className="bi bi-box-seam text-lg" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">
              {hasActiveFilters
                ? tr("No matching products found", "لا توجد منتجات مطابقة")
                : tr("Your catalog is empty", "كتالوج المنتجات فارغ")}
            </p>
            <div className="mt-1">
              {hasActiveFilters ? (
                <button type="button" onClick={resetFilters} className={btnGhost}>
                  {tr("Reset Filters", "إعادة ضبط التصفية")}
                </button>
              ) : (
                <button type="button" onClick={openAdd} className={btnPrimary}>
                  {tr("Add First Product", "إضافة أول منتج")}
                </button>
              )}
            </div>
          </div>
        ) : viewMode === "grid" ? (
          <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {shown.map((p: any) => {
              const state = getStockState(p.stockQty);
              const barPct = p.stockQty <= 0 ? 0 : Math.min(100, Math.max(8, Math.round((p.stockQty / 25) * 100)));
              const variantCount = Array.isArray(p.variants) ? p.variants.length : 0;

              return (
                <article
                  key={p.id}
                  className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] transition-all overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[var(--color-surface-elevated)] overflow-hidden border-b border-[var(--color-border-subtle)]">
                    {p.image ? (
                      <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--color-text-muted)]">
                        <i className="bi bi-box-seam text-3xl opacity-40" aria-hidden="true" />
                      </div>
                    )}
                    <span
                      className="absolute top-2 start-2 inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border backdrop-blur-md"
                      style={stockPillStyle(state)}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={stockDotStyle(state)} />
                      <span>{renderStockLabel(p.stockQty)}</span>
                    </span>
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
                        <span className="truncate font-medium">{p.category}</span>
                        <span dir="ltr" className="font-mono shrink-0">{p.sku}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--color-text-primary)] line-clamp-1">{p.name}</h3>
                      {variantCount > 0 && (
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {variantCount} {tr("variants", "متغيرات")}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                        <div className="h-full rounded-full bg-[var(--color-primary-light)]" style={{ width: `${barPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--color-border-subtle)]">
                        {p.askForPrice ? (
                          <span className="text-xs font-semibold text-[var(--color-primary-light)]">
                            {tr("Ask for price", "السعر عند الطلب")}
                          </span>
                        ) : (
                          <span dir="ltr" className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                            {Number(p.price || 0).toLocaleString()}{" "}
                            <span className="text-[10px] font-medium text-[var(--color-text-muted)]">{p.currency || currency}</span>
                          </span>
                        )}
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => setBarcodeProduct(p)} className={btnIcon} aria-label="Barcodes">
                            <i className="bi bi-upc-scan" aria-hidden="true" />
                          </button>
                          <button type="button" onClick={() => openEdit(p)} className={btnIcon} aria-label="Edit">
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </button>
                          <button type="button" onClick={() => openDelete(p)} className={btnIconDanger} aria-label="Delete">
                            <i className="bi bi-trash3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-primary-light)_4%,var(--color-surface-elevated))] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="py-2.5 px-4 text-start">{tr("Product", "المنتج")}</th>
                    <th className="py-2.5 px-4 text-start">{tr("SKU & Category", "الرمز والفئة")}</th>
                    <th className="py-2.5 px-4 text-start">{tr("Channel", "قناة البيع")}</th>
                    <th className="py-2.5 px-4 text-start">{tr("Stock Level", "مستوى المخزون")}</th>
                    <th className="py-2.5 px-4 text-end">{tr("Price", "السعر")}</th>
                    <th className="py-2.5 px-4 text-end w-[96px]">{tr("Actions", "إجراءات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {shown.map((p: any) => {
                    const state = getStockState(p.stockQty);
                    const barPct = p.stockQty <= 0 ? 0 : Math.min(100, Math.max(8, Math.round((p.stockQty / 25) * 100)));
                    const variantCount = Array.isArray(p.variants) ? p.variants.length : 0;

                    return (
                      <tr key={p.id} className="group transition-colors hover:bg-[color-mix(in_srgb,var(--color-primary-light)_4%,var(--color-surface-elevated))]">
                        <td className="py-2.5 px-4 align-middle max-w-[280px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center overflow-hidden bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
                              {p.image ? (
                                <img src={p.image} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <i className="bi bi-box-seam text-base opacity-60" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">{p.name}</p>
                              <div className="flex items-center gap-2 mt-0.5 text-[10.5px] text-[var(--color-text-muted)]">
                                {p.brand && <span className="truncate">{p.brand}</span>}
                                {variantCount > 0 && (
                                  <span className="px-1.5 rounded bg-[var(--color-surface-elevated)] font-medium">
                                    {variantCount} {tr("variants", "متغيرات")}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <span dir="ltr" className="text-xs font-mono font-medium text-[var(--color-text-primary)] text-start">
                              {p.sku}
                            </span>
                            <span className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[150px]">{p.category}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                          {renderChannelBadge(p.sellingChannel)}
                        </td>

                        <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-1 w-36">
                            <span
                              className="inline-flex items-center gap-1.5 w-fit text-[10.5px] font-semibold px-2 py-0.5 rounded-full border leading-none"
                              style={stockPillStyle(state)}
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={stockDotStyle(state)} />
                              <span>{renderStockLabel(p.stockQty)}</span>
                            </span>
                            <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                              <div className="h-full rounded-full bg-[var(--color-primary-light)]" style={{ width: `${barPct}%` }} />
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-4 align-middle text-end whitespace-nowrap">
                          {p.askForPrice ? (
                            <span className="text-xs font-semibold text-[var(--color-primary-light)]">
                              {tr("Ask for price", "عند الطلب")}
                            </span>
                          ) : (
                            <div className="flex flex-col items-end">
                              <span dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                                {Number(p.price || 0).toLocaleString()}{" "}
                                <span className="text-[10px] font-normal text-[var(--color-text-muted)]">{p.currency || currency}</span>
                              </span>
                              {p.hidePrice && (
                                <span className="text-[10px] text-[var(--color-text-muted)]">
                                  {tr("Hidden on storefront", "مخفي بالمتجر")}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-4 align-middle text-end whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button type="button" onClick={() => setBarcodeProduct(p)} className={btnIcon} aria-label="Barcodes">
                              <i className="bi bi-upc-scan" aria-hidden="true" />
                            </button>
                            <button type="button" onClick={() => openEdit(p)} className={btnIcon} aria-label="Edit">
                              <i className="bi bi-pencil" aria-hidden="true" />
                            </button>
                            <button type="button" onClick={() => openDelete(p)} className={btnIconDanger} aria-label="Delete">
                              <i className="bi bi-trash3" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="md:hidden divide-y divide-[var(--color-border-subtle)]">
              {shown.map((p: any) => {
                const state = getStockState(p.stockQty);
                return (
                  <li key={p.id} className="p-3 flex items-center gap-3">
                    <span className="w-11 h-11 rounded-lg shrink-0 flex items-center justify-center overflow-hidden bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
                      {p.image ? <img src={p.image} alt="" className="w-full h-full object-cover" /> : <i className="bi bi-box-seam text-lg opacity-60" />}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">{p.name}</p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                        <span dir="ltr" className="font-mono">{p.sku}</span> · {p.category}
                      </p>
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                          {Number(p.price || 0).toLocaleString()} {p.currency || currency}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border" style={stockPillStyle(state)}>
                          <span className="w-1.5 h-1.5 rounded-full" style={stockDotStyle(state)} />
                          {renderStockLabel(p.stockQty)}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button type="button" onClick={() => openEdit(p)} className={btnIcon} aria-label="Edit">
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => openDelete(p)} className={btnIconDanger} aria-label="Delete">
                        <i className="bi bi-trash3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {shown.length > 0 && (
          <div className="px-4 py-2.5 bg-[color-mix(in_srgb,var(--color-primary-light)_2%,var(--color-surface))] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[var(--color-text-muted)] tabular-nums">
              {tr(
                `Showing ${startIndex + 1}–${Math.min(startIndex + pageSize, filtered.length)} of ${filtered.length} products`,
                `عرض ${startIndex + 1}–${Math.min(startIndex + pageSize, filtered.length)} من ${filtered.length} منتج`
              )}
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`${btnGhost} !rounded-lg !px-2.5 !py-1`}
                >
                  <i className="bi bi-chevron-left rtl:rotate-180 text-[10px]" aria-hidden="true" />
                  <span>{tr("Prev", "السابق")}</span>
                </button>
                <span className="px-2.5 py-1 text-[11px] font-semibold text-[var(--color-primary-light)] tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`${btnGhost} !rounded-lg !px-2.5 !py-1`}
                >
                  <span>{tr("Next", "التالي")}</span>
                  <i className="bi bi-chevron-right rtl:rotate-180 text-[10px]" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <ProductBarcodeManagerModal
        open={Boolean(barcodeProduct)}
        onClose={() => setBarcodeProduct(null)}
        storeId={activeStoreId || null}
        product={barcodeProduct}
        onOpenPrintLabels={(items) => {
          setBarcodeProduct(null);
          setPrintItems(items);
        }}
        onChanged={() => void refresh()}
      />

      <LabelPrintModal
        open={Boolean(printItems)}
        onClose={() => setPrintItems(null)}
        storeId={activeStoreId || null}
        storeName={storeConfig?.store_name || "Matager Store"}
        items={printItems || []}
      />

      <InventoryScanOperationsModal
        open={scanOpsOpen}
        onClose={() => setScanOpsOpen(false)}
        storeId={activeStoreId || null}
        onCompleted={() => void refresh()}
      />

      <UniversalScannerModal
        open={findScannerOpen}
        onClose={() => setFindScannerOpen(false)}
        title="Scan Product Barcode or QR"
        titleAr="امسح باركود أو QR المنتج"
        onScan={async (code, src) => {
          if (activeStoreId) {
            try {
              const res = await barcodeApi.processScan(activeStoreId, {
                rawValue: code,
                source: src,
                context: "PRODUCT",
              });
              if (res.found && res.product) {
                const match = products.find((p: any) => p.id === res.product?.id) || res.product;
                setSearch(String((match as any).sku || (match as any).name || code));
                openEdit(match);
                return String((match as any).name || code);
              }
            } catch {
              // Fall back to local search
            }
          }
          setSearch(code);
          return code;
        }}
      />
    </div>
  );
};