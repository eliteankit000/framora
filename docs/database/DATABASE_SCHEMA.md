# FRAMORA Database Schema Specification

**Product:** FRAMORA — Where Ideas Become Motion.  
**Document status:** Draft — source-inspected, proposed target schema; NOT approved for migration  
**Version:** 0.1.0  
**Last updated:** 2026-11-24  
**Scope:** PostgreSQL/Supabase target architecture and explicit mapping from the inspected SQLite archive  
**Authority note:** The original full FRAMORA planning conversation/export was not accessible in this execution. This document is grounded in the supplied PRD, FEATURES, DESIGN, ARCHITECTURE, SYSTEM_DESIGN, SECURITY, API_SPEC, decision register, traceability and launch-readiness documents, plus source inspection. It records uncertainty rather than pretending the missing conversation was read.

## 1. Document Information

### 1.1 Purpose
Specify a relational data model that a separate engineering team can review and implement without guessing about ownership, constraints, lifecycle, authorization, financial integrity, or production approval. This is a design artifact only. No migration, application-code change, database mutation, deployment, or provider integration is included.

### 1.2 Status vocabulary
- **CURRENT:** observed in the inspected SQLite source.
- **PROPOSED:** target PostgreSQL design recommendation derived from documented product/security requirements; not yet implemented or approved for migration.
- **FUTURE:** explicitly future/planned feature, not part of MVP unless separately approved.
- **OPEN:** requires product, security, legal, finance, or architecture owner decision.

### 1.3 Sources inspected
- `PRD.md`, `FEATURES.md`, `DESIGN.md`, `ARCHITECTURE.md`
- `docs/architecture/SYSTEM_DESIGN.md`
- `docs/SECURITY.md`, `docs/api/API_SPEC.md`
- `PRD_DECISION_REGISTER.md`, `PRD_REQUIREMENTS_TRACEABILITY.md`, `PRD_LAUNCH_READINESS.md`
- `docs/DEVELOPMENT_PROGRESS.md`
- `server/db.ts`, API route modules, auth/jobs/LLM/media/engine/ZIP libraries, `package.json`
- Attached 992-line master prompt.

### 1.4 Missing / unavailable source dependencies
- Original full FRAMORA planning conversation/export: unavailable in this execution.
- `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`: not present in inspected repository snapshot (a separately uploaded similarly named plan exists in the wider project context but was not treated as a repository file).
- No live Supabase project, PostgreSQL instance, cloud storage, payment provider, production credentials, deployed infrastructure, or live production data was inspected.
- No standalone migration history or Supabase configuration was evidenced.
- `API_SPEC.md` exists and was inspected; it distinguishes current routes from target contracts.

## 2. Database Architecture Overview

### 2.1 Technology decision
**Target recommendation (approval required):** PostgreSQL, hosted through Supabase PostgreSQL if the owner approves Supabase as the managed platform. Supabase Auth may own authentication identities; PostgreSQL stores application profiles and domain data. Supabase Storage or another approved private object store holds media bytes. PostgreSQL stores opaque object keys and metadata, never permanent signed URLs.

**Current implementation:** SQLite (`better-sqlite3`) with WAL and foreign keys, local filesystem storage, and a worker loop in the API process. The current repository does not demonstrate PostgreSQL, Supabase Auth, Supabase Storage, RLS, Redis, cloud workers, managed KMS, or payment infrastructure. Do not label any proposed target control as implemented.

### 2.2 Logical boundaries
1. **Identity:** Supabase Auth owns credentials and authentication identity; `public.profiles` owns application profile attributes.
2. **User-owned product data:** projects, conversations, scripts, plans, media and production data are owned by one authenticated user in MVP.
3. **Platform catalog:** animation styles, packages, model catalog and pricing configuration are controlled by authorized operators; end users have read-only access to published catalog entries.
4. **Execution:** AI requests and render jobs are durable records, but actual execution occurs in isolated services/workers, not in PostgreSQL or the API request.
5. **Financial:** subscriptions, payments, credit lots, reservations and ledger entries are server-controlled and auditable.
6. **Private storage:** binary assets live outside PostgreSQL in private object storage. DB rows identify ownership and object location.

### 2.3 Tenant model
MVP tenant boundary is **individual user ownership**, not organization/workspace tenancy. This matches the current API and PRD decision register: organization/workspace/membership/invitation APIs are not approved for MVP. Do not add organization tables or shared project roles now. A future team feature (FRM-042) requires a separately approved tenancy design and migration.

Every user-owned table either carries `owner_user_id` directly or has a verified ownership chain enforced by composite foreign keys and RLS helper policies. UUID unpredictability is not authorization.

### 2.4 Authentication integration
- `auth.users.id` is the identity key when Supabase Auth is approved.
- `profiles.id` references `auth.users(id) ON DELETE CASCADE`.
- Never duplicate passwords, password hashes, raw access/refresh tokens, MFA secrets, or provider credentials in public application tables.
- Application sessions are not mirrored by default. Store a separate security/session record only if a concrete product requirement needs application-level device/session inventory beyond Supabase Auth.

### 2.5 Transaction and service boundaries
Use PostgreSQL transactions for approval + render enqueue, credit reservation/settlement/release, webhook deduplication + financial effects, subscription entitlement changes, and ownership/deletion operations. Use an outbox or durable job table for work that must be dispatched after commit. Do not hold a DB transaction open while calling an AI provider, payment provider, object store, or renderer.

## 3. Database Design Principles

| Concern | Rule |
|---|---|
| Naming | `snake_case`, plural table names, singular concepts for enum types; explicit FK suffix `_id`. |
| Primary keys | UUID (`gen_random_uuid()`) for externally referenced entities; no sequential IDs exposed as resource identifiers. |
| Timestamps | `timestamptz`, stored in UTC; API serializes ISO-8601 UTC. |
| Money | `numeric(20, 6)` for provider cost and `numeric(20, 4)` for payment amounts where currency precision allows; never float/double. Currency is explicit ISO 4217 `char(3)` pending supported-currency approval. |
| Usage | Integer token/character/byte counts; duration `numeric(14,3)` seconds; no floating point for money. |
| Enums | Prefer `text` + CHECK for frequently evolving workflow states; PostgreSQL ENUM only for stable small domains where migration rigidity is acceptable. |
| Soft delete | Use `deleted_at` only where restore/retention is required. Financial and audit rows are immutable, not soft-deleted. |
| JSONB | Only validated, versioned structured payloads (scene config, provider usage details, renderer config). Do not use JSONB as a substitute for relational ownership, queryable state, or FK relationships. |
| Foreign keys | Explicit FKs, deliberate `ON DELETE` behavior, and indexes on referencing columns. Composite FKs enforce same-owner relationships where practical. |
| Audit | Append-only actor/action/entity/time records with redacted metadata; separate restricted administrative/security events. |
| Optimistic concurrency | `version` integer or `revision_number`; update predicates include expected version. |
| Idempotency | Unique key scoped to actor + operation; persist request fingerprint and original result/resource. |
| API compatibility | Do not rename legacy SQLite identifiers, cookies, environment variables, paths, or crypto AAD as a side effect of this target design. Migration mapping must preserve compatibility. |

## 4. Entity Relationship Overview

The diagram shows proposed target entities defined in §5. It intentionally excludes organizations/workspaces because they are not approved for MVP. Catalog and billing relations are simplified for readability; table definitions are authoritative.

```mermaid
erDiagram
  PROFILES ||--o{ PROJECTS : owns
  PROFILES ||--o{ CONVERSATIONS : owns
  PROJECTS ||--o{ CONVERSATIONS : contextualizes
  PROJECTS ||--o{ SCRIPTS : contains
  SCRIPTS ||--o{ SCRIPT_VERSIONS : versions
  PROJECTS ||--o{ MEDIA_ASSETS : owns
  PROFILES ||--o{ MEDIA_ASSETS : uploads
  PROJECTS ||--o{ PRODUCTION_PLANS : has
  PRODUCTION_PLANS ||--o{ PLAN_REVISIONS : versions
  PLAN_REVISIONS ||--o{ PLAN_APPROVALS : approved_by
  PLAN_REVISIONS ||--o{ SCENES : contains
  SCENES ||--o{ SCENE_ASSETS : references
  MEDIA_ASSETS ||--o{ SCENE_ASSETS : attached
  PLAN_REVISIONS ||--o{ RENDER_JOBS : rendered_as
  RENDER_JOBS ||--o{ RENDER_ATTEMPTS : attempts
  RENDER_JOBS ||--o{ RENDER_OUTPUTS : produces
  RENDER_JOBS ||--o{ QA_RESULTS : validates
  PROFILES ||--o{ AI_REQUESTS : requests
  AI_REQUESTS ||--o| AI_USAGE_RECORDS : accounts
  PROFILES ||--o{ SUBSCRIPTIONS : subscribes
  SUBSCRIPTIONS ||--o{ CREDIT_LOTS : grants
  PROFILES ||--o{ CREDIT_ACCOUNTS : owns
  CREDIT_ACCOUNTS ||--o{ CREDIT_LOTS : contains
  CREDIT_ACCOUNTS ||--o{ CREDIT_RESERVATIONS : reserves
  CREDIT_RESERVATIONS ||--o{ CREDIT_LEDGER_ENTRIES : posts
  PROFILES ||--o{ AUDIT_EVENTS : acts
  PROFILES ||--o{ NOTIFICATIONS : receives
```

## 5. Domain-by-Domain Table Definitions

### 5.1 Table-definition conventions
- All tables below are **PROPOSED**, unless explicitly marked CURRENT.
- `id uuid PK` means `id uuid primary key default gen_random_uuid()`.
- `created_at` / `updated_at` mean `timestamptz NOT NULL DEFAULT now()`.
- `owner_user_id` means `uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT` unless a table explicitly specifies a different lifecycle.
- RLS is enabled and forced for user-facing tables unless a reviewed exception is documented.
- Indexes listed are additive to PK/unique indexes. Each FK lookup column must be indexed if not already the leading column of another index.
- For every table: table purpose, status, columns, constraints, indexes, scope/RLS and deletion behavior are stated. SQL names are canonical proposed names, not claims about existing tables.

### A. Identity and authentication

#### `profiles` — PROPOSED
**Purpose:** Application profile associated one-to-one with Supabase Auth identity. **Domain:** Identity. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK; FK `auth.users(id)` ON DELETE CASCADE |
| display_name | text | No | |
| avatar_object_key | text | Yes | Private object key only |
| account_status | text | No | `active`; CHECK `active,suspended,deletion_pending,deleted` |
| onboarding_state | text | No | `not_started`; CHECK validated state set |
| locale | text | No | `en` |
| timezone | text | No | `UTC`; validate IANA zone in service |
| deleted_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Unique/check/indexes:** PK; status check; index `(account_status, created_at)`.  
**Scope/RLS:** self SELECT/UPDATE only; INSERT/DELETE via trusted signup/deletion service. Never allow user to change `account_status`.  
**Delete:** Auth deletion cascades profile only after deletion workflow and retention checks complete; financial/audit history must be anonymized or retained under approved policy, not cascaded away.

#### `user_preferences` — PROPOSED
**Purpose:** Non-security UI and notification preferences. **Domain:** Identity. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| user_id | uuid | No | FK profiles ON DELETE CASCADE; UNIQUE |
| preferences | jsonb | No | `{}`; versioned allowlisted schema |
| notification_settings | jsonb | No | `{}`; versioned allowlisted schema |
| updated_at | timestamptz | No | now() |
**Indexes:** unique `(user_id)`. **RLS:** owner SELECT/UPDATE; INSERT owner; no client DELETE required. **Delete:** cascade with profile after export/deletion workflow.

### B. Projects and production management

