# Matager EG — Complete POS System Audit

> **Audit Scope**: Full-stack inspection of `matager-backend/` (NestJS 10.4 + Cloud Firestore + Redis 7 + Kashier) and `matager-client/` (Next.js 14 App Router + React 18 + TypeScript + Tailwind CSS).  
> **Baseline Verification**: 17 backend Jest suites (62/62 tests passing), frontend TypeScript check passing, EN/AR i18n key parity verified at 338/338 keys in `matager-client/src/lib/i18n.ts`.

---

## 1. Existing POS Functionality

The current POS implementation is a minimal prototype split across `matager-backend/src/modules/pos/` (231 lines total across 3 files), `matager-backend/src/modules/orders/orders.service.ts` (`createPosOrder`), and `matager-client/src/components/cashier/` (5 components).

**What currently works:**
- Terminal CRUD (`GET/POST/PATCH/DELETE /stores/:storeId/pos/terminals`) with Argon2id PIN hashing on terminal creation/update.
- Basic shift open/close (`GET /shifts`, `POST /shifts/open`, `POST /shifts/:shiftId/close`) calculating `expectedCash = openingFloat + cashTotal` and `variance`.
- Basic single-payment POS order submission (`POST /stores/:storeId/orders/pos`) inside a Firestore transaction, decrementing `Product.stockQty` and incrementing `Store.orders30d`/`gmv30d` and `PosTerminal.todayOrders`/`todaySales`.
- Cashier access gate supporting email+password or employeeId+PIN (`POST /auth/cashier/verify`) and cashier provisioning (`POST /auth/register/cashier`).
- Basic product grid, cart quantity adjustment, free-text customer fields, promo code validation, and online FastCart queue view.

---

## 2. Existing Frontend Architecture

- **Entry route**: `matager-client/src/app/cashier/page.tsx` renders `<PosCashierWorkspace />` inside `<Suspense>`. No dedicated sub-routes for shifts, terminals, returns, receipts, or settings.
- **Component tree**:
  - `PosCashierWorkspace.tsx` (~900+ lines, ~35 `useState` hooks, no dedicated POS context/reducer)
  - `CashierAccessGate.tsx` (auth & shift open)
  - `CashierSidebar.tsx` (hidden below `md:`, contains 115 lines of commented-out dead JSX)
  - `CashierCatalogSection.tsx` (product grid, storefront import, held orders view, online orders view)
  - `CashierOrderPanel.tsx` (3-step checkout rail, customer inputs, receipt preview, close shift view)
- **Service layer**: `matager-client/src/lib/cashier-service.ts` (1,222 lines) still mixes NestJS API calls with legacy Firebase RTDB/Firestore fallback writes (`matager_local_orders`, `matager_pos_ledger_{storeId}`).
- **Dashboard POS settings**: `StoreCashierSettingsHub.tsx`, `BranchesPosTab.tsx`, `CashierPolicyTab.tsx`, `TeamRbacTab.tsx`, `FeatureConfigPanel.tsx`, `PosNodeManager.tsx` (legacy duplicate).

---

## 3. Existing Backend Architecture

- **Framework & Pipeline**: NestJS 10.4 modular monolith (`src/app.module.ts`) with global `ThrottlerGuard` → `JwtAuthGuard` → `RolesGuard` → route `StoreAccessGuard` (`@StoreRoles`) → `ResponseTransformInterceptor` → `GlobalExceptionFilter`.
- **POS Module (`src/modules/pos/`)**: Only `pos.module.ts`, `pos.controller.ts`, `pos.service.ts`. Inline DTOs, no domain services, no guards beyond `StoreAccessGuard`, no checkout/return/cash-movement/hold/report endpoints.
- **Orders Module (`src/modules/orders/`)**: Handles both `ONLINE` and `POS` channels in `FIRESTORE_COLLECTIONS.TRANSACTIONS` via `OrdersService.executeOrderTransaction()`.

---

## 4. Existing Database Structures (Cloud Firestore)

