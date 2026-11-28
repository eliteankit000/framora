# FRAMORA — Backend Security Findings

**Audit Date:** 2026-11-27  
**Baseline:** `docs/SECURITY.md` Risk Register (`A-01`–`D-10`) + Fresh Source & Test Inspection

---

## 1. Status of Historical `SECURITY.md` Findings

| ID | Original Severity | Area | Current Codebase Status (2026-11-27) | Evidence |
|---|---|---|---|---|
| **A-01** | CRITICAL (hist.) | Demo auth helper | **CLOSED / VERIFIED** | `/api/auth/demo-admin-code` returns `404` (`server/index.ts:86`). |
| **A-02** | CRITICAL (hist.) | Boot / reseed | **CLOSED / VERIFIED** | `/api/dev/reseed` returns `404` (`server/index.ts:86`). |
| **A-03** | CRITICAL | Admin identity / recovery | **MITIGATED (ISOLATED); PROD KEY CUSTODY OPEN** | `admin-break-glass-recovery.ts` + `/admin-recovery/{start,complete}` verified in `security-auth-tokens.test.ts` (2/2). Prod `/run/secrets/mfa_keys.json` mount not provisioned. |
| **A-04** | HIGH | Email verification | **PARTIAL / BLOCKED** | Single-use hashed `auth_tokens` (`010`) implemented and tested, but `EMAIL_PROVIDER` is unset (`503` fail-closed) and unverified users are not gated from creating projects/scripts. |
| **A-05** | HIGH | MFA encryption & replay | **VERIFIED (ISOLATED)** | `MfaCryptoService` (AES-256-GCM), `MountedSecretKeyProvider`, `last_accepted_step` CAS, `2^20` nonce hard limit (`mfa_key_usage`) pass `mfa-crypto.test.ts` (11/11) and `mfa-auth-integration.test.ts` (2/2). |
| **A-06** | HIGH | Mass assignment / RBAC | **VERIFIED** | `.strict()` Zod schemas on profile/project/conversation mutations; `requireAuth` + `requireAdmin` enforced. |
| **B-01** | CRITICAL | Style publication bypass | **VERIFIED** | DB triggers (`002`) + Ed25519 attestation (`attestation.ts`) + `framora_runner` role separation prevent API from forging `VERIFIED` or `PUBLISHED` (`step4c` 56/56, `step4d` 40/40). |
| **B-02** | HIGH | Reference asset ownership | **VERIFIED** | `references.ts:101-107` validates every `sourceAssetIds` entry with `ownedOr404`; verified in `security-tenant-isolation.test.ts`. |
| **C-01** | HIGH | Media subprocess env | **VERIFIED** | `buildChildProcessEnv` strips secrets (`tests/run.ts:24-26`, `media-probe-worker.ts`). |
| **C-02** | HIGH | Error disclosure | **VERIFIED** | Global Express error handler (`server/index.ts:123-128`) redacts 500s with `requestId` + `scrubSecrets()`; `chat.ts:133` `details: err?.message` leak removed in Task 1.4; `log-scrubber.ts` tested (`step6` 7/7). |
| **C-03** | HIGH | CSRF protection | **VERIFIED** | `sameOriginGuard` (`server/lib/origin-guard.ts`) checks `sec-fetch-site` and `origin`; negative CSRF tests verified in `tests/security-csrf-request-id.test.ts` (note: `Referer` is not evaluated as fallback when `Origin` is omitted). |
| **D-01** | HIGH | Boot script port kill | **MITIGATED** | Updated per `DEVELOPMENT_PROGRESS.md` Batch B; Windows host audit did not execute `boot.sh`. |
| **D-02** | HIGH | Upload / archive handling | **VERIFIED (PARTIAL)** | ZIP traversal/symlink/bomb checks verified (`step3` 39/39); magic-byte sniffing verified (`step5`/`step6`); malware/AV scanning not implemented. |
| **D-03** | HIGH | Worker isolation | **OPEN / CRITICAL** | `server/index.ts:152` still runs `startWorker()` in the API process; Docker absent on host so container sandbox is unverified at runtime. |
| **D-04** | HIGH | Private storage | **VERIFIED (EMULATED)** | S3/MinIO `StorageProvider` + short-lived signed URLs verified against in-process S3 server (`step6-storage-provider` 35/36). Live R2/S3 bucket not provisioned. |
| **D-05** | MEDIUM/HIGH | Rate limits | **OPEN / HIGH** | `server/index.ts:60-72` uses an in-memory `Map` (not distributed, vulnerable to multi-instance bypass). |
| **D-06** | HIGH | Production readiness | **BLOCKED (INTENTIONAL)** | `server/index.ts:133` throws on `NODE_ENV=production`. |
| **D-07** | MEDIUM | HTTP security headers | **IMPLEMENTED** | `X-Content-Type-Options`, `X-Frame-Options`, `COOP`, `HSTS` (prod), `CSP` (prod) present in `server/index.ts:38-52`. |
| **D-08** | HIGH | AI gateway | **PARTIAL** | `scene-planner` has budget/RPM/schema guards (`step6` 163/163), but `server/lib/llm.ts` lacks central gateway, pricing, and circuit breakers. |
| **D-09** | HIGH | Payment / credit ledger | **MISSING / CRITICAL** | No payment processor, webhook inbox, or immutable credit ledger exists. |
| **D-10** | HIGH | Supply chain / CI | **UNVERIFIED** | `.github/workflows/ci.yml` exists; not executed/verified in this audit. |

