# FRAMORA — Authoritative Product Features Specification

**Version:** 1.0  
**Date:** 2026-11-24  
**Product:** FRAMORA — *Where Ideas Become Motion.*  
**Evidence baseline:** Supplied `PROJECT CODE.zip` (`vistoon/` application tree), its project documentation, and requirements discussed in the FRAMORA project conversation.  
**Document status:** Consolidated product specification; not an implementation, test report, or security approval.

> **Evidence rule:** This document separates source-code observations, statuses recorded by project documentation, newly requested requirements, future plans, and unresolved decisions. A page, button, route, table, README statement, or historical test result does not alone prove end-to-end acceptance. No application code, database schema, API, dependency, or unrelated project file was changed for this documentation task.

---

# 1. Product Overview

FRAMORA is an AI-assisted video production and editing SaaS. It is intended to help creators, educators, businesses, brands, marketers, and agencies turn ideas, scripts, voiceovers, references, and media assets into edited videos using a shared project model, AI-assisted planning, a professional editing environment, and code-driven cloud rendering.

The supplied application is a Vite + React + TypeScript frontend with an Express + TypeScript API, SQLite persistence, filesystem-backed media, a SQLite-backed worker queue, an LLM adapter, media-analysis utilities, admin package/style management, and a bundled deterministic renderer adapter.

**FRAMORA is the official product name. VISTOON is the former name** and remains in internal identifiers, filenames, environment variables, database paths, engine IDs, and historical records for compatibility. Do not silently rename these internals.

## 1.1 Product principles

1. AI interprets, plans, analyzes, recommends, and assists with edits.
2. Deterministic code-driven tools create the actual video.
3. Cloud rendering only in MVP. Local rendering, desktop agent, and hybrid local/cloud rendering are excluded from MVP.
4. Reuse and inspect the supplied/pre-built renderer. Do not rebuild it from scratch.
5. No AI video-generation models or text-to-video APIs.
6. Imported skills and renderer packages are untrusted; never execute them on the API server.
7. Animation capabilities are not `VERIFIED` until an isolated test produces a valid artifact and independent QA passes.
8. A render is not `COMPLETED` until output QA and private storage succeed.
9. Projects, assets, transcripts, references, storyboards, and outputs must be tenant-isolated.
10. Preserve source media; editing must be non-destructive.
11. AI editing instructions must be structured, validated, permission-checked, and reversible.
12. Unknown requirements, unavailable integrations, and unsupported renderer capabilities must be visible.
13. Production release is blocked until documented security and operational gates pass.
14. Interface is light-theme-only. Approved FRAMORA accent is violet `#6244C5`.

## 1.2 Product outcomes

A user should be able to create a project, generate or save a script, analyze references, upload a voiceover, obtain transcription/alignment when available, generate a scene plan/storyboard, select an eligible style, edit the result, submit a cloud render, inspect actual progress and QA, and retrieve a valid MP4.

An administrator should be able to inspect uploaded skill/setup packages, review detected capabilities, create/edit animation-style drafts, run isolated tests, manage publication and availability, configure platform limits, and inspect operational/audit information.

## 1.3 Current archive evidence

The archive contains the app under `vistoon/`. Inspected areas include:

- `src/App.tsx`, `src/components/*`, `src/lib/*`, `src/pages/*`.
- `server/index.ts`, `server/db.ts`, `server/lib/*`, `server/routes/*`, `server/engine/py/*`.
- `tests/run.ts`, `tests/security-batch-a.ts`, `tests/mfa-crypto.test.ts`, `tests/isolated_regression.py`, `tests/contain_admin_test.py`.
- `README.md`, `AGENTS.md`, `DESIGN.md`, `docs/DEVELOPMENT_PROGRESS.md`, `docs/SECURITY.md`, audit/remediation documents, brand documents and the included 30-day plan.

No Git history was present in the supplied archive. The README describes the bundled reference renderer `vistoon-demo-kit@0.1.0`; it also says the separately specified pre-built `studio-kit.zip` was not supplied. Therefore, do not claim that the absent setup archive, Remotion, Chromium, or PocketSphinx is integrated.

---

# 2. Product Objectives

| ID | Objective | Measurement |
|---|---|---|
| OBJ-01 | Reduce effort required to plan and produce videos | End-to-end completion time; usability tests |
| OBJ-02 | Produce scripts with deterministic length validation | Actual count, target, convention and correction-round record |
| OBJ-03 | Extract evidence-backed storytelling patterns | Findings with source excerpts, offsets, counterexamples and confidence |
| OBJ-04 | Analyze visual references without inventing properties | Measured report with confidence, `needs_review` and `unavailable` values |
| OBJ-05 | Govern styles through admin discovery, testing and publication | Versioned style/test evidence and audit trail |
| OBJ-06 | Align narration and visuals | Word timestamps from actual audio alignment; synchronization tests |
| OBJ-07 | Provide professional editing alongside AI assistance | Timeline operations, preview, structured edits and history |
| OBJ-08 | Produce valid videos through code-driven cloud rendering | Probe and QA report; private output access |
| OBJ-09 | Make usage and cost observable | Per-user usage, provider cost and worker/render measurements |
| OBJ-10 | Protect users and infrastructure | Security, tenant-isolation, recovery and abuse tests |
| OBJ-11 | Scale based on evidence | Load, queue, database and cost tests |

---

# 3. Target Users and Roles

## 3.1 Roles evidenced in the current application

The current schema defines `users.role` as `user` or `admin`. No separate `super_admin`, `free_user`, `paid_user`, or `premium_user` authorization role is evidenced.

| Role | Current status | Permissions |
|---|---|---|
| Guest | Existing public surface | Landing, sign-in and sign-up; no private project/API access |
| Registered user (`user`) | Existing | Manage own projects, scripts, assets, DNA collections, references, video projects, render jobs and account |
| Administrator (`admin`) | Role exists; production access blocked | Admin APIs require authentication and admin role; secure provisioning/recovery remains blocked |
| Super Admin | TBD | No separate role hierarchy evidenced |
| Free/Paid/Premium customer | TBD | `users.plan` exists; beta and planned Studio plans are returned; payment-backed entitlements absent |
| Worker/service identity | Internal process | Background worker executes jobs; production identity/credential boundary not established |

## 3.2 Permission rules

- Frontend route protection is not security; backend authorization is authoritative.
- User-owned records require server-side ownership checks.
- Admin APIs use `requireAuth` and `requireAdmin`.
- Client-provided fields must never grant privileges.
- Admin MFA, recovery, secure bootstrap and production authorization remain blocked.
- A plan is an entitlement, not an administrative role.
- Team/organization roles require explicit approval and a new permission matrix.

---

# 4. Feature Status Classification

- **EXISTING:** Implemented and verified against current acceptance evidence.
- **PARTIALLY IMPLEMENTED:** Code/UI/data structures exist, but known gaps or missing current verification prevent acceptance.
- **REQUIRED:** Explicitly discussed/requested but not implemented in supplied source.
- **PLANNED:** Future capability identified but not approved for MVP.
- **TBD:** Requires product or technical decision.

No complete product feature is classified `EXISTING` solely from source presence. This is conservative: substantial code exists, but the progress/security ledger does not establish complete feature acceptance.

# 5. Complete Feature Index

| Feature ID | Feature | Category | Priority | Status | Target |
|---|---|---|---|---|---|
| FRM-001 | Public landing and product entry | Application shell | Medium | PARTIALLY IMPLEMENTED | MVP |
| FRM-002 | Registration, sign-in, sessions and account security | Identity | Critical | PARTIALLY IMPLEMENTED | MVP/release blocker |
| FRM-003 | Dashboard and production overview | Workspace | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-004 | Project and workspace management | Workspace | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-005 | Project media upload and private asset library | Media | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-006 | Script Studio and generation | Creative AI | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-007 | Exact word/character length validation | Creative AI | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-008 | Script quality scoring and revision | Creative AI | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-009 | Viral Script DNA Analyzer | Creative intelligence | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-010 | Reference media analysis | Reference intelligence | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-011 | Editable private reference profiles | Reference intelligence | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-012 | Admin skill/setup ZIP inspection | Admin intelligence | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-013 | Automatic animation-style candidate discovery | Admin intelligence | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-014 | Animation style lifecycle/version/publication | Admin/style library | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-015 | Isolated style verification/sample management | Admin QA | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-016 | User-facing animation style library | Production | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-017 | Production setup and compatibility preflight | Production | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-018 | Voiceover upload and audio preparation | Voice intelligence | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-019 | Speech recognition and editable transcript | Voice intelligence | High | REQUIRED | MVP |
| FRM-020 | Word-level forced alignment | Voice intelligence | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-021 | Audio event/pause/speaker/delivery analysis | Voice intelligence | Medium | REQUIRED | TBD |
| FRM-022 | Narrative understanding and story-beat extraction | Voice intelligence | High | REQUIRED | MVP |
| FRM-023 | Voiceover-to-visual scene mapping | Production intelligence | Critical | REQUIRED | MVP |
| FRM-024 | Automatic first-draft timeline generation | Production intelligence | High | REQUIRED | MVP |
| FRM-025 | Storyboard generation/review/revision | Production | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-026 | Professional hybrid video editor | Editing | Critical | REQUIRED | Staged MVP |
| FRM-027 | Multitrack timeline/non-destructive edit model | Editing | Critical | REQUIRED | Staged MVP |
| FRM-028 | AI conversational, selection-aware editing | Editing intelligence | High | REQUIRED | Staged MVP |
| FRM-029 | Motion/keyframes/effects/transitions | Editing | High | REQUIRED | Staged MVP |
| FRM-030 | Audio timeline editing and mixing | Editing | High | REQUIRED | Staged MVP |
| FRM-031 | Captions and word-synchronized text animation | Editing | High | REQUIRED | MVP |
| FRM-032 | Cloud render queue/worker/job lifecycle | Rendering | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-033 | Renderer adapter/deterministic render pipeline | Rendering | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-034 | Shot fingerprint cache/incremental rendering | Rendering | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-035 | Audio mastering/MP4 encoding/output QA | Rendering/QA | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-036 | Usage metering/quotas/cost accounting | Monetization/operations | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-037 | Plans/subscriptions/payment processing | Monetization | Medium | PARTIALLY IMPLEMENTED | Beta/TBD |
| FRM-038 | Notifications and activity center | Engagement | Medium | REQUIRED | MVP |
| FRM-039 | Admin operations dashboard/user controls | Administration | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-040 | Audit logs/security event operations | Security/operations | Critical | PARTIALLY IMPLEMENTED | MVP |
| FRM-041 | Account data export/deletion lifecycle | Privacy | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-042 | Team collaboration/shared workspaces | Collaboration | Low | PLANNED | Future |
| FRM-043 | Public style/template marketplace | Ecosystem | Low | PLANNED | Future |
| FRM-044 | Customer API and webhooks | Platform | Low | PLANNED | Future |
| FRM-045 | Local rendering and desktop agent | Rendering | Low | PLANNED; excluded from MVP | Future |
| FRM-046 | Advanced production analytics | Analytics | Medium | PLANNED | Future |
| FRM-047 | Multi-language/additional export formats | Platform | Medium | TBD | Future |
| FRM-048 | Provider/infrastructure/scale configuration | Platform operations | Critical | PARTIALLY IMPLEMENTED | MVP/release blocker |
| FRM-049 | FRAMORA design system/accessibility | UX foundation | High | PARTIALLY IMPLEMENTED | MVP |
| FRM-050 | Search/filter/pagination/navigation | UX foundation | Medium | PARTIALLY IMPLEMENTED | MVP |

---

# 6. Individual Feature Specifications

## FRM-001 — Public Landing and Product Entry

**Category:** Application shell · **Priority:** Medium · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

### Overview and value
Public visitors discover FRAMORA and enter registration/sign-in. Current frontend has `/`, `/signin`, `/signup` and a Landing page.

### Scope and roles
Included: public landing, brand identity, account-entry navigation and responsive light UI. Excluded: public user galleries, public sharing, marketing CMS and checkout unless separately approved. Guest can view public pages; registered users enter the app.

### Workflow
1. Visitor opens `/`.
2. Landing page renders.
3. Visitor selects sign-up or sign-in.
4. Auth flow validates credentials or creates account.
5. Successful authentication redirects to app.
6. Failure remains on account-entry page with safe message.

### Functional requirements
- **FR-001-01:** Render approved FRAMORA name and tagline.
- **FR-001-02:** Provide working sign-in/sign-up navigation.
- **FR-001-03:** Use light-only design and approved brand tokens.
- **FR-001-04:** Do not expose demo credentials or public MFA helpers.
- **FR-001-05:** Unknown routes show not-found state and safe navigation back.

### Inputs, logic and data
No landing-specific form. Account fields are FRM-002. No landing database entity.

### API/integrations
No dedicated landing API. `GET /api/health` is public. Auth endpoints are FRM-002.

### States, errors, security and tests
Test responsive layout, route navigation, public page availability and absence of demo helpers. Do not expose environment configuration or authenticated data in public markup. Analytics provider/consent are TBD.

### Acceptance
- [ ] Landing renders without authentication.
- [ ] Sign-in and sign-up routes work.
- [ ] No demo credential/OTP bypass exists.
- [ ] Brand and light theme are consistent.
- [ ] Mobile and desktop browser QA pass.

### Dependencies and open questions
Source: `src/App.tsx`, `src/pages/Landing.tsx`, `src/pages/Auth.tsx`. Marketing/legal copy and analytics are TBD.

---

## FRM-002 — Registration, Sign-In, Sessions and Account Security

**Category:** Identity/security · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED; production/recovery BLOCKED · **Version:** MVP

### Overview and scope
Current code implements password authentication, session cookies, sign-out, current-user lookup, session listing/revocation, TOTP enrollment/confirmation, profile update and password change. New accounts are marked unverified, but a proof-based email verification delivery/enforcement workflow is not evidenced. Social login, SSO and passkeys are not confirmed.

### Roles
Guest: signup/signin. User: own profile/password/sessions. Admin: same account functions plus admin authorization, but admin provisioning/recovery is blocked. Super Admin is TBD.

### Workflows
**Signup:** submit email/password/display name → strict validation → password hash → create role `user`, status `active`, `email_verified=0` → safe response. User input must never assign admin fields.

**Signin:** submit credentials and MFA challenge if required → locate account → reject invalid/suspended/deleted → verify password/MFA → create random session token and store only hash → set HttpOnly SameSite cookie (Secure in production) → return safe user data.

**Session management:** list own sessions → revoke one owned session or revoke sessions → reject revoked/expired token on later request.

**Password change:** authenticate → validate current/new password → hash and update → rotate/revoke sessions per policy → safe confirmation.

