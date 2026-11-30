# FRAMORA v1.0 — Complete Product Requirements Document

**Product:** FRAMORA — *Where Ideas Become Motion.*  
**Version:** 1.0 baseline  
**Target launch:** January 1, 2027  
**Evidence baseline:** November 24, 2026  
**Document type:** Consolidated PRD and governance baseline

## Document map

1. **Core Product Requirements** — product vision, scope, personas, complete feature catalogue, workflows, functional requirements, AI/provider policy, voice, billing, credits, unit economics, UX, account/data/privacy, security, non-functional requirements, notifications, analytics, failures, integrations, roadmap, acceptance criteria, QA and production readiness.
2. **Appendix A — Decision Register** — confirmed decisions, implementation evidence, recommendations, open decisions, resolved conflicts and approval log.
3. **Appendix B — Requirements Traceability** — requirement IDs mapped to source decisions, priority, acceptance references and status.
4. **Appendix C — Launch Readiness** — go/no-go assessment, blockers, security findings, beta requirements, commercial readiness, roadmap and operational checklist.

**How to interpret this document:** The core PRD defines the product baseline. The appendices preserve the full decision, traceability and release-governance details from the three supporting Markdown documents. Where a requirement is marked proposed, open, partial or not verified, it must not be treated as an implemented or owner-approved capability. The appendices intentionally retain source detail even where the core PRD summarizes the same topic.

---

**Product:** FRAMORA — *Where Ideas Become Motion.*  
**Version:** 1.0 baseline  
**Document status:** Proposed product baseline; owner approval required for open decisions  
**Evidence baseline:** Project archive and documents inspected 2026-11-24; available project conversation context through 2026-11-24  
**Target public launch:** 2027-01-01  
**Primary market:** Global, including India and international customers  
**Product category:** AI-assisted video creation and creative production SaaS

> **Decision and evidence notation**
> - **CONFIRMED**: explicitly established in accessible project instructions or project documents.
> - **CURRENT IMPLEMENTATION**: evidenced in the supplied repository snapshot; not necessarily end-to-end verified.
> - **PARTIAL**: source exists but documented gaps or missing verification remain.
> - **PROPOSED**: recommended target behavior requiring approval and implementation.
> - **OPEN**: a product/business/technical decision is not established by available evidence.
> - **OUT OF V1**: intentionally excluded from the January 1, 2027 launch baseline.
>
> This PRD is not a claim that the current application is production-ready. It is a requirements baseline. No source code, database, dependencies, deployment or infrastructure were changed to create it.

---

# 1. Document Control and Version History

| Version | Date | Owner | Change |
|---|---|---|---|
| 1.0 | 2026-11-24 | Product owner / FRAMORA team | Initial consolidated v1.0 PRD baseline for January 1, 2027 target |

**Approval status:** Draft baseline pending explicit product-owner approval of the decision register.  
**Change control:** Any change to a MUST requirement, billing rule, data boundary, security gate, production workflow, or launch scope must update this PRD, decision register and traceability matrix together.  
**Source hierarchy:** Latest explicit owner decision → current project-specific approved documents → current source evidence for implementation status → earlier planning material → recommendations. An earlier assistant proposal is not owner approval.

# 2. Executive Summary

FRAMORA is a chat-first, AI-assisted video production studio. It helps a creator or team move from a title, idea, script, voiceover, uploaded media or visual reference to a structured production plan, editable storyboard, approved timeline, code-rendered video and quality-checked MP4.

FRAMORA is **not** a generic prompt-to-video wrapper. AI interprets language, analyzes references, drafts scripts, extracts story beats, proposes scene structure and translates user edit requests into constrained operations. Deterministic code-driven rendering tools create the actual frames, mix audio and encode the video. No AI video-generation model or text-to-video API is a core rendering dependency.

The mandatory production gate is: **no render until a user with project permission approves the current production-plan revision**. Any material change after approval invalidates that approval. A render is complete only after output validation, required QA and private output persistence pass.

The v1.0 baseline must be narrow enough to deliver safely. The current evidence baseline is 2026-11-24, leaving approximately 38 calendar days before the target date. The supplied application is a prototype with significant authentication/MFA, email verification, style lifecycle, media isolation, worker, cloud infrastructure, billing and operational gaps. A January 1 public launch is therefore **conditional and high risk**. If the launch gates below are not met, FRAMORA must use a controlled beta or delay public paid launch rather than waive security or quality requirements.

## 2.1 v1.0 product promise

A user can create a project, provide a script or voiceover, select an eligible verified style, review and revise a structured scene plan, approve it, submit a cloud render, and download a validated MP4. The interface keeps technical processing details behind understandable production stages.

## 2.2 Primary outcome

A reliable, repeatable production workflow with transparent user control, predictable cost, measurable quality and private user data—not maximum feature count.

# 3. Product Identity

| Attribute | Baseline |
|---|---|
| Name | FRAMORA |
| Tagline | Where Ideas Become Motion. |
| Category | AI-powered video creation and creative production SaaS |
| Version | v1.0 |
| Target launch | 2027-01-01 |
| Market | Global; India and international customers |
| Positioning | Premium, intelligent, creator-focused production platform |
| Frontend model | Chat-first workspace |
| Brand | Preserve existing FRAMORA identity and logo |
| Theme | Warm-cream, light-only palette; approved violet accent `#6244C5` |
| Navigation | One transforming sidebar: icon-only collapsed, labeled expanded |
| Internal compatibility | Legacy `vistoon` paths/IDs may remain; never present VISTOON as an alternative brand |

**Brand constraints:** Do not redesign the logo or established identity without explicit approval. Do not introduce dark mode. Do not expose queue, worker, FFmpeg or infrastructure terminology to ordinary users unless needed in a diagnostic/support context.

# 4. Product Vision

Make professional video production more accessible by combining conversational creative direction with structured, editable production controls and deterministic rendering.

A user should not need to manually coordinate separate script, voice, storyboard, asset, editing and rendering tools for every video. FRAMORA should preserve human creative control while automating repetitive planning and production work.

**Vision principles**
1. Conversation is the primary interface, not a chatbot bolted onto a conventional admin dashboard.
2. Structured controls appear contextually when a decision requires precision.
3. AI proposes; users review and approve; deterministic systems execute.
4. The project remains editable and non-destructive.
5. Evidence and confidence are shown for analysis; uncertainty is never fabricated away.
6. Every expensive operation is authorized, metered, bounded and auditable.
7. The same underlying production model serves different creator segments through templates and workflows.

# 5. Problem Statement

Current creator workflows fragment ideation, scriptwriting, voice recording, scene planning, asset collection, timeline editing, rendering and quality checking across multiple tools. This creates repeated manual work, inconsistent visual identity, timing errors, unpredictable production time and expensive rework.

Prompt-only video tools may produce opaque results with limited editability, inconsistent repeatability and uncertain per-output cost. Traditional editors provide control but require skill and manual effort. FRAMORA addresses the gap by providing AI-assisted planning and editing over a structured project model, with code-driven output generation and an explicit approval/QA lifecycle.

**Problem hypotheses to validate:** time saved per completed video, willingness to pay for reliable editable output, preferred level of automation, demand for reference-derived brand consistency, and acceptable render turnaround/cost. These are hypotheses until measured with customer research.

# 6. Market and Competitive Positioning

**Positioning statement:** For creators and small creative teams that need repeatable, editable video production, FRAMORA is a conversational production studio that turns scripts, narration and references into approved, structured video projects and deterministic cloud-rendered outputs. Unlike opaque prompt-to-video tools, FRAMORA exposes the production plan, retains editable project structure and validates the delivered file.

**Differentiators**
- Chat-first workflow paired with contextual editing controls.
- Script, narration, reference and scene planning in one project.
- Evidence-backed reference analysis with confidence/unknown labels.
- Admin-governed, isolated-tested animation styles.
- Audio-to-scene mapping and editable storyboard before render.
- Deterministic code-driven rendering; no AI text-to-video dependency.
- Non-destructive project history and validated MP4 delivery.

**Competitive comparison approach:** Compare customer outcomes, editability, style consistency, time-to-first-approved-output, output QA, privacy, cost predictability and workflow friction. Do not claim superiority without a reproducible benchmark. Do not name competitor capabilities as facts without current research.

# 7. Target Customers

## 7.1 Launch priority

| Rank | Segment | Launch priority | Reason |
|---|---|---|---|
| 1 | Independent YouTube creators and explainer/documentary creators | Primary | Strong script-to-video workflow fit and repeat usage potential |
| 2 | Short-form creators and solo social publishers | Primary | Repeated output needs; templates and vertical formats fit |
| 3 | Small businesses, educators and marketing operators | Secondary | Value from repeatable explainers and branded content; broader workflow needs |
| 4 | Agencies and professional production teams | Later v1.x | Collaboration, review, team billing and advanced editor expectations raise scope |
| 5 | Large enterprises | Not launch target | Procurement, compliance, SSO, contractual SLAs and advanced controls not evidenced |

## 7.2 Ideal customer profile

A solo creator or small team producing recurring explainers, educational videos, documentary-style content, social clips or branded videos; comfortable with browser-based tools; willing to review scripts/storyboards; values predictable output quality and time savings more than unrestricted generative novelty.

# 8. User Personas

| Persona | Goals | Pain points | Technical level | Core needs | Purchase trigger | Churn risk |
|---|---|---|---|---|---|---|
| Independent YouTube creator | Publish consistent long/short videos | Script-to-edit friction, repeated asset/timing work | Low–medium | Script, narration, scenes, style, captions, MP4 | Reliable time saved per publish | Weak output quality, slow renders, cost surprises |
| Short-form creator | Produce vertical content frequently | Reformatting, hooks, subtitles, fast turnaround | Low–medium | 9:16 workflow, voice, scenes, captions, templates | More publish-ready clips per week | Inconsistent style or poor mobile UX |
| Educator/explainer | Explain concepts clearly | Visual planning and synchronization workload | Medium | Structured narration mapping, reusable projects, accessibility | Clearer lessons with less editing | Inaccurate visuals or poor caption quality |
| Small business marketer | Create branded explainers/product videos | Brand consistency and agency costs | Medium | Brand reference profiles, approved styles, reusable assets | Predictable branded output | Rights concerns, weak brand control |
| Agency producer (later) | Manage multiple client projects | Collaboration, review, permission complexity | Medium–high | Team access, client review, project versioning | Operational efficiency | Missing team controls and auditability |

Do not treat agencies or enterprise teams as primary launch personas until team roles, collaboration, SSO, service levels and multi-client separation are approved.

# 9. Business Objectives

| ID | Objective | Measurement | Target status |
|---|---|---|---|
| BO-001 | Validate demand for a complete script-to-video workflow | Qualified beta users; paid conversion; interviews | Set target after acquisition plan |
| BO-002 | Improve first successful output activation | Signup-to-first-approved-render funnel | Instrument before setting numeric target |
| BO-003 | Deliver reliable output | Render success, QA pass, re-render rate | Numeric SLO set after baseline |
| BO-004 | Keep variable cost below realized revenue | Contribution margin by plan and workflow | Must be positive at plan-level steady state |
| BO-005 | Prevent uncontrolled spend | Provider budgets, credit reservations, kill switches | Hard controls required before paid launch |
| BO-006 | Protect private user content | Tenant isolation tests, security findings | No unresolved critical; high findings block by default |
| BO-007 | Scale from evidence | Concurrent jobs, queue latency, cost per output | Load-tested limits; no unsupported 100K claim |

# 10. Product Goals

- G-001: complete the mandatory production workflow without bypassing approval.
- G-002: make scripts, scenes and timelines editable.
- G-003: support uploaded narration and a supported voice-generation path.
- G-004: use verified styles only for customer renders.
- G-005: generate actual output using deterministic code-driven rendering.
- G-006: validate output before delivery.
- G-007: enforce per-user project, asset, job and output authorization.
- G-008: meter usage and prevent duplicate charges.
- G-009: provide actionable user-visible failure/retry states.
- G-010: maintain an auditable release and security baseline.

# 11. Non-Goals and Exclusions

**OUT OF V1**
- Local rendering, desktop agent and hybrid local/cloud rendering.
- AI video-generation models or text-to-video APIs as the core renderer.
- Arbitrary user-supplied executable plugins or package execution on the API server.
- Public animation marketplace.
- Customer-facing public API/webhooks unless separately approved.
- Team collaboration/shared workspaces and complex organization roles.
- Advanced rotoscoping, motion tracking, multicamera editing, advanced color grading, chroma key, denoise and complex compositing unless renderer capability and scope are approved.
- Unlimited generation.
- Guaranteed virality, guaranteed perfect synchronization or perfect AI output.
- Guaranteed 100,000 concurrent users.
- Unapproved providers, models or payment processors.

# 12. Product Scope

## 12.1 Mandatory public-launch scope (conditional)
1. Secure account lifecycle and verified identity.
2. Private projects and media uploads.
3. Script/idea input and structured script/production analysis.
4. Supported voiceover upload and/or approved ElevenLabs generation path.
5. Transcript/timing path sufficient for supported production; no claim of universal word-level accuracy.
6. Scene plan and storyboard with editable narration mapping.
7. Eligible verified style selection.
8. Mandatory server-enforced approval gate with revision binding.
9. Asynchronous cloud render using inspected supported renderer.
10. Output validation and private MP4 delivery.
11. Usage metering, credit reservation/settlement and customer-visible balance.
12. Payment/subscription only if payment provider, tax/legal requirements, webhook idempotency, refunds and support are implemented and tested.
13. Admin-only style/package operations with isolated testing.
14. Monitoring, backups, restore drill, support and incident procedures.

## 12.2 Conditional / staged
- Full professional multitrack timeline editor: ship only a bounded, renderer-supported editing surface. Do not claim a full NLE if the engine cannot support it.
- AI conversational editing: limited to typed, reversible operations on explicitly selected scope.
- Reference-video analysis and reusable brand templates: beta or limited launch only after rights, privacy, analysis validity and cost are tested.
- Voice synthesis: only the approved languages/voices/provider features tested end-to-end.

