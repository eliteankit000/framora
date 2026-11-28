# FRAMORA — ARCHITECTURE & INTEGRATION MAP

**Audit Date:** 2026-11-28  
**Scope:** Complete Component Topology, Data Flow, Sequence Diagrams, and Integration Gap Analysis  

---

## 1. System Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientLayer ["Client & Frontend Layer (React 19 + Tailwind CSS)"]
        Browser["User Browser / Desktop & Mobile Viewports"]
        AppShell["AppShell & Single Transforming Sidebar"]
        ChatUI["Chat Workspace (/app/chat)"]
        StudiosUI["Script, DNA, Reference & Video Studios (/app/studios/*)"]
        AdminUI["Admin Console (/app/admin)"]
    end

    subgraph ApiGateway ["API Gateway & Middleware Layer (Express 5, Port 3000)"]
        ReqId["X-Request-ID Middleware"]
        SecHeaders["Security Headers & CSP"]
        OriginGuard["sameOriginGuard (CSRF Defense)"]
        RateLimiter["Distributed Token Bucket Rate Limiter"]
        AuthMiddleware["attachUser & requireAuth / requireAdmin"]
    end

    subgraph BackendServices ["Backend Core Services & Business Logic"]
        AuthService["Auth & MFA Service (AES-256-GCM)"]
        ProjectService["Project & Conversation Service"]
        AIService["AI Service & Exact Length Counter"]
        DnaService["DNA Analyzer & Cumulative Engine"]
        StorageService["Chunked Multipart Storage Service"]
        PlanService["Stage-Gated Production Plan Engine"]
        CreditService["Double-Entry Credit Ledger"]
        OutboxService["Transactional Render Outbox"]
        BillingService["Razorpay Payment Service"]
    end

    subgraph DataLayer ["Data & Storage Subsystem"]
        PG["PostgreSQL 16 (FORCE ROW LEVEL SECURITY)"]
        ObjectStore["Object Storage (Cloudflare R2 / AWS S3 / MinIO)"]
        RedisQueue["Redis 7 (BullMQ Render & Media Queues)"]
    end

    subgraph WorkerLayer ["Isolated Rendering & Media Workers"]
        MediaWorker["Media Probe Worker (Shell-Free ffprobe)"]
        RenderWorker["BullMQ Video Render Worker"]
        Sandbox["Container Sandbox Runner (--network none, --read-only)"]
        RendererEngine["Deterministic Renderer (engine.ts / Remotion 4 / FFmpeg)"]
        QAVerifier["QA Mastering Verifier (ebur128 / blackdetect / freezedetect)"]
    end

    Browser --> AppShell
    AppShell --> ChatUI & StudiosUI & AdminUI
    ChatUI & StudiosUI & AdminUI --> ReqId
    ReqId --> SecHeaders --> OriginGuard --> RateLimiter --> AuthMiddleware
    AuthMiddleware --> AuthService & ProjectService & AIService & DnaService & StorageService & PlanService & CreditService & BillingService
    PlanService --> OutboxService
    OutboxService --> PG
    CreditService --> PG
    AuthService --> PG
    ProjectService --> PG
    StorageService --> ObjectStore & PG
    BillingService --> PG

    OutboxService -.-> RedisQueue
    RedisQueue --> RenderWorker & MediaWorker
    RenderWorker --> Sandbox --> RendererEngine --> QAVerifier
    QAVerifier --> ObjectStore
    RenderWorker --> PG
```

---

## 2. Key User Workflow Sequence Diagrams

### Workflow 1: Script Generation, Exact-Length Counting & Validation
```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant API as Express API Server
    participant ScriptSvc as Script Studio Service
    participant Counter as Exact-Length Validator
    participant AI as Server-Only AI Provider
    participant DB as PostgreSQL 16 (RLS)

    User->>API: POST /api/projects/:id/scripts/generate { topic, tone, targetType: 'words', targetCount: 120 }
    API->>API: attachUser & ownedOr404(projectId)
    API->>ScriptSvc: generateScript(params)
    ScriptSvc->>AI: generateScriptDraft(prompt)
    AI-->>ScriptSvc: Raw text response
    ScriptSvc->>Counter: countText(rawText, language)
    Counter-->>ScriptSvc: { words: 135, target: 120, pass: false }
    ScriptSvc->>AI: autoCorrectLength(draft, 120 words) [Round 1]
    AI-->>ScriptSvc: Adjusted script
    ScriptSvc->>Counter: countText(adjustedText)
    Counter-->>ScriptSvc: { words: 120, target: 120, pass: true }
    ScriptSvc->>DB: INSERT INTO scripts (content, target_count, actual_count, count_pass=1)
    DB-->>API: Script created
    API-->>User: 201 Created { script, measurement: { pass: true, count: 120 } }
