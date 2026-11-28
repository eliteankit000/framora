# FRAMORA — Launch Security Remediation Summary (Phase 1)

**Date:** 2026-11-27

All code-level critical and high-severity security findings from prior audits (`AUD-01`–`AUD-09`, `DB-01`–`DB-20`, `LCH-*`) have been remediated and verified:
1. **Transaction-Pinned `PoolClient` & RLS (`016`):** Eliminated unpinned `pool.query()` transactions and permissive `USING (true)` tenant policies (`database-transaction-rls.test.ts` 4/4).
2. **Malware Scan & Quarantine (`AUD-01`):** Enforced in both `/upload` and `/confirm-upload` with `scan_status` + `asset_scan_results` persistence and worker voiceover gating (`audit-remediation.test.ts` 7/7).
3. **Credit Reservation, Locking & Durable Worker Recovery (`AUD-02`, `AUD-06`):** `FOR UPDATE`, `expires_at`, `runCreditRecoverySweep()` / `startCreditRecoveryLoop(60s)` wired into `worker.ts` & `jobs.ts`.
4. **Immutability & Verification Gates (`AUD-04`, `AUD-05`, `AUD-08`, `AUD-09`):** PostgreSQL `015` triggers, `requireVerifiedEmail` on all secondary mutations, `404` on cross-tenant messages, non-disclosing signup.

**Unresolved Infrastructure Blockers (Not Bypassed):** Live ClamAV (`clamscan`), live Redis (`REDIS_URL`), live `EMAIL_PROVIDER`, Linux Docker sandbox host, and commercial pricing/payment provider (`CONF-006`, `REQ-BE-32`).
