# FRAMORA — R1 Database & Security Contract Handoff Specification

**Author:** Backend & Distributed Systems Engineering Workstream  
**Recipient:** Database & Security Engineering Workstream (Migration `018+` Owner)  
**Date:** 2026-11-28  
**Baseline Migrations Inspected:** `001_initial_schema.sql` through `017_razorpay_orders_sandbox.sql`  
**Status:** `PENDING DB OWNER IMPLEMENTATION` (Migrations `001`–`017` remain unmodified by Backend)

---

## Executive Summary

Per FRAMORA governance, database schema, migration files, SQL triggers, PostgreSQL functions, role `GRANT`/`REVOKE` permissions, and RLS policies are strictly owned by **Database & Security Engineering**. Backend Engineering has NOT created unapproved SQL migrations or altered `001`–`017`. Instead, Backend Engineering has built its typed repository boundary in `server/lib/r1-db-contract.ts` and specifies here the exact **Migration 018** corrections required before R1 production launch and before `CLOUD_RENDER_WORKER_CONFIGURED` can ever be enabled.

This specification resolves all **9 critical database design blockers (A–I)** and provides all **12 handoff deliverables (1–12)** required for PostgreSQL 16 and PostgreSQL 17.

---

## Part 1 — Resolution of All 9 Database Design Blockers (A–I)

### A. Safe `plan_revisions.revision_stage` Defaults & Schema-v2 Completeness Checks

**Problem Identified:** Defaulting new or historical `plan_revisions` rows to `'final_storyboard'` or permitting `plan_schema_version < 2` / undefined `creator_check()` expressions allows incomplete drafts or legacy unvalidated plans to be approved and rendered.

**Required Migration `018` Design:**
1. Alter `public.plan_revisions`:
   - Add column `revision_stage TEXT NOT NULL DEFAULT 'setup_draft' CHECK (revision_stage IN ('setup_draft', 'final_storyboard', 'legacy_ineligible'))`
   - Add columns:
     - `storyboard_checksum TEXT`
     - `timeline_checksum TEXT`
     - `renderer_contract JSONB NOT NULL DEFAULT '{}'::jsonb`
     - `style_adapter_id TEXT REFERENCES public.style_adapters(id) ON DELETE RESTRICT`
     - `style_adapter_hash TEXT`
     - `style_package_hash TEXT`
     - `storyboard_job_id TEXT` (composite tenant-scoped FK to `render_jobs` added after column creation)
   - Remove any draft reference to undefined `creator_check()`. Use explicit SQL `CHECK` constraints only.
   - Add explicit `CHECK` constraint `chk_plan_revisions_final_storyboard_complete`:
     ```sql
     CHECK (
       revision_stage <> 'final_storyboard'
       OR (
         plan_schema_version >= 2
         AND validation_status = 'valid'
         AND source_script_id IS NOT NULL
         AND style_id IS NOT NULL
         AND voiceover_asset_id IS NOT NULL
         AND NULLIF(storyboard_checksum, '') IS NOT NULL
         AND NULLIF(timeline_checksum, '') IS NOT NULL
         AND jsonb_typeof(renderer_contract) = 'object'
         AND renderer_contract ? 'rendererVersion'
         AND renderer_contract ? 'fpsRational'
       )
     )
     ```
2. **Legacy Backfill Rule (Safe & Non-Destructive):**
   - Backfill all existing rows created before Migration `018` (`WHERE plan_schema_version < 2 OR revision_stage IS NULL`) to `revision_stage = 'legacy_ineligible'`. Never backfill historical rows to `'final_storyboard'`.
   - Legacy rows remain readable (`SELECT`) for history and auditability, but MUST NOT authorize `plan_approvals` or new `render_jobs`.
3. **Approval Guard Trigger on `public.plan_approvals` (`trg_enforce_plan_approval_eligible`):**
   - `BEFORE INSERT OR UPDATE` trigger checks the referenced `plan_revisions` row:
     - Must exist for `(plan_revision_id, plan_id, plan_hash, owner_user_id)`
     - Must have `revision_stage = 'final_storyboard'`
     - Must have `plan_schema_version >= 2`
     - Must have `validation_status = 'valid'`
   - Revoked approvals MUST NEVER be flipped back to `'approved'` (`BEFORE UPDATE` trigger blocks `OLD.approval_status = 'revoked' AND NEW.approval_status = 'approved'`). Adjust `UNIQUE (plan_revision_id, approved_by)` to a partial unique index `WHERE approval_status = 'approved'` so new approvals insert a fresh audit-preserving row rather than mutating a revoked row.

