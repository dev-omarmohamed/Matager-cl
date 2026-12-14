"use client";

import React, { Suspense } from "react";
import { StorefrontWorkspace } from "@/components/storefront/StorefrontWorkspace";
import { SkeletonBlock } from "@/components/ui/Skeleton";

function StorefrontSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <div className="h-16 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:px-8 flex items-center justify-between gap-4">
        <SkeletonBlock className="h-8 w-36 rounded-md" />
        <SkeletonBlock className="hidden md:block h-9 w-80 rounded-md" />
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-md" />
          <SkeletonBlock className="h-9 w-9 rounded-md" />
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <SkeletonBlock className="h-56 w-full rounded-[var(--radius-panel)]" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
            >
              <SkeletonBlock className="aspect-square w-full rounded-none" />
              <div className="p-3.5 space-y-2.5">
                <SkeletonBlock className="h-3 w-2/3" />
                <SkeletonBlock className="h-4 w-1/2" />
                <SkeletonBlock className="h-8 w-full rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function StorefrontPage() {
  return (
    <Suspense fallback={<StorefrontSkeleton />}>
      <StorefrontWorkspace />
    </Suspense>
  );
}
