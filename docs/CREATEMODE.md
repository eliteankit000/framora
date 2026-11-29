# FRAMORA — Create Mode
## Complete Product Requirements, Functional Specification and Architecture Contract

**Version:** 1.0  
**Status:** Product requirements and design specification — not implementation approval  
**Owner product:** FRAMORA — *Where Ideas Become Motion.*  
**Feature:** Create Mode  
**Preferred path:** `docs/CREATEMODE.md`  
**Prepared:** 2026-11-29  
**Audience:** Product, design, frontend, backend, AI, data, media, rendering, QA, security and operations teams.

> **Authority and evidence rule:** This document consolidates the supplied Create Mode requirements with repository-specific architecture and governance decisions. A requirement is not evidence that a feature exists. Terms such as CURRENT, PROPOSED, BLOCKED, VERIFIED and ACCEPTED must be used precisely. No feature, provider, renderer, infrastructure service, security control or test result may be described as operational unless the repository and current test evidence demonstrate it.

---

# SECTION 1 — Document Overview

## 1.1 Purpose
Define the complete Create Mode experience and engineering contract: conversational task entry, brand intelligence, research, idea development, scriptwriting, voiceover, visual analysis, storyboard, production graph, deterministic rendering, live monitoring, timeline editing, exports, projects, cost controls, security, recovery and acceptance.

This is a requirements document, not an implementation task. It does not authorize code changes, database migrations, credential provisioning, production operations, provider purchases, renderer replacement or launch.

## 1.2 Scope
Create Mode is an explicitly selected production capability inside FRAMORA's Composer. It connects the Composer to authorized project context and specialized services while allowing users to start from any supported stage. It supports multiple campaigns, videos, revisions and exports within a reusable workspace.

## 1.3 Intended readers
Product owners, UX/UI designers, frontend and backend engineers, AI engineers, database engineers, media/rendering engineers, security specialists, QA, DevSecOps and operations.

## 1.4 Related repository documents
- [README](../README.md) — current product summary, actual stack and security hold.
- [AGENTS](../AGENTS.md) — coding-agent constraints and continuity.
- [Brand naming decision](BRAND_NAMING_DECISION.md) — official FRAMORA name and compatibility boundaries.
- [Design rulebook](../DESIGN.md) — active visual design governance.
- [PRD](../PRD.md) and [Features](../FEATURES.md) — product-level requirements.
- [System design](architecture/SYSTEM_DESIGN.md) — evidence-based current and target architecture.
- [AI provider specification](ai/AI_PROVIDER_SPEC.md) — provider gateway and AI governance.
- [Video pipeline specification](video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md) — pipeline and renderer contract.
- [Security specification](SECURITY.md) and [Development progress](DEVELOPMENT_PROGRESS.md) — security requirements and current blockers.
- [API specification](api/API_SPEC.md) and [Database schema](database/DATABASE_SCHEMA.md) — API and data contracts.

## 1.5 Terminology
- **General Chat:** standard conversational assistance without Create Mode production orchestration.
- **Create Mode:** Composer mode that can invoke authorized production workflows.
- **Brand Profile:** reusable, versioned brand and audience knowledge.
- **Campaign Brief:** campaign-specific objective, audience, offer, platform and constraints.
- **Production Plan:** validated, revision-bound declarative instructions for deterministic rendering.
- **Production Graph:** dependency graph of planning, media, composition, audio, rendering and QA nodes.
- **Timeline Revision:** immutable revision of tracks, clips, effects and keyframes.
- **Approval:** explicit user authorization bound to an exact immutable revision/hash.
- **Selective Rerender:** recomputation of only affected dependency nodes, reusing valid matching outputs.
- **Tenant:** the authenticated account/workspace boundary used for authorization and data isolation.

---

# SECTION 2 — Product Vision and Non-Negotiable Principles

## 2.1 Product vision
FRAMORA turns ideas and source material into original, editable, professionally produced videos. The user owns creative direction and approvals; AI assists with research, analysis, writing and structured planning; trusted application services validate operations; deterministic code-driven rendering creates the actual media; visual editing gives users direct control.

## 2.2 Core principles
1. Composer-first, prompt-first interaction with explicit Create Mode selection.
2. Users may enter at any supported stage; do not force a linear wizard.
3. Reuse authorized project and brand context; do not repeatedly ask for known information.
4. Persistent brand knowledge is separate from campaign-specific data.
5. Research claims require traceable evidence, source freshness and honest uncertainty.
6. Ideas must have identity/history and must not be repeatedly presented as new after use.
7. OpenAI may generate scripts and structured plans; it does not render final video frames.
8. ElevenLabs is the intended voiceover integration when configured and authorized; it is not assumed operational.
9. AI outputs are untrusted proposals, never authorization or executable code.
10. The deterministic renderer creates frames, audio mix and encoded video.
11. Reuse and inspect the supplied renderer; do not rebuild or replace it without an approved decision.
12. Cloud rendering only for the MVP; no local renderer, desktop agent or hybrid fallback.
13. Rendering requires explicit approval of the current immutable production plan.
14. Editing is non-destructive, revisioned, undoable and dependency-aware.
15. Selective rerendering must avoid recomputing unaffected nodes when fingerprints match.
16. User assets, brand profiles, scripts, voice recordings, timelines and outputs remain private and tenant-isolated.
17. No fake progress, mock success, fabricated evidence, unverified style status or false render completion.
18. A render is complete only after output storage, independent validation and mandatory QA pass.
19. Quotas, cost visibility, idempotency and emergency controls are mandatory for expensive operations.
20. Critical security findings block release; high findings block by default.

## 2.3 Explicitly out of scope for MVP
Local rendering, desktop agents, local folder access, hybrid rendering, AI video-generation/text-to-video APIs, arbitrary AI-generated code execution, automatic social publishing, and any capability not supported by a verified engine/provider integration.

---

# SECTION 3 — Repository Reality, Architecture Boundaries and Decision Reconciliation

## 3.1 Product identity
FRAMORA is the official current product name and *Where Ideas Become Motion.* is its tagline. VISTOON is the former product name. Historical records may retain VISTOON references; do not rename internal identifiers, database names, API paths, cookies, environment variables, cryptographic AAD, renderer IDs or historical audit evidence merely for branding.

## 3.2 Current implementation versus target architecture
The accessible repository documentation describes the current implementation as Vite + React 19 + TypeScript + Tailwind, Express 5 + Zod, SQLite via better-sqlite3, private local filesystem storage, a SQLite-backed/in-process job worker, and a bundled deterministic reference renderer using Python/Pillow and FFmpeg. The current implementation is a development/prototype baseline and is not a verified distributed cloud SaaS.

The repository's target architecture discusses managed PostgreSQL (Supabase is a candidate, not an accepted deployment), Redis + BullMQ, private S3-compatible object storage, separately deployed isolated workers, a server-side AI gateway, and cloud deployment. These are proposed targets unless implementation and deployment evidence proves otherwise.

| Area | Current repository evidence | Create Mode target / constraint |
|---|---|---|
| Frontend | Vite, React 19, TypeScript, Tailwind | Preserve existing app and Composer; no framework migration without decision |
| API | Express 5, TypeScript, Zod | Modular trusted backend services |
| Database | SQLite in current snapshot | PostgreSQL target requires approved migration, data preservation and recovery plan |
| Queue | SQLite-backed worker in current snapshot | Redis/BullMQ target requires real worker integration and recovery tests |
| Storage | Private local filesystem in current snapshot | Private object storage target; never claim cloud storage until configured and verified |
| AI | Small server-side provider adapter; local deterministic path exists | Capability-based gateway, approved models, schema validation, quotas and cost accounting |
| Voice | ElevenLabs intended by Create Mode | Adapter and credentials must be configured and tested before claiming operational |
| Rendering | Bundled deterministic Python/Pillow + FFmpeg reference pipeline | Reuse inspected renderer; cloud-only isolated workers; no AI video models |
| Payments | No production processor evidenced | Credit ledger and hosted payment integration require separate decisions |
| Production | Repository documents a production security hold | Do not deploy or launch until current security and operational gates pass |

## 3.3 Design-system reconciliation
The supplied Create Mode specification includes a light-only UI direction. The current repository's active `../DESIGN.md` records a later owner-approved dual-surface decision: the primary `ClaudeCodeShell` workspace at `/legacy-ui` uses its isolated dark workspace palette, while landing, authentication and studio routes remain light-only with the approved violet accent. Global dark mode is prohibited. The implementation team must follow the active `../DESIGN.md` for actual routes and components and must not leak theme tokens across surfaces. If Create Mode is moved to a different route/surface, the route-level design decision must be confirmed rather than inferred.

## 3.4 AI and renderer boundary
The AI provider specification permits text reasoning and structured planning through server-side adapters. Create Mode's OpenAI script-generation requirement must use the approved provider gateway and validated schemas. Voice generation must use an approved ElevenLabs adapter if configured. No model may generate final video frames or submit arbitrary shell commands. Renderer selection, licensing, compatibility, package provenance and runtime verification remain separate gates.

