# Matager EG — Testing Strategy

## Backend Tests (`matager-backend`)
Run with `npm test`:
- `src/common/utils/crypto.util.spec.ts` — Argon2id hashing/verification, AES-256-GCM encryption/decryption, SHA-256 & opaque token generation.
- `src/modules/subscriptions/subscriptions.service.spec.ts` — Pricing calculator tiers, free POS allowances, POS-only mode, yearly 10% discount.
- `src/modules/wholesalers/wholesalers.service.spec.ts` — Strictly ascending/descending volume tier validation & tier price computation.
- `src/modules/payments/payments.service.spec.ts` — Paymob HMAC-SHA512 and Stripe HMAC-SHA256 webhook signature verification and forgery rejection.
- `src/modules/storage/storage.service.spec.ts` — Magic-byte MIME spoofing rejection & HMAC signed URL generation.

## Frontend Tests (`matager-egv1`)
Existing pure logic tests in `src/lib/__tests__/*.test.ts` (Node test runner) + TypeScript strict check (`npx tsc --noEmit`) + production build (`npm run build`).
