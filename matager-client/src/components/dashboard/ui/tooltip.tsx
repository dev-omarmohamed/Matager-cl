"use client";

import React from "react";

export type TooltipPlacement = "top" | "bottom" | "side";

export interface TooltipProps {
    label?: string;
    placement?: TooltipPlacement;
    disabled?: boolean;
    className?: string;
    children: React.ReactNode;
}

export function Tooltip({
    label,
    placement = "bottom",
    disabled = false,
    className = "",
    children,
}: TooltipProps) {
    if (!label || disabled) return <>{children}</>;

    const posClass =
        placement === "side"
            ? "start-full top-1/2 -translate-y-1/2 ms-2.5"
            : placement === "top"
                ? "bottom-full left-1/2 -translate-x-1/2 mb-2"
                : "top-full left-1/2 -translate-x-1/2 mt-2";

    return (
        <span className={`group/tip relative inline-flex ${className}`}>
            {children}
            <span
                role="tooltip"
                className={`pointer-events-none absolute z-[70] whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-text-primary)] shadow-lg opacity-0 transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 ${posClass}`}
            >
                {label}
            </span>
        </span>
    );
}

export const NavTooltip = Tooltip;