## 3.5 Approval and status semantics
- **CURRENT:** directly present in the inspected repository snapshot.
- **DOCUMENTED:** described in a repository specification but not necessarily source-verified.
- **PROPOSED:** target architecture or future capability.
- **BLOCKED:** a dependency, security gate or required decision prevents safe completion.
- **VERIFIED:** passed the exact scoped test with retained evidence.
- **ACCEPTED:** owner-approved after relevant acceptance criteria pass.
A document entry, static inspection, mock response or successful unit fixture does not make a provider, renderer, style, feature or deployment VERIFIED.

---

# FRAMORA — CREATE MODE
## Complete Functional Features & Micro-Level Product Requirements

**Version:** 1.0  
**Product:** FRAMORA — Where Ideas Become Motion  
**Mode Name:** Create  
**Primary Interface:** Composer Chat  
**Connected Workspaces:** Brand Intelligence, Research, Script Studio, Voiceover Studio, Visual Intelligence, Storyboard Studio, Render Studio and Timeline Editor.

---

# SECTION 4 — CREATE MODE: CORE EXPERIENCE

## 4.0 End-to-End User Journey

The following is the default end-to-end production path, not a forced wizard. Users may enter at any supported stage when its required inputs and dependencies already exist.

```mermaid
flowchart TD
    A[Niche and audience] --> B[Brand data intake]
    B --> C[Brand profile and approval]
    C --> D[Research and evidence]
    D --> E[Idea selection]
    E --> F[Writing style]
    F --> G[Script generation]
    G --> H[Script QA and editing]
    H --> I[Script approval]
    I --> J[Voiceover production]
    J --> K[Voiceover QA and approval]
    K --> L[Visual reference analysis]
    L --> M[Storyboard generation and editing]
    M --> N[Storyboard approval]
    N --> O[Production graph compilation]
    O --> P[Explicit render-plan approval]
    P --> Q[Cloud rendering]
    Q --> R[Live monitoring and preview]
    R --> S[Timeline editing and selective rerender]
    S --> T[Final QA]
    T --> U[Platform adaptation and export]
    V[Any supported stage] -. authorized context and dependencies .-> G
    V -. authorized context and dependencies .-> L
    V -. authorized context and dependencies .-> S
```


## 1.1 What Is Create Mode?

Create Mode is FRAMORA's complete AI-assisted video production capability, available directly inside the Composer.

It allows users to start any supported creative or production task using natural-language instructions.

Examples:

- Find trending video ideas in my niche.
- Research the latest AI business topics.
- Write a 1,500-word cinematic documentary script.
- Improve the hook of my existing script.
- Find a suitable ElevenLabs voice.
- Analyze this reference video.
- Create a storyboard for my approved script.
- Make Scene 5 more cinematic.
- Render my approved production plan.
- Edit multiple timeline elements simultaneously.
- Create YouTube Shorts and Instagram versions of my video.

## 1.2 Main Mode Selection

The Composer has two primary operating modes:

**General Chat**
- Normal conversational assistance.
- General questions and answers.
- Brainstorming and everyday tasks.

**Create**
- Activates FRAMORA's video production capabilities.
- Understands creative and production instructions.
- Accesses authorized brand, project, script, asset and video context.
- Connects the user to specialized production agents and editing tools.

Create Mode is explicitly selected by the user from the Composer input area.

### Mode selector requirements

- Display the Create option inside the Composer.
- Show the active mode clearly.
- Preserve General Chat functionality.
- Allow users to switch modes without losing conversation history.
- Preserve existing project and revision state.
- Allow the user to start with a blank project or continue an existing project.
- Display relevant suggestions after activation.
- Do not automatically force users into niche selection or onboarding.
- Do not automatically begin expensive operations after mode selection.

## 1.3 Prompt-First Interaction

Users must be able to start from any supported stage.

Examples:

| User prompt | Create Mode action |
|---|---|
| Find trending topics in my niche | Start research |
| Write a script about AI agents | Start script workflow |
| Improve this script | Open script editing |
| Generate voiceover for my script | Open voiceover workflow |
| Analyze this reference video | Start visual analysis |
| Create a storyboard | Start storyboard generation |
| Change the background music | Open audio/timeline editing |
| Render my approved project | Start render authorization |
| Change selected clips | Prepare multi-track edit |

### Composer intelligence rules

- Understand the user's requested action.
- Retrieve relevant authorized context.
- Identify missing mandatory information.
- Use existing approved information instead of asking repeatedly.
- Ask only useful, necessary questions.
- Suggest sensible defaults.
- Show recommendations as selectable cards.
- Support multiple instructions in one prompt.
- Explain which operations will be performed before consequential changes.
- Distinguish immediate operations from operations requiring approval.
- Allow the user to cancel or revise a proposed action.

**Create Mode must never become a mandatory linear wizard.**

---

# SECTION 5 — BRAND & CONTENT INTELLIGENCE

## 2.1 Niche and Industry Selection

The user can choose an existing niche or enter a custom niche.

### Suggested categories

- AI and technology.
- Software and SaaS.
- Business and entrepreneurship.
- Money and finance.
- Education.
- Health and fitness.
- Travel and tourism.
- Food and cooking.
- Beauty and fashion.
- Gaming and entertainment.
- Real estate.
- E-commerce.
- Marketing and advertising.
- News and documentary.
- Automotive.
- Sports.
- Personal development.
- Corporate and professional services.
- Custom industry.
- Help me discover my niche.

### Niche configuration

Store:

- Niche name.
- Industry.
- Subcategory.
- Description.
- Target country.
- Primary language.
- Intended platforms.
- Intended audience.
- Main content categories.
- User-defined keywords.

Niche selection must remain editable.

## 2.2 Raw Data and Reference Intake

Allow users to upload source materials that describe their business, brand, audience and content.

### Supported input categories

**Brand documents**
- Brand guidelines.
- Logo and identity files.
- Colour palettes.
- Typography references.
- Company profile.
- Brand positioning.

**Niche and audience research**
- Industry reports.
- Audience research.
- Customer personas.
- Competitor research.
- Market research.
- Content strategy documents.

**Content references**
- Previous scripts.
- Captions.
- Hooks.
- Storytelling examples.
- Reference videos.
- Presentation slides.

**Visual references**
- Images.
- Illustrations.
- Animation samples.
- Character designs.
- Moodboards.
- Video examples.

**Product and campaign materials**
- Product descriptions.
- Service information.
- Feature lists.
- Pricing documents.
- Promotion details.
- Approved marketing claims.
- Campaign briefs.

**Media**
- Voice recordings.
- Audio tracks.
- Video footage.
- Sound effects.
- Background music.
- Images and illustrations.

### File capabilities

- PDF.
- DOCX.
- PPTX.
- TXT.
- CSV.
- XLSX.
- PNG.
- JPEG.
- WAV.
- MP3.
- MP4.
- MOV.

Actual file limits and supported encodings must be enforced through server-side configuration.

## 2.3 Data Intake Interface

Users should be able to:

- Drag and drop files.
- Select multiple files.
- Upload folders where supported.
- Attach files directly in Composer.
- Import supported website URLs.
- Replace uploaded files.
- Remove files.
- See upload progress.
- Resume interrupted uploads.
- See file-processing status.
- Retry failed processing.
- Preview extracted data.
- Assign uploaded files to categories.
- Select which materials should be used for a particular project.

## 2.4 Document and Media Extraction

FRAMORA extracts useful information from uploaded files.

### Document extraction
- Text extraction.
- Heading and section extraction.
- Tables.
- Metadata.
- Important terms.
- Brand statements.
- Product claims.
- Audience descriptions.

### Image analysis
- Objects.
- Composition.
- Colours.
- Characters.
- Design characteristics.
- Typography where legible.
- Visual references.

### Audio analysis
- Speech transcription.
- Language detection.
- Speaker characteristics where appropriate.
- Speech duration.
- Audio metadata.

### Video analysis
- Video metadata.
- Scene boundaries.
- Representative frames.
- Audio track.
- Shot characteristics.
- Visual characteristics.
- Timeline structure.

### Processing safeguards

- Isolated file processing.
- File-type validation.
- File-size limits.
- Malware scanning.
- Safe archive handling.
- Checksum generation.
- Private storage.
- Extraction error reporting.
- No arbitrary execution of uploaded files or packages.

## 2.5 Brand Intelligence Profile

After analyzing the materials, FRAMORA generates a reusable structured profile.

### Profile sections

**Identity**
- Brand name.
- Logo.
- Industry.
- Niche.
- Description.
- Positioning.
- Brand mission.
- Brand personality.

**Audience**
- Primary audience.
- Secondary audience.
- Audience interests.
- Problems and needs.
- Knowledge level.
- Geographic focus.
- Language preferences.

**Writing identity**
- Brand tone.
- Vocabulary.
- Sentence preferences.
- Formality.
- Humour.
- Storytelling preferences.
- Words to avoid.
- Preferred CTA style.

**Visual identity**
- Colours.
- Fonts.
- Illustration style.
- Character styles.
- Background preferences.
- Composition rules.
- Camera preferences.
- Animation characteristics.

**Content strategy**
- Content categories.
- Preferred formats.
- Platform preferences.
- Publishing objectives.
- Content pillars.
- Recurring series.
- Preferred video lengths.

