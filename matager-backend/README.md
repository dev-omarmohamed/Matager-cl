# Matager EG — Backend API (`matager-backend`)

Backend-first **NestJS 10 Modular Monolith** serving as the single source of truth and security authority for the Matager EG multi-tenant omnichannel commerce SaaS platform.

---

## 1. Architecture & Technology Stack

- **Runtime & Framework:** NestJS 10.4, Node.js 20+, TypeScript 5.7 (strict mode)
- **Identity & Database:** Firebase Admin SDK 13 (Firebase Auth + Cloud Firestore + Firebase Cloud Storage)
- **Payment Gateway:** Kashier (HMAC-SHA256 HPP order signing, webhook verification, refund handling)
- **Caching & Rate Limiting:** Redis 7 (`ioredis`) with graceful bounded in-memory fallback + `@nestjs/throttler`
- **Transactional Email:** Dual-transport `MailModule` (Nodemailer SMTP primary + Resend HTTP API fallback) with bilingual EN/AR RTL templates and deduplication
- **Security:** Helmet, explicit CORS allow-list (`credentials: true`), global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`), global `JwtAuthGuard`, `RolesGuard`, store-scoped `StoreAccessGuard` + `@StoreRoles(...)`, Argon2id Shift PIN hashing, AES-256-GCM CAPI token encryption, rotating HTTP-only refresh cookies with family reuse detection
- **API Documentation:** OpenAPI 3 / Swagger UI at `/api/docs`

---

## 2. Module Directory (`src/`)

| Path | Responsibility |
|---|---|
| `src/main.ts` | Server bootstrap, Helmet, CORS, cookie-parser, global `ValidationPipe`, `/uploads/` static serving, Swagger |
| `src/app.module.ts` | Root module wiring global guards (`ThrottlerGuard` -> `JwtAuthGuard` -> `RolesGuard`), `ResponseTransformInterceptor`, `GlobalExceptionFilter` |
| `src/config/env.validation.ts` | Startup environment validation |
| `src/infrastructure/firebase/` | `FirebaseAdminService` (Auth, Firestore, Storage + Identity Toolkit REST) and `FirestoreService` (CRUD, transactions, batches) |
| `src/common/` | `@Public`, `@Roles`, `@StoreRoles`, `@CurrentUser`, `StoreAccessGuard`, `GlobalExceptionFilter`, `ResponseTransformInterceptor`, `crypto.util.ts` |
| `src/modules/auth/` | Registration (Store Owner, Wholesaler, Owner-authorized Cashier), Login, Cashier PIN verification (`emp:<id>` scoped principal), Rotating Refresh Cookies, Logout, Password Reset, Email Verification |
| `src/modules/stores/` | Public storefront discovery & authenticated store profile, branches, and `storefrontConfig` updates |
| `src/modules/catalog/` | Store product catalog CRUD, pagination, POS import, soft-delete |
| `src/modules/orders/` | Storefront & POS transactional checkout (duplicate-SKU aggregation, atomic promo limit check, country-aware VAT, POS terminal counters, cancellation restocking), customer aggregation, public order tracking |
| `src/modules/pos/` | POS terminals CRUD and shift open/close tracking |
| `src/modules/discounts/` | Promo codes CRUD & public storefront validation |
| `src/modules/team/` | Store staff roster, roles, permissions, and Argon2id-hashed Shift PINs |
| `src/modules/payments/` | Kashier HPP initiation (with `redirectUrl` origin allow-list & `Idempotency-Key`), webhook verification, callback verification, transactional refunds |
| `src/modules/storage/` | Multipart uploads with MIME + magic-byte validation, 15MB Multer limit, multi-tenant store ownership check, Firebase/local signed URLs |
| `src/modules/wholesalers/` | B2B wholesaler profiles, tiered wholesale catalog, merchant quote inquiries |
| `src/modules/subscriptions/` | Public plan catalog, server-side pricing calculator, store subscription lookup |
| `src/modules/tracking/` | Ad tracking pixels (Meta/TikTok/GA4) with AES-256-GCM encrypted CAPI tokens |
| `src/modules/requests/` | Public rate-limited enterprise store-owner & wholesale partnership lead capture + email alerts |
| `src/modules/search/` | Public & store-scoped search endpoints |
| `src/modules/admin/` | `SUPER_ADMIN` platform overview, store provisioning, status/commission management, leads, feature flags, audit logs |
| `src/modules/mail/` | Centralized SMTP/Resend email delivery, deduplication, and bilingual EN/AR templates |
| `src/modules/health/` | `GET /api/v1/health` dependency health reporting (Firebase Admin, Redis, Kashier, Email) |

---

## 3. API Response Contract

All routes are prefixed with `/api/v1` (configurable via `API_PREFIX`):

- **Success:** `{ "success": true, "data": <payload>, "meta"?: { "page", "limit", "total", "totalPages" } }`
- **Error:** `{ "success": false, "error": { "code", "message", "details"?, "requestId"?, "timestamp" } }`

---

## 4. Environment Configuration

Copy `.env.example` to `.env` and configure your credentials. **Never commit `.env` to version control.**

| Group | Key Variables | Notes |
|---|---|---|
| **Server** | `NODE_ENV`, `PORT`, `API_PREFIX`, `CORS_ORIGINS`, `FRONTEND_URL`, `SWAGGER_ENABLED` | `CORS_ORIGINS` must include the Next.js origin for cookie auth |
| **Auth / Crypto** | `JWT_ACCESS_SECRET` (required, >=24 chars), `JWT_REFRESH_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`, `COOKIE_SECURE`, `ENCRYPTION_KEY` | Set `COOKIE_SECURE=true` in HTTPS production |
| **Firebase** | `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET` | `FIREBASE_CLIENT_EMAIL` & `FIREBASE_PRIVATE_KEY` are required for all live Firestore & Auth Admin operations |
| **Kashier** | `KASHIER_MERCHANT_ID`, `KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_API_BASE_URL`, `KASHIER_CHECKOUT_URL`, `KASHIER_MODE`, `KASHIER_WEBHOOK_URL` | Backend-only secrets |
| **Email** | `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `RESEND_API_KEY`, `LEADS_NOTIFICATION_EMAIL` | Uses SMTP primary with automatic Resend API fallback |
| **Redis / Storage** | `REDIS_URL`, `REDIS_ENABLED`, `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `CDN_BASE_URL`, `MAX_UPLOAD_SIZE_MB` | Redis degrades gracefully to in-memory cache if offline |

---

## 5. Setup, Running & Testing

```bash
# Install dependencies
npm install

# Start Redis (optional; falls back to in-memory cache if not running)
docker compose up -d redis

# Development watch mode
npm run start:dev

# Type-checking
npm run typecheck

# Production build & start
npm run build
npm run start:prod

# Automated Jest unit & security test suite (13 suites, 31 tests)
npm test
npm run test:cov
```

- **API Base URL:** `http://localhost:4000/api/v1`
- **Health Check:** `http://localhost:4000/api/v1/health`
- **Swagger Docs:** `http://localhost:4000/api/docs`

---

## 6. Firestore Security Rules

[firestore.rules](./firestore.rules) enforces a strict **deny-all** posture for direct browser SDK access (`allow read, write: if false`), ensuring 100% of data access flows through `matager-backend` using Firebase Admin SDK with RBAC and tenant isolation enforced server-side.
