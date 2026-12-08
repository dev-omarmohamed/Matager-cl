# Matager EG — Search Architecture

## Backend-Controlled Search (`matager-backend/src/modules/search`)
All product, category, and order searches are executed exclusively through the NestJS backend against Cloud Firestore:
- `GET /api/v1/search?q=&storeId=` — Unified search across active products & categories.
- `GET /api/v1/products/search?q=&storeId=&category=&channel=&minPrice=&maxPrice=&sortBy=&page=&limit=` — Paginated, filterable, sortable product search.
- `GET /api/v1/categories/search?q=&storeId=` — Active category search.
- `GET /api/v1/stores/:storeId/orders/search?q=&status=&channel=&page=&limit=` — Authenticated (`JwtAuthGuard` + `StoreAccessGuard`) store-scoped order search.

## Protections & Performance
- Rate-limited via `@Throttle({ default: { limit: 60, ttl: 60000 } })`.
- Bounded Firestore queries (max 250 docs per scoped query, never unrestricted collection dumps) paired with `firestore.indexes.json` composite indexes.
- Strict DTO validation (`class-validator`) on pagination limits (max 50/page) and price filters.
