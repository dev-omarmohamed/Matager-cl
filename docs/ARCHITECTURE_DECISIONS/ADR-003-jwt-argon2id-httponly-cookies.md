# ADR-003: JWT Access Tokens + Rotating HTTP-Only Refresh Cookies + Argon2id

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
Authentication was previously handled directly in the browser via Firebase Auth (with insecure fallbacks to fake local UIDs, plaintext cashier PINs, and a hardcoded client-side Super Admin bypass).

## Decision
Implement backend-owned authentication using:
- **Argon2id** for password and cashier PIN hashing.
- **Short-lived JWT access tokens (15m)** for stateless API authorization.
- **Opaque rotating refresh tokens** stored hashed (SHA-256) in PostgreSQL and delivered in `HttpOnly; Secure; SameSite=Lax` cookies with family-based reuse detection.
- **Optional Firebase ID token exchange** (`POST /api/v1/auth/firebase-exchange`) to seamlessly migrate existing Firebase Auth users without extracting passwords.

## Consequences
- Browser JavaScript cannot read refresh tokens (mitigating XSS token theft).
- Super Admin and Cashier access are enforced strictly server-side via NestJS Guards (`JwtAuthGuard`, `RolesGuard`, `StoreAccessGuard`).