#### `projects` — CURRENT SQLite analogue / PROPOSED PostgreSQL table
**Purpose:** User-owned video production project. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles ON DELETE RESTRICT |
| name | text | No | length 1–160 |
| description | text | No | `''` |
| format | text | No | `short`; CHECK approved values |
| language | text | No | `en`; CHECK product-supported values |
| niche | text | No | `''` |
| aspect_ratio | text | No | `9:16`; allowlist |
| status | text | No | `active`; CHECK `active,archived` |
| version | integer | No | 1; CHECK > 0 |
| archived_at | timestamptz | Yes | |
| deleted_at | timestamptz | Yes | only after retention decision |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Constraints:** `UNIQUE (id, owner_user_id)` to support same-owner composite FKs. **Indexes:** `(owner_user_id, updated_at DESC)`, partial `(owner_user_id, created_at DESC) WHERE deleted_at IS NULL`.  
**RLS:** owner-only SELECT/INSERT/UPDATE; DELETE only through controlled deletion function.  
**Delete:** RESTRICT while financial, audit, or legal-retention references require the project; media cleanup is asynchronous and idempotent.

#### `project_activity` — PROPOSED
**Purpose:** User-visible project activity history, distinct from security audit. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT |
| actor_user_id | uuid | Yes | FK profiles SET NULL |
| event_type | text | No | allowlisted event |
| summary | text | No | redacted, bounded |
| metadata | jsonb | No | `{}`; no secrets |
| created_at | timestamptz | No | now() |
**Indexes:** `(project_id, created_at DESC)`, `(owner_user_id, created_at DESC)`. **RLS:** owner SELECT; inserts service-only. **Delete:** retention policy OPEN; project deletion does not cascade audit-like activity by default.

### C. Chat and conversation system

#### `conversations` — PROPOSED / target not implemented
**Purpose:** Chat-first workflow thread; separate from render jobs. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | Yes | FK projects RESTRICT; same-owner composite FK |
| title | text | No | `New conversation` |
| status | text | No | `active`; CHECK `active,archived,closed` |
| context_version | integer | No | 1 |
| last_message_at | timestamptz | Yes | |
| deleted_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Constraints:** composite FK `(project_id, owner_user_id)` to `projects(id, owner_user_id)` requires matching unique key on projects.  
**Indexes:** `(owner_user_id, last_message_at DESC, id DESC)`, `(project_id, created_at DESC)`.  
**RLS:** owner SELECT/INSERT/UPDATE; deletion through service. **Delete:** messages retained/deleted according to approved privacy policy.

#### `messages` — PROPOSED
**Purpose:** Immutable or append-oriented conversation messages. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| conversation_id | uuid | No | FK conversations RESTRICT |
| sequence_no | bigint | No | assigned transactionally |
| role | text | No | CHECK `user,assistant,system,tool` |
| content | text | Yes | redact secrets; bounded |
| content_format | text | No | `text`; allowlist |
| status | text | No | `complete`; CHECK `pending,streaming,complete,failed,cancelled` |
| metadata | jsonb | No | `{}`; versioned allowlist |
| token_input | integer | Yes | CHECK >= 0 |
| token_output | integer | Yes | CHECK >= 0 |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(conversation_id, sequence_no)`; `(conversation_id, sequence_no DESC)`; same-owner FK.  
**RLS:** owner SELECT; INSERT via API/service after role validation; UPDATE only for narrowly defined pending assistant messages; no user rewrite of completed assistant/system/tool records; DELETE service-only.  
**Delete:** follows conversation retention; do not store credentials or unrestricted tool payloads in content/metadata.

#### `message_attachments` — PROPOSED
**Purpose:** Link a message to an already-authorized media asset. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| message_id | uuid | No | FK messages CASCADE |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| created_at | timestamptz | No | now() |
**Constraints:** UNIQUE `(message_id, media_asset_id)`; composite same-owner FKs. **Indexes:** `(media_asset_id)`. **RLS:** owner SELECT; INSERT only after both parent ownership checks; DELETE service/owner. **Delete:** attachment row removed with message; asset deletion separately governed.

#### `ai_tool_calls` — PROPOSED
**Purpose:** Auditable, typed AI tool invocation record; never arbitrary shell execution. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| message_id | uuid | No | FK messages RESTRICT |
| tool_name | text | No | server allowlist |
| input_schema_version | integer | No | 1 |
| input_payload | jsonb | No | validated typed input; secrets excluded |
| output_payload | jsonb | Yes | validated output; size bounded |
| status | text | No | CHECK `requested,authorized,running,succeeded,failed,denied` |
| started_at | timestamptz | Yes | |
| finished_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, created_at DESC)`, `(message_id)`. **RLS:** owner SELECT; all writes service-only. **Delete:** retention OPEN; redact sensitive payloads.

### D. Script generation

#### `scripts` — CURRENT SQLite analogue / PROPOSED
**Purpose:** Stable logical script record attached to project. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT; same-owner |
| current_version_id | uuid | Yes | FK script_versions; set after creation |
| title | text | No | |
| status | text | No | `draft`; CHECK `draft,review,approved,archived` |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** `(project_id, updated_at DESC)`, `(owner_user_id, created_at DESC)`. **RLS:** owner only. **Delete:** RESTRICT while referenced by immutable plan revisions; use tombstone/retention workflow.

#### `script_versions` — PROPOSED
**Purpose:** Immutable script content and generation/revision history. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| script_id | uuid | No | FK scripts RESTRICT |
| version_number | integer | No | CHECK > 0 |
| parent_version_id | uuid | Yes | self-FK RESTRICT |
| content | text | No | |
| language | text | No | |
| format | text | No | |
| target_type | text | No | CHECK `words,characters` |
| target_count | integer | No | CHECK > 0 |
| actual_count | integer | No | CHECK >= 0 |
| score | smallint | Yes | CHECK 0–100 |
| score_report | jsonb | Yes | validated schema |
| generation_request_id | uuid | Yes | FK ai_requests SET NULL |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(script_id, version_number)`; `(script_id, created_at DESC)`. **RLS:** owner SELECT; INSERT service after validation; UPDATE/DELETE denied for immutable version rows. **Delete:** retention/soft-delete through parent lifecycle.

### E. AI production planning and approval

#### `production_plans` — PROPOSED
**Purpose:** Stable production-plan aggregate for a project. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT; same-owner |
| current_revision_id | uuid | Yes | FK plan_revisions; set transactionally |
| status | text | No | `draft`; CHECK `draft,ready,archived` |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** UNIQUE `(project_id)` if product confirms one current plan per project; otherwise use `(project_id, updated_at DESC)` and keep uniqueness OPEN. **RLS:** owner SELECT; mutation through validated service. **Delete:** RESTRICT while jobs/approvals reference revisions.

#### `plan_revisions` — PROPOSED
**Purpose:** Immutable snapshot of all render-relevant inputs. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| plan_id | uuid | No | FK production_plans RESTRICT |
| revision_number | integer | No | CHECK > 0 |
| source_script_version_id | uuid | Yes | FK script_versions RESTRICT |
| style_id | uuid | Yes | FK animation_styles RESTRICT |
| reference_profile_id | uuid | Yes | FK reference_profiles RESTRICT |
| voice_asset_id | uuid | Yes | FK media_assets RESTRICT |
| plan_schema_version | integer | No | 1 |
| plan_document | jsonb | No | schema-validated structured plan |
| content_hash | bytea | No | SHA-256 of canonical serialized render inputs |
| validation_status | text | No | CHECK `pending,valid,invalid` |
| validation_report | jsonb | No | bounded, versioned |
| created_by | uuid | No | FK profiles RESTRICT |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(plan_id, revision_number)`; UNIQUE `(id, plan_id, content_hash)`; index `(plan_id, created_at DESC)`. Composite FKs must ensure all referenced project/user-owned resources belong to same owner/project.  
**RLS:** owner SELECT; INSERT only through server planning service; UPDATE/DELETE denied.  
**Delete:** immutable history retained under approved policy. A material edit creates a new revision; never mutate a revision in place.

#### `plan_approvals` — PROPOSED
**Purpose:** Explicit actor approval bound to an exact immutable revision and hash. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| plan_id | uuid | No | FK production_plans RESTRICT |
| plan_revision_id | uuid | No | FK plan_revisions RESTRICT |
| plan_hash | bytea | No | must equal revision content_hash |
| approved_by | uuid | No | FK profiles RESTRICT |
| approval_status | text | No | CHECK `approved,revoked` |
| approval_note | text | Yes | max 500 chars |
| approved_at | timestamptz | No | now() |
| revoked_at | timestamptz | Yes | |
| revoke_reason | text | Yes | |
**Constraints/indexes:** UNIQUE `(plan_revision_id, approved_by)` where one approval per actor/revision is desired; partial unique current approval must be defined only if product chooses single approver. Index `(plan_id, approved_at DESC)`.  
**RLS:** owner SELECT; no direct client INSERT/UPDATE/DELETE; approval RPC/service verifies current revision and hash, actor, project ownership and explicit confirmation.  
**Delete:** immutable approval evidence retained; revocation is append/update of status through audited service.  
**Enforcement:** a database function used by render enqueue must lock the plan row, compare current revision ID and hash, confirm valid plan + active approval, and insert the render job in the same transaction. Any mismatch fails closed. Do not trust `auto_approve` or a UI flag.

### E2. DNA analysis and reusable creative reference

The inspected repository contains `dna_collections`, `dna_transcripts`, and `dna_findings`; these are current entities, not invented future features. Keep them only while the corresponding DNA analysis feature remains in approved product scope. The proposed names preserve the current domain.

#### `dna_collections` — CURRENT SQLite table / PROPOSED
**Purpose:** User-owned collection of source transcripts and extracted creative-pattern findings. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| name | text | No | |
| description | text | No | `''` |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, updated_at DESC)`. **RLS:** owner SELECT/INSERT/UPDATE; DELETE via service after retention check. **Delete:** RESTRICT while referenced by scripts or analysis outputs; cascade only after approved lifecycle.

#### `dna_transcripts` — CURRENT SQLite table / PROPOSED
**Purpose:** User-provided transcript/source material for DNA analysis. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| collection_id | uuid | No | FK dna_collections RESTRICT; same-owner |
| title | text | No | |
| niche | text | No | `''` |
| source_note | text | No | `''`; no untrusted URL fetch |
| content | text | No | user content, size-bounded |
| word_count | integer | No | 0; CHECK >= 0 |
| created_at | timestamptz | No | now() |
**Indexes:** `(collection_id, created_at DESC)`, `(owner_user_id, created_at DESC)`. **RLS:** owner SELECT/INSERT/UPDATE/DELETE with same-owner parent validation. **Delete:** retention/privacy decision applies to source text and derived outputs.

#### `dna_findings` — CURRENT SQLite table / PROPOSED
**Purpose:** Structured findings and evidence extracted from a DNA collection. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| collection_id | uuid | No | FK dna_collections RESTRICT; same-owner |
| label | text | No | |
| technique | text | No | |
| explanation | text | No | |
| evidence | jsonb | No | `[]`; validated bounded references to source transcript spans |
| counterexamples | text | No | `''` |
| sample_count | integer | No | 0; CHECK >= 0 |
| confidence | numeric(5,4) | No | 0.5; CHECK 0–1 |
| status | text | No | CHECK `proposed,accepted,rejected` |
| user_edited | boolean | No | false |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** `(collection_id, status, created_at DESC)`. **RLS:** owner SELECT/UPDATE; INSERT through validated analysis service or owner edit; delete through collection lifecycle. **Delete:** preserve source provenance where retention requires it; AI output is untrusted until reviewed.

### F. Scenes, storyboards and visual assets

#### `scenes` — PROPOSED
**Purpose:** Queryable scene rows belonging to one immutable plan revision. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| plan_revision_id | uuid | No | FK plan_revisions RESTRICT |
| scene_number | integer | No | CHECK > 0 |
| title | text | Yes | |
| narration_text | text | No | default empty only if visual-only scene is approved |
| start_ms | bigint | No | CHECK >= 0 |
| duration_ms | bigint | No | CHECK > 0 |
| visual_direction | text | Yes | |
| transition_config | jsonb | No | `{}`; validated |
| animation_config | jsonb | No | `{}`; validated and allowlisted |
| scene_config_version | integer | No | 1 |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(plan_revision_id, scene_number)`; CHECK start/duration; index `(plan_revision_id, scene_number)`. **RLS:** owner SELECT; service-only writes; immutable after revision finalization. **Delete:** follows plan revision retention.

