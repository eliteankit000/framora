# FRAMORA API Specification

**Path:** `docs/api/API_SPEC.md`  
**Document role:** Authoritative API contract and integration inventory for FRAMORA.  
**Product:** FRAMORA — *Where Ideas Become Motion.*  
**Evidence baseline:** Supplied project archive inspected 2026-11-24.  
**Status:** Current-route inventory is source-inspected; target contracts are explicitly marked. This document is not a production API approval or security certification.

> **Source limitation:** The complete original FRAMORA planning conversation is not available in this working context. The project documents and source snapshot below were inspected. This specification must be reconciled against the original conversation export before business-critical OPEN DECISION items can be closed. The separate `FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` referenced by agent instructions was not present inside the inspected repository archive. Do not infer its contents.

## 1. Document purpose

This document defines the API behavior evidenced in the current FRAMORA source snapshot and identifies the API contracts required by the approved product direction but not yet implemented. It is intended for frontend, backend, database, AI integration, rendering, QA and security agents.

It is deliberately not a generic REST tutorial. It does not claim that proposed routes exist. Existing routes are described as implemented in source, but not all have been independently exercised in this documentation task.

### Status vocabulary

| Status | Meaning |
|---|---|
| **IMPLEMENTED — SOURCE INSPECTED** | Route/handler exists in the inspected source. Runtime behavior still needs current tests. |
| **PARTIALLY IMPLEMENTED** | Some behavior exists; required security, validation, lifecycle or integration proof is incomplete. |
| **DOCUMENTED, NOT IMPLEMENTED** | Requirement exists in project documents; no corresponding complete route/integration was found. |
| **APPROVED TARGET** | Required by approved product/security direction, but not a statement that it exists. |
| **PROPOSED** | Recommended contract for owner review; not approved and not implemented. |
| **OPEN DECISION** | Product/architecture/commercial choice needs explicit owner decision. |
| **BLOCKED** | Must not proceed until a named dependency or release gate is resolved. |

A route being present does not mean its security is verified. The source snapshot intentionally blocks production startup.

## 2. Document authority and scope

### 2.1 Governing sources inspected

| Source | API relevance | Status |
|---|---|---|
| `AI_AGENT_GUIDE.md` | Cross-agent requirements, product/security boundaries and current architecture | Inspected |
| `PRD.md` | Product scope, workflow, roles and business rules | Inspected |
| `FEATURES.md` | Feature IDs and acceptance behavior | Inspected |
| `DESIGN.md` | Frontend states and user-facing terminology | Inspected |
| `ARCHITECTURE.md` | Current/target architecture and integration boundaries | Inspected |
| `docs/architecture/SYSTEM_DESIGN.md` | Detailed system design and target contracts | Inspected |
| `docs/SECURITY.md` | Security requirements and blocking findings | Inspected |
| `PRD_DECISION_REGISTER.md` | Owner decisions and open decisions | Inspected |
| `PRD_REQUIREMENTS_TRACEABILITY.md` | Requirement references | Inspected |
| `PRD_LAUNCH_READINESS.md` | Release gates | Inspected |
| `docs/DEVELOPMENT_PROGRESS.md` | Existing progress and historical evidence | Inspected |
| `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` | Development sequence and security requirements | Inspected |
| `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` | Additional production readiness source | Missing |
| `DATABASE_SCHEMA.md` | Standalone schema contract | Missing; actual `server/db.ts` inspected |
| `VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | Standalone renderer contract | Missing; current routes/engine inspected |
| `AI_PROVIDER_SPEC.md` | Standalone AI provider contract | Missing; `server/lib/llm.ts` inspected |
| `BILLING_AND_CREDITS_SPEC.md` | Standalone billing contract | Missing; `usage_records` and plan route inspected |
| `TEST_PLAN.md` | Standalone API test matrix | Missing; existing tests and scripts not treated as full contract |

The root `CLAUDE.md` and `AGENTS.md` were also inspected for agent-specific and security constraints. Neither overrides owner-approved product decisions.

### 2.2 Precedence

1. Latest explicit owner-approved decision.
2. Approved PRD.
3. Approved feature specifications.
4. Approved security requirements.
5. Approved database/API decisions, when supplied.
6. Approved architecture/system design.
7. Verified source implementation as evidence of current behavior only.
8. Clearly labeled proposals.

If a material conflict is found, record both sources and stop for owner clarification. Never use a source implementation to silently redefine product intent.

## 3. Product and API overview

FRAMORA is a chat-first AI-assisted creative video production and editing SaaS. AI assists with scripts, analysis and structured scene planning; deterministic application code and an approved code-driven renderer produce video. MVP rendering is cloud-only. No AI video-generation/text-to-video API may become the core renderer.

The inspected implementation is a Vite + React 19 + TypeScript frontend, Express 5 + TypeScript API, Zod validation, SQLite (`better-sqlite3`), local filesystem storage and a SQLite-backed worker started within the API process. The bundled renderer is a deterministic Python/Pillow + FFmpeg reference engine. A separate `studio-kit.zip` renderer bundle was not found in the archive.

The API currently uses `/api/...` routes, cookie-based sessions and application-level ownership checks. There is no evidence in this snapshot of Supabase/PostgreSQL/RLS, Redis, object storage, a deployed isolated worker fleet, payment processor, immutable customer credit ledger, production email delivery or centralized production observability.

## 4. Source-of-truth and evidence rules

- Route names, methods and handler behavior in this document are drawn from the inspected files under `server/routes/` and `server/index.ts`.
- A route listed as implemented is **source-inspected**, not runtime-tested by this documentation task.
- Existing route responses are inconsistent; examples below preserve the actual response style where known.
- Proposed target APIs are explicitly separated from existing routes.
- Existing `/api/...` paths must not be renamed or broken as a rebranding exercise.
- Internal database identifiers, storage paths, cookies, cryptographic AAD and historical records remain compatibility-sensitive.
- No unprovided requirement IDs or test IDs are invented. Where exact IDs could not be confirmed from inspected traceability, the row says `UNRESOLVED`.

## 5. API architecture

### 5.1 Logical architecture

```mermaid
flowchart TD
  Browser[FRAMORA Web Client] -->|HTTPS JSON / multipart / cookie| API[Express API]
  API --> Auth[Session and Authorization]
  API --> Domain[Project / Script / DNA / Reference / Style / Render Routes]
  Domain --> DB[(SQLite Database)]
  Domain --> FS[(Private Local Storage)]
  Domain --> LLM[LLM Adapter]
  Domain --> Jobs[SQLite Render Jobs]
  Jobs --> Worker[In-process Worker]
  Worker --> Engine[Python / Pillow / FFmpeg Engine]
  Engine --> FS
  Admin[Administrator] -->|Admin routes| API
  Provider[External AI Provider] <-->|Server-side API| LLM
