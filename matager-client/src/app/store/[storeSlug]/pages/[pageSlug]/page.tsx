import React from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { fetchStorefrontServer } from "@/lib/storefront-server";
import { normalizeStorefrontPayload } from "@/components/storefront/storefront-service";
import { fetchPublicStudioPageServer } from "@/lib/studio-api";
import { StudioBlockRenderer } from "@/components/studio/StudioBlockRenderer";

export const dynamic = "force-dynamic";

interface PageProps {
  params: { storeSlug: string; pageSlug: string };
}

const PAGE_TITLES: Record<string, { en: string; ar: string }> = {
  about: { en: "About Us", ar: "من نحن" },
  contact: { en: "Contact Us", ar: "تواصل معنا" },
  faq: { en: "Frequently Asked Questions", ar: "الأسئلة الشائعة" },
  shipping: { en: "Shipping & Delivery Policy", ar: "سياسة الشحن والتوصيل" },
  returns: { en: "Return & Refund Policy", ar: "سياسة الاسترجاع والاستبدال" },
  privacy: { en: "Privacy Policy", ar: "سياسة الخصوصية" },
  terms: { en: "Terms & Conditions", ar: "الشروط والأحكام" },
  locations: { en: "Store Locations", ar: "فروع المتجر" },
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const studioPage = await fetchPublicStudioPageServer(params.storeSlug, params.pageSlug);
  if (studioPage) {
    const title = studioPage.seo?.metaTitleEn || `${studioPage.titleEn} | ${studioPage.storeName}`;
    return {
      title,
      description: studioPage.seo?.metaDescriptionEn || undefined,
      openGraph: studioPage.seo?.ogImage ? { title, images: [studioPage.seo.ogImage] } : undefined,
      robots: studioPage.seo?.noIndex ? { index: false, follow: false } : undefined,
    };
  }

  const store = await fetchStorefrontServer(params.storeSlug);
  const titleObj = PAGE_TITLES[params.pageSlug] || { en: params.pageSlug, ar: params.pageSlug };
  return {
    title: `${titleObj.en} | ${store?.name || "Matager Store"}`,
  };
}

export default async function StoreInfoPage({ params }: PageProps) {
  const cookieLocale = cookies().get("matager-locale")?.value === "ar" ? "ar" : "en";

  // 1. Check if the merchant published a live Matager Studio Builder page for this slug
  const studioPage = await fetchPublicStudioPageServer(params.storeSlug, params.pageSlug);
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
          locale={cookieLocale}
          storeName={studioPage.storeName}
          storeSlug={params.storeSlug}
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

  // 2. Fallback to built-in store policy & informational pages
  const raw = await fetchStorefrontServer(params.storeSlug);
  const store = raw && raw.id ? normalizeStorefrontPayload(raw) : null;
  const slug = params.pageSlug;
  const heading = PAGE_TITLES[slug] || { en: slug, ar: slug };
  const policies = store?.storefrontConfig?.policies;

  const renderBody = () => {
    if (!store) return <p className="text-sm opacity-70">Store information unavailable.</p>;

    if (slug === "about") {
      return (
        <div className="space-y-3 text-sm leading-relaxed opacity-85">
          <p>
            {store.storefrontConfig?.aboutText ||
              store.tagline ||
              `${store.name} offers curated retail products with reliable nationwide delivery across Egypt.`}
          </p>
          {store.storefrontConfig?.aboutTextAr && (
            <p dir="rtl">{store.storefrontConfig.aboutTextAr}</p>
          )}
        </div>
      );
    }

    if (slug === "contact") {
      return (
        <div className="space-y-3 text-sm opacity-85">
          {store.phone && <p>Phone: {store.phone}</p>}
          {store.email && <p>Email: {store.email}</p>}
          {(store.address || store.city) && (
            <p>Address: {[store.address, store.city].filter(Boolean).join(", ")}</p>
          )}
          {store.storefrontConfig?.workingHours && (
            <p>Working Hours: {store.storefrontConfig.workingHours}</p>
          )}
        </div>
      );
    }

    if (slug === "locations") {
      const branches = store.branches || [];
      return branches.length === 0 ? (
        <p className="text-sm opacity-70">
          {[store.address, store.city].filter(Boolean).join(", ") || "Online Storefront"}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {branches.map((b) => (
            <div key={b.id} className="p-4 rounded-2xl border border-white/10 bg-white/[0.03] space-y-1 text-xs">
              <p className="text-sm font-bold">{b.name}</p>
              {b.address && <p className="opacity-75">{b.address}</p>}
              {b.city && <p className="opacity-65">{b.city}</p>}
              {b.phone && <p className="text-[var(--store-accent,#0877da)] font-semibold">{b.phone}</p>}
            </div>
          ))}
        </div>
      );
    }

    if (slug === "shipping") {
      return (
        <div className="space-y-3 text-sm opacity-85">
          <p>
            {policies?.shippingEn ||
              "We deliver across Cairo, Giza, Alexandria, Delta, and Upper Egypt. Delivery fees and estimated arrival windows are calculated transparently at checkout."}
          </p>
          {policies?.shippingAr && <p dir="rtl">{policies.shippingAr}</p>}
        </div>
      );
    }

    if (slug === "returns") {
      const days = store.storefrontConfig?.returnWindowDays ?? 14;
      return (
        <div className="space-y-3 text-sm opacity-85">
          <p>
            {policies?.returnsEn ||
              `Eligible delivered orders can be requested for return within ${days} days of delivery in accordance with store guidelines and Egyptian Consumer Protection Law.`}
          </p>
          {policies?.returnsAr && <p dir="rtl">{policies.returnsAr}</p>}
        </div>
      );
    }

    if (slug === "privacy") {
      return (
        <p className="text-sm opacity-85">
          {policies?.privacyEn ||
            "Your contact and delivery details are used solely to fulfill your order, verify payments, and provide order updates."}
        </p>
      );
    }

    if (slug === "terms") {
      return (
        <p className="text-sm opacity-85">
          {policies?.termsEn ||
            "All product prices, taxes, and shipping fees are confirmed on the server at checkout. Orders are subject to stock availability."}
        </p>
      );
    }

    return (
      <div className="space-y-3 text-sm opacity-85">
        <p>
          <strong>How can I track my order?</strong> Use your Order Number on the{" "}
          <Link
            href={`/store/${encodeURIComponent(params.storeSlug)}/track`}
            className="text-[var(--store-accent,#0877da)] underline"
          >
            Order Tracking page
          </Link>
          .
        </p>
        <p>
          <strong>What payment methods are accepted?</strong> All enabled payment methods (COD,
          Kashier cards, mobile wallets, or manual transfers) are displayed live at checkout.
        </p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-white py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href={`/store/${encodeURIComponent(params.storeSlug)}`}
          className="text-xs font-bold text-[var(--store-accent,#0877da)] hover:underline"
        >
          ← Back to {store?.name || "Store"}
        </Link>
        <article className="rounded-3xl border border-white/10 bg-[var(--color-surface)] p-6 sm:p-8 space-y-4">
          <h1 className="text-2xl font-black">
            {heading.en} <span className="text-base font-bold opacity-60">· {heading.ar}</span>
          </h1>
          {renderBody()}
        </article>
      </div>
    </div>
  );
}
