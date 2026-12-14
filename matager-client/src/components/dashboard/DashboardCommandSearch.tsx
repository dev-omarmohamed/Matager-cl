"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/theme/useTheme";
import { buildCashierUrl, buildStorefrontUrl } from "@/config/routes";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { resolveRealStoreOwnerUid } from "@/lib/storeowner-service";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { OrderDetailsModal } from "./OrderDetailsModal";
import { ProductWizardModal } from "./ProductWizardModal";
import {
  searchDashboardData,
  splitHighlightSegments,
  loadRecentSearches,
  saveRecentSearch,
  clearRecentSearches,
  type DashboardSectionId,
  type SearchCategory,
  type SearchResultItem,
} from "@/lib/dashboard-search";
import { focusRing, scrollNone } from "./ui/styles";

export interface DashboardCommandSearchProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeOwnerUid?: string;
  activeFilter: string;
  onApplyFilter: (term: string) => void;
  onNavigateSection: (section: DashboardSectionId) => void;
}

const BADGE_TONES: Record<
  NonNullable<SearchResultItem["badge"]>["tone"],
  string
> = {
  blue: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]",
  green:
    "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]",
  amber:
    "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]",
  red: "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]",
  purple:
    "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)] border-[var(--color-status-purple-border)]",
  neutral:
    "text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)] border-[var(--color-border-subtle)]",
};

const ICON_TONES: Record<SearchResultItem["kind"], string> = {
  order: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)]",
  product: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]",
  customer: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)]",
  discount: "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)]",
  pos: "text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)]",
  team: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)]",
  section: "text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)]",
  action: "text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)]",
};

const HighlightText: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  const segments = useMemo(() => splitHighlightSegments(text, query), [text, query]);
  if (!query.trim()) return <>{text}</>;
  return (
    <>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark
            key={i}
            className="bg-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)] text-[var(--color-primary-light)] font-bold rounded-[3px] px-0.5"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};

