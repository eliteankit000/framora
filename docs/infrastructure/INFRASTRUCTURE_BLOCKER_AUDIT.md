# FRAMORA — Infrastructure Blocker Audit (Phase A)

**Date:** 2026-11-27  
**Budget Ceiling:** ₹5,000 INR / month (recurring infrastructure)

| ID | Blocker | Evidence | Impact | Proposed Fix | Verification Criteria |
|---|---|---|---|---|---|
| **INF-01** | No Linux/Docker worker host | `docker=False` on host; `CLOUD_RENDER_WORKER_CONFIGURED=false` | Cloud video rendering disabled (`503`) | Provision Hetzner CX32 (4 vCPU, 8 GB RAM) + `docker-compose.prod.yml` | `step4b` 65/65 (0 skipped) + 1 real render QA pass |
| **INF-02** | Missing `studio-kit.zip` (`REQ-BE-28`) | Referenced in `SYSTEM_DESIGN.md:178`; absent from repo | Prebuilt studio renderer bundle unavailable | Owner supplies approved `studio-kit.zip` with SHA-256 checksum & license | Admin ZIP inspection + sandbox verification |
| **INF-03** | No live Redis (`REDIS_URL`) | `redis-cli=False`, `REDIS_URL` unset | Prod rate limiter & BullMQ fail closed (`503`) | Run `redis:7-alpine` (`--appendonly yes --maxmemory-policy noeviction`) on CX32 or Upstash Fixed | Live Redis Lua `EVAL` + BullMQ job test |
| **INF-04** | No live ClamAV (`clamscan`) | `clamscan=False` | Prod uploads fail closed (`503`) | Run `clamav/clamav:stable` sidecar (2 GB RAM) in `docker-compose.prod.yml` | EICAR + clean file scan via live `clamd`/`clamscan` |
| **INF-05** | No production email provider | `EMAIL_PROVIDER` unset | Verification/reset emails fail closed (`503`) | Configure AWS SES Essentials (`$0.16/1K`) + SPF/DKIM/DMARC | Live verification & reset email delivery |
| **INF-06** | No live S3/R2 bucket | `S3_ENDPOINT`/`S3_BUCKET` unset | `LocalStorageProvider` blocked in prod | Provision Cloudflare R2 private bucket (10 GB free) | Live presigned PUT/GET & cross-tenant 404 |
| **INF-07** | Free PG lacks backups/PITR | Free Supabase pauses & has no daily backups | Unacceptable data loss risk | Upgrade to Supabase Pro ($25/mo, daily 7d backups) | Isolated restore drill against Supabase Pro |
| **INF-08** | `COM-01..17` & Payment Vendor (`REQ-BE-32`) | `BILLING_COMMERCIAL_CONFIGURED=false` | Paid subscriptions/top-ups blocked | Owner approves `COM-01..17` + Razorpay/Stripe integration | Signed webhook + idempotent credit grant test |
