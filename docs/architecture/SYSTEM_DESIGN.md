# FRAMORA — System Design Blueprint

**Product:** FRAMORA  
**Tagline:** Where Ideas Become Motion  
**Document status:** Evidence-based system design blueprint; current state and proposed target are explicitly distinguished  
**Repository inspected:** supplied `FRAMORA_PROJECT_WITH_FEATURES.zip`, project root `vistoon/`  
**Architecture review date:** 2026-11-24  
**Scope:** architecture documentation only. No source code, schema, dependency, configuration, deployment or infrastructure changes are part of this document task.

> **Evidence convention**
> - **CURRENT / VERIFIED BY SOURCE** means the inspected snapshot contains the code or schema described. It does not mean a production control was independently tested.
> - **DOCUMENTED** means a repository document asserts the behavior; source-level/runtime verification may still be incomplete.
> - **PROPOSED** means target design, not implemented or approved.
> - **UNKNOWN / NOT VERIFIED** means the supplied snapshot does not provide sufficient evidence.
> - External pricing is indicative and dated 2026-11-24; re-check vendor calculators and contracts before purchase.


## Document map

This blueprint covers the 30 requested areas through the detailed sections below. The legacy architecture numbering is retained where it preserves traceability to existing architecture decisions; the crosswalk makes the required structure explicit.

| Required section | Covered in this document |
|---|---|
| 1 Purpose | Document header, Executive Summary, Audit and Limitations |
| 2 Product overview | §2 Product Context and Goals |
| 3 Goals / non-goals | §2.1–2.3 and MVP boundaries |
| 4 Principles | §3 Architecture Principles |
| 5 Current stack | §4 Current Repository Architecture; §8 Technology Stack |
| 6 Current architecture | §4–5 |
| 7 Target architecture | §5, §7, §10–23 |
| 8 High-level diagram | §6 System Context Diagram; §7 High-Level Architecture |
| 9 Container architecture | §7, §22 Hosting and Deployment |
| 10 Component architecture | §9–10 Frontend and Backend Architecture |
| 11 Database architecture | §11 Database Architecture |
| 12 Authentication / authorization | §12 Authentication and Multi-Tenancy |
| 13 Video lifecycle | §18 Video Production Pipeline |
| 14 AI provider architecture | §13–15 AI Gateway / Model Routing / Providers |
| 15 Queue / workers | §20 Worker and Queue Architecture; §26 Event and Job Lifecycle |
| 16 Storage / media | §21 Storage and Media Delivery |
| 17 Billing / credits | §16–17 Subscription, Billing, Credit Ledger |
| 18 API / communication | §25 API Architecture; §26 Event and Job Lifecycle |
| 19 Security | §24 Security Architecture; `docs/SECURITY.md` |
| 20 Scalability / performance | §23 Scaling Strategy; §29–30 Cost and Unit Economics |
| 21 Reliability | §27 Monitoring and Reliability; §33 Failure Handling |
| 22 Deployment | §22 Hosting and Deployment; §31 Development and CI/CD |
| 23 Observability | §27 Monitoring and Reliability |
| 24 Disaster recovery | §28 Backup and Disaster Recovery |
| 25 Failure scenarios | §33 Failure Handling |
| 26 Architecture decisions | §37 Architecture Decision Records |
| 27 111 concepts | Appendix A — 111-Concept Assessment |
| 28 Roadmap | §35 Implementation Roadmap |
| 29 Risks / questions | §34 Risks and Trade-offs; §36 Open Questions |
| 30 Glossary | Existing terminology throughout; Appendix B — Glossary |

**Repository evidence reviewed:** `AGENTS.md`, `README.md`, `package.json`, `.env.example`, `server/index.ts`, `server/db.ts`, `server/lib/*`, `server/routes/*`, `src/`, `tests/`, `scripts/`, `PRD.md`, `FEATURES.md`, existing `ARCHITECTURE.md`, `docs/SECURITY.md`, security audits, MFA documents, `docs/DEVELOPMENT_PROGRESS.md`, brand decisions and operations/storage documentation. The inspected archive has no Git history and no live deployment credentials/configuration.


---

## 1. Executive Summary

FRAMORA is an AI-assisted, code-driven video production SaaS. It turns an idea, title, script or uploaded media into an editable production plan, storyboard and rendered video. AI is used for language, analysis and structured planning; deterministic rendering engines produce the actual frames, audio mix and encoded output. No AI text-to-video or AI video-generation model is part of the intended MVP.

The inspected repository is an early, single-repository prototype, not the target production platform:

- Frontend: Vite, React 19, TypeScript, React Router and Tailwind.
- API: Express 5 with Zod validation and `better-sqlite3`.
- Identity: password hashing, HttpOnly session cookies and TOTP-related code; production MFA/recovery remains blocked.
- Persistence: one local SQLite database at the legacy path `data/vistoon.db`.
- Media: private local filesystem directories and authenticated routes.
- Queue: an in-process worker backed by durable SQLite job tables.
- Rendering: a bundled deterministic reference engine using Python/Pillow and FFmpeg/FFprobe; the separately specified `studio-kit.zip` was not present in the supplied workspace.
- AI: deterministic local drafting by default; a small server-side OpenAI/Anthropic adapter selected by environment variables. There is no central model registry, task router, cost engine or quality-aware fallback manager.
- Billing: beta quotas and usage records; no payment processor, subscription ledger or credit wallet is integrated.

**Production is explicitly blocked in the inspected code.** `server/index.ts` throws during production startup. The administrator is suspended; plaintext legacy MFA material, missing production key custody, missing replay prevention, incomplete recovery and other security findings remain open. The architecture must preserve this hold until the formal release gates pass.

### Recommended target

Adopt a **modular monolith for the control plane** (API, identity, project domain, AI gateway, billing, orchestration and admin) with **separately deployable, isolated workers** for media analysis, voice, AI orchestration and rendering. Move production state to managed PostgreSQL (Supabase is a candidate, not yet accepted), Redis/BullMQ for distributed execution, private S3-compatible object storage (Cloudflare R2 is a candidate), and pinned non-root container workers. Keep an engine adapter boundary and reuse the existing deterministic engine while inspecting and validating the missing pre-built renderer package. Do not select Remotion or HyperFrames as a replacement until capability, licensing, security and isolated performance tests are complete.

The 100,000 registered-user target is an architectural planning goal, not a concurrent-user or render-throughput guarantee. A roughly $50/month base budget is a prototype/very-early-beta constraint, not a credible all-in production budget for 100K registered users, persistent managed services, backups, observability and video workers. Scale only from measured usage and contribution margin.

## 2. Product Context and Goals

### 2.1 Product outcomes

- Create videos across cinematic storytelling, 2D/stickman animation, explainers, documentaries, motion graphics, educational and social formats.
- Support both script-first and voiceover-first workflows.
- Analyze user reference media and derive evidence-backed editable reference profiles.
- Let admins inspect skill/setup packages, discover candidate styles, test them in isolation and publish only verified styles.
- Produce editable structured scenes, storyboards and timelines.
- Require explicit storyboard/production-plan approval before final rendering.
- Provide cloud rendering, output validation, private delivery and usage transparency.
- Offer subscriptions plus monthly credits and optional top-ups, without promising unlimited generation.

### 2.2 Explicit MVP boundaries

- Cloud rendering only. Local rendering and desktop agent are future scope.
- No generative video model APIs. AI output is structured data, not executable commands.
- Admin-only skill/setup upload, inspection, testing and publication.
- Imported package code must never execute in the API process.
- No style is `VERIFIED` without a successful isolated render and QA evidence.
- No render is `COMPLETE` until the output exists and independent validation/QA pass.
- Private user projects, assets, reference profiles, storyboards and outputs must be tenant-isolated.
- Light-only UI; approved primary violet is `#6244C5`.
- Preserve `vistoon` internal paths, DB names, environment variables, cookies, cryptographic AAD and historical records until a separately approved compatibility migration exists.

### 2.3 Success measures

Track activation, project-to-first-render conversion, approval-to-render conversion, render success rate, time-to-first-preview, queue wait, output QA failure, retention, paid conversion, gross margin per customer, provider cost per generation, render cost per completed minute, storage per active customer and refund/credit-reconciliation rates. Do not use generated-video counts alone as a profitability proxy.

## 3. Architecture Principles

1. **Evidence before replacement:** reuse current working modules where they satisfy requirements; adapter boundaries isolate future replacements.
2. **Modular monolith first:** one deployable control-plane application with explicit domain modules; workers are separate processes because media/render workloads need isolation and independent scaling.
3. **Asynchronous expensive work:** AI generation, transcription, media analysis, alignment, storyboards and rendering use durable jobs.
4. **Typed contracts:** Zod or equivalent schemas at every trust boundary; versioned JSON schemas for scenes, timeline, render specs and provider outputs.
5. **No arbitrary execution:** AI and user content cannot choose shell commands, executable paths, container mounts or arbitrary URLs.
6. **Non-destructive production:** source media is immutable; edits create versioned timeline operations and revisions.
7. **Tenant isolation at every layer:** authorization in the API, PostgreSQL RLS as defense in depth, scoped object keys, worker authorization and cache partitioning.
8. **Money is a ledger:** append-only financial events, atomic reservations and idempotent settlement; never infer revenue from unused credit balances.
9. **Fail closed:** missing keys, invalid ownership, unavailable safety checks, unverified styles and uncertain billing outcomes do not silently downgrade or proceed.
10. **Measured scaling:** capacity and SLO claims require reproducible load, queue, render and restore tests.
11. **Least privilege and short-lived access:** separate runtime identities and secrets by component and job.
12. **Cost-aware quality:** select the least expensive model that meets the task's quality and capability constraints; premium failure must not silently produce lower-quality output.

## 4. Current Repository Architecture

### 4.1 Inspected repository areas

Inspected the supplied project archive's `vistoon/` root, including `AGENTS.md`, `README.md`, `package.json`, `package-lock.json`, `.env.example`, Vite/TypeScript/Tailwind configuration, `src/`, `server/`, `tests/`, `scripts/`, SQLite schema/data file metadata, `storage/` layout, `FEATURES.md`, `DESIGN.md`, the FRAMORA 30-day plan, progress ledger, security guidance, audit findings/remediation, MFA documents, brand decisions and operations/storage notes. Also inspected the separate `FRAMORA_CORE_DOCUMENTATION.zip` contents (`AGENTS.md`, `ARCHITECTURE.md`, `PRD.md`, `TASKS.md`, `RULES.md`, `MEMORY.md`, `DESIGN.md` and related docs), the supplied VISTOON production-readiness master plan, feature-planning and frontend prompts, and the uploaded architecture master prompt.

The core-documentation ZIP contains an earlier `ARCHITECTURE.md` draft. Its reusable trust-boundary, tenant-isolation, renderer-verification, approval, cost and release-gate principles were retained and expanded here. Its repository-current claims (Next.js 16, Prisma 6, a minimal SQLite User/Post schema and a different route inventory) conflict with the actual `FRAMORA_PROJECT_WITH_FEATURES.zip` source snapshot, which is Vite/React + Express + better-sqlite3 and has the richer tables/routes documented below. The older draft's Next.js/Prisma facts are therefore treated as a separate/stale snapshot, not current implementation.

No Git history was available in the archive. No live connected repository, cloud account, secrets manager, Supabase project, R2 bucket, deployed worker, payment provider or external renderer bundle was available for inspection. The repository snapshot is not a substitute for a live deployment review.

### 4.2 Frontend

**CURRENT / VERIFIED BY SOURCE:** `src/App.tsx` defines public landing/sign-in/sign-up routes and authenticated application routes for dashboard, projects, project workspace, Script Studio, DNA Analyzer, Reference Studio, Video Studio, Library, Render Queue, Settings and admin. Components/pages are under `src/components/` and `src/pages/`; API/auth helpers are under `src/lib/`. It is a Vite SPA, not Next.js. React 19, React Router 7 and Tailwind are in `package.json`.

**NOT VERIFIED:** full browser QA, accessibility, mobile behavior, editor-grade multitrack interaction and all error/empty/loading states. The documented prior browser check could not start Chromium because system libraries were missing.

### 4.3 API and domain modules

**CURRENT / VERIFIED BY SOURCE:** `server/index.ts` composes Express routes and middleware. Route groups are `auth`, `projects`, `dna`, `references`, `styles/admin` and `render`. Domain helpers include `auth.ts`, `dna.ts`, `engine.ts`, `jobs.ts`, `llm.ts`, `media.ts`, `refs.ts`, `text.ts`, `zip.ts` and `security/`.

The API currently serves `/api/...` routes from the same process that starts the Vite middleware in development. The current API is not organized under `/api/v1`.

### 4.4 Current data model

The inspected SQLite schema defines these tables:

| Table | Current purpose |
|---|---|
| `users`, `sessions` | Accounts, password hash, role/status, TOTP fields, hashed session token and revocation/expiry |
| `projects`, `project_assets` | User-owned projects and media metadata/storage keys |
| `scripts` | Script text, target/actual counts, quality score, versions/parent and DNA link |
| `dna_collections`, `dna_transcripts`, `dna_findings` | Transcript collections and evidence-based analysis findings |
| `reference_profiles` | User-owned reference profile JSON and source asset IDs |
| `packages` | Admin-imported skill/setup ZIP metadata, hash, inventory, capabilities and report |
| `animation_styles`, `style_tests` | Style metadata, lifecycle, evidence, ratios, QA report and test results |
| `video_projects` | Episode/words/timeline JSON and selected style/reference/voiceover |
| `render_jobs`, `render_events`, `render_outputs` | Durable render state, event history, output metadata and QA report |
| `usage_records` | Usage quantity/unit/cost metadata; not a customer credit ledger |
| `audit_logs`, `settings` | Audit events and application settings |

SQLite uses WAL and foreign keys. Indexes include user/project/job lookup indexes and a partial unique render idempotency index on `(user_id, idempotency_key)` when the key is non-null. No PostgreSQL schema, Supabase migration, RLS policy or connection pool exists in the inspected repository.

### 4.5 Current AI integration

`server/lib/llm.ts` selects one provider using `VISTOON_LLM_PROVIDER` and `VISTOON_LLM_MODEL`; supported hosted adapters are OpenAI and Anthropic. With no configured credential, deterministic local drafting is used and labeled `local-deterministic`. The hosted calls use direct `fetch`, a 30-second timeout and a bounded two-attempt retry. There is no model registry, task classification, provider pricing registry, actual token accounting, customer entitlement enforcement, quality-equivalence fallback, provider health registry or idempotent billable request reconciliation.

