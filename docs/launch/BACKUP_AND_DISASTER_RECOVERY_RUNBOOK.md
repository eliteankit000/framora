# FRAMORA — Backup & Disaster Recovery Runbook (Phase 9)

**Date:** 2026-11-27

## 1. Recovery Objectives & Drill Evidence
- **Measured Local Restore RTO:** **1.28 s** (`launch-backup-restore-drill.test.ts` on Embedded PG 16).
- **Free-Tier RPO Reality:** Free-tier PostgreSQL plans lack automated PITR/daily backups (effective RPO = up to 24h via external `pg_dump` or total loss between dumps). Production launch requires managed PostgreSQL with automated daily backups + WAL PITR (target RPO <= 5 min).

## 2. Restore Procedure (Non-Destructive)
1. Provision clean target database owned by `framora_migration_owner`.
2. Restore schema, roles (`framora_api`, `framora_worker`, `framora_runner`), RLS policies (`016`), triggers (`002`, `015`), and data.
3. Verify `schema_migrations` matches `001`–`016`, `relforcerowsecurity = true` on tenant tables, and `framora_api` missing-context query returns `0` rows before switching traffic.
