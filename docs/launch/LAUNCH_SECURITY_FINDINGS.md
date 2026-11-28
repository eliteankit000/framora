# FRAMORA — Launch Security Findings (Phase 0)

**Date:** 2026-11-27  
**Baseline:** OWASP ASVS Level 2 + [BACKEND_SECURITY_FINDINGS.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/BACKEND_SECURITY_FINDINGS.md)

| ID | Severity | Location | Evidence | Business / Security Impact | Recommended Correction | Verification Method | Status |
|---|---|---|---|---|---|---|---|
| **SEC-L01** | High | Host / `server/lib/malware-scanner.ts` | `clamscan=False` on host; production fails closed (`503`) | Uploads cannot be scanned in production without ClamAV | Provision ClamAV sidecar/daemon on Linux worker/API host | EICAR + live `clamscan` test | **BLOCKED** |
| **SEC-L02** | High | Host / `server/lib/rate-limiter.ts` | `redis-cli=False`; production fails closed (`503`) | API rate limits & BullMQ cannot run live in prod | Provision TLS-authenticated Redis instance (`REDIS_URL`) | Live Redis Lua `EVAL` test | **BLOCKED** |
| **SEC-L03** | High | `server/lib/sandbox/sandbox-runner.ts` | `docker=False` on Windows host (`step4b` 9 tests skipped) | Untrusted skill/render container isolation unverified at runtime | Provision Linux Docker host (`--network none --read-only`) | `step4b` 65/65 with 0 skipped | **BLOCKED** |
| **SEC-L04** | High | `server/routes/auth.ts`, `EMAIL_PROVIDER` | `EMAIL_PROVIDER` unset; verification delivery fails closed `503` | Users cannot verify emails in prod (`requireVerifiedEmail` blocks mutations) | Configure `EMAIL_PROVIDER` + SPF/DKIM/DMARC | Live verification token delivery | **BLOCKED** |
| **SEC-L05** | Medium | `server/lib/pg-pool.ts`, `016` | Shared `framora_api` role uses custom GUC `app.tenant_id` | Compromised SQL injection could call `set_config` | Maintain strict parameterized SQL (`$1,$2`) across all routes | Code audit + `database-transaction-rls.test.ts` | **VERIFIED (Residual Risk Documented)** |
| **SEC-L06** | Info | `server/index.ts` | `NODE_ENV=production` intentionally blocked until gates pass | Prevents accidental unsafe production boot | Keep guard enabled until all release gates pass | Startup guard tests | **VERIFIED** |
