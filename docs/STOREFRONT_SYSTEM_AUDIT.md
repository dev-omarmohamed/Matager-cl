# Matager EG — Customer Storefront System Audit

**Date:** 2026-12-09  
**Scope:** Complete end-to-end audit of `matager-client/` (Next.js 14) and `matager-backend/` (NestJS 10.4 + Cloud Firestore + Redis + Kashier) covering Customer Storefront routes, APIs, multi-tenant isolation, catalog, inventory/POS integration, cart, checkout, payments, shipping, customer accounts, localization, SEO, performance, and security.

---

## 1. Executive Summary

Matager EG has a strong NestJS + Firestore backend foundation (including a mature POS module with atomic stock transactions, idempotency, tax overrides, and inventory movement ledgers) and a modern Next.js 14 frontend. However, the **Customer Storefront** currently operates as a single client-rendered page (`/storefront?storeId=...`) backed by a bulk catalog dump (`GET /stores/public/:storeKey`), with critical security vulnerabilities, severe feature divergence from POS, and missing core e-commerce capabilities required for commercial Egyptian retail.

---

## 2. Backend Audit Findings (`matager-backend`)

### 2.1 Existing Storefront-Facing Endpoints
| Module | Endpoint | Current Behavior |
|---|---|---|
| `stores` | `GET /stores/public` | Lists public stores without field projection. |
| `stores` | `GET /stores/public/:storeKey` | Resolves store (up to 10 queries + 200-store scan) and dumps up to 1,000 products + `storefrontFeatures`. |
| `search` | `GET /search`, `GET /products/search`, `GET /categories/search` | Fetches up to 250 docs and filters in-memory; does not filter `POS`-only products by default. |
| `orders` | `POST /stores/:storeId/orders/storefront` | Creates `ONLINE` transaction with server-side price & stock transaction. |
| `orders` | `GET /orders/track/:orderNumber` | Unauthenticated lookup by enumerable order number (strips PII, exposes items/totals/status). |
| `discounts` | `POST /stores/:storeId/discounts/validate` | Validates promo code against `subtotal` (fails on subdomain slugs). |
| `payments` | `POST /payments/initiate`, `POST /payments/webhooks/kashier`, `GET /payments/callbacks/kashier` | Kashier HPP initialization + HMAC-SHA256 webhook/callback verification. |

### 2.2 Critical Security Vulnerabilities
1. **Sensitive Merchant Data Leakage (`stores.service.ts`, `search.service.ts`)**: Public endpoints return raw `Store` and `Product` documents, exposing `costPrice`, `minSellingPrice`, `branchStock`, `damagedStockQty`, `notes`, `ownerId`, `posConfig`, `commissionRate`, `gmv30d`, and `orders30d`.
2. **POS-Only Products Leaked Publicly (`search.service.ts`)**: `GET /products/search` and `GET /search` do not filter out `sellingChannel: 'POS'` unless explicitly passed.
3. **Draft / Inactive / POS-Only Products & Suspended Stores Orderable (`orders.service.ts`, `stores.service.ts`)**: Neither public store lookup nor storefront order creation enforces `store.status` (`ACTIVE`/`TRIAL`), `storefront.enabled`, `product.isDraft`, `product.isActive`, or `product.sellingChannel`.
4. **Kashier Webhook Firestore Transaction Crash (`payments.service.ts:241-290`)**: Executes `tx.set()` / `tx.update()` **before** `tx.get(orderRef)` and `tx.get(pRef)` inside `runTransaction`, violating Cloud Firestore's mandatory read-before-write transaction invariant.
5. **Unauthenticated Payment Re-Initiation (`payments.service.ts:68-139`)**: `POST /payments/initiate` does not verify order state (`CANCELLED`, `RETURNED`, or already `CAPTURED` orders can have payments initiated).
6. **Order Tracking Enumeration (`orders.controller.ts:130-135`)**: Predictable `ORD-XXXXXX-YY` numbers can be queried without phone/email/token verification.

