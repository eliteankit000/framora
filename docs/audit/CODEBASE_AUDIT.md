# CODEBASE AUDIT — FRAMORA SAAS APPLICATION
## Full Repository Inspection & Baseline Technical State

**Audit Date:** 2026-11-28  
**Auditor:** FRAMORA Autonomous Engineering System (Principal Software Architect, Security Engineer, QA Engineer)  
**Repository Branch:** `main` (commit `e1d7ca6`)  
**Active Baseline:** React 19 + TypeScript + Express 5 + PostgreSQL 16 + BullMQ + Docker Sandbox  

---

### 1. Executive Summary & Architecture Topology
The FRAMORA codebase is a cloud-based video production SaaS application enabling creators to transform ideas, transcripts, and voiceovers into deterministic animation videos.
- **Frontend Layer:** React 19, TypeScript, React Router 7, Tailwind CSS, Lucide icons. Enforces strict light-only Claude-inspired UI (`#FAF9F6` background, `#6244C5` violet accent).
- **Backend API Layer:** Node.js Express 5 server mounted at port 3000 (`server/index.ts`). Features Zod schema validation, CSRF origin checking (`sameOriginGuard`), correlation IDs (`X-Request-ID`), scrypt authentication, encrypted MFA (AES-256-GCM), and rate limiting.
- **Database & Storage:** PostgreSQL 16 with Row-Level Security (`FORCE ROW LEVEL SECURITY`) and transaction-pinned tenant context (`SET LOCAL app.current_tenant_id`). Private object storage using S3/R2 with 3-phase chunked upload quarantine.
- **Queue & Worker:** BullMQ + Redis 7 queue (`server/worker.ts`, `server/lib/jobs.ts`). Transactional outbox pattern (`render_outbox`), heartbeats, and fail-closed isolation.
- **Video Renderer Engine:** Deterministic cloud rendering adapter (`engine.ts`), Remotion compositions, forced alignment, and FFmpeg mastering (-14 LUFS, -1 dBTP).

---

### 2. File & Directory Inventory

| Directory / File | Subsystem | Responsibility & Technical Characteristics |
|---|---|---|
| `server/index.ts` | Backend API | Express 5 HTTP server, security headers, CORS, raw-body webhook mounts, fail-closed production guards. |
| `server/db.ts` | Database | Dual-bridge DB interface: async `withTransaction()` on `pg.PoolClient` + sync SQLite/PGlite bridge for tests. |
| `server/lib/auth.ts` | Security | Scrypt password hashing, session issuance, security epoch tracking, admin recovery tokens. |
| `server/lib/security/mfa-crypto.ts` | Security | Encrypted TOTP secrets (AES-256-GCM, AAD, 2^20 nonce quota, CAS replay protection). |
| `server/lib/pg-pool.ts` | Database | PostgreSQL connection pool with transaction-pinned `FORCE ROW LEVEL SECURITY`. |
| `server/lib/jobs.ts` | Queue & Worker | BullMQ job submission, rendering dispatch, progress updates, and container sandbox invocation. |
| `server/lib/engine.ts` | Video Engine | Deterministic rendering adapter, timeline compilation (`timeline.json`), voiceover alignment, and audio mixing. |
| `server/lib/sandbox/sandbox-runner.ts` | Sandbox | Hardened containerized execution (`--cap-drop ALL`, `--network none`, `--read-only`, no host mounts). |
| `server/lib/media-probe-worker.ts` | Video & Security | Shell-free Docker ffprobe container probe with path traversal guards. |
| `server/lib/storage/` | Storage | Private object storage (`LocalProvider`, `MinioProvider`, `S3Provider`), quarantine, and magic-byte checks. |
| `server/lib/credits.ts` | Billing | Double-entry append-only credit ledger and balance reservation tracking. |
| `server/lib/payments/razorpay.ts` | Billing | Razorpay sandbox order creation, payment capture, and raw-body webhook HMAC-SHA256 verification. |
| `src/App.tsx` | Frontend | React Router 7 canonical routes: `/`, `/app/chat`, `/app/studios/*`, and admin access guards. |
| `src/components/AppShell.tsx` | Frontend | Transforming responsive navigation shell, skip link, accessible dialog drawer, single `<h1>`. |
| `src/components/ui.tsx` | Frontend | Accessible UI primitives: `Modal`, `Dropdown`, `Tabs`, `Field`, `Input`, `useDialogA11y` focus traps. |
| `src/pages/` | Frontend | Core studio pages: `ScriptStudio`, `DnaAnalyzer`, `ReferenceStudio`, `VideoStudio`, `RenderQueue`, `Admin`. |
| `scripts/check-design.js` | Governance | Design token validator scanning active UI files, enforcing `#FAF9F6`/`#6244C5` and rejecting dark mode. |

---

### 3. Verification & Build Quality Baseline
- `npm run typecheck`: **EXIT 0** (0 errors across `tsconfig.json` and `tsconfig.server.json`).
- `npm run design:check`: **EXIT 0** (0 violations, 0 warnings across 28 active files).
- `npm run build`: **EXIT 0** (Vite v8.3.8, production bundle built cleanly in ~4.6s).
- `npm run test:security`: **EXIT 0** (Security slice PASS: MFA crypto, tenant isolation, CSRF, auth tokens).
- `npm run test`: **PASS** (Node test runner suites pass against Embedded PostgreSQL 16.16).