**Business information**
- Products.
- Services.
- Features.
- Offers.
- Approved prices.
- Verified claims.
- Website and contact references.

## 2.6 Profile Evidence and Confidence

Every important extracted field must have:

- Field value.
- Source reference.
- Source location when available.
- Extraction timestamp.
- Confidence or evidence status.
- User verification status.
- Last-modified version.
- Change history.

Possible evidence states:

- Extracted.
- Verified.
- User-provided.
- Suggested.
- Missing.
- Conflicting.
- Expired or needs review.

FRAMORA must not invent missing business information or convert an AI assumption into an approved brand fact.

## 2.7 Brand Profile Approval and Versioning

Users can:

- Edit every profile field.
- Accept AI suggestions.
- Reject suggestions.
- Add new information.
- Compare profile versions.
- Restore previous versions.
- Approve the current profile.

Approved campaigns must reference an exact profile revision.

Updating a permanent brand profile must not silently rewrite old approved videos or production manifests.

---

# SECTION 6 — INTELLIGENT COMPOSER AND RESEARCH ENGINE

## 3.1 Automatic Next-Step Recommendations

After brand onboarding, Composer suggests relevant next actions.

Examples:

- Find trending topics in your niche.
- Research high-potential video ideas.
- Discover breakout competitor videos.
- Find content gaps.
- Generate fresh original ideas.
- Create a product promotion.
- Build a content calendar.
- Develop a recurring video series.

These are optional recommendations, not mandatory steps.

## 3.2 Natural-Language Research Requests

The user may enter any research request.

Examples:

- Find 20 trending video ideas in my niche.
- Find trending AI agent topics in India.
- Research breakout YouTube videos about SaaS.
- Find Instagram Reel ideas for a skincare brand.
- Find competitor videos with unusual audience interest.
- Discover topics with growing demand.
- Research video ideas for a new product launch.
- Find content gaps in the real-estate industry.
- Give me original topics about online business.
- Find fresh topics that I have never used.

## 3.3 Research Request Interpretation

The system extracts:

- Search topic.
- User's niche.
- Country.
- Region.
- Language.
- Platform.
- Target audience.
- Time period.
- Content format.
- Desired idea count.
- Research objective.
- Excluded topics.
- Previously used ideas.

Explicit prompt instructions override default research preferences for that session.

Temporary research choices must not overwrite the permanent brand profile.

## 3.4 Research Sources

Use platform-specific sources where accessible.

**YouTube**
- Breakout videos.
- Research and search-interest signals.
- Content gaps.
- Video publication dates.
- Available engagement signals.
- Relevant public creator content.

**TikTok**
- Trending topics.
- Hashtags.
- Industry trends.
- Regional trend data.
- Relevant content formats.

**Instagram**
- Relevant publicly accessible Reels.
- Topic patterns.
- Available trend signals.
- Current platform-specific creative trends.

**Google Trends**
- Search interest.
- Geographic demand.
- Related search terms.
- Emerging and declining interest.

**Other sources**
- Public websites.
- News publications.
- Industry publications.
- Competitor websites.
- Public social posts.
- Other approved data sources.

Respect source access restrictions, rate limits, privacy requirements and platform terms.

Do not assume access to private account analytics without authorization.

## 3.5 Internal Research Agents

**Intent Analyst**
- Understands natural-language requests.
- Resolves ambiguous instructions.
- Identifies research requirements.

**Research Planner**
- Chooses relevant sources.
- Decides the search strategy.
- Sets time and regional filters.

**Trend Research Agent**
- Discovers current topic signals.
- Finds relevant trends.
- Records evidence and dates.

**Competitor Research Agent**
- Identifies relevant competitors.
- Finds breakout content.
- Analyzes formats and angles.

**Content Gap Agent**
- Identifies underserved topics.
- Finds audience questions.
- Detects missing explanatory content.

**Idea Generation Agent**
- Creates original ideas.
- Develops alternative angles.
- Uses the approved brand identity.

**Idea Ranking Agent**
- Scores research opportunities.
- Explains the ranking.
- Removes duplicates and unsuitable topics.

## 3.6 Idea Evaluation

Each idea should have an explainable evaluation.

Suggested scoring dimensions:

- Niche relevance.
- Audience demand.
- Trend freshness.
- Platform suitability.
- Competition.
- Content gap.
- Originality.
- Brand fit.
- Production feasibility.

Never claim guaranteed virality.

Distinguish:

- Trending now.
- Emerging opportunity.
- Breakout content.
- Evergreen demand.
- Original AI-generated idea.

These categories must never be mixed.

## 3.7 Research Results Interface

Each idea card should contain:

- Rank.
- Title.
- Topic description.
- Original angle.
- Suggested hook.
- Target audience.
- Platform suggestions.
- Recommended video format.
- Evidence references.
- Source dates.
- Country or region.
- Trend category.
- Brand-fit assessment.
- Competition insights.
- Production complexity.
- Estimated duration.

Actions:

- Select.
- Save.
- Reject.
- Archive.
- Find similar.
- Find alternative angle.
- Research deeper.
- Compare ideas.
- Add to calendar.

## 3.8 Idea History and Duplicate Prevention

Maintain persistent idea records with statuses:

- DISCOVERED.
- SAVED.
- SELECTED.
- IN_PRODUCTION.
- PUBLISHED.
- REJECTED.
- ARCHIVED.

Use similarity checks across title, topic, core angle and content description.

A previously used broad topic may be researched again with a genuinely new angle, but exact duplicates should be avoided by default.

## 3.9 Research Evidence

Each research run must store:

- User query.
- Resolved search parameters.
- Sources consulted.
- Source URLs.
- Observation timestamps.
- Retrieved information.
- Evidence used for each ranking.
- Research completion status.
- Data availability limitations.

The system must never fabricate trend statistics, view counts, engagement rates or platform rankings.

---

# SECTION 7 — IDEA-TO-SCRIPT WORKFLOW

## 4.1 Selecting a Video Idea

When a user chooses an idea:

- Save the selected idea.
- Link it to the project.
- Preserve research references.
- Preserve its original angle.
- Create a video brief.
- Retrieve the approved brand profile.
- Identify missing video-specific information.
- Present suggested next actions in Composer.

The user can modify the selected idea before scripting.

## 4.2 Campaign and Video Brief

A campaign/video brief should contain:

- Selected idea.
- Topic.
- Video objective.
- Target audience.
- Platform.
- Country and language.
- Desired duration.
- Main message.
- Key facts.
- Required product or brand information.
- CTA.
- Creative constraints.
- Reference materials.
- User-specific instructions.

The user can enter all of this naturally through chat.

---

# SECTION 8 — SCRIPT WRITING STYLE INTELLIGENCE

## 5.1 Writing Style Discovery

Before writing, determine the best writing direction.

Analyze:

- Approved brand tone.
- Previous approved scripts.
- Uploaded reference scripts.
- Chosen niche.
- Audience.
- Platform.
- Topic.
- Video objective.

If the user provides a reference script, analyze its stylistic characteristics.

Extract:

- Hook structure.
- Sentence length.
- Vocabulary.
- Storytelling approach.
- Pacing.
- Emotional development.
- Suspense.
- Humour.
- Explanation depth.
- Transitions.
- CTA placement.

Do not reproduce a copyrighted reference script or treat a sample as permission to copy it.

## 5.2 Writing Style Selection

Offer recommended writing approaches.

Possible styles:

- Cinematic storytelling.
- Investigative documentary.
- Educational explainer.
- Conversational.
- Persuasive.
- Emotional storytelling.
- Informative documentary.
- News analysis.
- Humorous.
- Story-driven advertisement.
- Direct-response advertisement.
- UGC-style narration.
- Founder-led storytelling.
- Custom hybrid style.

Each style recommendation should include:

- Explanation.
- Example hook.
- Tone description.
- Suitable video types.
- Expected narrative characteristics.

## 5.3 Ask for a Reference When Useful

Composer should naturally ask:

"Do you have a script or narration whose writing style you like?"

Available actions:

- Upload reference script.
- Paste reference text.
- Choose uploaded example.
- Use existing approved writing style.
- Let FRAMORA recommend styles.

If the user does not provide a reference, the system recommends suitable writing styles.

Do not block script creation just because no reference exists.

## 5.4 Custom Writing Direction

Allow instructions such as:

- Cinematic suspense with intelligent humour.
- Professional but conversational.
- Strong storytelling without excessive drama.
- Simple language for beginners.
- Documentary narration with factual depth.
- Direct and persuasive sales copy.

Multiple writing characteristics can be combined into one custom style profile.

---

# SECTION 9 — SCRIPT LENGTH AND DURATION CONFIGURATION

## 6.1 Duration Selection

Users can select:

- Custom word count.
- Custom spoken duration.
- Short-form presets.
- Medium-form presets.
- Long-form presets.
- Custom ranges.

Example presets:

- 15 seconds.
- 30 seconds.
- 45 seconds.
- 60 seconds.
- 90 seconds.
- 3 minutes.
- 5 minutes.
- 8 minutes.
- 10 minutes.
- 15 minutes.
- 20 minutes.
- Custom.

