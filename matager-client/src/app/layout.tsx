import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { SITE_CONFIG } from "@/config/site";
import { ThemeProvider, noFlashScript } from "@/theme";
import { LanguageProvider } from "@/i18n";
import {
  LOCALE_COOKIE_NAME,
  getLocaleDirection,
  resolveLocale,
} from "@/i18n/locale";
import { AuthProvider } from "@/context/AuthContext";
import { SmoothScrollProvider } from "@/components/layout/SmoothScrollProvider";

export const metadata: Metadata = {
  title: `${SITE_CONFIG.name} — Omnichannel Commerce Platform`,
  description:
    "Unified commerce infrastructure for merchants, retail chains, and B2B wholesalers. Storefronts, POS terminals, instant payments, inventory, and real-time financial operations in one workspace.",
  icons: {
    icon: [
      { url: "/icon.svg?v=2", type: "image/svg+xml" },
      { url: "/favicon.png?v=2", type: "image/png" },
      { url: "/favicon.ico?v=2", type: "image/x-icon" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: "/favicon.png?v=2",
  },
  openGraph: {
    title: `${SITE_CONFIG.name} — Omnichannel Commerce Platform`,
    description:
      "Unified commerce infrastructure for merchants, retail chains, and B2B wholesalers.",
    siteName: SITE_CONFIG.name,
    locale: "en_US",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "black",
};

/**
 * Root Next.js App Router Layout
 *
 * Provider hierarchy (outer -> inner):
 * 1. `ThemeProvider` — dark/light CSS token switcher with no-flash boot script
 * 2. `LanguageProvider` — single source of truth for EN/AR locale & `ltr`/`rtl` document direction
 * 3. `AuthProvider` — silent JWT session hydration & RBAC context backed by `matager-backend`
 * 4. `SmoothScrollProvider` — Lenis smooth scrolling for marketing surfaces
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = cookies();
  const initialLocale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE_NAME)?.value
  );
  const initialDir = getLocaleDirection(initialLocale);

  return (
    <html
      lang={initialLocale}
      dir={initialDir}
      data-theme="dark"
      className="dark"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
        <script
          id="no-flash-script"
          dangerouslySetInnerHTML={{ __html: noFlashScript }}
        />
        <link rel="icon" type="image/svg+xml" href="/icon.svg?v=2" />
        <link rel="icon" type="image/png" sizes="256x256" href="/favicon.png?v=2" />
        <link rel="icon" type="image/x-icon" href="/favicon.ico?v=2" />
        <link rel="shortcut icon" href="/favicon.ico?v=2" />
        <link rel="apple-touch-icon" href="/favicon.png?v=2" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" />
      </head>
      <body className="font-ui bg-[var(--color-canvas)] text-[var(--color-text-primary)] antialiased transition-colors duration-200">
        <ThemeProvider defaultTheme="dark">
          <LanguageProvider defaultLocale={initialLocale}>
            <AuthProvider>
              <SmoothScrollProvider>
                {children}
              </SmoothScrollProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