## 12.3 Deferred
Team collaboration, marketplace, public API, local renderer, desktop agent, advanced effects, advanced analytics and additional export formats.

# 13. User Journeys

## 13.1 First-time production
1. Visitor opens landing page and understands product, supported workflow, limits and pricing status.
2. User registers and verifies email; security setup is completed as required.
3. User creates a project and selects a workflow/output ratio.
4. User enters a title/idea/script or uploads supported media/audio.
5. FRAMORA validates input and displays detected duration/word count and unsupported items.
6. User selects uploaded voiceover or an available voice-generation option.
7. FRAMORA creates transcript/timing and a structured scene plan.
8. User selects an eligible verified style and reviews the storyboard.
9. User edits scenes, narration mapping, timing, assets and style parameters.
10. User reviews a versioned production summary and approves it.
11. Backend validates approval against the current plan revision and creates a render job.
12. User sees a human-readable progress state.
13. Render output is probed and QA checked.
14. On pass, the MP4 is stored privately and download access is granted to the owner.
15. Usage is settled and project history records the output.

## 13.2 Existing project revision
Open project → inspect current revision → edit script/scenes/assets/timing → validate → approval becomes stale → re-approve → render new revision. Previous output remains available according to retention policy.

## 13.3 Render failure
Show safe reason and job reference → determine retryable/non-retryable → preserve source and plan → no duplicate charge → retry with idempotency key or refund/release reservation → notify user when resolved.

## 13.4 Admin style publication
Admin authenticates with approved MFA → uploads package to quarantine → static ZIP inspection → capability discovery as evidence-backed candidates → admin review → isolated sandbox test → QA evidence stored → publish only if verified → users see published/active version. A sample video is illustrative, not proof of capability.

# 14. Information Architecture

**Primary workspace**
- Chat/conversation canvas: primary creation and edit surface.
- Single transforming sidebar: collapsed icon-only, expanded labeled navigation.
- Project context header: project name, save state, selected sequence/output ratio.
- Contextual panels: attachments, styles, voice, scenes, timeline, render summary.
- Production review: storyboard/scene list, narration and timing, assets, validation issues, approval.
- Editor surface: bounded multitrack timeline where implemented and supported.
- Delivery view: output preview, QA status, download, revision history.

**Admin workspace**
- Style/package intake and quarantine.
- Candidate styles and evidence.
- Isolated test results.
- Publication/version state.
- User/security/usage operations and audit events.
- System kill switches and provider spend limits.

Do not create unrelated standalone pages for every feature. Keep primary user tasks inside the project workspace and contextual flows.

# 15. Feature Catalogue

MoSCoW definitions: **MUST** required for launch; **SHOULD** important but may follow if release gate remains safe; **COULD** optional; **WON'T** explicitly excluded from v1.

| Feature ID | Feature | Priority | Current evidence status | v1 scope |
|---|---|---|---|---|
| FRM-001 | Landing/product entry | SHOULD | Partial | Clear product, supported workflow and limits |
| FRM-002 | Registration/login/session/account security | MUST | Partial; security blocked | Complete secure lifecycle |
| FRM-003 | Chat-first workspace overview | MUST | Partial | One production workspace |
| FRM-004 | Project management | MUST | Partial | Create/read/update/archive/delete own projects |
| FRM-005 | Private media/assets | MUST | Partial | Upload, validate, authorize, retain/delete |
| FRM-006 | Script/idea input and generation | MUST | Partial | Supported text input and script assistance |
| FRM-007 | Exact length validation | SHOULD | Partial | Deterministic count and convention displayed |
| FRM-008 | Script quality/revision | SHOULD | Partial | Explainable score, not virality promise |
| FRM-009 | Script DNA analysis | COULD | Partial | Limited beta; evidence-backed results |
| FRM-010 | Reference media analysis | SHOULD | Partial | Only validated measurable attributes |
| FRM-011 | Private reference profiles | SHOULD | Partial | Owner-only reusable profiles |
| FRM-012 | Admin package ZIP inspection | MUST | Partial | Static inspection/quarantine only |
| FRM-013 | Style candidate discovery | SHOULD | Partial | Draft candidates with evidence/unknowns |
| FRM-014 | Style lifecycle/version/publication | MUST | Partial; critical finding | Server-enforced transitions |
| FRM-015 | Isolated style test/sample management | MUST | Partial; isolated infrastructure unverified | Verified only after isolated pass |
| FRM-016 | User style library | MUST | Partial | Published active styles only |
| FRM-017 | Production preflight | MUST | Partial | Renderer/style/assets/ratio validation |
| FRM-018 | Voiceover upload/preparation | MUST | Partial | Supported audio formats and limits |
| FRM-019 | Speech recognition/editable transcript | SHOULD | Required | Provider/model decision and validation required |
| FRM-020 | Word-level forced alignment | SHOULD | Partial | Use only tested aligner; expose confidence |
| FRM-021 | Pause/speaker/delivery analysis | COULD | Required | Deferred unless measurable and justified |
| FRM-022 | Narrative/story-beat extraction | SHOULD | Required | Structured beats with user edits |
| FRM-023 | Voice-to-visual scene mapping | MUST | Required | Scene narration ranges and timing |
| FRM-024 | First-draft timeline | SHOULD | Required | Generate typed timeline model |
| FRM-025 | Storyboard review/revision | MUST | Partial | Editable before approval |
| FRM-026 | Professional hybrid editor | SHOULD (bounded) | Required | Limited supported editor; full NLE not promised |
| FRM-027 | Multitrack non-destructive model | SHOULD (bounded) | Required | Frame-based timing; supported tracks only |
| FRM-028 | Selection-aware AI editing | COULD | Required | Allowlisted reversible operations only |
| FRM-029 | Motion/keyframes/effects/transitions | COULD | Required | Only tested renderer capabilities |
| FRM-030 | Audio timeline/mixing | SHOULD | Required | Voice/music/SFX basic gain/fade where supported |
| FRM-031 | Captions/word-sync text | SHOULD | Required | Caption track and tested timing |
| FRM-032 | Cloud render queue/jobs | MUST | Partial | Durable async job lifecycle |
| FRM-033 | Deterministic renderer | MUST | Partial | Reuse supplied renderer; no rewrite |
| FRM-034 | Shot cache | SHOULD | Partial | Safe content fingerprinting |
| FRM-035 | Encode/master/QA | MUST | Partial | Actual output validation gates delivery |
| FRM-036 | Usage/quotas/cost accounting | MUST | Partial | Transactional metering and hard limits |
| FRM-037 | Subscription/payment | MUST only if charging at launch | Partial; no payment integration | Do not charge until complete and verified |
| FRM-038 | Notifications/activity | SHOULD | Required | In-app states; email only if provider approved |
| FRM-039 | Admin operations | MUST | Partial | Least privilege and audited controls |
| FRM-040 | Audit/security events | MUST | Partial | Protected audit trail |
| FRM-041 | Export/deletion lifecycle | MUST | Partial | User rights and retention |
| FRM-042 | Team collaboration | WON'T | Planned | Post-v1 |
| FRM-043 | Public style marketplace | WON'T | Planned | Post-v1 |
| FRM-044 | Public API/webhooks | WON'T | Planned | Post-v1 |
| FRM-045 | Local rendering/desktop agent | WON'T | Explicitly excluded | No MVP/v1 |
| FRM-046 | Advanced analytics | COULD | Planned | Operational/product essentials only |
| FRM-047 | Additional languages/export formats | COULD | TBD | Support only validated combinations |
| FRM-048 | Provider/infrastructure controls | MUST | Partial | Budget, health, kill switches |
| FRM-049 | FRAMORA design/accessibility | MUST | Partial | Warm-cream, light-only, accessible contrast |
| FRM-050 | Search/filter/pagination | SHOULD | Partial | Needed for growing lists |

# 16. Detailed Functional Requirements

The following requirements are normative. “MUST” is testable and may not be waived by frontend-only behavior.

## 16.1 Identity, account and workspace

- **FR-001 / FR-002:** The system MUST support registration, login, logout, password recovery, email verification, session expiry/revocation and account deletion. Unverified accounts MUST NOT access operations designated verified-only.
- **FR-003:** Session cookies MUST be HttpOnly, Secure in production, appropriately SameSite, rotated on sensitive events and protected against CSRF.
- **FR-004:** Admin access MUST require a secure bootstrap and approved MFA implementation with encrypted secret custody, replay prevention, recovery and audit. Existing seeded admin must remain suspended until reviewed recovery is complete.
- **FR-005:** Every project, asset, reference, scene, job, output, billing and usage query MUST be scoped to authenticated tenant ownership or explicit admin permission.
- **FR-006:** Cross-tenant object identifiers MUST not reveal existence; return a consistent not-found response where appropriate.
- **FR-007:** Project operations MUST preserve revisions and ownership; deletion follows documented retention and legal-hold rules.
- **FR-008:** The chat workspace MUST show project context and save state and MUST not imply a job or edit succeeded before backend confirmation.

## 16.2 Script and creative intelligence

- **FR-010:** Accept supported title/idea/script text; validate size, encoding and required fields server-side.
- **FR-011:** Script generation MUST return editable text and metadata including selected task/provider/model where disclosure is safe, actual length and configured counting convention.
- **FR-012:** Exact-length mode MUST use deterministic code, display the counting convention, enforce no more than three correction rounds and report actual count when target is not met. It MUST NOT falsely report exact success.
- **FR-013:** Quality scoring MUST expose dimensions, weights or rationale and caveats; it MUST NOT be represented as a virality prediction.
- **FR-014:** DNA/reference insights MUST include evidence excerpts/offsets, confidence, counterexamples and epistemic labels. The system MUST mark unverified hypotheses and unavailable attributes.
- **FR-015:** User edits MUST be retained as a new revision or explicit revision event; do not silently overwrite approved content.

## 16.3 Media and voice

- **FR-020:** Uploads MUST be private, quota-limited, size/duration-limited, signature-validated, assigned server-generated names and scanned according to the approved malware strategy.
- **FR-021:** Supported formats and max sizes MUST be exposed before upload; unsupported or corrupt media MUST fail with actionable messages.
- **FR-022:** User-uploaded voiceover MUST be retained as source media; derived normalized/transcoded files are separate assets.
- **FR-023:** If ElevenLabs is enabled, voice selection MUST be limited to capabilities confirmed by current provider metadata/contract and FRAMORA's tested matrix. Language, voice and settings compatibility MUST be validated before charging.
- **FR-024:** Voice generation MUST use server-held credentials, bounded input, timeout/retry rules and actual provider usage records. Do not claim all voices support all languages.
- **FR-025:** Provider failure MUST preserve user input and avoid duplicate generation charges. If no equivalent-quality fallback is available, pause and explain; no silent downgrade.
- **FR-026:** Transcription and forced alignment MUST record source audio, engine/model/version, timestamp units, confidence and processing version. Low-confidence spans must be reviewable.
- **FR-027:** Word-level timing MUST be treated as estimates requiring tolerance-based QA; no 100% sync guarantee.

## 16.4 Scene plan and pre-production

- **VID-001:** Every production plan MUST be stored as versioned structured data with schema version, project ID, source script/audio revisions, style version, output ratio, scene list and creation metadata.
- **VID-002:** Each scene MUST include stable scene ID/order, narration range or text, duration/frame range, visual direction, assets, animation instructions, transitions, style parameters and validation results.
- **VID-003:** Scene plans MUST be schema-validated server-side. Invalid or unsupported operations MUST be rejected before approval.
- **VID-004:** Users MUST be able to inspect narration assignment, scene descriptions, timing, visual direction, assets and warnings before approval.
- **VID-005:** Scene edit/regenerate actions MUST create a new plan revision; failed generation MUST preserve the last valid revision.
- **VID-006:** Style selection MUST show only published, active, compatible styles and supported output ratios.
- **VID-007:** A style must be marked VERIFIED only after an isolated test with recorded package/style/renderer versions and output QA evidence.
- **VID-008:** The approval record MUST bind user, role, timestamp, plan revision hash, selected style version, output settings and warnings acknowledged.
- **VID-009:** Any change to script, audio timing, scenes, assets, style version, ratio or render-affecting settings after approval MUST invalidate approval.
- **VID-010:** Render creation MUST reject missing, revoked, stale or unauthorized approval on the server.

## 16.5 Editing

- **VID-020:** The project editing model MUST be non-destructive. Original uploaded media MUST remain immutable; edits are stored as timeline metadata/revisions.
- **VID-021:** Timeline time MUST use integer frames and an explicit rational frame rate/timebase, not floating-point seconds as the canonical representation.
- **VID-022:** The bounded v1 editor SHOULD support only verified operations: select, trim, split, move, duplicate, delete, basic transform, title/caption placement, supported transitions, basic audio gain/fade and undo/redo.
- **VID-023:** The timeline MUST expose only track types supported by the renderer: at minimum supported video/visual, title/caption and audio tracks.
- **VID-024:** AI editing MUST resolve project/sequence/selection/time range; produce typed operations; validate schema, permissions, IDs, revision and capability; show preview/confirmation where material; apply transactionally; and record reversible history.
- **VID-025:** AI MUST NOT generate arbitrary shell commands, raw FFmpeg strings, filesystem paths or executable code for the renderer.
- **VID-026:** Unsupported effects or style capabilities MUST be disabled or labeled unsupported, not represented as working controls.

## 16.6 Rendering and delivery

