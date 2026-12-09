# Matager EG — Customer Storefront Implementation Plan

## Phase 1: Full Discovery & Documentation (Completed)
- Audited `matager-backend` (20 modules, Firestore collections, guards, POS integration, payments, security).
- Audited `matager-client` (routes, storefront components, dashboard config tabs, i18n, SEO, tests).
- Authored all 6 required architecture and audit documents in `docs/`.

## Phase 2: Backend Security Hardening & Core Storefront APIs (`matager-backend`)
1. **Unified Tenant Resolver & Safe Public Projections**:
   - Create `StorefrontResolverService` supporting `id`, `subdomain`, `customDomain`, and `legacyId`, enforcing `ACTIVE`/`TRIAL` status and `storefront.enabled`.
   - Implement `toPublicStore` and `toPublicProduct` projections to strip `costPrice`, `minSellingPrice`, `branchStock`, `damagedStockQty`, `notes`, `ownerId`, `posConfig`, `commissionRate`, `gmv30d`, `orders30d`.
   - Replace global `delByPrefix('storefront:')` with tenant-scoped cache invalidation helper.
2. **Search & Catalog Public Endpoints**:
   - Harden `SearchService` with Arabic character normalization, `nameAr`/`description` matching, default `STOREFRONT`/`BOTH` channel filter, and `toPublicProduct` projection.
   - Build `StorefrontController` & `StorefrontCatalogService`:
     - `GET /storefront/:storeKey` (safe public store profile, theme/homepage config, policies, branches, active pixels, `storefrontFeatures`).
     - `GET /storefront/:storeKey/products` (paginated, filtered by category, brand, price range, inStock, onSale, attribute/variant, sorted by featured/newest/price_asc/price_desc/rating/discount).
     - `GET /storefront/:storeKey/products/:productKey` (single product + variants + approved reviews summary + related products).
     - `GET /storefront/:storeKey/categories` (category list with product counts).
     - `GET /storefront/:storeKey/search/suggest` (fast autocomplete).
     - `GET /storefront/:storeKey/shipping/quote` (Egyptian governorates & delivery zone fee calculation, free shipping threshold, COD eligibility & fee).
3. **Checkout, Orders & Payments Hardening**:
   - Fix Firestore transaction read-before-write violation in `PaymentsService.handleKashierWebhook`.
   - Guard `PaymentsService.initiatePayment` against already-paid/cancelled/returned orders; add `POST /payments/manual-transfer` for InstaPay/Bank Transfer reference submission.
   - Upgrade `OrdersService.createStorefrontOrder`:
     - Support `Idempotency-Key`, structured Egyptian shipping address, shipping fee & `FREE_SHIPPING` coupon execution, COD rules/fees, variant price & stock validation/decrement, POS-parity tax calculation (`taxExempt`, `taxRateOverride`, `taxInclusive`), and `InventoryMovement` audit entries.
     - Enforce `store.status`, `storefront.enabled`, `storefront.cart_checkout`, `product.isActive`, `!product.isDraft`, and `sellingChannel`.
   - Harden public order tracking (`GET /orders/track/:orderNumber?phone=...`) with phone verification while maintaining backward-safe sanitized summary.
4. **Customer Accounts, Cart, Wishlist, Reviews, Returns & Engagement**:
   - Add customer registration/login (`POST /auth/customer/register`, `POST /auth/customer/login`) with `UserRole.CUSTOMER` and tenant scoping.
   - Add customer profile & Egyptian address book endpoints.
   - Add persistent Cart (with guest merge & live revalidation), Wishlist (with merge), Product Reviews & Q&A, Customer Order History, Policy-aware Order Cancellation, Return Requests, Back-in-Stock Alerts, Newsletter Subscriptions, and Storefront Analytics Events.

## Phase 3: Frontend Storefront Transformation (`matager-client`)
1. **Routing, Middleware & SEO**:
   - Update `src/middleware.ts` for subdomain (`*.matager.eg`) and custom domain rewriting while preserving security headers.
   - Configure `next.config.mjs` image optimization (`remotePatterns`, formats).
   - Add `src/app/sitemap.ts` and `src/app/robots.ts`.
   - Create `src/i18n/storefront-translations.ts` with full Arabic/English parity and wire into `scripts/test-i18n-keys.js`.
2. **Storefront Context, Theme Tokens & Layout**:
   - Build `StorefrontProvider` (tenant-scoped cart, wishlist, recently viewed, customer auth, live backend sync, theme CSS variables).
   - Build responsive `StorefrontShell` (Announcement Bar, Desktop + Mobile Header with Search Autocomplete, Category Navigation, Account/Wishlist/Orders/Cart actions, Professional Footer with Contact, Socials, Policies, WhatsApp, Newsletter).
3. **Pages & Customer Journeys**:
   - `/store/[slug]` — Dynamic Homepage with Hero Banner/Carousel, Featured Categories, New Arrivals / Special Offers / Featured Collections, Recently Viewed, Trust Bar, Newsletter, and JSON-LD.
   - `/store/[slug]/products` — Product Listing Page with desktop filter sidebar + mobile filter drawer, active filter chips, URL query sync, sorting, and pagination.
   - `/store/[slug]/product/[productId]` — Dedicated Product Detail Page with SSR metadata + JSON-LD, interactive gallery + lightbox zoom, real variant selector, stock-aware quantity selector, Add to Cart, Buy Now, Wishlist, Share, real Store WhatsApp CTA, Specs, Reviews & Q&A, Back-in-Stock form, and Related Products.
   - `/store/[slug]/cart` — Full Cart Page + upgraded `StorefrontCartDrawer` with live revalidation, coupon apply/remove, and per-store isolation.
   - `/store/[slug]/checkout` — Conversion-focused Checkout with Egyptian 27-governorate address form, live shipping quote, merchant-configured payment methods (COD, Kashier Online, Manual InstaPay/Bank Transfer), idempotent submission, and safe Kashier redirect.
   - `/store/[slug]/order-confirmation` — Order confirmation & Kashier payment status verification / retry / payment-method recovery.
   - `/store/[slug]/track` — Order Tracking page (Order # + Phone verification) with live backend timeline.
   - `/store/[slug]/account` — Customer Login/Register + Account Dashboard (Profile, Saved Addresses, Live Order History, Cancellation & Return Requests, Synced Wishlist).
   - `/store/[slug]/pages/[pageSlug]` — About, Contact, FAQ, Shipping/Return/Privacy/Terms Policies, Store Locations.
   - Upgrade `/storefront` to cleanly resolve `?storeId=` into the new storefront experience (zero breaking links).

## Phase 4: Verification, Testing & Production Readiness
- Add backend unit & integration tests covering: tenant isolation, field projection (no `costPrice` leak), Arabic search, shipping quotes, variant stock/price checkout, idempotency, Kashier webhook read-before-write transaction, customer auth/orders/returns/reviews.
- Add frontend unit tests (`storefront-utils`, i18n parity) and Playwright E2E storefront tests.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` in both `matager-backend` and `matager-client`.
