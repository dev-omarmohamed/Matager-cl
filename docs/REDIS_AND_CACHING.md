# Matager EG — Redis & Caching Architecture

## Centralized `CacheService` (`matager-backend/src/modules/cache`)
- Powered by `ioredis` (`REDIS_URL`), with automatic graceful degradation to a bounded in-memory fallback if Redis is temporarily unreachable.
- **Cached Data & TTL Policies:**
  - `storefront:public:stores` — 60s TTL (invalidated on store create/update/delete).
  - `storefront:store:<key>` — 60s TTL (invalidated on product/store mutations).
  - `subscriptions:plans:v1` — 3600s TTL.
- **Distributed Rate Limiting:**
  - `rl:storeowner_req:<ip>` and `rl:wholesale_req:<ip>` — 5 requests per 15-minute window (replaces the previous non-distributed in-memory `Map` in Next.js).
- **Non-Negotiable Rule:** Financial records (orders, payments, inventory stock) are **never** served from Redis as a source of truth; PostgreSQL is always authoritative.
