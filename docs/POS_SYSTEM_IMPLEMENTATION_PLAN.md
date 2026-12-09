# Matager EG — POS System Implementation Plan

## Phase 1: Discovery & Audit (Completed)
- Audited `matager-backend/` (`pos`, `orders`, `catalog`, `discounts`, `payments`, `stores`, `team`, `auth`, `feature-config`, `reports`, `firestore.indexes.json`).
- Audited `matager-client/` (`app/cashier`, `components/cashier/*`, `lib/cashier-service.ts`, `dashboard/settings/*`, `i18n`, `theme`).
- Produced `docs/POS_SYSTEM_AUDIT.md`, `docs/POS_SYSTEM_ARCHITECTURE.md`, `docs/POS_SYSTEM_IMPLEMENTATION_PLAN.md`, `docs/POS_SYSTEM_TESTING_MATRIX.md`.

## Phase 2: Shared Foundations & Cross-Module Fixes (Backend)
1. **Enums & Collections (`src/common/enums/domain.enums.ts`)**:
   - Add new POS collections: `POS_CASH_MOVEMENTS`, `POS_HELD_CARTS`, `POS_RETURNS`, `INVENTORY_MOVEMENTS`, `POS_CUSTOMERS`, `POS_LOYALTY_LEDGER`, `POS_CREDIT_LEDGER`, `POS_IDEMPOTENCY`.
   - Extend `OrderStatus` with `PARTIALLY_RETURNED`, `EXCHANGED`, `VOIDED`, `PARTIALLY_PAID` (preserving all existing enum values).
   - Extend `PaymentStatus` with `PARTIALLY_PAID`, `PARTIALLY_REFUNDED` (preserving all existing values).
2. **Firestore Indexes (`matager-backend/firestore.indexes.json`)**:
   - Add composite indexes for `Transaction`, `Shift`, `PosTerminal`, `PosCashMovement`, `PosReturn`, `InventoryMovement`, `PosCustomer`, `PosHeldCart`.
3. **Fix Existing Critical Bugs**:
   - `DiscountsService`: Write both `isActive` & `status`, and `expiresAt` & `endsAt` for full compatibility; check both in `validateCode`.
   - `OrdersService`: Fix promo check inside transaction (`promoDoc.status === 'ACTIVE' || promoDoc.isActive`, `endsAt || expiresAt`), fix `taxRate` normalization (`> 1 ? taxRate / 100 : taxRate`), add `@StoreRoles` on `createPos`, invalidate `storefront:` cache on stock changes.
   - `CatalogService` & `ProductDto`: Add optional `barcode`, `barcodes`, `unitOfMeasure`, `unitConversions`, `branchStock`, `minSellingPrice`, `taxExempt`, `taxRateOverride`, `lowStockThreshold`, and add `costPrice` to `UpdateProductDto`. Include `barcode` in product search.
   - `PaymentsService`: Fix Kashier webhook to restock inventory & reverse GMV on `REFUNDED`/`CANCELLED` webhooks; support PIN-scoped employee tokens in `assertPaymentStoreAccess`.
   - `ReportsController`: Add `@StoreRoles(STORE_OWNER, MANAGER, FINANCE)` on sensitive financial reports while allowing cashiers to access shift summaries.

## Phase 3: Enterprise POS Backend Implementation (`src/modules/pos/`)
1. **Utilities**: `money.util.ts`, `phone.util.ts`, `pos-permissions.util.ts`.
2. **DTOs**: Complete class-validator DTOs for terminals, shifts, cash movements, checkout/preview, split payments, held carts, offline sync, returns/exchanges, customers/loyalty/credit, settings, approvals, and BI reports.
3. **Domain Services**:
   - `PosSettingsService`: Store/branch/terminal settings with safe Egyptian retail defaults (EGP, 14% VAT, 80mm receipt, cashier discount caps, variance threshold, offline policy).
   - `PosApprovalService`: Manager/Owner PIN verification + immutable `AuditLog` persistence.
   - `PosInventoryService`: Branch-aware stock lookup, unit conversion (`factor * quantity`), variant stock support, atomic decrement/restock/damaged disposition, `InventoryMovement` ledger, and storefront cache invalidation.
   - `PosTerminalService`: RBAC-protected CRUD, subscription `posCount` limit enforcement, branch validation, terminal PIN verification, daily counter rollover.
   - `PosShiftService`: Active shift uniqueness per terminal, terminal/employee ownership & `posNodeScope` validation, cash movements (`CASH_IN`, `CASH_OUT`, `EXPENSE`, `CASH_DROP`, `SAFE_TRANSFER`, `ADJUSTMENT`), live X-report, accurate Z-report close with variance threshold check, manager-approved reopen.
   - `PosCheckoutService`: Server-authoritative cart preview, idempotent atomic checkout, split payments, Kashier session initiation, manual payment verification status, line/cart discounts & price overrides with approval checks, held carts CRUD, offline batch sync with conflict detection, receipt data & reprint tracking.
   - `PosReturnsService`: Full/partial returns, damaged/quarantine/restock dispositions, higher/lower-value exchanges, refund ledger, transaction voiding, idempotency & state validation.
   - `PosCustomerService`: Egyptian phone normalization, CRM search & quick-create, purchase/return history, loyalty earn/redeem, deferred credit sale & repayment ledger.
   - `PosReportsService`: Sales, financial, product, cashier, branch BI reports + evidence-based operational insights (peak hours, anomalies, low-stock reorder alerts).
