# FRAMORA — EDITMODE.md

**Product:** FRAMORA — Where Ideas Become Motion  
**Feature:** Edit Mode  
**Document type:** Product requirements, functional specification and technical architecture blueprint  
**Version:** 1.0 (consolidated source edition)  
**Status:** Proposed / documented; implementation status must be verified against the repository  
**Primary interface:** Composer Chat  
**Editing interaction:** Conversational editing; timeline used primarily for selection, navigation, inspection and targeting  
**Execution model:** Deterministic media processing using the existing FRAMORA renderer, Python and FFmpeg; cloud workers only for MVP  
**Intended readers:** Product, frontend, backend, AI, database, media/rendering, security, DevOps and QA engineers

> **Status and evidence rule:** This document consolidates the supplied Edit Mode master task and detailed functional feature specification. It is not evidence that any listed feature is implemented, deployed, tested or production-ready. Engineers must inspect the current repository, migrations, renderer and deployment configuration before classifying implementation status.

## Document map

- **Part I** preserves the Edit Mode master task, detailed section requirements, architecture boundaries, documentation standards and acceptance instructions.
- **Part II** preserves the complete detailed Edit Mode functional feature specification.
- Native FRAMORA project editing and flattened imported-video editing must remain distinct. A flattened export does not contain original editable layers unless those layers are independently available.
- AI agents propose structured, validated operations; deterministic workers perform media processing. Rendering requires approval of the exact plan revision and manifest.

---

# PART I — EDIT MODE MASTER DOCUMENTATION BRIEF (SOURCE)

# MASTER TASK — CREATE FRAMORA EDITMODE.MD
## Complete Conversational AI Video Editing System — Product Requirements & Technical Architecture

You are acting as FRAMORA's Principal Product Architect, Senior Video Editing Systems Architect, AI Engineer, Full-Stack Architect, Media Processing Engineer, Security Engineer and Technical Documentation Specialist.

Your mission is to create the definitive, comprehensive and implementation-ready documentation for FRAMORA's **EDIT MODE**.

The required output filename is:

`EDITMODE.md`

Preferred location:

`docs/EDITMODE.md`

If the repository has an established documentation structure, inspect it and place the file in the appropriate location while preserving the exact filename `EDITMODE.md`.

This is a documentation-authoring task, not an application implementation task.

The resulting document must explain the complete system in enough detail that separate AI engineering agents and human engineers can independently understand what to build, how features should work, how components communicate, how users interact with them and how successful implementation will be verified.

**Do not produce a short feature list. Produce a comprehensive, micro-detailed product requirements and technical architecture specification.**

---

# 1. PRIMARY PRODUCT VISION

FRAMORA Edit Mode is a conversational AI-assisted video-editing system.

Users upload their own raw footage, B-roll, audio, images, graphics, logos and other authorized media.

They may also upload one or multiple professionally edited reference videos to communicate the editing style they want.

FRAMORA analyzes the source material, understands the reference editing style, creates an intelligent editing strategy, generates a detailed editing storyboard, waits for explicit user approval, executes deterministic media editing, runs internal QA and presents a verified draft.

After preview, users can select any part of the video using a timeline selection interface and request further modifications through Composer Chat.

The system automatically applies approved edits, selectively regenerates affected processing dependencies, validates the new output and provides the updated video.

## Core product promise

**You provide the footage. Choose the editing direction. Tell FRAMORA what you want. FRAMORA handles the editing.**

## Fundamental interaction rule

EDIT MODE IS FULLY CONVERSATIONAL.

Users must not be required to manually edit videos using traditional drag-and-drop timeline operations.

The user controls editing through natural-language instructions in Composer Chat.

The timeline is primarily used for:

- Selecting.
- Inspecting.
- Navigating.
- Identifying.
- Targeting.
- Comparing.

Users can select individual or multiple scenes, clips, tracks and time ranges, then tell FRAMORA what to change.

The actual modification is performed by FRAMORA's validated editing engine.

---

# 2. FIRST ACTION — INSPECT THE COMPLETE REPOSITORY

Before writing the document, inspect the existing project.

Read:

- Repository structure.
- Project requirements.
- Product specifications.
- Architecture documentation.
- Security requirements.
- Existing video renderer documentation.
- Rendering implementation.
- FFmpeg integrations.
- Python media-processing modules.
- Existing video project schemas.
- Render APIs.
- Render jobs and workers.
- Queue architecture.
- PostgreSQL migrations.
- Storage architecture.
- Authentication and authorization.
- Existing editing features.
- Development progress.
- Testing conventions.
- Existing Create Mode specification.
- Relevant R1 backend and database documentation.

Pay particular attention to:

- Existing renderer capabilities.
- Existing scene and shot structures.
- Existing timeline representation.
- Existing `video_projects` records.
- Existing `render_jobs`.
- Existing `render_outputs`.
- Existing render event architecture.
- Existing storage and upload services.
- Existing FFmpeg utilities.
- Existing Python renderer.
- Existing cloud-render capability guards.
- Existing media QA functionality.

Inspect the actual implementation instead of assuming features exist because an earlier plan mentions them.

## 2.1 Repository Preservation

Before creating or editing documentation:

1. Inspect the current Git branch.
2. Inspect `git status`.
3. Identify uncommitted changes.
4. Check whether `EDITMODE.md` already exists.
5. Read existing related documents.
6. Check for duplicated or contradictory requirements.
7. Preserve all unrelated user changes.

Do not delete or overwrite existing information without inspecting and reconciling it.

## 2.2 Source of Truth

Use:

1. Explicitly approved FRAMORA product decisions.
2. The complete EDIT MODE feature specification from this conversation.
3. Existing approved architecture and security documents.
4. Actual repository implementation and migrations.

Distinguish clearly between:

- Approved product requirements.
- Existing implemented capabilities.
- Proposed technical architecture.
- Unverified assumptions.
- Open engineering decisions.

Do not invent existing functionality, database columns, API routes or renderer capabilities.

---

# 3. DOCUMENT STRUCTURE

Create `EDITMODE.md` with the following comprehensive organization.

# SECTION 1 — DOCUMENT INFORMATION

Include:

- Title.
- Product.
- Feature name.
- Version.
- Document purpose.
- Scope.
- Document status.
- Intended readers.
- Definitions.
- Terminology.
- Related specifications.
- Source references.

State that the document describes the proposed product and technical requirements, not automatically completed implementation.

# SECTION 2 — PRODUCT VISION

Explain:

- What Edit Mode is.
- Who uses it.
- What problems it solves.
- What makes it different.
- How it connects Composer, AI agents and deterministic media processing.
- How it supports raw footage and reference-based editing.
- How it supports native FRAMORA projects and imported videos.

Explicitly distinguish:

**Native FRAMORA project editing**
- Original structured production information.
- Separate visual and audio elements.
- Original assets.
- Scenes and shots.
- Character and animation properties.
- Production graph.

**Imported flattened video editing**
- Available source video.
- Detected scenes.
- Extracted audio.
- Reconstructed analysis.
- New visual and audio overlays.
- Processing operations applied to the existing video.

Explain that a flattened MP4 does not automatically contain independently editable original layers.

Do not promise restoration of original project structures that are absent from the source.

# SECTION 3 — COMPOSER MODE SELECTION

FRAMORA has three Composer experiences:

- General Chat.
- Create.
- Edit.

Explain:

- Edit Mode selection.
- Activation.
- Active-state display.
- Switching between modes.
- Project context retention.
- Conversation history.
- Prompt-first interaction.
- Any-stage entry.
- Contextual recommendations.
- User confirmation.
- Explicit execution controls.

State explicitly:

- Edit Mode is selected inside Composer.
- It does not replace General Chat.
- It does not force users into onboarding.
- Users can begin with any supported editing task.
- Users can continue existing projects.
- Users can upload source media directly in Composer.
- Selecting Edit does not automatically begin rendering.

# SECTION 4 — COMPLETE EDITING USER JOURNEYS

Document the different user journeys.

### Workflow A — Raw Footage to Professional Video

Upload raw footage, B-roll, audio and additional media → inspect assets → analyze footage → create editing strategy → generate storyboard → edit through Composer → approve → deterministic execution → QA → verified preview.

### Workflow B — Reference Video to User Video

Upload reference videos and user footage → analyze reference editing style → create Editing Style Recipe → match source material → create editing storyboard → approval → execution → QA → preview.

### Workflow C — Improve Existing Video

Upload existing video → inspect → analyze → identify issues → recommend improvements → create editing proposal → user approval → apply edits → QA → preview.

### Workflow D — Native FRAMORA Project Editing

Open existing project → access structured production data → select timeline elements → provide editing instructions → validate operations → update production graph → selectively regenerate outputs.

### Workflow E — Long Video to Short Videos

Upload long footage → transcribe → detect meaningful segments → recommend highlights → plan short videos → generate individual edit plans → QA → export.

### Workflow F — Multiple References

Upload several reference videos → assign editing responsibilities to each → analyze separately → detect conflicts → combine compatible styles → generate one approved Editing Style Recipe.

Use Mermaid flowcharts.

Explicitly document optional paths and dependencies.

# SECTION 5 — MEDIA INTAKE AND SOURCE MANAGEMENT

## 5.1 Primary Footage

Support:

- Camera recordings.
- Smartphone recordings.
- DSLR footage.
- Talking-head videos.
- Interviews.
- Podcasts.
- Vlogs.
- Tutorials.
- Product demonstrations.
- Screen recordings.
- Corporate videos.
- Events.
- Documentaries.
- Commercial footage.

## 5.2 B-roll

Support:

- Establishing shots.
- Close-ups.
- Detail shots.
- Environmental footage.
- Product shots.
- Reaction shots.
- Movement shots.
- Supporting scenes.
- Licensed footage.

## 5.3 Additional Assets

- Voiceover.
- Music.
- Sound effects.
- Ambient audio.
- Images.
- Logos.
- Graphics.
- Existing captions.
- Fonts.
- Brand assets.

## 5.4 Upload UX

Explain:

- Drag and drop.
- Multi-file uploads.
- Folder uploads where supported.
- Composer attachments.
- Upload progress.
- Retry.
- Resume.
- Replace.
- Remove.
- Rename.
- Preview.
- Categorization.
- Asset assignment.
- Processing state.
- Upload state.
- Error display.

## 5.5 Supported Formats

Document initial intended formats:

Video:
- MP4.
- MOV.
- Supported WebM.

Audio:
- WAV.
- MP3.
- AAC.
- M4A.

Images:
- PNG.
- JPEG.
- WebP.

Actual support must depend on verified codecs and media-processing capabilities.

## 5.6 Source Metadata

Define required metadata:

- Asset ID.
- Tenant ID.
- Project ID.
- File name.
- Original file name.
- Media type.
- File size.
- Detected format.
- Checksum.
- Duration.
- Resolution.
- Frame rate.
- Audio properties.
- Storage reference.
- Upload status.
- Scan status.
- Processing status.

## 5.7 Source Preservation

- Original uploads must remain unchanged.
- Generated derivatives must be stored separately.
- Source and derivative relationships must be recorded.
- Asset usage must be traceable.
- Deletion must respect active-job dependencies.
- Cross-tenant access must be prevented.

# SECTION 6 — AUTOMATIC MEDIA ANALYSIS ENGINE

Explain all media-inspection capabilities.

## 6.1 Technical Inspection

- Container.
- Video codec.
- Audio codec.
- Duration.
- Resolution.
- Aspect ratio.
- Frame rate.
- Pixel format.
- Audio sample rate.
- Channels.
- Rotation.
- Stream information.
- Compression.
- Decode errors.

## 6.2 Scene Detection

- Scene boundaries.
- Shot changes.
- Hard cuts.
- Long shots.
- Short shots.
- Frozen frames.
- Black frames.
- Repeated footage.
- Transition candidates.

## 6.3 Shot Classification

- Extreme wide.
- Wide.
- Medium.
- Medium close-up.
- Close-up.
- Extreme close-up.
- Detail.
- Product shot.
- Establishing shot.
- Reaction.
- Movement shot.

## 6.4 Subject and Object Analysis

- People.
- Products.
- Objects.
- Buildings.
- Vehicles.
- Important visual subjects.
- On-screen text.

Avoid sensitive attribute inference.

## 6.5 Camera Analysis

- Static.
- Pan.
- Tilt.
- Zoom.
- Tracking.
- Handheld.
- Shake.
- Subject motion.
- Camera-motion intensity.

## 6.6 Visual Quality

- Exposure.
- Contrast.
- Noise.
- Sharpness.
- Blur.
- Camera shake.
- Composition.
- Colour.
- Resolution.
- Compression.

## 6.7 Audio Analysis

- Speech.
- Silence.
- Noise.
- Music.
- Sound effects.
- Clipping.
- Distortion.
- Volume.
- Synchronization.
- Audio duration.

## 6.8 Speech Understanding

- Transcription.
- Word timestamps where available.
- Sentence boundaries.
- Speaker changes where supported.
- Topic changes.
- Strong sound bites.
- Repeated speech.
- Potential hooks.

## 6.9 Footage Classification

Classify clips into suitable categories.

Include confidence, source timestamps and user correction capability.

## 6.10 Analysis Records

Define fields and outputs for every scene, shot and analyzed asset.

# SECTION 7 — INTELLIGENT MEDIA LIBRARY

Detail:

- Automatic classification.
- Folder and category organization.
- Search.
- Filtering.
- Sorting.
- Preview.
- Metadata.
- Usage references.
- Asset replacement.
- Duplicate detection.
- Quality recommendations.
- Best-take recommendations.
- Unused footage discovery.
- Source timestamp retrieval.

Include natural-language search examples.

# SECTION 8 — B-ROLL MATCHING INTELLIGENCE

Explain how B-roll is matched against:

- Narration.
- Scene context.
- Storyboard objectives.
- Subject.
- Duration.
- Visual quality.
- Composition.
- Camera movement.
- Style.
- Continuity.

Explain:

- B-roll relevance scoring.
- Repetition avoidance.
- Alternative selection.
- Timestamp selection.
- Source validation.
- Missing-footage detection.
- User approval and correction.

Do not use filename-only matching.

# SECTION 9 — REFERENCE VIDEO ANALYZER

This section must be exceptionally detailed.

## 9.1 Reference Input

- One or multiple reference videos.
- Images.
- Screenshots.
- Moodboards.
- Audio samples.
- Existing editing examples.

## 9.2 Analysis Categories

**Editing rhythm**
- Average shot length.
- Cut frequency.
- Shot-duration distribution.
- Pacing.
- Pattern interrupts.
- Beat alignment.

**Camera**
- Pan.
- Tilt.
- Zoom.
- Push-in.
- Pull-out.
- Tracking.
- Static shots.
- Handheld characteristics.

**Transitions**
- Hard cuts.
- Dissolves.
- Fades.
- Wipes.
- Match cuts.
- J-cuts.
- L-cuts.
- Zoom transitions.
- Directional transitions.

**Colour and lighting**
- Palette.
- Contrast.
- Saturation.
- Temperature.
- Highlights.
- Shadows.
- Exposure.
- Grain.
- Vignette.

**Motion graphics**
- Typography.
- Titles.
- Lower thirds.
- Callouts.
- Overlay effects.
- Text animation.

**Audio**
- Music mood.
- Intensity.
- Beats.
- Sound effects.
- Impacts.
- Whooshes.
- Ambience.
- Audio transitions.
- Voice/music balance.

**Storytelling**
- Opening.
- Narrative rhythm.
- Shot selection.
- Information density.
- Visual emphasis.
- Emotional progression.
- Ending.

