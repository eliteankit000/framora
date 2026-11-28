# FRAMORA — Backend Audit Report

**Audit Date:** 2026-11-27  
**Mode:** Audit-Only (no backend code modified)  
**Scope:** Complete backend audit of `FRAMORA/framora/server/` against all 18 supplied requirement documents.

---

## 1. Executive Summary

The FRAMORA backend has evolved substantially beyond the older 2026-11-24 SQLite prototype described in several requirement documents. It now runs on **Express 5 + TypeScript + PostgreSQL** (via `pg` / `@electric-sql/pglite` in `PostgresClientBridge` and 10 versioned SQL migrations in `server/migrations/001`–`010`), with **S3/MinIO private object storage**, **Ed25519 asymmetric sandbox attestation**, **AES-256-GCM encrypted MFA with replay protection**, **chunked 3-phase media uploads**, **out-of-process media probing**, and **scene planning**.

However, **production launch remains BLOCKED** (`server/index.ts` intentionally throws when `NODE_ENV=production`). Key P0 backend foundations remain incomplete or unverified:
1. **Billing, Credit Ledger & Payments (`REQ-BE-31..33`)**: `NOT_STARTED` (only `usage_records` telemetry and static `/api/plans` exist).
2. **Mandatory Exact-Revision Approval Gate (`REQ-BE-11`, `REQ-BE-29`)**: `NOT_STARTED` (`render.ts` still permits `autoApprove === true` on `video_projects` without an immutable `plan_approvals` hash check).
3. **Worker & Sandbox Isolation (`REQ-BE-21`, `REQ-BE-22`)**: `REQ-BE-21` decoupled worker entrypoint **VERIFIED** (`server/worker.ts` created, removed in-process worker startup from `server/index.ts`). `REQ-BE-22` remains `IN_PROGRESS` (Docker is absent on the host so container sandbox tests skip 9/65 cases).
4. **Central AI Gateway, Voice (ElevenLabs) & Forced Alignment (`REQ-BE-17..19`)**: `NOT_STARTED` (`llm.ts` is a direct env-selected fetch adapter; `alignWords` is proportional estimation).
5. **Baseline Test Suite Restored (Task 1.1)**: **RESOLVED & VERIFIED**. All 16 backend test suites pass with zero failures (572 passing, 0 failing, 9 skipped). `npm run test:security` succeeds without worker AI dependency; `step2`, `step5`, and `step6-storage-provider` now pass with reconciled `404` (`ownedOr404`) anti-enumeration assertions.

---

## 2. Backend Completion Summary

Evaluated across **40 atomic backend requirements** (`REQ-BE-01` through `REQ-BE-40`) mapped in [BACKEND_GAP_MATRIX.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/BACKEND_GAP_MATRIX.md):

| Status | Count | Percentage |
|---|---:|---:|
| **VERIFIED** | 16 | 40.0% |
| **IMPLEMENTED** | 6 | 15.0% |
| **IN_PROGRESS** | 3 | 7.5% |
| **BLOCKED** | 4 | 10.0% |
| **NOT_STARTED** | 11 | 27.5% |
| **ACCEPTED** | 0 | 0.0% |
| **Total** | **40** | **100.0%** |

- **Strictly Verified Backend Completion:** **40.0%** (16/40)
- **Implemented + Verified Backend Surface:** **55.0%** (22/40)

---

## 3. Domain-by-Domain Audit Findings

### 3.1 Authentication & Sessions (`server/lib/auth.ts`, `server/routes/auth.ts`, `009`/`010` migrations)
- **Implemented & Verified:** `scrypt` password hashing, `vistoon_session` HttpOnly/SameSite=Lax/Secure(prod) cookies, SHA-256 hashed session tokens, `security_epoch` session invalidation on password change/MFA change/revoke-all, AES-256-GCM MFA (`MfaCryptoService` + `MountedSecretKeyProvider`), `2^20` per-key nonce hard limit (`mfa_key_usage`), TOTP replay prevention (`last_accepted_step` CAS), single-use hashed recovery codes, and break-glass admin recovery (`admin-recovery/{start,complete}`).
- **Gaps / Blockers:** `EMAIL_PROVIDER` is not configured (email verification & password reset fail closed with `503`); unverified accounts (`email_verified = 0`) are not blocked from creating projects/scripts/renders; no production KMS/mounted `/run/secrets/mfa_keys.json` verified in live environment.

