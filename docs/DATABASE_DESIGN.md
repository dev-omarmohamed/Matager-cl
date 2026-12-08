# Matager EG — Database Design

**Database Engine:** PostgreSQL 16
**ORM:** Prisma 6
**Schema Location:** `matager-backend/prisma/schema.prisma`

---

## 1. Entity Relationship Overview

```text
User 1--* RefreshToken
User 1--* Store (as owner)
User 1--* TeamMember (store staff / cashiers)
User 1--1 WholesalerProfile

Store 1--* Branch
Store 1--* PosTerminal
Store 1--* Shift
Store 1--* Category
Store 1--* Product
Store 1--* Order
Store 1--* Payment
Store 1--* PromoCode
Store 1--* TeamMember
Store 1--* AdTrackingPixel
Store 1--* Subscription
Store 1--* Payout
Store 1--* StoredFile
Store 1--* WholesalerLink (allow-list override)

Order 1--* OrderItem
Order 1--* Payment
Order 1--* PromoCodeRedemption

WholesalerProfile 1--* WholesalerProduct
WholesalerProfile 1--* WholesalerInquiry
```

## 2. Key Design Decisions

1. **UUID Primary Keys + Legacy External IDs**: Every core entity uses a UUID primary key (`id`) while retaining optional unique `legacyId` / `slug` / `code` columns so existing Firebase RTDB/Firestore IDs (`store_<uid>`, `ST-0001`, `wholesaler_clothing_01`) map cleanly without breaking URLs or bookmarks.
2. **Monetary Precision**: Financial amounts (`amount`, `unitPrice`, `taxAmount`, `discountAmount`, `commissionEarned`, `gatewayFee`, `mrr`) use `Decimal(12, 2)` in PostgreSQL to eliminate floating-point rounding drift.
3. **Referential Integrity & Tenant Isolation**: Every store-owned table carries a `storeId` foreign key with composite indexes `(storeId, createdAt)` and `(storeId, status)` for fast tenant-scoped pagination.
4. **Atomic Stock Management**: Product inventory (`stockQty`) is updated inside PostgreSQL transactions (`prisma.$transaction`) using atomic decrements with non-negative stock validation.
5. **Security-Sensitive Fields**:
   - `User.passwordHash`: Argon2id hash (never selected in default responses).
   - `TeamMember.pinHash`: Argon2id hash of 4–6 digit Shift PIN.
   - `RefreshToken.tokenHash`: SHA-256 hash of opaque refresh token + `familyId` for reuse detection.
   - `AdTrackingPixel.accessTokenEncrypted`: AES-256-GCM encrypted CAPI token.
6. **Soft Deletion Policy**: Soft deletion (`deletedAt`) is applied only to `Store`, `Product`, and `User` where historical order/financial integrity requires preserving references.
