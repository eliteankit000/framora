# FRAMORA Backend Architecture & Workspace API (Step 2)

This document specifies the backend models, tenant isolation, and workspace API contracts for **Step 2** of FRAMORA.

---

## 1. Overview & Data Model

Step 2 connects the Claude Code-styled video creator shell (`src/claude-shell/`) to a private, multi-tenant persistence layer powered by SQLite (with WAL mode, strictly enabled foreign keys, and safe incremental programmatic migrations).

### Entity Hierarchy

```
User (Tenant root)
 └── Projects (1:N)
      ├── Conversations (1:N threads per project)
      │    ├── Messages (1:N chat messages with structured parts)
      │    └── Project Assets (1:N attachments scoped to conversation)
      ├── Scripts (1:N script drafts and revisions)
      └── Render Jobs (1:N background video render tasks)
```

### Table Definitions & Step 2 Migrations

#### `projects`
- `id` (TEXT PRIMARY KEY) - Format: `prj_<hex>`
- `user_id` (TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE)
- `name` / `title` (TEXT NOT NULL)
- `description` (TEXT DEFAULT '')
- `format` ('short' | 'long')
- `language` ('en' | 'hi' | 'hinglish')
- `niche` (TEXT)
- `aspect_ratio` ('9:16' | '16:9' | '1:1' | '4:5')
- `status` ('active' | 'archived')
- `is_archived` (INTEGER NOT NULL DEFAULT 0)
- `deleted_at` (TEXT NULL) - Soft delete timestamp
- `created_at` / `updated_at` (TEXT ISO 8601)

#### `conversations`
- `id` (TEXT PRIMARY KEY) - Format: `cnv_<hex>`
- `project_id` (TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE)
- `user_id` (TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE)
- `title` (TEXT NOT NULL DEFAULT 'Untitled Video')
- `selected_style_id` (TEXT NULL)
- `visual_mode` ('custom' | 'user_selected' | 'hybrid') - Default: 'custom'
- `editing_mode` (INTEGER NOT NULL DEFAULT 0)
- `aspect_ratio` (TEXT NOT NULL DEFAULT '9:16')
- `direction_mode` ('ask' | 'auto' | 'plan') - Default: 'ask'
- `last_right_panel_tab` (TEXT NOT NULL DEFAULT 'diff')
- `right_panel_open` (INTEGER NOT NULL DEFAULT 0)
- `deleted_at` (TEXT NULL) - Soft delete timestamp
- `created_at` / `updated_at` (TEXT ISO 8601)

#### `conversation_messages`
- `id` (TEXT PRIMARY KEY) - Format: `msg_<hex>`
- `conversation_id` (TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE)
- `user_id` (TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE)
- `role` ('user' | 'assistant')
- `content` (TEXT NOT NULL)
- `metadata` (TEXT NOT NULL DEFAULT '{}') - JSON string containing attachments and client parameters
- `structured_parts` (TEXT NULL) - JSON string containing scene breakdowns, kinetic captions, suggested actions, and aspect ratio specs
- `feedback` ('up' | 'down' | NULL) - Creator feedback
- `status` ('sent' | 'processing' | 'error')
- `created_at` (TEXT ISO 8601)

#### `project_assets`
- `id` (TEXT PRIMARY KEY) - Format: `ast_<hex>`
- `project_id` (TEXT NULL REFERENCES projects(id) ON DELETE CASCADE)
- `conversation_id` (TEXT NULL REFERENCES conversations(id) ON DELETE SET NULL)
- `user_id` (TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE)
- `kind` ('voiceover' | 'reference_video' | 'reference_image' | 'other')
- `filename` / `original_name` (TEXT)
- `mime` / `detected_mime` (TEXT)
- `size` (INTEGER)
- `checksum` (TEXT SHA256)
- `storage_key` (TEXT relative private path under `storage/assets/`)
- `status` ('quarantine' | 'ready' | 'rejected')
- `created_at` (TEXT ISO 8601)

---

## 2. API Endpoints

All endpoints require session authentication (`requireAuth`) via HTTP-only cookie and enforce strict tenant boundary checks (`user_id = req.user.id`).

### Projects

- `GET /api/projects`
  - Query parameters:
    - `cursor`: string (ISO updated_at date for cursor pagination)
    - `limit`: number (default: 20, max: 100)
    - `filter`: 'all' | 'rendering' | 'archived'
    - `q`: string (case-insensitive keyword matching title/name/description)
  - Returns: `{ projects: ProjectItem[], nextCursor: string | null, totalCount: number }`
  - Dynamically computes `timeGroup`: `'today' | 'yesterday' | 'previous_7_days' | 'older'`

- `POST /api/projects`
  - Body: `{ title?: string, name?: string, description?: string, aspectRatio?: AspectRatio }`
  - Creates project and automatically seeds the initial conversation thread (`defaultConversationId`).

- `GET /api/projects/:projectId`
  - Scoped to `req.user.id`. Returns project details, conversations, scripts, assets, jobs.

- `PATCH /api/projects/:projectId`
  - Body: `{ title?: string, description?: string, aspectRatio?: AspectRatio, isArchived?: boolean }`

- `PATCH /api/projects/:projectId/archive`
  - Body: `{ archived?: boolean }`
  - Toggles or sets `is_archived` and `status` ('archived' vs 'active').

- `DELETE /api/projects/:projectId`
  - Query param `?permanent=true` for hard deletion; defaults to safe soft-deletion (`deleted_at = now()`).

---

### Conversations

- `GET /api/projects/:projectId/conversations`
  - Returns all non-deleted conversation threads for the project.

- `POST /api/projects/:projectId/conversations`
  - Body: `{ title?: string, aspectRatio?: AspectRatio, selectedStyleId?: string, directionMode?: 'ask' | 'auto' }`
  - Starts a new thread within the project.

- `GET /api/conversations/:id`
  - Returns conversation details, message count, and current settings.

- `PATCH /api/conversations/:id`
  - Body: `{ title?: string, aspectRatio?: AspectRatio, selectedStyleId?: string | null, visualMode?: string, editingMode?: boolean, directionMode?: 'ask' | 'auto', lastRightPanelTab?: string, rightPanelOpen?: boolean }`
  - Persists workspace settings across browser sessions.

- `DELETE /api/conversations/:id`
  - Soft-deletes conversation (`deleted_at = now()`).

---

### Messages

- `GET /api/conversations/:id/messages`
  - Query parameters: `cursor` (created_at), `limit` (default: 50).
  - Returns paginated messages ordered chronologically with parsed metadata and structured parts.

