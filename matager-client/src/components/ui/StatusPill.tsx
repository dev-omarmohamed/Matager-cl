import React from "react";

export type PillVariant =
  | "success"
  | "pending"
  | "danger"
  | "info"
  | "purple"
  | "orange"
  | "neutral";

export interface StatusPillProps {
  variant?: PillVariant;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<PillVariant, string> = {
  success:
    "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]",
  pending:
    "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]",
  danger:
    "text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)]",
  info:
    "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]",
  purple:
    "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)] border-[var(--color-status-purple-border)]",
  orange:
    "text-[var(--color-status-orange)] bg-[var(--color-status-orange-bg)] border-[var(--color-status-orange-border)]",
  neutral:
    "text-[var(--color-text-muted)] bg-[var(--color-surface-elevated)] border-[var(--color-border-subtle)]",
};

export const StatusPill: React.FC<StatusPillProps> = ({
  variant = "info",
  children,
  className = "",
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[10px] font-semibold ltr:uppercase ltr:tracking-[0.07em] px-2 py-[2.5px] rounded-full border leading-normal select-none whitespace-nowrap ${variantStyles[variant]} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
};
