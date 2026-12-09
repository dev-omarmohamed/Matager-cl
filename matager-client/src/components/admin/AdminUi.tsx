"use client";

import React from "react";
import { AlertCircle, Inbox, Loader2, X } from "lucide-react";

export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-white/10 pb-5 mb-6">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function KpiTile({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "info";
}) {
  const accent =
    tone === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warning"
        ? "text-amber-600 dark:text-amber-400"
        : tone === "danger"
          ? "text-rose-600 dark:text-rose-400"
          : tone === "info"
            ? "text-blue-600 dark:text-blue-400"
            : "text-slate-900 dark:text-white";

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0D12] p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          {label}
        </span>
        {icon ? <span className="text-slate-400 dark:text-slate-500">{icon}</span> : null}
      </div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${accent}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div> : null}
    </div>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const s = String(status || "UNKNOWN").toUpperCase();
  let cls = "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300";

  if (
    ["ACTIVE", "CAPTURED", "HEALTHY", "APPROVED", "RESOLVED", "DELIVERED", "COMPLETED", "MATCHED", "SENT", "VERIFIED", "CONNECTED", "CONFIGURED"].includes(s)
  ) {
    cls = "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
  } else if (
    ["TRIAL", "PENDING", "OPEN", "IN_PROGRESS", "INVESTIGATING", "NEEDS_ATTENTION", "PENDING_APPROVAL", "PARTIAL", "CONTACTED", "WAITING_MERCHANT"].includes(s)
  ) {
    cls = "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
  } else if (
    ["SUSPENDED", "FAILED", "CRITICAL", "REJECTED", "AT_RISK", "PAYMENT_ISSUE", "DISCREPANCY", "CANCELLED", "VOIDED", "ESCALATED", "REVOKED", "HIGH"].includes(s)
  ) {
    cls = "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
  } else if (["REFUNDED", "PARTIALLY_REFUNDED", "PAST_DUE", "EXPIRED", "MEDIUM"].includes(s)) {
    cls = "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30";
  } else if (["POS", "STOREFRONT", "MARKETPLACE", "SUPER_ADMIN", "READ_ONLY"].includes(s)) {
    cls = "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30";
  }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

export function AdminCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0D12] shadow-sm ${className}`}
    >
      {title || action ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div>
            {title ? (
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </div>
  );
}

export function AdminLoadingState({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500 dark:text-slate-400">
      <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-blue-400 mb-3" />
      <p className="text-sm font-medium">{label || "Loading..."}</p>
    </div>
  );
}

export function AdminEmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Inbox className="w-8 h-8 text-slate-400 dark:text-slate-600 mb-2" />
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      {description ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">{description}</p>
      ) : null}
    </div>
  );
}

export function AdminErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 flex items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2.5 text-sm text-rose-700 dark:text-rose-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function AdminModal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div
        className={`w-full ${maxWidth} rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1017] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function SimpleBarChart({
  data,
  valueFormatter,
  emptyLabel = "No data in selected period",
}: {
  data: Array<{ label: string; value: number; secondary?: string }>;
  valueFormatter?: (v: number) => string;
  emptyLabel?: string;
}) {
  if (!data || data.length === 0) {
    return <AdminEmptyState title={emptyLabel} />;
  }
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((item) => {
        const pct = Math.max(2, Math.round((item.value / max) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {item.label}
              </span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {valueFormatter ? valueFormatter(item.value) : item.value}
                {item.secondary ? (
                  <span className="text-slate-400 font-normal ms-1.5">({item.secondary})</span>
                ) : null}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SimpleTrendChart({
  points,
  valueFormatter,
  emptyLabel = "No trend data in selected period",
}: {
  points: Array<{ label: string; value: number }>;
  valueFormatter?: (v: number) => string;
  emptyLabel?: string;
}) {
  if (!points || points.length === 0) {
    return <AdminEmptyState title={emptyLabel} />;
  }
  const max = Math.max(1, ...points.map((p) => p.value));
  const width = 600;
  const height = 160;
  const pad = 16;

  const coords = points.map((p, i) => {
    const x =
      points.length === 1
        ? width / 2
        : pad + (i / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - (p.value / max) * (height - pad * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const area = `${pad},${height - pad} ${polyline} ${coords[coords.length - 1].x},${height - pad}`;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
        <defs>
          <linearGradient id="adminTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0052FF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#0052FF" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#adminTrendFill)" />
        <polyline
          fill="none"
          stroke="#0083FE"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="#0083FE" />
            <title>{`${c.label}: ${valueFormatter ? valueFormatter(c.value) : c.value}`}</title>
          </g>
        ))}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1 px-2">
        <span>{points[0]?.label}</span>
        {points.length > 2 ? <span>{points[Math.floor(points.length / 2)]?.label}</span> : null}
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}