### 4.6 Current media and renderer

`server/lib/media.ts` resolves FFmpeg availability. `server/lib/engine.ts` implements the renderer adapter for the bundled `vistoon-demo-kit@0.1.0` reference pipeline. Python/Pillow creates deterministic PNG shot frames; FFmpeg encodes/mixes/normalizes/QA-checks MP4 output. The README documents a shot cache keyed by SHA-256 fingerprints of text, beat, style version, aspect, engine and renderer. The archive contains cached JSON job artifacts and SQLite records; these are not proof of current live renderer capacity.

The separately specified pre-built `studio-kit.zip` containing PocketSphinx/Remotion/Chromium was not supplied. Remotion, HyperFrames, PocketSphinx and OpenCV are not listed as project dependencies. Do not claim they are integrated.

### 4.7 Current worker and storage

`server/lib/jobs.ts` runs a worker started by the API process and persists job state/events in SQLite. This is durable within the current single-node filesystem/process arrangement but is not a distributed queue. `storage/` contains local assets, outputs, storyboards and cache; routes authenticate access before streaming files. This is not object storage and does not support horizontal worker fleets safely without shared storage semantics.

### 4.8 Current authentication and security state

Source contains password hashing, cookie-backed sessions, route auth helpers, ownership checks, Zod validation, upload checks, rate limits and audit logging. The repository documents an intentionally blocked production startup and a suspended seeded admin. The `MfaCryptoService` and `KeyProvider` are a provider boundary and crypto fixture, but the code comments explicitly say it is not wired into auth and no production provider is supplied. Existing plaintext MFA fields remain. Email verification delivery/enforcement, secure admin bootstrap/recovery, MFA replay protection and approved key custody remain incomplete.

### 4.9 Current billing state

`usage_records` stores usage quantity and `cost_usd`; `/usage` returns aggregate usage and hardcoded beta quotas. `/plans` returns plan information but there is no payment processor, subscription lifecycle, wallet, monthly credit lots, purchased top-up lots, reservation/settlement ledger or signed payment webhook integration.

### 4.10 Current build/test evidence

Scripts include `build`, `typecheck`, `test`, `server`, `start`, `seed`, `boot`. Historical progress records describe successful typecheck/build and isolated tests in earlier runs, but those results are not a current execution in this architecture task. The current dependency install and full suite were not executed. The archive contains a local SQLite DB and historical storage artifacts; no production benchmark or load test was found.

## 5. Current vs Target Architecture

| Capability | Current inspected implementation | Target direction | Status |
|---|---|---|---|
| Frontend | Vite/React SPA | Keep SPA; evolve editor UI with typed editor state | Existing; editor scope incomplete |
| API | Express modular route files, one process | Modular monolith with `/api/v1` boundary | Proposed evolution |
| Database | Local SQLite | Managed PostgreSQL with migrations, pooling and RLS | Proposed migration |
| Auth | Local password/session/TOTP code; production blocked | Managed/approved identity plus app-level RBAC/MFA and RLS | Decision required |
| AI | Local deterministic + OpenAI/Anthropic switch | Central AI Gateway, registry, policy router, usage/cost accounting | Proposed |
| Queue | SQLite-backed in-process worker | Redis/BullMQ workers; DB remains source of truth | Proposed |
| Storage | Private local filesystem | Private object storage, quarantine, signed URLs, lifecycle | Proposed |
| Rendering | Python/Pillow + FFmpeg reference engine | Engine registry, pinned isolated worker images, renderer reuse | Existing adapter seam; target proposed |
| Billing | Beta quotas + usage rows | Subscription + monthly credits + top-up lots | Missing |
| Observability | Logs/health endpoint/basic audit | Central logs, metrics, traces, alerts and cost reconciliation | Partial/missing |
| Deployment | Dev startup; production guard | Hardened controlled deployment after release gates | Blocked |

### 5.1 Contradictions reconciled

| Source conflict | Evidence | Resolution in this document |
|---|---|---|
| Older core-doc architecture says Next.js App Router + Prisma SQLite with User/Post only; current project archive contains Vite + React + Express + better-sqlite3 and 19 domain tables | Actual `vistoon/package.json`, `src/App.tsx`, `server/index.ts`, `server/db.ts`; older `FRAMORA_CORE_DOCUMENTATION/ARCHITECTURE.md` | Current project source wins for current-state claims. Next.js/Prisma are not described as installed. Preserve useful older trust-boundary and release-gate principles. |
| Historical planning material discusses Remotion/PocketSphinx/Chromium; current package manifest does not include them and README says the supplied studio kit is absent | `package.json`, `README.md`, supplied renderer notes | Treat as intended renderer integration, not current installation. Inspect supplied package and license before choosing an engine. |
| Old naming and internal identifiers say VISTOON; current brand decision says FRAMORA | `AGENTS.md`, `README.md`, `docs/BRAND_NAMING_DECISION.md` | FRAMORA is the current product name; preserve compatibility-sensitive `vistoon` identifiers until separately approved. |
| AGENTS references a canonical FRAMORA-named production-readiness plan that is absent at that path; a VISTOON-named equivalent was supplied separately | Project `AGENTS.md` and supplied `/mnt/data/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` | The supplied plan was read and incorporated; filename synchronization remains open. |
| Historical progress docs include earlier task states and old snapshot claims | `docs/DEVELOPMENT_PROGRESS.md`, core `TASKS.md` | Use current source/audit evidence for implementation status; retain earlier entries as historical, not proof of current verification. |

## 6. System Context Diagram

```mermaid
flowchart LR
  U[Creator / Team] --> WEB[FRAMORA Web App]
  A[Admin] --> WEB
  WEB --> API[FRAMORA Control Plane API]
  API --> IDP[Identity Provider]
  API --> DB[(PostgreSQL - target)]
  API --> OBJ[(Private Object Storage)]
  API --> Q[(Redis / BullMQ - target)]
  API --> BILL[Payment Provider]
  API --> GW[AI Gateway]
  GW --> AN[Anthropic]
  GW --> EC[Approved Economy Models]
  GW --> VO[ElevenLabs Voice]
  Q --> W[Isolated Worker Fleet]
  W --> OBJ
  W --> DB
  W --> FF[Deterministic Render Engines]
  WEB --> CDN[CDN / Edge]
  CDN --> WEB
```

All provider calls are server-side. Workers receive job-scoped references and short-lived access, not broad database or provider credentials. The diagram is target-state, not the current deployment.

## 7. High-Level Architecture

### 7.1 Control plane modules

- **Identity & Access:** authentication integration, sessions, account recovery, organization membership, roles, permissions and admin step-up authentication.
- **Tenant & Project:** organizations, users, projects, project settings, assets and ownership.
- **Production Domain:** scripts, voiceovers, transcripts, scenes, scene versions, storyboards, approvals, timeline revisions and render requests.
- **Style & Package Admin:** package intake, static inspection, candidate styles, isolated tests, evidence and publication.
- **AI Gateway:** task policy, model/provider registry, adapter execution, usage, pricing, fallback and reconciliation.
- **Billing & Entitlements:** subscriptions, plan entitlements, wallets, credit lots, reservations, payments and webhook events.
- **Media Catalog:** asset lifecycle, checksums, quarantine, proxies, thumbnails, object metadata and retention.
- **Orchestration:** durable job records, transactional outbox, dispatch, cancellation, retry and state transitions.
- **Admin & Audit:** operational controls, audit logs, provider health, spend caps, abuse controls and support tools.

### 7.2 Deployment boundary

Keep modules in one TypeScript application initially. Separate process roles by entrypoint/configuration: API, general job worker, voice/media worker and render worker. A modular monolith is easier to operate than microservices at early scale while the CPU/memory-heavy and untrusted media/render workloads still run outside the API process. Split a domain into a service only when ownership, independent scaling, isolation or team boundaries justify the operational cost.

## 8. Technology Stack

| Layer | Current evidence | Target recommendation | Decision |
|---|---|---|---|
| Web | Vite, React 19, TS, Tailwind | Keep; CDN-host static build | Accepted as current, future hosting TBD |
| API | Express 5, Zod, TS | Keep Express modular monolith initially; version routes | Proposed |
| Database | better-sqlite3 | PostgreSQL; Supabase-managed is candidate | Proposed, migration not approved |
| Auth | Local auth/session code | Evaluate Supabase Auth or a dedicated managed IdP; keep app authorization/RLS | Open ADR |
| Queue | SQLite durable worker | Redis + BullMQ for distributed queues | Proposed |
| Storage | Local filesystem | Cloudflare R2 or equivalent private S3 object store | Proposed |
| Render | Python/Pillow + FFmpeg | Reuse current engine; validate supplied prebuilt engine; adapter registry | Current adapter; engine selection open |
| Voice | No ElevenLabs integration verified | ElevenLabs adapter, provider usage accounting | Proposed |
| AI | OpenAI/Anthropic switch + local fallback | Provider-neutral task gateway; Anthropic premium tasks + approved economy models | Proposed |
| Containers | No Docker deployment config found | OCI images, non-root, seccomp/AppArmor, cgroups, egress deny-by-default | Proposed |
| CI/CD | GitHub Actions not evidenced in project | GitHub Actions or equivalent with protected environments | Proposed |
| Monitoring | Basic logs/health/audit | OpenTelemetry-compatible traces/metrics/logs + error tracking | Vendor TBD |

Do not add Next.js, Kubernetes, a vector database, GPU fleet, separate microservices or a second renderer merely because they are common choices. Require a concrete requirement and measured benefit.

## 9. Frontend Architecture

Keep the current Vite SPA unless SEO, routing or server-rendered personalization requirements are demonstrated. Separate application areas by domain: dashboard/projects, Script Studio, DNA, Reference Studio, Video Studio/editor, render queue, billing/settings and admin. Build a shared typed API client with auth/session handling, request IDs, consistent error parsing and abort support.

The professional editor is a target feature, not verified in the current UI. Its layout should provide media browser, preview monitor, multitrack timeline and inspector, with chat/AI assistance integrated as a side panel. The same editing engine should power creator, education, brand and agency workflows; presets/templates configure workflows rather than duplicating editor implementations.

Editor state must be revision-aware and non-destructive. Represent timeline positions as integer frames plus a rational timebase (or integer ticks), not floating-point seconds. Every edit command references project, sequence, selected clip/time range, expected revision and typed operation. Chat-generated edits are previewed and confirmed before commit when they affect the timeline. Provide undo/redo, autosave status, conflict state, loading/empty/error/success states and responsive behavior.

Never trust client-supplied role, price, usage, provider cost, tenant ID, storage key or render state. The client may request a provider-independent task, not a trusted provider/model override.

## 10. Backend Architecture

### 10.1 Suggested module structure (PROPOSED)

```text
server/
  app.ts
  bootstrap/
  modules/
    identity/
    tenants/
    projects/
    assets/
    scripts/
    references/
    styles/
    production/
    timeline/
    render/
    ai-gateway/
    voice/
    billing/
    credits/
    usage/
    admin/
    audit/
  shared/
    authz/ validation/ errors/ events/ idempotency/ telemetry/
  workers/
    dispatcher/ media/ voice/ ai/ render/
  adapters/
    database/ object-storage/ queue/ payment/ ai-providers/ voice-providers/ render-engines/
```

This is a logical target structure, not a claim that these directories exist. Avoid splitting into microservices until measured operational need.

### 10.2 API rules

- Use `/api/v1` for new external contracts; preserve existing `/api/...` routes during a versioned migration.
- Parse all body/query/path data with strict schemas; reject unknown mutation fields.
- Derive user and tenant identity from verified server context, not request payload.
- Apply authorization before returning resource existence or metadata.
- Use request IDs and idempotency keys on billable/async commands.
- Return stable error codes and safe messages; detailed provider/system errors remain internal.
- Use cursor pagination for high-volume collections.
- Use transactional outbox for reliable queue dispatch.

### 10.3 Typed contracts

Example TypeScript interfaces (illustrative target contracts, not current code):

```ts
export type TaskClass =
  | 'script.draft' | 'script.revise' | 'script.score'
  | 'reference.analyze' | 'scene.plan' | 'scene.validate'
  | 'voice.generate' | 'speech.transcribe' | 'speech.align';

export interface GenerationContext {
  requestId: string;
  tenantId: string;
  userId: string;
  task: TaskClass;
  language: string;
  quality: 'economy' | 'standard' | 'premium';
  maxCostUsd: number;
  idempotencyKey: string;
  input: unknown;
}

export interface ProviderAdapter {
  readonly providerId: string;
  capabilities(): Promise<ProviderCapability[]>;
  health(): Promise<ProviderHealth>;
  estimate(input: ProviderRequest): Promise<CostEstimate>;
  execute(input: ProviderRequest, signal: AbortSignal): Promise<ProviderResponse>;
  reconcile?(requestId: string): Promise<ProviderUsage | 'unknown'>;
}

export interface ProviderResponse {
  output: unknown;
  providerRequestId?: string;
  modelId: string;
  usage?: { inputTokens?: number; outputTokens?: number; cachedInputTokens?: number };
  finishReason?: string;
}

export interface RenderEngineAdapter {
  engineId: string;
  version: string;
  capabilities(): EngineCapability[];
  preflight(spec: RenderSpec): Promise<PreflightReport>;
  render(spec: RenderSpec, context: IsolatedJobContext): Promise<RenderArtifact>;
  validate(artifact: RenderArtifact, spec: RenderSpec): Promise<RenderQaReport>;
}
```

Every adapter response is validated against task-specific output schemas before persistence or downstream use.

## 11. Database Architecture

### 11.1 Migration recommendation

Move production state to PostgreSQL only after designing and rehearsing a migration from SQLite. Supabase PostgreSQL is a candidate because it combines managed Postgres, Auth, backups and operational tooling, but it is not currently installed or connected. Keep the database portable: standard PostgreSQL DDL, explicit migrations, no essential business logic trapped in vendor-specific edge functions. Use a connection pooler where appropriate and keep worker connections bounded.

Do not duplicate existing concepts. Map current SQLite tables into normalized target tables, preserve stable IDs where possible, and retain legacy `vistoon` values/identifiers where they are compatibility-sensitive.

### 11.2 Target relational model

