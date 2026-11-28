# FRAMORA — Phase 0 UI/UX Unslop Baseline Audit & Governance Reconciliation Proposal

**Date:** 2026-11-28  
**Phase:** Phase 0 (Read-Only Inspection & Proposed Governance Change List)  
**Target Repo Root (App):** `C:/Users/LAPTOP WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora`  
**Outer Governance Root:** `C:/Users/LAPTOP WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA`  
**Prior Architecture Spec:** [UI_IMPLEMENTATION_SPEC.md](../../UI_IMPLEMENTATION_SPEC.md)  

> **Evidence Labels:**
> - `VERIFIED` — Observed directly in source files, config, scripts, static screenshots, contrast calculations, or read-only headless Chromium inspection (`http://127.0.0.1:3000`).
> - `INFERRED` — Conservative structural deduction without authenticated browser runtime trace.
> - `PROPOSED` — Recommended target or unapplied change requiring owner authorization before editing.
> - `UNKNOWN` — Not observable without authenticated session credentials (e.g., live visual screenshots of `/app/studios/*`).
> - `BLOCKED` — Gated behind explicit owner governance authorization or unresolved external decision (`CONF-001`, `CONF-006`/`COM-01..17`).

---

## 1. Executive Baseline Status

1. **Git / Rollback Baseline (`VERIFIED`):** Git IS initialized at app root `framora/.git` (`HEAD` `1fe6c5d` *"Initial FRAMORA repository commit with renderer recovery reports"*, created `2026-11-28T11:19:46`; outer governance root `FRAMORA/FRAMORA/FRAMORA/FRAMORA` has no `.git`). Working tree before this Phase 0 report had zero modified/untracked files; current `git status --short` shows only `?? docs/audit/UI_UX_UNSLOP_BASELINE.md`. Note: `DESIGN.md`, `CLAUDE.md`, `GEMINI.md`, and `.agents/` in the outer governance root sit **outside** `framora/.git`.
2. **Unslop Skill Compatibility (`VERIFIED`):** `.agents/skills/unslop/` is a **manual agent redline workflow + optional Node capture scripts** — it does **not** auto-modify React/CSS source files. However, applying it verbatim conflicts with FRAMORA's `48px` TopBar, `768px` centered column, `strokeWidth={1.75}` icon rule, and brand SVG logo unless scoped carefully (Section 2).
3. **Architecture Reality (`VERIFIED`):** Two disconnected UI systems coexist: `src/claude-shell/` (30 files, `--cc-*` tokens, Dark `#1F1E1D` default + `#D97757`, Lucide icons, unauthenticated `/` mock fallback) and `src/pages/*` + `src/components/*` (28 files, Tailwind light-only `#FAF9F6` + `#6244C5` violet, custom inline SVGs, `<RequireAuth>`, broken `/app/*` navigation links missing `/studios/`).
4. **Governance Gate (`BLOCKED`):** `.agents/rules/framora-design.md`, `GEMINI.md`, `CLAUDE.md` §2/§6, `PRD.md`, `FEATURES.md`, and `REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`) still mandate **light-only + `#6244C5` violet** and must not be edited until explicit owner authorization of the proposed governance change list (Section 10).

---

## 2. Inspection of `.agents/skills/unslop/` Workflow (`VERIFIED`)

Inspected all files in `C:/Users/LAPTOP WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/.agents/skills/unslop/`:
- `SKILL.md` (236 lines), `agents/openai.yaml` (4 lines)
- `references/signs.md` (122 lines), `references/tokens.md` (137 lines), `references/visuals.md` (84 lines), `references/effects.md` (113 lines), `references/rtl.md` (72 lines), `references/refs.md` (17 lines)
- `scripts/snapshot.mjs` (197 lines), `scripts/story.mjs` (505 lines), `scripts/story-path.mjs` (27 lines)

### 2.1 Modes, Scripts & Side-Effect Assessment
| Component | Capability / Mode | File Modification / Side Effects | Dependencies & Windows Compatibility |
|---|---|---|---|
| **Agent Audit & 9-Pass Workflow** (`SKILL.md`, `signs.md`) | Step 1 (screen audit) → Step 2 (`signs.md` redline list) → Step 3 (Heavy/Light/No slop triage) → Step 4 (**Stop and confirm direction**) → Step 5 (`9 passes` in order: Spacing, Color, Icons, Copy, Type, Layout, Details, Visuals, Motion) → Step 6 (Checklist). | **Read-only until Step 5 edits.** Does **not** contain any automatic CLI scanner, codemod, or AST rewriter. | Zero dependencies; human/agent manual review only. |
| **`scripts/snapshot.mjs`** | Launches Chromium via `playwright` or `playwright-core`, scrolls viewport, inlines `<style>` & images, writes standalone `<out.html>` + `<out>.live.png`. Supports `--dark`, `--light`, `--width`, `--height`. | Writes `<out.html>` and `<out>.live.png` to the specified path if invoked manually (not safe unless pointed outside tracked source or explicitly desired). | Compatible with installed `playwright-core ^1.65.0`; requires `CHROME_PATH` env var on Windows because hardcoded paths only check macOS/Linux binaries (`L57`). |
| **`scripts/story.mjs` + `story-path.mjs`** | Optional presentation MP4 renderer: diffs CSS steps `.s1..sN` in `unslop-story/story.html` using Chromium + `ffmpeg`. | Creates temporary frames & MP4 output; `--play` previews without writing MP4. Ignored unless building a presentation video (`SKILL.md:187`). | Needs `playwright-core` AND `ffmpeg` on system `PATH` (`execFileSync("ffmpeg")` on `L33` fails if relying only on `node_modules/ffmpeg-static` unless PATH added). |
| **Exclusions / Ignore Mechanisms** | None (no `.unslopignore` config file exists). Exclusion relies on manual agent triage per `SKILL.md:40-44` ("No slop... Never change a good screen") and FRAMORA rules in `.agents/rules/framora-design.md:6`. | N/A | N/A |

