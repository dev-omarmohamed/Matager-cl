"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Lock,
  Package,
  PlayCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  Unlock,
} from "lucide-react";
import type {
  StudioBlock,
  StudioLiveCategory,
  StudioLiveProduct,
  StudioRecord,
  StudioSchema,
  StudioThemeTokens,
} from "@/lib/studio-api";
import type { StudioLocale } from "@/lib/studio-i18n";

interface StudioBlockRendererProps {
  blocks: StudioBlock[];
  themeTokens: StudioThemeTokens;
  locale: StudioLocale;
  storeName?: string;
  storeSlug?: string;
  currency?: string;
  viewport?: "desktop" | "tablet" | "mobile";
  editable?: boolean;
  selectedBlockId?: string | null;
  schemas?: StudioSchema[];
  liveProducts?: StudioLiveProduct[];
  liveCategories?: StudioLiveCategory[];
  schemaRecordsMap?: Record<string, StudioRecord[]>;
  onSelectBlock?: (id: string) => void;
  onMoveBlock?: (id: string, dir: -1 | 1) => void;
  onReorderBlocks?: (fromId: string, toId: string) => void;
  onDuplicateBlock?: (id: string) => void;
  onToggleBlockVisibility?: (id: string) => void;
  onToggleBlockLock?: (id: string) => void;
  onDeleteBlock?: (id: string) => void;
}

const RADIUS_MAP: Record<StudioThemeTokens["radius"], string> = {
  none: "0px",
  sm: "4px",
  md: "10px",
  lg: "16px",
  full: "24px",
};

const PADDING_MAP: Record<string, string> = {
  none: "py-0",
  sm: "py-3",
  md: "py-6",
  lg: "py-10",
  xl: "py-14",
};

function pickText(
  props: Record<string, unknown>,
  baseKey: string,
  locale: StudioLocale,
  fallback = "",
): string {
  const localizedKey = locale === "ar" ? `${baseKey}Ar` : `${baseKey}En`;
  const altKey = locale === "ar" ? `${baseKey}En` : `${baseKey}Ar`;
  return String(props[localizedKey] ?? props[altKey] ?? fallback);
}

