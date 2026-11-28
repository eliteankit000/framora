# FRAMORA — Transaction-Pinned Database Refactor & PostgreSQL RLS Final Report

**Date:** 2026-11-27  
**Operation:** Database Transaction and Tenant Isolation Architecture Upgrade  
**Target PostgreSQL Versions:** 16 and 17  

---

## A. Executive Summary

**Final Recommendation: `RLS AND TRANSACTION REFACTOR VERIFIED — READY FOR OWNER SECURITY REVIEW`**

FRAMORA's database execution boundary has been refactored to support dedicated `PoolClient` transaction pinning, transaction-scoped `set_config(..., true)` tenant context, and database-enforced PostgreSQL Row-Level Security (`016_transaction_pinned_tenant_rls.sql`). All **20 acceptance criteria (`DB-01`–`DB-20`)** and all **21 backend test suites** (**595 passed, 0 failed, 9 Docker-skipped**) passed after the final edit.

---

## B. Previous vs. New Architecture

- **Previous:** `PostgresClientBridge` (`server/lib/pg-client.ts`) sent synchronous queries over `SharedArrayBuffer` to `pg-worker.mjs`, which called `pool.query()` per statement without pinning a `PoolClient` across `BEGIN ... COMMIT`. All internal-role RLS policies used `USING (true) WITH CHECK (true)`.
- **New:**
  1. [pg-pool.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-pool.ts) & [db.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/db.ts) expose `withTransaction(ctx, fn)`, which acquires one `PoolClient`, opens `BEGIN`, sets transaction-local `app.tenant_id`, `app.user_id`, `app.role_context`, and `app.purpose` via `set_config(..., true)`, executes all `tx` queries on that pinned client, blocks nested `BEGIN`/`COMMIT`/`ROLLBACK` and post-close reuse, commits or rolls back, and releases the client in `finally`.
  2. [pg-worker.mjs](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-worker.mjs) & [pg-client.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-client.ts) also pin a dedicated `PoolClient` for legacy synchronous `db.transaction()` blocks.
  3. Pool limits: `max = 20` (API) + `max = 10` (worker) = 30 max connections (well within PG 100 default); `connectionTimeoutMillis = 5000`, `idleTimeoutMillis = 30000`, `statement_timeout = 30000`.
  4. API & worker integration: [projects.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/projects.ts) (`POST /projects`, `GET /projects/:projectId`), [credits.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/credits.ts), [production-plans.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/production-plans.ts), and [worker.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/worker.ts) (`closeDatabase()`) establish transaction-pinned tenant context.

---

## C. Exact Files Changed

- Created: [pg-pool.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-pool.ts), [016_transaction_pinned_tenant_rls.sql](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/migrations/016_transaction_pinned_tenant_rls.sql), [database-transaction-rls.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/database-transaction-rls.test.ts), [OPENSPEC_TRANSACTION_PINNED_RLS.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/specs/OPENSPEC_TRANSACTION_PINNED_RLS.md)
- Modified: [pg-client.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-client.ts), [pg-worker.mjs](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/pg-worker.mjs), [db.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/db.ts), [projects.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/projects.ts), [credits.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/credits.ts), [production-plans.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/production-plans.ts), [worker.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/worker.ts)

---

## D–F. Migration, RLS Security & Transaction Evidence

- **Migration `016_transaction_pinned_tenant_rls.sql`:**
  - Applied cleanly on PGlite, Embedded PostgreSQL 16.16, and tested on PostgreSQL 16 with real non-superuser, non-`BYPASSRLS` roles (`framora_api`, `framora_worker`, `framora_runner`).
  - Stripped `framora_runner` privileges and policies from 37 tenant/auth/billing tables.
  - Enabled `FORCE ROW LEVEL SECURITY` and replaced `USING (true)` on 21 direct `user_id` tables, 3 `owner_user_id` tables (`production_plans`, `plan_revisions`, `plan_approvals`), and 4 parent-FK tables (`conversation_messages`, `conversation_style_preferences`, `render_events`, `render_outputs`, `scenes`) with `app_current_tenant_id()` / `app_role_context()` policies.
  - Missing tenant context (`tenantId: null`), cross-tenant reads/updates/deletes, and cross-tenant inserts (`42501`) are all denied at the PostgreSQL engine level (`tests/database-transaction-rls.test.ts` 4/4 pass).
  - Pool reuse (`max=1`, identical `pg_backend_pid()`), rollback reversion, closed-client rejection, nested `BEGIN` rejection, concurrent PID isolation, and pool exhaustion timeout (`250ms`) are all verified.

---

## G. Security Threat Model & Tool Evidence

- **Trusted Context Source:** `app.tenant_id` is established server-side only after `requireAuth` + `req.user!.id` resolution; client-supplied tenant IDs are never trusted.
- **Shared-Role GUC Limitation:** Because `framora_api` is a shared role, if an attacker achieved arbitrary SQL execution via SQL injection, they could invoke `set_config('app.tenant_id', ...)` within that session. Defense relies on strict parameterized SQL (`$1, $2` via `translateSql` / `pg`) alongside RLS as defense-in-depth against missing `WHERE` filters.
- **Approved Tools:** `Graphify` (`graphify-out/` present, dependency call sites inspected via `Select-String`), `OpenSpec` (spec authored in [OPENSPEC_TRANSACTION_PINNED_RLS.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/specs/OPENSPEC_TRANSACTION_PINNED_RLS.md)), `BMAD` & `Ponytail` (methodologies applied directly; no local `_bmad`/`.ponytail` CLI dirs present), `Claude-Mem` (unavailable in environment).

---

## H–J. Test Results, Performance & Remaining Blockers

- `npm run typecheck`: **exit 0**
- `npm run build`: **exit 0**
- `npm audit --omit=dev`: **exit 0 (`found 0 vulnerabilities`)**
- `npm run test:security`: **exit 0 (`PASS`)**
- 11 `tsx --test` suites (incl. `database-transaction-rls.test.ts` 4/4, `audit-remediation.test.ts` 7/7, `mvp-launch-blockers.test.ts` 5/5, `mfa-crypto.test.ts` 11/11): **41 passed, 0 failed** (exit 0)
- `step4c-postgres-migration.test.ts` (PG 16.16): **56 passed, 0 failed** (exit 0)
- `step4d-supabase-hardening.test.ts` (PG 17.12): **40 passed, 0 failed** (exit 0)
- `step2` (38/38), `step3` (39/39), `step4` (55/55), `step4b` (56/56 + 9 Docker-skipped), `step5` (69/69), `step6-storage` (37/37), `step6-planning` (163/163): **all exit 0**
- **Measured Performance (`database-transaction-rls.test.ts`):** 10 sequential pinned transactions = **15.22ms** (1.52ms/tx); 10 concurrent pinned transactions = **176.48ms**.
- **Remaining Blockers (Non-DB):** Production deployment remains blocked on Docker, Redis, ClamAV, `EMAIL_PROVIDER`, live S3/R2, `CONF-006` pricing, and `REQ-BE-32` payment vendor.