- `POST /api/conversations/:id/messages`
  - Body: `{ content: string, attachments?: string[], directionMode?: 'ask' | 'auto' }`
  - Inserts user message, dispatches to `AssistantResponder`, and inserts assistant message with structured scene breakdowns.

- `PATCH /api/messages/:id/feedback`
  - Body: `{ feedback: 'up' | 'down' | null }`
  - Records creator feedback.

- `POST /api/messages/:id/retry`
  - Re-triggers the assistant responder on the preceding prompt.

---

### Global Search

- `GET /api/search?q=...`
  - Returns: `{ projects: [...], conversations: [...], messages: [...], total: number }`
  - Strictly scoped to `req.user.id`. Cross-user data is invisible.

---

### Storage & Private Attachments

- `POST /api/storage/upload`
  - `multipart/form-data` with `file`, optional `conversationId`, `projectId`, `kind`.
  - Sniffs MIME magic bytes, generates SHA256 checksum, saves under private storage directory `storage/assets/`.

- `GET /api/storage/download/:assetId`
  - Enforces ownership: only asset creator (or admin) can stream the file. Others receive `403 Forbidden`.

---

## 3. Assistant Responder Interface

Defined in `server/lib/assistant-responder.ts`:

```typescript
export interface AssistantResponder {
  generateResponse(prompt: string, context: ResponderContext): Promise<ResponderResult>;
}
```

- **`MockResponder`**: Generates rich creator responses including shot breakdowns, duration per scene, camera motion notes, and suggested action items.
- **`StubResponder`**: Generates a standard acknowledged placeholder ("Video planning engine is standing by...").
- Can be configured dynamically via `setAssistantResponder()` or in tests via the `x-assistant-responder: stub` header.

---

## 4. Environment Flags

- `VITE_USE_MOCK_DATA=true`: Shell operates fully in offline mock mode using in-memory mock data.
---

## 5. Step 3: Animation Skill Library & Safe Static Analyzer

Step 3 introduces the admin-only Animation Skill Library, enabling administrators to upload Claude Code-compatible animation skill packages (`.zip`), safely inspect and discover animation styles without executing code, and record verified evidence.

### 5.1 Step 3 Data Model

#### `animation_skills`
- `id` (TEXT PRIMARY KEY) - Format: `skl_<hex>`
- `name` (TEXT NOT NULL)
- `description` (TEXT DEFAULT '')
- `version` (TEXT NOT NULL DEFAULT '1.0.0')
- `asset_id` (TEXT NOT NULL REFERENCES project_assets(id))
- `storage_key` (TEXT NOT NULL)
- `checksum` (TEXT NOT NULL) - SHA-256 fingerprint for duplicate detection
- `size` (INTEGER NOT NULL) - Archive size in bytes
- `status` ('uploaded' | 'extracting' | 'analyzing' | 'analyzed' | 'failed')
- `progress` (INTEGER NOT NULL DEFAULT 0)
- `status_message` (TEXT DEFAULT '')
- `inventory` (TEXT JSON DEFAULT '[]') - Categorized list of files (instruction, script, template, asset, data)
- `warnings` (TEXT JSON DEFAULT '[]') - Detected security flags, secrets, or prompt injections
- `report` (TEXT JSON DEFAULT '{}') - Complete analysis report
- `uploaded_by` (TEXT NOT NULL REFERENCES users(id))
- `deleted_at` (TEXT NULL) - Soft-deletion timestamp
- `created_at` / `updated_at` (TEXT ISO 8601)

#### `animation_styles` (Step 3 Columns & Constraints)
- `status`: Supports `DISCOVERED` (in addition to `published`, `draft`, `archived`).
- `skill_id`: References parent `animation_skills.id`.
- `package_version`: Skill package version string.
- `limits`: JSON array of operational limits (duration, fps, memory).
- `dependencies`: JSON array of dependencies.
- `published`: INTEGER (0 = unpublished, 1 = published). **In Step 3, strictly 0.**
- `confidence`: REAL (0.0 to 1.0 confidence score).
- `discarded_evidence`: JSON array of claims or pointers rejected during verification.

### 5.2 Safe Static Analysis Pipeline & Config Limits

Located in `server/lib/skill-analyzer.ts`:

- **Limits (`SKILL_LIMITS`)**:
  - `maxArchiveSize`: 60 MB
  - `maxFileCount`: 1,000 files
  - `maxSingleFileSize`: 25 MB
  - `maxTotalUnpackedSize`: 200 MB
  - `maxDirectoryDepth`: 8 levels
  - `maxCompressionRatio`: 100:1 (Zip bomb defense)

- **Security & Sandbox Protections**:
  - **In-Memory Streaming Inspection**: Packages are inspected in-memory without extracting arbitrary executable code to disk.
  - **Path Traversal Defense**: Rejects entries with `..`, drive letters, or absolute paths.
  - **Symlink Defense**: Rejects symbolic links and hard links.
  - **Archive Bomb Protection**: Rejects archives whose uncompressed total or ratio exceeds safety limits.
  - **Zero Execution Guarantee**: Files are never `require()`d, `import()`ed, `eval()`ed, or executed in shell.
  - **Secret Detection**: Scans file contents for API keys (Anthropic, OpenAI, AWS, GitHub, generic JWTs/private keys) and flags them as warnings.
  - **Prompt Injection Defense**: Scans `SKILL.md` for adversarial prompt injection patterns (instruction overrides, jailbreaks, hidden role directives) and flags them without executing.

- **Style Discovery & Evidence Verification**:
  - Discovers styles mapped to the 7 canonical creator categories (`Text and Typography`, `Cinematic`, `Cartoon and Doodle`, `3D and Product`, `Retro and Glitch`, `Minimal`, `Other`).
  - Generates 9:16 gradient SVG thumbnail posters using existing theme tokens.
  - Cross-verifies all extracted evidence pointers against actual files and valid line numbers in the inventory. Pointers that fail validation are discarded and recorded in `discarded_evidence`.
  - **Hard State Rule**: Discovered styles are created exclusively in `status = 'DISCOVERED'` with `published = 0`. No Step 3 code path sets `TESTED`, `VERIFIED`, or `PUBLISHED`.

### 5.3 Admin Endpoints

All admin endpoints require session authentication and administrator privileges (`requireAuth, requireAdmin`). All write actions log to `audit_logs`.

