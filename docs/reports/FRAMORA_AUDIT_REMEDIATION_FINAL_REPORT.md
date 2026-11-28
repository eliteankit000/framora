# FRAMORA — Consolidated Audit Remediation Final Report (AUD-01 through AUD-09)

**Date:** 2026-11-27  
**Baseline:** [FRAMORA_SOURCE_CODE_SECURITY_AUDIT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_SOURCE_CODE_SECURITY_AUDIT.md)  
**Scope:** Backend security, database immutability, RLS assessment, PostgreSQL 16/17 verification, credit recovery, and regression testing. No frontend changes; no production deployment; no invented commercial pricing (`CONF-006`).

---

## 1. Final Decision

**`BLOCKED — ARCHITECTURE OR INFRASTRUCTURE DECISION REQUIRED`**

- **Why:** While `AUD-01`, `AUD-02`, `AUD-04`, `AUD-05`, `AUD-06`, `AUD-07`, `AUD-08`, and `AUD-09` are remediated (with `AUD-07` live-Redis verification blocked on host Redis), **`AUD-03` (DB-level PostgreSQL RLS tenant isolation)** cannot be safely enforced under the current `PostgresClientBridge` (`server/lib/pg-client.ts`) + `pg-worker.mjs` (`pool.query()`) architecture without a broader approved refactor to async per-request `PoolClient` + `BEGIN ... SET LOCAL ... COMMIT` session management. Additionally, production deployment remains blocked on external infrastructure (Docker, Redis, ClamAV, `EMAIL_PROVIDER`, S3/R2) and commercial pricing (`CONF-006`).

---

## 2. AUD-01 through AUD-09 Status Matrix

| ID | Severity | Status | Summary of Remediation & Verification |
|---|---|---|---|
| **AUD-01** | Critical | **VERIFIED** | `scanBufferForMalware()` wired into `POST /api/storage/confirm-upload/:ticketId` before asset persistence (cleans up and rejects `422` on `infected`, `503` on `scan_failed`); `scan_status` & `asset_scan_results` persisted in both `/confirm-upload` and `/upload`; `runToStoryboard()` gates voiceover consumption on `scan_status === 'clean'`. Verified in `tests/audit-remediation.test.ts` (live ClamAV daemon still absent on Windows host). |
| **AUD-02** | Critical | **VERIFIED** | `RenderCostProvider` / `getRequiredRenderCredits()` added in `server/lib/credits.ts` (fail-closed in `production` when `BILLING_COMMERCIAL_CONFIGURED=false`); `reserveCredits` wired into `render.ts`, `credit_reservation_id` into `enqueueJob()`, `settleReservation` into `runToCompletion()`, and `releaseReservation` into `markFailed()` and `POST /render-jobs/:jobId/cancel`. Verified in `tests/audit-remediation.test.ts`. |
| **AUD-03** | High | **BLOCKED** | Complete RLS policy inventory audited across `001`–`015`. All tables currently use permissive `USING (true) WITH CHECK (true)` policies for `framora_api` / `framora_worker` / `framora_runner`. Because `pg-worker.mjs` dispatches individual queries via `pool.query()` over a synchronous `SharedArrayBuffer` bridge without per-request `PoolClient` transaction pinning, `SET LOCAL` tenant context cannot be safely isolated across concurrent requests. **Architectural decision required** before replacing `USING (true)` on `framora_api`. |
| **AUD-04** | High | **VERIFIED** | [015_security_immutability_hardening.sql](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/migrations/015_security_immutability_hardening.sql) revokes `UPDATE, DELETE` on `plan_revisions` & `credit_ledger_entries`, revokes `DELETE` on `plan_approvals`, and installs `BEFORE UPDATE OR DELETE` PostgreSQL triggers (`trg_fn_immutable_plan_revisions()`, `trg_fn_immutable_credit_ledger()`). Verified in `tests/audit-remediation.test.ts`. |
| **AUD-05** | High | **VERIFIED** | `requireVerifiedEmail` applied across secondary mutating routes in `projects.ts`, `conversations.ts`, `messages.ts`, `dna.ts`, `references.ts`, `render.ts`, and `storage.ts`. Verified `403` enforcement in `tests/audit-remediation.test.ts`. |
| **AUD-06** | High / Concurrency | **VERIFIED** | `SELECT ... FOR UPDATE` locking on `credit_accounts` & `credit_lots`, `expires_at` on `credit_reservations`, `expireStaleReservations()`, and durable worker recovery (`runCreditRecoverySweep()` / `startCreditRecoveryLoop()` in `jobs.ts` & `worker.ts`) implemented and verified for restart, duplicate recovery, settlement race, and release race. |
| **AUD-07** | Medium | **IMPLEMENTED** | Redis 7+ `PEXPIRE ... NX` replaced with Redis 2.6–7.x Lua `EVAL` (`INCR` + `PEXPIRE` on `c == 1`) in `server/lib/rate-limiter.ts`; `TRUST_PROXY` env var added in `server/index.ts`. Fail-closed production guard verified in `mvp-launch-blockers.test.ts`; live Redis runtime behavior remains **BLOCKED** (no Redis on host). |
| **AUD-08** | Medium | **VERIFIED** | `server/routes/messages.ts` `PATCH /messages/:id/feedback` and `POST /messages/:id/retry` return `404 Message not found` instead of `403` on cross-tenant access. Verified in `tests/audit-remediation.test.ts`. |
| **AUD-09** | Low | **VERIFIED** | `server/routes/auth.ts` `POST /signup` duplicate email response returns non-disclosing `'Unable to complete registration. If you already have an account, sign in or reset your password.'`. Verified in `tests/audit-remediation.test.ts`. |

