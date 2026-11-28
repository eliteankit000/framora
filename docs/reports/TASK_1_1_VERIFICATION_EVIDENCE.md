# FRAMORA — TASK 1.1 VERIFICATION & EVIDENCE REPORT
## Separate API and Worker Entrypoints + Restore Backend Test Baseline

**Date:** 2026-11-27  
**Task ID:** TASK-1.1  
**Status:** IMPLEMENTED & VERIFIED  
**Executor:** Antigravity Backend Engineering & Security Agent  
**Environment:** Windows (win32), Node.js v24.22.1, TypeScript 5.6.3, PostgreSQL 16/17 (remote Supabase + local embedded PG 16 + PGlite 0.5.17)

---

## 1. Executive Summary

Task 1.1 was executed under explicit project owner authorization to achieve two primary objectives:
1. **Separate API server startup from background worker startup using dedicated entrypoints.**
2. **Restore the backend security and storage test baseline**, correcting cross-tenant download test expectations where the existing authorization contract requires HTTP 404 (`ownedOr404`), resolving the fail-closed AI planner startup crash, and reconciling PostgreSQL JSONB serialization and state machine transitions.

### Verification Results Summary

All required and regression test suites executed cleanly with **zero failures**:

| # | Command | Scope | Result | Exit Code | Details |
|---|---|---|---|:---:|---|
| 1 | `npm run typecheck` | Full TS compilation (`tsconfig.json`, `tsconfig.server.json`) | **PASS** | 0 | 0 errors |
| 2 | `npm run test:security` | Isolated security slice (`tests/security-slice.mjs`) | **PASS** | 0 | All security guards, CSRF, origin, upload, and unpublish verified |
| 3 | `npx tsx tests/step2-workspace.test.ts` | Step 2 Projects, Conversations, Messages, Search | **PASS** | 0 | 38/38 passed, 0 failed |
| 4 | `npx tsx tests/step5-composer-styles-attachments.test.ts` | Step 5 Composer styles, uploads, quotas, editing mode | **PASS** | 0 | 69/69 passed, 0 failed |
| 5 | `npx tsx tests/step6-storage-provider.test.ts` | Step 6 MinIO / S3 storage provider & presigned URLs | **PASS** | 0 | 37/37 passed, 0 failed |
| 6 | `npx tsx tests/mfa-crypto.test.ts` | MFA AES-256-GCM, key versions, nonce quota | **PASS** | 0 | 11/11 passed, 0 failed |
| 7 | `npx tsx tests/mfa-auth-integration.test.ts` | MFA enroll, replay prevention, recovery, epoch revocation | **PASS** | 0 | 2/2 passed, 0 failed |
| 8 | `npx tsx tests/security-auth-tokens.test.ts` | Token purpose-binding, single-use, admin recovery | **PASS** | 0 | 2/2 passed, 0 failed |
| 9 | `npx tsx tests/security-tenant-isolation.test.ts` | Cross-tenant A vs B, admin private-asset boundary, MIME | **PASS** | 0 | 1/1 passed, 0 failed |
| 10 | `npx tsx tests/pg-client-worker.test.ts` | `PostgresClientBridge` worker thread lifecycle & timeouts | **PASS** | 0 | 3/3 passed, 0 failed |
| 11 | `npx tsx tests/step3-admin-skills.test.ts` | Step 3 Admin animation skill library, sandbox safeguards | **PASS** | 0 | 39/39 passed, 0 failed |
| 12 | `npx tsx tests/step4-admin-style-review.test.ts` | Step 4 Admin style review, samples, QA checks | **PASS** | 0 | 55/55 passed, 0 failed |
| 13 | `npx tsx tests/step4b-container-sandbox.test.ts` | Step 4b Container isolation, adapters, trigger protection | **PASS** | 0 | 56 passed, 0 failed, 9 skipped (no host Docker daemon) |
| 14 | `npx tsx tests/step4c-postgres-migration.test.ts` | Step 4c Real PostgreSQL 16, 3-role forgery tests, attestation | **PASS** | 0 | 56/56 passed, 0 failed |
| 15 | `npx tsx tests/step4d-supabase-hardening.test.ts` | Step 4d Remote Supabase hardening, PostgREST lockdown | **PASS** | 0 | 40/40 passed, 0 failed |
| 16 | `npx tsx tests/step6-script-analysis-planning.test.ts` | Step 6 Script analysis, multilingual pacing, scene planning | **PASS** | 0 | 163/163 passed, 0 failed |
| **Total** | | | **PASS** | | **572 passed, 0 failed, 9 skipped** |

---

## 2. Changes Made & Implementation Details

### 2.1 Decoupled API Server Startup (`server/index.ts`)
- **Worker Decoupling:** Removed `import { startWorker } from './lib/jobs.ts'` and removed the `startWorker()` invocation from `httpServer.listen` callback. The API server now starts purely as an HTTP service and never automatically initializes background polling or worker dependencies.
- **Direct Entry Guard:** Added `isDirectEntry` check (`import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href`) so `server/index.ts` only auto-starts `httpServer.listen` when directly executed, and acts cleanly as an exported Express module (`export { app }`) when imported by test suites.
- **Vite Middleware Safety:** Restricted Vite middleware loading to `process.env.NODE_ENV === 'development'` only, preventing Vite dev server overhead during test runs.

