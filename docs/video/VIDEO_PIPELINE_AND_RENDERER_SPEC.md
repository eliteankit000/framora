# FRAMORA — Video Pipeline and Renderer Specification

> **Status:** Draft — source-inspected, not implementation approval  
> **Version:** 0.1.0  
> **Last updated:** 2026-11-24  
> **Product:** FRAMORA — *Where Ideas Become Motion.*  
> **Target public launch:** 2027-01-01 (planning target, not a readiness assertion)  
> **Scope:** Architecture and engineering specification only. No renderer, application code, dependencies, database, or deployment was changed for this document.

## 1. Document Information

### 1.1 Purpose

Define the complete intended production pipeline from user input through planning, editable storyboard, explicit approval, asynchronous cloud rendering, output validation, and private delivery. This document is the engineering contract for future implementation and integration work.

### 1.2 Status and interpretation

- **Current** means directly observed in the inspected repository snapshot.
- **Proposed** means an architectural target recommended by this specification and/or existing design documents, not proven implemented.
- **Future** means deliberately deferred capability.
- **Verified** means a capability passed a documented isolated test. No style or engine is promoted to VERIFIED by the existence of this document.
- This is not a production-readiness certification. Runtime, load, security, and isolated-render verification remain necessary.

### 1.3 Source documents inspected

- `PRD.md`
- `FEATURES.md`
- `DESIGN.md`
- `ARCHITECTURE.md`
- `docs/architecture/SYSTEM_DESIGN.md`
- `docs/SECURITY.md`
- `docs/database/DATABASE_SCHEMA.md`
- `docs/api/API_SPEC.md`
- `docs/DEVELOPMENT_PROGRESS.md`
- `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`
- `AGENTS.md`, `AI_AGENT_GUIDE.md`, `package.json`, `README.md`
- Renderer and job source: `server/lib/engine.ts`, `server/lib/media.ts`, `server/lib/jobs.ts`, `server/routes/render.ts`, `server/engine/py/render_shots.py`, `server/engine/py/analyze_media.py`, `server/db.ts`, `server/index.ts`.

The original full FRAMORA planning conversation/export was not accessible in this execution. Its decisions are not represented as personally verified facts. A separately discussed prebuilt Remotion `studio-kit.zip` was not present in the inspected repository snapshot. The existing project documentation identifies this missing renderer package as an integration dependency.

### 1.4 Dependencies

- Approved product scope and requirements traceability.
- `DATABASE_SCHEMA.md` (proposed PostgreSQL target; current code remains SQLite).
- `API_SPEC.md` (source-inspected current routes plus proposed target contracts).
- `SECURITY.md` and independent renderer threat review.
- A supplied renderer package/engine workspace, if it exists outside this archive; provenance and capabilities must be inspected before integration.
- Decisions on voice provider, alignment engine, object storage, queue, worker runtime, supported styles, and output profiles.

## 2. Executive Summary

FRAMORA is a structured, AI-assisted, code-driven video production platform—not a text-to-video wrapper. AI may analyze content, improve scripts, propose scene plans, and return schema-constrained declarative data. It must not produce arbitrary executable renderer code or shell commands. A deterministic, registered rendering engine converts a validated and user-approved immutable plan revision into video and related artifacts.

The intended lifecycle is:

1. Accept idea/script/media and create or select a project.
2. Analyze content and generate/revise script where requested.
3. Generate or accept narration and validate audio.
4. Produce scene/visual plan as versioned structured data.
5. Prepare and validate assets, timing, storyboard, and timeline.
6. Let the user edit and save revisions.
7. Require explicit backend-enforced approval of the exact current plan revision.
8. Enqueue an idempotent asynchronous render job.
9. Run the job in a least-privilege isolated cloud worker.
10. Encode, independently validate, upload privately, and publish only after QA passes.

**Observed implementation:** a local SQLite-backed app includes a `vistoon-demo-kit@0.1.0` reference pipeline using TypeScript planning/orchestration, Python/Pillow PNG shot rendering, FFmpeg encoding/mixing/mastering, storyboard contact sheets, a SQLite job loop, and measurable FFmpeg QA. It is deterministic in limited portions and produces real media. It is not the full target renderer: it is a simple text-card/shot pipeline, not a verified Remotion composition engine or distributed cloud rendering service.

**MVP guardrails:** cloud rendering only; no local render mode or desktop agent; reuse and inspect supplied prebuilt rendering setup rather than rebuilding it; no AI video-generation models or text-to-video APIs; admin-only skill/setup package upload and publication; no untrusted package execution on the API server; workers isolated from the API; no render completion until output validation and required QA pass.

## 3. Product and Pipeline Scope

### 3.1 In scope

- Idea/title/script/media intake.
- Script generation and editing as an upstream content workflow.
- User-selected or uploaded narration, subject to approved providers.
- Structured AI scene planning and deterministic validation.
- Asset references, storyboard preview, and editable plan revisions.
- Explicit approval of the exact current plan revision.
- Asynchronous cloud render orchestration and worker execution.
- Registered engines, compositions, style profiles, and output profiles.
- Audio/video synchronization, subtitles where supported, FFmpeg processing, QA, private delivery, retries, and observability.

### 3.2 Not automatically in scope

Cinematic storytelling, 2D animation, stickman animation, documentary, explainer, motion graphics, educational, social, vertical, square, and landscape are candidate styles/formats. Product mentions do not establish that an engine or style exists. Each capability requires a registered implementation, compatibility declaration, fixtures, isolated render, QA, and explicit VERIFIED status.

### 3.3 Hard product constraints

- Cloud-only rendering in MVP.
- No AI video generation or text-to-video APIs.
- AI is a planner/assistant; deterministic code renders the video.
- Renderer consumes only validated declarative schemas and registered capabilities.
- No arbitrary JS, Python, shell, FFmpeg filtergraph, URL, or filesystem path from model/user JSON.
- Approval is server-side and revision-specific; stale approval never authorizes a changed plan.
- Private assets and projects are tenant-isolated.
- No public `COMPLETE`/`completed` state before output upload, metadata verification, and mandatory QA pass.

## 4. Current Implementation Audit

### 4.1 Observed stack and rendering assets

| Component | Current evidence | Assessment |
|---|---|---|
| App | React 19, TypeScript, Vite, Tailwind | Current UI implementation |
| API | Express 5 + TypeScript/tsx | Current monolithic API process |
| Database | `better-sqlite3`, SQLite WAL, FK enabled | Current local persistence; not PostgreSQL/Supabase |
| Queue | `render_jobs`/`render_events` SQLite tables and polling loop | Current single-process worker loop, not distributed queue |
| Engine adapter | `server/lib/engine.ts` | Reusable seam; current engine ID `vistoon-demo-kit@0.1.0` |
| Shot planning | `planShots()` deterministic sentence bucketing | Basic deterministic planner; not full AI scene planning |
| Timing | `alignWords()` proportional synthetic timing | Estimated timing only; not real forced alignment |
| Timeline | `compileTimeline()` sequential shot timeline in seconds | Basic; decimal seconds, not canonical integer-frame model |
| Frame rendering | `render_shots.py`, Pillow | Deterministic PNG cards; no Remotion composition system |
| Storyboard | `analyze_media.py contact` | Contact-sheet generation from rendered PNGs |
| Encoding | FFmpeg concat image sequence, H.264/AAC | Actual media encoding exists |
| Audio | optional voiceover, synthetic sine bed, sidechain ducking, loudnorm | Basic; no full multi-track audio editor or provider-agnostic TTS service |
| QA | FFmpeg probe-like parsing, ebur128, blackdetect, size/resolution/duration checks | Real checks exist, but thresholds and measurement limitations need hardening |
| Cache | local filesystem keyed by shot fingerprint | Local cache only; cache key and tenant safety need review for multi-tenant workers |
| Storage | local `storage/` directories | Not cloud object storage |
| Worker isolation | Python/FFmpeg subprocess from API worker loop | Not isolated container/VM worker boundary |
| Remotion | `playwright-core` dependency exists; no `remotion` package or composition source found | Not a Remotion renderer |
| FFprobe | no standalone FFprobe integration found; `probeMedia()` parses FFmpeg stderr | Replace with structured ffprobe JSON in target |
| Alignment | no PocketSphinx/Whisper/forced-alignment integration found in package/source | Missing real word-level alignment |

### 4.2 Existing code path