- **Collections in use** (`src/common/enums/domain.enums.ts`): `Store`, `Branch`, `PosTerminal`, `Shift`, `Employee`, `Category`, `Product`, `Transaction`, `PromoCode`, `Payment`, `PaymentWebhookEvent`, `Subscription`, `StoreFeatureConfig`, `AuditLog`.
- **Declared but unused**: `TransactionItem`, `PromoCodeRedemption`.
- **Composite indexes (`matager-backend/firestore.indexes.json`)**: Only 5 indexes (`Product`, `Transaction(storeId,status,createdAt)`, `Employee`, `PromoCode`, `Payment`).
- **Missing POS indexes**: `Transaction(storeId, shiftId)`, `Transaction(storeId, channel, createdAt)`, `Transaction(storeId, branchId, createdAt)`, `Shift(storeId, terminalId, status)`, `PosTerminal(storeId, branchId)`, plus indexes for new POS operational collections (`PosCashMovement`, `PosHeldCart`, `PosReturn`, `InventoryMovement`, `PosCustomer`, `PosApprovalLog`).

---

## 5. Existing POS API Contracts

| Endpoint | Current Behavior | Gaps |
|---|---|---|
| `GET /stores/:storeId/pos/terminals` | Lists up to 50 terminals | No `@StoreRoles`, no branch filtering |
| `POST /stores/:storeId/pos/terminals` | Creates terminal | No `@StoreRoles`, no subscription `posCount` enforcement, no `branchId` validation |
| `PATCH /stores/:storeId/pos/terminals/:id` | Updates terminal | No `@StoreRoles`, no audit log |
| `DELETE /stores/:storeId/pos/terminals/:id` | Hard-deletes terminal | No `@StoreRoles`, does not check open shifts |
| `GET /stores/:storeId/pos/shifts` | Lists up to 50 shifts | No ordering/pagination, no role scoping |
| `POST /stores/:storeId/pos/shifts/open` | Opens shift | Does not verify terminal/employee ownership, allows duplicate open shifts on same terminal |
| `POST /stores/:storeId/pos/shifts/:id/close` | Closes shift | Allows re-closing already closed shifts, counts cancelled/returned orders in cashTotal, ignores cash movements & refunds |
| `POST /stores/:storeId/orders/pos` | Creates POS order | No `@StoreRoles`, no idempotency key, arbitrary `manualDiscount` & custom `unitPrice`, marks all methods `CAPTURED`, no split payments, no `Payment` record created |

---

## 6. Existing Business Workflows

- **Checkout**: Cashier adds product → enters optional customer name/phone → selects single payment method → submits `POST /orders/pos` → backend deducts `Product.stockQty` and marks `COMPLETED` + `CAPTURED`.
- **Shift Lifecycle**: Cashier opens shift with opening float → closes shift with closing float. No cash in/out, expenses, cash drops, or X/Z shift reports.
- **Returns**: Only via `PATCH /orders/:orderId/status` (`CANCELLED`/`RETURNED`) — full-order only, blindly restocks all items regardless of condition, never reverses terminal counters or cash drawer.

---

## 7. Existing Permissions

- Roles defined in `UserRole`: `SUPER_ADMIN`, `SUPPORT`, `FINANCE`, `STORE_OWNER`, `MANAGER`, `CASHIER`, `STOCK_KEEPER`, `WHOLESALER`, `CUSTOMER`.
- `StoreAccessGuard` enforces `@StoreRoles(...)` when present, and binds PIN-scoped employee tokens (`employeeId` + `scopedStoreId`) to their store.
- `FeatureConfigModule` defines 12 `pos.*` feature keys (`feature-registry.ts`), **but none are enforced on the backend**.
- `Employee.posNodeScope` (`all` | `dedicated`) and `Employee.posNodeId` are stored in Firestore **but never enforced anywhere**.

---

## 8. Existing Integrations

