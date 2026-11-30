# FRAMORA Reverse Engineering Studio

**Status:** Foundation implemented on the feature branch; deep analyzer stages remain blocked on an isolated media worker.  
**Route:** /app/studios/references (retained for compatibility)  
**User-facing name:** Reverse Engineering  
**Product boundary:** A Reference Studio capability, not a third Composer mode. Composer modes remain exactly **Create** and **Edit**.

## 1. Purpose

Reverse Engineering converts a reference video into an evidence-backed, timestamped, editable description of its visual and editorial grammar. It does not promise a pixel-perfect reconstruction, infer facts that the analyzer cannot establish, or reuse source footage, protected characters, logos, watermarks or music in the user's output.

The feature must distinguish:

- **Measured:** directly derived by deterministic media or signal analysis.
- **Partial:** a measurable signal exists, but it does not establish the creative meaning claimed.
- **Needs review / manual:** an editor must inspect and author the attribute.
- **Not connected:** the required analyzer or execution boundary is not implemented.

Sampling coverage is not model confidence. Scene-change candidates are not automatically verified editorial cuts. Pixel difference is not camera motion. Audio stream presence is not beat analysis.

## 2. User workflow

1. Select a project and upload a reference video or image into its private asset library.
2. Select analysis dimensions. The page shows which stages are measured, partial, manual or not connected.
3. Run analysis against an owned reference asset.
4. Inspect the report: source metadata and sample timestamps; palette, brightness, contrast, saturation and visual density; scene-change candidates; ordered shot intervals and shot-duration distribution; per-quarter pacing distribution; capability coverage and limitations.
5. Save an editable, private, versioned Reference Profile after confirming the right to use the reference for analysis.
6. Later, use the profile as an input to an Edit plan. A profile does not automatically authorize rendering or bypass approval.

## 3. Analysis pipeline target

The long-term pipeline has twelve stages. Only bounded ingest, pixel statistics, FFmpeg scene-change candidates and deterministic shot-map construction are connected in the current foundation.

| Stage | Target analysis | Current state |
|---|---|---|
| 1. Ingest | Probe container/streams, codec, duration, source timestamps, VFR, rotation, checksum and ownership | Partial: current media probe and asset ownership |
| 2. Preparation | Bounded decode, uniform samples, contact sheets, audio extraction, source-to-analysis timestamp mapping | Partial: bounded full-duration visual sampling; no audio preparation |
| 3. Shot structure | Scene cuts, jump cuts, intervals, thumbnails, shot-length distribution and cut-rate curve | Partial: FFmpeg scene-change candidates and deterministic interval map |
| 4. Transition classification | Hard cut, dissolve, fade, flash, whip, zoom, spin, wipe, glitch, confidence and span | Not connected |
| 5. Camera/motion | Global feature tracking, camera-vs-subject motion, zoom/pan/rotation/shake curves, easing and confidence | Not connected |
| 6. Look/effects | Per-shot luminance, contrast, saturation, palette, black/white levels, blur, B&W, RGB split, flash, vignette and layout | Partial: sampled-frame pixel metrics only |
| 7. Text/animation | OCR, caption grouping, overlays vs source text, bbox/time ranges, animation strips, entrances, holds, exits, easing and stagger | Not connected |
| 8. Speech/narrative | Word timestamps, transcript confidence, WPM, pauses, hook, setup, proof, re-hooks, payoff and CTA | Not connected |
| 9. Audio/music | Voice/music separation, LUFS, BPM, beats, downbeats, drops, energy, SFX candidates and event timing | Not connected; audio stream metadata only |
| 10. Visual review | First-seconds sheet, shot contact sheets, transition strips, caption crops, palette and synchronized timeline | Partial: no review artifacts yet |
| 11. Style extraction | Separate persistent creator style from video-specific content across multiple references | Not connected |
| 12. Production mapping | Convert approved profile into FRAMORA Edit plan with source windows, dependencies, validation and revision binding | Not connected |

## 4. Target output contract

The normalized FRAMORA profile should grow toward the following typed concepts. This is a target contract, not a claim that all fields are currently generated.

