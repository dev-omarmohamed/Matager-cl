---
name: matager-verification-pipeline
description: >-
  Runs the full-stack Matager EG verification, testing, i18n parity, security
  regression, and build pipeline across matager-backend (NestJS/Jest) and
  matager-client (Next.js/i18n/Playwright). Use before finishing a feature,
  bugfix, refactor, API contract change, or release preparation.
---

# Goal

Guarantee that every change in Matager EG compiles cleanly, preserves EN/AR translation parity, passes all backend unit and security regression suites, and maintains strict frontend-to-backend API contract compatibility before marking work complete.

# Instructions

1. **Select the Verification Scope Based on Changed Workspaces**
   - If `matager-backend/` changed → run **Step 2 (Backend Pipeline)**.
   - If `matager-client/` changed → run **Step 3 (Frontend Pipeline)**.
   - If an API contract, auth flow, response envelope, or shared domain enum changed → run **Steps 2, 3, and 4**.

2. **Backend Verification Pipeline (`matager-backend/`)**
   Run commands sequentially (in PowerShell, separate with `;` and check `$LASTEXITCODE`):
   1. **Type Check:** `npm run typecheck` (`tsc --noEmit`)
   2. **Unit & Security Suites:** `npm test` (runs Jest across all `src/**/*.spec.ts` and `src/**/*.security.spec.ts` suites, including auth, orders, payments, wholesalers, admin RBAC, storage, crypto, mail, search, and subscriptions). For targeted iteration, run `npx jest <path-to-spec>`.
   3. **Production Build:** `npm run build` (`nest build` → `dist/`)
   4. **Optional Emulator Check (when testing live Auth/Firestore flows locally):** Verify `matager-backend/firebase.json` ports (`9099` Auth, `8080` Firestore) and never enable emulators when `NODE_ENV=production`.

3. **Frontend Verification Pipeline (`matager-client/`)**
   Run commands sequentially:
   1. **i18n Parity Test:** `npm test` (`node scripts/test-i18n-keys.js` — verifies 100% EN/AR key parity for `dashboardTranslations` and `storefrontTranslations`).
   2. **Type Check:** `npm run typecheck` (`tsc --noEmit`)
   3. **Lint:** `npm run lint` (`next lint`)
   4. **Production Build:** `npm run build` (`next build`)
   5. **Node Lib Unit Tests (when `src/lib/` changed):** Run relevant tests under `matager-client/src/lib/__tests__/` with `node --test`.
   6. **Playwright E2E (when auth or critical flows changed and dev servers are running):** `npm run test:e2e` (`e2e/auth.e2e.spec.ts`).

4. **Cross-Stack Contract & Runtime Sanity Checks**
   - **Envelope & Error Handling:** Confirm `matager-client/src/lib/api-client.ts` properly unwraps `{ success, data, meta }` and surfaces `ApiError` from `{ success: false, error }`.
   - **Auth Lifecycle:** Confirm access tokens remain strictly in-memory, `credentials: "include"` is preserved for the `matager_refresh_token` HttpOnly cookie, and single-flight 401 refresh is unbroken.
   - **POS / Storefront Sync:** When touching cart or POS checkout flows, confirm compatibility with `BroadcastChannel("matager_pos_sync")` and `public/matager-service.js`.
   - **Env Hygiene:** Confirm no private secrets (`FIREBASE_PRIVATE_KEY`, `KASHIER_*`, `JWT_ACCESS_SECRET`, `ENCRYPTION_KEY`) were added to `matager-client/.env*` or `NEXT_PUBLIC_*` variables.

5. **Report Verification Evidence**
   Summarize exact commands executed, pass/fail counts, and any skipped steps (with reason, e.g., E2E skipped because local dev servers were not running).

# Constraints

- **No Silent Skips:** Never claim tests or builds pass without actually running the commands and observing exit code `0`.
- **No Weakened Tests:** Never delete, `.skip`, or loosen security assertions in `*.security.spec.ts` or `scripts/test-i18n-keys.js` to make a failing build green.
- **No Secret Exposure in Logs:** Never print `.env` files, `FIREBASE_PRIVATE_KEY`, `JWT_ACCESS_SECRET`, or Kashier keys during verification commands.
- **Clean Workspace After Checks:** Do not leave stray temporary files or untracked test artifacts inside `matager-backend/` or `matager-client/`.
