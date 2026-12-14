"use client";

import React from "react";

export interface KpiCardProps {
  title: string;
  value: string;
  delta: string;
  isPositive?: boolean;
  sparklinePoints?: string; // e.g. "0,25 20,22 40,26 60,18 80,12 100,5"
  icon?: string;
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  delta,
  isPositive = true,
  sparklinePoints = "0,28 15,22 30,25 45,18 60,20 75,12 90,14 100,4",
  icon = "bi-graph-up-arrow",
  className = "",
}) => {
  return (
    <div
      className={`group surface-card is-interactive p-4 sm:p-5 relative overflow-hidden ${className}`}
    >
      <div className="flex justify-between items-start gap-2">
        <span className="eyebrow">{title}</span>
        <span className="w-7 h-7 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-center text-[11px] text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-light)] transition-colors">
          <i className={`bi ${icon}`} aria-hidden="true" />
        </span>
      </div>

      <div className="flex items-end justify-between gap-2 mt-4">
        <span className="numeric text-[24px] sm:text-[28px] font-medium leading-none text-[var(--color-text-primary)]">
          {value}
        </span>

        <div className="w-16 h-8 opacity-50 group-hover:opacity-100 transition-opacity shrink-0">
          <svg viewBox="0 0 100 32" className="w-full h-full overflow-visible" preserveAspectRatio="none" aria-hidden="true">
            <polyline
              fill="none"
              stroke={isPositive ? "var(--color-status-green)" : "var(--color-status-red)"}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparklinePoints}
            />
          </svg>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[var(--color-border-subtle)]">
        <span
          className={`inline-flex items-center gap-1 text-[10.5px] font-semibold tabular-nums ${
            isPositive ? "text-[var(--color-status-green)]" : "text-[var(--color-status-red)]"
          }`}
        >
          <i className={`bi ${isPositive ? "bi-arrow-up-right" : "bi-arrow-down-right"} text-[10px]`} aria-hidden="true" />
          {delta}
        </span>
      </div>
    </div>
  );
};
