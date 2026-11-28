# R1 — Approval-bound render contract and transactional enqueue

**Status:** IN PROGRESS — source-review checkpoint only; no application code changed.
**Base:** `main` at `1fe6c5d433881a01cf24ccec2863489a448598dc`
**Working branch:** `work/r1-render-contract`

## Scope

Implement the smallest safe render-submission contract that binds every job to the exact current production-plan revision and approval, reserves credits exactly once, and durably records dispatch intent in the same database transaction. Preserve the existing renderer and production hold.

## Confirmed source findings

1. `server/routes/render.ts` still contains `POST /render-jobs/:jobId/approve`, which marks `video_projects.auto_approve = 1`. This is a legacy storyboard approval path and must not authorize production rendering.
2. The newer `POST /projects/:projectId/video/render` checks current plan revision/hash and looks up an approved plan approval. However, it defaults an omitted revision ID to the current revision and does not require a supplied hash; this weakens explicit client binding and should be tightened.
3. The same render route reserves credits and creates a job inside a synchronous DB transaction, but the helper boundaries need transaction-aware refactoring. Nested `db.transaction()` calls in `credits.ts` and `jobs.ts` do not prove all related records are included in one transaction.
4. `server/lib/render-queue.ts` implements a BullMQ transport, but `server/worker.ts` registers a consumer whose handler only logs the render job ID.
5. `CLOUD_RENDER_WORKER_CONFIGURED` is hard-coded false. Keep this fail-closed until an isolated cloud runner is implemented and end-to-end verified.
6. The repository does not include `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` at the required path or the production-readiness master plan. Reconcile those documents before claiming complete requirements traceability.

## Required implementation sequence

### R1.1 — Contract and approval integrity
- Require both `planRevisionId` and `contentHash` on render submission; reject omitted, malformed, stale, cross-project, cross-owner or mismatched values.
- Authorize only against the current revision and an active approval whose stored hash equals the immutable revision hash.
- Bind job columns to the exact plan revision, approval identity/hash and output settings; add DB-level uniqueness/foreign-key/check constraints where compatible with the actual schema.
- Remove the legacy storyboard approval route as an authorization path. Preserve storyboard review/revise semantics, but require a fresh plan revision and explicit plan approval before render.
- Ensure any material source/script/audio/style/asset/ratio/resolution change creates a new revision and revokes earlier approvals.
- Do not trust `video_projects.auto_approve` for any production decision; retain the column only for compatibility until safe migration.

### R1.2 — Transactional submission
- Refactor credit reservation and render-job creation to accept a caller-owned transaction client; do not start nested transactions.
- Pin all PostgreSQL statements to one `PoolClient` transaction with tenant context established before queries.
- Store an idempotency record scoped to user + operation, with request fingerprint and resulting job/reservation IDs. Same key + same fingerprint returns the same job; same key + different fingerprint returns conflict.
- Insert render job, credit reservation/ledger rows, and an outbox dispatch record in the same transaction.
- Add a unique active-job constraint/locking strategy that is correct under concurrent submissions.
- Dispatch outbox rows asynchronously and idempotently after commit. Redis carries opaque job IDs only.
- Ensure queue publication failure does not lose the job or cause double charging; outbox recovery must retry.

### R1.3 — Worker contract and lifecycle
- BullMQ consumer must resolve the opaque job ID to a tenant-scoped persisted job, validate its immutable plan revision and approval binding, and dispatch through the approved isolated runner interface.
- Do not call host renderer subprocesses from the API or general worker process.
- Idempotently claim jobs, persist attempt/heartbeat/lease state, support cancellation and retries, and keep terminal states immutable.
- Do not set cloud capability true until the isolated runner, storage, QA and private delivery pass integration tests.
- Render completion must require actual output QA plus durable private storage.

## Tests required before R1 is VERIFIED

- Render without approval, missing hash, stale revision, mismatched hash, revoked approval and cross-owner revision are rejected with no credit reservation and no job.
- Same idempotency key/request creates one job and one reservation; same key/different payload conflicts.
- Concurrent same-project submissions produce one active job; concurrent credit reservations cannot overdraw.
- Failure between reservation/job/outbox writes rolls back all records.
- Redis outage leaves durable outbox work and does not duplicate charges.
- Duplicate queue delivery causes one worker execution at a time and does not duplicate outputs or settlements.
- Cancellation/retry/worker crash recovery and terminal-state monotonicity are tested.
- PostgreSQL 16+ RLS tests prove tenant isolation for every transaction path.
- Typecheck, full relevant test suite, security suite, migration tests and build all pass in a reproducible local environment.

## Release and safety boundaries

- Production startup remains blocked.
- Do not deploy, run migrations against production, enable cloud rendering, enable live payments, purchase/activate services, or alter production data.
- Do not install unapproved AI agents/tools or add AI video generation.
- Reuse the existing renderer; do not replace it.
- Statuses must remain distinct: IMPLEMENTED is not VERIFIED; VERIFIED is not ACCEPTED.

## Current verification

- GitHub source inspection only; no local checkout/runtime is attached to this session.
- No test, typecheck, build, migration, render, Docker, PostgreSQL or Redis command has been executed in this session.
- Branch created successfully; application files unchanged.

## Additional confirmed control-flow findings

- The PostgreSQL bridge explicitly rejects nested transactions: pg-worker.mjs raises 'Nested transaction on pinned client is not supported' when beginTx is called while a PoolClient is already pinned.
- The current render submission opens db.transaction() and then calls reserveCredits(), which itself opens db.transaction(). When positive credit reservation is required on the PostgreSQL bridge, this is a concrete nested-transaction failure path. It requires transaction-aware credit helpers or one explicit withTransaction client; moving reservation outside the transaction would break atomicity and is not an acceptable workaround.
- The legacy storyboard approval endpoint is not merely redundant: the worker's polling path selects awaiting_review jobs after video_projects.status becomes storyboard_approved. That endpoint therefore advances a state transition that the UI may depend on. Replacing it with a blind 409 would break review flow. The safe fix must bind the reviewed storyboard/timeline revision to an immutable production-plan revision and require matching active approval before this transition.
- The production-plan revision created by the current prepare route records the source IDs and output settings with an empty planDocument. The later storyboard worker writes episode/timeline JSON separately. The reviewed timeline/storyboard is therefore not proven to be included in the content hash that the current approval route validates. R1 must bind the actual reviewed production artifact, not only the initial setup metadata.

These findings are based on source inspection at the recorded base commit. They are not runtime-verified. Keep cloud rendering disabled until implementation and integration tests pass.