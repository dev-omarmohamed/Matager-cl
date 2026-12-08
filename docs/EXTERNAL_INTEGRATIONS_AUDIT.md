# External Integrations Audit

> **Audit Date:** 2026-12-07

---

## 1. Firebase (Auth, Firestore, RTDB, Storage)

| Service | `matager-client` Current Usage | `matager-backend` Current Usage | Target Architecture |
|---|---|---|---|
| **Firebase Auth** | Direct client sign-in, signup, password reset, `onAuthStateChanged`, secondary app `matager_team_provisioner` | Firebase Admin SDK + Identity Toolkit REST API (`signInWithPassword`, `sendOobCode`, `resetPassword`) | **100% Backend-Owned.** Remove all direct client Firebase Auth workflows; frontend uses backend JWT + HTTP-only refresh cookie. |
| **Cloud Firestore** | Direct writes in `firestore-service.ts` (`User`, `Store`, `Transaction`, `TransactionItem`) | Primary database for all 16 modules via `FirestoreService` (Admin SDK) | **100% Backend-Owned.** Primary persistent database; deny-all client `firestore.rules`. |
| **Firebase RTDB** | Heavily used across `firestore-service.ts`, `storeowner-service.ts`, `cashier-service.ts`, `wholesalers.ts`, `storefront/page.tsx`, `admin/page.tsx`, and Next.js API routes | Initialized in `FirebaseAdminService` but unused | **Deprecate direct client RTDB writes.** All business data moves to backend Firestore APIs. |
| **Firebase Storage** | Imported in `firebase.ts`, unused; images saved as Base64 in RTDB | `StorageService` (`POST /api/v1/uploads`, magic-byte check, Firebase Storage or local disk + signed URLs) | **Backend-Authorized.** Frontend uploads via `POST /api/v1/uploads` (multipart) and displays returned CDN/storage URLs. |

---

## 2. Kashier Payment Gateway

- **Frontend (`matager-client`):** Zero code integration, but private keys (`KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_MERCHANT_ID`, `KASHIER_API_BASE_URL`) were left in `matager-client/.env.local`.
- **Backend (`matager-backend`):** `KashierService` and `PaymentsService` implement:
  - HPP order hash (`HMAC-SHA256` of `/?payment=${mid}.${orderId}.${amount}.${currency}` using `KASHIER_API_KEY`).
  - Hosted Checkout URL generation (`checkout.kashier.io`).
  - Webhook signature verification (`x-kashier-signature`, `timingSafeEqual`) + Firestore transaction idempotency (`PaymentWebhookEvent`) + amount/currency validation.
  - Browser callback query verification (`GET /api/v1/payments/callbacks/kashier`).
- **Required Changes:**
  - Remove Kashier secrets from `matager-client/.env.local`.
  - Fix backend IDOR on `GET /payments/:id` and `POST /payments/:id/refund`.
  - Connect `/storefront` checkout to `POST /api/v1/payments/initiate` -> redirect to Kashier HPP -> verify callback via `GET /api/v1/payments/callbacks/kashier`.
  - Legitimate browser-side exception: redirecting the customer's browser to Kashier's hosted checkout page (`checkoutUrl` generated and signed by backend).

---

## 3. Redis & Caching

- **Frontend:** None.
- **Backend:** `CacheService` (`ioredis`) with graceful bounded in-memory `Map` fallback (max 1000 keys), used for public storefront caching (`60s`), subscription plans (`3600s`), and lead-request IP rate limiting.
- **Required Improvement:** Replace blocking `KEYS` in `CacheService.delByPrefix` with cursor-based `SCAN`.

---

## 4. Webhooks & Third-Party Ad Pixels

- **Wholesale Lead Webhook (`WHOLESALE_WEBHOOK_URL`):** Currently duplicated in `matager-client/src/app/api/wholesale-requests/route.ts` and `matager-backend/src/modules/requests/requests.service.ts`. Consolidate exclusively in `matager-backend` and add to `env.validation.ts`.
- **Ad Tracking Pixels (Meta, Google, TikTok, Snapchat, etc.):** Currently stored plaintext in RTDB by `matager-client`. Migrate to `matager-backend` `TrackingModule` where CAPI access tokens are encrypted with AES-256-GCM.