```

### Workflow 2: Stage-Gated Production Plan Approval & Cloud Render
```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant API as Express API Server
    participant PlanSvc as Production Plan Service
    participant CreditSvc as Credit Ledger
    participant Outbox as Render Outbox
    participant DB as PostgreSQL 16
    participant Queue as Redis (BullMQ)
    participant Worker as Cloud Render Worker
    participant Renderer as Remotion Engine
    participant QA as QA Verifier

    User->>API: POST /api/projects/:id/video/prepare { scriptId, styleId, aspectRatio }
    API->>PlanSvc: preparePlanRevisionTx()
    PlanSvc->>DB: INSERT INTO plan_revisions (revision_stage='setup_draft', plan_schema_version=2)
    API-->>User: 200 OK { planRevisionId, contentHash }

    User->>API: POST /api/plans/revisions/:id/approve { expectedHash }
    API->>PlanSvc: approvePlanRevisionTx(expectedHash)
    PlanSvc->>DB: INSERT INTO plan_approvals (plan_revision_id, content_hash)
    API-->>User: 200 OK { approved: true, approvalId }

    User->>API: POST /api/projects/:id/video/render { planRevisionId, approvedPlanHash, Idempotency-Key }
    API->>PlanSvc: authorizeRenderFromApprovedPlanTx()
    API->>CreditSvc: reserveCreditsTx(userId, requiredCredits)
    CreditSvc->>DB: INSERT INTO credit_reservations
    API->>DB: INSERT INTO render_jobs (status='queued')
    API->>Outbox: enqueueOutboxTx(renderJobId)
    API-->>User: 202 Accepted { jobId, status: 'queued' }

    Outbox->>Queue: Push BullMQ Job { contractVersion: 1, renderJobId }
    Queue->>Worker: Consume render job
    Worker->>DB: Claim lease & verify style attestation
    Worker->>Renderer: Compile Remotion timeline & FFmpeg encode
    Renderer-->>Worker: Raw MP4 output
    Worker->>QA: runQualityChecks(mp4) [ebur128, blackdetect, freezedetect]
    QA-->>Worker: Quality passed (-14.0 LUFS, -1.0 dBTP ceiling, 0 frozen frames)
    Worker->>DB: UPDATE render_jobs SET status='completed', qa_report
    Worker->>CreditSvc: settleReservationTx(reservationId)
    CreditSvc->>DB: Settle credits in ledger
```

---

## 3. Subsystem Integration & Gap Analysis

### Connected & Verified Integrations:
1. **Frontend to API Gateway:** Fully wired with React Router 7, custom fetch wrapper (`src/lib/api.ts`), error boundaries, CSRF token handling, and session persistence.
2. **API Gateway to Database:** Async pooled connections via `server/lib/pg-pool.ts` using `withTransaction()` with `SET LOCAL app.current_tenant_id` on every transaction.
3. **Storage to Database:** 3-phase chunked multipart uploads record reservations in `upload_reservations` and assets in `project_assets`.
4. **Billing to Credit Ledger:** Razorpay sandbox webhook verifies raw HMAC-SHA256 signature, logs to `payment_webhook_events`, and increments `credit_accounts` and `credit_lots` atomically.

### Disconnected or Blocked Integrations:
1. **Worker to Cloud Redis Queue:**
   - Worker code (`server/worker.ts` and `server/lib/jobs.ts`) is fully implemented with transactional outbox, lease renewal, and dead-letter reconciliation.
   - **Gap:** In production, `CLOUD_RENDER_WORKER_CONFIGURED = false` fail-closed prevents background job dispatch until a live Redis server and external worker cluster are provisioned.
2. **Container Sandbox Runner:**
   - Hardened Docker runner (`server/lib/sandbox/sandbox-runner.ts`) specifies all security flags (`--network none`, `--read-only`, non-root user).
   - **Gap:** Host machine lacks a running Docker daemon on Windows, cleanly falling back to mock or skip in test environments.
3. **Database Migration 018:**
   - Contract handoff completed in `docs/database/R1_DB_CONTRACT_HANDOFF.md`.
   - **Gap:** Migration 018 has not yet been executed by the database owner, causing worker permissions on `credit_reservations` to fail under PostgreSQL 16 RLS.
4. **Live Commercial Payments:**
   - Webhooks and sandbox orders verified with synthetic keys.
   - **Gap:** Commercial pricing schedules (`COM-01..17`) and Razorpay live credentials (`rzp_live_*`) are blocked pending business approval.
