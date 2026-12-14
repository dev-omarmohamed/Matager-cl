---
name: nestjs-firestore-tenant-security
description: >-
  Guides secure NestJS 10 module development, Firestore/RTDB persistence, Redis
  caching, multi-tenant guards, and cryptographic integrations in
  matager-backend. Use when adding or modifying API endpoints, DTOs, guards,
  Firestore queries/indexes, CacheService keys, Kashier HMAC flows, or file
  upload handlers.
---

# Goal

Keep `matager-backend` strictly aligned with its Backend-First Modular Monolith architecture: deny-by-default authentication, airtight multi-tenant isolation, bounded Firestore/RTDB queries, non-blocking Redis caching, and OWASP API security hardening.

# Instructions

1. **Follow the Global NestJS HTTP & Guard Pipeline**
   - Respect the global execution order in `matager-backend/src/main.ts` and `app.module.ts`: `ThrottlerGuard` (120 req/60s) → `JwtAuthGuard` (deny-by-default) → `RolesGuard` → route-level `StoreAccessGuard` (`@StoreRoles(...)`) / `AdminPermissionGuard`.
   - Explicitly annotate unauthenticated routes with `@Public()` and apply tighter `@Throttle(...)` limits on auth, search, and lead-capture endpoints.
   - Define strict DTOs with `class-validator` / `class-transformer` decorators (`ValidationPipe` enforces `whitelist: true` and `forbidNonWhitelisted: true`).
   - Return raw payloads or `{ data, meta }` objects so `ResponseTransformInterceptor` wraps them in `{ success: true, data, meta }`; throw standard NestJS `HttpException` subclasses so `GlobalExceptionFilter` emits `{ success: false, error: { code, message, details, requestId, timestamp } }` without leaking internals.

2. **Use `FirestoreService` & Respect RTDB Fallback + Index Bounds**
   - Perform all persistence through `FirestoreService` (`src/infrastructure/firebase/`) using canonical names from `FIRESTORE_COLLECTIONS` (`src/common/enums/domain.enums.ts`) so Cloud Firestore and automatic RTDB fallback (`/matager_backend/<collection>/<docId>`) stay compatible.
   - Keep queries bounded (e.g., `SearchModule` caps scans at 250 docs and 50 items/page) and update `matager-backend/firestore.indexes.json` whenever introducing a new multi-field `where` + `orderBy` query.
   - Never relax `matager-backend/firestore.rules` (must remain strict deny-all `allow read, write: if false;` because all reads/writes go through Firebase Admin SDK on the backend).

3. **Apply Safe Caching & Invalidation (`CacheService`)**
   - Use `CacheService` (`src/modules/cache/`) with namespaced keys (`storefront:public:stores`, `storefront:store:<key>`, `subscriptions:plans:v1`, `mail:dedup:<key>`, `rl:*`).
   - Whenever mutating store profile, `storefrontConfig`, or catalog products, invalidate `storefront:*` via `delByPrefix` (which uses cursor-based Redis `SCAN`, never blocking `KEYS`).
   - Assume Redis may be offline (`REDIS_ENABLED=false` or in-memory `Map` fallback capped at 1,000 entries) and never rely on cache as an authoritative financial or stock ledger.

4. **Enforce Cryptography, Uploads & External Integration Hygiene**
   - **Passwords & PINs:** Hash cashier/terminal PINs with Argon2id (`src/common/utils/crypto.util.ts`) and never return `pinHash` (expose `hasPin: boolean`).
   - **Secrets at Rest:** Encrypt CAPI ad tokens with AES-256-GCM (`ENCRYPTION_KEY`, 12-byte random IV + auth tag) and mask as `hasAccessToken: boolean`.
   - **Kashier Payments:** Sign HPP hashes and verify `x-kashier-signature` / callback queries with HMAC-SHA256 + `crypto.timingSafeEqual`; validate `redirectUrl` against `FRONTEND_URL`/`CORS_ORIGINS` to prevent Open Redirects.
   - **Uploads (`StorageModule`):** Enforce `MAX_UPLOAD_SIZE_MB`, sanitize object keys against path traversal, validate file **magic bytes** (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), and verify tenant ownership before issuing 5-minute signed URLs.

5. **Add Security & Unit Tests Alongside Every Endpoint**
   - Add happy-path tests in `*.service.spec.ts` and BOLA/IDOR, privilege-escalation, signature-tampering, or validation tests in `*.security.spec.ts`.
   - Run `npm run typecheck` and `npm test` in `matager-backend/`.

# Constraints

- **No Direct Client Firestore Access:** Never suggest client-side Firestore SDK writes or permissive `firestore.rules`; backend Admin SDK is the sole authority.
- **No Unvalidated `redirectUrl` or Unchecked IDs:** Every ID-addressed resource must verify tenant membership unless the caller is `SUPER_ADMIN`.
- **No Blocking Redis Commands:** Never call Redis `KEYS` or `FLUSHALL` in application code.
- **No Emulator Leakage in Production:** Never bypass the `NODE_ENV=production` emulator guard in `FirebaseAdminService`.
- **No Legacy Era 1 Drift:** Do not introduce PostgreSQL, Prisma, or Paymob/Stripe code; follow the live Firebase Admin + Redis + Kashier stack.
