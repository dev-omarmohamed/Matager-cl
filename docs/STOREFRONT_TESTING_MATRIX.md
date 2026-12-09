# Matager EG — Customer Storefront Testing Matrix

## 1. Backend Automated Test Suites (`matager-backend` — Jest)

| Suite | Coverage Areas |
|---|---|
| `storefront-resolver.service.spec.ts` | Store resolution by `id`, `subdomain`, `customDomain`, `legacyId`; rejection of `SUSPENDED`/`PENDING`/`deletedAt`/disabled storefronts; `toPublicStore` & `toPublicProduct` strip `costPrice`, `minSellingPrice`, `branchStock`, `posConfig`, `ownerId`, `commissionRate`. |
| `storefront-catalog.service.spec.ts` | Paginated listing, category/brand/price/inStock/onSale filters, sorting (`price_asc`, `price_desc`, `newest`, `discount`), Arabic character normalization (`أ/إ/آ`, `ة`, `ى`, diacritics), `nameAr` & SKU search, single product PDP + related products, sitemap payload tenant isolation. |
| `storefront-shipping.service.spec.ts` | Egyptian 27-governorate zone fees, flat fallback rate, free-shipping threshold, `FREE_SHIPPING` coupon waiver, branch pickup, COD max-amount & zone restrictions, COD handling fee. |
| `orders.service.spec.ts` & `orders.security.spec.ts` | Client `unitPrice` ignored; variant price & stock validation/decrement; `InventoryMovement` audit entry creation; POS-parity tax (`taxExempt`, `taxRateOverride`, `taxInclusive`); `Idempotency-Key` deduplication; draft/inactive/POS-only product rejection; suspended store rejection; phone-verified order tracking. |
| `payments.service.spec.ts` & `payments.security.spec.ts` | Kashier HPP hash & HMAC webhook verification; **read-before-write Firestore transaction ordering**; rejecting payment initiation on `CANCELLED`/`CAPTURED` orders; manual transfer (`PENDING_VERIFICATION`) workflow; restock on `FAILED`/`CANCELLED` webhook. |
| `storefront-engagement.service.spec.ts` | Cart validation & price/stock change detection; wishlist add/remove/merge; verified-purchase review check; Q&A; back-in-stock & newsletter deduplication; self-service cancellation eligibility & restock; return request creation. |
| `search.service.spec.ts` | Default `STOREFRONT`/`BOTH` channel scoping (no POS-only leakage); no `costPrice` leakage; Arabic normalization matching. |

## 2. Frontend Automated Test Suites (`matager-client`)

| Suite | Coverage Areas |
|---|---|
| `scripts/test-i18n-keys.js` (`npm test`) | 100% Arabic (`ar`) and English (`en`) key parity for both `src/lib/i18n.ts` and `src/i18n/storefront-translations.ts`. |
| `src/lib/__tests__/storefront-utils.spec.ts` | Cart tenant isolation, variant price/stock resolution, Egyptian phone & structured address validation, WhatsApp URL encoding, currency/EGP formatting, shipping progress math. |
| `e2e/storefront.e2e.spec.ts` (Playwright) | Homepage render & Arabic/English RTL/LTR toggle; PLP search/filter/sort; PDP variant selection & out-of-stock guard; Cart add/update/remove & coupon; Checkout validation & COD submission; Order Tracking; Account & Informational pages. |

## 3. Build, Lint, Type & Security Gates
- `matager-backend`: `npm run typecheck`, `npm test`, `npm run build`
- `matager-client`: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
