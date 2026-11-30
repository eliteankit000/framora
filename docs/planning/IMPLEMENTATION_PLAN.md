# FRAMORA — Implementation Plan

> **Status: INCOMPLETE — repository-aware planning draft.** The original FRAMORA planning conversation required by the supplied master prompt was not available in this workspace. This document is grounded in the accessible project snapshot and specifications only. It must be reconciled against the original conversation export and owner-approved decisions before it becomes the final authoritative delivery plan.

## 1. Document Information

| Field | Value |
|---|---|
| Document | `IMPLEMENTATION_PLAN.md` |
| Product | FRAMORA — Where Ideas Become Motion. |
| Legacy internal name | VISTOON (preserve compatibility identifiers unless an approved migration says otherwise) |
| Intended path | `docs/planning/IMPLEMENTATION_PLAN.md` |
| Prepared | 2026-11-24 |
| Target public launch recorded in project docs | 2027-01-01 — feasibility not established |
| Planning status | Incomplete; source reconciliation and owner decisions required |
| Scope | Documentation only; no application implementation performed |
| Security baseline | OWASP ASVS Level 2 target, plus project-specific controls |
| Product constraint | Cloud rendering only for MVP; no local renderer or desktop agent |
| Core invariant | Backend verifies approval of the exact current production-plan revision before any render job can be created |

### Status vocabulary

Implementation evidence: `COMPLETE`, `PARTIAL`, `BROKEN`, `MISSING`, `PROPOSED`, `UNVERIFIED`.

Task workflow: `NOT STARTED`, `READY`, `IN PROGRESS`, `BLOCKED`, `IN REVIEW`, `TESTING`, `COMPLETE`, `DEFERRED`.

A task is `COMPLETE` only when its acceptance criteria and evidence are recorded. Documentation describing a capability is not implementation evidence. A file's existence is not proof that the feature works.

---

## 2. Executive Summary

FRAMORA is intended to be a global, AI-assisted, code-driven video-production SaaS. Users submit an idea, title, script, or media; develop a script and structured production plan; prepare narration and assets; edit and approve a storyboard/plan; submit an asynchronous cloud render; and receive a validated output.

The inspected repository is a meaningful prototype/beta foundation, not a production SaaS. It contains a React/TypeScript frontend, Express/TypeScript API, SQLite persistence, local filesystem storage, an in-process SQLite-backed worker, a deterministic Python/Pillow/FFmpeg renderer, and an optional text-provider adapter. The repository intentionally blocks production startup. That guard must remain in place until release gates are independently evidenced.

The largest delivery gaps are not cosmetic. They include production identity and recovery, tenant isolation at the target database boundary, private object storage, durable isolated workers, exact-revision approval enforcement, renderer QA and reliability, a governed AI gateway, usage and credit accounting, subscription/payment processing, observability, backup/restore, incident response, and independent security review.

The recommended MVP is deliberately narrow: one coherent user-to-output path, a small verified renderer/composition set, a limited voice/audio path only after provider and rights decisions, exact approval binding, secure private asset handling, asynchronous isolated cloud rendering, basic subscription/credit accounting if paid access is enabled, and an operationally supportable launch. Do not attempt a broad public style marketplace, desktop rendering, team collaboration, public API, or many unverified styles before the core pipeline is proven.

**Schedule decision:** January 1, 2027 is an owner-stated target, not an engineering commitment. As of this plan date it is approximately five and a half weeks away. Given the current gaps and the absence of demonstrated production infrastructure, independent security verification, billing implementation, and full end-to-end render evidence, a full public launch by that date is **not currently supportable**. A tightly controlled private alpha/beta may be feasible only after scope, capacity, provider accounts, and security decisions are confirmed. Do not relax release gates to preserve the date.

### Planning limitations

- Original planning conversation: inaccessible; owner must provide export or relevant excerpts.
- `BILLING_AND_CREDITS_SPEC.md`: not found in the inspected snapshot.
- `TEST_PLAN.md`: not found in the inspected snapshot.
- `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`: not found in the inspected snapshot.
- The inspected project is an uploaded archive/snapshot, not a live checkout or deployed environment.
- No live cloud accounts, provider dashboards, production secrets, deployed infrastructure, or real production telemetry were available.
- Estimates are preliminary engineering ranges, not commitments or staffing assumptions.

---

## 3. Product Scope and Goals

### 3.1 Product promise

Enable a user to submit content, generate and edit a structured production plan, approve the exact revision, render a video in the cloud using deterministic code-driven tools, and receive a validated output with associated assets.

### 3.2 Product workflow

1. Create/select a project and submit an idea, title, script, or media.
2. Analyze the input and generate or improve a script.
3. Select an available voice or upload narration, subject to approved provider and rights policy.
4. Generate a structured scene/production plan.
5. Prepare or select visual assets.
6. Map narration timing to scenes and timeline.
7. Generate an editable storyboard and timeline.
8. User edits and explicitly approves a specific plan revision.
9. Backend verifies revision identity/hash, ownership, status, and approval authorization.
10. Reserve applicable resources/credits and enqueue an idempotent asynchronous render.
11. Isolated worker renders using an allowlisted engine/composition/style.
12. QA validates the output and records evidence.
13. Only after required QA may the job become `COMPLETE`; deliver authorized output to the owner.

### 3.3 Non-negotiable invariants

- No render without backend verification of approval for the exact current plan revision.
- A stale approval cannot authorize a changed plan.
- AI output is untrusted data; schema validation, semantic checks, capability checks, authorization, and resource bounds are mandatory.
- No arbitrary shell, FFmpeg argument, filesystem path, package, or tool instruction is accepted from model output.
- No AI video-generation/text-to-video API. AI supports text analysis, scripts, planning and structured scene data; deterministic tools render video.
- MVP rendering is cloud-only. No local rendering or desktop agent.
- Reuse and inspect the supplied renderer. Do not rebuild it from scratch.
- Untrusted packages are never executed on the API server.
- A style is not `VERIFIED` until isolated execution and required QA pass.
- A render is not `COMPLETE` until output validation and required QA pass.
- Private projects, media, prompts, outputs and records remain tenant-isolated.
- Preserve original media; editing is non-destructive and revision-based.
- Billing and provider costs are separate accounting domains.
- Keep the light-only FRAMORA design system, warm cream direction and violet accent `#6244C5`; do not casually redesign.

---

## 4. Source Documents and Assumptions

### 4.1 Accessible sources inspected

| Source | Availability | Planning use |
|---|---|---|
| Original FRAMORA planning conversation | **Unavailable** | Mandatory source; plan remains incomplete until supplied |
| `PRD.md` | Available at repository root | Product scope and requirement basis |
| `FEATURES.md` | Available at repository root | Feature inventory and IDs |
| `DESIGN.md` | Available at repository root | Brand and interaction constraints |
| `ARCHITECTURE.md` | Available at repository root | Current and target architecture |
| `SYSTEM_DESIGN.md` | `docs/architecture/SYSTEM_DESIGN.md` | System and component design |
| `SECURITY.md` | `docs/SECURITY.md` | Security authority and release blockers |
| `AI_AGENT_GUIDE.md` | Available at repository root | Agent engineering constraints |
| `DATABASE_SCHEMA.md` | `docs/database/DATABASE_SCHEMA.md` | Current/target data model and RLS |
| `API_SPEC.md` | `docs/api/API_SPEC.md` | Current route inventory and target API gaps |
| `VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | Pipeline and renderer target |
| `AI_PROVIDER_SPEC.md` | `docs/ai/AI_PROVIDER_SPEC.md` | AI gateway target |
| `BILLING_AND_CREDITS_SPEC.md` | Not found | Required before commercial implementation |
| `TEST_PLAN.md` | Not found | Required; test strategy below is provisional |
| Existing repository/source/tests/config | Available in snapshot | Current implementation evidence |
| `docs/DEVELOPMENT_PROGRESS.md` | Available | Historical progress context; not proof of current pass |

Also inspected: `AGENTS.md`, `PRD_DECISION_REGISTER.md`, `PRD_REQUIREMENTS_TRACEABILITY.md`, security audit/remediation documents, package metadata, `.env.example`, and relevant source/test structure.

### 4.2 Source priority and reconciliation

The supplied master prompt gives this precedence: (1) confirmed original conversation decisions, (2) PRD, (3) SECURITY, (4) FEATURES, (5) SYSTEM_DESIGN, (6) ARCHITECTURE, (7) DESIGN, (8) AI_AGENT_GUIDE, (9) DATABASE_SCHEMA, (10) API_SPEC, (11) video spec, (12) AI provider spec, then other approved specifications and implementation evidence.

Because source (1) is inaccessible, this document cannot certify that every historical decision has been reconciled. The PRD and its decision register are used as the accessible product baseline. Implementation evidence is used only to classify current state, not to override product requirements.

### 4.3 Missing-source actions

| ID | Missing item | Why it matters | Required action | Status |
|---|---|---|---|---|
| SRC-001 | Original planning conversation export | May contain confirmed decisions absent from documents | Owner supplies export; reconcile decisions and update this plan | BLOCKED |
| SRC-002 | Billing and credits specification | Prices, plans, refund/expiry policy and provider-specific rules must not be invented | Owner supplies or approves a dedicated spec before paid billing build | BLOCKED |
| SRC-003 | Test plan | Existing test intent and acceptance IDs may be missing | Locate or approve `TEST_PLAN.md`; reconcile test IDs | BLOCKED |
| SRC-004 | Production-readiness master plan TXT | Mentioned in project continuity but absent from inspected snapshot | Supply file if authoritative | BLOCKED |
| SRC-005 | Renderer package/kit provenance | Snapshot contains demo kit; separate planned studio kit not evidenced | Identify and supply exact prebuilt renderer package, license and version | BLOCKED |

### 4.4 Assumptions used only for planning

- Current uploaded repository snapshot is representative of the code available for planning; a fresh checkout may differ.
- Existing local SQLite implementation is a prototype/beta starting point, not an approved production database decision.
- PostgreSQL/Supabase, RLS, Redis/managed queue, cloud object storage and isolated render workers are target proposals in specifications, not deployed capabilities.
- Cloud rendering remains the MVP model.
- No commercial prices, plan names, credit conversion rates, refund rules, retention periods or service-level objectives are invented here.
- No team size or engineering capacity is assumed.

---

## 5. Current Repository and Implementation Audit

### 5.1 Observed stack and structure

| Area | Evidence in snapshot | Status |
|---|---|---|
| Frontend | Vite, React 19, TypeScript, Tailwind; `src/` pages/components/styles | PARTIAL |
| Backend | Express 5 + TypeScript; `server/index.ts`, `server/routes/`, `server/lib/` | PARTIAL |
| Database | `better-sqlite3`, SQLite, WAL and foreign keys; `data/vistoon.db`, `server/db.ts` | PARTIAL |
| Schema evolution | `CREATE TABLE IF NOT EXISTS` and ad-hoc ALTER logic; no formal migration runner evidenced | BROKEN for production migration governance |
| Storage | Local filesystem directories for assets, outputs, storyboards and cache | PARTIAL; not production private object storage |
| Queue | SQLite-backed render jobs/events | PARTIAL |
| Worker | Worker loop starts inside API process | PARTIAL; isolation/durability gaps |
| Renderer | Bundled `vistoon-demo-kit@0.1.0`, Python/Pillow and FFmpeg adapter | PARTIAL; not production verified |
| Remotion | Separate planned kit not evidenced; do not assume installed/integrated | MISSING/UNVERIFIED |
| AI | Optional OpenAI/Anthropic text adapter and deterministic fallback in `server/lib/llm.ts` | PARTIAL |
| AI task governance | Central task policy, model registry, schema/cost policy and complete usage normalization not evidenced | MISSING |
| Voice/transcription/alignment | No verified ElevenLabs, transcription or forced-alignment integration | MISSING |
| Billing | Usage records/beta quotas; no payment processor, subscriptions, webhook handling or full credit ledger | MISSING |
| Authentication | Scrypt, cookie sessions, MFA-related code and owner guards | PARTIAL/BLOCKED |
| Authorization | App-level ownership checks exist; complete tenant-wide enforcement not verified | PARTIAL |
| Admin | Admin routes and lifecycle code exist; admin currently suspended per security governance | BLOCKED |
| Monitoring | Basic health endpoint; production metrics/tracing/alerting not evidenced | MISSING |
| Deployment | Production startup intentionally blocked in `server/index.ts` | BLOCKED by design |
| CI/CD | No complete production CI/CD and deployment evidence established | UNVERIFIED |
| Tests | TypeScript/Node and Python test harnesses exist | PARTIAL; current run evidence required |
| Design | Existing FRAMORA light UI, warm cream direction and violet accent are documented | PARTIAL |

### 5.2 Existing implementation that should be reused

- React/TypeScript frontend, existing routes/pages, shared components and styles.
- Express route groups and typed backend services, after security and contract review.
- Existing project/script/DNA/reference/style/render domain code where behavior is verified.
- Existing SQLite-backed development job lifecycle as a prototype reference, not automatically as the production queue.
- Existing deterministic renderer adapter, Python/Pillow/FFmpeg helpers, storyboard path and QA concepts.
- Existing archive inspection and style lifecycle code, after adversarial regression tests.
- Existing auth/session implementation as a migration/review starting point; not approved production auth until blockers close.
- Existing tests and isolated regression harnesses, after confirming commands and current pass/fail status.
- Existing brand identity, layout and UI components; avoid redesign.

### 5.3 Repository audit limitations

The repository is an uploaded archive snapshot, not a live Git checkout. No Git history, deployed services, production secrets, cloud accounts, provider dashboards, live payment account, production data, or real traffic metrics were inspected. A complete line-by-line code audit and live test execution are outside the evidence collected for this planning artifact. Do not interpret this document as a passing test report.

---

## 6. Current-State Gap Analysis

| Capability | Status | Evidence / gap | Delivery implication |
|---|---|---|---|
| Core frontend shell | PARTIAL | React pages and design system exist; end-to-end workflow not proven | Reuse and complete incrementally |
| Project management | PARTIAL | Project routes/pages and SQLite tables exist | Tenant/ownership tests and workflow integration |
| Chat/conversations | MISSING/PROPOSED | API spec describes target; current route inventory lacks full chat/message system | Define contract and implement only required MVP conversation flow |
| Script workflow | PARTIAL | Script UI/API and optional LLM adapter exist | Validate versioning, error states, provider governance |
| Production plan/revisions | PROPOSED/PARTIAL | Target spec/schema; exact revision/approval data model not fully implemented | P0 design and implementation |
| Approval enforcement | UNVERIFIED/BLOCKING | Must bind exact current revision/hash; current `autoApprove` behavior is a risk | Backend invariant before any renderer job |
| Scene/storyboard editing | PARTIAL | Existing video studio/storyboard concepts; target scene/timeline model incomplete | Implement typed canonical model and revision tests |
| Media upload/storage | PARTIAL | Local storage and upload routes exist | Quarantine, ownership, private object store, signed transfer |
| AI gateway | PARTIAL | Optional OpenAI/Anthropic adapter; deterministic fallback | Central gateway, policy, schema, usage, cost and safety |
| Voice/transcription/alignment | MISSING | No verified integrations | Provider/legal decision and bounded integration |
| Renderer | PARTIAL | Deterministic demo kit and adapter exist | Inspect/reuse; isolate and prove supported matrix |
| Async jobs | PARTIAL | SQLite queue and same-process worker | Durable external queue and isolated worker service |
| Output QA | PARTIAL/UNVERIFIED | Basic QA path exists; full required gates not proven | Independent technical QA and immutable evidence |
| Tenant isolation | PARTIAL/NOT VERIFIED | App-level ownership; no PostgreSQL RLS demonstrated | Mandatory cross-tenant tests and target RLS |
| Billing/credits | MISSING | Usage/quota records only | Full spec and immutable transactional ledger |
| Admin/style publishing | PARTIAL/BLOCKED | Admin and style lifecycle; historical critical bypass finding | Admin suspension remains until secure recovery; isolated QA gate |
| Monitoring/operations | MISSING/PARTIAL | Basic health endpoint, no production observability proof | Instrument before public launch |
| Backup/restore | UNVERIFIED | No tested production restore evidence | Restore drill and documented RPO/RTO |
| Security assurance | BLOCKED | Multiple critical/high findings and no independent review | Launch blocker |

---

## 7. Implementation Principles

1. Treat approved specifications as contracts; record conflicts rather than silently resolving them.
2. Inspect source and tests before changing code. Reuse verified functionality.
3. Preserve legacy VISTOON identifiers and data compatibility until a reviewed migration exists.
4. Keep UI design changes scoped to documented requirements.
5. Keep API control plane separate from rendering execution.
6. Use typed, versioned contracts across frontend, API, AI, queue and renderer.
7. Validate at trust boundaries; never trust browser state, AI output, provider callbacks, uploaded archives or worker messages by default.
8. Use server-side authorization and fail closed.
9. Keep original assets immutable; represent edits as revisions.
10. Use idempotency keys for jobs, billing side effects and webhooks.
11. Record provider spend separately from customer credits.
12. Use asynchronous cloud rendering with bounded concurrency, cancellation and recovery.
13. A job must execute a pinned, approved plan revision and immutable renderer/style versions.
14. Never expose provider secrets to the browser or render worker.
15. Keep production startup blocked until every launch gate has evidence.
16. Do not add Kubernetes, microservices or providers without demonstrated need and an approved architecture decision.
17. No performance or 100,000-user capacity claim without representative load tests.

---

## 8. MVP Scope

### 8.1 Launch-critical

- Secure account lifecycle, session management, verified email and MFA/recovery controls appropriate to the approved identity design.
- Server-side ownership and tenant isolation for every private object.
- Project creation, project listing, settings and core workspace.
- Minimum chat/script workflow needed to create or improve content.
- Canonical production-plan and scene schema with versioning.
- Asset upload, validation, private storage and authorized retrieval.
- One limited, documented narration path (user-uploaded audio first if provider decisions remain unresolved).
- Timeline/storyboard preview and bounded editing.
- Explicit approval bound to exact immutable plan revision/hash.
- Atomic render request and idempotent asynchronous job creation.
- Isolated cloud worker with restricted credentials, network, filesystem and resource limits.
- A small allowlisted set of renderer engines/compositions/styles proven by isolated tests.
- Output validation, QA evidence, safe delivery and retry/recovery.
- Cost controls and usage metering; paid launch additionally requires approved commercial policy, subscription and credit ledger.
- Audit logs, rate limits, monitoring, backup/restore and incident procedures.
- Supportable onboarding, privacy/legal review and rollback.

### 8.2 Launch-important (may be bounded)

- Script version history and correction workflow.
- Basic voice selection if provider and licensing are approved.
- Captions and word-level synchronization if alignment quality is verified.
- Search/filter/pagination.
- Basic notifications and render progress.
- Basic usage and billing history.
- A small starter style catalog; no unverified styles.

### 8.3 Post-launch

- Public style marketplace.
- Team collaboration/shared workspaces unless confirmed launch requirement.
- Public API and customer webhooks.
- Broad animation catalog and advanced keyframes/effects.
- Advanced analytics and organization administration.
- Additional languages and export formats.
- Local rendering or desktop agent (explicitly excluded from MVP).
- Any AI video-generation/text-to-video feature (excluded by product rule).

### 8.4 Renderer MVP selection

Do not select a large engine catalog from assumptions. First inspect the supplied prebuilt renderer and its license, version, dependencies, supported composition model, test suite and operational requirements. Reuse the deterministic renderer adapter already present. Select the smallest number of compositions/styles that cover the first end-to-end customer promise. Each must pass isolated execution, deterministic output checks, audio/video QA, resource limits and security tests before being advertised as available. The current snapshot does not justify claiming Remotion or a separate `studio-kit.zip` is already integrated.

---

## 9. Deferred Scope

Defer any feature that does not materially enable the first secure end-to-end production workflow. In particular, do not delay the MVP for team collaboration, marketplace, broad style coverage, public APIs, advanced analytics, desktop/local rendering, or unsupported export formats. A deferred feature still needs a traceable decision and must not be silently deleted from approved requirements.

---

## 10. Workstream Breakdown

### A — Project Foundation

- Stabilize environment/config validation, package scripts, typed shared contracts, structured logging, redaction, error envelopes and safe startup/shutdown.
- Add repeatable CI for install, typecheck, lint, unit/integration tests, dependency and secret scans.
- Replace ad-hoc schema evolution with versioned, reviewed migrations after database target approval.
- Preserve safe development workflows; never auto-delete user data or kill unrelated port owners.

### B — Authentication and User Management

- Resolve identity provider decision (existing auth versus Supabase Auth) from source and owner approval.
- Close seeded-admin, email verification, MFA encryption/replay, recovery and session revocation blockers.
- Implement account lifecycle and server-side roles; reject privilege fields from user-controlled payloads.
- Keep admin suspended until approved bootstrap/recovery, secure MFA enrollment and independent verification are complete.
- Add negative tests for unauthenticated, expired, revoked, cross-user and privilege-escalation requests.

### C — Database and Data Layer

- Decide production PostgreSQL/Supabase architecture and migration strategy.
- Map current SQLite entities to target schema without data loss; preserve VISTOON IDs and audit history.
- Implement migrations, foreign keys, unique constraints, indexes and RLS policies.
- Ensure every private table and storage object is scoped to tenant identity.
- Add transactional operations for plan approval/enqueue and credit reserve/settle.
- Add backup, retention, export/deletion and restore verification.

### D — Frontend and Design System

- Reuse the existing React application, approved brand, warm-cream palette and violet `#6244C5`.
- Preserve chat-first UX and single transforming sidebar (icon-only collapsed; labeled expanded).
- Complete project dashboard/workspace, conversation/script workflow, storyboard, timeline, media library, render queue, preview, settings and billing states.
- Implement loading, empty, error, success, disabled, retry and responsive states.
- Ensure keyboard navigation, focus management, accessible labels and contrast; verify target standard from approved design requirements.
- Do not introduce a redesign without a documented decision.

