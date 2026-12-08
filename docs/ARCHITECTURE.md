# Matager — Target System Architecture (Backend-First)

> **Updated:** 2026-12-07  
> **Architecture Pattern:** Backend-First Modular Monolith (NestJS) + Thin Presentation Client (Next.js 14)

---

## 1. High-Level Architecture

```text
                       END USERS (Merchants, Cashiers, Shoppers, Wholesalers, Admins)
                                             |
                                             v
                              MATAGER CLIENT (matager-client)
                          Next.js 14 App Router • React 18 • Tailwind
                    Centralized API Client (src/lib/api-client.ts) + AuthContext
                                             |
                              HTTPS / REST (/api/v1/*) + HTTP-only Refresh Cookie
                                             |
                                             v
                              MATAGER BACKEND (matager-backend)
                         NestJS 10.4 Modular Monolith • Swagger / OpenAPI
            +--------------------------------+--------------------------------+
            |                                |                                |
            v                                v                                v
    FIREBASE PLATFORM                 KASHIER PAYMENT                   REDIS CACHE
  - Firebase Auth (IdP)                 GATEWAY                       - Public Storefront
  - Cloud Firestore (Primary DB)      - HPP Checkout Signing          - Plan Catalog
  - Firebase Storage (Media)          - HMAC-SHA256 Webhooks          - Rate Limiting
```

---

## 2. Responsibility Boundaries

### `matager-client` (Presentation & UX Only)
- Renders all 6 surfaces (`/landing`, `/dashboard`, `/cashier`, `/storefront`, `/wholesaler`, `/admin`) preserving existing visual identity, animations, i18n (`en`/`ar`), and dark/light theming.
- Communicates exclusively with `matager-backend` via `src/lib/api-client.ts` (`NEXT_PUBLIC_API_URL`).
- Holds **only** short-lived JWT access token in memory + relies on HTTP-only `matager_refresh_token` cookie for session restoration and silent refresh.
- Contains **zero** private secrets (`KASHIER_*`, Firebase Admin keys) and **zero** direct privileged Firestore/RTDB/Firebase Auth mutations.
- **Documented Legitimate Browser-Side Exceptions:**
  1. Redirecting the shopper's browser to Kashier's backend-signed Hosted Payment Page (`checkoutUrl`), then verifying the return callback through `GET /api/v1/payments/callbacks/kashier`.
  2. File selection via `<input type="file">`, uploaded via multipart `POST /api/v1/uploads` (replacing Base64 Data URLs).
  3. Local browser UX preferences: theme (`light`/`dark`), locale (`en`/`ar`), shopping cart persistence (`localStorage` for guest FastCart before checkout), and `BroadcastChannel` cross-tab cart sync.

### `matager-backend` (Single Source of Truth & Security Authority)
- Owns **100%** of authentication, JWT lifecycle, RBAC (`RolesGuard`), tenant isolation (`StoreAccessGuard`), input validation (`ValidationPipe`), business rules, Firestore transactions, server-side pricing/VAT/commission calculations, search, Kashier signing/webhooks, Redis caching, encrypted Ad Tracking CAPI tokens, and file upload validation/storage.
- Enforces deny-all client `firestore.rules` (`allow read, write: if false`).

---

## 3. API Contract Standard

- **Base Path:** `/api/v1` (Swagger UI at `/api/docs`).
- **Success Envelope:** `{ "success": true, "data": <payload>, "meta"?: { "page", "limit", "total", "totalPages" } }`
- **Error Envelope:** `{ "success": false, "error": { "code", "message", "details"?, "requestId"?, "timestamp" } }`
- **Auth Header:** `Authorization: Bearer <accessToken>` + `credentials: 'include'` for `/auth/refresh` and `/auth/logout`.
- **Idempotency:** `Idempotency-Key` header on payment initiation (`POST /api/v1/payments/initiate`).
