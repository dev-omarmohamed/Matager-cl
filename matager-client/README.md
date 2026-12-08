# Matager EG — Next.js Frontend (`matager-client`)

Bilingual (**English LTR** / **Arabic RTL**), theme-reactive (**Dark** / **Light**) Next.js 14 App Router presentation layer for the **Matager EG** omnichannel commerce SaaS platform, integrated with `matager-backend` via `/api/v1/*`.

---

## 1. Application Surfaces (Routes)

| Route | Persona | Description |
|---|---|---|
| `/` & `/landing` | Public / Prospects | Marketing landing page, interactive Pricing Calculator, Store Owner & Wholesaler AuthModal, Enterprise & Wholesale lead capture modals |
| `/dashboard` | Store Owner / Staff | 6-section Merchant Console (`#overview`, `#orders`, `#catalog`, `#finance`, `#customers`, `#store`) with live KPIs, inventory, discounts, POS nodes, team roster, ad tracking, and storefront configuration |
| `/cashier` | Cashier / Store Owner | POS Cashier Portal (`CashierAccessGate` + `PosCashierWorkspace`) supporting Email+Password and Employee ID+PIN authentication via `POST /api/v1/auth/cashier/verify` |
| `/storefront` | End Shoppers | Multi-tenant customer storefront with catalog search/filtering, product detail sheet, universal cart dock, validated checkout, and Kashier online payment redirect |
| `/wholesaler` | B2B Wholesalers | Role-guarded B2B Wholesaler Console for managing wholesale catalog pricing tiers and merchant quote inquiries |
| `/admin` | Super Admin | `SUPER_ADMIN`-authenticated Platform Governance Console for tenant store provisioning, status/commission controls, and platform KPIs |

---

## 2. Core Frontend Architecture (`src/`)

```text
src/
├── middleware.ts                # Global security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy)
├── app/
│   ├── layout.tsx               # Root provider stack: ThemeProvider -> LanguageProvider -> AuthProvider -> SmoothScrollProvider
│   ├── page.tsx                 # Re-exports /landing
│   ├── landing/page.tsx         # Marketing landing + Auth & Lead modals
│   ├── dashboard/page.tsx       # Merchant Dashboard (#overview, #orders, #catalog, #finance, #customers, #store)
│   ├── cashier/page.tsx         # POS Cashier Portal
│   ├── storefront/page.tsx      # Public Storefront & Universal Cart / Checkout
│   ├── wholesaler/page.tsx      # B2B Wholesaler Console (role-guarded)
│   └── admin/page.tsx           # Super Admin Governance Console (RBAC: SUPER_ADMIN)
├── context/
│   └── AuthContext.tsx          # Centralized auth state, silent cookie refresh, login/register/logout/verify-email
├── lib/
│   ├── api-client.ts            # Typed HTTP client for NEXT_PUBLIC_API_URL (in-memory JWT, single-flight 401 refresh, multipart uploads)
│   ├── validation.ts            # Centralized bilingual (EN/AR) validators (email, 22 Arab country phones, password, domain, uploads, checkout, admin, discounts)
│   ├── useStoreOwnerData.ts     # Merchant dashboard store state & CRUD mutations integrated with matager-backend
│   ├── i18n.ts                  # Unified dashboard translations (338/338 EN/AR keys) synced with root LanguageProvider
│   └── pricing-calculator.ts    # Interactive plan & POS terminal pricing logic
├── i18n/
│   ├── LanguageContext.tsx      # Root EN/AR locale & <html dir="ltr|rtl"> provider
│   └── translations.ts          # Landing & global translation dictionaries
├── components/
│   ├── auth/                    # AuthModal.tsx, WholesalerSignupWizard.tsx
│   ├── cashier/                 # CashierAccessGate, PosCashierWorkspace, CashierCatalogSection, CashierOrderPanel
│   ├── dashboard/               # TopNav, KpiStrip, OverviewPanel, RecentOrders, InventoryPanel, ProductWizardModal, Discounts, FinancePanel, CustomersPanel, StorefrontConfig, PosNodeManager, TeamRoster, AdTracking
│   ├── landing/                 # LandingHeader, PricingCalculator, EcosystemGrid, HowItWorks, TestimonialsSection, WholesalerCTABanner, LandingFooter
│   ├── modals/                  # WholesaleContactModal, DownloadAppModal
│   └── wholesaler/              # WholesalerTopNav, WholesalerKpiStrip, AddProductDrawer, CatalogManager, InquiryInbox
└── theme/                       # Dark/Light CSS token theme provider & no-flash boot script
```

---

## 3. Authentication & Security Model

- **Zero Private Secrets in Browser:** Only `NEXT_PUBLIC_*` routing/API URLs are present in `.env.local`. All Firebase Admin, Kashier, JWT, Redis, and SMTP secrets live exclusively in `matager-backend/.env`.
- **In-Memory JWT + HTTP-Only Cookie:** Access tokens are kept strictly in JavaScript memory inside `src/lib/api-client.ts` and refreshed transparently via `POST /api/v1/auth/refresh` using `credentials: "include"`.
- **No Client-Side Auth Bypasses:** `/admin`, `/wholesaler`, `/cashier`, and `AuthModal` all authenticate directly against `matager-backend` and enforce server-verified roles.

---

## 4. Internationalization (i18n) & Design System

- **Unified Locale Provider:** `LanguageProvider` in `RootLayout` is the single source of truth for `en` (`ltr`) and `ar` (`rtl`). `useDashboardLanguage()` delegates directly to it so every route—including `/storefront`, `/dashboard`, `/wholesaler`, and `/landing`—switches language and direction live.
- **Typography:** English uses `Josefin Sans` + `Poiret One`; Arabic uses `El Messiri` + `Cairo` with zero letter-spacing enforcement.
- **Key Parity Verification:** `npm test` runs `scripts/test-i18n-keys.js` to enforce 100% EN/AR dictionary key parity (`338/338`).

---

## 5. Environment Configuration

Copy `.env.example` to `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_LANDING_URL=/
NEXT_PUBLIC_DASHBOARD_URL=/dashboard
NEXT_PUBLIC_STOREFRONT_URL=/storefront
NEXT_PUBLIC_CASHIER_URL=/cashier
NEXT_PUBLIC_SUPER_ADMIN_URL=/admin
```

---

## 6. Setup, Running & Testing

```bash
# Install dependencies
npm install

# Development server (http://localhost:3000)
npm run dev

# Type-checking
npm run typecheck

# ESLint check
npm run lint

# i18n EN/AR key parity test
npm test

# Production build & start
npm run build
npm run start
```
