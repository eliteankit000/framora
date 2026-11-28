# FRAMORA — R1 Backend & Renderer Operational Readiness

**Date:** 2026-11-28  
**Cloud Rendering Capability Flag:** `CLOUD_RENDER_WORKER_CONFIGURED = false` (Preserved fail-closed)  
**Commercial Billing Flag:** `BILLING_COMMERCIAL_CONFIGURED = false` (Preserved sandbox/disabled)

---

## 1. Completed Backend R1 Architecture
- **Single Async Transaction Model (`server/db.ts`, `server/lib/pg-pool.ts`):** All R1 routes and services use tenant-pinned `withTransaction(ctx, fn)` and `*Tx(tx, ...)` composable helpers. Nested `withTransaction()` and nested `db.transaction()` inside `withTransaction()` fail fast via `AsyncLocalStorage`.
- **Stage-Gated Immutable Production Plans (`server/lib/production-plans.ts`):** `prepare` creates `setup_draft` (`plan_schema_version = 2`); `publish-storyboard` promotes verified `storyboard_ready` outputs into `final_storyboard`; `approve` and `render` require explicit `planRevisionId`, canonical `contentHash`, and `final_storyboard` completeness. Legacy `< v2` revisions cannot authorize new renders.
- **Hardened Render API & Idempotency (`server/routes/render.ts`):** Removed `/render-jobs/:jobId/approve` `auto_approve = 1` bypass; `POST /video/render` enforces mandatory `Idempotency-Key` + canonical SHA-256 request fingerprint (`409` on payload mismatch, `200` on identical duplicate, `409` active project lock); `POST /render-jobs/:jobId/retry` always creates a new immutable job row referencing the failed/cancelled ancestor.
- **Credit Ledger & Razorpay (`server/lib/credits.ts`, `server/lib/payments/razorpay.ts`):** Removed nested transaction bugs; implemented atomic reservation, full and partial credit settlement (`settledCredits` returning unused credits to `credit_lots` and `credit_accounts`), and active-job-safe stale expiry sweeps.
- **Transactional Outbox & BullMQ Worker (`server/lib/render-outbox.ts`, `server/lib/jobs.ts`, `server/worker.ts`):** Worker consumes `{ contractVersion: 1, renderJobId }` messages via `claimRenderJobById`, uses short Phase 1 & Phase 3 DB transactions outside object-storage/Python/FFmpeg/QA I/O, renews leases, verifies style + malware scan gates before rendering, and reconciles exhausted outbox entries via dead-letter recovery.
- **Deterministic Timeline & Strict QA (`server/lib/engine.ts`, `server/lib/qa-verifier.ts`):** `compileTimeline` uses rational integer frame boundaries (`fpsRational` + `startFrame`/`endFrame`/`durationFrames`); `runQualityChecks` parses `ffprobe -print_format json`, `loudnorm=print_format=json`, `blackdetect`, and `freezedetect`, failing closed when `truePeak` is `null` or `> -1.0 dBTP`.
- **Durable Uploads & Hardened Config (`server/lib/upload-reservations.ts`, `server/routes/storage.ts`, `server/lib/storage/index.ts`, `server/lib/style-samples.ts`, `server/lib/env-schema.ts`, `docker-compose.prod.yml`):** Eliminated `activeTickets` in-memory `Map` in favor of PostgreSQL-backed durable reservations, removed hardcoded signing secret and production dev-stub fallbacks, and aligned canonical `S3_*` / `STORAGE_*` production fail-closed validation.

## 2. Explicit Hold Reasons Keeping `CLOUD_RENDER_WORKER_CONFIGURED = false`
1. **DB-Owner Migration `018` Pending:** Database & Security Engineering must apply Migration `018` per [R1_DB_CONTRACT_HANDOFF.md](../database/R1_DB_CONTRACT_HANDOFF.md) (PG 16 & PG 17 clean + upgrade verified).
2. **External Runtime Dependencies Not Provisioned on Host:** Live Redis cluster (with ACLs), S3/R2 bucket endpoint, ClamAV (`clamscan`/`clamdscan`) virus scanner, containerized sandbox runner (`docker` + `framora-sandbox` with Python `Pillow`), and `whisper` runtime remain unconfigured in this local environment.
3. **Production Deployment Sign-Off:** Production secret provisioning (`DATABASE_URL_{API,WORKER,RUNNER}`, `REDIS_URL`, `VISTOON_SIGNING_SECRET`, `RUNNER_PUBLIC_KEY`, `S3_*`) and external PG 17 CI pass required before flipping `CLOUD_RENDER_WORKER_CONFIGURED = true`.
