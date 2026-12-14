"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryCardProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorBoundaryCard({
  title,
  message,
  onRetry,
  retryLabel = "Retry",
  className = "",
}: ErrorBoundaryCardProps) {
  return (
    <div
      role="alert"
      className={`rounded-[var(--radius-cards)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-8 h-8 rounded-md shrink-0 flex items-center justify-center border border-[var(--color-status-red-border)] bg-[var(--color-surface)] text-[var(--color-status-red)]">
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          {title ? (
            <p className="text-sm font-heading font-semibold text-[var(--color-text-primary)]">
              {title}
            </p>
          ) : null}
          <p className="text-xs text-[var(--color-status-red)] leading-relaxed mt-0.5">
            {message}
          </p>
        </div>
      </div>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border border-[var(--color-status-red-border)] bg-[var(--color-surface)] text-[var(--color-status-red)] hover:bg-[var(--color-status-red)] hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-status-red)]"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{retryLabel}</span>
        </button>
      ) : null}
    </div>
  );
}