### Functional requirements
- **FR-002-01:** Signup creates only normal `user`.
- **FR-002-02:** Reject `role`, `is_admin`, `permissions` and privilege fields.
- **FR-002-03:** New account remains unverified until proof-based verification.
- **FR-002-04:** Invalid credentials use non-enumerating response.
- **FR-002-05:** Suspended/deleted users cannot create/use sessions.
- **FR-002-06:** Session token is random; DB stores hash only.
- **FR-002-07:** Cookie is HttpOnly, SameSite=Lax and Secure in production.
- **FR-002-08:** Users list/revoke only own sessions.
- **FR-002-09:** Password change rotates/revokes sessions according to approved policy.
- **FR-002-10:** Enabled MFA cannot be overwritten through ordinary enrollment.
- **FR-002-11:** MFA confirmation enables factor only after valid challenge.
- **FR-002-12:** No anonymous admin OTP/demo helper.
- **FR-002-13:** Production startup remains blocked until security gates pass.
- **FR-002-14:** Production MFA uses approved server-side key custody.
- **FR-002-15:** MFA replay prevention and secure recovery are mandatory before production.

### Inputs and validation

| Field | Type | Required | Rules |
|---|---|---|---|
| email | string | Signup/signin | Valid format, normalized consistently, duplicate signup handled without enumeration |
| password | string | Signup/signin | Exact min/max policy must be reconciled with source schema/security policy |
| displayName | string | Signup | Trimmed, bounded, non-empty |
| MFA code | string | When MFA enabled | Valid challenge format and time window; generic failure |
| profile | object | Optional | Strict allowlist; privilege fields rejected |
| session ID | path string | Revoke | Must belong to current user; foreign ID returns 404 |

### Business logic and database
Roles: `user|admin`; statuses: `active|suspended|deleted`. Existing tables: `users`, `sessions`, `audit_logs`. User fields include ID/email/password hash/display name/role/plan/MFA/email verification/status/timestamps. Session fields include user ID, token hash, user agent/IP, MFA flag, created/last-seen/expiry/revocation. Do not change schema without reviewed migration.

### AI
None.

### Current APIs
- `POST /api/auth/signup`
- `POST /api/auth/signin`
- `POST /api/auth/signout`
- `GET /api/auth/me`
- `GET /api/auth/sessions`
- `POST /api/auth/sessions/:id/revoke`
- `POST /api/auth/sessions/revoke-all`
- `POST /api/auth/mfa/enroll`
- `POST /api/auth/mfa/confirm`
- `PATCH /api/auth/profile`
- `POST /api/auth/password`

Retired: `/api/auth/demo-admin-code` and `/api/dev/reseed` return 404 and must remain retired. Email verification APIs are proposed only; delivery provider is not selected.

### States and edge cases
Loading, signed out, authenticated, MFA pending/enabled, email unverified, suspended, expired/revoked, rate-limited, error. Handle duplicate email, invalid credentials, expired session, foreign session ID, MFA key failure, provider outage, concurrent enrollment and CSRF. MFA/key failure must fail closed.

### Security/performance/notifications
Critical requirements: MFA encryption/migration, replay prevention, secure bootstrap/recovery, session invalidation, CSRF, email verification, rate limits, password hashing, generic errors and audit. Auth endpoints are rate-limited. Password KDF must be benchmarked. Email verification/security notifications require approved delivery integration.

### Testing and acceptance
- [ ] No public demo helper.
- [ ] Signup cannot self-promote.
- [ ] Sessions are hashed, revocable and owner-checked.
- [ ] Suspended users are rejected.
- [ ] Proof-based email verification is implemented before verified identity is claimed.
- [ ] Production MFA has approved key custody/replay protection.
- [ ] Secure admin bootstrap/recovery passes independent review.
- [ ] CSRF/auth negative tests pass.
- [ ] Production release gates approve auth.

### Dependencies and open decisions
Source: `server/lib/auth.ts`, `server/routes/auth.ts`, `server/db.ts`, `src/pages/Auth.tsx`, `src/lib/auth.tsx`. Dependencies: scrypt, cookies, Express, Zod, SQLite. Email provider, password policy, passkey requirement, MFA key provider, recovery approvers, session lifetime and retention of compromised backups are TBD.

---

## FRM-003 — Dashboard and Production Overview

**Category:** Workspace · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Dashboard page and `GET /api/dashboard` exist.

### Workflow
Authenticated user opens `/app`; dashboard requests own aggregates and displays projects, script counts, recent activity, render status and usage; user navigates to production modules.

### Functional requirements
- **FR-003-01:** Show current user's project summary only.
- **FR-003-02:** Show recent projects and script counts.
- **FR-003-03:** Show backend render states, not fabricated progress.
- **FR-003-04:** Show usage/quota from usage service.
- **FR-003-05:** Link to projects, script, DNA, references, video, library, queue and settings.
- **FR-003-06:** Provide loading, empty, error and populated states.
- **FR-003-07:** Do not show stale data as current after API failure.

### Data/API
Reads `projects`, `scripts`, `render_jobs`, `render_outputs`, `usage_records`, `project_assets`; existing `GET /api/dashboard`, authenticated. Response shape must be read from current handler before modifying clients.

### Edge cases, tests and acceptance
Handle empty account, active/failed jobs, quota exhaustion, API outage and large activity lists. Test cross-user aggregate isolation and counts against database. Refresh cadence and pagination are TBD.

---

## FRM-004 — Project and Workspace Management

**Category:** Workspace · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

### Overview/workflow
Project is the root container for scripts, assets, reference profiles, video production, timeline data, jobs and outputs. User lists owned projects, creates one, opens workspace, updates metadata, duplicates, archives or deletes.

### Functional requirements
- **FR-004-01:** Create project with validated name/format/language/niche/aspect ratio.
- **FR-004-02:** List owned projects with bounded pagination.
- **FR-004-03:** Read one owned project.
- **FR-004-04:** Update allowlisted metadata only.
- **FR-004-05:** Duplicate without copying foreign-user data.
- **FR-004-06:** Archive without immediate destructive deletion.
- **FR-004-07:** Delete only after confirmation and defined retention behavior.
- **FR-004-08:** Preserve DB/storage relationships.
- **FR-004-09:** Autosave supported edits.
- **FR-004-10:** Detect stale revision/concurrent updates.

### Inputs/business rules
Current fields: `name`, `description`, `format` (`short|long`), `language` (`en|hi|hinglish`), `niche`, `aspect_ratio` default `9:16`. Current schema status is `active|archived`. Project ownership uses `user_id`.

