"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Building2, ClipboardList, ExternalLink, Package, ShoppingCart } from "lucide-react";
import { Panel } from "@/components/dashboard/ui/Panel";
import { useDash } from "@/lib/useDash";
import { formatEgp, marketplaceApi, MarketplaceProduct } from "@/lib/marketplace-api";

export function WholesalerPanel({ storeId }: { storeId?: string }) {
  const { locale, tr } = useDash();
  const isAr = locale === "ar";
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    marketplaceApi
      .searchProducts({ inStockOnly: true, limit: 6 })
      .then((res) => {
        if (active) setProducts(res.items || []);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [storeId]);

  return (
    <Panel
      title={tr("B2B Wholesale Marketplace", "سوق الجملة للتجار (B2B)")}
      subtitle={tr(
        "Source inventory from verified Egyptian suppliers, submit RFQs, and sync received stock directly into your store & POS.",
        "اطلب بضاعة متجرك من موردين ومصانع موثقين في مصر، واطلب عروض أسعار، وأضف المخزون المستلم مباشرة لمتجرك ونقطة البيع.",
      )}
      defaultOpen={true}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/marketplace/rfq"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-hover)]"
          >
            <ClipboardList className="h-3.5 w-3.5 text-[var(--color-primary-light)]" />
            {tr("Request Quote (RFQ)", "طلب عرض سعر")}
          </Link>
          <Link
            href="/marketplace/orders"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-hover)]"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-[var(--color-status-green)]" />
            {tr("Wholesale Orders", "طلبات الجملة")}
          </Link>
          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-dark)]"
          >
            <Building2 className="h-3.5 w-3.5" />
            {tr("Open Full Marketplace", "فتح سوق الجملة")}
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-[var(--color-surface-active)] dark:bg-[var(--color-surface-elevated)]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center text-xs text-[var(--color-text-muted)]">
          {tr(
            "Browse the B2B Marketplace or publish a custom RFQ to receive quotations from verified Egyptian suppliers.",
            "تصفح سوق الجملة أو انشر طلب عرض سعر خاص لتلقي عروض من الموردين الموثقين في مصر.",
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <Link
              key={p.id}
              href={`/marketplace/products/${p.id}`}
              className="flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-xs transition hover:border-[var(--color-primary-light)] hover:bg-white dark:bg-[var(--color-surface)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-text-muted)]">
                    <Package className="h-3.5 w-3.5 text-[var(--color-primary-light)]" />
                    {isAr ? p.supplier?.nameAr || p.supplier?.name : p.supplier?.name}
                    {p.supplier?.verified && <BadgeCheck className="h-3.5 w-3.5 text-[var(--color-status-green)]" />}
                  </span>
                  <span className="rounded bg-[var(--color-surface-active)] px-1.5 py-0.5 text-[10px] font-semibold dark:bg-[var(--color-surface-elevated)]">
                    MOQ {p.moq} {p.unit}
                  </span>
                </div>
                <div className="mt-1.5 font-bold text-[var(--color-text-primary)]">
                  {isAr ? p.nameAr || p.name : p.name}
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-[var(--color-border)] pt-2">
                <span className="text-sm font-extrabold text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)]">
                  {formatEgp(p.basePrice, locale)}
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {p.tiers?.length ? tr(`${p.tiers.length} bulk tiers`, `${p.tiers.length} شرائح سعر`) : tr("View Offer", "عرض التفاصيل")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Panel>
  );
}
