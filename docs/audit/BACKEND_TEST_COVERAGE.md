# FRAMORA — Backend Test Coverage & Execution Evidence

**Audit Date:** 2026-11-27  
**Environment:** Windows host, Node.js `v24.22.1`, Python `3.11`, `ffmpeg` + `ffprobe` present, `docker` **not found**, `psql` **not found**.  
**Rule:** Only tests actually executed in this audit are reported below.

---

## 1. Exact Commands Executed & Observed Results

| # | Command | Scope | Result | Exit Code | Notes |
|---|---|---|---|---:|---|
| 1 | `npm run typecheck` | Frontend + Server TS (`tsconfig.json`, `tsconfig.server.json`) | **PASS** | `0` | Zero type errors |
| 2 | `npm run test:security` (`node --import tsx tests/security-slice.mjs`) | Isolated server security slice | **PASS (1/1)** | `0` | Clean startup without worker AI dependency; bridge tests pass |
| 3 | `NODE_ENV=test VISTOON_TEST_ISOLATED=1 npx tsx tests/mfa-crypto.test.ts` | MFA AES-256-GCM, key versions, nonce quota | **PASS (11/11)** | `0` | Uses disposable Postgres + test key provider |
| 4 | `npx tsx tests/mfa-auth-integration.test.ts` | MFA enroll, replay, recovery codes, epoch revocation | **PASS (2/2)** | `0` | Uses PGlite (`pg-worker`) |
| 5 | `npx tsx tests/security-auth-tokens.test.ts` | Email verify, password reset, break-glass admin recovery | **PASS (2/2)** | `0` | Uses PGlite (`pg-worker`) |
| 6 | `npx tsx tests/security-tenant-isolation.test.ts` | Cross-tenant A vs B, upload MIME, B-01/B-02 | **PASS (1/1)** | `0` | With `PLANNER_ALLOW_DETERMINISTIC=true` |
| 7 | `NODE_ENV=test VISTOON_TEST_ISOLATED=1 npx tsx tests/pg-client-worker.test.ts` | `PostgresClientBridge` worker lifecycle & timeouts | **PASS (3/3)** | `0` | Uses PGlite (`pg-worker`) |
| 8 | `NODE_ENV=test VISTOON_TEST_ISOLATED=1 npx tsx tests/step6-storage-provider.test.ts` | `StorageProvider`, MinIO S3 emulation, upload/probe, orphan cleanup | **PASS (37/37)** | `0` | Reconciled non-owner download assertion to 404 (`ownedOr404`), added 404 nonexistent asset check |
| 9 | `NODE_ENV=test VISTOON_TEST_ISOLATED=1 PLANNER_ALLOW_DETERMINISTIC=true npx tsx tests/step2-workspace.test.ts` | Projects, conversations, messages, search, soft delete | **PASS (38/38)** | `0` | Reconciled cross-tenant download assertion to 404 (`ownedOr404`) |
| 10 | `... npx tsx tests/step3-admin-skills.test.ts` | Admin ZIP inspection, traversal/symlink/bomb, style discovery | **PASS (39/39)** | `0` | Uses PGlite |
| 11 | `... npx tsx tests/step4-admin-style-review.test.ts` | Style review, 9:16 sample probe, dev stub, publish checklist | **PASS (55/55)** | `0` | Uses PGlite |
| 12 | `... npx tsx tests/step4b-container-sandbox.test.ts` | Style adapters, Ed25519 attestation, sandbox runner | **PASS (56/56, 9 skipped)** | `0` | 9 container tests skipped (`docker` not installed) |
| 13 | `... npx tsx tests/step4c-postgres-migration.test.ts` | PG 16 roles, triggers, `verify_style()`, `claim_render_job()` | **PASS (56/56)** | `0` | Uses `embedded-postgres` (PG 16) |
| 14 | `... npx tsx tests/step4d-supabase-hardening.test.ts` | Forced RLS, `anon`/`service_role` lockdown | **PASS (40/40)** | `0` | Uses `embedded-postgres` |
| 15 | `... npx tsx tests/step5-composer-styles-attachments.test.ts` | Public styles, signed samples, chunked upload, probe queue | **PASS (69/69)** | `0` | Reconciled cross-user download assertion to 404 (`ownedOr404`) |
| 16 | `... npx tsx tests/step6-script-analysis-planning.test.ts` | Script analysis, scene planning, word counts, log scrubber | **PASS (163/163)** | `0` | Uses `DeterministicAiProvider` + mocked fetch |

**Total:** 572 passed, 0 failed, 9 skipped across 16 test commands.

**Not Executed in This Audit:**
- `tests/run.ts`, `tests/security-batch-a.ts`, `tests/isolated_regression.py`, `tests/contain_admin_test.py` (legacy integration/containment scripts requiring a pre-started server or Python fixture).
- `tests/popover-opacity.test.ts`, `tests/step5-composer-ui-components.test.ts` (frontend UI tests; out of scope for backend audit).

---

## 2. Critical Coverage Gaps

1. **Broken Test Suite Entrypoints**: `npm run test:security` fails out-of-the-box due to `startWorker()` AI planner fail-closed crash; 3 step suites fail on `403` vs `404` status code expectation for `GET /api/storage/download/:assetId`.
2. **Container Sandbox Execution**: 9 container tests in `step4b` skipped because Docker is unavailable on Windows.
3. **CSRF Negative Tests**: No automated test exercises `sameOriginGuard` with forged `Origin` / `Sec-Fetch-Site` headers.
4. **Render Approval & Queue**: No tests for immutable `plan_approvals` hash binding, `BullMqRenderQueue` against live Redis, or `engine.ts` end-to-end PG render execution.
5. **Billing & Credits**: Zero tests (`FIN-001`–`FIN-018` all `NOT_STARTED`).