- **VID-030:** Render requests MUST be asynchronous. Ordinary API requests MUST never wait for full video rendering.
- **VID-031:** Render job states MUST be explicit and monotonic, e.g. queued, preparing, rendering, validating, completed, failed, cancelled. Terminal states cannot be silently rewritten.
- **VID-032:** Worker execution MUST be isolated from the API server and must use least-privilege credentials, resource quotas, restricted filesystem, network egress policy and timeouts.
- **VID-033:** Reuse and inspect the supplied pre-built renderer. Do not rebuild it from scratch. The supplied project README references `vistoon-demo-kit@0.1.0`; separately mentioned `studio-kit.zip` was not found in the inspected upload set. Renderer integration decisions remain conditional on package availability and inspection.
- **VID-034:** No AI video-generation model/text-to-video API may be used as the core rendering engine.
- **VID-035:** Output MUST be probed for container/codec, dimensions, aspect ratio, duration, audio streams, expected scene coverage, missing assets, black/frozen/corrupt frames and configured loudness/true-peak limits where applicable.
- **VID-036:** Required QA failure MUST prevent completed status and download publication. Warnings must be categorized and visible.
- **VID-037:** Output MUST be stored privately; access requires authenticated ownership or a short-lived signed URL with scoped object and expiry.
- **VID-038:** Cancellation MUST stop or safely terminate work where possible, mark job state truthfully and settle/refund credits according to actual incurred usage and published policy.
- **VID-039:** Retry MUST be idempotent and must not double-charge or create duplicate outputs for the same idempotency key and approved revision.
- **VID-040:** Render completion MUST require both QA pass and durable output persistence.

## 16.7 Admin style/package intelligence

- **FR-030:** Only authorized admins may upload, inspect, test, publish, deactivate or archive style/setup packages.
- **FR-031:** ZIP intake MUST validate archive paths, absolute paths, traversal, symlinks, device entries, nested archives, compression ratio, total expanded size and file count before storage.
- **FR-032:** API process MUST never execute imported package code. Static inspection may parse metadata/docs/scripts; executable tests run in an isolated sandbox.
- **FR-033:** Discovery results MUST be candidates with evidence, source file references, confidence and unknowns; keywords alone do not prove executable capability.
- **FR-034:** Style states MUST distinguish detected/documented/executable/verified/published/active/disabled/archived. Publishing MUST require successful isolated verification for the exact immutable version.
- **FR-035:** Sample video is a preview artifact, not proof of capability. Aspect-ratio compatibility is version-specific and requires test evidence.
- **FR-036:** Default sample instruction may use 9:16 portrait only as a default; it does not imply support for all ratios.
- **FR-037:** Admin lifecycle transitions MUST be authorized, audited and validated against evidence. No arbitrary state jumps.

# 17. Video Production Workflow

The workflow order is mandatory:

**1 Script input and analysis → 2 Voice selection/upload → 3 Script and narration processing → 4 Scene planning → 5 Animation/visual style → 6 Audio-to-visual mapping → 7 Editable pre-production preview → 8 Mandatory user approval → 9 Rendering → 10 Multi-layer QA → 11 Final MP4 delivery.**

## 17.1 Script input and analysis
Inputs: user-written script, title/idea, supported uploaded text/media, or voiceover. The system validates format/size, detects language only where supported, computes deterministic length, estimates narration duration using measured audio or clearly labeled estimates, extracts narrative beats and identifies missing production information. User can edit all generated text and metadata.

## 17.2 Voice choice and generation
User may upload supported narration or choose an available ElevenLabs voice. Automatic recommendation may propose a voice using language, tone and user preference, but user selection is explicit unless the user has enabled an approved auto-select preference. Manual choice always remains available. Display tested language/voice compatibility and settings. Store provider request ID, model/voice identifier, settings, actual usage and cost where provider supplies them. Never expose provider key. If upload audio is supplied, it remains the source of truth unless user explicitly replaces it.

## 17.3 Narration processing
Validate audio container/codec/duration/size; normalize/transcode into supported working media without modifying original. Transcribe using an approved provider/model; preserve transcript revisions. Forced alignment maps transcript tokens to audio timestamps. Store timebase, confidence and engine version. If alignment is unavailable or confidence is low, allow user correction or use a clearly labeled coarse timing path; block features that require precise sync if quality threshold is not met.

## 17.4 Scene planning
Generate a structured scene list. Each scene has: ID, order, narration segment, start/end frame or time range, duration, story beat, visual concept, composition, assets, animation instructions, camera/motion, text/caption, transition, style/version, audio events, warnings and validation. Scene planning must respect renderer capability registry. Users can split/merge/reorder/regenerate scenes and replace assets. Changes create a new plan revision.

## 17.5 Visual production modes
- **Custom dynamic visuals:** user-directed visual plan within supported renderer/style capabilities.
- **User-selected visuals:** user chooses uploaded or permitted assets and style.
- **Hybrid visual mode:** combine user assets with generated code-driven graphic/animation elements.
All modes use deterministic rendering. No generative AI video API. The current style library must expose only verified, published and active style versions compatible with the chosen output settings.

## 17.6 Audio-to-visual mapping
Map narration ranges to scene IDs; map aligned word/phrase timestamps to caption and visual events. Store timing in integer frames or explicit time units with conversions. Scene boundaries must be checked for gaps/overlaps; transitions must fit within scene durations; audio must not be truncated. Timing corrections are editable and versioned. QA uses tolerances derived from actual aligner/render tests; no perfect-sync claim.

## 17.7 Editable pre-production preview
Show storyboard thumbnails/previews, scene order, narration text/range, estimated/actual duration, visual direction, assets, style, transitions, captions and validation warnings. Users can revise supported fields and regenerate individual scenes. The UI MUST distinguish generated suggestions from confirmed user choices. All revisions are persisted.

## 17.8 Mandatory approval gate
Approval is a backend state transition, not a UI-only button. Approval binds exact plan hash/revision, style version, asset versions, output ratio/resolution/frame rate and acknowledged warnings. The API rejects rendering if plan revision changed, style was disabled/revoked, assets are unavailable, user permission changed, validation fails or approval is stale. Any render-affecting edit clears approval and requires re-approval.

## 17.9 Asynchronous rendering
Create a durable job with idempotency key, approved revision hash, reserved credits, resource class and immutable renderer/style versions. API returns job ID immediately. Worker emits safe progress stages. Retries are bounded, classified and idempotent. Cancellation is supported only if the worker/renderer can stop safely; otherwise communicate cancellation pending.

## 17.10 Multi-layer QA
Blocking checks: file exists and nonzero; probe succeeds; expected codec/container; dimensions and aspect ratio match; duration within approved tolerance; required audio stream present; expected scenes/assets represented; no fatal decode errors; no missing media; no prohibited black/frozen/corrupt intervals under configured thresholds; output stored privately and checksum recorded. Audio loudness/true peak checks apply where mastering pipeline supports them. Warnings do not silently become passes.

## 17.11 Delivery
Only QA-passed output can enter completed state. Show MP4 preview, dimensions, duration, file size, QA summary and download. Download requires owner permission and a short-lived access mechanism. Preserve project/revision/render history. Failed generation keeps the approved plan and source assets for retry. Retention, expiry and deletion follow published policy.

# 18. AI Provider Requirements

## 18.1 Central AI Provider Gateway
A server-side gateway MUST own provider selection, key custody, task policy, usage metering, budget checks, timeout, retries, circuit breakers, fallback and audit. Frontend clients cannot submit provider credentials or force arbitrary models. Provider/model allowlists are controlled server-side.

## 18.2 Task routing policy
| Task | Preferred class | Policy |
|---|---|---|
| Titles, tags, metadata, simple rewrite, summaries, classification, formatting | Economy | Low-cost model if quality/schema tests pass |
| Complete scripts, complex storytelling, complex scene JSON, production planning, advanced repair | Premium Anthropic class | Use only when task quality warrants cost |
| Exact counting, calculations, formatting, schema validation, deterministic transformations | Deterministic code | Do not spend model tokens |
| Transcription/forced alignment | Approved speech provider/tool | Separate from LLM routing |
| Voice generation | ElevenLabs if enabled | Separate voice metering and compatibility |
| Image generation | OPEN | No provider may be assumed; approve provider and rights policy before integration |

## 18.3 Routing inputs
Task category, complexity, required quality, structured output/schema, context length, provider capability, latency, token cost, availability, rate limits, user credits, account limits and global spend limits.

## 18.4 Economy and premium
Economy tasks MUST NOT be sent to expensive premium models by default. Premium routing must be justified by a task policy and measured quality. Provider and model IDs are versioned configuration. Do not promise a specific free model or free token quota as a durable production dependency.

## 18.5 Anthropic
Anthropic API is a customer-facing provider option for complex scripts, storytelling, scene JSON and production planning when enabled. API costs are distinct from internal Claude Code development expenses. Model availability, rate limits, pricing and terms must be verified before launch; no model name or pricing is locked by this PRD.

## 18.6 Other providers
Transcription, image, analytics or media services are not integrated merely because they appear in historical discussion. Each requires an approved provider record: purpose, data sent, region/retention, price, DPA/terms, key custody, failure mode, security review and tests. ElevenLabs is the established voice provider candidate; exact plan/features remain subject to current vendor capability checks.

## 18.7 Quality-preserving fallback
Primary → approved equivalent-quality fallback only. No silent downgrade. If no equivalent-quality route exists, pause, explain and offer retry later or explicit user-approved lower quality. Provider health checks, timeout, retry cap, circuit breaker, idempotency and uncertain-request reconciliation are mandatory. Usage reconciliation must compare FRAMORA records with provider-reported usage where available.

## 18.8 Provider security
Server-side keys only; encrypted secret storage with managed key provider; least-privilege access; rotation; provider allowlist; spend limits; usage logs; emergency kill switches; no secrets in browser bundle, logs, error responses or analytics.

# 19. Model Routing and Fallback

**AI-001:** Every model request MUST include tenant, project, task, provider/model policy version, request ID, idempotency key, usage estimate, budget decision and output validation result.  
**AI-002:** Routing MUST check user credit reservation and global/provider budget before dispatch.  
**AI-003:** Structured outputs MUST pass schema validation and semantic invariants before persistence/use.  
**AI-004:** Retry only transient failures; do not retry invalid input, policy denial or deterministic schema errors blindly.  
**AI-005:** Provider timeouts and ambiguous responses MUST be reconciled before resubmission to avoid duplicate cost.  
**AI-006:** Premium failures MUST not silently route to lower-quality models.  
**AI-007:** Record input/output/cached tokens where supplied, model ID, latency, provider request ID and estimated/actual cost.  
**AI-008:** Kill switch must stop new requests for a provider/task without corrupting in-flight state.

# 20. Voice Generation Requirements

**VOICE-001:** User can choose upload voiceover or an available provider voice path.  
**VOICE-002:** Automatic voice recommendation is a suggestion; user can inspect/change selection.  
**VOICE-003:** Manual selection exposes only currently supported voice/language/configuration combinations.  
**VOICE-004:** Provider-generated audio is stored as a private asset with provenance and usage record.  
**VOICE-005:** Audio is probed and normalized to an internal working format; original retained.  
**VOICE-006:** Unsupported language/voice combination is blocked before provider charge.  
**VOICE-007:** Failed/ambiguous requests are reconciled before retry; duplicate provider calls must not create duplicate credit consumption.  
**VOICE-008:** Voice cloning or user voice replication is not included unless separately approved with consent, rights, identity verification and provider-policy review.

# 21. Billing and Subscription Requirements

## 21.1 Billing model
Confirmed direction: **subscription + monthly generation credits + optional purchased top-up credits**. Exact plans, prices, included credits, billing intervals, payment processor, tax handling, currency presentation and refund terms are OPEN. Do not invent final prices.

## 21.2 Subscription lifecycle
Plan catalog → checkout → verified payment webhook → subscription active → monthly credit lot allocation → renewal or payment failure → grace/suspension policy → cancellation/expiry. Every transition must be idempotent and auditable. Customer-facing entitlements must be computed server-side.

## 21.3 Required behavior
- BILL-001: Plans define interval, currency, price, included credits, limits, supported features and effective dates.
- BILL-002: Monthly credits are a separate lot from purchased top-ups.
- BILL-003: Consume monthly credits first, then eligible purchased lots (earliest-expiring first if expiry policy is approved).
- BILL-004: Reserve estimated credits before expensive work.
- BILL-005: Settle actual metered usage after completion.
- BILL-006: Release reservation or issue policy-compliant refund for eligible failure/cancellation.
- BILL-007: Use immutable credit ledger entries; do not directly overwrite balance.
- BILL-008: Database transaction/locking prevents double spend and negative balances.
- BILL-009: Every operation uses an idempotency key.
- BILL-010: Payment webhook signature, timestamp/replay checks, event deduplication and reconciliation are mandatory.
- BILL-011: Refunds, disputes, chargebacks, renewal failures and cancellation are recorded.
- BILL-012: Billing history and receipts/invoices are accessible where legally/provider required.
- BILL-013: Never treat unspent customer credits as earned revenue or profit.
- BILL-014: No paid public launch until checkout, webhook, refunds, taxes/legal disclosures and support are tested.

## 21.4 Credit lot policy
Monthly subscription credits are allocated per billing period and stored in distinct lots with start/end/expiry. Purchased top-up lots are stored separately. Consumption order: eligible monthly credits first, then purchased credits. Expiry/refund/transfer rules must be published before sale. Top-ups do not silently renew. A reservation has reserved, settled, released or refunded state; each transition is idempotent and append-only.

# 22. Credit Accounting

The credit ledger is authoritative. A displayed balance is a derived view.

**Reservation flow**
1. Estimate cost from task, duration, output settings and provider/render rates.
2. Transactionally lock/validate eligible lots and available balance.
3. Create reservation and immutable ledger event.
4. Dispatch only after reservation commits.
5. Record actual usage and cost from providers/workers.
6. Settle actual credits; release unused reservation.
7. If failed, apply published failure policy based on incurred cost; do not automatically refund provider costs that were genuinely incurred unless policy says so.
8. Reconcile delayed/uncertain provider results before retry.

Concurrency: use database transaction/serializable or equivalent locking, unique idempotency constraints and invariant checks. Two concurrent requests cannot spend the same credits. Negative balance is a hard invariant violation and alert.

# 23. Unit Economics Requirements

Track actual/estimated cost per task, output and customer:
- Subscription revenue and top-up revenue.
- Anthropic and other LLM input/output/cached tokens.
- ElevenLabs characters/audio duration and provider charges.
- Transcription/alignment cost.
- Image cost if an approved provider is later added.
- Render CPU/GPU/memory time, worker class and retry cost.
- Storage GB-month, requests, egress/bandwidth.
- Payment fees, refunds, chargebacks.
- Failed requests and retries.
- Support and operational allocation.