### E — API and Backend

- Keep existing route modules where safe; add versioned contracts and consistent error handling.
- Add missing conversation, production-plan, revision, scene/timeline, approval and media APIs.
- Enforce authorization at every operation and every referenced object.
- Create render jobs only from server-verified approved revisions.
- Implement signed/replay-protected provider webhooks, billing APIs and notification delivery only after specs are approved.
- Document rate limits, pagination, idempotency and cancellation behavior.

### F — AI Provider Gateway

- Centralize provider calls behind a task-oriented backend gateway.
- Establish model/provider registry, capability allowlists, routing policy, prompt versioning and structured response schemas.
- Keep deterministic-first handling for simple operations; use premium models only where task quality requires it and cost policy allows it.
- Validate structured scene output, reject unsupported capabilities and constrain repair attempts.
- Add usage normalization, provider-cost records, timeout/retry/backoff, circuit breakers and safe fallback.
- Keep secrets server-side; redact prompts/responses and minimize personal/media data sent to providers.
- Do not integrate providers for unsupported capabilities before approved feature need.

### G — Video Production Pipeline

- Implement canonical production-plan, plan revision, scene, asset-reference and timeline contracts.
- Validate durations, frame/time conversion, track overlaps, asset ownership, scene capability and resource budgets.
- Preserve edit history and original assets.
- Prepare narration/audio and alignment data only with approved, verified tooling.
- Generate storyboard previews; allow bounded manual edits.
- Bind explicit approval to a stable revision ID and content hash.

### H — Renderer and Workers

- Inspect and reuse supplied renderer; inventory licenses and supply-chain provenance.
- Define engine/composition/style registries with lifecycle states and capability declarations.
- Run style and renderer tests in disposable isolated environments.
- Move execution out of API process to isolated workers; use per-job workspaces and least-privilege service identities.
- Use immutable render input manifests, pinned renderer versions, bounded FFmpeg arguments and resource limits.
- Validate output codec, dimensions, duration, audio, file integrity, expected scenes and malware policy before completion.
- Implement retries only for classified transient failures; ensure idempotent output finalization and cleanup.

### I — Media Storage and Delivery

- Introduce private object storage only after provider/region/retention decision.
- Use authorized signed upload/download flows; large files must not proxy through API unnecessarily.
- Quarantine uploads; validate MIME by content, file signatures, size, dimensions, duration, archive entry count/ratio/path/symlinks and parser timeouts.
- Store metadata and ownership separately from object keys; never trust client-supplied paths.
- Enforce lifecycle/retention, deletion, orphan detection, encryption and audit.
- Ensure render workers receive only scoped short-lived access to required inputs and outputs.

### J — Billing and Credit Management

- Block paid launch until `BILLING_AND_CREDITS_SPEC.md` or equivalent owner-approved policy exists.
- Implement customer/subscription records, plan/price versioning, payment processor integration and webhook inbox.
- Use immutable credit lots and ledger entries; keep monthly subscription credits separate from purchased top-ups.
- Consume monthly credits before top-ups, as specified, while preserving source-level accounting.
- Atomically reserve credits before expensive work, settle actual usage, and release/refund according to approved policy.
- Make all payment, webhook, reservation, settlement, refund and cancellation side effects idempotent.
- Never trust client payment state or displayed credit balances.
- Reconcile provider costs separately from customer credits; do not treat credits as profit.

### K — Security and Compliance

- Apply `docs/SECURITY.md` as the governing security specification.
- Threat-model identity, project access, media upload, AI, approval, render, billing, admin and deployment flows.
- Close critical/high findings; independently verify fixes.
- Enforce tenant isolation and CSRF protection; test XSS, IDOR/BOLA, SQL injection, SSRF, path traversal, archive bombs and command injection.
- Isolate rendering and media parsers; remove inherited secrets and arbitrary network access.
- Establish key custody/rotation, encrypted backups, retention/deletion, incident response and vulnerability management.
- Target OWASP ASVS Level 2 verification; no claim of certification.

### L — Testing and Quality Assurance

- Build a critical-workflow test matrix rather than optimize for an arbitrary coverage percentage.
- Unit-test validators, state machines, policy decisions, accounting and renderer adapters.
- Integration-test database transactions, auth, storage, provider adapters, queue and worker.
- E2E-test submit → plan → edit → approve → render → QA → deliver.
- Add adversarial tenant isolation, upload/archive, prompt injection, worker isolation, webhook replay and concurrency tests.
- Run fault injection for worker crashes, provider timeouts, queue retries, partial uploads and payment uncertainty.
- Maintain renderer golden fixtures and audio/video synchronization tolerances.
- Record exact commands, environment, commit, artifacts and results.

### M — Infrastructure and Deployment

- Define separate development, staging and production environments.
- Choose managed PostgreSQL, private object storage, durable queue and isolated worker execution based on approved architecture.
- Establish CI/CD, protected branches, signed artifacts, dependency scanning, secret scanning and migration gates.
- Add metrics, structured logs, tracing, alerts, dashboards and spend kill switches.
- Test backups/restores and rollback; define RPO/RTO with owner approval.
- Do not introduce Kubernetes unless measured deployment/scale needs justify it.

### N — Launch Readiness

- Require all launch-critical acceptance criteria and release gates.
- Complete independent security review, privacy/legal review, payment/provider verification and support runbooks.
- Confirm operational owner, on-call/incident process, support contact, abuse response, monitoring and rollback.
- Conduct controlled beta with quotas and kill switches before broad public exposure.
- Record explicit go/no-go approval and unresolved-risk acceptance.

---

## 11. Phase-by-Phase Roadmap

Phases are dependency-driven. They are not calendar promises. Some work can overlap only after shared contracts and security decisions are stable.

### Phase 0 — Discovery and technical validation

**Objectives:** obtain missing source material; refresh repository audit; verify renderer provenance; resolve architecture conflicts; create traceability and backlog.

**Tasks:** `FOUND-001`, `FOUND-002`, `FOUND-003`, `DEC-001` to `DEC-006`.

**Exit criteria:**
- Original conversation export reviewed or explicitly waived by owner with recorded limitation.
- All available specifications reconciled; missing specs listed.
- Fresh repository snapshot and test baseline captured.
- Renderer package/version/license and actual execution path verified.
- P0 architecture decisions assigned an owner and due action.
- Backlog and dependencies approved.

### Phase 1 — Foundation and architecture

**Objectives:** stable environments, repeatable migrations, CI, safe logging, identity and authorization foundations.

**Tasks:** `FOUND-004` to `FOUND-009`, `AUTH-001` to `AUTH-006`, `DB-001` to `DB-005`, `SEC-001` to `SEC-006`.

