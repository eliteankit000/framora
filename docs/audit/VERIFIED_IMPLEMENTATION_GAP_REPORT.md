# FRAMORA verified implementation gap report

**Audit baseline:** 2026-11-16. This report records repository evidence before the implementation changes in this development turn. It is a scoped source and artifact review, not a production security certification.

## Repository and governing documents

- The canonical 30-day plan is `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`; SHA-256 `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`.
- `docs/DEVELOPMENT_PROGRESS.md` SHA-256 at inspection: `cc752846d00e5d7a7bbcfd6d0542431ea2d35fff3c0a6cf28fb24265d12a2ce4`.
- `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md` SHA-256 at inspection: `c79d8673e07d843d45642bdbad73856959bfe1e5939cada92a211c4e7a93322a`.
- Git discovers `C:/Users/LAPTOP WORLD` as its root, with no commits and the FRAMORA directory nested among untracked user files. Git status is not a useful application-only change baseline; avoid treating unrelated parent files as project changes.
- The working checkout contains Vite/React/TypeScript, Express, SQLite, local storage, a synchronous API-hosted worker loop and a bundled Pillow/FFmpeg reference renderer. No `node_modules` directory is present.

## Verified product state

Implemented prototype paths exist for account/session handling, projects and local assets, script generation/counting/scoring, transcript analysis, reference-media measurements and profiles, admin package inventory, style records, render jobs and local MP4 output. These paths do not establish full acceptance or production readiness.

The current user-facing product has separate Dashboard, Projects, Script Studio, DNA Analyzer, Reference Studio, Video Studio, Library, Render Queue, Settings and Admin destinations. This conflicts with the newer requested three-feature, chat-first navigation direction and should be consolidated only while preserving working capabilities.

## Verified gaps and risks

| Area | Evidence at baseline | Gap |
|---|---|---|
| Identity | `server/routes/auth.ts`, `server/lib/auth.ts`, `server/db.ts` | Plaintext TOTP secrets, no replay prevention or recovery/key provider integration; signup grants a session before verification. A prior read-only audit found an active ordinary account matching a seeded password literal; no account or database changes are authorized by this report. |
| Authorization | `server/routes/references.ts`, `server/routes/styles.ts` | Reference-profile update does not verify ownership of replacement source assets; thumbnail visibility policy differs from published-style routes. |
| Persistence | `server/db.ts` | SQLite schema created at runtime; no PostgreSQL migration tree, RLS or production runtime-role tests. |
| Uploads | `server/routes/projects.ts`, `server/lib/media.ts` | Media probing is best effort and subprocesses inherit the process environment; no isolated decoder/quarantine/object storage. |
| Packages | `server/lib/zip.ts`, `server/routes/styles.ts` | ZIP structure checks accept duplicate paths and declared entry count mismatch; actual skill file contents are not read for capability extraction. Uploaded package execution is not bound to an enforced sandbox. |
| Style lifecycle | `server/routes/styles.ts` | Unpublish transition can assign `verified` without proof tied to a specific implementation; the style test runs the bundled renderer. |
| Rendering | `server/lib/engine.ts`, `server/lib/jobs.ts`, `server/routes/render.ts` | Reference engine is not the supplied production renderer; worker runs in API process; timeline timing is estimated; worker resource/network isolation and cloud queue are absent. |
| Output QA | `server/lib/engine.ts` | Missing true-peak measurement can pass; black-detection command failure is not treated as a failed gate. |
| UI/product direction | `src/App.tsx`, `src/components/AppShell.tsx`, `src/pages/` | Multiple feature pages exist; no persistent conversation/message model or conversational production orchestration was found. |
| Verification | `package.json`, `tests/`, dependency tree | Full tests/build were not runnable at inspection because dependencies are absent. Previous audit ran scoped checks; results are recorded in the conversation, not equivalent to full suite verification. |
| Infrastructure | `docs/architecture/`, `docs/SECURITY.md` | Production startup is deliberately blocked. No configured cloud provider, object storage, queue, worker, billing or deployment evidence. |

## Next implementation slice

Proceed with reversible, code-only server-side authorization and package parser fixes, with focused regression checks. Keep production startup blocked. Keep live account containment, MFA migration, cloud provisioning, dependency installation, and changes to authoritative reconciliation records out of this slice. Add no AI video-generation integration and do not claim a cloud renderer or isolated sandbox exists.

## Day-level status at baseline

The previous evidence audit classified 0 days VERIFIED, 19 IN PROGRESS and 11 BLOCKED against combined functional and security acceptance. This is the baseline assessment, not a claim that every deliverable within an IN PROGRESS day is implemented.
