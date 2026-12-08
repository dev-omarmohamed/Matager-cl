# Backend Audit — `matager-backend/`

> **Audit Date:** 2026-12-07  
> **Source of Truth:** `c:\Users\localadmin\Desktop\Matager-MVP\matager-backend`

---

## 1. Architecture & Stack

- **Framework:** NestJS `10.4.15`, TypeScript `5.7.3`, Node.js 20 Alpine (Docker).
- **Database:** Cloud Firestore via `firebase-admin@^13.10.0` (deny-all client `firestore.rules`, 5 composite indexes in `firestore.indexes.json`).
- **Identity:** Firebase Auth (Admin SDK + Identity Toolkit REST API) + Backend JWT access tokens (`15m`) + Opaque SHA-256 refresh tokens in HTTP-only cookies (`matager_refresh_token`) with family-based reuse detection.
- **Cache & Rate Limiting:** Redis (`ioredis`) with bounded in-memory `Map` fallback + `@nestjs/throttler`.
- **Payments:** Kashier HPP (`KashierService` with HMAC-SHA256 order hash, webhook signature verification, callback query verification, Firestore idempotency).
- **Storage:** Firebase Storage or local disk (`STORAGE_LOCAL_DIR`) with magic-byte MIME validation and signed URLs.
- **Security Middleware:** `helmet`, CORS allowlist with `credentials: true`, `cookie-parser`, global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), global `JwtAuthGuard` + `RolesGuard` + `ThrottlerGuard`, `StoreAccessGuard`, Argon2id PIN hashing, AES-256-GCM ad-pixel token encryption.

---

## 2. Existing Modules (16 Feature Modules + 2 Global Infrastructure Modules)

`FirebaseModule`, `CacheModule`, `AuthModule`, `StoresModule`, `CatalogModule`, `OrdersModule`, `PaymentsModule`, `PosModule`, `DiscountsModule`, `TeamModule`, `TrackingModule`, `SubscriptionsModule`, `RequestsModule`, `SearchModule`, `StorageModule`, `WholesalersModule`, `AdminModule`, `HealthModule`.

---

## 3. Issues, Security Gaps & Missing Capabilities Identified

### High-Priority Security Gaps
1. **IDOR on `GET /api/v1/payments/:paymentId`**: Authenticated user can read any store's payment by ID without `StoreAccessGuard` or ownership check.
2. **Broken Access Control on `POST /api/v1/payments/:paymentId/refund`**: Any authenticated user (even a customer or rival store owner) can refund any payment! Must require store owner/manager or `SUPER_ADMIN` ownership check.
3. **IDOR on `GET /api/v1/uploads/:fileId/signed-url`**: No ownership/tenant check before issuing a signed URL for private/store files.
4. **IDOR on `POST /api/v1/wholesalers/inquiries`**: Does not verify the authenticated caller owns or belongs to `dto.storeId`.
5. **Unverified Email Verification (`POST /api/v1/auth/verify-email`)**: Marks `emailVerified: true` without validating any verification token/OOB code.
6. **Client-Supplied Price Fallback (`OrdersService.executeOrderTransaction`)**: When `item.productId` is omitted or not found in catalog, the server falls back to `item.unitPrice` supplied by the client—allowing price manipulation on public storefront checkout!
7. **Admin Store Provisioning Missing `User` Doc (`AdminService.provisionStore`)**: Creates Firebase Auth user without creating the Firestore `User/{uid}` document.
8. **Blocking Redis `KEYS` Command (`CacheService.delByPrefix`)**: Should use cursor-based `SCAN` to avoid blocking Redis under load.
9. **CSRF / Origin Check on Cookie-Based Refresh/Logout**: Refresh token is sent via HTTP-only cookie (`sameSite: 'lax'`); adding explicit Origin/Referer validation against `CORS_ORIGINS` hardens cross-site protection.

### Missing Endpoints Required by `matager-client`
1. **Public Order Tracking (`GET /api/v1/orders/track/:orderNumber`)** & customer order cancellation (`POST /api/v1/orders/track/:orderNumber/cancel`) for `/storefront` customer order timeline.
2. **Store Customers Derivation (`GET /api/v1/stores/:storeId/customers`)** for `/dashboard#customers` (`CustomersPanel`).
3. **Team Member Update (`PATCH /api/v1/stores/:storeId/team/:memberId`)** for editing role/permissions/PIN/shift.
4. **Discount Update/Toggle (`PATCH /api/v1/stores/:storeId/discounts/:discountId`)** for enabling/disabling or editing promo codes.
5. **POS Terminal Update (`PATCH /api/v1/stores/:storeId/pos/terminals/:terminalId`)** for updating terminal status/PIN/branch.
6. **Wholesaler Product Delete (`DELETE /api/v1/wholesalers/:wholesalerId/products/:productId`)** & **Wholesaler Profile Update (`PATCH /api/v1/wholesalers/:wholesalerId`)**.
7. **Merchant Sent Wholesale Inquiries (`GET /api/v1/wholesalers/inquiries/store/:storeId`)** so `WholesalerPanel` can display the merchant's own inquiries.
8. **Environment Validation Cleanup**: Add `WHOLESALE_WEBHOOK_URL` to `env.validation.ts`; clean up unused `JWT_REFRESH_SECRET` documentation.

### Configuration Blocker
- `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` are empty in `matager-backend/.env`. Live Firestore/Firebase Auth operations will return `503 Service Unavailable` until those service account credentials are provided.
