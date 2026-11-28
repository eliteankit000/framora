# FRAMORA — Universal AI Agent Development Guide

> **Source-completeness status: INCOMPLETE — owner conversation export required.**
> This guide is grounded in the supplied FRAMORA repository archive and the project context available in this ChatGPT session. The complete original FRAMORA planning conversation is not accessible here. Do not treat this draft as a complete extraction of that conversation or silently fill its gaps. Before declaring this guide final, obtain the conversation export or run the reconciliation task in the original conversation and update the decision inventory.

**Product:** FRAMORA  
**Tagline:** Where Ideas Become Motion.  
**Document role:** Canonical, vendor-neutral development instruction manual for all AI coding agents.  
**Evidence baseline:** Supplied `FRAMORA_PROJECT_WITH_CLAUDE.zip` and its documentation inspected 2026-11-24.  
**Target date recorded in PRD:** 2027-01-01, conditional on release gates; not permission to skip them.

## How every coding agent must use this guide

Every AI coding agent—Claude Code, Codex, Cursor, Gemini, Antigravity, Copilot, Windsurf or another capable agent—MUST read this document before substantial planning, implementation, review, security, migration or deployment work. Read the relevant specialist specifications and inspect the actual checkout before acting. If the agent does not automatically load this file, the user or agent must explicitly open it at the start of the task.

This file is the canonical general policy. `CLAUDE.md` remains the Claude/development-toolkit policy; do not overwrite, rename, delete or merge it into this file. `AGENTS.md` and other agent entrypoints should contain only a short pointer to this guide plus their existing specific instructions. Never assume a Markdown filename is automatically loaded by every tool.

**Status labels used throughout**
- **APPROVED** — explicitly recorded owner decision in the available decision register or current project instructions.
- **REQUIRED** — normative product/security requirement; not necessarily implemented.
- **VERIFIED CURRENT IMPLEMENTATION** — present in the inspected source snapshot; not proof of production readiness or independent security verification.
- **DOCUMENTED** — stated by a project document; source/runtime verification may be incomplete.
- **PROPOSED** — target recommendation; not approved unless separately marked.
- **OPEN DECISION** — requires owner decision.
- **BLOCKED** — must not proceed until named dependency or release gate is resolved.
- **UNKNOWN** — evidence unavailable.

---

## Table of contents