---

## 3. Exact Files Changed

- Created: [015_security_immutability_hardening.sql](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/migrations/015_security_immutability_hardening.sql)
- Modified: [credits.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/credits.ts), [rate-limiter.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/rate-limiter.ts), [index.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/index.ts), [jobs.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/jobs.ts), [worker.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/worker.ts)
- Modified routes: [auth.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/auth.ts), [messages.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/messages.ts), [storage.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/storage.ts), [render.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/render.ts), [projects.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/projects.ts), [conversations.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/conversations.ts), [dna.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/dna.ts), [references.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/references.ts)
- Tests: Created [audit-remediation.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/audit-remediation.test.ts); fixed Section 8 child-process isolation in [step4c-postgres-migration.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/step4c-postgres-migration.test.ts)

---

## 4. RLS Policy Inventory (Migrations `001`–`015`) & AUD-03 Architectural Blocker

All tables have `ENABLE ROW LEVEL SECURITY` and `REVOKE ALL ... FROM anon, authenticated, service_role, PUBLIC` (verified in `step4c` & `step4d`). However, every internal-role policy uses `USING (true) WITH CHECK (true)` for `framora_migration_owner`, `framora_api` (and where granted, `framora_worker` / `framora_runner`):

| Table(s) | Ownership / Tenant ID | App Role (`framora_api`) | Worker / Runner Roles | Admin Access | Existing RLS Policy | Actual Tenant Context Source |
|---|---|---|---|---|---|---|
| `projects`, `conversations`, `conversation_messages`, `project_assets`, `scripts`, `dna_collections`, `dna_transcripts`, `dna_findings`, `reference_profiles`, `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `usage_records`, `conversation_style_preferences` (`005`) | `user_id` (or FK to `project_id`/`conversation_id`/`job_id`) | `SELECT, INSERT, UPDATE, DELETE` | `framora_worker`: `SELECT, INSERT, UPDATE` on jobs/outputs/assets | App-layer `requireAdmin` (some asset/audit reads) | `p_<table>_api` / `_worker` / `_runner` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` + `ownedOr404()` |
| `users`, `sessions`, `audit_logs` (`005`); `mfa_credentials`, `mfa_recovery_codes`, `mfa_used_steps`, `mfa_recovery_tokens` (`009`); `auth_tokens`, `mfa_key_usage` (`010`) | `id` / `user_id` / `actor_id` | `SELECT, INSERT, UPDATE, DELETE` (`attachUser` / auth) | None | App-layer `requireAdmin` | `p_<table>_api` / `_owner`: `USING (true) WITH CHECK (true)` | Pre-auth session lookup & `req.user!.id` |
| `packages`, `animation_skills`, `animation_styles`, `style_adapters`, `style_samples`, `style_test_runs`, `style_tests`, `settings`, `schema_migrations` (`005`) | Global / Admin catalog | Restricted on `style_test_runs` & verified columns (`002`/`004`) | `framora_runner`: `style_test_runs` + `verify_style()` | `requireAdmin` + `framora_runner` | `p_<table>_*`: `USING (true) WITH CHECK (true)` | Global catalog + SQL `REVOKE`/`GRANT` + triggers |
| `media_probe_jobs`, `upload_reservations` (`006`) | `user_id` | `SELECT, INSERT, UPDATE, DELETE` | `framora_worker`: `SELECT, INSERT, UPDATE` | App-layer | `p_<table>_api` / `_worker` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` + `ownedOr404()` |
| `scene_plans`, `scenes`, `scene_planning_jobs`, `ai_usage_counters` (`007`, `008`) | `user_id` / `project_id` | `SELECT, INSERT, UPDATE, DELETE` | `framora_worker`: `SELECT, INSERT, UPDATE` | App-layer | `p_<table>_api` / `_worker` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` |
| `production_plans`, `plan_revisions`, `plan_approvals` (`012`, `015`) | `owner_user_id` / `approved_by_user_id` | `SELECT, INSERT` (update/delete revoked on `plan_revisions` in `015`) | None | App-layer | `p_<table>_api` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` + `015` immutability triggers |
| `credit_accounts`, `credit_lots`, `credit_reservations`, `credit_ledger_entries`, `payment_webhook_events` (`013`, `015`) | `user_id` (global webhook inbox) | `SELECT, INSERT, UPDATE` (`UPDATE, DELETE` revoked on `credit_ledger_entries` in `015`) | None | App-layer | `p_<table>_api` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` + `015` append-only triggers |
| `asset_scan_results` (`014`) | `user_id` / `asset_id` | `SELECT, INSERT` | None | App-layer | `p_asset_scan_results_api` / `_owner`: `USING (true) WITH CHECK (true)` | App-layer `req.user!.id` |

