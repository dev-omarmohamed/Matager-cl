"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { StorefrontWorkspace } from "@/components/storefront/StorefrontWorkspace";
import { SkeletonBlock } from "@/components/ui/Skeleton";
import { API_BASE_URL } from "@/lib/api-client";
import type { StudioPublicPageResponse } from "@/lib/studio-api";
import { StudioBlockRenderer } from "@/components/studio/StudioBlockRenderer";
import { useLanguage } from "@/i18n/LanguageContext";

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

function StorefrontResolver() {
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const storeKey = searchParams.get("storeId") || searchParams.get("store") || "";
  const pageSlug = searchParams.get("page") || "home";
  const [studioPage, setStudioPage] = useState<StudioPublicPageResponse | null>(null);
  const [checked, setChecked] = useState(!storeKey);

  useEffect(() => {
    if (!storeKey) {
      setStudioPage(null);
      setChecked(true);
      return;
    }
    let cancelled = false;
    setChecked(false);
    fetch(
      `${API_BASE_URL}/studio/public/${encodeURIComponent(storeKey)}/pages/${encodeURIComponent(pageSlug)}`,
      { cache: "no-store" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const data = (json?.data ?? json) as StudioPublicPageResponse | null;
        if (data && data.hasMerchantPublish && Array.isArray(data.blocks) && data.blocks.length > 0) {
          setStudioPage(data);
        } else {
          setStudioPage(null);
        }
      })
      .catch(() => {
        if (!cancelled) setStudioPage(null);
      })
      .finally(() => {
        if (!cancelled) setChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [storeKey, pageSlug]);

  if (!checked) return <StorefrontSkeleton />;

  if (studioPage) {
    const schemas = Object.values(studioPage.boundCollections || {}).map((c) => c.schema);
    const schemaRecordsMap = Object.fromEntries(
      Object.entries(studioPage.boundCollections || {}).map(([slug, val]) => [slug, val.records]),
    );
    return (
      <div className="min-h-screen">
        <StudioBlockRenderer
          blocks={studioPage.blocks}
          themeTokens={studioPage.themeTokens}
          locale={locale === "ar" ? "ar" : "en"}
          storeName={studioPage.storeName}
          storeSlug={studioPage.storeSubdomain || storeKey}
          currency={studioPage.currency}
          schemas={schemas}
          liveProducts={studioPage.liveProducts}
          liveCategories={studioPage.liveCategories}
          schemaRecordsMap={schemaRecordsMap}
          editable={false}
        />
      </div>
    );
  }

  return <StorefrontWorkspace />;
}

export default function StorefrontPage() {
  return (
    <Suspense fallback={<StorefrontSkeleton />}>
      <StorefrontResolver />
    </Suspense>
  );
}
