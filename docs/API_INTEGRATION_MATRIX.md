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


---

## Enterprise POS v2 API Endpoints (`/api/v1/stores/:storeId/pos/*`)

All endpoints require JWT authentication + `StoreAccessGuard` + `@StoreRoles(...)`:

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` | `/stores/:storeId/pos/settings` | Owner, Manager, Cashier, Finance | Fetch store POS & receipt policies |
| `PATCH` | `/stores/:storeId/pos/settings` | Owner, Manager | Update POS policies (audited) |
| `GET/POST/PATCH/DELETE` | `/stores/:storeId/pos/terminals` | Read: All POS / Write: Owner, Manager | Terminal CRUD with subscription `posCount` enforcement |
| `POST` | `/stores/:storeId/pos/terminals/:terminalId/verify-pin` | Owner, Manager, Cashier | Verify terminal Argon2id PIN |
| `GET` | `/stores/:storeId/pos/shifts` | Owner, Manager, Cashier (own), Finance | List POS shifts |
| `GET` | `/stores/:storeId/pos/shifts/active/:terminalId` | Owner, Manager, Cashier | Get active OPEN shift on terminal |
| `POST` | `/stores/:storeId/pos/shifts/open` | Owner, Manager, Cashier | Open shift (enforces 1 OPEN shift/terminal & terminal scope) |
| `GET` | `/stores/:storeId/pos/shifts/:shiftId/summary` | Owner, Manager, Cashier, Finance | Live X-Report / Z-Report reconciliation |
| `POST` | `/stores/:storeId/pos/shifts/:shiftId/close` | Owner, Manager, Cashier | Close shift with cash variance threshold & Manager PIN |
| `POST` | `/stores/:storeId/pos/shifts/:shiftId/reopen` | Owner, Manager | Reopen closed shift with audit reason |
| `GET/POST` | `/stores/:storeId/pos/shifts/:shiftId/cash-movements` | Owner, Manager, Cashier | Cash In / Out / Expense / Drop / Safe Transfer |
| `POST` | `/stores/:storeId/pos/checkout/preview` | Owner, Manager, Cashier | Server-authoritative cart pricing, VAT, discounts & approval check |
| `POST` | `/stores/:storeId/pos/checkout` | Owner, Manager, Cashier | Atomic, idempotent (`Idempotency-Key`) checkout with split payments & `InventoryMovement` ledger |
| `POST` | `/stores/:storeId/pos/offline-sync` | Owner, Manager, Cashier | Batch sync offline cash transactions with conflict detection |
| `GET/POST/DELETE` | `/stores/:storeId/pos/held-carts` | Owner, Manager, Cashier | Server-persisted suspended carts (`/:heldId/resume`) |
| `GET/POST` | `/stores/:storeId/pos/transactions/:id/receipt` | Owner, Manager, Cashier, Finance | Bilingual receipt payload & audited `/reprint` |
| `GET/POST` | `/stores/:storeId/pos/returns` | Owner, Manager, Cashier | Full/partial returns with inventory disposition (`RESTOCK`/`DAMAGED`/`QUARANTINE`/`DO_NOT_RESTOCK`) |
| `POST` | `/stores/:storeId/pos/exchanges` | Owner, Manager, Cashier | Product exchanges with net difference settlement |
| `POST` | `/stores/:storeId/pos/transactions/:id/void` | Owner, Manager, Cashier (Manager PIN) | Void transaction with stock restock & audit log |
| `GET/POST/PATCH` | `/stores/:storeId/pos/customers` | Owner, Manager, Cashier | Store CRM with Egyptian phone normalization, loyalty & deferred credit (`/:id/repayments`) |
| `GET` | `/stores/:storeId/pos/barcode/:code` | Owner, Manager, Cashier, Stock Keeper | Barcode/SKU lookup across products, variants & unit conversions |
| `POST` | `/stores/:storeId/pos/products/:id/barcode` | Owner, Manager, Stock Keeper | Register/associate barcode on product or variant |
| `GET` | `/stores/:storeId/pos/inventory/movements` | Owner, Manager, Stock Keeper, Finance | Immutable `InventoryMovement` ledger |
| `POST` | `/stores/:storeId/pos/approvals/verify` | Owner, Manager, Cashier | Manager PIN approval verification |
| `GET` | `/stores/:storeId/pos/reports/dashboard` | Owner, Manager, Finance | Authoritative POS BI KPIs, payment mix, hourly/cashier/branch & operational insights |