- `server/lib/engine.ts`: `planShots`, `alignWords`, `compileTimeline`, `renderShotFrames`, `renderStoryboardSheet`, `encodeVideo`, `mixAudio`, `masterVideo`, `runQualityChecks`, `inspectSetup`.
- `server/lib/media.ts`: argv-array subprocess runner, FFmpeg wrapper, FFmpeg-stderr media probing, upload signature checks, hashing and filesystem helpers.
- `server/engine/py/render_shots.py`: Pillow-based PNG shot renderer.
- `server/engine/py/analyze_media.py`: contact-sheet generation and pixel metrics/palette extraction.
- `server/lib/jobs.ts`: state machine, storyboard generation, render, audio mix/master, QA, output persistence, retry polling.
- `server/routes/render.ts`: prepare/storyboard/approve/reject/render-job/retry/status/event/storyboard routes.
- `server/db.ts`: SQLite schema including `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `project_assets`, `animation_styles`, and `style_tests`.

### 4.3 Current lifecycle and important caveats

The code has stages including `draft`, `validating`, `queued`, `preparing`, `aligning`, `planning`, `storyboarding`, `awaiting_review`, `rendering`, `mixing`, `mastering`, `quality_checking`, `uploading`, `completed`, `failed`, and `cancelled`. The worker polls SQLite and processes storyboard/review/render transitions. The source includes `autoApprove` behavior in the prepare route and stores approval-like state on `video_projects`; this is not sufficient for the product's mandatory exact-revision approval rule. Treat it as a known design gap, not a target pattern. The target must remove bypass behavior and bind approval to immutable plan revision/hash.

The current process runner uses argv arrays (good baseline), but inherits `process.env`; the security audit records this as a high-risk issue. The API starts the worker in the same process. This must not be promoted to production cloud architecture.

### 4.4 Reuse, refactor, replace

**Reuse after tests/security hardening:** engine adapter seam; declarative shot/timeline concepts; Pillow frame rendering as a demo/fixture engine; FFmpeg encode/mix/master utilities; storyboard contact sheet; job event vocabulary; measured QA ideas; checksum/fingerprint caching concepts.

**Refactor:** worker orchestration out of API; process environment allowlist; media probing to structured ffprobe; exact revision approval; integer-frame timeline; immutable render input snapshot; typed errors; bounded resource controls; private object storage; job leases/heartbeats; QA policy versioning; per-tenant cache scoping; structured telemetry.

**Do not assume present:** supplied Remotion kit, production compositions, real voice provider integration, real forced alignment, multi-track timeline editor, distributed queue, isolated cloud workers, cloud object storage/CDN, GPU pipeline, production autoscaling, or 100K-user capacity.

**Replacement decision:** no wholesale renderer replacement is approved. Inspect the separately supplied prebuilt renderer (if made available) and run a capability bake-off against this adapter contract. Preserve working code until measured evidence justifies a controlled migration.

## 5. Architecture Overview

### 5.1 Logical components

1. Web client: chat-first project experience, storyboard and timeline editing, explicit approval, status and delivery.
2. API/control plane: authentication, tenant authorization, schema validation, plan revisioning, approval, idempotent job admission, billing coordination, status APIs.
3. AI planning adapters: model/provider abstraction for analysis, script assistance, and structured plan generation only.
4. Database: projects, immutable revisions, approvals, jobs, attempts, events, assets, usage and audit records.
5. Queue/outbox: durable dispatch; proposed managed queue or Redis/BullMQ only after approved selection.
6. Render orchestrator: validates snapshot and dispatches a job to an isolated worker.
7. Render worker: ephemeral per-job sandbox with pinned engine image and only job-scoped assets/output capability.
8. Engine registry/compositions: allowlisted deterministic rendering components.
9. Object storage: private source/intermediate/final artifacts, scoped access.
10. QA service: independent validation of final output and evidence.
11. Observability: traces, metrics, structured redacted logs, alerts.

### 5.2 Architecture diagram

```mermaid
flowchart LR
  U[User / Web Client] --> API[API Control Plane]
  API --> AUTH[Auth + Tenant Authorization]
  API --> DB[(PostgreSQL Target)]
  API --> AI[AI Planning Adapters]
  AI --> VAL[Schema + Policy Validator]
  VAL --> DB
  API --> APPROVE[Revision Approval Service]
  APPROVE --> DB
  API --> OUTBOX[Transactional Outbox]
  OUTBOX --> Q[Durable Queue]
  Q --> ORCH[Render Orchestrator]
  ORCH --> SNAP[Immutable Job Snapshot]
  SNAP --> W[Isolated Cloud Worker]
  W --> REG[Engine / Composition Registry]
  W <--> OBJ[(Private Object Storage)]
  W --> QA[Independent Output QA]
  QA --> DB
  QA --> OBJ
  API --> U
  DB --> OBS[Telemetry / Audit]
  W --> OBS
```

### 5.3 AI planning-to-renderer data flow

```mermaid
flowchart LR
  INPUT[User input] --> MODEL[AI provider]
  MODEL --> RAW[Untrusted model response]
  RAW --> PARSE[Strict JSON parse]
  PARSE --> SCHEMA[Versioned schema validation]
  SCHEMA --> CAP[Capability and asset authorization]
  CAP --> REV[Immutable plan revision + server hash]
  REV --> APPROVAL[Explicit user approval]
  APPROVAL --> SNAP[Immutable render snapshot]
  SNAP --> ENGINE[Allowlisted deterministic engine]
  ENGINE --> QA[Independent QA]
```

### 5.4 Trust boundaries

- Browser → API: untrusted; authenticate, authorize, validate, rate-limit.
- AI provider → planner: untrusted response; parse against versioned schema and allowlist.
- User upload → quarantine: hostile bytes; inspect type, size, decoder safety, malware status, and ownership.
- Queue → worker: untrusted/stale job payload; verify signature/version and revalidate from DB snapshot.
- Worker → storage: narrowly scoped read/write capability; no broad tenant bucket credentials.
- Worker → internet: deny by default; explicit allowlisted egress only if required.
- Worker → database: no broad service-role key; use job-scoped control channel or narrow worker identity.

## 6. End-to-End Video Production Lifecycle

```mermaid
flowchart TD
  A[Input / Existing Project] --> B[Validate + Classify]
  B --> C[Analyze Content]
  C --> D[Generate or Edit Script]
  D --> E[Voice / Upload Audio]
  E --> F[Validate + Transcribe + Align]
  F --> G[Generate Structured Scene Plan]
  G --> H[Validate Schema + Engine Capabilities]
  H --> I[Resolve / Prepare Assets]
  I --> J[Build Timeline + Storyboard]
  J --> K[User Edits]
  K --> L[Create Immutable Revision]
  L --> M{Explicit approval for exact revision?}
  M -- No --> K
  M -- Yes --> N[Transactional Render Enqueue]
  N --> O[Isolated Worker]
  O --> P[Render + Encode]
  P --> Q[Independent QA]
  Q -- Fail --> R[Fail / Eligible bounded retry]
  Q -- Pass --> S[Private upload + output record]
  S --> T[Completed + Delivery]