export const DashboardCommandSearch: React.FC<DashboardCommandSearchProps> = ({
  isOpen,
  onClose,
  storeId,
  storeOwnerUid,
  activeFilter,
  onApplyFilter,
  onNavigateSection,
}) => {
  const { tr, isRtl, toggleLocale } = useDash();
  const { toggleTheme } = useTheme();
  const { openCrudModal, closeCrudModal } = useDashboardModal();
  const {
    orders,
    products,
    discounts,
    posNodes,
    teamMembers,
    storeConfig,
    loading,
    uid,
    addOrder,
    editOrder,
    removeOrder,
    addDiscount,
    refresh,
  } = useStoreOwnerData();

  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SearchCategory>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const currency = storeConfig?.currency || "EGP";

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync when opening
  useEffect(() => {
    if (!isOpen) return;
    setQuery(activeFilter || "");
    setCategory("all");
    setActiveIndex(0);
    setRecent(loadRecentSearches(storeId));

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 15);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, activeFilter, storeId]);

  const allResults = useMemo(
    () =>
      searchDashboardData(
        query,
        { orders, products, discounts, posNodes, teamMembers, currency },
        { tr }
      ),
    [query, orders, products, discounts, posNodes, teamMembers, currency, tr]
  );

  const countsByCategory = useMemo(() => {
    const counts: Record<SearchCategory, number> = {
      all: allResults.length,
      orders: 0,
      products: 0,
      customers: 0,
      discounts: 0,
      operations: 0,
      actions: 0,
    };
    for (const item of allResults) {
      counts[item.category] += 1;
    }
    return counts;
  }, [allResults]);

  const categoryTabs = useMemo<Array<{ id: SearchCategory; label: string; icon: string }>>(
    () => [
      { id: "all", label: tr("All", "الكل"), icon: "bi-grid" },
      { id: "orders", label: tr("Orders", "الطلبات"), icon: "bi-bag-check" },
      { id: "products", label: tr("Products", "المنتجات"), icon: "bi-box-seam" },
      { id: "customers", label: tr("Customers", "العملاء"), icon: "bi-people" },
      { id: "discounts", label: tr("Discounts", "الخصومات"), icon: "bi-percent" },
      { id: "operations", label: tr("Team & POS", "الفريق والكاشير"), icon: "bi-pc-display" },
      { id: "actions", label: tr("Navigate & Actions", "التنقل والإجراءات"), icon: "bi-lightning-charge" },
    ],
    [tr]
  );

  const visibleResults = useMemo(() => {
    const filtered =
      category === "all"
        ? allResults
        : allResults.filter((item) => item.category === category);
    // Cap per-category in "all" view so one huge table doesn't drown out other entities
    if (category === "all" && query.trim()) {
      const perCatCap = 4;
      const bucketCounts: Record<string, number> = {};
      const capped: SearchResultItem[] = [];
      for (const item of filtered) {
        const cur = bucketCounts[item.category] || 0;
        if (cur < perCatCap) {
          bucketCounts[item.category] = cur + 1;
          capped.push(item);
        }
      }
      return capped;
    }
    return filtered.slice(0, 30);
  }, [allResults, category, query]);

  // Group visible results for section headers while preserving flat index order
  const groupedResults = useMemo(() => {
    const groupOrder: Array<{
      key: Exclude<SearchCategory, "all">;
      label: string;
    }> = [
      { key: "orders", label: tr("Orders", "الطلبات") },
      { key: "products", label: tr("Products & Catalog", "المنتجات والكتالوج") },
      { key: "customers", label: tr("Customers", "العملاء") },
      { key: "discounts", label: tr("Discount Codes", "أكواد الخصم") },
      { key: "operations", label: tr("Team & POS Terminals", "الفريق ونقاط البيع") },
      { key: "actions", label: tr("Navigation & Quick Actions", "التنقل والإجراءات السريعة") },
    ];

    const groups: Array<{
      key: Exclude<SearchCategory, "all">;
      label: string;
      items: Array<{ item: SearchResultItem; flatIndex: number }>;
    }> = [];

    let flatIdx = 0;
    for (const grp of groupOrder) {
      const matched = visibleResults.filter((r) => r.category === grp.key);
      if (matched.length === 0) continue;
      const items = matched.map((item) => ({ item, flatIndex: flatIdx++ }));
      groups.push({ key: grp.key, label: grp.label, items });
    }
    return groups;
  }, [visibleResults, tr]);

  const flatOrderedResults = useMemo(
    () => groupedResults.flatMap((g) => g.items.map((x) => x.item)),
    [groupedResults]
  );

  // Clamp active index when results change
  useEffect(() => {
    setActiveIndex(0);
  }, [query, category]);

  // Keep active row scrolled into view
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-search-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen]);

  const resolvedOwnerUid =
    resolveRealStoreOwnerUid(storeOwnerUid || uid, "A3ireYsqqIMJ5ORmeRxuWeg1EqM2") ||
    "A3ireYsqqIMJ5ORmeRxuWeg1EqM2";

  const openOrderModal = useCallback(
    (ord: any) => {
      const openEditOrder = (target: any) =>
        openCrudModal({
          mode: "edit",
          entity: "order",
          title: tr(`Edit Order ${target.id}`, `تعديل الطلب ${target.id}`),
          initialData: {
            customer: target.customer,
            phone: target.phone,
            email: target.email,
            address: target.address,
            amount: target.amount,
            status: target.status,
          },
          onSubmit: async (d) => {
            await editOrder(target.id, {
              customer: d.customer,
              phone: d.phone,
              email: d.email,
              address: d.address,
              amount: Number(d.amount) || target.amount,
              status: d.status,
              total: `${currency} ${Number(d.amount || target.amount).toLocaleString()}`,
            });
          },
        });

      const openDeleteOrder = (target: any) =>
        openCrudModal({
          mode: "delete",
          entity: "order",
          title: tr(`Confirm Deleting Order ${target.id}`, `تأكيد حذف الطلب ${target.id}`),
          initialData: { id: target.id, name: `${target.customer} (${target.total})` },
          onDelete: async () => {
            await removeOrder(target.id);
          },
        });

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
            onEdit={openEditOrder}
            onCancel={(target) =>
              editOrder(target.id, { status: "Cancelled", variant: "danger" as any })
            }
            onDelete={openDeleteOrder}
            onStatusChange={(target, nextStatus) =>
              editOrder(target.id, {
                status: nextStatus,
                variant: (nextStatus === "Delivered"
                  ? "success"
                  : nextStatus === "Cancelled"
                    ? "danger"
                    : nextStatus === "Pending"
                      ? "pending"
                      : "info") as any,
              })
            }
          />
        ),
      });
    },
    [openCrudModal, closeCrudModal, editOrder, removeOrder, currency, isRtl, tr]
  );

  const openProductModal = useCallback(
    (product?: any) => {
      openCrudModal({
        mode: product ? "edit" : "create",
        entity: "product",
        title: product
          ? tr(`Edit Product: ${product.name}`, `تعديل منتج: ${product.name}`)
          : tr("Add New Product", "إضافة منتج جديد"),
        description: product
          ? tr(
              "Update product basics, media gallery, variants, and publishing bundles.",
              "تحديث أساسيات المنتج ومعرض الوسائط والمتغيرات وباقات النشر."
            )
          : tr(
              "Complete the 4-step wizard to configure your product, media, variants, and bundles.",
              "أكمل المعالج المكون من 4 خطوات لتكوين منتجك والوسائط والمتغيرات والباقات."
            ),
        hideFooter: true,
        children: (
          <ProductWizardModal
            initialData={product}
            storeOwnerUid={resolvedOwnerUid}
            targetUid={resolvedOwnerUid}
            sellingRoute={storeConfig?.category}
            onClose={closeCrudModal}
            onSaved={() => void refresh()}
          />
        ),
      });
    },
    [openCrudModal, closeCrudModal, resolvedOwnerUid, storeConfig?.category, refresh, tr]
  );

  const runAction = useCallback(
    (actionId: NonNullable<SearchResultItem["actionId"]>) => {
      switch (actionId) {
        case "create-order":
          onNavigateSection("orders");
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
          break;
        case "create-product":
          onNavigateSection("catalog");
          openProductModal();
          break;
        case "create-discount":
          onNavigateSection("catalog");
          openCrudModal({
            mode: "create",
            entity: "discount",
            title: tr("Create New Discount Code", "إنشاء كود خصم جديد"),
            fields: [
              {
                name: "code",
                label: tr("Promo Code", "كود الخصم (البروموكود)"),
                required: true,
                placeholder: "e.g. SUMMER25",
              },
              {
                name: "type",
                label: tr("Discount Type", "نوع الخصم"),
                type: "select",
                defaultValue: "percentage",
                options: [
                  { label: tr("Percentage (%)", "نسبة مئوية (%)"), value: "percentage" },
                  { label: tr("Fixed Amount (EGP)", "مبلغ ثابت (ج.م)"), value: "fixed" },
                ],
              },
              {
                name: "value",
                label: tr("Discount Value", "قيمة الخصم"),
                type: "number",
                required: true,
                placeholder: "25",
              },
              {
                name: "maxUsage",
                label: tr("Max Usage Limit", "الحد الأقصى للاستخدام"),
                type: "number",
                defaultValue: 100,
                placeholder: "100",
              },
              {
                name: "expires",
                label: tr("Expiration Date", "تاريخ الانتهاء"),
                placeholder: "YYYY-MM-DD",
              },
            ],
            onSubmit: async (d) => {
              const val = Number(d.value) || 10;
              await addDiscount({
                code: String(d.code || "").toUpperCase(),
                discount: d.type === "fixed" ? `${val} ${currency} Off` : `${val}% Off`,
                type: d.type || "percentage",
                value: val,
                maxUsage: Number(d.maxUsage) || 100,
                expires: d.expires || "2026-12-31",
                status: "Active",
              });
            },
          });
          break;
        case "open-cashier":
          window.open(buildCashierUrl(storeId), "_blank", "noopener,noreferrer");
          break;
        case "open-storefront":
          window.open(buildStorefrontUrl(storeId), "_blank", "noopener,noreferrer");
          break;
        case "toggle-theme":
          toggleTheme();
          break;
        case "toggle-locale":
          toggleLocale();
          break;
      }
    },
    [
      onNavigateSection,
      openCrudModal,
      openProductModal,
      addOrder,
      addDiscount,
      currency,
      storeId,
      toggleTheme,
      toggleLocale,
      tr,
    ]
  );

  const handleSelect = useCallback(
    (item: SearchResultItem, filterOnly = false) => {
      if (query.trim()) {
        setRecent(saveRecentSearch(storeId, query.trim()));
      }
      onClose();

      if (filterOnly && item.filterText) {
        onNavigateSection(item.section);
        onApplyFilter(item.filterText);
        return;
      }

      if (item.kind === "order" && item.order) {
        onNavigateSection("orders");
        openOrderModal(item.order);
        return;
      }

      if (item.kind === "product" && item.product) {
        onNavigateSection("catalog");
        openProductModal(item.product);
        return;
      }

      if (item.kind === "customer") {
        onNavigateSection("customers");
        onApplyFilter(item.filterText || item.title);
        return;
      }

      if (item.kind === "discount") {
        onNavigateSection("catalog");
        onApplyFilter(item.filterText || item.title);
        return;
      }

      if (item.kind === "action" && item.actionId) {
        runAction(item.actionId);
        return;
      }

      // Section, POS node, Team member
      onNavigateSection(item.section);
    },
    [
      query,
      storeId,
      onClose,
      onNavigateSection,
      onApplyFilter,
      openOrderModal,
      openProductModal,
      runAction,
    ]
  );

  const applyQueryAsFilter = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      onApplyFilter("");
      onClose();
      return;
    }
    setRecent(saveRecentSearch(storeId, trimmed));
    // Pick the most relevant filterable section based on top result or active category
    const topItem = flatOrderedResults.find((r) =>
      ["orders", "products", "customers", "discounts"].includes(r.category)
    );
    const targetSection: DashboardSectionId =
      category === "orders"
        ? "orders"
        : category === "products" || category === "discounts"
          ? "catalog"
          : category === "customers"
            ? "customers"
            : topItem?.section || "orders";

    onApplyFilter(trimmed);
    onNavigateSection(targetSection);
    onClose();
  }, [query, storeId, flatOrderedResults, category, onApplyFilter, onNavigateSection, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatOrderedResults.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatOrderedResults.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatOrderedResults.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? flatOrderedResults.length - 1 : prev - 1
        );
      }
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const nonEmptyTabs = categoryTabs.filter(
        (tab) => tab.id === "all" || countsByCategory[tab.id] > 0 || !query.trim()
      );
      if (nonEmptyTabs.length <= 1) return;
      const curIdx = nonEmptyTabs.findIndex((t) => t.id === category);
      const nextIdx = e.shiftKey
        ? (curIdx - 1 + nonEmptyTabs.length) % nonEmptyTabs.length
        : (curIdx + 1) % nonEmptyTabs.length;
      setCategory(nonEmptyTabs[nextIdx].id);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey && query.trim()) {
        applyQueryAsFilter();
        return;
      }
      const chosen = flatOrderedResults[activeIndex];
      if (chosen) {
        handleSelect(chosen, false);
      } else if (query.trim()) {
        applyQueryAsFilter();
      }
    }
  };

  if (!mounted || !isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-3 sm:p-6 pt-[6vh] sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label={tr("Dashboard Command Search", "البحث الشامل في لوحة التحكم")}
      dir={isRtl ? "rtl" : "ltr"}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm transition-opacity duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Palette Surface */}
      <div
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-2xl rounded-[var(--radius-panel)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-pop)] overflow-hidden flex flex-col max-h-[82vh] animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-canvas)_60%,transparent)]">
          <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)]">
            <i
              className={`bi ${loading ? "bi-arrow-repeat animate-spin" : "bi-search"} text-sm`}
              aria-hidden="true"
            />
          </span>

          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            role="combobox"
            aria-expanded="true"
            aria-controls="matager-command-search-list"
            aria-activedescendant={
              flatOrderedResults[activeIndex]
                ? `cmd-opt-${flatOrderedResults[activeIndex].id}`
                : undefined
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr(
              "Search orders, products, SKUs, customers, discounts, or commands...",
              "ابحث عن الطلبات، المنتجات، الأكواد، العملاء، الخصومات أو الأوامر..."
            )}
            className="flex-1 min-w-0 bg-transparent border-none text-[15px] sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none font-ui"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onApplyFilter("");
                inputRef.current?.focus();
              }}
              aria-label={tr("Clear search", "مسح البحث")}
              className={`w-7 h-7 rounded-lg flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors ${focusRing}`}
            >
              <i className="bi bi-x-lg text-xs" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`hidden sm:inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
          >
            ESC
          </button>
        </div>

        {/* Category Filter Bar */}
        <div
          className={`flex items-center gap-1.5 px-3.5 py-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-x-auto ${scrollNone}`}
        >
          {categoryTabs.map((tab) => {
            const count = countsByCategory[tab.id];
            const active = category === tab.id;
            const dimmed = !!query.trim() && tab.id !== "all" && count === 0;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${focusRing} ${
                  active
                    ? "bg-[var(--color-primary-light)] text-white shadow-sm"
                    : dimmed
                      ? "text-[color-mix(in_srgb,var(--color-text-muted)_50%,transparent)] hover:text-[var(--color-text-muted)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                }`}
              >
                <i className={`bi ${tab.icon} text-[11px]`} aria-hidden="true" />
                <span>{tab.label}</span>
                {(query.trim() || tab.id !== "all") && count > 0 && (
                  <span
                    className={`min-w-4 h-4 px-1 rounded-full text-[9px] leading-4 text-center font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Results Body */}
        <div
          id="matager-command-search-list"
          ref={listRef}
          role="listbox"
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 space-y-3"
        >
          {/* Recent Searches (when query is empty) */}
          {!query.trim() && recent.length > 0 && (
            <div className="px-2 pt-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] font-subtitle">
                  {tr("Recent Searches", "عمليات البحث الأخيرة")}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearRecentSearches(storeId);
                    setRecent([]);
                  }}
                  className="text-[10px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-status-red)] transition-colors"
                >
                  {tr("Clear", "مسح")}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] transition-colors ${focusRing}`}
                  >
                    <i className="bi bi-clock-history text-[10px] text-[var(--color-text-muted)]" aria-hidden="true" />
                    <span className="max-w-[180px] truncate">{term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grouped Search Results */}
          {groupedResults.length > 0 ? (
            groupedResults.map((group) => (
              <div key={group.key}>
                <div className="px-2.5 pb-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] font-subtitle">
                    {group.label}
                  </span>
                  {category === "all" &&
                    query.trim() &&
                    countsByCategory[group.key] > group.items.length && (
                      <button
                        type="button"
                        onClick={() => setCategory(group.key)}
                        className="text-[10px] font-semibold text-[var(--color-primary-light)] hover:underline"
                      >
                        {tr(
                          `View all ${countsByCategory[group.key]}`,
                          `عرض الكل (${countsByCategory[group.key]})`
                        )}
                      </button>
                    )}
                </div>

                <ul className="space-y-0.5">
                  {group.items.map(({ item, flatIndex }) => {
                    const isActive = flatIndex === activeIndex;
                    return (
                      <li key={item.id} role="option" id={`cmd-opt-${item.id}`} aria-selected={isActive}>
                        <div
                          data-search-idx={flatIndex}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => handleSelect(item, false)}
                          className={`group w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                            isActive
                              ? "bg-[color-mix(in_srgb,var(--color-primary-light)_12%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--color-primary-light)_35%,transparent)]"
                              : "hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_70%,transparent)]"
                          }`}
                        >
                          {/* Thumbnail or Icon */}
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt=""
                              className="w-9 h-9 rounded-lg object-cover shrink-0 border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <span
                              className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center ${ICON_TONES[item.kind]}`}
                            >
                              <i className={`bi ${item.icon} text-sm`} aria-hidden="true" />
                            </span>
                          )}

                          {/* Main Copy */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs sm:text-[13px] font-bold text-[var(--color-text-primary)] truncate">
                                <HighlightText text={item.title} query={query} />
                              </span>
                              {item.badge && (
                                <span
                                  className={`shrink-0 inline-flex items-center text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${BADGE_TONES[item.badge.tone]}`}
                                >
                                  {item.badge.label}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--color-text-muted)] truncate mt-0.5">
                              <HighlightText text={item.subtitle} query={query} />
                            </p>
                          </div>

                          {/* Right Meta & Quick Action */}
                          <div className="flex items-center gap-2 shrink-0">
                            {item.meta && (
                              <span className="text-xs font-bold text-[var(--color-text-secondary)] hidden sm:inline">
                                {item.meta}
                              </span>
                            )}
                            {item.filterText && (
                              <button
                                type="button"
                                title={tr("Filter table by this item", "تصفية الجدول بهذا العنصر")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelect(item, true);
                                }}
                                className={`opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-lg flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-primary-light)] hover:bg-[var(--color-surface-elevated)] transition-all ${focusRing}`}
                                aria-label={tr("Filter in table", "تصفية في الجدول")}
                              >
                                <i className="bi bi-funnel text-xs" aria-hidden="true" />
                              </button>
                            )}
                            <i
                              className={`bi ${isRtl ? "bi-arrow-left-short" : "bi-arrow-right-short"} text-base transition-transform ${
                                isActive
                                  ? "text-[var(--color-primary-light)] translate-x-0"
                                  : "text-[color-mix(in_srgb,var(--color-text-muted)_50%,transparent)]"
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          ) : (
            <div className="py-10 px-4 text-center">
              <span className="w-11 h-11 mx-auto mb-3 rounded-[var(--radius-cards)] flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
                <i className="bi bi-search text-lg" aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-[var(--color-text-primary)]">
                {tr(`No matches for "${query}"`, `لا توجد نتائج لـ "${query}"`)}
              </p>
              <p className="text-xs text-[var(--color-text-muted)] mt-1 max-w-sm mx-auto">
                {tr(
                  "Try searching by order ID, customer name or phone, product SKU, discount code, or switch category.",
                  "جرّب البحث برقم الطلب، اسم العميل أو هاتفه، رمز المنتج (SKU)، كود الخصم، أو غيّر التصنيف."
                )}
              </p>
              {category !== "all" && countsByCategory.all > 0 && (
                <button
                  type="button"
                  onClick={() => setCategory("all")}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[var(--color-primary-light)] hover:bg-[var(--color-primary-dark)] transition-colors"
                >
                  {tr(
                    `Show ${countsByCategory.all} matches across all categories`,
                    `عرض ${countsByCategory.all} نتيجة في جميع الأقسام`
                  )}
                </button>
              )}
            </div>
          )}

          {/* Apply Query as Persistent Filter Action */}
          {query.trim() && (
            <div className="pt-1 border-t border-[var(--color-border-subtle)]">
              <button
                type="button"
                onClick={applyQueryAsFilter}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_8%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] transition-colors ${focusRing}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <i className="bi bi-funnel-fill text-xs shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {tr(
                      `Filter workspace tables by "${query.trim()}"`,
                      `تصفية جداول لوحة التحكم بـ "${query.trim()}"`
                    )}
                  </span>
                </span>
                <kbd className="hidden sm:inline-block shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
                  ⇧↵
                </kbd>
              </button>
            </div>
          )}
        </div>

        {/* Footer Keyboard Hints */}
        <div className="px-4 py-2.5 border-t border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-canvas)_70%,transparent)] flex items-center justify-between gap-3 text-[10px] text-[var(--color-text-muted)]">
          <div className="hidden sm:flex items-center gap-3.5">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] font-mono">
                ↑↓
              </kbd>
              {tr("Navigate", "تنقل")}
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] font-mono">
                ↵
              </kbd>
              {tr("Open", "فتح")}
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] font-mono">
                Tab
              </kbd>
              {tr("Category", "التصنيف")}
            </span>
          </div>
          <div className="flex items-center gap-2 ms-auto">
            <span>
              {tr(
                `${orders.length} orders · ${products.length} products`,
                `${orders.length} طلب · ${products.length} منتج`
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
