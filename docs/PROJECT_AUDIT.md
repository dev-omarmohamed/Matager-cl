# Matager — Complete System Project Audit (Fresh Re-Audit)

> **Audit Date:** 2026-12-07  
> **Scope:** `matager-client/` (Next.js 14.2.24) and `matager-backend/` (NestJS 10.4.15)  
> **Status:** Fresh discovery completed from current source code (zero prior assumptions reused).

---

## 1. Executive Summary

The Matager platform consists of two co-located applications in `C:\Users\localadmin\Desktop\Matager-MVP`:

| Application | Path | Stack | Current State |
|---|---|---|---|
| **Frontend** | `matager-client/` | Next.js 14.2.24, React 18.3.1, TypeScript 5.7.3, Tailwind CSS 3.4.17, Framer Motion, GSAP, Lenis, Firebase Web SDK 10.14.1 | Substantially updated UI with 6 full business surfaces (`/landing`, `/dashboard`, `/cashier`, `/storefront`, `/wholesaler`, `/admin`). **100% disconnected from `matager-backend`**; talks directly to Firebase RTDB, Firestore, Firebase Auth, and local Next.js mock/RTDB proxy routes. |
| **Backend** | `matager-backend/` | NestJS 10.4.15, TypeScript 5.7.3, Firebase Admin SDK 13.10.0, ioredis, Passport JWT, Argon2, Swagger, Helmet, Throttler | Well-structured 16-module NestJS modular monolith targeting Cloud Firestore + Firebase Auth + Kashier + Redis + Firebase/Local Storage. Contains several security gaps (IDORs, unvalidated client unitPrice fallback, missing email-verification token check), missing endpoints needed by the updated frontend, and empty `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` in `.env`. |

### Critical Architectural Findings

1. **Zero Frontend-Backend Integration:** `matager-client` makes zero HTTP calls to `matager-backend`. `NEXT_PUBLIC_API_URL` is not configured or used anywhere in `matager-client`.
2. **Direct Client-Side Firebase Writes (RTDB + Firestore):** `matager-client` executes privileged writes directly from the browser via Firebase Web SDK and RTDB REST endpoints (`stores/{uid}`, `subscription/{uid}`, `client/{uid}`, `wholesalers/{wid}`, `orders/{storeId}`, `pos_ledger/{storeId}`, Firestore `User`, `Store`, `Transaction`, `TransactionItem`).
3. **Database Split (RTDB vs. Firestore):** `matager-client` primarily reads/writes Firebase Realtime Database (RTDB), whereas `matager-backend` uses Cloud Firestore exclusively as the authoritative database. Unifying all data operations through `matager-backend` (backed by Cloud Firestore) eliminates this split.
4. **Hardcoded Super Admin Credentials in Client Code:** `matager-client/src/app/admin/page.tsx` gates `/admin` with client-side hardcoded checks (`admin@matager.com` or passcodes `"2026"`, `"admin2026"`, `"matager-root"`) stored in `sessionStorage`.
5. **Mock Auth Routes in Next.js:** `src/app/api/auth/login/route.ts` and `src/app/api/auth/register/route.ts` return synthetic tokens/profiles after artificial delays.
6. **Private Payment Secrets in Frontend `.env.local`:** `KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_API_BASE_URL`, and `KASHIER_MERCHANT_ID` exist in `matager-client/.env.local` (unused in client code) and must be removed from the frontend environment.
7. **Missing Kashier Frontend Integration:** Neither `/storefront` nor `/cashier` initiates payments through Kashier; orders are written directly to RTDB/Firestore without gateway verification.
8. **Base64 Image Storage in RTDB:** `ProductWizardModal.tsx` converts uploaded product images into Base64 Data URLs via `FileReader.readAsDataURL()` instead of uploading through `matager-backend` `/api/v1/uploads`.
9. **Backend Security Gaps to Remediate:**
   - IDOR on `GET /api/v1/payments/:paymentId`, `POST /api/v1/payments/:paymentId/refund`, `GET /api/v1/uploads/:fileId/signed-url`, and `POST /api/v1/wholesalers/inquiries`.
   - Price manipulation risk in `OrdersService.executeOrderTransaction` when `productId` is omitted/missing on public storefront orders.
   - `POST /api/v1/auth/verify-email` marks email verified without verifying a code/token.
   - `AdminService.provisionStore` creates Firebase Auth user without creating the corresponding Firestore `User` document.
   - `CacheService.delByPrefix` uses blocking Redis `KEYS` instead of `SCAN`.
10. **Missing Firebase Admin Credentials:** `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` are empty in `matager-backend/.env`. All backend logic, security, and tests will be built and verified, while live Firebase Admin connectivity requires the user to populate those two service-account values.

---

## 2. Repository & Version Control State

- Neither the workspace root (`Matager-MVP/`), `matager-client/`, nor `matager-backend/` currently contains a `.git` directory.
- Node.js `v24.22.1` and npm `12.2.2` are installed in the environment.

---

## 3. Audit Document Index

- [FRONTEND_AUDIT.md](file:///c:/Users/localadmin/Desktop/Matager-MVP/docs/FRONTEND_AUDIT.md) — Complete inventory of `matager-client`
- [BACKEND_AUDIT.md](file:///c:/Users/localadmin/Desktop/Matager-MVP/docs/BACKEND_AUDIT.md) — Complete inventory of `matager-backend`
- [INTEGRATION_AUDIT.md](file:///c:/Users/localadmin/Desktop/Matager-MVP/docs/INTEGRATION_AUDIT.md) — Feature-by-feature frontend/backend compatibility matrix
- [EXTERNAL_INTEGRATIONS_AUDIT.md](file:///c:/Users/localadmin/Desktop/Matager-MVP/docs/EXTERNAL_INTEGRATIONS_AUDIT.md) — Firebase, Kashier, Redis, Storage, CDN, and webhook audit
- [ENVIRONMENT_VARIABLES_AUDIT.md](file:///c:/Users/localadmin/Desktop/Matager-MVP/docs/ENVIRONMENT_VARIABLES_AUDIT.md) — Full inventory and public/private classification of all env vars