```

This is the inspected source topology, not a production deployment recommendation.

### 5.2 Component responsibility and status

| Component | API responsibility | Current status |
|---|---|---|
| Frontend | Submit validated user intent; display server-authoritative state | React app exists |
| API/control plane | Validate, authenticate, authorize, orchestrate and return safe responses | Express app exists; production blocked |
| Authentication | Password/session lifecycle and user context | Partial; email verification/MFA/recovery gaps |
| Projects/scripts | User-owned creative projects and script operations | Implemented routes |
| DNA analysis | User-owned transcript collection and deterministic analysis | Implemented routes |
| Reference analysis | Analyze uploaded reference media and manage profiles | Implemented routes; ownership finding remains |
| Style catalog/admin | Publishable style discovery and admin package lifecycle | Partial; publication lifecycle finding remains |
| Render orchestration | Prepare production, storyboard, approve, enqueue and inspect jobs | Implemented routes; approval/revision security must be retested |
| AI adapter | Server-side script generation/correction | Limited adapter; not a full gateway |
| Worker/renderer | Execute deterministic render jobs | In-process worker/reference engine |
| Billing | Expose beta usage and plans | No payment/credit ledger integration |
| Webhooks/notifications | External event processing and durable notifications | Not found |
| Monitoring | Health and audit basics | Not production observability |

### 5.3 Trust boundaries

1. Browser to API: all input is untrusted; identity comes from verified session, not payload.
2. API to database: parameterized queries, schema validation and transaction boundaries required.
3. API to local storage: resolve paths from server-owned metadata; never accept arbitrary client paths.
4. API to AI provider: send minimum required content; keep credentials server-side; validate returned structured content.
5. API to worker: current worker shares process boundary; this is not production isolation.
6. Worker to media tools: constrain arguments, environment, paths, CPU, memory, duration and network.
7. Administrator to package/style operations: server-side admin authorization, audit and isolated test boundary.
8. Future payment/webhook boundary: signed events, timestamp validation, replay protection and idempotency required before activation.

## 6. API design conventions

### 6.1 Current conventions (source-observed)

| Concern | Current behavior |
|---|---|
| Base path | `/api` |
| Version prefix | No version prefix in current routes |
| Request format | JSON for most mutations; multipart form upload for asset/package/example media |
| JSON parser limit | `2mb` in `server/index.ts` |
| Authentication | Cookie session; `attachUser` middleware |
| Authorization | `requireAuth`, `requireAdmin`, `ownedOr404` in route groups |
| Error shape | Mostly `{ "error": "..." }`; some routes return additional fields |
| Success shape | Resource envelopes such as `{ "project": ... }`, `{ "job": ... }`, `{ "ok": true }` |
| Pagination | Mostly fixed limits; no consistent cursor pagination |
| Idempotency | `Idempotency-Key` checked for render submission only |
| Cache | Private cache headers on media; no common API caching policy |
| Timestamps | Stored/returned string values from `now()`; serialization contract not standardized |
| IDs | Prefix-style IDs generated by `uid()` (e.g. `usr`, `prj`, `scr`, `ast`, `dna`, `trn`, `fnd`, `ref`, `vid`) |

### 6.2 Target conventions requiring approval

Do not apply these as if already implemented:
- **Versioning:** retain existing `/api/...` routes. Proposed new public contracts use `/api/v1/...` after an explicit migration decision, compatibility plan and approval.
- **JSON:** UTF-8 `application/json`; camelCase for new public contract properties. Existing database-shaped responses sometimes contain snake_case fields; do not silently normalize without versioning.
- **Timestamps:** proposed RFC 3339 UTC strings, e.g. `2026-11-24T12:30:00.000Z`. Existing stored format must be verified before migration.
- **Identifiers:** treat IDs as opaque strings; do not expose SQLite row assumptions.
- **Pagination:** proposed `limit` (bounded) plus opaque `cursor`; current endpoints are not consistently cursor-paginated.
- **Sorting/filtering:** allowlisted query fields only; no arbitrary SQL column names.
- **Caching:** private customer data must not be shared-cacheable. Conditional requests/ETags are not currently standardized.
- **Idempotency:** required target for all billable or asynchronous creation operations, scoped to authenticated user + operation; store request fingerprint and replay original outcome. Current render-only behavior is narrower.
- **Breaking changes:** require explicit decision, versioning/migration plan and contract tests.

### 6.3 HTTP methods

Use `GET` for retrieval, `POST` for creation/commands, `PATCH` for partial mutation, and `DELETE` for deletion. Current API includes action-style `POST` routes such as `/approve`, `/retry`, `/cancel`, `/analyze`, and `/duplicate`; preserve these existing contracts.

### 6.4 HTTP status codes

Current handlers use `200`, `201`, `202`, `400`, `401`, `403`, `404`, `409`, `410`, `415`, `422`, `429`, `500`, and `503` in various paths. Do not assume every error uses a single status convention. Target semantics:

| Status | Meaning |
|---|---|
| 200 | Successful retrieval or synchronous command |
| 201 | Resource created |
| 202 | Asynchronous operation accepted |
| 400 | Invalid request/schema |
| 401 | Missing/invalid session |
| 403 | Authenticated but forbidden/account suspended |
| 404 | Resource absent or intentionally concealed due to ownership |
| 409 | State conflict, duplicate active operation or unmet precondition |
| 410 | Previously stored file/output is no longer available |
| 413 | Payload too large (ensure middleware maps this safely) |
| 415 | Unsupported detected media type |
| 422 | Valid syntax but unsupported/unprocessable media or operation |
| 429 | Rate limit exceeded |
| 500 | Generic internal failure |
| 503 | Temporarily unavailable/feature kill switch |

### 6.5 Headers

Current render submission recognizes `Idempotency-Key`. Cookie behavior is defined by `server/lib/auth.ts`; do not rename the session cookie. Current source does not establish a complete standard request-ID, ETag or API-version header contract.

Proposed future headers:
- `Idempotency-Key`: opaque client-generated key for retry-safe commands.
- `X-Request-ID`: correlation ID generated/validated by server; not currently confirmed.
- `If-Match`: optional optimistic concurrency token for revision-bound updates; not currently implemented.
- `Retry-After`: when server returns a retryable 429/503 response.

Do not accept tenant identity, role, price, provider cost or user ID from custom headers.

## 7. Authentication and sessions

### 7.1 Current endpoints

All paths below are mounted under `/api/auth`. Source: `server/routes/auth.ts`; middleware and cookie behavior: `server/lib/auth.ts`, `server/index.ts`.

| API ID | Method + path | Status | Auth | Request | Response/behavior |
|---|---|---|---|---|---|
| AUTH-001 | `POST /api/auth/signup` | IMPLEMENTED — SOURCE INSPECTED | Public | `{email,password,displayName}`; email normalized/lowercased; password 10–200 chars; display name 2–60 | `201 {user}` and sets session cookie; email is stored unverified |
| AUTH-002 | `POST /api/auth/signin` | IMPLEMENTED — SOURCE INSPECTED | Public | `{email,password}`; admin additionally requires `mfaCode` | `{user}` and cookie; invalid credentials 401; suspended 403; admin MFA failures 401/403 |
| AUTH-003 | `POST /api/auth/signout` | IMPLEMENTED — SOURCE INSPECTED | Optional session | No required body | Revokes current session if present, clears cookie; `{ok:true}` |
| AUTH-004 | `GET /api/auth/me` | IMPLEMENTED — SOURCE INSPECTED | Session required by handler | None | `{user}` or 401 |
| AUTH-005 | `GET /api/auth/sessions` | IMPLEMENTED — SOURCE INSPECTED | Authenticated | None | `{sessions,currentSessionId}` |
| AUTH-006 | `POST /api/auth/sessions/:id/revoke` | IMPLEMENTED — SOURCE INSPECTED | Authenticated; own session only | None | `{ok:true}` or 404 |
| AUTH-007 | `POST /api/auth/sessions/revoke-all` | IMPLEMENTED — SOURCE INSPECTED | Authenticated | None | Revokes all sessions and clears current cookie; `{ok:true}` |
| AUTH-008 | `POST /api/auth/mfa/enroll` | PARTIALLY IMPLEMENTED / BLOCKED | Admin only | No body | Returns TOTP secret + otpauth URI; secret is currently stored plaintext in DB |
| AUTH-009 | `POST /api/auth/mfa/confirm` | PARTIALLY IMPLEMENTED / BLOCKED | Authenticated admin | `{code}` six digits | Enables MFA if TOTP verifies; no demonstrated replay counter/key custody |
| AUTH-010 | `PATCH /api/auth/profile` | IMPLEMENTED — SOURCE INSPECTED | Authenticated | Strict `{displayName?,avatarColor?}` | `{user}`; displayName 2–60; avatarColor `#RRGGBB` |
| AUTH-011 | `POST /api/auth/password` | IMPLEMENTED — SOURCE INSPECTED | Authenticated | `{currentPassword,newPassword}`; new password 10–200 | `{ok:true}`; verifies current password and revokes other sessions |

**Public user response shape** from `publicUser()`:
```json
{
  "id": "usr_opaque",
  "email": "person@example.com",
  "displayName": "Example",
  "role": "user",
  "avatarColor": "#D97757",
  "plan": "beta",
  "mfaEnabled": false,
  "emailVerified": false,
  "createdAt": "timestamp-from-current-storage"
}
```
IDs above are illustrative shape only, not valid IDs.

### 7.2 Authentication behavior and gaps

- Session cookie is HTTP-only/session-managed by `server/lib/auth.ts`; exact cookie name/flags must be taken from that source, not copied into a new implementation by guess.
- Password hashing uses the current auth library; do not replace without a security-reviewed migration.
- Signup marks email unverified and does not demonstrate a verification email/token flow.
- Password reset, email verification, passkeys, account recovery and account deletion endpoints were not found.
- MFA is admin-focused in current routes; current implementation stores TOTP secret plaintext. Production MFA/key custody/replay protection/recovery are BLOCKED.
- Admin account remains suspended according to security/continuity docs. Do not re-enable or bypass it.
- No endpoint may accept role or privilege properties from user input.

### 7.3 Missing target identity APIs

| API ID | Candidate operation | Status | Notes |
|---|---|---|---|
| AUTH-TGT-001 | Email verification request/consume | APPROVED TARGET / BLOCKED | Required proof-based, expiring, single-use token and verified-action enforcement; email delivery dependency missing |
| AUTH-TGT-002 | Password reset request/consume | DOCUMENTED GAP / OPEN | Exact flow, delivery provider and token policy must be approved |
| AUTH-TGT-003 | Secure MFA recovery/rotation | BLOCKED | KMS/secret manager, encrypted migration, replay counter and recovery controls required |
| AUTH-TGT-004 | Account deletion | APPROVED TARGET / OPEN | Must define retention/legal hold, media cleanup and audit retention |
| AUTH-TGT-005 | Session refresh endpoint | NOT FOUND | Current session lifecycle must be reviewed; do not invent refresh-token contract |
| AUTH-TGT-006 | Passkeys | NOT FOUND / OPEN | No approved requirement/provider contract found |

## 8. Users and workspaces

### 8.1 Current user operations

Profile and session endpoints are in §7. No organization/workspace/membership/invitation APIs were found. Current data model is user-owned rather than multi-tenant organization-based.

### 8.2 Authorization boundary

- `req.user` is derived by server session middleware.
- Never trust `userId`, `tenantId`, role, owner or permissions supplied by client.
- Every project, asset, script, reference, render job and output operation must validate ownership.
- `ownedOr404` conceals unauthorized resources as not found in current routes.
- SQLite has no RLS; ownership is application-level.

### 8.3 Organization APIs

Organizations, workspaces, memberships, invitations, shared roles and team permissions are **NOT FOUND / NOT APPROVED FOR MVP**. Do not add them or create tenant tables without owner approval and a tenancy/migration design.

## 9. Projects

Source: `server/routes/projects.ts` (router applies `requireAuth`).

| API ID | Method + path | Status | Request/query | Response/behavior |
|---|---|---|---|---|
| PRJ-001 | `GET /api/projects` | IMPLEMENTED — SOURCE INSPECTED | Optional `status` query; default `active` | `{projects:[...]}` scoped to current user; includes script/asset/job counts |
| PRJ-002 | `POST /api/projects` | IMPLEMENTED — SOURCE INSPECTED | `{name,description?,format?,language?,niche?,aspectRatio?}`; format `short|long`; language `en|hi|hinglish`; ratio `9:16|16:9|1:1` | `201 {project}` |
| PRJ-003 | `GET /api/projects/:projectId` | IMPLEMENTED — SOURCE INSPECTED | None | `{project,scripts,assets,videoProject,jobs,profiles}`; owner-only |
| PRJ-004 | `PATCH /api/projects/:projectId` | IMPLEMENTED — SOURCE INSPECTED | Strict partial fields: `name,description,format,language,niche,aspectRatio,status`; status `active|archived` | `{project}`; unknown fields rejected |
| PRJ-005 | `DELETE /api/projects/:projectId` | IMPLEMENTED — SOURCE INSPECTED | None | Deletes owned project and asset files; `{ok:true}` |
| PRJ-006 | `POST /api/projects/:projectId/duplicate` | IMPLEMENTED — SOURCE INSPECTED | No defined body | `201 {project}`; duplicates project and scripts, not a complete deep copy of every related entity |

**Project create example:**
```json
{
  "name": "Launch Explainer",
  "description": "A short product explainer",
  "format": "short",
  "language": "en",
  "niche": "technology",
  "aspectRatio": "9:16"
}
```

**Project list query:** current implementation passes `req.query.status ?? 'active'` to a query. An allowlist/validation for status is not evident in the route; do not rely on arbitrary values. Cursor pagination, sorting, search and project-level collaboration are not implemented.

Deletion is destructive in current code (removes asset files and deletes project row). Product-level retention/soft-delete/restore behavior is an OPEN DECISION and must be resolved before changing deletion semantics.

## 10. Chat and creative workflows

No chat/conversation/message API routes or streaming transport were found in the inspected backend. The product is chat-first in product direction, but chat persistence, thread ownership, context assembly, streaming, cancellation, retention and tool-call contract are not yet defined in a dedicated API implementation.