```

Every stage records a correlation ID, input/output version, status, validation summary, timestamps, and a typed failure code. Sensitive source content and provider secrets are excluded from general logs.

## 7. Pipeline Stage Specifications

### 7.1 Stage 1 — User input and project initialization

**Inputs:** idea/title, plain-text or uploaded script, uploaded audio/video/image, or existing project content.  
**Outputs:** normalized project input record and references to owned assets.  
**Validation:** authenticated user; project ownership; request size; allowed content type; magic-byte/decoder checks; filename normalization; malware/quarantine status; user quota; idempotency. Do not trust extension or browser MIME. Limits are configuration/policy values, not hardcoded product promises.  
**Failure:** return typed validation errors; rejected files never reach renderer; retry upload only with a new/valid upload session.  
**Current:** projects/assets upload concepts and local storage exist.  
**Proposed:** resumable upload session, private object storage, quarantine, malware scan, durable upload state.

### 7.2 Stage 2 — Content analysis

Analyze topic, audience, purpose, narrative structure, desired duration, aspect ratio, style request, tone, scene requirements, audio needs, and user constraints. Output a typed `ContentBrief` with confidence and provenance. Unknown fields remain unknown; do not fabricate facts. AI output is untrusted and validated before persistence. Provider timeout/rate limit is retryable under a bounded policy; malformed output gets at most a controlled repair attempt, then fails with actionable feedback.

### 7.3 Stage 3 — Script generation and improvement

Scripts have stable IDs and immutable versions. A revision records parent version, author/source, model/provider metadata where appropriate, content hash, validation result, and creation time. Sections/narration mapping may be stored as typed structured content. User edits create a new version; they do not silently overwrite an approved downstream revision. A script change invalidates downstream scene/timeline approval if it changes narration, duration, or visuals materially. Script generation is not a render operation and must not invoke renderer capabilities.

### 7.4 Stage 4 — Voice and audio preparation

Separate voice selection/TTS from rendering. Support only provider adapters approved by product/security; ElevenLabs is mentioned in architecture planning but not evidenced as a working integration in this source snapshot. Uploaded narration is also supported subject to validation. Pipeline: upload/provider response → quarantine → decoder validation → metadata extraction → normalization/transcode to internal working format → transcription → forced alignment (if supported) → human correction path → immutable audio asset/version. Never synthesize fake word timings and label them aligned. If alignment is unavailable, timing must be explicitly marked `estimated` and the UI/renderer must not imply word-level precision.

### 7.5 Stage 5 — Scene planning

AI returns declarative scene records. Required fields: stable scene ID, integer order, scene type, narration reference or text span, timing policy, registered composition ID/version, style profile ID/version, and capability-compatible visual data. Optional fields: visual description, asset refs, animation primitives, camera preset, transition, text overlays, background, subtitle cue refs, and audio cue refs. Durations must be positive; scene intervals must be ordered; overlaps/gaps must be explicitly allowed by track semantics. Planning may propose assets but cannot directly fetch arbitrary URLs or filesystem paths.

### 7.6 Stage 6 — Structured scene JSON

Canonical data contract is defined in Section 8. It is versioned, schema-validated, size-limited, and checked against engine/composition/style capability registries. Unknown fields are rejected for a given schema version unless explicitly designated extension metadata. No arbitrary code fields. Renderer rejects unsupported requested capabilities with a precise error; it must not silently substitute unrelated effects.

### 7.7 Stage 7 — Visual asset preparation

Assets may be user-uploaded, licensed stock/system-provided, generated still images (if separately approved), or deterministic vector/shape primitives. Asset record includes owner/project, opaque storage key, checksum, detected MIME, dimensions/duration, scan state, rights/provenance metadata where required, version, and lifecycle state. Validate actual decode and dimensions. Fonts and SVG are hostile inputs: use approved font packages, sanitize or rasterize SVG in a sandbox, and never permit embedded scripts/external references. Missing required assets fail preflight; optional assets use an explicit declared fallback only.

### 7.8 Stage 8 — Timeline construction

Build deterministic integer-frame timeline. See Section 9. Scene order is explicit; track order is stable; all audio/video cues map to a single rational frame rate/timebase. Seconds are presentation values only, never the canonical identity for frame placement. Duration rounding policy is deterministic and documented. Reject negative offsets, invalid overlap, out-of-range subtitles, or cues referencing inaccessible assets.

### 7.9 Stage 9 — Storyboard preview and editing

Generate preview thumbnails/contact sheets from the same immutable plan revision or from a clearly marked preview build. Editing operations are typed and validated: reorder scene, adjust duration, edit text, replace asset, choose registered composition/style, adjust supported animation parameter. Every material edit creates a new plan revision and changes the content hash. Autosave behavior must match the approved UX; API writes use optimistic concurrency (`revision`/ETag) and reject stale updates. Preview rendering must not be interpreted as approval or final output.

### 7.10 Stage 10 — Mandatory user approval

Approval binds `(project_id, plan_id, revision_id, revision_hash, approver_user_id, approved_at)`. Approval is immutable evidence. Any material edit creates a new revision; old approval remains historical but cannot authorize the new revision. Server verifies user permission, current revision, hash, validation status, asset readiness, engine compatibility, and required confirmations. Renderer independently verifies signed/immutable job snapshot approval claims before work. No auto-approve or hidden bypass is permitted.

### 7.11 Stage 11 — Render job creation

The API accepts a render request, not raw render instructions. Server derives owner/tenant from auth, verifies approval, checks quota/credits, pins engine/renderer image digest and profile, computes request hash, and inserts job + outbox event transactionally. Require idempotency key scoped to owner/project and request hash. Same key + same hash returns original job; same key + different hash returns conflict. The API responds after durable enqueue; it never renders synchronously.

### 7.12 Stage 12 — Render worker execution

Worker receives job ID and one-job capability. It claims a lease, validates state/attempt, fetches immutable plan snapshot, revalidates approval and asset ownership, creates isolated workspace, resolves allowlisted engine/composition versions, renders, mixes audio, encodes, runs QA, uploads to private storage, persists output/QA evidence, and completes via a guarded transaction. See Sections 18–22. Heartbeat, lease expiry, timeout, cancellation, retry budget and cleanup are mandatory.

## 8. Canonical Production Plan and Scene JSON Schema

### 8.1 Contract requirements

- `schemaVersion` is mandatory and semver-like (e.g. `1.0.0`).
- All IDs are opaque identifiers; ownership is resolved server-side, never trusted from JSON.
- `planId`, `revisionId`, `revisionNumber`, `revisionHash` bind data to persistence.
- `engineId`, `engineVersion`, composition IDs/versions and style profile versions are allowlisted.
- Canvas dimensions/FPS are validated against supported profiles and quotas.
- Scene timing uses integer frames.
- Asset references use asset IDs, never raw paths or permanent signed URLs.
- Effects/animation are declarative enums and bounded parameters.
- No arbitrary code, command, URL fetch, filtergraph, or template string evaluation.

### 8.2 Canonical example

```json
{
  "schemaVersion": "1.0.0",
  "projectId": "prj_01JEXAMPLE",
  "planId": "pln_01JEXAMPLE",
  "revisionId": "rev_01JEXAMPLE",
  "revisionNumber": 4,
  "revisionHash": "sha256:REPLACE_WITH_SERVER_COMPUTED_HASH",
  "metadata": {
    "title": "How Cities Could Change",
    "language": "en",
    "intendedDurationFrames": 900,
    "aspectRatio": "16:9"
  },
  "canvas": { "width": 1920, "height": 1080, "fpsNumerator": 30, "fpsDenominator": 1 },
  "engine": { "id": "registered-engine-id", "version": "1.0.0" },
  "style": { "id": "registered-style-id", "version": "1.0.0" },
  "tracks": [
    { "id": "video-main", "kind": "video", "order": 0 },
    { "id": "voice-main", "kind": "voice", "order": 0 },
    { "id": "music-main", "kind": "music", "order": 1 },
    { "id": "subtitle-main", "kind": "subtitle", "order": 0 }
  ],
  "scenes": [
    {
      "id": "scn_01JEXAMPLE",
      "order": 0,
      "trackId": "video-main",
      "startFrame": 0,
      "durationFrames": 180,
      "composition": { "id": "title-intro", "version": "1.0.0" },
      "narration": { "scriptVersionId": "scrv_01JEXAMPLE", "text": "Imagine a city built around clean energy." },
      "visual": { "description": "Aerial city skyline at sunrise", "assetIds": [] },
      "animation": [
        { "type": "opacity", "from": 0, "to": 1, "startFrame": 0, "durationFrames": 24, "easing": "ease-out" }
      ],
      "transitionOut": { "type": "crossfade", "durationFrames": 12 }
    }
  ],
  "audioCues": [
    { "id": "aud_01JEXAMPLE", "trackId": "voice-main", "assetId": "ast_voice_01", "startFrame": 0, "offsetSamples": 0, "gainMilliDb": 0 }
  ],
  "subtitleCues": [],
  "renderProfile": { "id": "landscape-1080p30-h264", "version": "1.0.0" }
}
```

This is a proposed canonical shape, not an existing API payload. IDs are illustrative. Server computes the revision hash from canonicalized content and immutable referenced version identifiers; client-supplied hash is never trusted.

### 8.3 Field and validation policy

| Field | Type | Required | Validation |
|---|---|---:|---|
| schemaVersion | string | Yes | supported schema version only |
| projectId/planId/revisionId | opaque ID | Yes | must resolve and belong to authenticated tenant |
| revisionNumber | positive integer | Yes | monotonic within plan |
| revisionHash | server hash | Yes at persisted snapshot | recomputed server-side |
| canvas width/height | integer | Yes | allowlisted profile bounds; even dimensions where codec requires |
| fps numerator/denominator | integer pair | Yes | supported rational frame rates only |
| scene id/order | ID/integer | Yes | unique scene ID; deterministic order |
| startFrame/durationFrames | integer | Yes | start ≥ 0; duration > 0; end within plan duration |
| composition/style | registered ID/version | Yes | registry lookup and compatibility check |
| assetIds | ID array | No | each asset accessible, ready, scanned and version-pinned |
| animation | typed array | No | allowlisted primitive; bounded values and intervals |
| transition | typed object | No | registered transition and duration within scene constraints |
| audio cues | typed array | No | valid audio asset, sample offset and track rules |
| subtitles | typed array | No | valid text length, frame interval and track |

### 8.4 Unsupported feature behavior

Reject the plan during validation with `UNSUPPORTED_CAPABILITY`, include scene ID and capability ID, and show a repair path. Do not silently downgrade style, composition, transition, frame rate, or requested quality. A user-approved explicit alternative produces a new plan revision.

### 8.5 Compatibility and migrations

Schema changes are versioned. A migration transforms immutable old revisions into new preview/revision data; it never mutates a previously approved revision or render snapshot. Renderer supports only declared schema versions. Unknown future major versions fail closed. Store the schema version and renderer compatibility range on every job.

## 9. Timeline and Frame-Time Model

### 9.1 Canonical time

Represent video positions as integer frames at rational FPS `fpsNumerator/fpsDenominator`. For 30 fps, frame 90 is exactly 3 seconds. For audio, retain source sample rate and sample offsets; conversion to frame boundaries uses integer/rational arithmetic and a documented rounding mode. Never repeatedly add floating-point seconds.

### 9.2 Conversion

For frame `f`, seconds are `f * fpsDenominator / fpsNumerator`. For source audio sample `s` at sample rate `R`, time is `s/R`; map to nearest frame using a single specified rounding rule at import/compilation. Preserve original sample offsets for precise audio rendering.

### 9.3 Timeline rules

- Every scene has `startFrame`, `durationFrames`, and derived `endFrame` (exclusive).
- Stable sort: track order, start frame, explicit z/order, stable ID.
- Overlap is allowed only where track semantics permit it (e.g. overlays/audio crossfade); same exclusive primary video track cannot overlap unless a composition explicitly declares layered behavior.
- Gaps must be intentional and represented by a background/hold/blank policy; unplanned gaps fail validation.
- Transition frames are included in scene/track scheduling using one documented overlap model; avoid double-counting duration.
- Subtitle cues must fall within the rendered interval and use a consistent end-exclusive boundary.
- Word timestamps are preserved in source time and mapped to frames only for display/sync; estimated timing is marked as such.

### 9.4 Timeline example

```json
{
  "timebase": { "fpsNumerator": 30, "fpsDenominator": 1, "audioSampleRate": 48000 },
  "durationFrames": 900,
  "tracks": [
    { "id": "video-main", "kind": "video", "clips": [
      { "sceneId": "scn_01", "startFrame": 0, "durationFrames": 180, "endFrameExclusive": 180 },
      { "sceneId": "scn_02", "startFrame": 180, "durationFrames": 240, "endFrameExclusive": 420 }
    ]}
  ]
}
```

## 10. Video Engine Registry

### 10.1 Registry contract

An engine is a pinned, allowlisted implementation package/image, not a user-uploaded executable. Registry fields: `engineId`, semantic version, image digest, schema compatibility, supported styles, aspect ratios, resolutions/FPS, scene types, compositions, primitives, transitions, effects, required assets/fonts, resource profile, validation suite, output limitations, license/SBOM/provenance, security review, status (`draft`, `testing`, `verified`, `disabled`, `deprecated`).

### 10.2 Candidate engine profiles

| Candidate | Status from inspected evidence | Required proof |
|---|---|---|
| `vistoon-demo-kit@0.1.0` | Current reference engine; not full visual engine | regression suite, resource limits, security hardening |
| Remotion-based engine | Proposed; package/compositions not found | inspect supplied kit, pinned versions, isolated bake-off, golden renders |
| 2D animation / stickman | Product candidate; not verified by this repo | registered scene primitives, character assets, motion tests, visual QA |
| Cinematic/explainer/documentary/motion graphics | Product candidates | per-style engine/composition coverage and verified test renders |

### 10.3 Selection and fallback

Select only from server registry using project-approved style, requested capability, profile, and compatibility. If no compatible engine exists, fail preflight with explicit explanation. Fallback is allowed only to an explicitly declared compatible engine/profile and only after user confirmation if visual result materially differs. Never mark an engine/style VERIFIED without a successful isolated test and QA.

## 11. Composition Registry

A composition is a registered versioned React/Remotion or other engine component with typed inputs and bounded output. Candidate IDs: `title-intro`, `narration-scene`, `character-scene`, `split-screen`, `infographic`, `timeline`, `chart`, `text-highlight`, `outro`. These are examples, not claims of existing components.

Each registry entry defines ID/version, engine compatibility, input schema, defaults, asset requirements, layout constraints, deterministic behavior, preview behavior, test fixtures, dependency digest, and unsupported combinations. Composition props are schema-validated; no dynamic import or component name from user data. Previews use the same version as the final job.

## 12. Animation Primitive System

Allowed primitive families may include transform (x/y position, scale, rotation), opacity, bounded motion path, camera pan/zoom presets, character rig actions, text reveal, layer entrance/exit, and registered transitions. Values are numeric with explicit units and min/max. Easing is enum-based (`linear`, `ease-in`, `ease-out`, `ease-in-out`, registered curves). Interpolation uses deterministic frame-indexed functions. No arbitrary JS expression, CSS string, SVG markup, script, or user-defined function.

## 13. Visual Style System

Style profiles define palette tokens, typography/font IDs, background/texture presets, illustration/character direction, lighting presets, composition preferences, motion language, transition defaults, and asset requirements. Style profiles are immutable versioned records. Publishing is admin-only. Uploaded style/setup packages are quarantined, inspected and tested in isolated environments; never execute them on the API server. Style state must progress through draft → static validation → isolated test → human/automated QA → verified/published. A changed style version does not mutate approved plan revisions. Current SQLite has `animation_styles`, `style_tests`, and package concepts; publication bypass is a known security finding requiring remediation before release.

## 14. Asset Management and Preparation

### 14.1 Asset lifecycle

`initiated → uploaded/quarantined → scanning → validated/ready` or `rejected`; derived artifacts move through `processing → ready/failed`. Deletion is asynchronous and idempotent.

### 14.2 Asset metadata

Store opaque asset ID, owner/project, object key, checksum, detected MIME, byte size, dimensions, duration, codec, sample rate/channels where relevant, scan status, decoder validation, rights/provenance metadata, version, created/expiry times, and parent/source relationship. Never store a signed URL as identity. Never pass user filename directly to filesystem path.

### 14.3 Preparation

- Images: decode, pixel/dimension limits, orientation normalization, color profile handling, safe re-encode.
- Audio: decode, duration/channel/sample-rate checks, normalized working copy.
- Video: probe via structured ffprobe, decode test, duration/codec/profile checks, thumbnail extraction.
- Fonts: only allowlisted licensed fonts; reject untrusted font files in production renderer until isolated review.
- SVG: sanitize/rasterize; disable scripts, external references and embedded active content.
- Archives: central-directory inspection, traversal prevention, compressed/uncompressed/entry count caps, bomb detection; never execute contents on API server.

### 14.4 Missing assets

Required asset missing/unavailable/quarantined → fail preflight. Optional asset fallback must be explicit in the plan and composition contract. Do not substitute arbitrary stock content. Cache keys include content hash, engine/composition/style version and relevant render params; private cache namespace must prevent cross-tenant disclosure.

## 15. Audio and Narration Synchronization

### 15.1 Pipeline

```mermaid
flowchart TD
  A[Uploaded or Provider Audio] --> B[Quarantine + Decode Validation]
  B --> C[Metadata / Duration / Sample Rate]
  C --> D[Normalized Working Copy]
  D --> E[Transcription]
  E --> F[Forced Alignment]
  F --> G[Timestamp Validation]
  G --> H[Human Correction if Needed]
  H --> I[Immutable Alignment Version]
  I --> J[Scene / Subtitle Mapping]
  J --> K[Mix + Encode]
  K --> L[Final A/V Sync QA]