**Exit criteria:** CI checks pass; migrations are repeatable and non-destructive; auth/recovery/MFA flows are tested; ownership and tenant policy tests pass in the selected database; production secrets are managed; production guard remains enabled until later gates.

### Phase 2 — Core product experience

**Objectives:** project management, chat-first workspace, scripts, settings, secure media intake and approved design system.

**Tasks:** `UI-001` to `UI-007`, `API-001` to `API-005`, `MEDIA-001` to `MEDIA-004`.

**Exit criteria:** authenticated user can create/manage a project; private data is isolated; script workflow works end-to-end; uploads are quarantined and authorized; UX has all essential states.

### Phase 3 — AI infrastructure and production planning

**Objectives:** trusted AI gateway, provider policy, script/plan generation, validated scene data and metering.

**Tasks:** `AI-001` to `AI-009`, `VIDEO-001` to `VIDEO-004`.

**Exit criteria:** backend routes AI requests through approved task policy; structured outputs validate; provider errors and costs are recorded; no provider secret reaches browser/worker; production plan and revisions persist.

### Phase 4 — Video production and storyboard

**Objectives:** timeline, audio preparation, scene assets, storyboard editing and exact revision approval.

**Tasks:** `VIDEO-005` to `VIDEO-012`, `MEDIA-005` to `MEDIA-007`.

**Exit criteria:** scene/timeline data passes schema and semantic validation; storyboard edits create revisions; approval binds exact revision/hash; stale or cross-tenant approval is rejected.

### Phase 5 — Renderer and asynchronous jobs

**Objectives:** reuse verified renderer, isolated worker execution, durable queue, output QA and delivery.

**Tasks:** `RENDER-001` to `RENDER-012`, `SEC-007` to `SEC-010`.

**Exit criteria:** approved revision only can enqueue; workers are isolated; duplicate requests are idempotent; crashes recover safely; output QA passes before completion; outputs are privately delivered.

### Phase 6 — Billing and commercial controls

**Objectives:** approved subscriptions, payment verification, credit ledger, reservations, settlement and reconciliation.

**Tasks:** `BILL-001` to `BILL-010`.

**Exit criteria:** approved commercial policy exists; signed webhooks are replay-safe; credit reservations are atomic; monthly credits and top-ups are separate; actual usage settles once; refunds/reconciliation are auditable.

### Phase 7 — Security, reliability and performance

**Objectives:** close findings, independent security assessment, load/capacity measurement, backup/restore and operational readiness.

**Tasks:** `SEC-011` to `SEC-018`, `OPS-001` to `OPS-008`, `TEST-001` to `TEST-008`.

**Exit criteria:** no unresolved critical vulnerability; high findings resolved or explicitly blocked from launch; independent review complete; restore drill and incident tabletop pass; representative workload measured; alerts and kill switches tested.

### Phase 8 — Public launch preparation

**Objectives:** final product acceptance, billing/provider readiness, legal/privacy review, support, rollback and go/no-go.

**Tasks:** `LAUNCH-001` to `LAUNCH-009`.

**Exit criteria:** all launch gates pass with evidence; no critical defect; high-risk exception formally approved only where policy permits; rollback and support are ready; release owner records explicit go decision.

---

## 12. Detailed Engineering Backlog

Effort is preliminary person-hours for implementation plus directly related engineering. Testing, security review, integration and external waiting are separately called out where material. Ranges are not additive guarantees; discovery may change them. Statuses reflect the inspected snapshot, not a live branch.