4. **Controllers**: `PosController`, `PosCheckoutController`, `PosReturnsController`, `PosCustomersController`, `PosReportsController` — all protected by `StoreAccessGuard` and strict `@StoreRoles(...)`.

## Phase 4: Enterprise POS Frontend Redesign (`matager-client/`)
1. **API Client & Service (`src/lib/pos-api.ts` + updated `src/lib/cashier-service.ts`)**:
   - Strictly typed API methods for all new POS endpoints, idempotency key generation, and safe offline storage manager.
   - Fix `CashierAccessGate` quick-entry auth check and `PosCashierWorkspace` logout (`useAuth().logout()`).
2. **Bilingual i18n (`src/lib/i18n.ts`)**:
   - Add complete EN and AR translation keys for every POS screen, modal, receipt, shortcut, status, and error — maintaining 100% EN/AR parity verified by `npm test`.
3. **Thermal & A4 Print Styles (`src/app/globals.css`)**:
   - Add dedicated `@media print` rules for 58mm, 80mm, and A4 receipts with clean RTL Arabic rendering and zero UI chrome leakage.
4. **Redesigned Modular Cashier UI (`src/components/cashier/`)**:
   - `PosContext.tsx` for clean state management (multi-cart tabs, active shift, terminal, settings, offline queue).
   - `CashierAccessGate.tsx` with branch & terminal picker, opening float, PIN/password login, and AR/EN toggle.
   - `PosCashierWorkspace.tsx` using Matager semantic tokens, RTL/LTR logical classes, keyboard shortcuts, and USB/Bluetooth HID barcode scanner listener.
   - `CashierProductCatalog.tsx` with instant search (AR/EN/SKU/barcode), categories, favorites/recent, stock badges, variant & unit picker modal.
   - `CashierCartPanel.tsx` with multi-cart tabs, hold/resume, line/cart discounts, item notes, customer attach, and live server-aligned financial summary.
   - `CashierCheckoutModal.tsx` with split payments, Egyptian bill quick-tender (50/100/200/500 EGP), Kashier/Card/Wallet/InstaPay/Credit flows, and Manager PIN approval modal.
   - `CashierShiftModal.tsx` for cash in/out/expenses/drops, live X-report, and shift close Z-report.
   - `CashierTransactionsModal.tsx` for receipt lookup/reprint, full/partial returns, damaged disposition, and exchanges.
   - `CashierCustomerModal.tsx` for CRM search, quick-add with Egyptian phone, loyalty points, and credit balance.
   - `CashierReceiptPrint.tsx` for bilingual 58mm/80mm/A4 receipts with store branding, VAT breakdown, payment breakdown, QR, and print/reprint actions.
   - `CashierReportsDrawer.tsx` for in-POS BI summary & insights.
5. **Dashboard Settings Integration**:
   - Update `CashierPolicyTab.tsx` to load/save the full structured POS settings via `/stores/:storeId/pos/settings`.

## Phase 5: Comprehensive Automated Testing & Verification
- Backend unit, integration, and security Jest tests covering all 69+ scenarios from `docs/POS_SYSTEM_TESTING_MATRIX.md`.
- Frontend TypeScript check, ESLint check, i18n parity check, and Next.js production build.
- Backend TypeScript check and NestJS production build.
- Update `docs/API_INTEGRATION_MATRIX.md` and `docs/BUSINESS_WORKFLOWS.md`.
