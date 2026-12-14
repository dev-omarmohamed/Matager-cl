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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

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

  const sectionLink = `inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-text-muted)] hover:text-[var(--color-primary-light)] transition-colors rounded-sm ${focusRing}`;

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />

      <main className="mx-auto max-w-[var(--page-shell-max-width)] space-y-12 px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-[var(--radius-lg)] border border-white/10 bg-[var(--color-carbon-card)] text-[var(--color-ghost-white)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.5]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color-mix(in_srgb,var(--color-primary-light)_40%,transparent)] to-transparent"
          />

          <div className="relative z-10 grid gap-10 p-6 sm:p-10 lg:grid-cols-12 lg:items-end">
            <div className="space-y-5 lg:col-span-8">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--color-ash-gray)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary-light)]" />
                {hero ? (isAr ? hero.badgeAr || hero.badge : hero.badge) : tr("Matager B2B Procurement", "سوق الجملة من متاجر")}
              </span>
              <h1 className="max-w-3xl font-heading text-[clamp(1.75rem,4vw,2.9rem)] font-bold leading-[1.06] tracking-[-0.035em]">
                {hero
                  ? isAr
                    ? hero.titleAr
                    : hero.title
                  : tr(
                      "Source Direct from Verified Egyptian Wholesalers & Factories",
                      "اطلب بضاعتك مباشرة من تجار الجملة والمصانع المعتمدين في مصر",
                    )}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-ash-gray)] sm:text-[15px]">
                {hero
                  ? isAr
                    ? hero.subtitleAr
                    : hero.subtitle
                  : tr(
                      "Compare tiered carton pricing, submit RFQs to multiple suppliers, pay securely, and receive stock directly into your Matager inventory.",
                      "قارن أسعار الجملة المتدرجة، اطلب عروض أسعار من عدة موردين، ادفع بأمان، واستلم البضاعة مباشرة في مخزون متجرك.",
                    )}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/marketplace/products"
                  className={`inline-flex items-center gap-2 rounded-[var(--radius-buttons)] bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[filter,background-color] duration-150 hover:brightness-110 ${focusRing}`}
                >
                  <Package className="h-4 w-4" />
                  {tr("Browse Wholesale Catalog", "تصفح كتالوج الجملة")}
                </Link>
                <Link
                  href="/marketplace/rfq"
                  className={`inline-flex items-center gap-2 rounded-[var(--radius-buttons)] border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:border-white/30 hover:bg-white/[0.09] ${focusRing}`}
                >
                  <ClipboardList className="h-4 w-4" />
                  {tr("Request Custom Quote (RFQ)", "اطلب عرض سعر خاص (RFQ)")}
                </Link>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-md)] border border-white/10 bg-white/10 lg:col-span-4">
              {[
                { value: data?.stats.totalSuppliers, label: tr("Active Suppliers", "مورد نشط"), tone: "" },
                {
                  value: data?.stats.verifiedSuppliers,
                  label: tr("Verified Businesses", "مورد موثق"),
                  tone: "text-[var(--color-status-green)]",
                },
                { value: data?.stats.totalProducts, label: tr("Wholesale SKUs", "منتج جملة"), tone: "" },
                {
                  value: data?.stats.activeOffers,
                  label: tr("Bulk Offers", "عرض جملة نشط"),
                  tone: "text-[var(--color-status-amber)]",
                },
              ].map((stat, idx) => (
                <div key={idx} className="bg-[var(--color-carbon-card)] p-4">
                  <dd className={`numeric text-2xl font-semibold tabular-nums ${stat.tone || "text-white"}`}>
                    {stat.value ?? "—"}
                  </dd>
                  <dt className="mt-1 text-[11px] leading-snug text-[var(--color-steel-gray)]">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-4 text-sm text-[var(--color-status-red)]">
            <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
            {error}
          </div>
        )}

        {/* Categories */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4 border-b border-[var(--color-border)] pb-3">
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                01 — {tr("Catalog", "الكتالوج")}
              </div>
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">
                {tr("Wholesale Categories", "أقسام سوق الجملة")}
              </h2>
            </div>
            <Link href="/marketplace/products" className={`shrink-0 ${sectionLink}`}>
              {tr("View all", "عرض الكل")} <ArrowIcon className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-3 lg:grid-cols-4">
            {(data?.categories || []).map((cat) => (
              <Link
                key={cat.id}
                href={`/marketplace/products?category=${encodeURIComponent(cat.id)}`}
                className={`group flex items-center gap-3 bg-[var(--color-surface)] p-4 transition-colors duration-150 hover:bg-[var(--color-surface-hover)] ${focusRing}`}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)] transition-colors group-hover:border-[var(--color-border-hover)]">
                  <i className={`bi ${cat.icon || "bi-box-seam"} text-base`} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[var(--color-text-primary)]">
                    {isAr ? cat.nameAr : cat.name}
                  </div>
                  {cat.subCategories && cat.subCategories.length > 0 && (
                    <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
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
          <div className="flex items-end justify-between gap-4 border-b border-[var(--color-border)] pb-3">
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                02 — {tr("Supply base", "قاعدة الموردين")}
              </div>
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">
                {tr("Featured & Verified Suppliers", "الموردين المميزين والموثقين")}
              </h2>
            </div>
            <Link href="/marketplace/suppliers" className={`shrink-0 ${sectionLink}`}>
              {tr("All suppliers", "جميع الموردين")} <ArrowIcon className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]" />
              ))}
            </div>
          ) : (data?.featuredSuppliers || []).length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-text-muted)]">
              {tr("No suppliers published yet. Register as a supplier to showcase your wholesale catalog.", "لا يوجد موردون منشورون حالياً. سجل كمورد لعرض كتالوج الجملة الخاص بك.")}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(data?.featuredSuppliers || []).map((sup) => (
                <Link
                  key={sup.id}
                  href={`/marketplace/suppliers/${sup.id}`}
                  className={`group flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-[var(--color-border-hover)] hover:shadow-[var(--shadow-card-hover)] ${focusRing}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]">
                        <Building2 className="h-5 w-5" />
                      </div>
                      {sup.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--color-status-green)]">
                          <BadgeCheck className="h-3 w-3" />
                          {tr("Verified", "موثق")}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
                      {isAr ? sup.nameAr : sup.name}
                    </h3>
                    <div className="mt-1 flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{sup.city || sup.governorate || tr("Egypt", "مصر")}</span>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-2.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--color-text-muted)]">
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
          <div className="flex items-end justify-between gap-4 border-b border-[var(--color-border)] pb-3">
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                03 — {tr("Tiered pricing", "شرائح الأسعار")}
              </div>
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">
                {tr("Popular Wholesale Products & Tiered Offers", "أبرز منتجات وعروض الجملة")}
              </h2>
            </div>
            <Link href="/marketplace/products?hasTiers=true" className={`shrink-0 ${sectionLink}`}>
              {tr("Explore tiered pricing", "استكشف الشرائح السعرية")} <ArrowIcon className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-72 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]" />
              ))}
            </div>
          ) : (data?.popularOffers || []).length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-text-muted)]">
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
        <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
            <h2 className="font-heading text-base font-semibold tracking-[-0.02em]">
              {tr("Why procurement runs on Matager", "لماذا يعتمد الشراء على متاجر")}
            </h2>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] sm:inline">
              {tr("Built for Egyptian trade", "مصمم للتجارة المصرية")}
            </span>
          </div>
          <div className="grid divide-y divide-[var(--color-border)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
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
                <div
                  key={idx}
                  className="space-y-2.5 border-[var(--color-border)] p-6 sm:border-e sm:last:border-e-0"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)]">
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <span className="font-mono text-[10px] text-[var(--color-text-dim)]">0{idx + 1}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">{b.title}</h3>
                  <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">{b.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
