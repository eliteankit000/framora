# FRAMORA — Backend Execution Plan (Dependency-Ordered)

**Audit Date:** 2026-11-27  
**Principle:** Finish and verify backend foundations sequentially by risk and dependency before starting new frontend features.

---

## Phase 1: Test Baseline & Security Hygiene Fixes (Immediate)
**Goal:** Restore a green, trustworthy automated backend test baseline and close low-hanging API/test discrepancies.
- **Task 1.1 (First Implementation Task):** **VERIFIED (2026-11-27)**. Decoupled `startWorker()` from `server/index.ts`, created `server/worker.ts` and `server/worker.dev.ts`, added `"worker:dev"` / `"worker:start"` scripts, reconciled `404` vs `403` cross-tenant download assertions in `step2`, `step5`, and `step6-storage-provider` to match `FR-006` (`ownedOr404`), and resolved SQLite-to-Postgres JSONB parsing issues in chat, references, styles, and render routes. All 16 backend test suites passing (572 pass, 0 fail, 9 skipped).
- **Task 1.2:** **VERIFIED (2026-11-27)**. Removed boot-time `ALTER TABLE video_projects ADD COLUMN auto_approve` from `server/index.ts`, added `server/migrations/011_schema_cleanup.sql` (formalizing `video_projects.auto_approve` and dropping legacy plaintext `users.mfa_secret` with fail-closed non-null guard), removed legacy `mfa_secret = NULL` writes in `server/routes/auth.ts` and `server/seed.ts`, and added `tests/migration-011.test.ts`.
- **Task 1.3:** **VERIFIED (2026-11-27)**. Added `server/lib/request-id.ts` (`X-Request-ID` validation `^[A-Za-z0-9._-]{1,64}$`, `crypto.randomUUID()` generation, duplicate-header rejection, scrubbed 500 error logging), mounted `requestIdMiddleware` first in `server/index.ts`, and added `tests/security-csrf-request-id.test.ts` covering negative `sameOriginGuard` CSRF cases and `X-Request-ID` propagation/security.
- **Task 1.4 (Codebase Hardening):** **VERIFIED (2026-11-27)** on in-scope remediation. Fixed `chat.ts:133` 503 error detail leak, added `safeJson()` for PGlite/Postgres JSONB in `dna.ts` and `jobs.ts`, escaped `LIKE` wildcards in `search.ts`, restricted `x-assistant-responder: stub` to non-production in `messages.ts`, verified `npm audit` (0 vulns) and `npm run build`, and added `tests/task14-hardening.test.ts`.
- **Next Recommended Task:** Phase 2 (Tasks 2.1–2.2: `EMAIL_PROVIDER` + `email_verified` gate) or Phase 3 (Tasks 3.1–3.2: immutable `production_plans` + approval gate), pending owner authorization.

## Phase 2: Identity Verification & Access Enforcement
**Goal:** Close `A-04` and enforce verified identity.
- **Task 2.1:** Integrate approved `EMAIL_PROVIDER` adapter for `email_verify` and `password_reset` token delivery.
- **Task 2.2:** Enforce `email_verified = true` middleware on sensitive mutations (project creation, uploads, AI generation, render submission).

## Phase 3: Immutable Production Plans & Mandatory Approval Gate
**Goal:** Eliminate the `autoApprove` bypass (`VID-008..010`).
- **Task 3.1:** Add migration for `production_plans`, `plan_revisions` (server-computed SHA-256 `content_hash`), and `plan_approvals`.
- **Task 3.2:** Replace `autoApprove` in `server/routes/render.ts` with transactional approval verification (`plan_revision_id` + `content_hash` + `owner_user_id`), invalidating prior approvals on any material edit.

## Phase 4: Distributed Queue, Isolated Worker & Renderer Integration
**Goal:** Close `D-03`, `D-05`, and renderer/media gaps.
- **Task 4.1:** Wire `BullMqRenderQueue` (`server/lib/render-queue.ts`) into `render.ts` and a standalone worker process; replace in-memory `buckets` rate limiter in `server/index.ts` with Redis-backed rate limiting.
- **Task 4.2:** Provision Linux Docker host/CI runner to execute `step4b` container tests (`0` skipped) and containerize `media-probe-worker.ts` + render worker (`--network none`, non-root).
- **Task 4.3:** Upgrade `engine.ts` timeline to integer frames + rational FPS and structured `ffprobe` JSON output QA; integrate `studio-kit.zip` once supplied and licensed.

## Phase 5: Central AI Gateway, Voice & Alignment
**Goal:** Replace `server/lib/llm.ts` direct fetch with governed AI infrastructure.
- **Task 5.1:** Implement central AI Gateway (model registry, task router, effective-dated pricing, circuit breakers, quality-preserving fallback).
- **Task 5.2:** Integrate ElevenLabs TTS adapter (with voice allowlist & character metering) and real forced-alignment/transcription provider.

## Phase 6: Billing, Credits & Commercial Controls
**Goal:** Implement `BILLING_AND_CREDITS_SPEC.md` (blocked until `COM-01`–`COM-17` and payment vendor are approved).
- **Task 6.1:** Add schema & service for `credit_accounts`, `credit_lots` (monthly before top-up), `credit_reservations`, and append-only ledger.
- **Task 6.2:** Integrate approved payment provider (Razorpay/Paddle/Stripe) with signed, idempotent webhook inbox and subscription entitlements.
- **Task 6.3:** Run full financial invariant suite (`FIN-001`–`FIN-018`).

## Phase 7: Privacy Lifecycle, Observability & Production Release Gates
**Goal:** Close remaining operational and compliance gates before removing the `isProd` startup guard.
- **Task 7.1:** Implement `POST /api/account/delete` (idempotent media/DB purge respecting financial/audit retention) and malware scanning on upload quarantine.
- **Task 7.2:** Add OpenTelemetry metrics/alerts, run PostgreSQL backup/restore drill, and complete independent security review before lifting `server/index.ts` production block.