**Required unit calculations:** one script generation; one scene-plan request; one voiceover; one short video; one long-form video; one complete production; one active subscriber per billing period.

For each, report estimate, provider-reported actual, infrastructure allocation, failure/retry overhead and realized revenue. Distinguish gross margin from contribution margin and cash flow. Unspent credits are liabilities/contractual obligations under the applicable accounting policy, not profit.

**Pricing recommendation (not approved):** price by predictable production capacity/credits with clear included usage and top-up option; avoid unlimited plans. Run cohort and worst-case usage simulations before setting prices. Price values remain OPEN.

# 24. UX and Design Requirements

- UX-001: Chat-first workspace is the primary creation surface.
- UX-002: Warm-cream established palette, existing logo and light-only design.
- UX-003: Approved violet accent `#6244C5`; validate contrast against WCAG 2.2 AA.
- UX-004: One transforming sidebar; collapsed is icon-only, expanded uses labels.
- UX-005: Project context and active revision remain visible.
- UX-006: Contextual controls for attachments, style, voice, scenes, timeline and review.
- UX-007: Show understandable stages (“Preparing scenes”, “Review your storyboard”, “Rendering”, “Checking video”) rather than raw queue/worker details.
- UX-008: Distinguish estimate, in-progress, success, warning and failure states.
- UX-009: No fake progress, fabricated completion or success before backend confirmation.
- UX-010: All core flows keyboard accessible, labeled and screen-reader understandable.
- UX-011: Responsive desktop/tablet/mobile behavior; professional timeline editing may require a desktop-width layout with clear mobile review mode.
- UX-012: Empty, loading, error, retry, permission and offline states must be designed.
- UX-013: Confirmation required for destructive actions, costly generation and approval.
- UX-014: User can see estimated credit impact before paid generation.

# 25. Account and Project Management

Registration, login, logout, recovery, verification, security settings, profile, preferences, project create/edit/archive/delete, assets, production history, outputs, billing, credit balance and account deletion must be supported according to verified role/entitlement.

Projects belong to one tenant in v1. Shared/team access is excluded. Project deletion must handle dependent assets, jobs and outputs with explicit confirmation and retention policy. Account deletion must revoke sessions, disable future processing, schedule deletion of eligible data and preserve only legally required billing/audit records under disclosed retention.

# 26. Data and Privacy Requirements

**DATA-001:** Tenant ID/owner scope is enforced on every query and object operation.  
**DATA-002:** Private source assets, transcripts, references, storyboards, timeline revisions and outputs are not public.  
**DATA-003:** Provider data minimization: send only task-required content; disclose provider/subprocessor processing and retention.  
**DATA-004:** No training use of user content unless an explicit, separate, informed opt-in and legal basis are established.  
**DATA-005:** Store source and derived assets distinctly with provenance.  
**DATA-006:** Retention and deletion periods are defined and published before public launch.  
**DATA-007:** Data export/deletion workflows are authenticated and auditable.  
**DATA-008:** Rights confirmation required for uploaded reference video, music, logos, characters and other third-party content.  
**DATA-009:** Reference analysis may extract general style characteristics but must not automatically reproduce protected characters, logos, footage or music.  
**DATA-010:** Privacy notice, terms, cookie/analytics notice and subprocessor disclosures are launch dependencies for relevant jurisdictions.

# 27. Security Requirements

Baseline: OWASP ASVS Level 2 target, plus stronger controls for admin, tenant isolation, package intake and render workers. This is a verification target, not a certification claim.

- SEC-001 Authentication: secure password hashing, verified identity, session lifecycle, rate limits, recovery and MFA for admins.
- SEC-002 Authorization: server-side role/ownership checks on every protected operation.
- SEC-003 Tenant isolation: cross-tenant tests for every resource type and signed URL.
- SEC-004 CSRF: enforce a tested CSRF strategy for cookie-authenticated mutations.
- SEC-005 XSS: contextual output encoding, safe rich text, CSP and no unsafe dynamic HTML.
- SEC-006 SQL injection: parameterized queries and strict input schemas.
- SEC-007 Uploads: allowlisted types, signature validation, size/duration limits, malware scanning strategy, generated names, quarantine.
- SEC-008 Archive safety: reject traversal, absolute paths, symlinks, device entries, nested archives and decompression bombs.
- SEC-009 Package execution: no untrusted package execution on API server; isolated sandbox with no production secrets, limited network, CPU/memory/disk/time quotas.
- SEC-010 Worker: separate identity/process/container, least privilege, no inherited API secrets, egress controls and cleanup.
- SEC-011 Secrets: managed encryption key provider, rotation, access audit and no client exposure.
- SEC-012 Payment: hosted/tokenized checkout where possible; signed webhooks, replay protection, idempotency and reconciliation.
- SEC-013 Prompt injection: treat scripts, references, package docs and uploaded content as untrusted; model output cannot grant privileges or execute commands.
- SEC-014 Audit: immutable/protected admin, billing, auth, style publication and security events.
- SEC-015 Abuse: per-user/IP limits, quotas, concurrency caps, spend controls and emergency kill switches.
- SEC-016 Errors: no stack traces, filesystem paths, SQL, provider secrets or internal exception messages to clients.
- SEC-017 Backup: encryption, owner-only access, tested restore, retention and deletion.
- SEC-018 Incident response: incident roles, notification/legal assessment and evidence preservation.
- SEC-019 Security tests: SAST/dependency review, API authorization, IDOR/BOLA, CSRF, XSS, SSRF, upload/archive, worker isolation, rate limit and payment webhook tests.
- SEC-020 Release gate: no unresolved critical vulnerability; high severity blocks by default; exceptions require documented risk owner, mitigation and explicit approval.

**Known source-snapshot risks:** plaintext MFA secret remains; secure MFA key provider and end-to-end integration are blocked; recovery/bootstrap and OTP replay prevention are incomplete; email verification delivery/enforcement is missing; style lifecycle publication transitions have a critical finding; reference PATCH ownership validation has a high finding; media subprocess inherits process environment; reference analysis may disclose exception text; dedicated CSRF enforcement was not found; boot script may terminate unrelated port owners. See `PRD_LAUNCH_READINESS.md`. The findings are preliminary and not a complete penetration test.

# 28. Non-Functional Requirements

Targets below are proposed test objectives, not existing guarantees. Establish baselines with load tests before promising SLOs.

| ID | Area | Proposed v1 acceptance target | Verification |
|---|---|---|---|
| NFR-001 | API latency | p95 <= 500 ms for ordinary non-render API requests at agreed test load, excluding provider calls | Load test |
| NFR-002 | API availability | Initial target 99.5% monthly only after monitoring/infra support | 30-day telemetry; no claim before |
| NFR-003 | Queue visibility | Job state update visible within 5 seconds of persisted state change under test load | Integration test |
| NFR-004 | Reliability | No duplicate charge/output for repeated idempotent request | Concurrency/replay tests |
| NFR-005 | Render success | Establish baseline by supported format/style; publish measured rate | Render matrix |
| NFR-006 | Upload | Enforce documented max size/duration and resumability decision | Boundary tests |
| NFR-007 | Security | ASVS L2 verification target; critical 0, high 0 by default | Independent review |
| NFR-008 | Recovery | RPO/RTO approved and restore drill passed before launch | Restore test |
| NFR-009 | Accessibility | WCAG 2.2 AA target for primary journeys | Automated + manual audit |
| NFR-010 | Browser | Current and previous major Chrome, Edge, Firefox, Safari where supported | Browser matrix |
| NFR-011 | Scale | Capacity expressed as concurrent jobs, active users, queue latency and cost; 100K registered users is long-term, not concurrency | Load/capacity test |
| NFR-012 | Maintainability | Versioned API/schema/renderer contracts and automated tests for critical workflows | CI review |
| NFR-013 | Data integrity | No orphaned billing reservations/jobs/assets after injected failures | Fault-injection tests |
| NFR-014 | Observability | Correlated request/job/provider IDs, metrics, structured logs and alerts | Ops exercise |

Do not publish uptime, concurrency or completion-time guarantees until evidence supports them.

# 29. Notifications and Support

**SHOULD** in-app notifications for generation completion/failure, low balance, credit consumption, payment failure, renewal/cancellation and important account security events. Email notifications are conditional on an approved delivery provider, verified domain, templates, unsubscribe/mandatory-security classification and delivery monitoring.

Support must provide a user-visible case/reference ID, safe diagnostics, refund/credit review workflow, escalation for security/privacy/payment incidents and published response expectations. Do not expose internal stack traces or worker logs to ordinary users.

# 30. Analytics and Metrics

Analytics must be privacy-minimized and must not contain scripts, audio, prompts, secrets or raw media unless separately approved.

| Event | Key properties | Decision supported |
|---|---|---|
| `signup_completed` | user cohort, acquisition source (if consented) | Acquisition/activation |
| `email_verified` | elapsed time, delivery status | Identity funnel |
| `project_created` | project type, output ratio | Activation |
| `script_submitted` | input type, target length bucket | Workflow usage |
| `voice_selected` | upload/provider, supported language code | Voice funnel |
| `scene_plan_created` | scene count, plan version, duration bucket | Planning quality |
| `preproduction_approved` | revision, warnings count, elapsed time | Approval friction |
| `render_requested` | style version, ratio, estimated credits | Demand/cost |
| `render_completed` | duration, QA status, actual credits | Reliability |
| `render_failed` | safe failure category, retryable | Reliability/support |
| `download_completed` | output size bucket | Delivered value |
| `credit_reserved` | amount, lot type, task | Credit controls |
| `credit_settled` | actual amount, variance | Cost/reconciliation |
| `subscription_started` | plan ID, billing interval | Monetization |
| `subscription_cancelled` | reason category | Churn |
| `support_case_created` | category, severity | Customer experience |

Core metrics: registration conversion, activation, first project, first successful video, approval rate, render completion/QA pass, render duration, credit consumption, subscription conversion, MRR, churn, CAC, LTV, gross/contribution margin, provider cost per generation and support volume. Define metric formula, cohort window and source of truth before reporting.

# 31. Error Handling and Edge Cases

| Scenario | Detection / response | Retry | Credit treatment | Observability |
|---|---|---|---|---|
| AI provider unavailable | Health/circuit breaker; explain temporary unavailability | Bounded retry or approved equivalent fallback | Reservation held/released by actual usage | Provider error/latency |
| Anthropic rate limit | 429 classification and retry-after | Respect provider limit; no retry storm | No duplicate settlement | Rate-limit metric |
| ElevenLabs unavailable | Voice task blocked; preserve text/audio input | Retry after recovery; no silent alternate voice | Reconcile uncertain request | Provider request ID |
| Insufficient credits | Preflight rejects before expensive dispatch | User top-up/plan action | No reservation | Rejection count |
| Payment failure | Mark payment pending/failed; apply disclosed grace policy | Provider retry/webhook reconciliation | No false credit allocation | Payment event |
| Duplicate webhook | Unique provider event ID | Acknowledge idempotently | One ledger effect only | Duplicate event metric |
| Network interruption | Client reconnects and fetches persisted state | Idempotent resubmit only | No duplicate charge | Request correlation |
| Upload interrupted | Partial object quarantine/cleanup | Resume only if supported; otherwise restart | No generation charge | Upload failure |
| Unsupported/corrupt file | Signature/probe validation | No | No charge | Validation category |
| Invalid script | Schema/size/content validation | User edits | No charge unless policy says otherwise | Safe validation event |
| Invalid scene JSON | Schema/semantic validation | Repair bounded; preserve last valid plan | No render charge | Model output failure |
| Missing asset | Preflight blocks approval/render | User replace/reupload | Release reservation | Asset ID |
| Scene planning failure | Preserve source/revision; explain | Bounded idempotent retry | Refund/release unused reservation | Provider/job status |
| User edits after approval | Revision hash mismatch | Re-approve | No render until approval | Stale approval event |
| Worker crash | Lease/heartbeat expiry | Safe retry with idempotency | Reconcile actual work | Worker/job ID |
| Render timeout | Enforce resource/time budget | Retry only if classified safe | Charge actual consumed work per policy | Timeout/worker metrics |
| Worker resources exhausted | Admission control | Queue/defer or fail gracefully | No duplicate charge | Capacity metric |
| Audio sync failure | Timing tolerance QA | Re-align/edit/re-render | Apply failure policy | Sync deviation |
| QA failure | Blocking checks fail; no completion | Fix/retry from approved revision after reapproval if changed | Refund/release per policy | QA report |
| Download expired | Signed URL expiry | Issue new authorized URL | No charge | Download event |
| User cancellation | State machine and worker signal | No | Settle actual usage/refund remainder | Cancellation |
| Duplicate generation | Idempotency key and unique constraint | Return existing job | One reservation | Duplicate request |
| Concurrent credit spending | Transaction/lock invariant | Reject second request or retry transaction | Never negative | Ledger conflict |
| Storage quota exceeded | Preflight quota | User cleanup/upgrade | No render dispatch | Quota event |

Every error response must have a stable safe code, user message, retryability flag, support reference and correlation ID. Internal diagnostics remain private.

# 32. Integration Requirements

| Integration | Purpose | Status in evidence | Launch condition |
|---|---|---|---|
| Anthropic API | Complex scripts/planning | Basic adapter exists; policy/routing not complete | Key custody, limits, schema tests, cost metering |
| Economy LLM provider(s) | Low-complexity tasks | No production gateway verified | Approve provider/model and quality tests |
| ElevenLabs | Voice generation | Established intended provider; current integration not proven | Test account, supported matrix, metering, failure tests |
| Speech-to-text | Transcript | No production integration confirmed | Select provider/tool, privacy/cost review |
| Forced aligner | Word timing | Partial code path; actual verified setup uncertain | Inspect supplied setup; isolated tests |
| Renderer | Code-driven animation/encode | Bundled reference engine documented; separate studio kit missing | Inspect and reuse supplied renderer; isolated render matrix |
| FFmpeg/Python | Media processing/render | Present in current architecture | Pinned versions, isolated worker and security review |
| Payment processor | Subscription/top-up | No payment integration in snapshot | Select processor, legal/tax/webhook/refund tests |
| Email provider | Verification/notifications | Not configured | Select provider, domain/DNS, delivery/security tests |
| Object storage | Private scalable media | Local filesystem currently | Choose and test private object store before production |
| PostgreSQL/managed DB | Production relational data | SQLite currently | Migration plan, tenant/RLS strategy, restore and migration tests |
| Queue infrastructure | Durable async work | SQLite-backed in-process worker | Isolated workers, durable queue/outbox, recovery tests |