#### `scene_assets` — PROPOSED
**Purpose:** Relational association between scenes and media assets. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| scene_id | uuid | No | FK scenes RESTRICT |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| usage_role | text | No | allowlist `background,foreground,voiceover,music,sfx,reference,thumbnail,other` |
| sort_order | integer | No | 0 |
| in_ms, out_ms | bigint | Yes | CHECK out_ms > in_ms when both set |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(scene_id, media_asset_id, usage_role)`; `(media_asset_id)`. **RLS:** owner SELECT; writes through planning/editor service with ownership validation. **Delete:** association only; asset lifecycle independent.

#### `reference_profiles` — CURRENT SQLite analogue / PROPOSED
**Purpose:** User-owned analyzed reference profile; source assets must be explicit relational links rather than unchecked JSON ID arrays. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | Yes | FK projects RESTRICT; same-owner |
| name | text | No | |
| description | text | No | `''` |
| profile_document | jsonb | No | `{}`; versioned schema |
| rights_confirmed_at | timestamptz | Yes | record actor/consent separately if required |
| version | integer | No | 1 |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, updated_at DESC)`, `(project_id)`. **RLS:** owner only. **Delete:** RESTRICT while referenced by immutable plan revisions.

#### `reference_profile_assets` — PROPOSED
**Purpose:** Explicit ownership-safe source asset links for reference profiles. **PK:** composite `(reference_profile_id, media_asset_id)`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| reference_profile_id | uuid | No | FK reference_profiles CASCADE |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** composite PK; composite same-owner FKs; index `(media_asset_id)`. **RLS:** owner SELECT; insert service verifies both asset and profile owner; delete owner/service. **Delete:** profile deletion removes links, not source asset.

### G. Media and file management

#### `media_assets` — CURRENT `project_assets` analogue / PROPOSED
**Purpose:** Metadata and private object reference for uploaded/generated assets. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | Yes | FK projects RESTRICT; same-owner |
| kind | text | No | allowlisted `voiceover,reference_video,reference_image,image,video,audio,subtitle,thumbnail,other` |
| origin | text | No | CHECK `upload,generated,provider,system` |
| original_filename | text | No | display only; never used as path |
| declared_mime | text | No | |
| detected_mime | text | Yes | scanner/parser result |
| byte_size | bigint | No | CHECK >= 0 |
| duration_ms | bigint | Yes | CHECK >= 0 |
| width | integer | Yes | CHECK positive when present |
| height | integer | Yes | CHECK positive when present |
| sha256 | bytea | Yes | 32 bytes when present |
| storage_provider | text | No | approved provider code |
| bucket_name | text | No | private bucket |
| object_key | text | No | opaque server-generated key; UNIQUE `(storage_provider,bucket_name,object_key)` |
| scan_status | text | No | CHECK `pending,clean,infected,error,not_required` |
| processing_status | text | No | CHECK `quarantined,processing,ready,rejected,deleted` |
| metadata | jsonb | No | `{}`; no secrets or user path |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
| deleted_at | timestamptz | Yes | |
**Indexes:** `(owner_user_id, created_at DESC)`, `(project_id, created_at DESC)`, `(processing_status, created_at)`, unique object locator.  
**RLS:** owner SELECT only when not deleted; upload/finalize/delete via trusted service; user cannot set object key, scan status, ownership, or provider.  
**Delete:** tombstone row then asynchronous object deletion; orphan sweeper is idempotent. Never store signed URL as identity. Quarantine before parsing/rendering; hostile uploads require size, MIME, magic-byte, parser and malware checks.

#### `media_processing_events` — PROPOSED
**Purpose:** Bounded lifecycle record for scan/transcode/thumbnail processing. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| event_type | text | No | allowlisted |
| status | text | No | allowlisted |
| details | jsonb | No | redacted and size-bounded |
| created_at | timestamptz | No | now() |
**Indexes:** `(media_asset_id, created_at)`. **RLS:** owner SELECT; service-only writes. **Delete:** retention OPEN; no raw parser dumps.

### H. Voice and audio production

#### `voice_profiles` — PROPOSED / provider decision required
**Purpose:** User-selectable voice configuration without provider credentials. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| provider_code | text | No | server allowlist |
| provider_voice_ref | text | No | provider voice ID, not secret |
| display_name | text | No | |
| language_code | text | Yes | |
| consent_status | text | No | CHECK `not_required,pending,confirmed,revoked` |
| config | jsonb | No | validated allowlisted voice settings |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Unique/indexes:** `(owner_user_id, provider_code, provider_voice_ref)`; `(owner_user_id, created_at DESC)`. **RLS:** owner SELECT/CRUD; provider refs validated server-side. **Delete:** RESTRICT while referenced by historical jobs; otherwise user deletion policy.

#### `audio_jobs` — PROPOSED
**Purpose:** Asynchronous voice/audio generation or processing task. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT |
| voice_profile_id | uuid | Yes | FK voice_profiles RESTRICT |
| source_script_version_id | uuid | Yes | FK script_versions RESTRICT |
| output_asset_id | uuid | Yes | FK media_assets SET NULL |
| task_type | text | No | allowlist `tts,transcription,alignment,normalization` |
| status | text | No | CHECK `queued,running,succeeded,failed,cancelled` |
| request_config | jsonb | No | validated, secret-free |
| idempotency_key | text | No | |
| created_at, started_at, finished_at | timestamptz | Yes | created_at default now() |
**Constraints/indexes:** UNIQUE `(owner_user_id, task_type, idempotency_key)`; `(status, created_at)`, `(owner_user_id, created_at DESC)`. **RLS:** owner SELECT; writes service-only. **Delete:** keep bounded metadata under retention policy; binary output independently governed.

#### `transcriptions` — PROPOSED
**Purpose:** Transcript associated with audio/media asset. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| language_code | text | Yes | |
| transcript_text | text | No | |
| provider_code, model_code | text | Yes | non-secret identifiers |
| status | text | No | CHECK `pending,complete,failed` |
| schema_version | integer | No | 1 |
| created_at | timestamptz | No | now() |
**Indexes:** `(media_asset_id, created_at DESC)`. **RLS:** owner SELECT; service writes. **Delete:** privacy/retention policy OPEN.

#### `word_timings` — PROPOSED
**Purpose:** Word-level alignment rows used to map narration to scenes. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| transcription_id | uuid | No | FK transcriptions CASCADE |
| ordinal | integer | No | CHECK >= 0 |
| token_text | text | No | |
| start_ms | bigint | No | CHECK >= 0 |
| end_ms | bigint | No | CHECK end_ms > start_ms |
| confidence | numeric(5,4) | Yes | CHECK 0–1 |
**Constraints/indexes:** UNIQUE `(transcription_id, ordinal)`; `(transcription_id, start_ms)`. **RLS:** owner SELECT; service INSERT; immutable after completion. **Delete:** cascade with transcription.

### I. Rendering and job management

#### `render_jobs` — CURRENT SQLite analogue / PROPOSED
**Purpose:** Durable asynchronous render request bound to exact approved plan revision. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT |
| plan_revision_id | uuid | No | FK plan_revisions RESTRICT |
| approval_id | uuid | No | FK plan_approvals RESTRICT |
| idempotency_key | text | No | client-generated opaque key |
| request_hash | bytea | No | canonical request fingerprint |
| status | text | No | CHECK `queued,claimed,preparing,storyboard,awaiting_review,rendering,validating,completed,failed,cancelled` |
| progress_percent | smallint | No | 0; CHECK 0–100 |
| engine_name, engine_version | text | No | pinned renderer identity |
| render_config | jsonb | No | immutable allowlisted config snapshot |
| attempts_count | integer | No | 0; CHECK >= 0 |
| queued_at | timestamptz | No | now() |
| started_at | timestamptz | Yes | |
| finished_at | timestamptz | Yes | |
| error_code | text | Yes | safe stable code |
| error_public | text | Yes | redacted |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(owner_user_id, idempotency_key)`; same-owner/project/revision/approval composite FKs; `(status, queued_at)` for workers; `(owner_user_id, created_at DESC)`; `(project_id, created_at DESC)`.  
**RLS:** owner SELECT; INSERT only through `enqueue_render` RPC/service; UPDATE/DELETE service-only.  
**Delete:** retain metadata per policy; outputs have separate lifecycle. Render worker never receives DB service-role secret if avoidable.

#### `render_attempts` — PROPOSED
**Purpose:** One row per bounded worker attempt. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| render_job_id | uuid | No | FK render_jobs CASCADE |
| attempt_number | integer | No | CHECK > 0 |
| worker_id | text | Yes | opaque worker identity |
| status | text | No | CHECK `claimed,running,succeeded,failed,abandoned` |
| started_at | timestamptz | Yes | |
| finished_at | timestamptz | Yes | |
| error_code | text | Yes | |
| error_summary | text | Yes | redacted, bounded |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(render_job_id, attempt_number)`; `(status, created_at)`. **RLS:** owner SELECT only through parent; service-only writes. **Delete:** retain bounded attempt metadata.

#### `render_events` — CURRENT SQLite analogue / PROPOSED
**Purpose:** Ordered, user-safe render lifecycle events. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| render_job_id | uuid | No | FK render_jobs CASCADE |
| sequence_no | bigint | No | transactionally assigned |
| event_type | text | No | allowlisted |
| message_public | text | No | safe bounded text |
| metadata_public | jsonb | No | redacted |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(render_job_id, sequence_no)`; `(render_job_id, created_at)`. **RLS:** owner SELECT; service INSERT; no user update. **Delete:** job event retention policy.

#### `render_outputs` — CURRENT SQLite analogue / PROPOSED
**Purpose:** Validated private render output artifact. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | No | FK projects RESTRICT |
| render_job_id | uuid | No | FK render_jobs RESTRICT |
| media_asset_id | uuid | No | FK media_assets RESTRICT |
| plan_revision_id | uuid | No | FK plan_revisions RESTRICT |
| duration_ms | bigint | No | CHECK > 0 |
| width | integer | No | CHECK > 0 |
| height | integer | No | CHECK > 0 |
| codec | text | No | |
| container | text | No | `mp4` for required delivery |
| validation_status | text | No | CHECK `pending,valid,invalid` |
| created_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, created_at DESC)`, `(project_id, created_at DESC)`. **RLS:** owner SELECT; service INSERT; no user UPDATE. **Delete:** metadata follows project retention; object deletion asynchronous. COMPLETE requires valid output + required QA + private durable storage.

#### `qa_results` — PROPOSED
**Purpose:** Persist machine/manual output QA evidence. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| render_job_id | uuid | No | FK render_jobs RESTRICT |
| render_output_id | uuid | Yes | FK render_outputs RESTRICT |
| check_suite_version | text | No | |
| status | text | No | CHECK `passed,failed,warning,not_run` |
| results | jsonb | No | versioned bounded schema |
| evidence_hash | bytea | Yes | |
| reviewed_by | uuid | Yes | FK profiles SET NULL |
| completed_at | timestamptz | No | now() |
**Indexes:** `(render_job_id, completed_at DESC)`. **RLS:** owner may see sanitized summary; detailed evidence service/admin only. **Delete:** retain with job per policy.

### J. AI provider gateway and usage accounting

#### `ai_requests` — PROPOSED
**Purpose:** Server-side record for a bounded AI task request. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | Yes | FK projects RESTRICT |
| task_type | text | No | allowlisted script/analysis/planning/etc. |
| provider_code | text | Yes | server-selected |
| model_code | text | Yes | server-selected |
| status | text | No | CHECK `requested,running,succeeded,failed,denied,unknown` |
| request_hash | bytea | No | fingerprint; do not persist unnecessary raw prompt |
| input_schema_version | integer | No | 1 |
| output_schema_version | integer | Yes | |
| retry_count | smallint | No | 0; CHECK bounded |
| latency_ms | integer | Yes | CHECK >= 0 |
| failure_code | text | Yes | redacted |
| created_at, finished_at | timestamptz | Yes | created_at default now() |
**Indexes:** `(owner_user_id, created_at DESC)`, `(project_id, created_at DESC)`, `(status, created_at)`. **RLS:** owner SELECT sanitized; writes service-only. **Delete:** prompt/response retention OPEN; minimize content.

