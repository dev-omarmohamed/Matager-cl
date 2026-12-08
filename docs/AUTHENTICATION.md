# Matager EG — Authentication Architecture

## Flows Implemented (`matager-backend/src/modules/auth`)
- **Store Owner Registration** (`POST /api/v1/auth/register/store-owner`): Atomically creates `User`, `Store`, flagship `Branch`, default `PosTerminal`s, and `Subscription` in a PostgreSQL transaction.
- **Wholesaler Registration** (`POST /api/v1/auth/register/wholesaler`): Atomically creates `User` (`WHOLESALER`) and `WholesalerProfile`.
- **Cashier Registration** (`POST /api/v1/auth/register/cashier`): Creates store-linked `User` (`CASHIER`) and `TeamMember` with Argon2id-hashed Shift PIN.
- **Email/Password Login** (`POST /api/v1/auth/login`): Verifies Argon2id hash, issues 15m JWT access token + rotating HTTP-only refresh cookie.
- **Cashier Verification** (`POST /api/v1/auth/cashier/verify`): Supports email+password OR Employee ID + Shift PIN, enforced strictly server-side.
- **Firebase ID Token Exchange** (`POST /api/v1/auth/firebase-exchange`): Optional transition path for migrating existing Firebase Auth users without extracting passwords.
- **Token Rotation & Reuse Detection** (`POST /api/v1/auth/refresh`): Opaque 48-byte tokens stored SHA-256 hashed in `RefreshToken`. Replaying a revoked token revokes the entire `familyId`.
- **Password Reset** (`POST /api/v1/auth/forgot-password`, `/reset-password`): Non-enumerating responses, 1-hour SHA-256 hashed tokens, revokes all active sessions upon reset.
