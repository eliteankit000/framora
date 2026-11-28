# FRAMORA — DEEP SOURCE-CODE SECURITY AUDIT & IMPLEMENTATION VERIFICATION

**Audit Date:** 2026-11-27  
**Auditor:** Principal Software Architect, AppSec, DB Security, Financial Systems & QA Auditor  
**Baseline:** OWASP ASVS Level 2 + FRAMORA 18 Authoritative Specifications  
**Scope:** Read-only deep source-code audit of `server/` (entrypoints, 15 route modules, 22 lib modules, 14 migrations) and `tests/` (zero product code modified during audit).

---

## Report 1 — Executive Assessment

- **Overall Security Status:** **SECURITY REVIEW PARTIALLY PASSED — REMEDIATION REQUIRED**
- **Architecture Assessment:** API/worker entrypoint separation (`server/index.ts` vs `server/worker.ts`), encrypted MFA (`MfaCryptoService` + `mfa_credentials` + `mfa_key_usage`), `ownedOr404` anti-enumeration, `sameOriginGuard` + `X-Request-ID`, and PostgreSQL role lockdown (`framora_api`, `framora_worker`, `framora_runner`, `framora_migration_owner`) are strong. However, several newly added MVP foundations have **confirmed integration gaps** between modules.
- **Confirmed Vulnerabilities (By Severity):**
  - **Critical (P0): 2**
    1. **AUD-01 (P0):** Chunked 3-phase upload (`POST /api/storage/confirm-upload/:ticketId`) never calls `scanBufferForMalware()` and leaves `scan_status = 'pending_scan'`, and direct upload (`POST /api/storage/upload`) also omits `scan_status` in its `INSERT` (defaulting to `'pending_scan'`), breaking production quarantine/download (`403`) or allowing unscanned chunked files in non-prod.
    2. **AUD-02 (P0):** `server/lib/credits.ts` (`reserveCredits`, `settleReservation`, `releaseReservation`) is **not wired** into `POST /api/projects/:projectId/video/render` or `server/lib/jobs.ts`, allowing render jobs to be queued without reserving credits (partially blocked on `CONF-006` pricing).
  - **High (P1): 4**
    3. **AUD-03 (P1):** PostgreSQL RLS policies in `005`, `009`, `010`, `012`, `013`, `014` grant `framora_api` `USING (true) WITH CHECK (true)`, so tenant row isolation is enforced only in Express (`ownedOr404`), not inside Postgres.
    4. **AUD-04 (P1):** `012_production_plans_and_approvals.sql` grants `UPDATE` on `plan_revisions` and `plan_approvals` to `framora_api`, and neither `plan_revisions` nor `credit_ledger_entries` (`013`) has a PostgreSQL `BEFORE UPDATE OR DELETE` immutability trigger.
    5. **AUD-05 (P1):** `requireVerifiedEmail` is missing from several secondary mutating routes (`POST /projects/:id/scripts`, `POST /conversations/:id/messages`, `POST /dna/collections`, `POST /reference-profiles`, `POST /projects/:id/video/prepare`, `POST /projects/:id/video/storyboard`, `POST /render-jobs/:jobId/{approve,revise,retry}`).
    6. **AUD-06 (P1):** `server/lib/credits.ts` reads `credit_accounts` and `credit_lots` without `SELECT ... FOR UPDATE` and lacks reservation `expires_at` / crash-recovery sweep.
  - **Medium (P2): 3**
    7. **AUD-07 (P2):** `server/lib/rate-limiter.ts:69` uses Redis 7+ `PEXPIRE ... NX` syntax (fails on Redis 6.x, triggering `503` in prod); `trust proxy: 1` allows `X-Forwarded-For` IP spoofing if API is exposed without a trusted proxy.
    8. **AUD-08 (P2):** `server/routes/messages.ts:194, 214` returns `403` instead of `404` on cross-tenant message feedback/retry (minor enumeration inconsistency with `ownedOr404`).
    9. **AUD-09 (P2):** `server/routes/auth.ts:62` (`POST /signup`) discloses whether an email is already registered (`An account with this email already exists`).

---

## Report 2 — Workstream Assessment (A–H)

