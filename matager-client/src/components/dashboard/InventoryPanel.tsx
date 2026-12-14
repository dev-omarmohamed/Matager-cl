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

const getStockState = (qty: number): "in_stock" | "low" | "out" => {
  if (qty <= 0) return "out";
  if (qty < 5) return "low";
  return "in_stock";
};

const stockPillClasses = {
  in_stock:
    "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]",
  low:
    "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]",
  out:
    "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]",
};

const stockDotClasses = {
  in_stock: "bg-[var(--color-status-green)]",
  low: "bg-[var(--color-status-amber)]",
  out: "bg-[var(--color-status-red)]",
};

const stockBarClasses = {
  in_stock: "bg-[var(--color-status-green)]",
  low: "bg-[var(--color-status-amber)]",
  out: "bg-[var(--color-status-red)]",
};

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
      if (!matchesNeedle(p, externalFilter) || !matchesNeedle(p, search)) {
        return false;
      }

      if (hideOutOfStock && p.stockQty <= 0 && filter !== "out") {
        return false;
      }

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
        "Complete the 4-step wizard to configure your product, media, variants, and bundles.",
        "أكمل المعالج المكون من 4 خطوات لتكوين منتجك والوسائط والمتغيرات والباقات."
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
    if (ch === "pos") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
          <i className="bi bi-pc-display text-[10px] text-[var(--color-primary-light)]" aria-hidden="true" />
          <span>{tr("POS Only", "كاشير فقط")}</span>
        </span>
      );
    }
    if (ch === "online") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
          <i className="bi bi-globe2 text-[10px] text-[var(--color-status-green)]" aria-hidden="true" />
          <span>{tr("Online", "أونلاين")}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
        <i className="bi bi-layers text-[10px] text-[var(--color-primary-light)]" aria-hidden="true" />
        <span>{tr("Online + POS", "أونلاين وكاشير")}</span>
      </span>
    );
  };

  const renderStockLabel = (qty: number) => {
    if (qty <= 0) return tr("Out of Stock", "نفد المخزون");
    if (qty < 5) return tr(`Low (${qty})`, `منخفض (${qty})`);
    return tr(`${qty} in stock`, `${qty} متوفر`);
  };

  const stockTabs: { id: StockFilter; label: string; count: number; dot?: string }[] = [
    { id: "all", label: tr("All Products", "جميع المنتجات"), count: metrics.total },
    { id: "in_stock", label: tr("In Stock", "متوفر"), count: metrics.inStock, dot: "bg-[var(--color-status-green)]" },
    { id: "low", label: tr("Low Stock", "مخزون منخفض"), count: metrics.lowStock, dot: "bg-[var(--color-status-amber)]" },
    { id: "out", label: tr("Out of Stock", "نفد المخزون"), count: metrics.depleted, dot: "bg-[var(--color-status-red)]" },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
              {t.inventory.title}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              {metrics.total}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">
            {t.inventory.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFindScannerOpen(true)}
            className={btnGhost}
            title={tr("Scan barcode to locate product", "امسح الباركود للبحث عن منتج")}
          >
            <i className="bi bi-upc-scan" aria-hidden="true" />
            <span>{tr("Scan to Find", "مسح للبحث")}</span>
          </button>
          <button
            type="button"
            onClick={() => setScanOpsOpen(true)}
            className={btnGhost}
            title={tr("Stock count, receiving, adjustments & transfers", "جرد واستلام وتعديل وتحويل المخزون")}
          >
            <i className="bi bi-box-arrow-in-down" aria-hidden="true" />
            <span>{tr("Stock Scan Ops", "عمليات المخزون بالباركود")}</span>
          </button>
          <button
            type="button"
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
            disabled={filtered.length === 0}
            className={btnGhost}
            title={tr("Bulk print labels for visible products", "طباعة ملصقات مجمعة للمنتجات")}
          >
            <i className="bi bi-printer" aria-hidden="true" />
            <span>{tr("Print Labels", "طباعة الملصقات")}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className={btnPrimary}
            aria-label={tr("Add Product", "إضافة منتج")}
          >
            <i className="bi bi-plus-lg" aria-hidden="true" />
            <span>{tr("Add Product", "إضافة منتج")}</span>
          </button>
        </div>
      </div>

      {/* ── Executive Inventory KPI Strip ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)] shadow-[var(--shadow-glass-card)]">
        {/* KPI 1: Catalog Capacity */}
        <button
          type="button"
          onClick={() => {
            setFilter("all");
            setPage(1);
          }}
          className={`p-4 sm:p-5 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${
            filter === "all"
              ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-primary-light)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Catalog SKUs", "منتجات الكتالوج")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-primary-light)]">
              <i className="bi bi-box-seam text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 w-full space-y-2">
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

        {/* KPI 2: Inventory Retail Value */}
        <div className="bg-[var(--color-surface)] p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Inventory Value", "قيمة المخزون")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-status-green)]">
              <i className="bi bi-wallet2 text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span dir="ltr" className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)] truncate">
              {currency} {metrics.inventoryValue.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums shrink-0">
              {metrics.totalUnits.toLocaleString()} {tr("units", "قطعة")}
            </span>
          </div>
        </div>

        {/* KPI 3: Low Stock */}
        <button
          type="button"
          onClick={() => {
            setFilter((cur) => (cur === "low" ? "all" : "low"));
            setPage(1);
          }}
          className={`p-4 sm:p-5 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${
            filter === "low"
              ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-status-amber)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Low Stock", "مخزون منخفض")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)]">
              <i className="bi bi-exclamation-triangle text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.lowStock}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                metrics.lowStock > 0
                  ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                  : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
              }`}
            >
              {metrics.lowStock > 0 ? tr("Restock soon", "يحتاج إعادة تعبئة") : tr("Healthy", "مستقر")}
            </span>
          </div>
        </button>

        {/* KPI 4: Out of Stock */}
        <button
          type="button"
          onClick={() => {
            setFilter((cur) => (cur === "out" ? "all" : "out"));
            setPage(1);
          }}
          className={`p-4 sm:p-5 flex flex-col justify-between text-start transition-colors cursor-pointer ${focusRing} ${
            filter === "out"
              ? "bg-[var(--color-surface-elevated)] shadow-[inset_0_2px_0_var(--color-status-red)]"
              : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)]">
              {tr("Out of Stock", "نفد المخزون")}
            </span>
            <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)]">
              <i className="bi bi-x-octagon text-xs" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline justify-between gap-2 w-full">
            <span className="text-2xl font-semibold font-mono tabular-nums tracking-[-0.03em] text-[var(--color-text-primary)]">
              {metrics.depleted}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                metrics.depleted > 0
                  ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                  : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
              }`}
            >
              {metrics.depleted > 0 ? tr("Unavailable", "غير متاح") : tr("All stocked", "متوفر بالكامل")}
            </span>
          </div>
        </button>
      </div>

      {/* ── Main Catalog Workspace Container ── */}
      <section className="rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-glass-card)] overflow-hidden">
        {/* Stock Status Tabs + View Toggle */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 pt-2.5 border-b border-[var(--color-border-subtle)]">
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
                  className={`relative shrink-0 flex items-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
                    active
                      ? "text-[var(--color-text-primary)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {tab.dot && <span className={`w-1.5 h-1.5 rounded-full ${tab.dot}`} />}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                      active
                        ? "bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)]"
                        : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]"
                    }`}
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

          {/* Table / Grid Switcher */}
          <div className="hidden sm:inline-flex items-center rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] p-0.5 mb-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode("table");
                setPage(1);
              }}
              aria-label={tr("Table view", "عرض جدول")}
              title={tr("Table view", "عرض جدول")}
              className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                viewMode === "table"
                  ? "bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-xs font-semibold"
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
              title={tr("Grid view", "عرض بطاقات")}
              className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-xs font-semibold"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <i className="bi bi-grid" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-3 sm:p-4 border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_30%,transparent)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
              aria-label={t.inventory.liveList.searchPlaceholder}
              className="w-full rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] py-2 ps-9 pe-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] font-ui transition-all focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)]"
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
            {/* Category Filter */}
            {categories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                aria-label={tr("Filter by category", "تصفية حسب الفئة")}
                className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)] cursor-pointer max-w-[160px]"
              >
                <option value="all">{tr("All Categories", "كل الفئات")}</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            {/* Channel Filter */}
            <select
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value);
                setPage(1);
              }}
              aria-label={tr("Filter by channel", "تصفية حسب القناة")}
              className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)] cursor-pointer"
            >
              <option value="all">{tr("All Channels", "كل القنوات")}</option>
              <option value="online">{tr("Online Store", "المتجر الإلكتروني")}</option>
              <option value="pos">{tr("POS Terminal", "نقاط البيع")}</option>
            </select>

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              aria-label={tr("Sort products", "ترتيب المنتجات")}
              className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-primary-light)] cursor-pointer"
            >
              <option value="default">{tr("Default order", "الترتيب الافتراضي")}</option>
              <option value="name_asc">{tr("Name (A–Z)", "الاسم (أ–ي)")}</option>
              <option value="price_asc">{tr("Price: Low to High", "السعر: الأقل للأعلى")}</option>
              <option value="price_desc">{tr("Price: High to Low", "السعر: الأعلى للأقل")}</option>
              <option value="stock_asc">{tr("Stock: Lowest first", "المخزون: الأقل أولاً")}</option>
            </select>

            {/* Hide Out of Stock Toggle */}
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-text-secondary)] cursor-pointer select-none">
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

        {/* Product Content */}
        {shown.length === 0 ? (
          <div className="px-6 py-14 flex flex-col items-center justify-center text-center gap-2.5">
            <span className="w-11 h-11 rounded-[var(--radius-cards)] flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
              <i className="bi bi-box-seam text-xl" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">
              {hasActiveFilters
                ? tr("No matching products found", "لا توجد منتجات مطابقة")
                : tr("Your catalog is empty", "كتالوج المنتجات فارغ")}
            </p>
            <p className="text-xs text-[var(--color-text-muted)] max-w-xs">
              {hasActiveFilters
                ? tr(
                    "Try adjusting your search keywords, category, or stock filter.",
                    "جرّب تعديل كلمات البحث أو الفئة أو تصفية المخزون."
                  )
                : tr(
                    "Add your first product with photos, variants, and pricing to start selling online and via POS.",
                    "أضف أول منتج بالصور والمتغيرات والأسعار لتبدأ البيع عبر المتجر ونقاط البيع."
                  )}
            </p>
            <div className="mt-2">
              {hasActiveFilters ? (
                <button type="button" onClick={resetFilters} className={btnGhost}>
                  <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                  <span>{tr("Reset Filters", "إعادة ضبط التصفية")}</span>
                </button>
              ) : (
                <button type="button" onClick={openAdd} className={btnPrimary}>
                  <i className="bi bi-plus-circle" aria-hidden="true" />
                  <span>{tr("Add First Product", "إضافة أول منتج")}</span>
                </button>
              )}
            </div>
          </div>
        ) : viewMode === "grid" ? (
          /* ── Card Grid View ── */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {shown.map((p: any) => {
              const state = getStockState(p.stockQty);
              const barPct = p.stockQty <= 0 ? 0 : Math.min(100, Math.max(8, Math.round((p.stockQty / 25) * 100)));
              const variantCount = Array.isArray(p.variants) ? p.variants.length : 0;

              return (
                <article
                  key={p.id}
                  className="group rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-hover)] transition-all overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[var(--color-surface-elevated)] overflow-hidden border-b border-[var(--color-border-subtle)]">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--color-text-muted)]">
                        <i className="bi bi-box-seam text-3xl opacity-40" aria-hidden="true" />
                      </div>
                    )}
                    <span
                      className={`absolute top-2.5 start-2.5 inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border backdrop-blur-md ${stockPillClasses[state]}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${stockDotClasses[state]}`} />
                      <span>{renderStockLabel(p.stockQty)}</span>
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
                        <span className="truncate font-medium">{p.category}</span>
                        <span dir="ltr" className="font-mono shrink-0">{p.sku}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--color-text-primary)] line-clamp-1">
                        {p.name}
                      </h3>
                      {variantCount > 0 && (
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {variantCount} {tr("variants", "متغيرات")}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                        <div
                          className={`h-full rounded-full ${stockBarClasses[state]}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--color-border-subtle)]">
                        <div>
                          {p.askForPrice ? (
                            <span className="text-xs font-semibold text-[var(--color-primary-light)]">
                              {tr("Ask for price", "السعر عند الطلب")}
                            </span>
                          ) : (
                            <span dir="ltr" className="text-sm font-bold text-[var(--color-text-primary)] tabular-nums">
                              {Number(p.price || 0).toLocaleString()}{" "}
                              <span className="text-[10px] font-medium text-[var(--color-text-muted)]">
                                {p.currency || currency}
                              </span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setBarcodeProduct(p)}
                            className={btnIcon}
                            title={tr("Barcodes & QR Codes", "الباركود ورموز QR")}
                            aria-label={tr("Barcodes & QR", "الباركود")}
                          >
                            <i className="bi bi-upc-scan" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className={btnIcon}
                            title={tr("Edit product", "تعديل المنتج")}
                            aria-label={tr("Edit", "تعديل")}
                          >
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(p)}
                            className={btnIconDanger}
                            title={tr("Delete product", "حذف المنتج")}
                            aria-label={tr("Delete", "حذف")}
                          >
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
            {/* ── Desktop Data Table ── */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_50%,transparent)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("Product", "المنتج")}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("SKU & Category", "الرمز والفئة")}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("Channel", "قناة البيع")}
                    </th>
                    <th className="py-3 px-4 text-start font-semibold">
                      {tr("Stock Level", "مستوى المخزون")}
                    </th>
                    <th className="py-3 px-4 text-end font-semibold">
                      {tr("Price", "السعر")}
                    </th>
                    <th className="py-3 px-4 text-end font-semibold w-[96px]">
                      {tr("Actions", "إجراءات")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {shown.map((p: any) => {
                    const state = getStockState(p.stockQty);
                    const barPct = p.stockQty <= 0 ? 0 : Math.min(100, Math.max(8, Math.round((p.stockQty / 25) * 100)));
                    const variantCount = Array.isArray(p.variants) ? p.variants.length : 0;

                    return (
                      <tr
                        key={p.id}
                        className="group transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_45%,transparent)]"
                      >
                        {/* Product Thumbnail & Name */}
                        <td className="py-3 px-4 align-middle max-w-[280px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center overflow-hidden bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
                              {p.image ? (
                                <img src={p.image} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <i className="bi bi-box-seam text-base opacity-60" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                                {p.name}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                                {p.brand && <span className="truncate">{p.brand}</span>}
                                {variantCount > 0 && (
                                  <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-[var(--color-surface-elevated)] text-[10px] font-medium">
                                    {variantCount} {tr("variants", "متغيرات")}
                                  </span>
                                )}
                                {!p.brand && variantCount === 0 && (
                                  <span>{tr("Standard item", "منتج قياسي")}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* SKU & Category */}
                        <td className="py-3 px-4 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              dir="ltr"
                              className="text-xs font-mono font-medium text-[var(--color-text-primary)] text-start"
                            >
                              {p.sku}
                            </span>
                            <span className="text-[11px] text-[var(--color-text-muted)] truncate max-w-[150px]">
                              {p.category}
                            </span>
                          </div>
                        </td>

                        {/* Channel */}
                        <td className="py-3 px-4 align-middle whitespace-nowrap">
                          {renderChannelBadge(p.sellingChannel)}
                        </td>

                        {/* Stock Level */}
                        <td className="py-3 px-4 align-middle whitespace-nowrap">
                          <div className="flex flex-col gap-1.5 w-36">
                            <span
                              className={`inline-flex items-center gap-1.5 w-fit text-[11px] font-semibold px-2 py-0.5 rounded-full border leading-none ${stockPillClasses[state]}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${stockDotClasses[state]}`} />
                              <span>{renderStockLabel(p.stockQty)}</span>
                            </span>
                            <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                              <div
                                className={`h-full rounded-full ${stockBarClasses[state]}`}
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Price */}
                        <td className="py-3 px-4 align-middle text-end whitespace-nowrap">
                          {p.askForPrice ? (
                            <span className="text-xs font-semibold text-[var(--color-primary-light)]">
                              {tr("Ask for price", "عند الطلب")}
                            </span>
                          ) : (
                            <div className="flex flex-col items-end">
                              <span dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                                {Number(p.price || 0).toLocaleString()}{" "}
                                <span className="text-[10px] font-normal text-[var(--color-text-muted)]">
                                  {p.currency || currency}
                                </span>
                              </span>
                              {p.hidePrice && (
                                <span className="text-[10px] text-[var(--color-text-muted)]">
                                  {tr("Hidden on storefront", "مخفي بالمتجر")}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 align-middle text-end whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setBarcodeProduct(p)}
                              className={btnIcon}
                              title={tr("Barcodes, QR & Labels", "الباركود و QR والملصقات")}
                              aria-label={tr("Barcodes & QR", "الباركود")}
                            >
                              <i className="bi bi-upc-scan" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className={btnIcon}
                              title={tr("Edit product", "تعديل المنتج")}
                              aria-label={tr("Edit", "تعديل")}
                            >
                              <i className="bi bi-pencil" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDelete(p)}
                              className={btnIconDanger}
                              title={tr("Delete product", "حذف المنتج")}
                              aria-label={tr("Delete", "حذف")}
                            >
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

            {/* ── Mobile Card List ── */}
            <ul className="md:hidden divide-y divide-[var(--color-border-subtle)]">
              {shown.map((p: any) => {
                const state = getStockState(p.stockQty);
                return (
                  <li key={p.id} className="p-3.5 flex items-center gap-3">
                    <span className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center overflow-hidden bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
                      {p.image ? (
                        <img src={p.image} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <i className="bi bi-box-seam text-lg opacity-60" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                        <span dir="ltr" className="font-mono">{p.sku}</span> · {p.category}
                      </p>
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                          {Number(p.price || 0).toLocaleString()} {p.currency || currency}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${stockPillClasses[state]}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stockDotClasses[state]}`} />
                          {renderStockLabel(p.stockQty)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className={btnIcon}
                        aria-label={tr("Edit", "تعديل")}
                      >
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDelete(p)}
                        className={btnIconDanger}
                        aria-label={tr("Delete", "حذف")}
                      >
                        <i className="bi bi-trash3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/* Pagination Footer */}
        {shown.length > 0 && (
          <div className="px-4 py-3 border-t border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_25%,transparent)] flex flex-wrap items-center justify-between gap-3 text-xs">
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
        onChanged={() => {
          void refresh();
        }}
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
        onCompleted={() => {
          void refresh();
        }}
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
