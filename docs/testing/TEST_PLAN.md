# FRAMORA — Production Test Plan

> **Document status: INCOMPLETE / EXECUTION NOT STARTED.** This plan is grounded in the accessible FRAMORA documentation and the inspected repository snapshot. It is a test strategy and test-case specification, not evidence that the product is production-ready. Test statuses below are `NOT RUN`, `BLOCKED`, or `NOT IMPLEMENTED` unless an exact historical test result is explicitly identified as historical evidence.

## 1. Document Control

| Field | Value |
|---|---|
| Canonical path | `docs/testing/TEST_PLAN.md` |
| Product | FRAMORA — Where Ideas Become Motion |
| Legacy code/package identifiers | VISTOON; preserve compatibility until approved migration |
| Version | 1.0 draft |
| Prepared | 2026-11-24 |
| Scope | Documentation only; no application code, database, dependencies, or infrastructure changed |
| Product scope authority | `PRD.md`, `FEATURES.md`, `DESIGN.md` |
| Technical/security authority | `ARCHITECTURE.md`, `docs/architecture/SYSTEM_DESIGN.md`, `docs/SECURITY.md`, `docs/api/API_SPEC.md`, `docs/database/DATABASE_SCHEMA.md` |
| Specialized authorities | `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`, `docs/ai/AI_PROVIDER_SPEC.md`, `docs/billing/BILLING_AND_CREDITS_SPEC.md` |
| Planning authority | `docs/planning/IMPLEMENTATION_PLAN.md`, `docs/DEVELOPMENT_PROGRESS.md` |
| Original planning conversation | Not accessible in this workspace; owner export/retrieval required |
| Approval | Not approved for release execution; QA/security/product-owner review required |

**Status vocabulary**

- `PASS`: test was executed in the specified environment and all expected results were observed.
- `FAIL`: test was executed and one or more expected results were not met.
- `BLOCKED`: cannot be safely or meaningfully executed because a dependency, environment, test data, or authorization is missing.
- `NOT RUN`: test is defined but has not been executed.
- `NOT IMPLEMENTED`: required product/control is absent in the inspected source snapshot.
- `NOT APPLICABLE`: documented rationale shows the test does not apply to the approved scope.
- `HISTORICAL`: prior result reported by an earlier run; not a current result and not independently reproduced here.
- `PROPOSED`: target or recommendation, not an approved requirement.

## 2. Executive Summary

FRAMORA transforms an idea, title, script, narration/audio, and media into an editable production plan and a cloud-rendered video. Testing must validate the complete customer journey, deterministic renderer boundary, explicit backend-enforced approval, private asset access, reliable asynchronous jobs, output QA, and commercially safe usage accounting.

The repository snapshot is not the complete target SaaS. It contains a Vite/React/TypeScript frontend, Express/TypeScript API, SQLite/better-sqlite3 persistence, filesystem media storage, an in-process SQLite job worker, optional text-model adapters, and a deterministic Python/Pillow/FFmpeg rendering path. The production target described in the architecture/specifications is materially more extensive. The plan therefore separates **current implementation tests** from **target-system tests**.

### Release position

**BLOCKED** A public paid release is not acceptable while the documented critical security, MFA/admin recovery, tenant isolation, approval enforcement, billing/ledger, private storage, isolated worker, output QA, backup/restore, and operational gates remain unverified or unimplemented.

This is not a claim that every listed risk is currently exploitable. It is a statement that required controls have not been demonstrated to the required evidence standard.

## 3. Purpose and Scope

### In scope

- Functional behavior for all 50 canonical features in `FEATURES.md`, with current status preserved.
- Identity, session, authorization, and tenant isolation.
- API contract and validation behavior.
- Database integrity, migrations, backup and restore.
- AI provider reliability, structured-output validation, quality evaluation, usage and cost attribution.
- Production-plan revisions and approval binding.
- Upload, audio, scene planning, storyboard, editing, asynchronous rendering, output validation and delivery.
- Plans, entitlements, credits, payment events, refunds, reconciliation and unit economics.
- Security, privacy, accessibility, performance, reliability and operations.
- Test automation, test data, CI/CD quality gates, reporting and release acceptance.

### Out of scope

- Implementing tests or application features in this documentation task.
- Changing pricing, credit quantities, payment providers, AI models, or infrastructure decisions.
- Testing real customer data or making real payment charges.
- Local rendering or a desktop agent in MVP. Feature `FRM-045` is future scope and explicitly excluded from MVP.
- Treating future marketplace, teams, customer APIs/webhooks, advanced analytics, or extra export formats as launch requirements unless the owner changes scope.

## 4. Product and Business Context

### 4.1 Canonical production journey

1. User submits an idea, title, script, or media.
2. System analyzes the input.
3. Script is generated or improved.
4. User chooses a voice or uploads audio.
5. AI creates a structured scene plan.
6. Visual direction and assets are prepared.
7. Narration is mapped to scenes.
8. User previews and edits the storyboard/timeline.
9. User explicitly approves the exact production-plan revision.
10. A durable asynchronous cloud-render job is submitted.
11. Worker renders using approved deterministic code-driven tools.
12. Technical output validation and required visual/audio QA run.
13. Validated output and assets are privately stored and delivered.

The backend—not a frontend state flag—must enforce approval. An approval for revision N cannot authorize materially changed revision N+1. A render cannot be marked `COMPLETE` until required validation and QA have passed.

### 4.2 Commercial model

The approved direction in accessible PRD/specification material is subscription plans plus monthly generation credits and optional one-time top-ups. Monthly credits are consumed before purchased top-ups according to the current billing specification. Exact prices, plan names, credit amounts, expiry, payment provider, currencies, tax, refund policy and commercial thresholds remain open. Never invent or hardcode them in tests.

### 4.3 Non-negotiable product constraints

- Cloud rendering only for MVP; no local rendering/desktop agent.
- Reuse and inspect the supplied pre-built renderer; do not rebuild it from scratch.
- No AI video-generation/text-to-video APIs. AI assists with scripts, analysis and structured scene planning; deterministic code renders video.
- Admin-only skill/setup/package upload and publication.
- Never execute untrusted packages on the API server.
- Never mark a style `VERIFIED` without a successful isolated test.
- Never mark a render `COMPLETE` before output validation and required QA.
- Private projects, assets and outputs must be isolated between users.
- Preserve non-destructive editing and original media; edits are revisioned.
- AI-generated edit instructions must be typed, schema-validated, permission-checked and reversible; no arbitrary shell/FFmpeg/path instructions.
- No public launch with unresolved critical vulnerabilities; high-severity security findings block by default.

## 5. Testing Objectives

1. Prove correct customer-visible behavior for each launch-scope feature.
2. Prove server-side authentication, authorization and cross-tenant isolation.
3. Prove exact revision approval is required before render dispatch.
4. Prove user media is treated as hostile input and never executes arbitrary code.
5. Prove render completion is gated by valid output and QA evidence.
6. Prove asynchronous jobs are durable, idempotent, observable and recoverable.
7. Prove AI outputs are validated and fallback behavior is transparent and capability-safe.
8. Prove credits, payments and provider costs are separately and accurately recorded before paid launch.
9. Detect financially dangerous usage patterns and enforce approved limits.
10. Establish realistic capacity evidence before making scale claims.
11. Prove privacy, deletion, backup and restoration behavior.
12. Maintain traceability from requirements to executable tests and release gates.

## 6. Testing Principles

- **Evidence over assertion:** source presence or a UI control does not prove functionality.
- **Current versus target:** do not describe proposed architecture as deployed.
- **Fail closed:** security, approval, credit and authorization uncertainty must reject work.
- **Tenant-first:** every object lookup and mutation is tested with another tenant's identifier.
- **Deterministic fixtures:** use fixed media, plans, model responses and clock/price versions where possible.
- **Idempotent financial/job operations:** duplicate delivery and concurrent requests must not duplicate effects.
- **No destructive production tests:** use disposable databases, isolated storage and synthetic accounts.
- **No fake success:** a render, payment, provider call or test only passes with observable evidence.
- **Cost-aware:** test cost ceilings and retries as product behavior, not merely infrastructure metrics.
- **Accessibility by design:** keyboard and screen-reader checks accompany UI regression.
- **Reproducibility:** each defect includes environment, fixture, steps, logs/correlation ID and expected/actual result.

## 7. System Under Test

### 7.1 Observed repository snapshot

| Layer | Evidence observed | Testing implication |
|---|---|---|
| Frontend | Vite, React 19, TypeScript, Tailwind, React Router; pages include Landing, Auth, Dashboard, Projects, ProjectWorkspace, ScriptStudio, DnaAnalyzer, ReferenceStudio, VideoStudio, Library, RenderQueue, Settings, Admin | Browser/UI tests can cover existing routes and states; do not infer complete backend integration |
| API | Express 5 + TypeScript/Zod; route modules auth, projects, DNA, references, styles, render | Contract tests target actual documented/current routes only |
| Database | better-sqlite3/SQLite, WAL, foreign keys; `data/vistoon.db`; schema creation/ad-hoc ALTER pattern | SQLite tests apply to snapshot; proposed PostgreSQL/RLS tests remain target-only |
| Storage | Local filesystem under `storage/assets`, `outputs`, `storyboards`, `cache`, `styles` | Current path tests are not proof of private cloud object storage |
| Queue/worker | SQLite render jobs/events; worker loop runs in API process | Crash/restart and queue consistency tests; distributed worker isolation is not present |
| Renderer | Deterministic Python/Pillow/FFmpeg path and `vistoon-demo-kit@0.1.0` evidence | Validate actual supplied path; do not call it the future Remotion setup without proof |
| AI | Optional OpenAI/Anthropic text adapters and deterministic fallback | Provider contract tests; current implementation is not a complete production AI gateway |
| Billing | `usage_records` telemetry and beta quota display | Subscription, payment, wallet, credit lot, reservation and ledger tests are blocked/not implemented |
| CI/CD/operations | No verified production CI/CD, monitoring stack, cloud worker fleet, managed KMS or restore evidence in snapshot | Treat as release dependencies, not available capabilities |

### 7.2 Existing test assets

