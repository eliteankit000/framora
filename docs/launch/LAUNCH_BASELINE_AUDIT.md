# FRAMORA — Launch Baseline Audit (Phase 0)

**Date:** 2026-11-27  
**Workspace Root:** `c:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`  
**Baseline Precedence:** Latest approved FRAMORA requirements & security rules supersede legacy `VISTOON_*` plans.

---

## 1. Repository & Stack Summary

- **Frontend (`src/`):** React 19 + React Router 7 + Vite 8 + Tailwind (`npm run build` passes; `npm run design:check` exits `0` with `0 violations, 20 warnings`).
  - Routes: `/`, `/code`, `/app`, `/app/chat`, `/app/code` (`ClaudeCodeShell` — note: `ClaudeCodeShell.tsx:22` still imports `./mockData` for shell preview data), `/classic` (`Landing`), `/signin`, `/signup`, `/app/studios/*` (`RequireAuth` + `AppShell` + `Admin`).
- **Backend (`server/`):** Express 5 (`server/index.ts`) + separate Worker (`server/worker.ts`) + PostgreSQL 16/17 via `pg-pool.ts` (`withTransaction` pinned `PoolClient`) and `pg-client.ts` / `pg-worker.mjs` (PGlite fallback in non-prod).
- **Database (`server/migrations/001`–`016`):** 16 versioned SQL migrations covering multi-role separation (`framora_migration_owner`, `framora_api`, `framora_worker`, `framora_runner`), Data API lockdown (`005`), MFA crypto (`009`/`010`), plan approvals (`012`), credit ledger (`013`), quarantine (`014`), immutability triggers (`015`), and transaction-pinned tenant RLS (`016`).

---

## 2. Baseline Findings (Phase 0)

| ID | Severity | Location | Evidence | Business / Security Impact | Status |
|---|---|---|---|---|---|
| **LCH-01** | Critical | `server/lib/render-capability.ts:2` | `CLOUD_RENDER_WORKER_CONFIGURED = false`; host `docker=False` | Paid cloud video rendering cannot execute; `/video/render` fails closed `503`. | **BLOCKED** |
| **LCH-02** | Critical | `server/lib/credits.ts:3`, `docs/audit/BACKEND_GAP_MATRIX.md` | `BILLING_COMMERCIAL_CONFIGURED = false`; no payment vendor (`REQ-BE-32`) | Commercial pricing (`COM-01..17`) & payment webhooks unavailable; prod renders fail closed. | **BLOCKED** |
| **LCH-03** | High | Host / `.env` | `NO_.env`; `redis-cli=False`; `clamscan=False`; no `EMAIL_PROVIDER`; no live S3/R2 bucket | Rate limiter/BullMQ (`REDIS_URL`), ClamAV, email verification delivery, and private S3/R2 storage cannot run live. | **BLOCKED** |
| **LCH-04** | Medium | `.github/workflows/ci.yml:54` | CI runs `npm test` (`tests/run.ts`), which throws without `isolated_regression.py` instead of running `tsx --test` + PG16/17 suites | Automated CI pipeline fails or misses modern security/RLS suites. | **OPEN** |
| **LCH-05** | Low | `src/claude-shell/ClaudeCodeShell.tsx:22` | Imports static `./mockData` for shell preview while `/app/studios` uses live API | Potential user confusion if `/` shell is mistaken for live persisted workspace. | **OPEN** |