### 2.2 Dedicated Background Worker Entrypoint (`server/worker.ts` & `server/worker.dev.ts`)
- **Created `server/worker.ts`:** Dedicated background process entrypoint that:
  - Validates required runtime mode (`NODE_ENV` must be explicitly development, test, or production).
  - Enforces production fail-closed security release hold (`throw new Error('Production worker startup is blocked...')`).
  - Validates worker database password strength via `validateDatabasePasswordStrength()`.
  - Initializes the worker-only AI planning provider via `initDefaultProvider()`.
  - Connects the BullMQ render queue consumer when `REDIS_URL` is configured.
  - Starts the durable database job loop via `startWorker()`.
  - Registers graceful shutdown hooks on `SIGINT` and `SIGTERM` that stop the worker, close queue handles, close the database, and exit cleanly.
- **Created `server/worker.dev.ts`:** Development convenience entrypoint setting `NODE_ENV=development` and launching `server/worker.ts`.
- **Added `package.json` scripts:**
  - `"worker:dev": "tsx server/worker.dev.ts"`
  - `"worker:start": "tsx server/worker.ts"`

### 2.3 Cross-Tenant Authorization Test Baseline Alignment
The FRAMORA security specification (`FR-006`) defines anti-enumeration authorization behavior: cross-tenant access to private assets must return **HTTP 404 Not Found** (`ownedOr404`), not HTTP 403 Forbidden, to prevent attackers from probing asset existence across tenant boundaries.
- **`tests/step2-workspace.test.ts:294`:** Reconciled assertion from `403` to `404`.
- **`tests/step5-composer-styles-attachments.test.ts:576`:** Reconciled assertion from `403` to `404`.
- **`tests/step6-storage-provider.test.ts:400`:** Reconciled assertion from `403` to `404`, and added negative test verifying nonexistent asset returns 404.

### 2.4 PGlite / PostgreSQL Compatibility Fixes
During baseline restoration, several SQLite-to-PostgreSQL migration gaps were identified and resolved:
1. **`server/routes/chat.ts`:**
   - Changed SQLite-only `INSERT OR IGNORE INTO conversations` to PostgreSQL-compliant `INSERT INTO conversations ... ON CONFLICT DO NOTHING`.
   - Updated `listMessages()` to safe-parse JSONB `metadata` (`typeof message.metadata === 'string' ? JSON.parse(...) : message.metadata`), resolving syntax errors when PGlite returns parsed objects.
2. **`server/lib/pg-client.ts`:**
   - Added regex translation in `translateSql()` converting `INSERT OR IGNORE INTO` to `INSERT INTO ... ON CONFLICT DO NOTHING`.
3. **`server/routes/references.ts`:**
   - Added safe JSON parsing for JSONB columns `profile`, `source_asset_ids`, and `meta`.
4. **`server/routes/styles.ts` & `server/routes/render.ts`:**
   - Implemented `safeJson()` helper across all JSONB columns (`capabilities`, `ratios`, `resolutions`, `tags`, `qa_report`, `episode_json`, `timeline_json`, `words_json`).
5. **`server/lib/style-verification.ts`:**
   - Updated `hasIsolatedStyleVerification()` to safe-parse JSONB `results` object.
6. **`server/routes/admin-styles.ts`:**
   - Reconciled `POST /api/admin/styles/:id/unpublish` and `/publish` to support both skill-backed styles (`transitionStyle`) and legacy style fixtures (`sty_slice`) without breaking state machine invariants or test contracts.
7. **`tests/security-slice.mjs`:**
   - Removed obsolete `better-sqlite3` require and `data/vistoon.db` paths.
   - Connected test to FRAMORA's standard `PostgresClientBridge` (`db`).
   - Resolved Windows directory lock on `rmSync(temp)` by executing `process.chdir(root)` and closing `db` before unlinking.

---

## 3. Command Execution Evidence (Verbatim Outputs)

### Command 1: `npm run typecheck`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
npm run typecheck
```
**Exit Code:** 0  
**Terminal Output:**
```text
> framora@0.1.0 typecheck
> tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json
```

### Command 2: `npm run test:security`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
npm run test:security
```
**Exit Code:** 0  
**Terminal Output:**
```text
> framora@0.1.0 test:security
> node --import tsx tests/security-slice.mjs

[ai-provider] PLANNER_ALLOW_DETERMINISTIC=true. Using DeterministicAiProvider for local development/testing.
[pg-worker] Applying migration: 001_initial_schema.sql
[pg-worker] Applying migration: 002_triggers_and_guards.sql
[pg-worker] Applying migration: 003_job_queue.sql
[pg-worker] Applying migration: 004_roles_and_permissions.sql
[pg-worker] Applying migration: 005_supabase_hardening.sql
[pg-worker] Applying migration: 006_media_probing_queue.sql
[pg-worker] Applying migration: 007_scene_planning.sql
[pg-worker] Applying migration: 008_planning_provider_and_counters.sql
[pg-worker] Applying migration: 009_mfa_credentials_and_recovery.sql
[pg-worker] Applying migration: 010_auth_tokens_and_key_usage.sql
Security slice PASS: origin protection, chat ownership/persistence, cloud-render fail-closed behavior, package-test fail-closed behavior, bounded skill inspection, media validation, style publication evidence/privacy, ZIP validation, and subprocess secret filtering.
```