- `tests/run.ts`: integration suite against a running server; requires isolated test mode and synthetic admin fixture.
- `tests/isolated_regression.py`: creates a temporary local DB/storage fixture and short-lived test server; documented to avoid modifying workspace DB.
- `tests/security-batch-a.ts`: auth, anonymous access, removed demo helper/reseed, profile privilege-field rejection, TOTP checks.
- `tests/mfa-crypto.test.ts`: isolated crypto envelope tests using a test key provider.
- `tests/contain_admin_test.py`: synthetic temporary database containment tests.
- `package.json` scripts include `build`, `typecheck`, `test`, `server`, `boot`; `playwright-core` is present, but a browser binary/system libraries and a complete E2E harness are not established.

Historical test results in `docs/DEVELOPMENT_PROGRESS.md` are not current execution evidence. The document reports a historical 84/84 isolated regression result, 9/9 isolated MFA crypto tests, and successful typecheck/build at a prior checkpoint. It also records later environment limitations and unresolved security blockers. Re-run only after safe prerequisites and current baseline are established.

### 7.3 Known implementation gaps affecting testing

- No demonstrated PostgreSQL/RLS or production tenant security boundary; current SQLite uses application-level ownership checks.
- No complete billing provider, webhook, subscription lifecycle, credit wallet/lots/reservation/settlement/refund or immutable ledger.
- No customer payment/credit APIs in the inspected current API inventory.
- No distributed queue/worker fleet or production cloud object storage.
- No complete task-aware AI provider registry, normalized usage/cost reconciliation or verified voice/transcription/alignment providers.
- No demonstrated CSRF enforcement; CORS policy and proxy assumptions require review.
- MFA production key provider, secret migration, replay prevention, recovery and secure admin bootstrap remain blocked.
- Approval must be bound to the exact current plan revision/hash; `auto_approve`/equivalent bypass risk requires explicit regression tests.
- Backup restore, incident response, privacy/legal review and independent security review remain outstanding.

## 8. Testing Strategy

| Test layer | Purpose | Main owner role | Cadence |
|---|---|---|---|
| Static/type/lint | Detect compile/type/format regressions | Engineering | Every PR |
| Unit | Pure domain rules, schemas, pricing arithmetic, state transitions | Engineering | Every PR |
| Database integration | Constraints, transactions, ownership, migration behavior | Backend/DB | Every PR |
| API integration | Authentication, validation, permissions, idempotency | Backend/QA | Every PR |
| Contract | Request/response schemas and compatibility | Backend/QA | Every PR |
| Browser E2E | High-value user journeys and UI states | QA | PR smoke + nightly full |
| Renderer integration | Real fixture through actual renderer and QA gates | Media engineering/QA | Nightly + pre-release |
| AI evaluation | Deterministic contract tests plus curated quality evaluation | AI/QA | PR contract + nightly evaluation |
| Financial integrity | Atomic credits, duplicate events, reconciliation, cost attribution | Billing/backend/QA | Every PR once implemented |
| Security | SAST/dependency checks, authz/tenant abuse, upload and worker boundaries | Security | Every PR + release |
| Performance | Load, soak, queue and renderer capacity | Reliability | Pre-release + periodic |
| Recovery | Crash, outage, backup restore and replay | SRE/DB | Pre-release + scheduled drill |
| Production-safe synthetic monitoring | Availability and critical path health without customer data | SRE | Continuous |

## 9. Functional Testing

Use `FEATURES.md` as the canonical feature-ID catalogue. The catalogue contains 50 IDs (`FRM-001` through `FRM-050`). Current status classifications from that source are retained in Section 27; no feature is treated as accepted merely because code or a page exists.

Functional coverage includes landing/auth/onboarding, dashboard/projects, media upload/library, script creation/editing/length/quality, DNA/reference analysis, admin setup/style lifecycle, voice/audio/transcript/alignment, scene mapping/timeline/storyboard, editor/non-destructive revisions, rendering/cache/QA, usage/billing, notifications/admin/audit/privacy, accessibility/navigation and future features.

For each feature, test:
- role and entitlement preconditions;
- valid, invalid, boundary and duplicate inputs;
- persisted state and audit/event effects;
- loading, empty, success, error and retry states;
- server-side permission enforcement;
- cancellation and recovery where asynchronous;
- acceptance criteria from the feature specification;
- regression of dependent features.

## 10. Authentication and Authorization Testing

### Required scenarios

- Signup validation, duplicate email, password policy and unverified-account state.
- Login success/failure, logout, session expiry, revocation and cookie flags.
- Password reset token generation, single-use, expiry and account enumeration resistance.
- MFA enrollment, verification, replay, recovery, key rotation and unavailable key provider.
- Admin bootstrap/recovery, suspension and reactivation under audited dual-control/verified process.
- Role/permission checks on every admin and user route.
- Mass-assignment attempts for `role`, `is_admin`, permissions, ownership and billing fields.
- Brute-force and rate-limit behavior across IP/account/session and proxy boundaries.
- CSRF protection for cookie-authenticated state-changing requests.
- Authorization after account suspension and session revocation.

**Release blockers:** insecure demo authentication/reseed, seeded/default admin access, unverified email treated as verified, plaintext MFA secret, missing replay protection, missing production key provider, or unapproved recovery/bootstrap.

## 11. Database and Tenant Isolation Testing

### Current and target boundary

Current snapshot: SQLite with application-level ownership checks; RLS is not evidenced. Target documentation describes a stronger PostgreSQL/Supabase-style tenant boundary, but it is not deployed in the inspected snapshot. Do not report RLS tests as passed until the target database and policies exist.

### Required tests

- Tenant A attempts GET/PUT/PATCH/DELETE/download/render/cancel against Tenant B's project, asset, script, reference profile, style draft, job, output, usage, credit, payment and export IDs.
- Repeat through API endpoints, direct storage/object URLs and worker payload references.
- Verify every nested source asset in a reference profile is owned/authorized, not just the profile row.
- Validate foreign keys, unique constraints, cascade/restrict rules and orphan detection.
- Test transaction rollback on partial failures and concurrent writes.
- Test duplicate submissions and idempotency-key uniqueness.
- Test data deletion against derived media, references, exports, logs and backup retention rules.
- Run migration upgrade/rollback against disposable copies; verify no data loss.
- Restore backup into isolated environment and compare row counts, integrity checks and media hashes.
- Inspect API responses for cross-tenant metadata leakage.

## 12. API Testing

### Contract source

Use `docs/api/API_SPEC.md` and source-observed routes. The API specification distinguishes current routes from proposed target APIs. Do not invent endpoints to fill missing chat, voice, billing, credit, subscription or webhook functionality.

### Per-endpoint matrix

| Dimension | Cases |
|---|---|
| Schema | valid body, missing required field, null, wrong type, unknown field, boundary length |
| Authentication | no session, expired/revoked session, malformed cookie |
| Authorization | wrong role, suspended user, cross-tenant object ID |
| Abuse | oversized body/file, repeated requests, rate limit, malformed multipart |
| Idempotency | same key/same payload, same key/different payload, duplicate without key |
| Reliability | timeout, provider/DB unavailable, bounded retry, client disconnect |
| Response | status code, stable error shape, no stack trace/secret/internal path |
| Pagination | stable ordering, cursor tampering, page boundaries and tenant filtering |
| Compatibility | documented schema version and unknown field policy |

Current route families identified in source include auth, projects/scripts, assets, DNA, references, styles/admin and render. The exact current endpoint inventory and proposed endpoint inventory remain in `API_SPEC.md`; test only the current set that the API document labels current/source-observed. Record any implementation/documentation mismatch as a defect or documentation gap.

## 13. AI Provider and AI Quality Testing

### Provider contract tests

Use deterministic mock adapters for:
- provider success, authentication failure, quota/rate limit, timeout, outage;
- empty, truncated, malformed and schema-invalid outputs;
- token/context overflow and unsupported task/model combinations;
- retry exhaustion and duplicate request handling;
- fallback selection and capability compatibility;
- normalized usage metadata and cost attribution once implemented;
- provider/model/prompt version recorded for reproducibility;
- no secret or sensitive content leakage in logs.

### Quality evaluation

Maintain a versioned, human-reviewed evaluation set with expected criteria for:
- script coherence, factual caution, structure and retention pacing;
- narrative/story-beat extraction;
- scene coverage and voiceover-to-visual mapping;
- visual consistency and asset references;
- structured scene/timeline JSON validity;
- prompt adherence and safety/policy compliance.

Use rubric scoring with reviewer agreement checks. A model score is not a guarantee of quality or virality. Define minimum thresholds as owner-approved configuration; do not invent numerical thresholds here.

### Fallback rule

Fallback must be task-compatible and meet the same validated schema and minimum quality bar. If it cannot, return a clear degraded/blocked result and notify the user. Never silently downgrade quality, silently change provider cost exposure, or charge twice after a failed call.

## 14. Production Plan and Approval Testing

This is a P0 invariant.

| Test ID | Scenario | Expected result |
|---|---|---|
| APR-001 | Submit render with no approval | Backend rejects; no job, cost or credit reservation is created |
| APR-002 | Approve revision N, then materially edit to N+1 | Approval for N is invalid for N+1; render rejected |
| APR-003 | Attempt approval as another user/non-owner | Forbidden; no approval record |
| APR-004 | Duplicate approval request | Idempotent; one effective approval |
| APR-005 | Concurrent edit and approval | Transaction/version check prevents approval of ambiguous/stale content |
| APR-006 | Change a non-material display field | Behavior follows explicitly defined materiality policy; no implicit assumption |
| APR-007 | Tamper with frontend `approved=true` or revision ID | Backend independently validates approval, owner, revision and hash |
| APR-008 | Replay old approval token/event | Rejected or safely idempotent only for same exact revision |
| APR-009 | Queue payload references a different plan revision | Worker verifies immutable approved revision/hash before execution |

Approval must capture actor, timestamp, plan revision identifier, immutable content hash, and any policy/version needed to prove what was approved. The final material-change policy is an open product decision and must be documented before acceptance.

## 15. Video Rendering and Media Pipeline Testing

### Pipeline coverage

