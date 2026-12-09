"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BadgeCheck, Building2, ClipboardList, Heart, MapPin, Star } from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { MarketplaceProductCard } from "@/components/marketplace/MarketplaceProductCard";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  formatEgp,
  marketplaceApi,
  MarketplaceProduct,
  SupplierSummary,
} from "@/lib/marketplace-api";

export default function SupplierProfilePage() {
  const params = useParams<{ supplierId: string }>();
  const { activeStoreId } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [supplier, setSupplier] = useState<SupplierSummary | null>(null);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [reviews, setReviews] = useState<
    Array<{ id: string; buyerStoreName: string; overallRating: number; comment: string; createdAt?: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!params?.supplierId) return;
    let active = true;
    marketplaceApi
      .getSupplierProfile(params.supplierId)
      .then((res) => {
        if (!active) return;
        setSupplier(res.supplier);
        setProducts(res.products || []);
        setReviews(res.reviews || []);
      })
      .catch(() => {
        if (active) setSupplier(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.supplierId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <MarketplaceHeader />
        <div className="mx-auto max-w-7xl p-6">
          <div className="h-64 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <MarketplaceHeader />
        <div className="mx-auto max-w-3xl p-12 text-center">
          <h1 className="text-lg font-bold">{tr("Supplier not found", "المورد غير موجود")}</h1>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Supplier Header Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 text-white shadow">
                <Building2 className="h-8 w-8" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold">{isAr ? supplier.nameAr : supplier.name}</h1>
                  {supplier.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <BadgeCheck className="h-4 w-4" />
                      {tr("Verified Supplier", "مورد موثق")}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {supplier.city || supplier.governorate || tr("Egypt", "مصر")}
                  </span>
                  <span>• {supplier.businessType}</span>
                  <span>• {tr("Min Order:", "أقل قيمة للطلب:")} {formatEgp(supplier.minOrderValue || 0, locale)}</span>
                </div>
                <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                  {isAr ? supplier.descriptionAr || supplier.description : supplier.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeStoreId && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await marketplaceApi.toggleFavorite({
                      storeId: activeStoreId,
                      targetType: "SUPPLIER",
                      targetId: supplier.id,
                    });
                    setSaved(res.saved);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold ${
                    saved ? "border-red-300 bg-red-50 text-red-600" : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${saved ? "fill-red-600" : ""}`} />
                  {saved ? tr("Saved", "محفوظ") : tr("Save Supplier", "حفظ المورد")}
                </button>
              )}
              <Link
                href={`/marketplace/rfq?supplierId=${encodeURIComponent(supplier.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <ClipboardList className="h-4 w-4" />
                {tr("Request Quotation", "اطلب عرض سعر")}
              </Link>
            </div>
          </div>

          {/* Trust Metrics */}
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-lg font-extrabold">{supplier.trustMetrics?.completedOrders ?? 0}</div>
              <div className="text-xs text-slate-500">{tr("Completed Orders", "طلبات مكتملة")}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-lg font-extrabold">
                {supplier.trustMetrics?.fulfillmentRate !== null && supplier.trustMetrics?.fulfillmentRate !== undefined
                  ? `${supplier.trustMetrics.fulfillmentRate}%`
                  : "—"}
              </div>
              <div className="text-xs text-slate-500">{tr("Fulfillment Rate", "معدل الالتزام")}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-lg font-extrabold">
                {supplier.trustMetrics?.ratingAverage ? `${supplier.trustMetrics.ratingAverage} / 5` : "—"}
              </div>
              <div className="text-xs text-slate-500">
                {tr(`Verified Reviews (${supplier.trustMetrics?.reviewCount ?? 0})`, `تقييمات موثقة (${supplier.trustMetrics?.reviewCount ?? 0})`)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-sm font-bold">{supplier.paymentTerms || tr("Standard B2B Terms", "شروط جملة قياسية")}</div>
              <div className="text-xs text-slate-500">{tr("Payment Terms", "شروط الدفع")}</div>
            </div>
          </div>
        </section>

        {/* Catalog */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold">{tr(`Wholesale Catalog (${products.length})`, `كتالوج الجملة (${products.length})`)}</h2>
          {products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              {tr("No products listed yet.", "لا توجد منتجات مدرجة حالياً.")}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((p) => (
                <MarketplaceProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>

        {/* Reviews */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-bold">{tr("Verified Transaction Reviews", "تقييمات المعاملات الموثقة")}</h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500">{tr("No verified reviews yet.", "لا توجد تقييمات موثقة بعد.")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-800/60">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{r.buyerStoreName}</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-amber-500" /> {r.overallRating}/5
                    </span>
                  </div>
                  <p className="mt-2 text-slate-600 dark:text-slate-300">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
