# Matager EG — Enterprise POS System Architecture

## 1. Architectural Principles & Stack Alignment

The redesigned POS preserves Matager EG's production stack without introducing parallel databases or competing providers:

- **Backend**: NestJS 10.4 modular monolith, TypeScript strict mode, Firebase Admin SDK, Cloud Firestore (primary source of truth), Redis 7 (caching & distributed idempotency/locks — never financial truth), Kashier Payment Gateway, ExcelJS + PDFKit (with `arabic-persian-reshaper` + `bidi-js`).
- **Frontend**: Next.js 14 App Router, React 18, TypeScript, Tailwind CSS, Matager semantic design tokens (`src/theme/tokens.css`), unified `useLanguage()` / `dashboardTranslations` EN+AR i18n with full RTL/LTR logical utilities.
- **Backend-First Authority**: All prices, unit conversions, branch stock checks, discounts, tax calculations, payment allocations, shift balances, returns, loyalty points, and credit balances are computed and validated server-side.
- **Strict Multi-Tenant Isolation**: Every POS collection and query is scoped by `storeId` resolved through `StoreAccessGuard`, with role-based (`@StoreRoles`), terminal-based (`posNodeScope`), branch-based (`branchId`), and feature-flag (`FeatureConfigService`) enforcement.

---

## 2. Backend Module & Service Decomposition

`matager-backend/src/modules/pos/` is re-architected into focused, cohesive domain services (avoiding monolithic god-services):

```
src/modules/pos/
├── pos.module.ts
├── pos.controller.ts               # Terminals, Shifts, Cash Movements, Settings, Approvals
├── pos-checkout.controller.ts      # POS Checkout, Cart Preview, Held Carts, Offline Sync, Receipts
├── pos-returns.controller.ts       # Returns, Refunds, Exchanges, Void/Cancel
├── pos-customers.controller.ts     # POS Customer CRM, Loyalty, Deferred Credit Ledger
├── pos-reports.controller.ts       # POS Sales, Financial, Cashier, Branch, Product BI & Insights
├── dto/
│   ├── pos-terminal.dto.ts
│   ├── pos-shift.dto.ts
│   ├── pos-checkout.dto.ts
│   ├── pos-return.dto.ts
│   ├── pos-customer.dto.ts
│   ├── pos-settings.dto.ts
│   └── pos-report.dto.ts
├── services/
│   ├── pos-terminal.service.ts     # Terminal CRUD, subscription posCount enforcement, PIN verify, branch validation
│   ├── pos-shift.service.ts        # Open/close shift, cash movements (in/out/expense/drop), X/Z report, variance & reopen
│   ├── pos-checkout.service.ts     # Server-authoritative preview, idempotent atomic checkout, split payments, Kashier init, held carts, offline sync
│   ├── pos-returns.service.ts      # Full/partial returns, disposition-aware restocking, exchanges, refunds, voids
│   ├── pos-inventory.service.ts    # Branch stock resolution, unit conversion, immutable InventoryMovement ledger, storefront cache invalidation
│   ├── pos-customer.service.ts     # Egyptian phone normalization, CRM search/create, loyalty points, deferred credit ledger
│   ├── pos-approval.service.ts     # Manager/Owner PIN verification, discount/price-override/refund/reopen approval & AuditLog writer
│   ├── pos-settings.service.ts     # Store/branch/terminal POS config, receipt config, tax/rounding rules
│   └── pos-reports.service.ts      # Authoritative POS BI aggregations, KPIs, and evidence-based operational insights
└── utils/
    ├── money.util.ts               # Integer-piastre (×100) safe rounding, EGP formatting, VAT inclusive/exclusive math
    ├── phone.util.ts               # Egyptian (+20 / 01x) & international phone normalization
    └── pos-permissions.util.ts     # Role permission matrix, discount caps, terminal/branch scope checks
```

