---
name: business-logic-reasoner
description: >-
  Enforces structured domain, state-machine, financial, and edge-case reasoning
  before implementing business logic in Matager EG. Use when designing or
  modifying orders, POS checkout, inventory stock, shift reconciliation,
  discounts, MENA VAT, Kashier payments/refunds, subscriptions, B2B wholesale
  inquiries, multi-tenant RBAC, or onboarding workflows.
---

# Goal

Eliminate subtle financial, inventory, concurrency, and authorization bugs in Matager EG by requiring a complete, written domain reasoning pass before writing or editing any business logic code across `matager-backend` or `matager-client`.

# Instructions

Before modifying code for any business workflow, explicitly map and verify the following 6 dimensions:

1. **Entity Lifecycle & State Machine Mapping**
   - Identify every affected collection from `FIRESTORE_COLLECTIONS` (26 canonical collections: `User`, `RefreshToken`, `Employee`, `Store`, `Branch`, `PosTerminal`, `Shift`, `Category`, `Product`, `PromoCode`, `PromoCodeRedemption`, `Transaction`, `TransactionItem`, `Payment`, `PaymentWebhookEvent`, `Payout`, `SubscriptionPlan`, `Subscription`, `Wholesaler`, `WholesalerProduct`, `WholesalerInquiry`, `AdTrackingPixel`, `StoredFile`, `LeadRequest`, `FeatureFlag`, `AuditLog`).
   - List all valid state transitions and explicitly block illegal ones:
     - **Orders (`Transaction`):** `PENDING` → `ACCEPTED` → `SHIPPED` → `DELIVERED`. Terminal states `CANCELLED` and `RETURNED` are irreversible and must never transition back to active states.
     - **B2B Inquiries (`WholesalerInquiry`):** `NEW` → `QUOTED` → `ACCEPTED` / `DECLINED`.
     - **POS Shifts (`Shift`):** `OPEN` → `CLOSED` (compute `expectedCash = openingFloat + cashTotal` and `variance = closingFloat - expectedCash`).
     - **Payments (`Payment`):** `PENDING` → `CAPTURED` / `FAILED` → `REFUNDED` (only `CAPTURED` payments may be refunded).

2. **Server-Authoritative Pricing, Currency & Regional Tax Rules**
   - Never trust client-supplied prices, discounts, commissions, or totals on `ONLINE` checkout, subscription registration, or B2B quotes.
   - Recompute authoritative values on `matager-backend`:
     - **Catalog & Promos:** Look up `Product` prices, apply `promoDiscountPercent`, and validate `PromoCode` (`isActive`, expiry, `usageLimit`, `minOrderAmount`, `maxDiscountAmount`) server-side.
     - **Regional MENA VAT:** Use `store.taxRate` when set; otherwise apply regional defaults (`EGP`: 14%, `SAR`: 15%, `AED`/`OMR`/`BHD`: 5%, `KWD`/`QAR`: 0%).
     - **Fees & Commissions:** Compute `commissionEarned` from `store.commissionRate` (default 5%) and `gatewayFee` (`0` for cash, `1.5%` otherwise).
     - **Subscriptions:** Compute `tierPrice` server-side (`tier_1`–`tier_5`, 150 EGP/mo extra POS, 200 EGP/mo POS-only, 10% annual discount, `posCount` 1–25, 550+ products → Enterprise lead capture).
     - **Wholesale Volume Tiers:** Enforce strictly ascending `minQty`, strictly descending `price`, `qty >= moq`, and server-computed `offeredPrice`.

3. **Authorization & Multi-Tenant Boundaries**
   - Verify caller identity, role (`SUPER_ADMIN`, `SUPPORT`, `FINANCE`, `STORE_OWNER`, `MANAGER`, `CASHIER`, `STOCK_KEEPER`, `WHOLESALER`, `CUSTOMER`), and store ownership/membership via `JwtAuthGuard`, `RolesGuard`, and `StoreAccessGuard`.
   - Enforce BOLA/IDOR checks whenever a resource is addressed by ID (`paymentId`, `inquiryId`, `fileId`, `orderId`, `storeId`).
   - Ensure scoped POS cashier PIN sessions (`emp:<employeeId>`) can never escalate to store-owner, dashboard, or cross-store operations.
   - Strip PII (`customerEmail`, `customerPhone`, `shippingAddress`) on public endpoints such as `GET /orders/track/:orderNumber`, and strip secrets (`pinHash`, `accessTokenEncrypted`) from all responses.

4. **Concurrency, Idempotency & Race Conditions**
   - Wrap multi-document stock, order, promo, and payment mutations inside `FirestoreService.runTransaction`.
   - Aggregate quantities across duplicate `productId` line items *before* checking `stockQty` to prevent overselling.
   - Enforce `Idempotency-Key` deduplication on `POST /payments/initiate` and `PaymentWebhookEvent` deduplication inside `runTransaction` on Kashier webhooks.
   - Never treat Redis cache entries (`storefront:*`, `subscriptions:*`) as a source of truth for inventory or financial balances.

5. **Data Integrity & Failure Rollback / Compensation**
   - Define exact compensation actions for cross-system writes that cannot share a single transaction:
     - **Onboarding (`AuthModule`):** If Firestore batch creation (`User`, `Store`, `Branch`, `PosTerminal`, `Subscription`) fails after Firebase Auth user creation, delete the newly created Firebase Auth user.
     - **Order Cancellation / Return / Refund:** Atomically restock product `stockQty`, reverse store `orders30d` / `gmv30d`, and set `paymentStatus = REFUNDED` on `RETURNED`.
     - **Refresh Token Replay:** If a rotated refresh token is replayed, revoke the entire `familyId` and invalidate Firebase Auth refresh tokens.
     - **External Side Effects:** Keep transactional emails (`MailModule`) fire-and-forget with `mail:dedup:<key>` so SMTP/Resend hiccups never corrupt committed orders.

6. **Edge-Case & Verification Checklist**
   - Explicitly test boundary values: zero/negative quantities, duplicate line items, expired or maxed-out promo codes, amount/currency mismatch on webhooks (`±0.01` tolerance), browser callback without webhook confirmation, and soft-deleted (`deletedAt`) stores or products.
   - Add or update unit and security specs (`*.service.spec.ts` and `*.security.spec.ts`) covering each failure and rollback path.

# Constraints

- **Backend-First Authority:** Never implement authoritative pricing, stock checks, commission math, or payment-status transitions exclusively in `matager-client`.
- **No Unverified Payment Confirmation:** Never mark an order or payment as `CAPTURED` from a browser redirect callback (`GET /payments/callbacks/kashier`) alone; only verified server-to-server webhooks or authenticated POS cash/card capture may confirm payment.
- **No Partial Orphaned Writes:** Never leave a Firebase Auth user, `Payment`, or `Transaction` in a half-committed state without rollback or idempotent recovery.
- **No Audit Blind Spots:** Every Super Admin governance mutation (store status, commission rate, soft delete, feature flag) must write an immutable `AuditLog` record.