function sortAndLimitProducts(
  products: StudioLiveProduct[],
  binding?: StudioBlock["dataBinding"],
): StudioLiveProduct[] {
  let list = [...products];
  if (binding?.filterValue) {
    const q = binding.filterValue.toLowerCase();
    list = list.filter(
      (p) =>
        p.categoryName?.toLowerCase().includes(q) ||
        p.categoryId === binding.filterValue ||
        p.name.toLowerCase().includes(q),
    );
  }
  if (binding?.sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
  else if (binding?.sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
  else if (binding?.sortBy === "featured") list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  const limit = Math.max(1, Number(binding?.limit || 8));
  return list.slice(0, limit);
}

export const StudioBlockRenderer: React.FC<StudioBlockRendererProps> = ({
  blocks,
  themeTokens,
  locale,
  storeName,
  storeSlug,
  currency = "EGP",
  viewport = "desktop",
  editable = false,
  selectedBlockId,
  schemas = [],
  liveProducts = [],
  liveCategories = [],
  schemaRecordsMap = {},
  onSelectBlock,
  onMoveBlock,
  onReorderBlocks,
  onDuplicateBlock,
  onToggleBlockVisibility,
  onToggleBlockLock,
  onDeleteBlock,
}) => {
  const isAr = locale === "ar";
  const borderRadius = RADIUS_MAP[themeTokens.radius] || "10px";
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  const visibleBlocks = blocks.filter((b) => {
    if (!editable && !b.visible) return false;
    if (!editable) {
      if (viewport === "desktop" && b.style?.hideOnDesktop) return false;
      if (viewport === "tablet" && b.style?.hideOnTablet) return false;
      if (viewport === "mobile" && b.style?.hideOnMobile) return false;
    }
    return true;
  });

  const hasCustomHeader = visibleBlocks.some((b) => b.type === "header_nav" && b.visible);

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        backgroundColor: themeTokens.canvasColor,
        color: themeTokens.textColor,
      }}
      className="min-h-full w-full transition-colors"
    >
      {/* Default Storefront Header Bar (skipped if merchant added a custom header_nav block) */}
      {!hasCustomHeader && (
        <div
          style={{
            backgroundColor: themeTokens.surfaceColor,
            borderColor: "rgba(148,163,184,0.18)",
          }}
          className={`flex items-center border-b px-6 py-3.5 ${
            themeTokens.headerStyle === "centered" ? "justify-center gap-6" : "justify-between"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
              className="flex h-7 w-7 items-center justify-center text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold tracking-tight">
              {storeName || (isAr ? "معاينة المتجر" : "Storefront")}
            </span>
          </div>
          {themeTokens.headerStyle !== "minimal" && (
            <div className="hidden items-center gap-5 text-xs opacity-75 sm:flex">
              {storeSlug ? (
                <Link href={`/store/${encodeURIComponent(storeSlug)}`} className="hover:opacity-100">
                  {isAr ? "الرئيسية" : "Home"}
                </Link>
              ) : (
                <span>{isAr ? "الرئيسية" : "Home"}</span>
              )}
              <span>{isAr ? "المنتجات" : "Catalog"}</span>
              <span>{isAr ? "العروض" : "Offers"}</span>
            </div>
          )}
          <div
            style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
            className="px-3 py-1 text-xs font-medium text-white"
          >
            {isAr ? "السلة" : "Cart"}
          </div>
        </div>
      )}

      {/* Blocks */}
      {visibleBlocks.map((block, idx) => {
        const isSelected = editable && selectedBlockId === block.id;
        const isHiddenOnViewport =
          (viewport === "desktop" && block.style?.hideOnDesktop) ||
          (viewport === "tablet" && block.style?.hideOnTablet) ||
          (viewport === "mobile" && block.style?.hideOnMobile);
        const padClass = PADDING_MAP[block.style?.paddingY || "md"] || "py-6";
        const bgStyle =
          block.style?.background === "surface"
            ? themeTokens.surfaceColor
            : block.style?.background === "accent"
              ? themeTokens.primaryColor
              : block.style?.background === "dark"
                ? "#05070d"
                : "transparent";

        const boundSchema =
          block.dataBinding?.source === "custom_schema"
            ? schemas.find((s) => s.slug === block.dataBinding?.schemaSlug)
            : undefined;
        const boundRecords =
          block.dataBinding?.source === "custom_schema" && block.dataBinding?.schemaSlug
            ? (schemaRecordsMap[block.dataBinding.schemaSlug] || []).slice(
                0,
                Math.max(1, Number(block.dataBinding.limit || 9)),
              )
            : [];

        const boundProducts = sortAndLimitProducts(liveProducts, block.dataBinding);
        const boundCategories = liveCategories.slice(0, Math.max(1, Number(block.dataBinding?.limit || 8)));

        return (
          <div
            key={block.id}
            draggable={editable && !block.locked}
            onDragStart={(e) => {
              if (!editable || block.locked) return;
              setDraggedId(block.id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", block.id);
            }}
            onDragOver={(e) => {
              if (!editable || !draggedId || draggedId === block.id) return;
              e.preventDefault();
              setDragOverId(block.id);
            }}
            onDragLeave={() => {
              if (dragOverId === block.id) setDragOverId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const sourceId = draggedId || e.dataTransfer.getData("text/plain");
              if (sourceId && sourceId !== block.id) {
                onReorderBlocks?.(sourceId, block.id);
              }
              setDraggedId(null);
              setDragOverId(null);
            }}
            onDragEnd={() => {
              setDraggedId(null);
              setDragOverId(null);
            }}
            onClick={editable ? () => onSelectBlock?.(block.id) : undefined}
            style={{ backgroundColor: bgStyle }}
            className={`group relative transition-all ${padClass} ${
              editable ? "cursor-pointer" : ""
            } ${!block.visible || isHiddenOnViewport ? "opacity-40" : ""} ${
              dragOverId === block.id ? "border-t-2 border-[var(--color-accent)]" : ""
            } ${
              isSelected
                ? "ring-2 ring-inset ring-[var(--color-accent)]"
                : editable
                  ? "hover:ring-1 hover:ring-inset hover:ring-[var(--color-accent)]/50"
                  : ""
            }`}
          >
            {/* Editor Floating Controls */}
            {editable && (
              <div
                className={`absolute end-3 top-2 z-20 flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-1 text-[11px] text-[var(--color-text-primary)] shadow-md transition-opacity ${
                  isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <GripVertical className="h-3.5 w-3.5 cursor-grab text-[var(--color-text-secondary)]" />
                <span className="max-w-[120px] truncate px-1 font-medium text-[var(--color-text-secondary)]">
                  {block.label}
                </span>
                <button
                  type="button"
                  disabled={idx === 0 || block.locked}
                  onClick={() => onMoveBlock?.(block.id, -1)}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)] disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === visibleBlocks.length - 1 || block.locked}
                  onClick={() => onMoveBlock?.(block.id, 1)}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)] disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateBlock?.(block.id)}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)]"
                  title="Duplicate"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBlockLock?.(block.id)}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)]"
                  title={block.locked ? "Unlock" : "Lock"}
                >
                  {block.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBlockVisibility?.(block.id)}
                  className="rounded p-1 hover:bg-[var(--color-surface-hover)]"
                  title="Toggle visibility"
                >
                  {block.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={block.locked}
                  onClick={() => onDeleteBlock?.(block.id)}
                  className="rounded p-1 text-rose-400 hover:bg-rose-500/15 disabled:opacity-30"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mx-auto max-w-5xl px-6">
              {block.type === "announcement_bar" && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-center text-xs font-medium text-white">
                  {pickText(block.props, "badge", locale) && (
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase">
                      {pickText(block.props, "badge", locale)}
                    </span>
                  )}
                  <span>{pickText(block.props, "text", locale, "Store announcement")}</span>
                </div>
              )}

              {block.type === "header_nav" && (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div
                      style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                      className="flex h-8 w-8 items-center justify-center text-white"
                    >
                      <ShoppingBag className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-bold">
                      {pickText(block.props, "brand", locale, storeName || "Matager Store")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs opacity-80">
                    <span>{pickText(block.props, "link1", locale, isAr ? "الرئيسية" : "Home")}</span>
                    <span>{pickText(block.props, "link2", locale, isAr ? "المنتجات" : "Shop")}</span>
                    <span>{pickText(block.props, "link3", locale, isAr ? "العروض" : "Offers")}</span>
                  </div>
                </div>
              )}

              {block.type === "footer_bar" && (
                <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs opacity-75 sm:flex-row">
                  <span>{pickText(block.props, "copyright", locale, `© ${new Date().getFullYear()} ${storeName || "Matager"}`)}</span>
                  <div className="flex gap-4">
                    <span>{pickText(block.props, "link1", locale, isAr ? "الشحن" : "Shipping")}</span>
                    <span>{pickText(block.props, "link2", locale, isAr ? "الاسترجاع" : "Returns")}</span>
                    <span>{pickText(block.props, "link3", locale, isAr ? "الخصوصية" : "Privacy")}</span>
                  </div>
                </div>
              )}

              {block.type === "hero_banner" && (
                <div className="grid items-center gap-8 md:grid-cols-12">
                  <div className="space-y-4 md:col-span-7">
                    <span
                      style={{ color: themeTokens.accentColor }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {pickText(block.props, "eyebrow", locale, storeName || "MATAGER STUDIO")}
                    </span>
                    <h1 className="text-3xl font-bold leading-tight md:text-4xl">
                      {pickText(block.props, "headline", locale, "Crafted Commerce Experience")}
                    </h1>
                    <p className="max-w-xl text-sm opacity-80">
                      {pickText(block.props, "subtitle", locale)}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <span
                        style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                        className="inline-flex items-center px-5 py-2.5 text-xs font-semibold text-white"
                      >
                        {pickText(block.props, "primaryCta", locale, isAr ? "تسوق الآن" : "Shop Now")}
                      </span>
                      {pickText(block.props, "secondaryCta", locale) && (
                        <span
                          style={{ borderColor: "rgba(148,163,184,0.35)", borderRadius }}
                          className="inline-flex items-center border px-5 py-2.5 text-xs font-semibold"
                        >
                          {pickText(block.props, "secondaryCta", locale)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: themeTokens.surfaceColor,
                      borderRadius,
                      borderColor: "rgba(148,163,184,0.2)",
                    }}
                    className="overflow-hidden border md:col-span-5"
                  >
                    {typeof block.props.imageUrl === "string" && block.props.imageUrl ? (
                      <img
                        src={block.props.imageUrl}
                        alt={pickText(block.props, "headline", locale)}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[4/3] flex-col justify-between p-5">
                        <div className="flex items-center justify-between text-xs opacity-65">
                          <span>{isAr ? "مخزون حي" : "Live Catalog Sync"}</span>
                          <span className="tabular-nums">{liveProducts.length} SKUs</span>
                        </div>
                        <div className="space-y-2">
                          <div
                            style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                            className="h-2 w-16"
                          />
                          <p className="text-sm font-semibold">
                            {storeName || (isAr ? "تصميم متجر متجاوب" : "Responsive Brand Showcase")}
                          </p>
                          <p className="text-xs opacity-70">
                            {isAr
                              ? "متصل تلقائياً بمنتجاتك وأقسامك وبياناتك المخصصة."
                              : "Connected live to your products, categories, and custom data."}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {block.type === "image_with_text" && (
                <div className="grid items-center gap-6 md:grid-cols-2">
                  <div
                    style={{ backgroundColor: themeTokens.surfaceColor, borderRadius }}
                    className="overflow-hidden border border-white/10"
                  >
                    {typeof block.props.imageUrl === "string" && block.props.imageUrl ? (
                      <img
                        src={block.props.imageUrl}
                        alt={pickText(block.props, "title", locale)}
                        className="aspect-[16/10] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[16/10] items-center justify-center text-xs opacity-50">
                        {isAr ? "أضف رابط صورة من الخصائص" : "Add an image from Media Library"}
                      </div>
                    )}
                  </div>
                  <div className="space-y-3">
                    <h2 className="text-2xl font-bold">
                      {pickText(block.props, "title", locale, isAr ? "جودة تدوم طويلاً" : "Built to Last")}
                    </h2>
                    <p className="text-sm leading-relaxed opacity-80">
                      {pickText(block.props, "body", locale)}
                    </p>
                  </div>
                </div>
              )}

              {(block.type === "category_strip" || block.type === "collection_grid") && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold">
                      {pickText(block.props, "title", locale, isAr ? "الأقسام" : "Shop by Category")}
                    </h2>
                    <span className="text-[11px] opacity-60 tabular-nums">
                      {boundCategories.length} {isAr ? "أقسام" : "categories"}
                    </span>
                  </div>
                  {boundCategories.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-current/20 p-5 text-center text-xs opacity-65">
                      {isAr
                        ? "لا توجد أقسام منتجات بعد. أضف أقساماً من الكتالوج لتظهر هنا تلقائياً."
                        : "No store categories yet. Add categories in Catalog to populate this strip live."}
                    </div>
                  ) : block.type === "collection_grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                      {boundCategories.map((cat) => (
                        <div
                          key={cat.id}
                          style={{
                            backgroundColor: themeTokens.surfaceColor,
                            borderColor: "rgba(148,163,184,0.22)",
                            borderRadius,
                          }}
                          className="border p-4"
                        >
                          <div className="text-sm font-bold">{isAr ? cat.nameAr || cat.name : cat.name}</div>
                          <div className="mt-1 text-xs opacity-65 tabular-nums">
                            {cat.productCount ?? 0} {isAr ? "منتج" : "products"}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2.5">
                      {boundCategories.map((cat) => (
                        <span
                          key={cat.id}
                          style={{
                            backgroundColor: themeTokens.canvasColor,
                            borderColor: "rgba(148,163,184,0.25)",
                            borderRadius,
                          }}
                          className="border px-4 py-2 text-xs font-medium"
                        >
                          {isAr ? cat.nameAr || cat.name : cat.name}
                          {cat.productCount !== undefined && (
                            <span className="ms-1.5 opacity-60 tabular-nums">({cat.productCount})</span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(block.type === "product_grid" || block.type === "product_carousel") && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-bold">
                        {pickText(block.props, "title", locale, isAr ? "المنتجات" : "Featured Products")}
                      </h2>
                      {pickText(block.props, "subtitle", locale) && (
                        <p className="mt-1 text-xs opacity-75">
                          {pickText(block.props, "subtitle", locale)}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full border border-current/20 px-2.5 py-0.5 text-[11px] opacity-70 tabular-nums">
                      {isAr ? `مرتبط بالكتالوج الحي (${boundProducts.length})` : `Live Catalog (${boundProducts.length})`}
                    </span>
                  </div>

                  {boundProducts.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-current/20 p-8 text-center text-xs opacity-70">
                      <Package className="h-6 w-6 opacity-60" />
                      <span>
                        {isAr
                          ? "لا توجد منتجات مطابقة في متجرك حالياً. أضف منتجات في الكتالوج لتظهر هنا تلقائياً."
                          : "No matching products in your store yet. Add products in Catalog to render live cards here."}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={
                        block.type === "product_carousel"
                          ? "flex gap-4 overflow-x-auto pb-2"
                          : `grid gap-4 ${
                              Number(block.props.columns || 4) <= 2
                                ? "grid-cols-2"
                                : Number(block.props.columns || 4) === 3
                                  ? "grid-cols-2 md:grid-cols-3"
                                  : "grid-cols-2 md:grid-cols-4"
                            }`
                      }
                    >
                      {boundProducts.map((prod) => (
                        <div
                          key={prod.id}
                          style={{
                            backgroundColor: themeTokens.surfaceColor,
                            borderColor: "rgba(148,163,184,0.2)",
                            borderRadius,
                          }}
                          className={`overflow-hidden border p-3 ${
                            block.type === "product_carousel" ? "w-56 shrink-0" : ""
                          }`}
                        >
                          <div
                            style={{ borderRadius }}
                            className="mb-3 flex aspect-square items-center justify-center overflow-hidden bg-white/5 text-xs opacity-75"
                          >
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="font-mono text-[10px] opacity-60">
                                {prod.sku || "SKU"}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-xs font-semibold">
                            {isAr ? prod.nameAr || prod.name : prod.name}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span
                              style={{ color: themeTokens.accentColor }}
                              className="text-xs font-bold tabular-nums"
                            >
                              {prod.price.toLocaleString()} {currency}
                            </span>
                            {storeSlug ? (
                              <Link
                                href={`/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(prod.id)}`}
                                style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                                className="px-2 py-0.5 text-[10px] font-semibold text-white"
                              >
                                {isAr ? "عرض" : "View"}
                              </Link>
                            ) : (
                              <span
                                style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                                className="px-2 py-0.5 text-[10px] font-semibold text-white"
                              >
                                {prod.stockQty > 0 ? (isAr ? "+ سلة" : "+ Add") : isAr ? "نفد" : "Out"}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {block.type === "featured_banner" && (
                <div
                  style={{
                    backgroundColor: themeTokens.surfaceColor,
                    borderColor: "rgba(148,163,184,0.2)",
                    borderRadius,
                  }}
                  className="flex flex-col items-start justify-between gap-4 border p-6 md:flex-row md:items-center"
                >
                  <div className="space-y-1.5">
                    <span
                      style={{ color: themeTokens.accentColor }}
                      className="text-[11px] font-bold uppercase"
                    >
                      {pickText(block.props, "badge", locale, isAr ? "عرض محدود" : "LIMITED OFFER")}
                    </span>
                    <h3 className="text-xl font-bold">
                      {pickText(block.props, "title", locale, isAr ? "خصم خاص" : "Seasonal Flash Offer")}
                    </h3>
                    <p className="text-xs opacity-75">{pickText(block.props, "subtitle", locale)}</p>
                  </div>
                  <span
                    style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                    className="shrink-0 px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    {pickText(block.props, "cta", locale, isAr ? "اكتشف العرض" : "Claim Offer")}
                  </span>
                </div>
              )}

              {block.type === "countdown_banner" && (
                <div
                  style={{
                    backgroundColor: themeTokens.surfaceColor,
                    borderColor: "rgba(148,163,184,0.22)",
                    borderRadius,
                  }}
                  className="flex flex-col items-center justify-between gap-4 border p-6 sm:flex-row"
                >
                  <div className="flex items-center gap-3">
                    <Clock style={{ color: themeTokens.accentColor }} className="h-6 w-6" />
                    <div>
                      <h3 className="text-base font-bold">
                        {pickText(block.props, "title", locale, isAr ? "ينتهي العرض قريباً" : "Flash Campaign Ends Soon")}
                      </h3>
                      <p className="text-xs opacity-70">{pickText(block.props, "subtitle", locale)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 font-mono text-xs tabular-nums">
                    {["02d", "14h", "35m"].map((unit) => (
                      <span
                        key={unit}
                        style={{ backgroundColor: themeTokens.canvasColor, borderRadius }}
                        className="border border-white/15 px-3 py-1.5 font-bold"
                      >
                        {unit}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {block.type === "trust_badges" && (
                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    { icon: Truck, key: "badge1Title", fbEn: "Fast Delivery", fbAr: "توصيل سريع" },
                    { icon: ShieldCheck, key: "badge2Title", fbEn: "Easy Returns", fbAr: "استرجاع سهل" },
                    { icon: Globe, key: "badge3Title", fbEn: "Secure Checkout", fbAr: "دفع آمن" },
                  ].map((item, i) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={i}
                        style={{
                          backgroundColor: themeTokens.canvasColor,
                          borderColor: "rgba(148,163,184,0.18)",
                          borderRadius,
                        }}
                        className="flex items-center gap-3 border p-4"
                      >
                        <Icon style={{ color: themeTokens.accentColor }} className="h-5 w-5 shrink-0" />
                        <span className="text-xs font-semibold">
                          {pickText(block.props, item.key, locale, isAr ? item.fbAr : item.fbEn)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {block.type === "faq_accordion" && (
                <div className="mx-auto max-w-3xl space-y-3">
                  <h2 className="text-lg font-bold">
                    {pickText(block.props, "title", locale, isAr ? "الأسئلة الشائعة" : "Frequently Asked Questions")}
                  </h2>
                  {[1, 2, 3].map((n, i) => {
                    const q = pickText(block.props, `q${n}`, locale);
                    const a = pickText(block.props, `a${n}`, locale);
                    if (!q) return null;
                    const open = openFaqIdx === i;
                    return (
                      <div
                        key={n}
                        style={{
                          backgroundColor: themeTokens.surfaceColor,
                          borderColor: "rgba(148,163,184,0.2)",
                          borderRadius,
                        }}
                        className="border"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenFaqIdx(open ? -1 : i);
                          }}
                          className="flex w-full items-center justify-between px-4 py-3 text-start text-xs font-semibold"
                        >
                          <span>{q}</span>
                          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
                        </button>
                        {open && <div className="border-t border-white/10 px-4 py-3 text-xs opacity-80">{a}</div>}
                      </div>
                    );
                  })}
                </div>
              )}

              {block.type === "video_embed" && (
                <div className="mx-auto max-w-3xl space-y-3">
                  <h3 className="text-lg font-bold">
                    {pickText(block.props, "title", locale, isAr ? "فيديو تعريفي" : "Brand Film")}
                  </h3>
                  <div
                    style={{ backgroundColor: themeTokens.surfaceColor, borderRadius }}
                    className="flex aspect-video flex-col items-center justify-center gap-2 border border-white/15 p-4 text-center"
                  >
                    <PlayCircle style={{ color: themeTokens.accentColor }} className="h-10 w-10" />
                    <span className="text-xs opacity-70" dir="ltr">
                      {String(block.props.videoUrl || "https://youtube.com/watch?v=...")}
                    </span>
                  </div>
                </div>
              )}

              {block.type === "social_links" && (
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                  {["instagram", "facebook", "tiktok", "whatsapp"].map((net) => {
                    const val = String(block.props[net] || "");
                    if (!val) return null;
                    return (
                      <span
                        key={net}
                        style={{
                          backgroundColor: themeTokens.surfaceColor,
                          borderColor: "rgba(148,163,184,0.22)",
                          borderRadius,
                        }}
                        className="border px-3.5 py-1.5 font-semibold capitalize"
                      >
                        {net}
                      </span>
                    );
                  })}
                </div>
              )}

              {block.type === "testimonials_grid" && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold">
                    {pickText(block.props, "title", locale, isAr ? "آراء عملائنا" : "Customer Reviews")}
                  </h2>
                  <div className="grid gap-4 md:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        style={{
                          backgroundColor: themeTokens.surfaceColor,
                          borderColor: "rgba(148,163,184,0.2)",
                          borderRadius,
                        }}
                        className="space-y-2 border p-4"
                      >
                        <div className="flex gap-0.5 text-amber-400">
                          {Array.from({ length: 5 }).map((_, s) => (
                            <Star key={s} className="h-3.5 w-3.5 fill-current" />
                          ))}
                        </div>
                        <p className="text-xs opacity-80">
                          {pickText(
                            block.props,
                            `quote${i}`,
                            locale,
                            isAr ? "تجربة شراء ممتازة وتوصيل سريع وجودة رائعة." : "Fast delivery, authentic quality, and effortless checkout.",
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {block.type === "custom_collection_view" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold">
                      {pickText(
                        block.props,
                        "title",
                        locale,
                        boundSchema
                          ? isAr
                            ? boundSchema.nameAr
                            : boundSchema.nameEn
                          : isAr
                            ? "مجموعة بيانات مخصصة"
                            : "Custom Data Collection",
                      )}
                    </h2>
                    <span
                      style={{ color: themeTokens.accentColor }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-current/25 px-2.5 py-0.5 text-[11px] font-medium"
                    >
                      <Database className="h-3 w-3" />
                      {boundSchema
                        ? `${boundSchema.slug} (${boundRecords.length})`
                        : isAr
                          ? "اربط نموذج بيانات من الخصائص"
                          : "Bind a schema in Inspector"}
                    </span>
                  </div>

                  {!boundSchema ? (
                    <div className="rounded-lg border border-dashed border-current/20 p-6 text-center text-xs opacity-65">
                      {isAr
                        ? "اختر نموذج بيانات مخصص من لوحة الخصائص لعرض سجلاته هنا مباشرة."
                        : "Select a custom schema in the Inspector Data Binding panel to render live records here."}
                    </div>
                  ) : boundRecords.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-current/20 p-6 text-center text-xs opacity-65">
                      {isAr
                        ? `لا توجد سجلات نشطة في نموذج "${boundSchema.nameAr}" بعد.`
                        : `No active records in "${boundSchema.nameEn}" yet. Add records in Data Management.`}
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-3">
                      {boundRecords.map((rec) => (
                        <div
                          key={rec.id}
                          style={{
                            backgroundColor: themeTokens.surfaceColor,
                            borderColor: "rgba(148,163,184,0.2)",
                            borderRadius,
                          }}
                          className="space-y-1.5 border p-4"
                        >
                          {boundSchema.fields.slice(0, 4).map((f, fIdx) => {
                            const val = rec.data[f.key];
                            if (val === undefined || val === null || val === "") return null;
                            if (f.type === "image_url" && typeof val === "string") {
                              return (
                                <img
                                  key={f.key}
                                  src={val}
                                  alt={f.labelEn}
                                  style={{ borderRadius }}
                                  className="mb-2 aspect-video w-full object-cover"
                                />
                              );
                            }
                            return (
                              <div key={f.key} className={fIdx === 0 ? "text-xs font-bold" : "text-[11px] opacity-75"}>
                                {fIdx > 0 && (
                                  <span className="opacity-60">{isAr ? f.labelAr : f.labelEn}: </span>
                                )}
                                <span>{Array.isArray(val) ? val.join(", ") : String(val)}</span>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {block.type === "newsletter_capture" && (
                <div
                  style={{
                    backgroundColor: themeTokens.canvasColor,
                    borderColor: "rgba(148,163,184,0.2)",
                    borderRadius,
                  }}
                  className="mx-auto max-w-xl space-y-3 border p-6 text-center"
                >
                  <h3 className="text-lg font-bold">
                    {pickText(block.props, "title", locale, isAr ? "اشترك في النشرة البريدية" : "Join Our Newsletter")}
                  </h3>
                  <p className="text-xs opacity-75">{pickText(block.props, "subtitle", locale)}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div
                      style={{ borderRadius, borderColor: "rgba(148,163,184,0.25)" }}
                      className="flex-1 border px-3 py-2 text-start text-xs opacity-60"
                    >
                      email@domain.com
                    </div>
                    <span
                      style={{ backgroundColor: themeTokens.primaryColor, borderRadius }}
                      className="px-4 py-2 text-xs font-semibold text-white"
                    >
                      {pickText(block.props, "button", locale, isAr ? "اشترك" : "Subscribe")}
                    </span>
                  </div>
                </div>
              )}

              {block.type === "rich_text" && (
                <div className="mx-auto max-w-3xl space-y-2">
                  <h3 className="text-lg font-bold">
                    {pickText(block.props, "title", locale, isAr ? "نص تحريري" : "Editorial Section")}
                  </h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed opacity-80">
                    {pickText(block.props, "body", locale)}
                  </p>
                </div>
              )}

              {block.type === "spacer_divider" && (
                <div className="py-2">
                  <hr style={{ borderColor: "rgba(148,163,184,0.22)" }} />
                </div>
              )}

              {block.type === "third_party_extension" && (
                <div
                  style={{
                    backgroundColor: themeTokens.surfaceColor,
                    borderColor: "rgba(148,163,184,0.25)",
                    borderRadius,
                  }}
                  className="border p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      {typeof block.props.badgeText === "string" && block.props.badgeText && (
                        <span
                          style={{ backgroundColor: themeTokens.primaryColor }}
                          className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold text-white"
                        >
                          {block.props.badgeText}
                        </span>
                      )}
                      <h3 className="text-lg font-bold">
                        {pickText(block.props, "title", locale, block.label || (isAr ? "مكون خارجي" : "Marketplace Extension"))}
                      </h3>
                    </div>
                    {typeof block.props.developerName === "string" && (
                      <span className="text-[10px] opacity-60">
                        {isAr ? "مطور:" : "By"} {block.props.developerName}
                      </span>
                    )}
                  </div>
                  {boundProducts.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                      {boundProducts.slice(0, 4).map((p) => (
                        <div
                          key={p.id}
                          style={{ backgroundColor: themeTokens.canvasColor, borderRadius }}
                          className="border border-white/10 p-3 space-y-1"
                        >
                          <div className="text-xs font-semibold truncate">{p.name}</div>
                          <div className="text-xs font-mono opacity-80">{p.price} EGP</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