#### `ai_usage_records` — PROPOSED
**Purpose:** Provider-reported usage and server-calculated cost for each request/attempt. Separate from customer credit ledger. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| ai_request_id | uuid | No | FK ai_requests RESTRICT |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| project_id | uuid | Yes | FK projects SET NULL |
| provider_code | text | No | |
| model_code | text | No | |
| task_type | text | No | |
| input_tokens | bigint | Yes | CHECK >= 0 |
| output_tokens | bigint | Yes | CHECK >= 0 |
| cached_tokens | bigint | Yes | CHECK >= 0 |
| audio_characters | bigint | Yes | CHECK >= 0 |
| audio_duration_ms | bigint | Yes | CHECK >= 0 |
| provider_usage | jsonb | Yes | raw provider fields after allowlist/redaction |
| pricing_version_id | uuid | Yes | FK provider_pricing_versions SET NULL |
| calculated_cost | numeric(20,6) | Yes | CHECK >= 0 |
| currency | char(3) | Yes | ISO code |
| usage_status | text | No | CHECK `estimated,provider_reported,reconciled,corrected,unknown` |
| correction_of_id | uuid | Yes | self-FK RESTRICT |
| created_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, created_at DESC)`, `(ai_request_id)`, `(provider_code, model_code, created_at)`. **RLS:** owner sees only own summarized usage; service/admin finance roles access details. **Delete:** retain according to finance/privacy approval; corrections are new rows, not destructive overwrites.

#### `provider_pricing_versions` — PROPOSED
**Purpose:** Effective-dated internal provider cost rates. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| provider_code, model_code, task_type | text | No | |
| currency | char(3) | No | |
| unit_name | text | No | e.g. per-token/per-character/per-second |
| input_rate | numeric(20,10) | Yes | CHECK >= 0 |
| output_rate | numeric(20,10) | Yes | CHECK >= 0 |
| cached_rate | numeric(20,10) | Yes | CHECK >= 0 |
| effective_from | timestamptz | No | |
| effective_to | timestamptz | Yes | must be > effective_from |
| source_reference | text | Yes | internal evidence link, no secret |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** exclusion constraint or transaction-enforced non-overlapping effective windows per provider/model/task/unit/currency; lookup index by composite key + effective range. **RLS:** no client access; finance/admin service only. **Delete:** immutable history.

### K. Subscriptions, billing and credits

**Important:** PRD direction supports subscription + monthly generation credits + optional top-ups. Exact plans, prices, currency support, payment processor, tax/invoice rules, top-up behavior, expiry, refunds and countries remain OPEN. Tables below define structures only; they do not invent commercial values.

#### `billing_customers` — PROPOSED
**Purpose:** Map a user to a payment-provider customer. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT; UNIQUE per provider/customer mapping |
| provider_code | text | No | approved provider |
| provider_customer_ref | text | No | opaque external ID |
| status | text | No | CHECK `active,closed,unknown` |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Unique:** `(provider_code, provider_customer_ref)` and `(owner_user_id, provider_code)`. **RLS:** no direct client writes; owner may read minimal billing portal status only. **Delete:** retain external reference according to financial/legal policy.

#### `plans` — PROPOSED
**Purpose:** Versioned commercial plan catalog. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| code | text | No | UNIQUE |
| version | integer | No | CHECK > 0 |
| display_name | text | No | |
| status | text | No | CHECK `draft,active,retired` |
| entitlements | jsonb | No | schema-validated limits/features |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Unique/indexes:** UNIQUE `(code, version)`; partial unique active version per code. **RLS:** authenticated read active plans; writes admin service only. **Delete:** never hard-delete plan versions referenced by subscriptions/invoices.

#### `plan_prices` — PROPOSED / commercial approval required
**Purpose:** Effective-dated plan price. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| plan_id | uuid | No | FK plans RESTRICT |
| provider_code | text | No | |
| provider_price_ref | text | Yes | external price reference |
| amount | numeric(20,4) | No | CHECK >= 0 |
| currency | char(3) | No | |
| billing_interval | text | No | CHECK `month,year,one_time` |
| effective_from | timestamptz | No | |
| effective_to | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Indexes:** `(plan_id, effective_from DESC)`, unique provider ref where non-null. **RLS:** public/authenticated read active prices only; service writes. **Delete:** immutable once referenced. No values pre-seeded by this document.

#### `subscriptions` — PROPOSED
**Purpose:** Current and historical subscription state. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| billing_customer_id | uuid | No | FK billing_customers RESTRICT |
| provider_code | text | No | approved provider code |
| plan_id | uuid | No | FK plans RESTRICT |
| plan_price_id | uuid | Yes | FK plan_prices RESTRICT |
| provider_subscription_ref | text | Yes | |
| status | text | No | CHECK `incomplete,trialing,active,past_due,paused,cancelled,expired,unknown` |
| current_period_start | timestamptz | Yes | |
| current_period_end | timestamptz | Yes | end > start |
| cancel_at_period_end | boolean | No | false |
| cancelled_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Unique/indexes:** UNIQUE `(provider_code, provider_subscription_ref)` where provider reference is non-null; `(owner_user_id,status)`, `(current_period_end)`. **RLS:** owner read only; all writes webhook/service only. **Delete:** preserve history; do not cascade financial records.

#### `subscription_events` — PROPOSED
**Purpose:** Append-only subscription state transition history. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| subscription_id | uuid | No | FK subscriptions RESTRICT |
| source | text | No | `webhook,admin,reconciliation,system` |
| event_type | text | No | |
| previous_status | text | Yes | |
| new_status | text | Yes | |
| provider_event_id | text | Yes | |
| payload_redacted | jsonb | Yes | bounded; no payment credentials |
| created_at | timestamptz | No | now() |
**Indexes:** `(subscription_id, created_at DESC)`. **RLS:** no client access; service/admin only. **Delete:** immutable retention policy.

#### `invoices` — PROPOSED
**Purpose:** Provider invoice metadata and reconciliation. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| subscription_id | uuid | Yes | FK subscriptions RESTRICT |
| provider_code | text | No | |
| provider_invoice_ref | text | No | |
| status | text | No | CHECK `draft,open,paid,void,uncollectible,unknown` |
| amount_due | numeric(20,4) | No | 0; CHECK >= 0 |
| amount_paid | numeric(20,4) | No | 0; CHECK >= 0 |
| amount_refunded | numeric(20,4) | No | 0; CHECK >= 0 |
| currency | char(3) | No | |
| issued_at | timestamptz | Yes | |
| due_at | timestamptz | Yes | |
| paid_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Unique:** `(provider_code, provider_invoice_ref)`. **Indexes:** `(owner_user_id, created_at DESC)`. **RLS:** owner read only; service writes. **Delete:** immutable financial retention.

#### `payments` — PROPOSED
**Purpose:** Payment attempts/settlement records, not card data. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| invoice_id | uuid | Yes | FK invoices RESTRICT |
| provider_code | text | No | |
| provider_payment_ref | text | Yes | |
| idempotency_key | text | No | |
| status | text | No | CHECK `created,pending,succeeded,failed,refunded,partially_refunded,unknown` |
| amount | numeric(20,4) | No | CHECK >= 0 |
| currency | char(3) | No | |
| failure_code | text | Yes | safe provider code |
| processed_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Unique/indexes:** UNIQUE `(provider_code,idempotency_key)`; unique provider payment ref when non-null; `(owner_user_id,created_at DESC)`. **RLS:** owner read only; service writes. **Delete:** immutable; no PAN/CVV/bank credentials.

#### `webhook_events` — PROPOSED
**Purpose:** Authenticated, deduplicated provider webhook inbox. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| provider_code | text | No | |
| provider_event_ref | text | No | |
| event_type | text | No | |
| signature_verified_at | timestamptz | No | set only after provider signature verification |
| received_at | timestamptz | No | now() |
| payload_hash | bytea | No | |
| payload_redacted | jsonb | Yes | minimal/redacted; encrypted raw archive only if justified |
| processing_status | text | No | CHECK `received,processing,processed,failed,ignored` |
| processed_at | timestamptz | Yes | |
| failure_code | text | Yes | |
**Constraints/indexes:** UNIQUE `(provider_code, provider_event_ref)`; `(processing_status, received_at)`. **RLS:** no client access; service-only. **Delete:** retention/legal policy OPEN; replay protection and reconciliation required.

#### `credit_accounts` — PROPOSED
**Purpose:** User-level credit accounting aggregate/lock row; not authoritative balance by itself. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT; UNIQUE |
| currency_or_unit | text | No | credit unit code; not monetary currency |
| version | bigint | No | 0; CHECK >= 0 |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**RLS:** owner may read server-computed balance view only; no client writes. **Delete:** retained with ledger.

#### `credit_lots` — PROPOSED
**Purpose:** Separate source lots for monthly subscription grants and purchased top-ups. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| credit_account_id | uuid | No | FK credit_accounts RESTRICT |
| source_type | text | No | CHECK `subscription_monthly,purchased_topup,adjustment,promotion` |
| source_ref | text | Yes | external subscription/invoice reference |
| granted_amount | bigint | No | CHECK > 0 |
| remaining_amount_cache | bigint | No | CHECK >= 0; cache only, reconciled against ledger |
| granted_at | timestamptz | No | now() |
| expires_at | timestamptz | Yes | no expiry unless policy approved |
| status | text | No | CHECK `active,exhausted,expired,revoked` |
**Indexes:** `(credit_account_id, source_type, granted_at)`, `(expires_at) WHERE status='active'`. **RLS:** no direct client writes; owner reads sanitized lot summary. **Delete:** immutable history; no expiry value invented.

#### `credit_reservations` — PROPOSED
**Purpose:** Atomic hold of credits before billable generation/render. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| credit_account_id | uuid | No | FK credit_accounts RESTRICT |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| operation_type | text | No | allowlisted |
| operation_ref | uuid | No | render/AI job ID |
| idempotency_key | text | No | |
| reserved_amount | bigint | No | CHECK > 0 |
| status | text | No | CHECK `reserved,settled,released,expired` |
| created_at, settled_at, released_at | timestamptz | Yes | created_at default now() |
**Constraints/indexes:** UNIQUE `(owner_user_id,operation_type,idempotency_key)`; `(credit_account_id,status,created_at)`. **RLS:** owner read only; writes RPC/service only. **Delete:** immutable lifecycle record.

#### `credit_ledger_entries` — PROPOSED
**Purpose:** Append-only accounting journal. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| credit_account_id | uuid | No | FK credit_accounts RESTRICT |
| credit_lot_id | uuid | Yes | FK credit_lots RESTRICT |
| reservation_id | uuid | Yes | FK credit_reservations RESTRICT |
| entry_type | text | No | CHECK `grant,reserve,consume,release,refund,expire,adjustment,reversal` |
| amount_delta | bigint | No | nonzero signed delta |
| idempotency_key | text | No | |
| source_ref | text | Yes | |
| reverses_entry_id | uuid | Yes | self-FK RESTRICT |
| metadata | jsonb | No | redacted |
| created_at | timestamptz | No | now() |
**Constraints/indexes:** UNIQUE `(credit_account_id,idempotency_key)`; `(credit_account_id,created_at,id)`; `(credit_lot_id,created_at)`; CHECK `amount_delta <> 0`. **RLS:** no direct client writes; owner sees read-only balance/statement view; privileged service/RPC writes only. **Delete:** append-only, no UPDATE/DELETE grant to application roles. Purchased and subscription lots remain distinct. Unused credits are liabilities/entitlements, not earned profit.

### L. Notifications and activity

#### `notifications` — PROPOSED
**Purpose:** In-app notification inbox. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| notification_type | text | No | allowlisted |
| title | text | No | bounded |
| body | text | No | bounded, safe-rendered |
| resource_type | text | Yes | allowlisted |
| resource_id | uuid | Yes | validate ownership at read |
| read_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Indexes:** `(owner_user_id, created_at DESC)`, partial unread `(owner_user_id, created_at DESC) WHERE read_at IS NULL`. **RLS:** owner SELECT/UPDATE read_at only; service INSERT/DELETE. **Delete:** retention OPEN.

#### `notification_deliveries` — PROPOSED
**Purpose:** Delivery attempts for email or other approved channels. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| notification_id | uuid | No | FK notifications CASCADE |
| owner_user_id | uuid | No | FK profiles RESTRICT |
| channel | text | No | allowlist `email,in_app` |
| status | text | No | CHECK `queued,sent,failed,suppressed` |
| provider_message_ref | text | Yes | |
| attempt_count | integer | No | 0; CHECK >= 0 |
| last_error_code | text | Yes | redacted |
| delivered_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Indexes:** `(status, created_at)`, `(notification_id)`. **RLS:** service-only; user receives sanitized notification view. **Delete:** retention OPEN.

### M. Administration and auditing

#### `audit_events` — PROPOSED / replaces current `audit_logs` concept after migration review
**Purpose:** Append-only security and sensitive business action trail. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| actor_user_id | uuid | Yes | FK profiles SET NULL |
| actor_type | text | No | CHECK `user,admin,service,system,anonymous` |
| action | text | No | stable action code |
| entity_type | text | Yes | |
| entity_id | uuid | Yes | |
| owner_user_id | uuid | Yes | data subject/tenant owner |
| request_id | text | Yes | correlation only |
| outcome | text | No | CHECK `success,denied,failure` |
| metadata_redacted | jsonb | No | allowlisted fields; no secrets |
| occurred_at | timestamptz | No | now() |
**Indexes:** `(occurred_at DESC)`, `(actor_user_id, occurred_at DESC)`, `(owner_user_id, occurred_at DESC)`, `(entity_type,entity_id)`. **RLS:** no user direct access; restricted security/admin read; inserts via trusted service; immutable. **Delete:** retention and legal hold OPEN; partition/archive when measured.

#### `admin_actions` — PROPOSED
**Purpose:** Restricted administrative action record with reason and approval context. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| administrator_id | uuid | No | FK profiles RESTRICT |
| action | text | No | allowlisted |
| target_type | text | No | |
| target_id | uuid | Yes | |
| reason | text | No | mandatory bounded justification |
| approval_reference | text | Yes | dual-control evidence if required |
| result | text | No | CHECK `succeeded,denied,failed` |
| created_at | timestamptz | No | now() |
**Indexes:** `(administrator_id, created_at DESC)`, `(target_type,target_id,created_at DESC)`. **RLS:** service/admin security role only; no ordinary user access. **Delete:** immutable retention.

#### `system_settings` — PROPOSED
**Purpose:** Small set of non-secret operational settings with explicit scope. **PK:** `(setting_key, environment)`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| setting_key | text | No | composite PK |
| environment | text | No | `development,staging,production` |
| value | jsonb | No | validated schema; must not contain secrets |
| updated_by | uuid | Yes | FK profiles SET NULL |
| updated_at | timestamptz | No | now() |
**RLS:** no client access; privileged operations only. **Delete:** change history should be recorded in audit_events. Secrets belong in managed secret storage, not this table.

### N. Existing style/package administration

#### `packages` — CURRENT SQLite table / PROPOSED PostgreSQL mapping
**Purpose:** Admin-uploaded skill/setup package metadata and scan inventory. API server must never execute uploaded package code. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| uploaded_by | uuid | No | FK profiles RESTRICT |
| kind | text | No | CHECK `skill,setup` |
| name | text | No | |
| version | text | No | |
| storage_key | text | No | private opaque object key |
| sha256 | bytea | No | 32 bytes |
| byte_size | bigint | No | CHECK >= 0 |
| status | text | No | controlled lifecycle |
| inventory | jsonb | No | validated scan result |
| capabilities | jsonb | No | allowlisted declarations |
| report | jsonb | No | redacted report |
| created_at | timestamptz | No | now() |
**Indexes:** `(status, created_at DESC)`, `(kind,name,version)`; uniqueness policy on package identity/version must be approved. **RLS:** admin/service only; no end-user package upload. **Delete:** retain provenance; object removal requires style-reference check.

#### `animation_styles` — CURRENT SQLite table / PROPOSED
**Purpose:** Curated animation style catalog with publication evidence. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| name | text | No | |
| slug | text | No | UNIQUE |
| category | text | No | |
| description | text | No | `''` |
| setup_package_id, skill_package_id | uuid | Yes | FK packages RESTRICT |
| capabilities, ratios, resolutions, evidence, tags | jsonb | No | validated allowlisted arrays |
| thumbnail_asset_id | uuid | Yes | FK media_assets RESTRICT |
| example_asset_id | uuid | Yes | FK media_assets RESTRICT |
| status | text | No | CHECK `draft,analyzing,needs_review,testing,verified,published,disabled,archived` |
| version | integer | No | CHECK > 0 |
| qa_report | jsonb | Yes | |
| published_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
| updated_at | timestamptz | No | now() |
**Indexes:** `(status,category)`, `(slug)`. **RLS:** authenticated SELECT only published; admin service manages lifecycle. **Delete:** do not cascade styles referenced by plan revisions; archive instead. `verified` requires successful isolated test evidence, not manual status assignment.

#### `style_tests` — CURRENT SQLite table / PROPOSED
**Purpose:** Isolated test evidence for style verification. **PK:** `id`.
| Column | Type | Null | Default / rule |
|---|---|---:|---|
| id | uuid | No | PK |
| style_id | uuid | No | FK animation_styles RESTRICT |
| package_id | uuid | Yes | FK packages RESTRICT |
| status | text | No | CHECK `queued,running,passed,failed,cancelled` |
| sandbox_ref | text | Yes | opaque external isolated-run reference |
| results | jsonb | No | validated result |
| evidence_hash | bytea | Yes | |
| started_at | timestamptz | Yes | |
| finished_at | timestamptz | Yes | |
| created_at | timestamptz | No | now() |
**Indexes:** `(style_id, created_at DESC)`. **RLS:** no client writes; published style evidence may be summarized for users; admin/security service access. **Delete:** retain evidence while style is published or referenced.

## 6. Relationships and Cardinality

| Relationship | Cardinality | Enforcement |
|---|---|---|
| Auth user → profile | 1:1 | `profiles.id` FK to `auth.users.id`, unique PK |
| Profile → projects | 1:N | `projects.owner_user_id` |
| Project → scripts/conversations/plans/media | 1:N | FK + same-owner composite FK |
| Conversation → messages | 1:N | FK; sequence unique per conversation |
| Script → script versions | 1:N | immutable versions; unique version number |
| Production plan → revisions | 1:N | immutable revisions; unique revision number |
| Revision → approval | 1:N | approval references exact revision + hash |
| Revision → scenes/render jobs | 1:N | FK; render job also requires approval |
| Scene ↔ media asset | M:N | `scene_assets` |
| Reference profile ↔ media asset | M:N | `reference_profile_assets` |
| Render job → attempts/events/outputs/QA | 1:N | FK with deliberate retention |
| AI request → usage | 1:N | allows multiple attempts/corrections |
| Profile → subscription | 1:N over time | provider event history |
| Credit account → lots/reservations/ledger | 1:N | immutable accounting entries |
| Notification → delivery attempts | 1:N | FK |
| Actor → audit/admin events | 1:N | nullable actor on account deletion |

No project collaboration or workspace membership relationship is included in MVP. If FRM-042 is approved, design organization/workspace membership and shared ownership before implementing it; do not retrofit ad hoc `tenant_id` columns without a migration plan.

## 7. Row Level Security (RLS)

### 7.1 Mandatory baseline
RLS is **proposed and not currently implemented**. For every table in an exposed Supabase schema:
1. `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
2. Use `FORCE ROW LEVEL SECURITY` where compatible with operational roles and reviewed function ownership.
3. Revoke broad table grants; grant only required operations.
4. Use `auth.uid()` as the authenticated identity, never client-supplied owner IDs.
5. Add explicit policies for SELECT/INSERT/UPDATE/DELETE. No blanket `USING (true)` for authenticated users.
6. Use server-side authorization in addition to RLS. Service-role bypass must be limited to trusted backend services and never exposed to browsers.
7. Test as anonymous, user A, user B, admin, worker/service and unauthenticated database roles.

