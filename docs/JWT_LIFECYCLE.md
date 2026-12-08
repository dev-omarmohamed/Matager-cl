# Matager EG — Firebase Authentication + JWT Lifecycle

## Coordinated Identity & Session Architecture
1. **Registration (`POST /api/v1/auth/register`, `/register/store-owner`, `/register/wholesaler`, `/register/cashier`)**:
   - Creates the identity in **Firebase Authentication** via `admin.auth().createUser(...)` and sets custom claims (`role`).
   - Atomically initializes the Firestore `User` + tenant documents (`Store`, `Branch`, `PosTerminal`, `Subscription` or `Wholesaler` / `Employee`) in a Firestore batch.
   - **Rollback Compensation:** If Firestore initialization fails for any reason, `admin.auth().deleteUser(uid)` is executed immediately so no orphaned Firebase Auth users are left behind.
2. **Login (`POST /api/v1/auth/login`)**:
   - Authenticates email + password server-side via the official **Firebase Auth REST API** (`identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`).
   - Checks account enabled status via `admin.auth().getUser(uid)` and loads role/store profile from Firestore `User`.
   - Issues a short-lived **JWT access token** (15m, signed with `JWT_ACCESS_SECRET`, validated with `JWT_ISSUER` & `JWT_AUDIENCE`) + an opaque 48-byte **rotating refresh token** (SHA-256 hashed in Firestore `RefreshToken` collection, delivered via `HttpOnly; SameSite=Lax` cookie).
3. **Refresh & Reuse Detection (`POST /api/v1/auth/refresh`)**:
   - Validates hashed refresh token in Firestore, rotates it atomically, and issues a new JWT.
   - If a previously revoked refresh token is replayed, **all tokens in the same `familyId` are revoked immediately**.
4. **Logout (`POST /api/v1/auth/logout`) & Revoke All (`POST /api/v1/auth/revoke-sessions`)**:
   - Marks Firestore refresh token(s) revoked, clears HTTP-only cookie, AND calls `admin.auth().revokeRefreshTokens(uid)` to invalidate Firebase sessions.
5. **Password Reset & Email Verification**:
   - `POST /api/v1/auth/forgot-password` (non-enumerating) & `/reset-password` via Firebase Auth Identity Toolkit REST API.
   - `POST /api/v1/auth/verify-email` via Firebase Admin SDK + Firestore sync.
