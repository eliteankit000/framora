# FRAMORA — Free-Tier Infrastructure Feasibility Matrix (Phase 3)

**Date:** 2026-11-27  
**Target:** 10,000 MAU | Enterprise Launch Controls | Free-Only Budget

| Category | Provider | Plan | Verified Free Limits | FRAMORA Requirement | Availability / Backup | Decision | Minimum Required Upgrade |
|---|---|---|---|---|---|---|---|
| **PostgreSQL** | Supabase | Free | 500 MB DB, ~60 direct / 200 pooled conns, pauses after 7 days inactivity, **no PITR / no daily backups** | >= 2–5 GB, 30+ conns, 24/7 uptime, automated daily backup + PITR | No SLA; no automated backups | **FAIL / BLOCKED** | Supabase Pro (\$25/mo) or managed PG with daily backups + no pause |
| **App Hosting** | Render / Fly / Railway | Free | Spins down on idle (cold starts), 512 MB RAM, ephemeral disk | Always-on API + Worker, >= 1 GB RAM, zero cold-start timeouts | No SLA | **FAIL / BLOCKED** | Always-on container/VM (\$7–\$20/mo) |
| **Redis** | Upstash / Redis Cloud | Free | 256 MB–30 MB RAM, 10K–500K cmds/day | TLS Redis for rate limiting + BullMQ queues (~50K+ cmds/day at 10K MAU) | Best-effort | **PARTIAL / BLOCKED** | Paid Upstash/Redis (\$10/mo) for durable persistence & cmd volume |
| **Object Storage** | Cloudflare R2 | Free | 10 GB storage, 1M Class A / 10M Class B ops/mo, 0 egress | Private bucket, presigned URLs, >= 20–100 GB for video assets/outputs | High durability | **PASS (Beta)** / **CAP RISK (10K MAU)** | Pay-as-you-go R2 above 10 GB (\$0.015/GB-mo) |
| **Render Workers** | None (Free) | N/A | **No free Linux Docker worker** with FFmpeg/Python + `--network none` + 2+ vCPU / 2+ GB RAM | Isolated Docker sandbox worker for FFmpeg/Python rendering | None | **FAIL / BLOCKED** | Dedicated Linux Docker VM/Worker (\$12–\$25/mo) |
| **Malware Scan** | ClamAV | Self-hosted | Requires >= 1.5–2 GB RAM for `clamd` virus DB | Always-on `clamscan`/`clamd` sidecar | N/A | **FAIL / BLOCKED** | 2 GB+ RAM worker/sidecar container |
| **Email** | Resend | Free | 3,000 emails/mo, 100/day, 1 domain | Verification + password reset at 10K MAU (>100/day peaks) | Best-effort | **PARTIAL / BLOCKED** | Resend Pro (\$20/mo) for >100/day |
| **Payments** | Stripe / Razorpay | Pay-per-tx | Transaction fees only (no monthly fee), requires `COM-01..17` + KYC | Signed webhooks + idempotent credit grants | Vendor SLA | **BLOCKED (Commercial)** | Owner approval of `COM-01..17` + merchant account |
| **Observability** | Sentry / BetterStack | Free | Limited log retention (1–3 days), 5K errors/mo | Structured logs + alert delivery + audit retention | Best-effort | **PARTIAL** | Paid log/alert tier for 30d+ retention |

**Conclusion:** Free-only infrastructure **cannot** support 10,000 MAU or enterprise launch controls (no automated DB backups/PITR, no Docker rendering worker, insufficient RAM for ClamAV, and daily email/command caps).