```

### 15.2 Alignment contract

Each word/segment record contains stable index, text, start/end in integer samples or rational time, confidence, source (`forced_alignment`, `manual`, `estimated`), alignment engine/version, audio asset version/hash, and correction provenance. Require `start < end`, monotonic ordering unless overlapping speech is explicitly modeled, and end within decoded audio duration. Estimated alignment cannot be represented as verified word-level alignment.

### 15.3 Missing or conflicting timing

- Missing timestamps: request alignment or explicitly create estimated segment timing; show status clearly. Never fabricate precision.
- Audio longer than visual plan: propose plan extension/reflow and require new revision; do not truncate silently.
- Visual plan longer than audio: use declared hold/ambient ending or require user edit; no implicit padding beyond profile policy.
- Word crosses scene boundary: map by actual timestamp; subtitle may split only at a safe token boundary or remain on one scene according to subtitle rules.
- Silence: preserve meaningful pauses; detect only as measured signal; never remove automatically unless user-approved edit.
- Drift: use common sample/frame timebase and final sync measurement; avoid independent floating-point durations.

### 15.4 Mixing and mastering

Separate voice, music, and effects tracks. Apply explicit gain, ducking, fades, and limiter settings from approved mix profile. Detect clipping/true peak and unexpected silence. The current code uses a generated sine bed and FFmpeg sidechain/loudnorm with `-14 LUFS` and `-1 dBTP` targets; these are current implementation settings, not universal output promises. Targets are profile-specific and must be confirmed by product requirements and platform delivery needs. Use two-pass loudness normalization where required for accurate target matching. Record measured integrated loudness, loudness range, true peak, sample rate, channels, and QA policy version.

## 16. Storyboard Preview and Editing

Storyboard is a review surface generated from the current plan revision. Each thumbnail identifies scene ID, revision ID/hash, engine/composition version, and preview status. Editing operations are typed commands with expected revision number/hash. Successful material edits create a new immutable revision, run validation, regenerate affected previews, and invalidate prior approval. Non-material UI state (zoom/panel position) is not part of plan revision. Preview artifacts are private, expiring or lifecycle-managed, and clearly labeled as previews.

## 17. Production-Plan Approval and Revision Integrity

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Validated: schema + asset + capability checks
  Validated --> Reviewable: storyboard ready
  Reviewable --> Editing: user edits
  Editing --> Draft: new immutable revision
  Reviewable --> Approved: authorized user approves exact hash
  Approved --> Enqueued: transaction validates current revision
  Approved --> Draft: material change creates new revision
  Enqueued --> Rendering
  Rendering --> Completed: output + QA pass
  Rendering --> Failed: terminal failure
```

Approval record fields: approval ID, project/plan/revision IDs, revision hash, approver user ID, permission snapshot, timestamp, approval policy version, validation evidence reference, status/revocation reason. Approval is immutable; revocation is an appended event. Database/service must enforce current revision equality under transaction/lock. Render enqueue and worker start both re-check exact revision/hash/approval. Job snapshot includes canonical plan bytes/hash, asset version hashes, engine image digest, composition/style versions, render profile, and approval ID. Any mismatch fails closed.

