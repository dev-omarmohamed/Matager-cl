# ADR-002: PostgreSQL + Prisma as Authoritative Database

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
Existing data is duplicated across Firebase Realtime Database, Cloud Firestore, and browser `localStorage`, causing split-brain state, inconsistent IDs, weak tenant isolation, and inability to perform ACID financial transactions (e.g., order creation + atomic stock decrement + payment recording).

## Decision
Adopt **PostgreSQL 16** with **Prisma ORM** as the single authoritative source of truth.

## Rationale
- E-commerce and POS domains are inherently relational (Stores -> Branches -> Terminals -> Shifts -> Orders -> OrderItems -> Payments -> Stock).
- PostgreSQL provides ACID transactions, `Decimal(12,2)` financial precision, foreign keys, unique constraints, and rich composite indexing.
- Prisma provides type-safe queries, versioned SQL migrations, and clean seeding.

## Consequences
- All critical writes execute against PostgreSQL through NestJS.
- Existing Firebase RTDB/Firestore data is migrated via an idempotent, resumable migration script (`matager-backend/scripts/migrate-firebase-to-postgres.ts`).
