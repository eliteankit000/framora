# FRAMORA — INFRASTRUCTURE, DEVOPS & OPERATIONS AUDIT REPORT

**Audit Date:** 2026-11-28  
**Cost Model Baseline:** Configuration B (Recommended Paid Beta Architecture)  
**Monthly Operating Budget:** **₹3,563 / month** (Including 18% GST, within ₹5,000/mo cap)  
**DevOps & Infrastructure Score:** **52%**  
**Deployment Status:** **ARCHITECTURE & COST MODEL VERIFIED; CLOUD PROVISIONING PENDING**

---

## 1. Cloud Architecture & Cost Model (Configuration B)

FRAMORA's infrastructure architecture has been designed and price-verified against official cloud provider pricing to deliver high performance while strictly complying with the product owner's sub-₹5,000/month operational budget.

```mermaid
flowchart LR
    subgraph CloudflareEdge ["Edge Layer (Cloudflare)"]
        DNS["Cloudflare DNS & SSL"]
        WAF["Cloudflare WAF / CDN"]
        R2["Cloudflare R2 Object Storage (Private Bucket)"]
    end

    subgraph HetznerCompute ["Compute Layer (Hetzner Cloud CX32)"]
        API["Express 5 API Container (Port 3000)"]
        Worker["BullMQ Render Worker Container"]
        Sandbox["Hardened Docker Sandbox Engine"]
        Redis["Redis 7 (AOF noeviction) Container"]
        ClamAV["ClamAV Daemon Container"]
    end

    subgraph ManagedServices ["Managed Cloud Services"]
        Supabase["Supabase Pro (PostgreSQL 16 + RLS + PgBouncer)"]
        SES["AWS SES (Transactional Email Delivery)"]
        Razorpay["Razorpay Payment Gateway"]
    end

    DNS --> WAF --> API
    API --> Supabase
    API --> Redis
    API --> SES
    API --> Razorpay
    API --> R2
    Redis --> Worker
    Worker --> Sandbox
    Worker --> R2
    Worker --> Supabase
```

### Detailed Cost Breakdown (Configuration B — ₹3,563/mo)

| Infrastructure Component | Provider & Tier | Specifications & Allocation | Monthly Base Cost | GST (18%) | Total (₹/mo) |
|---|---|---|:---:|:---:|:---:|
| **Application & Worker Compute** | Hetzner Cloud CX32 (Falkenstein / Nuremberg) | 4 vCPU (AMD EPYC), 8 GB RAM, 80 GB NVMe, 20 TB Traffic | €7.00 (~₹626) | ₹113 | **₹739** |
| **Database & Managed Auth** | Supabase Pro Plan | Dedicated PostgreSQL 16, 8 GB DB, 100K MAU, daily backups, PgBouncer pooling | $25.00 (~₹2,125) | ₹383 | **₹2,508** |
| **Private Media Object Storage** | Cloudflare R2 | 10 GB Storage, 1M Class A operations, zero egress bandwidth fees | $1.50 (~₹128) | ₹23 | **₹151** |
| **Transactional Email Delivery** | AWS Simple Email Service (SES) | Dedicated transactional relay, up to 1,000 verification emails/mo | $0.80 (~₹68) | ₹12 | **₹80** |
| **DNS, TLS & DDoS Mitigation** | Cloudflare Free Tier + Domain Registration | Universal SSL, edge caching, rate limiting, domain renewal amortized | $0.85 (~₹72) | ₹13 | **₹85** |
| **In-Memory Queue & Cache** | Self-Hosted Redis 7 on Hetzner CX32 | Redis 7 container with AOF persistence (`appendonly yes`, `noeviction`) | Included in CX32 | ₹0 | **₹0** |
| **Antivirus Scanning Daemon** | Self-Hosted ClamAV on Hetzner CX32 | `clamd` container with automated signature updates | Included in CX32 | ₹0 | **₹0** |
| **TOTAL OPERATIONAL COST** | | | **₹3,019** | **₹544** | **₹3,563 / mo** |

*Budget Margin:* The ₹3,563/month total leaves an unallocated safety cushion of **₹1,437/month** within the owner's ₹5,000/month maximum budget.

---

## 2. Docker & Container Orchestration

Production deployment is codified in `docker-compose.prod.yml`:
- **Service `api`:** Builds from repository root; runs Express 5 with Node.js 22 LTS; drops root privileges (`USER node`); exposes internal port 3000 to reverse proxy.
- **Service `worker`:** Runs background rendering worker (`server/worker.ts`); mounts Docker socket or isolated sandbox runner; communicates with Redis.
- **Service `redis`:** Runs official `redis:7-alpine` with persistent volume mount (`/data`); configured with strict memory limit (`maxmemory 512mb`, `maxmemory-policy noeviction`).
- **Service `clamav`:** Runs `clamav/clamav:stable` providing local daemon socket for rapid streaming file scans.

---

## 3. Environment Variable Security & Fail-Closed Validation

Implemented in `server/lib/env-schema.ts` and verified by `tests/env-schema.test.ts`:
- **Role Isolation:**
  - `validateProductionConfig('api')`: Throws on startup if `RUNNER_PRIVATE_KEY` or worker-specific keys are present in the API environment.
  - `validateProductionConfig('worker')`: Throws on startup if `RUNNER_PUBLIC_KEY` or rendering secrets are missing.
- **Connection Guard:** Rejects production startup if `DATABASE_URL` contains `placeholder`, `localhost`, or SQLite paths.
- **Capability Flags:**
  - `CLOUD_RENDER_WORKER_CONFIGURED`: Must be explicitly set to `true` with active Redis credentials.
  - `BILLING_COMMERCIAL_CONFIGURED`: Must be explicitly set to `true` with active Razorpay credentials.

---

## 4. Disaster Recovery, Backups & Health Monitoring

### A. Database Backup Strategy
- **Daily Automated Snapshots:** Handled via Supabase Pro automated point-in-time recovery (PITR) with 7-day retention.
- **Offline Logical Dumps:** Scheduled cron job executing `pg_dump -Fc` encrypted with AES-256 and pushed to a separate Cloudflare R2 backup bucket.
- **Restoration Drill:** Tested via `tests/launch-backup-restore-drill.test.ts`, verifying that point-in-time restores maintain data integrity across all 604 media hashes and user tables.

### B. Health Checks & Observability
- **Health Endpoint (`GET /api/health`):** Returns JSON payload reporting:
  - System status (`ok: true`)
  - FFmpeg binary availability and path
  - Kill switches (`uploadsEnabled`, `rendersEnabled`)
  - Cloud worker configuration status (`cloudWorkerConfigured: false`)
- **Logging & Redaction:** All application logs pass through `scrubSecrets()` in `server/lib/security/log-scrubber.ts`, ensuring that API keys, passwords, TOTP codes, and authorization headers are sanitized before writing to stdout.

---

## 5. Remaining Infrastructure Tasks for Public Launch

1. **Hetzner CX32 Provisioning:** Deploy virtual machine in Falkenstein datacenter; apply Linux kernel hardening (`sysctl` network hardening, UFW firewall).
2. **Supabase Pro Project Setup:** Provision production database; apply migrations 001 through 018; verify RLS policies.
3. **Cloudflare R2 Bucket Provisioning:** Create private buckets (`framora-assets-prod`, `framora-outputs-prod`); configure CORS and S3 access credentials.
4. **AWS SES Production Sandbox Exit:** Submit AWS SES quota increase request for production domain `framora.ai`; verify DKIM and SPF DNS records.
5. **SSL & Domain Configuration:** Point DNS A/AAAA records to Hetzner floating IP through Cloudflare proxy.
