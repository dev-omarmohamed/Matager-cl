"use client";

import React, { memo } from "react";
import { useDash } from "@/lib/useDash";
import { useAuth } from "@/context/AuthContext";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";

interface KpiTileProps {
  title: string;
  value: string;
  delta: string;
  positive: boolean;
  icon: string;
}

const KpiTile: React.FC<KpiTileProps> = memo(({ title, value, delta, positive, icon }) => {
  return (
    <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm p-4 sm:p-5 min-w-0 flex flex-col justify-between group hover:border-[var(--color-border-hover)] transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
          {title}
        </span>
        <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-light)] transition-colors shrink-0">
          <i className={`bi ${icon} text-sm`} aria-hidden="true" />
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="text-xl sm:text-2xl font-bold font-heading leading-none text-[var(--color-text-primary)] tabular-nums truncate">
          {value}
        </p>
        <span
          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${
            positive
              ? "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
              : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]"
          }`}
        >
          <i
            className={`bi ${positive ? "bi-arrow-up-right" : "bi-dash"} text-[10px]`}
            aria-hidden="true"
          />
          <span>{delta}</span>
        </span>
      </div>
    </div>
  );
});

KpiTile.displayName = "KpiTile";

export const KpiStrip: React.FC = memo(() => {
  const { t, tr } = useDash();
  const { user } = useAuth();
  const { totalRevenue, totalOrders, totalCustomers, averageCartValue, storeConfig } =
    useStoreOwnerData();
  const hasOrders = totalOrders > 0;
  const currency = storeConfig?.currency || "EGP";

  const welcomeSubtitle = user?.name
    ? tr(`Welcome back, ${user.name}`, `أهلاً بك مجدداً، ${user.name}`)
    : t.welcome.subtitle;

  const tiles = [
    {
      title: t.kpis.revenue.title,
      value: `${currency} ${totalRevenue.toLocaleString()}`,
      delta: hasOrders ? t.kpis.revenue.delta : "0%",
      positive: hasOrders,
      icon: "bi-cash-coin",
    },
    {
      title: t.kpis.orders.title,
      value: totalOrders.toLocaleString(),
      delta: hasOrders ? t.kpis.orders.delta : "0%",
      positive: hasOrders,
      icon: "bi-bag-check",
    },
    {
      title: t.kpis.customers.title,
      value: totalCustomers.toLocaleString(),
      delta: hasOrders ? t.kpis.customers.delta : "0%",
      positive: hasOrders,
      icon: "bi-people",
    },
    {
      title: t.kpis.cartValue.title,
      value: `${currency} ${averageCartValue.toLocaleString()}`,
      delta: hasOrders ? t.kpis.cartValue.delta : "0%",
      positive: hasOrders,
      icon: "bi-cart3",
    },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
            {t.welcome.title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-0.5">
            {welcomeSubtitle}
          </p>
        </div>
        {storeConfig?.store_name && storeConfig.store_name !== "My Store" && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[var(--color-status-green)]" />
            <span>{storeConfig.store_name}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4 w-full">
        {tiles.map((tile) => (
          <KpiTile key={tile.icon} {...tile} />
        ))}
      </div>
    </section>
  );
});

KpiStrip.displayName = "KpiStrip";