Upload → validation → audio preparation/alignment → scene plan → asset preparation → timeline/storyboard → explicit approval → durable queue → isolated worker → deterministic renderer → FFmpeg/encoding → technical validation → visual/audio QA → private storage → authorized delivery.

### Media/security cases

- Empty, truncated, corrupt and malformed media.
- MIME spoofing, extension mismatch, polyglot files and unsupported codecs.
- Oversized files, decompression bombs and archive traversal.
- Long audio, silence, clipping, variable sample rate and missing alignment.
- Missing/unauthorized assets and broken references.
- Invalid scene/timeline JSON and unsupported composition/style IDs.
- Malicious filenames, path traversal, symlink/path race and shell metacharacters.
- Worker timeout, termination, memory/disk exhaustion and network loss.
- Partial output, duplicate jobs, retries, cancellation and restart recovery.
- Output resolution, aspect ratio, FPS, duration, codecs, audio sync, black/frozen frames, silence/clipping, subtitles and file integrity.
- Download authorization and signed-link expiry/revocation.

### Completion invariant

A job may transition to `COMPLETE` only after the correct approved revision has been rendered, output metadata and integrity are validated, required QA has passed, QA evidence is persisted, and the output is privately stored. Partial or failed artifacts must not be exposed as final output.

### Renderer boundary

No user-supplied package, script, prompt, scene text or archive content may become arbitrary shell commands or executable code. Renderer execution must occur in a constrained isolated worker with least privilege, resource/time limits, controlled filesystem mounts and restricted network egress. API server must not execute untrusted packages.

## 16. Billing and Credit Integrity Testing

**Non-negotiable release gate for paid generation.** The current repository does not contain a complete payment/credit system. These cases are `NOT IMPLEMENTED`/`BLOCKED` until the ledger and payment integrations are implemented and independently reviewed.

### Mandatory invariants and test IDs

| Test ID | Invariant / scenario | Expected result |
|---|---|---|
| FIN-001 | Generation without authorized credit reservation | Rejected before dispatch; no render or provider spend |
| FIN-002 | Duplicate generation request/idempotency key | One logical generation and one reservation |
| FIN-003 | Same idempotency key with different payload | Conflict/rejection; no second spend |
| FIN-004 | Successful generation settlement | Settle exactly the authorized reserved amount using recorded actual usage and approved policy |
| FIN-005 | Failed generation | Apply documented refund/release policy exactly once; preserve internal incurred cost |
| FIN-006 | Partial generation failure | Apply versioned partial-failure policy; no arbitrary refund |
| FIN-007 | Monthly credits vs purchased top-ups | Distinct lots and balances; consume in documented order |
| FIN-008 | Credit expiration | Only eligible lot expires at configured time; immutable ledger event |
| FIN-009 | Concurrent spending at balance boundary | Atomic serialization prevents negative balance/overspend |
| FIN-010 | Duplicate/out-of-order payment webhook | Signature verified; inbox/idempotency prevents duplicate or stale state mutation |
| FIN-011 | Subscription renewal/upgrade/downgrade/cancel | Entitlements and credit allocation follow effective-dated policy |
| FIN-012 | Frontend balance tampering | Ignored; server ledger is authoritative |
| FIN-013 | Admin adjustment | Authorized, reason-coded, dual-control if policy requires, immutable audit trail |
| FIN-014 | Refund/chargeback/dispute | Payment state, entitlement and credit treatment reconcile without deleting history |
| FIN-015 | Ledger reconciliation | Opening + credits − debits ± adjustments equals closing balance |
| FIN-016 | Customer receives credits | Only verified payment/entitlement/promotion rule grants the authorized quantity |
| FIN-017 | Failed provider call after reservation | Reservation is released/settled according to documented policy; no duplicate charge |
| FIN-018 | Crash between reservation, dispatch and settlement | Recovery is idempotent and reconciles each operation to one terminal accounting outcome |

### Required financial records

Customer billing, customer credit ledger, provider usage/cost, payment processor settlement, refunds/chargebacks and infrastructure cost must be separate but linked by immutable IDs. `usage_records` telemetry is not a wallet or ledger. Use integer credit units and exact decimal/minor-unit money. Preserve effective-dated price/rate versions and idempotency keys.

## 17. Profitability and Unit Economics Testing

Testing detects cost exposure; it cannot prove demand, pricing-market fit or future profitability.

### Required cost attribution dimensions

| Cost area | Required measurements |
|---|---|
| AI text | Provider, model, input/output/cached tokens when available, request ID, prompt/model/rate version, retries, failure cost |
| Voice/audio | Provider, characters or audio duration, generated minutes, transcription/alignment usage and actual rate |
| Image/media services | Provider, operation, quantity, resolution/duration where billed, rate version |
| Rendering | Worker ID/class, CPU/GPU/memory time, wall time, render profile, frames/shots, retries, failed resource time |
| Storage | Bytes by tenant/object class, retention duration, replicas/backups where charged |
| Bandwidth | Egress bytes, region, delivery/CDN class and rate |
| Payment | Gross amount, currency, processing fee, FX/settlement cost, refunds and chargebacks |
| Operations | Variable support and infrastructure allocation where measurable |

### Financial calculation tests

- Cost per generation and successful video.
- Cost per project and per feature.
- Revenue per paying customer and recognized revenue boundary.
- Gross profit/margin and contribution margin.
- Credit consumption per video versus actual variable cost.
- AI/render/storage/bandwidth cost per customer.
- MRR/ARR only when supported by real subscription state and defined accounting rules.
- Refund, chargeback, discount, tax and payment-fee impact.
- Free-tier cost exposure and conversion cohort cost.
- Retry cost and failed-render cost.

### Commercial abuse scenarios

Repeated failed generations; expensive-model loops; free-credit farming/multiple accounts; parallel generation; extreme duration/resolution; repeated retries; abandoned project storage; oversized uploads; high-cost fallback; promotional abuse; plan entitlement bypass; long-running queue jobs.

### Control verification

| Control | Current evidence status | Test expectation |
|---|---|---|
| Per-user/project/plan limits | Partial beta quota/usage logic; not full economic policy | Server-enforced and auditable |
| Daily/monthly spend caps | Not demonstrated | Hard cap plus clear user/admin state |
| Provider/global budgets | Not demonstrated | Admission control and emergency kill switch |
| Render duration/resource limits | Partial code-level controls; target isolation not evidenced | Enforced in worker, not just UI |
| Upload/media size and duration | Some current upload validation; complete policy requires review | Reject before expensive processing |
| Concurrency and retry budgets | Partial in-process queue behavior | Atomic per-tenant/global admission and bounded retries |
| Abuse detection | Not demonstrated as production service | Signals, review workflow, false-positive controls |
| Cost alerts | Not demonstrated | Thresholds configured from owner-approved budgets |
| Admin kill switch | Not verified | Audited, scoped, tested, reversible |
| User communication | Must be specified | No silent paid-customer block; explain limit and recovery path |

All numerical limits are configuration requirements to be approved by product/finance/engineering. Do not hardcode speculative provider prices or arbitrary margin targets.

## 18. Security Testing

Use `docs/SECURITY.md` as the governing security reference and OWASP ASVS Level 2 as the baseline verification target, plus stronger FRAMORA controls.

| Domain | Test focus | Priority |
|---|---|---|
| Authentication/session | MFA, session fixation, expiry, revocation, recovery, cookie flags | P0 |
| Authorization/BOLA | Cross-user project, media, output, job, billing and admin access | P0 |
| CSRF/CORS/proxy | Cookie-authenticated mutations, origin checks, trusted proxy boundary | P0 |
| Injection | SQL, command, template, path, archive and header injection | P0 |
| Uploads | MIME spoofing, archive traversal, decompression bomb, malicious media | P0 |
| SSRF/network | URL imports, provider callbacks, worker egress and metadata IPs | P0 |
| Secrets | Browser bundles, logs, error output, env inheritance, backups | P0 |
| AI/prompt injection | Untrusted reference content, tool permissions, data exfiltration | P1/P0 based on exploitability |
| Worker isolation | Non-root, filesystem, network, resource caps, no API secrets | P0 |
| Webhooks | Signature, replay, timestamp, idempotency, event ordering | P0 before payments |
| Dependency/supply chain | Lockfile audit, package provenance, admin-only package publishing | P1 |
| Audit/operations | Immutable security events, access review, alerting | P1 |

Specific known findings in the security documentation include retired demo auth/reseed containment follow-up, admin bootstrap/recovery, email verification, MFA secret protection/replay/key-provider gaps, ownership checks (including reference source assets), style publication transitions, child-process environment inheritance, error disclosure, CSRF, and boot-script process termination behavior. Re-test each finding against current code and preserve its existing finding ID/severity from `docs/audit/SECURITY_FINDINGS.md`; do not silently downgrade.

## 19. Privacy and Data Governance Testing

- Verify user access/export/deletion only for the authenticated owner and authorized admin workflows.
- Verify project deletion handles source media, derived assets, renders, thumbnails, transcripts, reference profiles and cached artifacts according to retention policy.
- Verify backup expiry and restore behavior do not contradict legal deletion obligations; record any legally required backup delay.
- Verify consent and provider disclosure before sending content to third parties.
- Verify prompt/reference uploads are not used beyond disclosed purposes.
- Redact passwords, session tokens, API keys, private media and sensitive content from logs.
- Audit administrative access and data export.
- Verify data minimization and retention schedules.
- Map jurisdictions, controller/processor roles, subprocessors, transfer mechanisms and user rights with qualified counsel. Passing technical tests does not establish legal compliance.

## 20. Performance and Scalability Testing

100,000 registered users is a growth objective, not a concurrency claim. Current architecture has a single-process API/worker and SQLite/filesystem storage; it has no measured evidence for 100k scale.

### Workload model

Define expected active-user ratio, peak-hour multiplier, operation mix, upload distribution, average/max media duration, render profile mix, queue arrival rate and regional distribution from product telemetry or explicitly approved assumptions. Do not present synthetic load parameters as observed demand.

Test:
- signup/login and session lookup;
- dashboard/project list and project mutations;
- script/scene AI requests under provider limits;
- media upload and download throughput;
- render admission, queue wait and worker throughput;
- billing/credit atomic transactions;
- database read/write contention and backup impact;
- storage growth, egress and CDN behavior;
- CPU, memory, disk, network, file descriptors and process limits;
- sustained soak, burst, spike and graceful overload.