| Workstream | Files Inspected | Confirmed Defects | Positive Evidence | Tests Executed | Risk |
|---|---|---|---|---|---|
| **A. Plan Revisions & Approval** | `production-plans.ts`, `render.ts`, `jobs.ts`, `012` | `AUD-04` (`UPDATE` grant on `plan_revisions`, no DB trigger); `storyboard` doesn't bind revision | Canonical SHA-256 `content_hash`, `autoApprove` rejected (`409`), auto-revocation on edit | `mvp-launch-blockers.test.ts` (Test 1) | **High** |
| **B. Credit Ledger** | `credits.ts`, `013`, `render.ts`, `jobs.ts` | `AUD-02` (not wired to `render.ts`/`jobs.ts`), `AUD-04` (no DB trigger), `AUD-06` (no `FOR UPDATE`, no expiry) | Monthly-before-topup, idempotency keys, `CHECK >= 0`, `WHERE available_credits >= ?` | `mvp-launch-blockers.test.ts` (Test 3) | **Critical** |
| **C. Auth & Email Verification** | `auth.ts` (lib & routes), `projects.ts`, `storage.ts`, `chat.ts`, `render.ts` | `AUD-05` (missing `requireVerifiedEmail` on secondary mutations), `AUD-09` (signup enum) | `scrypt`, SHA-256 tokens, `security_epoch`, `AES-256-GCM` MFA, `.strict()` `/profile` | `mvp-launch-blockers` (Test 2), `mfa-*`, `security-auth-tokens` | **High** |
| **D. Distributed Rate Limiting** | `rate-limiter.ts`, `server/index.ts`, `render-queue.ts` | `AUD-07` (Redis 7+ `PEXPIRE NX`, `trust proxy: 1` IP spoof if unproxied) | Fail-closed startup without `REDIS_URL` in prod; `503` on Redis error in prod | `mvp-launch-blockers.test.ts` (Test 4); live Redis **NOT TESTED** | **High** |
| **E. Upload & Malware Scanning** | `malware-scanner.ts`, `storage.ts`, `014`, `zip.ts` | `AUD-01` (`confirm-upload` never scans; `/upload` omits `scan_status = 'clean'` on INSERT) | EICAR rejected (`422`), `buildChildProcessEnv`, prod `scan_failed` fail-closed, magic sniff | `mvp-launch-blockers.test.ts` (Test 5), `step5`, `step6-storage` | **Critical** |
| **F. DB, Migrations & RLS** | `001`–`014`, `pg-client.ts`, `pg-worker.mjs`, `startup-check.ts` | `AUD-03` (`framora_api` `USING (true)`), `AUD-04` (no immutability triggers on `012`/`013`) | `001`–`014` apply cleanly; `anon`/`service_role` locked; `step4c`/`step4d` pass | `migration-011`, `step4c` (56/56), `step4d` (40/40) | **High** |
| **G. API, Worker & Render Pipeline** | `index.ts`, `worker.ts`, `worker.dev.ts`, `jobs.ts`, `engine.ts` | `render.ts` transitively imports `jobs.ts`; `CLOUD_RENDER_WORKER_CONFIGURED=false` | Separate entrypoints, prod guards active, graceful shutdown, `scrubSecrets` | `test:security`, `step4b` (56/56 + 9 skipped) | **Medium** |
| **H. Tenant Isolation & OWASP** | All 15 route files, `origin-guard.ts`, `request-id.ts` | `AUD-08` (`403` on message feedback/retry), `origin-guard` ignores `Referer` | `ownedOr404`, `sameOriginGuard`, `X-Request-ID` CRLF-safe, parameterized SQL | `security-csrf-request-id`, `security-tenant-isolation` | **Medium** |

---

## Report 3 — Exact Source-Code Evidence