1. [Document purpose and authority](#1-document-purpose-and-authority)
2. [FRAMORA product identity](#2-framora-product-identity)
3. [Product vision and objectives](#3-product-vision-and-objectives)
4. [Source-of-truth rules](#4-source-of-truth-rules)
5. [Documentation hierarchy](#5-documentation-hierarchy)
6. [Conflict resolution](#6-conflict-resolution)
7. [Product scope and features](#7-product-scope-and-features)
8. [User roles and permissions](#8-user-roles-and-permissions)
9. [User journeys](#9-user-journeys)
10. [UI and design rules](#10-ui-and-design-rules)
11. [System architecture overview](#11-system-architecture-overview)
12. [Component responsibilities](#12-component-responsibilities)
13. [Database principles](#13-database-principles)
14. [API principles](#14-api-principles)
15. [Video production lifecycle](#15-video-production-lifecycle)
16. [Rendering and worker rules](#16-rendering-and-worker-rules)
17. [AI provider architecture](#17-ai-provider-architecture)
18. [Billing and credit rules](#18-billing-and-credit-rules)
19. [Security requirements](#19-security-requirements)
20. [Data protection](#20-data-protection)
21. [Scalability and performance](#21-scalability-and-performance)
22. [Reliability and fault tolerance](#22-reliability-and-fault-tolerance)
23. [Development tool policy](#23-development-tool-policy)
24. [Coding standards](#24-coding-standards)
25. [Development workflow](#25-development-workflow)
26. [Testing and verification](#26-testing-and-verification)
27. [Documentation maintenance](#27-documentation-maintenance)
28. [Token and cost efficiency](#28-token-and-cost-efficiency)
29. [Human approval requirements](#29-human-approval-requirements)
30. [Implementation status rules](#30-implementation-status-rules)
31. [Known issues and constraints](#31-known-issues-and-constraints)
32. [Open decisions](#32-open-decisions)
33. [Task completion reporting](#33-task-completion-reporting)
34. [Glossary](#34-glossary)

---

## 1. Document purpose and authority

This guide defines how AI agents understand, plan, implement, test, secure and maintain FRAMORA. It prevents product drift, invented capabilities, unsafe shortcuts, destructive rewrites, duplicated specifications and unsupported completion claims.

It is a cross-agent policy, not a replacement for detailed product or technical specifications. The PRD governs product intent; specialist documents govern their domains; source code proves only what is currently present. A successful build does not prove a feature, security control or deployment is production-ready.

**Agent operating contract**
1. Read this guide and relevant source documents before substantial work.
2. Inspect the current repository and Git status before editing.
3. Reuse existing work; do not restart or rewrite without evidence and approval.
4. Make the smallest complete, reversible change.
5. Validate server-side behavior, permissions, failure states and data integrity.
6. Run relevant deterministic checks and report exact results.
7. Update the correct documentation and progress ledger.
8. Stop and ask when a material requirement is ambiguous or blocked.

Do not modify application source during documentation-only tasks. Do not claim access to conversation history, infrastructure, secrets, accounts or tools that you did not actually inspect.

## 2. FRAMORA product identity

| Attribute | Decision |
|---|---|
| Product name | **FRAMORA** — APPROVED |
| Tagline | **Where Ideas Become Motion.** — APPROVED |
| Category | AI-assisted, code-driven video production SaaS |
| Market | Global, including India and international customers — APPROVED |
| Product interaction | Chat-first creative workspace with contextual editing controls — APPROVED |
| MVP rendering | Cloud rendering only — APPROVED |
| Brand direction | Preserve existing logo and identity; warm-cream/light-only interface — APPROVED |
| Primary accent | Restrained violet `#6244C5` — APPROVED |
| Legacy naming | `VISTOON` is the former product name. Preserve compatibility-sensitive internal identifiers until a separately approved migration. |

Do not redesign the logo, rename internal identifiers, change product positioning, introduce dark mode or invent a new visual identity without explicit owner approval. Brand and compatibility details are recorded in `docs/BRAND_NAMING_DECISION.md`, `docs/BRAND_REFERENCE_INVENTORY.md`, `DESIGN.md`, `PRD.md` and `PRD_DECISION_REGISTER.md`.

## 3. Product vision and objectives

FRAMORA helps creators move from an idea, title, script, narration, uploaded media or visual reference to an editable, structured production plan, storyboard/timeline, explicit approval, deterministic cloud-rendered video and quality-checked private output.

It is not merely a chatbot, prompt wrapper or generic AI text-to-video tool. AI interprets, analyzes, drafts and proposes structured operations. Deterministic application code and approved render engines execute production.

**Primary launch customer segments (PRD):**
1. Independent YouTube creators and explainer/documentary creators.
2. Short-form creators and solo social publishers.
3. Small businesses, educators and marketing operators.
4. Agencies are later v1.x; enterprise is not the launch target.

**Approved product goals:** complete the mandatory production workflow; keep scripts/scenes/timelines editable; support uploaded narration and an approved voice path; use verified styles only; render through deterministic code; validate output before delivery; enforce tenant authorization; meter usage without duplicate charges; provide actionable failure/retry states; maintain auditable security/release evidence.

**Business outcomes to measure:** activation, project-to-first-render conversion, approval-to-render conversion, render success, queue wait, QA failures, retention, paid conversion, contribution margin, provider cost per generation, render cost per completed minute, storage per active customer and credit/refund reconciliation. Do not infer profitability from video count or unused credits.

## 4. Source-of-truth rules

Use evidence, not convenience. For every material requirement or decision, record the source path and section. Distinguish owner-approved decisions from recommendations, historical notes, prototypes and current implementation evidence.

Available conversation context is incomplete. The full original FRAMORA planning conversation was not accessible during this task. A prior-context summary is useful for orientation but is not a substitute for the full source. The owner must provide the conversation export or run a reconciliation in that original conversation before this guide can be marked source-complete.

Never:
- Claim to have read inaccessible messages or files.
- Convert a recommendation into an approved decision.
- Treat an existing UI control, DB table, test fixture or README claim as proof of end-to-end capability.
- Silently discard an earlier requirement.
- Invent IDs, prices, provider limits, model names, acceptance criteria or infrastructure.
- Resolve a consequential conflict by choosing the easiest implementation.

## 5. Documentation hierarchy

The current supplied project archive contains the documents below. Paths are relative to the repository root.

| Document | Governs | Availability/status in inspected archive |
|---|---|---|
| `AI_AGENT_GUIDE.md` | Universal cross-agent behavior and engineering policy | This document; source-incomplete draft |
| `CLAUDE.md` | Claude Code instructions and approved development-toolkit policy | Present; preserve unchanged |
| `AGENTS.md` | Shared agent entrypoint and project continuity | Present; pointer added to this guide |
| `PRD.md` | Product vision, scope, roles, business rules and product requirements | Present |
| `FEATURES.md` | Feature workflows, states, permissions and acceptance | Present |
| `DESIGN.md` | Brand, tokens, screens, interactions and accessibility guidance | Present |
| `ARCHITECTURE.md` | Architecture overview and current/target boundaries | Present |
| `docs/architecture/SYSTEM_DESIGN.md` | Detailed system design, diagrams, alternatives and concept assessments | Present |
| `docs/SECURITY.md` | Security controls, threat model, findings and release gates | Present |
| `PRD_DECISION_REGISTER.md` | Approved decisions, evidence, proposals and open decisions | Present |
| `PRD_REQUIREMENTS_TRACEABILITY.md` | Requirement traceability | Present |
| `PRD_LAUNCH_READINESS.md` | Launch gates and conditional go/no-go | Present |
| `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` | Development sequence, modules, acceptance and security requirements | Present |
| `docs/DEVELOPMENT_PROGRESS.md` | Historical progress and evidence ledger | Present |
| `docs/audit/*`, `docs/security/*` | Security findings, remediation, MFA and recovery evidence | Present |
| `docs/BRAND_NAMING_DECISION.md`, `docs/BRAND_REFERENCE_INVENTORY.md` | Naming and brand evidence | Present |
| `API_SPEC.md` | Canonical API contracts | Missing as standalone file |
| `DATABASE_SCHEMA.md` | Canonical schema/migration contract | Missing as standalone file |
| `VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | Renderer and production contracts | Missing as standalone file |
| `AI_PROVIDER_SPEC.md` | Provider registry, task routing and usage contracts | Missing as standalone file |
| `BILLING_AND_CREDITS_SPEC.md` | Pricing, plans, credits and ledger contracts | Missing as standalone file |
| `TEST_PLAN.md` | Full verification matrix | Missing as standalone file |
| `IMPLEMENTATION_PLAN.md` | Approved engineering backlog | Missing as standalone file; use 30-day plan and progress ledger |
| `DEPLOYMENT_AND_OPERATIONS_RUNBOOK.md` | Deployment and operational procedures | Missing as standalone file |
| `PRIVACY_AND_DATA_GOVERNANCE.md` | Privacy, retention and data governance | Missing as standalone file |

Do not create every missing file merely to satisfy a list. Create a specialist specification only when the work requires it, the owner authorizes it where consequential, and it adds value rather than duplicating existing authoritative content. Until then, clearly label the relevant gaps.

## 6. Conflict resolution

Apply this precedence:
1. Latest explicit owner-approved decision, within its stated scope.
2. Approved PRD and durable decision register.
3. Approved detailed feature requirements.
4. Mandatory security requirements and release gates.
5. Domain-specific technical specifications.
6. Architecture and system design.
7. Existing implementation as evidence of current behavior, not approval.
8. Historical plans and unapproved recommendations.

Security controls are not weakened by this ordering. An implementation convenience cannot override a mandatory security gate.

When sources conflict:
- Identify both file paths and exact sections.
- State the competing requirements and evidence.
- Check for a later explicit owner decision.
- If unresolved, mark **BLOCKED / OPEN DECISION** and ask the owner.
- Record the decision and rationale in the decision register before implementing consequential behavior.

Known reconciliations in the current documentation: FRAMORA is the public brand while legacy VISTOON identifiers remain; current source is Vite/React + Express + SQLite, not the stale Next.js/Prisma draft; Remotion/PocketSphinx/Chromium are not verified installed; cloud-only rendering and no generative video models govern MVP. See `ARCHITECTURE.md` §5.1 and `PRD_DECISION_REGISTER.md` §5.

## 7. Product scope and features

`FEATURES.md` and the PRD feature catalogue are the detailed contracts. Preserve feature IDs and statuses; do not invent them. The PRD lists FRM-001 through FRM-050. Important launch-scope examples:

| Feature IDs | Area | PRD priority / boundary |
|---|---|---|
| FRM-001–008 | Entry, identity, workspace, projects, assets, scripts and exact length | Mix of SHOULD/MUST; account and production workspace are MUST |
| FRM-009–011 | DNA and reference analysis/profiles | COULD/SHOULD; limited or beta where accuracy, rights and privacy need proof |
| FRM-012–016 | Admin package inspection, style discovery/lifecycle/testing and user library | Admin and style lifecycle requirements are MUST; isolated testing is mandatory |
| FRM-017–025 | Preflight, voiceover, transcription/alignment, beats, scene mapping, timeline and storyboard | Core production capabilities; use only tested provider/renderer combinations |
| FRM-026–031 | Hybrid editor, non-destructive tracks, AI edits, effects, audio and captions | Bounded editor only; full NLE and unsupported effects are not promised |
| FRM-032–036 | Cloud jobs, deterministic renderer, cache, encode/QA and usage | MUST; no completion before output QA |
| FRM-037–041 | Payment, notifications, admin, audit, export/deletion | Payment only if the entire payment/legal/ledger path is complete; audit and lifecycle controls required |
| FRM-042–050 | Teams, marketplace, public API, local rendering, analytics, formats, provider controls, design/accessibility, search | Explicit exclusions/deferred/conditional as detailed in PRD |

**Explicit v1 exclusions:** local rendering/desktop agent; AI video-generation/text-to-video APIs as core renderer; arbitrary user executable plugins; public style marketplace; public API/webhooks unless separately approved; team collaboration/shared workspaces; advanced NLE capabilities without verified renderer support; unlimited generation; guaranteed virality or perfect sync; guaranteed 100,000 concurrent users; unapproved providers/models/payment processors.

Feature status must be tracked separately as designed, documented, implemented, integrated, tested, verified and production-ready. Consult the exact feature specification before changing any workflow.

## 8. User roles and permissions

The available requirements and implementation identify guest, authenticated user and administrator roles. Do not invent additional customer roles or organization/team permissions.

- **Guest:** may access public entry and permitted authentication flows only.
- **User:** may access only their own projects, scripts, assets, references, storyboards, jobs, outputs, usage and settings, subject to account verification and entitlements.
- **Admin:** privileged operations require explicit server-side authorization, approved MFA, secure bootstrap/recovery and audit. Admin package/style upload, inspection, isolated testing and publication are admin-only.

The current implementation has application-level ownership guards; SQLite has no RLS. Cross-tenant IDs must not disclose resource existence. Hiding UI controls is not authorization. Never accept client-supplied role, `is_admin`, permissions, owner, tenant ID, credit balance or provider cost.

Team workspaces, shared projects, agency roles, SSO and enterprise controls are not approved v1 assumptions.

## 9. User journeys

**First production:** visitor understands real product limits → secure registration and verified identity → create project → enter idea/title/script or upload supported media → validate and show measured metadata → upload narration or choose a supported voice option → transcript/timing and scene plan → choose a compatible verified style → edit storyboard/narration/timing/assets → review a versioned production summary → explicitly approve current revision → backend validates approval and reserves credits → async cloud render → output probe and QA → private delivery to owner → settle usage and preserve history.

**Project revision:** open owned project and revision → edit script/scenes/assets/timing → create new revision → previous approval becomes stale → validate and re-approve → render new revision; preserve previous output according to approved retention.

**Render failure:** show safe actionable reason and job reference → classify retryable/non-retryable → preserve source and plan → release/refund reservation according to approved ledger policy → retry idempotently where permitted → notify when resolved.

**Admin style publication:** authorized admin with approved MFA → quarantine package → static ZIP inspection → evidence-backed candidate discovery → human review → isolated sandbox test → persist QA evidence → publish only after verified state transition → show active published style to users. A sample MP4 is not proof of a style capability.

## 10. UI and design rules

Read `DESIGN.md` before frontend changes. The approved direction is warm, light-only and professional; use existing logo and components. No dark mode or theme toggle.

**Existing design tokens in source:** warm canvas `#FAF9F6`, sidebar `#F5F4F0`, white surface `#FFFFFF`, ink `#262624`, muted `#66636D`, line `#E8E6E1`, approved accent violet `#6244C5`, soft accent `#F0EDFF`; semantic success/warn/danger/info tokens are documented in `DESIGN.md`. Some semantic foreground/background combinations do not meet normal-text contrast; do not assume conformance. Use `ink` for body text on semantic surfaces where specified and validate actual combinations.

Use the existing React/TypeScript/Tailwind components, tokens, logo and icons. Avoid parallel design systems, unapproved font/UI-library dependencies, decorative neon gradients and false product claims.

The chat/conversation canvas is the primary creation surface. Use one transforming sidebar (collapsed icon-only, expanded labeled), project context header, contextual panels, production review and bounded editor surface. Keep user-facing stages understandable; hide internal queue/worker/FFmpeg terminology except genuine diagnostics.

Every screen needs real loading, empty, filtered-empty, permission-denied, error, disabled/busy and success states. Progress must reflect real backend state; percentages only when measured. No fake metrics, fake payment controls, fake progress or placeholder completion.

Accessibility is a target, not an existing certification: keyboard access, visible focus, labels, semantic controls, focus management, contrast, reflow, reduced motion and screen-reader announcements require testing. `DESIGN.md` documents known gaps including modal focus trap/restore, keyboard menus/tabs, progress semantics, tooltip focus behavior and contrast.

## 11. System architecture overview

**VERIFIED CURRENT IMPLEMENTATION — supplied archive only**
- Frontend: Vite, React 19, TypeScript, React Router and Tailwind.
- API: Express 5 + TypeScript, Zod validation, route groups for auth, projects, DNA, references, styles/admin and render.
- Persistence: `better-sqlite3`, local SQLite at legacy path `data/vistoon.db`, WAL and foreign keys.
- Storage: local filesystem directories for assets, outputs, storyboards and cache.
- Jobs: SQLite-backed `render_jobs`/events; worker starts in the API process.
- Renderer: bundled deterministic `vistoon-demo-kit@0.1.0` reference pipeline using Python/Pillow and FFmpeg/FFprobe.
- AI: optional server-side OpenAI/Anthropic adapter with deterministic local fallback; no full task router/cost registry.
- Billing: usage records and beta quotas; no integrated payment processor or customer credit ledger.
- Production startup: deliberately blocked in `server/index.ts`.

**NOT PRESENT / NOT VERIFIED in supplied snapshot:** PostgreSQL/Supabase, RLS, Redis/BullMQ, object storage/CDN, isolated deployed worker fleet, Docker worker images, payment provider, full AI gateway, production KMS, email delivery, centralized observability, production deployment, load capacity or live cloud configuration.

**PROPOSED target, not current implementation:** modular monolith control plane plus separately deployed isolated workers; managed relational database; private object storage; durable external queue/outbox; per-job sandboxed render workers; task-aware AI gateway; immutable credit ledger; centralized monitoring. Provider/hosting choices remain open. Do not add these technologies as if approved or already deployed.

No live repository, Git history, cloud account, production secrets, deployed environment or renderer bundle was available for this archive audit.

## 12. Component responsibilities

| Component | Responsibility / boundary | Current status |
|---|---|---|
| Web client | Chat-first workspace, editing, upload UI and status display; never trusted for authorization or financial truth | Vite/React app exists; functional/accessibility completeness not proven |
| API/control plane | Identity, policy, domain validation, ownership, orchestration and safe contracts | Express routes exist; production hold remains |
| Identity/session | Verify identity, sessions, role and MFA policy | Partial; production MFA/recovery/email verification blocked |
| Project/media domain | Own projects, immutable source assets, versions and authorized media access | SQLite/local storage implementation |
| AI gateway | Task allowlist, provider selection, schema validation, budget, privacy and usage reconciliation | Only basic adapter exists |
| Queue/orchestrator | Durable idempotent jobs and state transitions | SQLite worker in API process; not distributed |
| Rendering engine | Deterministic frames/audio/encoding and output QA | Bundled reference engine; supported matrix needs verification |
| Worker boundary | Isolated, least-privilege execution with resource limits | Separate production isolation not evidenced |
| Billing/credits | Entitlements, reservations, settlement and immutable financial ledger | Not integrated; beta usage only |
| Admin/style governance | Package quarantine, static inspection, isolated tests, verified publication | Partial; critical lifecycle finding remains |
| Observability/operations | Safe logs, metrics, tracing, alerting, backups and recovery | Basic health/log/audit only; production capability not evidenced |

Use adapter boundaries for external providers and render engines. Keep a modular monolith unless measured needs justify splitting services. Do not import future target architecture into source as a speculative rewrite.

## 13. Database principles

Inspect `server/db.ts`, all schema creation/alteration paths, current data and migration practices before database work. The current archive contains 19 tables: `users`, `sessions`, `audit_logs`, `projects`, `project_assets`, `scripts`, `dna_collections`, `dna_transcripts`, `dna_findings`, `reference_profiles`, `packages`, `animation_styles`, `style_tests`, `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `usage_records`, `settings`.

Requirements:
- Every tenant-owned read/write/delete/export/job/download is ownership-scoped server-side.
- Use appropriate foreign keys, unique constraints, indexes and transactions.
- Version structured JSON contracts; validate before persistence and execution.
- Preserve immutable source media and versioned edit operations.
- Financial events must be append-only, idempotent and transactionally settled.
- Use UTC timestamps and exact monetary representations per approved schema.
- Migrations must be explicit, tested, reviewed, backed up and recoverable.
- Never run destructive seeders/resets against shared or production data.
- Do not rename legacy DB names, columns, paths, environment variables, cookies, crypto AAD or historical records as a branding cleanup.

SQLite currently has no RLS. A future PostgreSQL/RLS migration is proposed and requires owner approval and a migration plan. `DATABASE_SCHEMA.md` is missing.

## 14. API principles

Follow existing route conventions and `API_SPEC.md` when it exists; do not invent endpoints or response formats if a contract already exists. The current API uses `/api/...`; `/api/v1` is a proposed target for new external contracts, not current behavior.

Every endpoint must:
- Validate path, query and body with strict server-side schemas.
- Derive identity from verified server context.
- Authorize before revealing resource existence or metadata.
- Reject privilege mass assignment and unknown mutation fields.
- Return stable safe errors; never expose stack traces, paths, SQL, tokens or provider secrets.
- Apply rate/resource limits, timeouts and idempotency for billable or async commands.
- Log request/correlation IDs without sensitive content.
- Test unauthorized, cross-tenant, invalid, duplicate and failure paths.

## 15. Video production lifecycle

The core lifecycle is:
1. User submits idea/title/script or supported media.
2. Server validates input, project ownership, file type/size and rights/consent.
3. Script is analyzed/generated/revised as requested.
4. Voiceover is uploaded or generated through an approved, tested provider path.
5. Speech is transcribed/aligned only through selected, validated tools; confidence/unsupported languages must be explicit.
6. Narrative beats and scene plans are generated as typed structured data.
7. Assets and style compatibility are validated.
8. Storyboard and timeline are prepared as editable revisions.
9. User reviews and edits the plan.
10. Server validates explicit approval against the exact current plan revision/hash.
11. Backend authorizes entitlement, atomically reserves credits and creates an idempotent async render job.
12. Isolated worker executes registered engine.
13. Output is probed, validated and QA checked.
14. Valid output is stored privately and access granted only to authorized owner.
15. Actual usage is reconciled; reservation settled/released according to ledger rules.
16. User is notified; project history records the revision/output.

**Hard invariant:** no render begins without backend-enforced approval for the current plan revision. A material edit invalidates prior approval. The AI model cannot approve its own work, authorize access, alter credits, choose arbitrary executable commands or bypass the registered workflow.

Editing is non-destructive: source media remains immutable; edits create versioned operations/revisions. The editor target is bounded and renderer-supported, not an assumed full NLE. Use integer frames/rational timebase where specified by the detailed architecture. AI editing is limited to typed, allowlisted, reversible operations tied to selected scope and revision.

## 16. Rendering and worker rules

MVP is cloud rendering only. Inspect and reuse the supplied pre-built renderer; do not rebuild it from scratch. The archive contains the bundled Python/Pillow + FFmpeg reference engine, but the separately referenced `studio-kit.zip` was not supplied. Remotion, HyperFrames, PocketSphinx and OpenCV are not verified as installed/integrated in this snapshot.

- Never use AI video-generation or text-to-video APIs as the core renderer.
- Never execute arbitrary user/package/model code in the API process.
- Imported packages are admin-only, quarantined and statically inspected; executable tests require isolated sandboxing.
- Never mark a style `VERIFIED` without a successful isolated render and required QA evidence.
- Never mark a render `COMPLETE` until a real output exists, probes/validation pass, required QA passes and durable private storage is confirmed.
- Use registered engines and supported style × ratio × resolution × frame-rate combinations only.
- Use bounded CPU, memory, disk, time, process and network permissions; workers must not inherit API/admin/database secrets.
- Make jobs idempotent; retry only safe stages; preserve event history; handle cancellation and cleanup.
- Validate uploads, archives, media metadata and paths; defend against traversal, symlinks, decompression bombs and parser vulnerabilities.
- Report unsupported combinations honestly; a preview/sample is not proof of production capability.

## 17. AI provider architecture

`AI_PROVIDER_SPEC.md` is missing. Current implementation is a limited server-side OpenAI/Anthropic adapter selected by environment variables with deterministic local fallback. This is not a production task-aware gateway.

Approved direction in the decision register:
- Anthropic is intended for complex customer-facing writing and scene/production planning.
- Economy models may handle simpler tasks only when capability and quality thresholds are met.
- ElevenLabs is the intended voice provider, subject to tested account, language, voice and feature availability.
- Deterministic code handles exact counting, arithmetic, validation, metadata and other predictable operations.
- No AI video-generation model API for actual rendering.

Target gateway requirements: task allowlist and capability registry; approved provider/model routing; input minimization; strict output schemas; quality gates; bounded timeout/retry/circuit breaker; explicit fallback policy; provider health; per-user/platform budgets; usage/cost reconciliation; idempotency; privacy controls; redacted logs; secret management.

Never expose keys to browsers. Never invent model names, prices, quotas, latency or capabilities. Never silently downgrade quality. A fallback must be approved for that task and disclose degraded capability when user-visible. Internal development AI costs are separate from customer-facing production usage.

## 18. Billing and credit rules

Hybrid direction is **subscription + monthly generation credits + optional purchased top-ups**. Exact plans, prices, currency, allocations, expiry, refund rules, taxes, payment processor and launch commercial policy remain OPEN.

Current `usage_records` is usage/cost metadata, not a wallet or customer credit ledger. No payment processor, subscription lifecycle, top-up lots, reservation/settlement ledger or signed webhook path is evidenced.

Before charging customers, implement and test:
- Server-defined plans and entitlements.
- Atomic credit reservation before expensive execution.
- Separate monthly and purchased lots, with explicit approved expiry/priority rules.
- Immutable append-only ledger entries.
- Idempotent settlement, release/refund and reconciliation.
- Concurrent-spend protection and transaction isolation.
- Signed webhook verification, replay protection and duplicate event handling.
- Accurate provider/render cost accounting and spending limits.
- Clear customer-visible usage and failure outcomes.

Never trust frontend balances, prices, role, provider costs or payment status. Do not accept payment or activate paid plans before legal/tax, payment, webhook, ledger, refund, support and operational gates pass. Never describe unused credits as earned profit.

## 19. Security requirements

Read `docs/SECURITY.md` and relevant `docs/audit/*` / `docs/security/*` before security-sensitive changes. Security outranks speed, token savings and convenience. The project targets OWASP ASVS Level 2 verification; this is a target, not a certification claim.

Mandatory controls include authentication, server-side authorization, tenant isolation, session security, MFA/recovery, CSRF, XSS, SQL injection prevention, SSRF defense, upload/archive validation, private storage, encryption/key custody, rate limiting, abuse protection, worker isolation, audit logs, monitoring, dependency/supply-chain controls, backup/restore and incident response.

Treat browser input, uploads, archives, references, AI prompts/responses, external API results and media as untrusted. Use least privilege, default deny, defense in depth and fail closed. Never disable security controls to pass tests. Never execute imported package code in the API server. Never allow arbitrary AI shell execution. Never expose secrets or sensitive user content in logs.

**Current release hold:** production startup is intentionally blocked. The contained administrator remains suspended. Do not remove the production guard, re-enable demo authentication, seed an admin, or bypass MFA/recovery. No agent may self-approve a security exception or production release.

## 20. Data protection

Minimize collected data and send only task-required customer content to approved providers. Keep projects, assets, references, storyboards, jobs, outputs and billing records tenant-isolated. Keep object keys non-guessable and storage private; verify authorization before issuing media/download access.

Maintain data inventory, classification, purpose, owner, storage location, access path, encryption, retention and deletion behavior. Retention periods, data residency, subprocessors and model-training policy require owner/legal decisions. Default to no customer-content model training absent explicit opt-in and legal review, as listed in the decision register.

Never log passwords, raw session tokens, API keys, MFA secrets, private media, full sensitive prompts or payment credentials. Use redaction and short-lived access. Data export/deletion and backup lifecycle must follow approved retention and legal-hold policies.

## 21. Scalability and performance

The long-term goal is 100,000 registered users, not 100,000 concurrent users or a render-throughput promise. Capacity must be established by workload modeling and reproducible load, queue, render, storage, DB and recovery tests.

Prefer a modular monolith control plane and separately isolated workers when justified. Add caching, distributed queues, autoscaling, read replicas, partitioning, sharding, Kubernetes or multi-region only with measured need and an ADR. Do not prematurely add microservices. A roughly $50/month prototype budget in the architecture document is not a credible all-in production budget for 100K registered users.

Track queue wait, render duration/failure, provider cost, storage growth, DB load, concurrency, throughput, retries and contribution margin. Do not publish SLOs or capacity claims without evidence.

## 22. Reliability and fault tolerance

Use durable state transitions, idempotency keys, bounded retries with backoff, timeouts, circuit breakers, backpressure and safe cancellation. Distinguish transient from permanent failures. Preserve user edits and source assets after failure. Avoid duplicate jobs, duplicate charges and inconsistent approval/job states.

For async work, persist intent and state before dispatch; target transactional outbox or equivalent consistency pattern is proposed, not current. Reconcile uncertain provider/payment outcomes instead of assuming success/failure. Use structured, redacted logs and correlation IDs. Define health versus readiness. Backups are not proven until restore drills succeed. Keep incident response, rollback and kill-switch procedures documented and tested.

## 23. Development tool policy

The five approved external AI development tools are defined in the existing root `CLAUDE.md`:
1. BMAD Method — major product/architecture planning and epics/stories.
2. OpenSpec — significant feature proposals, specs, designs, tasks and verification.
3. Graphify — targeted local codebase/dependency analysis.
4. Ponytail — minimal maintainable implementation and avoiding overengineering.
5. Claude-Mem — selective technical memory and prior decision retrieval.

Use only when useful; do not force all five into every task. Do not install unapproved AI coding frameworks, skills, memory systems, research agents or security agents without explicit owner approval. Ordinary application utilities such as Git, TypeScript, ESLint, Prettier, build/test tools and approved scanners are not competing AI agent frameworks.

**Strict separation:** these tools are development-only. They must not become product features, runtime dependencies, application imports, bundled executables, customer services or production worker dependencies. Keep repositories, caches, databases, credentials and virtual environments outside the FRAMORA application directory where possible. Never store secrets/customer data in development memory. Check tool availability before claiming use; do not silently install substitutes or purchase services.

## 24. Coding standards

- Inspect before editing; search for existing implementations and tests.
- Prefer small, typed, modular, maintainable changes.
- Reuse existing components, services, utilities and established naming.
- Validate all untrusted inputs and outputs at trust boundaries.
- Keep business logic server-authoritative and avoid duplicated frontend/backend rules.
- Use explicit error types and safe user-facing errors.
- Avoid unnecessary dependencies, abstractions, generated files and broad refactors.
- Preserve compatibility and data; use migrations for schema changes.
- Do not change security, billing, identity, renderer or deployment behavior without targeted tests and review.
- No fake buttons, hardcoded success, mock production data or fabricated progress.
- Never overwrite working code without understanding purpose and regression impact.

## 25. Development workflow

For every significant task:
1. Discover requirement IDs, user roles, states and acceptance criteria.
2. Read the governing product, design, architecture and security sections.
3. Retrieve relevant approved decisions/memory where available.
4. Inspect the exact source files, callers, data model, tests and dependency graph.
5. Identify trust boundaries, data ownership, failure modes and rollback needs.
6. Write a concise plan and list files expected to change.
7. Use BMAD for major initiatives and OpenSpec for significant feature/architecture changes; skip heavyweight ceremony for trivial fixes.
8. Implement one focused milestone.
9. Run targeted deterministic checks and regression tests.
10. Review security, diff, docs and progress ledger.
11. Report actual results and blockers; wait before moving to the next dependent milestone where user workflow requires it.

Do not read the whole repository when targeted exploration is sufficient. Do not launch duplicate agents for the same analysis.

## 26. Testing and verification

Use existing project commands from `package.json` and actual test configuration; do not invent command names. The archive documents scripts such as `build`, `typecheck` and `test`, but each command must be confirmed in the current checkout before use.

For meaningful changes, run applicable formatting, lint, typecheck, unit, integration, end-to-end, migration, security and build checks. Test happy paths, invalid inputs, boundary conditions, cross-tenant access, role restrictions, retry/idempotency, concurrency, provider failures, upload attacks, worker failure and rollback as relevant.

For UI, test responsive widths, keyboard, focus, accessibility semantics, loading/empty/error/success and real API behavior. For render changes, test supported style/ratio combinations in isolation and validate output media properties and QA. For financial changes, test atomic reservation/settlement, duplicate webhooks, race conditions and reconciliation.

Record command, environment, exit status, relevant output and known gaps. A historical report is not a current run. A successful build is not functional verification. No tests means status NOT TESTED, not PASS.

## 27. Documentation maintenance

Update the authoritative document when behavior or decisions change:
- Product scope/business rules → `PRD.md` and decision register.
- Feature behavior/acceptance → `FEATURES.md`.
- UI/brand/interactions → `DESIGN.md`.
- Architecture/component boundaries → `ARCHITECTURE.md` and/or `docs/architecture/SYSTEM_DESIGN.md`.
- Security controls/findings → `docs/SECURITY.md` and relevant audit evidence.
- API/schema/renderer/AI/billing contracts → their specialist specification when created.
- Tests → test plan or relevant test documentation.
- Progress → `docs/DEVELOPMENT_PROGRESS.md` and approved implementation backlog.
- Operations → deployment/operations runbook when created.

Do not duplicate detailed specifications in this guide. Keep this guide focused on agent rules, navigation, status and invariants. Update the decision register for new approved or open decisions.

## 28. Token and cost efficiency

Use targeted file reads, focused search, relevant context retrieval and concise plans. Prefer deterministic commands for formatting, counting, schema checks and tests. Reuse verified work; do not repeatedly reread unchanged files, regenerate docs without reason, invoke all tools for every task or ask AI to do deterministic work.

Efficiency never justifies reducing test coverage, correctness, security, privacy, maintainability or documentation accuracy. Never silently route customer tasks to a cheaper model if quality requirements are not met.

## 29. Human approval requirements

Obtain explicit owner approval before:
- Changing product scope, brand, major user journeys or approved feature priorities.
- Replacing major architecture, DB provider, identity provider, storage, queue, renderer or payment provider.
- Deleting/migrating production data or changing compatibility-sensitive identifiers.
- Changing security controls, accepting security risk or unblocking production.
- Modifying production infrastructure or deploying.
- Purchasing paid services, enabling paid subscriptions or changing pricing/refund/tax policy.
- Adding major dependencies or unapproved AI development frameworks.
- Performing destructive tests, irreversible operations or broad data migrations.
- Enabling new providers/models or materially changing customer-data sharing.

Do not ask for approval for routine, reversible implementation details already governed by approved specifications. If the required decision is open, mark it BLOCKED and ask one focused question.

## 30. Implementation status rules

Report status precisely:
- **DESIGNED:** documented target only.
- **DOCUMENTED:** requirements/spec exist.
- **IMPLEMENTED:** code exists.
- **INTEGRATED:** connected end-to-end to required systems.
- **TESTED:** relevant tests actually executed.
- **VERIFIED:** specified acceptance evidence passed in a named environment.
- **PRODUCTION-READY:** all release, security, operations, legal and independent review gates passed.

Do not skip levels. A mock, UI control, DB table, adapter, sample MP4 or isolated unit test does not prove an end-to-end capability. Do not mark a style VERIFIED or render COMPLETE without the evidence specified above.

## 31. Known issues and constraints

These findings are from the supplied archive snapshot, not a live production audit:
- Production startup is deliberately blocked.
- Administrator remains suspended; plaintext legacy MFA material and production key custody/recovery/replay protections remain unresolved.
- Email verification delivery and enforcement are missing.
- Style publication lifecycle has a critical finding requiring retest and server-side state-machine enforcement.
- Reference source asset ownership validation has a high-severity finding.
- Media subprocess environment inheritance, reference-analysis error disclosure and dedicated CSRF enforcement have unresolved findings.
- Boot script may terminate an unrelated process using a configured port.
- API worker is in-process; isolated production workers are missing.
- Local filesystem storage and SQLite do not establish multi-node production readiness.
- No PostgreSQL/RLS, Redis, cloud object storage, production payment integration, immutable credit ledger, deployed renderer bundle, production AI gateway, centralized observability or load-test evidence was established.
- The separate `studio-kit.zip` expected by some plans was not in the inspected archive.
- Browser accessibility/visual QA and independent security review/restore drills are not established by this documentation task.

See `docs/SECURITY.md`, `docs/audit/SECURITY_FINDINGS.md`, `docs/audit/SECURITY_REMEDIATION_REPORT.md`, MFA reports and `PRD_LAUNCH_READINESS.md`. Do not remove the production guard or reinterpret containment as readiness.

## 32. Open decisions

The current `PRD_DECISION_REGISTER.md` lists OPEN-001 through OPEN-030. In particular:
- Paid public launch versus controlled beta.
- Exact plans, prices, currency, credit allocations, top-up expiry/refund.
- Payment processor, taxes, invoicing, chargebacks and legal disclosures.
- Production database and identity provider.
- Object storage, region, queue and deployment/cloud provider.
- Location/version/license of the pre-built renderer.
- Supported style × aspect-ratio matrix, export formats/resolution/frame rate.
- Speech-to-text and forced-aligner choices/languages.
- ElevenLabs plan, voices, languages and settings.
- Image provider, if any.
- Public-launch scope for reference analysis.
- Exact bounded editor scope and narration-edit behavior.
- Retention, data residency, subprocessors and model-training policy.
- Notification channels, support service levels, global launch regions/currencies and capacity profile.

Always consult the live decision register before making a decision; do not assume this summary is exhaustive or current. Proposed target technologies in architecture docs are not owner-approved selections.

## 33. Task completion reporting

Every task report must include:

### Task
What was requested and what scope was completed?

### Requirements and sources
Requirement IDs, governing documents and decision status.

### Files inspected
Actual paths/modules reviewed.

### Files changed
Created, modified and deleted files; explicitly state if application source was untouched.

### Implementation
What changed and why; distinguish code from documentation.

### Verification
Exact commands, environment and tests executed.

### Results
PASS / FAIL / BLOCKED / NOT RUN, with evidence.

### Security and data
Authorization, tenant isolation, validation, secrets, data handling and risks considered.

### Documentation
Specifications, decision register and progress ledger updated.

### Remaining work and approvals
Known gaps, open decisions, rollback concerns and owner approvals needed.

Never claim success without evidence. Do not hide failed checks or omit unrun tests.

## 34. Glossary

| Term | Meaning |
|---|---|
| AI gateway | Server-side policy layer that selects approved models/providers for a task |
| Approval binding | Approval tied to an exact immutable production-plan revision/hash |
| Deterministic renderer | Registered code-driven engine that produces actual video frames/audio/output |
| Idempotency | Repeating a request safely without duplicate jobs, charges or side effects |
| RLS | Database row-level security; not present in the current SQLite implementation |
| Tenant isolation | Server-enforced separation of one user's/workspace's records and media from others |
| Style `VERIFIED` | Style passed the required isolated render test and QA evidence |
| Render `COMPLETE` | Output exists, is validated, passes required QA and is privately stored |
| Credit reservation | Atomic hold of customer entitlement before billable work |
| Credit settlement | Idempotent reconciliation of actual usage against a reservation |
| Non-destructive editing | Original media is preserved; edits create versioned operations/revisions |
| Outbox pattern | Persisted event intent dispatched reliably to an external queue |
| Current evidence | What the inspected source snapshot contains, not proof of production readiness |
| Open decision | Material choice that requires explicit product-owner approval |