## 18. Render Job Lifecycle

### 18.1 States

Proposed canonical states: `queued`, `claimed`, `preparing`, `rendering`, `encoding`, `validating`, `uploading`, `completed`, `failed`, `cancel_requested`, `cancelled`, `dead_letter`. Detailed progress is a separate field/event, not a proliferating state enum. State transitions are compare-and-swap/transactional and recorded in append-only job events.

### 18.2 Render request example

```json
{
  "projectId": "prj_01JEXAMPLE",
  "planId": "pln_01JEXAMPLE",
  "revisionId": "rev_01JEXAMPLE",
  "revisionHash": "sha256:SERVER_VERIFIED_HASH",
  "approvalId": "apr_01JEXAMPLE",
  "renderProfile": { "id": "landscape-1080p30-h264", "version": "1.0.0" },
  "idempotencyKey": "client-generated-random-key"
}
```

The authenticated API derives user/tenant, verifies ownership, approval and quota; client does not submit trusted owner IDs, cost, status, or storage path.

### 18.3 Status response example

```json
{
  "job": {
    "id": "rnd_01JEXAMPLE",
    "status": "validating",
    "progress": 0.72,
    "revisionId": "rev_01JEXAMPLE",
    "createdAt": "2026-11-24T10:00:00Z",
    "updatedAt": "2026-11-24T10:04:00Z"
  },
  "output": null,
  "failure": null
}
```

Progress is illustrative. Do not expose worker paths, environment, secrets, internal stack traces, or raw provider payloads.

### 18.4 State machine

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> claimed
  claimed --> preparing
  preparing --> rendering
  rendering --> encoding
  encoding --> validating
  validating --> uploading: QA passed
  validating --> failed: QA failed
  uploading --> completed: object verified + DB commit
  claimed --> queued: lease expired and retry budget remains
  preparing --> failed
  rendering --> failed
  encoding --> failed
  uploading --> failed
  queued --> cancelled
  claimed --> cancel_requested
  preparing --> cancel_requested
  rendering --> cancel_requested
  encoding --> cancel_requested
  cancel_requested --> cancelled
  failed --> queued: authorized retry within budget
  failed --> dead_letter: retries exhausted
```

## 19. Render Queue Architecture

### 19.1 Target topology

API writes job and outbox event in one DB transaction. Dispatcher publishes outbox item to durable queue. Worker claims queue item and obtains DB lease. Queue technology is unresolved: existing SQLite polling is current; Redis/BullMQ is a candidate only if consistent with approved deployment. Do not add Redis merely by preference. Evaluate managed queue or Postgres-backed queue for operational complexity, delivery semantics, delayed retry, observability and cost.

### 19.2 Fairness and backpressure

Use bounded per-user active-job limits, weighted queues/priority classes, global admission controls, queue age alarms, resource-class routing, and quotas. Small jobs must not starve behind long jobs. Priority cannot bypass safety, approval, billing, or resource caps. Reject/defer new work when capacity/credit policy says so; do not accept unlimited jobs.

### 19.3 Retry policy

Retry only transient failures (worker interruption, transient storage/provider/network failure) with bounded exponential backoff + jitter. Schema errors, unsupported engine capability, invalid asset, missing approval, deterministic renderer bugs, policy violations and QA failures are non-retryable unless a specific repair action is performed. Attempts have max count, timeout, error class, worker image digest and timestamps. Dead-letter jobs require operator review; no infinite retries.

## 20. Worker Architecture and Isolation

### 20.1 Worker execution sequence

```mermaid
sequenceDiagram
  participant Q as Queue
  participant O as Orchestrator
  participant DB as Database
  participant W as Isolated Worker
  participant S as Private Storage
  participant QA as QA Service
  Q->>O: job reference
  O->>DB: claim lease + verify state
  DB-->>O: immutable snapshot reference
  O->>W: short-lived scoped job capability
  W->>DB: verify revision/approval through narrow service
  W->>S: fetch authorized assets
  W->>W: render, mix, encode
  W->>QA: candidate artifact
  QA->>S: verify uploaded object/checksum
  QA->>DB: persist QA evidence + completion transaction
  DB-->>Q: terminal state/outbox event
```

### 20.2 Worker lifecycle and isolation

Workers are separate cloud compute units from API and AI planning services. Prefer one job per ephemeral container/VM sandbox. Pin container image by digest, renderer dependency lockfile, fonts, FFmpeg build and engine version. Use non-root user, read-only root filesystem, isolated writable scratch volume, seccomp/AppArmor or equivalent, dropped capabilities, PID/CPU/RAM/disk/time limits, no Docker socket, no host mounts, no broad cloud credentials, and default-deny egress.

Worker receives a short-lived job-scoped token or signed manifest granting access only to exact asset object keys and output prefix. It must not query arbitrary tenant data. Secrets for AI/payment providers are not mounted in render workers. Worker heartbeat updates lease; lease expiry allows controlled recovery. Cancellation sends cooperative signal then kills process/container after grace period. Clean workspace after output upload/retention policy; preserve only redacted diagnostics.

## 21. Renderer Core and Execution

### 21.1 Adapter boundary

Keep orchestration separate from composition rendering. A stable engine adapter should expose operations conceptually equivalent to:

- `validatePlan(snapshot, registry) -> ValidationReport`
- `prepareAssets(snapshot, scopedAssetAccess) -> PreparedAssetManifest`
- `compileTimeline(snapshot) -> CompiledTimeline`
- `renderPreview(snapshot, previewProfile) -> PreviewArtifact`
- `render(snapshot, renderProfile, workspace) -> RenderArtifact`
- `probe(artifact) -> MediaMetadata`
- `cleanup(workspace) -> CleanupReport`

All operations have typed inputs/outputs, timeouts, cancellation, structured errors, and engine version. Adapter contract version is independent of product API version.

### 21.2 Determinism

For fixed canonical plan bytes, asset hashes, engine/composition/style versions, render profile, fonts, codec build and runtime image, output should be reproducible subject to documented nondeterminism (e.g. codec threading or provider output). Pin inputs and record provenance. Do not promise bit-for-bit equality until golden tests demonstrate it. Cache only deterministic sub-artifacts with complete cache key.

## 22. FFmpeg and Remotion Integration

### 22.1 FFmpeg

Use FFmpeg for deterministic encoding, muxing, audio processing and approved filters. Build command args from typed internal structures; never concatenate user strings into shell commands or filtergraphs. Execute argv arrays with shell disabled. Pin FFmpeg build, record version, set timeouts, resource limits and sanitized logs. Use FFprobe JSON output (`-of json`) for reliable metadata; current implementation parses FFmpeg stderr and should be replaced for production correctness.

### 22.2 Remotion

Remotion is a candidate integration, not an existing proven renderer in the inspected repo. `playwright-core` alone does not mean Remotion is installed. Inspect and reuse the supplied prebuilt setup if supplied; record package lock, entry point, composition IDs, browser version, licensing, renderer API, required fonts, environment, output format, resource profile, and security model. Do not rebuild its renderer from scratch. Integrate through the engine adapter and run isolated smoke/golden renders. Keep Remotion render process inside isolated worker; never execute package uploads on API server.

### 22.3 Integration decision gate

Before adoption: inventory files and package provenance; install only in isolated disposable test environment; inspect scripts/dependencies; SBOM/license/security scan; test one minimal composition and each proposed capability; verify determinism/resource limits/cancellation; validate output via FFprobe/QA; compare against existing engine. If kit is unavailable, record BLOCKED rather than inventing its contents.

## 23. Output Profiles and Encoding

Output profiles are versioned registry records, not arbitrary client combinations. Candidate aspect ratios: 16:9, 9:16, 1:1; support only after composition coverage. Each profile specifies width/height, rational FPS, container, video/audio codec, bitrate/CRF or quality mode, pixel format, color metadata, audio sample rate/channels, subtitle behavior, max duration/size, and required QA. Defaults must come from approved product scope; no universal profile is asserted here. Current code uses H.264 (`libx264`), AAC, yuv420p and 30fps in the demo path; this is observed implementation, not a complete product output matrix.

## 24. Quality Assurance Pipeline

### 24.1 Gates

1. Preflight: plan schema, ownership, approval, asset status, registry compatibility, profile, quotas.
2. Render-stage: all scenes rendered, expected frame count, no missing assets, process exit success.
3. Media validation: file exists/nonzero, container readable, video stream present, required audio present, codec/resolution/FPS/duration match.
4. Timeline: scene order, duration, no unintended gaps/overlaps, subtitle bounds, audio sync tolerance.
5. Audio: loudness, true peak, clipping, unexpected silence, channel/sample-rate policy.
6. Visual: black frame intervals, blank scenes, dimensions, aspect ratio, missing layers/assets/fonts, sampled-frame bounds/text clipping where automated detector is reliable.
7. Delivery: object checksum, uploaded bytes match, object metadata, output DB row and QA evidence committed.

### 24.2 QA result example

```json
{
  "schemaVersion": "1.0.0",
  "jobId": "rnd_01JEXAMPLE",
  "revisionHash": "sha256:SERVER_VERIFIED_HASH",
  "policyVersion": "qa-profile-1.0.0",
  "status": "passed",
  "measuredAt": "2026-11-24T10:20:00Z",
  "media": { "container": "mp4", "videoCodec": "h264", "audioCodec": "aac", "width": 1920, "height": 1080, "fps": "30/1", "durationMs": 30000, "sizeBytes": 12345678 },
  "checks": [
    { "id": "container-readable", "status": "passed", "severity": "error", "evidence": "ffprobe-json" },
    { "id": "audio-video-sync", "status": "passed", "severity": "error", "measuredMs": 34, "thresholdMs": 100 }
  ],
  "warnings": [],
  "artifactSha256": "sha256:OUTPUT_HASH"
}
```

### 24.3 Severity and completion

- `error`: blocks completion; no delivery as successful.
- `warning`: may pass only if policy explicitly allows and user-visible limitation is disclosed.
- `info`: measurement only.

Automated checks cannot reliably judge all artistic quality. Human review may be required for style verification, rights, typography, composition and subjective quality. Current code measures output size, dimensions, duration, stream presence, loudness and blackdetect. It does not fully validate subtitle accuracy, frame-level text clipping, scene semantics, visual quality, rights, or robust A/V sync. Current QA includes a 60 MiB beta size cap and -14 LUFS target; both are current implementation choices requiring product-policy review. The true-peak measurement parser currently reads a `Peak` field from ebur128 output and must be verified as true-peak semantics before asserting dBTP.

### 24.4 Completion invariant

A render is `completed` only if: the exact approved revision/hash is still valid; worker execution succeeded; final output is readable and meets profile; required QA passes; private object upload is verified; output record and QA evidence are persisted atomically/transactionally; and no cancellation/ownership/security failure occurred. A successful FFmpeg exit alone is insufficient.

## 25. Storage and Delivery

### 25.1 Media asset lifecycle

```mermaid
stateDiagram-v2
  [*] --> initiated
  initiated --> uploaded
  uploaded --> quarantined
  quarantined --> scanning
  scanning --> validated: scan + decode pass
  scanning --> rejected: malicious / unsupported
  validated --> derived: thumbnail / normalized copy
  derived --> ready
  ready --> deletion_pending
  rejected --> deletion_pending
  deletion_pending --> deleted: object + DB cleanup reconciled
