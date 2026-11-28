# FRAMORA — Configuration B Final Specification

**Date:** 2026-11-27 | **Budget Ceiling:** ₹5,000/mo | **Estimated Spend:** **₹3,563/mo incl. 18% GST**

| Component | Service & Plan | Region / Limits | Security & Isolation |
|---|---|---|---|
| **API + Worker + Caddy** | Hetzner **CX32** (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB) | EU (`nbg1`/`fsn1`/`hel1`) | Non-root `10001:10001` containers, Caddy auto-HTTPS, API/Worker env separation |
| **PostgreSQL** | **Supabase Pro** (8 GB DB, 7d daily backups, no pause) | `ap-south-1` (Mumbai) | Multi-role (`framora_api`, `framora_worker`, `framora_runner`), `FORCE ROW LEVEL SECURITY` (`016`), `PG_POOL_MAX=20/10` |
| **Redis** | Self-hosted `redis:7-alpine` in `docker-compose.prod.yml` | Internal Docker bridge | `--requirepass`, `--appendonly yes`, `--maxmemory 256mb`, `--maxmemory-policy noeviction` |
| **Malware Scanner** | `clamav/clamav:stable` sidecar (`2048M` RAM limit) | Internal Docker bridge | Fail-closed `503` in prod; `scan_status` + `asset_scan_results` persisted |
| **Object Storage** | **Cloudflare R2** Standard (20 GB planning allocation) | Auto / APAC | Private bucket, `0` egress, presigned URLs only |
| **Email** | **Amazon SES** Essentials (5,000 email planning allocation) | `ap-south-1` / `us-east-1` | Verified domain + SPF + DKIM + DMARC |
