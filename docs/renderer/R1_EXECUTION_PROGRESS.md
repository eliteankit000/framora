# FRAMORA R1 execution progress

Date: 2026-11-28
Repository: eliteankit000/framora
Base commit: 1fe6c5d433881a01cf24ccec2863489a448598dc
Working branch: work/r1-render-contract

## Status

**IN_PROGRESS — requirements and source audit completed; application implementation NOT_STARTED; runtime verification BLOCKED.**

The R1 scope and acceptance matrix are documented in `docs/renderer/R1_RENDER_CONTRACT_IMPLEMENTATION.md`.

## Requirements inspected

Read the user-supplied security-upgraded 30-day plan (§§5.7–5.10, 6, 8–10, Day 23, §§19.6–19.8, 20–21), the user-supplied production-readiness master plan (Phase 4, Phase 9, Phase 13, §§18–20), PRD.md, AGENTS.md, SECURITY.md and the current development ledger. The two uploaded plan files are not present at the canonical repository paths under docs/reference; their contents were available and inspected in this task.

## Source inspected

- `src/pages/VideoStudio.tsx`
- `server/routes/render.ts`
- `server/lib/production-plans.ts`
- `server/lib/jobs.ts`
- `server/lib/credits.ts`
- `server/lib/render-queue.ts`
- `server/worker.ts`
- `server/lib/pg-worker.mjs`
- `server/lib/pg-pool.ts`
- `server/db.ts`
- Migrations 003, 012, 013, 015, 016, 017
- `package.json` and relevant tests/reports

## Confirmed blockers

1. Video Studio discards the plan revision ID/hash returned by `/video/prepare`, starts storyboard without those values, and uses the legacy storyboard approve endpoint. The UI does not call `/video/approve` or the revision-bound `/video/render` endpoint.
2. Legacy storyboard approval sets `auto_approve=1` and changes video status; the DB polling worker then enters `runToCompletion()` without validating a current plan approval. Preserve the storyboard review UX, but replace flag-only execution authorization with exact revision/hash approval and worker-side revalidation.
3. The revision hash currently covers source IDs and output settings with an empty plan document before the storyboard/timeline are generated. The actual reviewed timeline/storyboard is not proven to be part of that hash.
4. The render service accepts omitted revision ID (falls back to current revision) and optional hash. Both must become required.
5. Render submission starts a transaction then calls `reserveCredits()`, which starts another transaction. The PostgreSQL bridge explicitly rejects nested transaction begin while a PoolClient is pinned. This fails the positive-credit path; do not move reservation outside the atomic transaction.
6. Idempotency checks only actor/key, not request fingerprint. Same key with changed content can be incorrectly returned as a duplicate.
7. BullMQ worker callback only logs the ID. Another DB polling execution path exists. The master plan requires a single cloud queue/worker execution design.
8. Main migrations stop at 017; no transactional render-dispatch outbox migration is present.
9. `CLOUD_RENDER_WORKER_CONFIGURED=false` and production worker startup remains blocked. Preserve these gates; host renderer subprocesses, storage-provider bypass, and incomplete sandbox/QA are separate blockers.

## Changes made on the working branch

- Created branch `work/r1-render-contract`.
- Added `docs/renderer/R1_RENDER_CONTRACT_IMPLEMENTATION.md`, now specifying end-to-end approval binding, the final storyboard artifact revision, transactional credit/job/outbox persistence, idempotent BullMQ dispatch, worker revalidation, tests, and release boundaries.
- Added this execution record.
- Appended the R1 audit checkpoint to `docs/DEVELOPMENT_PROGRESS.md`.
- No application TypeScript, frontend, SQL migration, environment, credential, production database, customer data or infrastructure changes were made.

## Commands and verification

- GitHub repository/file inspection completed.
- Attempted `git clone --depth 1 --branch work/r1-render-contract https://github.com/eliteankit000/framora.git`; failed with exit code 128 because this execution environment could not resolve `github.com`.
- No typecheck, build, migration, unit/integration/security tests, PostgreSQL/Redis tests, Docker tests, or renderer QA were executed. Historical test reports in the repository were not rerun.

## Risks and next action

R1 app implementation cannot be safely executed or verified in this session without a local checkout/runtime. Use the exact working branch with dependencies and PostgreSQL test support; implement the complete UI/API/job/worker chain from the R1 plan, then execute the acceptance matrix. Keep cloud capability false and production startup blocked until the isolated renderer, storage, QA, security, and operational gates are verified.