### 2.3 Ecosystem & Architectural Gaps
- **No Custom Domain Resolution**: No `customDomain` lookup or host-based tenant resolution. Store lookup logic is copy-pasted across 4 files with inconsistent behavior.
- **Global Multi-Tenant Cache Busting**: Every product/order/store write calls `cache.delByPrefix('storefront:')`, evicting cached storefronts for *all* tenants globally.
- **No Dedicated Public Catalog / PDP / Category Tree APIs**: No server-side paginated product listing, no single-product detail endpoint, no category counts/hierarchy.
- **Arabic Search Gaps**: `SearchService` ignores `nameAr`, `description`, and Arabic character normalization (`أ/إ/آ` -> `ا`, `ة` -> `ه`, `ى` -> `ي`, diacritics).
- **Inventory & POS Divergence**: Storefront checkout ignores `variant.stockQty`, `variant.price`, `taxExempt`, `taxRateOverride`, `taxInclusive`, and never writes `InventoryMovement` audit entries.
- **No Checkout Idempotency**: Double-clicking checkout creates duplicate orders and double-deducts stock.
- **No Shipping Engine**: `fulfillmentConfig` is saved on `Store` but never evaluated; no Egyptian governorate/zone rates, free shipping thresholds, or COD fees/rules.
- **No Manual Transfer / InstaPay Storefront Workflow**: Only Kashier and Cash exist in `PaymentsModule`.
- **No Customer Accounts, Carts, Wishlists, Reviews, Q&A, Self-Service Cancellations/Returns, CMS Pages, Newsletter, or Back-in-Stock Alerts**.

---

## 3. Frontend Audit Findings (`matager-client`)

### 3.1 Routing & SEO Gaps
- Only a single `"use client"` route exists: `src/app/storefront/page.tsx` using `?storeId=`.
- No `/store/[slug]`, `/store/[slug]/products`, `/store/[slug]/product/[productId]`, `/store/[slug]/cart`, `/store/[slug]/checkout`, `/store/[slug]/account`, `/store/[slug]/orders`, or `/store/[slug]/pages/[pageSlug]` routes.
- `src/middleware.ts` only adds 4 security headers; no subdomain or custom-domain rewriting.
- Zero `generateMetadata`, no `sitemap.ts`, no `robots.ts`, no canonical URLs, no JSON-LD structured data, and zero `next/image` usage.

### 3.2 Critical Frontend Bugs
1. **Feature Flags Broken (`storefront-service.ts:227-230, 311-327`)**: `storefrontFeatures` is parsed into `storeMeta` but omitted from the returned object.
2. **Hardcoded Fake WhatsApp Number (`ProductDetailSheet.tsx:112`)**: Always opens WhatsApp for `"201023456789"` instead of `store.phone`.
3. **Silent Checkout & Payment Failures (`storefront-service.ts:413-460`, `StorefrontCheckoutModal.tsx:135-142`)**: Order API failures and Kashier `/payments/initiate` errors are swallowed, returning fake `ORD-XXXXXX` confirmations; cart is cleared *before* Kashier redirect, losing cart on cancel/failure; `&track=` return param is ignored.
4. **Multi-Store Cart Corruption (`StorefrontCheckoutModal.tsx:56, 87`)**: Submits items from *all* stores in `UniversalCart` to the single currently open store.
5. **Fake Variants & Broken Out-of-Stock / Wishlist (`ProductDetailSheet.tsx`)**: Injects fake clothing colors/sizes on non-apparel products; ignores `product.variants` price/stock/images; displays `IN STOCK (0)` and leaves Add to Bag enabled when out of stock; wishlist heart is isolated local state.
6. **Local-Only Order Tracking & Cancellation (`page.tsx:408-418`, `StorefrontOrdersModal.tsx`)**: Never syncs live order status from backend; cancellation only mutates `localStorage`.
7. **Disconnected Merchant Settings**: `storefrontConfig` (themes, sections, banners, custom domains) and `fulfillmentConfig` (payment methods, delivery zones, free shipping threshold) are ignored by `/storefront`.

### 3.3 UX, Localization & Accessibility Debt
- Missing footer, category mega-menu, mobile navigation drawer, pagination, price/brand/attribute filters, product detail page, reviews, related products, structured Egyptian checkout address (27 governorates, city, district, building, floor, apartment, landmark), and customer account dashboard.
- Hardcoded untranslated English strings in `ProductDetailSheet.tsx`, `StorefrontOrdersModal.tsx`, `page.tsx`, and `CustomerTransition.tsx`; RTL alignment bugs in `StorefrontCartDrawer.tsx` and `StorefrontSwitcherModal.tsx`; `ProductDetailSheet.tsx` hardcoded dark-only.
- Zero unit or E2E tests for the Customer Storefront.