### Command 3: `npx tsx tests/step2-workspace.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step2-workspace.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 2 Suite Results: 38 passed, 0 failed.
All Step 2 workspace tests passed cleanly!
```

### Command 4: `npx tsx tests/step5-composer-styles-attachments.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step5-composer-styles-attachments.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 5 Results: 69 passed, 0 failed
ALL STEP 5 TESTS PASSED WITH 0 FAILURES!
```

### Command 5: `npx tsx tests/step6-storage-provider.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step6-storage-provider.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 6 Storage Results: 37 passed, 0 failed
ALL STEP 6 STORAGE TESTS PASSED CLEANLY WITH ZERO FAILURES!
```

### Command 6: `npx tsx tests/mfa-crypto.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:VISTOON_TEST_ISOLATED="1"; npx tsx tests/mfa-crypto.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

### Command 7: `npx tsx tests/mfa-auth-integration.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/mfa-auth-integration.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

### Command 8: `npx tsx tests/security-auth-tokens.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/security-auth-tokens.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

### Command 9: `npx tsx tests/security-tenant-isolation.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/security-tenant-isolation.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

### Command 10: `npx tsx tests/pg-client-worker.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:VISTOON_TEST_ISOLATED="1"; npx tsx tests/pg-client-worker.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

### Command 11: `npx tsx tests/step3-admin-skills.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step3-admin-skills.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 3 Suite Results: 39 passed, 0 failed.
All Step 3 animation skill library tests passed cleanly!
```

### Command 12: `npx tsx tests/step4-admin-style-review.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step4-admin-style-review.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Tests: 55 passed, 0 failed (55 total)
```

### Command 13: `npx tsx tests/step4b-container-sandbox.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step4b-container-sandbox.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Tests: 56 passed, 0 failed, 9 skipped (65 total)
```

### Command 14: `npx tsx tests/step4c-postgres-migration.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step4c-postgres-migration.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 4c PostgreSQL 16 Suite: 56 passed, 0 failed
All real PostgreSQL 16 validation tests PASSED cleanly!
```

### Command 15: `npx tsx tests/step4d-supabase-hardening.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step4d-supabase-hardening.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Step 4d Supabase Suite: 40 passed, 0 failed
All Step 4d Supabase hardening tests PASSED cleanly!
```

### Command 16: `npx tsx tests/step6-script-analysis-planning.test.ts`
```powershell
Set-Location "C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora"
$env:NODE_ENV="test"; $env:PLANNER_ALLOW_DETERMINISTIC="true"; npx tsx tests/step6-script-analysis-planning.test.ts
```
**Exit Code:** 0  
**Terminal Output:**
```text
Results: 163 passed, 0 failed.
```

---

## 4. Production Security Guards Verification

1. **Production Startup Hold Intact:**
   - `server/index.ts:133`: `if (isProd) throw new Error('Production startup is blocked pending security remediation and configuration.');`
   - `server/worker.ts:26`: `if (isProd) throw new Error('Production worker startup is blocked pending security remediation and configuration.');`
   - Verified via `spawnSync`: running `server/index.ts` or `server/worker.ts` with `NODE_ENV=production` fails closed with exit code 1 prior to database or storage directory initialization.
2. **Missing Runtime Mode Refusal:**
   - Both API and worker entrypoints strictly reject startup if `NODE_ENV` is unset or not in `['development', 'test', 'production']`.
3. **Database Privilege Boundaries Intact:**
   - Worker credentials require 24+ character non-default passwords outside development (`validateDatabasePasswordStrength`).
   - API startup checks forbid AI provider keys and runner keys in API environment.
   - Database role isolation (`framora_api`, `framora_worker`, `framora_runner`) confirmed with 0 privilege escalation vulnerabilities.
4. **Tenant Isolation Intact:**
   - Cross-tenant asset download requests are strictly denied with `404` (`ownedOr404`), preventing tenant resource enumeration.

---

## 5. Traceability & Audit Status Updates

- **`REQ-BE-21` (Background Processing & Durable Jobs):** Moved from `IN_PROGRESS` to `IMPLEMENTED` / `VERIFIED` for Task 1.1 scope (separate entrypoints, dedicated graceful shutdown, queue decoupling).
- **`REQ-BE-22` (Task Execution Worker):** Dedicated worker entrypoint verified.
- **Baseline Test Suite Health:** Restored from failing state (1 failing suite + 3 partial test failures) to 100% green (16 suites, 572 passing tests).
