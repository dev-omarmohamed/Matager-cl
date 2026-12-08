# Matager — Final API Integration Matrix

> **Updated:** 2026-12-07

| Frontend Surface / Module | Client File(s) | Backend Endpoint(s) | Integration Status |
|---|---|---|---|
| **Central API Gateway & Silent Refresh** | `src/lib/api-client.ts`, `src/lib/auth-context.tsx` | `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Connected |
| **Store Owner Login & Reset** | `src/components/auth/AuthModal.tsx` | `POST /api/v1/auth/login`, `POST /api/v1/auth/forgot-password` | Connected |
| **Store Owner Onboarding** | `src/lib/firestore-service.ts` (`setupStoreOwnerAccount`) | `POST /api/v1/auth/register/store-owner` | Connected |
| **Wholesaler Registration** | `src/components/auth/WholesalerSignupWizard.tsx` | `POST /api/v1/auth/register/wholesaler` | Connected |
| **Cashier Auth, PIN & Registration** | `src/lib/cashier-service.ts`, `CashierAccessGate.tsx` | `POST /api/v1/auth/cashier/verify`, `POST /api/v1/auth/register/cashier` | Connected |
| **Enterprise & Wholesale Leads** | `src/components/modals/WholesaleContactModal.tsx` | `POST /api/v1/requests/storeowners`, `POST /api/v1/requests/wholesalers` | Connected |
| **Dashboard Overview & KPIs** | `src/lib/useStoreOwnerData.ts`, `src/app/dashboard/page.tsx` | `GET /api/v1/stores/:storeId` | Connected |
| **Products, Wizard & Media Uploads** | `src/lib/storeowner-service.ts`, `ProductWizardModal.tsx` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/products`, `POST /api/v1/uploads` | Connected |
| **Orders & Customers** | `src/lib/storeowner-service.ts`, `src/lib/useStoreOwnerData.ts` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/orders`, `GET /api/v1/stores/:storeId/orders/customers` | Connected |
| **Discounts** | `src/lib/storeowner-service.ts` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/discounts` | Connected |
| **POS Terminals & Shifts** | `src/lib/storeowner-service.ts`, `src/lib/cashier-service.ts` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/pos/terminals`, `POST /pos/shifts/open`, `POST /pos/shifts/:id/close`, `POST /orders/pos` | Connected |
| **Team Roster & RBAC** | `src/lib/storeowner-service.ts` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/team` | Connected |
| **Encrypted Ad Tracking Pixels** | `src/components/dashboard/AdTracking.tsx` | `GET/POST/PATCH/DELETE /api/v1/stores/:storeId/tracking` | Connected |
| **Storefront Config Persistence** | `src/components/dashboard/StorefrontConfig.tsx` | `PATCH /api/v1/stores/:storeId` | Connected |
| **Public Storefront, Kashier Checkout & Tracking** | `src/app/storefront/page.tsx` | `GET /api/v1/stores/public/:storeKey`, `POST /api/v1/stores/:storeId/orders/storefront`, `POST /api/v1/payments/initiate`, `GET /api/v1/payments/callbacks/kashier`, `GET /api/v1/orders/track/:orderNumber` | Connected |
| **B2B Wholesalers & Inquiries** | `src/lib/wholesalers.ts`, `WholesalerPanel.tsx`, `/wholesaler` | `GET/PATCH /api/v1/wholesalers`, `POST/DELETE /products`, `POST/GET/PATCH /inquiries` | Connected |
| **Super Admin Console** | `src/app/admin/page.tsx`, `src/lib/firestore-service.ts` | `POST /api/v1/auth/login` (`SUPER_ADMIN`), `GET/POST/PATCH/DELETE /api/v1/admin/stores` | Connected |