```

### 25.2 Storage and delivery rules

Use private object storage as approved by infrastructure decision. Cloudflare R2 is only a candidate; not observed as configured. Object key pattern should be opaque and tenant/project scoped, e.g. `t/{tenantOpaque}/p/{projectOpaque}/assets/{assetOpaque}/{version}/{contentHash}` and `.../renders/{jobOpaque}/{artifactType}/{contentHash}`. Avoid raw user names. Signed download URLs are short-lived and generated after authorization; never persist them as permanent references.

Storage classes: source assets, validated derivatives, preview/storyboard, render scratch/intermediate, final output, diagnostics. Scratch/intermediate data gets lifecycle cleanup. Final outputs follow approved retention/account deletion rules. Upload completion verifies checksum and object metadata. Failed upload retries must be idempotent. Orphan reconciliation compares DB records and object inventory; deletion uses outbox workflow and handles backup retention transparently.

## 26. Security Architecture

### 26.1 Threat controls

| Threat | Required control |
|---|---|
| Malicious upload/decoder exploit | quarantine, allowlisted formats, patched decoder, sandboxed probe/decode, limits |
| Path traversal/filename abuse | opaque keys, canonicalization, no user path concatenation |
| Zip/decompression bomb | central directory limits, size/ratio/count caps, isolated inspection |
| Malicious SVG/HTML/font | sanitize/rasterize, scripts/external refs disabled, font allowlist |
| FFmpeg parser exploit | isolated worker, patched pinned build, no secrets, resource limits |
| Arbitrary code execution | no user/AI code; declarative capability registry only |
| SSRF | no arbitrary URL fetch; egress deny; controlled proxy if required |
| Cross-tenant access | RLS + backend authorization + job-scoped object capabilities |
| Resource exhaustion | CPU/RAM/disk/PID/time caps, queue quotas, admission control |
| Secrets exposure | secrets outside worker, env allowlist, redacted logs |
| Package supply chain | admin-only upload/publish, static inspection, isolated test, SBOM, signed digest |

### 26.2 Mandatory controls

- API server never executes uploaded packages.
- Workers are least-privilege, ephemeral, isolated from API and other tenants.
- No broad service-role key in render containers.
- Worker network egress deny-by-default.
- No arbitrary command, JS, filtergraph, path or URL from AI plan.
- Validate all inputs server-side and again in worker.
- Enforce tenant ownership on every asset and plan reference.
- Pin engine image and dependencies; scan SBOM.
- Apply CPU, RAM, disk, process, wall-clock and output-size caps.
- Keep raw prompt, media, credentials and signed URLs out of ordinary logs.
- Maintain tamper-resistant audit events for approvals, package publication, render actions and admin access.

### 26.3 Known current gaps

Security documents identify worker subprocess inheriting process environment, lack of dedicated CSRF enforcement, style publication transition bypass, source-asset ownership gaps, and other application findings. Worker isolation, storage isolation and approval binding are not production-complete. These remain blockers; this specification does not remediate them.

## 27. Failure Handling and Recovery

### 27.1 Failure recovery flow

```mermaid
flowchart TD
  ERR[Stage failure] --> CLASS{Classify error}
  CLASS -->|Transient| BUDGET{Retry budget left?}
  BUDGET -->|Yes| BACKOFF[Backoff + jitter]
  BACKOFF --> RECLAIM[Requeue / reclaim lease]
  RECLAIM --> RUN[Retry from safe checkpoint]
  BUDGET -->|No| DLQ[Dead letter + alert]
  CLASS -->|Permanent| SAFE[Persist sanitized failure]
  CLASS -->|Cancellation| STOP[Stop process + cleanup]
  RUN --> VERIFY[Revalidate approval and inputs]
  VERIFY --> DONE[Continue pipeline]
  SAFE --> NOTIFY[Notify user / operator]
  DLQ --> NOTIFY
  STOP --> RELEASE[Release eligible reservation once]
```

### 27.2 Failure matrix

| Failure | Classification | Action |
|---|---|---|
| AI provider unavailable | transient | bounded retry/fallback only if user-approved; preserve request state |
| Malformed scene JSON | permanent until repaired | reject; return field/scene validation details |
| Missing/unscanned asset | permanent until asset ready | block preflight; never fetch arbitrary replacement |
| Audio alignment failed | conditional | retry approved aligner; allow explicit estimated/manual path if UX permits |
| Missing/stale approval | permanent | reject enqueue/start; require new approval |
| Worker crash/lease expiry | transient | reclaim with bounded attempts; cleanup old workspace |
| FFmpeg/Remotion error | classify | retry only transient infrastructure errors; deterministic render bug goes terminal |
| Storage upload failed | transient | retry idempotently; verify checksum before completion |
| DB update failed after upload | recoverable | reconcile object/job; idempotent completion transaction |
| User cancellation | terminal | signal worker, kill after grace, release eligible reservation once |
| Duplicate request | idempotent | return existing job for same key/hash; conflict for changed hash |
| Provider callback/event missing | reconciliation | poll provider if supported; do not double charge |
| QA failed | usually terminal | retain diagnostics, no successful output; retry only after identified fix |

### 27.1 Failure report example

```json
{
  "jobId": "rnd_01JEXAMPLE",
  "status": "failed",
  "failure": {
    "code": "ASSET_DECODE_REJECTED",
    "category": "input_validation",
    "retryable": false,
    "stage": "preparing",
    "safeMessage": "A referenced media asset could not be validated.",
    "correlationId": "cor_01JEXAMPLE"
  },
  "attempt": { "number": 1, "maxAttempts": 3 }
}
```

Never return raw stack trace, local paths, command lines, secrets or arbitrary FFmpeg stderr to users. Error summaries are sanitized; detailed diagnostics are access-controlled and redacted.

## 28. Performance and Scalability

100,000 registered users is a long-term product target, not a concurrent-render guarantee. Capacity depends on active render rate, duration, resolution, codec, scene complexity, cache hit ratio, worker resources, storage bandwidth and queue policy. Do not assert capacity without load tests.

Measure: queue depth/age, accepted jobs, jobs per user, active workers, render seconds per output second, CPU/RAM/disk, encode speed, temp storage, storage upload throughput, provider latency, DB pool saturation, retry/failure rate, QA pass rate, cost per render minute and cache hit ratio. Scale workers horizontally by resource class only after benchmarks. Apply backpressure and quotas. Kubernetes is not a prerequisite; choose orchestration based on operational needs and team capability. Partition high-write tables only after measured growth/query patterns justify it.

### 28.1 Benchmark methodology

Create representative fixture suite: short/long durations, landscape/vertical/square, audio/no audio, simple/complex scenes, large assets, subtitle-heavy, cache hit/miss. Run isolated tests at increasing concurrency. Capture p50/p95/p99 queue wait, render wall time, CPU/RAM/disk, bytes, failure rate and cost. Repeat after renderer/image changes. Define SLOs only after baseline and product promises are approved.

## 29. Observability and Monitoring

Emit structured JSON logs with UTC timestamp, service, environment, trace/request/job/attempt IDs, tenant pseudonymous ID, engine/image digest, stage, status, duration and sanitized error code. Never log cookies, auth headers, tokens, provider keys, signed URLs, raw user media, raw prompts by default, or full worker environment.

Metrics: queue depth/oldest age, dispatch lag, active/idle workers, lease expiries, retries, dead letters, cancellation latency, render duration, frames/sec, CPU/RAM/disk, encode speed, output bytes, QA checks/pass rate, sync drift, cache hit ratio, upload latency, orphan count, provider errors/latency and cost variance. Trace API → DB/outbox → queue → worker → storage → QA. Alerts cover queue starvation, repeated engine failure, worker crash loop, resource exhaustion, security denials, unusual tenant usage and storage reconciliation drift.

## 30. Database Integration

Use proposed `docs/database/DATABASE_SCHEMA.md` as the target model, not as current DB evidence. Relevant proposed entities include projects, assets, scripts/versions, production plans/revisions/approvals/scenes, audio/transcripts/alignments, render jobs/attempts/events/outputs/QA, usage/credit records, outbox and audit events. Current implementation uses SQLite tables including `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `project_assets`, `animation_styles`, `style_tests`, `scripts`, and related entities.

