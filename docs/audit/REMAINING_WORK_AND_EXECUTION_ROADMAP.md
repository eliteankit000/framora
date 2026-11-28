# FRAMORA — REMAINING WORK & EXECUTION ROADMAP

**Audit Date:** 2026-11-28  
**Planning Standard:** Strict Priority Ranking (P0 Critical -> P1 Core Product -> P2 Beta -> P3 Production Scale)  
**Execution Strategy:** Autonomous Multi-Agent Loop (`NOT_STARTED` -> `READY` -> `IN_PROGRESS` -> `IMPLEMENTED` -> `VERIFIED` -> `ACCEPTED`)

---

## 1. P0: Critical Launch Blockers (Immediate Execution)

These tasks strictly block production deployment and must be resolved first.

### Task P0-1: Execute Database Migration 018
- **Domain:** Database Architecture (`database`)
- **Dependencies:** None (`docs/database/R1_DB_CONTRACT_HANDOFF.md` completed)
- **Technical Scope:**
  - Create `server/migrations/018_r1_contract_hardening.sql`.
  - Add composite foreign keys `(tenant_id, id)` between `render_jobs` and `production_plans` / `plan_revisions`.
  - Grant `SELECT, UPDATE ON credit_reservations TO framora_worker`.
  - Add `dead_letter_retries` column to `render_outbox`.
- **Acceptance Criteria:**
  - `npx tsx tests/r1-db-contract-pg16.test.ts` passes with exit code 0 on PostgreSQL 16.16 without `permission denied` errors.
- **Estimated Effort:** 2 hours.

### Task P0-2: Remediate Corrupted Test File (`r1-backend-security-e2e.test.ts`)
- **Domain:** QA & Testing (`qa`)
- **Dependencies:** None
- **Technical Scope:**
  - Inspect and clean `tests/r1-backend-security-e2e.test.ts` (currently 25,424 null bytes).
  - Scaffold real end-to-end assertions verifying hash-bound approvals, idempotency keys, and render submission.
- **Acceptance Criteria:**
  - `npm run typecheck` (`tsc -p tsconfig.server.json`) completes with exit code 0 and zero TypeScript errors.
- **Estimated Effort:** 1 hour.

### Task P0-3: Align `step4` Test Error String
- **Domain:** Video Renderer & QA (`renderer` / `qa`)
- **Dependencies:** None
- **Technical Scope:**
  - In `tests/step4-admin-style-review.test.ts:340`, update assertion to expect `RENDERING_UNAVAILABLE_MESSAGE` (`"Rendering and test execution are unavailable because cloud rendering workers are not configured."`).
- **Acceptance Criteria:**
  - `npx tsx tests/step4-admin-style-review.test.ts` returns 55 passed, 0 failed (exit code 0).
- **Estimated Effort:** 15 minutes.

### Task P0-4: Provision Configuration B Cloud Worker Infrastructure
- **Domain:** DevOps & Infrastructure (`devops`)
- **Dependencies:** Owner provisioning of Hetzner CX32 VM (₹739/mo)
- **Technical Scope:**
  - Deploy `docker-compose.prod.yml` on Hetzner CX32 instance.
  - Configure Redis 7 container with AOF persistence.
  - Set `CLOUD_RENDER_WORKER_CONFIGURED=true` in worker environment.
- **Acceptance Criteria:**
  - BullMQ consumer connects to Redis; `/api/health` reports `cloudWorkerConfigured: true`.
- **Estimated Effort:** 4 hours.

---

## 2. P1: Core Product Completion (Required for Paid Commercial Beta)

### Task P1-1: Provision Cloudflare R2 & Private Buckets
- **Domain:** DevOps & Storage (`devops`)
- **Dependencies:** Owner Cloudflare account (₹151/mo)
- **Technical Scope:**
  - Create buckets `framora-assets-prod` and `framora-outputs-prod`.
  - Configure CORS, lifecycle abort rules for multipart uploads, and S3 credentials in `.env`.
- **Acceptance Criteria:**
  - `tests/step6-storage-provider.test.ts` passes against real R2 endpoint without emulation.
- **Estimated Effort:** 2 hours.

### Task P1-2: Deploy Host ClamAV Scanner Daemon
- **Domain:** DevSecOps (`security` / `devops`)
- **Dependencies:** Hetzner CX32 deployment
- **Technical Scope:**
  - Run `clamav/clamav:stable` daemon container listening on local socket.
  - Configure `CLAMAV_HOST=127.0.0.1` and `CLAMAV_PORT=3310` in API environment.
- **Acceptance Criteria:**
  - Real-time stream scanning of uploads passes clean files and rejects EICAR test string with HTTP 422.
- **Estimated Effort:** 2 hours.

