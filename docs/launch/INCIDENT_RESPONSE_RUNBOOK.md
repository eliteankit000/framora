# FRAMORA — Incident Response Runbook (Phase 9)

**Date:** 2026-11-27

## 1. Severity Levels
- **SEV-1 (Critical):** Data breach, cross-tenant leakage, DB outage, or auth/MFA bypass. Action: Immediately set `rendersEnabled=false`, `uploadsEnabled=false`, rotate affected `security_epoch` / role passwords, and isolate affected nodes.
- **SEV-2 (High):** Redis outage (`503` rate-limit fail-closed), ClamAV outage (`503` upload fail-closed), or worker crash loop. Action: Verify `runCreditRecoverySweep()` releases stale reservations; restore failed dependency.
- **SEV-3 (Medium):** Single-job render failure or elevated latency. Action: Inspect `render_events` and `X-Request-ID` logs; verify `releaseReservation()` executed.

## 2. Kill Switches
- `settings.rendersEnabled = 'false'` pauses new renders and worker claiming.
- `settings.uploadsEnabled = 'false'` pauses new uploads.
- `server/scripts/admin-break-glass-recovery.ts` handles emergency admin reactivation with single-use hashed tokens + fresh MFA.