| Domain | Target tables | Notes / mapping |
|---|---|---|
| Identity | `users/profiles`, `organizations`, `organization_members`, `roles`, `permissions`, `role_permissions`, `sessions` | Current `users`/`sessions` exist; organization/team tables do not. Prefer IdP subject mapping rather than duplicating credentials if Supabase Auth chosen. |
| Projects | `projects`, `project_settings`, `assets`, `asset_versions`, `asset_derivatives` | Map current `projects`, `project_assets`; store object key, checksum, detected MIME, size, dimensions, duration, status and owner. |
| Script | `scripts`, `script_versions`, `script_scores`, `dna_collections`, `dna_transcripts`, `dna_findings` | Current `scripts` contains version metadata; split only if history/query patterns justify it. DNA tables already exist. |
| Production | `video_projects`/`sequences`, `scenes`, `scene_versions`, `voiceovers`, `transcripts`, `word_timings`, `storyboards`, `approvals`, `tracks`, `clips`, `effects`, `keyframes`, `transitions`, `edit_revisions`, `edit_operations`, `render_jobs`, `render_outputs` | Current `video_projects` JSON stores episode/words/timeline; render tables exist. Introduce normalized editor tables when real editor requirements arrive. |
| Reference/style | `reference_profiles`, `reference_analyses`, `reference_evidence`, `packages`, `animation_styles`, `style_versions`, `style_tests`, `style_publications` | Current profiles/packages/styles/tests exist; separate evidence/version records as lifecycle/audit needs require. |
| AI | `ai_providers`, `ai_models`, `ai_model_prices`, `ai_routing_rules`, `ai_generations`, `ai_provider_attempts`, `ai_usage_logs`, `generation_costs` | New; never trust UI-provided price or usage. Store provider request IDs and raw usage facts with redaction. |
| Billing | `plans`, `plan_entitlements`, `subscriptions`, `credit_wallets`, `credit_lots`, `credit_transactions`, `credit_reservations`, `payments`, `payment_events`, `refunds` | New; no payment/credit ledger exists today. |
| Operations | `audit_logs`, `provider_health`, `system_events`, `usage_aggregates`, `outbox_events`, `webhook_deliveries` | `audit_logs` and `settings` exist; expand with strict append-only semantics. |

### 11.3 Important columns and constraints

Common columns: `id` (UUID/ULID), `tenant_id`, `created_at`, `updated_at`, `created_by`, and where needed `deleted_at`, `version` and `status`. Use `tenant_id` on tenant-owned rows even where it can be derived through a parent; this makes RLS policies and query plans auditable. Composite foreign keys can enforce parent/tenant consistency where practical.

Important constraints/indexes:

- Unique normalized user email and unique organization membership `(organization_id,user_id)`.
- Tenant-scoped indexes such as `(tenant_id, project_id, created_at DESC)`.
- Unique idempotency `(tenant_id, user_id, operation, idempotency_key)` for non-null keys.
- Unique provider/model/version identifiers and effective price intervals that cannot overlap.
- Nonnegative credit quantities; immutable lot original quantity; settled/reserved arithmetic enforced transactionally.
- Foreign keys from reservations/transactions to lots and source generation/payment records.
- Unique provider webhook event ID per provider.
- Render output must reference its job and tenant; a `complete` job must have a validated output/QA record.
- State transitions enforced in domain transaction logic, not only `CHECK` constraints.

### 11.4 RLS and service roles

Enable RLS on all tenant-owned tables. A request's tenant membership must be derived from authenticated identity and membership data, not a mutable client claim. Policies should scope reads/writes by tenant and role. Use separate DB roles: API runtime (limited DML), worker runtime (only job-scoped tables/data it needs), migrations (DDL, not used by app), analytics/read-only and support/break-glass (time-limited, audited). Supabase service-role credentials bypass RLS; never expose them to the browser and avoid using a broad service role in ordinary API request paths. Test with production-like non-owner roles; table-owner tests do not prove RLS.

### 11.5 Immutable ledgers vs mutable state

**Append-only/immutable:** `credit_transactions`, `credit_reservations` state events (or append-only reservation events), `payment_events`, provider webhook inbox, `ai_usage_logs`, `generation_costs` adjustments, `audit_logs`, `edit_operations`, `outbox_events`, `system_events`. Corrections are compensating entries, not edits to history.

**Mutable state records:** users/profiles, organization memberships, projects, assets metadata/status, scripts current pointer, style current status, subscriptions current snapshot, wallet cached balances (derived cache only), render job current status, provider health, routing rules. Mutable summaries must be reproducible from immutable facts where financial correctness matters.

### 11.6 Retention

Define retention per data class before launch. Suggested policy: operational logs 30–90 days depending on security/legal needs; provider request metadata and cost facts long enough for billing disputes and financial records; media retained until user deletion/plan policy; quarantine short-lived; temporary worker files deleted after job completion; audit and financial ledgers retained per jurisdictional/legal advice. These are proposed windows, not approved policy. Legal review required for GDPR/India DPDP and target markets.

## 12. Authentication and Multi-Tenancy

### 12.1 Identity decision

Evaluate Supabase Auth versus retaining local auth versus another managed IdP. Supabase Auth can reduce credential lifecycle work but does not replace FRAMORA's organization roles, resource authorization, admin step-up controls or RLS design. If selected, use provider-issued subject IDs mapped to FRAMORA profile and membership tables. Do not combine two independent password/session authorities without an explicit migration design.

### 12.2 Required flows

- Verified signup and email verification; no unverified identity access to sensitive workflows.
- Secure login, session rotation, logout, per-session revoke and global revoke.
- MFA/passkey enrollment, challenge, recovery, replay protection and key rotation.
- One-time administrator bootstrap with short-lived invitation, verified identity, audit and forced MFA enrollment; no seeded default admin.
- Step-up authentication for admin changes, payment changes, API key creation, exports and destructive actions.
- Organization invitation, role change and member removal with audit.

### 12.3 Tenant isolation

Authorization chain: authenticated principal → active organization membership → role/permission → resource tenant match → action-specific policy. For every asset or render output, verify both metadata ownership and object-key scope. Return 404 for inaccessible resources where hiding existence is appropriate. Worker jobs carry immutable tenant/user/resource identifiers; worker re-checks that the job's resource relationships match. Cache keys include tenant and resource version; never share rendered private assets across tenants unless a content-addressed object is explicitly public and rights-cleared.

### 12.4 Current blockers

Production auth remains blocked. The code's MFA crypto abstraction is not integrated with authentication; no approved production key provider is configured; plaintext MFA legacy material remains; replay prevention and secure recovery/bootstrap are missing. Email delivery/verification is unavailable. Do not enable production while these issues or the wider security release gates remain open.

## 13. AI Gateway Architecture

### 13.1 Responsibilities

The gateway is a server-side domain service, not a generic proxy. It owns provider/model registry, capability metadata, task classification, routing policy, cost estimation, entitlement checks, credit reservation, provider adapters, output validation, fallback, retry, health, concurrency, rate limits, spend limits, idempotency and reconciliation.

### 13.2 Provider registry

Provider records: provider ID, display name, adapter type, enabled state, secret reference (never secret value), supported regions, capabilities, rate-limit configuration, health state, timeout, concurrency budget and allowed data classifications. Model records: provider, immutable provider model ID, model family/version, task capabilities, languages, context/output limits, quality tier, availability, price schedule, deprecation date and policy flags. Prices are effective-dated rows, not hardcoded constants.

Candidate provider roles:

| Provider | Intended use | Status |
|---|---|---|
| Anthropic Claude API | Complex script synthesis/revision, nuanced narrative analysis, scene reasoning and high-quality structured planning | Desired premium provider; not currently routed through a central gateway |
| Economy model providers | Routine classification, extraction, summarization, simple transformations where quality is adequate | Provider selection and quality tests required |
| ElevenLabs | Customer-facing voice generation | Desired integration; not currently present |
| Speech-to-text/alignment providers or local deterministic tools | Transcription and word alignment | Must be selected/benchmarked; no verified production integration |
| Image provider | Image generation only if required by product scope and rights policy | Configured provider unknown; no central adapter verified |
| Application code | Exact counts, JSON validation, file metadata, deterministic transforms, calculations, FFmpeg/FFprobe inspection | Preferred for deterministic routine work |

Do not route every request to an LLM. Exact word counts, schema validation, arithmetic, metadata extraction and timeline invariants belong in ordinary code.

### 13.3 Task classification and routing

Inputs include task type, complexity, required output schema, quality tier, language, model capability, context size, latency target, estimated cost, provider health/rate limits, user plan entitlement, customer credit balance, data sensitivity and retry safety. The classifier can be deterministic rules first; learned routing is not required for MVP. The client requests a task, not a provider or trusted price.

Example policy:

- Deterministic application code: exact length, arithmetic, input validation, media metadata and output checks.
- Economy LLM: short classification, simple extraction, first-pass summaries, low-risk transforms after evals.
- Claude Sonnet-tier: complex script drafting/revision, multi-source reasoning and scene planning.
- Claude Opus-tier: rare high-value tasks only when measured quality gain justifies added cost and plan entitlement.
- Voice: ElevenLabs adapter with per-model character/credit pricing and voice rights controls.

### 13.4 Routing flow diagram

```mermaid
flowchart TD
  R[Authenticated task request] --> V[Validate schema, tenant and entitlement]
  V --> C[Classify task and data sensitivity]
  C --> P[Filter eligible provider/model candidates]
  P --> E[Estimate maximum cost]
  E --> W[Reserve customer credits]
  W --> X[Execute primary adapter]
  X --> O[Validate output and reconcile usage]
  O --> S[Settle actual cost and release remainder]
  X -->|Retryable outage| F{Approved equivalent fallback?}
  F -->|Yes| Y[Execute approved fallback]
  F -->|No| U[Fail safely; release reservation]
  X -->|Ambiguous billable result| Q[Reconciliation pending; no blind retry]
  Y --> O
```

### 13.5 Quality-preserving fallback

Each task policy defines primary model, explicitly approved equivalent/higher-quality fallback, minimum eval score, maximum retry count, timeout, retryable error classes, rate-limit behavior and user-visible degradation policy. If no approved fallback is available, fail clearly and release unused reservation. Do not silently switch premium to economy. Retry only when the request is known not to have been accepted or can be reconciled by provider request ID/idempotency; an ambiguous billable outcome is `UNKNOWN_PENDING_RECONCILIATION`, not a blind retry.

### 13.5 Output validation and prompt injection

Treat user scripts, transcripts, uploaded documents, reference frames, package contents and provider output as untrusted. Separate instructions from data, constrain tools, and never let model output execute. Validate strict JSON schema, size limits, IDs, numeric ranges, language, tenant references and allowed capability names. Sanitize display rendering. Reject unsupported style operations rather than improvising arbitrary shell commands.

## 14. Model Routing and Fallback

Routing flow:

1. Authenticate user and resolve tenant.
2. Validate task request and user inputs.
3. Resolve entitlement, plan limits and data classification.
4. Classify task and choose eligible model candidates from registry.
5. Estimate maximum cost using current price version and token/character limits.
6. Atomically reserve credits against eligible lots.
7. Invoke provider adapter with timeout, trace/request ID and safe bounded retry policy.
8. Validate structured response and actual provider usage.
9. Persist generation, provider attempt, output hash and usage facts.
10. Settle actual charge and release unused reservation; reconcile uncertain charges asynchronously.

Provider outage handling: circuit breaker by provider/model; backoff with jitter for 429/5xx/timeouts; do not retry invalid requests or policy failures; provider health checks use low-cost non-customer probes; queue delays must be visible. Provider activation/deactivation is configuration data with audit and validation, not frontend deployment.

## 15. Provider Integration Architecture

Use one adapter per provider with a common normalized request/response contract. Adapters own authentication headers, provider-specific payloads, timeout, response parsing, provider request IDs, usage extraction and error mapping. Business logic must not know vendor payload shapes. Keep credentials in a secret manager and reference them by secret ID. Redact prompt/media content from logs by default; store only what is required for product functionality, user consent and audit.

For Anthropic, track input/output/cache token categories where returned; use official model pricing and API docs as the source of price schedule. For ElevenLabs, track model/voice and billable characters/credits according to the actual account/API terms. For economy models, maintain provider/model capability evals and a price registry. Add provider adapters only after contract tests, security review, cost reconciliation and output-quality evaluation.

## 16. Subscription and Billing Architecture

### 16.1 Commercial model

**Subscription + monthly credits + optional purchased top-up credits.** Do not define final prices, credit allocations or unlimited usage until real task cost distributions and willingness-to-pay tests exist. Plans define entitlements: monthly credit amount, included voice/model access, project/storage limits, render concurrency, maximum output duration/resolution, retention, support and team seats.

### 16.2 Billing tables

`plans`, `plan_entitlements`, `subscriptions`, `subscription_events`, `credit_wallets`, `credit_lots`, `credit_reservations`, `credit_transactions`, `payments`, `payment_events`, `refunds`, `invoice_records`, `webhook_deliveries`. Financial ledgers are append-only. Store currency in integer minor units for money; never use floating-point for money. Store FX rate/source/time if converting provider costs to reporting currency.

### 16.3 Credit lots and consumption

Separate monthly subscription lots from purchased top-up lots. Each lot records source, grant quantity, remaining quantity, effective/expiry dates, purchase/payment reference, refundability and terms version. Consumption order: monthly subscription credits expiring soonest first, then purchased lots according to the disclosed expiry policy. If top-ups never expire, state that in policy and financial liability model; no policy is assumed here.

### 16.4 Generation transaction

- Estimate maximum authorized charge using current price schedule and requested maximum output.
- Verify subscription status, plan entitlement, account status, spend limits and available non-expired lots.
- In a serializable/appropriately locked transaction, reserve from eligible lots and write a unique reservation.
- Execute one idempotent generation request; persist provider request IDs and attempt state.
- On confirmed success, calculate actual cost from provider-reported usage, apply markup/credit conversion rule and settle against reserved lots.
- Release unused reservation.
- On definitive failure, release full reservation.
- On ambiguous timeout after provider acceptance, retain a pending reconciliation state; query provider or wait for authoritative usage before retry/refund.
- Record adjustments as compensating ledger entries, never mutate past transactions.

### 16.5 Subscription and credit lifecycle diagram

```mermaid
flowchart TD
  P[Plan checkout] --> PAY[Payment provider]
  PAY --> WH[Signed webhook inbox]
  WH --> SUB[Update subscription state]
  SUB --> LOT[Grant monthly credit lot]
  LOT --> REQ[Customer generation request]
  REQ --> RES[Atomic reservation across eligible lots]
  RES --> JOB[Execute generation]
  JOB -->|Confirmed usage| SET[Settle actual credits]
  SET --> REL[Release unused reservation]
  JOB -->|Definitive failure| REF[Release reservation]
  JOB -->|Ambiguous provider result| REC[Reconcile provider request]
  REC --> SET
  REC --> REF
  PAY -->|Refund/chargeback| ADJ[Compensating payment and credit entries]
```

