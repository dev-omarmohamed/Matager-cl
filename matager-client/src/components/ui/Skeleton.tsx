"use client";

import React from "react";

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function KpiRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)]"
      aria-busy="true"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-[var(--color-surface)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-2.5 w-24" />
            <SkeletonBlock className="h-6 w-6 rounded-md" />
          </div>
          <SkeletonBlock className="h-7 w-28" />
          <div className="pt-2.5 border-t border-[var(--color-border-subtle)] flex items-center justify-between">
            <SkeletonBlock className="h-2.5 w-20" />
            <SkeletonBlock className="h-4 w-12 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div
      className="overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)]"
      aria-busy="true"
    >
      <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3 flex items-center gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <SkeletonBlock key={i} className={`h-2.5 ${i === 0 ? "w-28" : "flex-1 max-w-[110px]"}`} />
        ))}
      </div>
      <div className="divide-y divide-[var(--color-border-subtle)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3.5 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <SkeletonBlock
                key={c}
                className={`h-3 ${c === 0 ? "w-32" : "flex-1 max-w-[120px]"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceSkeleton({ label }: { label?: string }) {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      {/* Topbar skeleton */}
      <div className="h-14 sm:h-16 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-7 w-7 rounded-md" />
          <SkeletonBlock className="h-4 w-24" />
        </div>
        <SkeletonBlock className="hidden md:block h-9 w-80 rounded-md" />
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-8 w-8 rounded-md" />
          <SkeletonBlock className="h-8 w-8 rounded-md" />
          <SkeletonBlock className="h-8 w-20 rounded-md" />
        </div>
      </div>

      {/* Main shell skeleton */}
      <div className="mx-auto max-w-[var(--layout-content-max)] px-3 pt-4 sm:px-6 sm:pt-6 lg:px-8 flex gap-5">
        <aside className="hidden lg:flex flex-col w-60 shrink-0 rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-3 h-[540px]">
          <SkeletonBlock className="h-14 w-full rounded-lg" />
          <div className="space-y-2 pt-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <SkeletonBlock key={i} className="h-8 w-full rounded-md" />
            ))}
          </div>
        </aside>

        <div className="flex-1 min-w-0 space-y-5">
          {label ? <span className="sr-only">{label}</span> : null}
          <KpiRowSkeleton count={4} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-4 w-40" />
                <SkeletonBlock className="h-7 w-24 rounded-md" />
              </div>
              <SkeletonBlock className="h-52 w-full rounded-md" />
            </div>
            <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3">
              <SkeletonBlock className="h-4 w-32" />
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          </div>
          <TableSkeleton rows={4} cols={5} />
        </div>
      </div>
    </div>
  );
}