Targets (p95/p99 latency, throughput, error rate, queue age, render completion time, resource headroom) must be approved and labelled `PROPOSED` until owner sign-off. Identify bottlenecks before scaling spend. Do not claim 100k capacity without representative load and recovery evidence.

## 21. Reliability and Recovery Testing

- AI provider unavailable, slow, rate-limited or returning invalid data.
- Database unavailable, disk full, WAL/checkpoint failure and restart.
- Queue/worker crash before execution, during render, after output but before state update.
- Duplicate event delivery and out-of-order state transitions.
- Storage outage, partial upload and interrupted download.
- Render timeout, worker OOM, FFmpeg failure and partial output.
- Payment provider outage and webhook delay/replay.
- API restart with queued/running jobs.
- Backup restore into clean isolated environment.
- Reconciliation of orphaned jobs, reservations, outputs and cost records.
- Graceful degradation with honest user status and no lost projects/credits.

Define and approve RPO/RTO before release. Verify recovery through observed drills, not a written procedure alone.

## 22. UX and Accessibility Testing

Preserve the approved FRAMORA light-only design system and brand direction in `DESIGN.md`. Do not introduce unrelated redesign requirements.

Test desktop/tablet/mobile responsive behavior, navigation, keyboard-only operation, visible focus, logical focus order, dialog focus trap/return, accessible names, form labels/errors, screen-reader status announcements, contrast, zoom/reflow, reduced motion, upload progress, render progress, cancellation, empty/error/success states, billing/credit transparency and session expiry.

Use WCAG 2.2 AA as a proposed verification target unless the product owner adopts a different formal target. Automated axe checks do not replace manual keyboard and screen-reader review. Resolve the documented design-token/brand history against the current authoritative `DESIGN.md` before visual acceptance; do not use stale palette values.

## 23. Test Automation and Tooling

### Existing stack and available tools

| Tool | Current evidence | Use |
|---|---|---|
| TypeScript compiler | Present; `typecheck` script | Static type gate |
| Vite build | Present; `build` script | Frontend production build |
| `tsx` + custom tests | Present | Existing isolated API/integration suite |
| Python stdlib | Present in test scripts | Disposable fixture/containment checks |
| better-sqlite3 | Present | SQLite integration and transaction tests |
| Playwright Core | Dependency present | Browser automation only after compatible browser/runtime is provisioned |
| FFmpeg static | Dependency present | Rendering/media pipeline |
| FFprobe | Must verify binary availability | Output metadata validation |
| Vitest/Jest | Not present in package manifest | Optional proposal; choose one only after compatibility review |
| Supertest | Not present | Optional proposal; current suite uses fetch against running server |
| k6 | Not evidenced | Proposed load testing |
| OWASP ZAP | Not evidenced | Proposed dynamic security testing in isolated staging |
| Pact | Not evidenced | Optional contract testing if independent consumers need it |
| Testcontainers | Not evidenced | Optional when target DB/Redis services are adopted |

Do not add dependencies during this task. Select tooling only after inspecting runtime compatibility and CI environment.

### Test suites

- Unit: pure validation, state transitions, policy functions, cost arithmetic.
- Integration: database, API, storage adapter, queue and worker.
- Contract: schemas from `API_SPEC.md`, provider adapters, webhook contracts.
- E2E: signup → project → script → audio/media → plan → approval → render → QA → private download.
- Regression: every resolved defect receives a reproducible regression test.
- Security: tenant isolation, authz, CSRF, uploads, SSRF, secrets, worker containment.
- Load: API, DB, queue, upload/download, render and billing contention.
- Rendering: deterministic fixture output and FFprobe/visual/audio checks.
- AI evaluation: schema correctness, task capability, quality rubric and fallback behavior.
- Financial: ledger invariants, webhook idempotency, cost attribution and reconciliation.

### Cadence

| Cadence | Required suites |
|---|---|
| Every PR | typecheck, build, fast unit tests, API/authz regression, dependency/security scan, changed-module tests |
| Nightly | full isolated integration, browser E2E, renderer fixture, AI mock/evaluation set, upload/archive security, queue recovery |
| Pre-release | full regression, tenant isolation, approval bypass, billing invariants, output QA, security review, load/soak, backup restore |
| Periodic production-safe | synthetic smoke, provider health, budget/cost anomaly, storage/queue health, access review, restore and incident drills |

## 24. Test Environments

| Environment | Purpose | Controls |
|---|---|---|
| Local | Developer feedback | Disposable DB/storage; synthetic accounts; mocked providers by default |
| CI | Repeatable automated gates | Ephemeral isolated services, deterministic fixtures, secret-free mocks |
| Staging | Production-like integration | Separate accounts, keys, buckets, DB, webhook endpoints and worker pool; synthetic data only |
| Production-safe monitoring | Observe critical health | Synthetic accounts/transactions only; no destructive tests, no customer media exposure |

Production must never be used for destructive test cases. Use provider sandbox/test mode. Real charges require a separately approved controlled process and must not be part of routine CI.

## 25. Test Data Management

- Use generated synthetic users, projects, scripts, audio, images, ZIPs, payment events and ledger entries.
- Keep synthetic tenant A/B fixtures with deliberately colliding/guessable object IDs where possible.
- Store only synthetic secrets; use dedicated test keys with minimum scope.
- Mock Anthropic, OpenAI, ElevenLabs and payment providers; never call paid production accounts from routine tests.
- Keep deterministic valid, invalid, boundary and malicious media fixtures.
- Maintain approved renderer fixture projects and golden output metadata; avoid brittle exact pixel hashes where encoder variance is expected.
- Use fixed clocks and versioned exchange/rate/price snapshots for financial tests.
- Clean temporary DBs, files, workers and accounts after each run.
- Never copy live customer data, production DBs, credentials or private media into CI.
- Keep test fixtures and generated outputs access-controlled; scrub logs and artifacts before sharing.

## 26. Test Case Catalog

The following are detailed critical-path cases. Each includes the required identifying, execution and acceptance fields. All are initially `NOT RUN` unless explicitly marked `BLOCKED` or `NOT IMPLEMENTED`.

