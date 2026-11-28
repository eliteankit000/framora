# FRAMORA — Configuration B Database & Backup Plan

**Date:** 2026-11-27

- **Primary Database:** Supabase Pro (`$25/mo` ≈ ₹2,508/mo incl. GST) — PostgreSQL 17, 7-day automated daily backups, no inactivity pause.
- **Off-Box Redundancy:** Scheduled daily `pg_dump --format=custom` encrypted with `age` / `gpg` (key stored outside repo in secret manager) uploaded to a dedicated private Cloudflare R2 backup prefix (30-day retention).
- **Verified Restore Drill:** Local PG 16 restore drill (`tests/launch-backup-restore-drill.test.ts`) achieved **1.28 s RTO** with all 15 tracked migrations, `FORCE ROW LEVEL SECURITY` (`016`), and `framora_api` isolation verified.
- **Note:** Supabase PITR (~$100/mo) exceeds the ₹5,000/mo ceiling and is excluded from Configuration B.