### 7.2 Policy matrix

| Table group | RLS | SELECT | INSERT | UPDATE | DELETE | Service-only / special rule |
|---|---|---|---|---|---|---|
| profiles | Yes | `id=auth.uid()` | trusted signup trigger/service | self-edit allowlisted columns only | deletion workflow | status/admin fields protected |
| user_preferences | Yes | owner | owner | owner | owner/service | validate JSON schema |
| projects, activity | Yes | owner | owner | owner | service workflow | same-owner FK |
| conversations, messages, tool calls, attachments | Yes | owner via parent | service/API after validation | limited pending message only | service | tool records immutable |
| scripts, versions | Yes | owner | service/owner | parent metadata only | service | versions immutable |
| plans, revisions, approvals, scenes | Yes | owner | service only | plan aggregate only | service | immutable revision; approval RPC |
| media/reference tables | Yes | owner | service finalize | service only for scan/status | service workflow | object key never client-set |
| voice/audio/transcript | Yes | owner | service/owner validated | owner profile config only | service/owner where safe | no provider credentials |
| render jobs/attempts/events/outputs/QA | Yes | owner via job/project | enqueue RPC/service | service only | service retention | worker role limited to claim/update job |
| AI request/usage | Yes | owner-safe summary | service only | service reconciliation only | restricted retention | cost details finance-only |
| plans/prices catalog | Yes | active catalog only | admin service | admin service | no hard delete | effective-dated immutable prices |
| billing customer/subscription/invoice/payment | Yes | owner-safe read | service only | service only | no client delete | provider webhook verified |
| webhook events | Yes | none | service only | service only | no client access | signature and dedupe required |
| credit account/lots/reservations/ledger | Yes | owner read-only view | RPC/service only | no client update | no client delete | append-only ledger |
| notifications | Yes | owner | service only | owner may update `read_at` | service | no arbitrary resource disclosure |
| audit/admin/system settings | Yes | restricted role only | service only | no mutation for audit | no client delete | separate admin/security grants |
| packages/styles/style tests | Yes | published catalog only | admin service | admin service | archive/service | admin-only upload/publish |

### 7.3 Ownership helper and example policy SQL
Illustrative SQL only; not a migration. Composite FKs should be added so child rows cannot point to another user's parent even if a service bug occurs.

```sql
-- Example only; requires profiles(id) to mirror auth.users(id).
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects FORCE ROW LEVEL SECURITY;

CREATE POLICY projects_select_own
ON public.projects FOR SELECT TO authenticated
USING (owner_user_id = (SELECT auth.uid()));

CREATE POLICY projects_insert_own
ON public.projects FOR INSERT TO authenticated
WITH CHECK (owner_user_id = (SELECT auth.uid()));

CREATE POLICY projects_update_own
ON public.projects FOR UPDATE TO authenticated
USING (owner_user_id = (SELECT auth.uid()))
WITH CHECK (owner_user_id = (SELECT auth.uid()));

-- Deliberately no direct DELETE policy: use a reviewed deletion RPC/service.
```

For child resources, policy must verify both the child's `owner_user_id` and parent ownership. Avoid repeated expensive policy joins by using indexed composite keys and carefully reviewed `SECURITY INVOKER` helper functions. Any `SECURITY DEFINER` function must set a fixed safe `search_path`, revoke PUBLIC execute, validate `auth.uid()`/service identity, and be tested against privilege escalation.

### 7.4 Role model
- **authenticated user:** own data only.
- **admin:** no implicit access to all customer content; use a separate, audited support workflow with purpose limitation and explicit authorization.
- **service role:** trusted server-side only; split worker and API permissions where feasible.
- **renderer worker:** receives one-job scoped input/output capability, not broad database/service credentials.
- **anonymous:** only public published catalog/landing data if required.

## 8. Indexing and Query Optimization

