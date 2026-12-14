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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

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
      <div className="min-h-screen bg-[var(--color-canvas)]">
        <MarketplaceHeader />
        <div className="mx-auto max-w-[1280px] p-6">
          <div className="h-64 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]" />
        </div>
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)]">
        <MarketplaceHeader />
        <div className="mx-auto max-w-3xl p-12 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-heading text-lg font-semibold tracking-[-0.01em]">
            {tr("Supplier not found", "المورد غير موجود")}
          </h1>
          <Link href="/marketplace/suppliers" className={`btn btn-secondary mt-4 inline-flex ${focusRing}`}>
            {tr("Back to suppliers", "العودة للموردين")}
          </Link>
        </div>
      </div>
    );
  }

  const metrics = [
    {
      label: tr("Completed Orders", "طلبات مكتملة"),
      value: String(supplier.trustMetrics?.completedOrders ?? 0),
    },
    {
      label: tr("Fulfillment Rate", "معدل الالتزام"),
      value:
        supplier.trustMetrics?.fulfillmentRate !== null && supplier.trustMetrics?.fulfillmentRate !== undefined
          ? `${supplier.trustMetrics.fulfillmentRate}%`
          : "—",
    },
    {
      label: tr(`Verified Reviews (${supplier.trustMetrics?.reviewCount ?? 0})`, `تقييمات موثقة (${supplier.trustMetrics?.reviewCount ?? 0})`),
      value: supplier.trustMetrics?.ratingAverage ? `${supplier.trustMetrics.ratingAverage} / 5` : "—",
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />
      <main className="mx-auto max-w-[1280px] space-y-8 px-4 pb-16 pt-8 sm:px-6">
        {/* Supplier Header Card */}
        <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-primary-light)_30%,transparent)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]">
                <Building2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-heading text-[22px] font-bold leading-tight tracking-[-0.03em] sm:text-[26px]">
                    {isAr ? supplier.nameAr : supplier.name}
                  </h1>
                  {supplier.verified && (
                    <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-status-green)]">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      {tr("Verified Supplier", "مورد موثق")}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {supplier.city || supplier.governorate || tr("Egypt", "مصر")}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em]">{supplier.businessType}</span>
                  <span>
                    {tr("Min order", "أقل قيمة للطلب")}{" "}
                    <span className="numeric text-[var(--color-text-secondary)]">
                      {formatEgp(supplier.minOrderValue || 0, locale)}
                    </span>
                  </span>
                </div>
                <p className="mt-3 max-w-[70ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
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
                  aria-pressed={saved}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius-buttons)] border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                    saved
                      ? "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
                  } ${focusRing}`}
                >
                  <Heart className={`h-4 w-4 ${saved ? "fill-[var(--color-status-red)]" : ""}`} aria-hidden="true" />
                  {saved ? tr("Saved", "محفوظ") : tr("Save Supplier", "حفظ المورد")}
                </button>
              )}
              <Link
                href={`/marketplace/rfq?supplierId=${encodeURIComponent(supplier.id)}`}
                className={`btn btn-primary ${focusRing}`}
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                {tr("Request Quotation", "اطلب عرض سعر")}
              </Link>
            </div>
          </div>

          {/* Trust Metrics */}
          <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-4">
            {metrics.map((m) => (
              <div key={m.label} className="bg-[var(--color-surface)] p-3.5">
                <div className="numeric text-lg font-semibold">{m.value}</div>
                <div className="mt-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.07em] text-[var(--color-text-muted)]">
                  {m.label}
                </div>
              </div>
            ))}
            <div className="bg-[var(--color-surface)] p-3.5">
              <div className="text-sm font-semibold leading-tight">
                {supplier.paymentTerms || tr("Standard B2B Terms", "شروط جملة قياسية")}
              </div>
              <div className="mt-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.07em] text-[var(--color-text-muted)]">
                {tr("Payment Terms", "شروط الدفع")}
              </div>
            </div>
          </div>
        </section>

        {/* Catalog */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">
              {tr("Wholesale Catalog", "كتالوج الجملة")}
            </h2>
            <span className="numeric text-xs text-[var(--color-text-muted)]">{products.length}</span>
          </div>
          {products.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-text-muted)]">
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
        <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
          <h2 className="mb-4 font-heading text-base font-semibold tracking-[-0.01em]">
            {tr("Verified Transaction Reviews", "تقييمات المعاملات الموثقة")}
          </h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">{tr("No verified reviews yet.", "لا توجد تقييمات موثقة بعد.")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">{r.buyerStoreName}</span>
                    <span className="inline-flex items-center gap-1 numeric font-semibold text-[var(--color-status-amber)]">
                      <Star className="h-3.5 w-3.5 fill-[var(--color-status-amber)]" aria-hidden="true" />
                      {r.overallRating}/5
                    </span>
                  </div>
                  <p className="mt-2 leading-relaxed text-[var(--color-text-secondary)]">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
