"use client";

import React from "react";
import { focusRing } from "./styles";

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}

export const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => !disabled && onChange(!checked)}
    className={`relative w-9 h-5 rounded-full shrink-0 border transition-colors duration-200 disabled:opacity-45 disabled:cursor-not-allowed ${focusRing} ${
      checked
        ? "bg-[var(--color-primary-light)] border-[var(--color-primary-light)]"
        : "bg-[var(--color-surface-hover)] border-[var(--color-border)]"
    }`}
  >
    <span
      className={`absolute top-[2px] start-[2px] w-[14px] h-[14px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? "translate-x-4 rtl:-translate-x-4" : ""
      }`}
    />
  </button>
);

/** Title + description on the start side, switch on the end side. */
export const SettingRow: React.FC<{
  title: React.ReactNode;
  desc?: React.ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
}> = ({ title, desc, checked, onChange, children }) => (
  <div className="p-3 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] hover:border-[var(--color-border)] transition-colors">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-[var(--color-text-primary)]">{title}</p>
        {desc && <p className="text-[10.5px] text-[var(--color-text-muted)] mt-0.5 leading-snug">{desc}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={String(title)} />
    </div>
    {children}
  </div>
);
