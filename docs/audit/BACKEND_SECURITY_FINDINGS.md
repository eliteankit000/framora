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