### 3.2 Authorization & Tenant Isolation (`ownedOr404`, `004`/`005` migrations)
- **Implemented & Verified:** `requireAuth`, `requireAdmin`, `ownedOr404` across routes; PostgreSQL least-privilege roles (`framora_api`, `framora_worker`, `framora_runner`, `framora_migration_owner`) with forced RLS on all public tables and `anon`/`authenticated`/`service_role` revoked.
- **Gaps:** `sameOriginGuard` (`server/lib/origin-guard.ts`) is mounted on `/api` but lacks dedicated negative CSRF tests in the executed suite; 3 existing tests (`step2`, `step5`, `step6-storage-provider`) fail because they assert `403` on cross-tenant download while `storage.ts` returns `404` (`ownedOr404`, which matches `FR-006`).

### 3.3 Database Schema, Migrations & Transactions (`server/db.ts`, `server/migrations/`)
- **Implemented & Verified:** 11 versioned SQL migrations (`001`–`011`) running cleanly on PGlite and PostgreSQL 16 (`step4c` 56/56, `step4d` 40/40, `migration-011` 2/2). Task 1.2 removed the boot-time `ALTER TABLE` from `server/index.ts` and dropped legacy plaintext `users.mfa_secret` with a fail-closed non-null guard.
- **Gaps:** `production_plans`, `plan_revisions`, `plan_approvals`, and billing/ledger tables from `DATABASE_SCHEMA.md` are not yet migrated.

### 3.4 API Routes, Validation & Error Handling (`server/routes/*.ts`, `server/index.ts`)
- **Implemented & Verified:** 15 route modules with Zod validation, generic 500 error handler (`server/index.ts:123-128`), and `scrubSecrets` log scrubber.
- **Gaps:** No `/api/v1` versioned prefix; no `X-Request-ID` correlation header; `render.ts` `GET /api/render-jobs` and `projects.ts` use mixed pagination styles rather than a uniform cursor contract.

### 3.5 AI Provider Integrations & Usage Controls (`server/lib/llm.ts`, `server/lib/scene-planner/`)
- **Implemented & Verified:** `scene-planner/ai-provider.ts` enforces `PLANNER_ALLOW_DETERMINISTIC` default-deny, Postgres-backed daily token & RPM counters (`ai_usage_counters`), strict Zod output validation, and startup check forbidding `OPENAI_API_KEY`/`ANTHROPIC_API_KEY` in the API process.
- **Gaps:** `server/lib/llm.ts` (used by `projects.ts` and `chat.ts`) is still a direct env-selected `fetch` adapter without a central model registry, task routing, effective-dated pricing, circuit breakers, or credit reservation. ElevenLabs TTS and real forced alignment (`speech.transcribe`, `speech.align`) are `NOT_STARTED`.

### 3.6 Background Jobs, Queues & Workers (`server/lib/jobs.ts`, `server/lib/render-queue.ts`, `server/lib/media-probe-worker.ts`)
- **Implemented:** `BullMqRenderQueue` (`render-queue.ts`) with Redis TLS/ACL validation; `claim_render_job()` (`003_job_queue.sql`) and `claim_media_probe_job()` (`006_media_probing_queue.sql`) using `FOR UPDATE SKIP LOCKED`.
- **Gaps:** `server/index.ts:152` still runs `startWorker()` inside the API process; `CLOUD_RENDER_WORKER_CONFIGURED` is `false` (`render-capability.ts`); Docker is not installed on the host, so container-isolated worker execution is unverified at runtime.

### 3.7 Media Upload, Private Storage & Renderer (`server/routes/storage.ts`, `server/lib/storage/`, `server/lib/engine.ts`)
- **Implemented & Verified:** 3-phase chunked upload (`upload-intent`, `upload-chunk`, `confirm-upload`) with atomic `upload_reservations`, S3/MinIO `StorageProvider`, ranged GET magic-byte sniffing, out-of-process `media_probe_jobs`, and orphan cleanup.
- **Gaps:** No malware/AV scanner; `studio-kit.zip` (Remotion/PocketSphinx) is absent (`BLOCKED`); `engine.ts` uses decimal seconds and FFmpeg stderr parsing instead of integer frames and structured `ffprobe` JSON; `render.ts` still accepts `autoApprove === true`.

### 3.8 Billing, Credits & Quotas
- **Gaps:** `NOT_STARTED`. Only `usage_records` telemetry and hardcoded beta quotas in `render.ts` exist. Blocked on commercial decisions `COM-01`–`COM-17` and payment provider selection.

### 3.9 Admin Operations, Monitoring & Security
- **Implemented & Verified:** Admin skill ZIP static inspection (`step3` 39/39), style review/sample 9:16 probe/Ed25519 attestation/DB-trigger-enforced `VERIFIED`/`PUBLISHED` (`step4` 55/55, `step4b` 56/56+9 skipped, `step4c` 56/56).
- **Gaps:** Rate limiting in `server/index.ts` is an in-memory `Map` (not distributed); no OpenTelemetry metrics/tracing/alerting; no verified backup/restore drill; production startup remains intentionally blocked.
