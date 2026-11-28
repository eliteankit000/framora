# FRAMORA — Production Infrastructure & Commercial Readiness Final Report

**Date:** 2026-11-27  
**Budget Ceiling:** ₹5,000 INR / month (recurring infrastructure; payment fees separate)  
**Target:** 10,000 MAU | Paid Commercial Launch  

---

## A. Executive Decision

**`BLOCKED — OWNER COMMERCIAL DECISIONS REQUIRED`** *(and pending owner approval to provision the ₹3,563/mo paid infrastructure stack + supply `studio-kit.zip`)*

1. **Budget & Architecture Feasibility Solved:** A secure, always-on production stack (**Configuration B: Recommended Paid Beta = ₹3,563/mo incl. 18% GST**) fits well under the **₹5,000/mo** ceiling using **Hetzner CX32** (`€6.80/mo` ≈ ₹739/mo incl. GST for API + Worker + Redis 7 + ClamAV + Caddy HTTPS), **Supabase Pro** (`$25/mo` ≈ ₹2,508/mo incl. GST for PG 17 + 7d daily backups), **Cloudflare R2** (~₹151/mo for 20 GB, `0` egress), and **Amazon SES Essentials** (~₹80/mo).
2. **Why Paid Launch Remains Blocked (No Purchases / No Bypass):**
   - **Commercial (`COM-01..17` & `REQ-BE-32`):** Pricing, credit allocations, refund/GST policy, and Razorpay merchant onboarding require explicit owner approval.
   - **Renderer (`REQ-BE-28`):** `studio-kit.zip` is absent from the repository and must be supplied by the owner.
   - **Infrastructure Provisioning:** Owner approval is required before purchasing Hetzner CX32, Supabase Pro, R2, SES, and domain DNS.

---

## B–C. Exact Infrastructure & Budget (Within ₹5,000/mo)

- **Configuration A (Minimum Secure Launch):** **₹3,348/mo** incl. GST (+₹1,652 headroom)
- **Configuration B (Recommended Paid Beta):** **₹3,563/mo** incl. GST (+₹1,437 headroom)
- **Configuration C (10K MAU Preparation):** **₹4,957/mo** incl. GST (+₹43 headroom; adds Upstash Fixed 250MB + 30 GB R2 + 20K SES emails)
- **Payment Processing Fees (Separate):** Razorpay India Standard = **2.0%** domestic / **3.0%** international + **18% GST on fee** (`₹0` setup / `₹0` AMC).
- See [FRAMORA_MONTHLY_COST_MODEL.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/infrastructure/FRAMORA_MONTHLY_COST_MODEL.md) and [PROVIDER_COMPARISON_AND_PRICING.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/infrastructure/PROVIDER_COMPARISON_AND_PRICING.md).

---

## D. Code Changes Made in This Operation

- Created [server/lib/env-schema.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/env-schema.ts): Typed Zod production environment validator (`validateProductionConfig('api' | 'worker')`, enforcing `RUNNER_PRIVATE_KEY` exclusion from API).
- Created [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml): Production multi-container template (Caddy HTTPS, API, Worker, Redis 7 AOF `noeviction`, ClamAV sidecar) for Hetzner CX32.
- Created [tests/env-schema.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/env-schema.test.ts): 3/3 unit tests passing.

---

## E–G. Testing, Infrastructure & Capacity Summary

- **Verification (all exit 0 after final edit):** `npm run typecheck`, `npm run build`, `npm run design:check` (`0 violations, 20 warnings`), `npm audit --omit=dev` (`found 0 vulnerabilities`), `npm run test:security` (`PASS`), `tests/env-schema.test.ts` (3/3 pass).
- **Previously Verified in Launch Suite (no regressions):** PG 16 RLS (`database-transaction-rls` 4/4, `step4c` 56/56), PG 17 (`step4d` 40/40), PG 16 backup/restore drill (`RTO = 1.28s`), HTTP load benchmark (**152.69 RPS, 0% errors, p95 = 268.69ms**).
- **Live External Infra Checks (Not Yet Provisioned):** Live Supabase Pro, live Redis, live ClamAV, live R2, live SES, live Docker render, and live Razorpay webhooks remain **BLOCKED** until owner approves provisioning and commercial decisions.

---

## H–I. Remaining Owner Decisions & Recommendation

1. Approve **Configuration B (₹3,563/mo)** infrastructure provisioning (Hetzner CX32 + Supabase Pro + Cloudflare R2 + AWS SES).
2. Resolve **COM-01 through COM-17** and authorize **Razorpay** integration (`REQ-BE-32`).
3. Supply approved **`studio-kit.zip`** (`REQ-BE-28`) with SHA-256 checksum and license.

*(Operational runbooks maintained in `docs/launch/PRODUCTION_MONITORING_RUNBOOK.md`, `INCIDENT_RESPONSE_RUNBOOK.md`, and `BACKUP_AND_DISASTER_RECOVERY_RUNBOOK.md` without duplication.)*
