"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Filter, Scale, Search, X } from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { MarketplaceProductCard } from "@/components/marketplace/MarketplaceProductCard";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  EgyptGovernorate,
  formatEgp,
  marketplaceApi,
  MarketplaceCategory,
  MarketplaceProduct,
} from "@/lib/marketplace-api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const selectCls =
  "rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]";

function MarketplaceProductsContent() {
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [governorate, setGovernorate] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(true);
  const [hasTiers, setHasTiers] = useState(searchParams.get("hasTiers") === "true");
  const [hasActiveOffer, setHasActiveOffer] = useState(false);
  const [maxMoq, setMaxMoq] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("relevance");
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [governorates, setGovernorates] = useState<EgyptGovernorate[]>([]);
  const [items, setItems] = useState<MarketplaceProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [compareList, setCompareList] = useState<MarketplaceProduct[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  useEffect(() => {
    marketplaceApi
      .getPublicConfig()
      .then((cfg) => {
        setCategories(cfg.categories || []);
        setGovernorates(cfg.governorates || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    marketplaceApi
      .searchProducts({
        q: q.trim() || undefined,
        category: category || undefined,
        governorate: governorate || undefined,
        verifiedOnly: verifiedOnly || undefined,
        inStockOnly: inStockOnly || undefined,
        hasTiers: hasTiers || undefined,
        hasActiveOffer: hasActiveOffer || undefined,
        maxMoq: maxMoq ? Number(maxMoq) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        sort,
        page,
        limit: 24,
      })
      .then((res) => {
        if (!active) return;
        setItems(res.items || []);
        setTotal(res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, category, governorate, verifiedOnly, inStockOnly, hasTiers, hasActiveOffer, maxMoq, maxPrice, sort, page]);

  const toggleCompare = (product: MarketplaceProduct) => {
    setCompareList((prev) => {
      if (prev.some((p) => p.id === product.id)) {
        return prev.filter((p) => p.id !== product.id);
      }
      if (prev.length >= 4) return prev;
      return [...prev, product];
    });
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />

      <main className="mx-auto max-w-[1360px] px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-7 border-b border-[var(--color-border)] pb-6">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
            <span className="eyebrow !text-[var(--color-text-muted)]">
              {tr("Wholesale / Catalog", "الجملة / الكتالوج")}
            </span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-heading text-[24px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[32px]">
                {tr("Wholesale Catalog", "كتالوج الجملة")}
              </h1>
              <p className="mt-2 max-w-[62ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                {tr(
                  "Tiered pricing, live stock, and verified suppliers across Egypt.",
                  "أسعار شرائح، مخزون مباشر، وموردون موثّقون في جميع أنحاء مصر.",
                )}
              </p>
            </div>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
              <span className="numeric text-[var(--color-text-primary)]">{total}</span>{" "}
              {tr("products", "منتج")}
            </span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Filters Sidebar */}
          <aside className="h-fit rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 lg:sticky lg:top-24 lg:col-span-3">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-3">
              <h2 className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("Filters", "تصفية النتائج")}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setCategory("");
                  setGovernorate("");
                  setVerifiedOnly(false);
                  setInStockOnly(false);
                  setHasTiers(false);
                  setHasActiveOffer(false);
                  setMaxMoq("");
                  setMaxPrice("");
                  setPage(1);
                }}
                className={`rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary-light)] transition-colors hover:bg-[var(--color-surface-hover)] ${focusRing}`}
              >
                {tr("Reset", "إعادة ضبط")}
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label htmlFor="mp-q" className="field-label">{tr("Search", "بحث")}</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" aria-hidden="true" />
                  <input
                    id="mp-q"
                    type="text"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder={tr("Product, SKU, brand...", "المنتج، الكود، العلامة...")}
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] py-2 ps-8 pe-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mp-category" className="field-label">{tr("Category", "القسم")}</label>
                <select
                  id="mp-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="field"
                >
                  <option value="">{tr("All Categories", "جميع الأقسام")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.nameAr : c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mp-gov" className="field-label">{tr("Delivery Governorate", "محافظة التوصيل")}</label>
                <select
                  id="mp-gov"
                  value={governorate}
                  onChange={(e) => {
                    setGovernorate(e.target.value);
                    setPage(1);
                  }}
                  className="field"
                >
                  <option value="">{tr("All Egypt", "كل المحافظات")}</option>
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {isAr ? g.nameAr : g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="mp-price" className="field-label">{tr("Max Price (EGP)", "أقصى سعر")}</label>
                  <input
                    id="mp-price"
                    type="number"
                    min={0}
                    value={maxPrice}
                    onChange={(e) => {
                      setMaxPrice(e.target.value);
                      setPage(1);
                    }}
                    className="field numeric"
                  />
                </div>
                <div>
                  <label htmlFor="mp-moq" className="field-label">{tr("Max MOQ", "أقصى حد أدنى")}</label>
                  <input
                    id="mp-moq"
                    type="number"
                    min={1}
                    value={maxMoq}
                    onChange={(e) => {
                      setMaxMoq(e.target.value);
                      setPage(1);
                    }}
                    className="field numeric"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-3.5">
                {[
                  { checked: verifiedOnly, set: setVerifiedOnly, label: tr("Verified suppliers only", "الموردين الموثقين فقط") },
                  { checked: inStockOnly, set: setInStockOnly, label: tr("In stock only", "المتوفر في المخزون فقط") },
                  { checked: hasTiers, set: setHasTiers, label: tr("Has volume pricing tiers", "يحتوي على شرائح خصم كميات") },
                  { checked: hasActiveOffer, set: setHasActiveOffer, label: tr("Active promotional offers", "عروض ترويجية نشطة") },
                ].map((opt, i) => (
                  <label key={i} className="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => {
                        opt.set(e.target.checked);
                        setPage(1);
                      }}
                      className="h-3.5 w-3.5 rounded-[3px] border-[var(--color-border)] accent-[var(--color-primary)]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          {/* Product Grid */}
          <section className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5">
              <div className="text-xs text-[var(--color-text-muted)]">
                {tr("Showing", "عرض")}{" "}
                <span className="numeric font-semibold text-[var(--color-text-primary)]">{items.length}</span>{" "}
                {tr("of", "من")}{" "}
                <span className="numeric font-semibold text-[var(--color-text-primary)]">{total}</span>{" "}
                {tr("wholesale products", "منتج جملة")}
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="mp-sort" className="text-[11px] text-[var(--color-text-muted)]">
                  {tr("Sort by:", "ترتيب حسب:")}
                </label>
                <select id="mp-sort" value={sort} onChange={(e) => setSort(e.target.value)} className={selectCls}>
                  <option value="relevance">{tr("Relevance", "الأكثر صلة")}</option>
                  <option value="price_asc">{tr("Price: Low to High", "السعر: من الأقل للأعلى")}</option>
                  <option value="price_desc">{tr("Price: High to Low", "السعر: من الأعلى للأقل")}</option>
                  <option value="moq_asc">{tr("Lowest MOQ", "أقل حد أدنى للطلب")}</option>
                  <option value="newest">{tr("Newest Arrivals", "الأحدث")}</option>
                  <option value="popular">{tr("Most Ordered", "الأكثر طلباً")}</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-72 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
                <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
                  <Search className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">
                  {tr("No wholesale products matched your filters", "لم يتم العثور على منتجات مطابقة لخيارات البحث")}
                </p>
                <p className="mx-auto mt-1 max-w-[52ch] text-xs text-[var(--color-text-secondary)]">
                  {tr("Try broadening your search or submit a custom RFQ so suppliers can quote you directly.", "جرب توسيع البحث أو أنشئ طلب عرض سعر خاص ليتواصل معك الموردون.")}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((product) => (
                  <MarketplaceProductCard
                    key={product.id}
                    product={product}
                    onCompareToggle={toggleCompare}
                    isCompared={compareList.some((p) => p.id === product.id)}
                  />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <nav
                className="flex items-center justify-center gap-2 border-t border-[var(--color-border-subtle)] pt-5"
                aria-label={tr("Pagination", "ترقيم الصفحات")}
              >
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}
                >
                  {tr("Previous", "السابق")}
                </button>
                <span className="numeric px-2 text-xs text-[var(--color-text-muted)]">
                  <span className="font-semibold text-[var(--color-text-primary)]">{page}</span> / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] disabled:pointer-events-none disabled:opacity-40 ${focusRing}`}
                >
                  {tr("Next", "التالي")}
                </button>
              </nav>
            )}
          </section>
        </div>
      </main>

      {/* Floating Comparison Bar */}
      {compareList.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[color-mix(in_srgb,var(--color-primary-light)_35%,transparent)] bg-[var(--color-surface-elevated)] px-4 py-3 text-[var(--color-text-primary)] shadow-[var(--shadow-pop)] backdrop-blur-xl">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Scale className="h-4 w-4 text-[var(--color-primary-light)]" aria-hidden="true" />
            <span>
              {tr(
                `${compareList.length} products selected for comparison`,
                `تم تحديد ${compareList.length} منتجات للمقارنة`,
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className={`btn btn-primary text-xs ${focusRing}`}
            >
              {tr("Compare Now", "قارن الآن")}
            </button>
            <button
              type="button"
              onClick={() => setCompareList([])}
              aria-label={tr("Clear comparison", "مسح المقارنة")}
              className={`rounded-[var(--radius-sm)] border border-[var(--color-border)] p-1.5 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Comparison Modal */}
      {compareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("Wholesale Product Comparison", "مقارنة منتجات الجملة")}
            className="max-h-[85vh] w-full max-w-5xl overflow-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-pop)]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-3">
              <h3 className="font-heading text-base font-semibold tracking-[-0.01em]">
                {tr("Wholesale Product Comparison", "مقارنة منتجات الجملة")}
              </h3>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                aria-label={tr("Close", "إغلاق")}
                className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="data-table min-w-full">
                <thead>
                  <tr>
                    <th>{tr("Attribute", "المعيار")}</th>
                    {compareList.map((p) => (
                      <th key={p.id} className="cell-strong">
                        {isAr ? p.nameAr : p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="cell-strong">{tr("Supplier", "المورد")}</td>
                    {compareList.map((p) => (
                      <td key={p.id}>{isAr ? p.supplier?.nameAr : p.supplier?.name}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="cell-strong">{tr("Base Wholesale Price", "السعر الأساسي")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="cell-num cell-strong text-[var(--color-primary-light)]">
                        {formatEgp(p.basePrice, locale)} / {p.unit}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="cell-strong">{tr("MOQ", "الحد الأدنى")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="cell-num">
                        {p.moq} {p.unit}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="cell-strong">{tr("Units / Pack", "الكمية بالعبوة")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="cell-num">{p.unitsPerPack || 1}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="cell-strong">{tr("Available Stock", "المخزون المتاح")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="cell-num">{p.stock}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MarketplaceProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-canvas)]" />}>
      <MarketplaceProductsContent />
    </Suspense>
  );
}
