import React, { Suspense } from "react";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { fetchStorefrontServer } from "@/lib/storefront-server";
import { normalizeStorefrontPayload } from "@/components/storefront/storefront-service";
import { StorefrontWorkspace } from "@/components/storefront/StorefrontWorkspace";
import { fetchPublicStudioPageServer } from "@/lib/studio-api";
import { StudioBlockRenderer } from "@/components/studio/StudioBlockRenderer";

export const dynamic = "force-dynamic";

interface PageProps {
  params: { storeSlug: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [studioHome, store] = await Promise.all([
    fetchPublicStudioPageServer(params.storeSlug, "home"),
    fetchStorefrontServer(params.storeSlug),
  ]);

  const name = studioHome?.storeName || store?.name || "Matager Store";
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const canonical = `${siteUrl}/store/${encodeURIComponent(params.storeSlug)}`;

  if (studioHome && studioHome.hasMerchantPublish) {
    const title = studioHome.seo?.metaTitleEn || `${name} | Online Store`;
    const description =
      studioHome.seo?.metaDescriptionEn ||
      store?.tagline ||
      `Shop online from ${name} on Matager EG.`;
    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        url: canonical,
        type: "website",
        ...(studioHome.seo?.ogImage ? { images: [{ url: studioHome.seo.ogImage, alt: name }] } : {}),
      },
      robots: studioHome.seo?.noIndex ? { index: false, follow: false } : undefined,
    };
  }

  const description =
    store?.tagline ||
    store?.taglineAr ||
    `Shop online from ${name} on Matager EG with fast nationwide delivery and secure checkout.`;

  return {
    title: `${name} | Online Store`,
    description,
    alternates: { canonical },
    openGraph: {
      title: name,
      description,
      url: canonical,
      type: "website",
      ...(store?.bannerUrl || store?.logoUrl
        ? { images: [{ url: store.bannerUrl || store.logoUrl, alt: name }] }
        : {}),
    },
  };
}

export default async function TenantStorefrontPage({ params }: PageProps) {
  const cookieLocale = cookies().get("matager-locale")?.value === "ar" ? "ar" : "en";

  // 1. If the merchant has published a Builder home page, render it live with real data
  const studioHome = await fetchPublicStudioPageServer(params.storeSlug, "home");
  if (studioHome && studioHome.hasMerchantPublish && studioHome.blocks.length > 0) {
    const schemas = Object.values(studioHome.boundCollections || {}).map((c) => c.schema);
    const schemaRecordsMap = Object.fromEntries(
      Object.entries(studioHome.boundCollections || {}).map(([slug, val]) => [slug, val.records]),
    );

    return (
      <div className="min-h-screen">
        <StudioBlockRenderer
          blocks={studioHome.blocks}
          themeTokens={studioHome.themeTokens}
          locale={cookieLocale}
          storeName={studioHome.storeName}
          storeSlug={params.storeSlug}
          currency={studioHome.currency}
          schemas={schemas}
          liveProducts={studioHome.liveProducts}
          liveCategories={studioHome.liveCategories}
          schemaRecordsMap={schemaRecordsMap}
          editable={false}
        />
      </div>
    );
  }

  // 2. Default Matager Storefront Workspace when no custom Builder home page has been published
  const raw = await fetchStorefrontServer(params.storeSlug);
  const initialStore = raw && raw.id ? normalizeStorefrontPayload(raw) : null;
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const storeUrl = `${siteUrl}/store/${encodeURIComponent(params.storeSlug)}`;

  const jsonLd = initialStore
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Store",
            name: initialStore.name,
            url: storeUrl,
            ...(initialStore.logoUrl ? { image: initialStore.logoUrl } : {}),
            ...(initialStore.phone ? { telephone: initialStore.phone } : {}),
            ...(initialStore.email ? { email: initialStore.email } : {}),
            currenciesAccepted: initialStore.currency,
          },
          {
            "@type": "WebSite",
            name: initialStore.name,
            url: storeUrl,
            potentialAction: {
              "@type": "SearchAction",
              target: `${storeUrl}?q={search_term_string}`,
              "query-input": "required name=search_term_string",
            },
          },
        ],
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <Suspense
        fallback={
          <div className="min-h-screen bg-[var(--color-canvas)] text-white flex items-center justify-center text-xs">
            Loading Storefront...
          </div>
        }
      >
        <StorefrontWorkspace initialStore={initialStore} routeStoreSlug={params.storeSlug} />
      </Suspense>
    </>
  );
}