- `POST /api/admin/skills/upload`: Direct multipart upload for `.zip` archive. Checks for duplicates via SHA-256 (returns 409 if identical package already exists). Starts asynchronous analysis.
- `GET /api/admin/skills`: Paginated list of animation skill packs with status filter and keyword search.
- `GET /api/admin/skills/:id`: Detail view of a skill pack, including inventory, warnings, and associated discovered styles.
- `POST /api/admin/skills/:id/analyze`: Triggers safe re-analysis. Preserves existing admin title/description edits, identifies new styles as `DISCOVERED`, and flags missing styles.
- `DELETE /api/admin/skills/:id`: Soft-deletes the skill package and cascades to unpublished styles. Returns 409 if any style was published.
- `GET /api/admin/skills/:id/report`: Detailed report with warnings, discarded evidence, and inventory breakdown.
- `GET /api/admin/styles`: Lists discovered styles with cursor pagination, category filter, and search.
- `GET /api/admin/styles/:id`: Retrieves full details and verified code snippets for a discovered style.

---

## 6. Step 4: Style Review, Sample Videos, Isolated Testing & Publishing

### 6.1 State Machine & Status Transitions

State progression: `DISCOVERED` -> `TESTED` -> `VERIFIED` -> `PUBLISHED`
Non-terminal outcomes: `FAILED_TEST`, `UNPUBLISHED`

1. **`DISCOVERED`**: Initial state generated by static analysis.
2. **`TESTED`**: A genuine isolated test render run has completed and output checks were recorded.
   - Note on Dev Stub: When running in local development without container isolation, test runs are executed as a **Dev-Only Stub** (`isolation_type = 'dev_stub'`). The dev stub does NOT test the uploaded package and does NOT change a style's status (the style remains `DISCOVERED`).
3. **`VERIFIED`**: STRICT RULE: Can ONLY be achieved through an authentic isolated container test run (`isolation_type IN ('container', 'microvm')`, `status = 'passed'`, `output_asset_id IS NOT NULL`). Enforced by SQLite database triggers (`trg_verify_style_isolation_before_update`, `trg_verify_style_isolation_before_insert`) and application state machine checks. The Dev Stub can NEVER produce `VERIFIED`. No admin override or manual bypass exists. Direct SQL updates attempting to write `VERIFIED` without a qualifying container test run fail at the database level.
4. **`PUBLISHED`**: Can ONLY be transitioned from `VERIFIED` after verifying all 4 pre-publish checklist requirements:
   - Status is `VERIFIED` (with qualifying container/microvm test run).
   - Non-empty creator Title and Description.
   - At least one approved 9:16 vertical preview video with copyright confirmed.
   - All declared dependencies are `VERIFIED`.
5. **`UNPUBLISHED`**: Transitioned from `PUBLISHED`. Immediately removes the style from ordinary user-facing endpoints.
6. **Automatic Reset Rule**:
   - Any modification to package version or to analysis evidence resets `VERIFIED` and `PUBLISHED` styles back to `DISCOVERED` and unpublishes them with an audited reason.
   - Title, description, or sample video edits do NOT reset verification.

### 6.2 Sample Video Requirements & Probe
Located in `server/lib/style-samples.ts`:
- **Content-based Probe (ffprobe / media)**:
  - Allowed codecs: `h264`, `hevc`, `vp9`.
  - Max duration: 60s.
  - Max file size: 50MB.
  - Aspect ratio: strictly 9:16 vertical ($0.5625 \pm 0.05$ tolerance). Horizontal or non-vertical ratios are rejected with clear explanation.
  - Rights confirmation: Admin must confirm copyright authorization (`rights_confirmed = 1`).
- **Media Processing**:
  - Automatically generates poster frame (JPEG) via FFmpeg.
  - Generates muted looping preview MP4 (720x1280 max).
  - Automatically elects first sample as `is_primary = 1`.
  - Soft-deleting primary re-elects next active sample.
  - Samples streamed via short-lived HMAC-SHA256 signed URLs (10 minute expiry). Ordinary users can only stream samples of `PUBLISHED` styles.

### 6.3 Automated Output QA Validation Checks
Located in `server/lib/style-test-runner.ts`:
1. `Valid File Size`: Non-empty file (> 1KB).
2. `Stream Decoding`: Decodes cleanly via FFmpeg without corrupt frames.
3. `MP4 Container`: Valid MP4 container format.
4. `H.264 Video Codec`: Valid H.264 stream.
5. `9:16 Aspect Ratio`: Output video is 9:16 vertical ($0.5625 \pm 0.05$).
6. `Pacing & Framerate`: 15–60 fps, 1.0s–30.0s duration.
7. `Black Frame Check`: Detected black frame fraction $\le 50\%$ via FFmpeg `blackdetect` filter.
8. `Animation Motion Check`: Detected frozen frame fraction $\le 50\%$ via FFmpeg `freezedetect` filter.

### 6.4 Dev-Only Stub Architecture & Production Container Boundary
- **Environment Status**: Neither Docker nor a microVM/sandbox service is present on this host.
- **Dev-Only Stub**: Local runner executes frame generation and FFmpeg encoding within a temporary scratch directory (`storage/sandbox/test_<uuid>/`), executes all 8 QA checks, scrubs execution logs, and records telemetry.
- **Guarantee**: The Dev Stub labels all runs as `dev stub` (`isolation_type = 'dev_stub'`), clearly labeled in the admin UI as: *"Dev stub: does not test the uploaded package"*. It does NOT change a style's status and CANNOT produce `VERIFIED`.
- **Production Guard**: When `NODE_ENV === 'production'`, the dev stub is disabled entirely and fails closed with HTTP 503: *"Test environment unavailable: isolated container runtime required in production"*.
- **Production Container Boundary**: In production environments, test rendering offloads to ephemeral isolated containers (non-root, read-only root, no network egress, hard CPU/memory caps, zero secret mounts) to achieve authentic `VERIFIED` status.

### 6.5 API Endpoints
**Admin Endpoints** (`requireAuth, requireAdmin`):
- `GET /api/admin/styles`: Filter by category, status, search.
- `GET /api/admin/styles/:id`: Complete metadata, evidence, samples, test runs, and pre-publish checklist.
- `PATCH /api/admin/styles/:id`: Edit title, description, category (sanitized plain text).
- `POST /api/admin/styles/:id/samples`: Upload 9:16 sample video with rights confirmation.
- `PATCH /api/admin/styles/:id/samples/:sampleId`: Set as primary, reorder.
- `DELETE /api/admin/styles/:id/samples/:sampleId`: Soft delete sample.
- `POST /api/admin/styles/:id/test`: Trigger test render (Dev Stub in development; fails closed with 503 in production).
- `POST /api/admin/styles/:id/test/cancel`: Abort active test run.
- `GET /api/admin/styles/:id/tests/:testId`: Scrubbed execution logs and QA report.
- `POST /api/admin/styles/:id/publish`: Publish style (enforces checklist).
- `POST /api/admin/styles/:id/unpublish`: Unpublish style.

