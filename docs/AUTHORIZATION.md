# Matager EG — Authorization & RBAC

## Server-Side Enforcement
All authorization is enforced strictly by NestJS Guards:
1. `JwtAuthGuard` (global): Denies all unauthenticated requests unless explicitly marked `@Public()`.
2. `RolesGuard` (global): Enforces `@Roles(UserRole.SUPER_ADMIN, ...)` on privileged routes (e.g. `/api/v1/admin/*`).
3. `StoreAccessGuard` (tenant-scoped): Resolves `:storeId` (by UUID, `legacyId`, or `subdomain`) and verifies the caller is either `SUPER_ADMIN`, the store's `ownerId`, or an `ACTIVE` `TeamMember` of that store.

## Roles
- `SUPER_ADMIN` — Full platform governance, store provisioning, status/commission overrides, audit logs.
- `STORE_OWNER` — Full management of owned stores (catalog, orders, POS, discounts, team, tracking, finance).
- `MANAGER` / `CASHIER` / `STOCK_KEEPER` — Store-scoped access governed by `TeamMember.permissions` (`POS Register`, `Orders`, `Products`, etc.) and `posNodeScope` (`all` vs `dedicated`).
- `WHOLESALER` — Manages own `WholesalerProfile`, wholesale products, and incoming `WholesalerInquiry` inbox.
- `CUSTOMER` — Public storefront browsing, FastCart order submission, promo validation.