| Query pattern | Index |
|---|---|
| User project list sorted by update | `projects(owner_user_id, updated_at DESC) WHERE deleted_at IS NULL` |
| Conversation pagination | `conversations(owner_user_id,last_message_at DESC,id DESC)` |
| Message cursor pagination | `messages(conversation_id,sequence_no DESC)` |
| Script history | `script_versions(script_id,version_number DESC)` |
| Plan revision lookup | `plan_revisions(plan_id,revision_number DESC)` |
| Current approvals | `plan_approvals(plan_revision_id,approval_status,approved_at DESC)` |
| Media library | `media_assets(owner_user_id,created_at DESC)` and project composite |
| Worker queue | partial index on `render_jobs(status,queued_at)` for runnable statuses |
| Job detail/events | `render_events(render_job_id,sequence_no)` |
| Idempotency | unique `(owner_user_id,idempotency_key)` on render jobs |
| Provider webhook dedupe | unique `(provider_code,provider_event_ref)` |
| AI usage reconciliation | `(ai_request_id)`, `(owner_user_id,created_at DESC)` |
| Credit statement | `(credit_account_id,created_at,id)` |
| Active credit expiry | partial `(expires_at)` for active lots |
| Notification unread inbox | partial `(owner_user_id,created_at DESC) WHERE read_at IS NULL` |
| Audit investigations | `(occurred_at DESC)`, `(actor_user_id,occurred_at DESC)`, entity index |

Do not add broad GIN indexes to all JSONB columns. Add a GIN/expression index only for a measured filter path. Use keyset pagination for messages, activity, audit and ledger; avoid unbounded OFFSET on high-write tables. Validate plans with `EXPLAIN (ANALYZE, BUFFERS)` on representative staging data. Partition high-write audit/usage/event tables only after measured volume demonstrates benefit and retention operations justify it.

## 9. Transactions and Data Integrity

### 9.1 Production-plan approval and render enqueue
One transaction:
1. Lock `production_plans` row `FOR UPDATE`.
2. Verify caller owns project and plan; verify requested revision equals `current_revision_id`.
3. Verify revision is immutable, validated and hash matches stored canonical hash.
4. Verify an active approval for exactly `(plan_revision_id, plan_hash)` by the required actor.
5. Verify no incompatible active job and idempotency key has not been used for a different request hash.
6. Insert `render_jobs` with exact revision and approval references.
7. Insert outbox/dispatch record if a separate outbox is approved; commit.
8. Worker claims after commit. Any mismatch fails closed.

A plan edit creates a new revision and updates `current_revision_id` in one transaction. Prior approval remains historical but cannot authorize the new revision.

### 9.2 Credit reservation and settlement
- Lock `credit_accounts` row `FOR UPDATE`.
- Compute available entitlement from unexpired lots and posted ledger entries; do not trust a cached balance alone.
- Reserve from subscription monthly lots before purchased top-up lots, as specified by the product prompt. Exact allocation algorithm within a lot type requires finance approval.
- Insert reservation and per-lot reserve ledger entries in the same transaction with a unique idempotency key.
- On successful completion, settle reserved amount with consumption entries; on eligible failure/cancel, release or refund according to an approved policy.
- Repeated request returns the original reservation/settlement result.
- Reject insufficient credits without partial reservation unless a future partial-charge policy is approved.
- Reconcile lot cached balances against immutable ledger.

### 9.3 Payment webhook
1. Verify provider signature over raw body before processing.
2. Insert `webhook_events` with provider event ID; unique constraint deduplicates.
3. If duplicate, return accepted response without repeating effects.
4. Lock affected subscription/payment/customer rows.
5. Apply state transitions only if event is valid for current state; preserve out-of-order events for reconciliation.
6. Insert invoice/payment/subscription event and credit grant/adjustment atomically.
7. Mark event processed in same transaction; retry safely if transaction fails.
8. Reconciliation handles unknown ordering, missing events, corrections and refunds.

### 9.4 Ownership transfer and account deletion
Ownership transfer is not an MVP feature. If later approved, lock both accounts and affected project, validate consent and all linked resource policies, then update ownership atomically with audit evidence. Account deletion must be a state machine: request → re-auth/verification → export window if required → revoke sessions/credentials → stop jobs → delete/anonymize eligible data → delete private objects → preserve legally required financial/audit evidence under approved retention → delete Auth identity only after workflow. Do not use a cascading profile delete that erases accounting/audit evidence.

## 10. Database Functions and Triggers

Required functions (names are proposed, not implemented):

| Function | Inputs / outputs | Security and transaction | Error/idempotency |
|---|---|---|---|
| `create_profile_for_auth_user()` trigger | `auth.users` row → profile | tightly scoped trigger; fixed search_path | conflict-safe; no secrets copied |
| `create_plan_revision()` | plan ID, validated document, expected version → revision ID/hash | service-only; owner validated; creates immutable revision and advances current pointer atomically | optimistic concurrency; reject stale version |
| `approve_plan_revision()` | plan/revision/hash/note → approval ID | authenticated caller; verifies owner/current revision/hash; audited | idempotent for same actor/revision; fail closed on mismatch |
| `enqueue_approved_render()` | plan/revision/approval/idempotency/request hash → job ID | transaction; locks plan; validates approval; inserts job | same key + same hash returns original; same key + different hash conflicts |
| `claim_render_job()` | worker identity/lease → one job | restricted worker role; `FOR UPDATE SKIP LOCKED`; lease expiry | atomic claim; no double claim |
| `reserve_credits()` | owner, operation, amount, key → reservation | trusted service; lock credit account/lots; reserve monthly before top-up | idempotent; insufficient balance raises stable error |
| `settle_credit_reservation()` | reservation, actual amount, key → ledger entries | trusted service; locks reservation; append-only | repeated settlement returns prior result; no over-settlement |
| `release_credit_reservation()` | reservation, reason, key → release entries | trusted service; lock reservation | idempotent; policy-gated |
| `process_verified_webhook()` | event ID → result | service-only; only after signature verification; transaction | dedupe unique event ID; retry/reconcile out of order |
| `begin_account_deletion()` | user ID, confirmation context → deletion request | service-only; revoke access and enqueue cleanup | idempotent state transition |

Triggers should be limited to profile bootstrap, immutable-row protection for `plan_revisions`, `script_versions`, `credit_ledger_entries`, and `audit_events`, and `updated_at` maintenance where necessary. Do not use triggers for provider calls, rendering, large cascades, billing policy, or arbitrary business orchestration.

## 11. Data Lifecycle and Retention

No legally binding retention periods are specified in the inspected sources. The following are lifecycle rules, not numeric retention commitments.

| Data | Lifecycle | Retention decision |
|---|---|---|
| Account/profile | active → deletion_pending → anonymized/deleted | legal/privacy approval required |
| Projects | active → archived → deletion_pending → deleted | restore window and retention OPEN |
| Conversations/messages | active → archived/deleted | retention, AI training prohibition/consent, export policy OPEN |
| Scripts/versions/plans | immutable versions retained while referenced | retention/deletion policy OPEN |
| Media uploads | quarantine → scan → ready/rejected → deletion_pending → object deleted | media retention and orphan grace period OPEN |
| Generated outputs | pending QA → valid/invalid → retained/deleted | plan tier/storage policy OPEN |
| Render jobs/events | queued → terminal; operational events compacted/archived | exact event/log retention OPEN |
| AI usage | estimated → provider reported → reconciled/corrected | accounting/privacy retention approval |
| Billing/credits | immutable financial records | legal/tax/accounting approval |
| Audit/security | append-only; restricted access | legal hold and retention approval |
| Backups | encrypted, access controlled, expiry and restore tested | backup retention/region approval |

Deletion must remove private object bytes and derived thumbnails/transcodes/caches, not merely database references. Use an idempotent deletion queue/outbox and periodic orphan reconciliation. Backups may retain deleted data until expiry; disclose this in privacy policy.

## 12. Data Privacy and Sensitive Information

### 12.1 Classification
- **Restricted secrets:** passwords, session tokens, MFA secrets, API keys, payment credentials. Do not store in application tables; use Supabase Auth or managed secret vault.
- **Sensitive customer content:** scripts, chat, transcripts, voice recordings, reference videos/images, scene plans, generated outputs.
- **Personal data:** email and profile attributes in Auth/profile.
- **Financial:** payment/invoice/subscription references, usage costs, credit ledger.
- **Operational confidential:** worker errors, audit metadata, package inventory, security events.

### 12.2 Controls
- Minimize prompt/media payloads sent to external AI/voice providers; document provider, region, retention, training settings and subprocessors.
- Encrypt in transit and at rest; use field-level encryption only where threat model and key management justify it.
- Do not store signed object URLs; generate short-lived URLs after owner authorization.
- Redact provider payloads, exception traces, IP/user-agent and logs to minimum required.
- Provide user export and deletion workflows; ensure deletion covers media, transcripts, caches and outputs.
- Define data residency only after target customer/regulatory requirements are approved.
- Never use private customer content for cross-user training absent explicit policy and valid consent.

## 13. Migration Strategy

### 13.1 Principles
- Migration names: `YYYYMMDDHHMMSS_<short_description>.sql`; immutable, ordered, checked into version control.
- Use a schema migration ledger (Supabase migration history or a dedicated migration tool); never rely on runtime `CREATE TABLE IF NOT EXISTS` as production migration management.
- Prefer forward-fix migrations. Rollback is a tested compensating migration or restore; destructive rollback is not assumed safe.
- Expand → backfill → validate → switch reads/writes → contract. Maintain compatibility with deployed app versions during rollout.
- Back up database and object storage, verify restore, and capture row counts/checksums before destructive changes.
- Build indexes concurrently where supported and where transaction restrictions are understood; monitor locks and query plans.
- Use synthetic seed data only in development/test. No seeded production admin credentials.

### 13.2 SQLite-to-PostgreSQL mapping
| SQLite current table | PostgreSQL target |
|---|---|
| users | `auth.users` identity + `profiles`; never migrate password hashes blindly |
| sessions | Supabase Auth sessions; optional separate session inventory only after decision |
| audit_logs | `audit_events` + `admin_actions` |
| projects | `projects` |
| project_assets | `media_assets` |
| scripts | `scripts` + `script_versions` (version reconstruction may be incomplete) |
| dna_collections/transcripts/findings | separate DNA domain tables only if retained in approved feature scope; preserve current user-owned semantics |
| reference_profiles | `reference_profiles` + `reference_profile_assets` |
| packages | `packages` |
| animation_styles/style_tests | `animation_styles`, `style_tests` |
| video_projects | `production_plans` + `plan_revisions` + `scenes`; mapping requires data transformation and approval |
| render_jobs/events/outputs | `render_jobs`, `render_events`, `render_outputs`, `render_attempts`, `qa_results` |
| usage_records | `ai_usage_records` only for validated AI usage; does NOT become credit ledger |
| settings | reviewed non-secret `system_settings`; secrets moved to vault |