| API ID | Operation | Status | Required owner decision/contract |
|---|---|---|---|
| CHAT-TGT-001 | Create/list/get conversation | APPROVED TARGET / NOT IMPLEMENTED | Conversation ownership, project association, retention and pagination |
| CHAT-TGT-002 | Submit user message | APPROVED TARGET / NOT IMPLEMENTED | Typed intent, context boundary, idempotency, usage and assistant message persistence |
| CHAT-TGT-003 | Stream assistant response | OPEN DECISION | Choose SSE or polling after UX/hosting requirements; WebSocket not assumed |
| CHAT-TGT-004 | Cancel generation | OPEN DECISION | Cancellation semantics and provider support |
| CHAT-TGT-005 | Conversation history | APPROVED TARGET / NOT IMPLEMENTED | Cursor pagination and redaction/retention rules |

A chat conversation is not a render job. A message may request a script or production plan, but only a separate, explicitly authorized production command may approve/enqueue rendering.

## 11. Script generation

Source: `server/routes/projects.ts`, `server/lib/llm.ts`, `server/lib/text.ts`.

| API ID | Method + path | Status | Request | Response/behavior |
|---|---|---|---|---|
| SCR-001 | `POST /api/projects/:projectId/scripts/generate` | IMPLEMENTED — SOURCE INSPECTED | `{topic,niche?,audience?,format?,language?,targetType,targetCount,tone?,cta?,direction?,facts?,dnaCollectionId?}` | `201 {script,rounds,measurement,provider,countPolicy,exact}` |
| SCR-002 | `GET /api/scripts/:scriptId` | IMPLEMENTED — SOURCE INSPECTED | None | `{script}` owner-only |
| SCR-003 | `POST /api/scripts/:scriptId/validate-length` | IMPLEMENTED — SOURCE INSPECTED | No body required | `{measurement,countPolicy}`; deterministic code measurement |
| SCR-004 | `POST /api/scripts/:scriptId/score` | IMPLEMENTED — SOURCE INSPECTED | No body required | `{report}`; deterministic scoring |
| SCR-005 | `PATCH /api/scripts/:scriptId` | IMPLEMENTED — SOURCE INSPECTED | Strict partial `{content?,title?,targetCount?}` | `{script,measurement}` |
| SCR-006 | `POST /api/scripts/:scriptId/revise` | IMPLEMENTED — SOURCE INSPECTED | `{content?,reason?}` | Creates a new version `201 {script,measurement}` |
| SCR-007 | `GET /api/scripts/:scriptId/versions` | IMPLEMENTED — SOURCE INSPECTED | None | `{versions:[...]}` |

Generation constraints in source:
- `topic`: 2–300 chars.
- `niche`: up to 80 chars; `audience`: up to 120.
- `format`: `short|long`; `language`: `en|hi|hinglish`.
- `targetType`: `words|characters`; `targetCount`: integer 10–20,000.
- `tone`: up to 80; `cta`: up to 160; `direction` and `facts`: up to 600 each.
- `dnaCollectionId`: optional nullable string, ownership checked.
- Exact count is measured deterministically. Correction loop is hard-capped at three rounds.
- Usage is recorded as `script_generation`; current code records a small cost estimate and provider metadata, not a customer credit ledger.

**Example request:**
```json
{
  "topic": "Why cities are running out of water",
  "niche": "documentary",
  "audience": "general audience",
  "format": "long",
  "language": "en",
  "targetType": "words",
  "targetCount": 1200,
  "tone": "cinematic, evidence-led",
  "cta": "Subscribe for the next investigation",
  "direction": "Explain causes before consequences",
  "facts": "Use only supplied verified facts",
  "dnaCollectionId": null
}
```

No standalone arbitrary rewrite/expand/shorten/language-translate endpoint was found. The existing revise route creates a new version but does not itself route a requested editing operation to an AI task. Do not claim those separate capabilities exist.

## 12. AI production planning

The current production setup is represented by `video_projects` and route `POST /api/projects/:projectId/video/prepare`. It is not a generic, independently versioned production-plan API.

| API ID | Method + path | Status | Request/behavior |
|---|---|---|---|
| PLAN-001 | `GET /api/projects/:projectId/video` | IMPLEMENTED — SOURCE INSPECTED | Returns `{videoProject:null}` or the latest video project with parsed `timeline`, `episode`, `words` where present |
| PLAN-002 | `POST /api/projects/:projectId/video/prepare` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | Reads `scriptId`, `styleId`, optional `referenceProfileId`, optional `voiceoverAssetId`, `aspectRatio`, `resolution`; checks ownership, published style, supported ratio/resolution and voiceover kind; returns `{videoProject,checks}` |
| PLAN-003 | Structured plan generation/revision API | APPROVED TARGET / NOT IMPLEMENTED | No stable versioned schema/API contract found |
| PLAN-004 | Plan validation endpoint independent of prepare | PROPOSED | Requires approved typed schema and compatibility matrix |

Current prepare handler checks a saved script, published style, ratio and resolution compatibility, optional voiceover asset and optional reference profile. It creates or updates a `video_projects` row. It does not demonstrate a complete production-plan approval hash contract.

Do not invent `scenePlan`, `visualDirection`, `duration`, `timelineVersion` or arbitrary JSON shapes as current API fields. These require a versioned schema and explicit contract.

## 13. Scenes and storyboards

No standalone scene CRUD endpoints were found. Storyboard generation is initiated through the render/job subsystem.

| API ID | Method + path | Status | Behavior |
|---|---|---|---|
| STORY-001 | `POST /api/projects/:projectId/video/storyboard` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | Requires owned project and prepared video project; enqueues job; returns `202 {job}`; max storyboard rounds is 2 |
| STORY-002 | `GET /api/render-jobs/:jobId/storyboard` | IMPLEMENTED — SOURCE INSPECTED | Owner-only PNG response; 404 until available |
| STORY-003 | Scene list/create/edit/delete/reorder | NOT IMPLEMENTED | No scene resource routes found |
| STORY-004 | Asset assignment per scene | NOT IMPLEMENTED | No dedicated API contract found |
| STORY-005 | Revision conflict/optimistic concurrency | APPROVED TARGET / NOT IMPLEMENTED | Needs revision IDs and `If-Match` or equivalent |

Storyboard changes must invalidate prior approval before rendering. The current code has `awaiting_review`, `approve` and `revise` job actions, but does not demonstrate a cryptographically immutable plan hash bound to approval. This is a security/product gap, not a behavior to copy into a new implementation.

## 14. Media and asset management

Source: `server/routes/projects.ts`; asset files are stored under local `storage/assets`.

| API ID | Method + path | Status | Request/response |
|---|---|---|---|
| AST-001 | `POST /api/projects/:projectId/assets` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | Multipart form: `file` plus `kind`; response `201 {asset}` |
| AST-002 | `GET /api/assets/:assetId/file` | IMPLEMENTED — SOURCE INSPECTED | Owner-only binary stream; `Content-Type` uses detected MIME; private cache header |
| AST-003 | `DELETE /api/assets/:assetId` | IMPLEMENTED — SOURCE INSPECTED | Owner-only; deletes local file and row; `{ok:true}` |
| AST-004 | Asset list | PARTIAL | Assets are included in `GET /api/projects/:projectId`; no standalone collection endpoint found |
| AST-005 | Upload init/direct signed upload/complete/cancel | NOT IMPLEMENTED | No object-storage handshake found |
| AST-006 | Metadata patch/replace/reuse | NOT IMPLEMENTED | No dedicated routes found |

Current upload constraints:
- Multer memory storage, one file, maximum 60 MiB.
- `kind` must be `voiceover`, `reference_video` or `reference_image`.
- Content is sniffed from file signature, not trusted from extension or declared MIME.
- Voiceover accepted MIME: `audio/mpeg`, `audio/wav`.
- Reference video: `video/mp4`, `video/webm`, `video/quicktime`.
- Reference image: `image/jpeg`, `image/png`, `image/webp`.
- Reference videos over 300 seconds are rejected when probe is available.
- Voiceover without audio stream is rejected when probe is available.
- Metadata extraction is best-effort in current code.
- Local storage is used; no signed object-storage URLs exist.

Security requirements for any replacement:
- Enforce project ownership before upload.
- Verify file signature and parse safely; never trust client MIME.
- Keep media private; authorize every download.
- Do not accept client storage paths/object keys.
- Add quarantine and malware scanning only with an approved, isolated integration; not currently evidenced.
- Large-file direct upload to private object storage is a target architecture, not current behavior.
- Define size/duration/codec limits before expanding supported formats.

## 15. Audio and transcription

Voiceover upload currently uses the asset route in §14. The current code probes media metadata where FFmpeg is available. No dedicated transcription or word-alignment API routes were found.

| API ID | Operation | Status |
|---|---|---|
| AUD-001 | Upload voiceover asset | IMPLEMENTED — SOURCE INSPECTED; see AST-001 |
| AUD-002 | Read voiceover binary/metadata | PARTIAL; binary file route exists, metadata is in project/asset response |
| AUD-003 | Transcribe audio | NOT FOUND |
| AUD-004 | Word-level timestamps | NOT FOUND |
| AUD-005 | Forced alignment | NOT FOUND |
| AUD-006 | Replace/trim/split audio | NOT FOUND |
| AUD-007 | Voice generation/voice selection/preview | NOT FOUND |

ElevenLabs is mentioned as an intended voice provider in project decisions, but exact plan, voices, language coverage, provider credentials and integration tests remain unverified. Do not invent a voice API or claim transcription support.

## 16. Voice generation

No voice-generation endpoints or provider adapter were found in the inspected route/source inventory. Treat voice generation as **APPROVED TARGET / NOT IMPLEMENTED**, subject to provider approval and a verified capability matrix.

A future contract must define provider-neutral task request, voice ID allowlist, language, text limits, output format, duration limit, cancellation, usage units, cost reconciliation, retention and consent. Provider IDs and costs must be server-owned. No provider credentials may be exposed to the browser.

## 17. Video production

Current preparation and render submission APIs:
- `GET /api/projects/:projectId/video`
- `POST /api/projects/:projectId/video/prepare`
- `POST /api/projects/:projectId/video/storyboard`
- `POST /api/projects/:projectId/video/render`

`prepare` checks the selected saved script, published style, supported aspect ratio and resolution, optional owned voiceover and optional owned reference profile. It returns a prepared video project and compatibility checks.

**Critical invariant (approved target):** rendering must only start after the backend verifies explicit approval for the exact current production-plan revision. Material edits invalidate prior approval. Approval cannot be inferred from UI state or model output.

The current render route accepts `autoApprove === true` in the request and sets `video_projects.auto_approve`; this is not sufficient evidence of a secure explicit approval contract. Existing security documentation identifies style lifecycle and approval/revision integrity as requiring remediation/retest. Treat auto-approval as a known risk; do not replicate it in a new production contract.

