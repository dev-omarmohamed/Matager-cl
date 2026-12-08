# Frontend–Backend Integration & Compatibility Audit

> **Audit Date:** 2026-12-07  
> **Objective:** Map every actual `matager-client` feature against `matager-backend` endpoints and identify all gaps.

---

## Feature-by-Feature Integration Matrix

| Frontend Feature / Surface | Current Client Implementation | Backend Endpoint | Status | Required Action |
|---|---|---|---|---|
| **Store Owner Login** (`AuthModal`) | Direct Firebase Auth + RTDB lookup | `POST /api/v1/auth/login` | Disconnected | Route via `apiClient`, store JWT access token in memory + refresh cookie |
| **Store Owner Signup** (`AuthModal`) | Direct Firebase Auth + `/api/rtdb/push-store` + Firestore | `POST /api/v1/auth/register/store-owner` | Disconnected | Replace direct Firebase + RTDB push with backend endpoint |
| **Wholesaler Signup** (`WholesalerSignupWizard`) | Direct Firebase Auth + RTDB `wholesalers/{wid}` | `POST /api/v1/auth/register/wholesaler` | Disconnected | Route via backend endpoint |
| **Cashier Login / PIN Verify** (`CashierAccessGate`) | Direct Firebase Auth + RTDB `client/{uid}` + `team` | `POST /api/v1/auth/cashier/verify` | Disconnected | Route via backend endpoint |
| **Cashier Self-Register** (`CashierAccessGate`) | Direct Firebase Auth + RTDB `team` | `POST /api/v1/auth/register/cashier` | Disconnected | Route via backend endpoint |
| **Session Restore / Refresh / Logout** | Firebase `onAuthStateChanged` + `localStorage` | `GET /api/v1/auth/me`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` | Disconnected | Build centralized `AuthContext` backed by backend JWT + refresh cookie |
| **Password Reset** (`AuthModal`) | Direct Firebase `sendPasswordResetEmail` | `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password` | Disconnected | Route via backend endpoints |
| **Pricing Calculator** (`PricingCalculator`) | Local `pricing-calculator.ts` | `GET /api/v1/subscriptions/plans`, `POST /api/v1/subscriptions/calculate` | Disconnected | Hydrate plans/calculation from backend (keep pure local preview for instant UX) |
| **Enterprise / Wholesale Leads** (`WholesaleContactModal`) | Next.js `/api/storeowner-requests` & `/api/wholesale-requests` -> RTDB | `POST /api/v1/requests/storeowners`, `POST /api/v1/requests/wholesalers` | Disconnected | Route directly to backend API |
| **Dashboard Overview & KPIs** (`OverviewPanel`, `KpiStrip`) | RTDB listeners (`useStoreOwnerData`) | `GET /api/v1/stores/:storeId` | Disconnected | Fetch store summary + KPIs from backend |
| **Dashboard Orders** (`RecentOrders`, `OrderDetailsModal`) | RTDB `stores/{uid}/orders` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/orders` | Disconnected | Connect CRUD & status updates to backend |
| **Dashboard Products & Wizard** (`InventoryPanel`, `ProductWizardModal`) | RTDB `stores/{uid}/products` + Base64 images | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/products` + `POST /api/v1/uploads` | Disconnected | Connect CRUD to backend & upload images via `/api/v1/uploads` |
| **Dashboard Discounts** (`Discounts`) | RTDB `stores/{uid}/discounts` | `GET/POST/DELETE /api/v1/stores/:storeId/discounts` (+ add `PATCH`) | Partial | Add `PATCH` on backend; connect frontend |
| **Dashboard Customers** (`CustomersPanel`) | Derived in-memory from RTDB orders | **Missing dedicated endpoint** (can derive from orders + add `GET /api/v1/stores/:storeId/customers`) | Missing | Add endpoint on backend & connect |
| **Dashboard Finance** (`FinancePanel`) | Derived from RTDB orders + `subscription` | `GET /api/v1/payments/store/:storeId`, `GET /api/v1/subscriptions/store/:storeId` | Disconnected | Connect to backend finance/payments/subscriptions |
| **Dashboard Storefront Config** (`StorefrontConfig`) | Local React state only (unpersisted) | `PATCH /api/v1/stores/:storeId` (`storefrontConfig`) | Disconnected | Persist changes via backend |
| **Dashboard POS Terminals** (`PosNodeManager`) | RTDB `stores/{uid}/branches/.../pos_systems` | `GET/POST/DELETE /api/v1/stores/:storeId/pos/terminals` (+ add `PATCH`) | Partial | Add `PATCH` on backend; connect frontend |
| **Dashboard Team Roster** (`TeamRoster`) | RTDB `stores/{uid}/team` + secondary Firebase App | `GET/POST/DELETE /api/v1/stores/:storeId/team` (+ add `PATCH`) | Partial | Remove secondary Firebase App; add `PATCH`; connect frontend |
| **Dashboard Ad Tracking** (`AdTracking`) | RTDB `stores/{uid}/tracking` (plaintext tokens!) | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/tracking` (AES-256-GCM) | Disconnected | Migrate to encrypted backend storage |
| **Dashboard B2B Wholesalers** (`WholesalerPanel`) | RTDB `wholesalers` & `wholesalerInquiries` | `GET /api/v1/wholesalers`, `POST /api/v1/wholesalers/inquiries` (+ add `GET /api/v1/wholesalers/inquiries/store/:storeId`) | Partial | Add store inquiries endpoint; connect frontend |
| **POS Cashier Workspace** (`/cashier`) | RTDB products/orders/team/POS nodes | `GET /products`, `POST /products/:id/import-to-pos`, `POST /orders/pos`, `POST /pos/shifts/open`, `POST /pos/shifts/:id/close` | Disconnected | Connect full POS workflow to backend |
| **Public Storefront & Search** (`/storefront`) | RTDB + hardcoded `REGISTERED_STORES` | `GET /api/v1/stores/public`, `GET /api/v1/stores/public/:key`, `GET /api/v1/search`, `GET /api/v1/products/search` | Disconnected | Connect storefront browsing & search to backend |
| **Storefront Checkout & Kashier** (`/storefront`) | Direct RTDB/Firestore order write (no payment gateway) | `POST /api/v1/stores/:storeId/orders/storefront`, `POST /api/v1/payments/initiate`, `GET /api/v1/payments/callbacks/kashier` | Disconnected | Implement full backend order + Kashier HPP redirect + callback verification |
| **Storefront Order Tracking** (`/storefront`) | `localStorage` + RTDB | **Missing public tracking endpoint** | Missing | Add `GET /api/v1/orders/track/:orderNumber` on backend & connect |
| **Wholesaler Console** (`/wholesaler`) | RTDB `wholesalers/{wid}` + `localStorage` | `GET /api/v1/wholesalers/:id`, `POST /products`, `GET /inquiries`, `PATCH /inquiries/:id/status` (+ add `DELETE /products/:id` & `PATCH /:id`) | Partial | Add missing endpoints; connect console to backend |
| **Super Admin Console** (`/admin`) | Hardcoded email/PIN + `localStorage` + Firestore/RTDB | `GET /api/v1/admin/overview`, `GET/POST/PATCH/DELETE /api/v1/admin/stores`, `GET /requests`, `GET /audit-logs` | Disconnected & Insecure | Replace hardcoded auth with real backend `SUPER_ADMIN` JWT login + connect all admin APIs |
