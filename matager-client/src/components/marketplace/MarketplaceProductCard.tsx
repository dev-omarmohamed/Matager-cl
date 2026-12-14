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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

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
    <article className="group flex flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--color-border-hover)] hover:shadow-[var(--shadow-xs)]">
      <div>
        <Link
          href={`/marketplace/products/${product.id}`}
          className={`relative block aspect-[4/3] overflow-hidden border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] ${focusRing}`}
        >
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={isAr ? product.nameAr : product.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
              <Package className="h-10 w-10" aria-hidden="true" />
            </div>
          )}

          <div className="absolute start-2 top-2 flex flex-wrap gap-1">
            {product.activeOffer && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-solid)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-white">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                {tr("Offer", "عرض خاص")}
              </span>
            )}
            {product.tiers && product.tiers.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--color-primary-light)_35%,transparent)] bg-[var(--color-status-blue-solid)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-white">
                <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                {tr(`${product.tiers.length} Tiers`, `${product.tiers.length} شرائح`)}
              </span>
            )}
          </div>
        </Link>

        <div className="p-4">
          {product.supplier && (
            <Link
              href={`/marketplace/suppliers/${product.supplier.id}`}
              className={`mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-primary-light)] ${focusRing}`}
            >
              <span className="truncate">{isAr ? product.supplier.nameAr : product.supplier.name}</span>
              {product.supplier.verified && (
                <BadgeCheck
                  className="h-3.5 w-3.5 shrink-0 text-[var(--color-status-green)]"
                  aria-label={tr("Verified supplier", "مورد موثّق")}
                />
              )}
            </Link>
          )}

          <Link href={`/marketplace/products/${product.id}`} className={focusRing}>
            <h3 className="line-clamp-2 font-heading text-[13.5px] font-semibold leading-snug tracking-[-0.01em] text-[var(--color-text-primary)] transition-colors group-hover:text-[var(--color-primary-light)]">
              {isAr ? product.nameAr || product.name : product.name}
            </h3>
          </Link>

          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="numeric text-base font-semibold text-[var(--color-text-primary)]">
              {formatEgp(displayPrice, locale)}
            </span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              / {product.unit || "carton"}
            </span>
            {displayPrice < product.basePrice && (
              <span className="numeric text-[11px] text-[var(--color-text-muted)] line-through">
                {formatEgp(product.basePrice, locale)}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10.5px]">
            <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 text-[var(--color-text-secondary)]">
              {tr("MOQ", "الحد الأدنى")}{" "}
              <span className="numeric ms-1 font-semibold text-[var(--color-text-primary)]">{product.moq}</span>
              <span className="ms-1">{product.unit}</span>
            </span>
            {product.unitsPerPack > 1 && (
              <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 text-[var(--color-text-secondary)]">
                <span className="numeric me-1">{product.unitsPerPack}</span>
                {tr("pcs/pack", "قطعة/عبوة")}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-medium ${
                product.stock > 0
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                  : "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
              }`}
            >
              {product.stock > 0
                ? tr(`${product.stock} in stock`, `متوفر ${product.stock}`)
                : tr("Out of stock", "نفذت الكمية")}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-[var(--color-border-subtle)] px-4 py-2.5">
        <Link
          href={`/marketplace/products/${product.id}`}
          className={`inline-flex flex-1 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-transparent py-2 text-center text-[11.5px] font-semibold text-[var(--color-text-primary)] transition-[background-color,border-color,color] duration-150 hover:border-[var(--color-primary-light)] hover:bg-[var(--color-status-blue-bg)] hover:text-[var(--color-primary-light)] ${focusRing}`}
        >
          {tr("View Wholesale Pricing", "عرض أسعار الجملة")}
        </Link>
        {onCompareToggle && (
          <button
            type="button"
            onClick={() => onCompareToggle(product)}
            title={tr("Compare", "مقارنة")}
            aria-pressed={Boolean(isCompared)}
            aria-label={tr("Add to comparison", "إضافة للمقارنة")}
            className={`rounded-[var(--radius-sm)] border p-2 transition-colors duration-150 ${
              isCompared
                ? "border-[color-mix(in_srgb,var(--color-primary-light)_45%,transparent)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]"
                : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
            } ${focusRing}`}
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}