### 16.6 Subscription events

Handle checkout, payment success/failure, renewal, cancellation, plan change, proration, chargeback and refund through signed webhooks. Verify signature and timestamp, persist raw event metadata safely, enforce unique provider event ID, acknowledge quickly, then process asynchronously. Reconcile provider subscription state periodically. Define downgrade behavior, mid-cycle allocation and unused monthly-credit expiry explicitly before launch.

### 16.6 Credit accounting invariants

- A reservation can settle/release at most once.
- A provider request is linked to one customer generation and one reservation.
- Wallet balance is a cached projection of lot/ledger facts.
- No negative available lot balance.
- Duplicate webhook or job delivery creates no duplicate deduction.
- Refund reverses the appropriate original credit/payment lots and records cash refund separately.
- Failed jobs are not charged twice.
- Unused credit balances are deferred obligations/liabilities under the accounting policy, not earned revenue.

## 17. Credit Ledger and Usage Accounting

Separate operational usage facts from billable credit transactions and accounting cost records. `ai_usage_logs` stores provider-reported tokens/characters/seconds and provider request IDs. `generation_costs` stores provider cost in USD, pricing version, calculation method, confidence and reconciliation status. `credit_transactions` stores customer credit movements. `payments` stores cash. `cost_allocations` may allocate infrastructure and storage by tenant/usage for margin reporting.

Use integer microdollars or decimal fixed precision for provider cost calculations; use integer minor currency units for customer money. Preserve raw usage facts and price schedule version so historical costs can be recalculated. Mark estimates as estimates; never label estimated cost actual. Reconcile provider invoices against request-level usage monthly.

## 18. Video Production Pipeline

### 18.1 Pipeline stages

1. Intake: validate idea/script/upload, rights declarations, plan limits and assets.
2. Script and narrative: generate/revise script; calculate exact count with deterministic code; score and flag factual uncertainty.
3. Voice: generate or upload voiceover; persist provider usage; normalize media metadata.
4. Transcription/alignment: speech recognition and word-level forced alignment; allow correction in UI; do not treat placeholder timing JSON as verified alignment.
5. Narrative analysis: derive story beats, speaker/delivery cues, pauses and scene intents with evidence/uncertainty.
6. Scene planning: generate versioned schema-constrained scene JSON, mapping voiceover ranges to visual beats.
7. Asset preparation: validate assets, generate thumbnails/proxies, extract reference evidence and cache-safe derivatives.
8. Storyboard: render low-cost preview frames and present for review.
9. Approval: explicit server-recorded approval of storyboard and production plan version.
10. Render: enqueue approved immutable render spec; render deterministic shots in isolated worker.
11. Audio/master: mix voice/music/SFX, loudness and peak normalization under configured standards.
12. QA: independently inspect actual output with FFprobe/FFmpeg and visual/audio checks.
13. Delivery: publish private output metadata and short-lived download access; notify user.

### 18.2 Production workflow diagram

```mermaid
flowchart LR
  IN[Intake: idea/script/media] --> SCR[Script and narrative]
  SCR --> VO[Voice and transcription/alignment]
  VO --> PLAN[Scene plan JSON]
  PLAN --> AS[Asset preparation]
  AS --> SB[Storyboard preview]
  SB --> AP{Human approval}
  AP -->|Revise| PLAN
  AP -->|Approve exact version| Q[Queue render]
  Q --> RW[Isolated render worker]
  RW --> MIX[Audio mix and mastering]
  MIX --> QA[Independent output QA]
  QA -->|Pass| DEL[Private delivery]
  QA -->|Fail| ERR[Failure and reviewed retry]
```

### 18.3 Approval state machine

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Planning
  Planning --> StoryboardReady
  StoryboardReady --> NeedsReview
  NeedsReview --> RevisionRequested
  RevisionRequested --> Planning
  NeedsReview --> Approved
  Approved --> Queued
  Queued --> Rendering
  Rendering --> Validating
  Validating --> Complete: QA passed + output verified
  Validating --> Failed: QA failed
  Rendering --> Failed: unrecoverable failure
  Queued --> Cancelled
  Rendering --> Cancelling
  Cancelling --> Cancelled
  Failed --> Queued: authorized retry
```

Approval must bind to exact `scene_plan_version`, `storyboard_version`, `timeline_revision`, `style_version`, output profile and approval actor/time. Any material change invalidates approval and requires re-approval. Backend transition checks must reject render enqueue without valid approval. `auto_approve` in the current schema is not sufficient proof of safe mandatory approval; current code must be reviewed against the product rule before enabling production.

### 18.3 Scene and timeline contracts

Store scene JSON with schema version, scene IDs, narration start/end references, visual intent, asset references, camera/motion descriptors, text overlays, sound cues, duration and confidence/evidence. Store timeline time as frames and rational fps. Validate all IDs belong to the tenant and selected style/engine capability registry. Do not store arbitrary FFmpeg command fragments.

## 19. Rendering Engine Registry

### 19.1 Current renderer

The current adapter uses Python/Pillow for deterministic shot frames and FFmpeg for encode/audio/QA. It is useful as an existing reference engine and must not be discarded without evidence. It is not the missing pre-built `studio-kit.zip` package and does not establish Remotion/Chromium/PocketSphinx integration.

### 19.2 Engine registry (PROPOSED)

Each engine registration includes engine ID, immutable version/digest, package provenance, license, runtime image digest, capabilities, accepted scene schema versions, aspect ratios, resolutions, frame rates, audio features, font/assets dependencies, supported effects, required binaries, network policy, resource envelope, health/preflight and verification test history.

Lifecycle: `DISCOVERED → REVIEW_REQUIRED → TESTING → VERIFIED → PUBLISHED → ACTIVE/INACTIVE → ARCHIVED`. Candidate metadata can be generated from static package inspection; no code executes in API. Testing runs in disposable sandbox. Publication requires successful tests, QA report, package hash, image digest, reviewer and audit event. A style may advertise only capabilities verified for its exact engine/style/version/output profile.

### 19.3 Evaluating Remotion and HyperFrames

Remotion supports programmatic cloud rendering through its renderer/server-side APIs and CLI; HyperFrames documents deterministic Docker rendering with bundled browser/FFmpeg requirements. These are candidates only. Compare against the current engine and supplied renderer on: fidelity to FRAMORA's visual style, scene schema, fonts, reproducibility, render time, memory, concurrency, cancellation, sandboxing, licensing, packaging, browser attack surface, maintenance and per-minute cost. Run isolated benchmark and security tests before choosing. Do not rebuild the renderer from scratch or silently replace the supplied setup.

## 20. Worker and Queue Architecture

### 20.1 Target topology

- API: validates commands, writes DB transaction and outbox event; never renders synchronously.
- Dispatcher: claims outbox rows and enqueues idempotent BullMQ jobs.
- AI worker: invokes gateway tasks with provider limits and spend controls.
- Voice worker: invokes voice provider, validates audio and records character usage.
- Media worker: probes/transcodes/samples media in restricted environment.
- Render worker: runs pinned engine container with bounded CPU, memory, disk, process count, runtime and egress.
- QA worker: validates output independently and records report.

### 20.2 Worker architecture diagram

```mermaid
flowchart TD
  API[API transaction] --> OUT[(Postgres outbox)]
  OUT --> DISP[Dispatcher]
  DISP --> REDIS[(Redis / BullMQ)]
  REDIS --> AI[AI worker pool]
  REDIS --> VO[Voice worker pool]
  REDIS --> MEDIA[Media analysis pool]
  REDIS --> RENDER[Isolated render worker pool]
  AI --> DB[(Postgres job and usage state)]
  VO --> DB
  MEDIA --> DB
  RENDER --> DB
  AI --> OBJ[(Private object storage)]
  VO --> OBJ
  MEDIA --> OBJ
  RENDER --> OBJ
  RENDER --> QA[Independent QA]
  QA --> DB
```

### 20.3 Queue guarantees

Assume at-least-once delivery. Make every handler idempotent. BullMQ provides Redis-backed jobs, retries/backoff, rate limits, concurrency, stalled-job recovery and events; the database remains authoritative for business state. Store job state transitions and outbox in PostgreSQL; Redis is an execution mechanism, not the only durable record. Use unique job keys and DB constraints to prevent duplicate billable work. Configure per-tenant concurrency, global worker concurrency, priority, max attempts and exponential backoff with jitter.

### 20.3 Isolation

Run containers non-root, read-only root FS where possible, no Docker socket, no privileged mode, no host PID/network, bounded tmpfs/workspace, CPU/memory/PIDs/time quotas, seccomp/AppArmor profile, restricted egress and no production DB superuser. Use scoped object access via short-lived credentials or a brokered object gateway. Do not mount another tenant's data. Clean workspace on success, failure, cancellation and worker death. Worker must not execute imported package code except in a separate disposable sandbox specifically authorized for testing.

### 20.4 Cancellation and recovery

Cancellation is cooperative at stage boundaries and process-level termination after grace timeout. A worker heartbeat and lease prevent stale ownership; watchdog marks abandoned jobs recoverable. Reconcile external billable calls before retry. Retain structured failure code, safe user message, internal diagnostics and correlation ID.

## 21. Storage and Media Delivery

Use private object storage with tenant-scoped opaque keys such as `tenant/{tenantId}/project/{projectId}/assets/{assetId}/{version}`. Object names are server-generated; never derive filesystem paths from user filenames. Upload flow: create upload intent → authorize and reserve quota → signed short-lived PUT with exact content type/size/checksum constraints where supported → finalize → server/worker verifies signature, checksum, file type, media metadata and malware scan → promote from quarantine to ready. For large files use multipart upload with abort cleanup.

Download flow: authorize metadata/resource → issue short-lived GET URL or stream through authorization proxy. Treat signed URLs as bearer secrets; keep expiry short and avoid logging them. Use bucket CORS allowlist, private buckets, scoped tokens, lifecycle rules, object versioning where needed and encryption. R2 supports S3-compatible access and signed GET/PUT URLs; verify the exact provider behavior and regional/latency constraints before adopting.

Keep database metadata separate from object bytes. Store original, proxy, thumbnail, storyboard, render output and temporary artifacts as distinct object types with lifecycle policy. Never put private media in a public CDN cache. For public marketing assets, use a separate public bucket/domain and explicit rights review.

## 22. Hosting and Deployment

### 22.1 Initial topology

**PROPOSED, subject to region/vendor validation:**

- Frontend: Cloudflare Pages or equivalent static hosting/CDN.
- DNS/WAF: Cloudflare DNS and suitable WAF/rate controls.
- API: small managed application runtime or VPS in Singapore initially, behind TLS reverse proxy.
- PostgreSQL: managed Supabase Postgres or equivalent in Singapore/nearby supported region.
- Queue: managed Redis if affordable; otherwise Redis on a dedicated, backed-up private host only for early controlled beta.
- Object storage: private Cloudflare R2 bucket, with location hints/region trade-offs evaluated.
- Workers: Docker workers on separate compute; never share API host for untrusted media/render execution in production.
- Secrets: cloud secret manager; no `.env` committed and no secret in frontend.
- CI/CD: protected GitHub Actions pipeline with tests/scans and environment approvals.
- Observability: managed error tracking and OpenTelemetry-compatible telemetry; minimize vendor sprawl.

Do not put Postgres, Redis, API, public web, and render workers all on one low-cost VPS for a production service. That is a single failure domain and resource contention risk.

### 22.2 Deployment topology diagram

```mermaid
flowchart TB
  DNS[Cloudflare DNS / WAF] --> CDN[Static CDN / Pages]
  CDN --> WEB[Browser app]
  WEB --> LB[TLS edge / API ingress]
  LB --> API1[API replica A]
  LB --> API2[API replica B - later scale]
  API1 --> PG[(Managed PostgreSQL)]
  API2 --> PG
  API1 --> REDIS[(Private Redis)]
  API2 --> REDIS
  REDIS --> WORKERS[Private worker network]
  WORKERS --> R2[(Private R2 bucket)]
  API1 --> R2
  API2 --> R2
  API1 --> SECRETS[Secret manager]
  WORKERS --> SECRETS
  API1 --> OBS[Logs / metrics / traces]
  WORKERS --> OBS