### 2.2 React + CSS Compatibility & Rule Conflicts with FRAMORA
- **Compatible:** Tailwind CSS + CSS custom properties (`theme.css`), `@media (prefers-reduced-motion)`, Lucide icons, 4px grid, nested radius math, contrast minimums (`4.5:1`), sentence-case headers, removing `animate-pulse`/`transition-all`/glows/blur/uppercase-tracking.
- **Direct Conflicts with FRAMORA Approved Decisions (Reject/Override in FRAMORA):**
  1. `tokens.md:19` (`56–64px` top bar) & `SKILL.md:128` (*"Never shrink an app into a narrow centered column"*) **CONFLICT** with Owner-Locked `48px` `TopBar.tsx` and `768px` centered chat/composer (`DESIGN.md` §2). Keep `48px` + `768px` for chat, `max-w-6xl` for Studio/Admin pages.
  2. `tokens.md:114` / `SKILL.md:97` (`strokeWidth 1.5`) **CONFLICT** with `DESIGN.md` §5 (`strokeWidth={1.75}`) and legacy `Icons.tsx` (`1.7`). Standardize on **`1.75`** (`lucide-react`).
  3. `tokens.md:28-51` (`#12110f` Warm Dark / `#f7f4ee` Warm Light) **CONFLICT** with Owner-Approved FRAMORA palette (`#FAF9F5` light default, `#1C1C1B`/`#1F1E1D` dark alternate, `#D97757` terracotta). Keep FRAMORA's `--cc-*` tokens.
  4. `SKILL.md:66,211` explicitly exempts real product brand logo files: preserve FRAMORA's SVG logo (`public/framora-logo*.svg` + `Logo.tsx`) rather than replacing it unprompted.

---

## 3. Route Inventory & Navigation Defects (`src/App.tsx`, `AppShell.tsx`, `pages/*`) `[VERIFIED]`

### 3.1 Registered Routes (`src/App.tsx:48-92`)
| Route Pattern | Guard | Component | Theme / Notes |
|---|---|---|---|
| `/`, `/code`, `/app`, `/app/chat`, `/app/code` | **NONE** | `ClaudeCodeShell` (`src/claude-shell/ClaudeCodeShell.tsx`) | Unauthenticated requests fall back silently to mock `Alex Rivera`. Dark `#1F1E1D` default. |
| `/classic` | Public | `Landing` (`src/pages/Landing.tsx`) | Legacy light-only `#FAF9F6` + `#6244C5`. Links `/app` (jumps from light-violet to dark-terracotta shell!). |
| `/signin`, `/signup` | Public | `SignIn`, `SignUp` (`src/pages/Auth.tsx`) | Light-only `#FAF9F6`. MFA TOTP prompt works on `/signin`; **no Forgot Password, Email Verification, or Admin Recovery UI** despite backend endpoints in `server/routes/auth.ts:520-760`. |
| `/app/studios` (index -> `Projects`), `/dashboard`, `/projects`, `/projects/:projectId`, `/script`, `/dna`, `/references`, `/video`, `/library`, `/templates`, `/queue`, `/settings` | `<RequireAuth>` | `<AppShell>` + corresponding legacy page | Light-only `#FAF9F6` + `#6244C5`. Redirects to `/signin` when unauthenticated (`VERIFIED` in Chromium). Visuals `UNKNOWN` (unauthenticated barrier). |
| `/app/studios/admin` | `<RequireAuth admin>` | `<AppShell>` + `Admin` (`src/pages/Admin.tsx`) | Legacy admin console (users, audit logs, packages, styles, kill switches). |
| `*` | Public | Inline 404 `<EmptyState>` (`App.tsx:83-88`) | `"Back to workspace"` `<a href="/app">` (triggers full reload + jumps to `ClaudeCodeShell`). |
| *Unmounted* | N/A | `ChatWorkspace` (`src/pages/ChatWorkspace.tsx`) | Imported on `App.tsx:7`, zero `<Route>` entries. |