## 9.3 Reference Analysis Process

1. Validate reference.
2. Inspect metadata.
3. Detect scenes.
4. Extract frames.
5. Analyze visual characteristics.
6. Extract audio.
7. Analyze sound.
8. Detect shot patterns.
9. Correlate audio and visual events.
10. Extract editing characteristics.
11. Generate structured recipe.
12. Validate recipe.
13. Present user review.

## 9.4 Editing Style Recipe

Define a versioned data structure with:

- Recipe ID.
- Source references.
- Source timestamps.
- Editing rhythm.
- Shot duration.
- Camera vocabulary.
- Transition rules.
- Colour.
- Lighting.
- Typography.
- Motion graphics.
- Audio.
- Sound effects.
- B-roll strategy.
- Caption rules.
- Pacing.
- User modifications.
- Confidence.
- Unsupported characteristics.
- Version history.

## 9.5 Multiple References

Explain how users assign a different responsibility to each reference.

Define precedence, conflict resolution and user confirmation.

## 9.6 Style Application Options

- Close Style Match.
- Enhanced Style.
- Original Interpretation.
- Custom Hybrid.

## 9.7 Style Library

- Save.
- Rename.
- Edit.
- Duplicate.
- Compare.
- Restore.
- Archive.
- Reuse.
- Version.

Document copyright and authorization boundaries.

Do not promise frame-for-frame duplication of protected third-party content.

# SECTION 10 — EDITING BRIEF AND CREATIVE DIRECTION

Explain:

- Video purpose.
- Audience.
- Platform.
- Duration.
- Language.
- Editing style.
- Source media.
- B-roll preferences.
- Audio.
- Music.
- CTA.
- Brand.
- Constraints.
- User instructions.

Describe prompt interpretation and missing-information handling.

# SECTION 11 — AUTOMATIC EDIT DIRECTOR

Define:

- Editing objective.
- Narrative direction.
- Scene ordering.
- Hook.
- Shot sequence.
- Source clip selection.
- B-roll placement.
- Timing.
- Cut points.
- Camera.
- Visual effects.
- Colour.
- Audio.
- Captions.
- Closing.

Explain editorial reasoning, pacing, visual continuity and bounded optimization.

# SECTION 12 — INTERNAL AI MINI-AGENTS

Detail the purpose, inputs, outputs, permissions and constraints of:

1. Master Edit Orchestrator.
2. Footage Intelligence Agent.
3. Reference Style Analyst.
4. Edit Director.
5. Story Editor.
6. Shot Selection Agent.
7. B-roll Matching Agent.
8. Camera and Motion Analyst.
9. Colour Director.
10. Audio Director.
11. SFX Designer.
12. Caption Director.
13. Continuity Agent.
14. Dependency Agent.
15. Edit QA Agent.

For each agent document:

- Purpose.
- Input schema.
- Output schema.
- Responsibilities.
- Dependencies.
- Tools.
- Restrictions.
- Model requirements.
- Cost budget.
- Timeouts.
- Retry limits.
- Error handling.
- Tracing.

The Master Orchestrator controls all agents.

AI agents must produce structured suggestions and edit operations. They must not execute arbitrary shell commands, SQL or user-uploaded programs.

# SECTION 13 — EDITING STORYBOARD STUDIO

This is a mandatory major section.

## 13.1 Storyboard Purpose

The storyboard must represent a real editing plan based on uploaded source footage.

It must not be merely decorative generated imagery.

## 13.2 Scene Hierarchy

Video → Sequence → Scene → Shot → Visual and Audio Elements.

## 13.3 Scene Fields

- Scene ID.
- Number.
- Timeline position.
- Duration.
- Purpose.
- Source clips.
- Source timestamps.
- B-roll.
- Narration.
- Shot list.
- Camera.
- Motion.
- Colour.
- Effects.
- Transitions.
- Text.
- Audio.
- Dependencies.

## 13.4 Shot Fields

- Shot ID.
- Parent scene.
- Source asset.
- Source in-point.
- Source out-point.
- Timeline start.
- Duration.
- Shot classification.
- Crop.
- Camera direction.
- Effects.
- Audio.
- Transition.

## 13.5 Storyboard UI

- Complete scene sequence.
- Shot thumbnails.
- Source references.
- Exact source timestamps.
- B-roll choices.
- Timeline durations.
- Audio cues.
- Captions.
- Transitions.
- Style applications.

## 13.6 Storyboard Editing

Users can instruct Composer to:

- Replace scenes.
- Change source footage.
- Change B-roll.
- Change timing.
- Rearrange scenes.
- Modify transitions.
- Modify camera directions.
- Modify style.
- Change sound.
- Add or remove shots.

## 13.7 Selection

Support selection of:

- Scene.
- Multiple scenes.
- Shot.
- Multiple shots.
- Source media.
- Transition.
- Audio cue.
- Other supported storyboard elements.

## 13.8 Change Proposal

Explain target identification, validation, dependencies, proposed changes and previews.

## 13.9 Approval

The user must approve the exact editing plan revision and manifest hash before execution.

Any subsequent material modification creates a new revision and requires reapproval.

# SECTION 14 — DETERMINISTIC EDITING ENGINE

Explain the entire editing execution system.

## 14.1 Immutable Editing Manifest

Define:

- Manifest ID.
- Project.
- Approved storyboard revision.
- Source asset versions.
- Source checksums.
- Style recipe version.
- Timeline.
- Clip references.
- Timing.
- Visual operations.
- Audio operations.
- Captions.
- Effects.
- Output settings.
- Renderer version.
- Dependency fingerprints.
- Content hash.

## 14.2 Source Extraction

- Exact source intervals.
- Frame timing.
- Variable-frame-rate handling.
- Supported format normalization.
- Source-to-output timestamp mapping.

## 14.3 Video Composition

- Source clips.
- B-roll.
- Overlays.
- Crop.
- Framing.
- Colour.
- Transitions.
- Effects.

## 14.4 Camera Effects

- Pan.
- Zoom.
- Push-in.
- Pull-out.
- Tracking-style transformations.
- Reframing.
- Registered transformations.

Explain that post-processing cannot recover missing original camera data.

## 14.5 Speed and Timing

- Speed adjustment.
- Freeze frame.
- Duration changes.
- Frame-rate conversion.
- Supported interpolation.

## 14.6 Audio

- Voiceover.
- Music.
- Sound effects.
- Mixing.
- Ducking.
- Fades.
- Synchronization.
- Sample-rate handling.

## 14.7 FFmpeg Integration

Describe the role of FFmpeg in:

- Trimming.
- Composition.
- Filtering.
- Overlays.
- Audio mixing.
- Encoding.
- Export.

The actual renderer must be audited and reused.

Do not invent commands or capabilities that do not exist.

# SECTION 15 — AUDIO AND SOUND DESIGN

Detail:

- Source audio.
- Voiceover.
- Music.
- SFX.
- Ambience.
- Mixing.
- Ducking.
- Fades.
- Volume.
- Timing.
- Audio markers.
- Beat detection.
- Synchronization.
- Loudness.
- Clipping.
- Distortion.
- Silence.
- Final audio validation.

Include support for user instructions such as:

"Add subtle whoosh sounds to the transitions and lower the music when narration starts."

# SECTION 16 — CAPTIONS, GRAPHICS AND TEXT

Detail:

- Automatic captions.
- Existing subtitle import.
- Word-level corrections.
- Timing.
- Caption styles.
- Highlighted words.
- Karaoke-style captions.
- Titles.
- Lower thirds.
- Callouts.
- Logos.
- Annotations.
- CTA cards.
- Typography settings.
- Safe zones.
- Animation.

Everything must be controllable through Composer.

# SECTION 17 — INTERNAL QA BEFORE USER PREVIEW

This is a mandatory hard gate.

## 17.1 Pre-execution Validation

- Asset availability.
- Checksum integrity.
- Valid timestamps.
- Dependency availability.
- Supported effects.
- Manifest validity.
- Approval validity.
- Output settings.
- Audio configuration.

## 17.2 Technical QA

- Output decoding.
- Duration.
- Resolution.
- Aspect ratio.
- Frame rate.
- Codec.
- Corruption.
- Black frames.
- Frozen frames.
- Missing media.
- Audio clipping.
- Audio silence.
- Audio synchronization.
- Caption presence.
- Checksum.
- Storage availability.

## 17.3 Editorial QA

- Correct footage.
- Relevant B-roll.
- Repeated-shot detection.
- Pacing.
- Transitions.
- Visual consistency.
- Audio balance.
- Caption readability.
- Brand consistency.
- Complete ending.

## 17.4 QA States

- PASS.
- PASS_WITH_WARNINGS.
- NEEDS_REVIEW.
- FAIL.
- BLOCKED.

## 17.5 Automatic Repair

- Identify failure.
- Locate affected dependency.
- Generate bounded repair proposal.
- Validate repair.
- Execute.
- Rerun tests.
- Stop after configured attempts.
- Report unresolved problems.

Do not create infinite repair loops.

## 17.6 Verified Draft

Only outputs passing required critical checks may be marked `VERIFIED_DRAFT`.

Explain the difference between a diagnostic preview and a verified draft.

# SECTION 18 — PREVIEW AND USER REVIEW

Detail:

- Full playback.
- Scene navigation.
- Timestamp.
- Audio playback.
- Caption review.
- Original versus edited comparison.
- Before and after.
- Revision information.
- QA report.
- Accept.
- Request changes.
- Save draft.
- Retry eligible work.

# SECTION 19 — STRICT CHAT-BASED EDITING

This section must emphasize the distinguishing product requirement.

## 19.1 No Manual Editing as Primary Interaction

The user must not have to manually:

- Drag clips.
- Trim clips.
- Rearrange tracks.
- Place transitions.
- Insert individual effects.
- Align voiceover.
- Place sound effects.
- Adjust every property manually.

Editing must be conversational.

## 19.2 Timeline Purpose

The timeline provides:

- Selection.
- Navigation.
- Inspection.
- Timecode.
- Scene markers.
- Clip identification.
- Track selection.
- Time-range selection.
- Multiple selection.
- Playhead.
- Preview.

Do not make dragging or trimming to modify media the primary interaction.

## 19.3 Editing Without Selection

Support natural-language requests such as:

- Improve the first 20 seconds.
- Remove silence around 01:35.
- Replace repeated B-roll.
- Make the ending more powerful.
- Change the music throughout.
- Improve Scene 8.
- Shorten the introduction.
- Create a vertical version.

Composer must identify relevant targets.

Ask for clarification when ambiguous.

## 19.4 Selected Editing

The user selects scenes or clips and describes the desired change.

Examples:

- Make selected scenes more cinematic.
- Apply warmer grading.
- Add smoother transitions.
- Reduce music in selected sections.
- Replace the selected B-roll.

## 19.5 Multi-Selection

Support compatible selections across multiple tracks.

Operations must validate:

- Target compatibility.
- Lock state.
- Timing.
- Dependency effects.
- Conflicts.
- Permission.

Explain partial compatibility and do not silently skip targets.

# SECTION 20 — PROFESSIONAL EDITING CAPABILITIES

Detail supported categories:

- Basic source operations.
- Trimming via instructions.
- Cut and split via instructions.
- Rearrangement.
- Source replacement.
- Speed.
- Freeze frames.
- Crop.
- Reframing.
- Colour adjustments.
- Exposure.
- Contrast.
- Saturation.
- Temperature.
- Shadows.
- Highlights.
- Blur.
- Glow.
- Vignette.
- Grain.
- Overlays.
- Masks where supported.
- Transitions.
- Camera effects.
- Motion treatments.
- Captions.
- Graphics.
- Audio.

For every category explain:

- What it does.
- Why users need it.
- What inputs it requires.
- How Composer triggers it.
- What output it produces.
- Whether it affects native projects, flattened video or both.
- Validation.
- Unsupported cases.

Do not claim every sophisticated operation already exists in the renderer.

# SECTION 21 — ADVANCED INTELLIGENCE

Explain:

- Best-take selection.
- Smart B-roll matching.
- Storytelling pacing.
- Beat-synchronized editing.
- Automatic audio ducking.
- Smart reframing.
- Long-video-to-short-video editing.
- Unused-footage discovery.
- Scene replacement.
- Object analysis.
- Supported object removal and masking.
- Visual enhancement.
- Automatic editing recommendations.

Distinguish implemented media operations from proposed intelligence capabilities.

# SECTION 22 — CUSTOM EDITING STYLE LIBRARY

Include:

- Style creation.
- Style naming.
- Style description.
- Editing rhythm.
- Shot-duration profile.
- Transition preferences.
- Camera vocabulary.
- Colour.
- Lighting.
- Typography.
- Motion graphics.
- Audio.
- Sound effects.
- B-roll.
- Captions.
- Pacing.
- Reusable presets.
- Version history.
- Edit style through Composer.
- Save and reuse.

# SECTION 23 — EDIT PROCESSING GRAPH

Define:

- Graph compiler.
- Node types.
- Dependency references.
- Cycle detection.
- Scheduling.
- Bounded parallelism.
- Cache.
- Input fingerprints.
- Output fingerprints.
- Node invalidation.
- Retry.
- Recovery.
- Selective re-execution.

Include examples showing why:

- Subtitle modifications should not rerender character animation.
- Music changes should not require visual scene regeneration.
- B-roll replacements should affect only relevant scenes.
- Global frame-rate changes may invalidate many outputs.

# SECTION 24 — LIVE EDITING AND PROCESSING MONITORING

Detail:

- Job status.
- Current stage.
- Active scene.
- Completed scenes.
- Failed tasks.
- Processing warnings.
- Preview availability.
- Audio progress.
- Video progress.
- Encoding.
- QA.
- Upload.

Only real worker progress can be displayed as progress.

# SECTION 25 — EXPORT AND SOCIAL PLATFORM ADAPTATION

Support intended targets:

- YouTube.
- YouTube Shorts.
- Instagram Reels.
- TikTok.
- Facebook.
- LinkedIn.
- Pinterest.
- Snapchat.
- X.

Document:

- 16:9.
- 9:16.
- 1:1.
- Supported custom dimensions.
- Smart reframing.
- Caption-safe zones.
- Logo repositioning.
- Subject preservation.
- Platform-specific export profiles.
- Multiple exports.
- Export history.
- Output QA.

Treat platform specifications as versioned configuration and verify current requirements during implementation.

Distinguish exporting from publishing to social accounts.

# SECTION 26 — PROJECT AND CAMPAIGN MANAGEMENT

Include:

- Multiple editing projects.
- Multiple source videos.
- Multiple edit versions.
- Saved styles.
- Reference libraries.
- Brand assets.
- Audio libraries.
- Project search.
- Rename.
- Duplicate.
- Archive.
- Restore.
- Delete with authorization.
- History.
- Future collaboration readiness.

# SECTION 27 — COST AND RESOURCE MANAGEMENT

Document:

- Media analysis costs.
- AI model usage.
- Reference analysis.
- Storage.
- Video processing.
- Rendering.
- Retries.
- Exports.
- Credit estimation.
- Reservation.
- Settlement.
- Release.
- Resource quotas.
- Concurrency.
- Worker limits.

Distinguish estimated cost from actual recorded billing.

# SECTION 28 — SECURITY AND PRIVACY

Follow FRAMORA's established security requirements.

Include:

- Tenant isolation.
- Authentication.
- Authorization.
- PostgreSQL RLS.
- Private storage.
- Upload validation.
- Malware scanning.
- Archive security.
- SSRF prevention.
- Prompt injection prevention.
- Tool restrictions.
- Worker isolation.
- Subprocess safety.
- Resource limits.
- Secrets management.
- Audit records.
- Revision-bound approval.
- Cross-tenant access prevention.

Use OWASP ASVS Level 2 as the baseline.

Untrusted packages must never execute on the API server.

# SECTION 29 — FAILURE HANDLING AND RECOVERY

Detail recovery for:

- Upload failure.
- Invalid media.
- Unsupported codecs.
- FFprobe failure.
- Scene detection failure.
- Audio extraction failure.
- Transcription failure.
- Reference analysis failure.
- Conflicting style references.
- Missing B-roll.
- Invalid timestamps.
- Unsupported effects.
- Worker crash.
- Redis outage.
- Storage outage.
- FFmpeg failure.
- QA failure.
- Stale selection.
- Stale revision.
- Concurrent edit conflict.
- Duplicate job delivery.

For every failure explain:

- Detection.
- Error representation.
- Preserved data.
- Retryability.
- User intervention.
- Recovery procedure.

# SECTION 30 — FRONTEND UX REQUIREMENTS

Follow the approved FRAMORA light-only design system.

Explain:

- Composer.
- Edit Mode selector.
- Project browser.
- Media browser.
- Preview.
- Timeline selection.
- Inspector.
- QA panel.
- Style library.
- Editing history.
- Processing states.
- Notifications.
- Responsive behavior.
- Accessibility.
- Keyboard navigation.

The timeline remains primarily a selection and inspection interface.

# SECTION 31 — TECHNICAL STACK AND ARCHITECTURE

Use FRAMORA's existing approved stack:

- React 19.
- TypeScript.
- Vite 8.
- Node.js.
- Express 5.
- PostgreSQL.
- BullMQ.
- Redis.
- Tailwind CSS.
- Existing Python renderer.
- FFmpeg.
- Private S3-compatible object storage.

Document the responsibilities of:

- Edit Composer.
- Intent Router.
- Media Ingestion.
- Footage Analysis.
- Reference Analysis.
- Style Recipe Engine.
- Edit Director.
- Storyboard Engine.
- Graph Compiler.
- Deterministic Editing Engine.
- QA Engine.
- Timeline Selection Interface.
- Worker Orchestrator.
- Output Storage.

Do not introduce unnecessary dependencies.

# SECTION 32 — DATA MODEL AND REVISION RELATIONSHIPS

Document conceptual objects:

- Edit Project.
- Source Asset.
- Media Metadata.
- Scene Analysis.
- Shot Analysis.
- Transcript.
- B-roll Classification.
- Reference Video.
- Reference Analysis.
- Editing Style Recipe.
- Editing Style Revision.
- Editing Brief.
- Editing Plan.
- Storyboard Revision.
- Scene.
- Shot.
- Source Clip Reference.
- Timeline Revision.
- Track.
- Clip.
- Edit Operation.
- Production Graph.
- Graph Node.
- Render Manifest.
- Render Job.
- Render Event.
- Render Output.
- QA Report.
- Export.

Explain ownership, versioning, source references and dependencies.

Clearly distinguish conceptual data objects from existing implemented database tables.

Do not fabricate migration or RPC signatures.

# SECTION 33 — API CONTRACT REQUIREMENTS

Identify API capabilities for:

- Upload.
- Media inspection.
- Analysis.
- Reference processing.
- Style recipes.
- Editing briefs.
- Editing plans.
- Storyboard.
- Approval.
- Render submission.
- Job progress.
- Edit proposals.
- Timeline selection.
- Reversible operations.
- Selective rerender.
- QA.
- Export.

Do not invent existing API paths.

Mark actual endpoint contracts as TO BE SPECIFIED when they have not been verified against the repository.

Document authentication, authorization, payload schemas, responses, errors and idempotency expectations.

# SECTION 34 — TESTING AND ACCEPTANCE REQUIREMENTS

Include detailed unit, integration, security, media-processing and end-to-end tests.

Test:

- File intake.
- Media inspection.
- Scene detection.
- Audio analysis.
- B-roll matching.
- Reference analysis.
- Style recipe generation.
- Editing plan.
- Storyboard.
- User approval.
- Editing manifest.
- FFmpeg processing.
- Audio mixing.
- Captions.
- Technical QA.
- Editorial QA.
- Verified preview.
- Composer instruction routing.
- Timeline selections.
- Multi-selection.
- Revision history.
- Undo and redo.
- Selective regeneration.
- Export.
- Tenant isolation.
- Worker recovery.

Include the complete end-to-end acceptance journey.

The real renderer and media-processing components must be tested. Mock-only tests cannot establish that video editing works.

# SECTION 35 — IMPLEMENTATION ROADMAP

Organize delivery into milestones:

**E0:** Existing renderer, media and storage audit.

**E1:** Edit Composer, project management and media intake.

**E2:** Footage analysis and media intelligence.

**E3:** Reference-video analysis and editing-style library.

**E4:** Edit Director and editing-plan generation.

**E5:** Storyboard and approval.

**E6:** Deterministic editing and encoding.

**E7:** Internal QA and verified preview.

**E8:** Composer-based editing and timeline selection.

**E9:** Multi-selection and selective reprocessing.

**E10:** Advanced editing intelligence.

**E11:** Exports, reliability, security and performance.

Explain dependencies and acceptance requirements for every milestone.

Do not invent delivery dates.

# SECTION 36 — OPEN ENGINEERING QUESTIONS

Identify unresolved questions:

- Actual renderer capabilities.
- Supported FFmpeg operations.
- Scene-level render architecture.
- Reference-analysis method.
- Multi-reference conflict resolution.
- B-roll matching accuracy.
- Native versus imported project editing capabilities.
- Masking and object replacement.
- Proxy generation.
- Timeline persistence.
- Selective processing.
- Worker scaling.
- Preview architecture.
- Resource and cost limits.

Clearly distinguish open questions from approved decisions.

# SECTION 37 — DEFINITION OF DONE

Define what IMPLEMENTED, VERIFIED and ACCEPTED mean.

A feature is not VERIFIED until its real required tests have passed.

A verified draft must pass the mandatory QA gate.

An export is complete only after final output validation.

An overall Edit Mode release cannot be accepted while unresolved critical security or reliability failures remain.

---

# 4. MICRO-LEVEL DOCUMENTATION STANDARD

Every feature must be documented using the following structure whenever applicable:

1. Feature name.
2. Purpose.
3. User problem solved.
4. User-visible behavior.
5. Entry point.
6. Required inputs.
7. Available settings.
8. Default behavior.
9. User interaction.
10. Composer prompt examples.
11. Internal processing.
12. AI agent responsibilities.
13. Backend responsibility.
14. Data persistence.
15. Output generated.
16. Editing capability.
17. Revision behavior.
18. Approval requirements.
19. Permissions.
20. Validation.
21. Failure behavior.
22. Recovery.
23. Tests.
24. Acceptance criteria.
25. Dependencies.

Do not use one-sentence descriptions for complex capabilities.

Explain how every important action works from the user's perspective and internally.

# 5. DIAGRAM REQUIREMENTS

The document must include Mermaid diagrams for:

1. Overall Edit Mode architecture.
2. Composer request routing.
3. Raw media ingestion.
4. Reference-video analysis.
5. Editing-style recipe creation.
6. AI Edit Director workflow.
7. Storyboard generation.
8. Storyboard approval.
9. Deterministic editing graph.
10. Internal QA gate.
11. Verified preview.
12. Chat-based editing.
13. Timeline selection and multi-selection.
14. Selective rerendering.
15. Failure recovery.
16. Full end-to-end editing journey.

Ensure every Mermaid code block is syntactically valid.

# 6. IMPORTANT PRODUCT AND ENGINEERING CONSTRAINTS

Preserve all approved FRAMORA decisions:

- General Chat remains the main conversational experience.
- Create and Edit are selectable Composer modes.
- Edit Mode is conversational.
- Timeline is used for selection, navigation and inspection.
- No manual drag-and-drop editing as the primary workflow.
- Users can begin any supported operation.
- Users can upload raw footage and B-roll.
- Users can upload multiple editing references.
- Reference videos generate reusable editing-style recipes.
- Editing plans reference actual source footage.
- Storyboard approval is required before execution.
- The approved revision and manifest are immutable.
- AI proposes; trusted code validates and executes.
- Revisions are reversible where possible.
- Existing renderer must be inspected and reused.
- No AI video-generation or text-to-video APIs.
- Deterministic code produces the actual video.
- Cloud rendering only for MVP.
- No local-render fallback.
- PostgreSQL remains authoritative for job and approval state.
- BullMQ transports background jobs.
- Long-running FFmpeg operations happen outside database transactions.
- Workers are isolated.
- Uploaded packages never execute on the API server.
- Original uploads are preserved.
- Assets remain private and tenant-isolated.
- A successful edit requires technical and editorial QA.
- Failed QA cannot be presented as successful completion.
- Final exports must be validated.
- OWASP ASVS Level 2 is the security baseline.
- Critical vulnerabilities block release.
- High-severity findings block by default.
- Production rendering stays disabled until all approved release gates pass.

# 7. COPYRIGHT AND REFERENCE VIDEO LIMITATIONS

Document this carefully.

Users may analyze reference videos to extract broad production characteristics:

- Editing rhythm.
- Camera language.
- Shot duration.
- Colour treatment.
- Audio patterns.
- Transition categories.
- Typography characteristics.
- General motion language.

However:

- Do not promise exact duplication of third-party videos.
- Do not reproduce copyrighted footage without authorization.
- Do not copy complete expressive scene sequences.
- Do not use copyrighted soundtracks without appropriate rights.
- Do not assume an upload means the user owns the material.
- Allow users to record licensing and reference permissions.
- Create original edits using the user's authorized footage and assets.

# 8. DOCUMENTATION QUALITY RULES

The final `EDITMODE.md` must:

- Be comprehensive.
- Be technically clear.
- Preserve every essential feature.
- Include micro-level explanations.
- Include user interaction examples.
- Include detailed tables.
- Include valid Mermaid diagrams.
- Use consistent naming.
- Avoid redundant sections.
- Use readable Markdown.
- Explain technical dependencies.
- Explain success and failure states.
- Distinguish confirmed product requirements from design proposals.
- Identify unresolved decisions.
- Avoid making unsupported implementation claims.

The document must be understandable to:

- Product managers.
- Frontend engineers.
- Backend engineers.
- AI engineers.
- Database engineers.
- Rendering engineers.
- Media-processing engineers.
- QA engineers.
- Security engineers.
- Future AI implementation agents.

# 9. DO NOT IMPLEMENT APPLICATION FEATURES

This task is documentation-only.

Do not:

- Implement UI components.
- Create backend routes.
- Modify production APIs.
- Create migrations.
- Modify database schema.
- Change RLS.
- Replace renderer code.
- Install new packages.
- Modify existing rendering behavior.
- Change production configuration.
- Enable cloud rendering.
- Deploy anything.

Only create `EDITMODE.md`, plus a minimal documentation index reference if the repository conventions require it.

# 10. FINAL DOCUMENT VALIDATION

After creating `EDITMODE.md`:

1. Confirm the exact path.
2. Confirm all 37 sections exist.
3. Verify the hierarchy of Markdown headings.
4. Validate Mermaid fences.
5. Check for missing feature categories.
6. Check for duplicate or contradictory requirements.
7. Check internal links.
8. Check terminology.
9. Confirm timeline behavior is described as selection-only rather than manual editing.
10. Confirm reference-video analysis requirements are fully documented.
11. Confirm native versus flattened media editing limitations.
12. Confirm mandatory approval and QA gates.
13. Confirm the approved rendering architecture.
14. Confirm that no invented database or API details appear.
15. Confirm all features are described at an implementation-ready level.
16. Confirm no application code or migrations were changed.

If a Mermaid validator or Markdown linter exists in the repository, use it.

Do not claim validation tools were run if they were unavailable.

# 11. REQUIRED FINAL REPORT

Provide:

## A. Document Created
- Exact path.
- Filename.
- File size.
- Total number of sections.
- Total number of Mermaid diagrams.

## B. Feature Coverage
Confirm coverage of:

- Composer Edit Mode.
- Raw footage intake.
- B-roll intelligence.
- Media analysis.
- Reference-video intelligence.
- Editing-style recipes.
- Edit Director.
- Storyboard.
- AI mini-agents.
- Deterministic editing.
- Audio and sound.
- Captions and graphics.
- Internal QA.
- Verified preview.
- Chat-based editing.
- Timeline selection.
- Multi-selection.
- Selective rerendering.
- Export.
- Security.
- Testing.

## C. Document Validation
- Markdown checks.
- Mermaid checks.
- Link checks.
- Contradictions identified.
- Corrections made.
- Remaining gaps.

## D. Repository Changes
- Files created.
- Files modified.
- Explicit confirmation that application source code and database migrations were not changed.

## E. Remaining Engineering Questions
List actual unresolved questions that require repository inspection or architecture approval.

## F. Documentation Status
Clearly label the result as DOCUMENTED, not IMPLEMENTED or VERIFIED.

---

# FINAL EXECUTION INSTRUCTION

Inspect the repository, read the complete approved Edit Mode specification in the conversation, reconcile it with existing FRAMORA architecture and create the complete `EDITMODE.md` file.

Do not return merely an outline.

Do not write a short summary.

Do not omit micro-level details.

Do not replace detailed functional requirements with generic descriptions.

The document must explain every major feature, every significant user interaction, internal AI responsibilities, deterministic processing, revision dependencies, approval gates, security rules, failure behavior and test requirements.

**The ultimate objective is to create an authoritative implementation blueprint that future AI engineering agents can read and use to build FRAMORA Edit Mode without misunderstanding the product vision or inventing missing behavior.**

---

# PART II — COMPLETE EDIT MODE FUNCTIONAL SPECIFICATION (SOURCE)

# FRAMORA — EDIT MODE
## Complete Functional Features, Micro-Level Requirements & Technical Product Specification

**Product:** FRAMORA — Where Ideas Become Motion  
**Feature:** Edit Mode  
**Document Type:** Product Requirements & Functional Architecture  
**Version:** 1.0  
**Status:** Proposed Product Specification  
**Primary Interface:** Composer Chat  
**Editing Interaction:** 100% conversational editing  
**Timeline Purpose:** Selection, navigation, inspection and targeting  
**Rendering Architecture:** Deterministic media processing with the existing FRAMORA renderer, Python and FFmpeg  
**Execution:** Cloud workers only for MVP

---

# 1. PRODUCT VISION

## 1.1 What Is Edit Mode?

FRAMORA Edit Mode is an AI-assisted, conversational video-editing system that transforms raw footage, B-roll, audio, images and other media into professionally edited videos.

Users do not manually arrange clips, drag editing handles, configure dozens of effects or build complex timelines.

Instead, users:

1. Upload their source footage and media.
2. Select an editing style or upload reference videos.
3. Describe their desired result through Composer Chat.
4. Allow FRAMORA to analyze and organize the source material.
5. Review the AI-generated editing plan and storyboard.
6. Modify any part using natural-language instructions.
7. Approve the editing plan.
8. Allow the deterministic editing engine to execute the production.
9. Receive an internally validated draft.
10. Select any part of the timeline and request further changes through Composer.
11. Receive an updated and validated video.

## 1.2 Core Product Promise

**You provide the footage. Choose the editing direction. Tell FRAMORA what you want. FRAMORA handles the editing.**

