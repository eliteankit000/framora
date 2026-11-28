# FRAMORA — Reliability, Backup & Recovery Report (Phases 4 & 8)

**Date:** 2026-11-27

## 1. Isolated PostgreSQL 16 Backup & Restore Drill (Phase 4)
- **Test:** [launch-backup-restore-drill.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/launch-backup-restore-drill.test.ts) (Exit `0`, 1/1 passed)
- **Measured Metrics:**
  - Logical Backup Time (schema + data snapshot): **5.16 ms**
  - Restore Time (**Measured RTO** into fresh `framora_drill_dst`): **1,279.87 ms** (~1.28 s)
  - **RPO:** In this local snapshot drill, RPO = 0 (clean quiesced snapshot); **on Free-tier Supabase**, automated daily backups & PITR are **unavailable** (effective RPO = up to 24h with manual `pg_dump` cron, or total data loss between manual dumps).
  - **Verified Post-Restore:** All 15 tracked migrations (`002`–`016`), user/project/credit records, `FORCE ROW LEVEL SECURITY` on `projects`, `credit_accounts`, `plan_revisions`, and `framora_api` missing-context denial (`0` rows).

## 2. Failure & Recovery Scenarios (Phase 8)
- **Redis Unavailable (`NODE_ENV=production`):** `createApiRateLimiter` throws synchronously (`REDIS_URL` required); no insecure in-memory fallback.
- **ClamAV Unavailable (`NODE_ENV=production`):** `scanBufferForMalware` returns `scan_failed` -> HTTP `503` (never marks infected/unscanned files `clean`).
- **Credit Reservation Expiry & Settlement Race:** `runCreditRecoverySweep()` recovers expired reservations idempotently (2nd sweep = `0`), preserves concurrently settled reservations, and rejects late `settleReservation()` on released reservations (`audit-remediation.test.ts`, `launch-e2e-reliability.test.ts`).
- **DB Pool Exhaustion & Rollback:** `max=1` pool timeout (`250ms`) fails cleanly without leaking `PoolClient` or `app.tenant_id` (`database-transaction-rls.test.ts`).
