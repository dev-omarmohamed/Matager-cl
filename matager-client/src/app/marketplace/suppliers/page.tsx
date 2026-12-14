"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Building2, MapPin, Search } from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  EgyptGovernorate,
  formatEgp,
  marketplaceApi,
  SupplierSummary,
} from "@/lib/marketplace-api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const selectCls =
  "rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]";

export default function MarketplaceSuppliersPage() {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [q, setQ] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [governorates, setGovernorates] = useState<EgyptGovernorate[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    marketplaceApi.getPublicConfig().then((c) => setGovernorates(c.governorates || [])).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    marketplaceApi
      .listSuppliers({
        q: q.trim() || undefined,
        businessType: businessType || undefined,
        governorate: governorate || undefined,
        verifiedOnly: verifiedOnly || undefined,
      })
      .then((res) => {
        if (active) setSuppliers(res.items || []);
      })
      .catch(() => {
        if (active) setSuppliers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, businessType, governorate, verifiedOnly]);

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-7 border-b border-[var(--color-border)] pb-6">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
            <span className="eyebrow !text-[var(--color-text-muted)]">
              {tr("Wholesale / Suppliers", "الجملة / الموردون")}
            </span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-heading text-[24px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[32px]">
                {tr("Verified Wholesalers & Factories", "تجار الجملة والمصانع المعتمدون")}
              </h1>
              <p className="mt-2 max-w-[66ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                {tr(
                  "Discover reliable Egyptian B2B supply partners and compare commercial terms.",
                  "اكتشف شركاء التوريد الموثوقين في مصر وقارن الشروط التجارية وأقل حد للطلب.",
                )}
              </p>
            </div>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
              <span className="numeric text-[var(--color-text-primary)]">{suppliers.length}</span>{" "}
              {tr("suppliers", "مورد")}
            </span>
          </div>
        </header>

        <div className="mb-6 grid gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <label className="sr-only" htmlFor="sup-q">
              {tr("Search suppliers", "ابحث عن مورد")}
            </label>
            <input
              id="sup-q"
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr("Search suppliers...", "ابحث عن مورد...")}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] py-2 ps-9 pe-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]"
            />
          </div>
          <label className="sr-only" htmlFor="sup-type">
            {tr("Business type", "نوع النشاط")}
          </label>
          <select id="sup-type" value={businessType} onChange={(e) => setBusinessType(e.target.value)} className={selectCls}>
            <option value="">{tr("All Business Types", "كل أنواع النشاط")}</option>
            <option value="WHOLESALER">{tr("Wholesaler", "تاجر جملة")}</option>
            <option value="DISTRIBUTOR">{tr("Distributor", "موزع")}</option>
            <option value="MANUFACTURER">{tr("Manufacturer", "مصنع / شركة مصنعة")}</option>
            <option value="IMPORTER">{tr("Importer", "مستورد")}</option>
          </select>
          <label className="sr-only" htmlFor="sup-gov">
            {tr("Governorate", "المحافظة")}
          </label>
          <select id="sup-gov" value={governorate} onChange={(e) => setGovernorate(e.target.value)} className={selectCls}>
            <option value="">{tr("All Governorates", "كل المحافظات")}</option>
            {governorates.map((g) => (
              <option key={g.id} value={g.name}>
                {isAr ? g.nameAr : g.name}
              </option>
            ))}
          </select>
          <label
            className={`flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors duration-150 hover:border-[var(--color-border-hover)] ${
              verifiedOnly ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]" : ""
            }`}
          >
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded-[3px] border-[var(--color-border)] accent-[var(--color-primary)]"
            />
            {tr("Verified suppliers only", "الموردين الموثقين فقط")}
          </label>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
              />
            ))}
          </div>
        ) : suppliers.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold">{tr("No suppliers matched your criteria", "لم يتم العثور على موردين مطابقين للبحث")}</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-xs text-[var(--color-text-secondary)]">
              {tr("Try a broader search or clear the filters.", "جرّب بحثاً أوسع أو امسح عوامل التصفية.")}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((sup) => (
              <Link
                key={sup.id}
                href={`/marketplace/suppliers/${sup.id}`}
                className={`group flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 transition-[border-color,box-shadow] duration-200 hover:border-[var(--color-border-hover)] hover:shadow-[var(--shadow-xs)] ${focusRing}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)]">
                        <Building2 className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-heading text-sm font-semibold tracking-[-0.01em] transition-colors group-hover:text-[var(--color-primary-light)]">
                          {isAr ? sup.nameAr : sup.name}
                        </h3>
                        <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.07em] text-[var(--color-text-muted)]">
                          {sup.businessType || "WHOLESALER"}
                        </span>
                      </div>
                    </div>
                    {sup.verified && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-status-green)]">
                        <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                        {tr("Verified", "موثق")}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {isAr ? sup.descriptionAr || sup.description : sup.description}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3 text-[11px] text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {sup.city || sup.governorate || tr("Egypt", "مصر")}
                  </span>
                  <span>
                    <span className="numeric text-[var(--color-text-secondary)]">{sup.productCount ?? 0}</span>{" "}
                    {tr("Products", "منتج")}
                  </span>
                  <span>
                    {tr("MOV", "أقل طلب")}{" "}
                    <span className="numeric text-[var(--color-text-secondary)]">{formatEgp(sup.minOrderValue || 0, locale)}</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