```

### 22.3 $50/month budget reality

The previously discussed `$24 VPS + $25 Supabase Pro + $0 Cloudflare + usage-based R2` is a planning estimate, not a guarantee. At current public pricing checked 2026-11-24, Supabase Pro starts at $25/month and includes 8 GB disk, 250 GB egress, 100 GB file storage and daily backups; overages/add-ons can apply. DigitalOcean lists a 4 GiB / 2 vCPU Basic Droplet at $24/month and 8 GiB / 4 vCPU at $48/month. Cloudflare R2 Standard currently lists 10 GB-month and request free tiers, then $0.015/GB-month, $4.50/million Class A and $0.36/million Class B, with direct R2 egress free. These prices can change and exclude tax, backups beyond included allowance, monitoring, email, payment fees, render workers and all AI/voice usage.

The arithmetic `$25 + $24 = $49` leaves essentially no capacity for separate Redis, render workers, email, backups, logs, domain, taxes or traffic overages. A 4 GiB VPS is not a safe shared production host for API plus Redis plus Chromium/FFmpeg renders. Therefore:

- $50/month can be treated as an experimental baseline with strict caps and no production capacity promise.
- Do not include Anthropic, economy model, ElevenLabs, transcription, image provider or customer render compute in fixed hosting spend.
- Before launch, produce a workload-specific bill of materials and a monthly cost ceiling/alert plan.
- If the budget cannot fund isolation and backup requirements, run a private demo/controlled beta rather than weakening architecture/security.

### 22.3 Singapore and global delivery

Singapore is a candidate initial compute/database region for India/APAC users, not a confirmed choice. Compare database region availability, latency from major customer regions, data residency, vendor pricing and support. Keep static frontend delivery global. Avoid cross-region synchronous calls on critical edit/save paths. Store tenant media near primary compute where possible; measure egress and render-worker transfer cost. Add regional deployments only when latency, legal requirements or demand justify replication complexity.

### 22.4 Environment separation

Separate local, CI, staging, sandbox, production and security-test environments. Use different databases, buckets, keys, provider accounts/limits and payment modes. Production secrets never enter local fixture tests or package sandboxes. Require approval for production migrations, key rotation, restore, destructive operations and release.

## 23. Scaling Strategy for 100K Registered Users

100K registered users is not 100K concurrent users. Capacity planning must use active users, request rates, media upload volume, generations/day, render minutes/day, average output size, peak queue arrival, worker time and provider rate limits.

| Stage | Trigger (measure first) | Scale response |
|---|---|---|
| 1. Initial launch | Small private beta, low daily renders | One API instance, managed Postgres, one Redis, one isolated worker; strict quotas |
| 2. Early paying users | API latency/DB connections/queue delay approach SLO | Increase API resources; add DB pool limits, indexes, cache only measured hot reads |
| 3. Render growth | Queue wait or worker saturation exceeds target | Add render workers horizontally; separate CPU-heavy and browser-heavy pools |
| 4. AI demand growth | Provider rate limits/cost/latency become bottleneck | Per-provider concurrency, task routing, budgets, cache safe deterministic results, negotiate limits |
| 5. Multiple render workers | Jobs wait, failure domains or memory pressure grow | Dedicated worker groups by engine/resource profile; per-tenant fairness and autoscale on queue age |
| 6. Multiple API instances | Stateless API bottleneck | Horizontal API replicas behind load balancer; shared sessions/cache/queue; no in-memory rate limit state |
| 7. Database scaling | CPU, IOPS, connections, lock contention or replica lag exceed tested thresholds | Query/index optimization, pooler, read replicas for safe read paths, partition large event tables if evidence supports |
| 8. Regional expansion | Sustained geography-specific latency/legal need | Regional API/worker placement, data residency architecture, explicit replication and tenant-home-region policy |

Vertical scaling increases a node's CPU/RAM; horizontal scaling adds nodes. Prefer horizontal workers for independent render jobs, but ensure object storage and DB are shared safely. Do not add Kubernetes until container orchestration, autoscaling, multi-service rollout and team operations justify it. Use queue depth/oldest-job age, not CPU alone, for render capacity. Run load tests before each scale tier.

## 24. Security Architecture

### 24.1 Baseline and governance

Target OWASP ASVS Level 2 as a verification baseline plus stricter project-specific controls. No ASVS compliance or independent security certification is claimed. Maintain threat model, asset/data classification, trust boundaries, security ownership and documented risk acceptance.

### 24.2 Authentication and tenant-isolation diagram

```mermaid
flowchart TD
  B[Browser] --> IDP[Identity provider]
  IDP --> TOK[Verified identity/session]
  TOK --> API[FRAMORA API]
  API --> MEM[Resolve active tenant membership]
  MEM --> RBAC[Role and permission check]
  RBAC --> OWN[Resource tenant/ownership check]
  OWN --> RLS[Postgres RLS policy]
  RLS --> DATA[(Tenant-scoped records)]
  API --> OBJ[Object access broker]
  OBJ --> SIGN[Short-lived scoped signed URL]
  SIGN --> STORE[(Private object storage)]
  WORKER[Worker with job identity] --> OWN2[Revalidate job/resource/tenant]
  OWN2 --> RLS
```

### 24.3 Required controls

- Supabase Auth or chosen IdP with secure MFA/passkey and recovery; server-side RBAC and organization membership.
- PostgreSQL RLS plus backend authorization; negative cross-tenant tests on every resource type.
- TLS, secure cookies, strict CORS, CSRF protection for cookie-authenticated mutations, CSP, security headers and request-size limits.
- Rate limits by user/tenant/IP and expensive task class; distributed limiter for multi-instance deployments.
- Secret manager, key rotation, scoped provider credentials, no client-side service-role/provider secrets.
- Private object storage, short-lived signed URLs, upload quarantine, signature/MIME validation, size/duration limits, malware scanning and safe decoder isolation.
- Container isolation, non-root, no privileged mounts, resource quotas, network egress allowlist/deny-by-default and job-scoped access.
- Prompt injection defenses, strict structured output schemas, tool allowlists, no arbitrary shell or path execution.
- Payment webhook signature verification, replay defense, idempotency and ledger reconciliation.
- Audit trail for admin, billing, security and data export/delete actions; redact secrets and personal data.
- Abuse detection, anomaly alerts, per-user spend limits, kill switches and manual review for suspicious workloads.
- User data export/deletion lifecycle, documented retention and legal review.
- Encrypted backups, tested restore, incident runbooks, external security review and rollback.

### 24.3 Current repository findings that block release

The inspected repository's security records identify, among other issues:

- Production startup deliberately blocked in `server/index.ts`.
- Suspended seeded administrator; no approved one-time bootstrap/recovery flow.
- Legacy plaintext MFA material remains in DB/backups; production key provider not wired; replay protection absent.
- Email verification delivery/enforcement unavailable.
- Reference profile update path has a source-asset ownership validation gap documented as B-02.
- Style lifecycle transition/publication risk documented as B-01; publication/verification must fail closed.
- Media subprocess environment inheritance risk documented as C-01.
- Reference analysis error disclosure risk documented as C-02.
- Dedicated CSRF enforcement not found in the inspected baseline (C-03).
- Boot script may terminate unrelated processes holding configured ports (D-01); do not use on shared hosts.
- Independent security review, restore drill, incident tabletop and privacy review remain outstanding.

The above list is based on repository audit documents and source inspection; it is not a new penetration test. Confirm and close each finding with reproducible evidence before launch. Do not re-enable demo auth or production startup while blockers remain.

### 24.4 Worker and package security

Admin ZIP upload is statically inspected by the current code; documented protections include traversal/absolute-path/symlink/device/nested-archive/compression-ratio/size rejection. Preserve static inspection as default. Any execution for style testing must occur in a disposable sandbox with no production secrets, no host mounts, restricted network, resource/time quotas, immutable image and audit trail. Never execute uploaded package scripts in API or general worker process.

## 25. API Architecture

### 25.1 Current route inventory (source-observed)

Current route prefixes are `/api`, not `/api/v1`:

| Group | Current routes observed | Auth boundary |
|---|---|---|
| Auth | `POST /auth/signup`, `/auth/signin`, `/auth/signout`, `GET /auth/me`, session list/revoke/revoke-all, MFA enroll/confirm, profile patch, password change | Signup/signin public; account/session routes authenticated; MFA/admin security remains blocked |
| Projects/scripts/assets | Project CRUD/duplicate; script generate/get/validate-length/score/patch/revise/versions; asset upload/delete/file | Authenticated and ownership-scoped in route helpers |
| DNA | Labels, collection CRUD, transcript add/delete, analyze, finding patch, export | Authenticated, user-owned |
| References | Dimensions, media analyze/analysis, profile CRUD/duplicate | Authenticated; audit identified source ownership gap in profile patch |
| Styles/admin | User style list/detail/example/thumbnail; admin overview/users/suspend/audit/import jobs/capabilities/package import/inspect/test/style draft/edit/test/lifecycle/example/settings | Admin routes require admin authorization; lifecycle controls require security remediation |
| Render | Video get/prepare/storyboard/render; job approve/revise/cancel/retry/list/detail/events/storyboard/output; usage/plans/dashboard/account export | Authenticated and ownership-scoped; approval gate requires backend audit |
| Health | `GET /api/health` | Operational endpoint; restrict details in production |

The retired demo-admin-code and dev-reseed endpoints return 404. There are no verified current endpoints for payment webhooks, subscriptions, wallet/credit operations, team organizations, public customer API or external webhooks.

### 25.2 Proposed route groups (not current endpoints)

- `/api/v1/auth`, `/users`, `/organizations`, `/memberships`
- `/projects`, `/assets`, `/scripts`, `/references`, `/styles`
- `/production`, `/scenes`, `/storyboards`, `/approvals`, `/timeline`
- `/ai/generations`, `/voice/jobs`, `/render/jobs`
- `/billing/subscriptions`, `/payments`, `/webhooks/payments`
- `/credits/wallet`, `/credits/reservations`, `/usage`
- `/admin/providers`, `/admin/models`, `/admin/routing`, `/admin/packages`, `/admin/styles`, `/admin/audit`

### 25.3 Important route contract patterns

| Operation | Method | AuthZ | Idempotency / validation | Failure behavior |
|---|---|---|---|---|
| Create project | POST `/api/v1/projects` | Member with project-create permission | Strict schema; client request key | 400 invalid, 403/404 policy, 409 duplicate, 429 quota |
| Create asset upload intent | POST `/api/v1/assets/upload-intents` | Project editor | MIME/size/quota/tenant; idempotency | 413/415/429; no public object |
| Finalize asset | POST `/api/v1/assets/{id}/finalize` | Asset owner/project editor | Verify checksum and upload state | 409 incomplete, 422 invalid media |
| Request AI generation | POST `/api/v1/ai/generations` | Project editor + entitlement | Task schema, idempotency, max cost | 402 insufficient credits, 409 duplicate, 429 limit |
| Approve storyboard | POST `/api/v1/production/{id}/approval` | Project approver | Binds exact immutable plan version | 409 stale version; cannot bypass gate |
| Create render job | POST `/api/v1/render/jobs` | Project editor + approved plan | Idempotency + approved revision + quota | 409 no approval, 402 insufficient credits, 429 capacity |
| Get render status | GET `/api/v1/render/jobs/{id}` | Tenant/project member | Tenant scoped | 404 inaccessible/not found |
| Create top-up checkout | POST `/api/v1/billing/top-ups/checkout` | Account billing manager | Server-defined SKU/price; idempotency | 409/402/429; no client price trust |
| Payment webhook | POST `/api/v1/webhooks/payments/{provider}` | Provider signature | Event ID uniqueness, timestamp/replay validation | 400 invalid signature; duplicate acknowledged safely |

All routes require bounded payloads, structured error codes, correlation IDs, audit on sensitive operations and per-tenant rate limits. Do not ship these proposed paths as if implemented.

## 26. Event and Job Lifecycle

Use a transactional outbox. A domain transaction writes the new business state and an outbox event atomically. Dispatcher publishes to Redis/BullMQ and marks delivery; consumer acknowledges only after durable result persistence. Consumers must be idempotent. Store schema-versioned event payloads and avoid putting raw secrets or large media in events.

Key events: `ai.generation.requested/started/succeeded/failed/reconciliation_required`; `voice.requested/ready/failed`; `media.uploaded/quarantined/validated/rejected`; `reference.analysis.requested/completed`; `storyboard.ready/revision_requested/approved`; `render.queued/started/progress/validating/completed/failed/cancelled`; `credits.reserved/settled/released/adjusted`; `payment.succeeded/failed/refunded`; `subscription.renewed/cancelled/changed`.

Use explicit state transition tables and optimistic version checks. Render job completion is a derived state requiring a persisted output record, valid metadata, QA pass and matching approved plan revision.

## 27. Monitoring and Reliability

### 27.1 Telemetry

Emit structured JSON logs with timestamp, service, environment, request/job ID, tenant pseudonymous ID, actor ID where permitted, severity, operation, result and latency. Redact authorization headers, cookies, signed URLs, provider keys, raw prompts and media content. Use OpenTelemetry traces across API → queue → provider → worker → storage. Metrics include:

- API request rate, p50/p95/p99 latency, 4xx/5xx, auth failure and rate-limit counts.
- DB query latency, pool saturation, connections, locks, replication lag and backup age.
- Queue depth, oldest job age, wait time, active workers, retries, stalls and dead-letter count.
- Render duration, CPU/RAM/temporary disk, output QA pass/fail, render minutes and cache hit ratio.
- Provider latency/error/429, token usage, voice characters, estimated vs actual cost and fallback rate.
- Credit reservation age, unsettled reservations, ledger reconciliation variance, refunds and payment webhook lag.
- Storage bytes/objects, upload rejects, signed URL issuance and download volume.

### 27.2 Failure and fallback flow diagram

```mermaid
flowchart TD
  JOB[Job starts] --> CALL[Call provider/engine]
  CALL --> OK{Confirmed success?}
  OK -->|Yes| VALID[Validate output and usage]
  VALID --> PASS{QA passed?}
  PASS -->|Yes| DONE[Persist completion and settle]
  PASS -->|No| FAIL[Classify failure]
  OK -->|No / timeout| CLASS[Classify error and acceptance certainty]
  CLASS --> AMB{Billable outcome ambiguous?}
  AMB -->|Yes| REC[Reconcile request/provider usage]
  REC --> RES[Settle or release; no blind retry]
  AMB -->|No| RET{Retryable and within budget?}
  RET -->|Yes| BACK[Backoff + idempotent retry]
  BACK --> CALL
  RET -->|No| FAIL
  FAIL --> DLQ[Dead-letter / operator review]