### Database/API
Existing `projects`: id, user_id, name, description, format, language, niche, aspect_ratio, status, created_at, updated_at. Existing:
- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId`
- `DELETE /api/projects/:projectId`
- `POST /api/projects/:projectId/duplicate`

### Security/errors/tests
Foreign IDs should return 404. Test FK cascades, file cleanup, active-render deletion, duplicate idempotency and concurrent updates. Team membership/sharing is future/TBD.

### Acceptance
- [ ] CRUD works for owner.
- [ ] Cross-user IDs return 404.
- [ ] Duplicate copies only intended owned data.
- [ ] DB and file deletion behavior is consistent.
- [ ] Active-render deletion policy is enforced.
- [ ] Concurrent edits do not silently overwrite newer revisions.

---

## FRM-005 — Project Media Upload and Private Asset Library

**Category:** Media/storage · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

### Overview/workflow
Users upload voiceovers, reference videos, reference images and other supported assets to owned projects. Backend authenticates, checks project ownership, upload kill switch, quotas, file signature, size and media metadata; creates server-generated storage key; records metadata/status; later allows authorized retrieval/deletion.

### Functional requirements
- **FR-005-01:** Upload only to an owned project.
- **FR-005-02:** Validate file signature, not extension alone.
- **FR-005-03:** Generate storage names server-side.
- **FR-005-04:** Enforce per-file and per-user size/quota limits.
- **FR-005-05:** Extract supported duration/dimension metadata.
- **FR-005-06:** Compute checksum.
- **FR-005-07:** Store owner/project/kind/MIME/size/metadata/storage key.
- **FR-005-08:** Retrieve through authenticated ownership-checked route.
- **FR-005-09:** Delete asset with safe file cleanup.
- **FR-005-10:** Enforce upload kill switch server-side.
- **FR-005-11:** Distinguish quarantine/ready/rejected.
- **FR-005-12:** Never expose filesystem paths.

### Inputs and rules
Multipart field `file`; project ID in route. README lists supported signatures PNG/JPEG/WebP/WAV/MP3/MP4/WebM/QuickTime. Exact caps must be read from `server/lib/media.ts`; do not invent. Asset kinds: `voiceover`, `reference_video`, `reference_image`, `other`.

### Database/API
Existing `project_assets`: id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, duration, width, height, checksum, storage_key, status, meta, created_at.
- `POST /api/projects/:projectId/assets`
- `DELETE /api/assets/:assetId`
- `GET /api/assets/:assetId/file`

Storage is local filesystem in this snapshot; private object storage is not integrated.

### States/errors/security/tests
Uploading, quarantine, ready, rejected, deleting, missing file, error, disabled. Handle partial writes, duplicate checksum, disk full, decoder timeout, malformed media, concurrent delete/read, quota race. Test polyglots, path traversal, oversized payload, malformed codecs and cross-tenant reads.

### Acceptance
- [ ] Valid file uploads and is retrievable by owner.
- [ ] Invalid signatures/over-limit files rejected.
- [ ] Foreign user cannot read/delete.
- [ ] DB/file cleanup is consistent.
- [ ] Kill switch enforced.
- [ ] No path/secret leakage.

---

## FRM-006 — Script Studio and Script Generation

**Category:** Creative AI · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

### Overview/workflow
Generate scripts for short/long videos from topic/title/context. User chooses project, language, format, word/character target and optional DNA collection, generates, edits, saves and revises.

### Functional requirements
- **FR-006-01:** Generate from topic/title/context.
- **FR-006-02:** Support `en`, `hi`, `hinglish`.
- **FR-006-03:** Support short/long formats.
- **FR-006-04:** Support word or character target.
- **FR-006-05:** Edit and save script.
- **FR-006-06:** Preserve script versions.
- **FR-006-07:** Optionally use DNA collection context.
- **FR-006-08:** Track actual count and pass state.
- **FR-006-09:** Expose provider errors safely.
- **FR-006-10:** Enforce ownership.

### Inputs/business rules
Generation schema is in `server/routes/projects.ts`; exact field bounds must remain aligned with Zod. Target type is `words|characters`, count positive/bounded. Scripts link project/user and store version, target count, actual count, correction rounds, score and optional DNA collection.

### AI requirements
`server/lib/llm.ts` supports deterministic local provider and optional server-side OpenAI/Anthropic adapters. Default is local deterministic. Provider/model configured via server env. Do not assume hosted provider configured. Validate output; record provider/model/usage where available; bounded retry for transient errors; no silent provider switching; do not expose API keys. Token limits/pricing TBD per selected provider.

### Database/API
Existing `scripts`: id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, correction_rounds, score, score_report, version, dna_collection_id, parent_id, timestamps.
- `POST /api/projects/:projectId/scripts/generate`
- `GET /api/scripts/:scriptId`
- `POST /api/scripts/:scriptId/validate-length`
- `POST /api/scripts/:scriptId/score`
- `PATCH /api/scripts/:scriptId`
- `POST /api/scripts/:scriptId/revise`
- `GET /api/scripts/:scriptId/versions`

### States/errors/tests/acceptance
Draft, generating, saved, validating, scoring, revising, failed. Handle empty topic, invalid target, provider timeout, malformed response, duplicate request, stale version, missing DNA collection and quota exhaustion. Verify count for English/Hindi/Hinglish. Acceptance: persisted owned script; requested settings honored; deterministic count; traceable revisions; no fake success; cross-tenant denial.

---

## FRM-007 — Exact Word and Character Length Validation

**Category:** Creative AI utility · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `server/lib/text.ts` provides deterministic counting. README describes Latin/Devanagari/Hinglish, contractions, hyphenation and emoji exclusion.

Requirements:
- **FR-007-01:** Deterministically count words.
- **FR-007-02:** Count characters by documented convention.
- **FR-007-03:** Display requested and actual count.
- **FR-007-04:** Return pass/fail/exactness.
- **FR-007-05:** Cap auto-correction at three rounds.
- **FR-007-06:** If target cannot be met, return `exact=false` and actual count.
- **FR-007-07:** Ignore LLM self-reported counts.
- **FR-007-08:** Persist count/correction metadata.

Input target type `words|characters`; positive bounded target. Convention must define whitespace, punctuation, Unicode normalization, combining marks, emoji, apostrophes, contractions, hyphens, Hindi punctuation and Devanagari graphemes. Exact implementation is source of truth until independently tested.

AI may revise toward target; application counter is authoritative. Preserve meaning and avoid padding/repetition. Handle empty text, punctuation-only text, Unicode edge cases, target below minimum and repeated failure.

Acceptance: deterministic test vectors for all supported languages and visible count convention.

---

## FRM-008 — Script Quality Scoring and Revision

**Category:** Creative AI · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current text module provides an explainable nine-dimension score weighted to 100, target 85, with factual-caution flags. This is an editorial heuristic, not a virality prediction.

Requirements:
- **FR-008-01:** Score nine documented dimensions.
- **FR-008-02:** Return overall 0–100 score.
- **FR-008-03:** Return dimension scores/explanations.
- **FR-008-04:** Flag factual caution.
- **FR-008-05:** Recommend specific improvements.
- **FR-008-06:** Support targeted revision and rescore.
- **FR-008-07:** Persist score report per script version.
- **FR-008-08:** Never guarantee views, virality or retention.

Scoring dimensions/weights must match `server/lib/text.ts`; do not invent or change them without approval. Threshold 85 is an editorial target, not a guarantee. Existing fields: `score`, `score_report`, `version`. APIs: `POST /api/scripts/:scriptId/score`, `POST /api/scripts/:scriptId/revise`. Test empty scripts, unsupported language, stale version, contradictory scores and provider failure.

---

## FRM-009 — Viral Script DNA Analyzer

**Category:** Creative intelligence · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

### Overview/workflow
Users create collections, add transcripts, analyze cumulatively, review findings, accept/reject/edit and export. Current code includes detectors, evidence excerpts/offsets, counterexamples, confidence and Markdown export.

### Functional requirements
- **FR-009-01:** CRUD owned collections.
- **FR-009-02:** Add transcript with title/niche/source note/content.
- **FR-009-03:** Calculate word count deterministically.
- **FR-009-04:** Analyze all eligible collection transcripts cumulatively.
- **FR-009-05:** Preserve evidence excerpts and offsets.
- **FR-009-06:** Include counterexamples and sample count.
- **FR-009-07:** Assign confidence and epistemic label.
- **FR-009-08:** Support proposed/accepted/rejected status.
- **FR-009-09:** Allow user edits and record edited state.
- **FR-009-10:** Export Markdown.
- **FR-009-11:** Separate observations from hypotheses.
- **FR-009-12:** Do not claim causation or guaranteed performance.

Labels include `CORE_PATTERN`, `HIGH_PERFORMER_ASSOCIATION`, `CONTEXT_DEPENDENT`, `RARE_TECHNIQUE`, `UNVERIFIED_HYPOTHESIS`. README notes an always-present hypothesis about the sample itself. Findings need transcript IDs/offsets. Deleting source transcripts may require reanalysis.

### Database/API
Existing `dna_collections`, `dna_transcripts`, `dna_findings`.
- `GET /api/dna/labels`
- `GET/POST /api/dna/collections`
- `GET/PATCH/DELETE /api/dna/collections/:id`
- `POST /api/dna/collections/:id/transcripts`
- `DELETE /api/dna/transcripts/:id`
- `POST /api/dna/collections/:id/analyze`
- `PATCH /api/dna/findings/:id`
- `GET /api/dna/collections/:id/export`

AI/security: current implementation includes deterministic detectors; do not claim fully model-driven analysis. Treat transcript content as untrusted; prevent prompt injection; do not reproduce full source scripts. Test cross-user collections, Unicode offsets, source deletion, concurrent analysis, large transcripts and export escaping.

---

## FRM-010 — Reference Media Analysis

**Category:** Reference intelligence · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current pipeline uses FFmpeg frame sampling and Pillow metrics: median-cut palette, luma/contrast, saturation, edge density, frame deltas, scene-change cut detection, shot length and cuts/minute.

Requirements:
- **FR-010-01:** Analyze only owned supported reference assets.
- **FR-010-02:** Sample representative frames across source.
- **FR-010-03:** Extract color palette.
- **FR-010-04:** Measure luma/contrast.
- **FR-010-05:** Measure saturation/edge density.
- **FR-010-06:** Estimate frame deltas and scene cuts.
- **FR-010-07:** Estimate shot length and cuts/minute.
- **FR-010-08:** Mark unmeasurable fields `needs_review` or `unavailable`.
- **FR-010-09:** Preserve provenance/source asset.
- **FR-010-10:** Do not invent character identity, camera semantics, emotion or typography.
- **FR-010-11:** Allow reanalysis after source/profile changes.

User uploads reference, validates rights, starts analysis, reviews measured output and saves a profile. Analysis is evidence, not exact recreation. Conflicting references must be reported. Advanced semantic analysis of camera, characters, motion, lighting, typography and narrative is a required enhancement, not an existing verified capability.

Existing API:
- `GET /api/references/dimensions`
- `POST /api/references/:assetId/analyze`
- `GET /api/references/:assetId/analysis`

Test corrupt media, no frames, decoder timeout, long videos, scene-free video, still images, multiple references and cross-tenant access.

---

## FRM-011 — Editable Private Reference Profiles

**Category:** Reference intelligence · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Requirements:
- **FR-011-01:** List/read/create/update/duplicate/delete owned profiles.
- **FR-011-02:** Store structured profile and source asset IDs.
- **FR-011-03:** Track profile version.
- **FR-011-04:** Require rights confirmation where applicable.
- **FR-011-05:** Edit measured attributes and user-authored rules.
- **FR-011-06:** Keep profiles private by default.
- **FR-011-07:** Preserve evidence and uncertainty.
- **FR-011-08:** Prevent attaching foreign source assets.

Existing `reference_profiles`: id, user_id, project_id, name, description, profile JSON, source_asset_ids JSON, rights_confirmed, version, timestamps.
APIs: `GET/POST /api/reference-profiles`, `GET/PATCH/DELETE /api/reference-profiles/:profileId`, `POST /api/reference-profiles/:profileId/duplicate`.

**Known issue:** security finding B-02 identifies missing ownership/project validation in PATCH source asset updates. Treat as high-priority unresolved defect. Test foreign source IDs, deleted source, stale version, invalid JSON, duplicate profile, missing rights confirmation and profile deletion while linked to video project.

---

## FRM-012 — Admin Skill/Setup ZIP Inspection

**Category:** Admin intelligence/security · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `server/lib/zip.ts` inspects ZIP central directory and classifies capabilities from docs/file hints. API process does not extract/execute package code.

Requirements:
- **FR-012-01:** Admin-only upload/inspect/test.
- **FR-012-02:** Accept package kinds `skill|setup`.
- **FR-012-03:** Validate ZIP central directory.
- **FR-012-04:** Enforce entry/file/total-size/compression-ratio/name limits.
- **FR-012-05:** Reject traversal, absolute paths, symlinks, device/FIFO/socket entries, nested archives and suspicious paths.
- **FR-012-06:** Compute SHA-256 and retain package identity.
- **FR-012-07:** Record inventory, extension counts, warnings and suspicious entries.
- **FR-012-08:** Classify DOCUMENTED/DETECTED/EXECUTABLE/VERIFIED/UNSUPPORTED/NEEDS_REVIEW.
- **FR-012-09:** Never execute package code on API server.
- **FR-012-10:** Record dependency/runtime/license evidence where parsable.
- **FR-012-11:** Documentation/filenames are not proof of execution.
- **FR-012-12:** Preserve source package/version reference.
- **FR-012-13:** Enforce package-testing kill switch.

Current source limits: 2,000 entries, 60 MiB per uncompressed file, 400 MiB total uncompressed, 120:1 compression ratio, 255-character name. Allowed extensions are in `server/lib/zip.ts`; treat as current implementation limits, not proof of complete archive safety.

Heuristic capability rules cover 2D cartoon, stickman, motion graphics, whiteboard, explainer, slideshow, 3D, voxel, cinematic composition and audio visualization. Advanced semantic/LLM package analysis is not evidenced.

Existing `packages`: id, uploaded_by, kind, name, version, storage_key, sha256, size, status, inventory, capabilities, report, created_at.
APIs: `GET /api/admin/import-jobs`, `GET /api/admin/capabilities`, `POST /api/admin/packages/import`, `POST /api/admin/packages/:id/inspect`, `POST /api/admin/packages/:id/test`.

Test corrupt ZIP, traversal, ZIP bomb, duplicate hash, malformed directory, disk exhaustion and concurrent inspection. Production sandbox, dependency scanner and license database are TBD.

---

## FRM-013 — Automatic Animation-Style Candidate Discovery

**Category:** Admin intelligence · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current source has capability classification and `POST /api/admin/styles/generate-drafts`. Required behavior:
- **FR-013-01:** Convert detected capabilities into candidates.
- **FR-013-02:** Suggest editable name/category/description.
- **FR-013-03:** Preserve package/version/evidence links.
- **FR-013-04:** Deduplicate same package/version/candidate.
- **FR-013-05:** Create one draft per genuinely distinct style, not per keyword.
- **FR-013-06:** Create empty sample-video slot.
- **FR-013-07:** Default sample requirement to portrait 9:16, but leave compatibility unverified until test.
- **FR-013-08:** Display evidence/confidence.
- **FR-013-09:** Require admin review before publication.
- **FR-013-10:** Permit manual style creation if discovery is inconclusive.

Current candidate discovery is heuristic; semantic clustering and confidence-calibrated multi-style detection are not proven. Separate `detected_style_candidates` table is not evidenced. Test zero/multiple candidates, overlapping capability rules, duplicate imports, conflicting names and candidates without executable evidence.

---

## FRM-014 — Animation Style Lifecycle, Versions and Publication

**Category:** Admin/style governance · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED; lifecycle security finding unresolved · **Version:** MVP

Current `animation_styles` includes name/slug/category/description/package mapping/capabilities/ratios/resolutions/thumbnail/example/status/version/evidence/tags/QA report/publication timestamp. Status values include draft, analyzing, needs_review, testing, verified, published, disabled and archived.

Requirements:
- **FR-014-01:** Admin creates/edits style metadata.
- **FR-014-02:** Map skill/setup packages.
- **FR-014-03:** Configure capabilities/ratios/resolutions/tags.
- **FR-014-04:** Guard publish/unpublish/disable/archive transitions.
- **FR-014-05:** Publish only after passing isolated test for current version.
- **FR-014-06:** Keep VERIFIED separate from PUBLISHED.
- **FR-014-07:** Never fabricate verification evidence via status transition.
- **FR-014-08:** Version style and invalidate verification when render-affecting fields change.
- **FR-014-09:** Support reviewed rollback.
- **FR-014-10:** Soft-delete by default; check dependencies before permanent delete.
- **FR-014-11:** Audit privileged changes.
- **FR-014-12:** Users see only published/active/compatible styles.
- **FR-014-13:** Test 9:16, 16:9 and 1:1 variants separately under parent style identity.

Schema defaults `ratios=["9:16"]` and `resolutions=["1080x1920"]` are not test evidence. Security finding B-01 reports seed publication independent of QA and unpublish transition incorrectly mapping arbitrary state to verified without evidence validation.

APIs:
- User: `GET /api/animation-styles`, `GET /api/animation-styles/:styleId`, `GET /api/animation-styles/:styleId/example`, `GET /api/animation-styles/:styleId/thumbnail`.
- Admin: `PATCH /api/admin/styles/:id`, `POST /api/admin/styles/:id/:action`, `POST /api/admin/styles/generate-drafts`, `POST /api/admin/styles/:id/example`.

Immutable version/publication tables are not evidenced. Test stale test after style mutation, failed publication, invalid transitions, ratio compatibility, deletion with dependencies, concurrent admin changes and audit completeness.

---

## FRM-015 — Isolated Style Verification and Sample-Video Management

**Category:** Admin QA · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED; production isolation not accepted · **Version:** MVP

Current route comments describe isolated verification render in throwaway workspace, pinned engine, hard timeout and independent QA. Security records say genuine isolated verification infrastructure/publication gates remain a blocker.

Requirements:
- **FR-015-01:** Test exact immutable style/package/renderer version.
- **FR-015-02:** Use disposable isolated workspace.
- **FR-015-03:** Non-root with CPU/RAM/disk/time quotas.
- **FR-015-04:** No production secrets or host mounts.
- **FR-015-05:** Restricted network by default.
- **FR-015-06:** Record sandbox identity/configuration.
- **FR-015-07:** Produce test render.
- **FR-015-08:** Independently validate output and QA.
- **FR-015-09:** Store test result, output checksum, QA, ratio/resolution and renderer version.
- **FR-015-10:** Verify only exact tested capability/version/variant.
- **FR-015-11:** Keep uploaded preview sample separate from test render.
- **FR-015-12:** Distinguish admin sample, reference video and generated verification output.
- **FR-015-13:** Relevant style change invalidates old verification.
- **FR-015-14:** Failed test cannot be manually promoted.

Existing `style_tests`: id, style_id, status, sandbox JSON, results JSON, created_at. Existing test APIs: `POST /api/admin/packages/:id/test`, `POST /api/admin/styles/:id/test`. Test worker crash, timeout, sandbox escape attempts, wrong dimensions, corrupt MP4, missing renderer, QA failure, cancellation and cleanup.

---

## FRM-016 — User-Facing Animation Style Library

**Category:** Production · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Requirements:
- **FR-016-01:** List only published/enabled styles.
- **FR-016-02:** Show name/category/description/tags/preview.
- **FR-016-03:** Show verified ratios/resolutions/capabilities.
- **FR-016-04:** Search/filter styles.
- **FR-016-05:** Open style details.
- **FR-016-06:** Play example through authenticated route.
- **FR-016-07:** Never expose package source/admin test data.
- **FR-016-08:** Never show unverified capability as supported.

Current Library page and user style routes exist. Test unpublished/disabled/archived visibility, missing preview, deleted package, ratio mismatch, broken video and cross-user access.

---

## FRM-017 — Video Production Setup and Compatibility Preflight

**Category:** Production · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current preflight selects script, style, optional private reference profile, optional voiceover, aspect ratio and resolution.

Requirements:
- **FR-017-01:** Script must belong to same user/project.
- **FR-017-02:** Style must be published and eligible.
- **FR-017-03:** Validate ratio against style allowlist and verified test.
- **FR-017-04:** Validate resolution against style allowlist and verified test.
- **FR-017-05:** Validate voiceover ownership and kind.
- **FR-017-06:** Validate private profile ownership.
- **FR-017-07:** Return explicit checklist/blockers.
- **FR-017-08:** Do not prepare when checks fail.
- **FR-017-09:** Persist chosen script/style/profile/voiceover/ratio/resolution.
- **FR-017-10:** Revalidate eligibility at render submission.

Current request fields: `scriptId` and `styleId` required strings; `referenceProfileId` and `voiceoverAssetId` nullable/optional; `aspectRatio` enum `9:16|16:9|1:1` default `9:16`; `resolution` pattern `NNNxNNN` default `720x1280`, also checked against style allowlist.

Existing `video_projects`: project/user/script/style/profile/voiceover IDs, ratio, resolution, episode/words/timeline JSON, storyboard round, auto-approve and status. APIs: `GET /api/projects/:projectId/video`, `POST /api/projects/:projectId/video/prepare`.

Test foreign IDs, unpublished style, unsupported ratio/resolution, deleted asset, changed style after prepare and project mismatch.

---

## FRM-018 — Voiceover Upload and Audio Preparation

**Category:** Voice intelligence · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current project assets support `voiceover`; render preparation attaches voiceover and reads duration. Preserve original audio. Requirements:
- **FR-018-01:** Upload supported audio to owned project.
- **FR-018-02:** Validate signature/MIME/duration/size/decoder compatibility.
- **FR-018-03:** Preserve original.
- **FR-018-04:** Extract duration/sample rate/channel metadata where available.
- **FR-018-05:** Attach voiceover to video project.
- **FR-018-06:** Show processing state.
- **FR-018-07:** Replace without deleting original until confirmed.
- **FR-018-08:** Keep audio private and tenant-scoped.

Uses FRM-005 and `project_assets`; current render setup accepts `voiceoverAssetId`. No independent full audio normalization/transcoding pipeline is claimed. Test silent/corrupt audio, unsupported codec, zero duration, multichannel, long duration and replacement during render.

---

## FRM-019 — Speech Recognition and Editable Transcript

**Category:** Voice intelligence · **Priority:** High · **Status:** REQUIRED · **Version:** MVP

Current code does not evidence a production ASR service. The renderer currently accepts script text and estimated timing.

Requirements:
- **FR-019-01:** Create transcription job for owned voiceover.
- **FR-019-02:** Return transcript and language/confidence metadata where supported.
- **FR-019-03:** Segment into sentences/paragraphs.
- **FR-019-04:** Mark uncertain/unintelligible spans.
- **FR-019-05:** Allow manual correction.
- **FR-019-06:** Version transcript edits.
- **FR-019-07:** Preserve original ASR result and provenance.
- **FR-019-08:** Compare transcript against project script and report missing/extra text.
- **FR-019-09:** Never silently replace script with transcript.
- **FR-019-10:** Treat transcript as untrusted data, not instructions.

Inputs: owned voiceover asset ID; optional language hint/options TBD. Supported languages and duration limits must be tested, not assumed. ASR provider/model, region, retention, privacy and pricing are not selected.

Proposed entities: `voiceover_transcripts`, `transcript_versions`, `transcript_segments`. Proposed APIs: `POST /api/voiceovers/:assetId/transcriptions`, `GET /api/transcriptions/:id`, `PATCH /api/transcriptions/:id`, `GET /api/transcriptions/:id/versions`.

States: queued/transcribing/completed/needs_review/failed/cancelled. Test no speech, noise, language mismatch, multiple speakers, long media, duplicate jobs, provider outage and transcript edits during alignment. Acceptance needs representative corpus and measured WER or approved quality metric.

---

## FRM-020 — Word-Level Forced Alignment

**Category:** Voice intelligence · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED (estimated timing only) · **Version:** MVP

Current `alignWords` distributes total duration proportionally by word length/punctuation. This is an estimate, not true forced alignment. README says the supplied PocketSphinx/Remotion studio kit was not supplied.

Requirements:
- **FR-020-01:** Accept corrected transcript and source audio.
- **FR-020-02:** Produce word start/end from actual audio.
- **FR-020-03:** Store confidence and aligner/version.
- **FR-020-04:** Mark low-confidence spans.
- **FR-020-05:** Distinguish estimated from audio-aligned timing.
- **FR-020-06:** Never label proportional timing as verified.
- **FR-020-07:** Re-align after transcript/audio changes.
- **FR-020-08:** Validate monotonicity, duration bounds and coverage.

Proposed input: audio asset ID and transcript version ID. Current `video_projects.words_json` is JSON storage, not normalized word table. Aligner/provider and endpoints are TBD. Test transcript mismatch, omissions, overlap, silence, music, unsupported language and out-of-duration timestamps. Acceptance requires human-reviewed timestamp-error distribution.

---

## FRM-021 — Audio Event, Pause, Speaker and Delivery Analysis

**Category:** Voice intelligence · **Priority:** Medium · **Status:** REQUIRED · **Version:** TBD

Requirements:
- **FR-021-01:** Detect speech regions and silence.
- **FR-021-02:** Measure loudness and speaking-rate patterns.
- **FR-021-03:** Identify emphasis candidates where supported.
- **FR-021-04:** Detect speaker changes only with validated diarization.
- **FR-021-05:** Record confidence/method for each event.
- **FR-021-06:** Separate acoustic measurements from inferred emotion.
- **FR-021-07:** Allow correction/removal.
- **FR-021-08:** Feed events to scene planner as suggestions, not mandatory cuts.

Use deterministic signal processing for silence/loudness/speech activity where feasible. Emotion/delivery classification needs a selected tested model and must be uncertain. Do not infer private mental state. Proposed `audio_analysis_jobs` and `audio_analysis_events`; APIs TBD. Test noise, music, overlapping speakers, quiet speech, clipping and false speaker splits.

---

## FRM-022 — Narrative Understanding and Story-Beat Extraction

**Category:** Voice/creative intelligence · **Priority:** High · **Status:** REQUIRED · **Version:** MVP

Requirements:
- **FR-022-01:** Analyze complete transcript with context.
- **FR-022-02:** Identify hook/setup/conflict/explanation/escalation/turn/reveal/climax/conclusion/CTA where present.
- **FR-022-03:** Extract entities and references between segments.
- **FR-022-04:** Identify causal and temporal relationships.
- **FR-022-05:** Identify visual facts requiring continuity.
- **FR-022-06:** Mark ambiguity/unsupported interpretations.
- **FR-022-07:** Return schema-validated structured output.
- **FR-022-08:** Preserve transcript offsets/source segment IDs.
- **FR-022-09:** Allow corrections/reanalysis.
- **FR-022-10:** Never invent facts absent from source or approved research.

Use configured provider-agnostic LLM adapter. Current adapter supports text generation/scoring but no dedicated narrative planner is evidenced. Treat transcript as data and resist prompt injection. Model, token limit, JSON schema, cost, context and fallback are TBD. Proposed narrative analysis/story beat/entity entities and APIs are not current.

---

## FRM-023 — Voiceover-to-Visual Scene Mapping

**Category:** Production intelligence · **Priority:** Critical · **Status:** REQUIRED · **Version:** MVP

This feature maps narration meaning and actual timing to scene/shot plans; it is not keyword-to-image matching or subtitle generation.

Requirements:
- **FR-023-01:** Map one or more narration segments to each scene.
- **FR-023-02:** Allow one sentence to create multiple shots.
- **FR-023-03:** Allow multiple sentences to share one continuous scene.
- **FR-023-04:** Generate scene purpose, subject, action, environment and composition.
- **FR-023-05:** Suggest shot type and camera movement.
- **FR-023-06:** Suggest animation, transition and caption.
- **FR-023-07:** Suggest music/SFX events with timing.
- **FR-023-08:** Select only published, active, compatible style capabilities.
- **FR-023-09:** Check continuity with neighboring scenes.
- **FR-023-10:** Flag narration/visual contradictions.
- **FR-023-11:** Detect repetitive visuals and low-coverage narration.
- **FR-023-12:** Store confidence, evidence, transcript offsets and review status.
- **FR-023-13:** Regenerate selected scene without rewriting unrelated scenes.
- **FR-023-14:** Flag low-confidence/unsupported suggestions.
- **FR-023-15:** Do not auto-insert copyrighted reference media.

Inputs: transcript/alignment versions, narrative analysis, project style/profile, asset inventory, ratio/resolution and constraints. IDs must belong to project/user. Scene times must be within audio duration and monotonic unless overlap is explicitly supported. LLM returns typed JSON only—no shell, code, raw FFmpeg arguments or arbitrary paths.

Proposed entities: `narrative_scene_plans`, `scene_voiceover_mappings`, `scene_plan_versions`, `scene_analysis_evidence`. Proposed APIs: create/read/regenerate/update scene/approve. Test missing alignment, script mismatch, no compatible style, missing assets, silence, short durations, repeated visuals and stale revisions.

---

## FRM-024 — Automatic First-Draft Timeline Generation

**Category:** Production intelligence · **Priority:** High · **Status:** REQUIRED · **Version:** MVP

Recommended behavior: generate a draft automatically after planning, but do not render final video without user approval.

Requirements:
- **FR-024-01:** Create video/audio/graphics tracks from scene plan.
- **FR-024-02:** Place voiceover and align scene boundaries.
- **FR-024-03:** Place captions from transcript timing.
- **FR-024-04:** Place visual clips or renderer instructions.
- **FR-024-05:** Add music/SFX suggestions as reviewable items.
- **FR-024-06:** Mark uncertain content for review.
- **FR-024-07:** Preserve source media.
- **FR-024-08:** Create timeline revision.
- **FR-024-09:** Require approval before final render unless approved automation exists.
- **FR-024-10:** Lock approved scenes against unintended regeneration.

Requires proposed timeline model in FRM-027. Test incomplete plan, missing assets, unsupported style, overlaps, timing drift, retry and edits during generation.

---

## FRM-025 — Storyboard Generation, Review and Revision

**Category:** Production · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current worker creates deterministic shot plan, PNG frames and contact sheet/storyboard; user can approve or request revisions. Current planner uses sentence grouping and fixed beat/shot heuristics, not advanced semantic visual planning.

Requirements:
- **FR-025-01:** Start storyboard job from prepared video project.
- **FR-025-02:** Generate scene/shot plan deterministically from current inputs.
- **FR-025-03:** Render storyboard frames/contact sheet.
- **FR-025-04:** Store storyboard per job/revision.
- **FR-025-05:** Display storyboard to owner.
- **FR-025-06:** Allow approval.
- **FR-025-07:** Allow revision note and regeneration.
- **FR-025-08:** Enforce current two-round revision cap unless approved policy changes.
- **FR-025-09:** Do not auto-approve by default.
- **FR-025-10:** Preserve prior storyboard revisions.

APIs: `POST /api/projects/:projectId/video/storyboard`, `POST /api/render-jobs/:jobId/approve`, `POST /api/render-jobs/:jobId/revise`, `GET /api/render-jobs/:jobId/storyboard`. Handle missing prepared project, render switch disabled, missing renderer/file, revision cap, duplicate requests and concurrent approve/revise.

---

## FRM-026 — Professional Hybrid Video Editor

**Category:** Editing · **Priority:** Critical · **Status:** REQUIRED · **Version:** Staged MVP

A professional workspace combines AI chat and manual timeline editing for creators, educators, businesses, brands, marketers and agencies through shared editing primitives.

### Workspace areas
1. Media browser.
2. Preview monitor.
3. Multitrack timeline.
4. Inspector/properties panel.
5. AI editing assistant.

### Functional requirements
- **FR-026-01:** Provide the five editor areas.
- **FR-026-02:** Resize panels/layout persistence where supported.
- **FR-026-03:** Display ratio/resolution/FPS/timecode.
- **FR-026-04:** Playback, pause, seek and frame-step.
- **FR-026-05:** Show clip/track selection.
- **FR-026-06:** Drag/drop media to timeline.
- **FR-026-07:** Support core operations in FRM-027.
- **FR-026-08:** Edit selected object in inspector.
- **FR-026-09:** Show loading/empty/error/missing-media states.
- **FR-026-10:** Persist timeline revisions.
- **FR-026-11:** Optimize primary editing experience for desktop; mobile scope TBD.
- **FR-026-12:** Do not show unsupported renderer controls as working.

Current source does not evidence a professional multitrack editor or dedicated timeline entities. Browser timeline library/preview technology is TBD after renderer and editor feasibility audit. Test media offline, preview failure, stale revision, deleted selection, unsupported codec, reload and browser memory pressure.

---

## FRM-027 — Multitrack Timeline and Non-Destructive Editing Model

**Category:** Editing data model · **Priority:** Critical · **Status:** REQUIRED · **Version:** Staged MVP

Requirements:
- **FR-027-01:** Tracks for video, graphics/titles, effects/adjustments, voiceover, music and SFX.
- **FR-027-02:** Track lock/mute/hide/solo/reorder.
- **FR-027-03:** Clip select/move/trim/split/delete/duplicate/insert/replace.
- **FR-027-04:** Ripple delete and snapping where safe.
- **FR-027-05:** Markers, grouping/linking where supported.
- **FR-027-06:** Store time as integer frames or rational timebase.
- **FR-027-07:** Preserve source in/out separately from timeline in/out.
- **FR-027-08:** Keep original source assets immutable.
- **FR-027-09:** Use revisions/optimistic concurrency.
- **FR-027-10:** Make edits reversible.
- **FR-027-11:** Separate editable source timeline from renderer-compiled timeline.
- **FR-027-12:** Validate all clip asset references against project ownership.

Proposed entities: `sequences`, `tracks`, `clips`, `clip_effects`, `keyframes`, `transitions`, `audio_automation`, `markers`, `edit_revisions`, `edit_operations`. Existing `video_projects.timeline_json` is not equivalent to a normalized editor model without feasibility evidence.

Proposed APIs: sequence list/create, timeline read/update, operation apply, undo, redo. Test frame-boundary trims, zero/negative duration, overlaps, linked clips, ripple, concurrency, FPS changes, missing sources, undo after reload and render parity.

---

## FRM-028 — AI Conversational and Selection-Aware Editing

**Category:** Editing intelligence · **Priority:** High · **Status:** REQUIRED · **Version:** Staged MVP

Requirements:
- **FR-028-01:** Resolve active project/sequence/selection/playhead/revision.
- **FR-028-02:** Ask clarification when target is ambiguous.
- **FR-028-03:** Generate allowlisted typed operations.
- **FR-028-04:** Validate IDs, ownership, revision and parameters.
- **FR-028-05:** Validate effect against renderer capability registry.
- **FR-028-06:** Preview/confirm destructive or broad edits.
- **FR-028-07:** Apply transactionally where possible.
- **FR-028-08:** Record actor and operation.
- **FR-028-09:** Support undo/rollback.
- **FR-028-10:** Do not modify unselected clips unless explicitly requested.
- **FR-028-11:** Reject arbitrary paths/commands/code/renderer args.
- **FR-028-12:** Preserve approved edits during regeneration.

Example operation names: `trim_clip`, `split_clip`, `move_clip`, `set_speed`, `set_volume`, `add_effect`, `set_keyframes`, `replace_asset`, `update_caption`. Illustrative only; final schemas require editor design. LLM must return strict JSON validated by server. Proposed endpoint `POST /api/sequences/:id/ai-edits` is not current. Test ambiguity, foreign IDs, stale revision, unsupported effect, destructive action, prompt injection, malformed output and provider timeout.

---

## FRM-029 — Motion, Keyframes, Effects and Transitions

**Category:** Editing/render capabilities · **Priority:** High · **Status:** REQUIRED · **Version:** Staged MVP

Core candidates:
- **FR-029-01:** Position, scale, rotation and opacity.
- **FR-029-02:** Add/update/delete keyframes.
- **FR-029-03:** Easing/interpolation.
- **FR-029-04:** Motion paths where supported.
- **FR-029-05:** Camera zoom/pan/tracking instructions where supported.
- **FR-029-06:** Speed changes where supported.
- **FR-029-07:** Crop/blur/shadow/glow/basic color where verified.
- **FR-029-08:** Basic masks/blending where verified.
- **FR-029-09:** Text/motion graphic presets.
- **FR-029-10:** Verified transitions.
- **FR-029-11:** Block unsupported effects or ask before substituting.
- **FR-029-12:** Pin renderer capability version per job.

Current Pillow frame renderer does not prove full NLE effects/keyframe support. Every effect needs an isolated test before being advertised as verified.

---

## FRM-030 — Audio Timeline Editing and Mixing

**Category:** Editing/audio · **Priority:** High · **Status:** REQUIRED · **Version:** Staged MVP

Requirements:
- **FR-030-01:** Voiceover/music/SFX tracks.
- **FR-030-02:** Trim/split/move/duplicate/delete audio clips.
- **FR-030-03:** Volume and fades.
- **FR-030-04:** Mute/solo and pan where supported.
- **FR-030-05:** Duck music under narration.
- **FR-030-06:** Automation curves where supported.
- **FR-030-07:** EQ/compression/limiting only when verified.
- **FR-030-08:** Preview mix and waveforms.
- **FR-030-09:** Preserve source audio.
- **FR-030-10:** Validate final mix/loudness.

Current engine synthesizes a bed, mixes with sidechain ducking and runs loudness QA; full multitrack audio editor is absent. Proposed audio automation/clip model is TBD. Test clipping, silence, out-of-range gain, overlap, missing source and mastering failure.

---

## FRM-031 — Captions and Word-Synchronized Text Animation

**Category:** Editing · **Priority:** High · **Status:** REQUIRED · **Version:** MVP

Requirements:
- **FR-031-01:** Generate captions from transcript.
- **FR-031-02:** Align to word/sentence timestamps.
- **FR-031-03:** Allow text correction.
- **FR-031-04:** Configure font/size/weight/color/position/background.
- **FR-031-05:** Word emphasis/highlight animation.
- **FR-031-06:** Respect safe areas and aspect ratio.
- **FR-031-07:** Support language-specific shaping/font coverage.
- **FR-031-08:** Support caption disable/export where format approved.
- **FR-031-09:** Bind captions to approved transcript version.

No dedicated caption editor/table is evidenced. Proposed caption objects may be graphics clips or dedicated transcript/caption model. Test long words, Devanagari, Hinglish, punctuation, overlapping speech, line length and safe areas.

---

## FRM-032 — Cloud Render Queue, Worker and Job Lifecycle

**Category:** Rendering operations · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current implementation has SQLite-backed durable jobs, worker loop, state transitions/events, restart recovery, idempotency and retry/cancel routes. This is a single-node reference queue, not proof of distributed production scale.

Requirements:
- **FR-032-01:** Enqueue only for owned project.
- **FR-032-02:** Validate render kill switch.
- **FR-032-03:** Prevent duplicate active project renders.
- **FR-032-04:** Support idempotency key.
- **FR-032-05:** Persist status/progress/events.
- **FR-032-06:** Cancel safely where possible.
- **FR-032-07:** Retry only failed/cancelled jobs within attempt cap.
- **FR-032-08:** Separate safe user error from restricted admin error.
- **FR-032-09:** Recover interrupted jobs after restart.
- **FR-032-10:** Meter usage according to explicit policy.
- **FR-032-11:** Complete only after output QA and storage.
- **FR-032-12:** Enforce per-user/global concurrency and resource limits.
- **FR-032-13:** Clean temporary workspaces by retention policy.
- **FR-032-14:** Make cancellation/retry idempotent.

Current retry cap is three attempts in route logic. Existing APIs: storyboard/render submission; approve/revise/cancel/retry; list/details/events. Existing tables: `render_jobs`, `render_events`, `render_outputs`. Queue uses SQLite, not BullMQ/Redis. Test crash/restart, duplicate idempotency, simultaneous requests, cancellation during subprocess, retry limit, stuck jobs and cross-tenant events.

---

## FRM-033 — Renderer Adapter and Deterministic Code-Driven Pipeline

**Category:** Rendering · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `server/lib/engine.ts` is the renderer adapter. Bundled `vistoon-demo-kit@0.1.0` uses deterministic shot planning, estimated word timing, timeline compilation, Pillow PNG frames and FFmpeg encoding/mixing/mastering/QA. It has no AI video-generation model. The separately specified `studio-kit.zip` was not supplied.

Requirements:
- **FR-033-01:** Keep renderer behind one adapter.
- **FR-033-02:** Pin engine/version per job.
- **FR-033-03:** Validate episode/project schema.
- **FR-033-04:** Generate deterministic shot plan from approved inputs.
- **FR-033-05:** Compile timeline.
- **FR-033-06:** Render shot frames through code.
- **FR-033-07:** Encode MP4 with FFmpeg.
- **FR-033-08:** Mix optional voiceover/audio bed.
- **FR-033-09:** Master loudness.
- **FR-033-10:** Run independent QA.
- **FR-033-11:** Fail clearly when dependencies are missing.
- **FR-033-12:** Never execute imported packages in API process.
- **FR-033-13:** Add another renderer only through adapter contract and isolated tests.
- **FR-033-14:** Never use AI video generation.

Current episode construction sets FPS 30; output uses H.264/AAC. Do not claim Remotion/Chromium/PocketSphinx integration. Test reproducibility, invalid timeline, missing FFmpeg/Python, malformed audio, timeout, partial output and QA failure.

---

## FRM-034 — Shot Fingerprint Cache and Incremental Rendering

**Category:** Rendering optimization · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current renderer hashes shot text, beat, shot type, aspect, style ID/version, engine and renderer marker; cached PNGs may be reused.

Requirements:
- **FR-034-01:** Fingerprint all render-affecting inputs.
- **FR-034-02:** Reuse only exact matching cache.
- **FR-034-03:** Invalidate when assets/fonts/engine/style/config change.
- **FR-034-04:** Track cache hits/misses.
- **FR-034-05:** Keep cache private and tenant-safe.
- **FR-034-06:** Enforce quota/eviction.
- **FR-034-07:** Reject corrupted/partial entries.
- **FR-034-08:** Prefer correctness over cache hit rate.

Current cache is filesystem-backed. Distributed cache and tenant namespace are TBD. Test fingerprint sensitivity, version bump, missing/corrupt entry and concurrent writes.

---

## FRM-035 — Audio Mastering, MP4 Encoding and Output QA

**Category:** Rendering/QA · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

README describes H.264/AAC encoding, synthesized bed/sidechain ducking, loudness target -14 LUFS/-1 dBTP and QA for container/resolution/duration/loudness/true peak/blackdetect/size. These are documented claims requiring current reproducible acceptance.

Requirements:
- **FR-035-01:** Probe output after encoding.
- **FR-035-02:** Validate MP4/container and streams.
- **FR-035-03:** Validate expected dimensions/FPS/duration.
- **FR-035-04:** Measure loudness/true peak.
- **FR-035-05:** Detect black frames where relevant.
- **FR-035-06:** Validate size/readability.
- **FR-035-07:** Persist structured QA report.
- **FR-035-08:** Upload privately.
- **FR-035-09:** Complete only after QA and upload succeed.
- **FR-035-10:** Provide safe failure reason/retry.
- **FR-035-11:** Bind output to exact job/project/version.

Test no audio, clipping, unexpected duration, wrong dimensions, corrupt MP4, zero-byte output, black frames, missing storage object, loudness tolerance and FFmpeg failure.

---

## FRM-036 — Usage Metering, Quotas and Cost Accounting

**Category:** Monetization/operations · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `usage_records` stores kind/quantity/unit/USD cost/metadata/timestamp. `GET /api/usage` returns usage/storage and fixed beta quotas. Complete race-safe metering is not independently accepted.

Requirements:
- **FR-036-01:** Meter script generation, reference analysis, render, storage and provider usage.
- **FR-036-02:** Record quantity/unit/cost when known.
- **FR-036-03:** Record provider/model metadata where available.
- **FR-036-04:** Enforce quota server-side before expensive work.
- **FR-036-05:** Do not double-charge idempotent requests.
- **FR-036-06:** Define failed/cancelled charging policy.
- **FR-036-07:** Display usage/quota.
- **FR-036-08:** Admin can inspect aggregate usage/cost.
- **FR-036-09:** Support plan entitlements later.
- **FR-036-10:** Never invent unknown provider costs.

Current quota response: 20 renders/month, 2 GiB storage, 100 script generations, 60 reference minutes. Current plans endpoint shows beta free and Studio planned. These are code defaults, not approved commercial pricing. Test quota boundaries, concurrent requests, month boundary, retries, failed jobs, provider cost unknown and plan changes.

---

## FRM-037 — Plans, Subscriptions and Payment Processing

**Category:** Monetization · **Priority:** Medium · **Status:** PARTIALLY IMPLEMENTED (plan display only; payments absent) · **Version:** Beta/TBD

Requirements:
- **FR-037-01:** Display plan limits.
- **FR-037-02:** Resolve entitlements server-side.
- **FR-037-03:** Enforce limits on every protected operation.
- **FR-037-04:** Support upgrade/downgrade/cancel after policy approval.
- **FR-037-05:** Verify payment webhooks cryptographically.
- **FR-037-06:** Make webhook processing idempotent.
- **FR-037-07:** Handle failure/refund/dispute/expiry.
- **FR-037-08:** Never trust browser payment success.
- **FR-037-09:** Do not store raw card data.
- **FR-037-10:** Define access/output retention after cancellation.

No payment provider integration is evidenced. Price/currency/tax/interval/trial/refund/grace period/provider are TBD. Proposed subscription/payment entities and endpoints are not current implementation.

---

## FRM-038 — Notifications and Activity Center

**Category:** Engagement · **Priority:** Medium · **Status:** REQUIRED · **Version:** MVP

Requirements:
- **FR-038-01:** Notify script generation completion/failure.
- **FR-038-02:** Notify DNA analysis completion/failure.
- **FR-038-03:** Notify reference analysis completion/failure.
- **FR-038-04:** Notify voiceover analysis completion/failure.
- **FR-038-05:** Notify storyboard ready for review.
- **FR-038-06:** Notify render completion/failure/cancellation.
- **FR-038-07:** Notify quota/billing events when applicable.
- **FR-038-08:** Provide in-app list/read/unread state.
- **FR-038-09:** Respect preferences.
- **FR-038-10:** Avoid leaking private project content in email.

Job events are not a notification center. Proposed `notifications`/`notification_preferences`; email provider and transport TBD. Test duplicates, delayed delivery, disabled preferences, provider outage and cross-tenant access.

---

## FRM-039 — Admin Operations Dashboard and User Controls

**Category:** Administration · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current admin UI/API include overview, user listing, suspension, audit logs, import jobs, capabilities, packages/styles/settings/kill switches.

Requirements:
- **FR-039-01:** Admin-only server authorization.
- **FR-039-02:** Show operational counts/job states.
- **FR-039-03:** List/search safe user fields.
- **FR-039-04:** Suspend user with audit event.
- **FR-039-05:** Review audit logs.
- **FR-039-06:** Review imports/capability reports.
- **FR-039-07:** Manage packages/styles.
- **FR-039-08:** Manage approved settings/kill switches.
- **FR-039-09:** Never reveal password hashes/TOTP secrets/sessions/keys/private paths.
- **FR-039-10:** Require step-up MFA for sensitive actions once secure MFA exists.
- **FR-039-11:** Separate duties for recovery/high-impact changes.
- **FR-039-12:** Disable/rollback problematic style/renderer.

Existing routes include `GET /api/admin/overview`, `/users`, `/audit-logs`, `/import-jobs`, `/capabilities`, `POST /api/admin/users/:id/suspend`, and package/style/settings routes in related features. Test normal-user access, suspended admin, expiry, high-impact actions, audit failure, pagination and secret redaction. Admin production access remains blocked.

---

## FRM-040 — Audit Logs and Security Event Operations

**Category:** Security/operations · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `audit_logs` stores actor/action/entity/details/time; selected auth/admin/style operations call `logAudit`. Complete immutable independent audit storage is not evidenced.

Requirements:
- **FR-040-01:** Record sensitive auth events.
- **FR-040-02:** Record admin package/style/settings/user actions.
- **FR-040-03:** Record render/security events where relevant.
- **FR-040-04:** Store actor/action/entity/time/safe metadata.
- **FR-040-05:** Redact secrets and private content.
- **FR-040-06:** Protect logs from unauthorized mutation.
- **FR-040-07:** Restrict audit access.
- **FR-040-08:** Define retention.
- **FR-040-09:** Alert on high-risk patterns.
- **FR-040-10:** Audit destructive/recovery actions.

Existing API `GET /api/admin/audit-logs`. Independent protected audit destination is not evidenced. Test missing event, tampering, log injection, redaction and access controls.

---

## FRM-041 — Account Data Export and Deletion Lifecycle

**Category:** Privacy · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current `GET /api/account/export` exists. Complete account deletion workflow/retention policy is not established.

Requirements:
- **FR-041-01:** Export only requesting user's data.
- **FR-041-02:** Define included account/project/script/DNA/reference/asset/render data.
- **FR-041-03:** Generate export with size/time bounds.
- **FR-041-04:** Protect download.
- **FR-041-05:** Audit request/completion.
- **FR-041-06:** Define deletion request/confirmation.
- **FR-041-07:** Delete/anonymize per legal retention policy.
- **FR-041-08:** Clean objects and derived caches.
- **FR-041-09:** Document backup aging; do not claim immediate deletion from immutable backups.
- **FR-041-10:** Preserve legally required billing/audit records.

Test large export, failure, duplicate export, expired download, cross-user access, deletion during render, backup retention and orphan cleanup. No account deletion route was confirmed in inspected endpoint inventory.

---

## FRM-042 — Team Collaboration and Shared Workspaces

**Status:** PLANNED · **Priority:** Low · **Version:** Future

Not MVP. Requires organizations/workspaces, memberships, roles, invitation lifecycle, project sharing, conflict handling, presence, audit and billing ownership. No project-membership schema exists in supplied source. If approved: invite/revoke, role-scoped access, shared assets, comments/approvals, collaborative review, revision conflicts and team usage attribution.

## FRM-043 — Public Style/Template Marketplace

**Status:** PLANNED · **Priority:** Low · **Version:** Future

Not the same as admin style library. Requires publisher identity, licensing, moderation, versioning, compatibility tests, trust/safety, revenue share, takedown and dependency controls.

## FRM-044 — Customer API and Webhooks

**Status:** PLANNED · **Priority:** Low · **Version:** Future

Requires scoped API keys, rotation, request signing, idempotency, rate limits, webhook retries, event schemas, replay protection, delivery logs and developer documentation. No customer API key model evidenced.

## FRM-045 — Local Rendering and Desktop Agent

**Status:** PLANNED; explicitly excluded from MVP · **Priority:** Low

Possible future desktop/background agent, local folder access, CPU/GPU detection, local rendering and hybrid rendering. Do not expose local-render controls or execute user local code in MVP.

## FRM-046 — Advanced Production Analytics

**Status:** PLANNED · **Priority:** Medium · **Version:** Future

Possible analytics: project completion funnel, scene revision patterns, render performance, style adoption, failure analysis and cost per finished minute. Requires privacy-minimized events and retention policy.

## FRM-047 — Multi-Language and Additional Export Formats

**Status:** TBD · **Priority:** Medium

Current project language enum includes English, Hindi and Hinglish. Additional languages, subtitle formats, codecs and containers require explicit decisions and tests. Project-language support does not prove ASR/forced-alignment support.

## FRM-048 — Provider, Infrastructure and Scale Configuration

**Category:** Platform operations · **Priority:** Critical · **Status:** PARTIALLY IMPLEMENTED / production architecture TBD · **Version:** MVP

Current app uses SQLite, local filesystem, single-process worker and provider-agnostic LLM adapter. Production discussions mention PostgreSQL/Supabase, private object storage, distributed queue and isolated workers, but README says these production services are not integrated.

Requirements:
- **FR-048-01:** Central validated server configuration.
- **FR-048-02:** Separate dev/staging/production credentials.
- **FR-048-03:** Fail closed on missing/mixed config.
- **FR-048-04:** Keep secrets server-side.
- **FR-048-05:** No secrets in `VITE_` variables/browser bundle.
- **FR-048-06:** Durable jobs and bounded concurrency.
- **FR-048-07:** Isolated render/audio/package workers.
- **FR-048-08:** Private object storage.
- **FR-048-09:** Versioned DB migrations and restore procedures.
- **FR-048-10:** Measure capacity/cost before scale claims.
- **FR-048-11:** Monitoring/alerts.
- **FR-048-12:** Database and object restore drills.
- **FR-048-13:** No 100K-user readiness claim without load evidence.

| Area | Current archive | Target/gap |
|---|---|---|
| Database | SQLite/better-sqlite3 | PostgreSQL target not implemented |
| Auth | Local scrypt/session/TOTP | Verified identity, MFA custody/recovery blocked |
| Storage | Local filesystem | Private object storage required for distributed production |
| Queue | SQLite-backed worker | Distributed durable queue is future decision |
| Render | Bundled deterministic engine | Isolated scalable workers and supplied renderer verification |
| LLM | Local deterministic + optional OpenAI/Anthropic | Provider governance/cost/retention |
| Monitoring | Health endpoint/logging | Metrics/tracing/alerting/protected audit |
| Environments | Production guard | Separate environment topology/secrets not established |

README env names: `PORT`, `NODE_ENV`, legacy `VISTOON_DEMO`, `VISTOON_LLM_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `VISTOON_LLM_MODEL`, `VISTOON_FFMPEG`, `VISTOON_PYTHON`. Never expose values. Test config validation, provider outage, queue restart, storage outage, restore, worker isolation, secret scan and load. Numeric SLOs TBD.