### 3.2 Complete List of Broken Internal Links (`VERIFIED`)
Every link below targets `/app/*` rather than `/app/studios/*` and resolves to the `*` **404 Not Found** page:
- **`src/components/AppShell.tsx`:** `L13` (`/app/code` -> works but enters `ClaudeCodeShell`), `L14` (`/app/chat` -> works, exits Studios shell), **`L15` `/app/projects`, `L16` `/app/templates`, `L21` `/app/script`, `L22` `/app/dna`, `L23` `/app/references`, `L24` `/app/video`, `L25` `/app/library`, `L133` `/app/admin`, `L135` `/app/settings`, `L227` `/app/projects`, `L289` `/app/projects`, `L598` `/app/video`, `L606` `/app/queue`** (all **404**!).
- **`src/pages/Dashboard.tsx`:** `L36,L81,L89` `/app/projects`, `L61,L148` `/app/queue`, `L95` `/app/projects/${p.id}`, `L121,L198` `/app/script`, `L151` `/app/video`, `L199` `/app/dna`, `L200` `/app/references`, `L201` `/app/library` (all **404**!).
- **`src/pages/Projects.tsx`:** Internal project card links `/app/projects/${p.id}` (**404**!).
- **`src/pages/ProjectWorkspace.tsx`:** `L61,L72,L279` `/app/projects`, `L127` `/app/references`, `L129` `/app/queue`, `L374` `/app/references?asset=...` (+ script/video links) (all **404**!).
- **`src/pages/ScriptStudio.tsx`:** `L124,L133` `/app/projects`, `/app/projects/${project.id}` (**404**!).
- **`src/pages/VideoStudio.tsx`:** `L129,L135` `/app/projects`, `/app/projects/${projectId}`, `L252` `/app/library` (**404**!).
- **`src/pages/Library.tsx`:** `L80` `/app/video` (**404**!).
- **`src/pages/RenderQueue.tsx`:** `L53` `/app/video` (**404**!).
- **`src/pages/ChatWorkspace.tsx`:** `L135` `/app/projects` (**404** even if mounted!).
- **`Sidebar.tsx` vs `SettingsModal.tsx` (In-Page Mismatch):** `Sidebar.tsx:459` calls `onOpenSettings('connectors')`, while `SettingsModal.tsx:48,231` checks `'integrations'` and never syncs `initialTab` via `useEffect`, rendering a blank modal panel or wrong tab.

---

## 4. Component Inventory & Behavior Audit (`58` `src/` Files) `[VERIFIED]`

### 4.1 Behavior Classification Summary
- **Modern Shell (`src/claude-shell/` — 30 files):**
  - **Partially Functional:** `ClaudeCodeShell.tsx` (creates/renames/archives/deletes projects & conversations and sends/retries/thumbs messages via `workspaceApi` ONLY when signed in; silently loads `MOCK_*` on 401), `Composer.tsx` (real chunked upload via `storageApi` + real `publicStylesApi.list()`, BUT `alert()` on attachment errors, `4:5` unsupported ratio, hardcoded `MENTION_FILES`, unused `models` prop), `AdminAnimationLibrary.tsx` (real `/api/admin/skills/*` & `/api/admin/styles/*`, BUT `window.confirm()`, `var(--cc-bg)` undefined background, duplicates `Admin.tsx`).
  - **Mock-Only / Placeholder Controls:** `PermissionCard.tsx` (local React state only, shows `"Always approve"` & mock CLI `--preset=ultra-hdr`), `TodoCard.tsx` (local toggle only, never persists to `plans.ts`), `RightPanel.tsx` + `DiffViewer.tsx` + `FileTree.tsx` + `PreviewPane.tsx` + `TerminalPane.tsx` + `LivePreviewPane.tsx` (`MOCK_DIFF_SUMMARY`, `MOCK_FILE_TREE`, hardcoded `"Silence The Chaos"`, fake `"GPU NVENC accelerated"` logs, mock timeline `INITIAL_SEGMENTS`), `TopBar.tsx` (`alert()` on IG/TikTok/YT publish & `.json` export; `onShare` copies URL instead of MP4 export), `Sidebar.tsx` (local search filter only, ignores `GET /api/search`; `Log out` skips `POST /api/auth/signout`; `Creator Guides` opens external `https://framora.video`), `SettingsModal.tsx` (dummy profile/brand-kit/integrations/render-policy/`autoApproveStock`/billing inputs; `"Save preferences"` only closes modal).
- **Legacy Studio & Shared Kit (`src/pages/` + `src/components/` — 24 files + `4` `src/lib/` + `3` root):**
  - **Fully / Real-API Functional (Must Preserve!):**
    - `Dashboard.tsx` (`GET /api/dashboard`, `GET /api/usage` — **real user counts, not mock**)
    - `Auth.tsx` (`/api/auth/signin`, `/signup`)
    - `Projects.tsx` & `ProjectWorkspace.tsx` (`GET/POST/PATCH/DELETE /api/projects*`, multipart assets `POST/DELETE/GET`)
    - `ScriptStudio.tsx` (`generate`, `validate-length` `<= 3` rounds, `score`, `revise`, `versions`, `useAutosave`)
    - `DnaAnalyzer.tsx` (CRUD collections/transcripts, `analyze`, finding accept/reject/edit, `.md` export)
    - `ReferenceStudio.tsx` (`analyze`, dimensions, editable `reference_profiles` with rights checkbox & `useAutosave`)
    - `VideoStudio.tsx` (`prepare` preflight + storyboard/render, note explicit `planRevisionId` + `contentHash` `/approve` binding verification needed for plan-hash gate)
    - `Library.tsx` (`/api/animation-styles` playback/thumbnails)
    - `RenderQueue.tsx` (`/api/render-jobs*`, `usePoll`, storyboard approve/revise, `QACheckList`, MP4 output download)
    - `Settings.tsx` (`profile`, `password`, `mfa/{enroll,confirm,disable}`, `sessions*`, `usage`, `plans`, `/api/account/export` — lacks Razorpay & email verify UI)
    - `Admin.tsx` (`overview`, `users` + suspend, `audit-logs`, `packages/*`, `styles/*`, global kill switches `settings`)
    - `Landing.tsx` (static honest beta marketing copy)
  - **Placeholder / Orphaned / Misaligned Primitives:**
    - `Templates.tsx` (`EmptyState` `"Curated templates are coming soon"`).
    - `ChatWorkspace.tsx` (262 lines, unmounted dead code).
    - `AnimationStylePicker.tsx` (duplicates `Composer.tsx` style panel).
    - `ui.tsx` & `shared.tsx` (`Button` `accent-ghost` `hover:bg-[#f8e5db]` & `Avatar` `#D97757` leak terracotta inside legacy violet kit; `Projects.tsx:59` & `ProjectWorkspace.tsx:311` use `confirm()` instead of `ConfirmDialog`; `Icons.tsx` duplicates `lucide-react`).