Do not silently substitute a provider or infrastructure service. Every integration decision requires approval, cost, privacy and operational review.

# 33. Release Scope

**Release recommendation:** conditional limited public release only if all mandatory gates pass. Otherwise launch a controlled invite-only beta on/after target date and defer public paid launch.

| Scope group | Requirement |
|---|---|
| Public-launch MUST | Secure identity, projects, private media, supported script/voice path, structured scenes, storyboard, style selection, approval gate, cloud render, QA, MP4 delivery, usage ledger, monitoring |
| Launch-blocking security | Admin MFA/recovery/key custody, email verification enforcement, tenant isolation, CSRF, upload/worker safety, secrets, audit, incident response |
| Commercial launch blockers | Pricing approval, payment processor, webhook idempotency, credit ledger, refund/cancellation, tax/legal notices, customer support |
| Important post-launch | richer timeline, advanced AI edit operations, reference intelligence, deeper analytics |
| Deferred | teams, marketplace, API, local render, desktop agent, advanced effects |

# 34. Launch Roadmap

The schedule below is a **risk-based plan**, not a claim of available capacity. It assumes dedicated execution, fast owner decisions and no major vendor/legal delay. The 2026-11-24 to 2027-01-01 window is exceptionally compressed.

| Window | Milestone | Exit evidence |
|---|---|---|
| Nov 24–26, 2026 | Scope/decision freeze; inventory renderer/setup and security blockers | Owner-approved MUST scope; renderer availability report; dependency register |
| Nov 27–Dec 3 | Identity, tenant isolation, storage and admin security remediation | Reviewed threat model; auth/MFA/email verification tests; cross-tenant tests |
| Dec 4–10 | Production workflow: script/voice/scene/storyboard and server approval | End-to-end plan revision and stale-approval rejection tests |
| Dec 11–17 | Worker/render/QA and private delivery | Isolated render matrix; output QA; worker failure/retry tests |
| Dec 18–21 | Billing/credits/provider cost controls | Payment sandbox, webhook replay tests, immutable ledger and reconciliation |
| Dec 22–24 | Feature freeze and functional QA | Critical journeys pass; no unapproved scope additions |
| Dec 25–27 | Independent security review, restore drill, load/failure testing | Signed reports; all critical fixed; high findings resolved or release blocked |
| Dec 28–29 | Code freeze, production rehearsal and rollback | Deployment checklist, backups, rollback rehearsal, alerts |
| Dec 30–31 | Go/no-go review | Owner sign-off, support readiness, known-risk register |
| Jan 1, 2027 | Public launch only if gates pass | Monitoring active, rollback owner available |

**Schedule reality:** if payment, secure admin MFA, independent review, renderer inspection or restore testing cannot pass in time, do not waive them. Launch controlled beta without paid checkout only if the security and privacy gates for beta are independently satisfied; otherwise delay launch.

# 35. Acceptance Criteria

## 35.1 Core workflow Given/When/Then

**AC-001 — Production plan**
- Given an authenticated verified user owns a project and provides valid supported script/audio,
- When the user requests production planning,
- Then FRAMORA stores a versioned schema-valid plan with scene IDs, narration mapping, durations, style/version, assets and validation warnings,
- And the user can edit it before approval.

**AC-002 — Approval enforcement**
- Given plan revision R is approved,
- When any render-affecting field changes to revision R+1,
- Then approval for R is stale,
- And render creation for R+1 is rejected until an authorized user approves R+1.

**AC-003 — Unauthorized render**
- Given a user does not own the project or cannot approve it,
- When that user submits a render request,
- Then the server rejects it without leaking project existence or reserving credits.

**AC-004 — Render completion**
- Given a valid approval and reserved credits,
- When a worker renders the approved revision,
- Then status remains non-complete until probe, required QA and private persistence pass,
- And only then is download access granted.

**AC-005 — Retry**
- Given the client repeats a render request with the same idempotency key,
- When the first job exists,
- Then the API returns the same logical job/reservation and does not double-charge.

**AC-006 — Credit concurrency**
- Given a balance smaller than the combined cost of two simultaneous jobs,
- When both requests attempt reservation,
- Then at most one reservation succeeds and the ledger never becomes negative.

**AC-007 — Provider fallback**
- Given the premium provider fails,
- When an approved equivalent-quality fallback exists,
- Then the policy may route to it and records the route; otherwise the user is informed and no silent downgrade occurs.

**AC-008 — Tenant isolation**
- Given user A owns a private project and output,
- When user B requests the project, asset, job, reference, transcript or output by guessed ID or URL,
- Then access is denied consistently and no metadata or bytes are disclosed.

**AC-009 — Style verification**
- Given a style candidate has not passed isolated verification,
- When an admin attempts to publish it,
- Then the server rejects the transition and records the attempt.

**AC-010 — QA failure**
- Given a render output fails a blocking QA check,
- When the worker finalizes,
- Then job cannot become completed and no download is exposed.

## 35.2 Release-level acceptance
All v1 MUST features have linked tests; build and regression suite pass; security findings reviewed; no unresolved critical and no high by default; payment/provider/credit reconciliation tested if paid launch; backups restored successfully; monitoring and incident response operational; customer terms/privacy/support ready. Untested requirements remain NOT VERIFIED.

# 36. QA and Testing Requirements

- Unit: deterministic counters, schema validation, credit calculations, timebase conversion, state transitions, idempotency and permission helpers.
- Integration: auth, project ownership, upload validation, provider adapters, approval gate, render job, storage, webhook and ledger.
- End-to-end: signup/verification → project → script/audio → scene plan → approval → render → QA → download.
- Security: OWASP ASVS L2 target, IDOR/BOLA, tenant isolation, CSRF, XSS, SQL injection, SSRF, upload/archive traversal, prompt injection, secrets, worker isolation, rate limits, webhook replay.
- Rendering: supported style × ratio × duration × asset matrix; corrupt/missing inputs; worker crash; timeout; cancellation; retry; QA fail.
- Accessibility: keyboard, focus, labels, contrast, zoom, screen-reader semantics.
- Browser: supported browser matrix.
- Load: concurrent users, uploads, queued jobs, workers, provider rate limits, DB pool/locks, object storage and egress.
- Restore: encrypted backup, restore to isolated environment, integrity checks and recovery time.
- Manual UX: first-use comprehension, preproduction approval, retry and cost transparency.

Historical test results are not current verification. Run all tests in the actual release environment and attach dated logs/artifacts.

# 37. Production Readiness Checklist

- [ ] Owner approves PRD scope and open decisions.
- [ ] Exact renderer package/setup located, inspected and licensed.
- [ ] No unsupported renderer capability exposed.
- [ ] Admin secure bootstrap/recovery/MFA and encrypted key custody verified.
- [ ] Email verification delivery and enforcement verified.
- [ ] Tenant isolation tests pass for every private resource.
- [ ] CSRF and session security tests pass.
- [ ] B-01 style lifecycle finding fixed and tested.
- [ ] B-02 reference asset ownership validation fixed and tested.
- [ ] C-01 subprocess environment restricted and tested.
- [ ] C-02 error disclosure fixed and tested.
- [ ] D-01 boot script safe or removed from release procedure.
- [ ] Package and render worker isolation verified.
- [ ] Provider secrets managed and rotated.
- [ ] Payment processor/legal/tax/refund/support ready if paid.
- [ ] Credit ledger concurrency/idempotency/reconciliation pass.
- [ ] Output QA and private download authorization pass.
- [ ] Monitoring, alerting and kill switches operational.
- [ ] Backup permissions, encryption and restore drill pass.
- [ ] Incident response tabletop completed.
- [ ] Independent security review completed; critical=0, high=0 by default.
- [ ] Load/failure test supports published capacity.
- [ ] Terms, privacy, retention and subprocessor disclosures approved.
- [ ] Rollback and launch-day staffing confirmed.

# 38. Risks and Mitigations

| Risk | Impact | Mitigation | Launch effect |
|---|---|---|---|
| January deadline compressed | Incomplete/unsafe release | Freeze scope; conditional launch; beta fallback | High |
| Renderer setup missing | Cannot prove core render path | Locate supplied package; inspect; no rewrite | Blocker |
| MFA/security gaps | Account takeover/admin compromise | Remediate and independently verify | Blocker |
| Local SQLite/filesystem architecture | Availability/scale/data durability limits | Approve production DB/storage/worker architecture and migration | Blocker for public multi-tenant paid scale |
| Payment absent | Cannot safely monetize subscriptions | Select processor and complete webhook/ledger/legal tests | Blocker for paid launch |
| Voice/transcription uncertainty | Workflow failures/cost | Validate provider matrix and fallback | Block supported modes |
| Scope creep into full NLE | Delays core workflow | Ship bounded verified editing only | Scope control |
| AI provider cost variance | Negative margin | Budgets, reservations, caps, route policy | Block paid usage without controls |
| Rights/privacy in reference uploads | Legal/reputation risk | Rights confirmation, retention and data minimization | Limit feature |
| 100K-user assumption | Capacity overclaim | Load-test actual concurrent workloads | No capacity claim |
| Archive lacks Git history | Change provenance uncertainty | Establish reviewed repository/branch before implementation | Process risk |

# 39. Assumptions and Open Decisions

The authoritative decision register is `PRD_DECISION_REGISTER.md`. Key unresolved launch decisions:
1. Exact plan prices, included credits, top-up prices and billing intervals.
2. Payment processor, tax/currency strategy and refund/cancellation policy.
3. Production database, object storage, queue and deployment providers.
4. Whether Supabase Auth/PostgreSQL/RLS is approved as target identity/data architecture.
5. Exact renderer setup archive and supported style/ratio matrix.
6. Approved transcription and forced-alignment provider/tool.
7. Exact ElevenLabs plan, supported voice/language matrix and cost policy.
8. Whether reference analysis is public launch or beta-only.
9. Bounded editor capability set and timeline UX acceptance.
10. Retention, deletion and backup policies.
11. Legal terms, privacy/subprocessor and rights policy.
12. Whether Jan 1 is public paid launch or controlled beta if gates remain open.

# 40. Deferred Features

FRM-042 team collaboration; FRM-043 public style marketplace; FRM-044 public API/webhooks; FRM-045 local rendering/desktop agent; FRM-046 advanced production analytics; FRM-047 additional language/export combinations until validated; advanced NLE capabilities; user executable plugins; unlimited plans; unsupported AI video generation.

# 41. Glossary

- **Approval gate:** Server-enforced authorization bound to an immutable production-plan revision.
- **Animation style:** Versioned, admin-governed set of renderer capabilities/configuration.
- **Credit lot:** A bucket of credits with source, allocation, expiry and balance.
- **Credit reservation:** Temporary hold before expensive processing.
- **Deterministic rendering:** Code-driven generation from explicit inputs and versioned renderer, not AI text-to-video.
- **Forced alignment:** Mapping transcript tokens to audio timestamps.
- **Idempotency:** Repeating the same logical request does not duplicate its side effects.
- **MFA:** Multi-factor authentication.
- **Non-destructive editing:** Source media remains unchanged; edits are stored as metadata/revisions.
- **Plan revision:** Immutable version of the structured production plan.
- **QA:** Output validation and quality checks.
- **Tenant isolation:** One customer cannot access another customer's private resources.
- **Verified style:** Exact immutable style/package/renderer combination passed isolated tests and QA.
- **Worker:** Isolated background process for media/render tasks.

# 42. Final v1.0 Product Scope Baseline

FRAMORA v1.0 is a chat-first, light-only, cloud-rendered video production studio. It accepts supported ideas/scripts/audio/media; assists with writing and production planning; supports an approved voice path; creates a versioned scene/storyboard plan; exposes only eligible verified styles; requires explicit server-enforced approval; renders asynchronously using inspected code-driven tools; validates the actual output; and delivers a private MP4 with usage accounting.

The product does not promise unrestricted AI video generation, local rendering, desktop agents, unlimited usage, full professional NLE parity, perfect synchronization, perfect AI output or 100K concurrent-user capacity.

**Release status on this evidence baseline: NOT READY / CONDITIONAL.** The date is a target, not permission to bypass requirements. If critical security, renderer, QA, billing or operational gates are not satisfied, the correct outcome is controlled beta or delayed public launch—not a false production-ready declaration.

---

# Appendix A — Complete Decision Register


**Baseline date:** 2026-11-24  
**Purpose:** Separate owner-confirmed decisions from evidence, recommendations and unresolved approvals.  
**Status vocabulary:** CONFIRMED, CURRENT EVIDENCE, PROPOSED, OPEN, BLOCKING.

## 1. Confirmed product decisions