| Task ID | Task / description and business value | Source requirement | Dependencies | Priority / risk | Status | Effort / complexity / confidence | Workstream | Deliverables and acceptance criteria | Test requirements / risks / DoD |
|---|---|---|---|---|---|---|---|---|---|
| FOUND-001 | Obtain original planning conversation and reconcile decisions; prevents missing approved requirements | Master prompt §2; PRD | Owner export | P0 / High | BLOCKED | 4–12h / M / Low | Foundation | Source inventory, decision diffs, updated traceability | Review every decision; record conflicts; owner sign-off |
| FOUND-002 | Refresh repository inventory and test baseline | AGENTS; implementation evidence | Current repo access | P0 / Medium | READY | 8–16h / M / Medium | Foundation | Current-state matrix, exact test commands/results | Run safe checks; no destructive actions; attach logs |
| FOUND-003 | Verify renderer kit provenance and reuse boundary | Video spec §4, §22 | Package access | P0 / High | BLOCKED | 8–24h / L / Low | Renderer | Package/version/license/dependency report; verified execution path | Isolated smoke render; no untrusted execution on API |
| FOUND-004 | Establish typed config validation and environment separation | ARCHITECTURE; SECURITY | Environment decisions | P1 / High | PARTIAL | 12–24h / M / Medium | Foundation | Validated config, dev/stage/prod separation | Missing/invalid config fails closed; secret scan |
| FOUND-005 | Add repeatable CI quality gates | AI_AGENT_GUIDE; security CI requirements | Package scripts | P1 / Medium | UNVERIFIED | 12–24h / M / Medium | Foundation | CI for install, typecheck, lint, tests, dependency/secret scans | Run on clean environment; fail on known critical issue |
| FOUND-006 | Standardize structured errors, logging and redaction | API_SPEC; SECURITY | Logging design | P1 / High | PARTIAL | 16–32h / L / Medium | Foundation/API | Correlation IDs, stable errors, redaction rules | Assert no tokens, stack traces or private payloads in client/log output |
| FOUND-007 | Replace ad-hoc schema evolution with reviewed migrations | DATABASE_SCHEMA §13 | DB target decision | P0 / Critical | MISSING | 24–56h / L / Low | Database | Versioned forward migrations, backup/rollback policy | Fresh install + upgrade + failure/restart tests; preserve data |
| FOUND-008 | Safe startup/shutdown and process ownership | SECURITY D-01 | Runtime model | P0 / High | PARTIAL | 8–16h / M / Medium | Foundation/DevOps | Boot scripts stop only owned child processes | Shared-host test; must not kill unrelated process |
| FOUND-009 | Add operational health/readiness separation | API_SPEC §33; SECURITY | Deployment topology | P1 / Medium | PARTIAL | 8–20h / M / Medium | DevOps | Liveness/readiness/dependency status endpoints | Readiness fails when critical dependency unavailable |
| AUTH-001 | Decide identity provider and migration approach | PRD; DATABASE_SCHEMA; SECURITY | FOUND-001 | P0 / Critical | BLOCKED | 8–20h / M / Low | Auth | Approved ADR; account/session migration plan | Threat model and rollback reviewed |
| AUTH-002 | Close admin bootstrap/recovery blocker; keep admin suspended until approved | SECURITY A-03; MFA docs | AUTH-001, key custody | P0 / Critical | BLOCKED | 24–60h / L / Low | Auth/Security | One-time controlled bootstrap, secure recovery, revocation evidence | Independent negative/positive admin tests; no seeded credentials |
| AUTH-003 | Verified email lifecycle | SECURITY A-04 | AUTH-001; email provider decision | P0 / High | BLOCKED | 16–32h / M / Medium | Auth | Single-use expiring tokens, verified-action enforcement | Replay, expiry, enumeration, delivery failure tests |
| AUTH-004 | Encrypted MFA secret migration and replay protection | SECURITY A-05; MFA docs | KMS/secret manager decision | P0 / Critical | BLOCKED | 32–72h / L / Low | Auth/Security | AEAD envelope, key versioning, atomic TOTP replay state, migration/backup handling | Crypto tests, concurrency/replay, restore and rotation tests |
| AUTH-005 | Session lifecycle, CSRF and origin protections | SECURITY C-03; API_SPEC | AUTH-001 | P0 / High | PARTIAL | 20–40h / L / Medium | Auth/API | Rotation, expiry, revocation, CSRF strategy and enforcement | Browser/API CSRF tests; stolen/expired/revoked session tests |
| AUTH-006 | Server-side RBAC/ownership authorization matrix | SECURITY A-06; SEC-002 | AUTH-001; DB tenant model | P0 / Critical | PARTIAL | 24–48h / L / Medium | Auth | Central policy and route-by-route matrix | Negative privilege escalation, IDOR/BOLA, cross-tenant suite |
| DB-001 | Approve production database architecture | DATABASE_SCHEMA §2, §13 | FOUND-001 | P0 / Critical | BLOCKED | 8–16h / M / Low | Database | ADR for PostgreSQL/Supabase or alternative | Review tenancy, auth integration, operational costs |
| DB-002 | Map SQLite records and IDs to target schema | DATABASE_SCHEMA §5, §13 | DB-001 | P0 / High | PROPOSED | 24–48h / L / Low | Database | Field mapping, compatibility and migration rehearsal | Row counts, checksums, foreign-key and orphan checks |
| DB-003 | Implement tenant-scoped schema, constraints, indexes and RLS | DATABASE_SCHEMA §7–9 | DB-001, AUTH-006 | P0 / Critical | PROPOSED | 40–80h / XL / Low | Database/Security | Migrations and RLS policy matrix | Tests as owner, other tenant, anon, service role; bypass attempts |
| DB-004 | Implement transactional plan approval and render enqueue | DATABASE_SCHEMA §9.1; Video spec §17 | DB-003, VIDEO-008 | P0 / Critical | PROPOSED | 24–48h / L / Medium | Database/API | Atomic exact-revision approval + job enqueue contract | Concurrent edits/approval/enqueue and rollback tests |
| DB-005 | Implement data lifecycle, deletion, export and backup strategy | DATABASE_SCHEMA §11–12 | DB-003; legal retention decisions | P1 / High | PROPOSED | 24–48h / L / Low | Database/Ops | Retention map, export/delete jobs, backup policy | Tenant-scoped export/delete and restore tests |
| UI-001 | Preserve and formalize FRAMORA design tokens/sidebar | DESIGN; confirmed brand decisions | Current UI audit | P1 / Medium | PARTIAL | 12–24h / M / Medium | Frontend | Tokens and documented sidebar states | Visual regression, responsive and keyboard checks |
| UI-002 | Complete project dashboard and project lifecycle UX | FEATURES; PRD | AUTH-006, API-001 | P1 / Medium | PARTIAL | 20–40h / L / Medium | Frontend | Create/list/rename/archive flows and states | E2E ownership, empty/error/loading states |
| UI-003 | Build chat-first conversation experience | PRD; API_SPEC §10 | API conversation contract | P1 / High | MISSING/PROPOSED | 32–64h / L / Low | Frontend/API | Conversation history, message states, attachments | Retry, duplicate submission, unauthorized access |
| UI-004 | Complete script editor/version UX | FEATURES; API_SPEC §11 | API script version contract | P1 / Medium | PARTIAL | 20–40h / L / Medium | Frontend | Script generation/edit/version states | Concurrent edits, save failure, XSS content tests |
| UI-005 | Storyboard/timeline editor bounded MVP | Video spec §16 | VIDEO-005, VIDEO-006 | P1 / High | PARTIAL | 40–80h / XL / Low | Frontend | Scene cards, ordering, timing and supported edits | Schema validation and non-destructive revision tests |
| UI-006 | Media library, render progress and output preview | FEATURES; API_SPEC §14, §19 | MEDIA-001, RENDER-008 | P1 / Medium | PARTIAL | 24–48h / L / Medium | Frontend | Upload states, job progress, authorized preview/download | Tenant isolation and expired link tests |
| UI-007 | Settings, usage and billing screens | PRD; billing spec missing | BILL-001 | P2 / Medium | PARTIAL | 16–32h / M / Low | Frontend | Account/settings and approved billing views | Never display unverified balances/payment state |
| API-001 | Normalize API contract, errors, pagination and idempotency | API_SPEC §6, §28–31 | FOUND-006 | P1 / High | PARTIAL | 16–32h / L / Medium | API | Versioned contract and compatibility policy | Contract tests and malformed input tests |
| API-002 | Project and asset ownership enforcement across all routes | API_SPEC; SECURITY | AUTH-006 | P0 / Critical | PARTIAL | 20–40h / L / Medium | API/Security | Authorization inventory and central checks | Cross-tenant and foreign-ID negative tests |
| API-003 | Conversation/message endpoints and persistence | API_SPEC §10 | DB-003, API-001 | P1 / High | PROPOSED | 24–48h / L / Low | API | Conversation CRUD, messages, pagination | Ordering, duplicate, authorization, retention tests |
| API-004 | Production plan, revision and scene endpoints | API_SPEC §12–18 | DB-003, VIDEO-001 | P0 / Critical | PROPOSED | 32–64h / L / Low | API/Video | CRUD with immutable revision semantics | Schema, ownership, concurrency and stale revision tests |
| API-005 | Render API with approval guard and idempotency | API_SPEC §18–19 | DB-004, RENDER-006 | P0 / Critical | PARTIAL | 24–48h / L / Low | API/Render | Reject missing/stale approval; enqueue once | Tampered revision, replay, concurrent requests |
| AI-001 | Implement centralized AI task gateway contract | AI_PROVIDER_SPEC §5, §8 | FOUND-004, API-001 | P0 / High | PARTIAL | 24–48h / L / Medium | AI | Normalized request/response, task context, trace IDs | Adapter contract tests, timeout/error cases |
| AI-002 | Provider/model registry and capability policy | AI_PROVIDER_SPEC §7, §9 | AI-001; provider decisions | P1 / High | PROPOSED | 20–40h / M / Low | AI | Allowlisted provider/model capability registry | Unsupported capability must fail closed |
| AI-003 | Task classification and routing policy | AI_PROVIDER_SPEC §6, §9 | AI-002 | P1 / High | PROPOSED | 24–48h / L / Low | AI | Task-specific routing, deterministic-first rules | Routing fixtures and policy regression tests |
| AI-004 | Prompt registry/versioning and governance | AI_PROVIDER_SPEC §17 | AI-001 | P1 / Medium | PROPOSED | 16–32h / M / Medium | AI | Versioned templates, approval and rollback | Prompt injection and version reproducibility tests |
| AI-005 | Structured output validation and safe repair | AI_PROVIDER_SPEC §16 | AI-001, VIDEO-001 | P0 / Critical | PARTIAL | 24–48h / L / Medium | AI/Security | JSON schema + semantic + capability validation | Adversarial outputs; no arbitrary command/path execution |
| AI-006 | Usage normalization and provider cost accounting | AI_PROVIDER_SPEC §12–14 | AI-001, pricing decision | P1 / High | PARTIAL | 24–48h / L / Low | AI/Finance | Provider usage and cost records with price version | Missing usage, delayed usage and reconciliation tests |
| AI-007 | Retry, timeout, circuit breaker and fallback | AI_PROVIDER_SPEC §15 | AI-001 | P1 / High | PARTIAL | 20–40h / M / Medium | AI | Bounded retry/backoff, breaker and cancellation | Retry storm, duplicate requests, fallback quality tests |
| AI-008 | Secret custody, redaction and provider data minimization | AI_PROVIDER_SPEC §19; SECURITY | KMS decision | P0 / Critical | PARTIAL | 16–32h / M / Medium | AI/Security | Secret references, rotation and redacted logs | Scan browser bundles/logs; provider request minimization |
| AI-009 | Evaluation suite and provider/model promotion gates | AI_PROVIDER_SPEC §21 | AI-002, AI-005 | P2 / Medium | PROPOSED | 24–48h / L / Low | AI/QA | Golden prompts, quality/cost thresholds and review record | Regression evaluation across model/version changes |
| VIDEO-001 | Define canonical production-plan and scene schema | Video spec §8; DATABASE_SCHEMA | DB-003, AI-005 | P0 / Critical | PROPOSED | 24–48h / L / Medium | Video | Versioned schema, constraints and compatibility policy | Valid/invalid fixture suite |
| VIDEO-002 | Scene asset references and ownership validation | Video spec §14 | MEDIA-001, API-002 | P0 / Critical | PARTIAL | 16–32h / M / Medium | Video/Security | Only authorized same-project assets can be referenced | Foreign asset ID and deleted asset tests |
| VIDEO-003 | Canonical timeline/frame-time model | Video spec §9 | VIDEO-001 | P1 / High | PROPOSED | 20–40h / L / Medium | Video | Deterministic timebase and conversions | Boundary, rounding, overlap and drift tests |
| VIDEO-004 | Script-to-scene planning and persisted plan revisions | Video spec §7–8; AI spec | AI-003, VIDEO-001 | P1 / High | PARTIAL | 24–48h / L / Low | Video/AI | Generated plan with revision history | Prompt injection, unsupported scenes, version tests |
| VIDEO-005 | Audio intake/preparation and validation | Video spec §15 | MEDIA-001, provider decision | P1 / High | PARTIAL | 16–40h / L / Low | Video/Media | Supported codecs, duration and loudness metadata | Malformed audio, size/duration and parser isolation |
| VIDEO-006 | Narration alignment and timing contract | Video spec §15 | VIDEO-003, audio tool decision | P1 / High | MISSING | 24–56h / L / Low | Video | Alignment provider/tool and word timing schema | Golden audio alignment error thresholds |
| VIDEO-007 | Storyboard preview and bounded editing | Video spec §16 | VIDEO-001–006, UI-005 | P1 / High | PARTIAL | 32–64h / L / Low | Video/UI | Preview per scene; edits create new revision | Revision integrity and unsupported edit rejection |
| VIDEO-008 | Explicit approval of exact plan revision/hash | Video spec §17 | DB-004, VIDEO-007 | P0 / Critical | PROPOSED/BLOCKING | 24–48h / L / Medium | Video/Security | User approval record binds plan revision/hash and actor/time | Stale revision, replay, cross-tenant and race tests |
| VIDEO-009 | Prevent `autoApprove` or implicit approval bypass | PRD; Video spec §17; audit findings | VIDEO-008 | P0 / Critical | UNVERIFIED/BLOCKING | 8–20h / M / Medium | Video/Security | All bypass paths removed or made non-authorizing | Static search + integration tests of every entry path |
| VIDEO-010 | Render manifest pins plan, assets, engine and style versions | Video spec §18–22 | VIDEO-008, RENDER-001 | P0 / High | PROPOSED | 16–32h / M / Medium | Video/Render | Immutable reproducible manifest | Tamper and asset replacement tests |
| VIDEO-011 | Supported capability and style lifecycle | Video spec §10–13 | RENDER-002, RENDER-003 | P1 / High | PARTIAL | 20–40h / L / Low | Video/Render | Registry lifecycle; VERIFIED requires isolated evidence | Publish bypass and test-evidence integrity tests |
| VIDEO-012 | Plan and scene audit trail | SECURITY; DATABASE_SCHEMA | DB-003 | P1 / Medium | PARTIAL | 12–24h / M / Medium | Video/Database | Actor, revision, approval and change audit events | Tamper, retention and access tests |
| MEDIA-001 | Secure upload authorization and quarantine | SECURITY; Video spec §14 | AUTH-006, DB-003 | P0 / Critical | PARTIAL | 24–48h / L / Medium | Media/Security | Upload intent, size limits, quarantine state | Unauthorized, oversized and malformed upload tests |
| MEDIA-002 | Adversarial media/archive validation | SECURITY D-02; zip/media code | MEDIA-001 | P0 / Critical | PARTIAL | 24–48h / L / Medium | Media/Security | Path/symlink/count/ratio/parser limits | ZIP bombs, traversal, malformed media, timeouts |
| MEDIA-003 | Private object storage and signed transfer | SECURITY; DB spec | DB-001, provider decision | P0 / High | MISSING | 24–56h / L / Low | Media/Infra | Private bucket, scoped short-lived signed URLs | Cross-tenant access, expiry, key guessing, revocation |
| MEDIA-004 | Retention, deletion, orphan cleanup and asset lifecycle | DB schema §11; security | MEDIA-003, legal policy | P1 / High | PROPOSED | 16–32h / M / Low | Media/Ops | Lifecycle jobs and audit events | Retry/idempotency, legal hold and orphan tests |
| MEDIA-005 | Render input/output workspace access controls | Video spec §20, §25 | RENDER-004, MEDIA-003 | P0 / Critical | PROPOSED | 16–32h / M / Low | Media/Render | Per-job scoped object access | Cross-job and cross-tenant access tests |
| MEDIA-006 | Asset metadata, thumbnails and safe derivatives | FEATURES; Video spec | MEDIA-001 | P2 / Medium | PARTIAL | 16–32h / M / Medium | Media | Metadata/derivative pipeline | Parser resource limits and metadata privacy |
| MEDIA-007 | Large upload/download direct transfer | Video spec §25 | MEDIA-003 | P1 / Medium | PROPOSED | 12–24h / M / Low | Media | Browser-to-object-store signed multipart flow | Interrupted/resumed transfer and authorization tests |
| RENDER-001 | Renderer inventory, license and deterministic adapter audit | Video spec §4, §21–22 | FOUND-003 | P0 / Critical | PARTIAL | 12–32h / L / Low | Renderer | Reuse/replace decision backed by evidence | Reproducible smoke render in isolated environment |
| RENDER-002 | Engine/composition registry and capability allowlist | Video spec §10–13 | RENDER-001, VIDEO-001 | P1 / High | PROPOSED | 20–40h / L / Low | Renderer | Versioned registry; no arbitrary composition name | Unknown engine/style rejection tests |
| RENDER-003 | Isolated style verification and publication gate | SECURITY B-01; Video spec §13 | RENDER-002 | P0 / Critical | PARTIAL/BLOCKING | 24–48h / L / Low | Renderer/Security | Disposable test, QA artifact, immutable evidence | Bypass attempts; no VERIFIED state without successful test |
| RENDER-004 | Isolated worker service and job sandbox | SECURITY D-03; Video spec §20 | Infra decision, RENDER-001 | P0 / Critical | MISSING | 40–80h / XL / Low | Renderer/Infra | Non-root per-job worker, resource/network/filesystem limits | Escape, secret access, network egress and resource exhaustion tests |
| RENDER-005 | Remove inherited process secrets and unsafe subprocess behavior | SECURITY C-01 | RENDER-004; media code audit | P0 / Critical | UNVERIFIED/BLOCKING | 12–24h / M / Medium | Renderer/Security | Explicit env allowlist for every subprocess | Child process cannot read API/provider secrets |
| RENDER-006 | Durable queue, leasing, retries and backpressure | Video spec §19 | DB/queue decision, RENDER-004 | P0 / High | PARTIAL | 32–64h / L / Low | Renderer/Infra | Durable job delivery, lease expiry, fairness and cancellation | Crash/restart, duplicate delivery, backlog and starvation tests |
| RENDER-007 | Render execution with pinned manifest and safe FFmpeg args | Video spec §21–23 | RENDER-002, RENDER-004, MEDIA-005 | P0 / Critical | PARTIAL | 24–48h / L / Low | Renderer | Allowlisted command construction, bounded execution | Injection, timeout, resource limit and reproducibility tests |
| RENDER-008 | Output validation and QA pipeline | Video spec §24 | RENDER-007 | P0 / Critical | PARTIAL/UNVERIFIED | 24–48h / L / Low | Renderer/QA | Codec/dimensions/duration/audio/integrity checks; QA record | Corrupt/truncated/missing audio/black frame fixtures |
| RENDER-009 | Render completion state machine and output delivery | Video spec §18, §24–25 | RENDER-008, MEDIA-003 | P0 / Critical | PARTIAL | 16–32h / M / Medium | Renderer/API | COMPLETE only after QA pass and durable output record | Fail-closed state transition tests |
| RENDER-010 | Idempotent retry, cancellation and recovery | Video spec §19, §27 | RENDER-006, RENDER-009 | P1 / High | PARTIAL | 20–40h / L / Low | Renderer | Classified retry, cancel and orphan recovery | Crash at each lifecycle boundary |
| RENDER-011 | Audio/video sync and mastering validation | Video spec §15, §23–24 | VIDEO-006, RENDER-007 | P1 / High | PARTIAL | 24–56h / L / Low | Renderer/QA | Measured sync/loudness profile | Golden fixture drift and audio quality tests |
| RENDER-012 | Render capacity benchmark and worker autoscaling policy | Video spec §28 | RENDER-004–011 | P2 / High | MISSING | 24–48h / L / Low | Infra/QA | Benchmarks, concurrency limits, scaling runbook | Representative workload; no assumed 100k concurrency |
| BILL-001 | Approve billing/credit policy and missing specification | PRD; AI spec §14; DB schema §5K | SRC-002; finance/legal owner | P0 / Critical | BLOCKED | 8–24h / M / Low | Billing | Plans, prices, expiry/refund/tax/chargeback rules approved | Decision log; no invented commercial policy |
| BILL-002 | Payment provider and customer/subscription integration | Billing spec; API_SPEC §21–24 | BILL-001 | P1 / Critical | MISSING | 32–64h / L / Low | Billing | Server-side checkout/customer/subscription state | Sandbox payment lifecycle and failure tests |
| BILL-003 | Signed webhook inbox, replay protection and idempotency | SECURITY; API_SPEC §24 | BILL-002 | P0 / Critical | MISSING | 20–40h / L / Medium | Billing/Security | Signature verification, durable event inbox and dedupe | Forged, replayed, out-of-order and duplicate webhook tests |
| BILL-004 | Immutable credit lots and ledger | DB schema §5K; AI spec §14 | BILL-001, DB-003 | P0 / Critical | PROPOSED | 32–64h / L / Low | Billing/Database | Separate monthly and top-up lots; immutable ledger | Invariant/property tests, audit and balance reconciliation |
| BILL-005 | Atomic reservation, settlement and release | DB schema §9.2; AI spec §14 | BILL-004, AI-006 | P0 / Critical | PROPOSED | 24–48h / L / Low | Billing/AI | Reserve before expensive work; settle actual usage exactly once | High-concurrency, crash and duplicate settlement tests |
| BILL-006 | Monthly allocation and top-up consumption order | PRD; master prompt §6 | BILL-004 | P1 / High | PROPOSED | 16–32h / M / Low | Billing | Subscription credits consumed before top-ups | Expiry/renewal/order boundary tests |
| BILL-007 | Refund, cancellation, disputes and failure policy | Missing billing spec | BILL-001–003 | P1 / High | BLOCKED | 20–40h / M / Low | Billing | Approved state machine and auditable actions | Payment provider sandbox and ledger reversal tests |
| BILL-008 | Customer billing history and receipts | PRD; API_SPEC §21–23 | BILL-002, BILL-004 | P2 / Medium | MISSING | 16–32h / M / Low | Billing/UI | Authorized history and receipt display | Tenant access and reconciliation tests |
| BILL-009 | AI/render customer usage and provider cost reconciliation | AI spec §13–14 | AI-006, BILL-004 | P1 / High | PARTIAL | 20–40h / L / Low | Billing/AI | Separate provider cost vs customer credit records | Missing/delayed usage and finance reconciliation |
| BILL-010 | Spend limits, quota enforcement and emergency kill switches | SECURITY; AI spec §11, §20 | AI-006, BILL-004 | P0 / High | PARTIAL | 16–32h / M / Medium | Billing/Ops | Per-user/system limits and admin emergency stop | Race, bypass and alert/kill-switch exercise |
| SEC-001 | Remediate and independently retest critical auth/admin findings | SECURITY A-01–A-06 | AUTH tasks | P0 / Critical | BLOCKED | 40–80h / XL / Low | Security | Evidence-backed closure report | Independent review; preserve admin suspension until safe |
| SEC-002 | Close tenant isolation, IDOR/BOLA and foreign asset references | SECURITY B-02; SEC-003 | AUTH-006, DB-003, API-002 | P0 / Critical | PARTIAL | 24–48h / L / Medium | Security | Resource-by-resource ownership enforcement | Two-tenant negative suite across all endpoints/storage |
| SEC-003 | CSRF, XSS, CORS/CSP and safe error controls | SECURITY C-02/C-03 | AUTH-005, FOUND-006 | P0 / High | PARTIAL | 24–48h / L / Medium | Security | Browser/API security policy | Automated security tests and manual browser verification |
| SEC-004 | Upload, archive, SSRF and parser hardening | SECURITY D-02 | MEDIA-001/002 | P0 / Critical | PARTIAL | 24–56h / L / Low | Security | Quarantine and sandbox boundaries | Adversarial corpus and resource exhaustion tests |
| SEC-005 | Worker isolation and secret boundary verification | SECURITY D-03/C-01 | RENDER-004/005 | P0 / Critical | MISSING | 24–48h / L / Low | Security | Documented worker threat boundary | Penetration tests for escape, secrets and egress |
| SEC-006 | Supply-chain and dependency governance | SECURITY §33–34 | FOUND-005 | P1 / High | PARTIAL | 16–32h / M / Medium | Security/DevOps | Lockfile review, scanning, provenance, update policy | CI policy and malicious dependency simulation |
| SEC-007 | Admin/style lifecycle state machine and audit integrity | SECURITY B-01 | RENDER-003, AUTH-002 | P0 / Critical | BLOCKED | 20–40h / L / Low | Security/Admin | No publish without verified isolated QA | Role abuse, bypass and evidence tamper tests |
| SEC-008 | Rate limits, abuse controls and resource quotas | SECURITY §36–37 | Infra/identity | P1 / High | PARTIAL | 20–40h / L / Medium | Security/Ops | Distributed limits, upload/render quotas, backpressure | Distributed concurrency and abuse simulation |
| SEC-009 | Key management, rotation and encrypted backups | SECURITY §31–32, §39 | KMS decision | P0 / Critical | BLOCKED | 24–48h / L / Low | Security/Ops | Key custody, rotation and encrypted backup design | Rotation, restore and key-loss drills |
| SEC-010 | Incident response, audit monitoring and independent review | SECURITY §35, §40, §43–48 | OPS-001–008 | P0 / Critical | BLOCKED | 32–64h / L / Low | Security/Ops | Runbooks, tabletop and independent report | Evidence-based closure; critical findings block launch |
| TEST-001 | Establish critical workflow acceptance matrix | PRD; TEST_PLAN missing | SRC-003, FOUND-002 | P0 / High | BLOCKED | 12–24h / M / Low | QA | Requirement-to-test catalog | Owner approves critical paths and expected outcomes |
| TEST-002 | Unit tests for validators/state machines/ledger | All specs | Contracts implemented | P1 / Medium | PARTIAL | 24–48h / L / Medium | QA | Deterministic tests for critical domain logic | CI execution and mutation/failure tests |
| TEST-003 | Integration tests for auth, DB, storage, queue and providers | API/DB/AI/video specs | Foundation services | P0 / High | PARTIAL | 32–64h / L / Low | QA | Isolated integration environment and fixtures | Failure injection and tenant isolation |
| TEST-004 | End-to-end production workflow tests | PRD workflow; Video spec §32 | UI/API/AI/video/render | P0 / Critical | MISSING/UNVERIFIED | 32–64h / L / Low | QA | Submit-to-delivery automated scenarios | Positive, negative, stale approval, failed render and retry |
| TEST-005 | Renderer golden fixtures and sync tests | Video spec §24, §32 | RENDER-008/011 | P0 / High | PARTIAL | 24–48h / L / Low | QA | Golden outputs and tolerance thresholds | Multiple codecs, durations, narration conditions |
| TEST-006 | Security regression and adversarial suite | SECURITY §41–44 | SEC tasks | P0 / Critical | PARTIAL | 32–64h / L / Low | QA/Security | Repeatable abuse/security tests | Independent reviewer reproduces critical paths |
| TEST-007 | Load, soak and queue/backpressure tests | PRD NFR; Video spec §28 | RENDER-012, OPS-004 | P1 / High | MISSING | 24–48h / L / Low | QA/Infra | Measured capacity profile and safe limits | Representative concurrent users/jobs; failure recovery |
| TEST-008 | Backup restore, rollback and production smoke suite | SECURITY §39; release gates | OPS-005/006 | P0 / Critical | MISSING | 20–40h / M / Low | QA/Ops | Restore evidence, rollback run and smoke checklist | Restore from encrypted backup and verify tenant integrity |
| OPS-001 | Approve cloud topology, region and provider choices | Architecture/security specs | FOUND-001 | P0 / High | BLOCKED | 8–20h / M / Low | Infra | Architecture decision record | Data residency, cost, IAM and failure mode review |
| OPS-002 | Provision isolated staging and production foundations | OPS-001 | P1 / High | MISSING | 32–64h / L / Low | Infra | Separate environments, IAM and network boundaries | Access review and environment separation tests |
| OPS-003 | Provision private storage, queue and worker runtime | OPS-001, DB-001 | P0 / Critical | MISSING | 40–80h / XL / Low | Infra | Managed storage/queue/worker deployment | IAM, network, tenant and worker isolation tests |
| OPS-004 | Monitoring, tracing, alerts and cost dashboards | SECURITY §35; AI/video specs | OPS-002/003 | P1 / High | MISSING/PARTIAL | 24–48h / L / Low | Infra | Service/job/provider/billing metrics and alert rules | Alert delivery and incident exercise |
| OPS-005 | Backup, restore and disaster recovery | SECURITY §39; DB spec | DB-003, OPS-002 | P0 / Critical | UNVERIFIED | 24–48h / L / Low | Infra | Encrypted backups, RPO/RTO and tested restore | Full restore drill; document actual recovery time |
| OPS-006 | CI/CD, deployment approvals and rollback | SECURITY §34 | FOUND-005, OPS-002 | P1 / High | UNVERIFIED | 24–48h / L / Low | Infra | Protected deploy pipeline and rollback artifact | Failed deploy rollback and migration compatibility |
| OPS-007 | Operational runbooks and on-call ownership | SECURITY §40 | OPS-004 | P1 / High | MISSING | 16–32h / M / Low | Ops | Incident, provider outage, queue backlog, restore runbooks | Tabletop exercises and owner sign-off |
| OPS-008 | Capacity, concurrency and spend limits | NFR-011; Video spec §28 | RENDER-012, OPS-004 | P1 / High | MISSING | 16–32h / M / Low | Ops | Evidence-backed workload limits and kill switches | Load test and cost-abuse simulation |
| LAUNCH-001 | Product acceptance and supported feature matrix | PRD; FEATURES | All MVP tasks | P0 / Critical | NOT STARTED | 16–32h / M / Low | Launch | Signed product acceptance and exclusions | Full workflow tests |
| LAUNCH-002 | Independent security review and remediation closure | SECURITY | SEC-001–010 | P0 / Critical | BLOCKED | External lead time + 40–80h fixes | Security | Independent report; no unresolved critical findings | Retest all critical/high findings |
| LAUNCH-003 | Billing/provider production readiness | AI/Billing specs | AI/BILL tasks | P0 / Critical for paid launch | BLOCKED | 16–40h + provider wait | Launch | Live verified provider/payment configuration | Sandbox-to-production verification; webhook replay tests |
| LAUNCH-004 | Privacy/legal/terms and data governance review | PRD; SECURITY | Data inventory and policy | P0 / High | NOT STARTED | External lead time + 16–32h | Launch | Approved privacy notice, terms, retention and rights | Legal sign-off; deletion/export tests |
| LAUNCH-005 | Onboarding, help and support workflow | PRD | Product acceptance | P1 / Medium | NOT STARTED | 16–32h / M / Low | Launch | Onboarding, support intake and user docs | Usability walkthrough |
| LAUNCH-006 | Operational readiness and alert response | SECURITY; OPS | OPS-004/007 | P0 / High | NOT STARTED | 12–24h / M / Low | Launch | Named owner and response runbooks | Alert/incident tabletop |
| LAUNCH-007 | Rollback and release rehearsal | CI/CD | OPS-006, TEST-008 | P0 / Critical | NOT STARTED | 12–24h / M / Low | Launch | Rehearsed rollback and smoke suite | Rollback under realistic release scenario |
| LAUNCH-008 | Controlled beta and abuse monitoring | PRD; security | All prior gates | P1 / High | NOT STARTED | 2–4 weeks elapsed observation | Launch | Quotas, invite controls, feedback and incident monitoring | Real workload telemetry and issue triage |
| LAUNCH-009 | Explicit go/no-go decision | All release gates | LAUNCH-001–008 | P0 / Critical | NOT STARTED | 4–8h / M / High | Launch | Signed release record and accepted residual risks | Every gate has evidence; no critical blockers |

