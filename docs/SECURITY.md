# Matager — Security Hardening & Verification Report

> **Updated:** 2026-12-07

---

## 1. Security Vulnerabilities Remediated

| Vulnerability | OWASP API Category | Remediation Implemented | Verification |
|---|---|---|---|
| **Hardcoded Super Admin Auth** (`admin@matager.com` / `"2026"` / `"Demo Auto-Unlock"` in `matager-client/src/app/admin/page.tsx`) | API2 Broken Authentication | Replaced with real backend `POST /api/v1/auth/login` + RBAC check requiring `role === SUPER_ADMIN` | Source scan + `matager-client` build |
| **Private Kashier Secrets in Frontend `.env.local`** | Sensitive Data Exposure | Removed all `KASHIER_*` keys from `matager-client/.env.local`; backend-only ownership | Source & env audit |
| **IDOR on `GET /api/v1/payments/:paymentId`** | API1 Broken Object Level Authorization | Added `getPaymentForUser` verifying `SUPER_ADMIN`, `FINANCE`, store owner, or active employee | `payments.security.spec.ts` (PASS) |
| **Broken Access Control on `POST /api/v1/payments/:paymentId/refund`** | API5 Broken Function Level Authorization | Restricted via `@Roles(SUPER_ADMIN, STORE_OWNER, MANAGER, FINANCE)` + store ownership verification | `payments.security.spec.ts` (PASS) |
| **IDOR on `GET /api/v1/uploads/:fileId/signed-url`** | API1 BOLA | Added caller ownership & store-owner verification for private files | `storage.service.ts` |
| **IDOR on `POST /api/v1/wholesalers/inquiries`** | API1 BOLA | Verified authenticated user owns or belongs to `dto.storeId` | `wholesalers.security.spec.ts` (PASS) |
| **Client-Supplied Price Manipulation on Storefront Orders** | API6 Unrestricted Access to Sensitive Business Flows | Blocked fallback to client `unitPrice` on `ONLINE` storefront orders; server-authoritative catalog pricing only | `orders.service.spec.ts` (PASS) |
| **PII Leakage in Public Order Tracking** | API3 Broken Object Property Level Authorization | `GET /api/v1/orders/track/:orderNumber` strips `customerEmail`, `customerPhone`, `shippingAddress` | `orders.service.spec.ts` (PASS) |
| **Blind Self-Verification on `POST /api/v1/auth/verify-email`** | API2 Broken Authentication | Now checks authoritative `firebaseAdmin.auth.getUser(uid).emailVerified` before syncing to Firestore | `auth.service.ts` |
| **CSRF Defense-in-Depth on Refresh/Logout Cookies** | CSRF | Added `Origin` header validation against `CORS_ORIGINS` allowlist in `AuthController` | `auth.controller.ts` |
| **Blocking Redis `KEYS` Command** | API4 Unrestricted Resource Consumption | Replaced with non-blocking cursor-based `SCAN` loop in `CacheService.delByPrefix` | `cache.service.ts` |
| **Plaintext Ad Pixel Tokens & Base64 Product Images** | Cryptographic / Storage Failures | Migrated pixels to AES-256-GCM backend `TrackingModule`; migrated uploads to magic-byte-validated `POST /api/v1/uploads` | `crypto.util.spec.ts`, `storage.service.spec.ts` (PASS) |
| **Obsolete Mock Auth & Direct RTDB Next.js Routes** | Bypass / Shadow API | Deleted `matager-client/src/app/api/*` | Directory removed |
