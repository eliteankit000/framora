# FRAMORA — AI & VIDEO RENDERING PIPELINE AUDIT REPORT

**Audit Date:** 2026-11-28  
**Core Product Philosophy:** AI Assisting Text & Structured Planning; Deterministic Code Executing Rendering  
**Rule Adherence:** No AI Video-Generation APIs (Sora, Runway, Pika, Kling strictly prohibited)  
**Video Rendering Score:** **68%**  
**AI Subsystem Score:** **94%**  
**Rendering Pipeline Status:** **DETERMINISTIC ENGINE VERIFIED; CLOUD WORKER CLUSTER PENDING PROVISIONING**

---

## 1. AI Engineering & LLM Architecture

FRAMORA restricts generative AI strictly to structured text generation, transcript analysis, and scene planning. Generative code or arbitrary prompts never execute as trusted application logic.

### A. Provider Abstraction & Execution Boundary
- **Architecture:** Implemented in `server/lib/ai/` using a provider-agnostic adapter interface (`AiProvider`).
- **Local / Test Fallback:** When `PLANNER_ALLOW_DETERMINISTIC=true`, the system activates `DeterministicAiProvider`, providing reproducible responses without incurring external API costs or network dependencies during automated testing.
- **Production Routing:** In production, routes map to Anthropic Claude 3.5 Sonnet / OpenAI GPT-4o for complex script composition and DNA analysis.
- **Privilege Separation:** API keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) are loaded strictly into API server memory and are stripped from worker processes, media analysis subprocesses, and client payloads.

### B. Script Studio & Exact-Length Counting
- **Exact Measurement Policy:** `server/lib/script-length.ts` and `server/lib/text.ts` provide deterministic counting for English, Hindi, and Hinglish.
- **Word Counting:** Regex `[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*` accurately segments words across Roman and Devanagari scripts.
- **Character Counting:** Excludes formatting and standard whitespace, counting semantic characters.
- **Auto-Correction Engine:** If a generated script violates the target length, the engine executes up to 3 iterative adjustment loops with strict length constraints until the script matches the target count (`count_pass = 1`).
- **Quality Scoring:** `server/lib/scoring.ts` evaluates scripts against 5 pedagogical dimensions:
  1. *Hook Strength* (weight 0.25): Evaluates engagement in the opening 15 words.
  2. *Retention & Pacing* (weight 0.25): Evaluates sentence length variance and transition density.
  3. *Payoff & Value* (weight 0.20): Evaluates clarity of the central takeaway.
  4. *Spoken Flow & Rhythm* (weight 0.15): Evaluates phoneme cadence and syllable balance.
  5. *Call to Action* (weight 0.15): Evaluates action clarity and friction.
  Outputs explainable score reports (/100) with strengths, improvements, and factual cautions.

### C. Viral Script DNA Analyzer
- **Transcript Ingestion:** Supports private ingestion of competitor or reference video transcripts into isolated `dna_collections`.
- **Cumulative Evidence Ledger:** `server/lib/dna.ts` analyzes all transcripts in a collection, identifying recurring techniques without claiming false causation.
- **5-Tier Labeling:** Categorizes findings into:
  - `STRONG_HYPOTHESIS`: Observed across $\ge 70\%$ of high-performing samples with zero counterexamples.
  - `MODERATE_HYPOTHESIS`: Observed in $40-69\%$ of samples.
  - `WEAK_SIGNAL`: Observed in $< 40\%$ of samples.
  - `COUNTEREXAMPLE_NOTED`: Finding observed in average or failing videos.
  - `USER_EDITED`: Manually refined and locked by user.
- **Export Formats:** Generates downloadable JSON schemas and Markdown evidence dossiers.

### D. Reference Studio Visual Analysis
- **Frame Sampling & Colorimetry:** `server/lib/media-probe-worker.ts` stages media into containerized scratch directories and extracts keyframes via ffprobe/Pillow.
- **Extracted Attributes:** Dominant hex palette (5 colors), mean luminance/contrast, spatial complexity density, and cut rhythm pacing (fast/moderate/slow).
- **Private Profiles:** Stored in `reference_profiles` with tenant ownership; never shared across tenants.

---

## 2. Video Rendering Engine & Cloud Pipeline

FRAMORA strictly executes code-driven video rendering using Remotion 4, headless Chromium, and FFmpeg.