## 18. Approval and revision control

Current actions:
- `POST /api/render-jobs/:jobId/approve` — accepts optional `{note}` up to 500 characters and only when job status is `awaiting_review`.
- `POST /api/render-jobs/:jobId/revise` — requires `{note}` trimmed 3–500 characters; cancels/supersedes the review job and enqueues a new storyboard round; default maximum 2 rounds.

These handlers do not demonstrate a plan revision hash or immutable approval record. Therefore:

| API ID | Target contract | Status |
|---|---|---|
| APR-TGT-001 | `POST /api/v1/projects/{projectId}/approvals` bound to immutable `planRevisionId` and `planHash` | APPROVED TARGET / NOT IMPLEMENTED |
| APR-TGT-002 | `GET /api/v1/projects/{projectId}/approvals/current` | PROPOSED |
| APR-TGT-003 | Invalidate approval on material plan mutation | APPROVED TARGET / NOT IMPLEMENTED |
| APR-TGT-004 | Require approval binding before render enqueue | APPROVED TARGET / BLOCKING |

The `/api/v1` examples above are proposals only. Do not implement until the versioning decision is approved. Approval record must be server-generated, actor-attributed, timestamped, revision-bound and auditable. Any mismatch fails closed.

## 19. Rendering jobs

Source: `server/routes/render.ts`, `server/lib/jobs.ts`, `server/db.ts`.

### 19.1 Current endpoints

| API ID | Method + path | Status | Behavior |
|---|---|---|---|
| JOB-001 | `POST /api/projects/:projectId/video/render` | PARTIALLY IMPLEMENTED / BLOCKED FOR PRODUCTION | Enqueues job; optional `Idempotency-Key`; returns `202 {job}`; duplicate key returns `200 {job,deduplicated:true}`; active job conflict returns 409 |
| JOB-002 | `GET /api/render-jobs` | IMPLEMENTED — SOURCE INSPECTED | User-owned jobs; `limit` default 40, max 100; `{jobs}` |
| JOB-003 | `GET /api/render-jobs/:jobId` | IMPLEMENTED — SOURCE INSPECTED | Job, project, videoProject, style, events, output and storyboard URL |
| JOB-004 | `GET /api/render-jobs/:jobId/events` | IMPLEMENTED — SOURCE INSPECTED | `{events}` ordered by creation time |
| JOB-005 | `POST /api/render-jobs/:jobId/approve` | PARTIALLY IMPLEMENTED / SECURITY REVIEW REQUIRED | Approval action while awaiting review |
| JOB-006 | `POST /api/render-jobs/:jobId/revise` | PARTIALLY IMPLEMENTED | Revision note; creates new storyboard job |
| JOB-007 | `POST /api/render-jobs/:jobId/cancel` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | Cancels nonterminal job; terminal states conflict |
| JOB-008 | `POST /api/render-jobs/:jobId/retry` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | Failed/cancelled only; max 3 attempts; retries do not re-charge usage |
| JOB-009 | `GET /api/render-jobs/:jobId/storyboard` | IMPLEMENTED — SOURCE INSPECTED | PNG stream, owner-only |
| JOB-010 | `GET /api/render-jobs/:jobId/output` | IMPLEMENTED — SOURCE INSPECTED / PARTIAL | MP4 stream; 404 absent, 410 cleaned up |
| JOB-011 | `GET /api/usage` | IMPLEMENTED — SOURCE INSPECTED | Usage aggregates, storage, quotas and cost metadata |
| JOB-012 | `GET /api/plans` | IMPLEMENTED — SOURCE INSPECTED | Beta and planned Studio descriptions; not payment/subscription API |
| JOB-013 | `GET /api/dashboard` | IMPLEMENTED — SOURCE INSPECTED | Dashboard aggregate |
| JOB-014 | `GET /api/account/export` | IMPLEMENTED — SOURCE INSPECTED | JSON export; media binaries excluded |

### 19.2 Current job state evidence

The source and database use states including `queued`, `processing`, `awaiting_review`, `completed`, `failed`, `cancelled`, plus video-project states such as `prepared`, `storyboarding`, `storyboard_approved`. The exact transition graph must be confirmed against `server/lib/jobs.ts` and current tests before changing it. This specification does not silently replace those names with a proposed state list.

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> processing
  processing --> awaiting_review
  awaiting_review --> storyboard_approved: approve
  awaiting_review --> cancelled: revise / cancel
  storyboard_approved --> processing
  processing --> completed: output validation and QA pass
  processing --> failed: unrecoverable error
  failed --> queued: retry within attempt limit
  cancelled --> queued: retry within attempt limit
  completed --> [*]
```

This is a conceptual rendering of observed lifecycle terms, not a verified exhaustive transition graph. In particular, only mark `completed` after actual output validation, required QA and durable private storage.

### 19.3 Async semantics

- Render submission returns `202` and a job resource; HTTP must not remain open for render duration.
- Current worker is started by API process; it is not an isolated production worker.
- Current queue is SQLite-backed, not Redis/BullMQ.
- Polling endpoints exist (`GET job`, `GET events`); SSE/WebSocket is not implemented.
- Render kill switch returns 503 when disabled.
- Current render idempotency checks user + idempotency key; it does not prove general operation-wide idempotency.
- Cancellation is a status update/event; process-level interruption semantics must be verified before promising immediate stop.
- Retry is allowed for failed/cancelled jobs up to 3 attempts; source comments state retries do not re-charge usage.
- No dead-letter queue or durable external queue was found.

### 19.4 Render completion requirements

A job must not be exposed as complete until:
1. Correct approved revision was rendered.
2. Output file exists and is associated with the job.
3. Container/codec/duration/dimensions and other required media properties validate.
4. Required QA passes.
5. Output is durably stored in private storage.
6. Usage/credit accounting is reconciled.
7. Event history records the final outcome.

## 20. AI provider gateway

Current implementation: `server/lib/llm.ts` is used by script generation. It supports optional OpenAI/Anthropic credentials and deterministic local fallback. It does not establish a complete task-classified gateway, capability registry, provider health service, per-task budgets, schema registry, circuit breakers or cost reconciliation.

No public provider API is exposed or should be exposed.

### 20.1 Existing internal use

- Script draft generation: `generateDraft(...)`.
- Exact-length correction: `requestCorrection(...)`.
- Active provider label: `activeProvider()`.
- Deterministic exact counting and scoring are in `server/lib/text.ts`.
- Usage is recorded by route handlers in `usage_records`.

### 20.2 Target internal contract (not public HTTP)

The architecture proposes a typed internal request similar to:
```ts
type TaskClass =
  | "script.draft"
  | "script.revise"
  | "script.score"
  | "reference.analyze"
  | "scene.plan"
  | "scene.validate"
  | "voice.generate"
  | "speech.transcribe"
  | "speech.align";