| ID | Decision | Status | Source / evidence | Notes |
|---|---|---|---|---|
| DEC-001 | Product name is FRAMORA | CONFIRMED | `docs/BRAND_NAMING_DECISION.md`, `AGENTS.md`, README | VISTOON is former name; retain internal IDs/paths for compatibility |
| DEC-002 | Tagline is “Where Ideas Become Motion.” | CONFIRMED | Brand docs and project context | |
| DEC-003 | Product is chat-first | CONFIRMED | Frontend master prompts, feature plan | Conversation is primary workspace |
| DEC-004 | Preserve existing logo/identity | CONFIRMED | Current PRD instruction | No redesign without approval |
| DEC-005 | Warm-cream/light-only UI | CONFIRMED | Current PRD instruction and design docs | No dark mode |
| DEC-006 | One transforming sidebar | CONFIRMED | Current PRD instruction | Icon-only collapsed; labeled expanded |
| DEC-007 | Hide technical background jobs from ordinary users | CONFIRMED | Frontend prompts | Communicate understandable production stages |
| DEC-008 | Cloud rendering only in MVP | CONFIRMED | Product plan / production-readiness plan | No local rendering/desktop agent |
| DEC-009 | No AI video-generation models/text-to-video APIs as core renderer | CONFIRMED | Product plan | AI assists; code-driven tools render |
| DEC-010 | Reuse/inspect supplied pre-built renderer | CONFIRMED | Product plan | Never rebuild renderer from scratch |
| DEC-011 | Admin-only skill/setup uploads and publishing | CONFIRMED | Features planning and project requirements | |
| DEC-012 | Never execute untrusted packages on API server | CONFIRMED | Security plan and project instructions | Isolated sandbox required for executable tests |
| DEC-013 | Style VERIFIED only after successful isolated test | CONFIRMED | Product requirements | Sample video alone is not proof |
| DEC-014 | Render COMPLETE only after output validation and QA | CONFIRMED | Product requirements | |
| DEC-015 | Strict private project/asset/output isolation | CONFIRMED | Product requirements/security plan | |
| DEC-016 | Mandatory production workflow with pre-render approval | CONFIRMED | Current prompt | Server-enforced; stale approval invalidated |
| DEC-017 | Hybrid billing direction: subscription + monthly credits + optional top-ups | CONFIRMED | Prior project context and current prompt | Exact prices/plan mechanics not approved |
| DEC-018 | Economy vs premium task routing | CONFIRMED | Current prompt and prior provider discussions | Premium Anthropic for complex tasks; deterministic code for predictable tasks |
| DEC-019 | Anthropic API is intended for customer-facing complex writing/planning | CONFIRMED | Current prompt | Internal Claude Code cost is separate |
| DEC-020 | ElevenLabs is intended voice provider | CONFIRMED | Current prompt and project context | Specific voices/languages/features must be verified |
| DEC-021 | Global market, including India and international customers | CONFIRMED | Product identity | |
| DEC-022 | Launch target is 2027-01-01 | CONFIRMED TARGET | Current prompt | Target date, not guaranteed readiness |
| DEC-023 | 100K registered users is a long-term goal, not concurrency | CONFIRMED | Current prompt | No capacity claim without load tests |
| DEC-024 | No unlimited generation absent proven unit economics | CONFIRMED | Current prompt | |
| DEC-025 | User's existing project work must be preserved | CONFIRMED | Project instructions | No greenfield rewrite |

## 2. Current implementation evidence (not product approvals)

| ID | Evidence | Status | Source |
|---|---|---|---|
| EVD-001 | Frontend is Vite + React 19 + TypeScript + Tailwind | CURRENT EVIDENCE | `vistoon/README.md`, `package.json`, inspected source |
| EVD-002 | Backend is Express + Zod + better-sqlite3 | CURRENT EVIDENCE | README, `server/` source |
| EVD-003 | SQLite DB and local filesystem storage are used | CURRENT EVIDENCE | `server/db.ts`, README |
| EVD-004 | Durable SQLite-backed worker runs in current app architecture | CURRENT EVIDENCE | README and worker source |
| EVD-005 | Bundled renderer reference is `vistoon-demo-kit@0.1.0`, Python/Pillow + FFmpeg | DOCUMENTED/CURRENT SOURCE | README and engine source |
| EVD-006 | Separate `studio-kit.zip` mentioned in project docs was not present in inspected upload set | OPEN / MISSING INPUT | README and supplied files |
| EVD-007 | Basic OpenAI/Anthropic adapter exists; central routing policy not verified | PARTIAL | `server/llm.ts` |
| EVD-008 | No payment integration is present in supplied snapshot | CURRENT EVIDENCE | package/routes/source inspection |
| EVD-009 | Production startup is deliberately blocked | CURRENT EVIDENCE | README, `server/index.ts`, security docs |
| EVD-010 | Legacy seeded administrator is suspended; plaintext MFA material remains | CURRENT EVIDENCE | security findings and MFA review |
| EVD-011 | Email verification delivery/enforcement is missing | CURRENT EVIDENCE | security findings |
| EVD-012 | No Git history in supplied archive | CURRENT EVIDENCE | archive inspection |
| EVD-013 | Historical test results are not current verification | CONFIRMED EVIDENCE RULE | development progress and README |
| EVD-014 | No production cloud deployment/capacity evidence established | UNKNOWN | supplied snapshot |

## 3. Proposed recommendations requiring owner approval

| ID | Recommendation | Why | Launch impact |
|---|---|---|---|
| REC-001 | Use a modular monolith for first production release | Avoid premature microservices while isolating workers | High |
| REC-002 | Separate render/media workers from API process | Secrets, resource and failure isolation | Blocking |
| REC-003 | Use private object storage and a production relational DB | Durability and scale beyond local filesystem/SQLite | Blocking for public multi-tenant launch |
| REC-004 | Use transactional outbox + durable queue for render dispatch | Avoid DB/queue consistency gap | High |
| REC-005 | Keep full NLE scope out of Jan 1 release; ship bounded editor only | Timeline engine is a large scope | High |
| REC-006 | Treat reference analysis as beta/limited launch until rights and quality are proven | Privacy, accuracy and cost | Medium |
| REC-007 | Payment checkout is optional for Jan 1 only if paid launch is not pursued; do not accept payment without full ledger/webhook/legal path | Prevent unsafe monetization | Blocking for paid launch |
| REC-008 | Use ASVS Level 2 as verification target | Strong baseline | Blocking |
| REC-009 | Set measurable SLOs only after load tests | Avoid unsupported guarantees | High |
| REC-010 | Use controlled beta/delay if security or QA gates miss date | Avoid unsafe public launch | Blocking |

## 4. Open decisions requiring owner approval

| ID | Decision needed | Recommended default | Impact / deadline |
|---|---|---|---|
| OPEN-001 | Is Jan 1 a public paid launch or controlled beta if gates pass but billing is incomplete? | Public launch only if paid stack passes; otherwise controlled beta | Critical; decide by Nov 26 |
| OPEN-002 | Exact subscription plans, prices, currency and included credits | No price published until cost simulation and willingness-to-pay tests | Critical for paid launch |
| OPEN-003 | Top-up price, expiry and refund policy | Separate non-expiring or clearly disclosed expiring lots; legal review | Critical |
| OPEN-004 | Payment processor | Evaluate providers against India/global availability, fees, tax and webhook support | Critical |
| OPEN-005 | Tax, invoicing, refunds, chargebacks and consumer disclosures by market | Legal/accounting review | Critical |
| OPEN-006 | Production DB target (PostgreSQL/Supabase or alternative) | PostgreSQL managed service; Supabase is a candidate, not a committed implementation | Critical |
| OPEN-007 | Auth provider (Supabase Auth vs existing auth remediation) | Choose one identity source; do not run dual auth | Critical |
| OPEN-008 | Object storage provider and region | Private object store with signed access; evaluate R2 or equivalent | Critical |
| OPEN-009 | Queue technology and hosting | Durable managed queue or Redis/BullMQ with transactional outbox | High |
| OPEN-010 | Deployment/cloud provider and regions | Select based on worker/container, storage, DB and data residency needs | Critical |
| OPEN-011 | Exact pre-built renderer package location/version/license | Locate and inspect supplied package; do not replace | Critical |
| OPEN-012 | Supported animation style × aspect ratio matrix | Only combinations with isolated test evidence | Critical |
| OPEN-013 | Output formats/resolution/frame rates for launch | MP4 H.264 baseline only if current renderer validates | High |
| OPEN-014 | Speech-to-text provider/model | Select after language/quality/privacy/cost test | High |
| OPEN-015 | Forced aligner availability and supported languages | Use only after isolated tests; low-confidence manual correction path | High |
| OPEN-016 | ElevenLabs plan and exact voice/language/settings matrix | Validate account and vendor capability; no universal claims | High |
| OPEN-017 | Image generation provider, if any | Do not add until selected, costed and rights-reviewed | Not a core renderer |
| OPEN-018 | Reference video analysis in public launch or beta only | Beta/limited until privacy, rights and accuracy gates pass | High |
| OPEN-019 | Exact bounded timeline editor feature set | Trim/split/move/delete, captions, basic audio only if renderer supports | High |
| OPEN-020 | Whether user can edit generated narration text after audio is produced | Editing invalidates audio/alignment and requires regeneration/re-alignment | High |
| OPEN-021 | Project/media/output retention periods | Publish schedule after legal/security review | Critical |
| OPEN-022 | Data residency and subprocessors | Determine by target market/vendor | Critical |
| OPEN-023 | Notification channels | In-app first; email only after provider/domain setup | Medium |
| OPEN-024 | Support service level and staffing | Publish realistic support hours and escalation | High |
| OPEN-025 | 9:16 default sample preview behavior | Default only; ratio compatibility requires test evidence | Medium |
| OPEN-026 | Customer content model-training policy | Default no training absent explicit opt-in and legal review | Critical |
| OPEN-027 | Organization/team accounts | Exclude from v1 | Not launch-blocking |
| OPEN-028 | Public API/webhooks | Exclude from v1 | Not launch-blocking |
| OPEN-029 | Global launch geography and supported currencies | Start with legally cleared regions/currencies | Critical |
| OPEN-030 | Capacity targets and load profile | Set after workload model and benchmark | High |

## 5. Conflicts resolved

1. **Brand name:** Older docs retain VISTOON in paths and identifiers. Current brand decision says FRAMORA is official and VISTOON is former name. PRD uses FRAMORA publicly and retains internal names for compatibility.
2. **Architecture draft vs current source:** Earlier proposal references Next.js/Prisma/Supabase; inspected app is Vite/React + Express + SQLite. PRD labels PostgreSQL/Supabase as candidate target, not current implementation.
3. **Cloud vs local rendering:** Local rendering/desktop agent appears as future idea in feature index but product plan explicitly excludes it from MVP. PRD marks OUT OF V1.
4. **AI video generation:** Some generic product language could imply text-to-video. Explicit rule prohibits AI video-generation APIs as core renderer. PRD requires deterministic code-driven rendering.
5. **Full professional editor vs deadline:** Broad editor requirements exist, but launch window and renderer capability are not proven. PRD limits v1 to a bounded, verified editing surface; full NLE is deferred.
6. **Style discovery vs verification:** Detected/documented styles are candidates only. Isolated test and QA are required before VERIFIED/published.
7. **Voice capabilities:** ElevenLabs is intended, but voice/language support varies. PRD requires tested matrix, not universal support claims.
8. **Launch date vs release readiness:** Jan 1 remains target. Security/QA gates are not waived; controlled beta or delay is the fallback.

## 6. Approval log

No owner approvals for the open decisions are recorded in this document. Update this table only after explicit approval.

| Date | Decision ID | Approved choice | Approver/evidence |
|---|---|---|---|
| — | — | No approvals recorded | — |


---

# Appendix B — Complete Requirements Traceability Matrix


**Baseline:** 2026-11-24  
**Status legend:** CONFIRMED = explicit product decision; PARTIAL = source exists but not accepted; REQUIRED = requested but not implemented; PROPOSED = recommendation; OPEN = decision needed; NOT VERIFIED = no acceptance evidence.

This matrix traces requirements to available source material. The accessible project context includes current project conversation summaries and uploaded source documents, but not every historical conversation transcript. Therefore, references to “project conversation” are thematic traceability, not fabricated message IDs or quotations.

## Source key

| Source ID | Source |
|---|---|
| SRC-01 | Current master prompt supplied 2026-11-24 (`Pasted text(3).txt`) |
| SRC-02 | `FEATURES.md`, dated 2026-11-24 |
| SRC-03 | `ARCHITECTURE.md`, dated 2026-11-24 |
| SRC-04 | `FRAMORA_COMPLETE_FEATURES_PLANNING.txt` |
| SRC-05 | `FRAMORA_FRONTEND_CHAT_FIRST_UI_MASTER_PROMPT.txt` |
| SRC-06 | `FRAMORA_FRONTEND_ONLY_DESIGN_PROMPT.txt` |
| SRC-07 | `vistoon/docs/BRAND_NAMING_DECISION.md` |
| SRC-08 | `vistoon/README.md` and `vistoon/AGENTS.md` |
| SRC-09 | `vistoon/docs/DEVELOPMENT_PROGRESS.md` |
| SRC-10 | `vistoon/docs/SECURITY.md`, `docs/audit/SECURITY_FINDINGS.md`, MFA review/remediation docs |
| SRC-11 | `VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` |
| SRC-12 | `VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` |
| SRC-13 | Accessible FRAMORA project conversation context and remembered explicit decisions |