### A. The Deterministic Renderer Adapter (`engine.ts`)
- **Seam Implementation:** `server/lib/engine.ts` implements the canonical `vistoon-demo-kit@0.1.0` reference renderer.
- **Pipeline Stages:**
  1. *Script & Sentence Splitting:* Deterministically breaks script into narrative beats (`Hook`, `Tension`, `Insight`, `Proof`, `Turn`, `Payoff`, `CTA`).
  2. *Shot Planning:* Maps narrative beats to shot types (`title-card`, `kinetic-text`, `list-beat`, `quote-card`, `diagram`, `transition`, `cta-card`).
  3. *Forced Word Alignment:* Aligns words against total audio duration, computing word-level start/end timestamps.
  4. *Timeline Compilation:* Calculates rational frame boundaries (`fpsRational`, `startFrame`, `endFrame`, `durationFrames`) preventing fractional drift.
  5. *Frame Generation & Remotion Composition:* Renders visual scenes using `@remotion/bundler` and headless Chromium.
  6. *FFmpeg Audio Synchronization & Mastering:* Multiplexes voiceover with background sound design and applies broadcast mastering filters:
     - Target Integrated Loudness: **-14.0 LUFS** ($\pm 0.5$ LUFS).
     - True Peak Ceiling: **-1.0 dBTP** maximum.
     - Sample Rate: **48,000 Hz**, Stereo 320 kbps AAC.

### B. Output QA Validation (`qa-verifier.ts`)
Before a render job can transition to `completed`, `server/lib/qa-verifier.ts` executes automated technical quality verification:
1. `ffprobe -print_format json`: Validates resolution, aspect ratio (9:16 vertical), frame rate, duration, and codec (`h264`).
2. `ebur128`: Validates integrated loudness and true peak. Fails closed if `truePeak === null` or `truePeak > -1.0 dBTP`.
3. `blackdetect`: Rejects renders containing black freeze frames exceeding 0.5s.
4. `freezedetect`: Rejects renders with frozen visual streams exceeding 1.0s.

### C. Hash-Bound Production Plan Approval Lifecycle
A cloud render cannot be initiated without explicit approval of an immutable production plan:
```mermaid
stateDiagram-v2
    [*] --> SetupDraft: POST /video/prepare
    SetupDraft --> StoryboardReady: Publish Storyboard
    StoryboardReady --> FinalStoryboard: Approval Gate
    FinalStoryboard --> Approved: POST /api/plans/revisions/:id/approve
    Approved --> Queued: POST /video/render (Valid Hash)
    Approved --> StaleInvalidated: User Edits Script or Style
    StaleInvalidated --> SetupDraft: Must Re-Prepare & Re-Approve
```
- Every plan revision computes a canonical SHA-256 content hash:
  `sha256(canonicalJson({ scriptId, styleId, styleVersion, aspectRatio, resolution, scenes, voiceoverId }))`.
- If the user alters any parameter, the prior approval hash mismatches and render submission is rejected with `409 Conflict`.

### D. Render Queue, Outbox & Worker Architecture
- **Transactional Outbox:** Render submissions insert a record into `render_outbox` within the same database transaction that locks project credits.
- **BullMQ Queue:** Worker processes pull jobs via Redis.
- **Job Recovery & Lease Renewal:** Worker heartbeats maintain an active lease in `render_jobs.locked_at`. If a worker crashes, orphaned jobs are recovered automatically.

### E. Forensic `studio-kit.zip` Recovery Findings
- Historical reference `studio-kit.zip` was located in Windows Recycle Bin and inspected. It contained 588 `node_modules` files and only 5 non-node_modules files (empty stubs), confirming no complete monolithic `studio-kit.zip` ever existed.
- Real recoverable production skills exist locally:
  1. `2d-animation-production-studio.zip`: Deterministic `@napi-rs/canvas` + Python `faster-whisper` + `ffprobe`/`freezedetect` (proprietary user-owned assets, no third-party Remotion licensing required).
  2. Remotion-based kits: `what-if-animation-main.zip` and `reel-studio-kit-fixed.zip` (`@remotion/* 4.0.538`).

### F. Explicit Reason Keeping `CLOUD_RENDER_WORKER_CONFIGURED = false`
The production flag `CLOUD_RENDER_WORKER_CONFIGURED` in `server/lib/render-capability.ts` is explicitly set to `false` and enforced fail-closed because:
1. **Unprovisioned Worker Hardware:** External worker server (Hetzner CX32), Redis queue, and containerized Docker runtime are not yet provisioned.
2. **Database Migration 018 Pending:** Database owner must execute Migration 018 to grant worker RLS permissions on `credit_reservations`.
3. **No False States:** Per FRAMORA Rule 2.6, no simulated or local desktop rendering will be reported as cloud-ready.