**Public Catalog Endpoints** (`requireAuth`):
- `GET /api/public/styles`: Returns ONLY published styles with primary sample signed URLs. Zero evidence, package details, or internal logs leaked.
- `GET /api/public/styles/:styleId/sample/:sampleId`: Streams signed sample media for published styles.

### 6.6 Known Limitations (Local Pre-Container vs VPS Environment)
On host environments without a Linux container engine (such as local Windows development where Docker is not installed), the test runner fails closed for real verification:
1. **Container Tests Skipped Locally**: If Docker is not present, container tests are cleanly marked `SKIPPED` / `blocked` with the explicit notice: *"Test environment unavailable: Docker engine not detected on host"*. They can NEVER produce `VERIFIED`.
2. **Dev Stub Isolation Boundaries**: The dev stub runs within local subprocesses using pre-rendered sample patterns and does not execute untrusted code. In local dev, network egress and cgroups limits are not enforced outside containers.
3. **VPS Container Production Guarantees**: On the target Linux VPS with Docker, all tests run inside ephemeral containers with `--network none`, `--read-only`, `--tmpfs /tmp`, non-root user (10001), `--cap-drop ALL`, `--pids-limit 64`, `--memory 512m`, and no secret mounts.

---

## 7. Step 4b: Real Container Isolation, Style Adapters & Verification Pipeline

### 7.1 Style Adapter Model
Uploaded animation skills are compiled into versioned, immutable style adapters:
- **Tier A (Declarative, Preferred)**: Schema-validated JSON definition (palettes, typography, motion presets, scene templates, camera moves, transitions, effect parameters, supported aspect ratios, required inputs). Rendered directly by the engine without executing package code.
- **Tier B (Package Code, Strict Sandbox)**: If custom scripts are required, package code runs exclusively within the hardened container sandbox.
- **Evidence Cross-Checks**: Capabilities not backed by verified package evidence are dropped.
- **Hashing**: `adapter_hash = sha256(canonicalJson(definition) + canonicalJson(entrypoint))`. Any rebuild creates a new version (`v1`, `v2`, ...).

### 7.2 Docker Sandbox Runner Architecture
- **Process Separation**: The web API server has NO access to the Docker socket (`/var/run/docker.sock`), no Docker CLI in its path, and dispatches jobs only via database/queue. The sandbox runner runs as an isolated worker process.
- **Hardened Container Flags**:
  `--network none`, `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=64m`, `--user 10001:10001`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--pids-limit 64`, `--memory 512m --memory-swap 512m`, `--cpus 1.5`, `--ulimit nofile=256:512`, `--ulimit nproc=64:64`.
- **Mounts**: Only two mounts permitted: (1) read-only input definition / package mount (`:ro`), (2) isolated output directory (`:rw`).
- **Timeout & Cleanup**: 30-second hard wall-clock timeout with force-kill (`docker kill`, `docker rm -f`). Orphan cleanup removes leftover containers and volumes labeled `framora.sandbox=true`.

### 7.3 Shared Typed Interface (`runInSandbox`)
Exposed in `server/lib/sandbox/sandbox-runner.ts` for reuse by Step 10:
```typescript
export interface SandboxJobSpec {
  runId: string;
  styleId: string;
  tier: 'A' | 'B';
  adapterHash: string;
  packageHash: string;
  adapterDefinitionPath: string;
  packageFilesPath?: string;
  inputSpecPath: string;
  entrypoint?: { scriptFile: string; runtime: 'node' | 'python'; args: string[] };
}