### Backlog notes

- The task IDs above are new plan-level IDs, not replacements for existing PRD/feature/security/test IDs.
- Where source-specific IDs are not visible in a row, the detailed traceability matrix and source references must be completed during SRC-001/SRC-003 reconciliation.
- Effort ranges are rough and have low-to-medium confidence. They exclude significant external waiting time unless noted.
- The backlog is intentionally large because it records the full path to a secure launch; phase gates determine what is actually scheduled for MVP.

---

## 13. Dependency Matrix

| Task group | Depends on | Can proceed in parallel with |
|---|---|---|
| Source/repository discovery | Owner export, repository access | Renderer package inventory; test baseline |
| Identity | Identity provider ADR, key custody | Design-system audit |
| Database migration | DB target decision, identity mapping | UI component audit; renderer inventory |
| API contracts | DB/domain contracts, auth policy | Frontend wireframes using agreed contracts |
| AI gateway | Config/logging, provider decisions | Storage and UI foundation |
| Scene schema | PRD/video contract reconciliation | Auth and storage work |
| Storyboard/timeline | Scene schema, timeline model | AI gateway after schema contract stable |
| Approval | Revision model, DB transaction, authorization | Renderer inventory |
| Render enqueue | Exact approval, queue contract, idempotency | Billing reservation only after ledger contract |
| Worker execution | Renderer audit, storage, queue, isolation | Frontend render progress UX |
| Output QA | Renderer profiles, output contract | Billing implementation |
| Paid generation | Provider usage metering, approved commercial policy, ledger | Non-paid core workflow |
| Launch | All critical gates, monitoring, restore, security review | Documentation and onboarding |

### Dependency rules

- Authentication/authorization precede protected user features.
- Database migrations precede APIs that rely on target entities.
- API contracts precede full frontend/backend integration.
- AI gateway and scene schema precede production-plan generation.
- Asset storage precedes rendering from user media.
- Timeline model precedes precise audio synchronization.
- Exact-revision approval precedes render-job creation.
- Durable isolated workers precede production asynchronous rendering.
- Usage metering precedes provider cost accounting.
- Credit ledger precedes paid generation.
- Output QA precedes `COMPLETE` and delivery.
- Monitoring, alerting, backup/restore and rollback precede public launch.

---

## 14. Mermaid Dependency Graph

```mermaid
flowchart TD
    A[Source reconciliation and repository audit] --> B[Architecture decisions]
    B --> C[Identity and authorization]
    B --> D[Database and migrations]
    C --> E[Protected APIs]
    D --> E
    E --> F[Projects, chat and scripts]
    B --> G[Storage and upload security]
    F --> H[AI gateway and task policy]
    G --> I[Scene and asset model]
    H --> I
    I --> J[Timeline and storyboard]
    J --> K[Exact revision approval]
    D --> K
    C --> K
    K --> L[Idempotent render enqueue]
    G --> M[Private render input/output storage]
    N[Renderer audit and capability registry] --> O[Isolated worker]
    M --> O
    L --> O
    O --> P[Output QA and validation]
    P --> Q[Authorized delivery]
    H --> R[Usage metering]
    R --> S[Credit ledger and settlement]
    S --> L
    T[Monitoring, backup, incident readiness] --> U[Launch gates]
    Q --> U
    S --> U
    P --> U
    C --> U
    V[Independent security review] --> U
```

### Parallelizable work

- Design token audit and source reconciliation can proceed concurrently.
- Renderer provenance inspection can proceed while identity/database decisions are prepared.
- UI work can proceed against stable, approved API contracts; it must not invent contracts.
- AI provider adapter tests can proceed independently from final UI, but scene output schema must be stable before production-plan integration.
- Security threat modeling can run throughout; remediation is coupled to each affected workstream.
- Billing design can be documented while core video work proceeds, but paid generation cannot ship until ledger and policy are complete.

---

## 15. Effort and Schedule Estimates

### 15.1 Estimate interpretation

The backlog contains preliminary effort ranges for individual work items. For planning, the remaining full production path is likely **hundreds of engineering hours**, plus external provider/legal/security review waiting time and operational observation. Summing all row estimates directly would double-count shared testing and integration; a planning baseline must be rebuilt after source reconciliation and task decomposition.

### 15.2 Solo developer using AI coding agents

AI coding agents may accelerate drafting and repetitive implementation but do not remove architecture, debugging, code review, security verification, integration, test design or operational responsibility. A solo developer must context-switch across frontend, backend, database, AI, rendering, billing, security and operations. The current evidence does not establish the user's available weekly hours.

A credible solo schedule cannot be committed until:
- weekly engineering hours are stated;
- current branch and exact test baseline are inspected;
- renderer package and production hosting choices are confirmed;
- scope is frozen;
- billing/provider/legal decisions are available;
- independent review availability is known.

### 15.3 Multi-contributor estimate

No team size is assumed. Parallel contributors can reduce elapsed time only after shared contracts, architecture decisions, code ownership and integration gates are established. Workstreams that share unresolved database, scene, approval or billing contracts are not safely independent.

### 15.4 January 1, 2027 feasibility

**Assessment: NOT CURRENTLY FEASIBLE TO COMMIT TO A FULL PUBLIC LAUNCH.**

Reasons:
1. The current snapshot is not a production architecture: SQLite/local filesystem/in-process worker.
2. Production startup is intentionally blocked.
3. Admin recovery, email verification, MFA encryption/replay protection and multiple high/critical findings remain unresolved.
4. Tenant isolation/RLS and target database migration are not verified.
5. Durable isolated cloud workers and private object storage are not evidenced.
6. Exact approval-to-render enforcement needs implementation and adversarial proof.
7. AI usage metering/cost accounting is incomplete.
8. Subscription/payment/webhook/credit ledger is not implemented and the billing spec is missing.
9. Full output QA, backup/restore, monitoring, incident readiness and independent security review are not complete.
10. The original planning conversation and renderer kit provenance are missing.

**Credible alternative:** use January 1, 2027 as a controlled milestone for a private alpha or invite-only beta only if all relevant security and workflow gates pass. Otherwise move public launch to a date determined by measured completion and independent review. Do not publicly accept payment or customer media until the corresponding gates pass. A no-payment internal demo is not equivalent to a secure beta.

---

## 16. File and Module Mapping

Only paths observed in the inspected snapshot are labeled existing. Proposed paths are explicitly marked.

