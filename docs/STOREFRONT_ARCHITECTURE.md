# Matager EG — Customer Storefront Architecture

## 1. Architectural Principles

1. **Preserve Core Stack**: Next.js 14 (App Router, TypeScript, Tailwind CSS) + NestJS 10.4 + Cloud Firestore (via Firebase Admin SDK) + Redis 7 + Kashier Payment Gateway.
2. **Single Source of Truth**: Reuse `Store`, `Product`, `Transaction`, `PromoCode`, `Payment`, `InventoryMovement`, and `StoreFeatureConfig` collections. Storefront and POS share authoritative catalog, pricing, discounts, and inventory.
3. **Strict Multi-Tenant Isolation**: Every public and customer request is resolved to an authoritative `Store` record (`status` in `ACTIVE | TRIAL`, `!deletedAt`, `storefront.enabled !== false`). Public responses pass through explicit DTO/projection mappers that strip internal merchant fields (`costPrice`, `minSellingPrice`, `branchStock`, `damagedStockQty`, `posConfig`, `ownerId`, `commissionRate`, `gmv30d`, `orders30d`).
4. **Server-Authoritative Commerce**: Prices, variant prices, promo discounts, shipping fees, COD fees, tax (respecting `taxExempt`, `taxRateOverride`, `taxInclusive`), and totals are always computed and validated on the backend inside Firestore transactions.

---

## 2. Multi-Tenant Resolution & Routing Strategy

```mermaid
flowchart LR
    Req["Incoming Request"] --> MW["Next.js Middleware"]
    MW -->|"merchant.matager.eg"| Rewrite1["Rewrite -> /store/merchant/..."]
    MW -->|"custom-domain.com"| Rewrite2["Resolve Domain -> /store/:slug/..."]
    MW -->|"/store/:slug/..."| Direct["Direct Storefront Route"]
    MW -->|"/storefront?storeId=..."| Legacy["Backward-Compatible Redirect/Render"]
    Rewrite1 --> BE["NestJS StorefrontModule"]
    Rewrite2 --> BE
    Direct --> BE
    BE --> Resolver["StorefrontResolverService (Unified)"]
```

### Unified Store Resolution (`StorefrontResolverService`)
- Single authoritative resolver used by `StoresService`, `StorefrontService`, `OrdersService`, `DiscountsService`, and `PaymentsService`.
- Supports lookup by:
  1. `id`
  2. `subdomain` (exact & normalized slug)
  3. `customDomain` (normalized host, stripped of `www.` and port)
  4. `legacyId`
- Enforces active store guard (`!deletedAt`, `status` in `['ACTIVE', 'TRIAL']`, and `storefront.enabled !== false`).
- Per-tenant Redis cache keys: `storefront:tenant:<storeId>:*` and `storefront:resolve:<key>`, enabling **tenant-scoped invalidation** (`delByPrefix('storefront:tenant:' + storeId)`) instead of global cache wiping.

---

## 3. Backend Domain Architecture (`matager-backend`)

### New / Enhanced Modules
1. **`StorefrontModule` (`src/modules/storefront/`)**:
   - `StorefrontResolverService`: Unified tenant resolution + public store/product projection mappers (`toPublicStore`, `toPublicProduct`).
   - `StorefrontCatalogService`: Paginated, filtered, sorted public product listing (`GET /storefront/:storeKey/products`), single product detail + related products (`GET /storefront/:storeKey/products/:productKey`), category tree with counts (`GET /storefront/:storeKey/categories`), Arabic-normalized search & autocomplete (`GET /storefront/:storeKey/search`), and public sitemap payload (`GET /storefront/:storeKey/sitemap`).
   - `StorefrontShippingService`: Egyptian governorates & delivery zones engine reading `store.fulfillmentConfig`, computing flat/zone/order-value shipping fees, free-shipping thresholds, pickup availability, and COD eligibility/fees.
   - `StorefrontEngagementService`:
     - **Customer Cart** (persistent server-side cart keyed by customer UID or signed session token + guest-to-customer merge & live stock/price revalidation).
     - **Wishlist** (customer-scoped add/remove/list/merge).
     - **Reviews & Q&A** (verified-purchase badge check against `Transaction`, merchant moderation status, aggregate rating calculation).
     - **Back-in-Stock & Newsletter Subscriptions** (tenant-scoped, opt-in, deduplicated).
     - **Storefront Analytics Events** (tenant-scoped event ingestion for views, searches, cart adds, checkout starts — separate from authoritative backend order events).
   - `StorefrontCustomerOrdersService`: Customer order history, secure guest order tracking (requiring `orderNumber` + normalized `phone` last-4 or full phone / access token), policy-aware self-service order cancellation, and return request submission (`ReturnRequest` collection integrated with merchant workflow).