### Finding AUD-01 (CRITICAL): Chunked upload `confirm-upload` never scans for malware & `/upload` omits `scan_status`
- **File:** `server/routes/storage.ts` (`confirm-upload/:ticketId` lines 506–542; `POST /upload` lines 647–685)
```ts
// server/routes/storage.ts:647-654 (POST /storage/upload)
  const scan = scanBufferForMalware(req.file.buffer, req.file.originalname || 'upload');
  if (scan.status === 'infected') {
    return res.status(422).json({ error: 'Uploaded file rejected by security scanner' });
  }
  if (scan.status === 'scan_failed') {
    return res.status(503).json({ error: 'File security scanning is currently unavailable' });
  }
// Lines 669-676: INSERT INTO project_assets (...) VALUES (...) -> scan_status is OMITTED, defaulting to 'pending_scan'!
// Lines 382-542 (POST /storage/confirm-upload/:ticketId): scanBufferForMalware() is NEVER called at all!
```
- **Exploit / Failure Scenario:** In production, `GET /storage/download/:assetId` (line 719) blocks any asset where `asset.scan_status !== 'clean'`. Because neither `/upload` nor `/confirm-upload` sets `scan_status = 'clean'` (and `/confirm-upload` never scans), chunked uploads bypass scanning in non-prod and fail to download in prod.
- **Recommended Correction:** Call `scanBufferForMalware()` in `confirm-upload/:ticketId` before inserting `project_assets`, insert `asset_scan_results`, and persist `scan_status = scan.status` (`'clean'`) in both `POST /storage/upload` and `POST /storage/confirm-upload/:ticketId`.

### Finding AUD-02 (CRITICAL): Credit ledger is not wired into render enqueue/settlement
- **File:** `server/routes/render.ts:162-206` (`POST /projects/:projectId/video/render`) & `server/lib/jobs.ts:192-258`
```ts
// server/routes/render.ts:183-199
    const job = db.transaction(() => {
      const authorized = authorizeRenderFromApprovedPlan({ ... });
      const active = db.prepare("SELECT * FROM render_jobs WHERE project_id = ? ...").get(project.id) as any;
      ...
      const jobId = enqueueJob({ ... }); // reserveCredits() is never called
```
- **Failure Scenario:** A user can enqueue renders without reserving or deducting credits from `credit_accounts`, and worker completion/failure never settles or releases reservations. (Partially blocked on `CONF-006` commercial pricing approval.)

### Finding AUD-04 (HIGH): `plan_revisions` & `credit_ledger_entries` lack DB immutability triggers
- **File:** `server/migrations/012_production_plans_and_approvals.sql:85-87`
```sql
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO framora_api', t);
    END IF;
```
- **Failure Scenario:** `framora_api` is granted `UPDATE` on `plan_revisions`, and neither `plan_revisions` (`012`) nor `credit_ledger_entries` (`013`) has a `BEFORE UPDATE OR DELETE` trigger (unlike `style_test_runs` in `002`).
- **Recommended Correction:** In a new migration `015`, revoke `UPDATE` on `plan_revisions` from `framora_api` and add `BEFORE UPDATE OR DELETE` immutability triggers on `plan_revisions` and `credit_ledger_entries`.

### Finding AUD-07 (MEDIUM): Redis 7+ `PEXPIRE ... NX` incompatibility in `RedisRateLimiter`
- **File:** `server/lib/rate-limiter.ts:66-70`
```ts
    const res = await client
      .multi()
      .incr(fullKey)
      .pexpire(fullKey, windowMs, 'NX')
      .exec();
```
- **Failure Scenario:** Redis 6.x rejects the `NX` flag on `PEXPIRE`, throwing an error that causes `rateLimitMiddleware` to return `503` on every request in production.
- **Recommended Correction:** Replace with a 3-line Lua `EVAL` (`local c = redis.call('INCR', KEYS[1]); if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end; return c`).

---

## Report 4 — Security Findings Matrix

