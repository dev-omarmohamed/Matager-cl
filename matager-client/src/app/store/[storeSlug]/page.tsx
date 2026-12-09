import React, { Suspense } from "react";
import type { Metadata } from "next";
import { fetchStorefrontServer } from "@/lib/storefront-server";
import { normalizeStorefrontPayload } from "@/components/storefront/storefront-service";
import { StorefrontWorkspace } from "@/components/storefront/StorefrontWorkspace";

interface PageProps {
  params: { storeSlug: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const store = await fetchStorefrontServer(params.storeSlug);
  const name = store?.name || "Matager Store";
  const description =
    store?.tagline ||
    store?.taglineAr ||
    `Shop online from ${name} on Matager EG with fast nationwide delivery and secure checkout.`;
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const canonical = `${siteUrl}/store/${encodeURIComponent(params.storeSlug)}`;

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
          <div className="min-h-screen bg-[#040507] text-white flex items-center justify-center text-xs">
            Loading Storefront...
          </div>
        }
      >
        <StorefrontWorkspace initialStore={initialStore} routeStoreSlug={params.storeSlug} />
      </Suspense>
    </>
  );
}
