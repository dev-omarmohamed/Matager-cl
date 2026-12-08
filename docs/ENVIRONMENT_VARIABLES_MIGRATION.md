# Environment Variables Migration Report

> **Completed:** 2026-12-07  
> **Security Notice:** Zero secret values are printed or logged in this document.

---

## 1. Actions Performed

1. **Removed Private Payment Secrets from `matager-client/.env.local`:**
   - Removed `KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_API_BASE_URL`, and `KASHIER_MERCHANT_ID` from `matager-client/.env.local`.
   - Verified they live exclusively in `matager-backend/.env`.
   - **Security Recommendation:** Because those Kashier credentials previously resided in `matager-client/.env.local`, rotate `KASHIER_API_KEY` and `KASHIER_SECRET_KEY` before going live in production.
2. **Removed Direct Firebase Client Configuration from `matager-client/.env.local` and `.env.example`:**
   - Retired `NEXT_PUBLIC_FIREBASE_*` variables from `matager-client` after removing all direct browser Firebase Auth, Firestore, RTDB, and Storage SDK calls.
3. **Added Central Backend Gateway URL to `matager-client`:**
   - Added `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1` to `matager-client/.env.local` and `matager-client/.env.example`.
4. **Updated `matager-backend/src/config/env.validation.ts`:**
   - Added `WHOLESALE_WEBHOOK_URL` validation field so all backend env vars are explicitly validated at startup.
5. **Verified Zero Secret Exposure in Frontend Source:**
   - Scanned `matager-client/src/**/*.{ts,tsx}` for `KASHIER_SECRET`, `KASHIER_API_KEY`, `FIREBASE_PRIVATE_KEY`, hardcoded admin credentials, and direct `firebase/*` imports: **0 violations found**.

---

## 2. Remaining Configuration Required (External Credentials)

| File | Variable | Status | Required Action |
|---|---|---|---|
| `matager-backend/.env` | `FIREBASE_CLIENT_EMAIL` | **EMPTY** | Populate from Firebase Console -> Project Settings -> Service Accounts -> Generate New Private Key |
| `matager-backend/.env` | `FIREBASE_PRIVATE_KEY` | **EMPTY** | Populate private key (with `\n` escaped) from the same Firebase service account JSON |
| `matager-backend/.env` | `KASHIER_WEBHOOK_URL` | Optional | Set to public HTTPS URL (`https://<api-domain>/api/v1/payments/webhooks/kashier`) in staging/production |
