# Matager EG — Payment Integration Architecture

## Provider Abstraction (`matager-backend/src/modules/payments`)
- `PaymentProvider` interface decouples business logic from gateways (`PaymobPaymentProvider`, `StripePaymentProvider`, `CashPaymentProvider`).
- **Server-Side Authority:** Order totals, discounts, VAT (14%), commissions, and gateway fees are computed strictly on the backend from database product prices.
- **Idempotency:** `POST /api/v1/payments/initiate` accepts an `Idempotency-Key` header persisted as a unique constraint on `Payment.idempotencyKey`.
- **Webhook Verification & Deduplication:** `POST /api/v1/payments/webhooks/:provider` verifies Paymob HMAC-SHA512 or Stripe HMAC-SHA256 signatures using `crypto.timingSafeEqual`, deduplicates events via `PaymentWebhookEvent.providerEventId`, and transitions `Payment` + `Order` status atomically inside `prisma.$transaction`.
- **Credentials Required for Live/Sandbox Gateway Calls:** `PAYMOB_API_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_IFRAME_ID` (for Paymob) and `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (for Stripe). When absent, the backend cleanly returns `503 Service Unavailable` rather than simulating fake paid transactions.