## 1.3 Main Differentiators

- Conversational editing instead of traditional manual editing.
- Automatic understanding of uploaded raw footage.
- Intelligent B-roll matching.
- Editing-style analysis from reference videos.
- Reusable custom editing styles.
- Automatic editorial planning.
- Complete editing storyboard before execution.
- Automated video editing and media processing.
- Internal technical and editorial QA.
- Verified preview before delivery.
- Chat-controlled timeline modifications.
- Timeline-based selection without manual clip manipulation.
- Multi-element and multi-track selection.
- Selective regeneration instead of unnecessary full-video rendering.
- Reversible, versioned editing operations.

## 1.4 Product Boundaries

Edit Mode is not intended to be a conventional video editor with manual timeline manipulation as its primary interaction.

The user does not need to:

- Manually drag footage into timeline positions.
- Manually trim every clip.
- Manually synchronize narration.
- Manually place individual B-roll shots.
- Manually configure every transition.
- Manually add every sound effect.
- Manually apply every colour treatment.
- Manually build all animation sequences.

FRAMORA understands the requested changes and performs them through validated application operations.

The timeline remains available for selecting and inspecting elements and time ranges.

---

# 2. EDIT MODE ACTIVATION AND COMPOSER EXPERIENCE

## 2.1 Composer Mode Selector

FRAMORA provides three selectable Composer experiences:

- **Chat:** General conversation and assistance.
- **Create:** Generate new videos from ideas, scripts and production plans.
- **Edit:** Modify existing videos and source footage through conversational editing.

Edit Mode is activated explicitly by the user.

## 2.2 Mode Selection Requirements

- Display Edit as an option inside the Composer input area.
- Clearly show which mode is active.
- Preserve conversation history when switching modes.
- Preserve existing project context.
- Allow users to switch between Create and Edit.
- Allow users to start a new editing project.
- Allow users to continue an existing editing project.
- Allow users to open a previously exported video.
- Allow users to upload existing material directly in the Composer.
- Show contextual editing suggestions when useful.
- Never automatically launch a rendering job merely because Edit Mode was selected.

## 2.3 Prompt-First Editing

Users can begin with any supported editing request.

Examples:

- Edit my latest uploaded video.
- Make a professional documentary from these raw recordings.
- Analyze this reference video and apply its editing style.
- Make this footage more cinematic.
- Remove unnecessary pauses.
- Create a promotional commercial from these product videos.
- Match the visual pacing of my reference.
- Find the best B-roll for this narration.
- Add professional captions and sound effects.
- Improve the first 30 seconds.
- Create three Shorts from this long video.
- Make the video suitable for Instagram Reels.
- Replace the background music.
- Make Scene 4 more dramatic.
- Apply warmer colour grading to all selected scenes.

## 2.4 Composer Intent Recognition

The system must identify:

- Whether the user wants to edit an existing video or create a new edit from raw footage.
- The target project or uploaded media.
- Whether reference material is supplied.
- The editing operation requested.
- The target scenes or time ranges.
- The relevant tracks.
- The user's preferred editing style.
- The required processing operations.
- Whether essential information is missing.
- Whether confirmation is required.

The system must use existing authorized project information instead of repeatedly asking the user to provide it.

## 2.5 Start Anywhere

Edit Mode must not impose a compulsory step-by-step wizard.

Users may begin with:

- Uploading raw footage.
- Uploading an edited reference.
- Editing an existing video.
- Editing a particular scene.
- Changing audio.
- Adding captions.
- Applying a style.
- Creating multiple short-form edits.
- Changing the output aspect ratio.
- Editing selected timeline elements.

Actual dependencies must still be enforced. For example, final rendering requires valid media, an approved edit plan and required output settings.

---

# 3. SUPPORTED EDITING WORKFLOWS

FRAMORA must support two primary editing workflows.

## 3.1 Workflow A — Raw Footage to Professional Video

Users upload:

- Primary video footage.
- B-roll footage.
- Interviews.
- Talking-head recordings.
- Screen recordings.
- Product demonstrations.
- Event footage.
- Audio.
- Music.
- Sound effects.
- Images.
- Logos.
- Graphics.

FRAMORA:

1. Inspects all uploaded media.
2. Detects scenes and shots.
3. Understands spoken content.
4. Identifies useful footage.
5. Organizes B-roll.
6. Analyzes visual characteristics.
7. Creates an editing strategy.
8. Generates a storyboard.
9. Requests approval.
10. Executes the edit.
11. Runs QA.
12. Presents the verified result.

## 3.2 Workflow B — Reference Editing Style to User Video

Users upload:

- An existing edited reference video.
- Their own source footage.
- B-roll and additional media.

FRAMORA:

1. Analyzes the reference video.
2. Extracts its broad editing characteristics.
3. Creates an Editing Style Recipe.
4. Analyzes the user's actual footage.
5. Matches suitable source clips.
6. Adapts the editing recipe to the user's content.
7. Builds the storyboard and editing plan.
8. Requests user approval.
9. Executes the edit.
10. Validates the output.

The reference controls the editing direction. The user's footage supplies the source material.

## 3.3 Workflow C — Improve an Existing Video

Users upload an already edited video or open an existing FRAMORA project.

Supported instructions:

- Improve pacing.
- Improve visual consistency.
- Adjust music.
- Improve captions.
- Change colour treatment.
- Replace selected footage.
- Improve transitions.
- Change the opening.
- Change the ending.
- Remove unnecessary sections.
- Create another version for a different platform.

For flattened imported videos, original independent character, audio, animation and effect layers cannot be assumed to exist. FRAMORA must distinguish between available editable source materials and operations applied over the flattened video.

## 3.4 Workflow D — Short-Form Repurposing

Users can request multiple short-form videos from longer footage.

Examples:

- Create three Shorts from this interview.
- Find the best 45-second moments.
- Create five Instagram Reels.
- Extract educational sections.
- Find the strongest product demonstration moments.
- Create multiple promotional cuts.

Each resulting video receives its own:

- Edit plan.
- Source time ranges.
- Timeline revision.
- Caption configuration.
- Output settings.
- QA result.
- Export record.

---

# 4. RAW FOOTAGE AND MEDIA INTAKE

## 4.1 Primary Footage

Support:

- Camera recordings.
- DSLR footage.
- Smartphone recordings.
- Talking-head videos.
- Interviews.
- Vlogs.
- Podcasts.
- Product demonstrations.
- Screen recordings.
- Tutorials.
- Corporate recordings.
- Event footage.
- Documentary recordings.
- Commercial footage.

## 4.2 B-roll

Support:

- Establishing shots.
- Environmental footage.
- Product close-ups.
- Detail footage.
- People and activities.
- Supporting visuals.
- Movement shots.
- Reaction shots.
- Architectural shots.
- Contextual footage.
- Licensed stock footage.

## 4.3 Supporting Media

Support:

- Voiceovers.
- Background music.
- Sound effects.
- Ambient sounds.
- Images.
- Illustrations.
- Logos.
- Graphics.
- Fonts.
- Captions.
- Existing subtitles.

## 4.4 Upload Experience

Users must be able to:

- Drag and drop files.
- Upload multiple files.
- Select folders where supported.
- Attach files through Composer.
- Resume interrupted uploads.
- Replace files.
- Remove files.
- Rename files.
- Preview uploaded files.
- Organize assets by category.
- See upload progress.
- See processing progress.
- See upload errors.
- Retry failed processing.
- Assign assets to specific scenes or projects.
- Mark certain files as preferred or mandatory.

## 4.5 Supported Formats

Initial intended formats:

**Video**
- MP4.
- MOV.
- Supported WebM.
- Other validated formats according to the installed processing stack.

**Audio**
- WAV.
- MP3.
- AAC.
- M4A.
- Other supported audio containers and codecs.

**Images**
- PNG.
- JPEG.
- WebP.
- Supported vector formats where safely processed.

All formats must be validated using actual media inspection. File extensions alone are insufficient.

## 4.6 Upload Metadata

Store:

- Asset ID.
- Project ID.
- Tenant ID.
- Filename.
- Original filename.
- Content type.
- Actual detected media type.
- File size.
- Storage key.
- SHA-256 checksum.
- Duration.
- Resolution.
- Frame rate.
- Audio information.
- Processing status.
- Upload status.
- Scan status.
- Created timestamp.

## 4.7 Media Preservation

- Preserve original uploads.
- Do not overwrite source files with edited outputs.
- Store generated derivatives separately.
- Track derivative relationships.
- Maintain checksums.
- Keep private assets tenant-isolated.
- Record all uses of source media.
- Prevent unauthorized deletion of assets that active jobs require.

---

# 5. AUTOMATIC FOOTAGE ANALYSIS ENGINE

The Footage Intelligence Engine is responsible for understanding the user's raw materials.

## 5.1 Technical Media Inspection

For every media file, inspect:

- File size.
- Format.
- Container.
- Video codec.
- Audio codec.
- Duration.
- Width.
- Height.
- Aspect ratio.
- Frame rate.
- Average frame rate.
- Pixel format.
- Audio sample rate.
- Number of channels.
- Rotation metadata.
- Video and audio stream count.
- Corrupted stream information.

Use FFprobe and trusted media-processing tools.

## 5.2 Scene Detection

Identify:

- Scene boundaries.
- Shot changes.
- Hard cuts.
- Long shots.
- Short shots.
- Possible transitions.
- Black frames.
- Frozen frames.
- Repeated footage.
- Significant visual changes.

Generate representative thumbnails for every detected scene.

## 5.3 Shot Classification

Classify shots into categories:

- Extreme wide.
- Wide.
- Medium wide.
- Medium.
- Medium close-up.
- Close-up.
- Extreme close-up.
- Product close-up.
- Detail shot.
- Establishing shot.
- Reaction shot.
- Movement shot.
- Screen recording.
- Other supported classifications.

Store confidence and timestamp information for each classification.

## 5.4 Subject Detection

Where supported, identify:

- People.
- Products.
- Vehicles.
- Buildings.
- Important objects.
- On-screen text.
- Background environments.
- Visual subjects.

Subject identification is for editing and media retrieval, not for inferring private or sensitive attributes.

## 5.5 Camera Movement Analysis

Estimate:

- Static camera.
- Pan.
- Tilt.
- Zoom.
- Tracking.
- Handheld movement.
- Camera shake.
- Subject movement.
- Camera motion intensity.

Distinguish actual camera motion from movement inside the scene.

## 5.6 Visual Quality Analysis

Identify:

- Underexposure.
- Overexposure.
- Low contrast.
- Excessive noise.
- Blur.
- Out-of-focus footage.
- Camera shake.
- Low resolution.
- Severe compression.
- Incorrect orientation.
- Poor composition.

Do not automatically discard low-quality footage. Report the problem and recommend whether it remains usable.

## 5.7 Audio Analysis

Analyze:

- Dialogue presence.
- Voice activity.
- Silence.
- Background noise.
- Music.
- Possible sound effects.
- Audio peaks.
- Clipping.
- Distortion.
- Volume variations.
- Audio synchronization.
- Speech duration.

Generate a transcript where speech is detected and the transcription service is available.

## 5.8 Speech and Content Understanding

Extract:

- Spoken words.
- Word timestamps where available.
- Sentence boundaries.
- Paragraph boundaries.
- Speaker turns where supported.
- Topic changes.
- Important statements.
- Strong sound bites.
- Repeated statements.
- Potential opening hooks.
- Important moments.

## 5.9 Content Classification

Automatically categorize clips as:

- Main footage.
- B-roll.
- Talking head.
- Interview.
- Product shot.
- Introduction.
- Demonstration.
- Reaction.
- Establishing shot.
- Closing.
- Unused or uncertain.

Users must be able to correct inaccurate classifications through Composer.

## 5.10 Footage Analysis Records

Each detected scene or shot should preserve:

- Source asset ID.
- Start timestamp.
- End timestamp.
- Representative frame references.
- Shot type.
- Subject information.
- Camera motion.
- Visual characteristics.
- Audio characteristics.
- Quality warnings.
- Content description.
- Confidence.
- Processing version.

---

# 6. INTELLIGENT FOOTAGE LIBRARY

## 6.1 Automatic Organization

Organize source material by:

- Project.
- Asset type.
- Scene.
- Shot.
- Subject.
- Visual category.
- Audio category.
- Duration.
- Resolution.
- Quality.
- Usage status.

## 6.2 Intelligent Search

Users can request:

- Find all close-up product shots.
- Find footage showing people talking.
- Find clips with city backgrounds.
- Find the best opening shot.
- Find shots showing the product in use.
- Find unused B-roll.
- Find all clips containing the same approved project character.
- Find footage between two and five seconds long.

Search results must link to actual assets and exact source timestamps.

## 6.3 Best-Take Recommendations

When multiple takes exist:

- Compare technical quality.
- Compare clarity.
- Identify missing or clipped speech.
- Detect repeated takes.
- Identify possible delivery differences.
- Identify strong expressions and framing.
- Rank suitable alternatives.

The system must explain why a take was recommended.

It must not automatically delete other takes.

## 6.4 B-roll Matching Engine

Match B-roll with:

- Narration meaning.
- Scene topic.
- Video objective.
- Visual context.
- Shot type.
- Camera movement.
- Visual quality.
- Timing requirements.
- Editing style.

A source clip must not be chosen solely because its filename contains a matching keyword.

## 6.5 B-roll Placement Rules

- Match relevant footage to narration.
- Avoid excessive repetition.
- Avoid irrelevant visual metaphors.
- Preserve brand and character consistency.
- Maintain visual continuity.
- Avoid abrupt subject changes.
- Use establishing shots where useful.
- Use close-ups where detail is important.
- Avoid hiding important dialogue or demonstrations behind unnecessary B-roll.

## 6.6 Missing Footage Detection

Identify:

- Narration with no useful supporting visual.
- Missing establishing shots.
- Missing product footage.
- Missing ending footage.
- Insufficient B-roll.
- Missing required logos.
- Required media that has not been uploaded.

Offer alternatives using existing materials.

Do not silently use unapproved externally sourced assets.

---

# 7. REFERENCE VIDEO AND EDITING STYLE INTELLIGENCE

## 7.1 Reference Input

Users can:

- Upload one reference video.
- Upload multiple reference videos.
- Upload selected frame images.
- Upload a moodboard.
- Upload audio references.
- Provide a text description.
- Select previously saved editing styles.

## 7.2 Reference Analysis Pipeline

1. Validate uploaded reference media.
2. Inspect technical metadata.
3. Detect scenes.
4. Extract representative frames.
5. Analyze visual characteristics.
6. Extract and analyze audio.
7. Detect shot and cut patterns.
8. Analyze transitions.
9. Analyze typography and graphics.
10. Correlate audio events with visual cuts.
11. Generate a structured style recipe.
12. Present the analysis for user review.

## 7.3 Editing Rhythm Analysis

Analyze:

- Average shot length.
- Shot-duration distribution.
- Cut frequency.
- Cut density.
- Opening pace.
- Narrative pacing.
- Slow sections.
- Fast sections.
- Pattern interrupts.
- Music-synchronized cuts.
- Scene progression.
- Pauses and silence.

## 7.4 Camera Language Analysis

Analyze:

- Wide shots.
- Medium shots.
- Close-ups.
- Extreme close-ups.
- Push-ins.
- Pull-outs.
- Pan.
- Tilt.
- Tracking.
- Static shots.
- Handheld characteristics.
- Camera movement speed.
- Framing changes.

## 7.5 Colour and Visual Treatment

Analyze:

- Dominant colour palette.
- Colour temperature.
- Contrast.
- Saturation.
- Highlights.
- Shadows.
- Exposure.
- Skin-tone treatment where applicable.
- Vignettes.
- Grain.
- Blur.
- Visual depth.
- Lighting characteristics.

## 7.6 Transition Analysis

Identify:

- Hard cuts.
- Dissolves.
- Fades.
- Wipes.
- Movement-based cuts.
- Match cuts.
- J-cuts.
- L-cuts.
- Zoom transitions.
- Directional transitions.
- Other detectable transitions.

## 7.7 Typography and Motion Graphics Analysis

Analyze:

- Font characteristics where identifiable.
- Title placement.
- Text hierarchy.
- Caption style.
- Text animation.
- Lower thirds.
- Callouts.
- Graphic overlays.
- Logo placement.
- Motion timing.
- Entry and exit behavior.

## 7.8 Audio and Sound Design Analysis

Analyze:

- Background music mood.
- Music intensity.
- Beat positions.
- Audio transitions.
- Sound effects.
- Impact sounds.
- Whoosh sounds.
- Ambience.
- Silence.
- Voiceover prominence.
- Audio ducking.
- Music-to-speech balance.
- Sound-event timing.

## 7.9 Storytelling and Editorial Language

Analyze:

- Hook approach.
- Shot selection.
- Visual storytelling.
- Narrative sequence.
- B-roll frequency.
- Information density.
- Emotional progression.
- Editing pace.
- Visual emphasis.
- Scene transitions.
- Closing sequence.

## 7.10 Editing Style Recipe

Generate a reusable `EditingStyleRecipe`.

Conceptual structure:

- Style ID.
- Style name.
- Source references.
- Reference revision.
- Editing rhythm.
- Shot-duration profile.
- Camera vocabulary.
- Transition vocabulary.
- Colour profile.
- Typography.
- Motion graphics.
- Audio profile.
- Sound effects profile.
- B-roll strategy.
- Caption rules.
- Pacing profile.
- User modifications.
- Analysis confidence.
- Unsupported characteristics.
- Creation date.
- Version.

## 7.11 Multiple Reference Combination

Users can assign different purposes to multiple references.

Example:

- Reference A: Editing rhythm.
- Reference B: Colour grading.
- Reference C: Sound design.
- Reference D: Typography.
- Reference E: Transitions.

Users can ask:

"Use the editing rhythm of A, colour treatment of B, typography from D and sound design from C."

FRAMORA should:

- Analyze each reference separately.
- Identify potentially conflicting instructions.
- Give references explicit precedence.
- Combine compatible characteristics.
- Report characteristics that cannot be reproduced with available tools.
- Generate one combined style recipe.
- Ask for user confirmation if conflicts materially affect the result.

## 7.12 Editing Style Application

Offer three options:

**Close Style Match**
- Follow the broad visual and editorial language of the supplied reference.

**Enhanced Style**
- Preserve the reference direction while improving composition, sound and pacing.

**Original Interpretation**
- Use the reference as inspiration but create a distinct editing style.

The user can also request a custom hybrid.

## 7.13 Style Library

Users can:

- Save editing styles.
- Name styles.
- Add descriptions.
- Compare styles.
- Reuse styles across projects.
- Modify styles through Composer.
- Create style revisions.
- Restore previous versions.
- Archive styles.

Respect source-material rights. Do not copy complete copyrighted videos, original expressive sequences, proprietary graphics or soundtracks without authorization.

---

# 8. EDITING BRIEF AND USER CONFIGURATION

## 8.1 Editing Objective

Understand the user's intended result.

Options include:

- Cinematic documentary.
- YouTube long-form.
- Social-media Reel.
- Short-form video.
- Advertisement.
- Product promotion.
- Corporate film.
- Interview edit.
- Podcast video.
- Tutorial.
- Event highlights.
- Travel video.
- Vlog.
- Educational video.
- Music video.
- Custom purpose.

## 8.2 Editing Brief Fields

- Project ID.
- Editing objective.
- Target audience.
- Video topic.
- Platform.
- Country.
- Language.
- Target duration.
- Editing style.
- Selected references.
- Primary footage.
- B-roll.
- Audio materials.
- Brand identity.
- CTA.
- Captions.
- Output format.
- Visual constraints.
- Audio constraints.
- User instructions.

## 8.3 Prompt Interpretation

Users may enter a complete editing brief in one message.

Composer should retrieve known information and identify only missing mandatory inputs.

## 8.4 Intelligent Recommendations

Suggest:

- Best editing style.
- Best source clips.
- Best B-roll.
- Recommended duration.
- Appropriate pacing.
- Caption approach.
- Music direction.
- Sound design.
- Output format.

All recommendations must remain editable.

---

# 9. AUTOMATIC EDIT DIRECTOR

## 9.1 Purpose

The Edit Director creates the complete editing strategy before rendering.

It combines:

- Source-footage understanding.
- Reference style.
- User objective.
- Target platform.
- Brand rules.
- Audio.
- Timeline requirements.

## 9.2 Editing Strategy

Generate:

- Opening sequence.
- Hook timing.
- Main footage order.
- B-roll placements.
- Shot sequence.
- Cut points.
- Shot durations.
- Camera treatments.
- Visual effects.
- Transitions.
- Colour treatment.
- Captions.
- Music placement.
- Sound effects.
- Closing sequence.
- CTA placement.

## 9.3 Editorial Decisions

Evaluate:

- Is the opening engaging?
- Does the footage match the narration?
- Is visual variety sufficient?
- Are similar shots repeated excessively?
- Are close-ups used appropriately?
- Is the pacing appropriate?
- Does the audio support the visuals?
- Does the edit follow the selected reference direction?
- Does the ending complete the intended message?

## 9.4 Bounded Optimization

The system can propose improvements to:

- Cut positions.
- B-roll selection.
- Shot ordering.
- Music placement.
- Transitions.
- Caption timing.
- Visual treatment.

However, it must not make unlimited autonomous creative changes.

Use bounded proposal, validation and correction cycles.

---

# 10. STORYBOARD AND EDITING PLAN STUDIO

## 10.1 Purpose

The storyboard is the complete visual representation of how FRAMORA plans to edit the user's actual footage.

It is not merely an AI-generated set of unrelated pictures.

Every storyboard scene must reference actual source footage and relevant timestamps whenever the source exists.

## 10.2 Scene Structure

Each scene should contain:

- Scene ID.
- Scene number.
- Sequence.
- Start time.
- End time.
- Duration.
- Purpose.
- Source assets.
- Source in-points.
- Source out-points.
- Primary footage.
- B-roll.
- Shot type.
- Camera instructions.
- Visual effects.
- Colour treatment.
- Transitions.
- Audio.
- Captions.
- Graphics.
- Dependencies.

## 10.3 Shot Structure

A scene may contain multiple shots.

Each shot needs:

- Shot ID.
- Parent scene ID.
- Source asset ID.
- Source time range.
- Timeline position.
- Duration.
- Shot classification.
- Camera treatment.
- Crop or framing instructions.
- Speed instructions.
- Colour instructions.
- Visual effects.
- Audio association.
- Transition information.

## 10.4 Storyboard Interface

Users can inspect:

- Entire video sequence.
- Scene thumbnails.
- Shot thumbnails.
- Source footage references.
- B-roll choices.
- Scene durations.
- Timeline positions.
- Captions.
- Music and sound cues.
- Editing notes.
- Reference-style application.

## 10.5 Scene Editing Through Composer

Examples:

- Replace Scene 4 with B-roll from clip 12.
- Use the second half of clip 8.
- Make the opening faster.
- Remove the repeated shot.
- Add a close-up before the product reveal.
- Use fewer transitions.
- Preserve the original narration.
- Make the final 15 seconds more emotional.
- Move this section before Scene 5.

## 10.6 Storyboard Selection

Users can select:

- One scene.
- Several scenes.
- Individual shots.
- Multiple shot ranges.
- Source footage references.
- Transitions.
- Audio placements.
- Other supported storyboard elements.

The selection is used as context for Composer instructions.

## 10.7 Storyboard Change Proposal

Before applying substantial changes:

- Identify affected scenes.
- Identify affected shots.
- Identify source media.
- Explain the proposed modifications.
- Show timing implications.
- Show audio dependencies.
- Identify any unsupported operation.
- Estimate the processing impact.

## 10.8 Storyboard Approval

Users can:

- Approve all scenes.
- Request revisions.
- Reject selected scenes.
- Change source footage.
- Change B-roll.
- Modify style.
- Compare revisions.
- Restore earlier versions.
- Approve the final edit plan.

Approval must apply to an exact immutable edit revision and manifest hash.

---

# 11. INTERNAL AI MINI-AGENT SYSTEM

## 11.1 Master Edit Orchestrator

Responsibilities:

- Interpret editing tasks.
- Load authorized project context.
- Select specialist agents.
- Plan task dependencies.
- Manage execution.
- Validate outputs.
- Control cost.
- Track revisions.
- Request approval.
- Preserve user instructions.

## 11.2 Footage Intelligence Agent

- Analyzes uploaded media.
- Classifies source clips.
- Understands footage descriptions.
- Identifies quality problems.
- Creates media indexes.

## 11.3 Reference Style Analyst

- Analyzes reference videos.
- Studies editing language.
- Extracts visual characteristics.
- Extracts audio characteristics.
- Generates editing-style recipes.

## 11.4 Edit Director

- Defines the main editing strategy.
- Organizes sequences.
- Selects editorial direction.
- Balances pacing and visual variety.

## 11.5 Story Editor

- Understands the narrative.
- Plans sequence structure.
- Matches source content with the intended message.
- Identifies unnecessary sections.

## 11.6 Shot Selection Agent

- Finds relevant source moments.
- Compares alternative takes.
- Chooses suitable shot durations.
- Recommends source footage.

## 11.7 B-roll Matching Agent

- Matches supporting media with narration.
- Avoids repetitive B-roll.
- Checks contextual relevance.
- Recommends available alternatives.

## 11.8 Camera and Motion Analyst

- Plans crop and framing.
- Plans supported camera treatments.
- Identifies movement opportunities.
- Checks visual continuity.

## 11.9 Colour Director

- Applies style-profile colour direction.
- Plans scene consistency.
- Identifies mismatched grading.

## 11.10 Audio Director

- Plans music.
- Plans voiceover placement.
- Plans ambience.
- Controls audio transitions.
- Recommends audio levels.

## 11.11 SFX Designer

- Finds opportunities for sound effects.
- Plans impact timing.
- Plans transition sounds.
- Plans environmental sounds.
- Avoids unnecessary sound effects.

## 11.12 Caption Director

- Generates caption plans.
- Chooses suitable presentation style.
- Aligns text with speech.
- Applies platform-safe positioning.

## 11.13 Continuity Agent

- Checks repeated source shots.
- Checks visual consistency.
- Checks style consistency.
- Checks narration continuity.
- Checks object and character continuity where applicable.

## 11.14 Edit QA Agent

- Reviews the planned editing structure.
- Detects missing elements.
- Identifies potentially poor edits.
- Evaluates editorial consistency.
- Creates a correction report.

## 11.15 Dependency Agent

- Identifies affected processing nodes.
- Determines reusable outputs.
- Calculates downstream invalidation.
- Prevents unnecessary rendering.

## 11.16 Agent Execution Rules

Every agent must have:

- Defined scope.
- Typed input.
- Typed output.
- Restricted permissions.
- Approved tool access.
- Model selection.
- Token and cost budget.
- Timeout.
- Retry policy.
- Trace.
- Error handling.

Agents may recommend operations.

Only trusted application code may validate, authorize and execute them.

---

# 12. DETERMINISTIC EDITING EXECUTION ENGINE

## 12.1 Editing Manifest

After storyboard approval, the system compiles an immutable editing manifest.

Conceptual properties:

- Manifest ID.
- Edit project ID.
- Approved storyboard revision.
- Source media references.
- Source checksums.
- Style recipe revision.
- Timeline sequence.
- Source in/out timestamps.
- Visual operations.
- Audio operations.
- Caption data.
- Transitions.
- Output configuration.
- Renderer version.
- Dependency fingerprints.
- Content hash.

## 12.2 Source Extraction

- Extract exact source ranges.
- Validate timestamps.
- Preserve original frame rate and timing metadata.
- Handle variable-frame-rate sources safely.
- Normalize supported processing inputs.
- Maintain source-to-output time mapping.

## 12.3 Shot Composition

- Place selected footage in the intended sequence.
- Apply approved crop and framing.
- Apply transformations.
- Apply supported colour treatment.
- Apply approved effects.
- Preserve intended shot timing.

## 12.4 B-roll Composition

- Use selected source sections.
- Preserve relevant context.
- Match narration.
- Use appropriate timing.
- Avoid excessive repetition.

## 12.5 Camera Treatments

Where supported:

- Pan simulation.
- Zoom in.
- Zoom out.
- Push-in.
- Pull-out.
- Tracking-style movement.
- Crop animation.
- Reframing.
- Other registered transformations.

Do not claim that post-processing can recreate actual camera information that does not exist in the source.

## 12.6 Transitions

Supported operations may include:

- Hard cut.
- Dissolve.
- Fade.
- Wipe.
- Zoom transition.
- Slide.
- Directional transition.
- Other approved transitions.

The application must validate transition overlap and timing.

## 12.7 Visual Treatments

- Exposure.
- Contrast.
- Saturation.
- Temperature.
- Tint.
- Highlights.
- Shadows.
- Colour adjustments.
- Blur.
- Vignette.
- Grain.
- Glow.
- Shadow.
- Overlays.
- Masks where supported.

Every effect must have registered implementation support.

## 12.8 Speed and Timing

- Speed changes.
- Slow motion where source frame rates permit acceptable quality.
- Fast motion.
- Freeze frames.
- Duration adjustment.
- Frame-rate conversion.
- Frame interpolation only when a validated method is available.

The system should warn about quality loss when the source media cannot support the requested operation satisfactorily.

## 12.9 Encoding and Assembly

Use the existing FRAMORA renderer and approved media-processing pipeline.

FFmpeg may handle:

- Concatenation.
- Filtering.
- Compositing.
- Scaling.
- Audio mixing.
- Audio synchronization.
- Encoding.
- Container generation.

Do not replace the existing renderer without inspecting its capabilities and documenting a verified need.

---

# 13. AUDIO AND SOUND DESIGN

## 13.1 Audio Input

Support:

- Existing source audio.
- External voiceover.
- Background music.
- Sound effects.
- Ambient audio.
- Approved sound libraries.

## 13.2 Audio Processing

- Extract audio.
- Synchronize tracks.
- Trim.
- Fade.
- Mix.
- Duck music.
- Adjust volume.
- Apply supported filters.
- Align audio with scene timing.
- Handle sample-rate conversion.

## 13.3 Music Placement

FRAMORA should determine:

- Opening music.
- Build-up.
- Main sequence.
- Emotional transition.
- Ending music.

Allow the user to change these decisions through Composer.

## 13.4 Beat-Synchronized Editing

Where music tempo can be detected reliably:

- Estimate beat positions.
- Identify major musical accents.
- Suggest cut opportunities.
- Match suitable transitions with beats.
- Preserve narration priority.
- Avoid excessive beat cutting.

Beat analysis must be treated as an estimated signal, not guaranteed musical truth.

## 13.5 Automatic Audio Ducking

- Reduce music under narration.
- Restore music in appropriate gaps.
- Maintain dialogue clarity.
- Avoid pumping or sudden level changes.
- Preserve important sound effects.