---

### B. Complete Tenant-Safe Composite Ownership Relationships

**Problem Identified:** Single-column foreign keys (e.g., `plan_revision_id REFERENCES plan_revisions(id)`) allow Tenant B to attach Tenant A's plan, script, asset, reference profile, upload reservation, or job IDs unless parent tables expose composite unique constraints including `owner_user_id`/`user_id` and `project_id`.

**Required Unique Parent Constraints & Composite Child FKs:**

| Parent Table | Required Unique Key | Child Table -> Composite Foreign Key |
|---|---|---|
| `projects` | `UNIQUE (id, user_id)` | `render_jobs (project_id, user_id)` -> `projects (id, user_id)` |
| `video_projects` | `UNIQUE (id, user_id, project_id)` | `render_jobs (video_project_id, user_id, project_id)` -> `video_projects (id, user_id, project_id)` |
| `production_plans` | `UNIQUE (id, owner_user_id, project_id)` | `render_jobs (plan_id, user_id, project_id)` -> `production_plans (id, owner_user_id, project_id)` |
| `plan_revisions` | `UNIQUE (id, plan_id, owner_user_id, content_hash)` | `render_jobs (plan_revision_id, plan_id, user_id, approved_plan_hash)` -> `plan_revisions (id, plan_id, owner_user_id, content_hash)` |
| `plan_approvals` | `UNIQUE (id, plan_revision_id, plan_hash, owner_user_id)` | `render_jobs (plan_approval_id, plan_revision_id, approved_plan_hash, user_id)` -> `plan_approvals (id, plan_revision_id, plan_hash, owner_user_id)` |
| `render_jobs` | `UNIQUE (id, user_id, project_id)` | `render_jobs (storyboard_job_id, user_id, project_id)` -> `render_jobs (id, user_id, project_id)` |
| `render_jobs` | `UNIQUE (id, user_id, project_id)` | `render_jobs (retried_from_job_id, user_id, project_id)` -> `render_jobs (id, user_id, project_id)` |
| `credit_reservations` | `UNIQUE (id, user_id)` | `render_jobs (credit_reservation_id, user_id)` -> `credit_reservations (id, user_id)` |
| `project_assets` | `UNIQUE (id, user_id)` | `upload_reservations (asset_id, user_id)` -> `project_assets (id, user_id)` |
| `scripts` | `UNIQUE (id, project_id, user_id)` | `plan_revisions (source_script_id, project_id_denorm, owner_user_id)` OR `BEFORE INSERT` ownership trigger verifying `scripts.user_id = NEW.owner_user_id AND scripts.project_id = production_plans.project_id` |
| `project_assets` | `UNIQUE (id, user_id)` | `plan_revisions (voiceover_asset_id, owner_user_id)` -> `project_assets (id, user_id)` (and same on `video_projects`) |
| `reference_profiles` | `UNIQUE (id, user_id)` | `plan_revisions (reference_profile_id, owner_user_id)` -> `reference_profiles (id, user_id)` (and same on `video_projects`) |
| `render_jobs` | `UNIQUE (id, user_id)` | `render_outbox (job_id, user_id)` -> `render_jobs (id, user_id)` |

*Note:* Required negative PostgreSQL tests must verify that any `INSERT`/`UPDATE` attempting to link Tenant A's `project_id`, `video_project_id`, `plan_id`, `plan_revision_id`, `plan_approval_id`, `credit_reservation_id`, `storyboard_job_id`, `retried_from_job_id`, `asset_id`, `script_id`, or `reference_profile_id` under Tenant B (`user_id = userB`) fails with SQLSTATE `23503` (foreign key violation) or trigger exception.

---

### C. `payment_webhook_events` Row-Level Security & Processing Isolation

**Problem Identified:** Migration `013` created `p_payment_webhook_events_api TO framora_api USING (true) WITH CHECK (true)`, and Migration `016` did not harden it. Any session running as `framora_api` could read/write all tenants' webhook records.

