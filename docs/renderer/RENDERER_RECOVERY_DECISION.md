# FRAMORA — Consolidated Renderer Recovery Decision (`FR-RENDERER-RECOVERY-001`)

**Operation ID:** `FR-RENDERER-RECOVERY-001`  
**Decision Date:** 2026-11-28  
**Selected Final Engineering Decision:** **`RESULT C — EXISTING RENDERER IS INCOMPLETE`**  
**Production Cloud Render Gate:** Remains **`BLOCKED`** (`CLOUD_RENDER_WORKER_CONFIGURED = false` in `server/lib/render-capability.ts:2`)

---

## 1. Executive Decision Rationale

After full source, archive, security, requirement, and test verification, the evidence establishes **`RESULT C — EXISTING RENDERER IS INCOMPLETE`**:

1. **Why NOT Result A (`EXISTING RENDERER IS SUFFICIENT`):**
   - The bundled `vistoon-demo-kit@0.1.0` (`engine.ts` + `render_shots.py`) only draws static single-frame Pillow text cards per shot, uses proportional character-weight `alignWords` (`REQ-BE-19` unimplemented), decimal-second `compileTimeline` (`REQ-BE-30` partial), a 110 Hz sine bed (`mixAudio`), lacks `freezedetect` in production QA, and cannot render the 13 motion styles in `animationStyles.ts` or forced-aligned captions.
   - Its worker/sandbox path is incomplete: `worker.ts` BullMQ handler only logs job IDs, `jobs.ts` uses local disk instead of `StorageProvider` and bypasses `sandbox-runner.ts`, and `Dockerfile.sandbox` + `sandbox-runner.ts` Tier-A CLI flags do not match `render_shots.py`.
2. **Why NOT Result B (`ORIGINAL ARTIFACT IS REQUIRED`):**
   - Forensic inspection of the Recycle Bin and Claude-3p outputs proved that **`studio-kit.zip`** (`$RZ98RXR\studio-kit.zip`, SHA-256 `9c6959c74de127a14f61217dc09a7cb828132f1596a3b404d62b539f5f5454b2`, mtime `2026-11-01`) **is a 5-file scaffold stub + `remotion` `node_modules/`**, corroborated by historical archive `VISTOON-main/docs/01-renderer-inventory.md` confirming four separate kits were uploaded instead of one monolithic `studio-kit.zip`. Requiring recovery of a non-existent complete `studio-kit.zip` would stall indefinitely.
3. **Why NOT Result D (`REQUIREMENTS ARE INSUFFICIENT OR CONFLICTING`) as primary:**
   - Although `CONF-005`, `VP-002`, `VP-003`, `VP-008`, `VP-017`, and `Gap G1` require an explicit owner product/licensing choice before implementation, the codebase already contains concrete renderer components and verifiable integration defects documented cleanly here.
4. **Why NOT Result E (`SECURITY BLOCKER`) as primary:**
   - `CLOUD_RENDER_WORKER_CONFIGURED = false` and `isProd` startup guards keep unsafe rendering fail-closed today. However, **critical/high security findings (`SEC-REN-01`..`SEC-REN-06`) MUST be fixed alongside renderer completion before ever enabling `CLOUD_RENDER_WORKER_CONFIGURED = true` or `NODE_ENV = production`**.

---

## 2. Recoverable Approved Local Sources & Owner-Selectable Forward Paths

No code was changed, replaced, or executed from untrusted archives in this operation. Once authorized by the owner, two concrete, non-AI-video recovery paths exist using already-discovered owner artifacts:

### Option C1 (Recommended for Configuration B & Zero Remotion License Risk): Deterministic `@napi-rs/canvas` 2D Animation + Python Audio/QA Recovery
- **Source Candidate:** Owner's local [2d-animation-production-studio.zip](file:///C:/$Recycle.Bin/S-1-5-21-2046048587-882876777-2653609343-1001/$RHSBO5F.zip) (`sha256: 5ee83e6fa49a7a5359f80ccd21c2bc7df46c69d488912cb73ec49c91a2e72c95`, `4,238,264` B; license: `Proprietary - user-owned project assets`, Poppins OFL 1.1 fonts).
- **Capabilities Recovered:** Deterministic Node `@napi-rs/canvas` (`1.0.13`) vector character/background/camera/overlay/effect frame renderer piped raw RGBA to FFmpeg (`render_frames.js` + `render_video.py`), `faster-whisper`/`whisper`/`vosk` forced word alignment (`align_voiceover.py`), procedural/mixed audio mastering (`mix_audio.py`), and `ffprobe -print_format json` + `blackdetect` + `freezedetect` + `ebur128` QA (`validate_render.py`).
- **Operational Fit:** Requires **zero Chromium browser** and **zero Remotion commercial SaaS license**; fits cleanly within Hetzner CX32 (`worker` 2048M RAM) concurrency budgets.

### Option C2 (Alternative If Remotion Composition System Is Required): Remotion Skill Recovery
- **Source Candidates:** `what-if-animation` (`@remotion/* 4.0.530`, `~/.claude/skills/what-if-studio/`, `$RSYDHLF/what-if-animation-main (1).zip`, `sha256: cd2ad845...`) or `reel-studio-kit-fixed.zip` (`@remotion/* 4.0.538`, `$RUCXHTG.zip`, `sha256: d45a1273...`, MIT templates).
- **Mandatory Gates:** Owner must obtain/confirm a valid Remotion commercial company license (`Gap G1`), remove runtime ElevenLabs dependency or wire metered server adapter (`REQ-BE-18`), add headless Chromium to sandbox container, and benchmark CX32 `2048M` RAM contention alongside ClamAV.

### Minimum Mandatory Engineering Scope Regardless of Option C1/C2 (Pending Separate Owner Authorization)
1. Resolve `SEC-REN-01`: Align `Dockerfile.sandbox` + `sandbox-runner.ts` CLI contract and route all production renders (`jobs.ts`) through disposable hardened containers (`docker-compose.prod.yml` worker-to-sandbox execution topology).
2. Resolve `SEC-REN-02`: Replace `execAsync` string interpolation in `media-probe-worker.ts` with `spawn` argv array and enforce production fail-closed behavior (no host `probeMedia` fallback).
3. Resolve `SEC-REN-03`: Require `planRevisionId` + `approvedPlanHash` on storyboard/revise render jobs, remove `auto_approve = 1` mutation on `/approve`, and re-verify `plan_approvals` + `assertStyleCanRender()` inside the worker.
4. Resolve `SEC-REN-04`: Wire `jobs.ts` and `render.ts` media/storyboard/output I/O to `getStorageProvider('worker')` / `'api'` (S3/R2).
5. Wire `render.ts` -> `BullMqRenderQueue.enqueue()` and `worker.ts` consumer dispatch (`REQ-BE-20`).
6. Resolve `SEC-REN-05` & `SEC-REN-06`: Fail closed on missing `VISTOON_SIGNING_SECRET` in `style-samples.ts`, switch `runQualityChecks` (`engine.ts`) to `ffprobe -of json` + strict `-1 dBTP` true-peak failure + `freezedetect`, and convert `compileTimeline` to integer frames + rational FPS (`REQ-BE-30`).
7. Provision Configuration B Linux Docker host (`INF-01..08`), run `step4b` `65/65` (0 skipped), and pass an isolated end-to-end containerized render QA benchmark before flipping `CLOUD_RENDER_WORKER_CONFIGURED`.