## 6.2 Word Count Estimation

Calculate an initial target.

Formula:

Estimated spoken minutes = Target word count ÷ Expected words per minute.

Use a configurable narration pace.

The initial estimate must account for:

- Language.
- Narration type.
- Pauses.
- Emotional delivery.
- Sentence structure.
- Intended speaking pace.

Do not claim exact final audio duration from a word count alone.

## 6.3 Duration Recommendation

Composer should recommend a suitable length based on:

- Topic complexity.
- Audience.
- Platform.
- Storytelling structure.
- Video objective.
- Required explanations.
- Available research.

The user retains control over the final duration.

## 6.4 Final Duration Calibration

After voice selection:

- Generate a short sample.
- Measure its actual duration.
- Estimate the full narration duration.
- Adjust the script target if needed.
- Generate audio.
- Measure actual final audio duration.
- Use real alignment timestamps for editing.

---

# SECTION 10 — OPENAI SCRIPT GENERATION ENGINE

## 7.1 Script Generation

Use the approved OpenAI API integration.

Provide structured input:

- User request.
- Selected idea.
- Approved brand profile revision.
- Audience.
- Writing style.
- Script length.
- Language.
- Video objective.
- Research evidence.
- CTA rules.
- Content restrictions.
- User-specific instructions.

Generate structured script segments instead of unstructured text alone.

## 7.2 Script Structure

The writer should generate appropriate components:

- Hook.
- Introduction.
- Context.
- Narrative development.
- Main explanation.
- Supporting evidence.
- Examples.
- Emotional or suspense beats.
- Transitions.
- Payoff.
- Conclusion.
- CTA.

Not every video requires every component. The writing engine should choose an appropriate structure.

## 7.3 Script Data Fields

Every script revision should preserve:

- Script ID.
- Revision ID.
- Segment IDs.
- Segment order.
- Segment type.
- Text.
- Word count.
- Estimated duration.
- Writing direction.
- Delivery suggestion.
- Source references.
- QA status.
- Content hash.

## 7.4 Script Writing Quality

The system should evaluate:

**Hook**
- Is the opening relevant?
- Does it create a useful curiosity gap?
- Does it communicate the premise?
- Does it avoid misleading promises?

**Narrative**
- Is the development logical?
- Are transitions natural?
- Is the pacing appropriate?
- Are there unnecessary repetitions?

**Retention**
- Are the sections engaging?
- Are important questions resolved?
- Are payoffs delivered?
- Is unnecessary filler removed?

**Factual quality**
- Are factual statements supported?
- Are figures traceable?
- Are claims appropriately qualified?
- Are current facts checked?

**Brand quality**
- Does it match the writing style?
- Is the audience addressed appropriately?
- Does it respect brand vocabulary and CTA rules?

**Speech quality**
- Does it sound natural when spoken?
- Are sentences appropriately structured?
- Are pronunciation risks identified?

## 7.5 Script QA and Correction

Run separate validation checks.

Possible outcomes:

- PASS.
- WARNING.
- NEEDS_REVISION.
- BLOCKED.

Critical factual and policy problems must not be hidden by other positive scores.

Provide correction suggestions and rerun affected checks after changes.

---

# SECTION 11 — PROFESSIONAL SCRIPT EDITOR

## 8.1 Editor Layout

Provide:

- Main editable script.
- Segment navigation.
- Word and character counts.
- Estimated duration.
- Writing-style inspector.
- QA report.
- Composer panel.
- Revision history.

## 8.2 Word-Level Editing

Users can:

- Select individual words.
- Replace words.
- Delete words.
- Insert words.
- Change punctuation.
- Correct spelling.
- Adjust capitalization.
- Split sentences.
- Merge sentences.

## 8.3 Paragraph-Level Editing

Users can:

- Add paragraphs.
- Delete paragraphs.
- Reorder paragraphs.
- Rewrite paragraphs.
- Shorten or expand paragraphs.
- Change paragraph delivery direction.
- Lock approved paragraphs where supported.

## 8.4 Multi-Selection

Allow users to select multiple script sections.

Operations:

- Rewrite all selected sections.
- Change their tone.
- Shorten them.
- Expand them.
- Improve transitions.
- Remove repeated ideas.
- Adjust narration style.

## 8.5 Chat-Based Script Editing

Examples:

- Make the opening more mysterious.
- Change the hook to a question.
- Rewrite paragraph 4.
- Reduce the entire script to 1,000 words.
- Preserve all facts but improve storytelling.
- Add an emotional transition.
- Remove the repetitive explanation.
- Make the ending stronger.

Composer must identify the target segments and show proposed changes.

## 8.6 Undo, Redo and Revision History

- Maintain reversible edit history.
- Compare script revisions.
- Restore previous versions.
- Show changed paragraphs.
- Identify affected word counts and durations.
- Track AI-generated versus manual edits.
- Preserve original and approved versions.

## 8.7 Script Approval

- User reviews final script.
- User can inspect QA findings.
- User can accept or reject recommendations.
- Approval applies to an exact revision and content hash.
- Subsequent modifications create a new revision.
- Only the approved script may be used to generate the corresponding final voiceover.

---

# SECTION 12 — ELEVENLABS VOICEOVER STUDIO

## 9.1 Voice Source

Support:

- Authorized ElevenLabs voice library.
- Authorized custom voices.
- Uploaded voice recordings.
- Previously approved voice configurations.

Users must have appropriate voice and cloning permissions.

## 9.2 Voice Discovery

Provide filtering by:

- Language.
- Accent.
- Voice presentation.
- Age impression.
- Narration suitability.
- Naturalness.
- Energy.
- Available model.
- Voice availability.

Allow comparison using a common sample from the selected script.

## 9.3 Voice Settings

Where supported by the selected voice and model:

- Voice ID.
- Model ID.
- Speed.
- Stability.
- Similarity.
- Style exaggeration.
- Speaker boost.
- Pronunciation dictionary.
- Audio tags.
- Delivery instructions.
- Pause direction.

Maintain a voice-model capability registry. Hide unsupported settings instead of pretending they work.

## 9.4 Emotion and Delivery System

Available delivery directions:

- Neutral.
- Calm.
- Excited.
- Suspenseful.
- Sad.
- Confident.
- Curious.
- Serious.
- Humorous.
- Energetic.
- Dramatic.
- Custom.

Users can:

- Set a global delivery direction.
- Configure per-paragraph emotion.
- Configure per-sentence delivery where supported.
- Preview changes.
- Regenerate individual sections.
- Compare alternative voice performances.

Neutral delivery should be a real option.

## 9.5 Voiceover Timing

- Estimate duration before generation.
- Measure generated audio.
- Align transcript with actual audio.
- Identify word timings.
- Identify pauses.
- Identify uncertain alignments.
- Support manual timing corrections.

Use the appropriate ElevenLabs capabilities for speech generation and forced alignment.

## 9.6 Voiceover Editing

- Play and pause audio.
- Jump to individual segments.
- Regenerate one segment.
- Replace a voice.
- Adjust settings.
- Edit pronunciation.
- Adjust pauses.
- Rebuild alignment.
- Compare audio revisions.
- Approve a voiceover revision.

A script change must invalidate affected audio and timing.

## 9.7 Voiceover QA

Check:

- Audio availability.
- Duration.
- Clipping.
- Distortion.
- Silence anomalies.
- Missing segments.
- Incorrect pronunciation where detectable.
- Transcript mismatch.
- Alignment validity.

---

# SECTION 13 — VISUAL REFERENCE ANALYSIS

## 10.1 Visual Input Selection

Users can:

- Choose predefined visual styles.
- Upload one reference video.
- Upload multiple reference videos.
- Upload images.
- Upload a moodboard.
- Provide a visual description.
- Reuse previously approved visual profiles.

## 10.2 Reference Video Analysis

Analyze:

**Visual characteristics**
- Composition.
- Subject placement.
- Colours.
- Contrast.
- Lighting.
- Depth.
- Background details.
- Texture.

**Camera**
- Static shots.
- Pan.
- Tilt.
- Zoom.
- Tracking.
- Camera movement speed.
- Framing.

**Animation**
- Character movement.
- Object motion.
- Camera transitions.
- Motion timing.
- Easing characteristics.
- Layer movement.
- Effects.

**Editing**
- Cut frequency.
- Shot duration.
- Transitions.
- Pacing.
- Scene changes.
- Visual continuity.

**Sound**
- Background music.
- Sound effects.
- Impact sounds.
- Ambience.
- Audio transitions.
- Intensity patterns.

**Typography**
- Text placement.
- Hierarchy.
- Animation.
- Font characteristics where identifiable.

## 10.3 Visual Style Profile

Create a versioned, editable style profile containing:

- Style description.
- Colour rules.
- Camera rules.
- Animation vocabulary.
- Character treatment.
- Composition rules.
- Transition rules.
- Typography rules.
- Sound direction.
- Reference frame links.
- Analysis confidence.
- Unresolved questions.

## 10.4 Style Application

Allow three approaches:

1. Faithful broad creative direction.
2. Enhanced cinematic interpretation.
3. Original FRAMORA creative interpretation.

