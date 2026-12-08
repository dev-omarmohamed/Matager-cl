# Matager EG — Kashier Payment Gateway Integration

## Architecture (`matager-backend/src/modules/payments`)
Kashier is the primary payment gateway, strictly controlled by the NestJS backend (`KashierService` + `PaymentsService`).

### 1. Official Kashier Order Hash (`KashierService.generateOrderHash`)
- Canonical path: `/?payment=${mid}.${merchantOrderId}.${amount.toFixed(2)}.${currency}[.${customerReference}]`
- Algorithm: `HMAC-SHA256(path, KASHIER_API_KEY)` hex-encoded (using Kashier Payment API Key).
- Frontend never computes hashes and never accesses `KASHIER_API_KEY` or `KASHIER_SECRET_KEY`.

### 2. Hosted Payment Page (HPP) Flow
1. Frontend calls `POST /api/v1/payments/initiate` with `{ orderId, provider: "KASHIER", redirectUrl }` and an `Idempotency-Key` header.
2. Backend loads the authoritative order total & currency from Firestore (`Transaction`), validates `amount > 0`, generates the signed `checkoutUrl` (`https://checkout.kashier.io/?merchantId=...&hash=...`), and saves a `PENDING` `Payment` document in Firestore.
3. Frontend redirects the customer to `checkoutUrl`.

### 3. Official Webhook Verification (`POST /api/v1/payments/webhooks/kashier`)
1. Reads `x-kashier-signature` header and `data.signatureKeys` from the webhook body.
2. Sorts `signatureKeys`, builds canonical query string `key1=val1&key2=val2...`, computes `HMAC-SHA256(queryString, KASHIER_API_KEY)`, and compares via `crypto.timingSafeEqual`.
3. Verifies webhook `amount` and `currency` match the Firestore `Payment` record.
4. Deduplicates by `providerEventId` inside a Firestore `runTransaction` (`PaymentWebhookEvent` collection) and atomically updates `Payment` + `Transaction` (Order) status.

### 4. Browser Redirect Callback (`GET /api/v1/payments/callbacks/kashier`)
- Verifies redirect query parameter `signature` with `HMAC-SHA256` and returns the **server-verified status from Firestore** (never marks an order paid based solely on a redirect).
