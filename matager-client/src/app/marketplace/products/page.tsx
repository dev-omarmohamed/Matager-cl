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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Filters Sidebar */}
          <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-3 lg:h-fit">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold">
                <Filter className="h-4 w-4 text-blue-600" />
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
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                {tr("Reset", "إعادة ضبط")}
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">{tr("Search", "بحث")}</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder={tr("Product, SKU, brand...", "المنتج، الكود، العلامة...")}
                    className="w-full rounded-lg border border-slate-200 py-2 ps-8 pe-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold">{tr("Category", "القسم")}</label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-950"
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
                <label className="mb-1 block font-semibold">{tr("Delivery Governorate", "محافظة التوصيل")}</label>
                <select
                  value={governorate}
                  onChange={(e) => {
                    setGovernorate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-950"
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
                  <label className="mb-1 block font-semibold">{tr("Max Price (EGP)", "أقصى سعر")}</label>
                  <input
                    type="number"
                    min={0}
                    value={maxPrice}
                    onChange={(e) => {
                      setMaxPrice(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">{tr("Max MOQ", "أقصى حد أدنى")}</label>
                  <input
                    type="number"
                    min={1}
                    value={maxMoq}
                    onChange={(e) => {
                      setMaxMoq(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-200 p-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {[
                  { checked: verifiedOnly, set: setVerifiedOnly, label: tr("Verified suppliers only", "الموردين الموثقين فقط") },
                  { checked: inStockOnly, set: setInStockOnly, label: tr("In stock only", "المتوفر في المخزون فقط") },
                  { checked: hasTiers, set: setHasTiers, label: tr("Has volume pricing tiers", "يحتوي على شرائح خصم كميات") },
                  { checked: hasActiveOffer, set: setHasActiveOffer, label: tr("Active promotional offers", "عروض ترويجية نشطة") },
                ].map((opt, i) => (
                  <label key={i} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => {
                        opt.set(e.target.checked);
                        setPage(1);
                      }}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          {/* Product Grid */}
          <section className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr(`Showing ${items.length} of ${total} wholesale products`, `عرض ${items.length} من ${total} منتج جملة`)}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">{tr("Sort by:", "ترتيب حسب:")}</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
                >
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
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {tr("No wholesale products matched your filters.", "لم يتم العثور على منتجات مطابقة لخيارات البحث.")}
                </p>
                <p className="mt-1 text-xs text-slate-500">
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
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
                >
                  {tr("Previous", "السابق")}
                </button>
                <span className="text-xs font-medium">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
                >
                  {tr("Next", "التالي")}
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Floating Comparison Bar */}
      {compareList.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-slate-900 px-4 py-3 text-white shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Scale className="h-4 w-4 text-blue-400" />
            <span>{tr(`${compareList.length} products selected for comparison`, `تم تحديد ${compareList.length} منتجات للمقارنة`)}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold hover:bg-blue-500"
            >
              {tr("Compare Now", "قارن الآن")}
            </button>
            <button
              type="button"
              onClick={() => setCompareList([])}
              className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Comparison Modal */}
      {compareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[85vh] w-full max-w-5xl overflow-auto rounded-2xl bg-white p-6 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">{tr("Wholesale Product Comparison", "مقارنة منتجات الجملة")}</h3>
              <button type="button" onClick={() => setCompareModalOpen(false)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="p-2 text-start">{tr("Attribute", "المعيار")}</th>
                    {compareList.map((p) => (
                      <th key={p.id} className="p-2 text-start font-bold">
                        {isAr ? p.nameAr : p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="p-2 font-semibold">{tr("Supplier", "المورد")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="p-2">{isAr ? p.supplier?.nameAr : p.supplier?.name}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2 font-semibold">{tr("Base Wholesale Price", "السعر الأساسي")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="p-2 font-bold text-blue-600">{formatEgp(p.basePrice, locale)} / {p.unit}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2 font-semibold">{tr("MOQ", "الحد الأدنى")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="p-2">{p.moq} {p.unit}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2 font-semibold">{tr("Units / Pack", "الكمية بالعبوة")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="p-2">{p.unitsPerPack || 1}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2 font-semibold">{tr("Available Stock", "المخزون المتاح")}</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="p-2">{p.stock}</td>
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
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <MarketplaceProductsContent />
    </Suspense>
  );
}
