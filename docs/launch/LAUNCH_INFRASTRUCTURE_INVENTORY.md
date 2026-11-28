# FRAMORA — Launch Infrastructure Inventory (Phase 0)

**Date:** 2026-11-27  
**Note:** No `.env` file exists in workspace; no secret values were read or printed.

| Component | Configured / Available on Host? | Target / Reference in Repo | Status |
|---|---|---|---|
| **Node.js Runtime** | Yes (`v24.22.1`) | `package.json` | **AVAILABLE** |
| **PostgreSQL 16 (Embedded)** | Yes (`@embedded-postgres/windows-x64` 16.16) | `tests/step4c`, `tests/database-transaction-rls.test.ts` | **AVAILABLE (Test Only)** |
| **PostgreSQL 17 (Supabase Test)** | Yes (allowlisted test project `fhspfmavefmcxvcisjow`) | `tests/step4d-supabase-hardening.test.ts` | **AVAILABLE (Test Only)** |
| **Docker Engine** | **No** (`docker=False`) | `Dockerfile.sandbox`, `docker-compose.yml` | **MISSING / BLOCKED** |
| **Redis Server** | **No** (`redis-cli=False`, `REDIS_URL` unset) | `server/lib/rate-limiter.ts`, `render-queue.ts` | **MISSING / BLOCKED** |
| **ClamAV (`clamscan`)** | **No** (`clamscan=False`) | `server/lib/malware-scanner.ts` | **MISSING / BLOCKED** |
| **Object Storage (S3/R2)** | **No** (in-process MinIO/S3 test helper only) | `server/lib/storage/index.ts` | **MISSING / BLOCKED** |
| **Email Provider** | **No** (`EMAIL_PROVIDER` unset) | `server/routes/auth.ts` | **MISSING / BLOCKED** |
| **Payment Provider** | **No** (`BILLING_COMMERCIAL_CONFIGURED=false`) | `server/lib/credits.ts` | **MISSING / BLOCKED** |
| **FFmpeg / Python** | Yes (`ffmpeg=True`, `python=True`) | `server/lib/media.ts`, `server/engine/py/*` | **AVAILABLE (Local Dev)** |
