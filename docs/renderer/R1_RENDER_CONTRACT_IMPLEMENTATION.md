# R1 — Approval-bound storyboard, render contract, and transactional dispatch

**Status:** IN_PROGRESS — requirements/source audit and implementation plan only. Application implementation has not started.
**Base:** `main` at `1fe6c5d433881a01cf24ccec2863489a448598dc`
**Working branch:** `work/r1-render-contract`

## Governing requirements inspected

The two user-supplied plan documents were reopened and the relevant source sections read:

- `VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`: §§5.7–5.10 (renderer integration, Video Studio, queue, storage), §6 (architecture), §8–10 (API/security/QA), Day 23 storyboard review, §§19.6–19.8 (worker isolation, privacy, CI/CD), and §§20–21 (security tests and acceptance).
- `VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`: Phase 4 / §6 (BullMQ + Redis, separate API/worker, idempotency/retries/cancellation/heartbeats/isolation), Phase 9 / §11 (pipeline, technical + visual/audio QA, private storage, completion gate), Phase 13 / §15 (testing), and §§18–20 (progress states, coding-agent workflow, production acceptance).
- Also inspected repository `PRD.md`, `AGENTS.md`, `docs/SECURITY.md`, `docs/DEVELOPMENT_PROGRESS.md`, renderer recovery and audit reports.

The supplied plan files are not checked into the repository under the required `docs/reference/` paths. The content is available and was inspected for this task; this is a repository documentation-sync gap, not a missing user submission.

## Exact source findings on main

### 1. Video Studio bypasses immutable plan approval

`src/pages/VideoStudio.tsx` currently:
- Calls `POST /api/projects/:projectId/video/prepare` from `startStoryboard()`, but discards the returned plan revision ID and content hash.
- Calls `POST /api/projects/:projectId/video/storyboard` without a revision/hash binding.
- Its “Approve & render” action calls `POST /api/render-jobs/:jobId/approve`.
- It does not call the existing `POST /api/projects/:projectId/video/approve` or `POST /api/projects/:projectId/video/render` revision-bound APIs.

The current user-facing review workflow is therefore disconnected from the immutable approval implementation.

### 2. The storyboard approval transition bypasses the plan approval gate

`server/routes/render.ts` has `POST /render-jobs/:jobId/approve`. It checks that the job is `awaiting_review`, then sets `video_projects.status='storyboard_approved'` and `auto_approve=1`. It does not create or validate a `plan_approvals` record or require the job's plan revision/hash.

`server/lib/jobs.ts` worker polling then selects `awaiting_review` jobs joined to video projects with `status='storyboard_approved'` and calls `runToCompletion()`. This path does not call `authorizeRenderFromApprovedPlan()`. A status flag is therefore functioning as execution authorization, rather than an approval row bound to the exact immutable plan revision.

Do not blindly delete this endpoint: it is the current UI storyboard-review action. Preserve the review workflow but replace the flag-only authorization with revision-bound approval and worker-side revalidation.

### 3. The hashed plan does not include the generated storyboard/timeline

The current `prepare` route calls `createPlanRevision()` before the storyboard worker creates the episode, words, timeline, and storyboard contact sheet. The revision currently contains source IDs and output settings with an empty `planDocument`. The worker writes the actual timeline/episode JSON afterward. The reviewed artifact is therefore not proven to be covered by the content hash that the current approval route validates.

The revision that a user approves must cover the actual generated production artifact: schema/version, source script/audio revision or hashes, style/package/adapter version and hashes, reference assets, output settings, integer frame/timebase timeline, scene order/durations/instructions/assets, transitions, and relevant warnings. Any material change must produce a new immutable revision and revoke earlier approvals.

### 4. Revision/hash request binding is optional in the service

`authorizeRenderFromApprovedPlan()` defaults a missing `planRevisionId` to the current revision and validates `planHash` only if supplied. The render API therefore does not require the caller to explicitly bind both values. The R1 public contract must reject missing values and validate current revision, owner/project, validation result, active approval, and exact hash.

### 5. Nested transaction failure exists in positive-credit path

The render route wraps submission in `db.transaction()` and calls `reserveCredits()`, which opens its own `db.transaction()`. The PostgreSQL bridge `server/lib/pg-worker.mjs` explicitly rejects a nested `beginTx()` while a PoolClient is pinned (“Nested transaction on pinned client is not supported”). Thus the positive-credit path fails instead of joining the outer atomic submission transaction. The current production pricing gate blocks commercial rendering before this is exercised, and development returns zero cost, so this remains a latent but concrete defect.

Do not move credit reservation outside job creation. Refactor credit/job/outbox helpers to share one caller-owned transaction/PoolClient and tenant context.

### 6. Idempotency is not request-fingerprint safe

The current route looks up `user_id + idempotency_key` before the transaction and returns the prior job without comparing the request payload. Same-key/different-plan requests are not distinguished from true replays. Require a durable unique actor/operation key plus a canonical request fingerprint: same key + same fingerprint returns the same job; same key + different fingerprint conflicts.

### 7. BullMQ consumer is a no-op; a separate DB polling executor remains

`server/lib/render-queue.ts` implements BullMQ/Redis transport. `server/worker.ts` registers a BullMQ handler that only logs the opaque render-job ID. Separately, `server/lib/jobs.ts` polls PostgreSQL using `claim_render_job()` and runs the renderer. The master plan calls for BullMQ + Redis and separate API/render workers. Do not leave two independent execution mechanisms active. Keep PostgreSQL authoritative for durable state and use a transactional outbox to dispatch opaque job references to BullMQ; retire polling execution only after the real BullMQ worker path is implemented and tested.

