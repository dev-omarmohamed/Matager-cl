"use client";

import React from "react";
import { AlertCircle, Inbox, X } from "lucide-react";
import { KpiRowSkeleton, TableSkeleton } from "@/components/ui/Skeleton";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]";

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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--color-border)] pb-5 mb-6">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-heading font-bold tracking-[-0.02em] text-[var(--color-text-primary)] truncate">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">{subtitle}</p>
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
      ? "text-[var(--color-status-green)]"
      : tone === "warning"
        ? "text-[var(--color-status-amber)]"
        : tone === "danger"
          ? "text-[var(--color-status-red)]"
          : tone === "info"
            ? "text-[var(--color-status-blue)]"
            : "text-[var(--color-text-primary)]";

  return (
    <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-glass-card)] transition-[border-color] duration-150 hover:border-[var(--color-border-hover)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold text-[var(--color-text-muted)] uppercase tracking-[0.09em]">
          {label}
        </span>
        {icon ? <span className="text-[var(--color-text-muted)]">{icon}</span> : null}
      </div>
      <div className={`mt-2 text-2xl font-mono font-semibold tabular-nums tracking-[-0.03em] ${accent}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-[var(--color-text-muted)]">{hint}</div> : null}
    </div>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const s = String(status || "UNKNOWN").toUpperCase();
  let cls = "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border-[var(--color-border-subtle)]";

  if (
    ["ACTIVE", "CAPTURED", "HEALTHY", "APPROVED", "RESOLVED", "DELIVERED", "COMPLETED", "MATCHED", "SENT", "VERIFIED", "CONNECTED", "CONFIGURED"].includes(s)
  ) {
    cls = "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border-[var(--color-status-green-border)]";
  } else if (
    ["TRIAL", "PENDING", "OPEN", "IN_PROGRESS", "INVESTIGATING", "NEEDS_ATTENTION", "PENDING_APPROVAL", "PARTIAL", "CONTACTED", "WAITING_MERCHANT"].includes(s)
  ) {
    cls = "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border-[var(--color-status-amber-border)]";
  } else if (
    ["SUSPENDED", "FAILED", "CRITICAL", "REJECTED", "AT_RISK", "PAYMENT_ISSUE", "DISCREPANCY", "CANCELLED", "VOIDED", "ESCALATED", "REVOKED", "HIGH"].includes(s)
  ) {
    cls = "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border-[var(--color-status-red-border)]";
  } else if (["REFUNDED", "PARTIALLY_REFUNDED", "PAST_DUE", "EXPIRED", "MEDIUM"].includes(s)) {
    cls = "bg-[var(--color-status-orange-bg)] text-[var(--color-status-orange)] border-[var(--color-status-orange-border)]";
  } else if (["POS", "STOREFRONT", "MARKETPLACE", "SUPER_ADMIN", "READ_ONLY"].includes(s)) {
    cls = "bg-[var(--color-status-blue-bg)] text-[var(--color-status-blue)] border-[var(--color-status-blue-border)]";
  }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${cls}`}>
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
      className={`rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-glass-card)] ${className}`}
    >
      {title || action ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[var(--color-border)]">
          <div>
            {title ? (
              <h2 className="text-sm font-heading font-semibold text-[var(--color-text-primary)]">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{subtitle}</p>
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
    <div className="space-y-5" aria-busy="true">
      {label ? <span className="sr-only">{label}</span> : null}
      <KpiRowSkeleton count={4} />
      <TableSkeleton rows={6} cols={5} />
    </div>
  );
}

export function AdminEmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <span className="w-10 h-10 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border)] mb-3">
        <Inbox className="w-5 h-5 text-[var(--color-text-muted)]" />
      </span>
      <p className="text-sm font-semibold text-[var(--color-text-primary)]">{title}</p>
      {description ? (
        <p className="text-xs text-[var(--color-text-muted)] mt-1 max-w-md">{description}</p>
      ) : null}
    </div>
  );
}

export function AdminErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-[10px] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-4 flex items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2.5 text-sm text-[var(--color-status-red)]">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-status-red)] text-white hover:brightness-110 transition-[filter] ${focusRing}`}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay-wash)] backdrop-blur-sm p-4">
      <div
        className={`w-full ${maxWidth} rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-pop)] overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <h3 className="text-base font-heading font-bold text-[var(--color-text-primary)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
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
              <span className="font-medium text-[var(--color-text-secondary)] truncate">
                {item.label}
              </span>
              <span className="font-semibold font-mono tabular-nums text-[var(--color-text-primary)]">
                {valueFormatter ? valueFormatter(item.value) : item.value}
                {item.secondary ? (
                  <span className="text-[var(--color-text-muted)] font-normal ms-1.5">({item.secondary})</span>
                ) : null}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color-primary-light)] transition-all duration-300"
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
            <stop offset="0%" stopColor="var(--color-primary-light)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--color-primary-light)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#adminTrendFill)" />
        <polyline
          fill="none"
          stroke="var(--color-primary-light)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r="3.5" fill="var(--color-primary-light)" />
            <title>{`${c.label}: ${valueFormatter ? valueFormatter(c.value) : c.value}`}</title>
          </g>
        ))}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] mt-1 px-2">
        <span>{points[0]?.label}</span>
        {points.length > 2 ? <span>{points[Math.floor(points.length / 2)]?.label}</span> : null}
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}