## FRM-049 — FRAMORA Design System and Accessibility

**Category:** UX foundation · **Priority:** High · **Status:** PARTIALLY IMPLEMENTED · **Version:** MVP

Current app uses React/Tailwind and shared components in `src/components/ui.tsx`, `shared.tsx`, `AppShell.tsx`. Requirements:
- **FR-049-01:** Light theme only; no dark-mode toggle.
- **FR-049-02:** Use approved violet `#6244C5` and brand tokens.
- **FR-049-03:** Reuse accessible shared controls.
- **FR-049-04:** Provide loading/empty/error/success/disabled states.
- **FR-049-05:** Keyboard navigation and visible focus.
- **FR-049-06:** Semantic labels and contrast.
- **FR-049-07:** Reduced-motion support where relevant.
- **FR-049-08:** Responsive layout.
- **FR-049-09:** No fake/inert buttons.
- **FR-049-10:** No mock data represented as production truth.

Contrast/accessibility and browser visual QA remain incomplete in progress records.

## FRM-050 — Search, Filtering, Pagination and Workspace Navigation

**Category:** UX foundation · **Priority:** Medium · **Status:** PARTIALLY IMPLEMENTED / REQUIRED WHERE MISSING · **Version:** MVP

Current routes:
`/`, `/signin`, `/signup`, `/app`, `/app/projects`, `/app/projects/:projectId`, `/app/script`, `/app/dna`, `/app/references`, `/app/video`, `/app/library`, `/app/queue`, `/app/settings`, `/app/admin`.

