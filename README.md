# Matager EG — Backend-First Omnichannel Commerce SaaS

**Matager EG** is a full-stack, multi-tenant omnichannel commerce SaaS platform tailored for merchants, brick-and-mortar retail stores, and B2B wholesalers across **Egypt and the MENA region**. It unifies online storefronts, merchant administration, Point-of-Sale (POS) cashier terminals, a B2B wholesale sourcing marketplace, and platform super-admin governance behind a single **Backend-First** modular monolith.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Repository Structure](#2-repository-structure)
3. [Technology Stack](#3-technology-stack)
4. [Frontend Surfaces & Client Architecture (`matager-client`)](#4-frontend-surfaces--client-architecture-matager-client)
5. [Backend Architecture & API Reference (`matager-backend`)](#5-backend-architecture--api-reference-matager-backend)
6. [Data Persistence, Caching & File Storage](#6-data-persistence-caching--file-storage)
7. [Domain Workflows & Regional Commerce Logic](#7-domain-workflows--regional-commerce-logic)
8. [Authentication, Authorization & Security Architecture](#8-authentication-authorization--security-architecture)
9. [External Integrations](#9-external-integrations)
10. [Environment Variables Reference](#10-environment-variables-reference)
11. [Getting Started & Local Development](#11-getting-started--local-development)
12. [Testing, Scripts & Verification](#12-testing-scripts--verification)
13. [Docker & Production Deployment](#13-docker--production-deployment)
14. [Documentation Index (`docs/`)](#14-documentation-index-docs)

---

## 1. Architecture Overview

Matager EG follows a **Backend-First Modular Monolith** architecture where `matager-backend` (NestJS 10) is the sole central authority for authentication, tenant authorization, pricing, inventory transactions, payment signing/verification, file storage, search, and transactional email. `matager-client` (Next.js 14 App Router) acts as the presentation and interaction layer communicating over `/api/v1/*` with in-memory JWTs and HTTP-only refresh cookies.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                   matager-client (Next.js 14 App Router)                    │
│  Surfaces: /landing  /dashboard  /cashier  /storefront  /wholesaler  /admin │
│  • AuthContext (in-memory JWT + HTTP-only refresh cookie)                   │
│  • api-client.ts (single-flight 401 refresh, envelope unwrap, uploads)      │
│  • Bilingual EN/AR (SSR cookie + RTL), Dark/Light theme, BroadcastChannel   │
└─────────────────────────────────────┬───────────────────────────────────────┘
                                      │ HTTPS / JSON (/api/v1/*)
                                      │ + HttpOnly Cookie (matager_refresh_token)
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│               matager-backend (NestJS 10.4 Modular Monolith)                │
│  Pipeline: Helmet → CORS → CookieParser → ValidationPipe → ThrottlerGuard   │
│            → JwtAuthGuard → RolesGuard → StoreAccessGuard → Transform/Error │
│  19 Modules: Firebase, Cache, Mail, Health, Auth, Stores, Catalog, Orders,  │
│              Pos, Discounts, Team, Wholesalers, Payments, Storage,          │
│              Tracking, Subscriptions, Requests, Search, Admin               │
└───┬────────────────────┬────────────────────┬────────────────────┬──────────┘
    │                    │                    │                    │
    ▼                    ▼                    ▼                    ▼
┌────────────────┐ ┌──────────────┐ ┌──────────────────┐ ┌────────────────────┐
│ Firebase Admin │ │   Redis 7    │ │ Kashier Gateway  │ │ Dual Email Engine  │
│ • Auth IdP     │ │ • ioredis    │ │ • HPP HMAC-SHA256│ │ • Nodemailer SMTP  │
│ • Firestore    │ │ • Caching    │ │ • Webhooks       │ │ • Resend API       │
│   (RTDB fb*)   │ │ • Rate Limit │ │ • Deduplication  │ │   (auto-fallback)  │
│ • Cloud Storage│ │ • Map fb*    │ │ • Refunds        │ │ • EN/AR RTL HTML   │
└────────────────┘ └──────────────┘ └──────────────────┘ └────────────────────┘
                                                       (*fb = automatic fallback)
```

### Core Architectural Principles
- **Centralized Authority**: All business rules—plan pricing, catalog pricing, promo validation, VAT, stock decrements, commission calculations, and Kashier HMAC verification—execute exclusively on the server.
- **Strict Tenant Isolation**: Every tenant-scoped endpoint is guarded by `StoreAccessGuard`, resolving stores by `id`, `legacyId`, or `subdomain` and enforcing per-store roles. Client-side Firestore access is locked down with deny-all rules (`allow read, write: if false;`).
- **Graceful Resilience**: Redis automatically degrades to a bounded in-memory `Map` (1,000 entries); Firestore falls back to Firebase Realtime Database (`/matager_backend/*`) if a `(default)` Firestore database is not yet provisioned; SMTP email automatically falls back to the Resend HTTP API.
- **Bilingual & Regional First**: Full English (`en`, LTR) and Arabic (`ar`, RTL) support across UI, validation, and transactional email templates, with built-in MENA currency VAT rates (`EGP`, `SAR`, `AED`, `OMR`, `BHD`, `KWD`, `QAR`).

> **Note on `docs/` Architectural History**: The `docs/` directory contains both **current Era 2 documentation** (reflecting the live Cloud Firestore + Firebase Auth IdP + Kashier + `matager-client` implementation) and **historical Era 1 design drafts** (early PostgreSQL + Prisma + Paymob/Stripe plans under `docs/ARCHITECTURE_DECISIONS/ADR-001..005.md` and older design docs). The live codebase in `matager-backend/` uses **Firebase Admin SDK (Firestore/RTDB/Auth/Storage), Redis 7, and Kashier**—there is no PostgreSQL or Prisma in the codebase.

---

## 2. Repository Structure

```text
Matager-v1/
├── README.md                          # Main project documentation (this file)
├── docs/                              # Architecture, security, integration & audit docs (34 files)
│   ├── ARCHITECTURE.md                # Current Backend-First architecture
│   ├── ARCHITECTURE_DECISIONS.md      # Current ADRs (Firestore, Firebase Auth, Kashier, Storage)
│   ├── API_INTEGRATION_MATRIX.md      # Frontend-to-backend endpoint mapping
│   ├── BUSINESS_WORKFLOWS.md          # End-to-end merchant, POS, storefront, B2B & admin flows
│   ├── FIREBASE_ARCHITECTURE.md       # 26 Firestore collections, rules & composite indexes
│   ├── JWT_LIFECYCLE.md               # Firebase Auth + JWT + rotating refresh cookie lifecycle
│   ├── KASHIER_INTEGRATION.md         # Kashier HPP signing, webhooks & callbacks
│   ├── EMAIL_ARCHITECTURE.md          # Nodemailer SMTP + Resend fallback & 10 lifecycle triggers
│   ├── SEARCH_ARCHITECTURE.md         # Bounded Firestore search endpoints & throttling
│   ├── SECURITY.md                    # OWASP API security hardening & verification matrix
│   ├── ENVIRONMENT_VARIABLES_*.md     # Env var audit & client secret migration reports
│   ├── IMPLEMENTATION_STATUS.md       # Build/test status & remaining production blockers
│   └── ARCHITECTURE_DECISIONS/        # Historical Era 1 ADRs (ADR-001..005)
│
├── matager-backend/                   # NestJS 10.4 Modular Monolith API
│   ├── Dockerfile                     # 3-stage Node 20 Alpine production image (non-root)
│   ├── docker-compose.yml             # Redis 7 + NestJS backend stack
│   ├── firebase.json                  # Rules, indexes & local Auth/Firestore emulators
│   ├── firestore.rules                # Strict backend-only deny-all Firestore rules
│   ├── firestore.indexes.json         # 5 composite indexes (Product, Transaction, etc.)
│   ├── .env.example                   # Full backend environment template
│   ├── package.json                   # Dependencies, scripts & Jest config
│   └── src/
│       ├── main.ts                    # Bootstrap, Helmet, CORS, Cookies, Pipes, Swagger, Static
│       ├── app.module.ts              # Global guards, interceptors, exception filters & 19 modules
│       ├── config/                    # class-validator env schema (`env.validation.ts`)
│       ├── common/                    # Decorators, enums (26 collections, 9 roles), filters,
│       │                              # guards, interceptors, crypto/normalize utils
│       ├── infrastructure/firebase/   # FirebaseAdminService & FirestoreService (Firestore/RTDB)
│       └── modules/                   # 17 feature/infra modules (auth, stores, catalog, orders,
│                                      # pos, discounts, team, wholesalers, payments, storage,
│                                      # tracking, subscriptions, requests, search, admin,
│                                      # cache, mail, health)
│
└── matager-client/                    # Next.js 14 App Router Frontend
    ├── next.config.mjs                # Next.js config (`reactStrictMode`, `swcMinify`, `distDir`)
    ├── tailwind.config.ts             # Tailwind 3.4 config (`darkMode: "class"`)
    ├── playwright.config.ts           # Playwright E2E config (`./e2e`)
    ├── .env.example                   # Public frontend environment template
    ├── public/
    │   └── matager-service.js         # Injectable universal cart & BroadcastChannel POS sync SDK
    ├── scripts/                       # `test-i18n-keys.js`, backfill & verification utilities
    ├── e2e/                           # Playwright E2E specs (`auth.e2e.spec.ts`)
    └── src/
        ├── middleware.ts              # Global security headers (no server-side auth redirects)
        ├── app/                       # App Router surfaces (`/`, `/landing`, `/dashboard`,
        │                              # `/cashier`, `/storefront`, `/wholesaler`, `/admin`,
        │                              # `/reset-password`) & Next.js API route handlers
        ├── components/                # Modular UI components grouped by surface & layout
        ├── context/                   # `AuthContext.tsx` (session hydration, 8 roles, auth actions)
        ├── i18n/                      # `LanguageContext.tsx`, `locale.ts`, `translations.ts`
        ├── theme/                     # `ThemeProvider.tsx`, `noFlashScript.ts`, `tokens.css`
        ├── config/                    # `routes.ts`
        ├── data/                      # `arab-countries.json` (22 countries), `categories.json`
        ├── hooks/                     # `useReducedMotion.ts`, `useDownloadApp.ts`, etc.
        └── lib/                       # `api-client.ts`, `StoreContext.tsx`, `useStoreOwnerData.ts`,
                                       # `validation.ts`, `i18n.ts`, `firebase.ts`, `__tests__/`
```

---

## 3. Technology Stack

### Backend (`matager-backend`)
| Layer | Technology & Version | Purpose |
|---|---|---|
| **Runtime & Language** | Node.js 20 (`node:20-alpine`), TypeScript `^5.7.3` | Strict ES2022 CommonJS compilation |
| **Framework** | NestJS `^10.4.15` (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`) | Modular monolith, DI, Express + Multer |
| **Database & Identity** | `firebase-admin` `^13.10.0` | Firebase Auth IdP, Cloud Firestore (primary), RTDB (fallback), Cloud Storage |
| **Caching & Rate Limits** | `ioredis` `^5.4.2` + Redis 7 (`redis:7-alpine`), `@nestjs/throttler` `^6.2.1` | Caching, distributed IP rate limiting, bounded in-memory fallback |
| **Auth & Security** | `@nestjs/jwt` `^10.2.0`, `passport-jwt` `^4.0.1`, `argon2` `^0.41.1`, `helmet` `^8.0.0`, `cookie-parser` `^1.4.7` | 15m JWTs, HTTP-only refresh cookies, Argon2id PINs, AES-256-GCM, headers |
| **Validation & Docs** | `class-validator` `^0.14.1`, `class-transformer` `^0.5.1`, `@nestjs/swagger` `^7.4.2` | Strict DTO & env validation, OpenAPI 3 / Swagger UI |
| **Payments** | Kashier Payment Gateway (custom `KashierService`) | Hosted Payment Page (HPP) HMAC-SHA256 signing & webhooks |
| **Email** | `nodemailer` `^10.6.4` + Resend HTTP API | Dual-transport transactional bilingual EN/AR emails |
| **Testing** | Jest `^29.7.0`, `ts-jest` `^29.2.5`, `supertest` `^7.0.0`, `firebase-tools` `^13.31.1` | 14 unit & security test suites + local Firebase emulators |

### Frontend (`matager-client`)
| Layer | Technology & Version | Purpose |
|---|---|---|
| **Framework** | Next.js `14.2.24` (App Router), React `^18.3.1`, TypeScript `^5.7.3` | Multi-surface SPA/SSR presentation layer |
| **Styling & Design** | Tailwind CSS `^3.4.17`, `clsx` `^2.1.1`, `tailwind-merge` `^2.6.0` | "Basedash Dark-Obsidian & Precision Terminal" theme |
| **Icons & Typography** | `lucide-react` `^0.475.0`, Bootstrap Icons `1.11.3` (CDN), Google Fonts (`Josefin Sans`, `El Messiri`) | Bilingual Latin & Arabic typography + iconography |
| **Motion & Scrolling** | `framer-motion` `^11.18.2`, `gsap` `^3.15.0`, `@gsap/react` `^2.1.2`, `lenis` `^1.1.20` | ScrollTrigger animations, draggable carousels, smooth scrolling |
| **Firebase Client SDK** | `firebase` `^10.14.1` | Optional RTDB live listeners & Analytics |
| **Testing** | `node:test`, custom i18n parity script, `@playwright/test` `^1.65.2` | Unit tests, EN/AR key parity verification, Chrome E2E tests |

---

## 4. Frontend Surfaces & Client Architecture (`matager-client`)

All routes share a single root layout (`src/app/layout.tsx`) with the provider hierarchy:
`ThemeProvider` → `LanguageProvider` → `AuthProvider` → `SmoothScrollProvider` (Lenis).

### 4.1 Application Surfaces & Routes

| Route | Surface | Access / Guard | Key Capabilities |
|---|---|---|---|
| `/` & `/landing` | **Marketing & Onboarding Portal** | Public | Hero CTA, `SystemShowcaseSection`, `ValuePillars`, `MultiDeviceExperience` (6-device stack), `HowItWorks`, `EcosystemGrid`, `TestimonialsSection`, `IntegrationsGrid`, 5-stop snapping `PricingCalculator`, `WholesalerCTABanner`, `AuthModal` (sign-in + 6-step store owner / 7-step wholesaler signup wizard `WholesalerSignupWizard`), `DownloadAppModal`, `WholesaleContactModal`. Handles `?mode=resetPassword&oobCode=...`, `?auth=signin`, `?auth=signup`. |
| `/dashboard` | **Merchant Admin Console** | `STORE_OWNER`, `MANAGER`, `STOCK_KEEPER`, `FINANCE`, `SUPER_ADMIN` | Global search (`/` shortcut), storefront link, notifications, shared CRUD modal system (`DashboardModalContext`), and sticky hash-synced `SectionBar`:<br>• **`#overview`**: `KpiStrip`, `OverviewPanel` (action hub, plan usage, live visitors)<br>• **`#orders`**: `RecentOrders`, stuck carts, `OrderDetailsModal`<br>• **`#catalog`**: `InventoryPanel` + `ProductWizardModal`, `Discounts` (promo codes, sitewide sales, gift cards), `WholesalerPanel` (B2B supplier directory & quote requests)<br>• **`#finance`**: `FinancePanel` (revenue ledger, payment analytics, payouts/expenses)<br>• **`#customers`**: `CustomersPanel` (customer directory, growth, product reviews)<br>• **`#store`**: `StorefrontConfig` (custom domain, themes, brands, categories, payments, carriers like Bosta/DHL/Aramex, internal fleet), `PosNodeManager`, `TeamRoster`, `AdTracking` (Meta/TikTok/GA4 pixels) |
| `/cashier` | **POS Cashier Terminal** | `CashierAccessGate` (Email/Password or Employee ID + Argon2id Shift PIN) | `PosCashierWorkspace` with `CashierSidebar` (catalog, storefront-only import, held orders, online FastCart orders), `CashierCatalogSection` (barcode scanner keyboard-wedge / SKU / name search, import storefront items to POS), `CashierOrderPanel` (cart, customer attachment, promo codes, `Cash`/`Card`/`Wallet`/`Mada`, tendered/change calculation, printable thermal receipt via `window.print()`). Live sync via `BroadcastChannel("matager_pos_sync")`. |
| `/storefront` | **Multi-Tenant Customer Storefront** | Public (`?storeId=` / `?store=` & `?viewerId=`) | 12-tab dock interface (`hub`, `cart`, `checkout`, `orders`, `favorites`, `notifications`, `search`, `stores`, `categories`, `gallery`, `profile`, `product`): **Universal Multi-Store FastCart** (grouped by store with subtotals), GSAP draggable `InfiniteProductRow` carousels, `ProductDetailSheet`, checkout with `validateStorefrontCheckout`, 4-stop order tracking timeline (`Pending` → `Accepted` → `Shipped` → `Delivered` + cancel/return eligibility), saved addresses, multi-store switcher. |
| `/wholesaler` | **B2B Wholesaler Console** | `WHOLESALER`, `SUPER_ADMIN` | `WholesalerTopNav`, `WholesalerKpiStrip`, `CatalogManager`, `AddProductDrawer` (MOQ + volume price tier editor), `InquiryInbox` (WhatsApp reply & status workflow). |
| `/admin` | **Super Admin Governance Console** | `SUPER_ADMIN` (dedicated login gate) | Platform KPIs (store counts by status, 30d GMV, orders, POS nodes), search & multi-facet filters (status, region, plan), commission rate updates, status toggling, soft deletion, new store provisioning, and one-click impersonation into `/dashboard?storeId=...`. |
| `/reset-password` | **Password Recovery** | Public (`?oobCode=` or `?token=`) | Verifies Firebase `oobCode` via `POST /auth/reset-password/verify` and updates password (min 8 chars) via `POST /auth/reset-password`. |

### 4.2 Client Networking, State & Middleware
- **API Client (`src/lib/api-client.ts`)**:
  - Stores the short-lived JWT access token **strictly in module memory** (never `localStorage` or `sessionStorage`).
  - Sends `credentials: "include"` on every request for the HTTP-only refresh cookie.
  - **Single-Flight Silent Refresh**: On HTTP `401`, deduplicates concurrent refresh calls (`refreshInFlight` → `POST /auth/refresh`), retries the original request once, or invokes `authExpiredHandler()` to wipe client state.
  - Automatically unwraps NestJS `{ success, data, meta }` envelopes, throws typed `ApiError(message, status, code, details)`, and exposes `apiClient.upload(file, { storeId, folder })` for multipart uploads to `POST /uploads`.
- **Auth Context (`src/context/AuthContext.tsx`)**:
  - Silently hydrates on mount (`refreshAccessToken()` → `GET /auth/me`), populating `user`, `ownedStores`, `teamMemberships`, `wholesalerId`, and `activeStoreId`.
  - Exposes `login`, `registerStoreOwner`, `registerWholesaler`, `verifyCashier`, `logout`, `refreshSession`, `resendVerification`, `syncEmailVerification`, and `setActiveStoreId`.
- **Next.js Middleware (`src/middleware.ts`)**:
  - Runs on all non-static routes and injects security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`). Session restoration and role routing are handled client-side via `AuthProvider`.
- **Standalone SDK (`public/matager-service.js`)**:
  - Injectable client script implementing `MatagerCartManager` (`localStorage` key `matager_universal_cart`) and `BroadcastChannel("matager_pos_sync")` for cross-tab cart and POS synchronization.
- **Next.js Route Handlers (`src/app/api/`)**:
  - `POST /api/rtdb/push-store`, `POST /api/storeowner-requests`, and `POST /api/wholesale-requests` (auxiliary/legacy RTDB & lead endpoints; primary auth, store, order, and lead flows target `matager-backend` `/api/v1/*`).

### 4.3 Localization (i18n / RTL), Theming & Accessibility
- **Bilingual EN/AR & RTL**: Root layout reads the `matager-locale` cookie on SSR to emit `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">` without layout shift. Switching language persists to cookie (1-year `SameSite=Lax`) and `localStorage`, playing a 2-phase `LanguageTransitionOverlay`. Dashboard translations (`src/lib/i18n.ts`) maintain 100% EN/AR key parity verified by `npm test`. Regional reference data includes 22 Arab countries (`src/data/arab-countries.json`) and bilingual form validation (`src/lib/validation.ts`).
- **Dark/Light/System Theme**: Inline `<script id="no-flash-script">` (`src/theme/noFlashScript.ts`) applies `data-theme` and `.dark`/`.light` before first paint to prevent FOUC. Design tokens (`src/theme/tokens.css`) feature dark canvas `#000000`, carbon cards `#050607`, electric blue `#0052FF`/`#0083FE`, and mint green `#3fcb7f`.
- **Reduced Motion**: Respected globally in CSS (`@media (prefers-reduced-motion: reduce)`) and via `src/hooks/useReducedMotion.ts`.

---

## 5. Backend Architecture & API Reference (`matager-backend`)

### 5.1 Global HTTP Pipeline (`src/main.ts` & `src/app.module.ts`)
- **Base Prefix**: `/api/v1` (configurable via `API_PREFIX`).
- **OpenAPI / Swagger**: Available at `/api/docs` (auto-enabled when `SWAGGER_ENABLED=true` or `NODE_ENV !== 'production'`, with Bearer Auth support).
- **Security Middleware**: `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`, `cookieParser()`, and allow-listed CORS (`CORS_ORIGINS`, `credentials: true`, allowed headers `Content-Type, Authorization, Idempotency-Key, X-Requested-With`).
- **Global Validation**: `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } })`.
- **Guard Execution Order**: `ThrottlerGuard` (global `120 req / 60s`) → `JwtAuthGuard` (deny-by-default unless `@Public()`) → `RolesGuard` (`@Roles(...)`, `SUPER_ADMIN` bypasses) → Route-level `StoreAccessGuard` (`@StoreRoles(...)`).
- **Standardized Response Envelope (`ResponseTransformInterceptor`)**:
  ```json
  { "success": true, "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 42 } }
  ```
- **Standardized Error Envelope (`GlobalExceptionFilter`)**:
  ```json
  { "success": false, "error": { "code": "CONFLICT", "message": "...", "details": null, "requestId": "...", "timestamp": "..." } }
  ```
  Automatically maps Firebase Auth/Firestore gRPC error codes (`already-exists`/`6` → `409`, `not-found`/`5` → `404`, `permission-denied`/`7` → `403`) without leaking stack traces or internals.

### 5.2 Complete NestJS Module & Endpoint Catalog

All routes below are prefixed with `/api/v1`.

#### 1. `HealthModule` (`src/modules/health/`)
- `GET /health` (`@Public()`): Returns service status (`ok` or `awaiting_firebase_credentials`) and readiness for `firebaseAdmin`, `firebaseStorageEngine` (`firestore` | `realtime_database` | `unconfigured`), `firebaseAuthRest`, `redis`, `kashier`, and `email`.

#### 2. `AuthModule` (`src/modules/auth/`)
- `POST /auth/register` & `POST /auth/register/store-owner` (`@Public()`, `10/min`): Creates Firebase Auth user (`STORE_OWNER` claim), atomically batch-creates `User`, `Store`, flagship `Branch`, 1–25 `PosTerminal`s, and `Subscription` (server-authoritative tier pricing). Deletes Firebase user on Firestore failure (compensation rollback). Sends welcome email and sets HTTP-only refresh cookie.
- `POST /auth/register/wholesaler` (`@Public()`, `10/min`): Creates Firebase Auth user (`WHOLESALER`) + `User` & `Wholesaler` docs with rollback compensation.
- `POST /auth/register/cashier` (Bearer, `10/min`): Provisions store-linked `CASHIER` with Argon2id-hashed 4–8 digit `pinHash` (caller must be `SUPER_ADMIN`, store owner, or active `MANAGER`).
- `POST /auth/login` (`@Public()`, `15/min`): Authenticates via Firebase Identity Toolkit REST API, checks `disabled` and Firestore `status === ACTIVE`, issues JWT + rotating refresh cookie.
- `POST /auth/cashier/verify` (`@Public()`, `15/min`): Dual-mode POS login—**Mode A** (Email + Password + optional Shift PIN) or **Mode B** (Employee ID/Email + Argon2id Shift PIN, issuing a strictly store-scoped `emp:<employeeId>` JWT that cannot escalate privileges).
- `POST /auth/refresh` (`@Public()`): Origin-checked (`CORS_ORIGINS`), rotates HTTP-only `matager_refresh_token` cookie; revokes entire `familyId` on token replay.
- `POST /auth/logout` (`@Public()`): Origin-checked, revokes Firestore refresh token + Firebase Auth refresh tokens, clears cookie.
- `POST /auth/revoke-sessions` (Bearer): Revokes all active Firestore and Firebase Auth sessions for the user.
- `POST /auth/forgot-password` (`@Public()`, `5/min`): Non-enumerating reset link generation + branded email.
- `POST /auth/reset-password/verify` (`@Public()`, `10/min`) & `POST /auth/reset-password` (`@Public()`, `5/min`): Verifies/applies Firebase `oobCode` and revokes all sessions.
- `POST /auth/verify-email` (Bearer) & `POST /auth/resend-verification` (Bearer, `3/min`): Syncs real `emailVerified` status from Firebase Auth (never blindly trusts client) and resends verification email.
- `GET /auth/me` (Bearer): Returns user/employee profile, owned stores, and team memberships (`pinHash` stripped).

#### 3. `StoresModule` (`src/modules/stores/`)
- `GET /stores/public` (`@Public()`): Cached (60s) list of active/trial non-deleted stores.
- `GET /stores/public/:storeKey` (`@Public()`): Cached (60s) storefront profile (lookup by `id`, `legacyId`, or `subdomain`) + visible storefront products (`BOTH` / `STOREFRONT`).
- `GET /stores/:storeId` (`StoreAccessGuard`): Store dashboard overview (store, subscription, branches, revenue, orders, products, unique customers, avg cart value, POS KPIs, active team count).
- `PATCH /stores/:storeId` (`StoreAccessGuard`, `STORE_OWNER`/`MANAGER`): Updates store profile & `storefrontConfig`; invalidates `storefront:*` cache.
- `GET /stores/:storeId/branches` & `POST /stores/:storeId/branches` (`StoreAccessGuard`): List/create store branches.

#### 4. `CatalogModule` (`src/modules/catalog/`)
- `GET /stores/:storeId/products` (`StoreAccessGuard`): Paginated products with `category`, `channel` (`pos`, `storefront`, `storefront_only`), and `search` (name/SKU/brand) filters.
- `POST /stores/:storeId/products` (`STORE_OWNER`/`MANAGER`/`STOCK_KEEPER`): Creates product (variants, bundles, promo discount %, `sellingChannel`, `hidePrice`, `askForPrice`, drafts); invalidates `storefront:*` cache.
- `PATCH /stores/:storeId/products/:productId`: Updates product.
- `POST /stores/:storeId/products/:productId/import-to-pos`: Promotes storefront product to `sellingChannel = 'BOTH'`.
- `DELETE /stores/:storeId/products/:productId`: Soft-deletes (`deletedAt`, `isActive: false`).

#### 5. `OrdersModule` (`src/modules/orders/`)
- `GET /stores/:storeId/orders` (`StoreAccessGuard`): Paginated orders filtered by `status`, `channel`, `search`.
- `GET /stores/:storeId/orders/customers` (`StoreAccessGuard`): Aggregated customer ledger derived from store transactions.
- `GET /stores/:storeId/orders/:orderId` (`StoreAccessGuard`): Fetch by ID or `orderNumber`.
- `POST /stores/:storeId/orders/storefront` (`@Public()`): Public online checkout (`ONLINE`, `PENDING`, server-authoritative pricing & atomic stock decrement).
- `POST /stores/:storeId/orders/pos` (`StoreAccessGuard`): POS checkout (`POS`, `COMPLETED`, `paymentStatus: CAPTURED`).
- `PATCH /stores/:storeId/orders/:orderId/status` (`STORE_OWNER`/`MANAGER`/`CASHIER`): State-machine transitions; entering `CANCELLED`/`RETURNED` atomically restocks inventory and reverses KPIs.
- `DELETE /stores/:storeId/orders/:orderId` (`STORE_OWNER`/`MANAGER`): Deletes order document.
- `GET /orders/track/:orderNumber` (`@Public()`): PII-sanitized public order tracker (strips `customerEmail`, `customerPhone`, `shippingAddress`).

#### 6. `PosModule` (`src/modules/pos/`)
- `GET / POST / PATCH / DELETE /stores/:storeId/pos/terminals` (`StoreAccessGuard`): Manage POS terminals (`pinHash` Argon2id-hashed and never returned).
- `GET /stores/:storeId/pos/shifts`: List shift history.
- `POST /stores/:storeId/pos/shifts/open`: Opens shift with `openingFloat`.
- `POST /stores/:storeId/pos/shifts/:shiftId/close`: Sums cash transactions, computes `expectedCash = openingFloat + cashTotal` and `variance = closingFloat - expectedCash`, marks `CLOSED`.

#### 7. `DiscountsModule` (`src/modules/discounts/`)
- `GET / POST / PATCH / DELETE /stores/:storeId/discounts` (`StoreAccessGuard`): Manage promo codes (`PERCENTAGE`, `FIXED_AMOUNT`, `FREE_SHIPPING`).
- `POST /stores/:storeId/discounts/validate` (`@Public()`): Validates active status, expiry, `usageLimit`, `minOrderAmount`, `maxDiscountAmount` and previews `discountAmount`.

#### 8. `TeamModule` (`src/modules/team/`)
- `GET / POST / PATCH / DELETE /stores/:storeId/team` (`StoreAccessGuard`): Manage `Employee` records (role, permissions, shift, POS node scope, status, Argon2id PIN; returns `hasPin: boolean` instead of `pinHash`). Optionally creates Firebase Auth + `User` doc when a password is supplied.

#### 9. `WholesalersModule` (`src/modules/wholesalers/`)
- `GET /wholesalers?storeId=...` (Bearer): Lists active wholesalers + products; filters by `store.linkedWholesalers` allow-list or matching `store.category`.
- `GET / PATCH /wholesalers/:wholesalerId` (Bearer): View/update wholesaler profile.
- `POST / DELETE /wholesalers/:wholesalerId/products` (Bearer): Upsert/delete wholesale products (enforces strictly ascending `minQty` and strictly descending `price` tiers).
- `POST /wholesalers/inquiries` (Bearer): Submits B2B quote inquiry; verifies caller belongs to `dto.storeId` (IDOR check), enforces `qty >= moq`, computes `offeredPrice` server-side from volume tiers, and emails the wholesaler.
- `GET /wholesalers/inquiries/store/:storeId` (`StoreAccessGuard`) & `GET /wholesalers/:wholesalerId/inquiries` (Bearer): View sent/received inquiries.
- `PATCH /wholesalers/inquiries/:inquiryId/status` (Bearer): Transitions `NEW` → `QUOTED` → `ACCEPTED` / `DECLINED`.

#### 10. `PaymentsModule` (`src/modules/payments/`)
- `POST /payments/initiate` (`@Public()`): Initiates `KASHIER` or `CASH` payment with `Idempotency-Key` deduplication, `redirectUrl` allow-list check (Open Redirect protection), and signed Kashier HPP URL.
- `POST /payments/webhooks/kashier` (`@Public()`): Verifies `x-kashier-signature` (HMAC-SHA256 + `timingSafeEqual`), checks amount/currency, deduplicates via `PaymentWebhookEvent` inside `runTransaction`, and atomically updates `Payment` + `Transaction`.
- `GET /payments/callbacks/kashier` (`@Public()`): Verifies redirect query HMAC-SHA256 signature and returns server-verified Firestore status (never marks paid on redirect alone).
- `GET /payments/:paymentId` (Bearer) & `GET /payments/store/:storeId` (`StoreAccessGuard`): Payment details (with IDOR store-membership verification) and store payment/payout ledger.
- `POST /payments/:paymentId/refund` (`SUPER_ADMIN`/`STORE_OWNER`/`MANAGER`/`FINANCE`): Verifies store access & `CAPTURED` state; atomically marks payment `REFUNDED`, order `RETURNED`, restocks products, and reverses store KPIs.

#### 11. `StorageModule` (`src/modules/storage/`)
- `POST /uploads?storeId=&folder=` (Bearer): Multipart file upload (`FileInterceptor`, max 15MB multer / `MAX_UPLOAD_SIZE_MB` default 10MB), magic-byte MIME validation (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), tenant check, Firebase Cloud Storage or local `./uploads` persistence, `StoredFile` metadata record.
- `GET /uploads/:fileId/signed-url` (Bearer): Generates 5-minute signed URL (GCS or HMAC-SHA256 local) after ownership verification for private files.
- `DELETE /uploads/:fileId` (Bearer): Deletes file from storage and Firestore (uploader or `SUPER_ADMIN`).

#### 12. `TrackingModule` (`src/modules/tracking/`)
- `GET / POST / PATCH / DELETE /stores/:storeId/tracking` (`StoreAccessGuard`): Manages Meta, TikTok, and GA4 ad tracking pixels. Server-side CAPI `accessToken` is encrypted at rest using **AES-256-GCM** (`accessTokenEncrypted`) and masked in responses as `hasAccessToken: boolean`.

#### 13. `SubscriptionsModule` (`src/modules/subscriptions/`)
- `GET /subscriptions/plans` (`@Public()`): Cached (1h) subscription plans from Firestore or 5 `DEFAULT_PLANS`.
- `POST /subscriptions/calculate` (`@Public()`): Server-authoritative subscription & POS pricing calculator.
- `GET /subscriptions/store/:storeId` (`StoreAccessGuard`): Store subscription history.

#### 14. `RequestsModule` (`src/modules/requests/`)
- `POST /requests/storeowners` (`@Public()`): Enterprise (550+ products) lead capture with honeypot, Redis IP rate limit (`5 req / 15m`), Firestore `LeadRequest` persistence, and ops email alert.
- `POST /requests/wholesalers` (`@Public()`): Wholesale partner lead capture with honeypot, IP rate limit (`5 req / 15m`), Egyptian/international phone regex validation, optional `WHOLESALE_WEBHOOK_URL` dispatch, and ops email alert.

#### 15. `SearchModule` (`src/modules/search/`)
- Throttled globally to **`60 req / min`**, bounded to max 250 Firestore docs per scan and max 50 items/page:
  - `GET /search?q=&storeId=` (`@Public()`): Combined product & category search.
  - `GET /products/search` (`@Public()`): Filter by `q`, `storeId`, `category`, `channel`, `minPrice`, `maxPrice`, `sortBy` (`price_asc`, `price_desc`, `newest`), `page`, `limit`.
  - `GET /categories/search?q=&storeId=` (`@Public()`): Unique active product categories.
  - `GET /stores/:storeId/orders/search` (`StoreAccessGuard`): Store-scoped order search.

#### 16. `AdminModule` (`src/modules/admin/`) — `@Roles(UserRole.SUPER_ADMIN)`
- `GET /admin/overview`: Platform-wide KPIs (total/active/trial/pending/suspended stores, GMV, orders, POS nodes, pending leads).
- `GET /admin/stores` & `POST /admin/stores`: Filterable store directory (`status`, `country`, `plan`, `search`) and new store provisioning.
- `PATCH /admin/stores/:storeId/status`: Updates store status, writes immutable `AuditLog`, and emails store owner.
- `PATCH /admin/stores/:storeId/commission`: Updates commission rate (`0–50%`) + `AuditLog`.
- `DELETE /admin/stores/:storeId`: Soft-deletes store (`deletedAt`, `SUSPENDED`) + `AuditLog`.
- `GET /admin/requests`, `GET /admin/audit-logs`, `GET /admin/feature-flags`, `PATCH /admin/feature-flags/:id` (toggle `isEnabled` & `rolloutPercentage` `0–100`).

#### 17–19. Global Infrastructure Modules
- **`FirebaseModule`** (`@Global()`): `FirebaseAdminService` + `FirestoreService`.
- **`CacheModule`** (`@Global()`): `CacheService` (Redis `ioredis` + bounded in-memory `Map` fallback + distributed rate limiter).
- **`MailModule`** (`src/modules/mail/`): `MailService` + `MailTemplates` (Nodemailer SMTP + Resend API fallback + bilingual EN/AR RTL templates).

---

## 6. Data Persistence, Caching & File Storage

### 6.1 Cloud Firestore & Automatic RTDB Fallback
`FirestoreService` abstracts `getById`, `set`, `create`, `update`, `delete`, `query`, `findOne`, `runTransaction`, and `batch` across:
1. **Cloud Firestore** (primary production database).
2. **Firebase Realtime Database Fallback** (`/matager_backend/<collection>/<docId>`) — automatically activated at startup if the `(default)` Firestore database is not provisioned and `FIREBASE_DATABASE_URL` is configured.
3. **In-Memory Store** — used *strictly* in non-production Auth-Emulator-only testing (`FIREBASE_AUTH_EMULATOR_HOST` without `FIRESTORE_EMULATOR_HOST`; emulators are hard-blocked when `NODE_ENV=production`).

#### 26 Canonical Firestore Collections (`FIRESTORE_COLLECTIONS`)
| Domain | Collections |
|---|---|
| **Identity & Auth** | `User`, `RefreshToken`, `Employee` |
| **Tenants & POS** | `Store`, `Branch`, `PosTerminal`, `Shift` |
| **Catalog & Promos** | `Category`, `Product`, `PromoCode`, `PromoCodeRedemption` |
| **Orders & Payments** | `Transaction`, `TransactionItem`, `Payment`, `PaymentWebhookEvent`, `Payout` |
| **Billing & B2B** | `SubscriptionPlan`, `Subscription`, `Wholesaler`, `WholesalerProduct`, `WholesalerInquiry` |
| **Platform & Assets** | `AdTrackingPixel`, `StoredFile`, `LeadRequest`, `FeatureFlag`, `AuditLog` |

#### Composite Indexes (`matager-backend/firestore.indexes.json`)
- `Product`: `(storeId ASC, category ASC, createdAt DESC)`
- `Transaction`: `(storeId ASC, status ASC, createdAt DESC)`
- `Employee`: `(storeId ASC, userId ASC)`
- `PromoCode`: `(storeId ASC, code ASC)`
- `Payment`: `(storeId ASC, createdAt DESC)`

#### Security Rules (`matager-backend/firestore.rules`)
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### 6.2 Redis Caching & Distributed Rate Limiting
- **Connection**: `ioredis` (`maxRetriesPerRequest: 2`, `enableReadyCheck: true`, `lazyConnect: true`). Disabled automatically in `NODE_ENV=test` or when `REDIS_ENABLED=false`.
- **Fallback**: Bounded in-memory `Map` (max 1,000 entries, FIFO eviction) if Redis is unavailable.
- **Non-blocking Invalidation**: `delByPrefix` uses cursor-based Redis `SCAN` (never blocking `KEYS`).
- **Key Namespaces & TTLs**:
  - `storefront:public:stores` & `storefront:store:<key>` — `60s`
  - `subscriptions:plans:v1` — `3600s` (1 hour)
  - `mail:dedup:<key>` — `60s–300s`
  - `rl:storeowner_req:<ip>` & `rl:wholesale_req:<ip>` — `5 requests / 900s` (15 min)
- *Financial and inventory records are never served from cache as a source of truth.*

### 6.3 File Storage & CDN
- **Drivers**: `STORAGE_DRIVER=firebase` (Firebase Cloud Storage bucket) or `STORAGE_DRIVER=local` (`STORAGE_LOCAL_DIR`, served at `/uploads/*` with `Cache-Control: public, max-age=31536000, immutable`).
- **Validation**: Enforces `MAX_UPLOAD_SIZE_MB` (default `10 MB`), sanitizes object keys (`<tenant>/<folder>/<timestamp>-<random><ext>`), blocks path traversal, and validates **file magic bytes** against allowed types (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`).

---

## 7. Domain Workflows & Regional Commerce Logic

### 7.1 Regional Currencies & VAT Rates
VAT is computed server-side using `store.taxRate` if configured, or automatic regional defaults:
| Currency | Region | Default VAT Rate |
|---|---|---|
| `EGP` | Egypt (default) | **14%** |
| `SAR` | Saudi Arabia | **15%** |
| `AED`, `OMR`, `BHD` | UAE, Oman, Bahrain | **5%** |
| `KWD`, `QAR` | Kuwait, Qatar | **0%** |

### 7.2 Subscription Plans & Pricing Calculator
- **5 Catalog Tiers (`DEFAULT_PLANS`)**: `tier_1` (170 EGP/mo) through `tier_5` (1,500 EGP/mo, includes 2 free POS terminals). Merchants with **550+ products** are routed to Enterprise lead capture (`POST /requests/storeowners`).
- **POS Pricing**: Additional POS terminals at `150 EGP/mo` each; **POS-only mode** at `200 EGP/mo` per terminal (`posCount` capped at `1–25`).
- **Annual Billing**: Automatic **10% yearly discount**.
- **Server-Authoritative Registration**: Store owner onboarding computes `tierPrice` server-side (`starter=570`, `pro/growth=980`, `enterprise=1650`) and ignores client-tampered prices.

### 7.3 Order Transaction & State Machine
- **Atomic Checkout (`runTransaction`)**:
  1. Looks up authoritative catalog prices on `ONLINE` orders (rejecting client-supplied `unitPrice` for unknown items and applying product `promoDiscountPercent`).
  2. Aggregates quantities across duplicate `productId` lines before checking stock to prevent overselling.
  3. Re-verifies promo code eligibility and increments `usedCount` inside the transaction.
  4. Calculates VAT, `commissionEarned` (`store.commissionRate`, default `5%`), and `gatewayFee` (`0` for cash, `1.5%` otherwise).
  5. Atomically decrements product `stockQty`, increments store `orders30d`/`gmv30d`, and increments POS terminal `todayOrders`/`todaySales`.
- **State Machine**: `PENDING` → `ACCEPTED` → `SHIPPED` → `DELIVERED`. Terminal states `CANCELLED` and `RETURNED` cannot revert to active states; transitioning into them atomically restocks inventory, reverses `orders30d`/`gmv30d`, and sets `paymentStatus = REFUNDED` on `RETURNED`.

---

## 8. Authentication, Authorization & Security Architecture

### 8.1 Coordinated Firebase Auth + Backend JWT Lifecycle
1. **Identity Provider**: Firebase Auth handles user creation, custom `role` claims, password verification (Identity Toolkit REST API `accounts:signInWithPassword`), password reset `oobCode`s, and email verification.
2. **Access Token**: Short-lived **15-minute JWT** (`JWT_ACCESS_SECRET`, `iss`, `aud`) kept **in frontend memory only**. Every authenticated request re-verifies account `ACTIVE` status against Firestore.
3. **Refresh Token**: 48-byte random `base64url` opaque token stored **SHA-256 hashed** in Firestore `RefreshToken` with a `familyId` and delivered in an `HttpOnly; SameSite=Lax` cookie (`matager_refresh_token`, `Secure` in production, scoped to `/api/v1/auth`).
4. **Replay Detection & Revocation**: Replaying a previously rotated refresh token immediately revokes the entire `familyId`. Logout, password reset, and `/auth/revoke-sessions` revoke Firestore refresh tokens AND call `admin.auth().revokeRefreshTokens(uid)`.
5. **CSRF Protection**: `/auth/refresh` and `/auth/logout` validate the request `Origin` header against `CORS_ORIGINS`.

### 8.2 RBAC Roles (`UserRole` Enum — 9 Roles)
| Role | Scope & Access |
|---|---|
| `SUPER_ADMIN` | Full platform governance (`/admin`), bypasses `RolesGuard` & `StoreAccessGuard`, can inspect any store |
| `SUPPORT` | Platform support role |
| `FINANCE` | Financial read & payment refund authorization |
| `STORE_OWNER` | Full ownership of owned store(s) in `/dashboard`, `/cashier`, team/POS/settings management |
| `MANAGER` | Store operations, catalog, orders, discounts, team, tracking, refunds |
| `CASHIER` | POS terminal checkout, shifts, order status updates (supports scoped `emp:<id>` PIN sessions) |
| `STOCK_KEEPER` | Catalog & inventory CRUD, storefront-to-POS product import |
| `WHOLESALER` | B2B Wholesaler Console (`/wholesaler`), wholesale catalog & quote inquiry inbox |
| `CUSTOMER` | Storefront shopping, checkout, order tracking |

### 8.3 Cryptography & Security Hardening Summary
- **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`) for POS cashier/terminal PINs.
- **AES-256-GCM** (12-byte random IV + auth tag) for encrypting Ad Tracking CAPI tokens at rest (`ENCRYPTION_KEY`).
- **HMAC-SHA256** (`crypto.timingSafeEqual`) for Kashier HPP order hashes, Kashier webhooks/callbacks, and local signed file URLs.
- **OWASP API Hardening**: BOLA/IDOR checks on payments, refunds, private signed URLs, and wholesale inquiries; Open Redirect protection on `redirectUrl`; PII stripping on public order tracking; strict magic-byte upload validation; honeypot + distributed IP rate limiting on public lead forms.

---

## 9. External Integrations

### 9.1 Kashier Payment Gateway
- **Canonical HPP Order Hash**:
  ```text
  HMAC-SHA256("/?payment=${merchantId}.${merchantOrderId}.${amount.toFixed(2)}.${currency}[.${customerReference}]", KASHIER_API_KEY)
  ```
- **Checkout Initiation (`POST /api/v1/payments/initiate`)**: Supports `Idempotency-Key`, validates `redirectUrl` against `FRONTEND_URL`/`CORS_ORIGINS`, persists a `PENDING` `Payment`, and returns a signed `https://checkout.kashier.io/...` URL.
- **Webhook (`POST /api/v1/payments/webhooks/kashier`)**: Verifies `x-kashier-signature` over sorted `data.signatureKeys` using `timingSafeEqual`, validates amount (`±0.01`) & currency against Firestore, deduplicates via `PaymentWebhookEvent` inside `runTransaction`, and atomically transitions `Payment` + `Transaction`.
- **Browser Redirect Callback (`GET /api/v1/payments/callbacks/kashier`)**: Verifies query signature and reports server-verified Firestore status (never trusts a browser redirect alone to mark an order paid).

### 9.2 Dual-Transport Transactional Email (`MailModule`)
- **Primary**: Nodemailer SMTP (`MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`).
- **Automatic Fallback**: Resend HTTP API (`https://api.resend.com/emails` via `RESEND_API_KEY`).
- **Safety**: Recipient validation, `CacheService` deduplication (`mail:dedup:<key>`), HTML XSS escaping, bilingual EN/AR RTL HTML + plain-text templates, fire-and-forget non-blocking execution, and live status reporting in `GET /api/v1/health`.
- **10 Wired Triggers**: Store owner welcome, wholesaler welcome, cashier welcome, email verification resend, password reset, order confirmation, order status update, admin store status change, B2B wholesale inquiry alert, and enterprise/wholesale lead notifications (`LEADS_NOTIFICATION_EMAIL`).

### 9.3 Ad Tracking & Webhooks
- **Ad Pixels (`TrackingModule`)**: Supports Meta, TikTok, and GA4 pixels with encrypted CAPI tokens.
- **Wholesale CRM Webhook**: Optional `WHOLESALE_WEBHOOK_URL` receives JSON POST notifications on new wholesale lead submissions.

---

## 10. Environment Variables Reference

### 10.1 Backend (`matager-backend/.env`)
Validated at boot via `src/config/env.validation.ts`. Only `JWT_ACCESS_SECRET` (`>= 24 chars`) is strictly required to boot; all other services degrade gracefully or report unconfigured status in `/api/v1/health`.

| Category | Variable | Default | Description |
|---|---|---|---|
| **Server & HTTP** | `NODE_ENV` | `development` | `development \| production \| test \| staging` |
| | `PORT` | `4000` | HTTP server port |
| | `API_PREFIX` | `api/v1` | Global API route prefix |
| | `SWAGGER_ENABLED` | *(auto in dev)* | Enable `/api/docs` (`true \| false`) |
| | `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed browser origins |
| | `FRONTEND_URL` | `http://localhost:3000` | Base URL for email CTAs, reset links, Kashier redirects |
| **Auth & Crypto** | `JWT_ACCESS_SECRET` | **REQUIRED** | Min 24 chars (32+ random bytes recommended) |
| | `JWT_REFRESH_SECRET` | *(optional)* | Reserved for refresh crypto operations |
| | `JWT_ISSUER` | `matager-eg-api` | JWT `iss` claim |
| | `JWT_AUDIENCE` | `matager-eg-web` | JWT `aud` claim |
| | `JWT_ACCESS_TTL` | `15m` | Access token lifetime |
| | `JWT_REFRESH_TTL_DAYS` | `30` | Refresh cookie lifetime in days |
| | `COOKIE_SECURE` | *(true in prod)* | Force `Secure` cookie attribute |
| | `COOKIE_DOMAIN` | *(optional)* | Optional cookie domain scope |
| | `ENCRYPTION_KEY` | *(optional)* | 64-char hex (32 bytes) for AES-256-GCM CAPI tokens |
| **Firebase Admin** | `FIREBASE_PROJECT_ID` | *(optional)* | Firebase project ID |
| | `FIREBASE_WEB_API_KEY` | *(optional)* | Firebase Web API key for Identity Toolkit REST calls |
| | `FIREBASE_CLIENT_EMAIL` | *(optional)* | Service account email (required for live Firebase) |
| | `FIREBASE_PRIVATE_KEY` | *(optional)* | Service account PEM private key (escaped `\n`) |
| | `FIREBASE_SERVICE_ACCOUNT_JSON` | *(optional)* | Alternative single-JSON service account string |
| | `FIREBASE_DATABASE_URL` | *(optional)* | RTDB URL (enables automatic RTDB fallback) |
| | `FIREBASE_STORAGE_BUCKET` | *(optional)* | Firebase Cloud Storage bucket |
| | `FIREBASE_AUTH_EMULATOR_HOST` | *(optional)* | Local Auth emulator (e.g. `127.0.0.1:9099`, ignored in prod) |
| | `FIRESTORE_EMULATOR_HOST` | *(optional)* | Local Firestore emulator (e.g. `127.0.0.1:8080`, ignored in prod) |
| **Kashier** | `KASHIER_MERCHANT_ID` | *(optional)* | Kashier Merchant ID (`MID-XXXXX-XXX`) |
| | `KASHIER_API_KEY` | *(optional)* | Kashier Payment API key (HMAC-SHA256 signing) |
| | `KASHIER_SECRET_KEY` | *(optional)* | Kashier server-to-server secret key |
| | `KASHIER_API_BASE_URL` | `https://test-api.kashier.io` | Kashier API base URL |
| | `KASHIER_CHECKOUT_URL` | `https://checkout.kashier.io` | Kashier HPP base URL |
| | `KASHIER_MODE` | `test` | `test \| live` |
| | `KASHIER_WEBHOOK_URL` | *(optional)* | Public HTTPS webhook receiver URL |
| **Redis** | `REDIS_URL` | `redis://localhost:6379` | Redis connection URI |
| | `REDIS_ENABLED` | `true` | Toggle Redis (`true \| false`) |
| **Storage & CDN** | `STORAGE_DRIVER` | `firebase` | `firebase \| local` |
| | `STORAGE_LOCAL_DIR` | `./uploads` | Local disk directory served at `/uploads/*` |
| | `CDN_BASE_URL` | `http://localhost:4000/uploads` | Public CDN/asset base URL |
| | `MAX_UPLOAD_SIZE_MB` | `10` | Max upload size in MB |
| **Email & Leads** | `MAIL_HOST` | *(optional)* | SMTP host (e.g. `smtp.gmail.com`) |
| | `MAIL_PORT` | `587` | SMTP port |
| | `MAIL_SECURE` | `false` | Implicit TLS (`true` for port 465) |
| | `MAIL_USER` | *(optional)* | SMTP username |
| | `MAIL_PASSWORD` | *(optional)* | SMTP password / App Password |
| | `MAIL_FROM` | `Matager <no-reply@matager.com>` | Default sender header |
| | `RESEND_API_KEY` | *(optional)* | Resend HTTP API fallback key |
| | `LEADS_NOTIFICATION_EMAIL` | *(optional)* | Internal ops recipient for lead alerts |
| | `WHOLESALE_WEBHOOK_URL` | *(optional)* | Optional CRM/Slack webhook for wholesale leads |

### 10.2 Frontend (`matager-client/.env.local`)
**Never place private secrets** (Firebase Admin keys, Kashier keys, JWT secrets) in `matager-client`.

| Variable | Default | Description |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api/v1` | NestJS backend API base URL |
| `NEXT_PUBLIC_LANDING_URL` | `/` | Landing surface URL |
| `NEXT_PUBLIC_DASHBOARD_URL` | `/dashboard` | Merchant dashboard URL |
| `NEXT_PUBLIC_STOREFRONT_URL` | `/storefront` | Customer storefront URL |
| `NEXT_PUBLIC_CASHIER_URL` | `/cashier` | POS cashier terminal URL |
| `NEXT_PUBLIC_SUPER_ADMIN_URL` | `/admin` | Super Admin console URL |
| `NEXT_PUBLIC_FIREBASE_*` | *(optional)* | Optional client SDK config (`API_KEY`, `AUTH_DOMAIN`, `DATABASE_URL`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`, `MEASUREMENT_ID`) |
| `NEXT_DIST_DIR` | `.next` | Custom Next.js build output directory |
| `WHOLESALE_WEBHOOK_URL` | *(optional)* | Optional webhook for Next.js `/api/wholesale-requests` route |
| `E2E_BASE_URL` / `E2E_API_URL` | `http://localhost:3000` / `4010` | Playwright E2E target URLs |

---

## 11. Getting Started & Local Development

### Prerequisites
- **Node.js 20+** and **npm**
- **Docker & Docker Compose** (for Redis 7 or full containerized backend)
- **Firebase Project** (service account credentials) **or** local **Firebase Emulators** (`firebase-tools`)

### Step 1: Configure & Start the Backend (`matager-backend`)
```bash
cd matager-backend
cp .env.example .env
# Populate JWT_ACCESS_SECRET, FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY,
# FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, KASHIER_*, and MAIL_* / RESEND_API_KEY

# Start Redis 7 via Docker Compose (optional — falls back to in-memory Map if omitted)
docker compose up -d redis

npm install
npm run start:dev
```
- **API Base URL**: `http://localhost:4000/api/v1`
- **Swagger OpenAPI Docs**: `http://localhost:4000/api/docs`
- **Health Check**: `http://localhost:4000/api/v1/health`

#### Optional: Run with Local Firebase Emulators (Dev/Test Only)
```bash
cd matager-backend
npx firebase emulators:start --only auth,firestore
```
Set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` and `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` in `matager-backend/.env` (ports configured in `matager-backend/firebase.json`).

### Step 2: Configure & Start the Frontend (`matager-client`)
```bash
cd matager-client
cp .env.example .env.local
# Verify NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1

npm install
npm run dev
```
- **Frontend App**: `http://localhost:3000`
- **Surfaces**: `/landing`, `/dashboard`, `/cashier`, `/storefront`, `/wholesaler`, `/admin`, `/reset-password`

---

## 12. Testing, Scripts & Verification

### Backend (`matager-backend`)
| Command | Action |
|---|---|
| `npm run start:dev` | Start NestJS in watch mode |
| `npm run start:debug` | Start NestJS in debug + watch mode |
| `npm run typecheck` | TypeScript strict type check (`tsc --noEmit`) |
| `npm run build` | Compile production bundle (`nest build` → `dist/`) |
| `npm run start:prod` | Run compiled production server (`node dist/main`) |
| `npm test` | Run all **14 Jest unit & security test suites** |
| `npm run test:watch` | Run Jest in watch mode |
| `npm run test:cov` | Generate Jest coverage report (`coverage/`) |
| `npm run format` | Format source & test files with Prettier |

#### Backend Test Suites (`matager-backend/src/**/*.spec.ts`)
- `common/utils/crypto.util.spec.ts` — Argon2id, AES-256-GCM, opaque tokens & SHA-256
- `infrastructure/firebase/firebase-admin.service.spec.ts` — PEM key normalization, emulator init, production emulator block
- `modules/auth/auth.service.spec.ts` & `auth.security.spec.ts` — Email verification sync, password reset session revocation, cashier PIN non-escalation, `StoreAccessGuard`
- `modules/mail/mail.service.spec.ts` — Validation, provider fallback, `dedupKey`, bilingual EN/AR RTL & XSS escaping
- `modules/orders/orders.service.spec.ts` & `orders.security.spec.ts` — Server-authoritative pricing, duplicate `productId` overselling prevention, PII-stripped tracking, Open Redirect guard
- `modules/payments/payments.service.spec.ts` & `payments.security.spec.ts` — Kashier HPP hash, `x-kashier-signature` verification, payment/refund IDOR protection
- `modules/search/search.service.spec.ts` — Product query, price range filtering, sorting
- `modules/storage/storage.service.spec.ts` — Magic-byte MIME mismatch rejection, HMAC signed URLs
- `modules/subscriptions/subscriptions.service.spec.ts` — Tier pricing, free POS allowances, POS-only yearly 10% discount
- `modules/wholesalers/wholesalers.service.spec.ts` & `wholesalers.security.spec.ts` — Volume tier validation, B2B inquiry store-ownership IDOR protection

### Frontend (`matager-client`)
| Command | Action |
|---|---|
| `npm run dev` | Start Next.js dev server (`http://localhost:3000`) |
| `npm run typecheck` | TypeScript strict check (`tsc --noEmit`) |
| `npm run lint` | Run `next lint` |
| `npm test` | Verify 100% EN/AR translation key parity (`scripts/test-i18n-keys.js`) |
| `npm run test:e2e` | Run Playwright Chrome E2E suite (`e2e/auth.e2e.spec.ts`) |
| `npm run build` | Production build (`next build`) |
| `npm start` | Serve production build (`next start`) |

Additional Node unit tests live in `matager-client/src/lib/__tests__/` (`arab-countries`, `auth-modal-logic`, `calculatePlanTotal`, `cashier-permissions`, `rtdb-payload-builder`).

---

## 13. Docker & Production Deployment

### Backend Container Stack (`matager-backend/docker-compose.yml`)
```bash
cd matager-backend
docker compose up -d --build
```
- **`matager-redis`**: `redis:7-alpine`, AOF persistence (`--appendonly yes`), `256mb` `allkeys-lru`, persistent volume `matager_redisdata`, healthcheck `redis-cli ping`.
- **`matager-backend`**: Multi-stage `node:20-alpine` image (`matager-backend/Dockerfile`) running as non-root user `nestjs` (`uid/gid 1001`), mounting `matager_uploads:/app/uploads`, with a built-in 30s `HEALTHCHECK` against `http://127.0.0.1:4000/api/v1/health`.

### Production Readiness Checklist
1. **Firebase Admin Credentials**: Populate `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` (or `FIREBASE_SERVICE_ACCOUNT_JSON`) in `matager-backend/.env`, and deploy `matager-backend/firestore.rules` + `firestore.indexes.json`.
2. **Email Provider**: Configure a valid SMTP App Password (`MAIL_*`) or a verified Resend sending domain (`RESEND_API_KEY`).
3. **Kashier Payments**: Use production/rotated `KASHIER_API_KEY` & `KASHIER_SECRET_KEY`, set `KASHIER_MODE=live`, and register a public HTTPS `KASHIER_WEBHOOK_URL` pointing to `/api/v1/payments/webhooks/kashier`.
4. **Secrets & Cookies**: Set strong random `JWT_ACCESS_SECRET` (32+ bytes) and 64-char hex `ENCRYPTION_KEY`, set `NODE_ENV=production` and `COOKIE_SECURE=true`, and lock `CORS_ORIGINS` & `FRONTEND_URL` to production domains.
5. **Frontend**: Deploy `matager-client` (Vercel, Cloudflare, or Node/Docker) with `NEXT_PUBLIC_API_URL` pointing to the HTTPS backend URL.

---

## 14. Documentation Index (`docs/`)

### Current Architecture & Operations (Era 2 — Live Codebase)
| Document | Description |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Target Backend-First Modular Monolith architecture & browser exceptions |
| [ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) | Current ADRs (Firestore, Firebase Auth IdP, server-authoritative pricing, Kashier, uploads) |
| [API_INTEGRATION_MATRIX.md](docs/API_INTEGRATION_MATRIX.md) | Complete mapping of all 17 frontend modules to `/api/v1/*` endpoints |
| [BUSINESS_WORKFLOWS.md](docs/BUSINESS_WORKFLOWS.md) | End-to-end onboarding, POS, storefront, refund, B2B & Super Admin workflows |
| [FIREBASE_ARCHITECTURE.md](docs/FIREBASE_ARCHITECTURE.md) | Firestore collections, deny-all security rules & composite indexes |
| [JWT_LIFECYCLE.md](docs/JWT_LIFECYCLE.md) | Coordinated Firebase Auth + JWT + rotating HTTP-only cookie lifecycle |
| [KASHIER_INTEGRATION.md](docs/KASHIER_INTEGRATION.md) | Kashier HPP order hash, webhook signature verification & callback handling |
| [EMAIL_ARCHITECTURE.md](docs/EMAIL_ARCHITECTURE.md) | Dual-transport Nodemailer SMTP + Resend fallback & all 10 triggers |
| [SEARCH_ARCHITECTURE.md](docs/SEARCH_ARCHITECTURE.md) | Bounded Firestore search endpoints, DTO limits & throttling |
| [SECURITY.md](docs/SECURITY.md) | OWASP API security audit & remediation verification matrix |
| [ENVIRONMENT_VARIABLES_AUDIT.md](docs/ENVIRONMENT_VARIABLES_AUDIT.md) | Complete public vs private environment variable classification |
| [ENVIRONMENT_VARIABLES_MIGRATION.md](docs/ENVIRONMENT_VARIABLES_MIGRATION.md) | Client secret removal & migration verification |
| [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | Build/test verification status & remaining operational blockers |
| [PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) | Consolidated platform audit (`FRONTEND_AUDIT.md`, `BACKEND_AUDIT.md`, `INTEGRATION_AUDIT.md`, `EXTERNAL_INTEGRATIONS_AUDIT.md`) |

### Reference & Historical Design Docs (Era 1)
- [API_DESIGN.md](docs/API_DESIGN.md), [AUTHORIZATION.md](docs/AUTHORIZATION.md), [REDIS_AND_CACHING.md](docs/REDIS_AND_CACHING.md), [STORAGE_AND_CDN.md](docs/STORAGE_AND_CDN.md), [DEPLOYMENT.md](docs/DEPLOYMENT.md), [TESTING.md](docs/TESTING.md)
- Historical PostgreSQL/Prisma/Paymob design drafts: `docs/ARCHITECTURE_DECISIONS/ADR-001..005.md`, `DATABASE_DESIGN.md`, `DATABASE_MIGRATION.md`, `FIREBASE_MIGRATION.md`, `AUTHENTICATION.md`, `PAYMENT_INTEGRATION.md`.