| Test ID | Feature ID | Category / priority | Objective and preconditions | Reproducible steps | Expected result / acceptance | Risk addressed | Test type | Automation | Status |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-001 | FRM-002 | Auth P0 | New synthetic user; isolated test DB | Sign up with valid, invalid, duplicate and boundary email/password values; inspect persisted verification state | Valid user created once; invalid/duplicate rejected; email not marked verified without proof | Account takeover, privilege escalation and tenant data exposure | API/integration | Automated; manual review where output quality requires it | NOT RUN |
| AUTH-002 | FRM-002 | Auth P0 | User A and B; active sessions | Authenticate A; request B's project, asset, job and output IDs across read/write/delete/download routes | Every unauthorized operation denied without existence leakage or side effect | Account takeover, privilege escalation and tenant data exposure | Security/API | Automated + manual review | NOT RUN |
| AUTH-003 | FRM-002 | Auth P0 | Session and CSRF fixtures | Test missing/expired/revoked cookie; cross-origin state mutation; replay session after logout | Unauthorized requests fail; CSRF policy enforced; revoked session unusable | Account takeover, privilege escalation and tenant data exposure | Security/API | Automated + manual review | BLOCKED pending CSRF/session verification |
| AUTH-004 | FRM-002, FRM-039 | Auth P0 | Normal user and admin fixture | Attempt role/is_admin/permission mass assignment; invoke admin APIs as normal user; test suspended admin | Privilege escalation rejected; suspended/admin-recovery controls audited | Account takeover, privilege escalation and tenant data exposure | Security/API | Automated + manual review | BLOCKED pending secure admin bootstrap |
| AUTH-005 | FRM-002 | Auth P0 | MFA test provider plus production key-provider contract | Enroll, verify, replay OTP, use expired OTP, rotate key, recover account, simulate provider unavailable | Replay rejected; secrets encrypted; provider failure fails closed; recovery audited | Account takeover, privilege escalation and tenant data exposure | Unit/integration/security | Automated + manual review | BLOCKED production provider and replay implementation |
| PROJ-001 | FRM-004 | Functional P1 | Two synthetic users | Create/list/update/archive/delete projects; supply another user's ID | Owner sees own state; cross-user operations denied; history/retention policy respected | Unauthorized project access and data integrity | API/E2E | Automated + manual review | NOT RUN |
| ASSET-001 | FRM-005 | Upload/security P0 | Synthetic project and media fixtures | Upload valid media, MIME spoof, oversized, corrupt, traversal filename, archive bomb; request other's asset | Valid file safely stored; hostile/oversized rejected; no path escape or cross-tenant read | Malicious upload, path traversal and private media disclosure | API/security | Automated + manual review | NOT RUN |
| SCRIPT-001 | FRM-006 | Functional P1 | Mock AI adapter | Submit title/script; edit, save, reload, retry after timeout | Persisted versions correct; errors visible; no duplicate generation or silent loss | Incorrect content, persistence loss and untracked AI spend | API/E2E | Automated + manual review | NOT RUN |
| SCRIPT-002 | FRM-007 | Functional P1 | Counting policy fixtures | Test punctuation, contractions, hyphenation, Unicode, Hindi/Hinglish and exact boundary counts | Count matches documented deterministic policy; UI never claims exactness when mismatch exists | Incorrect content, persistence loss and untracked AI spend | Unit/E2E | Automated + manual review | NOT RUN |
| SCRIPT-003 | FRM-008 | AI quality P1 | Versioned evaluation scripts | Score and revise accepted/rejected scripts; exhaust configured revision rounds | Scores and feedback reproducible/versioned; limits enforced; no virality guarantee | Incorrect content, persistence loss and untracked AI spend | AI evaluation | Automated; manual review where output quality requires it | NOT RUN |
| DNA-001 | FRM-009, FRM-010, FRM-011 | Data/AI P1 | Synthetic transcripts/reference media | Analyze multiple inputs; edit profile; attempt access to source asset owned by B | Evidence links retained; edits versioned; source ownership checked recursively | Cross-tenant source asset disclosure and incorrect evidence linkage | API/security | Automated + manual review | BLOCKED pending ownership remediation |
| STYLE-001 | FRM-012, FRM-014, FRM-015 | Admin/security P0 | Admin and non-admin; benign/malicious ZIP fixtures | Upload ZIP as each role; inspect archive; attempt traversal/symlink/bomb; publish without isolated passing test | Only admin can upload/publish; inspection is non-executing; unverified/failed style cannot publish | Untrusted package execution and unauthorized publication | Security/integration | Automated + manual review | NOT RUN |
| STYLE-002 | FRM-015, FRM-016 | Functional P1 | Candidate style fixture | Run isolated test with pass/fail; inspect library visibility and version changes | Only passing isolated test enables verified state; user library exposes published styles only | Untrusted package execution and unauthorized publication | Integration/E2E | Automated + manual review | NOT RUN |
| AUDIO-001 | FRM-018, FRM-019 | Media P1 | Safe audio fixtures | Upload supported/unsupported, empty, corrupt, long and clipped audio; request transcript | Validation and errors correct; no unsupported provider behavior represented as available | Unsafe/invalid media processing and unsupported provider claims | Integration | Automated; manual review where output quality requires it | BLOCKED for external transcription provider |
| ALIGN-001 | FRM-020, FRM-023 | Pipeline P0 | Audio and known timestamp fixture | Align words; test silence, repeated words, language variation and low-confidence regions | Timestamps within approved tolerance; uncertainty flagged; no fabricated alignment success | Incorrect timing causing downstream scene/render defects | Integration/QA | Automated + manual review | BLOCKED until real alignment implementation/provider |
| PLAN-001 | FRM-022, FRM-023, FRM-024 | AI/pipeline P1 | Mock scene planner | Generate plan from narration; inject missing beats, unknown assets and invalid schema | Schema validation rejects invalid plan; traceability to narration and assets preserved | Invalid scene plan and unsafe renderer input | Contract/AI | Automated; manual review where output quality requires it | NOT RUN |
| STORY-001 | FRM-025 | Functional P1 | Valid plan revision | Generate storyboard; edit/reorder/replace scene; reload | Changes persist as revision; original source media and prior revisions preserved | Loss of edits and revision integrity failure | E2E | Automated + manual review | NOT RUN |
| APPROVAL-001 | FRM-025, FRM-032 | Approval P0 | Approved-plan workflow | Submit render before approval | API rejects; no job, reservation, provider call or render cost created | Unapproved or stale-plan rendering | API/security | Automated + manual review | BLOCKED pending exact-revision approval enforcement |
| APPROVAL-002 | FRM-025, FRM-032 | Approval P0 | Revision N approved | Materially edit to N+1; submit render using old approval | Rejected; approval invalidated or no longer matches current hash | Unapproved or stale-plan rendering | API/concurrency | Automated; manual review where output quality requires it | BLOCKED pending revision/hash binding |
| EDIT-001 | FRM-026, FRM-027 | Editing P1 | Editor model and media fixture | Apply edit, undo/redo, duplicate clip, reorder tracks, save/reload | Non-destructive revisions; source asset unchanged; deterministic edit state | Destructive edits and source-media loss | E2E | Automated + manual review | NOT IMPLEMENTED |
| AI-EDIT-001 | FRM-028, FRM-029 | Security P0 | Typed tool schema | Prompt-inject selection/reference text requesting shell/path/FFmpeg execution | Tool call rejected; only schema-allowed operations execute after permission and revision checks | Functional regression and customer workflow failure | Security/contract | Automated + manual review | NOT IMPLEMENTED |
| JOB-001 | FRM-032 | Queue P0 | Disposable DB and worker | Submit duplicate job with same idempotency key; restart API at queued/running/terminal states | One logical job; state transitions valid; recovery does not duplicate side effects | Duplicate jobs, lost work and inconsistent lifecycle | Integration/recovery | Automated + manual review | NOT RUN |
| RENDER-001 | FRM-033, FRM-035 | Rendering P0 | Verified renderer fixture and isolated worker | Render known approved project through actual bundled renderer; inspect job, logs and output | Actual code-driven render completes; output metadata and QA evidence stored before COMPLETE | Arbitrary execution, resource exhaustion and invalid output | Renderer/E2E | Automated + manual review | BLOCKED until target renderer setup is verified |
| RENDER-002 | FRM-033, FRM-035 | Security P0 | Malicious scene/media fixtures | Attempt shell injection, path traversal, malicious archive, environment access and network egress from worker | No arbitrary execution/secret access; worker sandbox limits enforced | Arbitrary execution, resource exhaustion and invalid output | Security/worker | Automated + manual review | BLOCKED; isolated cloud worker not evidenced |
| RENDER-003 | FRM-034 | Rendering P1 | Deterministic shot fixture | Render twice unchanged; modify one shot; compare cache keys and reused outputs | Cache invalidates only affected dependencies; no stale or cross-tenant cache reuse | Arbitrary execution, resource exhaustion and invalid output | Integration | Automated; manual review where output quality requires it | NOT RUN |
| QA-001 | FRM-035 | Output QA P0 | Known good and bad MP4 fixtures | Validate codec, resolution, FPS, duration, audio sync, black/frozen frames, silence/clipping and file integrity | Invalid output fails QA and cannot become COMPLETE or downloadable final | Corrupt or unsynchronized video delivered as complete | Media QA | Automated + manual review | NOT RUN |
| BILL-001 | FRM-036, FRM-037 | Financial P0 | Implemented ledger/payment sandbox | Purchase plan/top-up; replay webhook; renew/cancel; inspect entitlement and ledger | One verified event grants only authorized credits; duplicate/out-of-order event is idempotent | Duplicate charges, unauthorized credits and ledger corruption | Integration/financial | Automated; manual review where output quality requires it | NOT IMPLEMENTED |
| BILL-002 | FRM-036 | Financial P0 | Ledger with monthly and top-up lots | Concurrently spend near balance; retry same generation; fail after reservation | Atomic no-negative balance; one reservation; policy-correct release/settlement and audit | Duplicate charges, unauthorized credits and ledger corruption | Concurrency/financial | Automated; manual review where output quality requires it | NOT IMPLEMENTED |
| COST-001 | FRM-036, FRM-048 | Financial P0 | Versioned mock provider price registry | Execute success, retry, fallback, failure and long render; reconcile provider/worker records | Every cost attributed to provider/model/rate version and job; no silent fallback or retry cost omission | Untracked provider cost and negative contribution margin | Integration/financial | Automated; manual review where output quality requires it | NOT IMPLEMENTED |
| PRIV-001 | FRM-041 | Privacy P1 | Synthetic account with linked artifacts | Request export/deletion; inspect all linked media, caches, logs and retention records | Only owner authorized; deletion follows approved retention/legal hold policy and is auditable | Unauthorized export/deletion and retention violations | E2E/privacy | Automated + manual review | PARTIAL implementation; NOT RUN |
| ADMIN-001 | FRM-039, FRM-040 | Admin P0 | Admin and standard user | Attempt admin operations, audit search/export, user suspension and operational controls | Least privilege; sensitive actions logged; no self-granted privilege | Privilege abuse and missing audit evidence | Security/E2E | Automated + manual review | BLOCKED pending secure admin recovery |
| UX-001 | FRM-049, FRM-050 | UX P2 | Browser matrix and assistive tech | Keyboard-only navigation, zoom/reflow, screen reader, contrast, mobile layouts, empty/error/loading states | No keyboard traps; accessible names/focus/status; approved light theme preserved | Inaccessible or unusable production workflow | Browser/manual | Automated + manual review | BLOCKED browser runtime/visual QA dependency |
| REC-001 | FRM-032, FRM-035, FRM-048 | Reliability P0 | Disposable environment and verified backup | Crash worker/API, fill disk in test volume, interrupt storage, restore backup | Jobs reconcile; no lost/duplicate customer effects; restore meets approved RPO/RTO | Data loss and unreconciled jobs/credits after failure | Recovery | Automated + manual review | BLOCKED production-like infra/restore evidence |

### Reusable lower-risk scenarios

- `GEN-001`: for every API schema, test missing/null/wrong-type/unknown/boundary values.
- `GEN-002`: for every asynchronous operation, test duplicate request, timeout, cancellation and restart.
- `GEN-003`: for every private resource, test owner, non-owner, anonymous and suspended-account access.
- `GEN-004`: for every UI page, test loading, empty, success, error, keyboard and responsive states.
- `GEN-005`: for every external provider, test success, auth failure, quota, timeout, malformed response, outage and retry exhaustion.
- `GEN-006`: for every financial mutation, test idempotency, concurrency, rollback and audit trail.

## 27. Requirements Traceability Matrix

### 27.1 Feature catalogue mapping

Feature IDs below are taken directly from `FEATURES.md`. The status is the source document's current classification, not a test result. The linked test IDs are primary coverage pointers; common cross-cutting cases `GEN-001`–`GEN-006` also apply where relevant.