Use authorized references. Do not promise pixel-identical copying of another creator's copyrighted video, footage or original expressive sequence.

## 10.5 Visual Reference QA

Check:

- Reference quality.
- Media duration.
- Frame extraction success.
- Audio extraction success.
- Scene-detection confidence.
- Missing analysis data.
- Ambiguous visual details.
- Rights and authorization status.

---

# SECTION 14 — ASSET AND MEDIA LIBRARY

## 11.1 Asset Management

Create a project-level asset library.

Categories:

- Characters.
- Backgrounds.
- Images.
- Videos.
- Voiceovers.
- Music.
- Sound effects.
- Fonts.
- Logos.
- Illustrations.
- Overlays.
- Other media.

## 11.2 Asset Features

- Upload.
- Replace.
- Rename.
- Search.
- Filter.
- Preview.
- Inspect metadata.
- Check checksum.
- See usage references.
- See dependent scenes.
- Track licensing and permissions.
- Archive unused assets.
- Prevent unauthorized cross-project access.

## 11.3 Character Consistency

Maintain approved reusable character definitions containing:

- Character ID.
- Appearance.
- Proportions.
- Colours.
- Clothing.
- Expressions.
- Reference images.
- Animation constraints.
- Approved version.

Changing the canonical character design must not silently modify already approved videos.

---

# SECTION 15 — STORYBOARD STUDIO

## 12.1 Storyboard Generation

Combine:

- Approved script.
- Approved voiceover.
- Word-level alignment.
- Visual style.
- Assets.
- Platform format.
- Video duration.
- Brand profile.

Generate:

- Sequences.
- Scenes.
- Shots.
- Narration associations.
- Visual descriptions.
- Character positions.
- Camera instructions.
- Animation instructions.
- Transitions.
- Sound-effect cues.
- Music instructions.

## 12.2 Scene Hierarchy

Video → Sequence → Scene → Shot → Visual Elements.

Every element should have a stable ID, properties, timing and dependencies.

## 12.3 Storyboard Interface

Allow:

- Full storyboard overview.
- Scene cards.
- Shot cards.
- Scene thumbnails.
- Narration associations.
- Duration.
- Asset references.
- Camera direction.
- Sound directions.
- Scene status.
- Approval state.

## 12.4 Scene-Level Editing

Users can:

- Add scenes.
- Delete scenes.
- Reorder scenes.
- Split scenes.
- Merge suitable scenes.
- Change scene duration.
- Change the background.
- Change characters.
- Change camera direction.
- Change animation.
- Modify sound effects.
- Change transitions.
- Regenerate selected storyboards.

## 12.5 Chat-Controlled Storyboard Editing

Examples:

- Make Scene 3 more dramatic.
- Change the camera in Scene 5.
- Use the same character in Scenes 2 and 6.
- Add a close-up shot.
- Make the transition smoother.
- Replace the background.
- Reduce this scene's duration.

The system must show a proposed patch and affected elements.

## 12.6 Storyboard Approval

- Approve individual scenes.
- Lock selected scenes.
- Approve the full storyboard.
- Compare versions.
- Restore previous versions.
- Approve the complete production plan.

Approval applies to the exact production revision and hash.

---

# SECTION 16 — INTERNAL AI AGENT ARCHITECTURE

## 13.1 Master Orchestrator

Responsibilities:

- Understand production state.
- Select the correct agent.
- Supply authorized context.
- Manage dependencies.
- Check outputs.
- Enforce budgets.
- Request approvals.
- Record execution traces.

## 13.2 Specialist Agents

**Brand Analyst**
- Analyzes brand information.
- Maintains profile suggestions.

**Research Agent**
- Researches topics and trends.
- Maintains evidence.

**Idea Agent**
- Generates original video ideas.

**Script Director**
- Defines writing direction and structure.

**Script Writer**
- Creates structured narration.

**Script Critic**
- Evaluates editorial quality.

**Factual QA Agent**
- Identifies unsupported claims.

**Voice Director**
- Plans voice and delivery settings.

**Visual Analyst**
- Analyzes reference characteristics.

**Scene Director**
- Plans scenes and shots.

**Camera Planner**
- Creates camera directions.

**Motion Planner**
- Creates animation instructions.

**Character Continuity Agent**
- Checks design consistency.

**Sound Designer**
- Creates audio production plans.

**Storyboard QA**
- Checks storyboard completeness.

**Render Coordinator**
- Coordinates deterministic worker execution.

**QA Intelligence**
- Diagnoses issues and proposes corrections.

## 13.3 Agent Execution Rules

Each agent must have:

- Defined purpose.
- Restricted permissions.
- Typed inputs.
- Typed outputs.
- Approved tools.
- Model configuration.
- Token and cost budget.
- Timeout.
- Retry policy.
- Execution trace.
- Error handling.

Agents must not directly execute arbitrary shell commands, SQL or user-supplied packages.

Use TypeScript orchestration and deterministic validation.

Not every operation requires AI. Graph sorting, file checksums, frame calculations and media probing must use reliable code.

---

# SECTION 17 — GRAPH-BASED PRODUCTION ENGINE

## 14.1 Production Graph

Create a directed execution graph from the approved production manifest.

Node categories:

- Script preparation.
- Asset preparation.
- Scene generation.
- Character generation.
- Camera animation.
- Composition.
- Audio processing.
- Subtitle generation.
- Encoding.
- QA.
- Upload.

## 14.2 Node Properties

Every node needs:

- Node ID.
- Node type.
- Node version.
- Input references.
- Dependency IDs.
- Configuration.
- Input fingerprint.
- Output references.
- Execution state.
- Attempts.
- Resource requirements.
- Error information.

## 14.3 Graph Features

- Dependency resolution.
- Cycle detection.
- Schema validation.
- Bounded parallel execution.
- Retry support.
- Output caching.
- Checksum validation.
- Node invalidation.
- Selective re-execution.
- Execution recovery.

## 14.4 Deterministic Execution

The graph specifies what to execute. Trusted backend and renderer components execute the work.

Do not let AI-generated graph configuration execute arbitrary commands.

The graph should remain bound to the approved production revision.

---

# SECTION 18 — MAIN VIDEO RENDERING ENGINE

## 15.1 Render Preflight

Before rendering:

- Verify exact production approval.
- Verify manifest hash.
- Verify all required assets.
- Verify renderer compatibility.
- Verify storage availability.
- Verify voiceover and alignment.
- Verify frame dimensions.
- Verify timeline.
- Verify output settings.
- Verify credit authorization.

Stop submission when mandatory checks fail.

## 15.2 Rendering Stages

1. Job claim.
2. Workspace creation.
3. Asset resolution.
4. Asset verification.
5. Scene preparation.
6. Character rendering.
7. Scene rendering.
8. Camera and motion processing.
9. Compositing.
10. Transition processing.
11. Audio synchronization.
12. Audio mixing.
13. Mastering.
14. Video assembly.
15. Encoding.
16. Output validation.
17. QA.
18. Upload.
19. Storage verification.
20. Atomic completion and settlement.

## 15.3 Rendering Rules

- Cloud rendering only for MVP.
- Reuse existing renderer.
- No AI video-generation APIs.
- No local-render fallback.
- Do not rebuild a working renderer unnecessarily.
- Use isolated cloud workers.
- Apply CPU, memory and disk limits.
- Use controlled workspace paths.
- Apply bounded parallelism.
- Use durable job leases.
- Use safe retries.
- Persist recoverable progress.

## 15.4 Render Settings

Where supported:

- Resolution.
- Aspect ratio.
- Frame rate.
- Codec.
- Container.
- Audio sample rate.
- Audio codec.
- Quality preset.
- Bitrate or quality target.
- Output file settings.

## 15.5 Render Job Status

Provide valid status and transition handling.

Example states:

- QUEUED.
- VALIDATING.
- PREPARING.
- RENDERING.
- MIXING.
- MASTERING.
- QUALITY_CHECKING.
- UPLOADING.
- COMPLETED.
- FAILED.
- CANCELLED.

The exact state list must match the approved database contract.

Terminal states cannot be reversed. Retry creates a new job.

---

# SECTION 19 — LIVE RENDER MONITORING AND PREVIEW

## 16.1 Render Dashboard

Show:

- Job status.
- Current stage.
- Current scene.
- Completed scenes.
- Running scenes.
- Waiting scenes.
- Failed scenes.
- Retry count.
- Actual progress.
- Current warnings.
- Output status.

## 16.2 Preview Features

- Scene preview thumbnails.
- Completed low-resolution segments where available.
- Preview playback.
- Audio preview where ready.
- Timeline position.
- Scene-level playback.
- Updated preview after an accepted edit.

Do not simulate a real-time final-resolution video feed.

## 16.3 Job Controls

- Pause where technically supported.
- Resume where safely supported.
- Cancel.
- Retry failed jobs.
- View error details.
- View render history.
- Download only validated and authorized results.

---

# SECTION 20 — PROFESSIONAL MULTI-TRACK TIMELINE EDITOR

## 17.1 Editor Layout

Include:

- Video preview panel.
- Timeline.
- Track controls.
- Asset browser.
- Inspector panel.
- Composer Chat.
- Playback and navigation toolbar.
- Undo/redo.
- Export settings.

