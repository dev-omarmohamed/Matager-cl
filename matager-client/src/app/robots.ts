import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://matager.eg").replace(/\/+$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/store/"],
        disallow: [
          "/dashboard",
          "/admin",
          "/cashier",
          "/wholesaler",
          "/api/",
          "/store/*/account",
          "/store/*/track",
          "/store/*/checkout",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
