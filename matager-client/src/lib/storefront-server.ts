/**
 * Server-side Storefront Data Fetchers (for Next.js App Router SSR, generateMetadata & sitemap)
 */

const SERVER_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

async function serverFetchJson<T>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${SERVER_API_BASE}${path}`, {
      next: { revalidate },
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
  } catch {
    return null;
  }
}

export async function fetchPublicStoresServer() {
  return (await serverFetchJson<Array<Record<string, any>>>("/stores/public", 120)) || [];
}

export async function fetchStorefrontServer(storeKey: string) {
  if (!storeKey) return null;
  return serverFetchJson<Record<string, any>>(
    `/stores/public/${encodeURIComponent(storeKey)}`,
    60,
  );
}

export async function fetchStorefrontProductServer(storeKey: string, productIdOrSlug: string) {
  if (!storeKey || !productIdOrSlug) return null;
  return serverFetchJson<{
    product: Record<string, any>;
    reviews: Array<Record<string, any>>;
    questions: Array<Record<string, any>>;
    relatedProducts: Array<Record<string, any>>;
  }>(
    `/storefront/${encodeURIComponent(storeKey)}/products/${encodeURIComponent(productIdOrSlug)}`,
    60,
  );
}