**Required Migration `018` Design:**
1. Drop `p_payment_webhook_events_api`.
2. Add optional verified linkage columns (`payment_order_id TEXT REFERENCES payment_orders(id)`, `owner_user_id TEXT REFERENCES users(id)`), `last_error TEXT`, `attempt_count INTEGER NOT NULL DEFAULT 1`.
3. `REVOKE SELECT, INSERT, UPDATE, DELETE ON public.payment_webhook_events FROM framora_api, framora_worker, framora_runner, anon, authenticated, service_role, PUBLIC`.
4. Expose narrow `SECURITY DEFINER` RPCs owned by `framora_migration_owner` with `SET search_path = pg_catalog, public` and granted ONLY to `framora_api`:
   - `public.record_payment_webhook_event(p_provider TEXT, p_event_id TEXT, p_event_type TEXT, p_signature_verified BOOLEAN, p_payload_hash TEXT, p_provider_order_id TEXT DEFAULT NULL)` -> atomically records/deduplicates webhook receipts and resolves `owner_user_id` + `payment_order_id` solely from `payment_orders` where matched; refuses to overwrite already `'processed'` events with conflicting `payload_hash`.
   - `public.complete_payment_webhook_event(p_provider TEXT, p_event_id TEXT, p_status TEXT, p_error TEXT DEFAULT NULL)` -> transitions `'received'` -> `'processed' | 'rejected'` only when `p_status IN ('processed', 'rejected')`.
5. Keep `FORCE ROW LEVEL SECURITY` enabled on `payment_webhook_events` with `p_payment_webhook_events_owner` (`framora_migration_owner` / `admin` read-only auditing if needed, zero arbitrary API tenant read/write policy).

---

### D. Complete 4-Role Least-Privilege Matrix

Required SQL privilege boundary across all R1 tables and RPCs:

| Object | `framora_api` | `framora_worker` | `framora_runner` | `framora_migration_owner` |
|---|---|---|---|---|
| **Auth/Secrets** (`users`, `sessions`, `auth_tokens`, `mfa_*`) | App auth routes (existing `004`–`010` + `016` RLS) | **NONE (REVOKE ALL)** | **NONE (REVOKE ALL)** | Owner (`ALL`) |
| `projects`, `scripts`, `reference_profiles` | `SELECT, INSERT, UPDATE, DELETE` (RLS: `user_id = tenant`) | `SELECT` only (RLS: `user_id = tenant` during worker ctx) | **NONE** | Owner (`ALL`) |
| `project_assets` | `SELECT, INSERT, UPDATE, DELETE` (RLS: `user_id = tenant`) | `SELECT, INSERT (outputs), UPDATE (scan_status/meta)` (RLS: `user_id = tenant`) | `SELECT` (test harness assets only, no tenant RLS bypass) | Owner (`ALL`) |
| `asset_scan_results` | `SELECT, INSERT` (RLS: `user_id = tenant`) | `SELECT, INSERT` (RLS: `user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `animation_styles`, `style_adapters`, `animation_skills` | Controlled admin columns + read published | `SELECT` only | `SELECT` (`animation_styles`, `animation_skills`, `style_adapters`) | Owner (`ALL`) |
| `style_test_runs` | `SELECT` only | **NONE** | `SELECT, INSERT, UPDATE` | Owner (`ALL`) |
| `production_plans`, `plan_approvals` | `SELECT, INSERT, UPDATE` (no DELETE on `plan_approvals`; RLS: `owner_user_id = tenant`) | `SELECT` only (RLS: `owner_user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `plan_revisions` | `SELECT, INSERT` ONLY (`UPDATE/DELETE` trigger-blocked + revoked) | `SELECT` only (RLS: `owner_user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `video_projects` | `SELECT, INSERT, UPDATE, DELETE` (RLS: `user_id = tenant`) | `SELECT, UPDATE (storyboard/timeline/status)` (RLS: `user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `render_jobs` | `SELECT, INSERT, UPDATE (cancel/revise non-admin fields)` (RLS: `user_id = tenant`) | `SELECT, UPDATE` (or via `claim_render_job_by_id` + `renew_render_job_lease`; RLS: `user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `render_events`, `render_outputs`, `usage_records` | `SELECT, INSERT` (cancel events) | `SELECT, INSERT` (RLS: `user_id = tenant` via parent `render_jobs`) | **NONE** | Owner (`ALL`) |
| `render_outbox` | `SELECT, INSERT` (API inserts within job creation tx), dispatcher claims/updates via RPC | `SELECT` (optional diagnostic) | **NONE** | Owner (`ALL`) |
| `upload_reservations` | `SELECT, INSERT, UPDATE, DELETE` (RLS: `user_id = tenant`) | `SELECT, UPDATE, DELETE` (cleanup/scan update; RLS: `user_id = tenant`) | **NONE** | Owner (`ALL`) |
| `credit_accounts`, `credit_lots`, `credit_reservations` | `SELECT, INSERT, UPDATE` via `framora_api` ledger tx (RLS: `user_id = tenant`) | **NO DIRECT INSERT/UPDATE.** `SELECT` (`credit_reservations` only) + RPCs ONLY (`settle_credit_reservation`, `release_credit_reservation`) | **NONE** | Owner (`ALL`) |
| `credit_ledger_entries` | `SELECT, INSERT` append-only (`015`) | **NONE DIRECT.** Written inside `SECURITY DEFINER` settle/release RPCs only | **NONE** | Owner (`ALL`) |
| `payment_orders` | `SELECT, INSERT, UPDATE` (RLS: `user_id = tenant`) | **NONE** | **NONE** | Owner (`ALL`) |
| `payment_webhook_events` | **RPCs ONLY** (`record_payment_webhook_event`, `complete_payment_webhook_event`) | **NONE** | **NONE** | Owner (`ALL`) |
| **Worker RPCs** (`claim_render_job_by_id`, `renew_render_job_lease`, `reconcile_dead_letter_outbox`, `settle_credit_reservation`, `release_credit_reservation`) | `claim/renew/settle/release` REVOKED (`reconcile_dead_letter_outbox` only if dispatcher runs as separate worker/dispatcher identity or scoped RPC) | `EXECUTE` GRANTED (scoped strictly to claimed non-terminal jobs / matching lease) | **REVOKED** | Owner (`ALL`) |

**Strict Security Invariant:** `framora_worker` MUST NOT be allowed to set `app.role_context = 'admin'`, read auth credentials/tokens/MFA tables, directly manipulate arbitrary customer `credit_accounts` or mint `credit_lots`, or execute `verify_style`.

---

### E. Transactional `render_outbox` & Dead-Letter Recovery

**Schema Required (`public.render_outbox`):**
```sql
CREATE TABLE IF NOT EXISTS public.render_outbox (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'render.dispatch' CHECK (topic IN ('render.dispatch')),
  payload_json JSONB NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'acked', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_error TEXT,
  acked_at TIMESTAMPTZ,
  dead_lettered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (job_id, topic),
  FOREIGN KEY (job_id, user_id) REFERENCES public.render_jobs(id, user_id) ON DELETE CASCADE
);
```
**Dead-Letter Recovery Specification (`reconcile_dead_letter_outbox(p_outbox_id, p_error)`):**
1. Invoked atomically when an outbox event reaches `attempts >= max_attempts` (or encounters a permanent dispatch error).
2. Locks `render_outbox WHERE id = p_outbox_id FOR UPDATE`, followed by `render_jobs WHERE id = v_outbox.job_id FOR UPDATE`.
3. Duplicate-safe / idempotent: if `v_outbox.status = 'dead_letter'` or `v_job.status IN ('completed','failed','cancelled')`, returns cleanly without double-releasing credits.
4. Marks `render_outbox`: `status = 'dead_letter'`, `dead_lettered_at = NOW()`, `last_error = LEFT(p_error, 1000)`, `lease_owner = NULL`, `lease_expires_at = NULL`.
5. If `v_job.status = 'queued'` (never started by a worker), transitions `render_jobs` to `status = 'failed'`, `dead_lettered_at = NOW()`, `finished_at = NOW()`, `error_user = 'Render dispatch failed permanently and was cancelled cleanly. Any held credits have been released.'`, `error_admin = ...`.
6. Releases any `'reserved'` `credit_reservations` referenced by `v_job.credit_reservation_id` via `release_credit_reservation`.
7. Appends both `render_events` (`type = 'error'`, `message = 'Outbox dead-letter reconciliation completed'`) and `audit_logs` (`action = 'render.outbox_dead_letter'`).
8. **Operator Recovery:** A dead-lettered job is terminal (`status = 'failed'`). Retry NEVER mutates it back to `'queued'`; instead, operators or users call `POST /api/render-jobs/:jobId/retry`, which re-validates plan approval + asset scan + credit balance and creates a **new** `render_jobs` row with `retried_from_job_id = old_job.id` and a fresh outbox record.

---

### F. Partial-Credit Settlement & Remaining Credit Release

**Schema Support Already Present in `013`:** `credit_reservations.reserved_credits`, `credit_reservations.settled_credits`, `credit_reservations.lot_allocations`, `credit_accounts.{available_balance, reserved_balance}`, `credit_lots.{available_credits, reserved_credits}`, `credit_ledger_entries`.

**Exact Required Behavior (`settle_credit_reservation(p_reservation_id, p_user_id, p_settled_credits, p_reference_type, p_reference_id)`):**
1. Validate `p_settled_credits >= 0`. Lock `credit_reservations WHERE id = p_reservation_id AND user_id = p_user_id FOR UPDATE` and `credit_accounts WHERE user_id = p_user_id FOR UPDATE`.
2. Verify `p_settled_credits <= v_res.reserved_credits` (cannot over-settle beyond reservation; reject with `P0001`).
3. Idempotency:
   - If `v_res.status = 'settled'`: return existing settlement if `v_res.settled_credits = p_settled_credits`; raise conflict exception if `v_res.settled_credits <> p_settled_credits`.
   - If `v_res.status = 'released'`: raise exception unless `p_settled_credits = 0`.
4. Compute `v_unused := v_res.reserved_credits - p_settled_credits`.
5. Iterate through `v_res.lot_allocations` array `[{ lot_id, credits }]` in order (locking each `credit_lots` row `FOR UPDATE`):
   - Allocate `v_lot_settle := LEAST(v_alloc.credits, v_remaining_to_settle)`
   - Compute `v_lot_release := v_alloc.credits - v_lot_settle`
   - Update `credit_lots`: `reserved_credits = reserved_credits - v_alloc.credits`, `available_credits = available_credits + v_lot_release`, `updated_at = NOW()`.
6. Update `credit_accounts`:
   - `reserved_balance = reserved_balance - v_res.reserved_credits`
   - `available_balance = available_balance + v_unused`
   - `updated_at = NOW()`
7. Update `credit_reservations`: `status = 'settled'`, `settled_credits = p_settled_credits`, `updated_at = NOW()`.
8. Append immutable `credit_ledger_entries`:
   - If `p_settled_credits > 0`: `entry_type = 'settle'`, `delta_available = 0`, `delta_reserved = -p_settled_credits`, `idempotency_key = 'settle:' || p_reservation_id`
   - If `v_unused > 0`: `entry_type = 'release'`, `delta_available = +v_unused`, `delta_reserved = -v_unused`, `idempotency_key = 'settle-release:' || p_reservation_id`
9. **Stale Reservation Expiry Safety (`expireStaleReservations`):**
   - A reservation linked to a `render_jobs` row (`credit_reservations.operation_type = 'render_job'`) MUST NOT be expired/released while that `render_jobs` row is still in a non-terminal active state (`queued` or executing) with a valid worker/outbox lease! Only expire/release reservations when `operation_id` either does not correspond to an active leased job or that job is marked `'failed'`/`'cancelled'` first.

---

### G. Short Worker Transaction Boundaries & Worker RPCs

Long-running I/O (object storage downloads, Python/FFmpeg rendering, QA checks, virus scans, artifact uploads) MUST NEVER execute inside an open PostgreSQL transaction.

**Required Worker RPCs (`SECURITY DEFINER`, `SET search_path = pg_catalog, public`, granted ONLY to `framora_worker`):**
1. **`claim_render_job_by_id(p_job_id TEXT, p_worker_id TEXT, p_lease_token TEXT, p_default_timeout INTEGER DEFAULT 300)`**
   - Locks target `render_jobs WHERE id = p_job_id FOR UPDATE SKIP LOCKED`.
   - Eligible only if:
     - `(status = 'queued' AND (claimed_at IS NULL OR claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))`, OR
     - `(status IN ('validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading') AND claimed_at IS NOT NULL AND claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW())`.
   - Never claims `dead_lettered_at IS NOT NULL` or terminal states (`storyboard_ready`, `completed`, `failed`, `cancelled`).
   - Returns 0 rows cleanly on duplicate delivery or active valid lease (idempotent no-op for BullMQ).
   - If timed-out in-progress and `retry_count >= max_retries`: dead-letters job, releases active credit reservation, appends event, returns 0 rows.
   - Otherwise updates `claimed_at = NOW()`, `claimed_by = p_worker_id`, `lease_token = p_lease_token`, `visibility_timeout_sec = COALESCE(p_default_timeout, 300)`, `attempts = attempts + 1`, and returns the claimed `render_jobs` row containing authoritative `user_id`.
2. **`renew_render_job_lease(p_job_id TEXT, p_worker_id TEXT, p_lease_token TEXT, p_extension_sec INTEGER DEFAULT 300)`**
   - Updates `claimed_at = NOW()`, `visibility_timeout_sec = p_extension_sec` ONLY IF `id = p_job_id AND claimed_by = p_worker_id AND lease_token = p_lease_token AND status NOT IN ('storyboard_ready','completed','failed','cancelled')`. Returns `BOOLEAN` (`false` if cancelled/reclaimed by another worker -> current worker aborts cleanly without overwriting DB!).

---

### H. Durable `upload_reservations` Schema & Orphan Multipart Cleanup

**Problem Identified:** `server/routes/storage.ts` currently holds resumable/multipart tickets in an in-memory `Map` (`activeTickets`) and stores only `(id, user_id, expected_size, expires_at, created_at)` in `upload_reservations`.

**Required Migration `018` Alterations to `public.upload_reservations`:**
- Add columns:
  - `project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE`
  - `conversation_id TEXT REFERENCES public.conversations(id) ON DELETE SET NULL`
  - `kind TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('voiceover','reference_video','reference_image','skill_package','other'))`
  - `filename TEXT NOT NULL DEFAULT ''`
  - `original_name TEXT NOT NULL DEFAULT ''`
  - `expected_mime TEXT NOT NULL DEFAULT 'application/octet-stream'`
  - `storage_key TEXT NOT NULL DEFAULT ''`
  - `upload_mode TEXT NOT NULL DEFAULT 'presigned_put' CHECK (upload_mode IN ('presigned_put', 'multipart', 'direct_session'))`
  - `s3_upload_id TEXT`
  - `status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'uploading', 'confirming', 'completed', 'aborted', 'expired'))`
  - `uploaded_bytes BIGINT NOT NULL DEFAULT 0 CHECK (uploaded_bytes >= 0)`
  - `parts_json JSONB NOT NULL DEFAULT '[]'::jsonb`
  - `checksum_sha256 TEXT`
  - `asset_id TEXT` (with composite FK `(asset_id, user_id) -> project_assets(id, user_id)`)
  - `scan_status TEXT NOT NULL DEFAULT 'pending_scan' CHECK (scan_status IN ('pending_scan', 'clean', 'infected', 'scan_failed'))`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **Quota Accounting Invariant:**
  - Quota check locks `users WHERE id = $userId FOR UPDATE`, sums `project_assets.size` PLUS `upload_reservations.expected_size WHERE user_id = $userId AND status IN ('initiated', 'uploading', 'confirming') AND expires_at > NOW() AND asset_id IS NULL`.
  - When `confirm-upload` finishes atomically, `upload_reservations.status` flips to `'completed'` AND `asset_id` is linked in the same DB transaction so storage size is NEVER double-counted!
- **Cleanup Rule:** Expired non-completed reservations (`expires_at <= NOW() AND status IN ('initiated','uploading','confirming')`) transition to `'expired'` and schedule/abort their `s3_upload_id` / orphan staging object.

---

### I. Migration `018` Safety, Concurrency Indexes & Canonical Fingerprinting Columns

1. **`render_jobs` additions needed in Migration `018`:**
   - `job_type TEXT NOT NULL DEFAULT 'render' CHECK (job_type IN ('storyboard', 'render'))`
   - `plan_id TEXT`
   - `plan_approval_id TEXT`
   - `storyboard_job_id TEXT`
   - `retried_from_job_id TEXT`
   - `request_fingerprint TEXT`
   - `lease_token TEXT`
   - `queued_payload_hash TEXT`
   - `qa_report JSONB NOT NULL DEFAULT '{}'::jsonb`
   - Partial unique index for **one active storyboard/render job per project**:
     ```sql
     CREATE UNIQUE INDEX IF NOT EXISTS idx_render_jobs_one_active_per_project
       ON public.render_jobs (user_id, project_id, job_type)
       WHERE status IN ('queued','validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading');
     ```
   - User-scoped unique idempotency index (`idx_jobs_idem` already enforces `(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL`).
   - Safe backfill: existing rows created before `018` receive `job_type = 'render'` unless a `'storyboard_ready'` terminal event/state indicates `'storyboard'`.
2. **Idempotency & Rollout Safety:**
   - Wrap all DDL in `BEGIN; ... COMMIT;`, use `IF NOT EXISTS` / guarded `DO $$`, zero column drops, zero destructive truncates.
   - Verify BOTH scenarios in CI before merge:
     1. Fresh empty DB applying `001` -> `018` in sequence.
     2. Upgraded DB seeded via `001` -> `017` with realistic historical rows (legacy `plan_revisions`, `render_jobs`, `credit_reservations`, `payment_webhook_events`, `upload_reservations`) applying `018` cleanly, verifying legacy revisions become `'legacy_ineligible'` and historical rows are preserved.
   - Test on both **PostgreSQL 16** and **PostgreSQL 17**.
   - Recovery model is forward-fix only (`019_*.sql`) once deployed; pre-deploy rollback reverses additive columns/tables safely without losing `001`–`017` data.

---

## Part 2 — Deliveries Checklist (Items 1–12)

1. **Migration `018` Contract Specification:** Defined above (Sections A–I).
2. **Typed SQL & Repository Signatures:** Implemented in `server/lib/r1-db-contract.ts`.
3. **Composite Ownership FKs:** Defined in Section B table above.
4. **`render_outbox` + Dead-Letter Spec:** Defined in Section E above.
5. **Complete 4-Role Privilege Matrix:** Defined in Section D table above.
6. **`payment_webhook_events` Security Spec:** Defined in Section C above.
7. **Partial Credit Settlement & Stale Expiry Spec:** Defined in Section F above.
8. **Durable `upload_reservations` Spec:** Defined in Section H above.
9. **Concurrency Locking & Partial Unique Indexes:** Defined in Section I (`FOR UPDATE` user/plan/credit locks + `pg_advisory_xact_lock` + `idx_jobs_idem` + `idx_render_jobs_one_active_per_project`).
10. **Migration Safety Plan (Clean + Upgrade on PG16 & PG17):** Defined in Section I.2.
11. **Required PostgreSQL Security/Constraint Test Cases (1–16):** Backend test harness (`tests/r1-db-contract-pg16.test.ts` + DB owner SQL test suite) must assert:
    - Cross-tenant composite FK rejections on `render_jobs`, `plan_revisions`, `plan_approvals`, `upload_reservations`
    - Revoked approval cannot be re-activated (`plan_approvals`)
    - Legacy `< v2` and `setup_draft` revisions cannot insert into `plan_approvals`
    - `framora_worker` cannot escalate to `admin`, read `auth_tokens`/`users`, mutate `credit_lots` directly, or call `verify_style`
    - `framora_api` cannot read/write arbitrary `payment_webhook_events` rows directly
    - Partial credit settlement leaves `available + reserved` conserved per lot & account
    - Dead-letter outbox reconciliation atomically releases credits and marks job `failed`
    - Active project partial unique index blocks concurrent duplicate active render jobs
12. **Backend Readiness Boundary:** `server/lib/r1-db-contract.ts` exposes `detectR1SchemaCapabilities(tx)` and `assertMigration018ReadyForCloudRender(tx)` so production cloud renders remain hard-blocked until Migration `018` is verified present alongside worker/storage/QA readiness.
