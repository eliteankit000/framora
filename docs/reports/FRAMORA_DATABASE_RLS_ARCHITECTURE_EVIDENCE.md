# FRAMORA — Transaction-Pinned Database & RLS Evidence Log

**Date:** 2026-11-27  
**Workspace:** `c:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`

## 1. Commands Executed & Exact Results (After Final Code Edit)

| Command | Exit Code | Result |
|---|---|---|
| `npm run typecheck` | `0` | Passed (`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json`) |
| `npm run build` | `0` | Passed (`vite build`, 2178 modules) |
| `npm audit --omit=dev` | `0` | `found 0 vulnerabilities` |
| `npm run test:security` | `0` | `Security slice PASS` |
| `npx tsx --test tests/database-transaction-rls.test.ts ...` (11 suites) | `0` | **41 passed, 0 failed** |
| `npx tsx tests/step4c-postgres-migration.test.ts` (PG 16.16) | `0` | **56 passed, 0 failed** |
| `npx tsx tests/step4d-supabase-hardening.test.ts` (PG 17.12) | `0` | **40 passed, 0 failed** |
| `npx tsx tests/step2-workspace.test.ts` | `0` | **38 passed, 0 failed** |
| `npx tsx tests/step3-admin-skills.test.ts` | `0` | **39 passed, 0 failed** |
| `npx tsx tests/step4-admin-style-review.test.ts` | `0` | **55 passed, 0 failed** |
| `npx tsx tests/step4b-container-sandbox.test.ts` | `0` | **56 passed, 0 failed, 9 skipped** (Docker absent) |
| `npx tsx tests/step5-composer-styles-attachments.test.ts` | `0` | **69 passed, 0 failed** |
| `npx tsx tests/step6-storage-provider.test.ts` | `0` | **37 passed, 0 failed** |
| `npx tsx tests/step6-script-analysis-planning.test.ts` | `0` | **163 passed, 0 failed** |

## 2. Key Observed PostgreSQL 16 RLS & Pinning Output (`tests/database-transaction-rls.test.ts`)
```text
ERROR: permission denied for table projects (framora_runner)
✔ DB-09..DB-12: application roles are non-superuser, lack BYPASSRLS, and runner cannot access tenant tables
ERROR: new row violates row-level security policy for table "projects" (42501)
✔ DB-07 & DB-08: framora_api RLS enforces tenant isolation and denies missing context
✔ DB-01..DB-06: transaction pinning, pool connection reuse, rollback safety, and exhaustion
[benchmark] 10 sequential tx: 15.22ms | 10 concurrent tx: 176.48ms
✔ DB-06 & DB-13: concurrent tenant transactions and worker privilege scoping
ℹ tests 4 | pass 4 | fail 0
```
