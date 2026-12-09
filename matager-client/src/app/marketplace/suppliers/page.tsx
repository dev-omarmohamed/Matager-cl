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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-extrabold">{tr("Verified Wholesalers, Distributors & Factories", "دليل تجار الجملة والموزعين والمصانع")}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {tr("Discover reliable Egyptian B2B supply partners and compare commercial terms.", "اكتشف شركاء التوريد الموثوقين في مصر وقارن الشروط التجارية وأقل حد للطلب.")}
          </p>
        </div>

        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr("Search suppliers...", "ابحث عن مورد...")}
              className="w-full rounded-xl border border-slate-200 py-2 ps-9 pe-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <select
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">{tr("All Business Types", "كل أنواع النشاط")}</option>
            <option value="WHOLESALER">{tr("Wholesaler", "تاجر جملة")}</option>
            <option value="DISTRIBUTOR">{tr("Distributor", "موزع")}</option>
            <option value="MANUFACTURER">{tr("Manufacturer", "مصنع / شركة مصنعة")}</option>
            <option value="IMPORTER">{tr("Importer", "مستورد")}</option>
          </select>
          <select
            value={governorate}
            onChange={(e) => setGovernorate(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">{tr("All Governorates", "كل المحافظات")}</option>
            {governorates.map((g) => (
              <option key={g.id} value={g.name}>
                {isAr ? g.nameAr : g.name}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            {tr("Verified suppliers only", "الموردين الموثقين فقط")}
          </label>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : suppliers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {tr("No suppliers matched your criteria.", "لم يتم العثور على موردين مطابقين للبحث.")}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((sup) => (
              <Link
                key={sup.id}
                href={`/marketplace/suppliers/${sup.id}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold">{isAr ? sup.nameAr : sup.name}</h3>
                        <span className="text-[11px] font-medium text-slate-500">{sup.businessType || "WHOLESALER"}</span>
                      </div>
                    </div>
                    {sup.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <BadgeCheck className="h-3 w-3" /> {tr("Verified", "موثق")}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                    {isAr ? sup.descriptionAr || sup.description : sup.description}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {sup.city || sup.governorate || tr("Egypt", "مصر")}
                  </span>
                  <span>{sup.productCount ?? 0} {tr("Products", "منتج")}</span>
                  <span>{tr("MOV:", "أقل طلب:")} {formatEgp(sup.minOrderValue || 0, locale)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