```

### 27.3 Proposed SLOs (not verified guarantees)

Initial beta targets to validate: API read/write p95 under 500 ms for non-media operations; 99.5% monthly API availability; accepted job persisted within 2 seconds; 95% of jobs begin within an agreed queue-wait target under declared capacity; render success rate above 98% for supported/verified profiles; zero cross-tenant data disclosure; credit ledger reconciliation variance exactly zero after settlement. SLOs must be adjusted based on user promise and measured baseline; no current SLO is met/verified by this document.

### 27.3 Failure handling

| Failure | Response |
|---|---|
| AI provider outage | Circuit-break provider/model; use only approved equivalent fallback; otherwise fail and release unused credits |
| ElevenLabs failure | Retain job state; approved retry/reconciliation; do not charge twice; allow upload voiceover alternative if supported |
| Redis restart | DB/outbox remains source of truth; replay undispatched events; dedupe consumers |
| Worker crash | Lease expiry/stalled-job recovery; cleanup workspace; reconcile external charges before retry |
| Render timeout/OOM | Kill isolated container; classify resource failure; retry only within budget or ask user to simplify |
| Payment webhook duplicate | Unique provider event ID; idempotent state transition |
| DB connection exhaustion | Pool bounds, backpressure, fail-fast for new work; do not spawn unbounded workers |
| R2 upload failure | Upload intent remains pending; retry/finalize idempotently; abort multipart after expiry |
| Partial generation | Persist stage checkpoints; no final success; resume only from safe deterministic checkpoint |
| Duplicate generation request | Idempotency constraint returns existing generation/reservation state |
| Insufficient credits | Reject before provider call; no partial billable work |
| Provider accepted but timed out | Mark outcome unknown; reconcile provider usage/request ID before retry or refund |

## 28. Backup and Disaster Recovery

Back up PostgreSQL with provider-managed PITR where available and periodic logical exports; back up critical object metadata and use object versioning/replication/lifecycle as required. Encrypt backups with managed keys, restrict access and test restore in an isolated environment. Include database, object storage, secrets/key references, renderer image digests, routing/pricing config and deployment manifests in recovery plans.

Define owner-approved RPO/RTO before production. Proposed early-beta targets to evaluate: RPO ≤ 15 minutes for primary DB and RTO ≤ 4 hours; these are not guarantees and depend on selected provider/plan. Restore test at least quarterly and before major schema/key changes. Restore must not reactivate compromised sessions/admin or resurrect revoked credentials; security revocation state needs explicit recovery procedure. Incident tabletop and restore drill are open release gates.

## 29. Cost Architecture

Separate accounting cost centres:

| Cost centre | Scope | Allocation |
|---|---|---|
| `INFRA` | API, database, queue, network, CDN, monitoring, backups | Fixed base + measured usage allocation |
| `INTERNAL_AI` | Internal testing, admin analysis and internal prompt/model development | Internal cost; not customer COGS unless explicitly allocated |
| `CUSTOMER_AI` | Customer script/analysis/LLM requests | Actual provider usage × effective price schedule |
| `CUSTOMER_VOICE` | ElevenLabs/customer voice usage | Provider-reported billable characters/credits and model rate |
| `CUSTOMER_RENDER` | Render worker CPU/RAM/runtime and any licensed engine charge | Per-job measured resource allocation |
| `STORAGE` | Asset/output storage, requests, egress/transfer and backups | Tenant usage allocation |
| `PAYMENT` | Processor fees, currency conversion and chargebacks | Transaction-level actual fee |
| `REFUND` | Cash and credit refunds/adjustments | Linked to original generation/payment |

Cost model must account for input/output/cache tokens, voice characters, transcription minutes, image-generation calls if enabled, CPU seconds, memory/worker seconds, storage GB-month, object operations, downloads, failed jobs, retries, backups and payment fees. Provider-reported usage is preferred; mark estimates separately. Pricing registry must be editable/versioned without application source changes.

## 30. Profitability and Unit Economics

Core formulas:

```text
Gross Profit = Subscription Revenue + Top-up Revenue
              - Direct Generation Costs
              - Allocated Infrastructure Costs
              - Payment Fees

Gross Margin % = Gross Profit / Recognized Revenue

Cost per Completed Video = (AI + Voice + Render + Allocated Storage/Transfer)
                            / QA-passed completed videos

Contribution per Customer = Recognized Revenue
                             - customer-specific variable costs
                             - allocated support/payment costs
