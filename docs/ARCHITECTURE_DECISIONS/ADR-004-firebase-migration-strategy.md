# ADR-004: Firebase Restructuring & Migration Strategy

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
Firebase Auth, RTDB, Firestore, Storage, and Analytics were all wired directly into `matager-egv1` with hardcoded credentials and permissive security rules.

## Decision
1. **Firestore & RTDB:** Replaced as primary data stores by PostgreSQL behind NestJS APIs. Direct browser reads/writes to Firestore/RTDB are removed.
2. **Firebase Auth:** Replaced by native NestJS Auth; retain an optional backend-only `FirebaseAdminService` to verify Firebase ID tokens during transition (`POST /api/v1/auth/firebase-exchange`).
3. **Firebase Storage:** Abstracted behind `StorageProvider` on the backend (supporting local disk, S3/R2, or Firebase Storage via backend credentials).
4. **Firebase Analytics:** Retained only as an optional client-side SDK when explicitly configured via env vars, with all hardcoded fallback keys removed.

## Consequences
- Zero privileged Firebase credentials or direct database writes remain in the browser.
- Existing RTDB/Firestore data can be imported safely via `scripts/migrate-firebase-to-postgres.ts`.