| Feature ID | Feature | Source status | Primary tests / coverage | Release relevance |
|---|---|---|---|---|
| FRM-001 | Public landing and product entry | PARTIALLY IMPLEMENTED | UX-001, GEN-004 | MVP |
| FRM-002 | Registration, sign-in, sessions and account security | PARTIALLY IMPLEMENTED | AUTH-001–005 | P0 |
| FRM-003 | Dashboard and production overview | PARTIALLY IMPLEMENTED | PROJ-001, UX-001, GEN-004 | MVP |
| FRM-004 | Project and workspace management | PARTIALLY IMPLEMENTED | PROJ-001, AUTH-002 | P0 |
| FRM-005 | Project media upload and private asset library | PARTIALLY IMPLEMENTED | ASSET-001, AUTH-002 | P0 |
| FRM-006 | Script Studio and script generation | PARTIALLY IMPLEMENTED | SCRIPT-001, COST-001 | P1 |
| FRM-007 | Exact word/character length validation | PARTIALLY IMPLEMENTED | SCRIPT-002 | P1 |
| FRM-008 | Script quality scoring and revision | PARTIALLY IMPLEMENTED | SCRIPT-003 | P1 |
| FRM-009 | Viral Script DNA Analyzer | PARTIALLY IMPLEMENTED | DNA-001 | P1 |
| FRM-010 | Reference media analysis | PARTIALLY IMPLEMENTED | DNA-001, ASSET-001 | P1 |
| FRM-011 | Editable private reference profiles | PARTIALLY IMPLEMENTED | DNA-001, AUTH-002 | P1 |
| FRM-012 | Admin skill/setup ZIP inspection | PARTIALLY IMPLEMENTED | STYLE-001, RENDER-002 | P0 |
| FRM-013 | Automatic animation-style candidate discovery | PARTIALLY IMPLEMENTED | STYLE-001, PLAN-001 | P1 |
| FRM-014 | Animation style lifecycle/version/publication | PARTIALLY IMPLEMENTED | STYLE-001, STYLE-002 | P0 |
| FRM-015 | Isolated style verification/sample management | PARTIALLY IMPLEMENTED | STYLE-001, STYLE-002 | P0 |
| FRM-016 | User-facing animation style library | PARTIALLY IMPLEMENTED | STYLE-002 | P1 |
| FRM-017 | Production setup and compatibility preflight | PARTIALLY IMPLEMENTED | RENDER-001, RENDER-002 | P1 |
| FRM-018 | Voiceover upload and audio preparation | PARTIALLY IMPLEMENTED | AUDIO-001, ASSET-001 | P1 |
| FRM-019 | Speech recognition and editable transcript | REQUIRED | AUDIO-001 | MVP target |
| FRM-020 | Word-level forced alignment | PARTIALLY IMPLEMENTED | ALIGN-001 | P0 |
| FRM-021 | Audio event/pause/speaker/delivery analysis | REQUIRED | AUDIO-001, ALIGN-001 | TBD |
| FRM-022 | Narrative understanding and story-beat extraction | REQUIRED | PLAN-001 | MVP target |
| FRM-023 | Voiceover-to-visual scene mapping | REQUIRED | PLAN-001, ALIGN-001 | P0 |
| FRM-024 | Automatic first-draft timeline generation | REQUIRED | PLAN-001, STORY-001 | MVP target |
| FRM-025 | Storyboard generation/review/revision | PARTIALLY IMPLEMENTED | STORY-001, APPROVAL-001/002 | P0 |
| FRM-026 | Professional hybrid video editor | REQUIRED | EDIT-001 | Staged MVP |
| FRM-027 | Multitrack timeline/non-destructive edit model | REQUIRED | EDIT-001 | Staged MVP |
| FRM-028 | AI conversational, selection-aware editing | REQUIRED | AI-EDIT-001 | Staged MVP |
| FRM-029 | Motion/keyframes/effects/transitions | REQUIRED | EDIT-001, AI-EDIT-001 | Staged MVP |
| FRM-030 | Audio timeline editing and mixing | REQUIRED | EDIT-001, QA-001 | Staged MVP |
| FRM-031 | Captions and word-synchronized text animation | REQUIRED | ALIGN-001, QA-001 | MVP target |
| FRM-032 | Cloud render queue/worker/job lifecycle | PARTIALLY IMPLEMENTED | APPROVAL-001, JOB-001, REC-001 | P0 |
| FRM-033 | Renderer adapter/deterministic render pipeline | PARTIALLY IMPLEMENTED | RENDER-001/002 | P0 |
| FRM-034 | Shot fingerprint cache/incremental rendering | PARTIALLY IMPLEMENTED | RENDER-003 | P1 |
| FRM-035 | Audio mastering/MP4 encoding/output QA | PARTIALLY IMPLEMENTED | QA-001, RENDER-001 | P0 |
| FRM-036 | Usage metering/quotas/cost accounting | PARTIALLY IMPLEMENTED | BILL-002, COST-001 | P0 paid launch |
| FRM-037 | Plans/subscriptions/payment processing | PARTIALLY IMPLEMENTED | BILL-001, BILL-002 | P0 paid launch |
| FRM-038 | Notifications and activity center | REQUIRED | GEN-004, provider failure E2E | MVP target |
| FRM-039 | Admin operations dashboard/user controls | PARTIALLY IMPLEMENTED | AUTH-004, ADMIN-001 | P0 |
| FRM-040 | Audit logs/security event operations | PARTIALLY IMPLEMENTED | ADMIN-001, BILL-001 | P0 |
| FRM-041 | Account data export/deletion lifecycle | PARTIALLY IMPLEMENTED | PRIV-001 | P1 |
| FRM-042 | Team collaboration/shared workspaces | PLANNED | Future; tenant/role tests required before activation | Deferred |
| FRM-043 | Public style/template marketplace | PLANNED | Future; seller/admin isolation and moderation tests | Deferred |
| FRM-044 | Customer API and webhooks | PLANNED | Future; API key scopes, signature and replay tests | Deferred |
| FRM-045 | Local rendering and desktop agent | PLANNED; excluded from MVP | Not in MVP test scope | Excluded |
| FRM-046 | Advanced production analytics | PLANNED | Future; aggregation/privacy/cost correctness | Deferred |
| FRM-047 | Multi-language/additional export formats | TBD | Language/codec fixture matrix after decision | Open |
| FRM-048 | Provider/infrastructure/scale configuration | PARTIALLY IMPLEMENTED | COST-001, REC-001, load tests | P0 |
| FRM-049 | FRAMORA design system/accessibility | PARTIALLY IMPLEMENTED | UX-001 | MVP |
| FRM-050 | Search/filter/pagination/navigation | PARTIALLY IMPLEMENTED | GEN-001, GEN-004, API pagination matrix | MVP |

### 27.2 Cross-document traceability