Important invariants:

- immutable `plan_revisions` and content hash;
- approval FK/unique relation to exact revision/hash;
- render job references exact approved revision and approval;
- transactionally create job + credit reservation + outbox item (as billing design requires);
- job state transition guarded by expected state/version;
- unique idempotency key per owner/operation;
- output record only after verified upload and QA evidence;
- append-only attempts/events/ledger/audit records;
- worker claim via lease/atomic claim (e.g. `FOR UPDATE SKIP LOCKED` where PostgreSQL chosen).

No migration or live database change was performed.

## 31. API Integration

`docs/api/API_SPEC.md` documents current route inventory and proposed target contracts. Current API has render preparation, approval/rejection, render job list/detail/events/storyboard/retry concepts; it does not establish the full target versioned API or distributed worker integration. Target API operations should include plan create/revision/update/validate, storyboard preview, approve exact revision, enqueue render with idempotency, get job/status/events, cancel, retrieve authorized output, and admin engine/style management. Exact endpoint names and payloads must be reconciled with API_SPEC before implementation.

Public API returns sanitized user-safe status only. Do not expose internal database schema, storage keys, local paths, worker assignments, engine package contents, credentials or raw errors. Use pagination, optimistic concurrency, ownership checks, rate limits and idempotency. API must not directly run long render tasks.

## 32. Testing Strategy

### 32.1 Unit tests

- Canonical schema required/optional fields and rejection of unknown executable fields.
- Timeline integer-frame conversions and boundary rounding.
- Scene order/duration/overlap/gap invariants.
- Engine/composition/style registry compatibility.
- Animation parameter bounds.
- Revision canonicalization/hash stability.
- Asset ownership/status validation.
- Idempotency key/request hash behavior.
- Job transition legality and retry classification.
- Audio sample/frame mapping.

### 32.2 Integration tests

- Plan revision → storyboard → edit → new revision → prior approval invalidation.
- Approve exact revision → enqueue; stale revision/hash rejected.
- Worker independently rejects tampered or stale snapshot.
- Duplicate enqueue returns same job and never double-reserves/charges.
- Worker crash/lease expiry/recovery.
- Cancellation during preparation/render/upload.
- Asset access cross-tenant denial.
- Storage upload checksum mismatch and retry.
- QA failure blocks output completion.
- Database failure after upload reconciles without duplicate output.

### 32.3 Renderer tests

- Golden render fixtures per engine/composition/profile.
- Frame count and dimensions exact.
- Deterministic output or documented tolerance.
- Audio/video sync with known sample fixtures.
- Font availability and text clipping fixtures.
- Malformed media, zip bomb, malicious SVG and huge dimensions in isolated sandbox.
- Resource-limit enforcement and timeout.
- FFmpeg/Remotion version upgrade regression suite.

### 32.4 Security tests

- No shell injection through text, filename, metadata, scene JSON or asset path.
- No arbitrary JS/eval/import or FFmpeg filtergraph injection.
- Worker has no unrelated tenant data or API/payment secrets.
- Egress restrictions and SSRF denial.
- Cross-tenant object key access denied.
- RLS and backend authorization negative tests.
- Package uploads never execute on API.
- Logs redact secrets and user content.
- Render completion cannot bypass approval/QA.

### 32.5 End-to-end acceptance

One supported profile: create project → upload valid assets → create script/audio → plan scenes → render storyboard → edit → approve exact revision → enqueue → isolated worker renders → QA passes → private download authorized. Repeat with stale approval, malicious asset, cancellation, duplicate request, worker crash and QA failure; each must fail safely.

## 33. Deployment and Operations

### 33.1 Deployment topology

```mermaid
flowchart TB
  subgraph Public[Public zone]
    CDN[Web CDN]
    WEB[Browser]
  end
  subgraph Control[Private control plane]
    API[API service]
    AI[AI adapters]
    DISP[Outbox dispatcher]
  end
  subgraph Data[Managed data services]
    PG[(PostgreSQL)]
    QUEUE[(Durable queue)]
    STORE[(Private object storage)]
    OBS[Metrics / logs / traces]
  end
  subgraph Compute[Isolated render plane]
    W1[Ephemeral worker]
    W2[Ephemeral worker]
  end
  CDN --> WEB
  WEB --> API
  API --> PG
  API --> AI
  API --> DISP
  DISP --> QUEUE
  QUEUE --> W1
  QUEUE --> W2
  W1 <--> STORE
  W2 <--> STORE
  API --> STORE
  API --> OBS
  W1 --> OBS
  W2 --> OBS
```

### 33.2 Deployment and operations controls

Separate API/control plane, queue/dispatcher, AI provider adapters, render workers, PostgreSQL, object storage, and telemetry. Build immutable worker images with pinned dependencies, SBOM and provenance. Deploy staging first; run schema/contract/golden/security tests; perform canary and rollback checks. Never run migrations at API startup. Workers pull only approved image digests. Secrets managed by platform secret manager; do not bake into images or worker job payload. Backups and object versioning must be tested with restore drills. Incident response includes queue pause, worker image disable, credential revocation, affected output quarantine and customer communication.

Current source snapshot has no evidenced production cloud worker deployment, managed queue, PostgreSQL/Supabase deployment, object store/CDN, CI/CD deployment pipeline or centralized tracing configuration. Do not imply otherwise.

## 34. Implementation Roadmap

### Phase 1 — Foundation

**Deliverables:** inspect supplied renderer package; stable engine adapter; canonical schema and validator; integer-frame timeline; registry contract; one isolated basic render worker.  
**Dependencies:** renderer package access/provenance, schema review, cloud worker decision.  
**Acceptance:** schema fixtures pass; deterministic timeline tests; one registered composition renders in isolated worker; output probe and QA pass.  
**Risks:** missing package, dependency/license issues, scope creep.  
**Definition of done:** code and tests prove one narrow supported profile end-to-end; no style marked verified without isolated test.

### Phase 2 — Core Video Production

**Deliverables:** script-to-scene plan adapter, storyboard preview, editable immutable revisions, audio upload/provider adapter, explicit approval and enqueue.  
**Dependencies:** API/database contracts, voice provider choice, approval policy.  
**Acceptance:** edits invalidate old approval; render enqueue rejects unapproved/stale revisions; one supported production flow succeeds.  
**Definition of done:** contract and integration tests pass; no bypass exists.

### Phase 3 — Advanced Rendering

**Deliverables:** additional verified engine/composition profiles, animation primitives, asset prep, subtitles and real alignment.  
**Dependencies:** visual style specs, licensed assets/fonts, alignment provider decision.  
**Acceptance:** each capability has golden tests, resource profile and documented limitations.  
**Definition of done:** only tested capabilities are enabled in product registry.

### Phase 4 — Production Reliability

**Deliverables:** durable queue/outbox, isolated workers, leases/recovery, cancellation, QA, observability, storage lifecycle and security hardening.  
**Dependencies:** queue/cloud infrastructure, object store, security review.  
**Acceptance:** crash/retry/cancel/tenant-isolation/QA failure tests pass; restore and incident drills complete.  
**Definition of done:** no critical/high launch blockers; independent security review and operational runbooks.

### Phase 5 — Scale and Optimization

**Deliverables:** benchmark suite, worker autoscaling if justified, queue fairness, caching and cost controls.  
**Dependencies:** real traffic and render telemetry.  
**Acceptance:** declared workload passes agreed capacity and cost targets with headroom.  
**Definition of done:** performance targets supported by repeatable test evidence, not estimates.

No arbitrary completion dates are assigned because verified team capacity and infrastructure availability are unknown.

## 35. Open Decisions and Risks