export function runInSandbox(spec: SandboxJobSpec, config?: Partial<SandboxConfig>): Promise<SandboxRunResult>;
```

### 7.4 User Render Resource Profile (Step 10 Reuse)
- Memory: 512MB RAM, equal swap (no swap paging).
- CPU: 1.5 cores quota.
- Scratch: 64MB memory-backed tmpfs mounted at `/tmp`.
- Output Limit: 50MB max file size; symbolic links rejected.
- Concurrency: Max 4 concurrent renders globally, max 2 per creator/admin.

### 7.5 Database Trigger Attestation & Hash Binding
- **Trigger `trg_protect_test_run_isolation`**: SQLite trigger verifies that any `style_test_runs` row with `isolation_type IN ('container', 'microvm')` contains a valid cryptographic HMAC signature generated by the sandbox runner secret. Forged records from the API process fail at the database level.
- **Trigger `trg_verify_style_isolation_before_update`**: Requires a passing test run whose `package_hash` and `adapter_hash` match the style's current hashes.
- **Automatic Reset Triggers**: Any modification to package checksum/version, adapter version, or style evidence automatically resets status to `DISCOVERED`, unpublishes the style, and writes an audited reason to `audit_log`.
- **Shared Render Guard (`assertStyleCanRender`)**: Enforces that user video renders can only proceed if the style is `PUBLISHED`, `VERIFIED`, and the requested adapter hash matches the verified hash.




---

## 8. Step 4c: PostgreSQL Migration, Role Boundaries & Cryptographic Trust

### 8.1 PostgreSQL Migration Architecture
- **Single-Engine Persistence**: SQLite was replaced completely in favor of PostgreSQL for local development, CI, and production.
- **Typed Schemas**: Tables, foreign keys, and indexes are defined via versioned SQL migrations (`server/migrations/*.sql`):
  - Primary keys: Prefixed nanoid / crypto string identifiers (`prj_...`, `ast_...`, `job_...`).
  - Timestamps: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
  - Booleans: Native `BOOLEAN NOT NULL DEFAULT FALSE` (replacing SQLite 0/1 integers).
  - JSON metadata: Native `JSONB NOT NULL DEFAULT '{}'::jsonb`.
- **Idempotent SQLite Data Copy**: `server/scripts/migrate-sqlite-to-postgres.ts` reads existing SQLite data, coerces legacy integer booleans and JSON strings to PostgreSQL types, inserts with `ON CONFLICT DO NOTHING`, and verifies table row counts.

### 8.2 Database Roles & Least-Privilege Trust Model
The shared HMAC secret was eliminated and replaced with PostgreSQL database role boundaries backed by asymmetric Ed25519 cryptography:
1. `framora_api`:
   - Connected via `DATABASE_URL_API`.
   - Has read/write access to normal domain tables (projects, conversations, messages, assets, scripts).
   - Has **NO** insert or update rights on `style_test_runs`.
   - Has **NO** update rights on `animation_styles.status`, `verified_package_hash`, or `verified_adapter_hash`.
   - Has **NO** execute privileges on the verification function `verify_style()`.
   - Status changes are performed exclusively via `transition_style_status()`.
2. `framora_worker`:
   - Connected via `DATABASE_URL_WORKER`.
   - Claims rendering jobs via `claim_render_job()` using `FOR UPDATE SKIP LOCKED`.
   - Reads project and script assets, writes progress events, outputs, and usage metrics.
3. `framora_runner`:
   - Connected via `DATABASE_URL_RUNNER`.
   - Possesses exclusive write rights to insert container test runs into `style_test_runs`.
   - Possesses exclusive execute privileges on the `SECURITY DEFINER` function `verify_style(style_id, run_id)`.

### 8.3 Ed25519 Asymmetric Attestation
- The Sandbox Runner holds an Ed25519 private key (`RUNNER_PRIVATE_KEY`).
- The API server and database hold only the public key (`RUNNER_PUBLIC_KEY`).
- When a container test passes, the runner signs the attestation payload:
  `runId:styleId:isolationType:packageHash:adapterHash:outputAssetId`.
- Even if the API server process were compromised, it cannot forge an authentic attestation because it lacks the private key.
- **API Boot Security Check**: `server/lib/startup-check.ts` runs on API server startup. The API server refuses to boot if:
  1. `RUNNER_PRIVATE_KEY` or legacy `RUNNER_SECRET` is present in the API environment.
  2. The connected database role possesses execute privileges on `verify_style()`.
  3. The connected database role possesses insert privileges on `style_test_runs`.

### 8.4 PL/pgSQL Triggers, Invariants & Realistic Boundary Controls
- **Attestation Signature Invariants (`trg_protect_test_run_isolation`)**:
  - The database trigger `trg_protect_test_run_isolation` enforces syntactic invariants on `attestation_signature`: presence, non-nullity, exact length of 128 hexadecimal characters (representing a 64-byte Ed25519 signature), and rejection of invalid test prefixes (`bad_%`).
  - **Honesty Disclosure**: The PostgreSQL trigger does **not** execute cryptographic Ed25519 signature verification inside PL/pgSQL (cryptographic signature verification is performed in Node.js application services via `verifySandboxAttestationSignature()` using `RUNNER_PUBLIC_KEY`).
  - **Role Separation as Primary Control**: The database role boundary (`framora_runner` vs `framora_api`) is the primary access control preventing forged container test runs or unauthorized transitions. `framora_api` has `INSERT` and `UPDATE` strictly revoked on `style_test_runs`, and has `EXECUTE` revoked on `verify_style()`. Even if an attacker or buggy API code attempts to inject an attestation signature with valid syntax, PostgreSQL rejects the statement at the SQL authorization layer (`42501 permission denied for table style_test_runs`).
- **Completed Test Run Immutability (`trg_immutable_style_test_runs_update` & `trg_prevent_delete_style_test_runs`)**:
  - `framora_runner` is permitted to insert a test run (initially `running` or directly completed) and update it once to final completion.
  - Once a test run has reached a completed state (`status IN ('passed', 'failed', 'blocked', 'cancelled')` or `completed_at IS NOT NULL`), all subsequent `UPDATE` statements are blocked by `trg_immutable_style_test_runs_update`.
  - Critical identity and isolation fields (`isolation_type`, `style_id`, `package_hash`, `adapter_hash`, `output_asset_id`) cannot be altered on existing test run records once set.
  - Deletion of test run records is prohibited by `trg_prevent_delete_style_test_runs`.
- **Status & Publication Protection (`trg_protect_style_status`)**:
  - Direct status writes to `VERIFIED` require an existing passing test run in `style_test_runs` with `isolation_type IN ('container', 'microvm')`, non-null evidence asset ID, and matching current package and adapter hashes.
  - Direct status writes to `PUBLISHED` require `status = 'VERIFIED'` and verified attestation hashes.
- **Hash-Binding Invalidation (`trg_reset_style_verification_on_update` & `trg_reset_style_verification_on_skill_update`)**:
  - Any modification of style evidence, adapter ID, or package reference automatically un-verifies the style back to `DISCOVERED`, unpublishes it, and writes an audit log entry.
  - Updating a skill package's checksum or version automatically triggers reset on all bound styles.

### 8.5 Postgres Table-Based Queue (`claim_render_job`)
- Jobs are enqueued into `render_jobs` with deduplication via `idempotency_key`.
- Workers claim jobs atomically using `claim_render_job(worker_id, visibility_timeout_sec)`:
  - Scans with `FOR UPDATE SKIP LOCKED`.
  - Enforces visibility timeout (default 300 seconds).
  - Automatically retries crashed/interrupted worker jobs.
  - Automatically moves jobs exceeding `max_retries` to dead-letter state (`status = 'failed'`, `dead_lettered_at = NOW()`).

## 9. Step 4d: Managed Supabase Postgres Architecture & Hardening

Supabase is utilized strictly as a managed PostgreSQL hosting provider. All Supabase platform services outside of managed Postgres (Supabase Auth, PostgREST Data API, Storage, Edge Functions, and Realtime) are completely bypassed and strictly locked down.

### 9.1 Data API (PostgREST) Lockdown
- **Forced Row-Level Security (RLS)**:
  - Enabled and forced across all 26 public tables (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY; ALTER TABLE ... FORCE ROW LEVEL SECURITY;`).
  - **Zero Public Policies**: Zero policies are granted to `anon`, `authenticated`, or `PUBLIC` (deny-by-default).
  - **Explicit Internal Role Policies**: Application roles (`framora_api`, `framora_worker`, `framora_runner`, `framora_migration_owner`) do **NOT** possess `BYPASSRLS` (`rolbypassrls = false`); they access tables strictly through explicit role-scoped policies (`p_<table>_<role>`).
- **SQL-Level Revocation**:
  - `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated, service_role, PUBLIC;`
  - `REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, service_role, PUBLIC;`
  - `REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, service_role, PUBLIC;`
  - `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES, FUNCTIONS, SEQUENCES FROM anon, authenticated, service_role;`
- **Result**:
  - Probes to the PostgREST endpoint using the Supabase `anon` or `service_role` keys (e.g., `GET /rest/v1/users`, `POST /rest/v1/rpc/verify_style`) return `401 Unauthorized` / `42501 permission denied`.

### 9.2 Supavisor Pooler Architecture & Ports
Due to IPv6-only DNS resolution on Supabase direct host connections in AWS `ap-south-1`, all application connections route through the Supavisor connection pooler (`aws-0-ap-south-1.pooler.supabase.com`):
- **Port 6543 (Transaction Mode)**:
  - Role: `framora_api.<ref>` and `framora_runner.<ref>`.
  - Ideal for stateless, high-concurrency HTTP queries and discrete verification transactions.
- **Port 5432 (Session Mode)**:
  - Role: `framora_worker.<ref>` and `framora_migration_owner.<ref>`.
  - Required for `claim_render_job()` which utilizes `FOR UPDATE SKIP LOCKED` and transactional session locks.
  - Required for DDL migrations executed by `framora_migration_owner`.

### 9.3 Environment Isolation & Test Target Safety Guard
- **Strict Environment Separation**:
  - Production: `vistoon` (`vfrrratpnpohkdmegyue`) in AWS `ap-south-1`.
  - Test/Staging: `framora-test` (`fhspfmavefmcxvcisjow`) in AWS `ap-south-1`.
- **Target Safety Guard (`assertTestDatabaseTarget()`)**:
  - Located in `server/lib/test-target-guard.ts`.
  - Executed at the top of every test suite before running migrations, cleanups, or inserts.
  - Checks connection URLs against an explicit allowlist (`framora_test`, `localhost`, `127.0.0.1`, `fhspfmavefmcxvcisjow`).
  - Throws an immediate critical safety exception if `vfrrratpnpohkdmegyue` or any un-allowlisted target is detected.
- **API Boot Least-Privilege Guard (`runApiStartupPrivilegeCheck()`)**:
  - Located in `server/lib/startup-check.ts`.
  - Fails closed if `DATABASE_URL_WORKER`, `DATABASE_URL_RUNNER`, or runner private keys are detected in the API environment.
  - Queries `has_function_privilege` and `has_table_privilege` to ensure the connected API role cannot call `verify_style()` or insert into `style_test_runs`.

## 10. Step 5: Storage Architecture & Attachment Upload Pipeline

Step 5 introduces the resilient, chunked attachment upload pipeline, private storage security layer, and dynamic published style catalog for the Composer.

### 10.1 Multi-Stage Chunked Upload Flow

All file uploads bypass the public Data API and follow an authenticated, ticketed 3-phase flow:

```
Client                             Server (FRAMORA API)
  │                                        │
  ├──── POST /api/storage/upload-intent ──>│ (Validates quota, limits, creates ticket)
  │<─── { ticketId, uploadUrl, ... } ──────┤
  │                                        │
  ├──── PUT /api/storage/upload-chunk ────>│ (Streams binary chunk to scratch file: flags 'a')
  │<─── { receivedBytes, complete } ───────┤
  │                                        │
  ├──── POST /api/storage/confirm-upload ─>│ (Sniffs magic bytes, probes duration, extracts script)
  │<─── { asset: { id, downloadUrl... } } ─┤
```

1. **Upload Intent (`POST /api/storage/upload-intent`)**:
   - Accepts: `filename`, `size`, `mimeType`, `kind`, `conversationId`, `projectId`.
   - Checks cumulative user storage quota (500MB total across all stored assets).
   - Enforces per-kind file size limits:
     - `script`: 1MB (.txt, .md only)
     - `voiceover`: 50MB (audio formats: MP3, WAV, AAC, M4A, FLAC, OGG)
     - `broll` / `reference_video`: 150MB (video formats: MP4, MOV, WebM)
     - `reference_image`: 25MB (image formats: PNG, JPG, WebP)
   - Issues a signed, time-limited ticket (`ticketId`) valid for 30 minutes.

2. **Chunk Streaming (`PUT /api/storage/upload-chunk/:ticketId`)**:
   - Streams raw binary data directly to disk scratch storage using append mode (`flags: 'a'`).
   - Supports 5MB chunking and client-side progress tracking.
   - Verifies ticket ownership and active expiration before accepting chunks.

3. **Upload Confirmation (`POST /api/storage/confirm-upload/:ticketId`)**:
   - Reads the magic header (first 64 bytes) to sniff true MIME types:
     - PNG: `\x89PNG\r\n\x1a\n`
     - JPEG: `\xff\xd8\xff`
     - WebP: `RIFF....WEBP`
     - MP4/MOV: `....ftyp`
     - Audio: `ID3`, `\xff\xfb`, `RIFF....WAVE`, `fLaC`, `OggS`
   - Rejects spoofed extensions and mismatched binaries immediately with HTTP 400.
   - **Out-of-Process Media Probing Guarantee**: The API server process NEVER executes `ffprobe` or `ffmpeg`. In `confirm-upload`, media assets are moved to permanent storage, given initial status `'processing'`, and durably enqueued into `media_probe_jobs`.
   - The chip in the Composer UI displays "Checking..." while background probing is underway, disabling prompt dispatch until all attachments are ready.
   - For script assets: safely reads text up to 50,000 characters and returns it in `scriptText` for prompt insertion (`status = 'ready'`).
   - Moves the validated file to permanent storage (`storage/assets/`), calculates SHA-256 checksum, releases reservation from `upload_reservations`, and inserts record into `project_assets`.

### 10.2 Media Probing Worker & Residual Risk

- **Worker Execution (`server/lib/media-probe-worker.ts`)**:
  - The render/sandbox worker claims queued probe jobs atomically via `claim_media_probe_job()`.
  - **With Docker Available**: Runs `ffprobe` in a hardened sandbox container (`framora-sandbox:0.1.0`) with `--network none`, `--read-only`, 256MB memory cap, 32 PIDs limit, and 10-second timeout.
  - **Residual Risk (Without Docker)**: On hosts where Docker is unavailable (such as local Windows dev without Docker daemon), probing executes via host `ffprobe` using strict subprocess restrictions (10s timeout, maxBuffer 5MB, stripped environment eliminating credentials and application tokens via `buildChildProcessEnv`). *Residual risk*: Media demuxer parser bugs in FFmpeg could lead to process crashes or unbounded CPU consumption; these are partially mitigated by the 10s process timeout and stripped environment, but full container isolation (cgroups and namespace sandboxing) is not enforced until a container engine exists.

### 10.3 Orphan Cleanup & Quota Protection

- `POST /api/storage/cleanup-orphans`:
  - Restricted strictly to `admin` role (`403 Forbidden` for standard users).
  - Also runs as a scheduled background job in the worker.
  - Scans for `project_assets` created more than 24 hours ago that have no associated message (`conversation_id IS NULL` and not referenced in `conversation_messages.metadata`).
  - Safely deletes the unreferenced storage files and associated database rows.
- **Atomic Upload Quota Reservation**:
  - Tracked via `upload_reservations` table and verified on `upload-intent`.
  - Committed asset storage plus active unexpired tickets are summed atomically. Concurrent intents that together exceed the 500MB total quota are safely rejected with HTTP 400.

### 10.4 Dynamic Style Catalog Security

- `GET /api/public/styles`:
  - Returns strictly `PUBLISHED` styles (`status = 'PUBLISHED' AND deleted_at IS NULL`).
  - Attached sample preview videos and posters use time-limited HMAC-SHA256 signed URLs (`/api/public/styles/:styleId/sample/:sampleId?type=preview&exp=...&sig=...`).
  - Unpublished, discovered, or failed style packages cannot be queried through this endpoint.
  - Composer falls back to built-in presets when no published styles exist, or gracefully marks unpublished styles as unavailable.

---

## 11. Step 6: Private Object Storage Architecture & StorageProvider Interface

Step 6 replaces direct local disk writes with a pluggable, private cloud object storage abstraction (`StorageProvider`).

### 11.1 StorageProvider Interface & Implementations

Located at `server/lib/storage/`:
- **`StorageProvider` Interface**:
  - `headObject(key)`: Returns size, content-type, ETag, lastModified, custom metadata.
  - `getObjectRange(key, start, end)`: Fetches exact byte slices for zero-download magic-byte sniffing.
  - `getObject(key)`: Fetches full object buffer.
  - `putObject(key, data, contentType, metadata)`: Uploads object buffer.
  - `deleteObject(key)` / `deleteObjects(keys)`: Deletes objects.
  - `listObjects(prefix)`: Lists objects under prefix.
  - `createMultipartUpload(key, contentType)`: Initiates S3 multipart upload.
  - `getPresignedUploadPartUrl(key, uploadId, partNumber, expiresInSec)`: Issues signed upload part URL.
  - `completeMultipartUpload(key, uploadId, parts)`: Completes multipart upload.
  - `abortMultipartUpload(key, uploadId)`: Aborts upload.
  - `getPresignedGetUrl(key, options)`: Issues short-lived presigned GET URL for downloads.
  - `abortIncompleteMultipartUploads(olderThanHours)`: Lifecycle multipart abort.
  - `downloadToFile(key, localFilePath)` / `uploadFromFile(key, localFilePath)`: Scratch copy staging.

- **Implementations**:
  1. **`S3StorageProvider`**: Connects via `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` to AWS S3, Cloudflare R2 (`https://<account_id>.r2.cloudflarestorage.com`), or standard S3 endpoints.
  2. **`MinIOStorageProvider`**: Extends S3 provider for local docker-compose dev and CI environments (`forcePathStyle: true`, automated bucket initialization).
  3. **`LocalStorageProvider`**: Unit-test only implementation simulating multipart and presigned operations. **Strictly blocked when `NODE_ENV=production`**; attempting to instantiate `LocalStorageProvider` in production immediately aborts application boot.

### 11.2 Private Buckets & Three-Set Credential Separation

- **Private Buckets**: All buckets (`framora-assets`, `framora-test-assets`) have public access fully blocked; public ACLs and anonymous reads return 403 Forbidden. CORS is strictly restricted to the application origin (`https://framora.app` or `http://localhost:3000`).
- **Least-Privilege Role Credentials**:
  - **API Role (`STORAGE_ACCESS_KEY_ID_API`, `STORAGE_SECRET_ACCESS_KEY_API`)**:
    - Permitted: Create multipart uploads, generate presigned part URLs, issue presigned GET URLs, execute `HEAD`, execute ranged `GET` for magic header sniffing, abort own temporary uploads.
    - Strictly prohibited: Cannot write render worker outputs or delete permanent rendering workspaces.
  - **Worker Role (`STORAGE_ACCESS_KEY_ID_WORKER`, `STORAGE_SECRET_ACCESS_KEY_WORKER`)**:
    - Permitted: Read raw assets for rendering/probing, write rendered video outputs, delete render cache workspaces.
  - **Runner Role (ZERO Storage Credentials)**:
    - The isolated sandbox runner has **NO** storage credentials, keys, or S3 endpoint configurations. Input media is safely staged into runner scratch space by the worker.
  - **Extended Startup Check (`server/lib/startup-check.ts`)**:
    - `runApiStartupPrivilegeCheck()` fails closed if `STORAGE_ACCESS_KEY_ID_WORKER`, `STORAGE_SECRET_ACCESS_KEY_WORKER`, or runner keys are present in the API environment.
    - `runRunnerStartupPrivilegeCheck()` fails closed if any storage keys are detected in the runner process.

### 11.3 Upload & Probe Flow

1. **Upload Intent (`POST /api/storage/upload-intent`)**:
   - Atomically verifies quota in `upload_reservations` + `project_assets`.
   - Initiates multipart upload on `StorageProvider` (`createMultipartUpload`).
   - Issues presigned part URLs and returns upload ticket with both direct S3 part URLs and chunk proxy endpoints.
2. **Chunk/Part Upload**:
   - Clients upload parts directly to presigned S3/MinIO URLs, receiving ETags, or stream to `/api/storage/upload-chunk/:ticketId`.
3. **Upload Confirmation (`POST /api/storage/confirm-upload/:ticketId`)**:
   - Calls `completeMultipartUpload` on the storage provider.
   - Executes `headObject` to confirm object existence and size.
   - Executes ranged `GET` (`getObjectRange(key, 0, 63)`) for magic-byte sniffing without downloading the file.
   - Validates format and detects spoofed extensions (corrupt/mismatched files are purged from storage with `deleteObject` and rejected with 400).
   - If media needing probe, enqueues job in `media_probe_jobs` with status `'processing'`.
   - Releases reservation from `upload_reservations`.
4. **Worker Probing (`server/lib/media-probe-worker.ts`)**:
   - Worker claims probe job via `claim_media_probe_job()`.
   - Downloads object to local scratch copy via `workerStorage.downloadToFile()`.
   - Computes and verifies SHA-256 checksum from the scratch copy.
   - Executes probe in sandbox container (or host with 10s timeout and stripped environment).
   - Deletes scratch copy in `finally` block and updates asset with duration, width, height, checksum, status `'ready'`.

### 11.4 Downloads & Presigned GET URLs

- `GET /api/storage/download/:assetId`:
  - Verifies tenant ownership (`user_id = req.user.id` or `admin`).
  - Verifies HMAC-SHA256 URL signature if present.
  - Generates a short-lived presigned GET URL (`expiresInSec: 900` = 15 minutes) with attachment content disposition.
  - Issues HTTP 302 redirect to the presigned S3/MinIO URL.
  - **Zero Credential / Key Exposure**: Bucket names, private S3 keys, and storage paths are never leaked to the client.

### 11.5 Lifecycle & Orphan Cleanup

- Incomplete multipart uploads older than 24 hours are automatically aborted via `storageProvider.abortIncompleteMultipartUploads(24)`.
- Scheduled orphan cleanup (`cleanOrphanAssets(24)`) removes unreferenced storage objects via `storageProvider.deleteObject()` as well as database rows from `project_assets`.

### 11.6 Migration Script (`migrate-storage-to-bucket.ts`)

Located at `server/scripts/migrate-storage-to-bucket.ts`:
- Inspects all records in `project_assets`.
- Copies local files to the bucket under `assets/<assetId>-<filename>`.
- Verifies SHA-256 checksums before and after upload.
- Updates database `storage_key` to bucket key.
- **Preserves all original local files on disk** without deletion until explicit manual confirmation.

### 11.7 Test Safety Guard (`assertSafeTestBucket`)

Located at `server/lib/storage/guard.ts`:
- Refuses destructive operations or test runs against any bucket containing `'prod'`, `'production'`, or not present on the explicit test allowlist (`['framora-test-assets', 'framora-dev-assets', 'test-bucket', 'local-test-bucket', 'framora-ci-test']`).

## 12. Step 6: Script Analysis & Scene Planning with AI (planner verified with the deterministic provider only)

> [!NOTE]
> Status: Planner verified with the deterministic provider only. Real hosted AI provider proof remains pending until live API credentials are provided to the worker environment.

Step 6 coordinates AI-driven spoken script analysis and constrained scene planning. It takes creator prompts, scripts, and uploaded assets and produces validated, versioned, shot-by-shot motion storyboards strictly bounded to the capabilities of the selected animation style.

### 12.1 Security & Credential Isolation
- **Worker Host Only**: AI provider keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) live exclusively in the background worker process. The API server process must have zero AI keys.
- **Startup Privilege Check (`server/lib/startup-check.ts`)**: `runApiStartupPrivilegeCheck` inspects the API process environment and immediately terminates boot if either `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is present.
- **Untrusted Input Hardening**: User prompts, scripts, and instructions are treated strictly as un-executable data. The planner prompt explicitly instructs models to disregard prompt injection attempts, tool invocations, or role overrides. `checkPromptInjection` flags adversarial payloads in `analysis.injectionFlagged`.

### 12.2 Multilingual Script Analysis & Pacing (`server/lib/scene-planner/script-analyzer.ts`)
- **Supported Languages**:
  - English (`en`): 140 WPM spoken pacing (~2.33 words/sec).
  - Hindi (`hi` in Devanagari script `[\u0900-\u097F]`): 120 WPM spoken pacing (~2.00 words/sec).
  - Hinglish (`hinglish` in Roman script with Hindi keywords): 130 WPM spoken pacing (~2.16 words/sec).
- **Timing Precedence**:
  1. If an attached voiceover asset has a probed duration (`duration > 0, status: 'ready'`), its probed duration strictly dictates the total target duration, labeled as `"from voice-over (estimated per scene until audio analysis)"` (`timingSource: 'voiceover'`).
  2. If voice-over is unprobed, missing, or in quarantine, duration is estimated by word count divided by WPM (`timingSource: 'estimated'`).
- **Scene Segmentation**: Natural sentence boundaries (`.`, `!`, `?`, `।`, `॥`) divide narration into balanced scene beats.

### 12.3 Style Capabilities & Real Constraints (`server/lib/style-capabilities.ts`)
- **Real Capabilities Only**: All 13 built-in presets and database-published styles define explicit allowed transitions, camera moves, typography treatments, motion animations, and scene layouts based on what `server/lib/engine.ts` and `render_shots.py` actually support.
- **Substitution & Honest Reporting**: If an AI plan or user prompt requests an unsupported feature (e.g., `"3D hyper-explosion"`, `"dolly-zoom-matrix"`, `"cube-flip"`), `constrainSceneToCapabilities` automatically substitutes the closest supported feature (e.g., `kinetic-bounce`, `subtle-push`, `zoom-punch`) and records the adaptation in `unsupported_requests` with `sceneNumber`, `field`, `requested`, `alternative`, and `reason`.
- **Auto Style Selection**: When `animationStyle: 'auto'`, `electAutoStyle` analyzes the script tone and narrative keywords to select strictly from published styles or built-in presets, recording `autoStyleReason`.

### 12.4 Visual Modes
- **`custom`**: Generates original motion graphics and cinematic compositions matching the script tone within the style's limits.
- **`user_selected`**: Strictly maps user's attached assets to scenes. Does not invent fictitious visuals; flags missing assets in `missing_assets` and missing information in `missing_information`.
- **`hybrid`**: Uses user assets for primary hero beats and designs custom motion graphics for remaining scenes.

### 12.5 Database Schema & Versioning (`server/migrations/007_scene_planning.sql`)
- **`scene_plans` Table**:
  - Versioned per conversation (`conversation_id`, `version`), starting at 1.
  - Status lifecycle: `draft` -> `approved` -> `superseded`.
  - Holds `inputs_hash` (SHA-256 of conversation ID, script text, sorted attachments, visual mode, ratio, style ID) for idempotency. Identical resends return the existing draft without incrementing the version.
  - RLS enabled with access restricted to `framora_worker` and `framora_api`; denied to `anon`, `authenticated`, and `framora_runner`.
- **`scenes` Table**:
  - One row per planned scene (`scene_number`, `title`, `narration`, `start_seconds`, `end_seconds`, `duration_seconds`, `visual_description`, `characters_or_objects`, `background`, `animation`, `camera_direction`, `typography`, `transition`, `sound_design_suggestion`, `required_asset_references`, `visual_source`).
- **`scene_planning_jobs` Table**:
  - Asynchronous worker queue for background planning jobs.

### 12.6 API Endpoints & UI Integration (`server/routes/plans.ts`)
- `GET /api/conversations/:conversationId/plans/latest`: Returns latest plan with scenes (owner only).
- `GET /api/conversations/:conversationId/plans`: Returns version history list for the conversation (owner only).
- `GET /api/conversations/:conversationId/plans/:planId`: Returns a specific plan version with its scenes (owner only).
- **Assistant Message Response**:
  - `todoCard`: Storyboard card rendering scene breakdowns (`TodoCardData`).
  - `thinking`: Progress analysis block (`ThinkingBlock`).
  - `toolCalls`: Tool step rows for script analysis, style verification, and plan drafting (`ToolCallBlock`).
  - `content`: Creator-friendly markdown breakdown with shot overview, missing information, and style constraints.
- **Zero Video Rendering Guarantee**: Planning produces draft scene plans only. Zero video render jobs (`render_jobs`) are queued during Step 6.


