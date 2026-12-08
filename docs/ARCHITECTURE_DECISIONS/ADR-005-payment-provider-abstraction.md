# ADR-005: Payment Provider Abstraction & Server-Side Verification

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
Previously, FastCart and POS checkouts trusted client-submitted totals and immediately marked orders `Completed` without server-side validation or payment gateway verification.

## Decision
Implement `PaymentsModule` with a pluggable `PaymentProvider` interface (`initiatePayment`, `verifyWebhook`, `refundPayment`, `getPaymentStatus`) with adapters for:
- **Paymob Egypt** (primary MENA gateway, sandbox/live via env credentials + HMAC-SHA512 webhook verification)
- **Stripe** (international card payments + HMAC-SHA256 webhook verification)
- **Cash / In-Store POS / COD** (server-validated offline/cash settlement)

## Consequences
- All payment secrets live exclusively in `matager-backend` environment variables.
- Order totals, taxes, discounts, and commissions are always computed server-side from database product prices.
- Payment initiation requires an `Idempotency-Key`, and webhooks deduplicate by `providerEventId` inside PostgreSQL transactions.