### Source
- Asset ID and immutable asset checksum.
- Project and tenant ownership.
- Source duration, dimensions, frame rate, aspect ratio, codecs and stream map.
- Variable-frame-rate/rotation metadata where supported.
- Analyzer version, worker version and timestamp-mapping version.

### Shot structure
- Stable shot ID and ordered index.
- Source start/end timestamps and source frame references.
- Duration.
- First/middle/last-frame references.
- Scene-change candidate or verified boundary state.
- Boundary evidence, detector version and confidence.
- Shot-duration mean, median, p10, p90 and cuts per minute.
- Cut-rate and speech/music alignment curves when their analyzers exist.

### Per-shot motion and effects
- Camera zoom scale curve, pan X/Y, rotation and shake.
- Camera-vs-subject-motion evidence.
- Speed-rate and freeze spans.
- Transition type, start/end and transition handles.
- Blur, flash, colour/effect parameters and easing.
- Explicit source of a signal (camera, editorial effect, unknown) where supported.

### Visual overlays
- OCR string and OCR confidence.
- Overlay bbox and source-time span.
- Source-scene text vs probable editorial overlay classification.
- Captions aligned to transcript words where supported.
- Typography family as an estimated category, not exact font identity unless proven.
- Motion element entrance/hold/exit and observed frame duration.

### Speech/audio
- Transcript segments and word timestamps with ASR confidence.
- Speech coverage, speaking rate, pauses and narrative roles with evidence.
- Music BPM/beat/downbeat/drop candidates and confidence.
- Voice/music balance, loudness and SFX candidates with timestamps and classification evidence.

### Evidence and provenance
Every attribute must retain:
- Status (measured, partial, needs review, unavailable).
- Source analyzer and version.
- Exact source timestamp/frame range.
- Method/measurement summary.
- Confidence only when calibrated; otherwise coverage or detector score with its meaning.
- Human override, editor, timestamp and profile revision.

Unknown values remain unknown. Do not replace missing measurement with an LLM guess.

## 5. Reverse-engineering techniques to evaluate

Research candidates reviewed for methodology (not yet integrated as dependencies):

- **Video Reverse Engineer / editast:** structured Edit AST, cut/transition/effect analysis, similarity-motion reconstruction, speed/freezes, look and beat analysis, typed edit language and comparison benchmark.
- **Reverse Video:** forensic report methodology for shot boards, camera/framing, faces, palette, caption OCR, word-timed transcription, voice/music separation, loudness/SFX and per-frame animation strips.
- **EditDNA:** separation of reference-style analysis from user-footage content analysis; a human-reviewable style template and Edit Decision List.
- **OpenKatana:** reference measurements, visual comparison, reference-plan auditing and bounded revision workflow. Its reference measurements are estimates and must be checked visually.
- **Open Video Edit:** visual events in addition to cuts, contact sheets, style bible and demo-versus-reference iteration.
- **PySceneDetect:** focused scene-boundary detector; it is not the complete reverse-engineering system.
- **AI Video Agent:** clip ranking and timeline-planning ideas only; its semantic scores should not be treated as verified understanding.
- **MakeMyClip Editor:** typed deterministic editing-operation ideas, not reference analysis.

Do not copy repository code wholesale. Inspect package and model licenses, transitive dependencies, weight licenses, security posture, runtime compatibility and actual accuracy before commercial integration. A repository code license does not automatically license model weights or data.

## 6. Worker and security boundary

The current API route invokes FFmpeg and Python through a child process in a temporary workspace. Environment inheritance is allowlisted, argv arrays are used, and client errors are generic; these controls do **not** make it an isolated worker.

Before connecting OCR/Whisper/Demucs/OpenCV optical-flow/CLAP/AST or other compute-heavy and untrusted media parsers, FRAMORA needs a separate, disposable media-analysis worker with:

- Non-root execution, no API credentials and least-privilege access.
- Strict CPU, memory, wall-clock, process-count and disk quotas.
- Network egress denied by default.
- Pinned, reviewed decoder/analyzer images and packages.
- Private, short-lived per-job workspace and explicit source/output allowlists.
- Safe file handling, no archive extraction unless separately hardened.
- Queue/job identity, idempotency, cancellation and cleanup.
- Tenant-authorized source references revalidated by the worker.
- Redacted logs and bounded progress/status reporting.
- Worker isolation evidence and adversarial media tests.