| Task area | Existing files/directories observed | Likely changes/new files |
|---|---|---|
| Frontend | `src/App.tsx`, `src/main.tsx`, `src/components/`, `src/pages/`, `src/styles.css` | Extend existing pages/components; exact component names require fresh inspection |
| Backend entry | `server/index.ts` | Startup/readiness and middleware changes after review |
| API routes | `server/routes/` including auth, projects, DNA, references, styles, render | Extend existing route modules; new route files only after API contract approval |
| Backend libraries | `server/lib/` including auth, jobs, engine, media, LLM, ZIP helpers | Add domain services, validators, policy and provider gateway modules as needed |
| Database | `server/db.ts`, `data/vistoon.db` | Versioned migration directory and target DB adapter — exact path to be confirmed |
| Renderer | `server/engine/`, bundled demo kit and existing renderer adapters | Reuse adapter; isolated worker package/service path to be confirmed |
| Tests | `tests/`, existing TypeScript/Python harnesses | Add unit, integration, security, E2E and renderer fixtures in existing conventions |
| Configuration | `.env.example`, `package.json`, `vite.config.ts`, TS configs | Validated config schema and environment-specific deployment config |
| Documentation | `docs/`, root specs, `AGENTS.md` | This plan only was created; implementation docs remain unchanged |
| CI/CD | No complete production pipeline path verified | `PATH TO BE CONFIRMED AFTER REPOSITORY INSPECTION` |
| Object storage/queue/worker infra | No production infrastructure verified | `PATH TO BE CONFIRMED AFTER REPOSITORY INSPECTION` |

No unverified filename is asserted as existing. Do not overwrite `CLAUDE.md` or any existing specification.

---

## 17. Testing Strategy

### 17.1 Critical workflow suites

1. Identity: signup, verification, login, MFA, recovery, logout, session rotation/revocation, admin suspension/bootstrap.
2. Tenant isolation: user A cannot read, update, delete, attach, approve, render or download user B's project/assets/jobs/outputs.
3. Content: project CRUD, conversation/message persistence, script versions and safe rendering of untrusted text.
4. AI: task routing, output schema, semantic constraints, prompt injection, provider timeout, rate limits, cost accounting and secret redaction.
5. Production planning: scene schema, timeline bounds, ownership of referenced assets, revision immutability and stale edit conflicts.
6. Approval: only authorized user approves exact revision/hash; changed plan invalidates approval; direct API calls cannot bypass.
7. Rendering: only allowlisted engine/style, isolated worker, bounded resources, queue recovery, idempotency, cancellation and output QA.
8. Billing: signed webhook, replay, duplicate checkout, concurrent reservation, top-up ordering, settlement, refund and reconciliation.
9. Operations: alert delivery, restore, rollback, incident handling and spend kill switches.

### 17.2 Required test layers

- Unit: pure functions, validators, state machines, accounting rules, policy checks.
- Integration: database, auth, object storage, provider adapters, queue and worker.
- Contract: frontend/API, API/DB, AI gateway/schema, queue/worker and renderer manifest.
- End-to-end: full user journey from input through authorized final output.
- Security: OWASP ASVS L2-oriented tests and project-specific adversarial cases.
- Renderer: deterministic golden fixtures, media corruption, audio sync, output metadata and resource ceilings.
- Performance: API load, queue backlog, concurrent render workers, storage transfer and provider quota.
- Recovery: worker crash, process restart, partial upload, duplicate event, provider uncertainty and restore.

### 17.3 Evidence requirements

Each run records commit/hash, environment, command, test suite, timestamp, pass/fail, relevant logs/artifacts and reviewer. Do not copy historical pass claims into current status without rerunning. A failed or skipped test remains visible. Do not weaken or disable a security test to obtain a pass.

---

## 18. Security Implementation Plan

Security is continuous work, not a final sprint. Governing source: `docs/SECURITY.md`.

### 18.1 Current blockers requiring explicit closure

| Finding | Severity in security register | Required action | Release effect |
|---|---|---|---|
| A-01 demo auth/helper | Historical CRITICAL; partial containment | Verify no alternate bypass or copied artifacts remain | Block admin enablement until verified |
| A-02 destructive reseed/boot | Historical CRITICAL; partial containment | Prove no destructive startup behavior; fix unsafe port process termination | Block production |
| A-03 seeded admin/MFA/recovery | CRITICAL | Keep admin suspended; secure bootstrap, encrypted MFA, recovery and session revocation | Block production/admin |
| A-04 email verification | HIGH | Verified token lifecycle and action enforcement | Block public account launch |
| A-05 MFA secret/replay/key custody | HIGH | Managed key provider, AEAD migration, atomic replay protection | Block production auth |
| A-06 privilege schema | HIGH/partial | Audit every privilege mutation and negative authorization | Block admin |
| B-01 style publish bypass | CRITICAL | One server-side lifecycle; successful isolated QA evidence required | Block style publishing |
| B-02 reference foreign asset IDs | HIGH | Same-user/project ownership check for every asset reference | Block reference workflow |
| C-01 subprocess inherits environment | HIGH | Explicit minimal environment allowlist | Block rendering |
| C-02 error disclosure | HIGH | Generic client error, redacted server diagnostics | Block public API |
| C-03 CSRF not demonstrated | HIGH | Enforce cookie-auth CSRF/origin protections | Block public API |
| D-01 unsafe port killing | HIGH | Stop only process owned by launcher | Block deployment scripts |
| D-02 upload/archive adversarial handling | HIGH | Quarantine, limits and parser isolation | Block untrusted uploads |
| D-03 worker isolation missing | HIGH | Separate disposable worker boundary | Block production rendering |

### 18.2 Additional mandatory controls

- Tenant isolation across DB rows, object storage, cache keys, queue messages, logs and output links.
- RLS where the approved database architecture supports it; never treat RLS as a substitute for application authorization.
- CSRF, XSS/CSP, CORS, SQL injection, SSRF, path traversal, command injection and safe error controls.
- Prompt injection defenses; AI output is data, never authority.
- No arbitrary tools or shell commands from model output.
- Worker non-root execution, no API/admin/provider secrets, restricted network egress, bounded CPU/memory/disk/time and per-job filesystem.
- Archive validation including symlink/path/entry count/compression ratio/size limits; no package execution on API.
- Secrets in managed custody, rotation, least privilege and redacted logs.
- Rate limits, spend caps, quotas, abuse monitoring and emergency kill switches.
- Immutable audit events for privileged and financial operations.
- Encrypted backups and tested restore.
- Incident response, vulnerability disclosure and dependency governance.
- Independent security review; no public launch with unresolved critical vulnerabilities. High findings block by default.

---

## 19. Performance and Scalability Plan

The long-term target of 100,000 registered users is not a capacity specification. Capacity depends on active concurrency, upload size, render duration, queue depth, provider quotas, database workload, storage throughput and cost.

Measure:
- API p50/p95/p99 by route and tenant workload.
- Auth/session and database connection/transaction latency.
- Upload/download throughput and object-store costs.
- Queue wait time, queue age, worker utilization and failure/retry rates.
- Render duration by engine/composition/resolution/duration.
- Provider latency, token usage, failure rate, spend and quota.
- Credit reservation/settlement contention.
- Storage growth, egress, cache hit rate and orphan volume.

Load tests must use representative content and concurrent workloads. Establish limits from measured safe capacity, then implement per-user and global quotas, backpressure, queue fairness, worker concurrency caps, provider spend limits and alerts. Scale components only when measurements justify it. Do not claim 100k-user support without reproducible load evidence.

---

## 20. Deployment and Infrastructure Plan

### 20.1 Target logical topology (subject to architecture approval)

- Browser frontend and authenticated API/control plane.
- Managed identity service or approved auth subsystem.
- Production relational database with tenant policies and migrations.
- Private object storage for source media, intermediates and outputs.
- Durable queue and isolated render worker pool.
- AI provider gateway with managed secrets and spend controls.
- Payment provider integration and webhook inbox for paid launch.
- Central logs, metrics, traces, alerts and audit retention.
- CI/CD with protected approvals, artifact provenance and rollback.

### 20.2 Environment separation

Development, staging and production must have separate credentials, data, storage buckets, service identities and provider configuration. Staging must not contain production customer data unless explicitly approved and protected. No production secrets in `.env.example`, source control, frontend bundles, render workers or test fixtures.

### 20.3 Deployment gates

- Repeatable migrations and rollback compatibility.
- Build/typecheck/lint/test/security scans.
- Infrastructure-as-code or documented reproducible provisioning.
- Least-privilege IAM and network controls.
- Health/readiness and alert verification.
- Backup schedule and restore test.
- Worker sandbox and storage access test.
- Deployment rollback rehearsal.
- Explicit release approval.

Kubernetes is not a default requirement. Use the simplest managed infrastructure that meets isolation, durability, scaling and operational requirements.

---

## 21. Risk Register

Probability and impact are preliminary planning judgments, not measured frequencies.

| Risk ID | Description | Probability | Impact | Severity | Workstreams | Mitigation | Contingency | Responsible role | Status |
|---|---|---|---|---|---|---|---|---|---|
| R-001 | Original decisions missing from accessible source | High | High | High | All | Obtain export and reconcile | Keep plan incomplete; pause conflicting scope | Product owner | OPEN |
| R-002 | January 1 date drives unsafe scope compression | High | Critical | Critical | All | Scope freeze and hard gates | Delay public launch; controlled beta only | Product owner/Engineering lead | OPEN |
| R-003 | Identity/MFA/admin recovery defects | High | Critical | Critical | Auth/Security | Close A-03/A-04/A-05 independently | Keep admin suspended; block launch | Security lead | BLOCKED |
| R-004 | Cross-tenant data exposure | Medium | Critical | Critical | DB/API/Storage | RLS + app checks + adversarial tests | Disable affected workflow; incident response | Backend/Security | OPEN |
| R-005 | Renderer complexity or missing kit | High | High | High | Video/Render | Verify prebuilt kit early; narrow engine scope | Delay render feature; do not rebuild blindly | Renderer lead | BLOCKED |
| R-006 | Audio alignment quality insufficient | Medium | High | High | Video/QA | Golden dataset and measured tolerance | Ship upload narration without word sync if approved | Video lead | OPEN |
| R-007 | Worker compromise or secret exfiltration | Medium | Critical | Critical | Render/Security | Disposable isolated workers, no secrets | Disable rendering; revoke credentials | Security/Infra | OPEN |
| R-008 | Malicious uploads/archive/parser exploit | Medium | Critical | Critical | Media/Security | Quarantine, bounds, sandbox and fuzzing | Disable affected upload type | Security lead | OPEN |
| R-009 | Provider outage or policy/model change | High | Medium | High | AI | Adapter abstraction, health, fallbacks | Pause task or switch only to approved model | AI lead | OPEN |
| R-010 | Unstable free-tier quotas | High | Medium | High | AI/Finance | Do not depend on free tier for paid SLA | Disable provider route; use approved paid capacity | Product/AI lead | OPEN |
| R-011 | Provider cost exceeds customer credit value | Medium | Critical | Critical | AI/Billing | Effective-dated pricing, budgets, reserve and caps | Kill switch and suspend expensive tasks | Finance/AI lead | OPEN |
| R-012 | Credit ledger race or duplicate charging | Medium | Critical | Critical | Billing/DB | Atomic ledger and idempotency | Freeze billing; reconcile and compensate per policy | Billing lead | OPEN |
| R-013 | Queue backlog and render resource exhaustion | Medium | High | High | Render/Infra | Fairness, quotas, worker caps and backpressure | Pause intake or reduce concurrency | Infra lead | OPEN |
| R-014 | Local storage/backup loss or exposure | Medium | Critical | Critical | Storage/Ops | Private object store, encryption, restore tests | Incident response and restore | Infra/Security | OPEN |
| R-015 | Database migration/data loss | Medium | Critical | Critical | DB/Ops | Rehearsal, backups, checksums, rollback | Stop rollout; restore and reconcile | Database lead | OPEN |
| R-016 | Insufficient testing and false completion claims | High | High | High | QA/All | Evidence-based DoD and release gates | Extend beta; block release | QA lead | OPEN |
| R-017 | Legal/privacy/voice/media rights unresolved | Medium | High | High | Launch/Product | Legal review and rights inventory | Disable affected provider/content feature | Product/legal owner | OPEN |
| R-018 | Scope creep and broad style catalog | High | Medium | High | Product/Render | MVP scope control and style gate | Defer non-core styles | Product owner | OPEN |
| R-019 | Insufficient engineering capacity | High | High | High | All | Measure weekly capacity and prioritize | Extend schedule/reduce scope | Product owner | OPEN |
| R-020 | Monitoring/incident response absent at launch | Medium | Critical | Critical | Ops/Security | Runbooks, alerts, tabletop | Keep product private | Operations owner | OPEN |

---

## 22. Decision Register

No unresolved decision is silently resolved in this plan.

| Decision ID | Decision required | Current evidence / tension | Recommended safe default | Required approver | Status |
|---|---|---|---|---|---|
| DEC-001 | Original planning conversation reconciliation | Original conversation unavailable | Obtain export before declaring requirements complete | Product owner | BLOCKED |
| DEC-002 | Production identity provider | Existing custom auth vs proposed Supabase Auth references | Choose only after migration/security review; preserve account identity | Product + Security | OPEN |
| DEC-003 | Production database | SQLite current vs PostgreSQL/Supabase target spec | Approve PostgreSQL/RLS only after operational and migration review | Architecture owner | OPEN |
| DEC-004 | Queue/worker infrastructure | In-process worker current vs durable isolated target | Managed durable queue + disposable worker; exact provider TBD | Architecture/Security | OPEN |
| DEC-005 | Object storage provider/region | Local filesystem current | Private object storage with region/retention decision | Architecture/Privacy | OPEN |
| DEC-006 | Renderer package provenance | Demo kit present; separate studio kit not evidenced | Inspect supplied package/license; reuse; do not rebuild | Renderer owner | BLOCKED |
| DEC-007 | Remotion adoption | Planned in specs/history; integration not verified | Adopt only if existing kit requires it and tests pass | Renderer owner | OPEN |
| DEC-008 | Voice/transcription/alignment providers | No verified integration; ElevenLabs intended in docs | User-uploaded narration as initial fallback if product-approved; provider later | Product/Legal | OPEN |
| DEC-009 | AI provider/model policy | Optional OpenAI/Anthropic adapter; Anthropic premium direction in AI spec | Backend allowlist and task routing; no free-tier SLA assumptions | AI/Product | OPEN |
| DEC-010 | Commercial plans/prices/credits | Billing spec missing; no prices authorized | No price or refund policy invented; block paid launch | Product/Finance | BLOCKED |
| DEC-011 | Credit expiry/refund/failed-render policy | Not fully approved in accessible source | Define before implementation; ledger must preserve immutable history | Finance/Legal | BLOCKED |
| DEC-012 | Retention and deletion periods | Legal/business values not established | Minimize retention; obtain legal/product approval | Privacy/Product | OPEN |
| DEC-013 | Launch scope/date | 2027-01-01 target vs gaps | Treat date as target only; private beta if gates pass | Product owner | OPEN |
| DEC-014 | Team/capacity | No capacity statement | Estimate only after weekly hours and contributor count confirmed | Product owner | OPEN |
| DEC-015 | 100k-user target meaning | Registered-user goal lacks concurrency profile | Define active users, concurrent renders and SLOs; load test | Product/Infra | OPEN |
| DEC-016 | Workspace/team collaboration | Feature documents differ in prioritization/deferred scope | Keep out of MVP unless original conversation confirms MUST | Product owner | OPEN |
| DEC-017 | Admin recovery and account reactivation | Admin currently suspended | No reactivation until approved secure procedure and independent verification | Security owner | BLOCKED |

