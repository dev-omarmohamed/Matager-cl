# Matager — Email Notification Architecture

> **Updated:** 2026-12-07  
> **Module:** `matager-backend/src/modules/mail/` (`MailModule`, `MailService`, `MailTemplates`)

---

## 1. Dual-Provider Transport Design

`MailService` is a global NestJS service (`@Global()`) supporting automatic provider selection and fallback:

1. **Primary SMTP (`nodemailer`):** Activated when `MAIL_HOST`, `MAIL_USER`, and `MAIL_PASSWORD` are set in `matager-backend/.env`.
2. **Fallback / HTTP Provider (Resend):** Activated via `https://api.resend.com/emails` when `RESEND_API_KEY` is set (automatically used if SMTP is absent or fails).
3. **Health Check Exposure:** `GET /api/v1/health` reports `dependencies.email` (`configured_smtp` | `configured_resend` | `not_configured`).

### Environment Variables (Backend Only — Never Expose to Frontend)

| Variable | Purpose |
|---|---|
| `MAIL_HOST` | SMTP server hostname |
| `MAIL_PORT` | SMTP port (default `587`) |
| `MAIL_SECURE` | `true` for port 465 TLS, `false` for STARTTLS |
| `MAIL_USER` | SMTP authentication username |
| `MAIL_PASSWORD` | SMTP authentication password (secret) |
| `MAIL_FROM` | Sender display name and address (`Matager <no-reply@...>`) |
| `RESEND_API_KEY` | Resend API key (secret, used as HTTP transport/fallback) |
| `LEADS_NOTIFICATION_EMAIL` | Optional internal recipient for enterprise & wholesale leads |

---

## 2. Safety & Reliability Controls

- **Recipient Validation:** Validates email format before transport invocation.
- **Duplicate Notification Prevention:** Uses `CacheService` (`mail:dedup:{key}`) with configurable TTL (60s–300s) so double-clicks or retries never spam recipients.
- **HTML XSS Escaping:** All dynamic template values are escaped before insertion into HTML.
- **Bilingual EN/AR + RTL:** Responsive mobile-friendly HTML templates with automatic `dir="rtl"` for Arabic and plain-text fallback for every email.
- **Non-Blocking Fire-and-Forget:** Email delivery failures are logged without exposing credentials and never abort completed business transactions.

---

## 3. Wired Business Lifecycle Triggers

| Event | Trigger Location | Template / Helper |
|---|---|---|
| Store Owner Registration | `AuthService.registerStoreOwner` | `sendWelcomeEmail` (`welcomeStoreOwner`) |
| Wholesaler Registration | `AuthService.registerWholesaler` | `sendWelcomeEmail` (`welcomeWholesaler`) |
| Cashier Registration | `AuthService.registerCashier` | `sendWelcomeEmail` |
| Resend Email Verification | `POST /api/v1/auth/resend-verification` | `sendVerificationEmail` (`emailVerification`) |
| Password Reset Request | `AuthService.forgotPassword` | `sendPasswordResetEmail` (`passwordReset`) |
| Storefront Order Placed | `OrdersService.createStorefrontOrder` | `sendOrderConfirmationEmail` (`orderConfirmation`) |
| Order Status Updated | `OrdersService.updateStatus` | `sendOrderStatusEmail` (`orderStatusUpdated`) |
| Admin Store Status Changed | `AdminService.updateStoreStatus` | `sendStoreStatusEmail` (`storeStatusChanged`) |
| B2B Wholesale Quote Inquiry | `WholesalersService.createInquiry` | `sendWholesaleInquiryEmail` (`wholesaleInquiryReceived`) |
| Enterprise / Wholesale Lead | `RequestsService` | `sendLeadNotificationEmail` |
