import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Matager EG — Commerce & Wireless Scanner",
    short_name: "Matager EG",
    description: "Multi-tenant POS, Inventory & Wireless Barcode/QR Scanner for Matager EG merchants.",
    start_url: "/scanner",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#0f172a",
    orientation: "portrait",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "64x64 32x32 24x24 16x16",
        type: "image/x-icon",
      },
    ],
  };
}