- **Catalog**: Shared `Product` collection (`sellingChannel: BOTH | POS | STOREFRONT`). Missing `barcode`, `barcodes[]`, `unitOfMeasure`, `unitConversions[]`, `branchStock`, `minSellingPrice`, `taxExempt`, `taxRateOverride`, and variant-level stock/barcode/price.
- **Discounts**: Shared `PromoCode` collection — **currently broken at checkout** due to field mismatch (`status: 'ACTIVE'` / `endsAt` vs `isActive` / `expiresAt`).
- **Payments / Kashier**: Implemented for Storefront only. POS never creates `Payment` records and never initiates Kashier checkout for card/wallet POS payments.
- **Reports**: `ReportsService` has ExcelJS + PDFKit + Arabic PDF reshaping (`arabic-persian-reshaper` + `bidi-js`) with a `POS_SHIFTS` template, but lacks dedicated POS operational analytics/reports (hourly sales, cashier performance, payment mix, branch comparison, returns/variance).
- **Dashboard & Storefront**: Store overview aggregates `Transaction` by `channel`. **Bug**: POS stock decrements do not invalidate `storefront:` Redis cache.

---

## 9. Existing Bugs and Inconsistencies (Verified)

1. **CRITICAL — Promo codes always fail at checkout** (`orders.service.ts:248-253` checks `promoDoc.isActive` & `promoDoc.expiresAt`, while `discounts.service.ts:44-45` writes `status: 'ACTIVE'` & `endsAt`).
2. **CRITICAL — Tax rate unit mismatch** (`stores.controller.ts:17` stores `taxRate` as `0..50` percent; `orders.service.ts:198` expects `0..1` decimal and silently ignores any value `> 1`).
3. **CRITICAL — Missing `@StoreRoles` on all `PosController` routes and `OrdersController.createPos`**: Any employee (including `CASHIER`, `STOCK_KEEPER`) can create/delete terminals and close any shift.
4. **CRITICAL — Unrestricted manual discount & custom unit price on POS orders**: Any caller can zero out orders or pass arbitrary `unitPrice` without `productId`.
5. **CRITICAL — Cash underpayment accepted**: `amountTendered < totalAmount` still completes the sale as `CAPTURED`.
6. **CRITICAL — Non-cash POS payments auto-marked `CAPTURED`** without provider verification or reference.
7. **HIGH — Duplicate open shifts & re-closing closed shifts** allowed in `PosService`.
8. **HIGH — `closeShift` includes `CANCELLED`/`RETURNED` orders** in `cashTotal` and ignores cash refunds & cash movements.
9. **HIGH — `PosTerminal.todaySales`/`todayOrders` never reset daily** and never decrement on return/cancel.
10. **HIGH — Frontend quick-entry auth bypass** (`CashierAccessGate.tsx:117-159`) skips `/auth/cashier/verify`.
11. **HIGH — Frontend sign-out** (`PosCashierWorkspace.tsx:543`) does not call `useAuth().logout()`, leaving backend refresh cookie active.
12. **HIGH — Held orders half-wired**: No button/handler exists to hold a cart.
13. **HIGH — Hardcoded `EGP` and `VAT (14%)`** in `CashierOrderPanel.tsx`, ignoring store currency and tax config.
14. **HIGH — FastCart right-panel field mismatch** (`ord.amount`/`ord.customer_name` vs `ord.totalAmount`/`ord.customerName`).
15. **HIGH — `window.print()` has no `@media print` CSS**, dumping the full dark UI instead of a 58mm/80mm thermal receipt.
16. **HIGH — 0% localization in `/cashier`**: All 5 cashier components are hardcoded English with physical LTR classes (`left-`, `right-`, `pl-`, `pr-`).
17. **MEDIUM — `Store.posConfig`** saved in Dashboard (`CashierPolicyTab.tsx`) is never loaded or enforced by `/cashier` or backend.
18. **MEDIUM — Kashier webhook** does not restock inventory or reverse GMV on `REFUNDED`/`CANCELLED` webhooks.
19. **MEDIUM — Storefront cache** is not invalidated when POS sales deduct stock.
20. **MEDIUM — Mobile navigation dead-end** (`CashierSidebar` hidden below `md:` with no mobile switcher).

---

## 10. Missing Professional POS Features