Requirements:
- **FR-050-01:** Navigation links resolve to actual routes.
- **FR-050-02:** Active route is visible.
- **FR-050-03:** Search is scoped to authorized data.
- **FR-050-04:** Filters are reflected in query state where appropriate.
- **FR-050-05:** Unbounded lists use pagination.
- **FR-050-06:** Empty results differ from loading/errors.
- **FR-050-07:** Back/forward navigation behaves predictably.
- **FR-050-08:** Unauthorized routes do not expose data.
- **FR-050-09:** Admin navigation is guarded; backend enforcement remains authoritative.

---

# 7. User Workflows

## 7.1 Script-to-video workflow
1. Sign in.
2. Create/select project.
3. Enter script requirements.
4. Generate draft.
5. Run deterministic length validation.
6. Score and optionally apply DNA context.
7. Edit/save script.
8. Upload optional voiceover.
9. Select published style and optional private profile.
10. Run production preflight.
11. Request storyboard.
12. Worker creates shot plan and frames.
13. User approves or requests revision (current default maximum two storyboard revision rounds).
14. Submit render.
15. Worker renders/encodes/mixes/masters/QA.
16. Store output privately.
17. User reviews and downloads MP4.

Required enhancement: actual ASR/forced alignment, narrative-aware mapping, editable timeline and final approval.

