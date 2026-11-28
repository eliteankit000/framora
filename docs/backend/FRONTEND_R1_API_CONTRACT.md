# FRAMORA — Frontend <-> Backend R1 Render & Storage API Contract

**Target Consumer:** Frontend Workstream (`src/pages/VideoStudio.tsx`, upload hooks, render timeline views)  
**Backend Status:** R1 Backend implementation complete; cloud rendering stays gated (`503 CLOUD_RENDER_UNAVAILABLE`) until DB Migration `018` + container/Redis/object-storage readiness pass.

---

## 1. Error Envelope Standard

Every error response includes:
```json
{
  "error": "Human-safe message (never leaks stack traces or SQL)",
  "code": "MACHINE_READABLE_ERROR_CODE",
  "requestId": "x-request-id-correlation-uuid"
}
```
Key HTTP codes:
- `400`: Invalid payload (`VALIDATION_ERROR`), missing `Idempotency-Key` (`IDEMPOTENCY_KEY_REQUIRED`), corrupt/spoofed upload.
- `402`: Insufficient credit balance (`INSUFFICIENT_CREDITS` with `{ required, available }`).
- `403`: Verified email required, forbidden role, or unsigned asset download.
- `404`: Resource not found or unauthorized (cross-tenant).
- `409`: Unapproved/stale/draft plan (`PLAN_STAGE_NOT_FINAL`, `LEGACY_PLAN_INELIGIBLE`), hash mismatch (`PLAN_HASH_MISMATCH`), `autoApprove` blocked (`AUTO_APPROVE_PROHIBITED`), idempotency key conflict (`IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`), active job conflict (`ACTIVE_RENDER_JOB_EXISTS`).
- `410`: Expired upload ticket (`upload-chunk` / `confirm-upload`).
- `422`: Malware scan rejected upload.
- `503`: Cloud rendering unavailable (`CLOUD_RENDER_UNAVAILABLE`), malware scanner unavailable, or uploads disabled.

---

## 2. Canonical Video Production & Render Flow

### Step A — Prepare Setup Draft
`POST /api/projects/:projectId/video/prepare`
- Body: `{ scriptId, styleId, referenceProfileId?, voiceoverAssetId?, aspectRatio?, resolution? }`
- Always resets `video_projects.auto_approve = FALSE`.
- Creates immutable `plan_revisions` row with `revision_stage = "setup_draft"`, `plan_schema_version = 2`.
- Response (`200`): `{ videoProject, plan, revision }`. Use `revision.id` and `revision.content_hash`.

### Step B — Generate Storyboard Preview
`POST /api/projects/:projectId/video/storyboard`
- Optional recommended header: `Idempotency-Key: <uuid>`
- Body (**strict**): `{ planRevisionId, contentHash }` (`autoApprove` is **rejected with `409`**).
- Response (`202` new / `200` duplicate): `{ deduplicated, job }`.
- Poll `GET /api/render-jobs/:jobId` until `job.status === "storyboard_ready"` and view preview at `GET /api/render-jobs/:jobId/storyboard`.

### Step C — Publish Final Storyboard Revision
`POST /api/projects/:projectId/video/publish-storyboard`
- Body: `{ storyboardJobId }`
- Verifies deterministic timeline checksum, storyboard sheet checksum, and renderer contract from the completed storyboard job, creating an immutable `revision_stage = "final_storyboard"` (`plan_schema_version = 2`) revision.
- Response (`200`): `{ plan, revision }`.

### Step D — Explicit User Approval of Exact Revision + Hash
`POST /api/projects/:projectId/video/approve`
- Body: `{ planRevisionId, contentHash, note? }`
- Rejects `setup_draft` or `< v2` revisions (`409`).
- Response (`200`): `{ approval, approvedRevisionId, approvedPlanHash }`.

### Step E — Submit Cloud Render (Strict Idempotency Required)
`POST /api/projects/:projectId/video/render`
- **REQUIRED Header:** `Idempotency-Key: <4..128 chars>` (generate per submit intent and reuse on network retries!).
- **REQUIRED Body:** `{ planRevisionId, contentHash, storyboardJobId? }` (`autoApprove` is **rejected with `409`**).
- Behavior:
  - New key -> reserves credits atomically + queues outbox -> `202 Accepted { deduplicated: false, job }`
  - Identical retry with same key + identical payload -> `200 OK { deduplicated: true, job }`
  - Same key + changed payload -> `409 Conflict (IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD)`
  - Different key while another render is active on the project -> `409 Conflict (ACTIVE_RENDER_JOB_EXISTS)`

### Removed / Changed Job Actions (`VideoStudio.tsx` Migration Notes)
- **`POST /api/render-jobs/:jobId/approve`:** Legacy `auto_approve=1` bypass is permanently removed and returns `409 EXPLICIT_PLAN_APPROVAL_REQUIRED`. Always use `POST /api/projects/:projectId/video/approve` instead.
- **`POST /api/render-jobs/:jobId/revise`:** Cancels any active job, releases reserved credits, and creates a new `setup_draft` revision (`200 { supersededJobId, plan, revision }`).
- **`POST /api/render-jobs/:jobId/retry`:** Never mutates failed/cancelled jobs in-place. Returns `202 { job, retriedFromJobId }` with a **new** `job.id`; the UI should navigate/select `res.job.id`.
- **`POST /api/render-jobs/:jobId/cancel`:** Atomically cancels and releases unused credit reservations.

---

## 3. Durable Upload Workflow
1. `POST /api/storage/upload-intent` -> `201 { ticketId, assetId, chunkSize, partUrls, uploadUrl, statusUrl, confirmUrl, expiresAt }`.
2. `PUT /api/storage/upload-chunk/:ticketId` -> `200 { receivedBytes, expectedSize, complete }`. Resumable across API restarts (`GET /api/storage/upload-status/:ticketId`).
3. `POST /api/storage/confirm-upload/:ticketId` -> `201 { asset }` (magic-byte + malware verified + queued for worker probe).