## 13.6 Sound Effect Planning

Suggested sound categories:

- Whoosh.
- Impact.
- Cinematic hit.
- Riser.
- Drop.
- Ambience.
- Footsteps.
- Environmental sounds.
- UI sounds.
- Product interaction.
- Transition sounds.

The system must use approved or appropriately licensed sound assets.

## 13.7 Audio QA

- Clipping.
- Distortion.
- Silence.
- Volume imbalance.
- Missing audio.
- Incorrect duration.
- Synchronization.
- Sample rate.
- Channel layout.
- Output encoding.

---

# 14. CAPTIONS, TEXT AND GRAPHICS

## 14.1 Captions

- Generate from transcript.
- Import existing subtitles.
- Edit text using Composer.
- Correct punctuation.
- Correct spelling.
- Adjust timestamps.
- Change line breaks.
- Change caption duration.
- Highlight key words.
- Apply brand styles.
- Position within safe zones.

## 14.2 Text Elements

Support:

- Titles.
- Subtitles.
- Lower thirds.
- Callouts.
- Labels.
- CTA cards.
- Annotations.
- Logos.
- Watermarks.
- Other registered graphic elements.

## 14.3 Typography Controls

Where supported:

- Font.
- Font size.
- Weight.
- Colour.
- Background.
- Position.
- Alignment.
- Spacing.
- Animation.
- Timing.

## 14.4 Chat-Based Text Editing

Examples:

- Make the title larger.
- Highlight important words.
- Move captions higher.
- Use the approved brand font.
- Replace this text.
- Make the ending CTA more visible.

All proposed changes must identify their actual target elements.

---

# 15. INTERNAL TESTING BEFORE PREVIEW

This is a mandatory release gate.

A video must not be described as a verified draft until it passes the required validation checks.

## 15.1 Pre-Execution Validation

- Every source asset exists.
- Source media is readable.
- Checksums match.
- Source timestamps are valid.
- No missing dependencies.
- Output dimensions are valid.
- Audio configuration is valid.
- Supported effects are registered.
- Style recipe is valid.
- Editing plan is consistent.
- Approved storyboard revision matches the manifest.
- No invalid or unauthorized asset references exist.

## 15.2 Technical Output QA

- Video file can be opened.
- Video streams are valid.
- Audio streams are valid where required.
- Resolution is correct.
- Aspect ratio is correct.
- Frame rate is within configured expectations.
- Duration is within configured tolerance.
- Codec and container are valid.
- No unexpected black frames.
- No unexpected frozen frames.
- No missing video segments.
- No unexplained audio gaps.
- No severe clipping or distortion.
- Audio and visual synchronization is valid.
- Required captions are present.
- Output checksum is generated.
- Storage object can be read.

## 15.3 Editorial QA

- Editing follows approved plan.
- Source shots match their intended context.
- B-roll is relevant.
- Repeated shots are intentional.
- Visual pacing is appropriate.
- Transitions are coherent.
- Sound effects are correctly placed.
- Music does not overpower narration.
- Captions are readable.
- Brand styling is consistent.
- The ending is complete.

## 15.4 QA Classification

Possible results:

- PASS.
- PASS_WITH_WARNINGS.
- NEEDS_REVIEW.
- FAIL.
- BLOCKED.

Critical technical failures prevent successful completion.

Subjective editorial recommendations must be presented separately from objective technical failures.

## 15.5 Automatic Repair

For supported failures:

1. Identify the failing node or scene.
2. Determine whether safe automatic repair exists.
3. Generate a correction proposal.
4. Apply a bounded correction.
5. Rerun affected processing.
6. Rerun relevant QA.
7. Stop after configured attempts.
8. Report unresolved failures.

Do not create infinite repair loops.

## 15.6 Preview Gate

Only a successfully validated draft may be labelled:

VERIFIED_DRAFT.

Failed outputs may be displayed only as clearly labelled diagnostic previews when this is safe and useful.

Do not represent failed media as completed work.

---

# 16. VERIFIED PREVIEW AND USER REVIEW

## 16.1 Preview Interface

Show:

- Full-video playback.
- Scene navigation.
- Timestamp.
- Duration.
- Audio playback.
- Captions.
- Preview quality.
- Editing revision.
- QA status.

## 16.2 Before-and-After Comparison

Allow the user to compare:

- Original footage.
- Previous edit.
- New edit.
- Selected scene.
- Updated audio.
- Updated captions.

## 16.3 User Review Actions

- Accept.
- Request changes.
- Select a scene.
- Select a timeline range.
- Select one or multiple tracks.
- Ask Composer to improve.
- Restore previous revision.
- Save as draft.

The initial verified preview does not mean the final export is automatically accepted.

---

# 17. STRICT CHAT-BASED EDITING INTERACTION

## 17.1 No Conventional Manual Timeline Editing

The main Edit Mode workflow must not depend on:

- Manual clip dragging.
- Manual clip trimming.
- Manual timeline rearrangement.
- Manual keyframe placement.
- Manual effect configuration.
- Manual sound-effect placement.
- Manual clip synchronization.

These operations are performed through conversational instructions.

## 17.2 Timeline Selection Capabilities

The timeline is used for:

- Navigation.
- Inspection.
- Scene selection.
- Clip selection.
- Multiple clip selection.
- Track selection.
- Time-range selection.
- Playhead positioning.
- Scene markers.
- Selection highlighting.
- Context inspection.

The timeline must not silently modify video structure just because the user selects an element.

## 17.3 Selection Types

Allow:

- One scene.
- Multiple scenes.
- One clip.
- Multiple clips.
- One shot.
- Multiple shots.
- One audio segment.
- Multiple audio segments.
- One track.
- Multiple tracks.
- One time range.
- Multiple time ranges.
- Selected graphic elements.
- Compatible mixed-element selections.

## 17.4 Selected-Element Chat Editing

Example:

User selects Scenes 3, 5 and 7.

Prompt:

"Make all three scenes more cinematic, use slower camera movement and warmer grading."

FRAMORA:

1. Retrieves selected element IDs.
2. Retrieves project and timeline revision.
3. Identifies compatible settings.
4. Prepares structured operations.
5. Checks locked tracks and dependencies.
6. Shows the proposed changes.
7. Generates a preview when feasible.
8. Commits the operation as a reversible revision.
9. Invalidates only affected output dependencies.

## 17.5 Unselected-Element Chat Editing

Users can modify the video without selecting anything.

Examples:

- Improve the first 20 seconds.
- Remove the silence at 01:35.
- Replace repeated B-roll.
- Make the last 10 seconds more emotional.
- Reduce music throughout.
- Improve the transition before the product reveal.
- Find the weakest section.
- Create a shorter introduction.

FRAMORA must resolve the intended time range or scene identifiers.

If more than one possible target exists, ask the user to clarify.

## 17.6 Multiple-Selection Operations

Support:

- Apply common visual treatments.
- Modify multiple compatible transitions.
- Change compatible durations.
- Adjust multiple audio levels.
- Replace compatible assets.
- Change common caption styles.
- Group supported operations.
- Apply one instruction to selected scenes.

If selected elements are incompatible, identify exactly which targets can be changed and which cannot.

## 17.7 Selection Context Safety

Composer must know:

- Project ID.
- Timeline revision ID.
- Selected clip IDs.
- Selected scene IDs.
- Selected track IDs.
- Selected time ranges.
- Selection type.
- Locked state.
- Current preview revision.

Reject operations against stale or unauthorized selections.

---

# 18. COMPOSER EDIT PROPOSALS AND EXECUTION

## 18.1 Edit Intent Interpretation

Determine:

- Requested operation.
- Target elements.
- Desired parameters.
- Scope.
- Dependencies.
- User constraints.
- Whether the operation can be performed.
- Whether new approvals are required.

## 18.2 Structured Edit Operation

Conceptual fields:

- Operation ID.
- Operation type.
- Project ID.
- Target revision.
- Target element IDs.
- Parameters.
- Dependency IDs.
- Expected output.
- Validation rules.
- Reversibility.
- Execution state.

Do not allow free-form model text to become executable media commands.

## 18.3 Edit Proposal

Before committing significant edits, show:

- Requested change.
- Affected clips.
- Affected scenes.
- Affected tracks.
- What remains unchanged.
- Expected result.
- Required processing.
- Potential limitations.
- Estimated resource consumption.
- Whether previous approvals will become stale.

## 18.4 Preview and Confirmation

Users can:

- Preview.
- Accept.
- Reject.
- Modify the proposal.
- Request an alternative.
- Save for later.

Routine, low-risk operations can follow user-configured confirmation preferences where safe.

Destructive, externally costly or approval-invalidating operations require explicit confirmation.

## 18.5 Edit Execution

- Validate schema.
- Validate user permissions.
- Validate target revision.
- Validate source media.
- Validate dependencies.
- Execute through trusted application services.
- Store the operation.
- Store results.
- Update affected previews.
- Maintain recovery information.

## 18.6 Undo and Reversal

Every committed operation must be reversible where technically possible.

Undo must create a new revision or inverse operation rather than silently destroying history.

---

# 19. ADVANCED EDITING INTELLIGENCE

## 19.1 Automatic Best-Take Selection

Identify and compare:

- Multiple takes.
- Technical clarity.
- Spoken content completeness.
- Missing words.
- Visual framing.
- Audio quality.
- Delivery variation.
- Unwanted interruptions.

Provide ranked alternatives and explanations.

## 19.2 Intelligent B-roll Matching

Analyze:

- Narration meaning.
- Source clip content.
- Relevant visual objects.
- Scene objective.
- Shot type.
- Visual continuity.
- Duration.
- Editing style.

Recommend exact source time ranges.

## 19.3 Smart Pacing

Identify:

- Long repetitive shots.
- Excessively fast cuts.
- Repeated composition.
- Missing supporting visuals.
- Unnecessary pauses.
- Weak visual openings.
- Abrupt scene changes.

Propose specific changes.

## 19.4 Beat-Synchronized Editing

- Analyze audio tempo where reliable.
- Identify important beats.
- Suggest cut positions.
- Synchronize visual moments.
- Avoid excessive transitions.
- Keep speech clarity.

## 19.5 Smart Audio Ducking

- Identify speech regions.
- Reduce music underneath.
- Restore music afterward.
- Apply fades.
- Protect sound effects.
- Validate final loudness and peaks.

## 19.6 Smart Reframing

- Detect main subjects.
- Track subject location where possible.
- Reposition crops.
- Preserve important visual elements.
- Protect text safe zones.
- Adapt compositions to different aspect ratios.

## 19.7 Long Video to Short Videos

Users can request:

- Three Shorts from an interview.
- Five Reels from a documentary.
- Important highlights from a conference.
- Short product demonstrations.

Each output must have its own editing plan, timeline revision and QA record.

## 19.8 Unused Footage Recommendations

Identify:

- Unused source clips.
- Useful alternative takes.
- Suitable B-roll.
- Unused strong statements.
- Clips that may improve weak scenes.

Do not automatically insert everything the system finds.

## 19.9 Scene Replacement

Users can request replacement of an entire scene or one shot.

FRAMORA should:

- Identify the source range.
- Find alternatives.
- Check continuity.
- Recalculate timing.
- Preserve compatible audio.
- Rebuild dependent outputs.

## 19.10 Object-Based Editing

Where supported by source media and processing tools:

- Identify an object or visual region.
- Track it across frames.
- Apply a mask.
- Add overlays.
- Apply supported removal or replacement.
- Track limitations and artifacts.

Do not guarantee flawless removal where reconstruction data is unavailable.

---

# 20. CUSTOM EDITING STYLE LIBRARY

## 20.1 Style Creation

Users can create named styles:

- Cinematic Documentary.
- Premium Product Commercial.
- Fast-Paced Social Reel.
- Corporate Presentation.
- Educational Explainer.
- Luxury Brand Film.
- Minimal Interview.
- Custom style.

## 20.2 Style Properties

Each style contains:

- Editing rhythm.
- Shot-duration profile.
- Transition preferences.
- Camera vocabulary.
- Colour profile.
- Lighting direction.
- Caption rules.
- Typography.
- Motion graphics.
- Music direction.
- Sound effects.
- B-roll strategy.
- Voiceover balance.
- Ending style.
- Platform preferences.

## 20.3 Style Editing

Users can tell Composer:

- Make my style less dramatic.
- Use more natural cuts.
- Prefer longer shots.
- Reduce visual effects.
- Use warmer grading.
- Keep captions minimal.

Create new style revisions and preserve earlier versions.

## 20.4 Style Application

Users can apply:

- Entire saved style.
- Partial style characteristics.
- Custom combinations of different references.

The system must identify incompatible style combinations.

---

# 21. GRAPH-BASED SELECTIVE EDITING AND PROCESSING

## 21.1 Edit Processing Graph

Every edit project should have a dependency graph.

Node categories:

- Source inspection.
- Scene extraction.
- Shot selection.
- Audio processing.
- B-roll matching.
- Video transformation.
- Colour processing.
- Caption rendering.
- Audio mixing.
- Composition.
- Encoding.
- QA.
- Storage.

## 21.2 Node Properties

Every graph node should contain:

- Node ID.
- Type.
- Version.
- Input references.
- Parameters.
- Dependencies.
- Input fingerprint.
- Output fingerprint.
- Execution state.
- Retry count.
- Worker information.
- Error status.

## 21.3 Selective Processing

Reprocess only affected dependencies.

Examples:

| User change | Reprocessing |
|---|---|
| Subtitle modification | Caption output and dependent composition |
| Background music change | Audio mixing and final assembly |
| Scene 4 B-roll replacement | Affected scene and dependencies |
| Scene 3 colour change | Scene 3 visual processing and downstream composition |
| New transition | Relevant transition processing and assembly |
| Aspect ratio change | Affected compositions and final exports |
| Global editing style change | All affected nodes and outputs |

## 21.4 Cache Validation

Before reusing an output, verify:

- Input checksums.
- Processing parameters.
- Tool version.
- Renderer version.
- Dependency versions.
- Output integrity.
- Required compatibility.

Never trust filenames alone.

## 21.5 Failure Recovery

- Persist node state.
- Recover expired leases.
- Prevent stale workers from overwriting newer results.
- Make retries idempotent.
- Maintain operation history.
- Preserve unaffected completed outputs.

---

# 22. MAIN EDITING ENGINE

## 22.1 Execution Requirements

- Existing renderer must be inspected and reused.
- Cloud workers execute media operations.
- Python orchestrates supported processing tasks.
- FFmpeg performs registered media operations.
- Private object storage stores source, intermediate and final media.
- PostgreSQL stores authoritative editing and job state.
- BullMQ transports background tasks.

## 22.2 Cloud Worker Execution

Workers must:

- Claim jobs securely.
- Validate tenant and job ownership.
- Resolve private media.
- Validate manifest.
- Create isolated workspace.
- Execute approved operations.
- Persist progress.
- Renew leases.
- Recover interrupted work.
- Clean up temporary files safely.
- Store validated outputs.

## 22.3 Resource Limits

Configure:

- Memory.
- CPU.
- Disk space.
- Maximum job duration.
- Maximum concurrent tasks.
- Maximum input size.
- Maximum source duration.
- Maximum retry count.

## 22.4 Rendering Rules

- No AI video-generation API.
- No text-to-video services.
- No local-render fallback.
- No untrusted code execution.
- No long-running database transactions during FFmpeg work.
- No fake progress.
- No completion before mandatory QA.
- No overwrite of original source files.

---

