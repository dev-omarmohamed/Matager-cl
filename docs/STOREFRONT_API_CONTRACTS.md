# Matager EG — Customer Storefront API Contracts

All endpoints are prefixed with `/api/v1` and return the standard envelope `{ "success": true, "data": ... }` (or `{ "success": false, "statusCode": ..., "message": ... }`).

---

## 1. Public Storefront & Catalog Endpoints (`@Public()`)

### `GET /storefront/:storeKey`
Resolves store by `id`, `subdomain`, `customDomain`, or `legacyId`. Rejects deleted, suspended, or disabled storefronts (`404`/`403`).
- **Response (`data`)**:
  - `store`: Sanitized public store profile (`id`, `name`, `nameAr`, `subdomain`, `customDomain`, `category`, `currency`, `logoUrl`, `bannerUrl`, `description`, `descriptionAr`, `phone`, `whatsapp`, `email`, `address`, `workingHours`, `socialLinks`, `policies`, `branches`, `storefrontConfig`, `fulfillmentConfig` public subset, `taxRate`, `taxInclusive`).
  - `storefrontFeatures`: Map of enabled `storefront.*` feature flags.
  - `categories`: Top categories with product counts.
  - `featuredProducts`, `newArrivals`, `onSaleProducts`: Projected `PublicProduct[]`.
  - `trackingPixels`: Public client-safe pixel IDs only (`platform`, `pixelId` — never CAPI secret tokens).

### `GET /storefront/:storeKey/products`
Paginated, filtered, sorted public product listing.
- **Query Params**: `q`, `category`, `brand`, `minPrice`, `maxPrice`, `inStock` (`true|false`), `onSale` (`true|false`), `color`, `size`, `sortBy` (`featured|newest|price_asc|price_desc|discount|rating`), `page` (default `1`), `limit` (default `24`, max `60`).
- **Response (`data`)**: `{ items: PublicProduct[], total, page, limit, totalPages, facets: { categories, brands, priceRange, colors, sizes } }`.

### `GET /storefront/:storeKey/products/:productKey`
Single product detail by `id` or `slug`.
- **Response (`data`)**: `{ product: PublicProduct, ratingSummary: { average, count, distribution }, reviews: PublicReview[], questions: ProductQuestion[], relatedProducts: PublicProduct[] }`.

### `GET /storefront/:storeKey/categories`
- **Response (`data`)**: `Array<{ name, slug, count, imageUrl? }>`.

### `GET /storefront/:storeKey/search/suggest?q=...`
Fast Arabic-normalized autocomplete.
- **Response (`data`)**: `{ products: PublicProductSummary[], categories: string[] }`.

### `GET /storefront/:storeKey/shipping/quote`
Computes Egyptian shipping & COD availability from `store.fulfillmentConfig`.
- **Query Params**: `governorate`, `subtotal`, `paymentMethod` (`COD|KASHIER|MANUAL_TRANSFER`), `fulfillmentType` (`DELIVERY|PICKUP`), `promoCode?`.
- **Response (`data`)**: `{ supported, shippingFee, freeShippingThreshold, remainingForFreeShipping, estimatedDays, codAllowed, codFee, codRestrictionReason?, pickupAvailable, availablePaymentMethods }`.

### `GET /storefront/:storeKey/sitemap`
Returns tenant-scoped published product slugs/IDs and categories for XML sitemap generation.

---

## 2. Cart, Checkout, Payments & Order Tracking

### `POST /storefront/:storeKey/cart/validate` (`@Public()`)
Revalidates guest or customer cart items against live catalog prices, variant stock, and optional coupon.
- **Body**: `{ items: [{ productId, variantId?, quantity }], promoCode? }`.
- **Response**: `{ items: ValidatedCartItem[], issues: CartValidationIssue[], subtotal, promoDiscount, promoError?, freeShipping }`.

### `POST /stores/:storeId/orders/storefront` (`@Public()`, optional `Authorization: Bearer <customerJwt>`, optional `Idempotency-Key` header)
Creates an authoritative online order inside a Firestore transaction.
- **Body**:
  - `customerName`, `customerPhone`, `customerEmail?`
  - `shippingAddress` (string summary) + `structuredAddress?: { governorate, city, district?, street, building?, floor?, apartment?, landmark?, notes? }`
  - `fulfillmentType?: 'DELIVERY' | 'PICKUP'`, `pickupBranchId?`
  - `paymentMethod`: `'COD' | 'KASHIER' | 'CARD' | 'MOBILE_WALLET' | 'MANUAL_TRANSFER' | 'INSTAPAY'`
  - `manualTransferRef?: string`, `manualTransferNote?: string`
  - `promoCode?: string`
  - `items`: `[{ productId, variantId?, quantity }]`
- **Response**: `{ id, orderNumber, status, paymentStatus, subtotal, discountAmount, shippingFee, codFee, taxAmount, totalAmount, currency, trackingToken, items }`.

### `POST /payments/initiate` (`@Public()`, `Idempotency-Key` required)
Initiates Kashier HPP session only for orders in payable state (`PENDING_PAYMENT` / `PENDING` and not `CANCELLED`/`RETURNED`/`CAPTURED`).

### `POST /payments/manual-transfer` (`@Public()`)
Records manual transfer reference/proof for a `MANUAL_TRANSFER`/`INSTAPAY` order, setting payment status to `PENDING_VERIFICATION` for merchant review.

### `GET /orders/track/:orderNumber` (`@Public()`)
- **Query Params**: `phone?` (verifies customer phone against order; when verified, returns full status timeline, shipping summary, and items; without verification, returns minimal non-PII status only or rejects if store requires verification).

---

## 3. Customer Auth, Account, Engagement & Returns

### Authentication
- `POST /auth/customer/register` — `{ storeKey, name, phone, email?, password }` -> creates tenant-scoped `CUSTOMER` user + issues JWT access token & refresh cookie.
- `POST /auth/customer/login` — `{ storeKey, identifier (email or phone), password }` -> authenticates `CUSTOMER` scoped to `storeId`.

### Customer Account (`@Roles(UserRole.CUSTOMER)`)
- `GET /storefront/:storeKey/customer/profile` & `PATCH /storefront/:storeKey/customer/profile`
- `GET /storefront/:storeKey/customer/addresses`, `POST ...`, `PATCH .../:addressId`, `DELETE .../:addressId`
- `GET /storefront/:storeKey/customer/orders` — Paginated customer orders for this store.
- `POST /storefront/:storeKey/customer/orders/:orderId/cancel` — Policy-aware self-service cancellation (only before `SHIPPED`; restocks atomically + logs `InventoryMovement`).
- `POST /storefront/:storeKey/customer/orders/:orderId/return` — Submits `ReturnRequest` for `DELIVERED` orders.
- `GET /storefront/:storeKey/customer/cart`, `PUT ...` (sync/merge guest cart).
- `GET /storefront/:storeKey/customer/wishlist`, `POST .../:productId`, `DELETE .../:productId`, `POST .../merge`.

### Engagement (`@Public()` / Customer)
- `POST /storefront/:storeKey/products/:productId/reviews` (Customer auth; sets `verifiedPurchase` by checking `Transaction` history).
- `POST /storefront/:storeKey/products/:productId/questions` (`@Public()` / Customer).
- `POST /storefront/:storeKey/back-in-stock` (`@Public()` — `{ productId, variantId?, email?, phone? }`).
- `POST /storefront/:storeKey/newsletter` (`@Public()` — `{ email, name? }`).
- `POST /storefront/:storeKey/events` (`@Public()`, rate-limited — tenant-scoped analytics event ingestion).