Current SQLite has **19 tables**: `users`, `sessions`, `audit_logs`, `projects`, `project_assets`, `scripts`, `dna_collections`, `dna_transcripts`, `dna_findings`, `reference_profiles`, `packages`, `animation_styles`, `style_tests`, `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `usage_records`, `settings`.

### 13.3 Migration sequencing
1. Approve identity provider, profile mapping, user deletion and account recovery.
2. Provision isolated dev/staging Supabase projects; enable Auth, private storage, backups and network restrictions.
3. Create extensions, enums/checks, profiles and owner-scoped core tables.
4. Add composite ownership FKs and RLS; test before data import.
5. Migrate projects/assets/scripts/references/styles; verify object hashes and ownership.
6. Migrate plans/jobs/outputs with explicit status mapping; historical jobs without exact approval binding must remain historical and must not be treated as newly approved.
7. Migrate audit and usage with provenance; do not infer missing financial ledger entries.
8. Deploy dual-compatible application release, verify reads/writes and idempotency.
9. Cut over only after restore drill, security review and rollback plan pass.
10. Retire SQLite only after reconciliation and sign-off; preserve encrypted archive per retention policy.

## 14. API and Application Integration

### 14.1 Current API alignment
`docs/api/API_SPEC.md` documents source-inspected current routes and proposed target contracts. Current API is Express + SQLite; no Supabase/PostgreSQL adapter, chat persistence API, payment API, subscription API, credit ledger API, or object-storage upload handshake was found.

| API area | Current storage | Proposed target |
|---|---|---|
| Auth/profile | `users`, `sessions` | Supabase Auth + `profiles` |
| Projects | `projects` | `projects` |
| Assets | `project_assets` | `media_assets` + private object store |
| Scripts | `scripts` | `scripts`, `script_versions` |
| DNA/reference | DNA tables, `reference_profiles` | retain mapped owner-scoped entities; normalize source asset links |
| Video preparation | `video_projects` | `production_plans`, `plan_revisions`, `scenes` |
| Approval | job action / weak current binding | `plan_approvals` + transactional RPC |
| Render | `render_jobs/events/outputs` | same concepts + attempts/QA/outbox |
| Usage | `usage_records` | `ai_usage_records`; separate credit ledger |
| Billing | absent | provider-backed billing tables |
| Chat | absent | conversations/messages/tool calls |

### 14.2 Never expose
`password_hash`, session/token hashes, Auth internals, MFA secrets, provider credentials, object storage internal paths, raw webhook payloads, internal worker workspace, admin error traces, provider cost policy, ledger mutation APIs, security/audit metadata, or unredacted AI prompts/tool payloads.

### 14.3 API data access rules
- Derive `owner_user_id` from authenticated server context; reject client-supplied ownership/tenant/role/cost/balance/payment status.
- Use cursor pagination for messages/events/ledger/audit; cap page size.
- Validate filters and sort columns against allowlists; parameterize all SQL.
- Use optimistic concurrency (`expected_version`) for project/plan aggregate updates.
- Require idempotency keys on render enqueue, payment creation, credit reservation and other billable operations.
- Return stable API DTOs, not raw table rows. Do not expose internal database names as a public contract.
- Keep long-running AI/render work asynchronous.

## 15. Database Security Checklist

- [ ] RLS enabled and tested on every exposed table.
- [ ] RLS policies use `auth.uid()` and indexed ownership relationships.
- [ ] No permissive authenticated-wide policies.
- [ ] No service-role key in frontend, mobile client, logs or user tables.
- [ ] Cross-user and cross-project foreign-key attacks fail.
- [ ] Admin access is purpose-limited, MFA-protected, audited and independently reviewed.
- [ ] User cannot set owner, role, status, price, provider cost, credit balance or scan status.
- [ ] Private storage bucket policies mirror DB ownership.
- [ ] Object keys are opaque and server generated; signed URLs are short-lived.
- [ ] SQL is parameterized; dynamic identifiers are allowlisted.
- [ ] AI output and uploaded files are validated before persistence/execution.
- [ ] Plan revisions and financial/audit records are immutable.
- [ ] Approval exact-revision binding is checked in the render enqueue transaction.
- [ ] Credit lots, reservations and ledger are transactionally consistent.
- [ ] Webhook signature, event dedupe, replay protection and reconciliation are tested.
- [ ] Sensitive fields and logs are redacted.
- [ ] Backups are encrypted, access-controlled and restore-tested.
- [ ] Account export/deletion and object cleanup are verified.
- [ ] No production release while Critical or unresolved exploitable High findings remain.

## 16. Database Testing Strategy

| Test ID | Scenario | Expected result |
|---|---|---|
| DB-001 | Insert profile without Auth user | FK failure |
| DB-002 | User A selects User B project | zero rows / denied |
| DB-003 | User A inserts child referencing User B project | composite FK/RLS failure |
| DB-004 | User changes `owner_user_id` on update | denied |
| DB-005 | Duplicate script version number | unique violation |
| DB-006 | Update immutable script/plan revision | denied |
| DB-007 | Approve stale plan revision | RPC rejects |
| DB-008 | Enqueue render with mismatched approval hash | transaction aborts |
| DB-009 | Two concurrent enqueue requests same key/hash | one job; same result returned |
| DB-010 | Same idempotency key with different request hash | conflict; no second job |
| DB-011 | Two concurrent credit reservations exceed balance | one or both rejected such that total reserved never exceeds available |
| DB-012 | Subscription credits and purchased credits coexist | monthly lot consumed before top-up lot |
| DB-013 | Duplicate webhook event | one financial effect only |
| DB-014 | Out-of-order subscription webhook | state remains valid; reconciliation records event |
| DB-015 | Failed render eligible for release/refund | exactly one approved settlement/release |
| DB-016 | User reads credit ledger mutation endpoint | denied; read-only statement only |
| DB-017 | Quarantined/infected media requested by renderer | denied |
| DB-018 | User accesses another user's object key | denied by API and storage policy |
| DB-019 | Account deletion with invoice/audit history | content removed/anonymized per policy; financial evidence retained |
| DB-020 | Migration from prior app version | old/new application compatibility maintained |
| DB-021 | Rollback/restore rehearsal | verified recovery point and reconciled rows/files |
| DB-022 | Query plan for hot list/queue endpoints | uses intended indexes at representative scale |
| DB-023 | RLS bypass attempt via SECURITY DEFINER/RPC | denied absent explicit trusted service authorization |
| DB-024 | Style marked VERIFIED without passing isolated test | denied by service transition rule |
| DB-025 | Render marked COMPLETE without valid output + QA | denied by completion transaction/service gate |

Run tests against isolated PostgreSQL/Supabase environments with synthetic users A/B and service identities. Include concurrency tests with genuinely parallel sessions. Do not use production data or run destructive tests against production.

## 17. Open Decisions and Conflicts

| ID | Topic | Unknown / conflict | Recommended default (not approval) | Risk | Owner | Status |
|---|---|---|---|---|---|---|
| DB-OD-01 | Original source authority | Original planning conversation/export unavailable | Supply export before final approval | Hidden decisions may be missed | Product owner | OPEN |
| DB-OD-02 | PostgreSQL/Supabase | Current architecture source still runs SQLite; Supabase not evidenced as approved provider | Approve target provider before migrations | Migration/platform lock-in | Product + architecture | OPEN |
| DB-OD-03 | Auth | Supabase Auth vs current custom auth migration and account recovery | Choose one identity authority; no dual credential stores | Account takeover/data loss | Security + product | OPEN |
| DB-OD-04 | Tenancy | Current MVP is individual user ownership; teams are future FRM-042 | No org/workspace tables in MVP | Rework if teams pulled forward | Product | DECISION: individual MVP; future open |
| DB-OD-05 | Chat | Persistence, streaming, context, retention and deletion specifics incomplete | Conversation/message schema above, pending PRD/API reconciliation | Privacy and scope | Product | OPEN |
| DB-OD-06 | Plan aggregate | One plan per project vs multiple production runs | Keep plan aggregate cardinality open; allow multiple if versioned run history needed | Data model constraints | Product | OPEN |
| DB-OD-07 | Approval | Required exact immutable revision/hash, but approver count/withdrawal semantics unclear | Single explicit owner approval as provisional; fail closed | Unauthorized render | Product + security | OPEN |
| DB-OD-08 | Scene data | Exact scene JSON contract and editor granularity not fully specified | Versioned JSON config plus relational scene ordering | Schema churn | Product + renderer | OPEN |
| DB-OD-09 | Storage provider/region | No provider, region, bucket policy or signed URL TTL approved | Private object storage with opaque keys | Data exposure/vendor lock-in | Architecture + security | OPEN |
| DB-OD-10 | Malware scanning | Scanner/vendor and accepted formats/scan SLA unspecified | Quarantine by default; fail closed | Malicious uploads | Security + ops | OPEN |
| DB-OD-11 | Voice providers | Provider, consent, supported voices and rights rules unresolved | Store provider references only; secrets in vault | Privacy/cost | Product + legal | OPEN |
| DB-OD-12 | Billing processor | No payment provider integration found | Provider-neutral adapter and webhook inbox | Financial fraud | Finance + architecture | OPEN |
| DB-OD-13 | Prices/currency/taxes | Prices, supported currencies/countries, tax/invoice rules unknown | Do not seed price values | Commercial/legal errors | Finance + legal | OPEN |
| DB-OD-14 | Credit grant/expiry | Monthly grant quantities, reset timezone, carryover and expiry unknown | Monthly and purchased lots separate; expiry NULL until approved | Customer disputes/liability | Finance + product | OPEN |
| DB-OD-15 | Refund rules | Eligible failures/cancellation/partial render semantics unknown | Reserve before work; release only by approved policy | Double charge/abuse | Finance + product | OPEN |
| DB-OD-16 | Usage reconciliation | Provider usage may be delayed/corrected; no provider contracts reviewed | Append corrections, never overwrite history | Incorrect margins | Finance + AI platform | OPEN |
| DB-OD-17 | Retention | Account, media, chat, audit, billing, backups periods unknown | No numeric values in schema; legal review | Privacy/compliance | Legal + security | OPEN |
| DB-OD-18 | Deletion | Restore window, legal hold, anonymization rules unknown | Orchestrated deletion with financial evidence preservation | Irreversible loss | Legal + product | OPEN |
| DB-OD-19 | Admin model | Current admin suspended; recovery/MFA/key custody unresolved | No broad admin RLS until independent review | Privilege escalation | Security | BLOCKED |
| DB-OD-20 | DNA domain | Current DNA tables exist, but whether every entity remains in approved final schema needs PRD confirmation | Preserve migration mapping; add explicit DNA tables after scope review | Feature regression | Product | OPEN |
| DB-OD-21 | Queue/outbox | Target queue and worker service not selected | DB-backed transactional outbox + isolated worker, provider-neutral | Lost/duplicate jobs | Architecture | OPEN |
| DB-OD-22 | Analytics | Event taxonomy, consent and retention unknown | Separate privacy-minimized analytics from audit | Overcollection | Product + privacy | OPEN |
| DB-OD-23 | Region/data residency | Target user geography and provider region decisions not finalized | Select after compliance/vendor review | Residency breach | Legal + architecture | OPEN |
| DB-OD-24 | Account/session model | Whether app-level device/session inventory is required with Supabase Auth | Do not mirror sessions absent requirement | Token/session risk | Security + product | OPEN |
| DB-OD-25 | Historical data migration | Some current JSON references lack FKs; script version reconstruction may be impossible | Preserve source IDs and report orphan/ambiguous rows; do not fabricate | Data integrity | Data engineering | OPEN |

### 17.1 Cross-document conflicts and important reconciliations
1. **SQLite implementation vs PostgreSQL prompt:** current repo is SQLite. PostgreSQL/Supabase is a target proposal, not an observed approved implementation.
2. **User tenancy vs “workspace” language:** API decision register explicitly says organizations/workspaces/memberships are not approved for MVP. This document uses individual ownership and defers FRM-042.
3. **Render approval:** current `video_projects.auto_approve` and current job approval actions do not establish immutable plan revision/hash binding. The prompt's strict rule is treated as a target invariant; legacy auto-approve must not migrate as approval.
4. **Billing:** PRD direction includes subscription + monthly credits + optional top-ups, but API/security documents state payment integration and ledger are absent and commercial terms remain open. Schema structures are proposed; no prices or expiry are invented.
5. **Storage:** current local filesystem does not establish Supabase Storage/private cloud object storage. Target design stores opaque keys only.
6. **Chat-first product vs backend:** product direction is chat-first, but no conversation/message persistence APIs or schema were found.
7. **DNA/reference:** current DNA tables are present. Reference asset IDs are currently stored as JSON and require ownership validation; target normalizes links. DNA migration mapping is retained as a decision dependency.
8. **Current schema vs proposed target:** current SQLite has 19 tables; proposed PostgreSQL model normalizes and adds target domains. This is not a one-to-one rename exercise.

## 18. Traceability Matrix

Feature IDs are taken from `FEATURES.md`; requirement-level IDs are not all present in the inspected API contract, so exact PRD requirement IDs are marked for reconciliation rather than fabricated.

| PRD / feature requirement | Feature ID / source | Database domain | Tables | Enforcement | Test |
|---|---|---|---|---|---|
| User identity/profile | FRM-002 (verify exact sub-requirements) | Identity | profiles, user_preferences | Auth FK, RLS self access | DB-001–004 |
| Project CRUD/archive | FRM-003 / FRM-050 | Projects | projects, project_activity | owner FK/RLS, lifecycle | DB-002–004 |
| Chat-first creation/history | PRD chat-first; CHAT-TGT-001–005 | Chat | conversations, messages, message_attachments, ai_tool_calls | owner RLS, typed tool allowlist | DB-002–004, DB-023 |
| Script generation/revision | FRM script feature family; API_SPEC SCR-001–007 | Scripts | scripts, script_versions, ai_requests | immutable version, request attribution | DB-005 |
| DNA analysis | DNA feature family; current tables in SQLite | AI/reference | existing DNA domain tables (migration decision) | owner checks, payload schema | cross-tenant tests |
| Reference profiles | reference feature family; API_SPEC B-02 | Reference | reference_profiles, reference_profile_assets, media_assets | relational source links, same-owner FKs | DB-003, DB-018 |
| Voiceover upload/audio prep | FRM-018 | Media/audio | media_assets, audio_jobs, transcriptions, word_timings | quarantine, owner RLS, scan gate | DB-017–018 |
| Voiceover-to-visual mapping | FRM-023 | Scene planning | scenes, scene_assets, word_timings | immutable revision + timing checks | DB-006–008 |
| Storyboard/editor | FRM editor/storyboard feature family | Planning/editor | plan_revisions, scenes, scene_assets | versioned JSON validation | DB-006–008 |
| Explicit approval | API_SPEC APR-TGT-001/003/004 | Approval | plan_approvals, plan_revisions | hash-bound transactional RPC | DB-007–008 |
| Cloud render queue | FRM-032 | Rendering | render_jobs, render_attempts, render_events | async state machine, idempotency | DB-009–010 |
| Deterministic renderer/output QA | FRM-033, FRM-034 | Rendering | render_outputs, qa_results, media_assets | isolated worker; completion gate | DB-025 |
| AI provider routing/usage | SECURITY AI-SEC; API_SPEC AI domain | AI gateway | ai_requests, ai_usage_records, provider_pricing_versions | server-side allowlist, provider reconciliation | DB-022 |
| Subscription/plan catalog | FRM-037 | Billing | plans, plan_prices, subscriptions | provider verified, immutable versions | DB-013–016 |
| Monthly credits/top-ups | PRD billing direction; CREDIT-001–003 | Credits | credit_accounts, credit_lots, credit_reservations, credit_ledger_entries | atomic locking, append-only ledger | DB-011–016 |
| Notifications | FRM-038 | Notifications | notifications, notification_deliveries | owner RLS, service delivery | ownership/duplicate delivery tests |
| Audit/security operations | FRM-040, SECURITY audit requirements | Audit/admin | audit_events, admin_actions | immutable restricted inserts/reads | audit integrity tests |
| Account export/deletion | FRM-041 | Identity/lifecycle | profiles + all owner tables + media_assets | orchestrated deletion, legal holds | DB-019 |
| Team collaboration | FRM-042 FUTURE | Tenancy | none in MVP | requires separately approved design | future test plan |

## 19. Implementation Readiness

### 19.1 Ready for detailed review (not migration approval)
- Core individual-owner identity/profile and project model.
- Script/version history model.
- Media asset metadata and private object-key pattern.
- Immutable plan revisions, explicit hash-bound approvals and render linkage.
- Asynchronous render job/attempt/event/output/QA records.
- AI request/usage separation from customer credits.
- Append-only credit ledger concept with monthly vs purchased lots.
- Audit and notification structures.

### 19.2 Requires product/legal/finance decisions
- Chat retention and context model.
- One-vs-many production plans per project.
- Approval actor/withdrawal rules.
- Provider selection and price tables.
- Currency, tax, invoices, subscription lifecycle and supported countries.
- Monthly credit amounts, expiry, carryover, top-ups and refunds.
- Retention, account deletion, legal hold, backups and data residency.
- Voice provider/consent and object storage/scanner.
- DNA entity retention and exact migration.
- Whether app-level session inventory is needed.

### 19.3 Requires security review before implementation
- Supabase Auth migration and recovery.
- Every RLS policy and exposed schema grant.
- `SECURITY DEFINER` functions, fixed `search_path`, execute grants.
- Admin and support access; current admin remains suspended.
- Credit ledger function privileges and concurrent-consumption tests.
- Webhook signature verification, replay and reconciliation.
- Worker identity, queue claim and isolated rendering access.
- Storage bucket policies, upload quarantine, signed URL lifecycle.
- Audit immutability and account deletion/legal hold.

### 19.4 Migration blockers
- No approved PostgreSQL/Supabase provider decision or live environment evidence.
- No original conversation export.
- No confirmed Auth migration, email verification and admin recovery design.
- No approved billing processor or commercial policy.
- No retention/privacy/legal decisions.
- No production object storage/queue/worker design evidence.
- Existing production startup is deliberately blocked by unresolved security findings; this schema does not change that release gate.

## Appendix A. Implementation notes and illustrative constraints

The following examples illustrate critical PostgreSQL mechanisms. They are not migration files and must be reviewed against the chosen Supabase version, grants and schema.

```sql
-- Same-owner parent key pattern.
ALTER TABLE public.projects
  ADD CONSTRAINT projects_id_owner_uq UNIQUE (id, owner_user_id);

