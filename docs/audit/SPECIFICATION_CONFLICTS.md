# SPECIFICATION CONFLICTS REGISTER
## FRAMORA Autonomous Engineering System — Governance & Resolution Ledger

**Document Status:** ACTIVE & AUDITED  
**Specification Precedence Order:**
1. Latest explicitly approved FRAMORA decisions.
2. Current FRAMORA repository requirements and architecture (`PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`).
3. Applicable requirements in the supplied documents (`VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` and `PRODUCTION-READINESS-MASTER-PLAN.txt`).
4. Existing implementation where it does not conflict with approved requirements.

---

### Conflict Matrix

| Conflict ID | Domain | Historical VISTOON Specification | Current FRAMORA Authority | Impact & Code Status | Resolution / Precedence Status |
|---|---|---|---|---|---|
| **CONF-001** | Brand Identity & Product Naming | Product named `VISTOON` across all documents, headings, and copy. | Product canonically named `FRAMORA` (*Where Ideas Become Motion*). | User-facing copy, logo, manifests, meta tags migrated to FRAMORA. Internal DB column and cryptographic AAD retained where migration risk exists. | **RESOLVED by Owner Decision.** FRAMORA is canonical. All user-visible surfaces enforce FRAMORA. |
| **CONF-002** | Design Accent Color | Terracotta / Orange (`#D97757`) specified in 30-Day Plan §4. | Violet (`#6244C5`) selected as primary brand accent in `BRAND_NAMING_DECISION.md`. | [DESIGN.md](../../DESIGN.md) and Tailwind config enforce `#6244C5`. Checked via `npm run design:check`. | **RESOLVED by Owner Decision.** Violet `#6244C5` supersedes terracotta `#D97757`. |
| **CONF-003** | Theme Model (Dark vs Light-only) | External unapproved proposal `../../DESIGN.md` (Rev 2.1) proposed dark theme (`#1F1E1D`). | Repository-local [DESIGN.md](../../DESIGN.md) strictly mandates **Light-Only** UI (Warm cream `#FAF9F6`, charcoal `#262624`, no dark mode). | `check-design.js` rejects `dark:` variants, `--cc-*` variables, and dark theme toggles with exit code 1. | **RESOLVED by Repo Architecture.** Light-only enforced; external Rev 2.1 rejected/blocked. |
| **CONF-004** | Queue & Worker Orchestration | 30-Day Plan suggested choosing between Inngest and BullMQ + Redis. | Authoritative Master Plan & production architecture standardize exclusively on **BullMQ + Redis 7**. | `server/lib/jobs.ts`, `server/lib/render-queue.ts`, and `server/worker.ts` implement BullMQ. Inngest excluded to prevent architectural bloat. | **RESOLVED by Master Plan.** BullMQ + Redis is the sole queue engine. |
| **CONF-005** | Database Engine & Transaction Safety | Supabase / PostgreSQL hosted database. Initial codebase utilized SQLite with sync prepared statements. | PostgreSQL 16 (via Supabase Pro or Embedded PG 16 for tests) with transaction-pinned `SET LOCAL app.current_tenant_id` and `FORCE ROW LEVEL SECURITY`. | Migrations 001-017 enforce PG 16 RLS. Synchronous `db.transaction()` bridge in `server/db.ts` maintained for tests, with async `withTransaction()` on `PoolClient`. | **RESOLVED.** PostgreSQL 16 transaction-pinned RLS is active. |
| **CONF-006** | Payment Gateway Provider | Generic international card processing / Stripe mentioned in draft notes. | **Razorpay** sandbox integration implemented for Indian business compliance (GST invoicing, UPI, NetBanking, Cards). | [server/lib/payments/razorpay.ts](../../server/lib/payments/razorpay.ts), `017_razorpay_orders_sandbox.sql`, and raw-body webhook signature verification. | **RESOLVED.** Razorpay Sandbox verified; live keys blocked until production sign-off. |
| **CONF-007** | Renderer Supply & Licensing | Plan referenced `studio-kit.zip` containing Remotion 4 / PocketSphinx / Pillow. | Forensic recovery revealed `studio-kit.zip` was incomplete (588 node_modules, stub tools). Real deterministic engines exist locally: `vistoon-demo-kit` and `2d-animation-production-studio.zip` (@napi-rs/canvas, no Remotion license needed). | `engine.ts` provides reference execution. Docker sandbox args hardened (`SEC-REN-01`/`02`). Containerized execution required for production. | **MONITORED.** Result C documented: pre-built deterministic engine adapter active; Remotion commercial license avoided. |
| **CONF-008** | Storage Provider Architecture | Local file storage vs S3/R2 object storage. | Cloudflare R2 / S3-compatible private object storage with short-lived pre-signed URLs and 3-phase multipart uploads. | `server/lib/storage/index.ts` with `LocalProvider`, `MinioProvider`, `S3Provider`, and `guard.ts` MIME/magic-byte checks. | **RESOLVED.** S3/R2 provider abstraction verified with emulated and real S3 tests. |
