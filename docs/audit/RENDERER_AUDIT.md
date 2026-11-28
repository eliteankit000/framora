# RENDERER AUDIT — VIDEO PIPELINE & RECOVERY
## Inspection of Supplied Renderer, Forensic Findings, Sandbox Hardening, and Pipeline Safety

**Audit Subject:** Pre-Built Video Renderer, Forensic Recovery, Remotion / FFmpeg Pipeline, Container Sandbox  
**Auditor:** Video & Rendering Engineer (`renderer`)  
**Status:** DETERMINISTIC REFERENCE ENGINE ACTIVE; FORENSIC RECOVERY DOCUMENTED; CONTAINER HARDENING VERIFIED  

---

### 1. Forensic Recovery of Supplied Renderer Assets
- **`studio-kit.zip` (`REQ-BE-28`):**
  - Forensic search across historical paths and Windows Recycle Bin recovered deleted `studio-kit.zip` (`2,157,827` bytes, SHA-256 `9c6959c74de1...`).
  - Inspection revealed it contained 588 `node_modules/` entries and only 5 non-node_modules files with stub tools (`bootstrap.sh`, stub `tools/{align,plan,qa}.py`).
  - Confirmed historical record in `VISTOON-main/docs/01-renderer-inventory.md`: No complete monolithic `studio-kit.zip` was ever constructed.
- **Recoverable Deterministic Skill Sources Located:**
  - `2d-animation-production-studio.zip` (SHA-256 `5ee83e6f...`): Uses deterministic `@napi-rs/canvas` + Python `faster-whisper` + `ffprobe`/`freezedetect`. Proprietary user-owned assets; **zero Remotion commercial license required**.
  - Remotion-based kits (`what-if-animation-main`, `reel-studio-kit-fixed`): Remotion 4.0.538 templates requiring commercial Remotion license for SaaS deployment.
- **Architectural Decision (`RESULT C`):**
  - Canonical repository adopts deterministic reference engine `vistoon-demo-kit@0.1.0` ([server/lib/engine.ts](../../server/lib/engine.ts), `render_shots.py`, `analyze_media.py`), avoiding third-party commercial license traps.

---

### 2. Video Pipeline Execution Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Creator
    participant API as Express API Server
    participant DB as PostgreSQL 16
    participant Queue as BullMQ / Redis
    participant Worker as Cloud Worker
    participant Box as Hardened Docker Sandbox
    participant Store as Object Storage (S3/R2)

    User->>API: POST /api/projects/:id/video/storyboard
    API->>DB: Store Episode Plan & Shot Manifest
    API->>User: Return Storyboard Contact Sheet
    User->>API: POST /api/render-jobs/:jobId/approve (Approved Plan Hash)
    API->>DB: Record Immutable plan_approvals entry
    User->>API: POST /api/projects/:id/video/render
    API->>DB: Insert render_outbox & render_jobs (QUEUED)
    API->>Queue: Enqueue BullMQ Job
    Queue->>Worker: Consume Job
    Worker->>DB: Update State to VALIDATING / PROCESSING
    Worker->>Store: Download Scoped Project Assets
    Worker->>Box: Execute Containerized Render (--cap-drop ALL, --network none)
    Box->>Box: Forced Alignment (words.json)
    Box->>Box: Timeline Compilation (timeline.json)
    Box->>Box: Render Individual Shots (Remotion / Canvas)
    Box->>Box: Audio Mixing & FFmpeg Mastering (-14 LUFS, -1 dBTP)
    Box->>Worker: Yield Raw MP4 & Logs
    Worker->>Worker: Execute Post-Render QA (ffprobe, ebur128, blackdetect, freezedetect)
    Worker->>Store: Upload Mastered MP4 to Private Prefix
    Worker->>DB: Update Job State to COMPLETE
    User->>API: GET /api/render-jobs/:jobId/output
    API->>Store: Issue Short-Lived Pre-Signed Download URL (300s TTL)
    API->>User: Return Secure Download URL
```

---

### 3. Critical Sandbox Hardening (`SEC-REN-01` & `SEC-REN-02`)
- **Container Isolation Parameters:**
  - Runtime: Docker engine with custom seccomp profile.
  - User: Non-root `10001:10001`.
  - Capabilities: Dropped all Linux capabilities (`--cap-drop ALL`).
  - Filesystem: Read-only root filesystem (`--read-only`) with isolated 16MB writable `/tmp` tmpfs (`--tmpfs /tmp:rw,noexec,nosuid,size=16m`).
  - Network: Strictly disabled during media probe and rendering (`--network none`).
  - Resource Bounds: RAM limit `2048m`, Swap `2048m`, PIDs limit `64`, CPU shares `1024`.
- **Fail-Closed Guard:** Renders abort immediately with a security exception if containerized runtime is unavailable in production (`NODE_ENV === 'production'`).
