# FRAMORA — Docker & Worker Configuration Review

**Date:** 2026-11-27  
**Files:** [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml), [docker/Dockerfile.app](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker/Dockerfile.app), [Dockerfile.sandbox](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/Dockerfile.sandbox)

- **Host Allocation (CX32: 8 GB RAM, 4 vCPU):** `api` (1024M) + `worker` (2048M) + `clamav` (2048M) + `redis` (256M) + `caddy` (~128M) = **~5.45 GB allocated** out of 8 GB RAM, leaving ~2.55 GB OS/page-cache headroom.
- **Security Controls:** Non-root `10001:10001` in both `Dockerfile.app` and `Dockerfile.sandbox`; `framora_internal` bridge (`internal: true`); no Docker socket mounted in `api` or `worker`; `RUNNER_PRIVATE_KEY` excluded from `api`.
- **Concurrency Limit:** Safe render concurrency on 1 CX32 is **1–2 concurrent jobs** to prevent CPU/RAM contention with ClamAV and API.