2. **`AuthModule` Extension**:
   - Customer registration (`POST /auth/customer/register`) and login (`POST /auth/customer/login` or standard `/auth/login` with `surface: 'storefront'`, `role: CUSTOMER`, tenant-scoped `storeId`).
   - Customer profile & Egyptian address book (`GET/PATCH /storefront/:storeKey/customer/profile`, `POST/PATCH/DELETE /storefront/:storeKey/customer/addresses`).
3. **`OrdersModule` Hardening**:
   - `Idempotency-Key` support on `POST /stores/:storeId/orders/storefront` (using `StorefrontIdempotency` collection/key).
   - Authoritative variant price & stock validation and atomic decrement (`Product.stockQty` + `variant.stockQty` when matched).
   - Writes `InventoryMovement` audit entries for online sales and cancellations/restocks so POS and Storefront share a unified ledger.
   - Full tax calculation parity with POS (`taxExempt`, `taxRateOverride`, `taxInclusive`).
   - Server-calculated shipping fee, `FREE_SHIPPING` coupon execution, COD fee/eligibility checks, and manual transfer (InstaPay / Bank Transfer) `PENDING_VERIFICATION` payment record support.
   - Enforces `store.status`, `storefront.enabled`, `storefront.cart_checkout`, `product.isActive`, `!product.isDraft`, and `sellingChannel in ['BOTH', 'STOREFRONT']`.
4. **`PaymentsModule` Hardening**:
   - Fixes Firestore transaction read-before-write violation in `handleKashierWebhook`.
   - Guards `POST /payments/initiate` against `CANCELLED`, `RETURNED`, or already `CAPTURED` orders.
   - Supports manual transfer proof/reference submission (`POST /payments/manual-transfer`) with merchant verification status (`PENDING_VERIFICATION` -> `CAPTURED` / `FAILED`).
5. **`SearchModule` Hardening**:
   - Enforces `toPublicProduct` projection (strips COGS/internal fields) and defaults `sellingChannel` to `STOREFRONT`/`BOTH` on public routes.
   - Adds Arabic character normalization (`أ/إ/آ` -> `ا`, `ة` -> `ه`, `ى` -> `ي`, tashkeel stripping) and searches `name`, `nameAr`, `sku`, `barcode`, `brand`, `category`, and `description`.

---

## 4. Frontend Architecture (`matager-client`)