---

## 5. Design Tokens, Theme Architecture & Verified Contrast Audit `[VERIFIED]`

### 5.1 Current `--cc-*` Token Map (`src/claude-shell/theme.css:1-62`) vs Proposed Targets
| CSS Token (`theme.css`) | Current Dark (`.claude-theme-dark`) | Proposed Dark Target (`Dark Matte Black`) | Current Light (`.claude-theme-light`) | Legacy `tailwind.config.js` | Contrast / Defect Verdict |
|---|---|---|---|---|---|
| `--cc-page` | `#1F1E1D` | `#1C1C1B` | `#FAF9F5` (Prompt Light: `#FAF9F5`) | `bg: '#FAF9F6'` | `VERIFIED`: Warm Matte Light `#FAF9F5` matches; decide Dark `#1C1C1B` vs `#1F1E1D`. |
| `--cc-sidebar` | `#262624` | `#242422` | `#F0EEE6` (Prompt Light: `#F0EEE6`) | `sidebar: '#F5F4F0'` | `VERIFIED`: `#F0EEE6` matches across prompt & `theme.css`. |
| `--cc-card` | `#30302E` | `#2D2D2A` | `#FFFFFF` (Prompt Light: `#FFFFFF`) | `surface: '#FFFFFF'` | `VERIFIED`. |
| `--cc-card-hover` | `#383835` | `#383835` | `#F8F6F0` (Prompt Light: `#F8F6F0`) | `hover: '#F0EFEB'` | `VERIFIED`: Hover surface identical across dark targets. |
| `--cc-input` / `--cc-composer-inner-bg` | `#30302E` / `#262624` | `#242422` (`INFERRED` input step) | `#FFFFFF` / `#F8F7F2` | `surface: '#FFFFFF'` | `VERIFIED`: Composer inner sunken bg (`#262624` / `#F8F7F2`) preserved. |
| `--cc-text` | `#ECECEC` | `#F1F0EC` | `#1F1E1D` (Prompt Light: `#1F1E1D`) | `ink: '#262624'` | `VERIFIED`: `#1F1E1D` on `#FAF9F5` = `15.80:1`; `#F1F0EC` on `#1C1C1B` = `14.96:1` (`#ECECEC`/`#1F1E1D` = `14.09:1`). |
| `--cc-muted` | `#9A9893` | **`#A6A39C`** | `#6B6962` (Prompt Light: `#6B6962`) | `muted: '#66636D'` | **`VERIFIED` CRITICAL FIX:** `#9A9893` on `#383835` hover = **`4.08:1` (`FAIL`)**; `#A6A39C` on `#383835` = **`4.67:1` (`PASS`)**! Light `#6B6962` on `#F0EEE6` = `4.73:1` (`PASS`), on `#FAF9F5` = `5.22:1` (`PASS`). |
| `--cc-border` / `--cc-border-strong` | `rgba(255,255,255,0.08)` / `0.14` | `#FFFFFF22` (`~0.133`) | `rgba(0,0,0,0.08)` / `0.14` (`#E8E6E1` line) | `line: '#E8E6E1'` | `VERIFIED`: Decorative hairline ~`1.18–1.53:1`; interactive inputs MUST NOT rely on border alone without elevated bg/focus ring. |
| `--cc-accent` / `hover` | `#D97757` / `#E48666` | `#D97757` | `#D97757` / `#C56546` | `accent: '#6244C5'` | **`VERIFIED` WCAG DEFECT:** `#FFFFFF` on `#D97757` = **`3.12:1` (`FAIL`)**; `#FFFFFF` on `#C56546` = `3.94:1` (`FAIL`); `#D97757` text on `#FAF9F5` = **`2.96:1` (`FAIL`)**; `#D97757` on `#2D2D2A` = `4.42:1` (`FAIL` normal text). **Fix:** `#1F1E1D` ink on `#D97757` CTA = **`5.33:1` (`PASS`)**; darkened light terracotta text `#B44D2B` = **`4.94:1` on `#FAF9F5`, `5.20:1` on `#FFFFFF`, `4.48:1` (`~4.5:1`) on `#F0EEE6`**. |
| `--cc-code-bg` | `#181716` | `#181716` (`INFERRED`) | `#F4F1EA` | *None* | `VERIFIED`. |
| `--cc-diff-add-text` / `del-text` | `#4ade80` / `#f87171` | `#4ade80` / `#f87171` | `#16a34a` / `#dc2626` | `#39845A` / `#C45454` | **`VERIFIED` WCAG DEFECT:** Light `#16a34a` on `#FAF9F5` = **`3.15:1` (`FAIL`)**! Legacy `#39845A` or `#1E7E4E` (`4.80:1` on `#FAF9F5`) passes AA. |
| **Undefined Token Bug** | — | — | — | — | `AdminAnimationLibrary.tsx:413,445` uses `bg-[var(--cc-bg)]` (does not exist in `theme.css`!). |

