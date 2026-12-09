# Matager EG — End-to-End Business Workflows & Module Interactions

This guide documents how Matager's business modules interact across `matager-client` and `matager-backend`.

---

## 1. Store Owner Registration & Onboarding
1. Prospect completes the 6-step wizard in `AuthModal` (pricing tier, store identity, category, location, contact/password, review).
2. Frontend calls `POST /api/v1/auth/register/store-owner` via `AuthContext.registerStoreOwner`.
3. `AuthService.registerStoreOwner`:
   - Computes authoritative `tierPrice` server-side and caps `posCount` (`1..25`).
   - Creates the Firebase Auth user with custom claim `role: STORE_OWNER`.
   - Atomically batch-writes Firestore `User`, `Store`, default `Branch`, `PosTerminal[]`, and `Subscription`.
   - **Rollback:** If Firestore batch commit fails, deletes the newly created Firebase Auth user to prevent orphaned accounts.
   - Issues short-lived JWT access token + rotating HTTP-only `matager_refresh_token` cookie.
   - Fires bilingual welcome email (`MailTemplates.welcomeStoreOwner`) with real `storeId`.
4. User is redirected to `/dashboard?storeId=<storeId>`.

---

## 2. Cashier Provisioning & POS Shift Checkout
1. Authenticated `STORE_OWNER`, `MANAGER`, or `SUPER_ADMIN` provisions a cashier via `POST /api/v1/stores/:storeId/team` or `POST /api/v1/auth/register/cashier` (public unauthenticated registration is blocked with `401`/`403`).
2. Shift PINs are hashed with Argon2id and never returned in API responses.
3. Cashier signs in on `/cashier` via `POST /api/v1/auth/cashier/verify` (Email+Password or Employee ID+PIN).
   - PIN-only employees without a standalone `User` document receive a scoped `emp:<employeeId>` JWT (`role: CASHIER`, `scopedStoreId: store.id`) so they can never inherit `STORE_OWNER` permissions.
4. Cashier opens a shift (`POST /api/v1/stores/:storeId/pos/shifts/open`) and rings up orders (`POST /api/v1/stores/:storeId/orders/pos`).
5. `OrdersService.executeOrderTransaction` atomically decrements product `stockQty`, creates the `Transaction`, increments store `orders30d`/`gmv30d`, and increments POS terminal `todayOrders`/`todaySales`.

---

## 3. Public Storefront Shopping, Checkout & Kashier Payment
1. Shopper browses `/storefront` (`GET /api/v1/stores/public/:storeKey`), filters catalog, and adds items to the universal cart.
2. Checkout validates customer name, phone, and address (`validateStorefrontCheckout`) and calls `POST /api/v1/stores/:storeId/orders/storefront`.
3. `OrdersService` runs inside a Firestore `runTransaction`:
   - Rejects client-supplied prices for public storefront orders (always uses Firestore catalog price & product promo percentage).
   - Aggregates duplicate `productId` line items before checking stock (prevents overselling).
   - Re-verifies promo code `usageLimit` & expiry inside the transaction and increments `usedCount`.
   - Applies store/currency-aware VAT (`EGP` 14%, `SAR` 15%, `AED`/`OMR`/`BHD` 5%, `KWD`/`QAR` 0%, or `store.taxRate`).
   - Sends customer order confirmation email (`MailTemplates.orderConfirmation`).
4. If an online payment method is selected, frontend calls `POST /api/v1/payments/initiate` (with `Idempotency-Key` and allow-listed `redirectUrl`) and redirects to Kashier HPP.
5. Kashier confirms payment via `POST /api/v1/payments/webhooks/kashier` (HMAC-SHA256 verified, deduplicated, amount/currency matched) and shopper can track status via `GET /api/v1/orders/track/:orderNumber`.

---

## 4. Order Cancellation & Payment Refunds
- Transitioning an order to `CANCELLED` or `RETURNED` (`PATCH /api/v1/stores/:storeId/orders/:orderId/status`) or refunding a captured payment (`POST /api/v1/payments/:paymentId/refund`) executes a Firestore transaction that restores product `stockQty` and decrements store `orders30d`/`gmv30d`, then notifies the customer via email.

---

## 5. B2B Wholesaler Sourcing
1. Wholesaler registers via `WholesalerSignupWizard` -> `POST /api/v1/auth/register/wholesaler`, creating Firebase Auth + `User` + `Wholesaler` and sending a welcome email.
2. Wholesaler manages tiered catalog products on `/wholesaler` (role-guarded to `WHOLESALER` / `SUPER_ADMIN`).
3. Store owners browse wholesalers (`GET /api/v1/wholesalers`) and submit quote inquiries (`POST /api/v1/wholesalers/inquiries`), which verifies store membership (`AccountStatus.ACTIVE`), computes tier pricing server-side, and emails the wholesaler.

---

## 6. Super Admin Governance
1. Super Admin signs in at `/admin` via `POST /api/v1/auth/login` (must hold `UserRole.SUPER_ADMIN`).
2. All governance operations (`/api/v1/admin/overview`, `/admin/stores`, status changes, commission updates, store deletion, leads, feature flags, audit logs) require a valid `SUPER_ADMIN` JWT and record audit entries / send store status emails.


---

## Enterprise POS v2 Operational Workflows

1. **Shift & Cash Drawer Lifecycle**: Cashier selects branch + terminal → opens shift with opening float (backend prevents duplicate OPEN shifts on the same terminal and enforces dedicated `posNodeScope`). During shift, cash in/out, operational expenses, and cash drops are recorded in `PosCashMovement`. Live X-Report calculates `expectedCash = openingFloat + cashSales - cashRefunds + cashIn - cashOut - cashExpenses - cashDrops`. Closing a shift locks it permanently (Manager PIN required if `|variance| > cashVarianceThreshold`).
2. **Atomic Idempotent Checkout**: Frontend sends `Idempotency-Key` + `items[]` + `payments[]`. Backend independently resolves product/variant/unit-conversion prices, applies line/cart/promo/loyalty discounts (enforcing cashier cap & Manager PIN approval), computes EGP VAT (inclusive or exclusive), verifies payment allocations, creates `Transaction`, `Payment` ledger record(s), `InventoryMovement` ledger entries, decrements stock atomically, updates `Store.orders30d`/`gmv30d` and `PosTerminal.todaySales`/`todayOrders`, and invalidates `storefront:` Redis cache.
3. **Returns, Exchanges & Voids**: Full/partial returns validate remaining returnable quantities, require Manager PIN when configured, and route returned stock by explicit disposition (`RESTOCK` → sellable `stockQty`; `DAMAGED`/`QUARANTINE`/`DO_NOT_RESTOCK` → `damagedStockQty` without inflating sellable stock). Exchanges settle net difference cleanly.
4. **Offline Cash Resilience**: Offline sales are restricted to `CASH` up to `maxOfflineOrderTotal` with client UUID `idempotencyKey`. Upon reconnection, `POST /pos/offline-sync` deduplicates and reconciles queued sales, surfacing any stock conflicts.