ALTER TABLE public.conversations
  ADD CONSTRAINT conversations_project_owner_fk
  FOREIGN KEY (project_id, owner_user_id)
  REFERENCES public.projects (id, owner_user_id)
  ON DELETE RESTRICT;

-- Immutable plan revision guard (illustrative).
CREATE OR REPLACE FUNCTION public.reject_plan_revision_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'plan revisions are immutable';
END;
$$;

-- Application roles must not receive UPDATE/DELETE on immutable ledgers.
REVOKE UPDATE, DELETE ON public.credit_ledger_entries FROM authenticated;
REVOKE UPDATE, DELETE ON public.audit_events FROM authenticated;
```

Do not assume a `CHECK` constraint can compare another table's row or guarantee an approval remains current. Cross-table invariants belong in a transactionally safe function/service with row locks and narrowly granted execution.

## Appendix B. Evidence and validation boundary

- Repository source inspection confirms a SQLite schema with 19 tables and the current implementation details summarized in §13.
- The PRD, feature specification, design, architecture, system design, security specification, API specification, decision register, traceability and launch-readiness documents were present and read for this design.
- No Supabase/PostgreSQL instance or migration files were available to execute against.
- No PostgreSQL parser/server was available or invoked in this documentation task. SQL snippets are illustrative, not syntax-certified migrations.
- Mermaid ER diagram was checked against proposed table names and relationships in this document; it is a main-entity diagram, not a complete representation of every FK.
- No application tests, RLS tests, load tests, migration tests, restore tests or security tests were run. The test scenarios in §16 are requirements, not passing results.
- This document is **Draft**, not Reviewed or Approved. It is not production-ready evidence and does not authorize production deployment.

## Appendix C. Final delivery checklist

- [x] Exact destination path follows repository docs convention: `docs/database/DATABASE_SCHEMA.md`.
- [x] Current implementation separated from proposed target.
- [x] Existing SQLite table count recorded as 19.
- [x] PostgreSQL/Supabase treated as target proposal pending approval.
- [x] MVP individual-user tenancy; no unapproved workspace tables.
- [x] RLS matrix covers all proposed user-accessible domains.
- [x] Credit lots, reservations and immutable ledger defined without inventing prices/expiry.
- [x] Approval bound to immutable plan revision/hash and render enqueue transaction.
- [x] Storage object keys used instead of permanent signed URLs.
- [x] Open decisions and cross-document conflicts recorded.
- [x] Traceability matrix provided with unresolved exact requirement IDs flagged.
- [x] No app code, migrations, live database, deployment, or secrets modified.
- [ ] Original planning conversation/export reviewed.
- [ ] Product/security/finance/legal owners approve open decisions.
- [ ] PostgreSQL/Supabase implementation and RLS tested in isolated staging.


---

## Migration `023_reverse_engineering_mode.sql` — Schema Record (2026-11-30)

### Altered Objects
- `public.users`: Added `reverse_engineering_mode_enabled BOOLEAN NOT NULL DEFAULT FALSE`.
- `public.conversations.active_composer_mode`, `public.cm_orchestrator_sessions.active_mode`, `public.em_orchestrator_sessions.active_mode`: CHECK constraints updated to `('general', 'create', 'edit', 'reverse_engineering')`.
- `public.animation_styles`: Added `style_origin TEXT NOT NULL DEFAULT 'skill_package' CHECK (style_origin IN ('skill_package', 'reverse_engineering'))` and `source_re_submission_id TEXT`.
- `public.settings`: Seeded default release flags (`re_mode_internal_only = 'false'`, `re_mode_public_enabled = 'true'`, `re_mode_kill_switch = 'false'`, `re_public_catalog_enabled = 'true'`).

### New Tables (All with `ENABLE` & `FORCE ROW LEVEL SECURITY`)
1. `public.re_analysis_sets` — Multi-video analysis containers (`mode_goal`, `target_aspect_ratio`, `status`, `recurrence_report_json`, `conflicts_json`, `limitations_json`, `capability_snapshot_json`, `active_style_profile_id`).
2. `public.re_analysis_sources` — Attached reference videos per set (`asset_id`, `source_role`, FFprobe metrics, `has_vfr`, `rotation_deg`, `per_video_analysis_json`, `rights_confirmed`, `scan_status`).
3. `public.re_analysis_jobs` — Durable queued jobs (`full_analysis`, `preview_render`, `prompt_refinement`) with stage progress, lease tokens, idempotency unique index, and credit reservation FK.
4. `public.re_analysis_artifacts` — Diagnostic visual/audio artifacts (`contact_sheet`, `motion_strip`, `keyframe`, `waveform`, `shot_timeline`, `preview_*`, `qa_report`).
5. `public.re_style_profiles` — Private `My Styles` headers (`visibility`, `status`, `current_revision_id`, `approved_revision_id`, `latest_preview_id`, `published_style_id`, `linked_em_recipe_id`, `linked_ref_profile_id`).
6. `public.re_style_profile_revisions` — **Append-only immutable** Edit AST snapshots (`edit_ast_json`, `evidence_ledger_json`, `diff_from_prev_json`, `expected_base_hash`, `content_hash`). Protected by `trg_immutable_re_style_revisions`.
7. `public.re_style_previews` — Enforced 10s `9:16` demo previews (`target_duration_sec = 10`, `aspect_ratio = '9:16'`, `measured_duration_sec`, `video_storage_key`, `storyboard_storage_key`, `poster_storage_key`, `qa_passed`).
8. `public.re_style_change_proposals` — Prompt-to-diff typed `patch_ops_json` proposals (`base_revision_id`, `expected_base_hash`, `proposal_source`).
9. `public.re_personal_video_templates` — Separate reusable structure headers pinned to style revisions (`source_style_profile_id`, `source_style_revision_id`, `source_style_hash`, `default_aspect_ratio`, `target_duration_sec`).
10. `public.re_personal_video_template_revisions` — **Append-only immutable** template structure revisions. Protected by `trg_immutable_re_template_revisions`.
11. `public.re_style_submissions` — Optional curated public catalog submissions (`rights_attested`, `original_demo_verified`, `preview_id`, `status`, `animation_style_id`, `reviewer_id`).

### Security Triggers & RPCs
- `trg_fn_protect_style_status()`: Hardened case-insensitive B-01 trigger preventing direct `INSERT` or unverified `UPDATE` to `VERIFIED`/`PUBLISHED`.
- `transition_style_status(...)`: Hardened `SECURITY DEFINER` status transition helper validating verification attestations.
- `verify_re_style_submission(...)`: `SECURITY DEFINER` RPC callable by `framora_api` allowing curated catalog verification of attested 10s `9:16` demo submissions.
