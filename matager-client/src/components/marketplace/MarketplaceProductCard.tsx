"use client";

import React from "react";
import Link from "next/link";
import { BadgeCheck, Layers, Package, Scale, Sparkles } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { formatEgp, MarketplaceProduct } from "@/lib/marketplace-api";

interface Props {
  product: MarketplaceProduct;
  onCompareToggle?: (product: MarketplaceProduct) => void;
  isCompared?: boolean;
}

export function MarketplaceProductCard({ product, onCompareToggle, isCompared }: Props) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const lowestTierPrice =
    Array.isArray(product.tiers) && product.tiers.length > 0
      ? Math.min(product.basePrice, ...product.tiers.map((t) => t.price))
      : product.basePrice;

  const displayPrice =
    product.activeOffer?.promoPrice && product.activeOffer.promoPrice < lowestTierPrice
      ? product.activeOffer.promoPrice
      : lowestTierPrice;

  return (
    <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      <div>
        <Link href={`/marketplace/products/${product.id}`} className="relative block aspect-[4/3] bg-slate-100 dark:bg-slate-800">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={isAr ? product.nameAr : product.name}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <Package className="h-10 w-10" />
            </div>
          )}

          <div className="absolute start-2 top-2 flex flex-wrap gap-1">
            {product.activeOffer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <Sparkles className="h-3 w-3" />
                {tr("Offer", "عرض خاص")}
              </span>
            )}
            {product.tiers && product.tiers.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                <Layers className="h-3 w-3" />
                {tr(`${product.tiers.length} Tiers`, `${product.tiers.length} شرائح سعر`)}
              </span>
            )}
          </div>
        </Link>

        <div className="p-4">
          {product.supplier && (
            <Link
              href={`/marketplace/suppliers/${product.supplier.id}`}
              className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-blue-600 dark:text-slate-400"
            >
              <span>{isAr ? product.supplier.nameAr : product.supplier.name}</span>
              {product.supplier.verified && (
                <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />
              )}
            </Link>
          )}

          <Link href={`/marketplace/products/${product.id}`}>
            <h3 className="line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-blue-600 dark:text-white">
              {isAr ? product.nameAr || product.name : product.name}
            </h3>
          </Link>

          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-base font-extrabold text-blue-700 dark:text-blue-400">
              {formatEgp(displayPrice, locale)}
            </span>
            <span className="text-[11px] text-slate-500">
              / {product.unit || "carton"}
            </span>
            {displayPrice < product.basePrice && (
              <span className="text-xs text-slate-400 line-through">
                {formatEgp(product.basePrice, locale)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold dark:bg-slate-800">
              {tr("MOQ:", "الحد الأدنى:")} {product.moq} {product.unit}
            </span>
            {product.unitsPerPack > 1 && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                {product.unitsPerPack} {tr("pcs/pack", "قطعة/عبوة")}
              </span>
            )}
            <span
              className={`rounded-md px-2 py-0.5 font-medium ${
                product.stock > 0
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
              }`}
            >
              {product.stock > 0
                ? tr(`${product.stock} in stock`, `متوفر ${product.stock}`)
                : tr("Out of stock", "نفذت الكمية")}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <Link
          href={`/marketplace/products/${product.id}`}
          className="flex-1 rounded-lg bg-slate-900 py-1.5 text-center text-xs font-semibold text-white hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          {tr("View Wholesale Pricing", "عرض أسعار الجملة")}
        </Link>
        {onCompareToggle && (
          <button
            type="button"
            onClick={() => onCompareToggle(product)}
            title={tr("Compare", "مقارنة")}
            className={`rounded-lg border p-1.5 text-xs transition ${
              isCompared
                ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            <Scale className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