### Route Structure
- `/store/[slug]` — SSR-capable Storefront Homepage with `generateMetadata`, JSON-LD (`Store`, `WebSite`, `SearchAction`), dynamic configurable sections (Hero Carousel, Featured Categories, Best Sellers / New Arrivals / Offers, Trust Bar, Newsletter, Footer).
- `/store/[slug]/products` — Full Product Listing Page (PLP) with category navigation, Arabic/English search, dynamic filters (category, brand, price range, availability, on-sale, attributes), sorting, URL query sync, and pagination.
- `/store/[slug]/product/[productId]` — Full Product Detail Page (PDP) with `generateMetadata`, JSON-LD (`Product`, `Offer`, `BreadcrumbList`, real `AggregateRating`), image gallery + zoom, real variant selector (updating price/stock/SKU/image), quantity selector with stock bounds, Add to Cart, Buy Now, Wishlist, Share, WhatsApp (real store phone), Specs, Reviews, Q&A, Back-in-Stock alert, and Related Products.
- `/store/[slug]/cart` — Full Cart Page (in addition to slide-over Cart Drawer) with live server revalidation, coupon apply/remove, shipping estimate, and per-store isolation.
- `/store/[slug]/checkout` — Conversion-focused Checkout Page with Egyptian structured address (27 governorates, city/district, street, building, floor, apartment, landmark), live shipping rate calculation, merchant-configured payment methods (COD with rules/fees, Kashier Online Card/Wallet, Manual InstaPay/Bank Transfer with reference), order summary, idempotent submission, and safe Kashier redirect (cart preserved until confirmed).
- `/store/[slug]/order-confirmation` — Dedicated confirmation & Kashier payment callback/recovery page (handles `PAID`, `PENDING`, `FAILED`, `CANCELLED` with retry / change-payment-method).
- `/store/[slug]/track` — Public order tracking (Order # + Phone verification) displaying real backend status timeline.
- `/store/[slug]/account` — Customer authentication (Sign In / Register / Guest option) + Account Dashboard (Profile, Saved Egyptian Addresses, Order History with live status, Cancellation & Return Requests, Synced Wishlist).
- `/store/[slug]/pages/[pageSlug]` — Merchant-configurable informational pages (About Us, Contact Us, FAQ, Shipping Policy, Return Policy, Privacy Policy, Terms, Store Locations).
- `/storefront` — Maintained as a backward-compatible entry point that resolves `?storeId=` and redirects or renders the full Storefront experience without breaking existing links.
- `/sitemap.xml` (`src/app/sitemap.ts`) & `/robots.txt` (`src/app/robots.ts`) — Multi-tenant aware SEO crawl rules (excludes `/checkout`, `/cart`, `/account`, `/dashboard`, `/cashier`, `/admin`).

### State & Localization Architecture
- Dedicated `StorefrontContext` (`src/components/storefront/StorefrontContext.tsx`): manages tenant-scoped cart (never mixing stores on checkout), wishlist, recently viewed products, customer auth session, active store config/theme tokens, and `BroadcastChannel` sync.
- Dedicated `storefrontTranslations` dictionary (`src/i18n/storefront-translations.ts`) with 100% Arabic (`ar`) and English (`en`) key parity, verified by `npm test` (`scripts/test-i18n-keys.js`).

---

## 5. Caching & Consistency Strategy

| Data Type | Storage | Caching Policy | Invalidation |
|---|---|---|---|
| Public Store Profile & Config | Firestore `Store` | Redis 60s (`storefront:tenant:<id>:profile`) | On store update / feature config update |
| Public Catalog Listing & PDP | Firestore `Product` | Redis 45s (`storefront:tenant:<id>:catalog:*`) | On product CRUD, POS sale, online order, return |
| Customer Cart & Wishlist | Firestore `StorefrontCart` / `StorefrontWishlist` + localStorage (guest) | Never publicly cached | Direct read/write per customer/session |
| Checkout, Orders, Payments | Firestore `Transaction` / `Payment` | **Never cached** | Authoritative Firestore transactions |

### Checkout Consistency Lifecycle
1. Frontend generates a deterministic `Idempotency-Key` per checkout attempt.
2. Backend validates store status, feature flags, items, variants, coupon, shipping zone, COD rules, and tax inside a single Firestore `runTransaction` (all reads strictly before writes).
3. Stock is decremented atomically and `InventoryMovement` records are created.
4. For `COD` / `MANUAL_TRANSFER`: order is created (`PENDING` / `PENDING_VERIFICATION`), email sent, confirmation returned.
5. For `KASHIER`: order is created (`PENDING_PAYMENT`), payment session initiated via `POST /payments/initiate`, frontend redirects to Kashier HPP *without* losing cart recovery ability. Webhook verifies HMAC signature, confirms `CAPTURED` (or restocks + logs `InventoryMovement` on `FAILED`/`CANCELLED`), and confirmation page reads verified backend status.
