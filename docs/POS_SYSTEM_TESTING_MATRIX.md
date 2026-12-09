# Matager EG — POS System Testing Matrix

This matrix tracks verification coverage for all 69 mandatory retail POS scenarios across backend Jest unit/integration/security suites and frontend checks.

| # | Category | Scenario | Verification Layer | Target Test File |
|---|---|---|---|---|
| 1 | Checkout | Cash sale with one product | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 2 | Checkout | Cash sale with multiple products | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 3 | Checkout | Barcode-based sale (product & variant barcode) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 4 | Checkout | Sale with variants (size/color/SKU) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 5 | Checkout | Sale with quantity changes & unit conversion (carton → pieces) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 6 | Checkout | Sale with line-level & cart-level discounts | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 7 | Checkout | Sale with coupon / promo code (atomic usageLimit check) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 8 | Checkout | Sale with VAT (14% EGP exclusive & inclusive, tax-exempt item) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 9 | Checkout | Sale with split payments (Cash + Card + Wallet) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 10 | Checkout | Sale with attached CRM customer & loyalty earn | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 11 | Checkout | Anonymous walk-in sale | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 12 | Checkout | Sale with authorized price override (Manager PIN) | Backend Security | `pos-security.spec.ts` |
| 13 | Checkout | Sale with unauthorized price override rejected | Backend Security | `pos-security.spec.ts` |
| 14 | Checkout | Sale with insufficient stock rejected (unless negative stock allowed) | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 15 | Checkout | Concurrent sales attempting to buy same remaining stock | Backend Unit/Integration | `pos-checkout.service.spec.ts` |
| 16 | Returns | Full return with restock disposition | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 17 | Returns | Partial return (subset of items/quantities) | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 18 | Returns | Return of damaged product (does NOT restock sellable qty) | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 19 | Returns | Exchange with additional payment collected | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 20 | Returns | Exchange with refund of price difference | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 21 | Returns | Unauthorized refund rejected | Backend Security | `pos-security.spec.ts` |
| 22 | Returns | Duplicate return request blocked (idempotency & remaining qty) | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 23 | Returns | Return after invalid transaction state (cancelled/voided) rejected | Backend Unit/Integration | `pos-returns.service.spec.ts` |
| 24 | Shifts | Open shift on active terminal | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 25 | Shifts | Open shift with invalid/negative opening amount rejected | Backend Validation | `pos-shift.service.spec.ts` |
| 26 | Shifts | Cash sale during active shift reflected in X/Z report | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 27 | Shifts | Cash expense recorded & deducted from expected cash | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 28 | Shifts | Cash in recorded & added to expected cash | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 29 | Shifts | Cash out recorded & deducted from expected cash | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 30 | Shifts | Cash drop recorded & deducted from expected cash | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 31 | Shifts | Close shift with exact balance (variance = 0) | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 32 | Shifts | Close shift with cash variance flagged when exceeding threshold | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 33 | Shifts | Unauthorized shift closure rejected | Backend Security | `pos-security.spec.ts` |
| 34 | Shifts | Attempt to modify or re-close a closed shift rejected | Backend Unit/Integration | `pos-shift.service.spec.ts` |
| 35 | Permissions | Cashier accesses only authorized dedicated terminal | Backend Security | `pos-security.spec.ts` |
| 36 | Permissions | Cashier accesses only authorized branch | Backend Security | `pos-security.spec.ts` |
| 37 | Permissions | Manager accesses authorized branch operations | Backend Security | `pos-security.spec.ts` |
| 38 | Permissions | Store owner accesses authorized store data | Backend Security | `pos-security.spec.ts` |
| 39 | Permissions | Cross-tenant transaction access rejected | Backend Security | `pos-security.spec.ts` |
| 40 | Permissions | Cross-tenant product access rejected | Backend Security | `pos-security.spec.ts` |
| 41 | Permissions | Unauthorized refund rejected | Backend Security | `pos-security.spec.ts` |
| 42 | Permissions | Employee PIN cannot escalate privileges or self-approve | Backend Security | `pos-security.spec.ts` |
| 43 | Integrations | POS sale updates shared stock & writes `InventoryMovement` | Backend Integration | `pos-checkout.service.spec.ts` |
| 44 | Integrations | POS return restores stock according to disposition | Backend Integration | `pos-returns.service.spec.ts` |
| 45 | Integrations | POS sale updates dashboard metrics (`orders30d`, `gmv30d`, reports) | Backend Integration | `pos-reports.service.spec.ts` |
| 46 | Integrations | POS sale appears in transaction history (`Transaction`) | Backend Integration | `pos-checkout.service.spec.ts` |
| 47 | Integrations | POS sale does not create duplicate order counts | Backend Integration | `pos-checkout.service.spec.ts` |
| 48 | Integrations | POS stock updates invalidate storefront cache | Backend Integration | `pos-checkout.service.spec.ts` |
| 49 | Integrations | Online sale updates shared inventory correctly | Backend Integration | `orders.service.spec.ts` |
| 50 | Integrations | Kashier payment webhook is idempotent & restocks on refund | Backend Integration | `payments.service.spec.ts` |
| 51 | Integrations | Failed/pending Kashier payment does not mark POS transaction paid | Backend Integration | `pos-checkout.service.spec.ts` |
| 52 | Resilience | Duplicate checkout request with same idempotencyKey returns cached order | Backend Integration | `pos-checkout.service.spec.ts` |
| 53 | Resilience | Network interruption during checkout safely handled | Frontend + Backend | `pos-checkout.service.spec.ts` |
| 54 | Resilience | Retry after timeout deduplicated via idempotency key | Backend Integration | `pos-checkout.service.spec.ts` |
| 55 | Resilience | Offline cash transaction batch synchronization | Backend Integration | `pos-checkout.service.spec.ts` |
| 56 | Resilience | Offline synchronization stock conflict detected & reported | Backend Integration | `pos-checkout.service.spec.ts` |
| 57 | Resilience | Browser refresh with active cart preserves local state | Frontend Logic | `pos-offline.test.ts` |
| 58 | Resilience | Terminal session recovery & clean logout | Frontend Logic | `pos-offline.test.ts` |
| 59–69 | Localization & UI | AR RTL, EN LTR, AR product search, Egyptian phone validation, AR receipt printing, 58mm/80mm layouts, responsive tablet, dark/light mode, EN/AR key parity | Backend + Frontend Build & i18n Test | `pos-utils.spec.ts`, `test-i18n-keys.js`, `next build` |