### Conflict register

| Conflict ID | Sources in tension | Conflict | Safe handling |
|---|---|---|---|
| CON-001 | Original conversation vs available docs | Original source unavailable | Do not infer; obtain export |
| CON-002 | Current SQLite/local worker vs target PostgreSQL/cloud queue architecture | Current evidence is not target approval | Record migration as proposed pending ADR |
| CON-003 | Legacy VISTOON internal identifiers vs FRAMORA brand | Rebrand does not imply destructive renaming | Preserve identifiers and compatibility |
| CON-004 | Existing `autoApprove` behavior vs exact explicit approval invariant | Implicit approval can bypass required gate | Treat as launch blocker; backend must reject |
| CON-005 | Renderer references to Remotion/studio kit vs snapshot evidence | Planned integration not present in inspected snapshot | Verify package and reuse before committing |
| CON-006 | AI provider options vs cost/control requirements | Free or fallback providers cannot be assumed reliable | Use approved allowlist, metering and kill switches |
| CON-007 | Paid subscription direction vs missing billing policy | Business rules incomplete | Block paid launch until owner-approved spec |
| CON-008 | Feature inventory breadth vs January date | Scope too large for evidenced readiness | Narrow MVP without deleting approved requirements |

---

## 23. Release Gates

A gate is `PASS` only when the evidence artifact, environment, test result and reviewer are recorded.

### Gate A — Foundation

- [ ] Clean install/build succeeds.
- [ ] Typecheck and lint pass.
- [ ] CI quality/security checks pass.
- [ ] Database migrations are repeatable and non-destructive.
- [ ] Authentication, session and authorization tests pass.
- [ ] Startup/shutdown cannot destroy unrelated processes or user data.

### Gate B — Core Product

- [ ] Project and private resource isolation passes.
- [ ] Conversation/script workflow works end-to-end.
- [ ] Upload authorization, quarantine and validation pass.
- [ ] Error, loading, empty and retry states are usable.
- [ ] Brand/design acceptance passes without unapproved redesign.

### Gate C — AI

- [ ] Provider routing uses backend allowlist and task policy.
- [ ] Structured output schema and semantic validation pass.
- [ ] Usage and provider cost are recorded.
- [ ] Timeout, retry, cancellation and fallback behavior pass.
- [ ] Secrets are protected and logs redacted.
- [ ] Prompt injection and unsafe output tests pass.

### Gate D — Video

- [ ] Scene JSON and timeline validation pass.
- [ ] Asset ownership is checked.
- [ ] Exact current plan revision approval is enforced server-side.
- [ ] Stale approval and implicit/auto-approval bypass are rejected.
- [ ] Render jobs are durable, asynchronous and idempotent.
- [ ] Worker isolation is verified.
- [ ] Audio synchronization meets measured tolerance.
- [ ] Output QA passes before `COMPLETE`.
- [ ] Private output delivery is authorized.

### Gate E — Billing

- [ ] Owner-approved plans, prices, credit and refund policy exists.
- [ ] Payment provider verification is server-side.
- [ ] Webhooks are signed, replay-protected and idempotent.
- [ ] Credit reservation is atomic.
- [ ] Monthly credits and top-ups are separately accounted.
- [ ] Actual usage settlement is exactly once.
- [ ] Refunds, cancellations and reconciliation are auditable.
- [ ] Provider costs and customer credits are separate.

### Gate F — Production Security

- [ ] Tenant isolation/RLS and storage isolation pass.
- [ ] Critical OWASP/project-specific tests pass.
- [ ] Worker isolation and secret boundary are independently verified.
- [ ] Upload/archive and subprocess controls pass adversarial tests.
- [ ] Encrypted backup and restore are tested.
- [ ] Incident response tabletop is complete.
- [ ] Independent security review is complete.
- [ ] No unresolved critical vulnerability; high findings block by default.

### Gate G — Launch

- [ ] Full end-to-end workflow passes in production-like staging.
- [ ] Critical operational alerts are active and tested.
- [ ] Rollback is rehearsed.
- [ ] Support/onboarding/privacy/legal documentation is ready.
- [ ] Capacity and spend limits are evidence-based.
- [ ] Responsible owner and incident response coverage are confirmed.
- [ ] Explicit go/no-go approval is recorded.

**Current gate status:** No gate is certified PASS by this planning document. The source snapshot intentionally blocks production startup and contains unresolved blockers.

---

## 24. Launch Readiness Checklist

- [ ] Original planning conversation reconciled.
- [ ] Missing billing and test specifications supplied/approved.
- [ ] Product MVP and exclusions approved.
- [ ] Current repository audit refreshed on the actual working branch.
- [ ] Renderer kit provenance/license verified.
- [ ] Production identity, DB, storage, queue and worker architecture approved.
- [ ] Admin recovery, email verification, MFA and CSRF blockers closed.
- [ ] Tenant isolation verified across API, DB, storage, queue and outputs.
- [ ] Exact revision approval invariant proven.
- [ ] AI gateway, schema validation, metering and cost limits proven.
- [ ] Render worker isolation and output QA proven.
- [ ] Billing ledger/webhooks/reconciliation proven for paid launch.
- [ ] Independent security review completed.
- [ ] No unresolved critical vulnerabilities.
- [ ] Backup/restore and rollback tested.
- [ ] Monitoring, alerts, incident response and support ready.
- [ ] Privacy/legal/rights review approved.
- [ ] Load/capacity and cost behavior measured.
- [ ] Controlled beta completed with evidence.
- [ ] Go/no-go approval signed.

---

## 25. Progress Tracking System

### 25.1 Status transition rules

- `NOT STARTED` → `READY`: dependencies and inputs are available; owner and acceptance criteria are known.
- `READY` → `IN PROGRESS`: work begins and scope is recorded.
- `IN PROGRESS` → `BLOCKED`: a dependency, decision, external service or security issue prevents progress; record blocker and next action.
- `IN PROGRESS` → `IN REVIEW`: implementation is complete and evidence is ready for review.
- `IN REVIEW` → `TESTING`: review accepts implementation for verification.
- `TESTING` → `COMPLETE`: all acceptance, regression, security and documentation requirements pass with evidence.
- Any active state → `DEFERRED`: explicit owner decision with reason and downstream impact.
- `BLOCKED` → `READY` only after blocker is resolved and verified.
- `COMPLETE` may be reopened if regression, new evidence or changed requirements invalidate it.

### 25.2 Blocked task record

Every blocked task must state:
- blocking dependency or finding;
- required decision or artifact;
- responsible owner/role;
- exact next action;
- date reviewed;
- downstream tasks affected.

### 25.3 Progress summary template

```text
Plan version/date:
Repository commit/archive fingerprint:
Total tasks:
Completed:
In progress:
Blocked:
Remaining (not started + ready + in review + testing):
Deferred:
P0 remaining:
P1 remaining:
Launch-critical remaining:
Release gates passed / total:
Current blockers:
Evidence links:
Next concrete action:
```

Do not invent percentages. Calculate counts from task statuses in the current backlog/ledger. The task statuses in this initial plan are planning assessments, not completed implementation claims.

### 25.4 Progress update discipline

Update this plan only when the owner authorizes documentation changes. Keep the existing `docs/DEVELOPMENT_PROGRESS.md` as the implementation ledger unless the owner approves a different tracker. Do not modify it as part of this documentation-only task.

---

## 26. Traceability Matrix

The following is an initial mapping using IDs visible in the accessible PRD traceability and security/database/API/video/AI specifications. It is not complete until the original conversation and missing test plan are supplied.

| Requirement ID / source | Feature ID | Workstream | Task ID | Dependencies | Test ID / evidence | Acceptance criteria |
|---|---|---|---|---|---|---|
| PRD core workflow / AC-001 | FR-001–FR-025 (verify exact mapping) | UI/API/AI/Video | UI-002, UI-003, UI-004, AI-003, VIDEO-004, VIDEO-007 | Auth, DB, contracts | E2E-001 | User submits content, gets editable plan and persists revisions |
| FR-025 storyboard/pre-production | FR-025 | Video/UI | VIDEO-007, UI-005 | VIDEO-001–006 | VID-AC-001 | Storyboard preview/edit is revision-based |
| FR-032 durable async cloud render queue | FR-032 | Render/Infra | RENDER-006, RENDER-010 | DB, worker, approval | RENDER-INT-001 | Durable job, recovery, idempotency and progress |
| FR-033 deterministic renderer reuse | FR-033 | Renderer | FOUND-003, RENDER-001, RENDER-007 | Kit provenance | RENDER-AC-001 | Existing renderer reused and tested; no rebuild without approval |
| FR-035 output QA | FR-035 | Renderer/QA | RENDER-008, RENDER-009, RENDER-011 | Renderer, audio | RENDER-QA-001 | Output cannot complete until QA passes |
| FR-036 usage/credits | FR-036 | AI/Billing | AI-006, BILL-004, BILL-005 | Pricing, DB | BILL-INT-001 | Usage and credit events reconcile exactly once |
| FR-037 payment processing | FR-037 | Billing | BILL-001–003, BILL-007 | Billing spec/provider | BILL-E2E-001 | Verified payment/webhook/subscription lifecycle |
| FR-039 admin operations | FR-039 | Admin/Security | AUTH-002, SEC-007 | MFA/recovery | SEC-ADMIN-001 | Only authorized admin can perform audited operations |
| FR-040 audit logs | FR-040 | Security/Ops | FOUND-006, VIDEO-012, SEC-010 | DB/logging | SEC-AUDIT-001 | Privileged/financial events are protected and traceable |
| FR-041 export/deletion/retention | FR-041 | DB/Privacy | DB-005, MEDIA-004 | Retention policy | PRIV-001 | User data export/deletion honors approved policy |
| FR-045 no local render/desktop agent | FR-045 | Product/Render | RENDER-004; exclusion checks | MVP scope | SCOPE-001 | MVP uses cloud rendering only; no local execution path |
| FR-048 provider/infrastructure spend controls | FR-048 | AI/Billing/Ops | AI-006, BILL-010, OPS-008 | Metering | COST-001 | Limits, alerting and kill switches work |
| FR-049 light-only design/accessibility | FR-049 | Frontend | UI-001 and UI-002–007 | DESIGN | UX-001 | Approved light design and accessibility acceptance |
| NFR-003 durable job recovery | NFR-003 | Render | RENDER-006, RENDER-010 | Queue/worker | RENDER-REC-001 | Restart/crash recovery passes |
| NFR-004 idempotent jobs/credits/payments | NFR-004 | API/Render/Billing | API-005, RENDER-006, BILL-003, BILL-005 | Contracts/DB | IDEM-001 | Replays do not duplicate side effects |
| NFR-005 render reliability | NFR-005 | Render/QA | RENDER-008–012 | Renderer matrix | RENDER-MATRIX-001 | Supported profile reliability measured |
| NFR-006 upload quotas/validation | NFR-006 | Media/Security | MEDIA-001, MEDIA-002 | Auth/storage | MEDIA-SEC-001 | Malicious/oversized files rejected safely |
| NFR-007 OWASP ASVS L2 | NFR-007 | Security | SEC-001–010, LAUNCH-002 | All workstreams | ASVS-L2-001 | Independent evidence against applicable controls |
| NFR-008 backup/restore RPO/RTO | NFR-008 | Ops/DB | DB-005, OPS-005, TEST-008 | Infra | DR-001 | Restore tested and actual RPO/RTO recorded |
| NFR-011 measured capacity | NFR-011 | Infra/QA | RENDER-012, OPS-008, TEST-007 | Production-like staging | LOAD-001 | Capacity limits based on representative load test |
| SEC-001 secure auth/session/recovery/MFA | SEC-001 | Auth/Security | AUTH-002–005, SEC-001 | Identity/KMS | AUTH-SEC-001 | Auth and recovery controls pass independent tests |
| SEC-002 server-side authorization | SEC-002 | API/Security | AUTH-006, API-002 | Auth | AUTHZ-001 | Every private action enforces server-side ownership |
| SEC-003 tenant isolation | SEC-003 | DB/Security | DB-003, SEC-002 | DB architecture | TENANT-001 | Cross-tenant reads/writes/storage access denied |
| SEC-004 CSRF | SEC-004 | Auth/API | AUTH-005, SEC-003 | Cookie model | CSRF-001 | Cross-site mutations rejected |
| SEC-007 upload validation | SEC-007 | Media | MEDIA-001/002 | Auth/storage | UPLOAD-001 | Quarantine and validation pass adversarial corpus |
| SEC-009 package isolation | SEC-009 | Admin/Render | RENDER-003/004, SEC-007 | Sandbox | SANDBOX-001 | No untrusted package execution on API; isolated test only |
| SEC-010 worker isolation | SEC-010 | Render/Security | RENDER-004/005, SEC-005 | Infra | WORKER-001 | Worker cannot access API/admin secrets or other jobs |
| SEC-011 secret custody | SEC-011 | Security/AI | AUTH-004, AI-008, SEC-009 | KMS | KEY-001 | Encryption, rotation and recovery verified |
| SEC-012 payment webhook integrity | SEC-012 | Billing | BILL-003 | Payment provider | WEBHOOK-001 | Signature/replay/duplicate tests pass |
| SEC-013 prompt injection/output validation | SEC-013 | AI/Security | AI-005, AI-004 | AI gateway | AI-SEC-001 | Untrusted instructions cannot expand tool authority |
| SEC-020 no critical unresolved | SEC-020 | Launch/Security | SEC-010, LAUNCH-002 | All security fixes | RELEASE-SEC-001 | No critical finding open; high findings block by default |
| DB plan approval transaction | DATABASE_SCHEMA §9.1 | DB/Video | DB-004, VIDEO-008 | DB-003 | DB-TX-001 | Approval and enqueue transaction cannot race stale revision |
| DB credit reservation | DATABASE_SCHEMA §9.2 | Billing | BILL-004, BILL-005 | DB-003 | DB-TX-002 | Atomic reserve/settle invariants hold |
| API render approval | API_SPEC §18–19 | API/Render | API-005, VIDEO-008/009 | DB-004 | API-RENDER-001 | No unapproved or stale plan can enqueue |
| Video completion invariant | VIDEO spec §24 | Render/QA | RENDER-008/009 | RENDER-007 | VIDEO-QA-001 | COMPLETE only after output QA passes |
| AI provider cost accounting | AI_PROVIDER_SPEC §12–14 | AI/Billing | AI-006, BILL-009 | Pricing registry | AI-COST-001 | Provider cost separated from customer credit |

