# Environment Variables Audit

> **Audit Date:** 2026-12-07  
> **Security Notice:** No secret values are printed in this document. Only variable names, status, classification, and migration actions are listed.

---

## 1. `matager-client` Environment Variables

| Variable | `.env.example` | `.env.local` | Classification | Action |
|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Missing | Missing | Public | **ADD** (`http://localhost:4000/api/v1`) — primary backend gateway URL |
| `NEXT_PUBLIC_LANDING_URL` | Set | Set | Public | Keep |
| `NEXT_PUBLIC_DASHBOARD_URL` | Set | Set | Public | Keep |
| `NEXT_PUBLIC_STOREFRONT_URL` | Set | Set | Public | Keep |
| `NEXT_PUBLIC_CASHIER_URL` | Missing | Missing | Public | Document optional route override in `.env.example` |
| `NEXT_PUBLIC_SUPER_ADMIN_URL` | Missing | Missing | Public | Document optional route override in `.env.example` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Placeholder | Set | Public Web Config | **REMOVE from client** once direct Firebase SDK is retired |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | Set | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Placeholder | Set | Public Web Config | **REMOVE from client** |
| `KASHIER_API_KEY` | Absent | **SET** | **PRIVATE SECRET** | **REMOVE IMMEDIATELY** from `matager-client/.env.local` (lives in `matager-backend/.env`) |
| `KASHIER_SECRET_KEY` | Absent | **SET** | **PRIVATE SECRET** | **REMOVE IMMEDIATELY** from `matager-client/.env.local` (lives in `matager-backend/.env`) |
| `KASHIER_API_BASE_URL` | Absent | **SET** | Backend Config | **REMOVE** from `matager-client/.env.local` (lives in `matager-backend/.env`) |
| `KASHIER_MERCHANT_ID` | Absent | **SET** | Backend Config | **REMOVE** from `matager-client/.env.local` (lives in `matager-backend/.env`) |
| `WHOLESALE_WEBHOOK_URL` | Absent | Absent | Private Backend Config | Backend-only (`matager-backend/.env`) |

---

## 2. `matager-backend` Environment Variables

| Variable | `.env.example` | `.env` | Classification | Notes |
|---|---|---|---|---|
| `NODE_ENV`, `PORT`, `API_PREFIX`, `SWAGGER_ENABLED`, `CORS_ORIGINS`, `FRONTEND_URL` | Set | Set | Config | Active |
| `JWT_ACCESS_SECRET` | Set | Set | **PRIVATE SECRET** | Required (`>= 24` chars) |
| `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS` | Set | Set | Config | Active |
| `COOKIE_SECURE`, `COOKIE_DOMAIN` | Set / Empty | Set / Missing | Config | Refresh cookie flags |
| `ENCRYPTION_KEY` | Set | Set | **PRIVATE SECRET** | AES-256-GCM key for AdTracking pixels |
| `FIREBASE_PROJECT_ID` | Set | Set | Config | Active |
| `FIREBASE_WEB_API_KEY` | Set | Set | Backend Identity Toolkit | Used for email/password login & reset |
| `FIREBASE_CLIENT_EMAIL` | Set | **EMPTY** | **PRIVATE SECRET** | **BLOCKER** for live Firebase Admin SDK |
| `FIREBASE_PRIVATE_KEY` | Set | **EMPTY** | **PRIVATE SECRET** | **BLOCKER** for live Firebase Admin SDK |
| `FIREBASE_DATABASE_URL`, `FIREBASE_STORAGE_BUCKET` | Set | Set | Config | Storage bucket used by `StorageService` |
| `KASHIER_MERCHANT_ID`, `KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_API_BASE_URL`, `KASHIER_MODE` | Set | Set | **PRIVATE SECRETS** | Active in `KashierService` |
| `KASHIER_CHECKOUT_URL`, `KASHIER_WEBHOOK_URL` | Set | Missing | Config | Defaults to `https://checkout.kashier.io` |
| `REDIS_URL`, `REDIS_ENABLED` | Set | Set | Config / Secret | Redis connection with in-memory fallback |
| `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `CDN_BASE_URL`, `MAX_UPLOAD_SIZE_MB` | Set | Set | Config | Upload storage |
| `WHOLESALE_WEBHOOK_URL` | Empty | Missing | Private Config | Add to `env.validation.ts` |
