# Matager EG — Database Migration Strategy

## Schema Migrations (Prisma)
```bash
cd matager-backend
cp .env.example .env
npx prisma migrate dev --name init
npx prisma db seed
```

## Legacy Firebase RTDB -> PostgreSQL Data Import
An idempotent, resumable migration script is provided at `matager-backend/scripts/migrate-firebase-to-postgres.ts`:

```bash
# 1. Dry-run to inspect record counts without writing to PostgreSQL
npx ts-node scripts/migrate-firebase-to-postgres.ts --input ../matager-egv1/firebase-rtdb-seed.json --dry-run

# 2. Execute live idempotent upsert migration
npx ts-node scripts/migrate-firebase-to-postgres.ts --input ../matager-egv1/firebase-rtdb-seed.json
```

### Rollback & Safety Guarantees
- Firebase data is **read-only** during migration and never modified or deleted.
- All records use `upsert` keyed by `legacyId` / `email` / `(storeId, sku)`, allowing safe re-execution.
- Migrated Firebase Auth users can either sign in via `/api/v1/auth/firebase-exchange` (if Firebase Admin credentials are provided) or trigger `/api/v1/auth/forgot-password` to set a native Argon2id password.