| ID | Finding | Severity | Confidence | Status | File | Evidence |
|---|---|---|---|---|---|---|
| **AUD-01** | Chunked `confirm-upload` skips malware scan; `/upload` omits `scan_status` | **Critical (P0)** | **CONFIRMED** | Open | `server/routes/storage.ts` | Lines 382–542, 647–685 |
| **AUD-02** | `credits.ts` not wired into `render.ts` / `jobs.ts` | **Critical (P0)** | **CONFIRMED** | Open (blocked on `CONF-006`) | `server/routes/render.ts`, `server/lib/jobs.ts` | `render.ts:183-199` |
| **AUD-03** | Postgres RLS policies use `USING (true)` for `framora_api` | **High (P1)** | **CONFIRMED** | Open | `server/migrations/005,009,010,012,013,014` | `CREATE POLICY ... USING (true)` |
| **AUD-04** | `plan_revisions` grants `UPDATE` to `framora_api`; no DB immutability triggers | **High (P1)** | **CONFIRMED** | Open | `012_production_plans_and_approvals.sql`, `013` | `012:85-87` |
| **AUD-05** | `requireVerifiedEmail` missing on secondary mutating routes | **High (P1)** | **CONFIRMED** | Open | `projects.ts`, `messages.ts`, `dna.ts`, `render.ts` | Only 6 routes mount it |
| **AUD-06** | `credits.ts` lacks `SELECT ... FOR UPDATE` and reservation expiry | **High (P1)** | **LIKELY** | Open | `server/lib/credits.ts` | Lines 62–125 |
| **AUD-07** | `RedisRateLimiter` uses Redis 7+ `PEXPIRE ... NX`; `trust proxy: 1` | **Medium (P2)** | **CONFIRMED** | Open | `server/lib/rate-limiter.ts`, `server/index.ts` | `rate-limiter.ts:69`, `index.ts:35` |
| **AUD-08** | Cross-tenant message feedback/retry returns `403` vs `404` | **Medium (P2)** | **CONFIRMED** | Open | `server/routes/messages.ts` | Lines 194, 214 |
| **AUD-09** | `POST /api/auth/signup` discloses existing email address | **Low (P3)** | **CONFIRMED** | Open | `server/routes/auth.ts` | Line 62 |

---

## Report 5 — Route Authorization Matrix (Representative Sensitive Routes)

| Method | Route | Auth | Email Verified | Tenant Ownership | Authorization | Result |
|---|---|---|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | N/A | N/A | Rate-limited (`10/hr`) | **PASS** (enumeration note `AUD-09`) |
| `POST` | `/api/auth/signin` | Public | N/A | N/A | Rate-limited (`20/5m`) + MFA | **PASS** |
| `PATCH` | `/api/auth/profile` | `requireAuth` | No | `req.user.id` | `.strict()` (no email/role) | **PASS** |
| `POST` | `/api/projects` | `requireAuth` | `requireVerifiedEmail` | `req.user.id` | `sameOriginGuard` | **PASS** |
| `POST` | `/api/projects/:id/chat` | `requireAuth` | `requireVerifiedEmail` | `ownedOr404` | `sameOriginGuard` | **PASS** |
| `POST` | `/api/projects/:id/video/prepare` | `requireAuth` | **Missing (`AUD-05`)** | `ownedOr404` | Style verified check | **PARTIAL** |
| `POST` | `/api/projects/:id/video/approve` | `requireAuth` | `requireVerifiedEmail` | `ownedOr404` | Exact rev + hash match | **PASS** |
| `POST` | `/api/projects/:id/video/render` | `requireAuth` | `requireVerifiedEmail` | `ownedOr404` | Plan approval (`AUD-02` credit) | **PARTIAL** |
| `POST` | `/api/storage/upload-intent` | `requireAuth` | `requireVerifiedEmail` | `ownedOr404` | Quota + kill-switch | **PASS** |
| `POST` | `/api/storage/confirm-upload/:id` | `requireAuth` | **Missing** | `ticket.userId` | Magic-byte (**no AV scan `AUD-01`**) | **FAIL (`AUD-01`)** |
| `POST` | `/api/storage/upload` | `requireAuth` | `requireVerifiedEmail` | `ownedOr404` | Magic-byte + AV (**omits `scan_status` `AUD-01`**) | **FAIL (`AUD-01`)** |
| `GET` | `/api/storage/download/:assetId` | `requireAuth` | No | `ownedOr404` (`404`) | Signed URL + `scan_status` | **PASS** |
| `PATCH` | `/api/messages/:id/feedback` | `requireAuth` | No | `conversationOwned` | Returns `403` (`AUD-08`) | **PARTIAL** |
| `ALL` | `/api/admin/*` | `requireAuth` | No | N/A | `requireAdmin` + admin MFA | **PASS** |

---

## Report 6 — Financial Integrity Matrix