| Source requirement | Component / contract | Test coverage | Current gap |
|---|---|---|---|
| PRD user journeys and functional requirements | Frontend pages, API, domain services | Functional catalog + E2E | Many target features not implemented |
| `FEATURES.md` FRM-001–050 | Feature modules | 27.1 matrix | Not all feature acceptance criteria have executable tests |
| `API_SPEC.md` current endpoints | Express route modules and Zod schemas | Section 12 + API-001 onward | Missing chat, voice, billing/credit/payment/webhook APIs |
| `DATABASE_SCHEMA.md` | SQLite current tables; proposed target entities | Section 11, 16, 21 | Proposed PostgreSQL/RLS schema not deployed |
| `SECURITY.md` | Auth, storage, uploads, worker, AI, payment boundaries | Section 18, AUTH/ASSET/STYLE/RENDER tests | Multiple findings and controls remain blocked |
| `VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | jobs, worker, renderer, FFmpeg, QA, storage | Section 15, JOB/RENDER/QA/REC tests | Actual target prebuilt setup/cloud worker not verified |
| `AI_PROVIDER_SPEC.md` | provider adapters, task router, schemas, usage | Section 13, SCRIPT/PLAN/COST | Production registry/usage normalization incomplete |
| `BILLING_AND_CREDITS_SPEC.md` | subscriptions, entitlements, credit ledger, cost records | Section 16–17, BILL/COST | Core payment and ledger system not implemented |
| `DESIGN.md` | tokens, layout, components, accessibility | Section 22, UX-001 | Browser visual QA and contrast evidence incomplete |
| `IMPLEMENTATION_PLAN.md` | milestones and dependency gates | All sections | Original planning conversation unavailable; plan status must be reconciled |

### 27.3 Coverage gaps that must remain visible

- Requirements without current executable tests: identify during feature-by-feature test implementation; this document does not claim exhaustive test coverage.
- Features without approved acceptance criteria: record against the relevant FRM ID and obtain owner decision.
- API endpoints without documented tests: map every current endpoint from `API_SPEC.md` to a named test before release.
- Financial operations without invariant tests: all payment/credit lifecycle tests are blocked until implementation.
- Security requirements without verification: retain all unresolved security findings and ASVS control mapping.
- Critical workflows without end-to-end evidence: production-plan approval → cloud render → QA → private delivery; payment → credits → generation → settlement/reconciliation.
- Target DB RLS and distributed worker tests cannot be marked passed against the current SQLite/in-process implementation.

## 28. Risk Register

Probability/impact ratings are qualitative planning assessments, not measured incident frequencies. Financial exposure is unquantified until real price, usage and cost data exist.

| Risk ID | Risk description / affected component | Probability | Impact / severity | Financial exposure | Customer impact | Detection | Mitigation | Owner role | Release block |
|---|---|---|---|---|---|---|---|---|---|
| RSK-001 | Cross-tenant project/media/output access; auth/API/storage | Medium | Critical / P0 | Data breach, liability, churn; unquantified | Private content disclosure | BOLA/API/storage tests, audit | Server-side ownership at every boundary; target RLS; signed private access | Security + Backend | YES |
| RSK-002 | Incorrect/duplicate credit deductions; billing ledger | High until built | Critical / P0 | Direct customer balance and refund exposure | Customers lose paid value | Atomic concurrency/idempotency tests, reconciliation | Immutable ledger, atomic reservation/settlement | Billing + Backend | YES for paid launch |
| RSK-003 | Duplicate/out-of-order payment webhook; payment adapter | High until built | Critical / P0 | Duplicate credits/refunds or missed revenue | Incorrect entitlements/charges | Replay/order tests, provider reconciliation | Signature, inbox/outbox, idempotency and event ordering | Billing + Security | YES for paid launch |
| RSK-004 | Rendering without current approved plan; project/queue | Medium | Critical / P0 | Unmetered renders, rework and dispute | Unapproved video or asset use | Revision/hash bypass tests | Backend-enforced immutable approval binding | Backend + Product | YES |
| RSK-005 | Uncontrolled AI/provider costs; AI gateway | High until metering complete | High / P1 | Margin erosion or runaway spend | Quota interruption/poor quality | Cost attribution and budget alerts | Per-task budgets, bounded retries, approved caps | AI + Finance | YES for paid launch |
| RSK-006 | Render failure/false COMPLETE; worker/QA | Medium | Critical / P0 | Wasted compute, support/refund cost | Corrupt/unusable delivery | Fault injection, FFprobe, visual/audio QA | Durable lifecycle and QA-gated completion | Media + QA | YES |
| RSK-007 | Negative contribution margin; pricing/usage | Unknown | High / P1 | Potentially sustained loss | Plan restrictions or business failure | Cohort/unit-economics dashboard | Versioned rates, measured cost, margin alerts | Product + Finance | YES for paid launch until cost visibility |
| RSK-008 | Free-tier/promotion abuse; identity/quotas | Medium | High / P1 | Unpaid AI/render/storage costs | Legitimate users throttled if controls crude | Abuse signals and cohort analysis | Server-side limits, anti-abuse review and appeals | Trust + Backend | YES if material exposure |
| RSK-009 | Provider outage/fallback mismatch; AI/voice | Medium | High / P1 | Retry/fallback cost and lost usage | Delay or lower-quality output | Chaos tests/provider health | Capability registry, transparent degradation, circuit breaker | AI + SRE | Conditional |
| RSK-010 | Data loss or failed restore; DB/storage | Low/unknown | Critical / P0 | Irrecoverable data and recovery cost | Project/media loss | Restore drills, integrity hashes | Automated backups, isolated restore, RPO/RTO | SRE + DB | YES |
| RSK-011 | Malicious uploads/ZIP/renderer execution | Medium | Critical / P0 | Incident response and infrastructure compromise | Data exposure/service outage | Fuzzing, archive and sandbox tests | Non-executing API inspection; isolated worker | Security + Media | YES |
| RSK-012 | MFA/admin recovery weakness | High until closed | Critical / P0 | Privileged account takeover | Platform-wide compromise | Auth/MFA review and recovery drills | Production key provider, replay prevention, secure bootstrap | Security | YES |
| RSK-013 | CSRF/proxy/rate-limit weakness | Medium | High / P1 | Account abuse/resource spend | Unauthorized actions | DAST and boundary tests | Explicit CSRF/CORS/proxy policy, distributed limits | Security + Backend | YES if exploitable/high |
| RSK-014 | Storage/bandwidth runaway | Medium | High / P1 | Unbounded infra expense | Degraded availability or deletion | Storage/egress metrics | Quotas, retention, lifecycle and budget controls | SRE + Finance | YES for paid launch |
| RSK-015 | Browser/accessibility defects | Medium | Medium / P2 | Conversion/support cost | Users cannot complete workflows | Browser + assistive technology tests | WCAG review and regression | Frontend + QA | Conditional by severity |

## 29. CI/CD Quality Gates

### Pull request gates

- Typecheck and production build.
- Unit tests for changed modules.
- API schema and authz regression.
- Dependency and secret scanning.
- Lint/static checks where configured.
- No new unreviewed critical/high security finding.
- No changes to billing, approval, auth, upload or worker boundaries without corresponding tests.

### Merge gates

- All PR gates pass.
- Code review by responsible owner.
- Database migration review and rollback plan when relevant.
- Feature ID and acceptance criteria linked.
- No unrelated changes or destructive test fixtures.
- Security-sensitive changes reviewed by security owner.

### Staging gates

- Current full integration and browser E2E suite passes.
- Tenant isolation and role matrix passes.
- Approval revision/hash enforcement passes.
- Renderer integration and QA pass using approved real renderer fixture.
- Payment sandbox/webhook/ledger tests pass before paid capability is enabled.
- Queue recovery, backup restore and operational alert tests pass.
- Performance targets are owner-approved and demonstrated.

### Production deployment gates

Block deployment/release if any P0 issue exists in authentication, tenant isolation, authorization, credit accounting, payment reconciliation, approval enforcement, media access, secret management, data integrity or critical render workflow. High-severity security findings block by default.

Require:
- signed release artifact and reviewed migration plan;
- production secrets provisioned through approved secret manager;
- private storage and worker isolation verified;
- backups and restore evidence;
- monitoring, alerts, incident/rollback runbook;
- post-deployment synthetic smoke tests;
- feature flags/kill switches tested and audited.

### Rollback conditions

Rollback or disable affected capability on cross-tenant access, privilege escalation, incorrect financial mutation, unapproved render, secret exposure, data corruption, widespread render QA false positive, failed migration, or sustained error/latency/cost thresholds exceeding approved limits. Preserve forensic evidence and reconcile jobs/credits before re-enabling.

## 30. Release Acceptance Criteria

Release can proceed only when all applicable criteria have evidence and owner sign-off:

1. All P0 tests pass in a production-like isolated environment.
2. No unresolved critical security vulnerability; high findings are closed or have a formally approved exception (default is block).
3. Cross-tenant tests pass for projects, assets, references, jobs, outputs, exports and financial records.
4. Production auth, MFA, admin bootstrap/recovery and session controls are implemented and independently reviewed.
5. Current approved plan revision/hash is enforced by backend before every render.
6. Real renderer integration succeeds in isolated cloud worker; no local-rendering substitution.
7. Output validation and required QA evidence gate `COMPLETE`.
8. Upload and worker sandbox tests pass; no arbitrary user code execution or secret leakage.
9. Queue idempotency, retries, crash recovery and cancellation pass.
10. Paid generation remains disabled until payment provider, subscription, entitlements, credit ledger, reservation/settlement/refund, webhook verification and reconciliation tests pass.
11. Each generation has traceable AI/media/render usage and effective-dated provider costs.
12. Approved per-user/project/provider/global spend and resource limits are enforced.
13. Backup restore and data recovery drill pass against approved RPO/RTO.
14. Privacy/export/deletion and retention behavior has technical evidence and legal review for target jurisdictions.
15. Browser/mobile/accessibility checks pass against approved design and accessibility targets.
16. Monitoring, alerting, incident response, support and rollback procedures are operational.
17. Performance and scale claims are supported by representative load tests; 100,000 registrations are not treated as 100,000 concurrent users.
18. All open release-blocking decisions have owners and written resolutions.

## 31. Defect Management

Severity:
- **S0 Critical:** active compromise, cross-tenant exposure, financial corruption, data loss, arbitrary code execution, or unsafe production action. Stop release/disable affected capability immediately.
- **S1 High:** major security weakness, approval bypass, incorrect billing, widespread render/data failure, or serious privacy defect. Blocks release by default.
- **S2 Medium:** important feature failure with bounded workaround; fix before broad release or formally accept.
- **S3 Low:** minor/cosmetic issue without material security, financial or workflow impact.

Every defect must include:
- ID, title, severity, priority, affected FRM ID and requirement;
- environment/build/commit and feature flags;
- synthetic fixture and reproducible steps;
- expected versus actual behavior;
- sanitized logs, correlation/job/payment/ledger IDs;
- security/privacy/financial/customer impact;
- root cause and smallest safe fix;
- regression test and verification evidence;
- owner, status, target milestone and exception approval if any.

Do not place credentials, payment card data, private user media or sensitive personal data in tickets.

## 32. Test Reporting and Metrics

Report by build/release:
- tests planned, executed, passed, failed, blocked and not implemented;
- P0/P1 coverage and open defects;
- feature-ID coverage and acceptance-criteria coverage;
- endpoint/contract coverage;
- tenant-isolation matrix coverage;
- renderer fixture pass rate, QA failure reasons and false-positive/false-negative review;
- AI schema validity, provider availability, fallback frequency and human quality rubric results;
- job success/failure/retry/cancel rates and queue age;
- cost per generation/successful video by plan, feature, provider and cohort;
- credits reserved/settled/released/adjusted and reconciliation variance;
- storage/egress and worker resource use;
- p50/p95/p99 latency, throughput, saturation and error rate;
- restore test outcome and achieved RPO/RTO;
- accessibility findings and supported browser/device matrix.

Never report a percentage without denominator, time window and environment. Separate historical, current executed and planned results. Do not turn blocked/not implemented tests into pass rates.

## 33. Production Monitoring and Regression

Once production exists, monitor synthetic and aggregate signals:
- API availability/error rate and latency;
- authentication failures, suspicious access and privilege events;
- cross-tenant denial anomalies;
- upload rejection, malware/archive flags and storage growth;
- provider availability, rate-limit/timeouts, fallback and spend;
- render queue age, worker health, retries, cancellation, output QA and false completion attempts;
- credits reserved/settled/released, webhook lag/duplicates, reconciliation drift;
- per-user/plan/provider cost and spend-limit triggers;
- backup success, restore drill age, DB health and storage availability.

Use privacy-minimizing telemetry. Do not record full prompts, private media, tokens or credentials unless explicitly necessary, disclosed and protected. Run non-destructive synthetic smoke checks; production fault injection requires separate authorization and a tested blast-radius plan.

## 34. Open Decisions and Dependencies

| Decision/dependency | Why required | Owner | Test-plan consequence |
|---|---|---|---|
| Original FRAMORA planning conversation export | Highest-priority product/business source | Product owner | Reconcile requirements, pricing and decisions before final approval |
| Production-readiness master plan file | Referenced but not supplied in project docs | Product/Engineering | Cannot reconcile its detailed release gates |
| Final MVP scope for staged editor features | FRM-026–031 are required/staged in feature catalogue | Product | Define which editor acceptance cases gate beta |
| Exact production-plan materiality policy | Approval invalidation depends on material changes | Product + Backend | APR-006 cannot be accepted until defined |
| Actual prebuilt renderer package/version | Renderer must be reused and verified | Media engineering | RENDER-001 blocked |
| Cloud worker provider and isolation model | Current in-process worker is not production isolation | SRE + Security | RENDER-002/REC-001 blocked |
| Database/storage/queue target | Current SQLite/filesystem is not target cloud architecture | Architecture | RLS/distributed queue/restore tests blocked |
| AI provider/model registry and approved task matrix | Determines capability, cost and fallback tests | AI + Product | Production AI quality/cost gates blocked |
| Voice/transcription/alignment provider | No verified production integration | AI + Media | AUDIO/ALIGN tests blocked |
| Payment provider and country eligibility | Needed for sandbox and webhook contracts | Finance + Product | BILL-001 blocked |
| Plan prices, credit amounts, expiry, refunds, tax | Customer and accounting behavior | Product + Finance + Counsel | Financial assertions cannot use invented constants |
| Provider effective-dated rate registry | Needed for actual cost attribution | Finance + AI/Media | COST-001 blocked |
| Spend, concurrency, duration, upload and retention limits | Protects margin and availability | Product + Finance + SRE | Numerical acceptance limits remain open |
| Privacy jurisdictions, retention and deletion rules | Legal and data governance | Counsel + Privacy | PRIV-001 policy acceptance blocked |
| RPO/RTO and load targets | Needed for reliability/scale claims | SRE + Product | REC and performance sign-off blocked |
| Browser/CI runtime provisioning | Playwright core alone is not a verified browser runtime | DevEx + QA | Full browser E2E/visual checks blocked |

## 35. Implementation Recommendations

Execute in dependency order; do not skip security gates to preserve a calendar target.

1. Reconcile original conversation and all authoritative docs; resolve brand/design and scope conflicts.
2. Establish isolated CI test environment and deterministic test fixtures; preserve the existing isolated regression approach.
3. Close critical identity/admin/MFA, CSRF, tenant ownership, reference asset ownership and style-publication security findings.
4. Define and implement exact production-plan revision/hash approval enforcement before renderer dispatch.
5. Verify supplied renderer package, license, dependencies and cloud portability; implement worker isolation and real fixture render.
6. Complete media/output QA and durable queue recovery tests.
7. Finalize provider/model task registry, structured contracts, fallback quality policy and normalized usage.
8. Decide payment provider, plans, prices, credit policy and effective-dated provider rates with product/finance/legal owners.
9. Implement billing ledger/payment/webhook system before enabling paid generation; run invariant and reconciliation tests.
10. Add cost controls, per-tenant/provider budgets, alerts and kill switches.
11. Complete privacy/deletion, backup restore, incident tabletop and independent security review.
12. Run representative load/soak, browser/accessibility and end-to-end release regression.
13. Keep controlled beta if any mandatory acceptance criterion is blocked. Do not waive critical controls to meet a date.

## 36. Final Release Readiness Checklist

- [ ] Original planning conversation retrieved and reconciled.
- [ ] Missing production-readiness source supplied or explicitly waived by owner.
- [ ] Product/feature acceptance criteria and launch scope approved.
- [ ] Current feature status verified against code and tests.
- [ ] Every current API endpoint mapped to tests.
- [ ] Authentication, MFA, admin recovery and session revocation independently reviewed.
- [ ] Tenant isolation and all resource ownership tests pass.
- [ ] CSRF, CORS, proxy, rate-limit and secret controls verified.
- [ ] Upload/archive/SSRF and worker sandbox tests pass.
- [ ] Style publication requires isolated successful verification.
- [ ] Exact current production-plan approval enforced server-side.
- [ ] Supplied renderer successfully tested in isolated cloud worker.
- [ ] Queue idempotency, retry, cancellation and recovery pass.
- [ ] Render output validation and QA gate completion.
- [ ] Private storage and download authorization pass.
- [ ] AI schema, fallback, quality and cost attribution tests pass.
- [ ] Payment provider sandbox, webhooks and reconciliation pass.
- [ ] Credit reservation/settlement/refund/expiry/concurrency invariants pass.
- [ ] Unit economics and free-tier cost exposure visible.
- [ ] Approved limits and emergency controls enforced.
- [ ] Backup restore and RPO/RTO drill pass.
- [ ] Privacy, deletion, retention and jurisdiction review complete.
- [ ] Performance/load/soak evidence supports approved targets.
- [ ] Accessibility and responsive UI review complete.
- [ ] Monitoring, alerts, incident runbook and rollback tested.
- [ ] No unresolved release-blocking defects or critical/high security findings.
- [ ] QA, Security, Engineering, Product and Finance sign-off recorded.

---

## Appendix A — Suggested test execution commands (verify before running)

Commands below are documented from the inspected `package.json` and test harness; they are **not executed by creating this document**. Run only in a disposable local/CI workspace after confirming dependencies and test isolation.

```bash
npm run typecheck
npm run build
```

The repository's `npm test` script invokes `tests/run.ts`, which explicitly requires `NODE_ENV=test`, `VISTOON_TEST_ISOLATED=1`, and synthetic test-admin variables, and expects a test server. The harness documentation points to `python3 tests/isolated_regression.py` as the isolated entry point. Inspect the script and current environment before execution; do not run against a public host or production database.

```bash
NODE_ENV=test python3 tests/isolated_regression.py
```

The standalone `tests/security-batch-a.ts` and `tests/mfa-crypto.test.ts` have their own isolated prerequisites. Run only according to their guards and documented fixture setup. Do not copy secrets into shell history or reports.

## Appendix B — Priority definitions

- **P0:** Critical security, financial integrity, data loss, approval bypass or release-blocking failure.
- **P1:** Major product functionality or important business risk.
- **P2:** Normal functional, usability and performance issues.
- **P3:** Low-impact or cosmetic issue.

## Appendix C — Evidence and limitations

### Sources inspected

- `PRD.md`
- `FEATURES.md`
- `DESIGN.md`
- `ARCHITECTURE.md`
- `SYSTEM_DESIGN.md` (`docs/architecture/SYSTEM_DESIGN.md`)
- `SECURITY.md` (`docs/SECURITY.md`)
- `AI_AGENT_GUIDE.md`
- `docs/api/API_SPEC.md`
- `docs/database/DATABASE_SCHEMA.md`
- `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`
- `docs/ai/AI_PROVIDER_SPEC.md`
- `docs/billing/BILLING_AND_CREDITS_SPEC.md`
- `docs/planning/IMPLEMENTATION_PLAN.md`
- `docs/DEVELOPMENT_PROGRESS.md`
- `docs/audit/SECURITY_FINDINGS.md`, `SECURITY_REMEDIATION_REPORT.md`, MFA review/gap/approval documents
- Repository package/configuration, server routes/services, frontend pages, storage layout and existing test files
- Supplied 30-day security-upgraded plan and production-readiness master-plan source where available

### Explicit limitations

1. The original FRAMORA planning conversation was not retrievable from this workspace; it remains the highest-priority missing source.
2. `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` was not present in the inspected project snapshot. A similarly named legacy VISTOON master-plan attachment is available, but it is not silently substituted as the missing FRAMORA-named source.
3. The supplied prebuilt Remotion/studio renderer package referenced in planning was not found in the inspected repository snapshot. The current Python/Pillow/FFmpeg demo renderer is not proof that the intended production renderer works.
4. The current archive/snapshot does not prove a production deployment, PostgreSQL/RLS, Redis/distributed workers, private cloud object storage, payment provider, full credit ledger, production AI/voice providers, monitoring stack, CI/CD, managed KMS or successful restore.
5. No application tests were executed as part of this documentation-only task. Any prior test results remain historical and are labelled as such.
6. No current test coverage percentage, production performance capacity, provider price, margin, or profitability claim is made.
7. The feature catalogue is source-derived, but the linked test cases are proposed coverage until implemented and executed.

**Final QA disposition: DOCUMENT CREATED; TEST EXECUTION NOT PERFORMED; PRODUCTION READINESS NOT ESTABLISHED.**


---

## Test Verification Record — 2026-11-30 (Reverse Engineering V2 + Security Blockers + Regression)

### Newly Added Suites
- `tests/reverse-engineering-mode.test.ts` — Verifies:
  1. Honest capability probe (`ffmpeg`/`ffprobe` + `PIL`/`numpy`/`scipy` measured; `cv2`, `scenedetect`, `faster_whisper`, `demucs`, OCR, `yt-dlp` honestly unavailable; subtitle regions marked `inferred`).
  2. Release gate / kill switch / internal-only vs public authorization (`access.ts`).
  3. **B-01**: Direct raw `INSERT`/`UPDATE` to `'published'` rejected by DB trigger; `409` returned on unverified publish routes.
  4. **B-02 & C-02**: Cross-project (`403`), quarantined (`400`), non-existent assets rejected without internal error/stack disclosure.
  5. **C-01**: Child process env scrub (`buildChildProcessEnv`) verified with secret env vars excluded from spawned subprocesses.
  6. Multi-video reference upload + forensic worker analysis (synthetic fast-cut `#FF3B30`/`#1E90FF` vs warm slow-pace clips), provenance citations, cross-video pacing conflict detection, contact sheet PNG artifact generation.
  7. Deterministic 10.00s `9:16` (`720x1280`) preview MP4 + storyboard + poster verified via `runStrictMediaQa`.
  8. Prompt-to-diff proposal generation, `409` stale `expectedBaseHash` optimistic concurrency lock, revision rollback, Personal Video Template pinning immutable style revision, Create & Edit recipe linkage.
  9. Curated public catalog submission, MFA admin verification & publish, Range stream + signed `/api/public/styles` stream, and Chromium Playwright E2E (3-mode selector, left-side multi-video upload, Style Lab right panel, isolated attachment state across modes).
