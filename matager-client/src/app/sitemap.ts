import type { MetadataRoute } from "next";
import { fetchPublicStoresServer, fetchStorefrontServer } from "@/lib/storefront-server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  const entries: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];

  const stores = await fetchPublicStoresServer();
  for (const s of stores.slice(0, 50)) {
    const slug = String(s.subdomain || s.id).split(".")[0];
    if (!slug) continue;
    const storeUrl = `${siteUrl}/store/${encodeURIComponent(slug)}`;
    entries.push({
      url: storeUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    });

    const full = await fetchStorefrontServer(slug);
    const products = Array.isArray(full?.products) ? full.products : [];
    for (const p of products.slice(0, 100)) {
      if (!p?.id) continue;
      entries.push({
        url: `${storeUrl}/products/${encodeURIComponent(p.slug || p.id)}`,
        lastModified: p.createdAt ? new Date(p.createdAt) : new Date(),
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
  }

  return entries;
}