### Cross-Module Integration Points
- **Catalog (`CatalogService` & `Product`)**: Extended backward-compatibly with `barcode`, `barcodes[]`, `unitOfMeasure` (default `'piece'`), `unitConversions[]` (`{ unit, factor, price?, barcode? }`), `branchStock: Record<string, number>`, `damagedStockQty`, `minSellingPrice`, `taxExempt`, `taxRateOverride`, `costPrice` (now also updatable via `UpdateProductDto`).
- **Orders (`OrdersService` & `Transaction`)**: POS transactions remain in `FIRESTORE_COLLECTIONS.TRANSACTIONS` with `channel: 'POS'` so Dashboard overview, GMV, and Order History never double-count. `OrdersService` fixes the `DiscountsService` promo code bug (`status === 'ACTIVE'` + `endsAt`), fixes the `taxRate` percentage-to-decimal normalization (`taxRate > 1 ? taxRate / 100 : taxRate`), and invalidates `storefront:` Redis cache on stock mutations.
- **Payments (`PaymentsService` & `Payment`)**: Every POS checkout creates authoritative `Payment` ledger record(s) linked to `transactionId`. Cash payments mark `CAPTURED` when `amountTendered >= allocatedAmount`; Kashier payments create `PENDING` sessions and transition to `CAPTURED` only via verified Kashier webhook/callback; manual card/wallet/InstaPay/bank-transfer payments record `verificationStatus: 'MANUAL_RECORDED' | 'PENDING_VERIFICATION'` and reference numbers.
- **Discounts (`DiscountsService`)**: Fixed to store consistent `isActive` + `status` and `endsAt` + `expiresAt`, and reused for POS coupon validation.
- **Reports (`ReportsService`)**: Existing `POS_SHIFTS` report remains intact and enhanced; `PosReportsService` provides dedicated real-time POS operational BI and exports.
- **AuditLog (`FIRESTORE_COLLECTIONS.AUDIT_LOGS`)**: Every sensitive POS action (terminal CRUD, shift open/close/reopen, cash movement, manual discount, price override, return/refund/void, credit sale, approval) writes an immutable audit log entry.

---

## 3. Firestore Data Model & Indexes

### Existing Collections Extended (Backward-Compatible)
- **`Product`**: `+ barcode?, barcodes?, unitOfMeasure?, unitConversions?, branchStock?, damagedStockQty?, minSellingPrice?, taxExempt?, taxRateOverride?, lowStockThreshold?`
- **`PosTerminal`**: `+ branchId, allowedCashierIds?, supportedPaymentMethods?, receiptConfig?, hardwareConfig?, todayDate?, activeShiftId?`
- **`Shift`**: `+ branchId, cashierId, cashierName, openingNotes?, closingNotes?, cashSales, cashRefunds, cashIn, cashOut, cashExpenses, cashDrops, nonCashSales, paymentBreakdown, transactionCount, totalSales, varianceThresholdExceeded?, approvedBy?, reopenedHistory?`
- **`Transaction`**: `+ branchId, cashierId, customerId?, receiptNumber, idempotencyKey?, offlineClientId?, paymentAllocations[], taxInclusive, taxRateApplied, itemDiscountsTotal, cartDiscountAmount, promoDiscountAmount, roundingAdjustment, returnedAmount, returnedItems[], approvalId?, costOfGoodsSold?, receiptReprintCount, etaMetadata?`
- **`Store`**: `+ posConfig` (structured settings schema validated by `PosSettingsDto`)

### New Dedicated POS Collections (`FIRESTORE_COLLECTIONS`)
1. `PosCashMovement` (`POS_CASH_MOVEMENTS`): Shift-scoped cash in, cash out, operational expense, cash drop, safe transfer, adjustment (`id, storeId, branchId, terminalId, shiftId, type, category, amount, reason, reference, employeeId, employeeName, approvedBy?, createdAt`).
2. `PosHeldCart` (`POS_HELD_CARTS`): Server-persisted suspended carts (`id, storeId, branchId, terminalId, cashierId, label, customer, items[], discount, notes, status: 'HELD' | 'RESUMED' | 'DISCARDED', createdAt, expiresAt`).
3. `PosReturn` (`POS_RETURNS`): Returns & exchanges (`id, storeId, branchId, terminalId, shiftId, originalTransactionId, originalOrderNumber, type: 'FULL_RETURN' | 'PARTIAL_RETURN' | 'EXCHANGE', items[{ productId, variantId, quantity, unitPrice, refundAmount, reason, disposition: 'RESTOCK' | 'DAMAGED' | 'QUARANTINE' | 'DO_NOT_RESTOCK' }], refundMethod, refundTotal, exchangeTransactionId?, netDifference, status, cashierId, approvedBy?, idempotencyKey, createdAt`).
4. `InventoryMovement` (`INVENTORY_MOVEMENTS`): Immutable stock ledger (`id, storeId, branchId, productId, variantId?, type: 'POS_SALE' | 'POS_RETURN' | 'POS_EXCHANGE' | 'ONLINE_SALE' | 'ONLINE_RETURN' | 'ADJUSTMENT' | 'DAMAGED' | 'TRANSFER', quantityDelta, baseUnitDelta, unitOfMeasure, qtyBefore, qtyAfter, referenceId, referenceType, employeeId, reason, createdAt`).
5. `PosCustomer` (`POS_CUSTOMERS`): Store-scoped CRM customer profile (`id, storeId, name, nameAr?, phone, normalizedPhone, email?, address?, tier: 'REGULAR' | 'SILVER' | 'GOLD' | 'VIP', notes?, loyaltyPoints, creditEnabled, creditLimit, outstandingBalance, totalSpent, ordersCount, returnsCount, lastPurchaseAt, createdAt, updatedAt`).
6. `PosLoyaltyLedger` (`POS_LOYALTY_LEDGER`): Server-authoritative points earn/redeem ledger.
7. `PosCreditLedger` (`POS_CREDIT_LEDGER`): Server-authoritative deferred payment / repayment ledger.
8. `PosIdempotency` (`POS_IDEMPOTENCY`): Dedicated idempotency records (`key: ${storeId}:${operation}:${idempotencyKey}` → `status, responseSnapshot, createdAt`) for safe retries and offline sync deduplication.