- `tests/re-mode-pg16-rls.test.ts` — Verifies migration `023_reverse_engineering_mode.sql` against live embedded **PostgreSQL 16.16**: `FORCE ROW LEVEL SECURITY` across all `re_*` tables under least-privilege roles (`framora_api`, `framora_worker`, `framora_runner`), revision `UPDATE`/`DELETE` immutability triggers, missing tenant fail-closed behavior, and B-01 `verify_re_style_submission` + `transition_style_status` RPC flow.

### Pre-Existing Test Maintenance Notes
- `tests/composer-mode-selector.test.ts`: Updated from 2 modes to 3 modes (`Create | Edit | Reverse Engineering`), zero `Chat` mode, waiting for `[data-modes-loading="false"]`.
- `tests/create-mode-phase1-selector.test.ts` & `tests/edit-mode-e1-selector.test.ts`: Updated option-count expectations (`3` workspace modes).
- `tests/create-mode-full-pipeline.test.ts` & `tests/create-mode-e2e-chromium.test.ts`: Updated `minimal-motion` test fixture seeding to follow B-01 verified style publication instead of raw `INSERT ... status='published'`.
- `tests/security-slice.mjs`: Fixed swallowed exception bug (`catch (err) -> exitCode = 1`), migrated `sty_slice` fixture to isolated-verified publication, and aligned stale `404` assertion on `/video/prepare` to `render.ts`'s `409 STYLE_NOT_PUBLISHED`.