## 7.2 Voiceover-first workflow
1. Create project.
2. Upload voiceover.
3. Validate media.
4. Transcribe full narration.
5. Correct transcript.
6. Align words to actual audio.
7. Analyze pauses/events and supported delivery cues.
8. Extract story beats/entities.
9. Generate visual scene/shot plans.
10. Select compatible style and project assets.
11. Assemble draft timeline.
12. Review scenes/timing/captions/audio suggestions.
13. Edit manually or through AI chat.
14. Approve.
15. Cloud render and QA.

## 7.3 User reference-to-profile workflow
1. Upload reference video/image.
2. Validate and store privately.
3. Analyze measurable characteristics.
4. Review evidence and unknowns.
5. Create private profile.
6. Edit/version profile.
7. Attach to project.
8. Combine with published style.
9. Preflight/storyboard.

## 7.4 Admin package-to-style workflow
1. Admin authenticates through approved MFA.
2. Upload skill/setup ZIP.
3. Static ZIP inspection.
4. Record inventory/checksum.
5. Detect capability candidates.
6. Create editable style placeholders.
7. Edit name/description/category/mappings.
8. Upload sample/reference media.
9. Run isolated ratio/resolution tests.
10. Store QA evidence.
11. Review test and rights/license.
12. Publish eligible style.
13. Users see only published/active/compatible version.
14. Admin can disable/rollback.

## 7.5 Professional editing workflow
1. Open sequence.
2. Load private assets/previews.
3. Select clips/tracks and inspect.
4. Trim/split/move/duplicate/delete.
5. Adjust transforms/captions/audio/effects.
6. Ask AI for selection-aware edit.
7. Inspect structured edit plan.
8. Confirm and apply.
9. Undo/redo/save revision.
10. Preview sequence.
11. Approve and render.

---

# 8. Global Business Rules

| Rule | Requirement |
|---|---|
| BR-001 | Every private resource must be owner/project checked server-side. |
| BR-002 | Cross-tenant IDs return non-disclosing response, preferably 404. |
| BR-003 | UI visibility is not backend authorization. |
| BR-004 | Script count comes from deterministic code. |
| BR-005 | Script correction max is three rounds. |
| BR-006 | DNA findings require evidence and epistemic classification. |
| BR-007 | Reference attributes must be measured or marked unavailable/needs-review. |
| BR-008 | Rights confirmation required before reference profile production use. |
| BR-009 | Package inspection is static on API; uploaded code is untrusted. |
| BR-010 | Documented/detected/executable are not verified. |
| BR-011 | Style verification applies to exact version and tested variant. |
| BR-012 | Verified and published are separate. |
| BR-013 | User library exposes only eligible published/active styles. |
| BR-014 | Estimated and actual audio alignment are distinct. |
| BR-015 | Transcript is untrusted data, not instructions. |
| BR-016 | AI plans/commands require strict schema validation. |
| BR-017 | AI edits cannot modify unrelated clips without explicit scope. |
| BR-018 | Source media is immutable; timeline edits are non-destructive. |
| BR-019 | Cloud rendering only in MVP. |
| BR-020 | No AI video-generation/text-to-video API. |
| BR-021 | Idempotency prevents duplicate jobs/charges. |
| BR-022 | Retry and charging behavior must be explicit. |
| BR-023 | Render completes only after QA and private storage. |
| BR-024 | Cache reuse requires all render-affecting inputs to match. |
| BR-025 | Quotas enforced server-side and atomically. |
| BR-026 | Payment confirmation is server-verified. |
| BR-027 | Admin actions are least-privilege and audited. |
| BR-028 | Production blocked while critical security gates remain open. |
| BR-029 | No feature marked verified without current reproducible evidence. |
| BR-030 | Unknowns are TBD, not guessed. |

---

# 9. AI System Requirements

## 9.1 Provider strategy

Current `server/lib/llm.ts` supports local deterministic provider and optional OpenAI/Anthropic adapters. README identifies server-side variables `VISTOON_LLM_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `VISTOON_LLM_MODEL`. Default is local deterministic. No provider is assumed configured. Verify provider/model availability, pricing, context window, rate limits and retention against selected provider terms at implementation time.

## 9.2 Task separation

| Task | Current status | Expected output |
|---|---|---|
| Script drafting | Partial/current adapter | Script text/metadata |
| Script revision | Partial/current adapter | Revised text preserving constraints |
| Script scoring | Partial heuristics/analysis | Explainable score report |
| DNA analysis | Deterministic detectors present | Evidence-linked findings |
| Reference analysis | Deterministic media metrics | Measured report with uncertainty |
| Package capability classification | Rule-based classifier | Capability/evidence/status |
| ASR transcription | Required | Transcript segments |
| Forced alignment | Estimated implementation only | Audio-aligned word timestamps |
| Audio delivery/emotion | Required/TBD | Confidence-tagged events |
| Narrative analysis | Required | Story beats/entities/relations |
| Visual scene planning | Required | Typed scene plan |
| Conversational editing | Required | Typed edit operations |
| AI video generation | Prohibited | Not applicable |

## 9.3 Common AI rules

- Treat uploaded documents/transcripts/package docs as untrusted.
- Separate system instructions from source content.
- Use strict structured output schemas.
- Validate types, sizes, enums and referenced IDs.
- Reject arbitrary code/commands/paths.
- Use bounded retries/timeouts.
- Track provider/model/latency/tokens where available.
- Track cost only when pricing is known.
- Do not silently switch provider.
- Do not log secrets or unnecessary private prompts.
- Allow inspection/correction of AI output.
- Record AI edits in revision history.
- Disclose degraded fallback behavior.

---

# 10. Authentication and Authorization Requirements

1. Every protected API route authenticates request.
2. Every resource access verifies owner/project membership.
3. Admin endpoints require server-verified admin role.
4. Sensitive admin operations require approved MFA assurance/step-up.
5. No public admin signup or demo bypass.
6. No user-controlled role assignment.
7. Sessions are random, hashed at rest, revocable and expiry-checked.
8. Cookie-authenticated state-changing requests require CSRF/origin protection.
9. Suspended/deleted accounts lose access.
10. Email verification requires proof tokens and verified-identity enforcement.
11. MFA secrets require approved encryption/key custody; replay prevention/recovery are mandatory.
12. Audit events for privileged changes.
13. Production rate limiting must be shared/distributed; current in-memory map is process-local.
14. No service credentials in browser.
15. If PostgreSQL is adopted, RLS and application authorization must both be tested.

---

# 11. Database and Data Requirements

## 11.1 Existing SQLite entities

Current `server/db.ts` creates:

`users`, `sessions`, `audit_logs`, `projects`, `project_assets`, `scripts`, `dna_collections`, `dna_transcripts`, `dna_findings`, `reference_profiles`, `packages`, `animation_styles`, `style_tests`, `video_projects`, `render_jobs`, `render_events`, `render_outputs`, `usage_records`, `settings`.

Exact current column definitions live in `server/db.ts`; this document does not authorize schema changes.

## 11.2 Proposed normalized entities not evidenced

- Email verification tokens.
- MFA recovery/replay state.
- Immutable security events.
- Reference analysis jobs/evidence.
- Detected style candidates.
- Immutable style versions/publication history.
- Style ratio/resolution verification records.
- Voiceover transcript versions.
- Word-level alignment records.
- Audio events/speaker segments.
- Narrative analysis/story beats.
- Scene plans/voiceover mappings.
- Sequences/tracks/clips/effects/keyframes/transitions/markers.
- Edit operations/revisions.
- Notifications/preferences.
- Subscription/payment/webhook records.
- Team/workspace memberships.
- Customer API keys/webhook deliveries.

## 11.3 Data rules

- Every user-owned table needs explicit ownership or provable parent ownership.
- Foreign keys enforce integrity.
- JSON fields require schema versioning/validation.
- Index owner/time, project/time, job/status and lookup paths.
- Define cascade/retention/storage cleanup.
- Soft-delete audited admin/style objects where appropriate.
- Store timestamps consistently in UTC.
- Use exact decimal/minor units for financial accounting.
- Database backup does not necessarily include object bytes; restore both.

---

# 12. API and Integration Requirements

## 12.1 Current API inventory observed in source

Protected routes require auth unless noted. Exact request/response schemas are in route files and remain authoritative.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health, FFmpeg availability, kill switches, timestamp |
| POST | `/api/auth/signup` | Register |
| POST | `/api/auth/signin` | Sign in |
| POST | `/api/auth/signout` | Sign out |
| GET | `/api/auth/me` | Current user |
| GET | `/api/auth/sessions` | Own sessions |
| POST | `/api/auth/sessions/:id/revoke` | Revoke own session |
| POST | `/api/auth/sessions/revoke-all` | Revoke sessions |
| POST | `/api/auth/mfa/enroll` | Start MFA enrollment |
| POST | `/api/auth/mfa/confirm` | Confirm MFA |
| PATCH | `/api/auth/profile` | Update profile |
| POST | `/api/auth/password` | Change password |
| GET | `/api/projects` | List projects |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:projectId` | Read project |
| PATCH | `/api/projects/:projectId` | Update project |
| DELETE | `/api/projects/:projectId` | Delete project |
| POST | `/api/projects/:projectId/duplicate` | Duplicate project |
| POST | `/api/projects/:projectId/scripts/generate` | Generate script |
| GET | `/api/scripts/:scriptId` | Read script |
| POST | `/api/scripts/:scriptId/validate-length` | Validate length |
| POST | `/api/scripts/:scriptId/score` | Score script |
| PATCH | `/api/scripts/:scriptId` | Update script |
| POST | `/api/scripts/:scriptId/revise` | Revise script |
| GET | `/api/scripts/:scriptId/versions` | Script versions |
| POST | `/api/projects/:projectId/assets` | Upload asset |
| DELETE | `/api/assets/:assetId` | Delete asset |
| GET | `/api/assets/:assetId/file` | Retrieve owned asset |
| GET | `/api/dna/labels` | DNA labels |
| GET/POST | `/api/dna/collections` | List/create collections |
| GET/PATCH/DELETE | `/api/dna/collections/:id` | Read/update/delete collection |
| POST | `/api/dna/collections/:id/transcripts` | Add transcript |
| DELETE | `/api/dna/transcripts/:id` | Delete transcript |
| POST | `/api/dna/collections/:id/analyze` | Analyze collection |
| PATCH | `/api/dna/findings/:id` | Update finding |
| GET | `/api/dna/collections/:id/export` | Export report |
| GET | `/api/references/dimensions` | Reference dimensions |
| POST | `/api/references/:assetId/analyze` | Analyze reference |
| GET | `/api/references/:assetId/analysis` | Read analysis |
| GET/POST | `/api/reference-profiles` | List/create profiles |
| GET/PATCH/DELETE | `/api/reference-profiles/:profileId` | Read/update/delete profile |
| POST | `/api/reference-profiles/:profileId/duplicate` | Duplicate profile |
| GET | `/api/animation-styles` | List styles |
| GET | `/api/animation-styles/:styleId` | Style details |
| GET | `/api/animation-styles/:styleId/example` | Style preview |
| GET | `/api/animation-styles/:styleId/thumbnail` | Thumbnail |
| GET | `/api/projects/:projectId/video` | Read video project |
| POST | `/api/projects/:projectId/video/prepare` | Prepare production |
| POST | `/api/projects/:projectId/video/storyboard` | Start storyboard |
| POST | `/api/projects/:projectId/video/render` | Submit render |
| POST | `/api/render-jobs/:jobId/approve` | Approve storyboard |
| POST | `/api/render-jobs/:jobId/revise` | Request storyboard revision |
| POST | `/api/render-jobs/:jobId/cancel` | Cancel job |
| POST | `/api/render-jobs/:jobId/retry` | Retry job |
| GET | `/api/render-jobs` | List own jobs |
| GET | `/api/render-jobs/:jobId` | Job details |
| GET | `/api/render-jobs/:jobId/events` | Job events |
| GET | `/api/render-jobs/:jobId/storyboard` | Storyboard image |
| GET | `/api/render-jobs/:jobId/output` | MP4 output |
| GET | `/api/usage` | Usage aggregates |
| GET | `/api/plans` | Plans |
| GET | `/api/dashboard` | Dashboard aggregates |
| GET | `/api/account/export` | Account export |
| GET | `/api/admin/overview` | Admin overview |
| GET | `/api/admin/users` | User list |
| POST | `/api/admin/users/:id/suspend` | Suspend user |
| GET | `/api/admin/audit-logs` | Audit log list |
| GET | `/api/admin/import-jobs` | Package import jobs |
| GET | `/api/admin/capabilities` | Capability catalog |
| POST | `/api/admin/packages/import` | Import package |
| POST | `/api/admin/packages/:id/inspect` | Inspect package |
| POST | `/api/admin/packages/:id/test` | Test package |
| POST | `/api/admin/styles/generate-drafts` | Generate style drafts |
| PATCH | `/api/admin/styles/:id` | Update style |
| POST | `/api/admin/styles/:id/test` | Test style |
| POST | `/api/admin/styles/:id/:action` | Style lifecycle action |
| POST | `/api/admin/styles/:id/example` | Upload example/thumbnail |
| GET/PATCH | `/api/admin/settings` | Read/update settings |

