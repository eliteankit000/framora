# FRAMORA — Audit Remediation Evidence Log

**Date:** 2026-11-27  
**Workspace:** `c:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`

---

## 1. Migration & Credit Recovery Evidence

- **Migration 015 (`server/migrations/015_security_immutability_hardening.sql`):**
  - Adds `credit_reservations.expires_at TIMESTAMPTZ` and `render_jobs.credit_reservation_id TEXT`.
  - Revokes `UPDATE, DELETE` on `plan_revisions` and `credit_ledger_entries`, and `DELETE` on `plan_approvals` from `framora_api` (and `PUBLIC`, `anon`, `authenticated`, `service_role`).
  - Installs `trg_fn_immutable_plan_revisions()` and `trg_fn_immutable_credit_ledger()` (`BEFORE UPDATE OR DELETE`) blocking tampering even for table owners.
- **Durable Credit Reservation Recovery (`server/lib/jobs.ts`, `server/worker.ts`):**
  - `runCreditRecoverySweep()` calls `expireStaleReservations()` (which selects `status = 'reserved' AND expires_at IS NOT NULL AND expires_at < NOW()` and calls `releaseReservation()` with `FOR UPDATE` locking and `expire:<id>` idempotency keys).
  - `startCreditRecoveryLoop(60_000)` runs immediately on worker startup and every 60s in `server/worker.ts` (even when `CLOUD_RENDER_WORKER_CONFIGURED=false`), and is also invoked in `tick()`. Stopped cleanly in `shutdown()`.

---

## 2. Commands Executed & Exact Exit Codes (After Final Code Edit)

| Command | Exit Code | Result |
|---|---|---|
| `npm run typecheck` | `0` | Passed (`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json`) |
| `npm run build` | `0` | Passed (`vite build`, 2178 modules) |
| `npm audit --omit=dev` | `0` | `found 0 vulnerabilities` |
| `npm run test:security` | `0` | `Security slice PASS` |
| `npx tsx --test tests/audit-remediation.test.ts ...` (10 suites) | `0` | **37 passed, 0 failed** (`audit-remediation` 7/7, `mvp-launch-blockers` 5/5, `mfa-crypto` 11/11, `mfa-auth-integration` 2/2, `migration-011` 2/2, `pg-client-worker` 3/3, `security-auth-tokens` 2/2, `security-csrf-request-id` 2/2, `security-tenant-isolation` 1/1, `task14-hardening` 2/2) |
| `npx tsx tests/step4c-postgres-migration.test.ts` (PG 16.16) | `0` | **56 passed, 0 failed** |
| `npx tsx tests/step4d-supabase-hardening.test.ts` (PG 17.12) | `0` | **40 passed, 0 failed** |
| `npx tsx tests/step4b-container-sandbox.test.ts` | `0` | **56 passed, 0 failed, 9 skipped** (Docker absent) |
| `npx tsx tests/step6-storage-provider.test.ts` | `0` | **37 passed, 0 failed** |
| `npx tsx tests/step2-workspace.test.ts` | `0` | **38 passed, 0 failed** |

---

## 3. Tenant Isolation & Recovery Negative Test Evidence

- `tests/audit-remediation.test.ts`:
  - `AUD-01`: Chunked EICAR upload rejected `422`; clean upload persists `scan_status='clean'` and `asset_scan_results`.
  - `AUD-02 & AUD-06`: Production `getRequiredRenderCredits()` fails closed without `CONF-006` pricing; `enqueueJob` + `cancel` releases reservation; `runCreditRecoverySweep()` recovers expired reservations idempotently (2nd sweep = 0), blocks late `settleReservation()`, and preserves concurrently settled reservations.
  - `AUD-04`: PostgreSQL triggers reject `UPDATE`/`DELETE` on `plan_revisions` (`/immutable/`) and `credit_ledger_entries` (`/append-only/`).
  - `AUD-05`: Unverified email blocked with `403` across 6 secondary mutating routes.
  - `AUD-08`: Cross-tenant message feedback and retry return `404`.
  - `AUD-09`: Duplicate signup returns non-disclosing `400`.
- `tests/step4c-postgres-migration.test.ts` (PG 16.16) & `tests/step4d-supabase-hardening.test.ts` (PG 17.12):
  - Verified non-superuser roles (`framora_api`, `framora_worker`, `framora_runner`), `SET ROLE` denial, `anon`/`authenticated`/`service_role` PostgREST denial (`401`), and `framora_api` forgery rejections.