- Full Arabic/English bilingual UI + RTL/LTR layout + bilingual 58mm/80mm/A4 receipts.
- Barcode scanner HID input listener, barcode field on products/variants, barcode label printing.
- Variant picker (size/color/SKU/price/stock) and Unit of Measure (piece/box/carton/kg/liter) with stock conversion factors.
- Multi-cart hold/park & resume synced with backend (plus local recovery).
- Split payments (Cash + Card + Wallet + InstaPay/Bank Transfer + Store Credit/Deferred) with clear verified vs manually-recorded status.
- Kashier payment initiation & verification for POS digital payments.
- Granular discounts (line-level & cart-level, % & fixed) with role-based discount caps & Manager PIN approval workflow.
- Full/partial returns, damaged/quarantine inventory dispositions, and exchanges (higher/lower value difference settlement).
- Shift cash movements (cash-in, cash-out, expenses, cash drops), live X-report, Z-report, variance thresholds, and manager review.
- Branch-specific inventory tracking & immutable `InventoryMovement` ledger.
- Customer CRM search (Egyptian phone normalization), quick customer creation, purchase history, loyalty points & deferred credit ledger.
- Offline-ready resilient mode (network status detection, cached catalog, local cart persistence, idempotent offline queue with safe cash-only policy & conflict detection on sync).
- Comprehensive POS BI reports & smart operational insights (peak hours, cashier performance, branch comparison, variance/void anomalies, reorder alerts).
- Keyboard shortcuts & touch-friendly high-speed retail layout.

---

## 11. Performance Bottlenecks

- `CatalogService.listProducts` and `OrdersService.listOrders` fetch up to 500–1,000 docs and filter/sort in memory on every request.
- `PosCashierWorkspace.tsx` holds 35+ `useState` hooks in one monolithic component, causing full-tree re-renders on every keystroke or cart update.
- Missing composite Firestore indexes force broad scans.

---

## 12. Security Vulnerabilities

- Broken Object Level & Function Level Authorization on `PosController` and `OrdersController.createPos`.
- Client-supplied prices & unbounded manual discounts on POS orders.
- Missing idempotency keys allowing replay/duplicate orders and double stock deductions.
- Missing terminal/branch binding enforcement (`Employee.posNodeScope` ignored).
- No per-employee PIN brute-force lockout on Mode B login.
- Shared terminal session persistence after sign-out.
- Zero audit logging for financial/POS operations.
- `ReportsController` missing `@StoreRoles` (cashiers can export full financial ledger).

---

## 13. Data Integrity Risks

- Non-atomic RTDB fallback `runTransaction` (`void ref.set(...)`).
- No `InventoryMovement` audit trail; stock changes overwrite `stockQty` silently.
- Missing cost (`costPrice`) snapshot on `Transaction.items[]`, making historical profit inaccurate.
- Non-sequential order/receipt numbers with collision risk.
- No idempotency key on POS checkout or returns.

---

## 14. UX/UI Limitations

- Hardcoded dark/light hex colors instead of semantic Matager design tokens (`--color-canvas`, `--color-surface`, etc.).
- 3-step checkout wizard inside narrow right rail slows down high-speed cashiers.
- No keyboard shortcuts or barcode auto-add.
- No custom cash tender input / quick-bill buttons (50, 100, 200, 500 EGP).
- No receipt format switcher (58mm / 80mm / A4) or print stylesheet.
- Completely untranslated English-only UI unsuitable for Egyptian cashiers.

---

## 15. Integration Gaps with Other Matager Modules

- **Payments**: POS sales absent from `Payment` collection.
- **Discounts**: Promo code field mismatch breaks checkout.
- **Stores/Subscriptions**: `posCount` terminal limit and `Store.posConfig` not enforced.
- **Storefront**: Redis cache not invalidated on POS stock changes.
- **Catalog**: Missing barcode, UoM, variant stock, and `costPrice` update support.
- **Reports/Dashboard**: No dedicated POS operational BI endpoints; `Store.gmv30d` and `PosTerminal.todaySales` drift on returns/day rollover.
- **AuditLog**: POS mutations not recorded.
