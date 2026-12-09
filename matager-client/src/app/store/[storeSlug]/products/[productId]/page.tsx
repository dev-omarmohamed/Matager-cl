import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchStorefrontProductServer,
  fetchStorefrontServer,
} from "@/lib/storefront-server";
import {
  normalizeStorefrontPayload,
  normalizeStorefrontProduct,
} from "@/components/storefront/storefront-service";
import { ProductDetailPageClient } from "@/components/storefront/ProductDetailPageClient";

interface PageProps {
  params: { storeSlug: string; productId: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [store, detail] = await Promise.all([
    fetchStorefrontServer(params.storeSlug),
    fetchStorefrontProductServer(params.storeSlug, params.productId),
  ]);
  const prod = detail?.product;
  const storeName = store?.name || "Matager Store";
  if (!prod) {
    return { title: `Product | ${storeName}`, robots: { index: false, follow: false } };
  }

  const title = prod.seoTitle || `${prod.name} | ${storeName}`;
  const description =
    prod.seoDescription ||
    prod.description ||
    `Buy ${prod.name} from ${storeName} for ${prod.effectivePrice} ${prod.currency || "EGP"}.`;
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const canonical = `${siteUrl}/store/${encodeURIComponent(params.storeSlug)}/products/${encodeURIComponent(prod.slug || prod.id)}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      ...(prod.primaryImage ? { images: [{ url: prod.primaryImage, alt: prod.name }] } : {}),
    },
  };
}

export default async function StoreProductDetailPage({ params }: PageProps) {
  const [rawStore, detail] = await Promise.all([
    fetchStorefrontServer(params.storeSlug),
    fetchStorefrontProductServer(params.storeSlug, params.productId),
  ]);

  if (!rawStore || !detail?.product) {
    notFound();
  }

  const store = normalizeStorefrontPayload(rawStore);
  const product = normalizeStorefrontProduct(detail.product, store.id, store.name, store.currency);
  if (!product) notFound();

  const relatedProducts = (detail.relatedProducts || [])
    .map((p) => normalizeStorefrontProduct(p, store.id, store.name, store.currency))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const storeUrl = `${siteUrl}/store/${encodeURIComponent(params.storeSlug)}`;
  const prodUrl = `${storeUrl}/products/${encodeURIComponent(product.slug || product.id)}`;

  const productSchema: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description || product.title,
    image: product.gallery,
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
    offers: {
      "@type": "Offer",
      url: prodUrl,
      priceCurrency: product.currency,
      price: product.price,
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  if (product.ratingAverage && product.reviewCount && product.reviewCount > 0) {
    productSchema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.ratingAverage,
      reviewCount: product.reviewCount,
    };
  }

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: store.name, item: storeUrl },
      { "@type": "ListItem", position: 2, name: product.title, item: prodUrl },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([productSchema, breadcrumbSchema]) }}
      />
      <ProductDetailPageClient
        store={store}
        storeSlug={params.storeSlug}
        product={product}
        initialReviews={detail.reviews as any}
        initialQuestions={detail.questions as any}
        relatedProducts={relatedProducts}
      />
    </>
  );
}