## 17.2 Track Types

**Video**
- Main scene clips.
- Scene overlays.
- Character layers.
- Background layers.
- Graphics.

**Audio**
- Voiceover.
- Background music.
- Sound effects.
- Ambience.

**Text**
- Captions.
- Subtitles.
- Titles.
- Callouts.

**Effects**
- Transitions.
- Filters.
- Transformations.
- Other supported effects.

## 17.3 Clip Editing

- Select.
- Move.
- Trim.
- Split.
- Delete.
- Duplicate.
- Group.
- Ungroup.
- Copy.
- Paste.
- Replace source.
- Resize.
- Reorder layers.

## 17.4 Timeline Accuracy

- Frame-accurate playhead.
- Timecode display.
- Snap.
- Grid.
- Markers.
- Zoom.
- Horizontal scroll.
- Track resizing.
- Clip alignment.
- Scene boundaries.
- Keyframes.

## 17.5 Multi-Selection

Support selection across multiple compatible tracks.

Users can:

- Select several clips.
- Select multiple scenes.
- Select multiple effects.
- Select multiple audio sections.
- Apply shared settings.
- Move selected groups.
- Adjust timing.
- Change volume.
- Update compatible transitions.
- Apply approved visual treatments.

Show conflicts before executing incompatible group operations.

## 17.6 Inspector Panel

Settings depend on selection type.

**Video element**
- Position.
- Scale.
- Rotation.
- Opacity.
- Crop.
- Timing.
- Effects.

**Audio element**
- Volume.
- Fade in.
- Fade out.
- Mute.
- Timing.
- Balance where supported.

**Animation element**
- Duration.
- Keyframes.
- Motion parameters.
- Easing.
- Transform properties.

**Text element**
- Text.
- Font.
- Size.
- Colour.
- Position.
- Animation.
- Timing.

## 17.7 Keyframes

Support:

- Position.
- Scale.
- Rotation.
- Opacity.
- Volume.
- Other registered compatible parameters.

## 17.8 Timeline-to-Composer Connection

Composer should understand:

- Current project.
- Selected timeline revision.
- Playhead position.
- Selected tracks.
- Selected clips.
- Selected elements.
- Active inspector properties.

Example:

"Make these three selected clips warmer and reduce the transition duration."

Composer creates a validated edit proposal. User previews and confirms it.

## 17.9 Non-Destructive Editing

- Preserve source assets.
- Store edits as structured operations.
- Maintain revision history.
- Support undo and redo.
- Allow restoration.
- Track dependent nodes.
- Preserve the original approved render.
- Generate new revisions for modifications.

## 17.10 Selective Rerendering

When an edit occurs:

- Identify affected graph nodes.
- Determine downstream dependencies.
- Reuse unaffected cached outputs when fingerprints match.
- Re-execute the minimum required work.
- Assemble a new output.
- Run mandatory QA.

Examples:

- Subtitle change should not require character animation regeneration.
- Music change should not require visual scene rendering.
- Character motion change should invalidate its relevant visual composition.
- Global frame-rate change can invalidate extensive downstream work.

---

# SECTION 21 — COMPOSER-BASED CREATIVE EDITING

## 18.1 Universal Instructions

Users can instruct FRAMORA about any supported stage.

Examples:

- Research a new topic.
- Change the writing style.
- Improve a paragraph.
- Regenerate voiceover.
- Change visual direction.
- Redesign a scene.
- Add animation.
- Change music.
- Edit selected clips.
- Change export dimensions.

## 18.2 Context Resolution

Composer determines:

- Current project.
- Current production stage.
- Current selection.
- Active script or timeline revision.
- Referenced assets.
- User intent.
- Required permissions.
- Required approval.

## 18.3 Change Proposal

Before applying meaningful changes, show:

- What will change.
- What will remain unchanged.
- Affected elements.
- Dependent operations.
- Potential rerender cost.
- Whether new approval is required.

## 18.4 Change Execution

- Validate proposed operations.
- Check user permissions.
- Check revision freshness.
- Execute through trusted backend functions.
- Record results.
- Preserve previous state.
- Update affected preview.

Never expose unrestricted AI tool execution.

---

# SECTION 22 — EXPORT AND SOCIAL MEDIA ADAPTATION

## 19.1 Platform Targets

Initial platform support:

- YouTube.
- YouTube Shorts.
- Instagram Reels.
- TikTok.
- Facebook.
- LinkedIn.
- Pinterest.
- Snapchat.
- X.

Platform settings must be maintained as versioned configuration because platform specifications can change.

## 19.2 Format Adaptation

- 16:9.
- 9:16.
- 1:1.
- Other explicitly supported dimensions.

## 19.3 Platform Adaptation

- Reframe composition.
- Adjust title safe zones.
- Reposition captions.
- Recalculate crop.
- Preserve critical visual information.
- Adapt duration where needed.
- Rebuild compatible exports.

Do not automatically stretch videos into other aspect ratios.

## 19.4 Multiple Exports

Generate several approved variants from one production project.

Examples:

- YouTube full video.
- YouTube Shorts teaser.
- Instagram Reel.
- LinkedIn landscape edit.
- Facebook promotional cut.

Each export should have its own format configuration, output reference and QA result.

## 19.5 Download and Delivery

- Preview.
- Download.
- View metadata.
- View checksum.
- Access authorized private output.
- Manage export history.

Publishing to social platforms is a separate integration and authorization feature; export support must not be confused with automatic publishing.

---

# SECTION 23 — PROJECT AND CAMPAIGN MANAGEMENT

## 20.1 Multiple Videos per Workspace

Support:

- One persistent brand profile.
- Multiple campaigns.
- Multiple video projects.
- Multiple scripts.
- Multiple voiceovers.
- Shared approved assets.
- Multiple visual profiles.
- Multiple production revisions.
- Multiple exports.

## 20.2 Campaign Management

Each campaign stores:

- Campaign name.
- Objective.
- Product or service.
- Target audience.
- Selected platform.
- Creative brief.
- Approved brand revision.
- Connected video projects.
- Campaign assets.
- Status.

## 20.3 Project History

Maintain:

- Recent projects.
- In-progress projects.
- Completed videos.
- Draft scripts.
- Saved ideas.
- Failed render jobs.
- Previous exports.
- Reusable creative presets.

## 20.4 Project Search

Search by:

- Project name.
- Campaign.
- Idea.
- Script title.
- Video status.
- Asset.
- Date.

---

# SECTION 24 — COST, CREDITS AND RESOURCE CONTROL

## 21.1 Cost Estimation

Before expensive operations, estimate the expected resource requirements.

Potential cost contributors:

- OpenAI tokens.
- Research operations.
- ElevenLabs characters.
- Voice generation.
- Media storage.
- Rendering duration.
- Worker resources.
- Repeated rendering.
- Additional exports.

Estimates must be labelled as estimates, not guaranteed final charges.

## 21.2 Credit Management

- Display expected credits.
- Display available credits.
- Reserve credits before authorized paid rendering.
- Record consumption.
- Release unused reservations.
- Settle only after successful completion.
- Preserve immutable ledger records.
- Prevent duplicate charges.
- Maintain idempotency.

## 21.3 Resource Controls

- Per-user limits.
- Per-job resource limits.
- Render concurrency limits.
- Agent token budgets.
- Model usage limits.
- Retry limits.
- File-size restrictions.
- Storage quotas.

---

# SECTION 25 — SECURITY AND PRIVACY

Create Mode must follow the FRAMORA security baseline.

## 22.1 Tenant Isolation

- Every project belongs to an authorized tenant.
- Brand profiles remain private.
- Scripts remain private.
- Voice recordings remain private.
- Reference videos remain private.
- Render outputs remain private.
- Timeline revisions remain private.

## 22.2 Upload Security

- Validate content types.
- Verify file signatures.
- Enforce size limits.
- Scan files.
- Protect against malicious archives.
- Isolate processing.
- Prevent path traversal.
- Prevent storage abuse.

## 22.3 AI Security

- Treat uploaded material as untrusted data.
- Prevent prompt injection.
- Use strict structured outputs.
- Validate all generated operations.
- Restrict tools and permissions.
- Never trust model output as authorization.
- Require server-side checks.

## 22.4 Rendering Security

- Cloud workers only in MVP.
- Isolated execution.
- Controlled subprocess commands.
- Resource limits.
- Private workspaces.
- Restricted file access.
- No arbitrary package execution.
- No local rendering fallback.

## 22.5 Approval Security

Rendering requires explicit approval of the current immutable production plan.

Changing approved production inputs requires a new revision.

A completed render must have validated output and mandatory QA.

---

# SECTION 26 — FAILURE HANDLING AND RECOVERY

## 23.1 Research Failures

- Source unavailable.
- Incomplete research.
- Outdated evidence.
- Duplicate results.
- No matching topics.

Show honest limitations and alternative research options.

## 23.2 Script Failures

- Invalid model response.
- Incorrect format.
- Unsupported content.
- Missing sources.
- QA failure.
- Interrupted generation.

Preserve completed work and allow safe retries.

