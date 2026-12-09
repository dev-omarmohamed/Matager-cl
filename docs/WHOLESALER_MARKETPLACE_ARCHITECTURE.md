# Matager EG — B2B Wholesaler Marketplace Architecture & Delivery Guide

## 1. Overview
The Matager EG Wholesaler Marketplace is an enterprise-grade B2B wholesale commerce platform built natively on the existing NestJS 10 + Firebase/Firestore + Redis + Kashier backend (`matager-backend`) and Next.js 14 App Router + TypeScript + Tailwind CSS frontend (`matager-client`).

## 2. Backend Architecture (`matager-backend/src/modules/wholesalers/`)
All marketplace business logic is authoritative on the NestJS backend:
- **`wholesalers.enums.ts` & `wholesalers.types.ts`** — Strict TypeScript domain models (zero `any`).
- **`utils/wholesale-pricing.util.ts`** — Backend-authoritative pricing engine:
  - Volume tier validation (strictly ascending `minQty`, strictly descending `price`).
  - MOQ, `maxOrderQty`, and packaging `stepMultiple` enforcement.
  - Explicit pricing precedence: Accepted Quotation > Active Eligible Offer > Volume Tier > Base Price.
  - Configurable commission precedence (Supplier Override > Category Override > Global Default, with min/max caps).
  - Configurable VAT calculation driven by `MarketplaceConfig`.
- **`utils/marketplace-defaults.util.ts`** — 27 Egyptian governorates, default Egyptian wholesale categories, supplier delivery zones, default marketplace config, and strict `ALLOWED_WHOLESALE_ORDER_TRANSITIONS` state machine.
- **`services/marketplace-config.service.ts`** — Cached (`CacheService`) marketplace config & audit logging.
- **`services/marketplace-notifications.service.ts`** — Deduplicated in-app notification center.
- **`services/marketplace-discovery.service.ts`** — Public B2B homepage, Arabic/English normalized search (`normalizeSearchText`), multi-faceted filtering, pagination, public supplier profiles, and real computed trust metrics.
- **`services/supplier-management.service.ts`** — Supplier workspace profile, verification document submission, catalog CRUD with variants & tiers, bulk product updates, wholesale offers CRUD, and real data-driven supplier analytics.
- **`services/rfq-negotiation.service.ts`** — Single/multi-item RFQ creation, public & invited-supplier visibility, supplier quotation submission & revision history, landed-cost side-by-side comparison, contextual negotiation chat, and 1-click conversion of accepted quotations to wholesale orders.
- **`services/wholesale-commerce.service.ts`** — Multi-supplier B2B cart, supplier-split checkout with `Idempotency-Key`, Kashier HPP / Bank Transfer / COD payment workflows, strict order state machine, partial fulfillment tracking, **Receive into Matager Store Inventory** (`Product` + `InventoryMovement` with `unitsPerPack` conversion while preserving retail prices), reorder revalidation, favorites, verified buyer reviews, disputes, and buyer purchasing analytics.
- **`services/marketplace-admin.service.ts`** — Super Admin supplier verification queue, product moderation, dispute resolution, order monitoring, and marketplace-wide KPIs with `AuditLog`.
- **`marketplace.controller.ts`** — REST API under `/api/v1/marketplace/*` (Swagger documented).

## 3. Firestore Collections & Indexes
Additive collections registered in `FIRESTORE_COLLECTIONS` (`src/common/enums/domain.enums.ts`):
- `MarketplaceConfig`, `WholesaleOffer`, `WholesaleRfq`, `WholesaleQuotation`, `WholesaleMessage`, `WholesaleCart`, `WholesaleCheckout`, `WholesaleOrder`, `WholesaleDispute`, `WholesaleReview`, `WholesaleFavorite`, `MarketplaceNotification`, `WholesaleIdempotency`.
- Reuses existing `Wholesaler`, `WholesalerProduct`, `WholesalerInquiry`, `Store`, `Product`, `InventoryMovement`, `Payment`, `AuditLog`.
- Composite indexes added to `matager-backend/firestore.indexes.json`.

### Deploying Firestore Indexes
```bash
cd matager-backend
npx firebase-tools deploy --only firestore:indexes --project <YOUR_FIREBASE_PROJECT_ID>
```

## 4. Frontend Routes (`matager-client/src/app/`)
- `/marketplace` — B2B Marketplace Homepage (Arabic RTL + English LTR).
- `/marketplace/products` — Advanced search, filters, sorting, pagination, side-by-side comparison.
- `/marketplace/products/[productId]` — B2B Product Detail with volume tier ladder, MOQ/packaging calculator, variant selector, Add to Cart & Request Quote.
- `/marketplace/suppliers` & `/marketplace/suppliers/[supplierId]` — Verified Supplier Directory & Public Profile.
- `/marketplace/cart` — Multi-supplier B2B Cart & Checkout with Egyptian governorate delivery and Kashier/Bank/COD.
- `/marketplace/orders` — Buyer Orders, Analytics, Receive into Matager Store Inventory, Reorder, Reviews, Disputes, Print PO.
- `/marketplace/rfq` — Buyer RFQ Creation, Side-by-Side Quotation Comparison, Negotiation Chat, Accept & Convert to Order.
- `/wholesaler` — Upgraded 6-tab Supplier Console 100% wired to NestJS `marketplaceApi`.
- `/admin` — Super Admin console upgraded with `MarketplaceGovernancePanel` tab.
- `/dashboard` — Merchant Dashboard `WholesalerPanel` rewired to live backend API and Marketplace launchpad.

## 5. Environment Variables & External Dependencies
- **Kashier Online Payments**: Requires `KASHIER_MERCHANT_ID`, `KASHIER_API_KEY`, `KASHIER_SECRET_KEY`, `KASHIER_WEBHOOK_URL` in `matager-backend/.env`. When unconfigured, Kashier is gracefully disabled at checkout while Bank Transfer and COD remain operational.
- **Third-Party Couriers (Bosta / Mylerz / ShipBlu)**: Not activated without live API credentials; Supplier-Managed Delivery, Buyer Warehouse Pickup, and Negotiated Freight are fully operational.
- **Email / SMS**: Email uses existing `MailService` (SMTP / Resend). SMS/WhatsApp APIs are not activated without provider credentials.