## 1. Functional requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| FR-001 | Registration, login, logout, recovery, verification and secure sessions | SRC-01,02,08,10,11 | MUST | AC-008; release checklist | PARTIAL |
| FR-002 | Admin MFA, secure bootstrap, recovery and encrypted key custody | SRC-01,08,10,11 | MUST | Security gate | BLOCKING |
| FR-003 | Chat-first workspace and transforming sidebar | SRC-01,05,06,13 | MUST | UX-001–008 | PARTIAL |
| FR-004 | Project create/edit/archive/delete with ownership | SRC-02,03,08 | MUST | AC-008 | PARTIAL |
| FR-005 | Private upload and asset library | SRC-01,02,03,08,11 | MUST | AC-008 | PARTIAL |
| FR-006 | Script/idea input and generation | SRC-01,02,04,13 | MUST | AC-001 | PARTIAL |
| FR-007 | Deterministic exact length validation, max three corrections | SRC-02,08 | SHOULD | Script tests | PARTIAL |
| FR-008 | Explainable script quality score and revisions | SRC-02,08 | SHOULD | Script quality tests | PARTIAL |
| FR-009 | Evidence-backed script DNA analysis | SRC-02,04 | COULD | Analysis QA | PARTIAL |
| FR-010 | Reference video analysis with measurable evidence | SRC-01,02,04 | SHOULD | Reference validation tests | PARTIAL |
| FR-011 | Private editable reference profiles | SRC-02,04 | SHOULD | Tenant tests | PARTIAL |
| FR-012 | Admin ZIP static inspection/quarantine | SRC-01,02,04,12 | MUST | Archive security tests | PARTIAL |
| FR-013 | Style candidate discovery with evidence/confidence | SRC-01,02,04 | SHOULD | Discovery review | PARTIAL |
| FR-014 | Style lifecycle/version/publication controls | SRC-01,02,08,10,12 | MUST | AC-009 | PARTIAL / CRITICAL FINDING |
| FR-015 | Isolated style verification and sample handling | SRC-01,02,04,12 | MUST | AC-009 | NOT VERIFIED |
| FR-016 | User style library exposes published active styles only | SRC-02,08 | MUST | Style access tests | PARTIAL |
| FR-017 | Production preflight for style/assets/ratio/renderer | SRC-02,04 | MUST | AC-001 | PARTIAL |
| FR-018 | Voiceover upload and audio preparation | SRC-01,02,04 | MUST | Audio integration tests | PARTIAL |
| FR-019 | Speech recognition and editable transcript | SRC-01,02 | SHOULD | Transcript tests | REQUIRED |
| FR-020 | Word-level forced alignment with confidence | SRC-01,02,08 | SHOULD | Alignment tests | PARTIAL |
| FR-021 | Pause/speaker/delivery analysis | SRC-02 | COULD | Audio analysis QA | REQUIRED / OPEN |
| FR-022 | Narrative and story-beat extraction | SRC-01,02 | SHOULD | Scene-plan tests | REQUIRED |
| FR-023 | Voiceover-to-visual scene mapping | SRC-01,02,04 | MUST | AC-001 | REQUIRED |
| FR-024 | First-draft timeline generation | SRC-02 | SHOULD | Timeline tests | REQUIRED |
| FR-025 | Editable storyboard/pre-production | SRC-01,02,04,05 | MUST | AC-001, AC-002 | PARTIAL |
| FR-026 | Bounded professional hybrid editor | SRC-02,13 | SHOULD | Editor acceptance suite | REQUIRED |
| FR-027 | Non-destructive multitrack timeline | SRC-02,13 | SHOULD | Timeline data tests | REQUIRED |
| FR-028 | Selection-aware conversational editing | SRC-02,13 | COULD | AI edit safety tests | REQUIRED |
| FR-029 | Keyframes/effects/transitions only if tested | SRC-02,04 | COULD | Renderer capability matrix | REQUIRED |
| FR-030 | Basic audio timeline/mix | SRC-02,04 | SHOULD | Audio render tests | REQUIRED |
| FR-031 | Captions/word-synchronized text | SRC-02,04 | SHOULD | Caption timing tests | REQUIRED |
| FR-032 | Durable asynchronous cloud render queue | SRC-01,02,03,08 | MUST | AC-004–006 | PARTIAL |
| FR-033 | Reuse deterministic code renderer | SRC-01,02,08,11,12 | MUST | Render matrix | PARTIAL |
| FR-034 | Content-addressed shot cache | SRC-02,08 | SHOULD | Cache invalidation tests | PARTIAL |
| FR-035 | Audio master, MP4 encode and output QA | SRC-01,02,08 | MUST | AC-004, AC-010 | PARTIAL |
| FR-036 | Usage quotas, cost metering and credit ledger | SRC-01,02,13 | MUST | AC-005, AC-006 | PARTIAL |
| FR-037 | Subscription/payment processing | SRC-01,02,13 | MUST if paid | Billing integration suite | NOT IMPLEMENTED |
| FR-038 | In-app notifications and activity states | SRC-01,02 | SHOULD | Notification tests | REQUIRED |
| FR-039 | Admin operations and user controls | SRC-02,08,10 | MUST | Admin authorization tests | PARTIAL |
| FR-040 | Audit log and security event operations | SRC-01,02,08,10 | MUST | Audit integrity tests | PARTIAL |
| FR-041 | Data export/deletion and retention | SRC-01,02 | MUST | Privacy lifecycle tests | PARTIAL |
| FR-042 | Team collaboration/shared workspaces | SRC-02 | WON'T | Post-v1 | PLANNED |
| FR-043 | Public style marketplace | SRC-02 | WON'T | Post-v1 | PLANNED |
| FR-044 | Public API/webhooks | SRC-02 | WON'T | Post-v1 | PLANNED |
| FR-045 | Local render/desktop agent | SRC-02,11,12 | WON'T | Exclusion test | EXCLUDED |
| FR-046 | Advanced analytics | SRC-02 | COULD | Metrics review | PLANNED |
| FR-047 | Additional languages/export formats | SRC-02 | COULD | Compatibility matrix | OPEN |
| FR-048 | Provider/infrastructure spend controls | SRC-01,02,03 | MUST | Budget/kill-switch tests | PARTIAL |
| FR-049 | Light-only FRAMORA design/accessibility | SRC-01,05,06,07 | MUST | UX/accessibility audit | PARTIAL |
| FR-050 | Search/filter/pagination | SRC-02 | SHOULD | UI/API tests | PARTIAL |

## 2. Non-functional requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| NFR-001 | Measured API latency objective | SRC-01 | SHOULD | Load test; PRD §28 | PROPOSED |
| NFR-002 | Availability SLO only after production telemetry | SRC-01 | MUST | 30-day telemetry | OPEN |
| NFR-003 | Durable job progress and recovery | SRC-01,02,03 | MUST | Worker fault tests | PARTIAL |
| NFR-004 | Idempotent jobs/credits/payments | SRC-01 | MUST | AC-005, AC-006 | REQUIRED |
| NFR-005 | Measured render reliability by supported matrix | SRC-01,02 | MUST | Render matrix | NOT VERIFIED |
| NFR-006 | Upload quotas and file validation | SRC-01,02,08,11 | MUST | Upload security tests | PARTIAL |
| NFR-007 | OWASP ASVS L2 verification target | SRC-01,11,12 | MUST | Independent security review | NOT VERIFIED |
| NFR-008 | Backup/restore RPO/RTO | SRC-01 | MUST | Restore drill | OPEN |
| NFR-009 | WCAG 2.2 AA target | SRC-01 | SHOULD | Accessibility audit | PROPOSED |
| NFR-010 | Browser compatibility | SRC-01 | SHOULD | Browser matrix | OPEN |
| NFR-011 | Capacity based on concurrent workload, not registration count | SRC-01,13 | MUST | Load test | NOT VERIFIED |
| NFR-012 | Maintainable versioned contracts | SRC-02,03 | SHOULD | CI/contract tests | PROPOSED |
| NFR-013 | Data integrity under injected failure | SRC-01 | MUST | Fault injection | REQUIRED |
| NFR-014 | Correlated logs, metrics, alerts | SRC-01 | MUST | Operations exercise | PARTIAL |

## 3. Security requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| SEC-001 | Secure auth/session/recovery/MFA | SRC-01,08,10,11 | MUST | Security test suite | BLOCKING |
| SEC-002 | Server-side RBAC/ownership checks | SRC-01,02,08 | MUST | AC-003, AC-008 | PARTIAL |
| SEC-003 | Tenant isolation for all private resources | SRC-01,02,11 | MUST | AC-008 | NOT VERIFIED |
| SEC-004 | CSRF protection for cookie-auth mutations | SRC-01,10 | MUST | CSRF suite | NOT VERIFIED |
| SEC-005 | XSS prevention/CSP | SRC-01,11 | MUST | Security suite | PARTIAL |
| SEC-006 | SQL injection prevention | SRC-01,11 | MUST | Security suite | PARTIAL |
| SEC-007 | Safe upload validation and quarantine | SRC-01,02,11 | MUST | Upload suite | PARTIAL |
| SEC-008 | Safe ZIP/archive inspection | SRC-01,02,12 | MUST | Archive suite | PARTIAL |
| SEC-009 | Isolated untrusted package execution | SRC-01,11,12 | MUST | Sandbox tests | NOT VERIFIED |
| SEC-010 | Worker isolation and restricted environment | SRC-01,10,11 | MUST | Worker isolation tests | NOT VERIFIED |
| SEC-011 | Encrypted secret custody and rotation | SRC-01,10,11 | MUST | Key-provider tests | BLOCKING |
| SEC-012 | Payment webhook integrity/idempotency | SRC-01 | MUST if paid | Webhook suite | NOT IMPLEMENTED |
| SEC-013 | Prompt injection and model-output validation | SRC-01,02 | MUST | AI safety suite | REQUIRED |
| SEC-014 | Protected audit records | SRC-01,02,10 | MUST | Audit tests | PARTIAL |
| SEC-015 | Rate limits, quotas and kill switches | SRC-01,02 | MUST | Abuse suite | PARTIAL |
| SEC-016 | Safe errors/no internal disclosure | SRC-01,10 | MUST | Error tests | PARTIAL |
| SEC-017 | Encrypted backup and restore | SRC-01 | MUST | Restore drill | NOT VERIFIED |
| SEC-018 | Incident response | SRC-01 | MUST | Tabletop | NOT VERIFIED |
| SEC-019 | Independent security verification | SRC-01,11,12 | MUST | Security report | NOT VERIFIED |
| SEC-020 | No critical unresolved; high blocks by default | SRC-01,11,12 | MUST | Go/no-go | BLOCKING |

## 4. Billing requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| BILL-001 | Plan catalog with effective-dated entitlements | SRC-01,13 | MUST if paid | Billing suite | OPEN |
| BILL-002 | Monthly credits separate from top-up lots | SRC-01,13 | MUST | Ledger tests | REQUIRED |
| BILL-003 | Monthly credits consumed before top-ups | SRC-01 | MUST | Ledger tests | REQUIRED |
| BILL-004 | Reserve before expensive processing | SRC-01 | MUST | AC-006 | PARTIAL |
| BILL-005 | Settle actual usage | SRC-01 | MUST | Reconciliation | REQUIRED |
| BILL-006 | Release/refund according to policy | SRC-01 | MUST | Failure tests | OPEN |
| BILL-007 | Immutable credit ledger | SRC-01 | MUST | Ledger integrity | PARTIAL |
| BILL-008 | Transactional concurrency safety | SRC-01 | MUST | AC-006 | NOT VERIFIED |
| BILL-009 | Idempotency for every billing side effect | SRC-01 | MUST | Replay tests | NOT VERIFIED |
| BILL-010 | Signed/replay-protected payment webhooks | SRC-01 | MUST if paid | Webhook tests | NOT IMPLEMENTED |
| BILL-011 | Cancellation/refund/dispute handling | SRC-01 | MUST if paid | Billing tests | OPEN |
| BILL-012 | Billing history and receipts | SRC-01 | SHOULD | Billing UX tests | NOT IMPLEMENTED |
| BILL-013 | Credits not treated as earned profit | SRC-01 | MUST | Finance reconciliation | POLICY |
| BILL-014 | No paid launch without full commercial flow | SRC-01 | MUST | Go/no-go | BLOCKING |

## 5. AI and video requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| AI-001 | Central provider gateway | SRC-01,03 | MUST | Routing integration tests | PROPOSED |
| AI-002 | Route by task/quality/cost/credits/health | SRC-01 | MUST | Routing tests | REQUIRED |
| AI-003 | Structured output schema validation | SRC-01,02 | MUST | Schema tests | PARTIAL |
| AI-004 | Retry transient failures only | SRC-01 | MUST | Failure tests | REQUIRED |
| AI-005 | Reconcile uncertain provider requests | SRC-01 | MUST | Provider replay tests | REQUIRED |
| AI-006 | No silent quality downgrade | SRC-01 | MUST | Fallback tests | REQUIRED |
| AI-007 | Provider usage and cost records | SRC-01 | MUST | Cost reconciliation | PARTIAL |
| AI-008 | Provider kill switch | SRC-01,02 | MUST | Ops tests | PARTIAL |
| VID-001 | Versioned structured plan | SRC-01,02 | MUST | AC-001 | REQUIRED |
| VID-002 | Scene data contract | SRC-01,02 | MUST | Scene schema tests | REQUIRED |
| VID-003 | Server-side scene validation | SRC-01 | MUST | Invalid JSON tests | PARTIAL |
| VID-004 | Editable storyboard before approval | SRC-01,02,05 | MUST | AC-001/002 | PARTIAL |
| VID-005 | Revisions preserve last valid plan | SRC-01 | MUST | Revision tests | REQUIRED |
| VID-006 | Published active compatible style only | SRC-01,02 | MUST | Style access tests | PARTIAL |
| VID-007 | Isolated style verification | SRC-01,02,12 | MUST | AC-009 | NOT VERIFIED |
| VID-008 | Approval bound to exact revision hash | SRC-01 | MUST | AC-002 | REQUIRED |
| VID-009 | Edit invalidates approval | SRC-01 | MUST | AC-002 | REQUIRED |
| VID-010 | Server rejects stale/unapproved render | SRC-01 | MUST | AC-002/003 | REQUIRED |
| VID-020 | Non-destructive editing | SRC-02,13 | SHOULD | Edit history tests | REQUIRED |
| VID-021 | Integer frame/rational timebase | SRC-03 | SHOULD | Timeline tests | PROPOSED |
| VID-022 | Bounded supported editing operations | SRC-02,13 | SHOULD | Editor tests | REQUIRED |
| VID-023 | Renderer-supported track types only | SRC-02,03 | SHOULD | Capability tests | REQUIRED |
| VID-024 | Typed/reversible AI edits | SRC-01,02 | COULD | AI edit safety suite | REQUIRED |
| VID-025 | No arbitrary shell/FFmpeg/path generation | SRC-01,11 | MUST | Security tests | REQUIRED |
| VID-030 | Async rendering | SRC-01,02,08 | MUST | Job integration tests | PARTIAL |
| VID-031 | Explicit job state machine | SRC-01,02 | MUST | State transition tests | PARTIAL |
| VID-032 | Isolated worker | SRC-01,10,11 | MUST | Worker sandbox tests | NOT VERIFIED |
| VID-033 | Reuse inspected renderer | SRC-01,08,11,12 | MUST | Renderer evidence | PARTIAL |
| VID-034 | No AI text-to-video core dependency | SRC-01,11,12 | MUST | Architecture review | CONFIRMED |
| VID-035 | Actual MP4 QA | SRC-01,02,08 | MUST | AC-004/010 | PARTIAL |
| VID-036 | QA failure blocks delivery | SRC-01 | MUST | AC-010 | REQUIRED |
| VID-037 | Private output and signed access | SRC-01,02 | MUST | AC-008 | PARTIAL |
| VID-038 | Safe cancellation | SRC-01 | SHOULD | Cancellation tests | OPEN |
| VID-039 | Idempotent retries | SRC-01 | MUST | AC-005 | REQUIRED |
| VID-040 | QA + durable storage required for complete | SRC-01 | MUST | AC-004 | REQUIRED |

