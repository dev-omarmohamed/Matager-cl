# Frontend Audit — `matager-client/`

> **Audit Date:** 2026-12-07  
> **Source of Truth:** `c:\Users\localadmin\Desktop\Matager-MVP\matager-client`

---

## 1. Technology Stack & Build Configuration

| Aspect | Value |
|---|---|
| Package Name | `matager-landing` (`1.0.0`) |
| Framework | Next.js `14.2.24` (App Router, all pages `"use client"`) |
| React | `18.3.1` |
| Language | TypeScript `5.7.3` (`strict: true`, `@/*` -> `./src/*`) |
| Styling | Tailwind CSS `3.4.17` (`darkMode: "class"`, CSS variable tokens) |
| Animation & UI | `framer-motion`, `gsap`, `@gsap/react`, `lenis`, `lucide-react`, `clsx`, `tailwind-merge` |
| Client SDKs | `firebase@^10.14.1` (Auth, Firestore, RTDB, Storage, Analytics) |
| Middleware | None (`src/middleware.ts` does not exist) |
| Tests | 5 files in `src/lib/__tests__/` (no `test` script in `package.json`) |

---

## 2. Application Routes & Surfaces

1. **`/` & `/landing`** (`src/app/page.tsx`, `src/app/landing/page.tsx`)
   - Marketing landing page, dual-track showcase, value pillars, testimonials, integrations grid.
   - Interactive `PricingCalculator` (5 catalog tiers + POS add-ons + POS-only mode + 10% yearly discount).
   - `AuthModal` (store owner sign-in, password reset, multi-step store owner signup, cashier auto-routing, wholesaler signup wizard).
   - `WholesaleContactModal` (enterprise 550+ product lead capture & wholesale contact inquiry).
2. **`/dashboard`** (`src/app/dashboard/page.tsx`)
   - Merchant Dashboard with hash-routed sections: `#overview`, `#orders`, `#catalog`, `#finance`, `#customers`, `#store`.
   - `KpiStrip`, `OverviewPanel`, `RecentOrders`, `OrderDetailsModal`, `InventoryPanel`, `ProductWizardModal` (3,268 lines), `Discounts`, `WholesalerPanel`, `FinancePanel`, `CustomersPanel`, `StorefrontConfig`, `PosNodeManager`, `TeamRoster`, `AdTracking` + `AdTrackingModal`.
3. **`/cashier`** (`src/app/cashier/page.tsx`)
   - `PosCashierWorkspace` + `CashierAccessGate` (Store ID + email/password OR Employee ID + Shift PIN, plus cashier self-registration).
   - Catalog search/filter, import storefront-only products to POS, cart/discounts/14% VAT, Cash/Card/Wallet/Mada tender & change calculation, receipt view, held orders, shift close.
4. **`/storefront`** (`src/app/storefront/page.tsx`)
   - 2,868-line multi-tenant storefront & FastCart universal shopping hub.
   - Store switcher, product detail sheet (`ProductDetailSheet`), universal multi-store cart (`localStorage`), checkout, 4-stop order tracking timeline, favorites, followed stores, saved addresses, notifications, search, categories, gallery, profile.
5. **`/wholesaler`** (`src/app/wholesaler/page.tsx`)
   - B2B Wholesaler console: `WholesalerKpiStrip`, `CatalogManager` + `AddProductDrawer` (MOQ + volume price tiers), `InquiryInbox` (`new`/`quoted`/`accepted`/`declined`).
6. **`/admin`** (`src/app/admin/page.tsx`)
   - Super Admin governance console: platform KPIs, store directory, status toggling, store deletion, new store provisioning modal, deep links to `/dashboard`, `/storefront`, `/cashier`.

---

## 3. Next.js API Routes (To Be Replaced / Removed)

| Route | File | Current Behavior | Action |
|---|---|---|---|
| `POST /api/auth/login` | `src/app/api/auth/login/route.ts` | Mock returning synthetic `mtg_jwt_*` token | Remove / replace with backend `POST /api/v1/auth/login` |
| `POST /api/auth/register` | `src/app/api/auth/register/route.ts` | Mock returning synthetic `usr_*` profile | Remove / replace with backend `POST /api/v1/auth/register/store-owner` |
| `POST /api/rtdb/push-store` | `src/app/api/rtdb/push-store/route.ts` | Direct RTDB REST writes | Deprecate; store setup handled by backend auth registration |
| `POST /api/store/setup` | `src/app/api/store/setup/route.ts` | Re-exports `/api/rtdb/push-store` | Deprecate |
| `POST /api/storeowner-requests` | `src/app/api/storeowner-requests/route.ts` | Direct RTDB REST write to `/requests/storeowners.json` | Replace with backend `POST /api/v1/requests/storeowners` |
| `POST /api/wholesale-requests` | `src/app/api/wholesale-requests/route.ts` | Direct RTDB REST write to `/requests/wholesaler.json` | Replace with backend `POST /api/v1/requests/wholesalers` |

---

## 4. Direct Client-Side External Operations Found

- **Firebase Auth (`firebase/auth`)**: Called directly in `firebase.ts`, `firestore-service.ts`, `storeowner-service.ts` (including secondary Firebase App `matager_team_provisioner`), `cashier-service.ts`, `AuthModal.tsx`, `useStoreOwnerData.ts`, `dashboard/page.tsx`, `PosCashierWorkspace.tsx`, `ProductWizardModal.tsx`.
- **Firebase RTDB (`firebase/database` + REST)**: Called directly in `firestore-service.ts`, `storeowner-service.ts`, `cashier-service.ts`, `wholesalers.ts`, `useStoreOwnerData.ts`, `storefront/page.tsx`, `ProductWizardModal.tsx`, `AdTracking.tsx`, `WholesalerPanel.tsx`, `admin/page.tsx`, and Next.js API routes.
- **Cloud Firestore (`firebase/firestore`)**: Called directly in `firestore-service.ts` (`User`, `Store`, `Transaction`, `TransactionItem`).
- **Base64 Media Uploads**: `ProductWizardModal.tsx` encodes uploaded images via `FileReader.readAsDataURL` into JSON instead of backend storage upload.
- **Hardcoded Admin Auth**: `src/app/admin/page.tsx` authenticates via client-side email/passcode check (`admin@matager.com` / `"2026"` / `"admin2026"` / `"matager-root"`) in `sessionStorage`.
- **Unpersisted Storefront Config**: `StorefrontConfig.tsx` only mutates local React state without persisting to backend.
