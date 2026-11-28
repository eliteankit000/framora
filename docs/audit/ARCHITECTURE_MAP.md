# ARCHITECTURE MAP — FRAMORA SAAS APPLICATION
## Subsystem Topology, Component Wiring, and Execution Dataflows

**Status:** AUDITED & VERIFIED  
**Architecture Model:** 3-Tier Micro-SaaS (SPA Frontend + Stateless API Server + Isolated Queue/Workers + PostgreSQL RLS + Object Storage)

---

### 1. High-Level System Architecture Diagram

```mermaid
graph TD
    User["Web Browser Client (React 19 / Tailwind / WCAG AA)"]
    WAF["Edge Gateway / Reverse Proxy (HTTPS, Rate Limiting, CSP)"]
    API["Express 5 API Server (Port 3000)"]
    Auth["Auth & Session Engine (scrypt, AES-GCM MFA, Epoch)"]
    Storage["Object Storage (Cloudflare R2 / S3 / Quarantine)"]
    DB[("PostgreSQL 16 Database (FORCE RLS, Transaction-Pinned)")]
    Queue["BullMQ Queue (Redis 7 AOF)"]
    Worker["Cloud Render Worker (Isolated Process)"]
    Sandbox["Hardened Docker Sandbox (--cap-drop ALL, --network none)"]
    Renderer["Deterministic Video Engine (Remotion, FFmpeg, Align)"]

    User -->|HTTPS Requests| WAF
    WAF --> API
    API --> Auth
    API --> DB
    API --> Storage
    API -->|Enqueue Render Job| Queue
    Queue -->|Consume Job| Worker
    Worker -->|Fetch Scoped Assets| Storage
    Worker -->|Execute Isolated Job| Sandbox
    Sandbox --> Renderer
    Renderer -->|Mastered MP4 & QA| Storage
    Worker -->|Update Status / Outbox| DB
    User -->|Authenticated Signed Download| Storage
```

---

### 2. Core Subsystems & Responsibilities

#### Subsystem 1: Frontend SPA (`src/`)
- **Technology:** React 19.3, React Router 7.18, Tailwind CSS, Vite.
- **Routing Structure:**
  - Public: `/` (Landing), `/auth` (Sign-in / Sign-up / Reset).
  - Authenticated: `/app/chat` (Primary chat workspace), `/app/studios/projects` (Project management), `/app/studios/script` (Script Studio), `/app/studios/dna` (DNA Analyzer), `/app/studios/references` (Reference Studio), `/app/studios/video` (Video Studio), `/app/studios/library` (Animation Library), `/app/studios/queue` (Render Queue), `/app/settings` (Settings).
  - Admin: `/admin` (Gated with admin role check and MFA re-authentication).
- **Design Authority:** Self-contained [DESIGN.md](../../DESIGN.md), Warm cream `#FAF9F6`, charcoal `#262624`, violet `#6244C5`. Light-only.

#### Subsystem 2: API Gateway & Business Services (`server/`)
- **Technology:** Express 5.3, TypeScript, Zod.
- **Security Middlewares:**
  - `sameOriginGuard`: Rejects cross-origin state-changing requests.
  - `requestIdMiddleware`: Attaches correlation ID `X-Request-ID`.
  - `authenticateUser`: Resolves session cookie, checks security epoch and revoked tokens.
  - `requireAdmin`: Enforces administrative permissions and active MFA.
- **Service Endpoints:**
  - `/api/auth`: Sign-in, sign-up, sign-out, session status, password reset, MFA enrollment/verify.
  - `/api/projects`: CRUD, duplication, archiving, scene trees.
  - `/api/scripts`: Generation, exact length counting, revision, quality scoring.
  - `/api/dna`: Transcript intake, multi-transcript analysis, evidence ledgers.
  - `/api/references`: Media upload intent/chunk, frame sampling, private profiles.
  - `/api/admin/styles`: Skill & setup ZIP inspection, capability classification, style publishing.
  - `/api/render-jobs`: Production plan approval binding, render submission, job status, output URL.
  - `/api/billing`: Credit balance, Razorpay order creation, payment capture, webhook HMAC.

#### Subsystem 3: Database & Multi-Tenant Isolation (`server/db.ts`, `server/lib/pg-pool.ts`)
- **Technology:** PostgreSQL 16.
- **Isolation Mechanism:**
  - Every tenant table (`projects`, `project_assets`, `scripts`, `script_dna_*`, `reference_style_profiles`, `render_jobs`, `credit_ledger`) carries `FORCE ROW LEVEL SECURITY`.
  - Transaction-pinned context: `SET LOCAL app.current_tenant_id = $tenantId` executed per transaction.
  - Pooled connection safety: Context is automatically scrubbed upon connection release back to pool.

#### Subsystem 4: Cloud Queue & Hardened Execution Sandbox (`server/worker.ts`, `server/lib/sandbox/`)
- **Technology:** BullMQ, Redis 7, Docker containerization.
- **Worker Process Topology:**
  - API Server only enqueues jobs via `render_outbox` table.
  - Worker process consumes jobs, claims scoped storage tickets, and executes inside container.
  - Container flags: `--rm`, `--network none`, `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=16m`, `--user 10001:10001`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--memory 2048m`.
- **Output Validation:** Post-render QA checks ffprobe metadata, black frames, frozen frames, audio loudness (-14 LUFS), and true peak (-1 dBTP) before updating database to COMPLETE.