interface GenerationContext {
  requestId: string;
  tenantId: string;
  userId: string;
  task: TaskClass;
  language: string;
  quality: "economy" | "standard" | "premium";
  maxCostUsd: number;
  idempotencyKey: string;
  input: unknown;
}
```
This is an illustrative target interface, not a verified current TypeScript contract. `tenantId` must be derived from trusted server context. `maxCostUsd` must be server policy, not client authority.

### 20.3 Required gateway controls

Task allowlist; approved model/provider registry; capability matching; strict output schema; provider timeout; bounded retry; circuit breaker; safe fallback; token/cost budgets; provider health; privacy minimization; secret management; redacted logs; idempotency; reconciliation. No silent quality downgrade. Do not invent model names, provider prices or quotas.

## 21. Billing and subscriptions

Current routes:
- `GET /api/plans` returns a beta plan and a planned Studio plan.
- `GET /api/usage` returns usage aggregates, storage, completed render count, fixed beta quotas and recorded cost metadata.

No subscription creation/update/cancel, payment initialization/verification, customer portal, payment webhook or subscription state APIs were found.

The PRD direction is subscription + monthly generation credits + optional top-ups, but commercial details remain open. Current `usage_records` is not a credit wallet or immutable financial ledger.

| API ID | Operation | Status |
|---|---|---|
| BILL-001 | Read plan descriptions | IMPLEMENTED — SOURCE INSPECTED (`GET /api/plans`) |
| BILL-002 | Read usage aggregates | IMPLEMENTED — SOURCE INSPECTED (`GET /api/usage`) |
| BILL-TGT-001 | Read customer subscription | APPROVED TARGET / NOT IMPLEMENTED |
| BILL-TGT-002 | Create/change/cancel subscription | OPEN DECISION / NOT IMPLEMENTED |
| BILL-TGT-003 | Payment initialization and verification | OPEN DECISION / NOT IMPLEMENTED |
| BILL-TGT-004 | Payment provider webhook | OPEN DECISION / NOT IMPLEMENTED |
| BILL-TGT-005 | Customer invoice/receipt | OPEN DECISION / NOT IMPLEMENTED |

**OPEN DECISIONS:** exact plans, price, currency, credit allocations, credit expiry, top-up rules, refund policy, taxes, invoicing, chargebacks, payment provider, supported countries and billing support. Never invent these values or collect card data before an approved provider integration.

## 22. Credits and usage accounting

Current route `GET /api/usage` aggregates `usage_records` by kind and returns:
```json
{
  "usage": [
    { "kind": "script_generation", "quantity": 1, "cost": 0.002, "events": 1 }
  ],
  "storage": { "bytes": 1234, "assets": 1 },
  "completedRenders": 1,
  "quotas": {
    "rendersPerMonth": 20,
    "storageBytes": 2147483648,
    "scriptGenerations": 100,
    "referenceMinutes": 60
  },
  "costUsd": 0.002
}
```
Values are illustrative. The fixed quota values are current source behavior, not approved commercial prices or guaranteed entitlements.

No customer credit balance, monthly grant, purchased top-up, reservation, settlement, refund or immutable ledger API was found.

Target financial integrity:
- Server-defined entitlement and pricing.
- Atomic reservation before expensive work.
- Immutable append-only ledger.
- Idempotent settlement/release/refund.
- Concurrency protection.
- Duplicate event prevention.
- Reconciliation of uncertain payment/provider outcomes.
- Audit and support traceability.

Do not let the frontend calculate or mutate balances. Failed render settlement/refund semantics remain OPEN DECISION until commercial policy is approved.

## 23. Payments

Payment APIs are **NOT IMPLEMENTED**. The inspected project does not demonstrate a payment provider integration. Do not create provider-specific routes, signature schemes, event names, prices or payloads without owner approval and provider selection.

Before payment activation, require provider sandbox tests, signature verification, replay protection, webhook idempotency, atomic ledger updates, refunds/chargebacks, tax/legal review, reconciliation and support procedures.

## 24. Webhooks

No inbound or outbound webhook routes were found in the inspected source. No payment webhook provider is selected in the accessible approved decisions.

Future webhook contract requirements:
- Separate provider-specific route namespace and secret.
- Verify signature over raw request bytes using provider-specified algorithm.
- Validate timestamp tolerance and event ID.
- Persist provider event ID with a unique constraint before side effects.
- Process asynchronously and idempotently.
- Return provider-compatible acknowledgment only after durable acceptance.
- Handle duplicates and out-of-order delivery.
- Retry internal processing safely; provide dead-letter/reconciliation.
- Never log secrets, full payment instruments or unnecessary customer data.
- Support secret rotation and audit.

All webhook route paths and payload schemas remain OPEN DECISION.

## 25. Notifications

No notification API, email delivery integration or durable notification table was found. Notification preferences and channels are not established as current APIs.

Generation completion/failure, payment, subscription and security notifications are target product needs, but channels and delivery guarantees must be approved. In-app notification list/read APIs, email templates, preference endpoints and provider callbacks must not be invented as existing.

## 26. Administration

Source: `server/routes/styles.ts`, `server/index.ts`, `server/lib/auth.ts`.

### 26.1 Admin router

Mounted at `/api/admin`. `adminRouter.use(requireAuth, requireAdmin)` is defined in the styles route module. Production administrator recovery/MFA is blocked by security docs; endpoint presence is not permission to enable admin access.

| API ID | Method + path | Status | Behavior |
|---|---|---|---|
| ADM-001 | `GET /api/admin/overview` | IMPLEMENTED — SOURCE INSPECTED | Aggregate counts for users/projects/styles/packages/jobs/failed jobs/render minutes |
| ADM-002 | `GET /api/admin/users` | IMPLEMENTED — SOURCE INSPECTED | User listing |
| ADM-003 | `POST /api/admin/users/:id/suspend` | IMPLEMENTED — SOURCE INSPECTED | Suspend user; audit behavior must be tested |
| ADM-004 | `GET /api/admin/audit-logs` | IMPLEMENTED — SOURCE INSPECTED | Audit log listing |
| ADM-005 | `GET /api/admin/import-jobs` | IMPLEMENTED — SOURCE INSPECTED | Package/import job listing |
| ADM-006 | `GET /api/admin/capabilities` | IMPLEMENTED — SOURCE INSPECTED | Capability listing |
| ADM-007 | `POST /api/admin/packages/import` | IMPLEMENTED — SOURCE INSPECTED / SECURITY REVIEW | Multipart package upload and static inspection |
| ADM-008 | `POST /api/admin/packages/:id/inspect` | IMPLEMENTED — SOURCE INSPECTED / SECURITY REVIEW | Re-inspect package |
| ADM-009 | `POST /api/admin/packages/:id/test` | PARTIALLY IMPLEMENTED | Isolated package/style test path; must verify sandbox boundary and QA evidence |
| ADM-010 | `POST /api/admin/styles/generate-drafts` | IMPLEMENTED — SOURCE INSPECTED | Generate style drafts from package/capability inputs |
| ADM-011 | `PATCH /api/admin/styles/:id` | IMPLEMENTED — SOURCE INSPECTED | Update style fields; state transition rules require retest |
| ADM-012 | `POST /api/admin/styles/:id/test` | PARTIALLY IMPLEMENTED / BLOCKED | Test style; VERIFIED requires isolated successful test + QA |
| ADM-013 | `POST /api/admin/styles/:id/:action` | IMPLEMENTED — SOURCE INSPECTED / CRITICAL REVIEW | Action route; allowed actions/state machine must be inspected and retested; publication bypass finding exists |
| ADM-014 | `POST /api/admin/styles/:id/example` | IMPLEMENTED — SOURCE INSPECTED | Multipart video/thumbnail example upload |
| ADM-015 | `GET /api/admin/settings` | IMPLEMENTED — SOURCE INSPECTED | Read settings |
| ADM-016 | `PATCH /api/admin/settings` | IMPLEMENTED — SOURCE INSPECTED | Update settings; strict allowlist and audit must be tested |

### 26.2 Style catalog

Mounted at `/api`:
- `GET /api/animation-styles`
- `GET /api/animation-styles/:styleId`
- `GET /api/animation-styles/:styleId/example`
- `GET /api/animation-styles/:styleId/thumbnail`

These routes require authentication. Ordinary users should only see `published` styles. Admin may request `?all=1` on list to view all statuses, subject to admin role.

### 26.3 Admin security

Admin APIs require explicit role, MFA and secure session policy. Current security report keeps administrator suspended and reports MFA/recovery/key custody blockers. Never enable admin access or remove production guard as part of API documentation. Admin package uploads are admin-only; never execute untrusted package code in the API process.

## 27. Real-time communication

No SSE, WebSocket or long-poll route was found. Current render status communication uses polling:
- `GET /api/render-jobs/:jobId`
- `GET /api/render-jobs/:jobId/events`

Do not add WebSockets by default. SSE is a possible future improvement if measured polling cost or UX needs justify it. Any future stream must authenticate the session, authorize the job owner, support reconnect/last-event recovery, bound connection count, redact event details and avoid treating event delivery as durable state. The persisted job/event API remains source of truth.

## 28. Standard request/response format

### 28.1 Existing format

Current API is not fully envelope-standardized. Successful responses vary:
```json
{ "project": { "id": "prj_example", "name": "Example" } }
```
```json
{ "ok": true }
```
```json
{ "job": { "id": "job_example", "status": "queued" } }
```
Errors commonly use:
```json
{ "error": "Project not found" }
```
Some responses include additional properties such as `checks`, `blockers`, `mfaRequired`, `deduplicated`, `measurement`, `events` or `output`.

### 28.2 Target envelope (PROPOSED, not current)

Do not force a breaking response rewrite without approval. Proposed future versioned response:
```json
{
  "data": {
    "id": "opaque-resource-id"
  },
  "meta": {
    "requestId": "opaque-request-id"
  }
}
```
Proposed error:
```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains invalid fields.",
    "details": [
      { "field": "name", "reason": "Required" }
    ],
    "requestId": "opaque-request-id",
    "retryable": false
  }
}
```

These are target examples only. Existing clients must continue to receive their current response shapes until an approved migration.

### 28.3 Required example cases

Existing response formats do not have one universal shape. Representative current examples:

**Create project — 201**
```json
{
  "project": {
    "id": "prj_example",
    "name": "Launch Explainer",
    "status": "active"
  }
}
```

**Retrieve project — 200**
```json
{
  "project": { "id": "prj_example", "name": "Launch Explainer" },
  "scripts": [],
  "assets": [],
  "videoProject": null,
  "jobs": [],
  "profiles": []
}
```

**Validation error — 400**
```json
{ "error": "Project name is required" }
```

**Unauthenticated — 401**
```json
{ "error": "Not authenticated" }
```

**Forbidden — 403**
```json
{ "error": "This account is suspended" }
```

**Not found/ownership concealed — 404**
```json
{ "error": "Project not found" }
```

**State conflict — 409**
```json
{ "error": "A render is already in progress for this project", "job": {} }
```

**Rate limit — 429**
Current middleware behavior must be checked for exact body/headers before client implementation; do not invent it here.

**Server failure — 500**
The centralized handler must be checked for exact public response. The safe target is a generic error plus correlation ID, never raw stack/SQL/provider details.

**Async job submission — 202**
```json
{
  "job": {
    "id": "job_example",
    "status": "queued"
  }
}
```

Examples omit fields not guaranteed by the source; they are illustrative, not complete serialized DB records.

## 29. Error catalog

Current handlers mostly return free-text `error` strings; a stable machine-readable error-code catalog is not implemented.

| Target code | HTTP | Meaning | Retry | Client action | Status |
|---|---:|---|---|---|---|
| `VALIDATION_FAILED` | 400 | Schema/input invalid | No | Correct fields | PROPOSED |
| `UNAUTHENTICATED` | 401 | Session absent/invalid | No | Sign in | PROPOSED |
| `FORBIDDEN` | 403 | Role/account policy denies action | No | Show access message | PROPOSED |
| `RESOURCE_NOT_FOUND` | 404 | Missing or unauthorized resource | No | Refresh/list again | PROPOSED |
| `STATE_CONFLICT` | 409 | Resource state/precondition conflict | Sometimes | Refresh current state | PROPOSED |
| `RESOURCE_GONE` | 410 | File/output no longer exists | No | Explain unavailable output | PROPOSED |
| `UNSUPPORTED_MEDIA` | 415 | Detected file type not allowed | No | Choose supported media | PROPOSED |
| `UNPROCESSABLE_MEDIA` | 422 | File/operation fails content validation | No | Replace/correct input | PROPOSED |
| `RATE_LIMITED` | 429 | Request budget exceeded | Yes, after delay | Respect Retry-After | PROPOSED |
| `PROVIDER_UNAVAILABLE` | 503 | Approved external provider unavailable | Maybe | Retry only when advised | PROPOSED |
| `RENDERING_PAUSED` | 503 | Operator kill switch enabled | Yes, later | Wait; do not loop | CURRENT MESSAGE, code proposed |
| `INTERNAL_ERROR` | 500 | Unexpected server failure | Maybe | Retry with request ID | PROPOSED |

Never return stack traces, database details, secrets, raw provider errors, local paths or sensitive prompt/media content. The current reference analysis handler returns a truncated exception message; this is a documented security finding and must be fixed before production.

## 30. Authentication and authorization matrix

| API group | Anonymous | Authenticated owner | Admin | Notes |
|---|---|---|---|---|
| Signup/signin | Allowed | N/A | N/A | Abuse controls required |
| `/auth/me` | 401 | Own session | Own session | |
| Session list/revoke | Denied | Own sessions only | Own sessions only | |
| MFA enroll/confirm | Denied | Admin only | Admin only | Production MFA is blocked |
| Profile/password | Denied | Own account | Own account | |
| Projects/scripts/assets | Denied | Own resources only | No implicit cross-user access | |
| DNA collections/transcripts/findings | Denied | Own records only | No implicit cross-user access | |
| References/profiles | Denied | Own assets/profiles only | No implicit cross-user access | B-02 retest required |
| Animation styles | Denied | Published styles | All statuses via approved admin path | |
| Render jobs/outputs | Denied | Own jobs/outputs only | No general support impersonation contract found | |
| Admin APIs | Denied | Denied | Admin + required MFA policy | Current admin account remains suspended |

Every endpoint must enforce resource ownership server-side. Never use frontend visibility as permission enforcement. Avoid revealing whether another user's resource exists.

## 31. Rate limits and resource limits

Current `server/index.ts` applies:
- Sign-in: 20 requests per 5 minutes (keying behavior must be verified).
- Sign-up: 10 requests per hour.
- General API: 1,200 requests per minute.
- Expensive route prefixes have additional limiter middleware; exact per-prefix mapping and storage semantics must be inspected before documenting a public SLA.
- Limiter is an in-memory `Map`, process-local, not distributed.
- JSON body limit: 2 MiB.
- Asset upload: one file, max 60 MiB.
- Reference video: max 5 minutes where media probe succeeds.
- Render retry: max 3 attempts.
- Storyboard rounds: max 2.

These are current source settings, not a scalable production rate-limit service or customer plan entitlement. A distributed limiter, bounded key cardinality and endpoint-specific budgets are required before multi-instance deployment.

## 32. Security requirements

See `docs/SECURITY.md`. Security baseline is OWASP ASVS Level 2 target; no certification is claimed.

### 32.1 Current findings that directly affect APIs

| Finding | Severity in security register | API impact | Status |
|---|---|---|---|
| A-03 | CRITICAL | Admin identity, sessions, MFA and recovery | BLOCKED; administrator suspended |
| A-04 | HIGH | Signup/email verification | BLOCKED; proof-based verification missing |
| A-05 | HIGH | MFA secret protection/replay/key custody | BLOCKED |
| A-06 | HIGH | Privilege-field mass assignment | PARTIAL; route-by-route proof needed |
| B-01 | CRITICAL | Style publication transition | NOT TESTED / BLOCKING |
| B-02 | HIGH | Reference profile source asset ownership | NOT TESTED / BLOCKING |
| C-01 | HIGH | Media subprocess environment inheritance | NOT TESTED / BLOCKING |
| C-02 | HIGH | Reference analysis error disclosure | NOT TESTED / BLOCKING |
| C-03 | HIGH | Cookie-authenticated CSRF defense | NOT TESTED / BLOCKING |
| D-05 | MEDIUM/HIGH | In-memory rate limiter | PARTIAL |
| D-08 | HIGH | AI gateway policy/cost/output validation | PARTIAL |
| D-09 | HIGH | Payment/credit ledger | MISSING |
| D-10 | HIGH | CI/supply chain controls | NOT TESTED |

### 32.2 Endpoint-level mandatory controls

- Authentication: verified session context; secure cookie flags; session revocation.
- Object-level authorization: ownership checks on every resource access and nested reference.
- Function-level authorization: admin actions require explicit server-side role and MFA.
- Property-level authorization: strict schemas; reject role, owner, tenant, balance, cost and state mass assignment.
- Tenant isolation: all reads/writes/exports/downloads/jobs scope to owner/tenant.
- CSRF: dedicated defense required for cookie-authenticated state-changing requests; not demonstrated in current snapshot.
- CORS: explicit allowlist and credential policy required; dedicated CORS middleware was not demonstrated.
- XSS: output encoding and safe rendering; no raw unsafe HTML from AI/user content.
- SQL injection: parameterized queries; avoid dynamic SQL except fixed allowlists.
- SSRF: no user-supplied arbitrary URLs for server-side fetch/render.
- Path traversal: derive storage paths from server metadata and canonicalize; no client path input.
- Upload/archive: signature checks, limits, quarantine, symlink/path/ratio defense and parser isolation.
- Replay/idempotency: unique event/job keys and replay protection.
- Webhooks: signature, timestamp and duplicate event validation before side effects.
- Logging: redact secrets and private content; stable request correlation.
- Rate limiting: distributed/bounded controls before multi-instance deployment.

### 32.3 Production hold

Production startup is intentionally blocked by `server/index.ts`. Do not remove the guard, re-enable demo authentication, seed an administrator, weaken session/MFA controls or bypass security findings. Critical and high findings block public launch by default. Independent security review, restore testing and incident tabletop remain outstanding in project evidence.

## 33. Performance and reliability

### 33.1 Current observed limits

Use §31 for actual limits. No reproducible API latency, render throughput, concurrency, 100K-user capacity, queue wait or availability benchmark was supplied. No SLO is established.

### 33.2 Target reliability behavior

- Keep rendering and other long work asynchronous.
- Persist job state before acknowledging acceptance.
- Use idempotency for billable/async commands.
- Use bounded retries with exponential backoff and jitter.
- Distinguish retryable provider/network failures from permanent validation failures.
- Apply timeout, cancellation and backpressure.
- Do not charge twice for duplicate submissions.
- Reconcile uncertain payment/provider outcomes rather than guessing.
- Preserve source assets and edit revisions on job failure.
- Use durable queue/outbox and isolated workers as target architecture, not current implementation.
- Separate liveness from readiness; current `/api/health` is basic and not a complete readiness check.

### 33.3 Latency targets

No approved numeric API latency targets were found. Define SLOs only after workload characterization and owner approval. Do not invent performance claims.

## 34. API testing

No standalone `TEST_PLAN.md` was present. Existing `package.json` includes `typecheck` and `test` scripts; tests include `tests/run.ts`, security batches and isolated Python regression harnesses. Historical reports are not current test execution.

### 34.1 Required test matrix

| Test ID | API area | Required cases | Current evidence |
|---|---|---|---|
| API-TST-AUTH | Auth | Signup validation, duplicate account, bad credentials, suspended account, cookie flags, session revoke, admin MFA negative cases | Existing tests may cover subsets; run and map exact cases |
| API-TST-AUTHZ | Authorization | Anonymous, wrong role, cross-user IDs, nested resource ownership, privilege mass assignment | Route-specific regression suite required |
| API-TST-PRJ | Projects | Create/list/get/update/archive/delete/duplicate, invalid enum, unknown fields | Not verified in this documentation task |
| API-TST-SCR | Scripts | Target bounds, exact count, three-round cap, revise version, unauthorized DNA collection | Not verified here |
| API-TST-AST | Uploads | Oversize, MIME spoof, malformed file, wrong kind, path traversal, missing file, ownership | Not verified here |
| API-TST-REF | References | Foreign asset IDs, same-user wrong-project asset, malformed profile JSON, error redaction | B-02/C-02 blockers |
| API-TST-STYLE | Styles/admin | User cannot access draft, admin denial, publication transition, isolated test evidence | B-01 blocker |
| API-TST-JOB | Jobs | duplicate idempotency key, concurrent job, approval, revise, cancel, retry limit, restart recovery | Current tests need mapping |
| API-TST-OUTPUT | Output | owner-only access, missing output, invalid MP4, QA fail, storage cleanup | Not verified here |
| API-TST-CSRF | Cookie mutations | Cross-origin POST/PATCH/DELETE denied; same-origin valid | C-03 blocker |
| API-TST-RATE | Rate limit | per-route limits, key churn, proxy spoof, distributed behavior | D-05 partial |
| API-TST-AI | AI | provider timeout, malformed output, cost cap, no silent fallback, secret redaction | D-08 partial |
| API-TST-BILL | Billing | duplicate webhook, signature fail, replay, concurrent reservation, settlement/refund | Not implemented |
| API-TST-WEBHOOK | Webhooks | signature, timestamp, duplicate, out-of-order, retry | Not implemented |
| API-TST-ADMIN | Admin | MFA/session policy, audit, privilege escalation, suspended admin | Blocked |

### 34.2 Test execution policy

For a code change, run targeted tests and relevant regression tests in the actual checkout. Record command, environment, exit code and output. A passing build is not endpoint verification. Do not mark any row PASS from historical logs alone.

## 35. Requirement traceability

Exact feature/requirement mappings must be taken from `PRD_REQUIREMENTS_TRACEABILITY.md` and `FEATURES.md`. This table uses route API IDs defined above. The `Test ID` values in §34 are proposed test-plan identifiers, not claimed existing test IDs; they must be registered in a formal test plan before being treated as authoritative.

| API ID | Endpoint / operation | Feature reference | Database entities | Security control | Test ID | Status |
|---|---|---|---|---|---|---|
| AUTH-001–011 | `/api/auth/*` | PRD identity/account; exact FRM mapping unresolved | `users`, `sessions`, `audit_logs` | AUTH-001–007, ACCESS-001–003 | API-TST-AUTH | Mixed; see §7 |
| PRJ-001–006 | `/api/projects*` | FRM project management; exact mapping unresolved | `projects`, `scripts`, `project_assets`, `video_projects`, `render_jobs` | TENANT-001–005 | API-TST-PRJ | Implemented; tests not verified |
| SCR-001–007 | `/api/projects/:id/scripts/*`, `/api/scripts/*` | FRM script generation/versioning; exact mapping unresolved | `scripts`, `projects`, `dna_collections`, `usage_records` | ACCESS/TENANT, AI budget controls | API-TST-SCR | Implemented; gateway partial |
| DNA routes | `/api/dna/*` | DNA/reference analysis feature IDs unresolved | `dna_collections`, `dna_transcripts`, `dna_findings`, `usage_records` | TENANT-001–003, data minimization | API-TST-REF | Implemented; test evidence not verified |
| AST-001–006 | `/api/projects/:id/assets`, `/api/assets/:id/*` | FRM media/assets; exact mapping unresolved | `project_assets`, `projects`, `usage_records` | TENANT-001–005, D-02/D-04 | API-TST-AST | Partial |
| Reference routes | `/api/references/*`, `/api/reference-profiles/*` | FRM reference analysis/profile; exact mapping unresolved | `project_assets`, `reference_profiles`, `projects`, `usage_records` | B-02, TENANT-001–005 | API-TST-REF | Partial/blocking |
| Style routes | `/api/animation-styles*`, `/api/admin/styles*` | FRM style catalog/admin lifecycle; exact mapping unresolved | `animation_styles`, `packages`, `style_tests`, `audit_logs` | B-01, ACCESS-004 | API-TST-STYLE | Partial/blocking |
| PLAN-001–004 | `/api/projects/:id/video*` | FRM production planning; exact mapping unresolved | `video_projects`, `scripts`, `animation_styles`, `reference_profiles`, `project_assets` | Approval binding, TENANT | API-TST-JOB | Partial |
| JOB-001–014 | `/api/render-jobs*`, `/api/usage`, `/api/plans`, `/api/dashboard`, `/api/account/export` | FRM cloud render/usage/export; exact mapping unresolved | `render_jobs`, `render_events`, `render_outputs`, `usage_records`, related project tables | TENANT, idempotency, output QA | API-TST-JOB / OUTPUT | Partial |
| ADM-001–016 | `/api/admin/*` | FRM admin governance; exact mapping unresolved | `users`, `audit_logs`, `packages`, `animation_styles`, `style_tests`, `settings` | A-03/A-05, ACCESS-004 | API-TST-ADMIN | Blocked/partial |
| CHAT-TGT-001–005 | Proposed conversation APIs | Chat-first workflow; exact FRM IDs unresolved | Conversation schema not present | TENANT, AI privacy | TBD | Not implemented |
| BILL-TGT-001–005 | Proposed billing APIs | FRM billing; exact FRM IDs unresolved | Ledger/subscription schema not present | D-09, financial integrity | API-TST-BILL | Not implemented |
| Webhook targets | No current route | Payment/notifications; IDs unresolved | Provider event + ledger schema absent | Signature/replay/idempotency | API-TST-WEBHOOK | Not implemented |

Do not invent missing feature IDs or test IDs. Complete exact FRM mapping during a dedicated traceability pass using the source files.

## 36. Implementation status summary

### 36.1 Implemented in source snapshot

- Health endpoint: `GET /api/health`.
- Signup/signin/signout/current user/session list/session revocation/profile/password change.
- Project CRUD/duplicate/list/detail.
- Script generation/retrieval/length validation/scoring/update/revision/version listing.
- Project asset upload/download/delete.
- DNA collection/transcript/finding operations and export.
- Reference analysis and reference profile operations.
- Animation style list/detail/example/thumbnail.
- Admin package/style/settings/user/audit/overview routes.
- Production preparation, storyboard enqueue, render enqueue, approval/revision/cancel/retry, job list/detail/events/storyboard/output.
- Usage/plans/dashboard/account export.

"Implemented" here means source route/handler exists in the supplied archive. No claim is made that each route passed runtime, integration or security testing in this task.

### 36.2 Partial or blocked

- Email verification and password recovery.
- MFA secret encryption, replay prevention, recovery and key custody.
- Admin account recovery/activation.
- Style publication state machine.
- Reference source-asset ownership validation on profile patch.
- Media subprocess environment isolation.
- Reference analysis error redaction.
- CSRF enforcement for cookie-authenticated mutation routes.
- Distributed rate limiting.
- Task-aware AI gateway and cost policy.
- Approval bound to immutable production-plan revision.
- Isolated render worker.
- Private cloud object storage.
- Durable external queue.
- Production readiness.

### 36.3 Not implemented / not found

- Chat/conversation/message APIs.
- SSE/WebSocket streaming.
- Organization/workspace/membership/invitation APIs.
- Dedicated scene CRUD/timeline editing APIs.
- Direct signed object-storage upload handshake.
- Transcription/word alignment endpoints.
- Voice generation endpoints.
- Payment/subscription/top-up/refund/credit ledger APIs.
- Payment webhooks.
- Notification APIs.
- Public API keys/webhooks for customers.
- Standalone versioned `/api/v1` contracts.
- Canonical OpenAPI document.

## 37. Open decisions and blockers

Consult the current `PRD_DECISION_REGISTER.md` for OPEN-001 through OPEN-030. API-relevant questions include:

1. API versioning and deprecation policy for existing `/api` paths.
2. Whether/when to expose public API and customer webhooks.
3. Production identity provider and migration strategy.
4. Database provider and tenant isolation architecture.
5. Private object storage provider, region and signed upload/download policy.
6. Durable queue and isolated worker infrastructure.
7. Renderer bundle location/version/license and supported matrix.
8. Speech-to-text and forced-aligner choices/languages.
9. ElevenLabs plan, voices, language and feature support.
10. AI provider registry, task routing, model allowlist and budget policy.
11. Payment processor, prices, currency, tax, invoices, credits, expiry and refunds.
12. Notification channels and delivery guarantees.
13. Data retention, deletion, data residency, subprocessors and model-training policy.
14. Chat storage, context, streaming and cancellation behavior.
15. Exact approval binding and production-plan revision schema.
16. Error envelope migration and stable error-code rollout.
17. Cursor pagination and API latency SLOs.

Production remains blocked by security release gates. Do not deploy, remove the production startup guard, enable paid plans or activate admin access as part of this documentation task.

## 38. Glossary

| Term | Meaning |
|---|---|
| API | Application programming interface exposed by FRAMORA backend |
| API ID | Stable identifier used in this document for endpoint inventory/traceability |
| Tenant isolation | Server-side separation of customer-owned resources |
| `ownedOr404` | Current helper that scopes resource ownership and conceals foreign resources as not found |
| Idempotency key | Client-supplied opaque key used to prevent duplicate processing on retries |
| Production plan | Structured set of script, scenes, assets, style and render settings |
| Approval binding | Explicit approval tied to exact immutable plan revision/hash |
| Render job | Asynchronous unit of work that creates storyboard/render output |
| Deterministic renderer | Code-driven engine producing frames/audio/video; not a generative video model |
| Style `VERIFIED` | Style passed isolated test render and required QA evidence |
| Render `COMPLETE` | Output exists, validates, passes required QA and is durably stored privately |
| Credit reservation | Atomic hold of customer entitlement before billable work |
| Immutable ledger | Append-only financial event history |
| SSE | Server-Sent Events; not currently implemented |
| RLS | Database row-level security; not present in current SQLite implementation |
| Source-inspected | Handler/code was read; runtime behavior is not thereby proven |

---

# Appendix A — Complete current route inventory

This appendix lists every route found in the inspected route modules and API bootstrap. It is a source inventory, not a declaration that every route is safe or production-ready.

| Method | Path | Module | Access policy in source |
|---|---|---|---|
| GET | `/api/health` | `server/index.ts` | Public health |
| POST | `/api/auth/signup` | `server/routes/auth.ts` | Public |
| POST | `/api/auth/signin` | `server/routes/auth.ts` | Public |
| POST | `/api/auth/signout` | `server/routes/auth.ts` | Optional session |
| GET | `/api/auth/me` | `server/routes/auth.ts` | Session checked in handler |
| GET | `/api/auth/sessions` | `server/routes/auth.ts` | Authenticated |
| POST | `/api/auth/sessions/:id/revoke` | `server/routes/auth.ts` | Authenticated, own session |
| POST | `/api/auth/sessions/revoke-all` | `server/routes/auth.ts` | Authenticated |
| POST | `/api/auth/mfa/enroll` | `server/routes/auth.ts` | Admin only |
| POST | `/api/auth/mfa/confirm` | `server/routes/auth.ts` | Authenticated; admin flow |
| PATCH | `/api/auth/profile` | `server/routes/auth.ts` | Authenticated |
| POST | `/api/auth/password` | `server/routes/auth.ts` | Authenticated |
| GET | `/api/projects` | `server/routes/projects.ts` | Authenticated |
| POST | `/api/projects` | `server/routes/projects.ts` | Authenticated |
| GET | `/api/projects/:projectId` | `server/routes/projects.ts` | Authenticated, owner |
| PATCH | `/api/projects/:projectId` | `server/routes/projects.ts` | Authenticated, owner |
| DELETE | `/api/projects/:projectId` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/projects/:projectId/duplicate` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/projects/:projectId/scripts/generate` | `server/routes/projects.ts` | Authenticated, owner |
| GET | `/api/scripts/:scriptId` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/scripts/:scriptId/validate-length` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/scripts/:scriptId/score` | `server/routes/projects.ts` | Authenticated, owner |
| PATCH | `/api/scripts/:scriptId` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/scripts/:scriptId/revise` | `server/routes/projects.ts` | Authenticated, owner |
| GET | `/api/scripts/:scriptId/versions` | `server/routes/projects.ts` | Authenticated, owner |
| POST | `/api/projects/:projectId/assets` | `server/routes/projects.ts` | Authenticated, owner |
| DELETE | `/api/assets/:assetId` | `server/routes/projects.ts` | Authenticated, owner |
| GET | `/api/assets/:assetId/file` | `server/routes/projects.ts` | Authenticated, owner |
| GET | `/api/dna/labels` | `server/routes/dna.ts` | Authenticated |
| GET | `/api/dna/collections` | `server/routes/dna.ts` | Authenticated, own |
| POST | `/api/dna/collections` | `server/routes/dna.ts` | Authenticated |
| GET | `/api/dna/collections/:id` | `server/routes/dna.ts` | Authenticated, own |
| PATCH | `/api/dna/collections/:id` | `server/routes/dna.ts` | Authenticated, own |
| DELETE | `/api/dna/collections/:id` | `server/routes/dna.ts` | Authenticated, own |
| POST | `/api/dna/collections/:id/transcripts` | `server/routes/dna.ts` | Authenticated, own |
| DELETE | `/api/dna/transcripts/:id` | `server/routes/dna.ts` | Authenticated, own |
| POST | `/api/dna/collections/:id/analyze` | `server/routes/dna.ts` | Authenticated, own |
| PATCH | `/api/dna/findings/:id` | `server/routes/dna.ts` | Authenticated, own |
| GET | `/api/dna/collections/:id/export` | `server/routes/dna.ts` | Authenticated, own |
| GET | `/api/references/dimensions` | `server/routes/references.ts` | Authenticated |
| POST | `/api/references/:assetId/analyze` | `server/routes/references.ts` | Authenticated, asset owner |
| GET | `/api/references/:assetId/analysis` | `server/routes/references.ts` | Authenticated, asset owner |
| GET | `/api/reference-profiles` | `server/routes/references.ts` | Authenticated, own |
| POST | `/api/reference-profiles` | `server/routes/references.ts` | Authenticated |
| GET | `/api/reference-profiles/:profileId` | `server/routes/references.ts` | Authenticated, own |
| PATCH | `/api/reference-profiles/:profileId` | `server/routes/references.ts` | Authenticated, own; ownership gap in source requires remediation |
| POST | `/api/reference-profiles/:profileId/duplicate` | `server/routes/references.ts` | Authenticated, own |
| DELETE | `/api/reference-profiles/:profileId` | `server/routes/references.ts` | Authenticated, own |
| GET | `/api/animation-styles` | `server/routes/styles.ts` | Authenticated; published to users; `all=1` admin path |
| GET | `/api/animation-styles/:styleId` | `server/routes/styles.ts` | Authenticated |
| GET | `/api/animation-styles/:styleId/example` | `server/routes/styles.ts` | Authenticated; published style |
| GET | `/api/animation-styles/:styleId/thumbnail` | `server/routes/styles.ts` | Authenticated; published style |
| GET | `/api/admin/overview` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/admin/users` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/users/:id/suspend` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/admin/audit-logs` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/admin/import-jobs` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/admin/capabilities` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/packages/import` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/packages/:id/inspect` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/packages/:id/test` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/styles/generate-drafts` | `server/routes/styles.ts` | Authenticated admin |
| PATCH | `/api/admin/styles/:id` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/styles/:id/test` | `server/routes/styles.ts` | Authenticated admin |
| POST | `/api/admin/styles/:id/:action` | `server/routes/styles.ts` | Authenticated admin; state transition requires retest |
| POST | `/api/admin/styles/:id/example` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/admin/settings` | `server/routes/styles.ts` | Authenticated admin |
| PATCH | `/api/admin/settings` | `server/routes/styles.ts` | Authenticated admin |
| GET | `/api/projects/:projectId/video` | `server/routes/render.ts` | Authenticated, project owner |
| POST | `/api/projects/:projectId/video/prepare` | `server/routes/render.ts` | Authenticated, project owner |
| POST | `/api/projects/:projectId/video/storyboard` | `server/routes/render.ts` | Authenticated, project owner |
| POST | `/api/projects/:projectId/video/render` | `server/routes/render.ts` | Authenticated, project owner |
| POST | `/api/render-jobs/:jobId/approve` | `server/routes/render.ts` | Authenticated, job owner |
| POST | `/api/render-jobs/:jobId/revise` | `server/routes/render.ts` | Authenticated, job owner |
| POST | `/api/render-jobs/:jobId/cancel` | `server/routes/render.ts` | Authenticated, job owner |
| POST | `/api/render-jobs/:jobId/retry` | `server/routes/render.ts` | Authenticated, job owner |
| GET | `/api/render-jobs` | `server/routes/render.ts` | Authenticated, current user |
| GET | `/api/render-jobs/:jobId` | `server/routes/render.ts` | Authenticated, job owner |
| GET | `/api/render-jobs/:jobId/events` | `server/routes/render.ts` | Authenticated, job owner |
| GET | `/api/render-jobs/:jobId/storyboard` | `server/routes/render.ts` | Authenticated, job owner |
| GET | `/api/render-jobs/:jobId/output` | `server/routes/render.ts` | Authenticated, job owner |
| GET | `/api/usage` | `server/routes/render.ts` | Authenticated, current user |
| GET | `/api/plans` | `server/routes/render.ts` | Authenticated because render router applies `requireAuth` |
| GET | `/api/dashboard` | `server/routes/render.ts` | Authenticated, current user |
| GET | `/api/account/export` | `server/routes/render.ts` | Authenticated, current user |

**Inventory caveat:** dynamic `:action` in admin style route is one route pattern; allowed action values must be read from the handler and state machine. Middleware rate limits are not separate business endpoints. The fallback `/api` 404 handler is not a resource API.

## Appendix B — Important database entities referenced by APIs

The current SQLite schema in `server/db.ts` contains 19 tables:

`users`, `sessions`, `audit_logs`, `projects`, `project_assets`, `scripts`, `dna_collections`, `dna_transcripts`, `dna_findings`, `reference_profiles`, `packages`, `animation_styles`, `style_tests`, `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `usage_records`, `settings`.

No standalone canonical `DATABASE_SCHEMA.md` was present. Some relationships are logical JSON references rather than enforced foreign keys. The API must validate nested ownership explicitly. Do not claim RLS exists.

## Appendix C — Evidence and validation report

### Files inspected

- `server/index.ts`
- `server/db.ts`
- `server/lib/auth.ts`
- `server/lib/jobs.ts`
- `server/lib/llm.ts`
- `server/lib/media.ts`
- `server/lib/engine.ts`
- `server/lib/zip.ts`
- `server/routes/auth.ts`
- `server/routes/projects.ts`
- `server/routes/dna.ts`
- `server/routes/references.ts`
- `server/routes/styles.ts`
- `server/routes/render.ts`
- `package.json`
- Product, feature, design, architecture, system design, security, decision, traceability, launch readiness, progress and 30-day plan documents listed in §2.

### Not inspected / unavailable

- Original complete FRAMORA planning conversation export.
- Separate production-readiness master plan in the repository path required by `AGENTS.md`.
- Live repository/Git history or deployed API.
- Production secrets, cloud accounts, database, object storage, queue, payment provider or external webhook configuration.
- Missing standalone API/database/renderer/AI/billing/test-plan specs.
- External provider contracts and current pricing/quotas.

### Validation performed for this document

- Existing route patterns inventoried from source modules.
- Current route methods and paths recorded in Appendix A.
- API groups separated into current routes and target/missing operations.
- Mermaid architecture and lifecycle diagrams included.
- JSON examples manually inspected for valid JSON syntax during authoring; no OpenAPI validator was run.
- No endpoint runtime tests, application build, integration tests, security tests, load tests or deployment tests were run as part of this documentation task.
- No application source code, database schema, dependency, environment or infrastructure files were modified.

### Final status

**DOCUMENTATION CREATED — SOURCE-INSPECTED CURRENT INVENTORY; NOT PRODUCTION API APPROVAL.**

Before implementation:
1. Reconcile this document with the original FRAMORA planning conversation export.
2. Complete exact FRM feature ID mapping from `FEATURES.md` and `PRD_REQUIREMENTS_TRACEABILITY.md`.
3. Inspect each handler and schema before relying on any request/response details not explicitly described above.
4. Resolve open identity, API versioning, chat, renderer, billing, payment, webhook and notification decisions.
5. Remediate security blockers and add executable contract tests.
6. Only then derive an OpenAPI 3.1 artifact from the approved API contract.


---

## Section 25. Reverse Engineering Mode API (`/api/reverse-engineering/*`) — 2026-11-30

Mounted in [server/index.ts](file:///C:/Users/admin/Documents/framora/server/index.ts) behind `sameOriginGuard`, `requireAuth`, per-route `requireReverseEngineeringAccess`, and rate limiting.

| Method | Endpoint | Purpose & Contract |
| :--- | :--- | :--- |
| `GET` | `/api/reverse-engineering/capabilities` | Returns mode authorization (`authorized`, `internalOnly`, `publicEnabled`, `killSwitchActive`), probed environment capabilities (`measured` / `inferred` / `unavailable` / `blocked`), and supported target ratios |
| `PATCH` | `/api/reverse-engineering/admin/release-gate` | Admin MFA-gated toggle for `re_mode_internal_only`, `re_mode_public_enabled`, `re_mode_kill_switch` |
| `GET` | `/api/reverse-engineering/context` | Returns hydrated user analysis sets, private style profiles, personal video templates, and curated catalog summary |
| `POST` | `/api/reverse-engineering/sets` | Creates a multi-video analysis set (`title`, `notes`, `modeGoal`, `targetAspectRatio`) |
| `GET` | `/api/reverse-engineering/sets` | Lists caller-owned analysis sets |
| `GET` | `/api/reverse-engineering/sets/:setId` | Returns set detail, sources with per-video analysis & provenance, artifacts, active job status, and linked style profile |
| `POST` | `/api/reverse-engineering/sets/:setId/sources` | Attaches validated uploaded asset (`validateOwnedSourceAsset`: owner + project + clean `scan_status` + media kind + mandatory `rightsConfirmed: true`) with `sourceRole` |
| `DELETE` | `/api/reverse-engineering/sets/:setId/sources/:sourceId` | Removes a source from a set |
| `POST` | `/api/reverse-engineering/sets/:setId/analyze` | Queues durable `re_analysis_jobs` extraction (`full_analysis`) and returns job ID (`202`) |
| `GET` | `/api/reverse-engineering/jobs/:jobId` | Polls durable job status, stage, progress, and errors (owner-only) |
| `POST` | `/api/reverse-engineering/jobs/:jobId/cancel` | Requests cooperative cancellation on queued/running job |
| `GET` | `/api/reverse-engineering/artifacts/:artifactId/stream` | Streams owner-scoped visual diagnostic artifacts (contact sheets, motion strips) |
| `GET` | `/api/reverse-engineering/styles` | Lists caller's private `My Styles` profiles |
| `GET` | `/api/reverse-engineering/styles/:styleId` | Returns style profile, current revision, immutable revision history, latest 10s `9:16` preview metadata, and diff proposals |
| `POST` | `/api/reverse-engineering/styles/:styleId/preview` | Renders fresh 10.00s `9:16` original-demo preview for current/specified revision via `engine.ts` + `qa-verifier.ts` |
| `GET` | `/api/reverse-engineering/previews/:previewId/stream` | Supports Range-enabled streaming (`video`, `storyboard`, `poster`) for owner or admin reviewer |
| `POST` | `/api/reverse-engineering/styles/:styleId/proposals` | Plans typed allowlisted `AstPatchOp[]` diff (`expectedBaseHash` checked) |
| `POST` | `/api/reverse-engineering/styles/:styleId/proposals/:proposalId/apply` | Validates `expectedBaseHash` (`409` on mismatch), applies allowlisted ops into new immutable revision, renders fresh 10s `9:16` demo preview |
| `POST` | `/api/reverse-engineering/styles/:styleId/proposals/:proposalId/reject` | Marks pending proposal rejected |
| `POST` | `/api/reverse-engineering/styles/:styleId/rollback` | Restores a prior revision as a new append-only revision and renders fresh preview |
| `POST` | `/api/reverse-engineering/styles/:styleId/apply` | Links style into Edit Mode (`em_style_recipes`) or Create Mode (`reference_profiles`) |
| `POST` | `/api/reverse-engineering/styles/:styleId/submit-public` | Submits verified 10s `9:16` demo style to optional curated review (`rightsAttested: true`) |
| `GET` | `/api/reverse-engineering/templates` | Lists caller's Personal Video Templates |
| `POST` | `/api/reverse-engineering/templates` | Creates Personal Video Template pinned to immutable style revision (`sourceStyleRevisionId` + hash) |
| `GET` | `/api/reverse-engineering/templates/:templateId` | Returns template detail & immutable revision history |
| `PATCH` | `/api/reverse-engineering/templates/:templateId` | Appends a new immutable template revision |
| `GET` | `/api/reverse-engineering/catalog` | Returns published curated styles (signed sample preview/poster URLs; reuses `/api/public/styles` signature scheme) |
| `GET` | `/api/reverse-engineering/admin/submissions` | Admin MFA-gated review queue for submitted RE styles |
| `POST` | `/api/reverse-engineering/admin/submissions/:submissionId/review` | Admin MFA-gated review (`request_changes`, `reject`, `approve_publish` via `verify_re_style_submission` -> `transition_style_status`) |

### Composer Mode & Chat Extensions
- `PATCH /api/edit-mode/composer/sessions/:conversationId/mode`: Expanded enum to `'create' | 'edit' | 'reverse_engineering'`.
- `POST /api/conversations/:conversationId/messages`: Expanded `composerMode` enum to `'create' | 'edit' | 'reverse_engineering'`, gating and dispatching `ReverseEngineeringResponder`.
