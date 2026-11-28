# FRAMORA — Production Service Dependency Map

**Date:** 2026-11-27

```text
Internet -> Cloudflare DNS/TLS -> Caddy (:443) -> framora-api (:3000)
                                                    ├── PostgreSQL (Supabase Pro: framora_api, PG_POOL_MAX=20, RLS 016)
                                                    ├── Redis 7 (redis://...:6379, AOF, noeviction)
                                                    ├── ClamAV (internal container, 2 GB RAM)
                                                    ├── Cloudflare R2 (private bucket, presigned URLs)
                                                    └── AWS SES (HTTPS API, SPF/DKIM/DMARC)

framora-worker (separate process/container)
  ├── PostgreSQL (Supabase Pro: framora_worker, PG_POOL_MAX=10)
  ├── Redis 7 (BullMQ consumer)
  ├── Docker Sandbox (Dockerfile.sandbox, --network none, non-root 10001)
  └── Cloudflare R2 (private output upload)
```