### 5.2 Theme Switching, Persistence & FOUC Defects (`VERIFIED`)
- `index.html:2,6,9` hardcodes `<html lang="en" class="light">`, `<meta name="color-scheme" content="light" />`, and `<meta name="theme-color" content="#1F1E1D" />` (contradictory), with zero inline `<head>` pre-load script.
- `ClaudeCodeShell.tsx:82-89` initializes `useState<ThemeMode>('dark')` in memory only — **no `localStorage` persistence** (`ThemeMode` `'system'` unused). Reloading always flashes `index.html`'s light state before resetting to dark, leaving `class="light claude-theme-dark"` on `<html>`.
- `src/styles.css:6-8` declares `:root { color-scheme: light only; }`, forcing browser native `<select>` dropdowns, scrollbars (`#dcd9d2`), and focus outline (`#6244c5`) to stay light across dark pages.
- Legacy pages (`src/components/*.tsx`, `src/pages/*.tsx`) use hardcoded hex classes (`bg-[#ECEAE5]`, `text-[#5f5d58]`, `bg-[#ECE9E3]`, `bg-[#262624]/25`, `text-[#262624]` via `bg-bg`/`bg-surface`) untouched by `--cc-*` switches.

---

## 6. Responsive & Accessibility Baseline (`VERIFIED`)

### 6.1 Measured Viewport Findings (Screenshots + Headless Chromium `127.0.0.1:3000`)
- **`1440×900` Desktop:** Three-region `/` renders without overlap, `/classic`, `/signin`, `/signup` clean. **Defect:** `Composer` Style Catalog horizontal category chip row clips `"Retro and Glitch"` at `"Re..."` (`popover-verification/style-panel-1440-*.png`).
- **`1024×768` Laptop:** If both `Sidebar` (`280px`) and `RightPanel` (`480px`) are open, center column compresses to **`264px`**.
- **`768×1024` Tablet (`768-dark-01-idle.png` + Chromium):** `Sidebar` remains pinned open (`280px`), shrinking center to `488px`. **Two overlaps confirmed:** `TopBar` format badge overlaps `Export` button by **`~9.1px`** (obscuring `"30s"`), and `Composer` `Editing mode` overlaps the `Kinetic Typography` pill by **`~10.9px`** (`theme.css` `@container composer` thresholds `620/520/430/350` fail to shrink early enough when `488px` minus padding leaves `< 450px` or minimum widths collide).
- **`390×844` Mobile (`composer-390px-dark.png` + Chromium):** Initial load keeps `Sidebar` pinned (`280px`), crushing main column to **`110px`** and `<textarea>` to **`34px`** wide (wrapping 1–2 characters/line); `"Jump to latest"` overlaps text. Manual collapse restores clean `390px` layout, confirming an off-canvas mobile drawer + mobile default `isOpen = false` is missing. `RightPanel.tsx:72` inline `style={{ width: '${width}px' }}` (`480px`) exceeds `390px` when opened. `SettingsModal.tsx:57,76` (`h-[560px]`, fixed `w-52` `208px` nav) crushes content `< 150px` on `390px`.

### 6.2 WCAG 2.2 AA Accessibility Gaps
1. **No `role="dialog"` / `aria-modal="true"` / Focus Trap:** `SettingsModal.tsx:55`, `CommandPalette.tsx:143`, and `AdminAnimationLibrary.tsx:811` lack dialog ARIA attributes, keyboard focus trapping, and trigger focus return (`ComposerPortal.tsx:187` DOES include `role="dialog"` + `aria-modal="true"`, proving inconsistency).
2. **Non-Semantic Interactive Elements:** `CommandPalette.tsx:182-212` renders clickable `<div onClick>` items instead of semantic buttons/options; `SettingsModal.tsx:65` close button lacks `aria-label`.
3. **Invisible Keyboard Controls:** `Sidebar.tsx:317` hides row action `...` button at `opacity-0 group-hover:opacity-100` without `focus-visible:opacity-100` / `group-focus-within:opacity-100`.
4. **Missing Live Regions (`aria-live`):** `Toast.tsx:20` lacks `role="status"` / `aria-live="polite"`, and `ui.tsx:273` `Alert` lacks `role="alert"`.
5. **Contrast & Focus:** White on `#D97757` (`3.12:1`), light `#D97757` text/focus outlines (`2.96:1`), `#9A9893` hover (`4.08:1`), `#16a34a` light diff text (`3.15:1`) fail AA.
6. **Pointer Targets:** Small close icons (`p-1` + `14px` = `22×22px`) in `Sidebar`/`TopBar`/`Composer` chips fall below WCAG 2.2 SC 2.5.8 `24×24px` minimum (`44×44px` mobile recommended).

---

## 7. Complete Unslop Audit (`file:line` Verified Scan)

