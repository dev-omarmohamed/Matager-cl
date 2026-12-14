"use client";

import React, { useId, useState } from "react";
import { Collapse } from "./Collapse";
import { surface, divider, focusRing, scrollNone } from "./styles";

/* ───────────────────────── Panel ───────────────────────── */

interface PanelProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** bootstrap-icons class, e.g. "bi-bag-check" */
  icon?: string;
  badge?: React.ReactNode;
  /** small inline element next to the title (status pill, etc.) */
  meta?: React.ReactNode;
  /** buttons shown on the header's trailing side */
  actions?: React.ReactNode;
  /** text next to the chevron on >= sm screens */
  toggleLabel?: string;
  defaultOpen?: boolean;
  collapsible?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Panel: React.FC<PanelProps> = ({
  title,
  subtitle,
  icon,
  badge,
  meta,
  actions,
  toggleLabel,
  defaultOpen = true,
  collapsible = true,
  className = "",
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const isOpen = collapsible ? open : true;

  const titleBlock = (
    <>
      {icon && (
        <span className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
          <i className={`bi ${icon} text-[12px]`} aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold font-heading text-[var(--color-text-primary)] tracking-[-0.012em] truncate">
            {title}
          </span>
          {badge}
          {meta}
        </span>
        {subtitle && (
          <span className="block text-[11px] font-subtitle text-[var(--color-text-muted)] mt-0.5 truncate">
            {subtitle}
          </span>
        )}
      </span>
    </>
  );

  return (
    <section className={`${surface} overflow-hidden ${className}`}>
      <header className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={bodyId}
            className={`flex-1 min-w-0 flex items-center gap-2.5 text-start rounded-md py-0.5 ${focusRing}`}
          >
            {titleBlock}
          </button>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-2.5">{titleBlock}</div>
        )}

        {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}

        {collapsible && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={toggleLabel || "Toggle"}
            aria-expanded={open}
            aria-controls={bodyId}
            className={`shrink-0 h-7 px-1.5 rounded-md flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
          >
            {toggleLabel && <span className="hidden sm:inline">{toggleLabel}</span>}
            <i
              className={`bi bi-chevron-down text-[10px] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        )}
      </header>

      <Collapse open={isOpen} id={bodyId}>
        <div className={`border-t ${divider}`}>{children}</div>
      </Collapse>
    </section>
  );
};

/* ───────────────────────── Tabs ───────────────────────── */

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: string;
  badge?: React.ReactNode;
}

interface PanelTabsProps<T extends string> {
  tabs: TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  className?: string;
}

/** Underline tabs that scroll sideways on small screens instead of wrapping. */
export function PanelTabs<T extends string>({ tabs, active, onChange, className = "" }: PanelTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`flex gap-0.5 overflow-x-auto px-2 sm:px-3 border-b ${divider} ${scrollNone} ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative shrink-0 px-3 py-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold font-ui transition-colors rounded-t-md ${focusRing} ${isActive ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
              }`}
          >
            {tab.icon && <i className={`bi ${tab.icon} text-[12px]`} aria-hidden="true" />}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span className="text-[9px] px-1.5 py-px rounded-full bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] tabular-nums">
                {tab.badge}
              </span>
            )}
            <span
              className={`absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[var(--color-primary-light)] origin-center transition-transform duration-200 ${isActive ? "scale-x-100" : "scale-x-0"
                }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/** Wrap tab content so switching fades in softly. */
export const TabPane: React.FC<{ id: string; className?: string; children: React.ReactNode }> = ({
  id,
  className = "",
  children,
}) => (
  <div key={id} role="tabpanel" className={`animate-in fade-in duration-200 ${className}`}>
    {children}
  </div>
);