### Composite Indexes (`matager-backend/firestore.indexes.json`)
- `Transaction`: `(storeId, shiftId)`, `(storeId, channel, createdAt DESC)`, `(storeId, branchId, createdAt DESC)`, `(storeId, idempotencyKey)`
- `Shift`: `(storeId, terminalId, status)`, `(storeId, openedAt DESC)`
- `PosTerminal`: `(storeId, branchId)`
- `PosCashMovement`: `(storeId, shiftId, createdAt DESC)`
- `PosReturn`: `(storeId, originalTransactionId)`, `(storeId, createdAt DESC)`
- `InventoryMovement`: `(storeId, productId, createdAt DESC)`
- `PosCustomer`: `(storeId, normalizedPhone)`
- `PosHeldCart`: `(storeId, status, createdAt DESC)`

---

## 4. State Machines & Financial Integrity

### Monetary Representation & Rounding (`money.util.ts`)
- All calculations convert amounts to **integer minor units (piastres = EGP × 100)** using `toMinorUnits(val)` / `fromMinorUnits(minor)` to eliminate IEEE-754 floating-point drift.
- Tax calculation supports both **tax-exclusive** (`tax = round(taxableBase * rate)`) and **tax-inclusive** (`tax = round(taxableBase - taxableBase / (1 + rate))`), respecting per-product `taxExempt` and `taxRateOverride`, and normalizing `store.taxRate` whether stored as `14` or `0.14`.
- Optional configurable cash rounding (none, nearest 0.25, nearest 0.50, nearest 1.00 EGP) is recorded explicitly as `roundingAdjustment`.

### Transaction Status State Machine
`DRAFT / HELD` → `PENDING_PAYMENT` (online/Kashier awaiting confirmation) → `PARTIALLY_PAID` (deferred/split pending) → `COMPLETED` → `PARTIALLY_RETURNED` → `RETURNED` | `EXCHANGED` | `VOIDED` | `CANCELLED`.
- Completed/voided/returned financial records are immutable; reversals occur via linked `PosReturn` / void entries.

### Payment Method Verification Matrix
| Method | Immediate Status | Verification Type | Shift Cash Impact |
|---|---|---|---|
| `CASH` | `CAPTURED` (requires `tendered >= allocated`) | `CASH_COLLECTED` | `+allocated` |
| `KASHIER_CARD` / `KASHIER_WALLET` | `PENDING` until webhook/callback | `GATEWAY_VERIFIED` | `0` |
| `CARD_TERMINAL` (external POS machine) | `CAPTURED` with `approvalCode`/`reference` | `MANUAL_RECORDED` | `0` |
| `INSTAPAY` / `BANK_TRANSFER` / `WALLET_MANUAL` | `PENDING_VERIFICATION` or `CAPTURED` with ref | `MANUAL_RECORDED` | `0` |
| `STORE_CREDIT` / `LOYALTY` | `CAPTURED` (atomic ledger debit) | `LEDGER_VERIFIED` | `0` |
| `DEFERRED_CREDIT` | `PARTIALLY_PAID` / `PENDING` (creates `PosCreditLedger` receivable) | `CREDIT_AUTHORIZED` | `0` |

### Shift Reconciliation Formula
$$\text{expectedCash} = \text{openingFloat} + \text{cashSales} - \text{cashRefunds} + \text{cashIn} - \text{cashOut} - \text{cashExpenses} - \text{cashDrops}$$
$$\text{variance} = \text{closingFloat} - \text{expectedCash}$$

### Idempotency & Atomicity Strategy
- Checkout, returns, and offline sync accept `Idempotency-Key` header or DTO `idempotencyKey`.
- Inside `firestore.runTransaction`, the service reads `PosIdempotency/{storeId}_{op}_{key}` first; if already committed, returns the stored result without deducting stock or writing duplicate records.
- All stock reads, promo checks, shift checks, and terminal reads occur before any writes inside the transaction.
- After transaction commit, `CacheService.delByPrefix('storefront:')` runs so the online storefront reflects updated stock immediately.