---

## 2. Newly Identified Security Blockers

1. **CLOSED / VERIFIED — Render Approval Bypass (`server/routes/render.ts`, `012_production_plans_and_approvals.sql`)**: `autoApprove` bypass removed; `render.ts` now enforces `authorizeRenderFromApprovedPlan()` against immutable `plan_revisions` + `plan_approvals` SHA-256 `content_hash` (`mvp-launch-blockers.test.ts`).
2. **CLOSED / VERIFIED — In-Process Worker & Startup Coupling (`server/index.ts`, `server/worker.ts`)**: `startWorker()` decoupled into `server/worker.ts` in Task 1.1.
3. **PARTIAL / BOUNDARY VERIFIED — Unverified Email Accounts (`server/lib/auth.ts`)**: `requireVerifiedEmail` middleware enforced in `production` and when `ENFORCE_EMAIL_VERIFICATION=true` (`mvp-launch-blockers.test.ts`); live `EMAIL_PROVIDER` delivery remains `BLOCKED`.
4. **CLOSED / VERIFIED — Legacy Plaintext `users.mfa_secret` Column (`011_schema_cleanup.sql`)**: Dropped in Migration 011 behind fail-closed non-null guard in Task 1.2.
5. **PARTIAL / BOUNDARY VERIFIED — Rate Limiter (`server/lib/rate-limiter.ts`)**: Replaced raw `Map` with `RedisRateLimiter` + fail-closed production requirement (`REDIS_URL` mandatory, `503` on Redis outage); live multi-instance Redis verification remains `BLOCKED` (no Redis on host).
6. **CLOSED / VERIFIED (2026-11-27, `FRAMORA_DATABASE_RLS_ARCHITECTURE_FINAL_REPORT.md`)**: `AUD-01`–`AUD-09` remediated. `AUD-03` resolved via async `PoolClient` transaction pinning (`server/lib/pg-pool.ts`, `server/db.ts`) and `016_transaction_pinned_tenant_rls.sql` (`FORCE ROW LEVEL SECURITY` + `app_current_tenant_id()` / `app_role_context()` policies; verified in `tests/database-transaction-rls.test.ts` 4/4 on PG 16); `AUD-07` live Redis runtime remains pending host Redis.

---

## 3. Reconciled Security Status & `SEC-REN-02` Remediation Update — 2026-11-28

Per cross-verification of actual current source code and `FR-RENDERER-RECOVERY-001`:

- **Stale Historical Entries Reconciled (Do Not Trust Without Code Check):**
  - Historical Section 1 lines for `D-03` (`server/index.ts:152` `startWorker`) and `D-05` (`server/index.ts:60-72` raw `Map`) were superseded by Section 2 #2 and #5 (`server/worker.ts`, `server/lib/rate-limiter.ts`).
  - Section 2 #1 (`CLOSED / VERIFIED — Render Approval Bypass`) was **overturned by 2026-11-28 source inspection (`SEC-REN-03`)**: while `POST /api/projects/:projectId/video/render` enforces `authorizeRenderFromApprovedPlan()`, `POST /api/render-jobs/:jobId/approve` (`server/routes/render.ts:237`) still writes `auto_approve = 1`, `POST /video/storyboard` and `POST /render-jobs/:jobId/revise` enqueue `render_jobs` without `planRevisionId`/`approvedPlanHash`, and worker `runToCompletion()` does not re-verify `plan_approvals` or `assertStyleCanRender()`. Status reconciled to **`IN_PROGRESS` / `HIGH`**.
- **`SEC-REN-02` Remediated (`VERIFIED` in Unit/Mocked-Docker Regression Tests; Live Docker `BLOCKED`):**
  - Eliminated shell string interpolation (`execAsync`) across `server/lib/media-probe-worker.ts` (`executeProbe`) and `server/lib/sandbox/sandbox-runner.ts` (`checkDockerAvailable`, `cleanOrphanContainers`, `runInSandbox`), replacing all Docker CLI invocations with shell-free `spawn`/`execFile` argv arrays.
  - Fixed `Dockerfile.sandbox` `ENTRYPOINT` collision on container media probing via explicit `--entrypoint ffprobe` alongside `--network none`, `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=16m`, `--user 10001:10001`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--memory 256m`, `--memory-swap 256m`, and `--pids-limit 32`.
  - Removed silent unsandboxed host `probeMedia` fallback when `NODE_ENV === 'production'`, added `scan_status` quarantine defense-in-depth in `processNextMediaProbeJob()`, added strict `STORAGE_DIR` containment (`resolveContainedStoragePath()`) guarding both `processNextMediaProbeJob` and `cleanOrphanAssets`, and blocked Tier-B `scriptFile` `..` traversal in `buildHardenedDockerArgs()`.
  - Verified via `tests/security-media-probe-sandbox.test.ts` (7/7 pass); remaining renderer/worker findings **`SEC-REN-01` (Critical)**, **`SEC-REN-03`..`06` (High/Medium)** remain open (`CLOUD_RENDER_WORKER_CONFIGURED = false`, `isProd` startup block preserved).