| Slop Pattern (`unslop/references/signs.md`) | Exact File & Line References (`VERIFIED`) | Triage & Recommended Fix |
|---|---|---|
| **Looping glows, pulse & non-composited animations** | `theme.css:207-220` (`.animate-empty-logo-glow`), `L223-266` (`.btn-primary-sheen::after` animating `left`!), `L374-383` (`composer-glow-pulse`), `L386-401` (`.timeline-scanner` animating `left` + `box-shadow` glow), `L404-412` (`sparkle-burst`); `EmptyState.tsx:44`; `Composer.tsx:872` (`animate-bounce`), `1143`; `LivePreviewPane.tsx:179` (`<Sparkles animate-pulse>`); `Dashboard.tsx:58`, `shared.tsx:17`, `ui.tsx:212` (`animate-pulse`) | Remove infinite logo/sheen/bounce/sparkle loops; animate only active state (`waveform-bar` during genuine streaming/rendering) via `transform`/`opacity` + `cubic-bezier(0.22, 1, 0.36, 1)`. |
| **Catch-all `transition-all` & hover scale/tilt** | `theme.css:271`; `EmptyState.tsx:62-64` (`hover:-translate-y-0.5`, `group-hover:scale-110`); `Logo.tsx:45` (`group-hover:scale-105 group-hover:rotate-3` + `shadow-[0_0_16px_...]`); `MessageList.tsx:90` (`hover:scale-105`); `AdminAnimationLibrary.tsx` (7 hits); `Composer.tsx` (8 hits); `LivePreviewPane.tsx` (6 hits); `ui.tsx:132,261`; `Settings.tsx:91`; plus `AssistantMessage:218`, `DiffBlock:14`, `PermissionCard:15,62`, `PreviewPane:103`, `RightPanel:122`, `SettingsModal:149,166`, `Sidebar:119,146`, `TodoCard:34,52`, `ToolCallBlock:57`, `TopBar:160,250`. | Replace with explicit `transition-colors` or `transition-[transform,opacity]` and subtle surface-step hover (`--cc-card-hover`). |
| **Frosted `backdrop-blur-*` & glows** | `SettingsModal.tsx:55`, `CommandPalette.tsx:145`, `ComposerPortal.tsx:181`, `Composer.tsx:871,1616,1624`, `PreviewPane.tsx:112` (`radial-gradient` + `133` `backdrop-blur-md`), `AdminAnimationLibrary.tsx:811,1258`, `ui.tsx:306`, `Landing.tsx:28`, `ChatWorkspace.tsx:201`. | Remove blur/radial washes on floating dialogs & backdrops (also required by `DESIGN.md` §3.7 solid `--cc-card` rule). |
| **Sparkle decorations & mixed icon libraries** | `Icons.tsx:52` (custom SVG stroke `1.7`) vs `lucide-react` (`1.75`); `<Sparkles>` used decoratively on `EmptyState.tsx:70`, `Composer.tsx:953,1154,1204`, `PermissionCard.tsx:24`, `LivePreviewPane.tsx:179`, `AdminAnimationLibrary.tsx:679,993`, `ChatWorkspace.tsx`, `DnaAnalyzer.tsx:122`, `ScriptStudio.tsx:144,181`, `ReferenceStudio.tsx:169,179`, `AppShell.tsx:13,14`. | Standardize all icons on `lucide-react` `strokeWidth={1.75}`; replace decorative sparkles with functional icons (`Film`, `Play`, `Wand2` -> `Sliders`/`Scissors`). |
| **Uppercase wide-tracked micro-headings** | `AppShell.tsx:287,375,426,577` (`tracking-[0.12em]`), `Sidebar.tsx:184`, `Composer.tsx:1294,1347,1405`, `CommandPalette.tsx:208`, `FileTree.tsx:106`, `SlashMenu.tsx:110`, `LivePreviewPane.tsx:107,182`, `PreviewPane.tsx:118`, `DnaAnalyzer.tsx:193`, `Landing.tsx:97` (`tracking-[0.18em]`), `AdminAnimationLibrary.tsx` (6 hits). | Convert UI section headers/chips to sentence case (`text-[11.5px] font-medium text-[var(--cc-muted)]`). |
| **Hardcoded hex leaks & saturated style card gradients** | `LivePreviewPane.tsx` (12 warnings), `PreviewPane.tsx` (2), `TerminalPane.tsx` (6); `ui.tsx:23,24,27,130,210,223,306`; `shared.tsx:27,31,62,148,199`; `AppShell.tsx:163-164,324,389,393`; `AnimationStylePicker.tsx:240,251`; `Dashboard.tsx:95,183`; `Settings.tsx:17,44`; `animationStyles.ts:25-133` & `Composer.tsx:85-101` gradient cards; `PreviewPane.tsx:122` (`font-extrabold uppercase`). | Tokenize all chrome hexes into `--cc-*`; **Intentional exception review:** keep muted/distinct thumbnail previews in `StyleCatalogPicker` ONLY as domain sample swatches (prefer real poster images from `/api/public/styles` when available), while removing chrome gradients/neon copy (`"Glowing tube"`, `"terracotta glow"`). |
| **Browser `alert()` / `confirm()` & banned dev terms** | `Composer.tsx:699,715,720`; `TopBar.tsx:198,209,220,307`; `AdminAnimationLibrary.tsx:219,291,345,362`; `Projects.tsx:59`; `ProjectWorkspace.tsx:311`. Dev terms in `RightPanel.tsx` (`onCreatePR`, tab ids `diff/files/preview/terminal`), `TerminalPane.tsx` (`"GPU NVENC accelerated"`), `mockData.ts` (`render-pipeline --preset=ultra-hdr`), `AppShell.tsx:13` (`"Claude Code Shell"`). | Replace `alert()` with inline `<Alert>`/`Toast`, `confirm()` with `<ConfirmDialog>`, and rename internal/visible dev labels (`Changes`, `Assets`, `Video`, `Render log`, `Framora Studio`). |

---

## 8. Existing Tests & Available QA Commands (`package.json`, `scripts/`, `tests/`) `[VERIFIED]`

