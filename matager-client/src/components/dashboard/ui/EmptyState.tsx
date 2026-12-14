import React from "react";

export const EmptyState: React.FC<{
  icon?: string;
  title: string;
  desc?: string;
  action?: React.ReactNode;
}> = ({ icon = "bi-inbox", title, desc, action }) => (
  <div className="py-10 px-5 flex flex-col items-center gap-2 text-center">
    <span className="w-9 h-9 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
      <i className={`bi ${icon} text-sm`} aria-hidden="true" />
    </span>
    <p className="text-[12px] font-semibold text-[var(--color-text-primary)] mt-1">{title}</p>
    {desc && (
      <p className="text-[11px] text-[var(--color-text-muted)] max-w-[34ch] leading-relaxed font-subtitle">
        {desc}
      </p>
    )}
    {action && <div className="mt-2">{action}</div>}
  </div>
);