Main has migrations 001–017; no render dispatch outbox migration is present.

### 8. Cloud rendering and renderer isolation remain blocked

`CLOUD_RENDER_WORKER_CONFIGURED=false` in `server/lib/render-capability.ts`; the production worker startup guard also blocks production. Preserve both. Existing renderer recovery records identify host subprocess execution bypassing the sandbox, a Docker entrypoint/CLI mismatch, local filesystem access bypassing StorageProvider, incomplete timing/QA, and missing output isolation. R1 must not turn cloud capability on or claim renderer readiness.

## R1 implementation sequence

### R1.1 — Bind reviewed storyboard to immutable production revision
1. Carry the prepare response's draft revision ID/hash through the UI and storyboard submission.
2. Generate the deterministic episode/timeline/storyboard through the existing renderer adapter in an isolated workspace.
3. After the storyboard is generated, create an immutable production-plan revision containing the exact scene/timeline/storyboard contract and source/dependency fingerprints. The draft setup revision is not the final review artifact.
4. Return the final revision ID/hash with the storyboard job so the UI can display and approve exactly that artifact.
5. Keep the current “Approve & render” user flow, but have it call the server approval operation with explicit revision ID/hash and actor context. That operation must verify that the revision is still current and that the job belongs to the same project/user and points to that exact revision.
6. Worker must independently load and revalidate the current revision + active approval + hash before execution; never trust `auto_approve`, `video_projects.status`, or a browser assertion alone.

### R1.2 — Make all expensive submission writes atomic
1. Require explicit, well-formed `planRevisionId` and `contentHash`; reject omitted, stale, revoked, mismatched, cross-user, or cross-project values.
2. Refactor credit reservation/settlement/release and job creation to accept a caller-owned transaction client. No nested BEGIN.
3. In one pinned PostgreSQL transaction with tenant context: validate authorization, lock/claim the project active-render slot, reserve credits, create the render job, persist approval/hash bindings, and create an outbox event.
4. Add database-enforced idempotency scoped to user+operation with request fingerprint and resulting job/reservation. Same key + same request deduplicates; same key + different request conflicts.
5. Ensure failure at any intermediate write rolls back job, reservation, ledger, and outbox together.

### R1.3 — Durable dispatch and worker lifecycle
1. Add an outbox migration with unique event identity, dispatch state, attempts, next-attempt time, lease/claim fields, and safe recovery indexes.
2. Dispatch outbox rows to BullMQ after commit; retries survive Redis outage and service restart without double charging.
3. BullMQ worker resolves the opaque job ID to persisted DB state; validates tenant, immutable plan revision, active approval, renderer compatibility, and capability before any execution.
4. Implement one worker execution path with idempotent claims, heartbeat/lease recovery, bounded retries, cancellation and terminal-state immutability.
5. Do not run renderer subprocesses in API or general worker. Use the reviewed isolated runner with non-root identity, per-job workspace, CPU/RAM/disk/time/process/output limits and restricted egress.
6. Completion requires technical output validation, visual/audio QA, private durable storage, and a successful ownership-scoped read path.

## Required tests before R1 is VERIFIED

- UI/API contract: preparation revision returned; storyboard request retains it; final storyboard revision/hash shown; explicit approval submits exact values.
- Worker rejects absent, stale, revoked, mismatched, cross-tenant, or not-current approval even when legacy `auto_approve`/status flags are set.
- No approval, missing hash, stale revision, wrong hash, cross-owner IDs all leave no render job and no credit reservation.
- Revision immutability and approval revocation on every relevant script/audio/style/reference/asset/ratio/resolution/timeline change.
- Same idempotency key + same fingerprint creates one job/reservation; same key + different fingerprint conflicts.
- Non-zero credit reserve works within outer transaction; nested BEGIN is impossible; transaction rollback at each stage leaves no partial rows.
- Concurrent same-project renders yield one active job; credit race cannot overdraw.
- Redis outage leaves a durable outbox row; dispatcher retry and duplicate delivery do not create duplicate jobs/outputs/settlements.
- Worker crash recovery, heartbeat timeout, retry cap, cancellation, terminal-state monotonicity, and per-job cleanup.
- PostgreSQL 16+ tenant/RLS tests cover API submission, outbox dispatch and worker execution.
- Isolated renderer integration test validates actual MP4 metadata, audio sync/loudness, black/frozen/missing scenes, visual/audio QA and private storage access.
- Typecheck, full relevant tests, security suite, migration tests, build, container tests and render QA pass in a reproducible local environment.

## Safety boundaries

- Production startup and cloud rendering remain blocked.
- Do not deploy, run migrations against production, enable live payments, buy/activate services, or alter production data.
- No AI video-generation APIs. Reuse and inspect the supplied deterministic renderer; never rebuild it from scratch.
- No host execution of imported/untrusted packages.
- Keep user assets and outputs private and tenant-isolated.
- IMPLEMENTED is not VERIFIED; VERIFIED is not ACCEPTED.

## Current verification and blockers

- Source inspection on main only; no local repository checkout/runtime is attached to this session.
- The two user-supplied plans were reopened and relevant clauses read.
- A local `git clone` of the working branch was attempted and failed because this environment could not resolve `github.com` (DNS). The GitHub connector can inspect/edit source but cannot execute shell commands or run tests.
- No typecheck, build, migration, unit/integration/security test, PostgreSQL/Redis/Docker test, or render test has been executed in this session.
- Branch `work/r1-render-contract` contains documentation checkpoints only. Application source and SQL migrations remain unchanged.
