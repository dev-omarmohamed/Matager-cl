# Matager — Architecture Decision Records (ADR Summary)

> **Updated:** 2026-12-07

---

## ADR-001: Keep Cloud Firestore as Primary Database (Retire Direct Client RTDB)
- **Context:** `matager-client` was updated to write directly to Firebase RTDB and partially to Firestore, while `matager-backend` uses Cloud Firestore exclusively via Firebase Admin SDK.
- **Decision:** Keep Cloud Firestore as the single authoritative persistent database accessed exclusively through `matager-backend` (`FirestoreService`). Retire direct client-side RTDB/Firestore writes.
- **Consequences:** Eliminates dual-database drift, enables ACID transactions (`runTransaction`) for order creation + stock decrement + payment webhook idempotency, and allows deny-all client Firestore security rules.

## ADR-002: Backend-Orchestrated Auth (Firebase Auth IdP + Backend JWT + HTTP-Only Refresh Cookie)
- **Context:** Direct browser Firebase Auth cannot enforce backend RBAC, server-side refresh token rotation/reuse detection, or unified cashier PIN verification.
- **Decision:** Use Firebase Auth as the identity provider (via Admin SDK for user creation/revocation and Identity Toolkit REST API for password login/reset), while issuing short-lived backend JWT access tokens (15m, kept in memory) and 48-byte opaque SHA-256 refresh tokens stored in HTTP-only cookies (`matager_refresh_token`) with family-based reuse detection in Firestore `RefreshToken`.
- **Consequences:** Protects refresh tokens from XSS, enables instant session revocation across devices, and supports both standard email/password login and POS cashier Employee ID + Argon2id Shift PIN verification.

## ADR-003: Server-Authoritative Pricing & Order Transactions
- **Context:** Client-supplied `unitPrice` on public storefront orders creates a price manipulation vector.
- **Decision:** On public storefront orders (`POST /api/v1/stores/:storeId/orders/storefront`), every line item MUST resolve a valid active `Product` belonging to `:storeId`, and unit prices are computed strictly server-side. Only authenticated POS terminal orders (`POST /api/v1/stores/:storeId/orders/pos`) may allow custom/walk-in items when authorized.

## ADR-004: Kashier Payment Gateway Ownership
- **Context:** Kashier keys were previously placed in `matager-client/.env.local` with no checkout integration.
- **Decision:** All Kashier credentials live exclusively in `matager-backend/.env`. Backend generates HMAC-SHA256 HPP checkout URLs, verifies webhook signatures (`x-kashier-signature` via `timingSafeEqual`), validates amount & currency, deduplicates webhook events in Firestore transactions, and is the sole authority to mark orders/payments captured.

## ADR-005: Replace Base64 Product Images with Backend Storage Uploads
- **Context:** `ProductWizardModal` encoded uploaded images as Base64 Data URLs in JSON.
- **Decision:** Route all media uploads through `POST /api/v1/uploads` (with magic-byte MIME verification, 10MB limit, tenant path isolation, and Firebase Storage / local CDN backing).

## ADR-006: Modular Monolith Over Microservices
- **Decision:** Keep `matager-backend` as a single NestJS modular monolith with clear module boundaries (`auth`, `stores`, `catalog`, `orders`, `payments`, `pos`, `discounts`, `team`, `tracking`, `subscriptions`, `requests`, `search`, `storage`, `wholesalers`, `admin`, `health`). Avoids unnecessary distributed complexity at MVP/growth scale.
