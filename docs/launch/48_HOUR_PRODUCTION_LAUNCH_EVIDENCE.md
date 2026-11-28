# FRAMORA — 48-Hour Production Launch Evidence Log

**Date:** 2026-11-27  
**Workspace:** `c:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`

## Commands Executed & Observed Outputs

| Category | Command | Exit Code | Observed Result |
|---|---|---|---|
| **Typecheck** | `npm run typecheck` | `0` | `tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json` passed |
| **Build** | `npm run build` | `0` | `vite build` 2178 modules built |
| **Design** | `npm run design:check` | `0` | `0 violations, 20 warnings in 3 files` |
| **Dependency Audit** | `npm audit --omit=dev` | `0` | `found 0 vulnerabilities` |
| **Security Slice** | `npm run test:security` | `0` | `Security slice PASS` |
| **E2E & Reliability** | `npx tsx --test tests/launch-e2e-reliability.test.ts` | `0` | `3 passed, 0 failed` |
| **Backup/Restore Drill** | `npx tsx --test tests/launch-backup-restore-drill.test.ts` | `0` | `1 passed, 0 failed` (`backup=5.16ms`, `RTO=1279.87ms`, `15` migrations verified) |
| **Load Benchmark** | `npx tsx tests/load-benchmark.ts` | `0` | `300 reqs, conc=25, 152.69 RPS, 0 errors, p50=154.14ms, p95=268.69ms, p99=281.25ms, rss=447.5MB` |
| **PG 16 Migration** | `npx tsx tests/step4c-postgres-migration.test.ts` | `0` | `56 passed, 0 failed` |
| **PG 17 Hardening** | `npx tsx tests/step4d-supabase-hardening.test.ts` | `0` | `40 passed, 0 failed` |
| **Core & Security Suites** | `npx tsx --test tests/database-transaction-rls.test.ts ...` (11 suites) | `0` | `41 passed, 0 failed` |
| **Step 2–6 Suites** | `step2`, `step3`, `step4`, `step4b`, `step5`, `step6-storage`, `step6-planning` | `0` | `418 passed, 0 failed, 9 skipped` (`step4b` Docker absent) |