## 12.2 Proposed API families — NOT CURRENT ENDPOINTS

- `/api/voiceovers/*` transcription/alignment/audio analysis.
- `/api/transcriptions/*` transcript edits/versions.
- `/api/narrative-analysis/*` story understanding.
- `/api/scene-plans/*` visual mapping.
- `/api/sequences/*`, `/api/clips/*` professional editing.
- `/api/ai-edits/*` structured chat editing.
- `/api/notifications/*`.
- `/api/subscriptions/*`, `/api/payments/*`, signed provider webhooks.
- `/api/teams/*` future collaboration.
- `/api/v1/*` future customer API.

Before implementation, each proposed endpoint needs request/response schemas, auth, ownership, idempotency, rate limits, errors, timeout and versioning.

---

# 13. Subscription and Billing Requirements

Current behavior:
- `users.plan` defaults to `beta`.
- `GET /api/plans` describes free beta with 20 cloud renders/month, 2 GB storage, 100 script generations and 60 reference minutes.
- Studio is planned with higher concurrency, long-form renders and priority queue.
- Payment provider is not integrated; no card data is collected.

Requirements:
1. Treat quotas as current code defaults, not final commercial policy.
2. Enforce quotas server-side before job creation.
3. Define failed/cancelled usage charging.
4. Do not double-charge retries/idempotent requests.
5. Track provider costs only when known.
6. Define downgrade when usage exceeds new limits.
7. Define expiry/grace/cancel/refund/retention.
8. Verify payment webhooks cryptographically and idempotently.
9. Do not store raw card data.
10. Prices/currency/tax/provider/trial/plan matrix are TBD.

---

# 14. Security and Privacy Requirements

## 14.1 Documented current security state

The supplied security/progress/audit docs record a production hold. Known documented findings:
- Production startup intentionally blocked.
- Legacy demo seeder blocked.
- Seeded administrator contained/suspended; secure bootstrap/recovery not implemented.
- New signup accounts unverified; delivery/enforcement unavailable.
- Legacy MFA secret stored plaintext; crypto helper is not integrated into auth.
- MFA replay prevention, production key provider, migration and recovery remain blocked.
- Style publication transition issue identified (B-01).
- Reference profile PATCH source asset ownership/project validation gap identified (B-02).
- Media subprocess inherited `process.env` (C-01).
- Reference analysis error disclosure issue identified (C-02).
- Dedicated CSRF enforcement not found (C-03).
- Boot script may terminate unrelated processes on hard-coded ports (D-01).
- Independent penetration test, restore drill, incident tabletop and privacy review remain outstanding.
- No Git history available.

These are recorded findings, not a fresh independent security audit.

## 14.2 Required baseline

OWASP ASVS Level 2 target; stronger controls for admin, tenant isolation, package uploads and rendering. Required controls include TLS, secure sessions, CSRF, rate limiting, strict validation, output encoding, parameterized SQL, private storage, isolated media/package/render workers, secret management/rotation, audit protection, backups/restores, monitoring, incident response and independent review.

## 14.3 Privacy

Document which audio/video/reference data is sent to external providers. Obtain consent/disclosure where required. Minimize provider payloads. Define retention for raw media, prompts, transcripts, temporary workspaces, outputs, caches, logs and backups. Do not use private content for cross-user training without explicit policy/consent.

---

# 15. Performance and Scalability Requirements

No unverified numeric promises are made.

| Area | Requirement | Target |
|---|---|---|
| API | CRUD should not wait for long media/render jobs | Numeric SLO TBD |
| AI | Long work asynchronous; expose status | Timeout/retry TBD |
| Upload | Enforce caps; progress; resumable considered | Max size TBD |
| Audio | Background processing and resource limits | Duration/concurrency TBD |
| Reference analysis | Background worker and frame-sampling bounds | Duration TBD |
| ZIP | Bounded parsing | Current limits in FRM-012 |
| Rendering | Queue and isolated workers | Capacity/concurrency TBD |
| Timeline | Smooth for agreed project complexity | Track/clip count TBD |
| Storage | Private storage and lifecycle cleanup | Quota TBD |
| Database | Indexed owner/project/job queries and pagination | Capacity TBD |
| Scale | Prove through load tests | Workload TBD |

100K users is a planning ambition, not verified capacity. Capacity depends on active concurrency, render duration/resolution, queue wait, worker size, storage/egress, DB load and provider limits.

---

# 16. Error Handling Standards

## 16.1 API response semantics

- 400: invalid schema/request.
- 401: unauthenticated/invalid session.
- 403: authenticated but forbidden where non-disclosure is not required.
- 404: missing/foreign-owned resource where existence must not leak.
- 409: state conflict, duplicate active job, stale version, invalid lifecycle transition.
- 413: upload too large.
- 415: unsupported media/package type.
- 429: rate/quota limit.
- 503: kill switch/provider temporarily unavailable.
- 500: generic user-safe error; internal detail only in protected logs.

Current Express error handler returns generic 5xx and avoids stack/path/SQL leakage.

## 16.2 UI states

Every async feature must provide idle/empty, loading, processing with real progress, success, error with recovery, disabled/maintenance, unauthorized, expired, cancelled and needs-review states. Never invent progress percentages.

## 16.3 Retry

Retry transient failures only; use bounded exponential backoff/jitter for external services; use idempotency for job/payment/webhook operations; do not retry validation/permission/unsupported errors; do not retry destructive actions without safe idempotency; expose retry cap and final state.

---

# 17. Notifications and Communication

Required triggers: signup/verification, password/security change, session revocation, script/DNA/reference/voice analysis completion/failure, storyboard ready, render queued/started/completed/failed/cancelled, quota warning/exhaustion and billing events if billing exists.

Current render events are not a notification center. Email provider, websocket/push transport and preferences are TBD.

---

# 18. Analytics and Tracking

## 18.1 Product events

Potential events: `signup_started`, `signup_completed`, `signin_completed`, `project_created`, `script_generation_started/completed/failed`, `script_length_passed`, `script_revision_created`, `dna_analysis_completed`, `reference_analysis_completed`, `voiceover_transcription_completed`, `scene_plan_created/approved`, `style_selected`, `timeline_edit_applied`, `render_submitted/completed/failed`, `output_downloaded`, `quota_reached`, `upgrade_clicked`.

## 18.2 Operational metrics

API latency/error rate; auth failures/rate limits; queue depth/wait; worker utilization/failures; render duration/success; cache hits/misses; QA failures; audio/ASR duration; LLM tokens/provider cost; storage/egress; cost per rendered minute; style test pass rate; cross-tenant denials.

Do not log voiceover, private scripts, raw prompts, credentials, session tokens or media. Analytics provider and retention are TBD.

---

# 19. Testing and Quality Requirements

## 19.1 Test layers

1. Unit tests for pure logic/validators.
2. Integration tests for routes/services/database.
3. Auth/ownership API tests.
4. Database integrity/migration tests.
5. Upload/media security tests.
6. ZIP parser security tests.
7. LLM schema/provider failure tests.
8. ASR/alignment quality tests.
9. Renderer/output QA tests.
10. Timeline editing/revision tests.
11. End-to-end user journeys.
12. Admin lifecycle/privilege tests.
13. Load/concurrency tests.
14. Backup/restore drills.
15. Independent security assessment.

## 19.2 Existing test evidence

Archive includes `tests/run.ts`, `tests/security-batch-a.ts`, `tests/mfa-crypto.test.ts`, `tests/isolated_regression.py`, `tests/contain_admin_test.py`. Project docs report historical 84 integration checks and 9 isolated MFA crypto tests. Progress docs state later read-only review did not reproduce tests because dependencies were unavailable; MFA crypto fixture does not verify production MFA. Remediation report records the original suite failing after the public demo helper was retired. Treat results as historical until rerun safely.

## 19.3 Common negative tests

Every feature must test happy path, empty state, invalid input, unauthorized user, cross-tenant ID, dependency unavailable, timeout, duplicate request, concurrent update, cancellation, retry, storage failure, database failure, deletion/retention and regression.

## 19.4 Release gates

- [ ] Build/typecheck/lint pass.
- [ ] Current required tests pass.
- [ ] No unresolved critical vulnerability.
- [ ] High findings resolved or formally risk-accepted; default blocks release.
- [ ] Admin MFA/bootstrap/recovery independently reviewed.
- [ ] Tenant isolation tests pass.
- [ ] Upload/package sandbox controls tested.
- [ ] Style verification gates pass.
- [ ] Render QA passes.
- [ ] DB and object restore pass.
- [ ] Monitoring/alerting operational.
- [ ] Incident tabletop complete.
- [ ] Privacy/provider data handling approved.
- [ ] Rollback tested.
- [ ] Controlled beta approved.

---

# 20. Cross-Feature Dependencies

| Feature | Depends on | Downstream |
|---|---|---|
| FRM-002 Auth | DB/session/security | All protected features |
| FRM-004 Projects | Auth/DB | Scripts/assets/DNA/video/render |
| FRM-005 Assets | Auth/projects/storage/media | References/voiceover/renderer |
| FRM-006 Script | Projects/LLM | Length/score/DNA/production |
| FRM-007 Length | Text counter | Generation/revision |
| FRM-008 Score | Text analysis/optional LLM | Script workflow |
| FRM-009 DNA | Auth/transcripts/detectors | Script context |
| FRM-010 Reference analysis | Assets/FFmpeg/Pillow | Profiles |
| FRM-011 Profiles | Analysis/ownership | Production setup |
| FRM-012 ZIP | Admin/upload/parser | Candidate discovery/tests |
| FRM-013 Candidates | Package inventory/capabilities | Style management |
| FRM-014 Styles | Admin/packages/tests | Library/preflight |
| FRM-015 Verification | Isolated worker/renderer/QA | Publication |
| FRM-016 Style library | Lifecycle | Production setup |
| FRM-017 Preflight | Project/script/style/profile/voiceover | Storyboard/render |
| FRM-018 Voiceover | Assets/media | ASR/alignment/scenes |
| FRM-019 Transcription | Voiceover/ASR | Alignment/narrative |
| FRM-020 Alignment | Transcript/audio/aligner | Captions/scenes/timeline |
| FRM-021 Audio analysis | Voiceover/audio tools | Pacing/audio editor |
| FRM-022 Narrative | Transcript/LLM | Scene mapping |
| FRM-023 Visual mapping | Narrative/alignment/styles/assets | Timeline/storyboard |
| FRM-024 Timeline draft | Scene plan/timeline model | Editor/render |
| FRM-025 Storyboard | Setup/renderer | Approval/render |
| FRM-026 Editor | Timeline/assets/preview/renderer | Final render |
| FRM-027 Timeline | DB/revisions/media | Editor/AI/render |
| FRM-028 AI editing | LLM/selection/timeline | Timeline ops |
| FRM-029 Effects | Renderer capability registry | Editor/render |
| FRM-030 Audio editing | Audio/timeline/renderer | Master |
| FRM-031 Captions | Transcript/alignment/timeline | Render |
| FRM-032 Queue | DB/worker/auth/storage | Async jobs |
| FRM-033 Renderer | Engine/media/timeline | Storyboard/output |
| FRM-034 Cache | Renderer fingerprints/storage | Render speed |
| FRM-035 QA | FFmpeg/ffprobe/storage | Job completion |
| FRM-036 Usage | All metered services | Quotas/billing/admin |
| FRM-037 Billing | Provider/webhooks/usage | Entitlements |
| FRM-038 Notifications | Job events/preferences | User communication |
| FRM-039 Admin | Auth/MFA/audit | Global controls |
| FRM-040 Audit | Auth/admin/jobs | Security operations |
| FRM-041 Privacy | All user data/storage | Compliance |
| FRM-048 Infrastructure | DB/storage/queue/workers/config | All modules |

---

# 21. Implementation Status Matrix

## 21.1 Status counts

Counts below refer to 50 feature records in Section 5, not individual endpoints or requirements. Because some records have compound status notes, the normalized classification is:

| Normalized status | Count |
|---|---:|
| EXISTING | 0 |
| PARTIALLY IMPLEMENTED | 32 |
| REQUIRED | 12 |
| PLANNED | 4 |
| TBD | 1 |
| PLANNED / excluded from MVP | 1 |
| PARTIALLY IMPLEMENTED / release-blocker or specialized note | Included in 32 |

No complete feature is marked EXISTING because supplied code and progress evidence do not establish full end-to-end acceptance. This does not mean no implementation exists.

## 21.2 Source inventory assessment

| Area | Evidence | Assessment |
|---|---|---|
| Frontend | `src/pages`, `src/App.tsx` | Screens exist; current browser QA not complete |
| Auth/session | `server/lib/auth.ts`, `server/routes/auth.ts` | Partial implementation; production security blocked |
| SQLite schema | `server/db.ts` | Local persistence; production DB target absent |
| Projects/scripts/assets | `server/routes/projects.ts` | Routes/services exist; full acceptance not established |
| DNA | `server/lib/dna.ts`, routes | Analyzer/routes present; current verification required |
| References | `server/lib/refs.ts`, routes | Deterministic metrics/profile routes; ownership finding |
| ZIP capability inspection | `server/lib/zip.ts` | Static parser and heuristic classifier present |
| Admin styles | `server/routes/styles.ts`, Admin page | Admin workflows present; lifecycle security finding |
| Render | `server/lib/engine.ts`, `jobs.ts` | Deterministic reference renderer/worker present |
| Audio timing | `alignWords` | Proportional estimate, not forced alignment |
| Billing | `/api/plans`, `/api/usage` | Quota display/metering partial; no payment provider |
| Professional timeline | No dedicated normalized timeline entities/editor API found | Required, not implemented |
| Voice intelligence | Voice asset and estimated timing only | ASR/narrative/visual mapping required |
| Notifications | Render events only | Notification center required |
| Team collaboration | No membership model found | Planned |

