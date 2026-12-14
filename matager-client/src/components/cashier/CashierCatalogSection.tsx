"use client";

import React from "react";
import {
  ScanLine,
  Filter,
  Wifi,
  Star,
  Package,
  AlertTriangle,
  Plus,
  X,
  LayoutGrid,
  ShoppingBag,
  Tag,
  DownloadCloud,
  ArrowRight,
  PauseCircle,
  Zap,
  Loader2,
} from "lucide-react";
import type { CashierProduct, CashierViewTab } from "@/lib/cashier-service";

interface CashierCatalogSectionProps {
  isDark: boolean;
  activeView: CashierViewTab;
  onChangeView: (view: CashierViewTab) => void;
  loadingProducts: boolean;
  productsError: string | null;
  posProducts: CashierProduct[];
  filteredProducts: CashierProduct[];
  storefrontProducts: CashierProduct[];
  importingId: string | null;
  onImportProduct: (product: CashierProduct) => void;
  onImportAllStorefront: () => void;
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  quickFilter: string;
  onToggleQuickFilter: (filter: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
  onResetFilters: () => void;
  onAddToCart: (product: CashierProduct) => void;
  heldOrders: Array<{ id: string; cart: any[]; time: string }>;
  onResumeHeldOrder: (heldId: string) => void;
  onlineOrders: any[];
  onDismissOnlineOrder?: (orderId: string) => void;
  onUpdateOnlineOrderStatus?: (
    orderId: string,
    status: "ACCEPTED" | "SHIPPED" | "DELIVERED" | "COMPLETED" | "CANCELLED"
  ) => void;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const monoLabel = "font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]";

const searchInputCls =
  "h-9 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] ps-9 pe-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]";

const emptyChip =
  "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[10.5px] font-semibold text-[var(--color-text-secondary)] transition-colors duration-150 hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]";

export function CashierCatalogSection({
  activeView,
  onChangeView,
  loadingProducts,
  productsError,
  posProducts,
  filteredProducts,
  storefrontProducts,
  importingId,
  onImportProduct,
  onImportAllStorefront,
  activeCategory,
  onSelectCategory,
  quickFilter,
  onToggleQuickFilter,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onResetFilters,
  onAddToCart,
  heldOrders,
  onResumeHeldOrder,
  onlineOrders,
  onUpdateOnlineOrderStatus,
}: CashierCatalogSectionProps) {
  const categoryOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    let saleCount = 0;
    for (const item of posProducts) {
      const cat = String(item.category || "General").trim() || "General";
      counts.set(cat, (counts.get(cat) || 0) + 1);
      if (item.discountPercent && item.discountPercent > 0) saleCount += 1;
    }

    const dynamicCats = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, icon: ShoppingBag, count }));

    return [
      { name: "All Products", icon: LayoutGrid, count: posProducts.length },
      ...dynamicCats,
      ...(saleCount > 0 ? [{ name: "Sale Items", icon: Tag, count: saleCount }] : []),
    ];
  }, [posProducts]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      {/* Import Product Alert Banner when storefront-only products exist */}
      {storefrontProducts.length > 0 && (
        <div className="mx-3 mt-2.5 flex shrink-0 items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <DownloadCloud className="h-4 w-4 shrink-0 text-[var(--color-status-amber)]" aria-hidden="true" />
            <p className="truncate text-xs font-medium text-[var(--color-status-amber)]">
              <span className="font-semibold">Import product:</span> {storefrontProducts.length} storefront{" "}
              {storefrontProducts.length === 1 ? "product is" : "products are"} not yet in POS.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeView("import_storefront")}
            className={`btn btn-primary shrink-0 text-[11px] ${focusRing}`}
          >
            <span>Import</span>
            <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Filters Header */}
      <div className="shrink-0 space-y-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine
              className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <label className="sr-only" htmlFor="pos-catalog-search">
              Scan barcode or search product
            </label>
            <input
              id="pos-catalog-search"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Scan barcode or search product by name, SKU..."
              className={searchInputCls}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className={`absolute end-1 top-1/2 -translate-y-1/2 rounded-[3px] p-1 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onResetFilters}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 text-xs font-medium text-[var(--color-text-secondary)] transition-colors duration-150 hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
          >
            <Filter className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        {/* Category Pills + Quick Filters */}
        <div className="no-scrollbar flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div className="flex shrink-0 items-center gap-1.5">
            {categoryOptions.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.name && activeView === "catalog";
              return (
                <button
                  key={cat.name}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    onChangeView("catalog");
                    onSelectCategory(cat.name);
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
                    isActive
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]"
                  } ${focusRing}`}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{cat.name}</span>
                  <span className={`numeric text-[9.5px] ${isActive ? "text-white/80" : "text-[var(--color-text-muted)]"}`}>
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-pressed={quickFilter === "bestsellers"}
              onClick={() => onToggleQuickFilter("bestsellers")}
              className={`${emptyChip} ${focusRing} ${
                quickFilter === "bestsellers"
                  ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] hover:text-[var(--color-status-amber)]"
                  : ""
              }`}
            >
              <Star className="h-3 w-3 text-[var(--color-status-amber)]" aria-hidden="true" />
              <span className="hidden xl:inline">Best</span>
            </button>
            <button
              type="button"
              aria-pressed={quickFilter === "instock"}
              onClick={() => onToggleQuickFilter("instock")}
              className={`${emptyChip} ${focusRing} ${
                quickFilter === "instock"
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] hover:text-[var(--color-status-green)]"
                  : ""
              }`}
            >
              <Package className="h-3 w-3 text-[var(--color-status-green)]" aria-hidden="true" />
              <span className="hidden xl:inline">In Stock</span>
            </button>
            <button
              type="button"
              aria-pressed={quickFilter === "lowstock"}
              onClick={() => onToggleQuickFilter("lowstock")}
              className={`${emptyChip} ${focusRing} ${
                quickFilter === "lowstock"
                  ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] hover:text-[var(--color-status-amber)]"
                  : ""
              }`}
            >
              <AlertTriangle className="h-3 w-3 text-[var(--color-status-amber)]" aria-hidden="true" />
              <span className="hidden xl:inline">Low</span>
            </button>
          </div>
        </div>

        {/* Status Strip */}
        <div className="flex items-center justify-between px-0.5 text-[11px] text-[var(--color-text-muted)]">
          <div>
            {activeView === "catalog" ? (
              <>
                Showing <span className="numeric font-semibold text-[var(--color-text-primary)]">{filteredProducts.length}</span>{" "}
                POS products
              </>
            ) : activeView === "import_storefront" ? (
              <>
                Showing{" "}
                <span className="numeric font-semibold text-[var(--color-status-amber)]">{storefrontProducts.length}</span>{" "}
                storefront-only products
              </>
            ) : activeView === "held_orders" ? (
              <>
                <span className="numeric font-semibold text-[var(--color-text-primary)]">{heldOrders.length}</span> held
                orders
              </>
            ) : (
              <>
                <span className="numeric font-semibold text-[var(--color-text-primary)]">{onlineOrders.length}</span>{" "}
                FastCart orders
              </>
            )}
          </div>

          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-[var(--color-status-green)]">
            <Wifi className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Firebase RTDB Live</span>
          </span>
        </div>
      </div>

      {/* Main Scrollable View Body with Smooth Transition */}
      <div
        key={activeView}
        data-lenis-prevent
        className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-24 duration-200 animate-in fade-in sm:p-4 lg:pb-4"
      >
        {activeView === "import_storefront" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-heading text-sm font-semibold tracking-[-0.01em]">
                  Import Storefront Products to POS
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Products below currently have{" "}
                  <code className="rounded-[3px] bg-[var(--color-surface-elevated)] px-1 py-0.5 font-mono text-[10.5px] text-[var(--color-status-amber)]">
                    sellingChannel: "storefront"
                  </code>
                  .
                </p>
              </div>
              <div className="flex items-center gap-2">
                {storefrontProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={onImportAllStorefront}
                    className={`btn btn-primary text-xs ${focusRing}`}
                  >
                    Import All ({storefrontProducts.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChangeView("catalog")}
                  className={`inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                >
                  Back to POS Grid
                </button>
              </div>
            </div>

            {storefrontProducts.length === 0 ? (
              <div className="py-16 text-center">
                <DownloadCloud className="mx-auto mb-2 h-8 w-8 text-[var(--color-text-muted)]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--color-text-secondary)]">
                  No storefront-only products to import
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {storefrontProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 transition-colors hover:border-[var(--color-border-hover)]"
                  >
                    <img
                      src={prod.image}
                      alt={prod.name}
                      className="h-16 w-16 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="mb-1 inline-block rounded-[3px] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-status-amber)]">
                        storefront
                      </span>
                      <p className="truncate text-xs font-semibold">{prod.name}</p>
                      <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                        <span className="numeric">{prod.price.toLocaleString()}</span> {prod.currency} ·{" "}
                        <span className="numeric">{prod.stock}</span> in stock
                      </p>
                      <button
                        type="button"
                        disabled={importingId === prod.id}
                        onClick={() => onImportProduct(prod)}
                        className={`btn btn-primary mt-2 text-[11px] disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                      >
                        {importingId === prod.id ? "Importing…" : "Import Product"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeView === "held_orders" ? (
          <div className="space-y-2.5">
            {heldOrders.length === 0 ? (
              <div className="py-16 text-center">
                <PauseCircle className="mx-auto mb-2 h-8 w-8 text-[var(--color-text-muted)]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--color-text-secondary)]">No held orders</p>
              </div>
            ) : (
              heldOrders.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="numeric text-xs font-semibold text-[var(--color-primary-light)]">{h.id}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                      <span className="numeric">{h.cart.length}</span> line items · Held at {h.time}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onResumeHeldOrder(h.id)}
                    className={`btn btn-primary shrink-0 text-xs ${focusRing}`}
                  >
                    Resume
                  </button>
                </div>
              ))
            )}
          </div>
        ) : activeView === "online_orders" ? (
          <div className="space-y-2.5">
            {onlineOrders.length === 0 ? (
              <div className="py-16 text-center">
                <Zap className="mx-auto mb-2 h-8 w-8 text-[var(--color-primary-light)]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--color-text-secondary)]">
                  No incoming FastCart orders
                </p>
              </div>
            ) : (
              onlineOrders.map((ord, idx) => {
                const statusUpper = String(ord.status || "PENDING").toUpperCase();
                const orderNum = ord.orderNumber || ord.id;
                const custName = ord.customerName || ord.customer_name || "Online Guest";
                const totalAmt = Number(ord.totalAmount ?? ord.amount ?? 0);
                const cur = ord.currency || "EGP";
                return (
                  <div
                    key={ord.id || idx}
                    className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="numeric truncate text-xs font-semibold text-[var(--color-primary-light)]">
                            {orderNum}
                          </p>
                          <span className="rounded-[3px] border border-[var(--color-status-blue-border)] bg-[var(--color-status-blue-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-primary-light)]">
                            {statusUpper}
                          </span>
                        </div>
                        <p className="truncate text-xs font-semibold">{custName}</p>
                        {ord.customerPhone && (
                          <p className="numeric text-[10px] text-[var(--color-text-muted)]">{ord.customerPhone}</p>
                        )}
                      </div>
                      <span className="numeric shrink-0 text-xs font-semibold text-[var(--color-status-green)]">
                        {totalAmt.toLocaleString()} {cur}
                      </span>
                    </div>
                    {onUpdateOnlineOrderStatus &&
                      statusUpper !== "DELIVERED" &&
                      statusUpper !== "COMPLETED" &&
                      statusUpper !== "CANCELLED" && (
                        <div className="flex items-center gap-1.5 pt-1">
                          {statusUpper === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => onUpdateOnlineOrderStatus(ord.id, "ACCEPTED")}
                              className={`btn btn-primary text-[10px] ${focusRing}`}
                            >
                              Accept Order
                            </button>
                          )}
                          {statusUpper === "ACCEPTED" && (
                            <button
                              type="button"
                              onClick={() => onUpdateOnlineOrderStatus(ord.id, "SHIPPED")}
                              className={`btn btn-primary text-[10px] ${focusRing}`}
                            >
                              Mark Shipped
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateOnlineOrderStatus(ord.id, "COMPLETED")}
                            className={`inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-solid)] px-2.5 py-1 text-[10px] font-semibold text-white transition-[filter] duration-150 hover:brightness-110 ${focusRing}`}
                          >
                            Complete
                          </button>
                        </div>
                      )}
                  </div>
                );
              })
            )}
          </div>
        ) : loadingProducts ? (
          <div className="flex h-full flex-col items-center justify-center py-16" aria-busy="true">
            <Loader2 className="mb-2 h-7 w-7 animate-spin text-[var(--color-primary-light)]" aria-hidden="true" />
            <p className="text-xs font-medium text-[var(--color-text-muted)]">Loading live products from Firebase…</p>
          </div>
        ) : productsError ? (
          <div className="flex h-full flex-col items-center justify-center py-16 text-center">
            <AlertTriangle className="mb-2 h-8 w-8 text-[var(--color-status-red)]" aria-hidden="true" />
            <p className="text-xs font-semibold text-[var(--color-status-red)]">{productsError}</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <Package className="mb-2 h-9 w-9 text-[var(--color-text-muted)]" aria-hidden="true" />
            <p className="text-sm font-semibold text-[var(--color-text-secondary)]">No POS products found</p>
            <p className="mt-1 max-w-[38ch] text-xs text-[var(--color-text-muted)]">
              Only products with channel <code className="text-[var(--color-primary-light)]">both</code> or{" "}
              <code className="text-[var(--color-primary-light)]">pos</code> appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((prod) => {
              const isOutOfStock = prod.stock <= 0;
              return (
                <div
                  key={prod.id}
                  onClick={() => !isOutOfStock && onAddToCart(prod)}
                  className={`group relative select-none overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] transition-[border-color,box-shadow] duration-200 ${
                    isOutOfStock
                      ? "cursor-not-allowed opacity-45"
                      : "cursor-pointer hover:border-[var(--color-primary-light)] hover:shadow-[var(--shadow-sm)] active:scale-[0.99]"
                  }`}
                >
                  <div className="relative aspect-square overflow-hidden border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]">
                    <img
                      src={prod.image}
                      alt={prod.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />

                    {prod.discountPercent && (
                      <div className="absolute start-2 top-2 rounded-[3px] bg-[var(--color-status-red-solid)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-white">
                        -{prod.discountPercent}%
                      </div>
                    )}

                    <div
                      className={`absolute bottom-2 end-2 rounded-[3px] border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.05em] backdrop-blur-md ${
                        isOutOfStock
                          ? "border-transparent bg-[var(--color-status-red-solid)] text-white"
                          : prod.stock <= 5
                            ? "border-transparent bg-[var(--color-status-amber-solid)] text-white"
                            : "border-white/15 bg-black/70 text-white/90"
                      }`}
                    >
                      {isOutOfStock ? "Out of Stock" : `${prod.stock} in stock`}
                    </div>
                  </div>

                  <div className="p-3">
                    <h4 className="truncate text-xs font-semibold leading-tight transition-colors group-hover:text-[var(--color-primary-light)]">
                      {prod.name}
                    </h4>
                    <p className="mb-2 mt-0.5 truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                      {prod.sku} · {prod.sellingChannel}
                    </p>

                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className="numeric truncate text-sm font-semibold">{prod.price.toLocaleString()}</span>
                        {prod.originalPrice && (
                          <span className="numeric text-[10px] text-[var(--color-text-muted)] line-through">
                            {prod.originalPrice.toLocaleString()}
                          </span>
                        )}
                        <span className="font-mono text-[9px] uppercase text-[var(--color-text-muted)]">
                          {prod.currency}
                        </span>
                      </div>

                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)] transition-colors group-hover:border-[var(--color-primary)] group-hover:bg-[var(--color-primary)] group-hover:text-white">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