- **`npm run typecheck`** (`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json`): **PASS** in this session (`exit 0`).
- **`npm run design:check`** (`node scripts/check-design.js`): **FAIL (`exit 1`) in current Git layout** (`❌ Fatal: /DESIGN.md at .../framora/DESIGN.md does not contain authoritative design spec header.`). Because `framora/.git` was initialized inside `framora/`, `scripts/check-design.js:140` stops walking up at `.git`, reads the 80-byte pointer `framora/DESIGN.md` (`See authoritative design system specification at [/DESIGN.md](../../DESIGN.md).`), and aborts! Prior to `.git` initialization (at `11:08`), walking past `framora/` resolved outer `../../DESIGN.md` and reported **0 violations, 20 warnings in 3 files** (`LivePreviewPane.tsx` 12, `PreviewPane.tsx` 2, `TerminalPane.tsx` 6) across 30 `src/claude-shell/` files while skipping all 28 files in `src/components/`, `src/pages/`, `src/lib/`, `src/*.{ts,tsx,css}`.
- **`npm run build`** (`vite build`): Defined in `package.json`; not re-run in Phase 0.
- **`npm run test`** (`pretest: bash scripts/ensure-deps.sh` + `tsx tests/run.ts`): Requires isolated test fixture (`NODE_ENV=test python3 tests/isolated_regression.py` with `VISTOON_TEST_ISOLATED=1` & test admin creds); note `ensure-deps.sh` runs `npm ci || npm install` inside WSL/bash if its `.deps-stamp` mismatches.
- **Browser QA Scripts (`playwright-core ^1.65.0`, `puppeteer-core ^25.18.1` already installed):**
  - `tests/step5-composer-ui-components.test.ts` (mock JS logic check only; no DOM).
  - `tests/popover-opacity.test.ts` (Puppeteer viewport/opacity check; currently leaves dark shell behind light popover when toggling `documentElement` only!).
  - `scripts/verify-composer-popovers.mjs` & `scripts/capture-screenshots.mjs` (Playwright scripts targeting local Chrome/Edge path).
- **Missing QA Packages (Do Not Add Without Approval):** Zero `@axe-core/*`, `lighthouse`, `percy`, `chromatic`, `storybook`, or `vitest` packages installed. Contrast checks run deterministically via Node luminance script; DOM/keyboard/ARIA audits run via `playwright-core`.

---

## 9. Proposed Governance Reconciliation Change List (**DO NOT APPLY YET — GATE FOR OWNER AUTHORIZATION**)

Per Section 4 Governance Gate, **no governance file has been edited**. Below is the exact proposed reconciliation required before Phase 1 can start cleanly:

| Document | Current Conflicting Rule (`VERIFIED`) | Proposed Authoritative Update (`PROPOSED`) |
|---|---|---|
| **1. `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`)** | Marks `CONF-001` **OPEN**; enforces light-only + `#6244C5` violet (`CLAUDE.md` §2) and labels `DESIGN.md` Rev 2.1 unapproved. | Update `CONF-001` to **RESOLVED BY OWNER APPROVAL (2026-11-28)**: Authorize **Warm Matte Light default (`#FAF9F5`)**, **Dark Matte Black alternate (`#1C1C1B`/`#1F1E1D` reconciled)**, **Terracotta `#D97757` brand accent**, preserving `--cc-*` architecture & mandatory WCAG 2.2 AA contrast overrides (`#1F1E1D` ink on `#D97757` fills; `#B44D2B` light ink). |
| **2. `GEMINI.md`** | `L9`: *"Active visual authority remains light-only UI + `#6244C5` violet accent"* + `CONF-001` warning. | Update `L9` to reflect owner-approved dual themes (Warm Matte Light default, Dark Matte Black alternate, `#D97757` accent with AA foreground rules) pointing cleanly to `DESIGN.md` & `UI_IMPLEMENTATION_SPEC.md`. |
| **3. `CLAUDE.md` (Outer & `framora/`)** | `L67`: *"Keep the product light-theme-only. No dark mode or theme toggle..."*; `L246-247`: *"owner-approved violet accent `#6244C5`. Light-only. No dark mode..."*; `L250`: *"one transforming sidebar: collapsed icon-only and expanded labeled state"*. | Amend §2 (`L67`) & §6.1 (`L246-247`) to Warm Matte Light default + Dark Matte Black toggle + `#D97757` (retiring `#6244C5`), **and resolve `L250` icon-rail conflict** against `DESIGN.md` §2 (`No icon rail` vs Legacy `68px` rail — pick ONE unified collapse rule for `AppShell`/`Sidebar`). |
| **4. `framora/AGENTS.md`** | Internal contradiction: `L2,L23` mandate `DESIGN.md` dark/terracotta while `L21` mandates *"Maintain a light-only interface"*. | Update `L21` to match owner-approved Light default + Dark alternate + `--cc-*` terracotta direction (`L23`). |
| **5. `DESIGN.md` (Outer Root, Rev 2.1)** | Declares **dark default** (`#1F1E1D`, `#262624`, `#30302E`, `#ECECEC`, `#9A9893`, hover fail `4.08:1`), **"No icon rail"**, leaves accent text contrast as open §12 decision, lists `#16a34a` light add text (`3.15:1` fail), and treats legacy `/classic` `#6244C5` as isolated. | Upgrade to **Rev 2.2**: (a) Set **Light default** (`#FAF9F5`, `#F0EEE6`, `#FFFFFF`, `#F8F6F0`, `#1F1E1D`, `#6B6962`), preserving user `localStorage` + `system` option + FOUC script; (b) Reconcile Dark tokens (`#1C1C1B` or `#1F1E1D`, adopt **`#A6A39C`** secondary text for `>= 4.67:1` hover AA!); (c) Lock WCAG AA rule (`#1F1E1D` ink on `#D97757` buttons `5.33:1`, `#B44D2B` light ink `4.94:1`, `#1E7E4E` light add text `4.80:1`); (d) Document unified Shell/Studio navigation (`48px` TopBar, `768px` chat stream / `max-w-6xl` studio grid) and remove glow/sheen/sparkle rules contradicting Unslop. |
| **6. `framora/PRD.md` & `framora/FEATURES.md`** | `PRD.md` §3/§24/`DEC-005` & `FEATURES.md:36` (`FR-001-03`, `FRM-049`) specify light-only interface and violet accent `#6244C5`. | Update visual system clauses (`DEC-005`, `FR-001-03`, `FRM-049`) from light-only `#6244C5` to Warm Matte Light default + Dark Matte Black toggle + `#D97757` (retaining `48px` TopBar, explicit approval gates, and non-fabrication rules intact). |
| **7. `.agents/rules/framora-design.md`** | `L4`: *"Light theme only with approved violet accent `#6244C5`. Do not introduce dark mode toggles or legacy VISTOON orange tokens (`#D97757`...)"*. | Replace `L4` to mandate Warm Matte Light default, Dark Matte Black alternate, `#D97757` terracotta accent with AA foreground text rules, and `--cc-*` tokens (`Unslop` bounded by `DESIGN.md` Rev 2.2). |
| **8. `.claude/commands/design-check.md` & `scripts/check-design.js`** | `check-design.js` stops at `framora/.git`, crashes (`exit 1`) on 80-byte pointer `framora/DESIGN.md`, skips all 28 non-shell `src/` files, and enforces Rev 2.1 tokens; `.claude/commands/design-check.md` mirrors Rev 2.1. | Fix `check-design.js` to resolve outer `../../DESIGN.md` (or canonical path inside repo), expand scan scope to **all `src/` files**, remove exemption abuse once preview panes use `--cc-*`, and flag AA `#D97757` + `text-white` / `var(--cc-bg)` / `transition-all` / `window.alert` / `window.confirm`. |

