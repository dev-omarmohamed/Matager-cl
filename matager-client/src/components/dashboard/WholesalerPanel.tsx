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
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ClipboardList className="h-3.5 w-3.5 text-blue-600" />
            {tr("Request Quote (RFQ)", "طلب عرض سعر")}
          </Link>
          <Link
            href="/marketplace/orders"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-emerald-600" />
            {tr("Wholesale Orders", "طلبات الجملة")}
          </Link>
          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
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
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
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
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs transition hover:border-blue-400 hover:bg-white dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Package className="h-3.5 w-3.5 text-blue-600" />
                    {isAr ? p.supplier?.nameAr || p.supplier?.name : p.supplier?.name}
                    {p.supplier?.verified && <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />}
                  </span>
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                    MOQ {p.moq} {p.unit}
                  </span>
                </div>
                <div className="mt-1.5 font-bold text-slate-900 dark:text-white">
                  {isAr ? p.nameAr || p.name : p.name}
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-slate-200/70 pt-2 dark:border-slate-800">
                <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400">
                  {formatEgp(p.basePrice, locale)}
                </span>
                <span className="text-[11px] text-slate-500">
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