| ID | Decision / conflict | Why it matters | Recommended next step | Status |
|---|---|---|---|---|
| VP-001 | Original planning conversation/export unavailable | Product priority and prior renderer commitments cannot be independently confirmed | Provide export or confirm source decisions | Open |
| VP-002 | Prebuilt `studio-kit.zip` / Remotion setup not present in inspected archive | Cannot inventory/reuse its exact compositions or dependencies | Supply package/workspace; inspect before design changes | Blocked |
| VP-003 | Renderer target technology | Current Pillow/FFmpeg demo vs proposed Remotion integration | Adapter-based bake-off; no wholesale rewrite | Open |
| VP-004 | Queue technology | SQLite polling current; distributed queue target unspecified | Compare managed queue/Postgres queue/Redis-BullMQ against ops needs | Open |
| VP-005 | Worker runtime/orchestrator | No production isolation infrastructure evidenced | Choose container/VM platform and threat model | Open |
| VP-006 | Object storage and region | Local filesystem current; cloud provider not confirmed | Approve provider, region, retention, egress | Open |
| VP-007 | Voice provider and billing | ElevenLabs referenced but not verified integration | Approve provider adapters, voice rights and caps | Open |
| VP-008 | Transcription/alignment engine | No real forced alignment found | Benchmark approved options; no fake timestamps | Open |
| VP-009 | Output profile matrix | Current code uses 30fps/H.264/AAC demo settings | Approve profiles, codec and platform requirements | Open |
| VP-010 | QA thresholds | Current 60 MiB and loudness values are demo policy | Product/audio review and per-profile thresholds | Open |
| VP-011 | Style verification criteria | Candidate styles are not proven implementations | Define rubric, isolated test fixtures and approver | Open |
| VP-012 | Billing/credit reservation integration | API/DB docs define target ledger but renderer billing not fully integrated | Align transactional reservation/settlement/refund | Open |
| VP-013 | Exact render API version/contracts | API_SPEC has current routes and proposed target contracts | Resolve and publish contract before implementation | Open |
| VP-014 | Data retention and deletion | Legal/privacy policy values unresolved | Privacy/legal approval; storage lifecycle mapping | Open |
| VP-015 | Current auto-approval behavior | Route accepts `autoApprove`; conflicts with mandatory approval | Remove bypass through reviewed implementation change before release | Critical |
| VP-016 | Worker inherits process environment | Security audit finding | Explicit env allowlist, isolated worker, secret boundary | Critical |
| VP-017 | QA true-peak semantics | Current parser may not establish true-peak value | Validate with reference audio and correct measurement | Open |
| VP-018 | 100K-user capacity | No benchmark evidence | Define active workload and benchmark progressively | Open |

## 36. Traceability Matrix

| Product requirement | Feature / source mapping | Pipeline component | Enforcement | Test evidence required |
|---|---|---|---|---|
| Idea/script/media intake | PRD input/project workflows | Intake | Auth, validation, ownership, quarantine | invalid format, size, cross-tenant tests |
| AI-assisted script/plan | PRD + FEATURES planning workflows | AI planner | typed schema, provider policy, no executable output | malformed/hostile output rejection |
| Editable storyboard | PRD/FEATURES storyboard workflows | Plan revision + preview | immutable revisions, optimistic concurrency | edit creates revision and invalidates approval |
| User approval mandatory | product hard rule; SYSTEM_DESIGN approval flow | Approval service | exact revision/hash transaction + worker recheck | stale approval cannot enqueue/start |
| Async render | architecture render lifecycle | Queue + worker | durable outbox, lease, state machine | duplicate/crash/retry tests |
| Deterministic code-driven render | core product philosophy | Engine registry | pinned engine/composition/profile | golden render fixtures |
| Audio synchronization | voice/audio pipeline requirements | Alignment/timeline | sample/frame timebase, provenance | sync drift fixtures |
| Private assets | SECURITY + DATABASE_SCHEMA | Storage/worker | scoped object capability + tenant authorization | cross-tenant object denial |
| Output QA before completion | render integrity rule | QA/delivery | completion transaction requires QA pass | QA failure blocks completion |
| Admin-only package publication | SECURITY + style/package workflows | Registry publication | admin authorization + isolated test | non-admin denied; package never executes on API |
| 100K long-term target | product target | capacity planning | measured admission control/scaling | repeatable load test |

Feature IDs should be mapped to the canonical IDs in `FEATURES.md` during implementation planning; this matrix deliberately avoids inventing IDs where the exact mapping has not been verified.

## 37. Implementation Readiness Checklist

### Ready for detailed implementation planning

- [x] Current renderer source inventory documented.
- [x] Existing adapter and demo engine reuse boundary identified.
- [x] Canonical scene-plan contract proposed.
- [x] Integer-frame timing model specified.
- [x] Exact-revision approval invariant defined.
- [x] Async worker/queue target defined conceptually.
- [x] Security and QA gates specified.

### Blocked pending decisions or evidence

- [ ] Original planning conversation/export reviewed.
- [ ] Prebuilt Remotion/studio kit supplied and inspected.
- [ ] Engine and queue technology approved.
- [ ] Worker isolation platform and object storage approved.
- [ ] Voice/transcription/alignment providers approved and tested.
- [ ] Output profiles and QA thresholds approved.
- [ ] Current auto-approval bypass remediated and regression-tested.
- [ ] Worker environment inheritance and process isolation remediated.
- [ ] Approval bound to immutable revision in backend/database and worker.
- [ ] Independent renderer security review passed.
- [ ] Golden render, cancellation, retry, cross-tenant, QA-failure and load tests passed.

### Release gate

No production launch while critical security findings remain unresolved. High-severity findings block by default. Production guard must not be disabled to make a demo appear functional. No renderer/style is declared verified without isolated successful tests and QA. No render is declared complete without validated output and required QA.

## 38. Glossary

- **AI planning:** model-assisted analysis and structured plan generation; not video rendering.
- **Asset:** uploaded or system-provided media referenced by opaque ID and version.
- **Composition:** registered visual layout/rendering component with typed inputs.
- **Engine:** pinned renderer implementation supporting declared capabilities.
- **Frame:** discrete video time unit at a rational frame rate.
- **Immutable revision:** saved plan version whose content and referenced versions do not change.
- **Idempotency key:** request identity used to prevent duplicate logical job/charge creation.
- **Plan hash:** server-computed digest of canonical plan and immutable references.
- **QA:** independent technical and policy validation of rendered artifact.
- **Render job:** asynchronous execution request bound to exact approved revision.
- **Storyboard:** preview representation of scenes for user review/editing.
- **Worker lease:** time-limited ownership of a job claim, renewed by heartbeat.
- **Verified style/engine:** registry item that passed required isolated tests and QA; not merely uploaded or configured.

---

## Appendix A — Example registry records

### Engine registry entry

```json
{
  "engineId": "vistoon-demo-kit",
  "version": "0.1.0",
  "status": "reference_only",
  "imageDigest": null,
  "schemaCompatibility": ["1.0.x"],
  "capabilities": ["text-card-scenes", "png-frames", "ffmpeg-h264-encode"],
  "limitations": ["no-remotion-compositions", "no-real-forced-alignment", "local-filesystem-only"],
  "verification": { "isolatedTestPassed": false, "qaPolicyVersion": null }
}
```

This record reflects inspected limitations; it must not be treated as production registry seed data.

### Composition registry entry

```json
{
  "compositionId": "title-intro",
  "version": "1.0.0",
  "engineId": "approved-engine-id",
  "inputSchema": {
    "type": "object",
    "required": ["title", "backgroundAssetId"],
    "additionalProperties": false
  },
  "previewSupported": true,
  "requiredAssets": ["backgroundAssetId"],
  "status": "draft"
}
```

## Appendix B — Current implementation facts versus target design

| Topic | Current repository snapshot | Target architecture |
|---|---|---|
| Database | SQLite | PostgreSQL/Supabase proposed per database/system design |
| Queue | SQLite polling | durable queue + transactional outbox |
| Worker | starts in API process | isolated cloud workers |
| Rendering | Pillow shot cards + FFmpeg | registered engines/compositions; Remotion only after inspected integration |
| Timeline | decimal seconds | integer frames + rational timebase |
| Alignment | proportional estimated timestamps | real provider/aligner with provenance and validation |
| Media probe | FFmpeg stderr parsing | ffprobe structured JSON |
| Storage | local filesystem | private object storage |
| Approval | video-project status/autoApprove path | immutable exact-revision approval enforced twice |
| QA | FFmpeg metrics and basic checks | policy-versioned technical/timeline/asset QA and optional human review |
| Scalability | no capacity evidence | benchmark-led admission control and horizontal workers |

## Appendix C — Repository inspection limitations

This specification was authored from the supplied repository archive/snapshot at `framora_agent_guide_audit/vistoon`, not a live Git checkout or deployed environment. No external cloud account, production queue, object store, renderer package outside the snapshot, provider dashboard, production database, or full original planning conversation was accessible. No dependencies were installed. No app code, database, migrations, environment configuration, or deployment resources were changed. All implementation claims are limited to the inspected files and source paths above.