---

## 5. Security, Permissions & Approval Matrix

| Action | `STORE_OWNER` | `MANAGER` | `CASHIER` | `STOCK_KEEPER` | `FINANCE` |
|---|---|---|---|---|---|
| Access POS & Checkout | Yes | Yes | Yes (scoped) | No | No |
| Manage Terminals & POS Settings | Yes | Yes | No | No | No |
| Open / Close Own Shift | Yes | Yes | Yes | No | No |
| Close Any Shift / Reopen Shift | Yes | Yes | No | No | No |
| Manual Discount (≤ cashier cap) | Yes | Yes | Yes (if enabled) | No | No |
| Manual Discount (> cap) / Price Override | Yes | Yes | Manager PIN | No | No |
| Full/Partial Return & Refund | Yes | Yes | Manager PIN (configurable) | No | No |
| Void Transaction | Yes | Yes | Manager PIN | No | No |
| Cash In / Out / Expense / Drop | Yes | Yes | Yes (drop/expense within cap) | No | No |
| Deferred Credit Sale | Yes | Yes | Manager PIN | No | No |
| POS BI Reports & Exports | Yes | Yes | Shift summary only | No | Yes |

- **Manager PIN Approval (`PosApprovalService`)**: Verifies a `MANAGER` or `STORE_OWNER` employee's Argon2id PIN against `storeId`, ensures approver ≠ requesting cashier (unless policy allows owner self-approval), logs `AuditLog`, and returns an approval record embedded on the transaction/return.
- **Terminal & Branch Scoping**: If `Employee.posNodeScope === 'dedicated'`, checkout and shift open verify `terminalId === employee.posNodeId` (matching `id` or `legacyId`).

---

## 6. Frontend Architecture (`matager-client/`)

```
src/components/cashier/
├── PosContext.tsx                  # Centralized state (cart, multi-cart tabs, shift, terminal, settings, offline queue, hotkeys)
├── PosCashierWorkspace.tsx         # Adaptive responsive workspace shell + keyboard shortcut manager + barcode HID listener
├── CashierAccessGate.tsx           # Secure PIN/password auth, branch & terminal selector, opening float
├── CashierTopBar.tsx               # Store/branch/terminal status, online/offline indicator, sync badge, language (AR/EN), theme, shift menu
├── CashierProductCatalog.tsx       # Fast search (AR/EN/SKU/barcode), category pills, quick favorites/recent, variant & unit picker modal
├── CashierCartPanel.tsx            # Multi-cart tabs, line-level discount/price override/notes, customer selector, financial breakdown
├── CashierCheckoutModal.tsx        # Split payments, cash quick-bills (50/100/200/500 EGP), Kashier/InstaPay/Card/Credit, Manager PIN modal
├── CashierShiftModal.tsx           # Cash in/out/expense/drop, live X-report, close shift reconciliation + Z-report
├── CashierTransactionsModal.tsx    # Transaction history search, receipt reprint, full/partial return & exchange wizard
├── CashierCustomerModal.tsx        # CRM search, Egyptian phone quick-create, loyalty points & credit balance view
├── CashierReceiptPrint.tsx         # Bilingual AR/EN RTL-safe 58mm / 80mm / A4 thermal & invoice print template + QR
└── CashierReportsDrawer.tsx        # Embedded POS BI dashboard (sales, payment mix, cashier, branch, insights)
```

### Offline Resilience Strategy
- **IndexedDB / localStorage persistence**: Caches active catalog snapshot, store POS settings, active cart(s), and pending offline queue keyed by `storeId` + `terminalId`.
- **Safe Offline Policy**: When `navigator.onLine === false` and store policy `allowOfflineCashCheckout === true`, cash-only sales up to `maxOfflineOrderTotal` are queued with a client-generated UUID `idempotencyKey` and labeled `OFFLINE_PENDING_SYNC` (never presented as server-confirmed). Digital/Kashier/credit payments are blocked offline.
- **Auto-Sync on Reconnect**: `POST /stores/:storeId/pos/offline-sync` validates each queued item with idempotency, detects stock/price conflicts, reconciles successful sales, and surfaces conflict items for cashier/manager resolution.

---

## 7. Egyptian E-Invoicing Readiness (ETA)

Every POS transaction stores an extensible `etaMetadata` block (`taxRegistrationNumber`, `branchCode`, `activityCode`, `invoiceType: 'B2C' | 'B2B'`, `receiptUuid`, `submissionStatus: 'NOT_CONFIGURED' | 'PENDING' | 'SUBMITTED'`, `qrPayload`) without falsely claiming statutory ETA compliance until official ETA OAuth credentials and receipt signing are configured.
