# Matager EG — Firebase Architecture & Security

## Primary Database: Cloud Firestore via Firebase Admin SDK
- Centralized singleton initialization in `matager-backend/src/infrastructure/firebase/firebase-admin.service.ts`.
- Reusable repository layer in `matager-backend/src/infrastructure/firebase/firestore.service.ts` providing `getById`, `set`, `create`, `update`, `delete`, `query`, `findOne`, `runTransaction`, and `batch`.
- Preserves canonical Firestore collections (`User`, `Store`, `Branch`, `PosTerminal`, `Shift`, `Employee`, `Product`, `Category`, `Transaction`, `PromoCode`, `Payment`, `PaymentWebhookEvent`, `Payout`, `Subscription`, `SubscriptionPlan`, `Wholesaler`, `WholesalerProduct`, `WholesalerInquiry`, `AdTrackingPixel`, `StoredFile`, `LeadRequest`, `FeatureFlag`, `AuditLog`, `RefreshToken`).

## Security Rules & Composite Indexes
- `matager-backend/firestore.rules`: Denies all direct client-side Firestore reads/writes (`allow read, write: if false;`), because every legitimate business workflow now passes through NestJS Firebase Admin SDK with JWT + RBAC + `StoreAccessGuard`.
- `matager-backend/firestore.indexes.json`: Defines composite indexes for `Product(storeId, category, createdAt)`, `Transaction(storeId, status, createdAt)`, `Employee(storeId, userId)`, `PromoCode(storeId, code)`, and `Payment(storeId, createdAt)`.
