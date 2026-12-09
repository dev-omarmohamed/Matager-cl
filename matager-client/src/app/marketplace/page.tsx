"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardList,
  Layers,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { MarketplaceProductCard } from "@/components/marketplace/MarketplaceProductCard";
import { useLanguage } from "@/i18n/LanguageContext";
import { formatEgp, marketplaceApi, MarketplaceHomeData } from "@/lib/marketplace-api";

export default function MarketplaceHomePage() {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const [data, setData] = useState<MarketplaceHomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .getHome()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load marketplace");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hero = data?.banners?.[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-6 text-white shadow-xl sm:p-10">
          <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/30">
                <ShieldCheck className="h-3.5 w-3.5" />
                {hero ? (isAr ? hero.badgeAr || hero.badge : hero.badge) : tr("Matager B2B Procurement", "سوق الجملة من متاجر")}
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                {hero
                  ? isAr
                    ? hero.titleAr
                    : hero.title
                  : tr(
                      "Source Direct from Verified Egyptian Wholesalers & Factories",
                      "اطلب بضاعتك مباشرة من تجار الجملة والمصانع المعتمدين في مصر",
                    )}
              </h1>
              <p className="max-w-2xl text-sm text-slate-300 sm:text-base">
                {hero
                  ? isAr
                    ? hero.subtitleAr
                    : hero.subtitle
                  : tr(
                      "Compare tiered carton pricing, submit RFQs to multiple suppliers, pay securely, and receive stock directly into your Matager inventory.",
                      "قارن أسعار الجملة المتدرجة، اطلب عروض أسعار من عدة موردين، ادفع بأمان، واستلم البضاعة مباشرة في مخزون متجرك.",
                    )}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/marketplace/products"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-blue-500"
                >
                  <Package className="h-4 w-4" />
                  {tr("Browse Wholesale Catalog", "تصفح كتالوج الجملة")}
                </Link>
                <Link
                  href="/marketplace/rfq"
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/20"
                >
                  <ClipboardList className="h-4 w-4" />
                  {tr("Request Custom Quote (RFQ)", "اطلب عرض سعر خاص (RFQ)")}
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-4">
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <div className="text-2xl font-extrabold">{data?.stats.totalSuppliers ?? "—"}</div>
                <div className="mt-0.5 text-xs text-slate-300">{tr("Active Suppliers", "مورد نشط")}</div>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <div className="text-2xl font-extrabold text-emerald-300">{data?.stats.verifiedSuppliers ?? "—"}</div>
                <div className="mt-0.5 text-xs text-slate-300">{tr("Verified Businesses", "مورد موثق")}</div>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <div className="text-2xl font-extrabold">{data?.stats.totalProducts ?? "—"}</div>
                <div className="mt-0.5 text-xs text-slate-300">{tr("Wholesale SKUs", "منتج جملة")}</div>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <div className="text-2xl font-extrabold text-amber-300">{data?.stats.activeOffers ?? "—"}</div>
                <div className="mt-0.5 text-xs text-slate-300">{tr("Bulk Offers", "عرض جملة نشط")}</div>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{tr("Wholesale Categories", "أقسام سوق الجملة")}</h2>
            <Link href="/marketplace/products" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
              {tr("View all", "عرض الكل")} <ArrowIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(data?.categories || []).map((cat) => (
              <Link
                key={cat.id}
                href={`/marketplace/products?category=${encodeURIComponent(cat.id)}`}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-400 hover:shadow dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <i className={`bi ${cat.icon || "bi-box-seam"} text-lg`} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{isAr ? cat.nameAr : cat.name}</div>
                  {cat.subCategories && cat.subCategories.length > 0 && (
                    <div className="truncate text-[11px] text-slate-500">
                      {cat.subCategories.length} {tr("subcategories", "أقسام فرعية")}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Featured Suppliers */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{tr("Featured & Verified Suppliers", "الموردين المميزين والموثقين")}</h2>
            <Link href="/marketplace/suppliers" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
              {tr("All suppliers", "جميع الموردين")} <ArrowIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
              ))}
            </div>
          ) : (data?.featuredSuppliers || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              {tr("No suppliers published yet. Register as a supplier to showcase your wholesale catalog.", "لا يوجد موردون منشورون حالياً. سجل كمورد لعرض كتالوج الجملة الخاص بك.")}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(data?.featuredSuppliers || []).map((sup) => (
                <Link
                  key={sup.id}
                  href={`/marketplace/suppliers/${sup.id}`}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <Building2 className="h-5 w-5" />
                      </div>
                      {sup.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <BadgeCheck className="h-3 w-3" />
                          {tr("Verified", "موثق")}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 text-sm font-bold">{isAr ? sup.nameAr : sup.name}</h3>
                    <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{sup.city || sup.governorate || tr("Egypt", "مصر")}</span>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800">
                    <span>{sup.productCount ?? 0} {tr("SKUs", "منتج")}</span>
                    {sup.minOrderValue ? (
                      <span>{tr("Min:", "الحد:")} {formatEgp(sup.minOrderValue, locale)}</span>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Popular Wholesale Offers */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{tr("Popular Wholesale Products & Tiered Offers", "أبرز منتجات وعروض الجملة")}</h2>
            <Link href="/marketplace/products?hasTiers=true" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
              {tr("Explore tiered pricing", "استكشف الشرائح السعرية")} <ArrowIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
              ))}
            </div>
          ) : (data?.popularOffers || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              {tr("No wholesale offers published yet.", "لا توجد عروض جملة منشورة حالياً.")}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(data?.popularOffers || []).map((product) => (
                <MarketplaceProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>

        {/* Platform Trust & Procurement Benefits */}
        <section className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ShieldCheck,
              title: tr("Verified Egyptian Suppliers", "موردون ومصانع موثقون"),
              desc: tr("Review commercial registration, delivery coverage, and real fulfillment history.", "تأكد من السجل التجاري ونطاق التوصيل وتقييمات الطلبات الموثقة."),
            },
            {
              icon: Layers,
              title: tr("Transparent Carton & Tier Pricing", "أسعار جملة وشرائح واضحة"),
              desc: tr("Clear MOQs, packaging conversions, and automatic volume discounts.", "الحد الأدنى للطلب وتحويلات الكرتونة وخصومات الكميات بشكل شفاف."),
            },
            {
              icon: ClipboardList,
              title: tr("Structured RFQs & Negotiation", "طلبات أسعار ومفاوضات موثقة"),
              desc: tr("Compare supplier quotations side-by-side and convert accepted offers into orders.", "قارن عروض الأسعار جنباً إلى جنب وحول العرض المقبول لطلب فوري."),
            },
            {
              icon: Truck,
              title: tr("Direct Matager Inventory Sync", "ربط مباشر بمخزون متاجر"),
              desc: tr("Receive delivered wholesale orders directly into your store catalog and POS stock.", "استلم طلبات الجملة مباشرة في كتالوج متجرك ومخزون نقطة البيع."),
            },
          ].map((b, idx) => {
            const Icon = b.icon;
            return (
              <div key={idx} className="space-y-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold">{b.title}</h3>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{b.desc}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