```

Track provider cost per generation, cost per minute, render compute per minute, storage per active customer, revenue/customer, gross profit/customer, gross margin by plan, credit breakage/liability, refunds, retry waste, failed render cost and support burden. Use cohort-level actuals before changing plans or credit multipliers. Do not count unredeemed top-up credits as earned revenue; consult an accountant for deferred revenue/unused credit treatment and applicable tax rules.

### 30.1 Configurable price and credit conversion

Define plan price, credit allocation, provider rates, internal cost buffer, risk buffer, gross-margin target and credit conversion multiplier in versioned configuration. A pricing change affects new generations only unless an explicit policy says otherwise. Record `pricing_version` on every generation and reservation. Do not hardcode target margin or use one flat credit cost for all tasks.

## 31. Development and CI/CD

Proposed pipeline: format/lint → typecheck → unit tests → integration tests against disposable Postgres/Redis/object-store fixtures → authorization/RLS negative tests → contract tests for provider adapters → render golden tests → dependency/secret/SAST/container/IaC scans → build immutable artifacts → staging deploy → smoke/load/security checks → manual production approval → canary/rolling deploy → post-deploy verification. Protect main branch and production environment; require review for migrations, auth, billing, worker isolation and provider routing changes.

Migrations must be forward/backward compatible where possible: expand schema → dual read/write if needed → backfill → verify → switch → contract old columns only after rollback window. Never run migration from API startup. Never run destructive seeders in shared or production environment. Keep renderer images pinned by digest and generate SBOM/provenance.

## 32. Environment Configuration

Use a schema-validated environment contract and secret manager references. Configuration categories:

- App: environment, public base URL, API base URL, trusted proxy, CORS allowlist.
- DB: URL/pool size/statement timeout; separate migration credentials.
- Auth: IdP URL/public key, server secret references, cookie domain/security, MFA key-provider reference.
- Queue: Redis endpoint/TLS/auth, queue names, concurrency, retry policy.
- Storage: bucket, region/location hint, endpoint, access key secret reference, CORS and signed URL TTL.
- AI: provider enabled flags, secret references, model registry, budget/concurrency/timeout and price schedule IDs.
- Voice: ElevenLabs credential reference, allowed models/voices and spending caps.
- Render: engine allowlist, image digest, CPU/memory/disk/time/PID limits, egress policy, supported output profiles.
- Billing: payment provider keys, webhook secret references, product/price IDs, currency and webhook endpoint.
- Observability: telemetry endpoint, error-tracker DSN, log retention and alert routing.

Do not print environment values. Never prefix server secrets with frontend-exposed variables (e.g. `VITE_`). The legacy `VISTOON_*` names are compatibility-sensitive; do not rename as part of architecture work.

## 33. Failure Handling

All external operations need timeout, bounded concurrency, classified errors and a defined compensation/reconciliation strategy. Distinguish permanent user errors, authorization failures, provider transient errors, quota/credit failures, infrastructure failures and ambiguous outcomes. Retry only idempotent operations or operations with provider reconciliation. Expose a correlation ID and safe next step to users; keep internal stack traces, file paths, SQL and provider response bodies private. Use dead-letter/review queues for repeated failures and an admin replay operation with audit and duplicate-charge protection.

## 34. Risks and Trade-offs

| Risk / trade-off | Consequence | Mitigation / decision gate |
|---|---|---|
| SQLite → Postgres migration | Schema/data downtime, auth/session compatibility and data integrity risk | Inventory schema, migration rehearsal, checksum reconciliation, rollback and restore drill |
| Supabase Auth vs local auth | Migration complexity and lock-in | ADR, test MFA/recovery, RLS and migration path before selection |
| RLS complexity | Incorrect policies can expose tenants or block workers | Policy tests with non-owner roles; backend authorization remains mandatory |
| Redis as queue | Redis outage/stale jobs | DB outbox/source of truth; dedupe and replay |
| Cheap shared VPS | API/render resource contention and single failure domain | Keep only private beta; separate workers and DB before production |
| Multiple providers | Cost/quality inconsistency and operational complexity | Task evals, model registry, strict fallback policy and pricing versioning |
| Voice cost volatility | Margin erosion | Per-character caps, actual usage, preview length limits and customer-specific quotas |
| Renderer choice | Fidelity, licensing, fonts, reproducibility and memory risks | Reuse current engine; inspect supplied kit; isolated bake-off before switching |
| User reference media rights | Copyright/privacy claims | Rights declaration, provenance, limited retention and no direct asset copying by default |
| Prompt injection/package execution | Data exfiltration or worker compromise | Treat inputs as data; static inspection; disposable sandbox and egress deny |
| 100K-user goal | Unsupported capacity claims | Load test by active users and render volume; scale from queue and DB telemetry |
| $50 budget | Cannot cover all production requirements | Controlled beta until funding covers isolation, backups and monitoring |

## 35. Implementation Roadmap

No delivery dates or completion percentages are assigned. Work is dependency-driven and subject to the existing progress ledger and release hold.

### Phase 1 — Existing architecture validation

- **Objective:** establish source-of-truth inventory and close missing evidence.
- **Dependencies:** full repository, missing production-readiness plan, renderer package and owner decisions.
- **Components:** current Express/React/SQLite/worker/renderer/security inventory; threat model; data flow; dependency/SBOM.
- **Already present:** source code, SQLite schema, renderer adapter/reference engine, tests, security audit documents and progress ledger.
- **Remaining:** obtain `FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`; inspect supplied prebuilt `studio-kit.zip` if available; run safe build/typecheck/tests in disposable environment; inspect Git/deployment separately; reconcile security findings.
- **Risks:** current snapshot may differ from live working tree; no Git history in archive.
- **Completion:** inventory reviewed; current test evidence reproducible; renderer provenance/capability documented; contradictions and owners recorded.

### Phase 2 — Core backend and data architecture

- **Objective:** tenant-safe identity, Postgres persistence and stable API contracts.
- **Dependencies:** Phase 1; auth/DB/provider/region decisions; backup and migration design.
- **Components:** managed Postgres, migrations, identity integration, organizations/memberships, RLS, API v1, storage abstraction.
- **Already present:** local auth/session, SQLite entities, route ownership checks, local storage abstraction points.
- **Remaining:** approved identity, secure admin bootstrap/recovery/MFA, email verification, Postgres schema/migration, RLS policies/tests, CSRF and full tenant tests.
- **Risks:** data loss, privilege escalation, RLS bypass, session invalidation.
- **Completion:** migration rehearsal and restore; cross-tenant negative tests; non-owner RLS tests; security review.

### Phase 3 — AI Gateway

- **Objective:** central task routing, provider health, quality fallback and cost evidence.
- **Dependencies:** task catalog, provider contracts, pricing/quality eval and secret manager.
- **Components:** provider/model registry, classifier, adapters, pricing, estimator, output schemas, concurrency, idempotency and reconciliation.
- **Already present:** simple OpenAI/Anthropic selector and deterministic local draft engine.
- **Remaining:** gateway modules, approved economy providers, Anthropic model policies, provider contract tests, token usage, pricing registry, safe fallback and spend controls.
- **Risks:** silent quality degradation, duplicate billable calls, cost spikes and prompt/data leakage.
- **Completion:** task eval thresholds; accurate provider usage/cost reconciliation; outage/429/timeout tests; no frontend provider trust.

### Phase 4 — Subscription and credit accounting

- **Objective:** subscription entitlements, monthly/top-up lots and atomic settlement.
- **Dependencies:** payment provider, legal pricing/expiry terms, Phase 2 DB and Phase 3 cost data.
- **Components:** plans, subscriptions, webhook inbox, wallets, lots, reservations, transactions, refund/reconciliation.
- **Already present:** beta quotas and `usage_records` only.
- **Remaining:** all payment and wallet/credit ledger capabilities.
- **Risks:** double charges, expired credits, refund disputes, unearned revenue recognition.
- **Completion:** duplicate webhook/job tests, reservation/settlement invariants, provider invoice reconciliation, finance/legal approval.

### Phase 5 — Video production infrastructure

- **Objective:** voice, scene plan, approval, async queue and isolated cloud render.
- **Dependencies:** inspect renderer package; engine contracts; object storage; queue; security sandbox.
- **Components:** scene schemas, voice/transcription/alignment, storyboard, approval, workers, engine registry, cache, QA and delivery.
- **Already present:** video project JSON, prepare/storyboard/render routes, SQLite worker, reference renderer, FFmpeg QA and cache design.
- **Remaining:** supplied renderer integration, distributed queue, object storage, actual transcription/forced alignment, robust approval binding, isolated workers and output QA gates.
- **Risks:** package/decoder compromise, output mismatch, expensive retries and unbounded renders.
- **Completion:** isolated engine verification; mandatory backend approval; reproducible render tests; output QA; job crash/cancel/retry and tenant isolation tests.

### Phase 6 — Security and reliability

- **Objective:** resolve release blockers and establish operational controls.
- **Dependencies:** all components; security owner and independent reviewer.
- **Components:** ASVS L2 verification, MFA/recovery, RLS, CSRF, WAF/rate limits, secrets, worker isolation, logs, backups and incident response.
- **Already present:** documented controls/findings, auth primitives, audit log, upload validation and security test fixtures.
- **Remaining:** close all open findings, key custody/migration, external review, restore drill, incident tabletop, privacy review, monitoring/alerting.
- **Risks:** existing compromised credentials and sensitive backups; do not re-enable admin.
- **Completion:** no unresolved critical/high release blockers unless explicitly risk-accepted by authorized owner; independent review and recovery evidence.

### Phase 7 — Production deployment

- **Objective:** controlled, observable production deployment with rollback.
- **Dependencies:** all prior phase gates and infrastructure budget.
- **Components:** immutable images, CI/CD, secrets, DNS/TLS/WAF, DB backup, private storage, monitoring, rollback.
- **Already present:** development boot scripts and production guard.
- **Remaining:** production infra, IaC, secure deployment, backup/restore, canary, on-call and support runbooks.
- **Risks:** accidental exposure, data loss, untested rollback.
- **Completion:** staging soak, load tests, release approval and verified rollback; production guard removed only after authorized gate approval.

### Phase 8 — Growth and scaling

- **Objective:** scale capacity and global coverage from paying demand.
- **Dependencies:** production telemetry, unit economics, customer retention and vendor limits.
- **Components:** horizontal API/worker scaling, database optimization, multi-region strategy, customer API/webhooks and team features.
- **Already present:** product direction and basic usage aggregation.
- **Remaining:** capacity baselines, 100K registered-user load model, autoscaling policies, regional placement and support operations.
- **Risks:** overbuying idle capacity, cost/margin collapse, multi-region consistency.
- **Completion:** measured capacity/load report and contribution margin by cohort; scale investment approved by actual revenue/usage.

## 36. Open Questions and Unverified Assumptions

1. **Canonical filename mismatch:** `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` is referenced as required by `AGENTS.md` but is not present at that exact path. The separately supplied `VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` was inspected and incorporated; confirm whether it is the canonical renamed copy. Do not claim the repository path has been synchronized.
2. **Renderer bundle:** the README says the prebuilt `studio-kit.zip` was not supplied. Obtain and inspect it before deciding how to integrate Remotion/PocketSphinx/Chromium or alternatives.
3. **Live repository parity:** supplied archive may not match the current local working tree; no live Git remote/status was available.
4. **Identity provider:** Supabase Auth versus current auth versus another IdP is not decided.
5. **Postgres host/region:** Supabase Pro is a candidate; region availability, data residency, RLS operations, backup/PITR and connection pooling need confirmation.
6. **Payment provider:** Stripe or another provider is not selected; supported countries, currencies, taxes, webhook behavior and fees require research and legal/accounting review.
7. **Credit economics:** plan prices, allocations, expiry, top-up refunds, margin target and usage conversion remain unset.
8. **Economy models:** approved provider/model allowlist and quality thresholds are unknown.
9. **ElevenLabs:** account tier, API plan, voice rights, billing model and usage endpoints are unverified.
10. **Speech/transcription/alignment:** production provider/tool selection, language accuracy and cost are unverified.
11. **Image provider:** user requirement mentions a configured image provider, but no concrete provider or repository integration is verified.
12. **Cloud compute:** Singapore availability, VPS/managed worker choice, egress and isolation capacity need benchmark and quote.
13. **RPO/RTO:** proposed targets need owner approval and cost validation.
14. **Privacy/legal:** retention, deletion, data residency, customer content rights, DPA, privacy policy, terms, tax and financial treatment need counsel/accountant review.
15. **Team/org model:** current data is user-owned; organizations and multi-user collaboration are target features, not implemented.
16. **Editor scope:** full multitrack editor, timebase, effects and chat-edit operation contracts need product/renderer capability decisions.
17. **Capacity:** no representative load test, render benchmark, queue benchmark or 100K-user capacity evidence was found.
18. **Security:** open findings and release gates listed in Section 24 remain unresolved until evidence is recorded.

## 37. Architecture Decision Records

All entries below are **PROPOSED**, not implemented/approved, except current facts explicitly called out.

### ADR-001 — Modular monolith vs microservices

- **Status:** Proposed.
- **Context:** early product, one developer, multiple domains and expensive worker workloads.
- **Decision:** modular monolith for control plane; separate worker processes/containers by workload. Split services only after independent scaling/ownership need.
- **Alternatives:** microservices from day one; one monolithic process for API and renders.
- **Consequences:** simpler development and transactions; requires strict module boundaries and worker contracts.
- **Cost:** lowest initial operational overhead; separate workers add compute as usage grows.
- **Security:** render/media isolation is separate even while business logic remains modular.

### ADR-002 — Supabase PostgreSQL vs self-hosted PostgreSQL

- **Status:** Proposed; Supabase is candidate only.
- **Context:** current DB is SQLite; production requires managed backups, RLS, pooling and operational support.
- **Decision:** evaluate Supabase Postgres first; prefer managed Postgres over self-hosting for a small team unless region, compliance, cost or control requirements disqualify it.
- **Alternatives:** self-hosted Postgres on VPS; other managed Postgres providers.
- **Consequences:** faster operations and RLS tooling, but vendor-specific Auth/storage coupling must be limited; migration is significant.
- **Cost:** Supabase Pro currently starts at $25/month before overages/add-ons; verify live pricing/region.
- **Security:** service-role bypass must be isolated; RLS tests required with non-owner runtime roles.

### ADR-003 — Cloudflare R2 vs alternative object storage

- **Status:** Proposed.
- **Context:** user media and rendered video are large; egress cost matters.
- **Decision:** evaluate private R2 with S3-compatible SDK and short-lived presigned URLs.
- **Alternatives:** Supabase Storage, S3, Backblaze B2 and provider-native object stores.
- **Consequences:** low direct egress cost and S3 compatibility; request fees, location hints, latency, lifecycle and access model still need evaluation.
- **Cost:** current public R2 standard storage lists $0.015/GB-month after 10 GB-month free, plus request charges; verify current calculator.
- **Security:** private bucket, least-privilege bucket token, short expiry, signed content type, CORS allowlist; URLs are bearer credentials.

### ADR-004 — BullMQ vs alternative queues

- **Status:** Proposed.
- **Context:** current SQLite worker is single-node; distributed concurrency and worker pools are required.
- **Decision:** Redis + BullMQ as initial queue candidate; Postgres outbox remains durable source of truth.
- **Alternatives:** managed cloud queues, RabbitMQ, Postgres-only queue.
- **Consequences:** TypeScript fit and built-in retry/rate/concurrency; Redis operations and at-least-once idempotency remain responsibilities.
- **Cost:** managed Redis adds recurring cost; do not share production Redis with unrelated workloads.
- **Security:** TLS/auth, private networking, queue payload minimization, separate credentials and worker authorization.

### ADR-005 — Separate rendering workers

- **Status:** Proposed; mandatory architectural boundary.
- **Context:** media parsers, FFmpeg, browser renderers and package testing are CPU/memory-intensive and parse untrusted files.
- **Decision:** execute render/media work in isolated non-root containers outside API request handling.
- **Alternatives:** in-process API rendering; general worker with unrestricted host access.
- **Consequences:** independent scaling and stronger isolation; more orchestration and object-transfer complexity.
- **Cost:** worker compute is variable customer-render cost and must be quota-controlled.
- **Security:** no broad secrets, no host mounts, restricted egress, resource limits, pinned image digests.

### ADR-006 — Remotion vs HyperFrames vs supplied renderer

- **Status:** Proposed; current reference renderer remains in place pending review.
- **Context:** current Python/Pillow + FFmpeg adapter exists; required prebuilt studio kit was not included in supplied workspace.
- **Decision:** inspect and reuse supplied renderer when available; benchmark it against current adapter. Evaluate Remotion/HyperFrames only as candidates, not presumed replacements.
- **Alternatives:** current renderer only; Remotion; HyperFrames; another deterministic engine.
- **Consequences:** avoids rebuilding existing work; final selection depends on fidelity, licensing, isolation, performance and capabilities.
- **Cost:** benchmark CPU/RAM/render-minute and package/licensing cost before adoption.
- **Security:** engine packages are pinned and run in sandboxed workers; package code never executes in API.

### ADR-007 — Multi-model AI Gateway

- **Status:** Proposed.
- **Context:** current one-provider switch lacks task routing, pricing and fallback.
- **Decision:** centralized task-level gateway with provider adapters, price registry, quality evals, usage capture and fail-closed fallback.
- **Alternatives:** direct provider calls from each module; one fixed premium model.
- **Consequences:** consistent controls and provider switching; gateway is critical shared component and needs reliability tests.
- **Cost:** lower blended cost when economy models are proven; evaluation and routing operations add engineering cost.
- **Security:** server-only keys, task allowlists, data classification, output validation and spend limits.

### ADR-008 — Hybrid subscription and credit billing

- **Status:** Proposed.
- **Context:** variable AI, voice, render and storage costs make unlimited flat usage risky.
- **Decision:** subscription entitlements + monthly credit lots + optional purchased top-up lots; reserve/settle/reconcile atomically.
- **Alternatives:** flat unlimited subscription; pure pay-as-you-go; prepaid credits only.
- **Consequences:** predictable base revenue and bounded usage; requires clear expiry/refund terms and financial ledger.
- **Cost:** customer cost aligns more closely to variable workload; payment and ledger implementation is nontrivial.
- **Security:** signed webhooks, idempotency, immutable ledger and abuse/spend limits.

### ADR-009 — Revenue-led infrastructure scaling

- **Status:** Proposed.
- **Context:** low initial budget and global 100K registered-user ambition.
- **Decision:** scale API, DB and workers according to queue, latency, provider limits, storage and contribution-margin telemetry; do not pre-buy Kubernetes/large fleets.
- **Alternatives:** fixed $50 stack regardless of load; large enterprise deployment from day one.
- **Consequences:** lower idle cost but requires disciplined monitoring, load tests and upgrade triggers.
- **Cost:** infrastructure grows with paid demand; $50 is not a 100K-user production capacity guarantee.
- **Security:** do not consolidate untrusted render workloads with public API just to meet a budget.

---

## External References and Pricing Validation

The following official sources were consulted for the target design. Prices and features are mutable; verify before procurement and record the date/version in the relevant pricing registry/ADR.

- Anthropic Claude API pricing: https://platform.claude.com/docs/en/about-claude/pricing
- ElevenLabs plans/pricing: https://elevenlabs.io/pricing
- Supabase plans/pricing: https://supabase.com/pricing
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- DigitalOcean Droplet pricing: https://www.digitalocean.com/pricing/droplets
- BullMQ documentation: https://docs.bullmq.io/
- Remotion rendering documentation: https://www.remotion.dev/docs/render
- Remotion server-side rendering: https://www.remotion.dev/docs/ssr
- HyperFrames rendering documentation: https://hyperframes.app/docs/3-guides/4-rendering
- FFmpeg documentation: https://ffmpeg.org/documentation.html

## Audit and Limitations

- This document was authored from the supplied archive snapshot and project files, not a live connected Git working tree or cloud deployment.
- No code, schema, dependency, environment, test, infrastructure or deployment changes were made for this document task.
- No build, typecheck, unit/integration test, browser test, load test, penetration test, migration test, restore test or render benchmark was executed as part of this architecture task.
- Historical test claims remain historical and are not re-certified here.
- The canonical `FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` path is absent, although the equivalent user-supplied VISTOON-named production-readiness plan was inspected; the prebuilt `studio-kit.zip` remains missing.
- The separate core-documentation archive contained an older architecture draft that describes a Next.js/Prisma snapshot. It was reconciled as historical/stale where it conflicts with the actual supplied project code; its compatible design principles were preserved.
- Target architecture and ADR decisions are proposals. Do not treat them as implemented, purchased, approved or production-ready.


---

## Appendix A — 111-Concept Assessment

The status below is based on the supplied repository snapshot, not a running production environment. “Current” means a code/configuration artifact was found; it does not mean production verification. “Before launch” means the control/capability is needed for a safe launch; “scale” means it should wait for measured need.

| # | Concept | Current status and evidence | FRAMORA relevance, recommendation and acceptance direction |
|---:|---|---|---|
| 1 | **Rate limiting** | Partial: in-memory per-process Map in `server/index.ts`. | Before launch: distributed enforcement for multi-instance; bound key cardinality and test proxy trust. |
| 2 | **Caching** | Current: renderer shot cache/fingerprints documented and implemented. | Keep versioned render cache; add API cache only after profiling and tenant-safe key design. |
| 3 | **Load balancing** | Not evidenced. | Scale: add managed L7 load balancer after API is stateless and shared dependencies exist. |
| 4 | **Reverse proxies** | Express `trust proxy=1`; deployment topology unknown. | Before deployment: document proxy hops; reject spoofed forwarded headers. |
| 5 | **API gateways** | Express app is current API boundary; no separate gateway. | Optional: add only for WAF/routing/quotas not already handled by platform. |
| 6 | **CI/CD** | No workflow evidence in inspected tree. | Before launch: protected build/test/security/deploy pipeline with artifact provenance. |
| 7 | **Docker** | No Dockerfile/compose in project root. | Before production worker: pinned, scanned, non-root image with strict runtime policy. |
| 8 | **Kubernetes** | Not present. | Not currently justified; revisit only when orchestration complexity warrants it. |
| 9 | **Service discovery** | No service registry; current app is process-wired. | Scale: use platform DNS/service discovery if services are split. |
| 10 | **Circuit breakers** | No complete provider breaker evidenced. | Before launch: provider-specific breaker, bounded retries and recovery probe. |
| 11 | **Timeouts** | Some worker/media limits are described; full per-call coverage not proven. | Before launch: explicit API/provider/process/job timeouts and cancellation. |
| 12 | **Retries** | Job retry/recovery logic exists; provider retry policy incomplete. | Before launch: classify retryable errors, cap attempts and use idempotency. |
| 13 | **Exponential backoff** | No consistent policy evidenced. | Before launch for remote calls/jobs; exponential delay with jitter and total retry budget. |
| 14 | **Idempotency** | Current unique partial index on user + render idempotency key. | Extend to all expensive mutations and external side effects; test duplicate submissions. |
| 15 | **Message queues** | Current SQLite-backed render queue consumed in API process. | Before production: durable external queue or managed job system and separate workers. |
| 16 | **Pub/Sub** | No broker; render_events are persisted records. | Optional at scale for multi-instance progress fan-out. |
| 17 | **Event-driven architecture** | Partial: render lifecycle events exist. | Use selectively at async boundaries; avoid wholesale event-sourcing rewrite. |
| 18 | **Distributed transactions** | Not present; local SQLite transactions. | Avoid; use outbox/idempotency/saga only across real external side effects. |
| 19 | **Saga pattern** | Not present. | Scale/complex billing: durable saga only if multi-step workflows require compensation. |
| 20 | **Dead-letter queues** | No explicit DLQ evidenced. | Before production external queue: DLQ, retention, operator review and safe replay. |
| 21 | **Cron jobs** | No scheduler evidenced. | Optional for cleanup, reconciliation and retention; managed scheduler if required. |
| 22 | **WebSockets** | No WebSocket server evidenced. | Not needed for MVP render status; consider only for true bidirectional collaboration. |
| 23 | **Long polling** | No long-poll endpoint evidenced. | Not currently justified; bounded polling or SSE is simpler. |
| 24 | **SSE** | No SSE endpoint evidenced. | Optional when polling load is measured to be excessive. |
| 25 | **Database indexing** | Indexes exist for sessions, audit logs, projects, assets, scripts, jobs, events and usage. | Profile real queries; add indexes only with query-plan evidence. |
| 26 | **Query optimization** | No benchmark/query-plan report supplied. | Before launch: profile hot routes, pagination, EXPLAIN QUERY PLAN and regression tests. |
| 27 | **N+1 queries** | No confirmed N+1 issue in supplied evidence. | Review list/detail access patterns; fix only demonstrated query amplification. |
| 28 | **Connection pooling** | Single local better-sqlite3 connection; no pool. | If PostgreSQL adopted, use bounded pool/pooler and worker connection budgets. |
| 29 | **Read replicas** | None. | Not currently justified; add only after measured read saturation and consistency analysis. |
| 30 | **Sharding** | None. | Not currently justified; avoid until a single managed DB is proven insufficient. |
| 31 | **Partitioning** | No table partitioning. | Scale: consider for very large append-only events/usage after retention/query measurements. |
| 32 | **Replication** | SQLite WAL; no HA replication evidence. | Before production: managed DB backup/HA; define consistency and failover semantics. |
| 33 | **Leader election** | None; worker starts in API process. | Prefer queue-native atomic claim/lease; leader election only if a concrete singleton task needs it. |
| 34 | **CAP theorem** | Single-node design currently avoids distributed DB tradeoffs. | Use as design lens for future multi-node behavior; document availability/consistency choices. |
| 35 | **Eventual consistency** | Async render state/events and storage publication can be delayed. | Document async states; DB job state is source of truth and output visible only after QA. |
| 36 | **Optimistic locking** | Scripts have version fields; general revision check not proven. | Before collaborative edits: conditional updates by revision/ETag and conflict UI. |
| 37 | **Pessimistic locking** | SQLite serializes writes; no explicit row-lock API. | Use short transactions; PostgreSQL row locks only for contested ledger/job transitions. |
| 38 | **Distributed locks** | None. | Avoid by default; prefer atomic DB/queue claims. |
| 39 | **Race conditions** | Idempotency index helps renders; credit ledger absent. | Before launch: concurrency tests for job admission, approval, style publication and future credits. |
| 40 | **Deadlocks** | SQLite busy/locked contention possible; no deadlock telemetry. | Keep transactions short; bounded busy timeout and safe retry only. |
| 41 | **Memory leaks** | No profiling evidence. | Add soak test and RSS/heap monitoring; bound long-lived maps and caches. |
| 42 | **Garbage collection** | Node V8 default GC. | Keep defaults; tune only after profiles show GC pressure. |
| 43 | **Thread safety** | Node event loop + native SQLite; no shared multi-thread architecture. | Separate processes for CPU-bound jobs and use DB concurrency control. |
| 44 | **Backpressure** | Rate limits/kill switches exist; explicit queue admission control not proven. | Before production: queue depth/age thresholds, per-tenant concurrency and admission pause. |
| 45 | **Autoscaling** | No autoscaling config. | Scale worker pool independently from queue lag and resource metrics when needed. |
| 46 | **Horizontal scaling** | Local DB/storage and in-process worker constrain replicas. | Requires shared DB, storage, queue, distributed rate limit and session strategy first. |
| 47 | **Vertical scaling** | Possible for single process; no sizing benchmark. | Short-term lever only; benchmark CPU/memory/IO before resizing. |
| 48 | **CDN** | None evidenced. | Use for static assets and carefully authorized media delivery after private access model. |
| 49 | **Edge caching** | None. | Optional for immutable public assets; never cache private tenant content without safe keys. |
| 50 | **Cache invalidation** | Shot cache fingerprint invalidation exists; general cache absent. | Version every render input; define purge for mutable assets and renderer upgrades. |
| 51 | **Feature flags** | Server kill switches for uploads/renders/package tests. | Keep server-enforced; add gradual rollout flags only when operationally useful. |
| 52 | **Blue-green deployments** | No deployment strategy evidenced. | Proposed if platform supports; requires compatible schema migration and rollback. |
| 53 | **Canary releases** | None. | Optional for risky production changes with health-based promotion/rollback. |
| 54 | **Rolling deployments** | No deployment config. | Target platform feature after API/worker statelessness and graceful shutdown. |
| 55 | **Rollbacks** | No automated rollback evidence. | Before launch: tested artifact rollback and forward/backward-compatible DB migration plan. |
| 56 | **Health checks** | `/api/health` reports FFmpeg, kill switches and time. | Split liveness/readiness; dependency readiness must be safe and non-leaky. |
| 57 | **Liveness/readiness probes** | No container probes; basic health route only. | Add platform-native probes after containerized deployment. |
| 58 | **Monitoring** | No production monitoring backend evidenced. | Before launch: API, DB, queue, worker, provider, cost and security alerts. |
| 59 | **Logging** | Console logs and `audit_logs`; error redaction intent. | Before launch: structured centralized redacted logs with access/retention controls. |
| 60 | **Distributed tracing** | No trace instrumentation evidenced. | Add correlation/trace IDs across API-provider-queue-worker when split. |
| 61 | **Metrics** | Health endpoint/job progress, no exporter evidenced. | Add RED metrics and queue/render/business/security metrics. |
| 62 | **Alerts** | No alert config evidenced. | Before launch: actionable alerts with human owner and runbooks. |
| 63 | **SLOs** | No measured SLOs. | Define after baseline; separate API availability from asynchronous render success. |
| 64 | **SLIs** | No SLI dashboard. | Measure request success/latency, queue age, render QA, output availability and provider errors. |
| 65 | **Error budgets** | None. | Adopt after SLOs are stable; not a component or MVP prerequisite. |
| 66 | **Observability** | Partial job events, audit logs and health endpoint. | Before launch: minimum logs/metrics/alerts; tracing as service boundaries grow. |
| 67 | **Secrets management** | Optional provider keys via environment; managed secret store not evidenced. | Before launch: managed secret store, least privilege, rotation and redaction. |
| 68 | **IAM** | No cloud IAM config. | Before cloud deployment: distinct least-privilege identities per API/worker/storage/deploy. |
| 69 | **OAuth** | No OAuth integration evidenced; local email/password routes exist. | Optional managed IdP; do not add without migration and account-linking plan. |
| 70 | **JWT rotation** | Current session design uses opaque cookie tokens, not JWT. | Not applicable unless auth architecture changes; maintain session rotation/revocation. |
| 71 | **TLS** | HSTS header in production mode; actual TLS edge not inspected. | Before public release: verify TLS at edge and service-to-service links. |
| 72 | **Encryption at rest** | No storage/disk/KMS config evidence. | Before production: provider encryption and encrypted backups; protect MFA secrets with managed keys. |
| 73 | **Encryption in transit** | HSTS intent; no end-to-end TLS test. | Before launch: enforce HTTPS and verify internal remote service TLS. |
| 74 | **WAF** | None evidenced. | Optional managed WAF at public edge; never substitute for authorization. |
| 75 | **DDoS protection** | No provider config. | Before public exposure: hosting DDoS controls, rate limits and abuse runbooks. |
| 76 | **CORS** | No explicit CORS middleware found in `server/index.ts`. | Review same-origin deployment; if cross-origin is needed, allowlist exact origins and credentials safely. |
| 77 | **CSRF** | Dedicated CSRF enforcement not demonstrated in source/audit. | Before launch: cookie-auth Origin/CSRF protection and browser regression tests. |
| 78 | **SQL injection** | Parameterized SQL patterns are visible in inspected routes/helpers. | Continue parameterization; complete route-wide review and negative tests. |
| 79 | **XSS** | React escapes text by default; CSP and all sinks not verified. | Before launch: audit unsafe HTML sinks, CSP, URL handling and output encoding. |
| 80 | **SSRF** | No general remote URL fetch subsystem evidenced. | Before enabling URL import: DNS/IP/redirect validation, allowlist and metadata blocking. |
| 81 | **Database migrations** | CREATE TABLE IF NOT EXISTS plus ad-hoc ALTER in startup; no migration runner. | Before production schema evolution: versioned, reviewed, rehearsed migrations. |
| 82 | **Schema versioning** | No explicit migration version table evidenced. | Add migration history before production database changes. |
| 83 | **Disaster recovery** | Restore drill not evidenced; security release gate outstanding. | Before launch: encrypted backup and isolated restore test with evidence. |
| 84 | **Backups** | DB/WAL/SHM/archive artifacts exist; scheduled policy not proven. | Define encrypted offsite backup, retention, access, and periodic restore. |
| 85 | **Failover** | No HA failover topology. | Not implemented; define RTO/RPO and managed failover before production scale. |
| 86 | **Multi-region deployment** | None. | Not currently justified; adds data residency, consistency, key and cost complexity. |
| 87 | **Chaos engineering** | No chaos testing evidence. | Later: targeted fault injection in isolated staging after basic reliability gates. |
| 88 | **Cost optimization** | `usage_records` records quantity/unit/cost fields; no customer billing ledger. | Before paid launch: per-generation cost attribution, budgets, provider/render cost reconciliation. |
| 89 | **Cold starts** | Long-running Node API; no serverless deployment. | Not applicable to current topology; measure only if serverless adopted. |
| 90 | **Serverless limits** | No serverless runtime. | Avoid for long renders unless jobs are offloaded to durable isolated workers. |
| 91 | **Latency** | No measured latency report. | Measure by route/task; no unsupported latency claims. |
| 92 | **Throughput** | No capacity/load test evidence. | Before public scale: realistic load tests across API, DB, queue and render pipeline. |
| 93 | **p99 latency** | No p99 metrics. | Instrument and set target after workload baseline. |
| 94 | **Tail latency** | Not measured. | Track provider/DB tails; timeouts and bulkheads protect interactive paths. |
| 95 | **Network partitions** | No distributed deployment topology. | For future remote dependencies: explicit retry, idempotency and degraded-mode behavior. |
| 96 | **Clock skew** | No explicit clock policy; ISO timestamps/Date used. | Use UTC/NTP-managed hosts; do not trust client clocks for security/billing. |
| 97 | **DNS** | No DNS configuration supplied. | Use managed DNS, TLS validation and controlled changes. |
| 98 | **TCP vs UDP** | HTTP app traffic uses TCP; no UDP subsystem. | TCP is appropriate for current APIs; transport choice is infrastructure concern. |
| 99 | **HTTP/2 and HTTP/3** | No protocol config evidence. | Enable at edge if supported and measured; not an app architecture prerequisite. |
| 100 | **gRPC** | Not used. | Not justified for current modular monolith; revisit only for service contracts with need. |
| 101 | **Webhooks** | No payment/provider webhook subsystem. | Before billing: signed webhook inbox, replay protection, idempotency and reconciliation. |
| 102 | **API versioning** | No `/v1` namespace evidenced. | Version before committing external public API compatibility. |
| 103 | **Semantic versioning** | Package is 0.1.0; API/renderer compatibility policy absent. | Define API and renderer contract versions before external integrations. |
| 104 | **Infrastructure as Code** | No IaC files evidenced. | Before production: declarative, reviewed infrastructure definitions. |
| 105 | **Terraform** | No Terraform config. | One possible IaC choice; use only if infrastructure footprint warrants it. |
| 106 | **Helm charts** | No Kubernetes/Helm config. | Not applicable unless Kubernetes is approved. |
| 107 | **Build caching** | Vite tooling and render shot cache; no CI cache evidence. | Use lockfile-aware CI cache if beneficial; preserve artifact provenance. |
| 108 | **Dependency management** | `package-lock.json` exists; Python lock/requirements manifest not found in inspected tree. | Pin Node/Python/FFmpeg/renderer inputs and scan vulnerabilities. |
| 109 | **Production incidents** | No incident log/system evidence. | Before public launch: incident severity, owner, escalation and evidence procedure. |
| 110 | **On-call** | No rota/contact evidence. | Before public launch: assign a human operational owner and coverage. |
| 111 | **Postmortems** | No postmortem process evidence. | Create blameless postmortem template and track corrective actions after incidents. |


## Appendix B — Additional communication, consistency and incident diagrams

### M. Synchronous and asynchronous request boundaries

```mermaid
flowchart LR
  Browser[Browser] -->|short HTTP request| API[API] 
  API -->|validate + authorize| Domain[Domain module]
  Domain -->|short transaction| DB[(Database)]
  Domain -->|202 Accepted + job ID| Browser
  Domain -->|enqueue IDs only| Queue[(Durable queue)]
  Queue --> Worker[Worker]
  Worker -->|scoped input/output| Storage[(Private storage)]
  Worker -->|job state/events| DB
  Browser -->|poll or SSE| API