# 23. VIDEO PREVIEW AND INTERNAL VALIDATION

## 23.1 Preview Stages

- Original media preview.
- Analyzed scene previews.
- Proposed storyboard previews.
- Draft edit preview.
- Verified draft preview.
- Final export preview.

## 23.2 Live Progress

Display genuine processing status:

- Queued.
- Inspecting media.
- Extracting scenes.
- Building editing plan.
- Rendering.
- Compositing.
- Audio mixing.
- Encoding.
- QA.
- Uploading.
- Completed.

Show scene and task progress when the worker provides reliable events.

## 23.3 Internal QA Gate

Run all required technical and editorial tests before marking an edit verified.

QA states:

- PASS.
- PASS_WITH_WARNINGS.
- NEEDS_REVIEW.
- FAIL.
- BLOCKED.

Critical failure blocks successful completion.

## 23.4 Draft Delivery

A verified draft should display:

- Video preview.
- Edit revision.
- Editing style.
- Actual output settings.
- QA report.
- Identified warnings.
- Original media references.
- Modification options.

---

# 24. TIMELINE SELECTION EXPERIENCE

## 24.1 Purpose

The timeline is a selection and inspection interface.

It is not a manual drag-and-drop editing workspace.

## 24.2 Track Categories

**Video**
- Primary footage.
- B-roll.
- Overlays.
- Graphics.
- Other visual layers.

**Audio**
- Source audio.
- Voiceover.
- Music.
- Effects.
- Ambience.

**Text**
- Captions.
- Titles.
- Labels.
- Graphics.

**Effects**
- Transitions.
- Visual effects.
- Supported processing layers.

## 24.3 Timeline Features

- Scene navigation.
- Clip selection.
- Multiple clip selection.
- Time-range selection.
- Track selection.
- Multi-track selection.
- Playhead navigation.
- Timecode.
- Scene markers.
- Waveform display.
- Thumbnails.
- Selection highlighting.
- Track visibility.
- Track inspection.
- Selection metadata.

## 24.4 Prohibited Primary Interaction Pattern

Do not make these the primary editing operations:

- Dragging clips.
- Dragging trim handles.
- Directly rearranging clips.
- Dragging keyframes.
- Manually resizing effect regions.
- Manually placing effects.
- Manual audio synchronization.

Instead, users select the target and provide instructions through Composer.

## 24.5 Multi-Selection Behavior

The user must be able to select multiple compatible elements and apply one editing instruction.

Example:

"Apply warmer colour grading to all selected scenes and reduce their transition durations."

The system must validate each selected item and clearly identify any incompatible elements.

---

# 25. FINAL EXPORT AND DELIVERY

## 25.1 Platform Targets

- YouTube.
- YouTube Shorts.
- Instagram Reels.
- TikTok.
- Facebook.
- LinkedIn.
- Pinterest.
- Snapchat.
- X.

Platform support must be based on validated, versioned configurations.

## 25.2 Aspect Ratios

- 16:9.
- 9:16.
- 1:1.
- Other supported custom dimensions.

## 25.3 Platform Adaptation

- Reframe composition.
- Adapt safe zones.
- Reposition captions.
- Reposition branding.
- Preserve subject visibility.
- Adapt opening and ending when necessary.
- Validate platform duration and output specifications.

Do not simply stretch the video to another aspect ratio.

## 25.4 Export Settings

- File format.
- Resolution.
- Frame rate.
- Video codec.
- Audio codec.
- Bitrate or quality.
- Audio sample rate.
- Naming.
- Storage destination.

## 25.5 Export QA

- File readable.
- Correct duration.
- Correct dimensions.
- Correct frame rate.
- Correct codecs.
- Audio present when expected.
- No unintended black frames.
- No severe corruption.
- Checksum validated.
- Private storage access confirmed.

## 25.6 Export History

Record:

- Export ID.
- Project ID.
- Timeline revision.
- Editing manifest.
- Target platform.
- Output settings.
- File checksum.
- Duration.
- QA status.
- Creation time.

Export is separate from social-media publishing. Publishing requires its own authorized integrations and user action.

---

# 26. PROJECT MANAGEMENT

## 26.1 Projects

Users can:

- Create editing projects.
- Rename.
- Duplicate.
- Archive.
- Restore.
- Delete with authorization.
- Resume unfinished projects.
- Open previous revisions.
- View export history.

## 26.2 Reusable Resources

- Editing styles.
- Reference profiles.
- Approved footage.
- B-roll libraries.
- Brand assets.
- Music.
- Sound effects.
- Caption styles.
- Graphic templates.

## 26.3 Project Search

Search by:

- Project name.
- Filename.
- Editing style.
- Source asset.
- Scene.
- Export.
- Date.
- Status.

---

# 27. EDITING COST AND RESOURCE CONTROL

## 27.1 Resource Estimation

Estimate:

- Input analysis cost.
- Frame extraction.
- Audio analysis.
- Reference-video analysis.
- LLM usage.
- Media storage.
- Processing duration.
- Rendering resources.
- Retry costs.
- Additional exports.

Display estimates as estimates.

## 27.2 Credits

- Reserve credits before authorized paid operations.
- Record usage.
- Settle appropriately.
- Release unused reservations.
- Prevent double charging.
- Maintain immutable ledger history.
- Preserve financial audit records.

## 27.3 Resource Controls

- Maximum upload size.
- Maximum project duration.
- Maximum reference-video duration.
- Maximum concurrent jobs.
- Agent budgets.
- Processing timeouts.
- Worker concurrency limits.
- Storage quotas.
- Retry limits.

---

# 28. INTERNAL DATA AND REVISION ARCHITECTURE

The following are conceptual data objects. They must be reconciled with existing FRAMORA migrations before implementation.

## 28.1 Core Objects

- Edit Project.
- Source Asset.
- Source Media Metadata.
- Scene Analysis.
- Shot Analysis.
- Speech Transcript.
- B-roll Classification.
- Reference Video.
- Reference Analysis.
- Editing Style Recipe.
- Editing Style Revision.
- Editing Brief.
- Editing Plan.
- Storyboard Revision.
- Edit Scene.
- Edit Shot.
- Source Clip Reference.
- Timeline Revision.
- Track.
- Clip.
- Editing Operation.
- Production Graph.
- Graph Node.
- Render Manifest.
- Render Job.
- Render Event.
- Render Output.
- QA Report.
- Export.

## 28.2 Ownership

Every object must be associated with authorized project ownership.

Where relationships include project or tenant ownership, use appropriate tenant-safe constraints and backend authorization.

## 28.3 Revision Dependencies

Examples:

**B-roll replacement**
- Invalidates the affected scene composition.
- Invalidates dependent final assembly.

**Audio change**
- Invalidates audio mixing.
- Invalidates final assembly.
- Does not automatically invalidate unaffected visual scenes.

**Editing style change**
- Invalidates only affected style-dependent nodes.

**Aspect-ratio change**
- Invalidates affected visual compositions and exports.

## 28.4 Immutable Records

Preserve:

- Original source assets.
- Approved editing plans.
- Approved manifests.
- Prior edit revisions.
- Completed output records.

Do not silently modify historical approved production records.

---

# 29. SECURITY AND PRIVACY REQUIREMENTS

## 29.1 Tenant Isolation

- No cross-tenant project access.
- No cross-tenant source access.
- No cross-tenant media downloads.
- No unauthorized export access.
- No unauthorized timeline modifications.

## 29.2 Upload Security

- File signature validation.
- Content-type validation.
- File-size limits.
- Malware scanning.
- Archive-bomb protection.
- Safe extraction.
- Controlled paths.
- Private storage.
- Checksums.
- Retention policies.

## 29.3 AI Security

- Treat all uploads as untrusted input.
- Prevent prompt injection.
- Restrict AI tools.
- Validate structured editing operations.
- Prevent arbitrary command generation.
- Prevent unauthorized asset access.
- Do not let AI approve its own render.

## 29.4 Worker Security

- Cloud isolation.
- Restricted subprocesses.
- Resource limits.
- Tenant-pinned operations.
- Durable job claims.
- Private workspaces.
- Redacted logs.
- Safe cleanup.

## 29.5 Rendering Security

- Explicit revision-bound authorization.
- Immutable source references.
- Safe rendering manifest.
- Validated operations.
- No untrusted package execution on the API server.
- No local-render fallback.

## 29.6 Security Baseline

Follow OWASP ASVS Level 2.

Critical findings block release. High-severity findings block by default.

---

# 30. FAILURE HANDLING AND RECOVERY

## 30.1 Upload Failures

- Interrupted upload.
- Invalid file.
- Unsupported codec.
- Malware detection.
- Quota exceeded.
- Storage failure.

Preserve valid previous uploads and report failures clearly.

## 30.2 Analysis Failures

- FFprobe failure.
- Corrupted media.
- Frame extraction failure.
- Audio extraction failure.
- Transcription failure.
- Scene detection failure.

Retry safe tasks and preserve completed analysis where possible.

## 30.3 Reference Analysis Failures

- Inaccessible reference.
- Invalid encoding.
- Incomplete frames.
- Unsupported audio.
- Low confidence.
- Conflicting references.

Allow the user to replace references or approve a partial analysis with clearly identified limitations.

## 30.4 Editing Plan Failures

- Missing footage.
- Invalid source timestamps.
- Contradictory instructions.
- Unsupported effects.
- Incompatible aspect ratios.
- Missing dependencies.

Do not proceed with a manifest containing unresolved critical errors.

## 30.5 Execution Failures

- Worker crash.
- Redis interruption.
- Storage failure.
- FFmpeg failure.
- Missing input.
- Invalid output.
- Expired lease.

Use durable state and bounded retries.

## 30.6 QA Failures

- Report failing tests.
- Identify exact output sections.
- Suggest corrections.
- Apply safe repairs.
- Retry only necessary dependencies.
- Do not show a failed output as a verified result.

## 30.7 Timeline and Composer Failures

- Stale selection.
- Stale revision.
- Unsupported request.
- Incompatible multi-selection.
- Concurrent changes.
- Invalid editing operation.

Reject safely without corrupting the previous edit.

---

# 31. EDIT MODE USER EXPERIENCE

## 31.1 Main Workspace

The interface should contain:

- Composer Chat.
- Project navigation.
- Media browser.
- Video preview.
- Timeline selection area.
- Inspector.
- QA report.
- Editing history.
- Processing status.

## 31.2 Light-Only Design

Follow FRAMORA's approved light-only design system.

Requirements:

- Clear hierarchy.
- Consistent spacing.
- Accessible typography.
- Responsive behavior.
- Consistent controls.
- Visible selection states.
- Clear preview states.
- Good error presentation.

## 31.3 Contextual Suggestions

Suggestions depend on the user's current editing activity.

**After upload**
- Analyze footage.
- Detect scenes.
- Find strong takes.

**After reference upload**
- Analyze style.
- Create a style recipe.
- Compare references.

**After editing plan**
- Improve pacing.
- Find better B-roll.
- Change editing direction.

**After rendering**
- Inspect weak sections.
- Improve audio.
- Change selected scenes.

**Inside timeline**
- Improve selected scenes.
- Replace selected footage.
- Change selected music.
- Apply shared effects.

## 31.4 No Forced Wizard

- Users can start anywhere.
- Users can skip optional setup.
- Users can use existing data.
- Users can return to previous stages.
- Users can issue free-form instructions.
- Users can save partial work.
- Users can resume after interruptions.
- Users can change creative direction at any point.

When a change invalidates an approval, request reapproval of the affected new revision.

---

# 32. CHAT AND EDITOR INTEGRATION CONTRACT

The Composer must understand the current editing context.

Context includes:

- Project ID.
- Current editing revision.
- Current approved plan.
- Current preview ID.
- Current timeline revision.
- Selected scenes.
- Selected clips.
- Selected tracks.
- Selected time ranges.
- Locked elements.
- Active editing style.

## Example Operations

User:

"Apply cinematic colour grading to the selected clips."

System:

- Reads the current selection.
- Validates all targets.
- Identifies supported grading operations.
- Creates a structured proposal.
- Shows affected clips.
- Displays preview.
- Commits the accepted operation.

User:

"Remove the unnecessary part after the product demonstration."

System:

- Searches the relevant sequence.
- Identifies candidate timestamps.
- Shows suggested cut ranges.
- Explains possible lost content.
- Waits for confirmation.
- Applies the accepted edit.

User:

"Make this entire video feel faster without removing the important information."

System:

- Analyzes pacing.
- Finds redundant shots.
- Finds long pauses.
- Identifies possible cut opportunities.
- Proposes a complete editing revision.
- Preserves key content.
- Requests approval.

---

# 33. API AND INTEGRATION REQUIREMENTS

Actual endpoint paths must be established by inspecting the repository and existing API contracts.

Do not invent live endpoint paths.

The backend must support capabilities for:

## Media

- Create upload intent.
- Upload media.
- Check upload status.
- Confirm upload.
- Inspect media.
- Retrieve authorized metadata.
- Delete or archive media.

## Analysis

- Start media analysis.
- Check analysis progress.
- Retrieve scene analysis.
- Retrieve transcript.
- Retrieve shot classifications.
- Retrieve B-roll recommendations.

## Reference Styles

- Analyze reference.
- Retrieve analysis.
- Generate editing recipe.
- Save style.
- Update style.
- Retrieve style revisions.

## Editing Plans

- Create editing brief.
- Generate editing plan.
- Retrieve storyboard.
- Propose scene modification.
- Apply accepted revision.
- Approve exact editing plan.

## Execution

- Submit edit job.
- Retrieve job state.
- Retrieve progress.
- Cancel supported jobs.
- Retry according to recovery rules.
- Retrieve QA results.
- Retrieve verified preview.

## Editing

- Resolve timeline selection.
- Create edit proposal.
- Validate edit.
- Commit edit revision.
- Undo supported operations.
- Restore previous revision.
- Submit selective processing job.

## Export

- Generate export.
- Retrieve export status.
- Retrieve validated output.
- Download authorized output.

Every endpoint must have:

- Auth requirements.
- Authorization rules.
- Request schema.
- Response schema.
- Error codes.
- Idempotency behavior where relevant.
- Tenant isolation.
- Tests.

---

# 34. TESTING AND VERIFICATION

## 34.1 Media Intake Tests

- Valid upload.
- Invalid file.
- Unsupported codec.
- Corrupted file.
- Large file.
- Interrupted upload.
- Resumed upload.
- Checksum mismatch.
- Cross-tenant access.

## 34.2 Footage Analysis Tests

- Metadata extraction.
- Scene detection.
- Shot classification.
- Audio extraction.
- Silence detection.
- Transcription.
- Duplicate detection.
- Thumbnail generation.
- Analysis recovery.

## 34.3 Reference Style Tests

- Single reference.
- Multiple references.
- Missing audio.
- Conflicting styles.
- Low-quality reference.
- Scene detection failures.
- Style recipe validation.
- Style versioning.

## 34.4 Editing Plan Tests

- Valid source references.
- Invalid timestamps.
- Missing assets.
- B-roll matching.
- Editing order.
- Transition constraints.
- Duration constraints.
- Revision approval.

## 34.5 Editing Execution Tests

- Source extraction.
- Clip selection.
- B-roll placement.
- Audio mixing.
- Colour processing.
- Transitions.
- Captions.
- Encoding.
- Output integrity.

## 34.6 Composer Tests

- Arbitrary editing prompt.
- Context retrieval.
- Selected-element resolution.
- Time-range interpretation.
- Ambiguous target detection.
- Structured operation generation.
- Unsupported operation rejection.
- Stale revision protection.