## 23.3 Voiceover Failures

- Provider unavailable.
- Invalid voice.
- Unsupported model setting.
- Generation interruption.
- Alignment failure.

Preserve prior approved audio.

## 23.4 Visual and Storyboard Failures

- Missing references.
- Failed frame extraction.
- Ambiguous style analysis.
- Invalid scene configuration.
- Missing assets.

Allow users to replace inputs or edit affected scenes.

## 23.5 Rendering Failures

- Worker crash.
- Redis outage.
- Asset retrieval failure.
- FFmpeg failure.
- Invalid output.
- QA failure.
- Storage failure.

Use durable state, leases, bounded retries and controlled recovery.

## 23.6 Timeline Failures

- Stale revision.
- Conflicting multi-selection.
- Invalid effect.
- Missing dependency.
- Unsupported operation.

Reject invalid edits without corrupting previous versions.

---

# SECTION 27 — HISTORY, COLLABORATION AND USER CONTROL

## 24.1 Revision History

Maintain revisions for:

- Brand profiles.
- Campaign briefs.
- Scripts.
- Voice settings.
- Voiceovers.
- Visual style profiles.
- Storyboards.
- Production graphs.
- Timelines.
- Exports.

## 24.2 Collaboration Readiness

Prepare architecture for future team collaboration:

- Project owners.
- Editors.
- Reviewers.
- Viewers.
- Approval permissions.
- Change history.
- Activity tracking.

Do not assume every team feature must be in MVP.

## 24.3 Notifications

Provide relevant notifications for:

- Research completion.
- Script QA completion.
- Voiceover completion.
- Storyboard approval required.
- Rendering started.
- Rendering failed.
- Video completed.
- Export ready.

Use in-app notifications first; other notification channels can be added later.

---

# SECTION 28 — INTERNAL TECHNICAL ARCHITECTURE

## 25.1 Existing Approved Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + TypeScript + Vite 8 |
| Backend | Node.js + Express 5 + TypeScript |
| Database | PostgreSQL |
| Queue | BullMQ + Redis |
| Styling | Tailwind CSS |
| AI orchestration | TypeScript application services |
| Script intelligence | OpenAI API |
| Voice | ElevenLabs API |
| Media analysis | Existing approved tooling and vision/audio models |
| Video rendering | Existing deterministic renderer |
| Encoding | FFmpeg |
| Storage | Private S3-compatible storage |

No unnecessary framework migration.

## 25.2 Core Services

- Composer Orchestration Service.
- Brand Intelligence Service.
- File Ingestion Service.
- Research Service.
- Idea Management Service.
- Script Service.
- Script QA Service.
- Voiceover Service.
- Media Analysis Service.
- Visual Style Service.
- Storyboard Service.
- Production Graph Service.
- Timeline Editing Service.
- Render Job Service.
- Worker Orchestration Service.
- QA Service.
- Export Service.

## 25.3 Core Data Objects

- Workspace.
- Brand Profile.
- Brand Profile Revision.
- Uploaded Asset.
- Campaign.
- Campaign Brief.
- Research Run.
- Research Evidence.
- Video Idea.
- Idea History.
- Script Project.
- Script Revision.
- Script Segment.
- Script QA Report.
- Voice Session.
- Voiceover Revision.
- Word Alignment.
- Visual Reference.
- Visual Style Profile.
- Storyboard Revision.
- Scene.
- Shot.
- Production Graph.
- Render Node.
- Render Manifest.
- Render Job.
- Render Event.
- Render Output.
- Timeline Revision.
- Track.
- Clip.
- Timeline Operation.
- Export.

The final database model must be reconciled with the existing schema before implementation. Do not create duplicate tables merely because a conceptual object appears in this specification.

## 25.4 Agent Architecture

- Central orchestrator.
- Registered agents.
- Versioned prompts.
- Typed input and output schemas.
- Model capability registry.
- Token budgets.
- Tool restrictions.
- Execution traces.
- Retry and timeout controls.
- Human approval checkpoints.

Agents propose. Trusted application services validate and execute.

## 25.5 Revision Dependency Management

Every major object should identify its dependencies.

Example:

Script change:
- Invalidates affected voiceover.
- Invalidates affected alignment.
- May invalidate scene timing.
- May invalidate storyboard and downstream render nodes.

Music change:
- Invalidates the affected audio composition.
- Does not automatically invalidate character animation.

Subtitle change:
- Invalidates affected caption composition and final assembly.
- Does not automatically invalidate unrelated scene rendering.

Use dependency fingerprints to avoid unnecessary work.

---

# SECTION 29 — FRONTEND USER EXPERIENCE REQUIREMENTS

## 26.1 Overall Layout

Provide a consistent workspace:

- Composer Chat.
- Project navigation.
- Contextual production panel.
- Main editing canvas.
- Preview.
- Asset library.
- Inspector.
- Status and progress.
- Revision history.

## 26.2 Light-Only Design

Follow the approved FRAMORA light-only design system.

Use:

- Clear visual hierarchy.
- Comfortable spacing.
- Consistent control dimensions.
- Accessible contrast.
- Responsive layouts.
- Keyboard accessibility.
- Clear empty states.
- Clear loading states.
- Clear error states.

## 26.3 Contextual Suggestions

Recommendations must change with the user's current activity.

Examples:

Research stage:
- Find more ideas.
- Compare competitors.
- Research the selected topic.

Script stage:
- Improve hook.
- Change tone.
- Shorten.
- Add evidence.

Voiceover stage:
- Compare voices.
- Change delivery.
- Regenerate segment.

Storyboard stage:
- Improve selected scene.
- Change camera.
- Modify pacing.

Timeline stage:
- Apply effects.
- Change selected clips.
- Adjust audio.

## 26.4 Avoid Forced Wizards

Users may:

- Start at any stage.
- Use existing project data.
- Upload only the required materials.
- Skip optional settings.
- Return to previous tasks.
- Switch between chat and visual editing.
- Resume incomplete work.
- Modify approved work through new revisions.

The system must enforce actual dependencies, not arbitrary UI restrictions.

---

# SECTION 30 — TESTING AND ACCEPTANCE REQUIREMENTS

## 27.1 Functional Tests

- Create Mode selection.
- Mode switching.
- Arbitrary task entry.
- Context resolution.
- File uploads.
- Brand extraction.
- Profile versioning.
- Research requests.
- Research evidence.
- Idea selection.
- Duplicate prevention.
- Writing-style selection.
- Script generation.
- Script QA.
- Word editing.
- Revision history.
- Script approval.
- Voice configuration.
- Voice generation.
- Audio alignment.
- Reference-video analysis.
- Visual style approval.
- Storyboard editing.
- Storyboard approval.
- Production graph validation.
- Render submission.
- Live progress.
- Multi-track editing.
- Multi-selection.
- Selective rerender.
- Export and download.

## 27.2 Security Tests

- Cross-tenant file access denied.
- Cross-tenant project access denied.
- Unauthorized asset access denied.
- Prompt injection cannot grant tools.
- Uploaded packages never execute on the API server.
- Secrets never appear in logs.
- Stale approval cannot authorize a new render.
- Duplicate submissions cannot charge twice.
- Invalid QA cannot mark a render complete.

## 27.3 Reliability Tests

- API restart.
- Worker restart.
- Redis interruption.
- Storage interruption.
- Duplicate queue delivery.
- Expired lease.
- Partial upload failure.
- Interrupted voice generation.
- Failed scene render.
- Failed encoding.
- QA rejection.
- Retry and recovery.

## 27.4 Real End-to-End Acceptance Journey

The full Create Mode must be tested using real integrations wherever credentials and services are available:

1. Select Create in Composer.
2. Upload brand and raw content data.
3. Generate and approve brand profile.
4. Request trend research through chat.
5. Select a research result.
6. Select a writing style.
7. Generate script using OpenAI.
8. Run script QA.
9. Edit the script manually and through chat.
10. Approve the script.
11. Select an authorized ElevenLabs voice.
12. Generate a voice sample.
13. Configure emotion and speed.
14. Generate final audio.
15. Obtain actual duration and word alignment.
16. Approve the voiceover.
17. Upload or select visual references.
18. Generate and approve visual style profile.
19. Generate complete storyboard.
20. Edit individual scenes.
21. Approve storyboard.
22. Compile immutable production graph.
23. Approve exact rendering revision.
24. Submit render job.
25. Execute actual deterministic cloud rendering.
26. Display genuine progress.
27. Validate output.
28. Edit multiple timeline elements.
29. Selectively regenerate affected outputs.
30. Perform final QA.
31. Export platform-specific versions.

Do not mark an integration verified based solely on mocked responses.

---

# SECTION 31 — IMPLEMENTATION PRIORITY

Recommended delivery order:

| Milestone | Main functionality |
|---|---|
| M0 | Existing renderer and repository audit |
| M1 | Composer Create Mode and routing |
| M2 | Brand Intelligence and data ingestion |
| M3 | Research and idea discovery |
| M4 | Script generation and Script Studio |
| M5 | Voiceover Studio |
| M6 | Visual Reference Intelligence |
| M7 | Storyboard and Production Graph |
| M8 | Main Render Engine |
| M9 | Live rendering and preview |
| M10 | Multi-track editor |
| M11 | Platform adaptation and exports |
| M12 | Complete security, performance and production verification |

