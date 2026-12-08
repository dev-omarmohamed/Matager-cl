# Matager EG — REST API Design & Contracts

**Base URL:** `/api/v1`
**OpenAPI / Swagger UI:** `/api/docs` (enabled in non-production or when `SWAGGER_ENABLED=true`)
**Content Type:** `application/json` (and `multipart/form-data` for file uploads)

---

## 1. Standard Response Format

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid credentials",
    "details": [],
    "requestId": "req_...",
    "timestamp": "2026-12-07T08:30:00.000Z"
  }
}
```

---

## 2. Endpoint Inventory

### Health (`/api/v1/health`)
- `GET /health` — Service, PostgreSQL, and Redis health status.

### Authentication (`/api/v1/auth`)
- `POST /auth/register/store-owner` — Atomic Store Owner signup + Store + Flagship Branch + Default POS Terminals + Subscription.
- `POST /auth/register/wholesaler` — Atomic Wholesaler signup + WholesalerProfile.
- `POST /auth/register/cashier` — Store-linked Cashier registration (creates User + TeamMember).
- `POST /auth/login` — Email + password authentication (returns accessToken + sets HTTP-only refresh cookie).
- `POST /auth/cashier/verify` — Cashier access verification (email+password OR storeId + employeeId/email + Shift PIN).
- `POST /auth/firebase-exchange` — Exchanges a valid Firebase ID token (verified via Firebase Admin) for a native Matager session (account migration path).
- `POST /auth/refresh` — Rotates HTTP-only refresh cookie and returns a new access token.
- `POST /auth/logout` — Revokes refresh token and clears cookie.
- `POST /auth/forgot-password` — Generates time-limited password reset token (non-enumerating response).
- `POST /auth/reset-password` — Resets password using valid token.
- `GET /auth/me` — Returns current authenticated user, role, permissions, and linked stores/wholesaler profile.

### Stores & Storefront (`/api/v1/stores`)
- `GET /stores/public` — List active public storefronts (cached in Redis).
- `GET /stores/public/:storeKey` — Get public store profile & storefront catalog by ID, legacyId, or subdomain.
- `GET /stores/:storeId` — Get authenticated store dashboard overview (KPIs, config, subscription, branches).
- `PATCH /stores/:storeId` — Update store profile & storefront configuration (mode, theme, POS sync, carriers).
- `GET /stores/:storeId/branches` — List store branches.
- `POST /stores/:storeId/branches` — Create a branch.

### Catalog & Products (`/api/v1/stores/:storeId/products`)
- `GET /stores/:storeId/products` — Paginated, filterable, searchable product list (`channel`, `category`, `search`).
- `POST /stores/:storeId/products` — Create product (with variants, bundles, promo metadata).
- `PATCH /stores/:storeId/products/:productId` — Update product.
- `POST /stores/:storeId/products/:productId/import-to-pos` — Set `sellingChannel` to `both`.
- `DELETE /stores/:storeId/products/:productId` — Soft-delete product.

### Orders & Checkout (`/api/v1/stores/:storeId/orders`)
- `GET /stores/:storeId/orders` — Paginated orders with status/channel filter & search.
- `GET /stores/:storeId/orders/:orderId` — Single order details with items & payments.
- `POST /stores/:storeId/orders/storefront` — Public FastCart checkout (server-side price/stock/promo validation + payment initiation).
- `POST /stores/:storeId/orders/pos` — Authenticated POS cashier checkout (atomic stock decrement + shift/terminal attribution).
- `PATCH /stores/:storeId/orders/:orderId/status` — Update order fulfillment status (`Pending -> Accepted -> Shipped -> Delivered / Cancelled / Returned`).
- `DELETE /stores/:storeId/orders/:orderId` — Cancel/remove order (owner/admin).

### POS Terminals & Shifts (`/api/v1/stores/:storeId/pos`)
- `GET /stores/:storeId/pos/terminals` — List store POS terminals with daily sales/orders.
- `POST /stores/:storeId/pos/terminals` — Create POS terminal.
- `PATCH /stores/:storeId/pos/terminals/:terminalId` — Update terminal status/staff/name.
- `DELETE /stores/:storeId/pos/terminals/:terminalId` — Delete terminal.
- `GET /stores/:storeId/pos/shifts` — List shifts.
- `POST /stores/:storeId/pos/shifts/open` — Open cashier shift with opening float.
- `POST /stores/:storeId/pos/shifts/:shiftId/close` — Close shift with closing float & variance calculation.

### Discounts & Promo Codes (`/api/v1/stores/:storeId/discounts`)
- `GET /stores/:storeId/discounts` — List store promo codes.
- `POST /stores/:storeId/discounts` — Create promo code.
- `POST /stores/:storeId/discounts/validate` — Public/POS promo code validation & discount preview.
- `PATCH /stores/:storeId/discounts/:discountId` — Update/pause promo code.
- `DELETE /stores/:storeId/discounts/:discountId` — Delete promo code.

### Team & RBAC (`/api/v1/stores/:storeId/team`)
- `GET /stores/:storeId/team` — List store team members (PINs never returned).
- `POST /stores/:storeId/team` — Invite/create staff or cashier account with hashed PIN & permissions.
- `PATCH /stores/:storeId/team/:memberId` — Update role, permissions, POS scope, or status.
- `DELETE /stores/:storeId/team/:memberId` — Remove team member & revoke store access.

### B2B Wholesalers (`/api/v1/wholesalers`)
- `GET /wholesalers` — List wholesalers (automatically enforces category-gated + allow-list visibility when `storeId` is passed).
- `GET /wholesalers/:wholesalerId` — Get wholesaler profile & catalog.
- `PATCH /wholesalers/:wholesalerId` — Update wholesaler profile (owner/admin).
- `POST /wholesalers/:wholesalerId/products` — Add/update wholesale product with validated volume tier ladder.
- `DELETE /wholesalers/:wholesalerId/products/:productId` — Delete wholesale product.
- `POST /wholesalers/inquiries` — Store owner submits B2B quote inquiry (server computes tier price).
- `GET /wholesalers/:wholesalerId/inquiries` — Wholesaler inquiry inbox.
- `PATCH /wholesalers/inquiries/:inquiryId/status` — Update inquiry status (`new -> quoted -> accepted / declined`).

### Payments (`/api/v1/payments`)
- `POST /payments/initiate` — Initiate payment with `Idempotency-Key` via configured `PaymentProvider` (Paymob, Stripe, Cash).
- `GET /payments/:paymentId` — Get server-verified payment status.
- `GET /payments/store/:storeId` — Store payment ledger & payouts.
- `POST /payments/webhooks/:provider` — Provider webhook receiver with HMAC/signature verification & idempotent state transition.
- `POST /payments/:paymentId/refund` — Initiate refund (owner/admin).

### Storage & CDN (`/api/v1/uploads`)
- `POST /uploads` — Authenticated multipart upload with MIME + magic-byte validation, size limits, and CDN URL return.
- `POST /uploads/presign` — Request signed direct-to-storage upload URL for large files.
- `GET /uploads/:fileId/signed-url` — Obtain time-limited signed download URL for private files.
- `DELETE /uploads/:fileId` — Delete file & metadata (ownership verified).

### Ad Tracking Pixels (`/api/v1/stores/:storeId/tracking`)
- `GET /stores/:storeId/tracking` — List store pixels (CAPI `accessToken` masked as `hasAccessToken: boolean`).
- `POST /stores/:storeId/tracking` — Create pixel (encrypts CAPI access token at rest).
- `PATCH /stores/:storeId/tracking/:pixelId` — Update pixel.
- `DELETE /stores/:storeId/tracking/:pixelId` — Delete pixel.

### Subscriptions & Pricing (`/api/v1/subscriptions`)
- `GET /subscriptions/plans` — Public pricing plans & POS-only definition.
- `POST /subscriptions/calculate` — Server-side authoritative pricing calculator.
- `GET /subscriptions/store/:storeId` — Store active subscription & billing history.

### Public Lead Requests (`/api/v1/requests`)
- `POST /requests/storeowners` — Enterprise store owner request (rate-limited + honeypot).
- `POST /requests/wholesalers` — Wholesale contact request (rate-limited + honeypot + optional webhook dispatch).

### Super Admin (`/api/v1/admin`)
- `GET /admin/overview` — Platform-wide KPIs (total stores, active/trial/pending/suspended, GMV, orders, POS nodes).
- `GET /admin/stores` — Paginated/filterable list of all platform stores.
- `POST /admin/stores` — Provision a new store tenant.
- `PATCH /admin/stores/:storeId/status` — Update store status (Active/Trial/Past Due/Suspended/Pending).
- `PATCH /admin/stores/:storeId/commission` — Update store commission rate.
- `DELETE /admin/stores/:storeId` — Soft-delete store tenant.
- `GET /admin/requests` — View enterprise store-owner & wholesaler lead requests.
- `GET /admin/audit-logs` — View immutable admin audit log trail.
- `GET /admin/feature-flags` & `PATCH /admin/feature-flags/:id` — Manage global/store feature flags.