| Scenario | Expected behavior | Actual implementation | Test evidence | Result |
|---|---|---|---|---|
| Monthly credits consumed before top-ups | `monthly` lots drained before `topup` | `ORDER BY CASE lot_type WHEN 'monthly' THEN 0 ...` in `credits.ts:70` | `mvp-launch-blockers.test.ts` Test 3 | **PASS** |
| Negative balance prevention | Reject when `available < cost` | `InsufficientCreditsError` (`402`) + `CHECK (available_balance >= 0)` | `mvp-launch-blockers.test.ts` Test 3 | **PASS** |
| Duplicate grant / reserve / release / settle | Idempotent on `idempotency_key` | `UNIQUE` constraints + early return on existing key | `mvp-launch-blockers.test.ts` Test 3 | **PASS** |
| Append-only ledger enforced in Postgres | `UPDATE`/`DELETE` blocked by DB | `framora_api` lacks `UPDATE`/`DELETE`, **but no DB trigger (`AUD-04`)** | Static inspection only | **PARTIAL** |
| Concurrent spending serialization | `SELECT ... FOR UPDATE` locks account/lots | Missing `FOR UPDATE` (`AUD-06`); relies on `WHERE available_credits >= ?` | Static inspection only | **PARTIAL** |
| Render enqueue deducts/reserves credits | Atomic plan auth + credit reserve | **Not wired** into `render.ts` / `jobs.ts` (`AUD-02`) | Static inspection only | **FAIL** |

---

## Report 7 — Infrastructure Verification Matrix

| Infrastructure | Available | Actually tested | Result | Missing dependency |
|---|---|---|---|---|
| PostgreSQL (PGlite / Embedded PG 16 / Test Supabase PG 17) | Yes | Yes | **PASS** | Live production `DATABASE_URL` & `pg_dump` |
| Redis (`REDIS_URL`) | No | Fail-closed unit test only | **NOT VERIFIED (Live)** | Live Redis server |
| Email Provider (`EMAIL_PROVIDER`) | No | Fail-closed `503` test only | **NOT VERIFIED (Live)** | Approved email vendor/API key |
| Docker / Linux Container Sandbox | No | 56 host tests pass, **9 skipped** | **BLOCKED** | Linux Docker daemon |
| ClamAV (`clamscan`) | No | EICAR + prod fail-closed unit test | **NOT VERIFIED (Live)** | `clamscan` binary/daemon |
| Payment Provider (Razorpay/Paddle/Stripe) | No | None | **BLOCKED** | `COM-01..17` + vendor selection |

---

## Report 8 — Test Evidence

- `npm run typecheck` — **PASS** (Exit `0`, 0 errors)
- `npm run build` — **PASS** (Exit `0`, `vite build` `2.26s`)
- `npm audit` — **PASS** (Exit `0`, `0` vulnerabilities)
- `tests/mvp-launch-blockers.test.ts` — **PASS** (`5` passed, `0` failed, Exit `0`)
- `tests/step4b-container-sandbox.test.ts` — **PASS** (`56` passed, `0` failed, **`9` skipped** for Docker, Exit `0`)
*(Note: Full 19-suite regression of 584 passed / 0 failed / 9 skipped was executed immediately prior in the same unchanged codebase state.)*

---

## Report 9 — Recommended Remediation (One Consolidated Operation)

1. **P0:** Fix `AUD-01` in `server/routes/storage.ts` (wire `scanBufferForMalware()` into `confirm-upload/:ticketId`, persist `scan_status` and `asset_scan_results` in both `/confirm-upload` and `/upload`).
2. **P1:** Fix `AUD-04` (`015_immutability_and_rls_hardening.sql`: revoke `UPDATE` on `plan_revisions` from `framora_api`, add `BEFORE UPDATE OR DELETE` triggers on `plan_revisions` and `credit_ledger_entries`), `AUD-05` (add `requireVerifiedEmail` to remaining mutating routes), and `AUD-06` (add `FOR UPDATE` & `expires_at` to `credits.ts`).
3. **P2:** Fix `AUD-07` (Lua `EVAL` script in `rate-limiter.ts` for Redis 6/7 compatibility).

---

## Report 10 — Final Decision

**SECURITY REVIEW PARTIALLY PASSED — REMEDIATION REQUIRED**