R1 backend and database security foundations must remain a prerequisite for production execution.

Do not postpone inspection of the supplied renderer until M8.

Build vertical slices with working frontend, backend, storage, validation and tests.

---

# SECTION 32 — NON-NEGOTIABLE PRODUCT RULES

1. General Chat remains FRAMORA's main chat experience.
2. Create Mode is explicitly selectable in Composer.
3. Create Mode can start from any supported task.
4. No forced linear wizard.
5. No repeated questions when approved information exists.
6. Permanent brand knowledge and campaign data remain separate.
7. Research evidence must be real and traceable.
8. Ideas must not be repeatedly suggested as new.
9. OpenAI writes scripts, not final video frames.
10. ElevenLabs generates voiceover only when supported and authorized.
11. AI cannot execute arbitrary shell commands or packages.
12. Reference analysis produces original, authorized production direction.
13. Script and storyboard approvals bind to exact revisions.
14. Rendering requires explicit approval.
15. Deterministic code renders videos.
16. The existing renderer must be reused and inspected.
17. Cloud rendering only in MVP.
18. User assets remain private and tenant-isolated.
19. Editing is reversible and versioned.
20. Multi-selection operations require validation.
21. Selective rerendering should avoid unnecessary recomputation.
22. A render completes only after output validation and mandatory QA.
23. No fake progress or fabricated QA success.
24. Critical security findings block production release.

---

# SECTION 33 — FINAL PRODUCT DEFINITION

**FRAMORA Create Mode** is a complete conversational video production environment.

It brings together:

- Brand intelligence.
- Niche understanding.
- Current trend research.
- Competitor analysis.
- Original idea discovery.
- Script style intelligence.
- OpenAI-powered scriptwriting.
- Professional script editing.
- Script QA.
- ElevenLabs voiceover.
- Emotion and delivery customization.
- Voiceover alignment.
- Visual reference analysis.
- Creative direction.
- Asset management.
- Storyboard generation.
- Scene and shot editing.
- Internal mini-agents.
- Graph-based production.
- Deterministic video rendering.
- Live preview.
- Professional multi-track editing.
- Multi-selection operations.
- Chat-controlled timeline editing.
- Selective rerendering.
- QA and export.

**The user chooses what to create and controls the creative direction. FRAMORA's intelligence systems plan and assist. The graph engine organizes production. Deterministic rendering creates the actual video. The user retains control through Composer and visual editing tools.**

The final result should be a reusable professional production workspace in which multiple videos, campaigns, scripts, brand assets and exports can be managed without starting from scratch each time.

---

## Additional Governance — Open Decisions and Dependencies

The following decisions must be resolved through the repository's established decision process before implementation where they materially affect architecture, cost, security or user-visible behavior:

1. Final production database and migration approach (current SQLite versus target PostgreSQL/Supabase).
2. Production object-storage provider, region, encryption, signed-URL TTL and lifecycle.
3. Queue/worker hosting, Redis topology, worker isolation runtime and egress policy.
4. Which supplied renderer package is the approved commercial SaaS engine; confirm provenance, license, dependencies, entry points and actual output.
5. Whether OpenAI and ElevenLabs accounts, models, API permissions, regional availability, terms and budgets are approved.
6. Research-source integrations, API terms, freshness guarantees and supported geography/platform coverage.
7. Credit pricing, conversion rates, refund policy, payment provider, tax and legal requirements.
8. Exact supported codecs, durations, resolutions, frame rates, aspect ratios and export profiles per verified renderer.
9. Retention and deletion periods for uploads, transcripts, voice recordings, generated outputs, logs and backups.
10. Collaboration scope for MVP versus future readiness.
11. Notification delivery channels beyond in-app notifications.
12. Independent security review, penetration test owner and formal release authority.

Do not infer the missing `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`; the repository README and coding-agent instructions record that it has not been supplied. Do not invent its requirements or treat another plan as its substitute.

## Additional Governance — Implementation Priority

Deliver vertical slices with UI, API, persistence, authorization, validation, tests and operational evidence. Recommended sequence:

1. **M0 — Audit and security foundations:** inspect the repository and current state; resolve critical auth/admin/MFA/recovery/tenant-isolation blockers; preserve data.
2. **M1 — Composer Create Mode:** explicit mode selection, context resolution, permission checks and safe task routing.
3. **M2 — Brand intelligence and ingestion:** private uploads, extraction, profile evidence and versioning.
4. **M3 — Research and ideas:** traceable research, evidence ledger, ranking, history and duplicate prevention.
5. **M4 — Script Studio:** writing-style selection, OpenAI gateway integration, deterministic length checks, QA, editing and approval.
6. **M5 — Voiceover Studio:** approved ElevenLabs integration, settings, segmentation, timing, alignment and QA.
7. **M6 — Visual intelligence and assets:** secure reference analysis and reusable profiles.
8. **M7 — Storyboard and production graph:** structured scenes/shots, graph validation, revision dependencies and approval binding.
9. **M8 — Renderer integration:** inspect and reuse the approved deterministic renderer; verify licensing and isolated execution.
10. **M9 — Cloud rendering and preview:** durable queue, isolated workers, real progress, output QA and private delivery.
11. **M10 — Timeline editor:** non-destructive editing, multi-selection, keyframes and selective rerender.
12. **M11 — Platform exports:** aspect-ratio adaptation and multiple output variants; no automatic publishing unless separately authorized.
13. **M12 — Production verification:** load, cost, security, recovery, monitoring, backup restore, rollback and controlled beta.

The sequence is dependency-aware, not a promise of delivery dates. Security foundations and renderer inspection must begin early and cannot be deferred until final hardening.

## Additional Governance — Testing and Acceptance

A feature is not complete because a screen or endpoint exists. Acceptance requires the relevant UI, API, persistence, authorization, validation, failure handling, tests, logs and documentation.

Minimum verification layers:
- Unit tests for deterministic counters, validators, graph operations, fingerprints, cost calculations and state transitions.
- Database integration tests using production-like non-owner roles and real tenant policies.
- API tests for authentication, authorization, validation, rate limits, idempotency and error redaction.
- AI contract tests for schema validity, prompt injection, untrusted output and provider failure.
- Upload/archive tests for MIME/signature mismatch, traversal, symlinks, decompression bombs, size limits and cleanup.
- Worker tests for isolation, egress, resource limits, cancellation, retries, crash recovery and duplicate delivery.
- Renderer integration tests using the actual approved engine, not a static slideshow or mock.
- Output QA for container, codec, audio/video streams, dimensions, FPS, duration, synchronization, black/frozen frames, clipping, loudness, true peak, size and private download.
- Browser E2E tests for mode selection, context reuse, editing, approvals, render monitoring and export.
- Performance/load tests for API, database, queue, storage, AI spend and render capacity.
- Recovery tests for database backup restore, object recovery, worker interruption and rollback.

Security baseline: OWASP ASVS Level 2 plus stronger controls for authentication, MFA, tenant isolation, uploads, package inspection, AI tool authorization and rendering. No unresolved Critical vulnerability may ship. High findings block public launch by default. Independent security review, incident tabletop and restore testing are required release evidence, not documentation checkboxes.

## Additional Governance — Definition of Done and Change Control

Create Mode is accepted only when:
- The approved requirements are traceable to implemented behavior.
- General Chat remains intact and Create Mode is explicitly selectable.
- Users can begin from any supported stage without forced wizard restrictions.
- Brand and campaign data are separated, private and revisioned.
- Research evidence and idea history are persisted and auditable.
- Script generation, QA, editing, exact length and approvals are tested.
- Voiceover integrations are real, authorized and independently verified.
- Reference analysis reports only measurable/observed attributes.
- Storyboards and production graphs are validated, revisioned and approval-bound.
- The actual approved deterministic renderer produces valid output in isolated cloud workers.
- Timeline edits are non-destructive and invalidate only affected dependencies.
- Exports are adapted, validated and privately delivered.
- Costs, credits, quotas and retries are idempotent and auditable.
- Tenant isolation, security, backups, monitoring, rollback and incident procedures are verified.
- All unresolved decisions and known limitations are recorded.
- Product owner and security release authority accept the evidence.

Any requirement change must record rationale, affected sections, compatibility/data implications, security implications, migration/rollback approach and approval. Do not silently change the product scope or upgrade a status based on documentation alone.

---

## Appendix A — Source-to-Section Mapping

Sections 4–33 preserve the supplied micro-level Create Mode specification. Original part titles are retained as section titles, with a three-section offset after the document overview, product vision and repository/architecture reconciliation.

## Appendix B — Repository Evidence and Limits

Repository inspection for this documentation task confirmed the FRAMORA repository, current README, package manifest, brand decision, active design rulebook, development progress ledger, backend architecture, security specification, AI provider specification, system design, video pipeline specification and renderer traceability documentation. The task did not execute the application, run tests, inspect a live deployment, provision providers or verify a cloud renderer. Current-state statements are documentary/source-level claims and must be re-verified before engineering execution.