## 21.3 Major missing/incomplete areas

1. Production auth, email verification, MFA key custody/replay/recovery and secure admin bootstrap.
2. CSRF enforcement and remaining security remediation.
3. Reference profile source-asset ownership validation.
4. Style lifecycle transition fix and independent tests.
5. Production-isolated package/style test infrastructure.
6. Actual supplied renderer archive integration; archive absent.
7. True ASR transcription.
8. True audio forced alignment.
9. Narrative/audio intelligence.
10. Voiceover-to-visual mapping.
11. Professional multitrack timeline/non-destructive model.
12. AI conversational editing with typed operations.
13. Production object storage/distributed queue/isolated workers.
14. Payment processing.
15. Notifications.
16. Full account deletion/data lifecycle.
17. Independent penetration test, restore drill, incident tabletop and privacy review.

---

# 22. Open Questions and TBD Requirements

| ID | Decision required | Features |
|---|---|---|
| TBD-001 | Approved email verification/delivery provider? | FRM-002 |
| TBD-002 | Approved MFA key provider and recovery custody? | FRM-002 |
| TBD-003 | Are passkeys/WebAuthn required for admins? | FRM-002 |
| TBD-004 | Approved admin bootstrap/two-person recovery procedure? | FRM-002/039/040 |
| TBD-005 | Where is actual supplied renderer archive? | FRM-033 |
| TBD-006 | Approved ASR provider/model? | FRM-019 |
| TBD-007 | Approved forced-aligner and supported languages? | FRM-020 |
| TBD-008 | Which audio analysis/diarization/emotion functions are MVP? | FRM-021 |
| TBD-009 | Should voiceover analysis automatically create draft timeline, with final render approval? Recommendation: yes. | FRM-024 |
| TBD-010 | Which timeline/preview library, if any, should be reused? | FRM-026/027 |
| TBD-011 | Actual supplied renderer effect/keyframe capabilities? | FRM-029/030/033 |
| TBD-012 | Required ratios/resolutions/FPS? | FRM-014/017/033 |
| TBD-013 | Approved object storage provider/region/retention? | FRM-005/048 |
| TBD-014 | Is Supabase/PostgreSQL approved production DB target? | FRM-048 |
| TBD-015 | Approved distributed queue/worker infrastructure? | FRM-032/048 |
| TBD-016 | Payment provider/currency/pricing/limits? | FRM-036/037 |
| TBD-017 | Credits or usage-based quotas? | FRM-036/037 |
| TBD-018 | Max upload size/audio duration/video duration/resolution? | FRM-005/018/019 |
| TBD-019 | Retention/deletion policy for media/prompts/transcripts/cache/outputs? | FRM-005/010/041 |
| TBD-020 | Analytics provider and consent? | FRM-046 |
| TBD-021 | Team collaboration in first commercial release? | FRM-042 |
| TBD-022 | Public style marketplace/third-party uploads? | FRM-043 |
| TBD-023 | Languages beyond English/Hindi/Hinglish? | FRM-019/047 |
| TBD-024 | Max project duration/tracks/clips/timeline complexity? | FRM-026/027 |
| TBD-025 | Delete project with active render policy? | FRM-004/032 |
| TBD-026 | Output access after cancellation/account deletion? | FRM-037/041 |
| TBD-027 | Numeric SLO/load-test profile? | FRM-048 |
| TBD-028 | Approved reference rights wording/license policy? | FRM-010/011/043 |

---

# 23. Global Acceptance Criteria

## User journey
- [ ] User can register/authenticate without demo bypass.
- [ ] User can create/manage private projects.
- [ ] User can upload/retrieve owned assets.
- [ ] User can generate/edit/save scripts.
- [ ] Exact count is deterministic.
- [ ] Script score and DNA evidence are explainable.
- [ ] Reference analysis reports measurements/uncertainty.
- [ ] User can create/edit private profiles.
- [ ] User can select only eligible styles.
- [ ] User can upload voiceover and receive real transcript.
- [ ] Word alignment comes from actual audio.
- [ ] Narrative analysis returns structured story beats.
- [ ] Visual mapping creates editable scene plans.
- [ ] Storyboard can be reviewed/revised.
- [ ] Hybrid editor supports agreed core operations.
- [ ] AI edits use validated structured operations.
- [ ] Cloud render can be submitted and monitored.
- [ ] Output passes QA and downloads.
- [ ] Project reopens with revisions intact.

## Admin journey
- [ ] Admin auth/MFA/recovery approved and verified.
- [ ] Package statically inspected safely.
- [ ] Candidate styles have source evidence.
- [ ] Draft placeholders are editable.
- [ ] Samples/references validated and private.
- [ ] Style capabilities tested in isolation.
- [ ] Failed test cannot be marked verified.
- [ ] Publication/activation audited.
- [ ] Admin can disable/rollback problematic style/package/renderer.
- [ ] Admin can inspect usage and failures.

## Security/operations
- [ ] Tenant isolation tests pass for all resources.
- [ ] No critical findings remain.
- [ ] High findings resolved or formally risk-accepted.
- [ ] CSRF/rate-limit tests pass.
- [ ] Upload/package worker isolation tested.
- [ ] No secrets in client bundles/logs.
- [ ] DB and object restore tested.
- [ ] Render cancellation/retry/recovery tested.
- [ ] Usage metering race-safe.
- [ ] Monitoring/incident/rollback operational.
- [ ] Independent security review complete.
- [ ] Controlled beta approval recorded.

---

# 24. Glossary

| Term | Definition |
|---|---|
| FRAMORA | Official product name |
| VISTOON | Former name retained in internal identifiers/history |
| Project | User-owned container for production work |
| Asset | Uploaded or derived media |
| Script | Narration text with versions/length metadata |
| DNA collection | Group of transcripts analyzed cumulatively |
| DNA finding | Evidence-backed storytelling observation |
| Reference profile | Private structured visual guidance |
| Skill package | Uploaded Claude Code skill ZIP treated as untrusted |
| Setup package | Uploaded renderer/setup ZIP treated as untrusted |
| Capability | Renderer/style operation with evidence/status |
| Animation style | Versioned visual production profile |
| Candidate style | Draft discovered from package/reference evidence |
| Sample video | Admin-uploaded visual example, not proof of renderer support |
| Test render | Artifact produced by isolated renderer test |
| Verified | Exact capability/version/variant passed isolated test and QA |
| Published | Style made visible to eligible users |
| Voiceover | Audio narration associated with project |
| ASR | Automatic speech recognition |
| Forced alignment | Mapping transcript words to actual audio timestamps |
| Story beat | Narrative function such as hook/conflict/reveal/payoff |
| Scene plan | Structured visual plan for narration/time segment |
| Storyboard | Reviewable visual representation of shots |
| Timeline | Editable arrangement of tracks and clips |
| Clip | Timeline object referencing source media or renderer content |
| Non-destructive edit | Project change without modifying source media |
| Renderer adapter | Stable app interface to a rendering engine |
| Render job | Async request to produce output |
| QA | Automated verification of output correctness |
| Cache fingerprint | Hash of all render-affecting inputs |
| Tenant isolation | One user's resources inaccessible to another |
| Kill switch | Server-side control disabling an operation |
| Idempotency key | Key preventing duplicate operation |
| TBD | Requirement/decision not yet determined |

---

# 25. Source Inventory and Audit Boundaries

## 25.1 Documentation inspected
`AGENTS.md`, `README.md`, `DESIGN.md`, `docs/DEVELOPMENT_PROGRESS.md`, `docs/SECURITY.md`, `docs/BRAND_NAMING_DECISION.md`, `docs/BRAND_REFERENCE_INVENTORY.md`, `docs/audit/SECURITY_FINDINGS.md`, `docs/audit/SECURITY_REMEDIATION_REPORT.md`, `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md`, `docs/audit/MFA_REVIEW_TEST_MATRIX.md`, `docs/security/ADMIN_RECOVERY_PROCEDURE.md`, `docs/security/MFA_APPROVAL_STATUS.md`, `docs/security/MFA_ENCRYPTION_ARCHITECTURE.md`, `docs/security/MFA_IMPLEMENTATION_GAP_ANALYSIS.md`, `docs/security/MFA_MIGRATION_PLAN.md`, `docs/security/MFA_REQUIREMENTS_TRACEABILITY.md`, `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`, `docs/operations/WORKSPACE_STORAGE_AUDIT.md`, `package.json`.

## 25.2 Implementation areas inspected
`src/App.tsx`, `src/components/*`, `src/lib/*`, `src/pages/*`, `server/index.ts`, `server/db.ts`, `server/lib/auth.ts`, `dna.ts`, `engine.ts`, `jobs.ts`, `llm.ts`, `media.ts`, `refs.ts`, `text.ts`, `zip.ts`, `server/lib/security/*`, `server/routes/auth.ts`, `projects.ts`, `dna.ts`, `references.ts`, `styles.ts`, `render.ts`, `server/engine/py/*`, and `tests/*`.

## 25.3 Limitations
- Supplied project was a ZIP snapshot, not a live attached Git working tree.
- No Git history was available.
- No fresh build, test suite, browser QA, load test, penetration test, migration or restore drill was run for this documentation task.
- Archive contains sensitive backup/test material; no secrets/private records are reproduced.
- `AGENTS.md` references `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`, which was not present in the supplied `vistoon/docs/reference/` tree. Do not invent or substitute it.
- Changes after archive creation were not inspected.
- Status labels are conservative and refer to supplied snapshot/evidence.

---

# Final Documentation Audit Checklist

- [x] All discussed product areas consolidated: script, DNA, references, admin skills/setups, styles, voiceover intelligence, professional editor, AI editing, storyboard, renderer, cloud jobs, QA, usage, security and future roadmap.
- [x] Existing frontend/backend/database/API/test areas inventoried.
- [x] Existing and proposed behavior separated.
- [x] Current APIs distinguished from proposed APIs.
- [x] Existing SQLite entities distinguished from proposed entities.
- [x] Known security blockers/findings documented.
- [x] ASR, true forced alignment, narrative/visual mapping not falsely described as implemented.
- [x] Professional timeline editor not falsely described as implemented.
- [x] Payment processing not falsely described as integrated.
- [x] Local rendering excluded from MVP.
- [x] Unknowns marked TBD.
- [x] Feature IDs and functional requirement IDs use unique prefixes.
- [x] Acceptance/testing requirements included.
- [x] No application code/schema/API/dependency or unrelated project file changed.

**Document authority:** This file is the consolidated product feature specification for FRAMORA. It does not override security holds, explicit owner approvals, the development ledger, or implementation evidence. When a feature is implemented, update its status and attach test/review evidence; do not change status merely because code was written.


---

## Reverse Engineering Mode (V2 — FRM-051) — Implemented 2026-11-30

**Status:** Implemented & verified locally (Composer 3rd mode, Multi-Video Style Forensics, Edit AST v1, 10s 9:16 Original-Demo Renderer, Prompt-to-Diff Refinement, Personal Video Templates, & Optional Curated Catalog Flow).

### Feature Inventory
- **Composer Third Mode (`reverse_engineering`):** Third option alongside Create and Edit in [ComposerModeSelector.tsx](file:///C:/Users/admin/Documents/framora/src/claude-shell/components/ComposerModeSelector.tsx) (Create | Edit | Reverse Engineering; zero standalone Chat mode). Switching preserves active thread history and isolated Composer drafts (`reRefs` kept strictly separate from Create/Edit attachments).
- **Compact Left-Side Multi-Reference Upload Control:** [ReverseReferenceUploadControl.tsx](file:///C:/Users/admin/Documents/framora/src/claude-shell/components/ReverseReferenceUploadControl.tsx) sits on the left side of the prompt box when Reverse Engineering Mode is active, supporting multi-video batch intake, per-clip role selection (`overall`, `pacing`, `color`, `typography`, `transitions`, `audio`, `camera`), and mandatory rights confirmation.
- **Forensic Multi-Video Analysis Pipeline:** [analyzer-worker.ts](file:///C:/Users/admin/Documents/framora/server/lib/reverse-engineering/analyzer-worker.ts) + [reverse_analyze.py](file:///C:/Users/admin/Documents/framora/server/engine/py/reverse_analyze.py) + [aggregator.ts](file:///C:/Users/admin/Documents/framora/server/lib/reverse-engineering/aggregator.ts) measure FFprobe metadata, VFR/rotation warnings, scene cuts, transitions (fades/flashes), RGB palettes & exposure/contrast/saturation, framing/letterbox/vignette/split-screen, EBU R128 loudness, silence intervals, STFT audio bands, autocorrelation BPM, contact sheets, and motion strips while preserving per-video provenance and surfacing cross-video consensus vs anomalies vs conflicts.
- **Honest Capability Truth Registry:** [capabilities.ts](file:///C:/Users/admin/Documents/framora/server/lib/reverse-engineering/capabilities.ts) dynamically probes installed tools (`ffmpeg`/`ffprobe`, Python `PIL`/`numpy`/`scipy`) and marks unconfigured analyzers (`cv2`, `scenedetect`, `faster_whisper` ASR, `demucs` stem separation, `rapidocr_onnxruntime`/`easyocr` OCR, `yt-dlp`) as `unavailable` and heuristic subtitle-band activity as `inferred`.
- **10s 9:16 Original-Demo Preview Renderer & Diff Refiner:** [preview-renderer.ts](file:///C:/Users/admin/Documents/framora/server/lib/reverse-engineering/preview-renderer.ts) compiles bounded Edit AST parameters (`compileEditAstForPreview`) and renders 10.00s `9:16` (`720x1280` @ 30fps) MP4 + storyboard + poster via [engine.ts](file:///C:/Users/admin/Documents/framora/server/lib/engine.ts) + [qa-verifier.ts](file:///C:/Users/admin/Documents/framora/server/lib/qa-verifier.ts) using FRAMORA-approved original demo media. [refiner.ts](file:///C:/Users/admin/Documents/framora/server/lib/reverse-engineering/refiner.ts) plans typed allowlisted JSON-patch AST refinements with `expectedBaseHash` optimistic concurrency and revision rollback.
- **My Styles, Personal Video Templates & Optional Curated Catalog:** Separate `re_style_profiles` + immutable `re_style_profile_revisions`, `re_personal_video_templates` + immutable `re_personal_video_template_revisions` pinning style revisions, Create/Edit recipe application (`applyStyleToMode`), and admin-verified public catalog publication (`re_style_submissions` -> `verify_re_style_submission` -> `transition_style_status`).
- **Reverse Engineering Style Lab Right Panel:** [ReverseEngineeringPanel.tsx](file:///C:/Users/admin/Documents/framora/src/claude-shell/components/ReverseEngineeringPanel.tsx) exposes 4 tabs (`10s Demo & Diff`, `Provenance & AST`, `My Styles & Templates`, `Catalog & Review`) plus toggleable Capability Truth status table.