## 6. UX and analytics requirements

| Requirement ID | Requirement | Source | Priority | Acceptance reference | Status |
|---|---|---|---|---|---|
| UX-001 | Chat-first workspace | SRC-01,05,06 | MUST | UX audit | PARTIAL |
| UX-002 | Warm cream/light-only | SRC-01,07 | MUST | Design review | PARTIAL |
| UX-003 | Violet accent `#6244C5` | SRC-08 | MUST | Contrast test | DOCUMENTED |
| UX-004 | Transforming sidebar | SRC-01,05 | MUST | Responsive test | PARTIAL |
| UX-005 | Project context/save state | SRC-05,06 | MUST | UX test | PARTIAL |
| UX-006 | Contextual production controls | SRC-05,06 | SHOULD | UX test | PARTIAL |
| UX-007 | Human-readable job states | SRC-05 | MUST | UX test | PARTIAL |
| UX-008 | Honest status/loading/error states | SRC-01,05 | MUST | UX test | PARTIAL |
| ANA-001 | Registration conversion | SRC-01 | SHOULD | Analytics audit | REQUIRED |
| ANA-002 | Activation/first project | SRC-01 | SHOULD | Analytics audit | REQUIRED |
| ANA-003 | First successful video | SRC-01 | MUST | Analytics audit | REQUIRED |
| ANA-004 | Approval and render completion rates | SRC-01 | MUST | Analytics audit | REQUIRED |
| ANA-005 | Credit and provider cost per generation | SRC-01 | MUST | Finance audit | PARTIAL |
| ANA-006 | Subscription conversion/churn/MRR | SRC-01 | MUST if paid | Billing analytics | NOT IMPLEMENTED |
| ANA-007 | CAC/LTV/margin | SRC-01 | SHOULD | Finance model | OPEN |
| ANA-008 | Privacy-minimized events | SRC-01 | MUST | Privacy review | REQUIRED |

## 7. Traceability limitations

- The supplied archive has no Git history; commit-level traceability is unavailable.
- Some historical conversations are represented only by available project context summaries. No message IDs or exact quotations are invented.
- The exact renderer setup archive `studio-kit.zip` was not found in the inspected upload set.
- `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` is referenced by project instructions but is not present under that exact canonical path. The supplied VISTOON-named production-readiness document was inspected; it is not silently treated as the missing canonical file.
- Statuses are documentation/source evidence, not test results. Any requirement without current test evidence remains NOT VERIFIED.


---

# Appendix C — Complete January 1, 2027 Launch Readiness


**Evidence baseline:** 2026-11-24  
**Target date:** 2027-01-01  
**Current recommendation:** NOT READY / CONDITIONAL. Do not launch publicly or accept paid subscriptions until the applicable gates below pass.

## 1. Executive go/no-go

The current supplied project is an early prototype with local SQLite/filesystem storage, an in-process SQLite-backed worker, a bundled reference renderer and a deliberate production security hold. Payment integration is not present. Admin MFA/key custody and email verification are incomplete. Several high/critical security findings remain. The separately referenced pre-built renderer setup archive was not found.

The target date is approximately 38 calendar days after the evidence baseline. A public paid global SaaS launch is high risk. The safe fallback is a controlled beta only if its own security, privacy, support and render gates pass. If those do not pass, delay.

## 2. Launch-blocking requirements

| Gate ID | Requirement | Evidence needed | Current evidence/status |
|---|---|---|---|
| LCH-001 | Secure admin bootstrap, MFA, recovery, encrypted key custody and replay prevention | Independent end-to-end tests; approved recovery procedure | BLOCKED |
| LCH-002 | Email verification delivery and verified-operation enforcement | Delivery test, token expiry/replay/enumeration tests | NOT IMPLEMENTED |
| LCH-003 | Tenant isolation for projects/assets/references/transcripts/jobs/outputs/billing | Cross-tenant integration suite and signed URL tests | NOT VERIFIED |
| LCH-004 | CSRF/session security | Threat model and browser/API tests | NOT VERIFIED; dedicated CSRF not found |
| LCH-005 | Resolve critical/high security findings | Remediation evidence and independent retest | BLOCKED |
| LCH-006 | Style lifecycle cannot bypass isolated verification | Fix B-01; transition tests | CRITICAL finding |
| LCH-007 | Reference source asset ownership enforced | Fix B-02; cross-user/project tests | HIGH finding |
| LCH-008 | Media subprocess gets restricted environment | Fix C-01; environment leakage test | HIGH finding |
| LCH-009 | Safe error responses | Fix C-02; error disclosure tests | HIGH finding |
| LCH-010 | Safe boot/operations procedure | Fix D-01; process ownership check | HIGH finding |
| LCH-011 | Worker isolation and package sandbox | Container/sandbox, egress, quota, secret-isolation tests | NOT VERIFIED |
| LCH-012 | Supplied renderer inspected and usable | Package/version/license, supported capability matrix, isolated render | PARTIAL; setup package missing |
| LCH-013 | Approval gate bound to plan revision | API tests for stale/unapproved/unauthorized approval | REQUIRED / NOT VERIFIED |
| LCH-014 | Output QA blocks completion | Injected QA failures and storage tests | PARTIAL |
| LCH-015 | Credit reservation/settlement/refund idempotency | Concurrency, retry and failure tests | PARTIAL |
| LCH-016 | Payment processor/webhooks/refunds/legal flow | Sandbox, signature/replay/idempotency tests | NOT IMPLEMENTED |
| LCH-017 | Private object storage and recovery | Storage ACL/signed URL tests, restore drill | Local filesystem in snapshot |
| LCH-018 | Monitoring/alerts/kill switches | Operational exercise and alert evidence | PARTIAL |
| LCH-019 | Backup encryption and restore | Isolated restore with integrity/RPO/RTO record | NOT VERIFIED |
| LCH-020 | Independent security review and incident tabletop | Signed review and completed tabletop | NOT COMPLETE |
| LCH-021 | Terms/privacy/retention/subprocessor disclosures | Legal approval and published documents | OPEN |
| LCH-022 | Support and incident ownership | Support workflow, escalation, response staffing | OPEN |
| LCH-023 | Capacity and cost validated | Load/render tests and unit-cost report | NOT VERIFIED |

## 3. Minimum beta scope

A controlled beta may be considered only after LCH-001 through LCH-015 and LCH-017 through LCH-022 are satisfied for the beta environment, with strict user limits, spend caps, private access, manual onboarding and clear beta terms. Paid checkout must remain disabled unless LCH-016 is complete. Do not expose the development server publicly.

Beta must use a supported renderer/style/ratio matrix only. Features that are not independently verified must be disabled or labeled unavailable.

## 4. Paid public launch requirements

All applicable LCH gates must pass, including payment processor, taxes/legal disclosures, refund/cancellation policy, support, provider budgets, credit ledger, cost reconciliation, independent security review, restore drill, monitoring and rollback. No critical vulnerability may remain. High-severity findings block by default.

## 5. Current security findings requiring closure

| Finding | Severity | Required closure evidence |
|---|---|---|
| A-01 retired demo auth/helper | CRITICAL initial finding; remediation partial | Verify no public credential disclosure, no active legacy sessions, no bypass |
| A-02 destructive demo reseed/auto-seed | CRITICAL initial finding; containment partial | Verify no reachable destructive route/automatic destructive path; safe data recovery |
| A-03 seeded admin credentials/session | CRITICAL | Admin remains suspended until approved secure recovery; MFA reenrollment and credential containment |
| A-04 email marked verified without proof | HIGH | Delivery and enforcement; legacy accounts reconciled |
| A-05 plaintext MFA secret and missing replay protection/key provider | HIGH | Encrypted migration, key provider, replay prevention, recovery, live auth integration |
| A-06 privilege-field schema | HIGH initial; remediation partial | Full privilege mutation path review and tests |
| B-01 style publication transition bypass | CRITICAL | Exact-version isolated evidence required for every publish path |
| B-02 reference source asset ownership | HIGH | Ownership and project-bound validation |
| C-01 subprocess inherits process.env | HIGH | Explicit minimal environment and secret leakage tests |
| C-02 reference analysis exposes exception text | HIGH | Generic client errors, private diagnostics |
| C-03 dedicated CSRF enforcement not found | HIGH | Threat model and CSRF test coverage |
| D-01 boot script can kill unrelated port owners | HIGH | Safe process ownership validation or remove from operations |

The list is preliminary, not a complete penetration test. Findings and remediation states must be refreshed from current source before release.

## 6. Provider and commercial readiness

- Anthropic: confirm production API key custody, task routing, budget, rate limits and usage reconciliation.
- Economy LLM provider: select and approve provider/model; no free quota assumed durable.
- ElevenLabs: validate account/plan, supported voices/languages, usage metering and retry behavior.
- Transcription/forced alignment: choose and test provider/tool; verify supported languages and timing tolerances.
- Renderer: locate and inspect supplied setup; do not rebuild it.
- Payment: select processor only after market/currency/tax/legal review; test duplicate/replayed webhook events and refunds.
- Email: configure verified sending domain and verification templates.
- Storage/database/queue: approve production providers and migration/recovery approach.

## 7. Launch roadmap and gates

| Date | Gate | Required output |
|---|---|---|
| Nov 24–26 | Scope and dependency freeze | Approved MUST scope, decisions, renderer package location |
| Nov 27–Dec 3 | Identity/security foundation | Admin MFA/recovery, email verification, tenant authorization tests |
| Dec 4–10 | Production workflow | Versioned plan, storyboard, approval/stale approval tests |
| Dec 11–17 | Render and QA | Isolated renderer tests, output QA, worker failure/retry |
| Dec 18–21 | Billing and costs | Credit ledger, payment sandbox and reconciliation if paid |
| Dec 22–24 | Feature freeze | End-to-end QA and no new feature scope |
| Dec 25–27 | Independent review | Security review, restore drill, load/failure tests |
| Dec 28–29 | Code freeze/rehearsal | Deployment and rollback rehearsal |
| Dec 30–31 | Go/no-go | Owner sign-off and all release gates |
| Jan 1 | Launch only if GO | Monitoring, support and rollback on-call |

This schedule is not evidence that the work can be completed. A missed gate means no-go, not waived testing.

## 8. Operational go-live checklist

- [ ] Production environment isolated from development/test.
- [ ] No seeded/demo credentials or demo endpoints.
- [ ] Secrets provisioned via approved secret manager and rotated.
- [ ] Admin bootstrap/recovery tested.
- [ ] Database migrations reviewed, backed up and reversible.
- [ ] Storage private by default; signed URLs scoped/expiring.
- [ ] Worker network, CPU, memory, disk and time limits enforced.
- [ ] Provider budgets and kill switches tested.
- [ ] Payment webhooks verified and replay-safe (if paid).
- [ ] Credit ledger reconciles to provider usage.
- [ ] Render approval and QA gates enforced server-side.
- [ ] Alerts for error rate, queue age, worker failure, spend and storage.
- [ ] Backups encrypted and restore-tested.
- [ ] Incident response and rollback rehearsed.
- [ ] Support contact and escalation staffed.
- [ ] Terms, privacy, retention and subprocessors published.
- [ ] Launch owner explicitly signs GO.

## 9. Go/no-go decision record

| Date | Decision | Evidence | Owner |
|---|---|---|---|
| 2026-11-24 | NO-GO on current evidence | Security hold, missing integrations and unverified release gates | Pending owner review |


---

## Addendum: Reverse Engineering Mode (V2 / FRM-051) Implementation Status — 2026-11-30

### Owner-Approved Product Decisions Satisfied in Code
1. Reverse Engineering operates as the third Composer mode (`Create | Edit | Reverse Engineering`) without altering existing Create Mode or Edit Mode workflows or introducing a standalone Chat mode.
2. Multi-video reference intake appears cleanly on the left side of the Composer prompt box only when Reverse Engineering Mode is active, preserving attachment isolation across modes.
3. Multi-video aggregation preserves per-video source provenance and separates recurring consensus rules, one-off style traits, and inter-reference conflicts (`pacing`, `color_exposure`, `audio_tempo`).
4. Every extracted style renders an exact `10` second `9:16` (`720x1280`) preview via the deterministic `engine.ts` renderer on FRAMORA original demo assets, verified by `qa-verifier.ts`.
5. Private `My Styles`, separate `Personal Video Templates` pinned to immutable style revisions, Create/Edit recipe application, and optional admin-verified curated public catalog submission are implemented end to end.

### Runtime Truth & Current Scope Limits
- **Active Local/Self-Hosted Environment:** `ffmpeg`/`ffprobe` + Python `3.11.9` (`PIL`, `numpy`, `scipy`) + Chromium Playwright E2E + PostgreSQL 16 RLS (`@embedded-postgres/windows-x64`) + PGlite test harness verified.
- **Explicitly Reported Unavailable Modules:** `cv2` / `scenedetect` (`shot_boundary` uses FFmpeg + Python L1 RGB/HSV detectors instead), `faster_whisper` (ASR transcript unavailable), `demucs` (vocal/music stem separation unavailable), `rapidocr_onnxruntime` / `easyocr` (text OCR unavailable; subtitle placement bands marked `inferred`), `yt-dlp` external URL extraction (blocked), Docker sandbox daemon (unavailable on Windows host), and external LLM/ElevenLabs/cloud-worker credentials (deterministic planner active in local/test).