### Traceability gaps

- Exact PRD requirement-to-feature mapping must be revalidated; the table uses visible feature IDs and references but does not claim every row is exhaustively mapped.
- Original conversation requirements cannot be mapped until export is supplied.
- Missing `TEST_PLAN.md` means final test IDs cannot be confirmed.
- Some work items are architecture/operations tasks without a direct product feature ID; they trace to NFR/security/launch requirements.
- Any task with no source requirement must be justified or removed during owner review.
- Any launch-critical requirement without a task must be added before implementation begins.

---

## 27. Definition of Done

Every task must satisfy all applicable items:

1. Implementation matches approved source requirement and recorded decision.
2. Acceptance criteria are met in the intended environment.
3. Unit tests pass.
4. Relevant integration and contract tests pass.
5. Relevant security tests pass.
6. Type checking and linting pass.
7. Error, timeout, retry and failure states are handled.
8. Logs/metrics/audit behavior is appropriate and redacted.
9. No secrets or private customer content are exposed.
10. Documentation and operational instructions are updated where required.
11. No unresolved critical defect remains in the affected workflow.
12. Code review is complete.
13. Evidence is linked in the development ledger.
14. Rollback/data compatibility is considered for schema/config changes.

### Additional evidence for critical workflows

- **Authentication/security:** negative authorization tests, session revocation, key custody/recovery and independent review where required.
- **Tenant data:** two-tenant adversarial test across database, API, storage, queue and output.
- **Approval/render:** exact plan revision/hash evidence, stale approval rejection, queue idempotency and worker isolation.
- **Billing:** concurrency/replay tests, immutable ledger reconciliation, provider webhook evidence and finance approval.
- **Renderer:** isolated test artifact, pinned versions, output QA report and resource-limit evidence.
- **Production operations:** restore drill, rollback rehearsal, alerts and incident tabletop.

Generated code alone is never sufficient for completion.

---

## 28. Implementation Blockers

| Blocker ID | Blocker | Blocks | Required next action | Owner |
|---|---|---|---|---|
| BLK-001 | Original planning conversation unavailable | Final requirements sign-off | Provide export or explicitly approve documented limitation | Product owner |
| BLK-002 | Billing/credits spec absent | Paid launch and paid AI/render | Provide or approve commercial policy | Product/Finance |
| BLK-003 | Test plan absent | Final acceptance traceability | Locate or approve test plan | QA/Product |
| BLK-004 | Renderer kit provenance not verified | Renderer architecture commitment | Provide exact kit/package and license | Renderer owner |
| BLK-005 | Admin recovery/MFA/key custody unresolved | Admin and production auth | Keep admin suspended; complete approved remediation | Security owner |
| BLK-006 | Email verification incomplete | Public account launch | Implement and verify token lifecycle | Auth owner |
| BLK-007 | CSRF and multiple high findings unresolved | Public API | Remediate and independently retest | Security owner |
| BLK-008 | Tenant isolation/RLS not verified | Multi-tenant launch | Approve DB and pass adversarial isolation suite | DB/Security |
| BLK-009 | Isolated cloud workers absent | Production rendering | Approve and build worker boundary | Infra/Renderer |
| BLK-010 | Private object storage not evidenced | Customer media/output delivery | Select provider/region and implement private access | Infra |
| BLK-011 | Exact revision approval enforcement not proven | Render enqueue | Implement atomic server-side invariant and tests | Backend/Video |
| BLK-012 | Billing ledger/payments absent | Paid launch | Complete BILL tasks after approved spec | Billing |
| BLK-013 | Monitoring/restore/incident readiness absent | Public launch | Implement OPS tasks and exercises | Operations |
| BLK-014 | No independent security review | Public launch | Schedule independent review after remediation | Security owner |
| BLK-015 | Engineering capacity unknown | Schedule commitment | Confirm available hours/contributors | Product owner |

---

## 29. Post-Launch Roadmap

Only begin after launch stability and customer evidence justify the work.

1. Improve render efficiency, cache reuse and worker scheduling based on measured bottlenecks.
2. Expand supported styles/compositions one verified release at a time.
3. Add richer editing (advanced keyframes/effects/transitions) only where renderer capability and UX tests pass.
4. Add collaboration/shared workspaces if validated by customer demand and approved requirements.
5. Add public API/webhooks with versioning, scoped keys, quotas and abuse controls.
6. Add advanced analytics and organization controls.
7. Add additional languages, captions and export profiles after quality/rights review.
8. Expand provider/model catalog only with quality, privacy, price and reliability evaluation.
9. Improve autoscaling and regional deployment only from measured demand and data-residency requirements.
10. Revisit 100,000-user target through staged load tests and operational capacity reviews.

No post-launch item should weaken core isolation, billing integrity, approval, render QA or operational controls.

---

## 30. Glossary

| Term | Meaning |
|---|---|
| AI provider gateway | Backend service that applies task policy and routes requests to approved AI providers/models |
| Approval binding | Server-side record tying a user's explicit approval to an immutable plan revision/hash |
| Asset | Uploaded, generated or derived media associated with a project |
| Credit lot | A distinct source and allocation of customer credits (e.g. monthly subscription or purchased top-up) |
| Credit ledger | Immutable accounting history of reservations, consumption, release and adjustments |
| Deterministic renderer | Code-driven renderer that produces video from structured scene/timeline data; not an AI text-to-video model |
| Engine registry | Allowlist and metadata for supported rendering engines |
| Idempotency | Repeating the same operation does not duplicate its side effects |
| Isolated worker | Restricted execution environment for one render job, without API/admin secrets |
| Plan revision | Immutable version of the production plan and associated scene/timeline data |
| Production plan | Structured specification of scenes, assets, timing, audio and rendering intent |
| RLS | Row Level Security enforced by the database |
| Scene JSON | Validated structured description of a scene and its supported rendering properties |
| Tenant isolation | A user/workspace can access only resources they are authorized to access |
| Top-up lot | Purchased credit allocation tracked separately from subscription credits |
| Worker manifest | Immutable input record pinning plan revision, assets, engine, composition and versions |
| QA evidence | Recorded automated/manual checks proving output meets required technical and product criteria |

---

## Final Quality Audit and Delivery Status

| Quality check | Result | Notes |
|---|---|---|
| Required 30-section structure | PASS | All requested sections are present |
| Documentation-only scope | PASS | This task creates only this plan file |
| Original conversation reviewed | BLOCKED | Source inaccessible; explicitly disclosed |
| Accessible specifications inspected | PASS | Listed in §4; missing sources disclosed |
| Actual repository snapshot inspected | PASS, limited | Uploaded snapshot only; not live checkout |
| Current vs proposed vs missing distinguished | PASS | §5–6 and task statuses |
| Existing functionality reuse considered | PASS | §5.2 and renderer tasks |
| Task acceptance criteria and dependencies | PASS, planning-level | Backlog rows include deliverables, acceptance and tests |
| Exact source traceability complete | BLOCKED | Needs original conversation and missing test plan |
| Conflicts recorded | PASS, provisional | §22 |
| Dependency graph included | PASS | Mermaid graph in §14 |
| Effort/schedule assumptions explicit | PASS, preliminary | §15 |
| January 1, 2027 feasibility assessed | PASS | Not currently feasible to commit to full public launch |
| Critical risks and launch blockers recorded | PASS | §21, §28 |
| Release gates measurable | PASS, not passed | §23 |
| Tests executed for this plan | Structural validation only | No application tests or production tests run |
| Production readiness | NOT CERTIFIED | Plan existence is not release evidence |

### Final delivery report

- **Exact file path:** `docs/planning/IMPLEMENTATION_PLAN.md`
- **Repository audit summary:** React 19/Vite/TypeScript frontend; Express 5/TypeScript API; SQLite/better-sqlite3; local filesystem storage; SQLite-backed in-process worker; deterministic Python/Pillow/FFmpeg renderer; optional OpenAI/Anthropic text adapter; partial tests; production startup guard remains active.
- **Reusable functionality:** existing frontend/design system, project/script/reference/style flows, auth/session code after remediation, renderer adapter and demo kit after provenance verification, queue/job lifecycle as prototype reference, existing test harnesses.
- **Major gaps:** production identity/MFA/recovery, RLS/tenant isolation, formal migrations, private object storage, isolated workers, exact plan approval, AI gateway governance/metering, voice/alignment, output QA, billing/credits/webhooks, monitoring, backup/restore, independent security review.
- **Proposed MVP:** secure project/script workflow; validated plan/storyboard; exact revision approval; small verified deterministic renderer set; isolated asynchronous cloud rendering; private media/output delivery; output QA; cost controls; billing only after policy and ledger are approved.
- **Workstreams/phases:** 14 workstreams and Phases 0–8 are documented above.
- **Critical dependencies:** source/architecture decisions → identity/database → protected APIs/storage → AI/scene schema → timeline/storyboard → exact approval → queue/isolated worker → output QA/delivery; metering → credit ledger → paid render; monitoring/restore/security review → launch.
- **P0/P1:** all are marked in the detailed backlog; P0 includes identity/MFA, tenant isolation, migrations, approval, worker isolation, upload security, QA, billing ledger for paid launch and independent security gates.
- **Effort/confidence:** preliminary ranges; hundreds of hours likely for full production path, plus external reviews and operational observation. No team capacity assumed.
- **January 1, 2027:** full public launch is not currently supportable based on inspected evidence. A controlled private milestone may be possible only if gates pass.
- **Critical risks:** security/data leakage, worker compromise, renderer uncertainty, credit/accounting bugs, provider cost/outage, schedule compression and insufficient capacity.
- **Unresolved decisions:** identity provider, production DB, queue/worker, object storage/region, renderer kit, voice/alignment providers, AI routing, pricing/credit/refund rules, retention, capacity definition, team capacity and launch scope.
- **Launch blockers:** listed in §28.
- **Validation performed:** document structure, repository path conventions and source inventory were checked; this document does not claim application tests, deployment tests, load tests or independent security certification.

**Required next action:** provide the original FRAMORA planning conversation export, plus the missing billing/credits and test specifications if they exist. Reconcile them against this draft before marking the plan complete or treating its backlog as the final approved engineering schedule.


---

## Reverse Engineering Mode (V2 / FRM-051) Implementation Phase Record — 2026-11-30

| Milestone | Scope Implemented | Verification | Status |
| :--- | :--- | :--- | :--- |
| RE-001 Baseline & Security Blockers | Remediated B-01 (`023`, `styles.ts`, `admin-styles.ts`), B-02 & C-02 (`references.ts`), C-01 (`qa-verifier.ts`), verified C-03 (`sameOriginGuard`); fixed `security-slice.mjs` failure propagation | `npm run test:security`, `tests/security-csrf-request-id.test.ts`, `tests/reverse-engineering-mode.test.ts` | DONE |
| RE-002 Schema & RLS | Added migration `023_reverse_engineering_mode.sql`: 11 `re_*` tables (`FORCE ROW LEVEL SECURITY`), immutability triggers, 4-mode CHECK constraints, `verify_re_style_submission` RPC | `tests/re-mode-pg16-rls.test.ts` (PG 16.16), `tests/create-mode-pg16-rls.test.ts`, `tests/edit-mode-pg16-rls.test.ts` | DONE |
| RE-003 Access & Capability Registry | Implemented `capabilities.ts` (25-item measured/inferred/unavailable registry) and `access.ts` (`resolveReverseEngineeringAccessTx`, release gate helpers) | `tests/reverse-engineering-mode.test.ts` | DONE |
| RE-004 Multi-Video Forensic Worker | Built Python (`reverse_analyze.py`) + TypeScript (`analyzer-worker.ts`) + `aggregator.ts`; wired worker polling in `server/lib/jobs.ts` | `tests/reverse-engineering-mode.test.ts` | DONE |
| RE-005 Edit AST & 10s 9:16 Preview | Implemented `edit-ast.ts`, `preview-renderer.ts` (bounded `engine.ts` + `qa-verifier.ts` 10s `9:16` demo MP4, storyboard, poster) | `tests/reverse-engineering-mode.test.ts` (`runStrictMediaQa` verified 10.0s, `720x1280`) | DONE |
| RE-006 Prompt-to-Diff & Revisions | Implemented `refiner.ts` + immutable `re_style_profile_revisions` + `expectedBaseHash` 409 lock + rollback | `tests/reverse-engineering-mode.test.ts`, `tests/re-mode-pg16-rls.test.ts` | DONE |
| RE-007 Templates, Catalog & Composer | Implemented `re_personal_video_templates`, Create/Edit `apply` bridges, `re_style_submissions` admin workflow, `/api/reverse-engineering/*` routes, `/messages` & `/mode` wiring | `tests/reverse-engineering-mode.test.ts`, `tests/step5-composer-styles-attachments.test.ts`, `tests/create-mode-full-pipeline.test.ts`, `tests/edit-mode-full-pipeline.test.ts` | DONE |
| RE-008 Frontend Style Lab & Upload | Added 3rd mode to `ComposerModeSelector.tsx`, left-side `ReverseReferenceUploadControl.tsx`, isolated `reRefs` in `Composer.tsx`, `ReverseEngineeringPanel.tsx` in `RightPanel.tsx`, auto-open in `ClaudeCodeShell.tsx` | `npm run design:check`, `npm run typecheck`, `npm run build`, Chromium E2E tests | DONE |
| RE-009 & RE-010 Verification & Docs | Full regression sweep + PG16 RLS suite + canonical doc synchronization | All RE, Create, Edit, Security, Style, & Landing tests passing | DONE |
