# Matager EG — Firebase Restructuring & Migration Guide

## Summary of Changes
| Firebase Service | Previous State (`matager-egv1`) | New State |
|-----------------|----------------------------------|-----------|
| **Firebase Auth** | Direct browser login/signup + secondary app hack for team creation + insecure anonymous/local UID fallbacks | Replaced by NestJS Auth (`Argon2id` + JWT + HTTP-only refresh cookies). Backend-only `FirebaseAdminService` provides optional `/auth/firebase-exchange` for seamless user migration. |
| **Realtime Database (RTDB)** | Primary store for products, orders, team, pixels, wholesalers, leads with permissive rules | Replaced by PostgreSQL + Prisma behind NestJS APIs. All direct browser `rtdb` imports removed. |
| **Cloud Firestore** | Dual-write target with wide-open `allow write: if isAuthenticated()` rules | Replaced by PostgreSQL + Prisma. All direct browser Firestore writes removed. |
| **Firebase Storage** | Unused client SDK initialization; base64 data URLs stuffed in RTDB | Replaced by backend `StorageModule` (`StorageProvider`) with MIME + magic-byte validation and CDN URLs. |
| **Firebase Analytics** | Hardcoded fallback API key in `firebase.ts` | Retained as optional client-side SDK **only** when `NEXT_PUBLIC_FIREBASE_API_KEY`, `PROJECT_ID`, and `MEASUREMENT_ID` are explicitly configured. |