### Task P1-3: Commercial Pricing Approval & Razorpay Live Credentials
- **Domain:** Billing & Commercial (`backend` / `release-mgr`)
- **Dependencies:** Product owner commercial pricing sign-off (`COM-01..17`)
- **Technical Scope:**
  - Finalize production credit packs and subscription rates.
  - Configure `RAZORPAY_KEY_ID` (`rzp_live_*`) and webhook secret in production.
  - Flip `BILLING_COMMERCIAL_CONFIGURED=true` in `server/lib/credits.ts`.
- **Acceptance Criteria:**
  - Real payment order creation and webhook capture verified in production mode.
- **Estimated Effort:** 3 hours.

### Task P1-4: AWS SES Production Email Verification
- **Domain:** Backend & Communications (`backend`)
- **Dependencies:** Owner AWS account (₹80/mo)
- **Technical Scope:**
  - Verify `framora.ai` domain in AWS SES; configure DKIM and SPF DNS records.
  - Enable SES transport in `server/lib/email-delivery.ts`.
- **Acceptance Criteria:**
  - New user sign-up receives real email verification link; unverified users cannot mutate projects.
- **Estimated Effort:** 3 hours.

### Task P1-5: Fix Asset Selection in `tests/ui04-complete-e2e.test.ts`
- **Domain:** QA & Testing (`qa`)
- **Dependencies:** None
- **Technical Scope:**
  - In `tests/ui04-complete-e2e.test.ts` Step 6, upload and select reference asset before clicking `Analyse reference`.
- **Acceptance Criteria:**
  - `npx tsx tests/ui04-complete-e2e.test.ts` completes all steps cleanly with exit code 0.
- **Estimated Effort:** 30 minutes.

---

## 3. P2: Controlled Beta Features & Experience

### Task P2-1: Import Recoverable Style Packages into Admin Catalog
- **Domain:** Renderer & Admin (`renderer`)
- **Dependencies:** Admin console access
- **Technical Scope:**
  - Ingest `2d-animation-production-studio.zip` and Remotion animation templates via `/api/admin/skills`.
  - Execute automated static inspection, compile style adapters, and transition to `PUBLISHED`.
- **Acceptance Criteria:**
  - At least 3 verified animation styles appear in `/app/library` with 9:16 video previews.
- **Estimated Effort:** 4 hours.

### Task P2-2: Manual Screen-Reader Assistive Technology Audit
- **Domain:** Frontend & Accessibility (`frontend`)
- **Dependencies:** Windows / macOS test environments
- **Technical Scope:**
  - Perform manual keyboard and screen-reader walkthroughs using NVDA (Windows) and VoiceOver (macOS).
  - Validate live announcements on toasts, modals, and upload progress bars.
- **Acceptance Criteria:**
  - WCAG 2.2 AA manual verification checklist completed and documented.
- **Estimated Effort:** 6 hours.

### Task P2-3: Render Completion Email Notifications
- **Domain:** Backend (`backend`)
- **Dependencies:** Task P1-4 (AWS SES)
- **Technical Scope:**
  - When worker marks render job `completed`, trigger transactional notification email with direct link to download MP4.
- **Acceptance Criteria:**
  - Email delivered within 30 seconds of render QA verification.
- **Estimated Effort:** 2 hours.

---

## 4. P3: Production Scale & Optimization

### Task P3-1: Vite Bundle Optimization & Dynamic Code-Splitting
- **Domain:** Frontend (`frontend`)
- **Dependencies:** None
- **Technical Scope:**
  - Implement `React.lazy()` dynamic imports for studio routes (`ScriptStudio`, `DnaAnalyzer`, `ReferenceStudio`, `VideoStudio`, `Admin`).
  - Configure `build.rollupOptions.output.manualChunks` to split vendor libraries (`lucide-react`, `playwright-core` stubs).
- **Acceptance Criteria:**
  - Main bundle chunk size drops from 546 kB to under 250 kB.
- **Estimated Effort:** 3 hours.

### Task P3-2: Third-Party Security Penetration Test
- **Domain:** Security & Compliance (`security`)
- **Dependencies:** Live staging environment
- **Technical Scope:**
  - Engage external penetration testing team to execute black-box and grey-box attack simulations.
- **Acceptance Criteria:**
  - Formal CREST/OWASP penetration test report with zero critical or high vulnerabilities.
- **Estimated Effort:** 2 weeks (external timeline).

### Task P3-3: Automated GitHub Actions CI/CD Pipeline
- **Domain:** DevOps (`devops`)
- **Dependencies:** Production server deployment
- **Technical Scope:**
  - Create `.github/workflows/ci.yml` running `typecheck`, `design:check`, `build`, and `test:security` on every PR.
  - Create CD workflow for zero-downtime rolling container updates on Hetzner CX32.
- **Acceptance Criteria:**
  - Automated build and test pass triggers clean SSH deploy without dropping active sessions.
- **Estimated Effort:** 5 hours.