Do not execute user-imported skills/packages in the API process. Admin package upload/testing/publishing is a separate controlled capability and cannot be used as a shortcut for analysis plugins.

## 7. Tenant ownership and reference rights

- Asset reads and analysis require authenticated owner access.
- If a Reference Profile is project-scoped, every source asset must belong to that same project and user.
- Global profiles may reference multiple user-owned assets only when product rules permit it.
- Asset IDs supplied by clients are never trusted without server-side ownership and project checks.
- Private references and reports are not public catalog assets.
- Saving a profile requires explicit rights confirmation.
- Source video, audio, logos, protected characters and original overlays are not transplanted into output merely because they were analyzed.
- The profile records technique and evidence; it does not grant usage rights to reference assets.

## 8. Production mapping and approval

Reference analysis must not call the renderer. Its output is a proposal input to FRAMORA Edit Mode.

The later Edit Director must:
1. Map supported style properties to actual user-owned footage and FRAMORA-supported operations.
2. Identify unsupported or unmatchable requests rather than silently omit them.
3. Create a typed, validated, reversible edit plan.
4. Bind approval to the exact plan revision/hash and source manifest.
5. Invalidate approval when the plan or dependency inputs change.
6. Use the existing renderer only after explicit approval.
7. Complete only after output validation and technical/editorial QA.

No AI video-generation or text-to-video API is allowed. Cloud rendering remains the only MVP rendering path. The currently unavailable cloud worker must continue to fail closed.

## 9. Current implementation boundary

Implemented in the current foundation branch:
- Bounded uniform visual sampling across the complete probed video duration (12–48 samples).
- FFmpeg scene-change candidates, clearly named as candidates.
- Deterministic shot intervals with stable local IDs.
- Mean/median/p10/p90 shot duration, candidates/minute, first candidate and per-quarter candidate distribution.
- Measured/partial/manual/not-connected capability registry.
- UI shot map and capability evidence panel.
- Same-project validation for assets attached to project-scoped Reference Profiles.
- Regression assertions for deterministic shot intervals and same-user cross-project rejection.

Not implemented:
- Frame-by-frame/full-fidelity edit reconstruction.
- Confirmed hard-cut/jump-cut/transition taxonomy.
- Optical-flow camera curves, easing, speed ramps or freeze detection.
- OCR, caption timing, exact font detection, animation/easing reconstruction.
- Whisper transcription, narrative-beat analysis or speech alignment.
- BPM, beat/drop analysis, Demucs/source separation, loudness/SFX classification.
- Multi-reference creator-style aggregation.
- Isolated media-analysis worker or production cloud analysis queue.
- Direct mapping into an approved FRAMORA Edit plan.

## 10. Acceptance criteria for later milestones

- Every measured timestamp maps back to a source timestamp/frame and immutable source hash.
- Candidate-vs-confirmed boundaries are visible and testable.
- Camera motion must be distinguished from cuts, subject movement, animation and parallax, with confidence calibration and false-positive tests.
- Transition and effect labels require held-out real-world evaluation, not only synthetic fixtures.
- OCR/transcript text and word timings include confidence and human correction paths.
- Audio stages test mixed music, speech, silence, music under speech and short SFX.
- Multi-reference analysis separates creator style from video-specific content.
- Analyzer outputs are schema-validated before profile persistence.
- Cross-user, cross-project, stale asset, missing asset, duplicate asset, malformed media, timeout and quota tests pass.
- Worker isolation, private storage and data cleanup are independently verified.
- Edit-plan approval is exact-revision/hash bound and the renderer is never invoked by reference analysis.
- Full end-to-end acceptance uses representative real media and manual ground truth. Mock-only tests do not prove integration.

## 11. Release status

The feature foundation is **in progress**, not verified or accepted. The production security hold and cloud-rendering unavailability remain unchanged. Do not market the not-connected stages as existing capabilities.