```

Interactive requests must not wait for a complete video render. API responses acknowledge durable job admission; worker status is observed separately.

### N. Approval and data consistency boundary

```mermaid
flowchart TD
  Edit[User edits plan] --> Revision[Persist new revision + hash]
  Revision --> Invalidate[Invalidate prior approval]
  Invalidate --> Review[User reviews exact revision]
  Review --> Approve[Explicit approval request]
  Approve --> Check{Owner + current hash + policy valid?}
  Check -->|No| Reject[Reject; no render job]
  Check -->|Yes| Tx[Atomic approval + job admission transaction]
  Tx --> Outbox[Persist outbox/job intent]
  Outbox --> Queue[Queue publisher]
  Queue --> Render[Render job]
```

Approval, job admission and future credit reservation must have explicit transaction boundaries. External queue publication should use an outbox or equivalent recoverable pattern to avoid committing a job state without enqueueing it.

### O. Incident response and recovery

```mermaid
flowchart TD
  Signal[Alert / customer report] --> Triage[Human triage + severity]
  Triage --> Contain[Contain: disable feature, revoke key, isolate worker]
  Contain --> Preserve[Preserve logs, hashes and evidence]
  Preserve --> Scope[Determine tenants, assets and systems affected]
  Scope --> Recover[Restore / rotate / patch / validate] 
  Recover --> Notify[Customer / regulator notification assessment]
  Notify --> Review[Postmortem + corrective actions]
  Review --> Verify[Regression test + release gate review]
```

Incident response is a human-owned operational process. An AI coding agent cannot approve its own security exception or declare a breach resolved without evidence.

## Appendix C — Glossary

| Term | Meaning |
|---|---|
| API / control plane | Customer-facing logic that authenticates, authorizes, plans and schedules work |
| Asset | Uploaded or generated media with metadata, ownership and storage key |
| Approval hash | Digest of the exact render-affecting plan revision approved by the user |
| Backpressure | Admission control preventing work from exceeding safe processing capacity |
| BOLA | Broken Object Level Authorization |
| Circuit breaker | Temporarily stops calls to a failing dependency |
| DLQ | Dead-letter queue for jobs that exhausted retry policy |
| Idempotency | Repeated operation does not duplicate side effects |
| LLM | Large language model |
| RLS | Database Row-Level Security |
| SLI | Service Level Indicator |
| SLO | Service Level Objective |
| Tenant | Customer isolation boundary; current schema is user-owned rather than organization-based |
| Worker | Background process executing a bounded job |
| Renderer | Deterministic code pipeline producing media from structured plans and assets |

## Final verification report

- Canonical document: `docs/architecture/SYSTEM_DESIGN.md`.
- Existing source architecture was cross-checked against `server/index.ts`, `server/db.ts`, `server/lib/*`, `server/routes/*`, `package.json`, `.env.example`, README, AGENTS, PRD, FEATURES, SECURITY, tests and progress/audit docs.
- Current database schema: 19 tables identified in `server/db.ts`.
- Mermaid diagrams: 12 total in the final document (the nine existing architecture diagrams plus three additional diagrams M–O).
- Supplied system-design concepts: 111/111 assessed individually.
- Current and proposed architecture are distinguished; missing infrastructure is not represented as implemented.
- Major missing components: production-ready identity/MFA/recovery, formal migrations, managed DB, private object storage, isolated render workers, external durable queue, payment/credit ledger, centralized observability, CI/CD security gates, verified backup/restore and independent penetration test.
- Unresolved questions and missing master-plan reference are recorded in the risks/open-questions section.
- Source code, database, dependency manifests, environment configuration and deployment configuration were not modified.
- No packages were installed; no app tests, build, live deployment inspection, load test, Mermaid renderer, or external security test was run for this documentation task. Markdown fence and diagram-count checks are static validation only.
- The root `CLAUDE.md` policy was not present in the inspected archive; `AGENTS.md` exists. The requested five-tool policy cannot be confirmed from this snapshot.

**Change policy:** update this blueprint whenever a component, data boundary, renderer contract, provider, deployment topology, or release gate changes. Every “implemented” claim must be backed by source and, where applicable, a current test or operational artifact.