## 34.7 Timeline Selection Tests

- Single clip.
- Multiple clips.
- Multiple scenes.
- Track selection.
- Multiple tracks.
- Time-range selection.
- Compatible group operations.
- Incompatible selection rejection.

## 34.8 QA Tests

- Invalid output.
- Black frames.
- Frozen frames.
- Audio gaps.
- Clipping.
- Duration mismatch.
- Incorrect resolution.
- Missing tracks.
- Checksum mismatch.
- Storage access failure.

## 34.9 Recovery Tests

- Worker restart.
- Redis interruption.
- Storage interruption.
- Job lease expiry.
- Duplicate job delivery.
- Failed encoding.
- Failed QA.
- Retry after correction.
- Stale worker response.

## 34.10 End-to-End Acceptance Test

A real end-to-end test must prove:

1. User selects Edit Mode.
2. User uploads primary footage.
3. User uploads B-roll.
4. User uploads an edited reference video.
5. Media is securely processed.
6. Source footage is analyzed.
7. Reference editing style is analyzed.
8. A reusable editing style recipe is generated.
9. User reviews and approves the style.
10. FRAMORA builds an editing brief.
11. FRAMORA creates a scene-level editing plan.
12. The storyboard references actual source assets and timestamps.
13. User changes selected scenes through Composer.
14. User approves the exact editing plan.
15. The deterministic engine executes the editing.
16. Technical and editorial QA run.
17. The draft passes mandatory QA.
18. The verified draft appears in preview.
19. User selects multiple timeline scenes.
20. User requests a conversational edit.
21. FRAMORA validates the request.
22. A new reversible revision is created.
23. Only affected processing dependencies are regenerated.
24. Updated output passes QA.
25. Final video is exported and validated.

A mock renderer is not proof that the real video-editing system works.

---

# 35. IMPLEMENTATION ROADMAP

## E0 — Existing Renderer and Media Infrastructure Audit

- Inspect supplied renderer.
- Inspect FFmpeg integration.
- Inspect media storage.
- Identify reusable modules.
- Record supported operations.
- Identify gaps.
- Establish real test fixtures.

**Acceptance:** Existing capabilities and missing integrations documented with evidence.

## E1 — Edit Composer and Project Intake

- Edit Mode selection.
- Natural-language request router.
- Project selection.
- Raw media uploads.
- Persistent upload records.
- Asset permissions.

**Acceptance:** User can initiate an editing task with secure media intake.

## E2 — Footage Intelligence

- Media inspection.
- Scene detection.
- Thumbnail generation.
- Transcription.
- Shot classification.
- B-roll indexing.
- Quality analysis.

**Acceptance:** Every uploaded asset has usable analysis records and traceable timestamps.

## E3 — Reference Style Intelligence

- Reference-video upload.
- Scene and frame analysis.
- Audio analysis.
- Camera and transition analysis.
- Style recipe generation.
- Style library.

**Acceptance:** User can review and approve a structured editing style recipe.

## E4 — Edit Director and Editing Plan

- Editing objective.
- Footage matching.
- B-roll selection.
- Cut planning.
- Audio plan.
- Visual treatment.
- Editing strategy.

**Acceptance:** Generate a valid editing plan that references actual source media.

## E5 — Storyboard and Approval

- Full scene storyboard.
- Shot-level plan.
- Source timestamps.
- Chat editing.
- Revision history.
- Exact approval.

**Acceptance:** Approved editing manifest is reproducible from the approved plan.

## E6 — Deterministic Editing Execution

- Source extraction.
- Sequence composition.
- B-roll.
- Transitions.
- Colour.
- Audio.
- Captions.
- Encoding.

**Acceptance:** Actual video is produced from the approved editing manifest.

## E7 — QA and Verified Preview

- Technical QA.
- Editorial QA.
- Repair workflow.
- Preview.
- Output validation.

**Acceptance:** Only a validated draft is marked VERIFIED_DRAFT.

## E8 — Chat-Based Post-Render Editing

- Edit proposals.
- Timeline selection context.
- Multi-selection.
- Structured edit operations.
- Undo/redo.
- Revision persistence.

**Acceptance:** User can modify selected and unselected video sections through Composer.

## E9 — Selective Rerendering

- Dependency fingerprints.
- Cache validation.
- Node invalidation.
- Targeted reprocessing.
- Final reassembly.

**Acceptance:** Unaffected compatible outputs are safely reused.

## E10 — Advanced Editing Intelligence

- Best-take selection.
- B-roll intelligence.
- Beat synchronization.
- Smart reframing.
- Audio ducking.
- Long-form repurposing.
- Advanced supported effects.

**Acceptance:** Added automation produces measurable improvement without breaking existing edits.

## E11 — Export and Production Reliability

- Platform adaptation.
- Multiple exports.
- Worker monitoring.
- Recovery.
- Performance.
- Security regression.
- Operational readiness.

**Acceptance:** End-to-end editing meets the verified production release criteria.

---

# 36. NON-NEGOTIABLE EDIT MODE RULES

1. Edit Mode is a selectable Composer capability.
2. Composer Chat is the primary editing interface.
3. Users can start from any supported point.
4. No forced linear wizard.
5. Users provide original or authorized media.
6. Users can upload one or multiple reference videos.
7. Reference analysis generates a reusable editing style recipe.
8. Users can combine multiple style references.
9. Users can save and reuse custom styles.
10. Users can modify editing plans at every stage.
11. Storyboard approval is mandatory before final execution.
12. Timeline is for selection, navigation and inspection.
13. No manual drag-and-drop editing as the primary workflow.
14. All modifications are requested through conversational instructions.
15. Users can edit selected or unselected sections.
16. Multi-selection operations are supported for compatible targets.
17. All committed edits are versioned and reversible where possible.
18. Original source files are never overwritten.
19. Existing FRAMORA renderer must be inspected and reused.
20. No AI video-generation or text-to-video APIs.
21. Cloud rendering only for MVP.
22. AI-generated editing operations must be schema-validated.
23. Workers use database-authoritative authorization.
24. Internal mandatory QA runs before verified draft delivery.
25. Failed QA cannot produce a successful completion state.
26. Final exports require output validation.
27. Selective processing should avoid unnecessary full-video rerendering.
28. Source and output media must remain private and tenant-isolated.
29. No arbitrary uploaded package execution on the API server.
30. No fake analysis results, render progress or QA success.

---

# 37. FINAL PRODUCT DEFINITION

**FRAMORA Edit Mode is a conversational AI-assisted video-editing system that understands raw footage, analyzes reference editing styles, creates professional editing plans, executes deterministic media processing, validates the output and enables further editing through natural-language instructions and timeline selection.**

It combines:

- Intelligent media ingestion.
- Raw footage understanding.
- B-roll intelligence.
- Reference editing-style analysis.
- Reusable style profiles.
- Automatic editorial planning.
- Scene and shot selection.
- Professional storyboard.
- Deterministic editing.
- Audio and sound design.
- Visual effects.
- Captions and graphics.
- Internal technical and editorial QA.
- Verified preview.
- Timeline selection.
- Conversational editing.
- Multi-element operations.
- Selective processing.
- Final export.

The user provides the footage and creative direction. FRAMORA determines the editing operations, validates the plan, executes the edit and verifies the video.

**The defining product principle is that users do not manually edit the timeline. They select what they want to change and tell FRAMORA how to change it.**

---

# APPENDIX A — EXAMPLE USER EXPERIENCE

## Example 1: Cinematic Documentary

User uploads:
- 25 primary clips.
- 15 B-roll clips.
- One voiceover.
- Two reference videos.

User prompt:

"Create a premium cinematic documentary using these materials. Use the first reference for pacing and the second reference for colour and sound design."

Expected behavior:

1. Analyze the sources.
2. Analyze both references.
3. Generate a combined editing-style recipe.
4. Match footage to narration.
5. Generate storyboard.
6. Request approval.
7. Execute deterministic editing.
8. Run QA.
9. Present the verified draft.
10. Allow later chat-based revisions.

## Example 2: Product Commercial

User uploads:
- Product footage.
- Product photographs.
- Brand logo.
- Background music.
- Reference advertisement.

User prompt:

"Create a premium 45-second commercial. Use clean transitions, product close-ups, cinematic camera movement and impactful sound effects."

Expected behavior:

- Analyze product footage.
- Select best takes.
- Build commercial sequence.
- Plan music and SFX.
- Generate storyboard.
- Request approval.
- Execute edit.
- Validate duration and audio.
- Present preview.

## Example 3: Existing Video Improvement

User uploads one edited video.

User prompt:

"Improve the pacing, remove unnecessary pauses, add professional subtitles and reduce music under narration."

Expected behavior:

- Inspect source video.
- Transcribe speech.
- Detect silence.
- Create suggested cut plan.
- Generate caption track.
- Create audio treatment.
- Present an editing proposal.
- Request confirmation.
- Apply processing.
- Validate updated output.

## Example 4: Multi-Scene Change

User selects four timeline scenes.

User prompt:

"Make all selected scenes warmer and use smoother transitions. Keep the original sound."

Expected behavior:

- Resolve selected scenes.
- Identify compatible operations.
- Preserve original sound.
- Prepare edit proposal.
- Preview.
- Apply revision.
- Reprocess affected dependencies.
- Run QA.

## Example 5: Multiple Short Videos

User uploads a 20-minute interview.

User prompt:

"Find the five best moments and make five different short videos for Instagram and YouTube Shorts."

Expected behavior:

- Transcribe and analyze interview.
- Identify meaningful segments.
- Rank promising moments.
- Show suggested selections.
- Build five individual edit plans.
- Apply suitable captions and formatting.
- Validate all five exports.

---

# APPENDIX B — DEFINITION OF STATUS

Use these engineering states:

- NOT_STARTED.
- IN_PROGRESS.
- BLOCKED.
- IMPLEMENTED.
- VERIFIED.
- ACCEPTED.

IMPLEMENTED does not mean VERIFIED.

VERIFIED does not automatically mean ACCEPTED.

A planned capability must never be presented as implemented.

---

# APPENDIX C — ENGINEERING OWNERSHIP

**Frontend Engineering**
- Composer integration.
- Media upload interface.
- Video preview.
- Timeline selection.
- Editing context.
- QA result display.
- Export interface.

**Backend Engineering**
- APIs.
- Editing services.
- Authorization.
- Project state.
- Editing operations.
- Job creation.
- Queue and worker integration.
- Output lifecycle.

**Database & Security Engineering**
- Schema.
- Migrations.
- RLS.
- Constraints.
- Transaction integrity.
- Tenant-safe relationships.
- Durable execution state.

**AI Engineering**
- Footage analysis agents.
- Reference style analysis.
- Edit planning.
- B-roll matching.
- Editing proposals.
- QA recommendations.
- Composer intent routing.

**Rendering Engineering**
- Existing renderer integration.
- FFmpeg processing.
- Source extraction.
- Composition.
- Audio mixing.
- Encoding.
- Output validation.

**QA Engineering**
- Media tests.
- Editing tests.
- Security tests.
- Failure recovery.
- End-to-end verification.
- Output quality.

---

# FINAL ACCEPTANCE CONDITION

Edit Mode must not be marked complete merely because users can upload files, send a prompt or see an AI-generated storyboard.

It is complete only when an authorized user can upload real footage and reference material, receive an accurate editing analysis, approve the editing plan, obtain a real deterministic edit, pass mandatory internal QA, receive the verified video, select sections through the timeline, modify them through Composer and successfully export the updated result.

The full editing lifecycle must be tested with real media-processing components and actual persisted job states.

**FRAMORA EDIT — Upload. Describe. Review. Approve. Let FRAMORA edit.**


---

# APPENDIX D — E0 REPOSITORY & RENDERER AUDIT RECONCILIATION (VERIFIED BASELINE)

**Audit Date:** 2026-11-29  
**Audit Scope:** Authoritative repository inspection prior to implementing FRAMORA Edit Mode (`E0`)

## Verified Current Repository Capabilities
1. **Composer & Mode Infrastructure (`src/claude-shell/components/Composer.tsx`, `src/claude-shell/ClaudeCodeShell.tsx`, `server/routes/messages.ts`):**
   - Left-side Composer workspace mode selector currently supports `general` (`General Chat`, default) and `create` (`Create`, gated server-side via `cm_feature_entitlements`, `users.create_mode_enabled`, `settings.create_mode_*`, and `requireCreateModeAccess`).
   - Edit Mode must expand this selector to **three modes** (`Chat` / `general`, `Create` / `create`, `Edit` / `edit`), preserving Create Mode intact and enforcing Edit Mode access strictly server-side behind internal-only controls.
2. **Existing Deterministic Renderer (`server/lib/engine.ts`, `server/engine/py/render_shots.py`):**
   - Active engine is `vistoon-demo-kit@0.1.0`.
   - Current pipeline generates PNG still frames using Python/Pillow (`render_shots.py`), encodes slides via FFmpeg (`encodeVideo`), applies sidechain audio ducking (`mixAudio`), normalizes loudness (`masterVideo`), and runs post-render validation (`runQualityChecks`).
   - **Renderer Gap for Edit Mode:** `engine.ts` does not perform source video clipping, multi-clip concatenation, B-roll overlays, color grading, smart 9:16/16:9/1:1 reframing, subtitle burn-in, or dependency-graph node caching. Edit Mode implements a dedicated deterministic editing engine (`server/lib/edit-mode/editing-engine.ts`) using `ffmpeg`, `ffprobe`, and Python/Pillow alongside existing `media.ts`, `refs.ts`, `qa-verifier.ts`, and `engine.ts` mastering/QA.
3. **Media Validation, Reference Analysis & QA (`server/lib/media.ts`, `server/lib/refs.ts`, `server/engine/py/analyze_media.py`, `server/lib/qa-verifier.ts`):**
   - `media.ts` enforces strict binary signature sniffing (`sniffMime`, `assertMimeAllowed`), allowlisted subprocess env (`buildChildProcessEnv`), and argv-only execution (`run`, `ffmpeg`, `probeMedia`).
   - `refs.ts` + `analyze_media.py` perform real FFmpeg frame extraction, scene-cut detection (`gt(scene,0.28)`), and Pillow visual metrics (luminance, contrast, saturation, edge density, palette).
   - `qa-verifier.ts` executes real `ffprobe`, `loudnorm`, and `freezedetect` checks (`runStrictMediaQa`).
4. **Cloud Rendering Boundary & Environment (`server/lib/render-capability.ts`):**
   - `CLOUD_RENDER_WORKER_CONFIGURED` defaults to `false`; production rendering remains fail-closed unless an isolated cloud worker is configured/active. Local rendering fallback is disabled.
   - Live OpenAI (`OPENAI_API_KEY`) and ElevenLabs (`ELEVENLABS_API_KEY`) keys are unconfigured in the workspace; transcription/LLM integrations must fail honestly (`BLOCKED` / unavailable) when absent and never fabricate transcripts, metrics, or QA passes.
5. **Database & Design Governance:**
   - Migrations `001` through `019` exist; Edit Mode adds `020+` with `ENABLE` + `FORCE ROW LEVEL SECURITY` and strict tenant-pinned policies matching `016`, `018`, and `019`.
   - Active light-only UI routes under `src/pages/` and `src/components/` (`AppShell.tsx`, `DESIGN.md`) are validated via `npm run design:check` (`#FAF9F6` background + `#6244C5` accent; zero `dark:`, `--cc-*`, or `#D97757`).