### 9.1 Decisions Still Needed Alongside Governance Authorization
1. **Dark Surface Exact Step:** Confirm Dark Matte Black tokens (`#1C1C1B` / `#242422` / `#2D2D2A` / `#F1F0EC` / `#A6A39C` / `#FFFFFF22`) as exact values replacing `#1F1E1D` / `#262624` / `#30302E` / `#ECECEC` / `#9A9893`, or keep `#1F1E1D` surfaces + only upgrade `#9A9893` -> `#A6A39C`.
2. **Collapsed Sidebar Model (`280px` -> `0px` vs `68px` icon rail):** Draft plan Section 7 mentions collapsing to icons at `768px`, while `DESIGN.md` §2 specifies `280px` collapsing to `0px` (*"No icon rail"*) + `< 1024px` overlay drawer. Confirm **drawer (`0px` collapsed)** vs **`68px` rail** at desktop/tablet.
3. **Authenticated Shell Consolidation:** Confirm whether `/` remains `ClaudeCodeShell` guarded cleanly (showing a non-mock signed-out prompt or redirecting `/classic` when unauthenticated) AND unified sidebar navigation links `/app` + `/app/studios/*` without 404s.

---

## 10. Risks & Proposed Minimal Fixes Roadmap (`PROPOSED`)

| Risk | Severity | Minimal Fix Strategy (Phases 1–7 Alignment) |
|---|---|---|
| **Silent Unauthenticated Mock User on `/`** | Critical | Remove silent fallback to `INITIAL_USER` (`Alex Rivera`) when `me` returns 401; show explicit signed-out workspace entry / `/signin` CTA while preserving `VITE_USE_MOCK_DATA=true` strictly for offline component tests. |
| **404 Navigation Across All Studios** | Critical | Fix all `/app/*` links in `AppShell.tsx` & legacy pages (`Dashboard`, `Projects`, `ProjectWorkspace`, `ScriptStudio`, `VideoStudio`, `Library`, `RenderQueue`) -> `/app/studios/*` (plus fix `Sidebar.tsx` `'connectors'` -> `'integrations'` + `useEffect` sync). |
| **AA Contrast Failures on Terracotta & Dark Hover** | High | Set `--cc-muted` dark to `#A6A39C`, use `#1F1E1D` text (`5.33:1`) on `--cc-accent` filled primary CTAs, add `--cc-accent-ink: #B44D2B` (`4.94:1`) for small terracotta links on light surfaces, switch `--cc-diff-add-text` light to `#1E7E4E` (`4.80:1`). |
| **Broken Layout at `768px` & `390px`** | Critical | Initialize `Sidebar` closed `< 1024px`, render `Sidebar` & `RightPanel` as overlay drawers `< 1024px`, adjust `@container composer` thresholds & badge hiding so zero overlap occurs at `768px`/`390px`, stack `SettingsModal` nav cleanly on `< 640px`. |
| **Approval / Capability Misrepresentation** | High | Disable/hide `"Always approve"` for final renders, gate `"4:5"` ratio honestly against `render.ts` supported `9:16|16:9|1:1`, replace `TopBar`/`Composer` `alert()`/`confirm()` with inline notices / `Toast` / `<ConfirmDialog>`. |
| **Dark Mode Leakage & FOUC** | High | Bind `--cc-*` on `:root` (`theme.css`), inject synchronous `<head>` init script reading `localStorage` (`framora.theme`, defaulting `'light'` if unset), replace hardcoded Tailwind hex classes across `src/components/*` & `src/pages/*` via `tailwind.config.js` CSS-var aliases, remove `:root { color-scheme: light only; }`. |
| **Unslop Craft & Dialog A11y** | Medium | Add `role="dialog"`, `aria-modal`, Esc/focus-trap to `SettingsModal` & `CommandPalette`; add `aria-live` to `Toast`/`Alert`; strip `.btn-primary-sheen`, `.animate-empty-logo-glow`, `animate-bounce`, `transition-all`, blurred overlays, and uppercase tracking; unify icons on `lucide-react` `1.75`. |