**Exact AUD-03 Blocker:** `PostgresClientBridge` (`server/lib/pg-client.ts`) executes synchronous `Atomics.wait()` calls against `pg-worker.mjs`, which runs `pool.query(sql, params)` for external PostgreSQL without pinning a `PoolClient` or wrapping requests in a per-request `BEGIN ... SET LOCAL app.current_user_id ... COMMIT` transaction. Replacing `USING (true)` on `framora_api` without first migrating from `PostgresClientBridge` to an async per-request `PoolClient` context manager would either break all routes (missing `SET LOCAL` outside transactions) or leak tenant context across pooled connections.

---

## 5. Verification, Infrastructure Blockers & Remaining Risks

- **PostgreSQL 16 (`tests/step4c-postgres-migration.test.ts`):** **56 passed, 0 failed** (exit 0). Section 8 clean-env `runApiStartupPrivilegeCheck` now runs in a separate child process with `RUNNER_PRIVATE_KEY`, `RUNNER_PUBLIC_KEY`, `RUNNER_SECRET`, `OPENAI_API_KEY`, and `ANTHROPIC_API_KEY` stripped.
- **PostgreSQL 17 (`tests/step4d-supabase-hardening.test.ts`):** **40 passed, 0 failed** (exit 0).
- **Other suites (all exit 0):** `npm run typecheck`, `npm run build`, `npm audit --omit=dev` (0 vulns), `npm run test:security`, `audit-remediation.test.ts` (7/7), `mvp-launch-blockers.test.ts` (5/5), `mfa-crypto.test.ts` (11/11), `step6-storage-provider.test.ts` (37/37), `step2-workspace.test.ts` (38/38), `step4b-container-sandbox.test.ts` (56 passed, 0 failed, 9 skipped), and 7 remaining `tsx --test` suites (14/14).
- **Infrastructure Blockers:** Docker daemon absent (9 `step4b` tests skipped), Redis absent (live `RedisRateLimiter` / BullMQ untested), ClamAV daemon absent (EICAR-only in dev/test), `EMAIL_PROVIDER` unset (live email delivery untested), live S3/R2 bucket unprovisioned, `CONF-006` commercial pricing & `REQ-BE-32` payment vendor unapproved.
- **Remaining Risks:** (1) `AUD-03` relies on application-layer `ownedOr404()` rather than DB-enforced per-tenant RLS for `framora_api`; (2) live Redis/ClamAV/Docker/SMTP integrations remain unverified against real services.
