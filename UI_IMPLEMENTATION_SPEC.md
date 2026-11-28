# FRAMORA — Complete SaaS UI/UX Discovery & Implementation Specification

**Product:** FRAMORA (*Where Ideas Become Motion.*)  
**Audit Date:** 2026-11-28  
**Deliverable Type:** Read-Only Discovery, UI/UX Audit, & Engineering Implementation Specification  
**Application Repository Root:** `C:/Users/LAPTOP WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora`  
**Workspace Governance Root:** `C:/Users/LAPTOP WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA`  

> **Evidence & Status Labeling Convention**
> - `VERIFIED` — Directly observed in current source files, configuration, database migrations, static verification scripts/screenshots, mathematical calculation, or live runtime browser inspection (`http://127.0.0.1:3000`).
> - `INFERRED` — Derived conservatively from code structure, tests, or cross-document behavior without direct runtime trace of an authenticated flow.
> - `PROPOSED` — Recommended engineering/design target or prompt-supplied token/layout specification not yet approved or implemented.
> - `UNKNOWN` — Not determinable from inspected files or unauthenticated live preview.
> - `BLOCKED` — Explicitly gated by an unresolved product-owner decision, missing commercial/security prerequisite, or runtime blocker.

---

## 1. Executive Summary

### 1.1 Discovery Scope & Repository Structural Reality
FRAMORA is a chat-first, AI-assisted, deterministic cloud video production and editing SaaS (with legacy compatibility identifiers retaining the former name `vistoon`). Because the local workspace reflects an extracted multi-nested archive with **no `.git` directory** at any nesting level `[VERIFIED]`, specifications and application code live across two nested roots:
- **Outer Governance Root** (`FRAMORA/FRAMORA/FRAMORA/FRAMORA`): Holds `GEMINI.md`, `CLAUDE.md`, `DESIGN.md` (Rev 2.1, `33,249` bytes), `FEATURES.txt` (`0` bytes), `openspec/`, `_bmad/`, `graphify-out/`, and `docs/archive/`. Resolved automatically as `repoRoot` by `scripts/check-design.js` `[VERIFIED]`.
- **Application Root** (`FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora`): Holds `package.json` (`framora@0.1.0`), `vite.config.ts`, `tailwind.config.js`, `index.html`, `PRD.md`, `FEATURES.md`, `ARCHITECTURE.md`, `AGENTS.md`, `CLAUDE.md`, `DESIGN.md` (1-line pointer to `../../DESIGN.md`), `src/` (58 files), `server/`, `scripts/`, `tests/`, and `docs/` `[VERIFIED]`.

### 1.2 Core Architectural Diagnosis
FRAMORA's frontend currently operates as **two disconnected, visually incompatible applications bundled into one Vite + React 19 SPA** `[VERIFIED]`:

1. **Modern Chat-First Workspace (`src/claude-shell/`)** mounted at `/`, `/code`, `/app`, `/app/chat`, `/app/code`:
   - Uses a fixed-viewport three-region shell (`Sidebar` 280px, `TopBar` 48px + `768px` max-width `MessageList`/`Composer`, resizable `RightPanel` 480px default) driven by `--cc-*` CSS custom properties in `src/claude-shell/theme.css` `[VERIFIED]`.
   - Defaults to **Dark Warm Charcoal (`#1F1E1D`)** with **Terracotta (`#D97757`)** accent and Lucide icons (`strokeWidth={1.75}`), with a Light toggle (`#FAF9F5`) inside the Settings modal and user menu `[VERIFIED]`.
   - Renders **without `<RequireAuth>`**: when signed out (`/api/auth/me` & `/api/projects` return HTTP `401`), it silently populates fake mock user `Alex Rivera` (`alex@framora.video`), mock sessions, mock diffs, mock file trees, mock terminal GPU logs, and fake export/publish actions (`window.alert`) `[VERIFIED]`.

2. **Legacy Studio Application (`src/pages/*` + `src/components/*`)** mounted at `/classic`, `/signin`, `/signup`, and `/app/studios/*`:
   - Uses Tailwind utility tokens in `tailwind.config.js` (`#FAF9F6` cream canvas, `#F5F4F0` sidebar, `#6244C5` violet accent), inline SVGs in `src/components/Icons.tsx` (`strokeWidth={1.7}`), and `src/styles.css` (`:root { color-scheme: light only; }`) `[VERIFIED]`.
   - Guarded by `<RequireAuth>` on `/app/studios/*` `[VERIFIED]`.
   - **Routing Severely Broken:** `src/components/AppShell.tsx` and legacy pages hardcode links to `/app/projects`, `/app/script`, `/app/dna`, `/app/references`, `/app/video`, `/app/library`, `/app/templates`, `/app/queue`, `/app/settings`, and `/app/admin` — **every one of which misses `/app/studios/*` in `src/App.tsx` and hits the 404 fallback page** `[VERIFIED]`.

### 1.3 Key Cross-Cutting Blockers Identified
1. **Unresolved Theme Governance Conflict (`CONF-001`):** `GEMINI.md`, `CLAUDE.md` §2/§6, `PRD.md`, `FEATURES.md`, `REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`), and `AGENTS.md` L21 mandate **light-theme-only + `#6244C5` violet**, explicitly declaring `DESIGN.md` Rev 2.1 (dark default `#1F1E1D` + terracotta `#D97757`) an *unapproved specification artifact*. Meanwhile, the live root route `/` runs `DESIGN.md` Rev 2.1's dark terracotta shell, and the user prompt proposes dual **Theme A (Warm Matte Light)** and **Theme B (Dark Matte Black)** using `#D97757` `[VERIFIED]`.
2. **WCAG 2.2 AA Contrast Failures on `#D97757`:** White `#FFFFFF` text on terracotta `#D97757` computes to **`3.12:1`** (`FAIL` for AA normal text `< 4.5:1`), and `#D97757` text on `#FAF9F5` light backgrounds is **`2.96:1`** (`FAIL` for both text and 3:1 UI components) `[VERIFIED]`.
3. **Responsive Failures at `768px` and `390px`:** Confirmed via both static repository screenshots and live Chromium inspection on `127.0.0.1:3000`: at `390px`, `Sidebar` stays pinned at `280px` squeezing the chat workspace to `110px` (`textarea` collapses to `34px` wide); at `768px`, `TopBar` badge overlaps `Export` by `~9.1px` and `Composer` `Editing mode` overlaps the `Kinetic Typography` pill by `~10.9px` `[VERIFIED]`.
4. **Approval & Policy Contradictions:** UI exposes `"Always approve"`, `"Auto-generate"`, `"autoApproveStock"`, `4:5` aspect ratio, fake `"GPU motion blur"` terminal copy, and unimplemented social publishing menus (`Instagram`/`TikTok`/`YouTube`), violating `CLAUDE.md` §2/§10.2 (`auto_approve` disabled server-side in `server/routes/render.ts`) `[VERIFIED]`.

---

## 2. Source Documents Reviewed & Precedence Hierarchy

| Document / Evidence Source | Path | Role / Authority Claimed | Audit Status & Notes |
|---|---|---|---|
| `GEMINI.md` | Outer root | Antigravity workspace rules & source hierarchy | `VERIFIED` — Enforces light-only + `#6244C5` via `CONF-001`. |
| `DESIGN.md` (Rev 2.1) | Outer root (`../../DESIGN.md`) | Claimed "LOCKED & ENFORCED" UI spec (Claude dark/light terracotta) | `VERIFIED` — Conflicted by `CONF-001`; mirrored by 80-byte pointer at `framora/DESIGN.md`. |
| `REQUIREMENTS_CONFLICT_REGISTER.md` | `docs/audit/` | Official reconciliation register (`CONF-001`..`CONF-006`) | `VERIFIED` — Designates light-only `#6244C5` as active authority over `DESIGN.md` Rev 2.1. |
| `CLAUDE.md` | Outer & `framora/` roots | Agent engineering, security, approval, & UX constitution (854 lines) | `VERIFIED` — Mandates light-only UI, no dark mode toggle, explicit human approval, honest states. |
| `AGENTS.md` | `framora/` root | Coding-agent continuity rules (23 lines) | `VERIFIED` — **Internally conflicted**: L2/L23 mandate `/DESIGN.md` while L21 mandates light-only. |
| `PRD.md` (v1.0) | `framora/` root | Product requirements baseline (`1,397` lines, `UX-001..014`, `DEC-001..025`) | `VERIFIED` — Defines v1 personas, non-goals, release gates (`LCH-001..023`). |
| `FEATURES.md` (v1.0) | `framora/` root | Canonical feature catalog (`2,167` lines, `FRM-001..050`, `BR-001..030`) | `VERIFIED` — Covers auth, studios, editing `FRM-026..031`, notifications `FRM-038`, a11y `FRM-049`. |
| `ARCHITECTURE.md` & `SYSTEM_DESIGN.md` | `framora/` & `docs/architecture/` | System & frontend SPA blueprint | `VERIFIED` — Note `ARCHITECTURE.md` L26-28 predates PGlite worker migration (`CONF-002`). |
| `API_SPEC.md` | `docs/api/` | Pre-chat API inventory (`1,284` lines) | `VERIFIED` — Stale snapshot; omits newer `conversations`, `messages`, `plans`, `search`, `storage` chunked, `public-styles`, `admin-skills`, `admin-styles`, `billing`. Direct route files in `server/routes/*.ts` used as ground truth. |
| `BRAND_NAMING_DECISION.md` & `BRAND_REFERENCE_INVENTORY.md` | `docs/` | `FRAMORA` official name; `vistoon_*` internal compatibility boundary | `VERIFIED` — Protects DB path, `vistoon_session`, crypto AAD, env vars. |
| `COMMERCIAL_DECISION_REGISTER.md` & `BILLING_AND_CREDITS_SPEC.md` | `docs/commercial/`, `docs/billing/` | `COM-01..COM-17` billing blockers & Razorpay sandbox spec | `VERIFIED` — All 17 commercial decisions `OPEN`/`PARTIAL`; `CONF-006` blocks live payments. |
| `VERIFIED_IMPLEMENTATION_GAP_REPORT.md` & `DEVELOPMENT_PROGRESS.md` | `docs/audit/`, `docs/` | Security holds, gap baseline, progress up to 2026-11-27 (mig `017`) | `VERIFIED` — Production startup intentionally blocked; admin MFA/recovery incomplete. |
| `TEST_PLAN.md` | `docs/testing/` | QA & WCAG 2.2 AA strategy (`981` lines, §22–§36) | `VERIFIED` — Notes WCAG 2.2 AA target & manual keyboard/SR review requirement. |
| `WORKSPACE_STORAGE_AUDIT.md` & `FRAMORA_REPOSITORY_MIGRATION_REPORT.md` | `docs/operations/` | Directory/brand migration context | `VERIFIED` — Confirms `package.json` migrated to `framora`. |
| `docs/screenshots/{step5,popover-verification,toolbar-verification}/*.png` | `framora/docs/screenshots/` | Static Playwright/Puppeteer captures | `VERIFIED` — Inspected directly (`composer-*`, `style-panel-*`, `attach/mode/ratio-menu`, `768-dark-01`, `1440-light-05`, `390-light-01/05`, `catalog-error-notice-dark`). |
| Live Chromium Runtime Inspection | `http://127.0.0.1:3000` | Read-only live DOM/CSS/viewport verification | `VERIFIED` — Inspected unauthenticated `/`, `/classic`, `/signin`, `/signup`, `/not-a-real-route`, `/app/studios` redirect. Authenticated `/app/studios/*` pages are `UNKNOWN` visually (unauthenticated barrier). |

---

## 3. Existing Frontend Architecture

### 3.1 Tech Stack & Build Configuration `[VERIFIED]`
- **Framework:** React `^19.3.1` + React DOM `^19.3.1` (`src/main.tsx`, `<StrictMode>`) `[VERIFIED]`.
- **Bundler / Language:** Vite `^8.3.8` (`@vitejs/plugin-react ^6.3.0`), TypeScript `^7.0.2` (`strict: true`, `noEmit: true`), Tailwind CSS `^3.4.19` + PostCSS `^8.5.32` + Autoprefixer `^10.6.2` `[VERIFIED]`.
- **Routing:** `react-router-dom ^7.18.5` (`<BrowserRouter>` in `src/main.tsx`, `<Routes>` in `src/App.tsx`) `[VERIFIED]`.
- **Icons & Fonts:**
  - Dual incompatible icon systems: `lucide-react ^1.74.0` in `src/claude-shell/` (`strokeWidth={1.75}` per `DESIGN.md`) vs custom inline SVGs in `src/components/Icons.tsx` (`strokeWidth={1.7}`, 37 named glyphs) `[VERIFIED]`.
  - Web fonts via Google Fonts in `index.html`: `Geist` (`300..700`), `Inter` (`300..700`), `JetBrains Mono` (`400..600`). Note: `tailwind.config.js` omits `Geist` in `fontFamily.sans` and `JetBrains Mono` in `fontFamily.mono`, whereas `src/claude-shell/theme.css` specifies both `[VERIFIED]`.
- **Media, Drag/Drop & Animation:** Native CSS keyframes (`theme.css` + `styles.css` + `tailwind.config.js`), HTML5 `<video>` / `<audio>` / `<input type="file">`. No external UI kit (Radix/shadcn/MUI), form library (React Hook Form), validation library on client (Zod is server-side in `package.json`, client uses ad-hoc HTML5/state checks), charting library, or canvas/WebGL timeline engine is installed `[VERIFIED]`.
- **Testing & Lint Scripts (`package.json`):**
  - `npm run typecheck`: `tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.server.json` (`PASS` in this session) `[VERIFIED]`.
  - `npm run design:check`: `node scripts/check-design.js` (`0 violations, 20 warnings in 3 files` across 30 files in `src/claude-shell/` ONLY; **blind to all 28 files outside `src/claude-shell/`**) `[VERIFIED]`.
  - `npm run test` triggers `pretest` (`bash scripts/ensure-deps.sh`), then `tsx tests/run.ts` (requires `NODE_ENV=test` isolated fixture via `tests/isolated_regression.py`; UI scripts: `tests/step5-composer-ui-components.test.ts` (logic mock tests only, zero DOM), `tests/popover-opacity.test.ts` (Puppeteer), `scripts/verify-composer-popovers.mjs` (Playwright), `scripts/capture-screenshots.mjs`) `[VERIFIED]`.

### 3.2 State Management, Theme & API Architecture `[VERIFIED]`
- **Providers (`src/main.tsx`):** `<BrowserRouter> <AuthProvider> <ToastProvider> <App /> </ToastProvider> </AuthProvider> </BrowserRouter>` `[VERIFIED]`.
- **Two Separate Toast Systems:** `ToastProvider`/`useToast` in `src/components/ui.tsx` (used by legacy pages; `z` class check needed) AND standalone `<Toast />` component + `toasts` state inside `ClaudeCodeShell.tsx` `[VERIFIED]`.
- **API Client (`src/lib/api.ts`):**
  - Uses native `fetch(..., { credentials: 'include' })` with custom `ApiError` class (`status`, `message`, `payload`).
  - Exports `workspaceApi`, `storageApi` (chunked `upload-intent` / `PUT upload-chunk` / `confirm-upload` with `AbortController`), `adminApi`, `publicStylesApi`.
  - **Missing in `src/lib/api.ts`:** No API helpers for `plans.ts` (`/api/conversations/:id/plans*`), `billing.ts` (`/api/billing/*`), `auth` password reset / email verification / MFA disable / admin recovery, or `search.ts` (`GET /api/search` typed as `SearchResult` though partially wired?) `[VERIFIED]`.
- **Persistence & Theme Mechanics:**
  - `AppShell.tsx` reads/writes `localStorage.getItem('framora.nav')` (`'collapsed'` | `'open'`). Notice `FRAMORA_REPOSITORY_MIGRATION_REPORT.md` mentions legacy `vistoon.nav` fallback expectation `[VERIFIED]`.
  - `ClaudeCodeShell.tsx` stores `theme` in local `useState<ThemeMode>('dark')` ONLY — **no `localStorage` persistence**, **no `matchMedia('(prefers-color-scheme: dark)')`**, **no pre-React script in `index.html`** (so `index.html` hardcodes `<html lang="en" class="light">` and `<meta name="color-scheme" content="light" />` + conflicting `<meta name="theme-color" content="#1F1E1D" />`), leaving `class="light claude-theme-dark"` on `<html>` after React hydration `[VERIFIED]`.
  - Furthermore, `src/styles.css` declares `:root { color-scheme: light only; }`, overriding dark-mode native scrollbars, `<select>` dropdown popups, and `<input type="color">` pickers `[VERIFIED]`.

---

## 4. Complete Page & Route Inventory

### 4.1 Frontend Routes Matrix (`src/App.tsx` + Sidebar Views) `[VERIFIED]`

| Category | Page / View Name | Exact Route (`src/App.tsx`) | Auth Gate | Backing Component | Status |
|---|---|---|---|---|---|
| Core Workspace | FRAMORA Modern Workspace (Chat-First) | `/`, `/code`, `/app`, `/app/chat`, `/app/code` | **NONE** (unauthenticated mock fallback!) | `ClaudeCodeShell` (`src/claude-shell/ClaudeCodeShell.tsx`) | `VERIFIED` (Active route, mock fallback risk) |
| Marketing | Classic Marketing Landing | `/classic` | Public | `Landing` (`src/pages/Landing.tsx`) | `VERIFIED` (Relegated from `/` to `/classic`; light `#6244C5`) |
| Auth | Sign In | `/signin` | Public | `SignIn` (`src/pages/Auth.tsx`) | `VERIFIED` (MFA + recovery code supported; no Forgot Password / Verify Email) |
| Auth | Sign Up | `/signup` | Public | `SignUp` (`src/pages/Auth.tsx`) | `VERIFIED` (Auto-logs in without verifying email) |
| Auth (Missing) | Email Verification / Password Reset / Admin Recovery | *None* | Public / Auth | *Missing UI* (Backend routes exist in `server/routes/auth.ts`) | `REQUIRED` (API exists; zero UI) |
| Studios (Legacy) | Studios Default Index | `/app/studios` | `<RequireAuth>` | `<AppShell>` > `Projects` | `VERIFIED` (Redirects to `/signin` when unauthenticated) |
| Dashboard | Dashboard Overview | `/app/studios/dashboard` | `<RequireAuth>` | `<AppShell>` > `Dashboard` | `VERIFIED` (Unreachable via broken `AppShell` link `/app/dashboard`?) |
| Projects | Projects Directory | `/app/studios/projects` | `<RequireAuth>` | `<AppShell>` > `Projects` | `VERIFIED` (Broken link in `AppShell` points to `/app/projects` -> 404) |
| Projects | Project Detail Workspace | `/app/studios/projects/:projectId` | `<RequireAuth>` | `<AppShell>` > `ProjectWorkspace` | `VERIFIED` (Internal links point to `/app/projects/:id` -> 404) |
| Core Workflows | Script Studio | `/app/studios/script` | `<RequireAuth>` | `<AppShell>` > `ScriptStudio` | `VERIFIED` (`AppShell` links to `/app/script` -> 404) |
| Core Workflows | Viral Script DNA Analyzer | `/app/studios/dna` | `<RequireAuth>` | `<AppShell>` > `DnaAnalyzer` | `VERIFIED` (`AppShell` links to `/app/dna` -> 404) |
| Core Workflows | Reference Studio | `/app/studios/references` | `<RequireAuth>` | `<AppShell>` > `ReferenceStudio` | `VERIFIED` (`AppShell` links to `/app/references` -> 404) |
| Core Workflows | Video Studio | `/app/studios/video` | `<RequireAuth>` | `<AppShell>` > `VideoStudio` | `VERIFIED` (`AppShell` links to `/app/video` -> 404) |
| Asset/Styles | Animation Style Library | `/app/studios/library` | `<RequireAuth>` | `<AppShell>` > `Library` | `VERIFIED` (`AppShell` links to `/app/library` -> 404) |
| Templates | Templates Placeholder | `/app/studios/templates` | `<RequireAuth>` | `<AppShell>` > `Templates` | `VERIFIED` (Renders EmptyState `"Curated templates are coming soon"`; 22 lines) |
| Rendering | Render Queue & Outputs | `/app/studios/queue` | `<RequireAuth>` | `<AppShell>` > `RenderQueue` | `VERIFIED` (`AppShell` links to `/app/queue` -> 404) |
| Settings/Billing | Account & Security Settings | `/app/studios/settings` | `<RequireAuth>` | `<AppShell>` > `Settings` | `VERIFIED` (`AppShell` links to `/app/settings` -> 404; lacks Razorpay UI) |
| Settings/Billing | Modern Shell Studio Preferences Modal | *Modal inside `/`* (`isSettingsOpen`) | None (UI state) | `SettingsModal` (`src/claude-shell/components/SettingsModal.tsx`) | `VERIFIED` (Dummy state only; `'connectors'` tab bug) |
| Admin | Classic Admin Console | `/app/studios/admin` | `<RequireAuth admin>` | `<AppShell>` > `Admin` (`src/pages/Admin.tsx`) | `VERIFIED` (Users, packages, styles, audit logs, kill switches; `AppShell` link `/app/admin` -> 404) |
| Admin | Modern Shell Admin Animation Library | *CenterView switch inside `/`* (`centerView === 'animation-library'`) | Role badge (`user.role === 'admin'`) | `AdminAnimationLibrary` (`src/claude-shell/components/AdminAnimationLibrary.tsx`) | `VERIFIED` (Admin skills + styles; duplicates `Admin.tsx` style console without Users/Audit/Kill switches) |
| Orphaned | Legacy Chat Workspace | *Unmounted* | N/A | `ChatWorkspace` (`src/pages/ChatWorkspace.tsx`) | `VERIFIED` (Imported in `src/App.tsx:7`, unused) |
| Error | 404 Not Found | `*` | Public | Inline `<EmptyState>` in `src/App.tsx:83-88` | `VERIFIED` (`Back to workspace` goes `<a href="/app">`) |

### 4.2 Required / Missing Product Categories (Supported by `PRD.md` / `FEATURES.md`)
- **Onboarding (`PROPOSED` / `REQUIRED`):** Only signup redirect or `EmptyState` prompt chips exist; no guided first-project/email-verification/voiceover onboarding checklist (`PRD.md` `UX-001..002`).
- **Notifications Center (`REQUIRED` — `FRM-038`):** Zero UI implementation, zero notification bell/inbox, zero backend notification API routes exist `[VERIFIED]`.
- **Billing & Subscription Checkout (`PARTIALLY IMPLEMENTED` / `BLOCKED` by `CONF-006` & `COM-01..17`):** Backend sandbox `billing.ts` (`/api/billing/orders`, `/api/billing/checkout/verify`) and `/api/plans` + `/api/usage` exist, but neither `Settings.tsx` nor `SettingsModal.tsx` integrates Razorpay Checkout or credit-lot history `[VERIFIED]`.
- **AI Hybrid Timeline Editor (`REQUIRED` — `FRM-026..031`, `SYSTEM_DESIGN.md` §9):** Only static mock timeline visualizer (`LivePreviewPane.tsx`) exists; real frame-rational multitrack editing, undo/redo, ASR transcript editing (`FRM-019`), and audio-backed word alignment (`FRM-020`) are absent `[VERIFIED]`.

---

## 5. Screen-by-Screen Specifications

> **Visual Inspection Note:** Unauthenticated routes (`/`, `/classic`, `/signin`, `/signup`, `/not-a-real-route`, `/app/studios` redirect) were visually inspected in headless Chromium on `http://127.0.0.1:3000`, supplemented by all 56 repository PNGs under `docs/screenshots/`. Authenticated `/app/studios/*` routes and `AdminAnimationLibrary` could not be visually captured in Chromium without creating/seeding session credentials and are documented strictly from source inspection (`VERIFIED` by source; visuals `UNKNOWN`).

### 5.1 Screen 1: Main AI Motion Workspace (`/`, `/code`, `/app`, `/app/chat`, `/app/code`)
- **Backing Component:** `ClaudeCodeShell` (`src/claude-shell/ClaudeCodeShell.tsx`).
- **Visual References:** `docs/screenshots/step5/composer-1440px-{dark,light}.png`, `composer-1024px-{dark,light}.png`, `composer-390px-{dark,light}.png`, `popover-verification/*`, `toolbar-verification/*`, plus live Chromium check (`http://127.0.0.1:3000/`).
- **Purpose & Users:** Chat-first video creation, direction, asset upload, live edit preview, storyboard diffing, and export (`user` and `admin`; currently unprotected!).
- **Layout & Dimensions:**
  - `100vw x 100vh` fixed container (`.claude-shell-root`, `overflow: hidden`).
  - **Left Sidebar (`280px` fixed when open, `0` when collapsed):** Header (`48px` FRAMORA logo + collapse `PanelLeftClose` button), `+ New video (⌘K)` terracotta button, `Search your videos` input, `PROJECTS` status filter dropdown (`All`, `Rendering`, `Archived`), time-grouped project list (`Today`, `Yesterday`, `Previous 7 days`, `Older`), sticky user footer (`Alex Rivera`, badge `Pro`, popup menu -> `Animation library` [admin only], `Settings`, `Integrations`, `Usage & Renders`, `Creator Guides`, `Theme`, `Log out`).
  - **Center Main Area (`flex-1 min-w-0`):** Sticky `TopBar` (`48px` height), scrollable `MessageList` or `EmptyState` (`max-w-[768px] mx-auto w-full`), bottom-pinned `Composer` (`max-w-[768px] mx-auto`, outer `rounded-[16px] p-2`, inner `rounded-[12px] p-3`, single-row toolbar).
  - **Right Inspection Panel (`480px` default, `320px–60vw` drag resize):** Closed by default; tabs (`Live preview` when Editing Mode is on, `Changes`, `Assets`, `Video`, `Render log`) + footer button `Export video`.
- **Interactive Behavior & Real Data Defects:**
  - `initData()` fetches `/api/auth/me` and `workspaceApi.listProjects()` -> on 401/error logs warning and keeps `MOCK_SESSIONS` / `MOCK_MESSAGES` / `INITIAL_USER` (`Alex Rivera`).
  - `PermissionCard` `Approve`/`Always approve`/`Skip` mutates client React state only; never calls `/api/render-jobs/:jobId/approve` or `/api/projects/:id/video/approve` `[VERIFIED]`.
  - `TopBar` Export copies current URL to clipboard; Publish menu triggers `window.alert(...)`; `Sidebar` `Log out` navigates to `/signin` without `POST /api/auth/signout` `[VERIFIED]`.
- **States:** Loading (`isStreaming` word-chunk interval mock or awaiting `workspaceApi.sendMessage`), Empty (`EmptyState` 4 suggestion cards + `FramoraLogo`), Error (`Toast` error; `Composer` quiet catalog notice `"Couldn't load styles right now. Showing the built-in set."` with `Retry`), Success (streamed assistant message, toast, panel switch).
- **Responsive Failures Confirmed:** At `390px`, open Sidebar (`280px`) squeezes center to `110px`; at `768px`, TopBar badge & Export collide (`~9.1px`) and Composer `Editing mode` & Style chip collide (`~10.9px`); RightPanel fixed inline `480px` never shifts to full-screen drawer `< 1024px` `[VERIFIED]`.
- **Themes:** Dark (`--cc-page #1F1E1D`, `--cc-sidebar #262624`, `--cc-card #30302E`) and Light (`--cc-page #FAF9F5`, `--cc-sidebar #F0EEE6`, `--cc-card #FFFFFF`). Contrast fail on terracotta `#D97757` + `#FFFFFF` (`3.12:1`) `[VERIFIED]`.
- **Acceptance Criteria:** Must gate behind authentication or explicit signed-out CTA (no fake user `Alex Rivera`), wire real APIs/approvals/uploads/plans, fix responsive drawers at `< 1024px`/`< 768px`, and comply with resolved theme & AA contrast.

### 5.2 Screen 2: Classic Public Landing (`/classic`)
- **Component & Data:** `Landing` (`src/pages/Landing.tsx`, 223 lines), zero API calls (static marketing copy).
- **Visual Check:** Inspected live at `1440x900` and `390x844` — zero horizontal overflow, light-only `#FAF9F6` canvas, `#141413` dark CTAs, `#6244C5` violet status dot/badges/cards, terracotta `Logo` SVG `[VERIFIED]`.
- **Sections:** Top nav (`How it works`, `Security`, `Honest limits`, `Sign in`, `Start free beta`), Hero (`"Where ideas become motion."` + `"Open the workspace"` CTA + Illustrative Storyboard mockup), 4 Studios (`Script Studio`, `DNA Analyzer`, `Reference Studio`, `Video Studio`), 4-step auditable workflow, Security release-gate highlight card, Honest Limits trio (`No virality promises`, `No pixel-perfect duplication`, `No "unhackable" claim`), Footer.
- **Defect:** `"Start free beta"` / `"Open the workspace"` links navigate to `/app` (modern dark terracotta unauthenticated shell) or `/signup`, creating a jarring light-violet-to-dark-terracotta switch `[VERIFIED]`.
- **Dark Theme Target (`PROPOSED` if Theme B approved):** Must map `.bg-bg`, `#FFFFFF`, `#F5F4F0`, `#141413` CTAs cleanly to dark matte tokens while preserving contrast and SVG logo legibility.

### 5.3 Screen 3: Authentication (`/signin`, `/signup` & Missing Recovery/Verify Flows)
- **Component & Data:** `SignIn`, `SignUp` (`src/pages/Auth.tsx`, 162 lines) using `POST /api/auth/signin`, `POST /api/auth/signup`, `useAuth()`.
- **Visual Check (`final_step_30.png` + Chromium):** Split 2-column desktop layout (`lg:grid-cols-2`: left value panel on `#F5F4F0` sidebar surface with `Framora` logo, `"Script to video, with every measurement visible."`, `#6244C5` violet bullets, `"Controlled beta · light theme only"`; right form card `#FAF9F6` centered `max-w-sm`), single-column on `390px` (left panel hides with `hidden lg:flex`). Zero horizontal overflow `[VERIFIED]`.
- **Fields & Behavior:**
  - `/signin`: `Email`, `Password`, dynamic MFA 6-digit `mfaCode` / `recoveryCode` step when server responds `{ mfaRequired: true }`, error `<Alert tone="danger">`, link to `/signup`, redirects to `location.state?.from` or `/app`. Note: `"Admin MFA is not enrolled"` returns HTTP 401 `{ mfaEnrollmentRequired: true }`, with no enrollment/recovery wizard link `[VERIFIED]`.
  - `/signup`: `Display name`, `Work email`, `Password` (`>= 10` chars rule note + 4-segment strength bar), `Confirm password`, redirects to `/app` immediately (`server/routes/auth.ts` issues session cookie with `email_verified=false`) `[VERIFIED]`.
- **Gaps:** Backend endpoints `POST /api/auth/verify-email/{request,confirm}`, `POST /api/auth/password-reset/{request,confirm}`, and `POST /api/auth/admin-recovery/{start,complete}` exist in `server/routes/auth.ts:520-760`, **with ZERO UI screens/links in `Auth.tsx` or `App.tsx`** `[VERIFIED]`. Also `requireVerifiedEmail` middleware on creation/render routes returns `403` for unverified users while `/signup` gives no verification prompt `[INFERRED/VERIFIED]`.

### 5.4 Screen 4: Legacy Dashboard (`/app/studios/dashboard`)
- **Component & API:** `Dashboard` (`src/pages/Dashboard.tsx`, 221 lines) -> `GET /api/dashboard`, `GET /api/usage`. Authenticated `user|admin`.
- **Layout:** `PageHeader` (`"Studio overview"` + `"New project"` modal trigger), 4-column `Stat` grid (Projects, Scripts, Renders, Storage vs 2 GB beta cap), recent Projects grid, Recent Render Jobs (`JobStateBadge` + `JobProgress`), Usage/Beta quota meter, quick links (`Script Studio`, `DNA Analyzer`, `Reference Studio`, `Video Studio`).
- **Bugs:** Quick links target broken `/app/*` routes instead of `/app/studios/*`; renders `ListSkeleton` on loading and `<Alert tone="danger">` with retry on error `[VERIFIED]`.

### 5.5 Screen 5: Projects Directory & Project Workspace (`/app/studios`, `/app/studios/projects`, `/app/studios/projects/:projectId`)
- **Components & API:** `Projects.tsx` (194 lines -> `GET/POST /api/projects`, `POST duplicate`, `DELETE`), `ProjectWorkspace.tsx` (385 lines -> `GET/PATCH /api/projects/:id`, `POST /api/projects/:id/assets`, `DELETE /api/assets/:id`, `GET /api/assets/:id/file`).
- **Features & Bugs:**
  - `Projects.tsx`: Filter/search, New Project Modal (`name`, `format: short|long`, `language: en|hi|hinglish`, `niche`, `aspect_ratio: 9:16|16:9|1:1`), Card actions (Open, Duplicate, Delete via native browser `window.confirm()`!). Links point to broken `/app/projects/:id` `[VERIFIED]`.
  - `ProjectWorkspace.tsx`: Project metadata editor, Tabbed sections (Overview, Scripts, Assets upload via `<FileDrop>` with `voiceover | reference_video | reference_image | other`, Renders), Delete asset uses native `window.confirm()` instead of `<ConfirmDialog>` `[VERIFIED]`.

### 5.6 Screen 6: Script Studio (`/app/studios/script`)
- **Component & API:** `ScriptStudio.tsx` (462 lines) -> `POST /api/projects/:projectId/scripts/generate`, `GET /api/scripts/:id`, `PATCH /api/scripts/:id`, `POST validate-length`, `POST score`, `POST revise`, `GET versions`.
- **Features:** Project selector, topic/title/niche/language (`en|hi|hinglish`)/format (`short|long`)/target (`words|characters`)/DNA collection link, Generate button, Editor textarea with **`useAutosave`** status badge (`Saving...`/`Saved`/`Error`), deterministic count comparison banner (`CountPolicyNote`, actual vs target, `correction_rounds <= 3`), 9-dimension `ScoreRing` breakdown (editorial heuristic target 85 + factual-caution flags), Targeted Revision (`revise`), and Version history drawer/list `[VERIFIED]`. Broken internal links to `/app/*`.

### 5.7 Screen 7: Viral Script DNA Analyzer (`/app/studios/dna`)
- **Component & API:** `DnaAnalyzer.tsx` (317 lines) -> `GET/POST/PATCH/DELETE /api/dna/collections`, `POST /api/dna/collections/:id/transcripts`, `DELETE /api/dna/transcripts/:id`, `POST analyze`, `PATCH /api/dna/findings/:id`, `GET export`, `GET /api/dna/labels`.
- **Features:** Split master-detail layout (collections list + selected collection), Transcript upload/paste (deterministic word count), `"Analyze"` cumulative detector trigger, Findings cards showing Epistemic label badge (`CORE_PATTERN`, `HIGH_PERFORMER_ASSOCIATION`, `CONTEXT_DEPENDENT`, `RARE_TECHNIQUE`, `UNVERIFIED_HYPOTHESIS`), Confidence, Evidence excerpt + character offsets, Counterexamples, User review actions (`proposed|accepted|rejected` + inline edit), and Markdown export download `[VERIFIED]`.

### 5.8 Screen 8: Reference Studio (`/app/studios/references`)
- **Component & API:** `ReferenceStudio.tsx` (402 lines) -> `POST /api/references/:assetId/analyze`, `GET analysis`, `GET /api/references/dimensions`, `GET/POST/PATCH/DELETE /api/reference-profiles`, `POST duplicate`.
- **Features:** Select uploaded reference video/image asset, run FFmpeg+Pillow analysis, inspect extracted color palette swatches, luma/contrast/saturation/edge density/frame deltas/scene cuts/cuts-per-minute with explicit `needs_review`/`unavailable` markers, Rights confirmation checkbox, editable JSON/structured rules profile with `useAutosave`, duplicate/delete `[VERIFIED]`.

### 5.9 Screen 9: Video Studio (`/app/studios/video`)
- **Component & API:** `VideoStudio.tsx` (390 lines) -> `GET /api/projects/:id/video`, `POST /api/projects/:id/video/prepare`, `POST storyboard`, `POST approve`, `POST render`, `GET /api/public/styles` or `/api/animation-styles`, `AnimationStylePicker`.
- **Features:** Selects Project, Script, Published Animation Style (`AnimationStylePicker`), optional Voiceover asset, optional Private Reference Profile, Aspect Ratio (`9:16|16:9|1:1`), Resolution (`NNNxNNN`). Preflight Compatibility Checklist (`checks[]` & `blockers[]` from `/prepare`). **Gap:** Must bind explicitly to `planRevisionId` + `contentHash` (`POST /api/projects/:id/video/approve`) before `POST /render` — verify against `render.ts:114-228` (`approvePlanRevision` + `authorizeRenderFromApprovedPlan`) `[VERIFIED]`.

### 5.10 Screen 10: Animation Style Library & Templates (`/app/studios/library`, `/app/studios/templates`)
- **Components & API:**
  - `Library.tsx` (124 lines) -> `GET /api/animation-styles`, authenticated sample playback/thumbnails. Displays only `published` styles, search/category filter, ratio/resolution compatibility badges, example video `<MediaPlayer>`. Note: duplicate style catalog endpoint exists (`GET /api/public/styles` in `public-styles.ts`) `[VERIFIED]`.
  - `Templates.tsx` (22 lines) -> Static `<PageHeader>` + `<EmptyState>` (`"Curated templates are coming soon"`); non-functional placeholder `[VERIFIED]`.

### 5.11 Screen 11: Render Queue (`/app/studios/queue`)
- **Component & API:** `RenderQueue.tsx` (156 lines) -> `GET /api/render-jobs`, `GET /api/render-jobs/:jobId`, `events`, `storyboard`, `output`, `POST approve`, `POST revise`, `POST cancel`, `POST retry`, polling via `usePoll(..., 1600ms)`.
- **Features:** Lists render jobs (`JobStateBadge`), expandable event timeline log, storyboard round approval (`awaiting_review` -> approve or revise note <= 2 rounds), `QACheckList` report display, cancel/retry buttons, private authenticated MP4 playback/download link (`/api/render-jobs/:jobId/output`) `[VERIFIED]`.

### 5.12 Screen 12: Account Settings (`Settings.tsx` vs `SettingsModal.tsx`) & Billing Gap
- **`/app/studios/settings` (`src/pages/Settings.tsx`, 308 lines):** Real backend wiring for Profile (`PATCH /api/auth/profile`), Password change (`POST /api/auth/password`), TOTP MFA enroll/confirm/disable (`POST /api/auth/mfa/{enroll,confirm,disable}`), Sessions list & revoke/revoke-all (`GET/POST /api/auth/sessions*`), Usage & Beta Plan cards (`GET /api/usage`, `/api/plans`), Data export download (`/api/account/export`). **Missing:** Email verification status/resend trigger (`verify-email/request`) and Razorpay top-up checkout (`billing.ts`, gated behind `COM-01..17` / `CONF-006`) `[VERIFIED]`.
- **`SettingsModal.tsx` (`src/claude-shell/components/SettingsModal.tsx`, 346 lines):** Opened from sidebar footer (`Alex Rivera` -> `Settings`, `Integrations`, `Usage & Renders`). Fixed `max-w-3xl h-[560px]` modal (`w-52` fixed left nav overflows on mobile!). All 7 tabs (`general`, `appearance`, `brand_kit`, `integrations`, `permissions`, `usage`, `billing`) use **local mock/unpersisted UI state** except `onThemeChange`. Clicking Sidebar's `Integrations` passes `'connectors'`, opening a blank body! Missing `role="dialog"`, `aria-modal`, `initialTab` sync effect `[VERIFIED]`.

### 5.13 Screen 13: Admin Consoles (`Admin.tsx` vs `AdminAnimationLibrary.tsx`)
- **`/app/studios/admin` (`src/pages/Admin.tsx`, 494 lines):** Protected by `<RequireAuth admin>`. Real integration with `/api/admin/{overview,users,users/:id/suspend,audit-logs,packages/import,packages/:id/inspect,styles/generate-drafts,styles/:id,settings}`. Full operations: KPI overview, Users management & Suspend toggle, Skill/Setup ZIP upload + central-directory inspection report, Style Drafts & Lifecycle publish/unpublish/example sample upload, Redacted Audit Log viewer, Global Kill Switches (`rendersEnabled`, `uploadsEnabled`, `signupsEnabled`, `packageTestingEnabled`) `[VERIFIED]`.
- **`AdminAnimationLibrary.tsx` (`src/claude-shell/components/AdminAnimationLibrary.tsx`, 1,552 lines):** CenterView inside `ClaudeCodeShell` gated only by `user.role === 'admin'`. Calls newer `adminApi` (`/api/admin/skills/*`, `/api/admin/styles/*`: ZIP upload, analyze, capability classification, sample upload/reorder/poster, isolated test run/cancel + scrubbed logs, pre-publish checklist, publish/unpublish, style adapters diff). **Critical Bug:** Lines 413 & 445 reference undefined CSS var `var(--cc-bg)` causing transparent modal panels; omits Users/Audit/Kill-switch controls; creates two competing Admin UIs `[VERIFIED]`.

### 5.14 Screen 14: Orphaned Chat Workspace (`src/pages/ChatWorkspace.tsx`)
- **Status:** `262` lines, imported in `src/App.tsx:7`, **mounted on ZERO routes** `[VERIFIED]`. Connects to older `/api/projects/:projectId/chat` (`chat.ts`) with legacy `AnimationStylePicker` and script length target selector. Either decommission cleanly or fold real `/api/projects/:id/chat` + `/api/conversations/*` flows into `ClaudeCodeShell`.

### 5.15 Screen 15: Required Unimplemented Screens (`REQUIRED` / `PROPOSED`)
1. **Email Verification Banner & Token Landing (`/verify-email`):** Calls `POST /api/auth/verify-email/request` & `/confirm` (backend `auth.ts:520-570`).
2. **Password Reset Flow (`/forgot-password`, `/reset-password`):** Calls `POST /api/auth/password-reset/request` & `/confirm` (backend `auth.ts:572-631`).
3. **Break-Glass Admin Recovery UI (CLI/Restricted `/admin-recovery`):** Calls `POST /api/auth/admin-recovery/start` & `/complete` (`auth.ts:633-760`; verify security policy before exposing in browser!).
4. **Notification Center (`FRM-038`):** Header bell/popover + persistent inbox for render completion, QA failures, quota alerts, and verification status (`REQUIRED`).
5. **Hybrid Timeline & Narrative Scene Plan Editor (`FRM-019..031`):** Multi-track frame-rational timeline (`RightPanel` + full studio view), ASR editable transcript, audio-forced alignment markers, per-scene regeneration (`plans.ts`), explicit plan-hash approval (`render.ts:114`).

### 5.16 Screen 16: Error & Empty States (`*`, 401/403, Offline)
- **`*` 404 Page (`src/App.tsx:82-89`):** Centered `#FFFFFF` card on `#FAF9F6` cream canvas (`"Page not found"`, `"That route does not exist."`, `<a href="/app">Back to workspace</a>`) `[VERIFIED]`.
- **Admin 403 UI (`src/App.tsx:38-44`):** Renders `"Admin access required"` `<Card>` inside `<RequireAuth admin>` (needs dark theme support + SPA `<Link>` instead of `history.back()`).
- **Empty State (`src/claude-shell/components/EmptyState.tsx`):** Greeting + 4 prompt suggestion cards (`Direct a 9:16 Product Promo`, `Kinetic Typography Hook`, `Audiogram & Auto-Captions`, `Minimalist Logo Reveal`).

---

## 6. Layout & Navigation Specification

### 6.1 Dual Shell Comparison & Structural Conflict

| Layout Property | Modern Shell (`ClaudeCodeShell` + `DESIGN.md` Rev 2.1) `[VERIFIED]` | Legacy Studios (`AppShell.tsx`) `[VERIFIED]` | Unified Target Spec `[PROPOSED]` |
|---|---|---|---|
| **Viewport Model** | Fixed `100vw x 100vh`, `overflow: hidden` | Scrollable page (`min-h-screen`), sticky sidebar | Fixed `100vw x 100vh` for Editor/Chat; scrollable content inside `main` for Studios/Admin |
| **Left Sidebar Width** | `280px` open (`w-[280px]`), `0px` collapsed (`200ms`) | `248px` expanded, `68px` icon rail (`260ms`, persisted `framora.nav`) | `280px` open; collapsed `0px` or `68px` rail (needs single owner decision); overlay drawer `< 1024px` / `< 768px` |
| **Top Header Height** | `48px` (`h-12`), hairline `1px solid var(--cc-border)` | Desktop: no TopBar (integrated page headers + mobile `h-14` `56px` bar) | `48px` (`h-12`) unified sticky TopBar across app routes |
| **Content Max-Width** | `768px` centered (`max-w-[768px] mx-auto`) in Chat/Composer | `max-w-6xl` (`1152px`) for studio pages, `p-5 sm:p-7` | `768px` for Chat stream & Composer; `1152px` (`max-w-6xl`) for tabular/studio/admin pages |
| **Right Panel** | `480px` default, `320px–60vw` drag resize, closed by default | None (inline panels/modals per studio page) | `480px` default (`320px–60vw`) desktop; full-screen drawer `< 1024px` |
| **Sticky/Fixed Elements** | TopBar (`z-10`), RightPanel (`z-20`), Floating scroll button (`z-10`), Portals (`z-50`), Modals (`z-50` -> fix to `60`), Toasts (`z-50` -> fix to `70`) | Sticky Sidebar (`h-screen sticky top-0`), Mobile header (`sticky top-0 z-30`), Mobile drawer (`fixed inset-0 z-40`), Collapsed Rail Tooltips (`z-[250]`), `Modal` (`z-50`), `Dropdown` (`z-[300]`), `Toast` (`z-[400]`) | Unify z-index scale across ALL routes: Composer `10`, Panel `20`, Drawer/Backdrop `40`, Popover/Dropdown `50`, Modal/Bottom Sheet `60`, Toast `70` |
| **Navigation Links** | Single-shell session switcher + `AdminAnimationLibrary` | `PRIMARY_NAV`, `STUDIOS_NAV`, Recent Projects (from `GET /api/projects`), Account Popover (`/app/admin`, `/app/settings`) | Single router linking `/app` (Chat), `/app/studios/*` (Dashboard, Projects, Script, DNA, References, Video, Library, Queue, Settings, Admin) — **fix all `/app/X` -> `/app/studios/X` links** |

### 6.2 Measured Nav/Shell Regressions (`VERIFIED`)
1. **Broken Studio Navigation:** `AppShell.tsx` L12–26 links to `/app/code`, `/app/chat`, `/app/projects`, `/app/templates`, `/app/script`, `/app/dna`, `/app/references`, `/app/video`, `/app/library` (`L290+` links `/app/admin`, `/app/settings`). `Dashboard.tsx`, `Projects.tsx`, `ProjectWorkspace.tsx`, `ScriptStudio.tsx`, `VideoStudio.tsx`, `Library.tsx`, `RenderQueue.tsx`, `ChatWorkspace.tsx` also link `/app/...` without `/studios/`. All resolve to `*` 404 `[VERIFIED]`.
2. **Header Title Edit & Overflow:** `TopBar.tsx` at `768px` shrinks available header width to `488px` (with 280px sidebar open); project title truncates completely while metadata pill collides with `Export` by `~9.1px` `[VERIFIED]`.
3. **Unreachable Mobile Navigation:** `Sidebar.tsx` lacks `< 768px` fixed drawer backdrop, mobile close-on-select, and hamburger trigger parity inside `RightPanel`-open states `[VERIFIED]`.

---

## 7. Complete Component Inventory

### 7.1 Shared UI Primitives (`src/components/ui.tsx`, `shared.tsx`, `Icons.tsx`, `logo.tsx`, `AnimationStylePicker.tsx`) — Legacy System `[VERIFIED]`

| Component | File Location | Variants / Config | Current Theme / Token Basis | State & A11y Gaps | Target Unified Action |
|---|---|---|---|---|---|
| `Button` | `src/components/ui.tsx:18` | Variants: `primary`, `secondary`, `ghost`, `danger`, `accent-ghost`; Sizes: `sm` (32px), `md` (36px), `lg` (44px); `loading`, `icon` | Uses Tailwind legacy tokens; **Bug L27:** `accent-ghost` uses hardcoded terracotta `hover:bg-[#f8e5db]`! | `focus-visible` global `#6244C5`; needs `--cc-*` mapping & mobile `min-h-[44px]` option | Migrate to `--cc-*` CSS vars; remove `#f8e5db` mismatch |
| `IconButton` | `src/components/ui.tsx:37` | `32x32` (`h-8 w-8`), requires `label` (`aria-label` + `title`) | `text-muted hover:bg-hover hover:text-ink` | `32x32px` below WCAG 2.2 AA `24x24` passes, below touch `44px` on mobile | Keep `32x32` desktop; expand hit area `< 768px` |
| `Input`, `Textarea`, `Select`, `Field` | `src/components/ui.tsx:61-120` | `invalid` boolean, `error`/`hint`/`required` | `bg-surface border-line focus:border-accent/60` (`#FFFFFF` hardcoded light) | Uses `<label>` wrapper; dark `<select>` fails if `color-scheme: light only` persists | Tokenize `bg-[var(--cc-input)] border-[var(--cc-border-strong)]` |
| `Switch` | `src/components/ui.tsx:122` | `checked`, `onChange`, `label` | Checked `bg-accent`; off `bg-[#d8d5ce]` (hardcoded light hex) | Proper `role="switch"`, `aria-checked`, `aria-label` | Parameterize off-track dark token |
| `Badge` | `src/components/ui.tsx:139` | `neutral`, `accent`, `success`, `danger`, `warn`, `info`, `custom` | Light soft tints (`successsoft`, etc.) | Text contrast in dark mode will fail without dark-mode translucent/high-contrast tint pairs | Add theme-aware semantic soft tokens |
| `Card`, `SectionHeader`, `PageHeader`, `Skeleton`, `EmptyState`, `Progress`, `Avatar`, `Tabs`, `Segmented`, `Alert`, `Modal`, `Dropdown`, `Tooltip`, `ToastProvider`, `CopyButton`, `Stat`, `Table/Tr/Td` | `src/components/ui.tsx:152-467` | Full studio primitive kit (`Modal` `sm/md/lg`, `Tabs`, `Segmented`, `Dropdown`, `Table`, `ToastProvider`) | `bg-surface`, `bg-hover`, `Avatar` default `#D97757` (terracotta!), `bg-[#3a3a37]` | Needs keyboard focus trap & `Esc` verification inside `Modal`/`Dropdown`; unified `z-50`/`z-[300]` conflict with `--z-*` | Consolidate into single Design System library shared by Chat shell & Studios |
| `JobStateBadge`, `ScoreRing`, `MediaPlayer`, `FileDrop`, `ConfirmDialog`, `JobProgress`, `QACheckList`, `CountPolicyNote`, `DownloadLink` | `src/components/shared.tsx:1-301` | Domain composites (ScoreRing green >=85, terracotta `65..84`, red <65; Drag-drop file validator) | Mixed `bg-surface` light tokens + `#D97757` score ring | Good semantic states; `FileDrop` lacks chunked ticket progress bar (unlike `Composer`) | Promote `ConfirmDialog` over `confirm()` in `Projects`/`ProjectWorkspace` |
| `AnimationStylePicker` | `src/components/AnimationStylePicker.tsx` | Full modal/popover picker used by `VideoStudio` & `ChatWorkspace`; supports `prefers-reduced-motion` | Legacy `bg-surface border-line` (`z-[350]` or popover) | **Duplicate** of `Composer.tsx` inline style picker! | Consolidate into one single shared `<StyleCatalogPicker>` |
| `Icon` (37 inline SVGs) & `Logo` | `src/components/Icons.tsx`, `src/components/logo.tsx` | Custom SVG strokes (`1.7`) + gradient terracotta `FRAMORA` F-mark SVG | Hardcoded gradient `#E8A07F -> #D97757` | Duplicates `lucide-react` & `claude-shell/components/Logo.tsx` | Unify on `lucide-react` (`strokeWidth={1.75}`) + `FramoraLogo` |

### 7.2 Modern Shell Components (`src/claude-shell/components/*` — 25 Files) `[VERIFIED]`

| Component | File (Lines) | Purpose | Interaction / States | Critical Issues Found |
|---|---|---|---|---|
| `ClaudeCodeShell` | `ClaudeCodeShell.tsx` (890) | Root 3-region workspace state controller | `Cmd/Ctrl+K`, `Cmd/Ctrl+B`, `Esc`, mock streaming vs `workspaceApi` | Unauthenticated `/` fallback to `MOCK_*`; sets `theme` without persistence; passes unused `models={AVAILABLE_MODELS}` |
| `Sidebar` | `Sidebar.tsx` (524) | 280px session nav, search, status filter, user menu | Inline rename, archive/delete, group collapse, filter popover, user menu | Filter & row popovers NOT portaled (`z-50` inside scroll container); `Integrations` opens `'connectors'` (broken tab); `Log out` skips `/api/auth/signout`; not drawer `< 768px`; search checks local state only, skips `GET /api/search` |
| `TopBar` | `TopBar.tsx` (320) | 48px header, inline title rename, Share/Export, Publish, panel toggle | Click title to edit, Export copies URL, Publish dropdown, `...` menu | Publish items & Export storyboard call `window.alert`; badge overlaps Export at `768px`; menus not portaled |
| `Composer` | `Composer.tsx` (1,690) | Prompt box, Attach `+`, Direction/Visual mode, Ratio selector, Editing mode toggle, Style panel, chunked asset upload, Slash/Mention menu | `Enter`/`Cmd+Enter` send, `Shift+Tab` cycle mode, upload XHR/abort via `storageApi`, portal popovers | `4:5` ratio in UI unsupported by render preflight; Style category row clips `"Re..."`; toolbar overlaps at `768px`; unused `models` props remain |
| `ComposerPortal` | `ComposerPortal.tsx` (231) | React `createPortal(..., document.body)` with edge clamping & `< 640px` bottom sheet | Flip above/below trigger, outside click, `Esc`, bottom sheet backdrop | Portals to `document.body` (works only while `ClaudeCodeShell` mounts theme class onto `<html>`; breaks if shell unmounts cleanly onto legacy route) |
| `EmptyState` | `EmptyState.tsx` (85) | Animated FRAMORA welcome + 4 quick prompt starters | Clicking card sends prompt immediately (cannot preview/edit first) | Mock prompts reference non-existent capabilities if offline |
| `MessageList` | `MessageList.tsx` (104) | Scrollable thread + sticky `"Jump to latest"` FAB | Auto-scroll on stream, smooth scroll button | At `390px` when sidebar open, FAB overlaps squeezed list text |
| `UserMessage` | `UserMessage.tsx` (54) | User bubble + attachment chips + copy | Copy button hover | Clean |
| `AssistantMessage` | `AssistantMessage.tsx` (320) | Markdown-like blocks, Thinking, ToolCalls, DiffBlock, TodoCard, PermissionCard, feedback thumbs, retry | Thumbs up/down calls `workspaceApi.setMessageFeedback`; Retry calls `retryMessage` | Lightweight regex markdown parser (verify XSS escaping & code-block styling across themes) |
| `ThinkingBlock` | `ThinkingBlock.tsx` (44) | Collapsible reasoning accordion with shimmer | Toggle expand/collapse | Check contrast of `.claude-thinking-shimmer` |
| `ToolCallBlock` | `ToolCallBlock.tsx` (92) | Expandable step row (`running`, `done`, `error`) | Toggle output preview | Mock wording in `mockData.ts`; needs real job-step binding |
| `TodoCard` | `TodoCard.tsx` (93) | 4-step Storyboard / Timeline task checklist | Toggle step state locally (`handleTodoToggle`) | Never persists edits back to `scene_plans` (`plans.ts`) |
| `PermissionCard` | `PermissionCard.tsx` (94) | `"Approve this step?"` action card | `Approve`, `Always approve`, `Skip` | **Critical:** Buttons update React state ONLY; `"Always approve"` violates `CLAUDE.md` §10.2 & `render.ts`; raw CLI command mock shown (`render-pipeline --preset=ultra-hdr...`) |
| `DiffBlock` | `DiffBlock.tsx` (74) | Inline green/red line diff preview linking to RightPanel | `"Compare Scenes ->"` opens RightPanel `diff` | Light-mode contrast check on links `#D97757` (`2.96:1` fail!) |
| `RightPanel` | `RightPanel.tsx` (163) | Resizable inspection pane (`Changes`, `Assets`, `Video`, `Render log`, `Live preview`) | Drag resize (`320px–60vw`), tab select, `Export video` toast | Fixed inline `width: 480px` breaks `< 1024px`; prop name `onCreatePR` violates `DESIGN.md` copy rule; tab IDs still named `diff/files/preview/terminal` |
| `DiffViewer`, `FileTree`, `PreviewPane`, `TerminalPane`, `LivePreviewPane` | 176 / 158 / 202 / 105 / 424 lines | Tab pane contents inside RightPanel | Mock diff split/unified, mock project tree, mock video canvas, mock CLI GPU log, mock timeline scrub | **All 5 panes are mock-driven**; `LivePreviewPane` (12 warnings), `PreviewPane` (2), `TerminalPane` (6) emit all 20 `design:check` warnings via hardcoded hexes; fake `"GPU NVENC accelerated"` log |
| `SlashMenu` | `SlashMenu.tsx` (152) | `/` commands & `@` mentions autocomplete | Keyboard nav + click insert | Mentions use hardcoded `MENTION_FILES` instead of real project assets |
| `SettingsModal` | `SettingsModal.tsx` (346) | Modal preferences (`General`, `Appearance`, `Brand kit`, `Integrations`, `Render policy`, `Usage & Quota`, `Subscription`) | Theme toggle live; rest local/inert | Tab ID `'connectors'` vs `'integrations'` bug; no `role="dialog"` / `aria-modal` / focus trap; `h-[560px]` + `w-52` breaks mobile; `"Save preferences"` does nothing; `z-50` instead of `60` |
| `CommandPalette` | `CommandPalette.tsx` (219) | `Cmd/Ctrl+K` quick actions & session filter | Filter, keyboard nav, run action | Missing `role="dialog"`, `aria-modal`, focus trap; clickable `<div>` items; `Ctrl+K` failed to open dialog in headless Chromium check (`role="dialog"` absent + focus check needed); `z-50` instead of `60` |
| `AdminAnimationLibrary` | `AdminAnimationLibrary.tsx` (1,552) | Admin skills/styles ZIP import, analysis, sample management, sandboxed tests, publish/unpublish, adapters | Real `adminApi` calls across modals/drawers | Uses undefined CSS var `var(--cc-bg)` on L413/445; duplicates `Admin.tsx` style console without Users/Audit/Kill-switches |
| `Toast` & `Logo` | `Toast.tsx` (56), `Logo.tsx` (51) | Notification stack + theme-aware SVG wordmark swap | Auto-dismiss 3.5s (`ClaudeCodeShell`) | `Toast` uses `z-50` instead of `--z-toast: 70` (covered by modals!); `Toast` missing `aria-live="polite"`; `Logo` relies on CSS `display` toggle on `.claude-theme-*` |

### 7.3 Proposed Missing Components (`PROPOSED` / `REQUIRED`)
- `AuthRecoveryForms` (Email verification notice/resend banner, Forgot Password request/reset views).
- `NotificationsBell` & `NotificationsDrawer` (`FRM-038`).
- `ScenePlanRevisionCard` & `PlanApprovalBar` (renders hash-locked `planRevisionId` + `contentHash` required by `POST /api/projects/:id/video/approve`).
- `MultitrackTimelineEditor` + `TranscriptAlignmentPanel` (`FRM-019..031`, frame-rational timebase).
- `RazorpayCheckoutModal` + `CreditWalletBadge` (blocked on `COM-01..17` / `CONF-006`).
- `DeleteConfirmDialog` (replacing native `confirm()` calls).

---

## 8. Light Theme Design System (Theme A Comparison & Specification)

### 8.1 Governance Conflict Summary (`CONF-001`) `[VERIFIED]`
- **Authority A (Owner-Approved Governance Docs):** `GEMINI.md`, `CLAUDE.md` §2/§6, `PRD.md`, `FEATURES.md`, `REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`), and `docs/BRAND_NAMING_DECISION.md` specify **Light-Only UI + Violet `#6244C5`** (`tailwind.config.js` + `styles.css`).
- **Authority B (`DESIGN.md` Rev 2.1 + Prompt Theme A):** Claude-inspired Warm Matte Light (`#FAF9F5`, `#F0EEE6`, `#FFFFFF`, terracotta `#D97757`), implemented in `src/claude-shell/theme.css` (`.claude-theme-light`).
- **Conflict Resolution Status:** `BLOCKED` on product-owner approval of `CONF-001` (must choose either Violet `#6244C5` Light/Dual OR Terracotta `#D97757` Dual with AA text contrast fix). Both token sets are documented side-by-side below so engineering can execute cleanly once decided.

### 8.2 Light Theme Color Token Comparison & Target Specification

| Semantic Role | Prompt Theme A (`PROPOSED`) | `DESIGN.md` Rev 2.1 / `theme.css` (`.claude-theme-light`) (`VERIFIED`) | Legacy Light Authority (`tailwind.config.js` + `CONF-001`) (`VERIFIED`) | Target CSS Variable (`--cc-*`) & AA Notes |
|---|---|---|---|---|
| **Main Background** | `#FAF9F5` | `--cc-page: #FAF9F5` | `bg: '#FAF9F6'` | `#FAF9F5` (or `#FAF9F6`) |
| **Sidebar / TopBar Surface** | `#F0EEE6` | `--cc-sidebar: #F0EEE6` | `sidebar: '#F5F4F0'` | `#F0EEE6` |
| **Card / Elevated Surface** | `#FFFFFF` | `--cc-card: #FFFFFF` | `surface: '#FFFFFF'` | `#FFFFFF` |
| **Input Surface** | `#FFFFFF` (`INFERRED`) | `--cc-input: #FFFFFF` / `--cc-composer-inner-bg: #F8F7F2` | `surface: '#FFFFFF'` | `#FFFFFF` (inner box `#F8F7F2`) |
| **Hover Surface** | `#F8F6F0` | `--cc-card-hover: #F8F6F0` | `hover: '#F0EFEB'` | `#F8F6F0` |
| **Primary Text** | `#1F1E1D` | `--cc-text: #1F1E1D` | `ink: '#262624'` | `#1F1E1D` (**15.80:1** on `#FAF9F5`, AAA) |
| **Secondary Text** | `#6B6962` | `--cc-muted: #6B6962` | `muted: '#66636D'` | `#6B6962` (**5.22:1** on `#FAF9F5`, **4.73:1** on `#F0EEE6` AA Pass) |
| **Muted / Disabled Text** | *Not specified* | `disabled`: `#A3A096` (`Ui` / opacity) | `muted/70` | **2.48:1** on `#FAF9F5` — valid only for explicitly disabled controls |
| **Subtle Border** | `#E8E6E1` | `--cc-border: rgba(0, 0, 0, 0.08)` (`~#E7E6E2`) | `line: '#E8E6E1'` | `#E8E6E1` or `rgba(0,0,0,0.08)` (**1.18:1** decorative divider only) |
| **Strong / Control Border** | *Not specified* | `--cc-border-strong: rgba(0, 0, 0, 0.14)` | `border-line` | **FAILS `3:1`** for border-only inputs — pair inputs with surface elevation or darken active borders (`>= #8E8C84` `3.05:1` if border is sole affordance) `[PROPOSED]` |
| **Primary Accent** | `#D97757` | `--cc-accent: #D97757` (`hover: #C56546`) | `accent: '#6244C5'` (`accentsoft: '#F0EDFF'`) | **CONFLICT `CONF-001`:** `#D97757` (`#FFFFFF` text = **3.12:1 FAIL**, `#1F1E1D` text = **5.33:1 PASS**, text on `#FAF9F5` = **2.96:1 FAIL**) vs `#6244C5` (`#FFFFFF` text = **6.66:1 PASS**, text on `#FAF9F6` = **6.33:1 PASS**) |
| **Accent Subtle** | *Not specified* | `--cc-accent-subtle: rgba(217,119,87,0.12)` | `accentsoft: '#F0EDFF'` | Subtle pill background (text must use `#1F1E1D`, NEVER `#D97757` small text) |
| **Code / Log Surface** | `#F4F1EA` | `--cc-code-bg: #F4F1EA` | *Not defined* (`bg-hover`) | `#F4F1EA` |
| **Success** | *Not specified* | `--cc-diff-add-text: #16a34a`, bg `rgba(34,197,94,0.12)` | `success: '#39845A'`, `successsoft: '#EAF3ED'` | Use `#1E7E4E` (**4.80:1** on `#FAF9F5` AA) instead of `#16a34a` (`3.15:1` on `#FAF9F5` FAIL!) `[VERIFIED]` |
| **Warning** | *Not specified* | `DESIGN.md` says none (yet `Ui`/Timeline use `#F59E0B`) | `warn: '#B07D2B'`, `warnsoft: '#FAF1E2'` | Use `#9A6700` (**4.62:1** AA) for text labels on `#FAF9F5` |
| **Error / Danger** | *Not specified* | `--cc-diff-del-text: #dc2626`, bg `rgba(239,68,68,0.12)` | `danger: '#C45454'`, `dangersoft: '#FBEDED'` | `#dc2626` (`4.61:1`) or `#C93B3B` (**4.78:1** on `#FAF9F5` AA Pass) |
| **Information** | *Not specified* | *Uses muted or `#3B82F6` in `LivePreviewPane`* | `info: '#4A6FA5'`, `infosoft: '#EDF1F8'` | `#3B5F95` / `#4A6FA5` (**4.97:1** on `#FAF9F5` AA Pass) |
| **Focus Ring** | *Subtle* | `outline: 2px solid var(--cc-accent)` (`offset 1px`), neutral composer ring `rgba(0,0,0,0.08)` | `:focus-visible { outline: 2px solid #6244c5; outline-offset: 2px; }` | Outer controls: `2px solid` high-contrast focus indicator (`>= 3:1` against `#FAF9F5` -> `#6244C5` passes `6.33:1`; `#D97757` fails `2.96:1` against `#FAF9F5`!) |
| **Modal Overlay** | *Not specified* | `bg-black/60` | `bg-ink/30` | `rgba(31, 30, 29, 0.45)` + solid `--cc-card` modal (`no backdrop-blur` per `DESIGN.md` §3.7) |

### 8.3 Light Theme Typography, Spacing & Elevation Tokens (Shared Across Both Themes) `[VERIFIED]`
- **Font Families:**
  - Sans: `'Geist', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (`src/claude-shell/theme.css:72` — update `tailwind.config.js` to match).
  - Mono: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (`src/claude-shell/theme.css:87`).
- **Type Scale (`DESIGN.md` §3.3 & `ui.tsx`):**
  - Micro (`9–10px` / `600` mono / `lh 1.2`), Helper (`11–11.5px` / `400–500` / `lh 1.3`), Controls (`12–12.5px` / `500` / `lh 1.4`), Card Heading (`13–13.5px` / `600` / `lh 1.4`), Body/Chat (`14px` / `400` / `lh 1.6`, `-0.01em` tracking), Section/Page Title (`16–22px` / `600` / `lh 1.3`), Display (`24–30px` / `700` / `lh 1.2`).
- **Spacing Scale (`4px` base grid):** `4px`, `8px`, `12px`, `16px`, `20px` (studio page mobile pad `p-5`), `24px`, `28px` (studio page desktop pad `sm:p-7`), `32px`. Composer: outer `p-2` (`8px`), inner `p-3` (`12px`), toolbar gap `8px`.
- **Radii:** `4px` (`xs`), `6px` (`sm`), `8px` (`md`/chips), `12px` (`lg`/inner box/popovers/menus), `16px` (`xl`/outer composer/style panel), `20–24px` (modals/mobile bottom sheets top corners), `9999px` (pills/avatars/send).
- **Z-Index Layers (`DESIGN.md` §3.6 & `tailwind.config.js`):** `--z-composer: 10`, `--z-panel: 20`, `--z-drawer: 40` (`PROPOSED` unified), `--z-popover: 50`, `--z-modal: 60`, `--z-toast: 70` (must eliminate legacy `z-[250]`, `z-[300]`, `z-[400]` and `z-50` collisions).
- **Motion & Icons:** Easing `cubic-bezier(0.22, 1, 0.36, 1)` (`150ms` popovers, `200ms` sidebar/drawers); animate `transform`/`opacity` only; `@media (prefers-reduced-motion: reduce)` disables non-essential motion cleanly; icons standardized at `12/14/16/18/20px` (`strokeWidth={1.75}`).

---

## 9. Dark Matte Black Design System (Theme B Comparison & Specification)

### 9.1 Governance & Token Conflicts `[VERIFIED]`
- **Approval Gate:** Dark mode is currently **DISALLOWED** by `CLAUDE.md` §2/§6 & `REQUIREMENTS_CONFLICT_REGISTER.md` `CONF-001` without explicit owner sign-off, yet `DESIGN.md` Rev 2.1 and live root route `/` run dark mode by default.
- **Token Conflict (Prompt Theme B vs Existing `DESIGN.md` / `theme.css` `.claude-theme-dark`):** Every surface and text hex differs slightly between Prompt Theme B and the existing dark tokens:

| Semantic Role | Prompt Theme B (`PROPOSED`) | Existing `DESIGN.md` Rev 2.1 / `theme.css` `.claude-theme-dark` (`VERIFIED`) | Verified WCAG AA Contrast & Engineering Decision Needed |
|---|---|---|---|
| **Main Background** | `#1C1C1B` | `--cc-page: #1F1E1D` | Both warm matte near-black; `#1C1C1B` increases headroom slightly |
| **Sidebar / TopBar Surface** | `#242422` | `--cc-sidebar: #262624` | Consistent `-2`/`+4` step separation |
| **Card / Elevated Surface** | `#2D2D2A` | `--cc-card: #30302E` | `#FFFFFF` / light text high legibility |
| **Input Surface** | `#242422` (sunken into card/page) | `--cc-input: #30302E`, `--cc-composer-inner-bg: #262624` | Note composer inner box matches Theme B's `#242422` sunken input pattern! |
| **Hover Surface** | `#383835` | `--cc-card-hover: #383835` | **Identical** (`#383835`) |
| **Primary Text** | `#F1F0EC` | `--cc-text: #ECECEC` | `#F1F0EC` on `#1C1C1B` = **14.96:1**, on `#2D2D2A` = **12.11:1** (`#ECECEC` on `#1F1E1D` = **14.09:1**) |
| **Secondary Text** | `#A6A39C` | `--cc-muted: #9A9893` | **CRITICAL FIX IN THEME B:** `#9A9893` on `#383835` hover drops to **`4.08:1` (`FAIL`)**, whereas Prompt Theme B's `#A6A39C` yields **`4.67:1` (`PASS`)** on `#383835`, **`5.49:1`** on `#2D2D2A`, and **`6.77:1`** on `#1C1C1B`! `[VERIFIED]` |
| **Subtle Border** | `#FFFFFF14` (`8%` white) | `--cc-border: rgba(255, 255, 255, 0.08)` | Equivalent (`~0.08` alpha); **1.25:1** on `#1C1C1B` |
| **Strong / Control Border** | *Not specified* | `--cc-border-strong: rgba(255, 255, 255, 0.14)` (`~#FFFFFF24`) | **1.54:1** on `#1C1C1B`; active focus/input controls must add neutral focus/fill contrast |
| **Primary Accent** | `#D97757` | `--cc-accent: #D97757` (`hover: #E48666`) | `#D97757` text/icon on `#1C1C1B` / `#1F1E1D` = **`5.33:1` (PASS AA)**, on `#30302E` card = **`4.24:1` (FAIL normal text!)**; `#FFFFFF` on `#D97757` solid CTA = **`3.12:1` (FAIL AA)** -> switch button text to `#1F1E1D` (`5.33:1` PASS) if keeping `#D97757`! `[VERIFIED]` |
| **Code / Log Surface** | `#181716` | `--cc-code-bg: #181716` | **Identical** (`#181716`) |
| **Success / Danger / Warn** | *Not specified* | Add: `#4ADE80` (**9.55:1**), Del: `#F87171` (**6.02:1**), Warn (mock): `#FBBF24` (**9.97:1**) | Pair with `rgba(..., 0.15)` dark translucent badge/row fills |
| **Modal Backdrop** | *Not specified* | `rgba(0, 0, 0, 0.60)` | Solid `--cc-card` surface inside backdrop; **never translucent/blurred popover panels** |

### 9.2 Theme Switching, Persistence, System Preference & Flash Prevention (`PROPOSED` Target)
1. **Default Theme:** Decide via `CONF-001` whether default is `light` (matching `CLAUDE.md`/`PRD.md`/`index.html`), `dark` (matching `DESIGN.md` Rev 2.1), or `'system'` (`ThemeMode` already includes `'system'` in `src/claude-shell/types.ts:1`, unused!).
2. **Persistence:** Store explicit preference in `localStorage` under `framora.theme` (`'light' | 'dark' | 'system'`) `[PROPOSED]`.
3. **Flash-Prevention Script (`index.html`):** Run synchronous inline `<script>` inside `<head>` before stylesheet/module load to read `framora.theme` + `window.matchMedia('(prefers-color-scheme: dark)').matches`, apply `.claude-theme-dark` / `.claude-theme-light` and `data-theme` on `document.documentElement`, remove static `class="light"` conflict, and update `<meta name="color-scheme" content="light dark">` + `<meta name="theme-color">` dynamically `[PROPOSED]`.
4. **Native Element & Portal Parity:** Remove `:root { color-scheme: light only; }` from `src/styles.css` (tie `color-scheme: dark` / `light` to `.claude-theme-dark` / `.claude-theme-light`), declare `--cc-*` variables on `:root` selectors on `<html>` so `ComposerPortal` / `Modal` / `Toast` portaled to `document.body` always inherit active theme tokens live, and bind all legacy Tailwind color classes (`bg-bg`, `bg-surface`, `text-ink`, `text-muted`, `border-line`, `bg-sidebar`, `bg-hover`) in `tailwind.config.js` to CSS variables (`var(--cc-...)`) so both themes share identical layouts and functionality across **all routes**, including `<video>`/`Audio` timelines, `<ScoreRing>` charts, code blocks, tooltips, and dialogs `[VERIFIED/PROPOSED]`.

---

## 10. Interaction & User Workflow Specification

| Workflow | Starting Screen | Steps & UI Response | Client Validation | Loading & API Backend Calls | Success Behavior | Failure & Edge States |
|---|---|---|---|---|---|---|
| **1. Sign Up** | `/signup` (`Auth.tsx`) | Fill display name, work email, 10+ char password, confirm -> Submit | Required inputs, password length (`>= 10` UI hint + match check) | Button spinner -> `POST /api/auth/signup` | Sets `HttpOnly` `vistoon_session` cookie (`email_verified=0`), updates `AuthProvider`, redirects to `/app` | Inline error `<Alert>`; **GAP:** user lands unverified (`email_verified=0`) and downstream mutations fail `403` via `requireVerifiedEmail` with no banner! |
| **2. Sign In & MFA** | `/signin` (`Auth.tsx`) | Submit email + password; if MFA enabled, step 2 reveals `mfaCode` (6 digits) or `recoveryCode` (`8..64` chars) -> Submit | HTML5 email/required; 6-digit TOTP or recovery code | Spinner -> `POST /api/auth/signin` | Sets session cookie, calls `refresh()`, redirects to saved `from` or `/app` | Generic 401 message (`mfaRequired: true` preserves challenge state); Admin without MFA gets `mfaEnrollmentRequired: true` 401 (no UI recovery path yet) |
| **3. Email Verify & Pw Reset** | Missing (`REQUIRED`) | Request link (`verify-email/request` or `password-reset/request`) -> open link with `?token=` -> confirm | Token `16..256` chars, password policy match | `POST /api/auth/verify-email/{request,confirm}` & `/password-reset/{request,confirm}` (`auth.ts:520-631`) | Marks `email_verified=true` or rotates `password_hash`, revokes sessions, redirects to `/signin` | Server returns `503` if `EMAIL_PROVIDER` env not configured — UI must display honest unavailable status |
| **4. Chat-First Directing** | `/` (`ClaudeCodeShell`) | Enter prompt / `/slash` / `@asset`, pick style, mode (`Ask`/`Auto`/`Plan`), ratio, optional Editing mode + video -> Send | Empty trim guard; `EditMode` backend `messages.ts:82-100` enforces attached video! (`Composer` doesn't block missing video client-side) | Word-stream timer (mock) OR `POST /api/conversations/:id/messages` (real backend triggers `AssistantResponder` & `plans.ts`) | Renders assistant response, `ThinkingBlock`, `ToolCallBlock`, updates `RightPanel` | `401` on `/`, falls back silently to mock! Missing email verification `403`, failed AI planner `"No AI provider keys configured"` fail-closed error (`task-54.log`) |
| **5. Asset Upload** | `Composer` (`+`) or `ProjectWorkspace` (`FileDrop`) | Pick Script (`.txt/.md`), Voiceover, B-roll, Image, Ref Video -> Chunked upload or multipart | File MIME/size checks server-side in `storage.ts` / `media.ts`; upload kill switch `requireUploadsEnabled` | `Composer`: `storageApi.uploadChunked` (`upload-intent` -> chunk `PUT` -> `confirm-upload`) with per-chip % progress + XHR abort; `ProjectWorkspace`: `POST /api/projects/:id/assets` | Chip transitions `uploading` -> `processing` -> `ready` with duration/size metadata | `503` if `uploadsEnabled === 'false'`, `400` signature mismatch / quota exceeded, retry or remove chip |
| **6. Script Generation & Validation** | `/app/studios/script` (`ScriptStudio`) | Pick project -> fill topic, language (`en/hi/hinglish`), format (`short/long`), word/char target -> Generate -> Edit -> Score -> Revise | Positive integer target bounds, non-empty topic | Loading button -> `POST /api/projects/:id/scripts/generate`, autosave `PATCH /api/scripts/:id`, `validate-length`, `score`, `revise` | Deterministic actual count shown (`CountPolicyNote`, `<= 3` correction rounds), 9-dimension `ScoreRing`, version preserved | `Count pass = false` still shows exact `actual_count`; `useAutosave` shows `Error` badge on stale conflict/network failure |
| **7. Reference & DNA Analysis** | `/app/studios/references`, `/dna` | Upload ref/transcript -> Run Analyze -> Review metrics/findings + excerpts -> Accept/Reject/Edit -> Save Profile / Export `.md` | Rights confirmation toggle (`references`), non-empty transcript | Spinner -> `POST /api/references/:assetId/analyze` or `POST /api/dna/collections/:id/analyze` | Displays evidence-backed measurements (`needs_review`/`unavailable`), epistemic labels, offsets | Corrupt media / decoder timeout / `404` errors displayed in `<Alert>`; deleting transcript flags stale analysis |
| **8. Plan Approval & Cloud Render** | `/app/studios/video`, `/studios/queue` | Prepare preflight (`/prepare`) -> Inspect `checks[]` -> Explicit Plan Hash Approval (`/approve`) -> Enqueue `/render` -> Poll queue (`/render-jobs/:id`) -> Approve/Revise storyboard (`<= 2` rounds) -> Play/Download MP4 (`/output`) | Backend enforces `planRevisionId` + SHA-256 `contentHash` (`render.ts:114-228`); **`autoApprove` rejected with 409**; `assertRendersEnabled()` checks `CLOUD_RENDER_WORKER_CONFIGURED` & `rendersEnabled` kill switch | `usePoll` (1600ms) across `queued`/`storyboarding`/`awaiting_review`/`rendering`/`completed`/`failed`/`cancelled` | Validated MP4 passes QA (`QACheckList`), durable download via authenticated stream | `503` when cloud render worker unconfigured or paused; failed QA never marks `completed`; **GAP:** `ClaudeCodeShell` `PermissionCard` does NOT call `/approve`! |
| **9. Account, Billing & Admin Ops** | `/app/studios/settings`, `/admin`, `AdminAnimationLibrary` | Profile/MFA/Sessions CRUD; Admin ZIP import -> inspect (`zip.ts` non-executing) -> generate style drafts -> upload 9:16 sample -> isolated style test -> publish/unpublish; Kill switches | Admin role required (`requireAdmin`); MFA active required; ZIP limit checks | `Admin`: `admin/packages/*`, `admin/styles/*`, `admin/overview|users|audit-logs|settings`; `Billing`: `/api/billing/orders` + `/checkout/verify` (NO UI!) | Updates audited (`audit_logs`); published styles visible in `/api/public/styles` & `/api/animation-styles` | Duplicate SHA-256 -> `409`; unsafe ZIP path/bomb -> `400`; billing UI **BLOCKED** pending `COM-01..17` (`CONF-006`) |

---

## 11. Responsive Design Rules

### 11.1 Verified Viewport Matrix `[VERIFIED]`

| Breakpoint | Target Behavior (`DESIGN.md` §2 + `AppShell` Spec) | Current Observed Reality (`VERIFIED` in Screenshots & Chromium) | Required Fixes `[PROPOSED]` |
|---|---|---|---|
| **Desktop (`>= 1280px`, tested `1440px`)** | 3-region workspace (`280px` Sidebar + `768px` centered Chat/Composer + optional `480px` RightPanel); Studios `max-w-6xl` + `248px` rail | Clean no-overlap layout on `/`, `/classic`, `/signin`, `/signup`. Style catalog category strip still clips `"Re..."` (`Retro and Glitch`) on right edge. | Add horizontal scroll fade/chevrons or wrap chips on wide Style modal; ensure `SettingsModal` centers cleanly (`z-[60]`). |
| **Laptop (`1024px–1279px`, tested `1024px`)** | Sidebar & RightPanel coexist only if total fits; RightPanel auto-closes or overlays if `center < 400px` | With Sidebar (`280px`) + RightPanel (`480px`), center shrinks to **`264px`** (`< 320px` usable!) | Below `1280px`, keep only one side panel docked at a time or convert RightPanel to overlay drawer at `< 1200px`. |
| **Tablet (`768px–1023px`, tested `768px`)** | `DESIGN.md` §2: Sidebar & RightPanel **must overlay as drawers**; conversation keeps `768px` max | **FAILS:** Sidebar stays pinned at `280px`! `TopBar` (`488px`) overlaps badge behind `Export` (`~9.1px`). `Composer` `Editing mode` overlaps Style pill (`~10.9px`). RightPanel `480px` would leave `8px` center! | Auto-collapse Sidebar into overlay drawer at `< 1024px`; render RightPanel as full-screen/wide overlay drawer `< 1024px`; use CSS container queries (`@container`) so `Composer` toolbar collapses pills **before** overlapping (`Mode` -> `Edit` -> `Ratio` -> `Style`). |
| **Mobile (`< 768px`, tested `390px`)** | Sidebar off-canvas drawer (`w-[280px]` + backdrop) closed on initial load; RightPanel full-screen drawer; Bottom sheets `< 640px`; min `44x44px` touch targets; no squeezed input | **FAILS:** On initial load at `390px`, Sidebar stays open at `280px`, squeezing center workspace & Composer `<textarea>` to **`110px`/`34px`** (wraps 1–2 chars/line), overlapping `Jump to latest` over text! `SettingsModal` (`w-52` + `h-[560px]`) squashes tab content `< 150px` wide! Legacy `<table>` components in `Admin`/`Queue`/`Projects` check horizontal overflow wrappers. | Default `isSidebarOpen = window.innerWidth >= 1024`; convert `Sidebar` `< 1024px` into fixed `inset-y-0 left-0 z-[40]` slide-over drawer with backdrop + Escape/auto-close on selection; make `SettingsModal` responsive vertical/stacked tabs on `< 640px`; verify `overflow-x-auto` around all data tables; bump critical icon touch targets to `44x44px` mobile. |

---

## 12. Accessibility Requirements (WCAG 2.2 AA)

### 12.1 Verified Contrast & Semantic Compliance

| Category | WCAG 2.2 AA Requirement | Current State (`VERIFIED`) | Actionable Gap |
|---|---|---|---|
| **Text Contrast (`4.5:1` normal, `3:1` large)** | Normal copy & labels `>= 4.5:1` against background, card, & hover surfaces | `#1F1E1D`/`#FAF9F5` (`15.80:1`), `#6B6962`/`#FAF9F5` (`5.22:1`), `#F1F0EC`/`#1C1C1B` (`14.96:1`), `#A6A39C`/`#383835` (`4.67:1`), `#FFFFFF`/`#6244C5` (`6.66:1`), `#6244C5`/`#FAF9F6` (`6.33:1`) **PASS**. **`#FFFFFF` on `#D97757` = `3.12:1` (`FAIL`)**, **`#FFFFFF` on `#C56546` = `3.94:1` (`FAIL`)**, **`#D97757` on `#FAF9F5` = `2.96:1` (`FAIL`)**, **`#D97757` on `#30302E` = `4.24:1` (`FAIL`)**, **`#9A9893` on `#383835` = `4.08:1` (`FAIL`)**, **`#16a34a` on `#FAF9F5` = `3.15:1` (`FAIL`)**. | **HIGH GAP:** Either keep `#6244C5` (passes AA both foreground & fill) OR use `#1F1E1D` ink on `#D97757` buttons (`5.33:1`) + darkened terracotta text `#B34B2A` (`>= 4.8:1` on light) / lighter peach `#F09474` (`>= 6.1:1` on dark); adopt Theme B `#A6A39C` over `#9A9893`; darken light `--cc-diff-add-text` to `#1E7E4E` (`4.80:1`). |
| **Non-Text Contrast (`3:1`)** | Active borders, icons, focus rings `>= 3:1` | Light focus `#6244C5` (`6.33:1` PASS), `#D97757` on `#1F1E1D` (`5.33:1` PASS), **`#D97757` focus/active icon on `#FAF9F5` = `2.96:1` (`FAIL`)**; `#E8E6E1` & `#FFFFFF14` hairlines `< 1.3:1`. | **HIGH GAP:** Do not use `#D97757` focus outlines on light backgrounds (`2.96:1 < 3:1`); ensure active inputs/checkboxes use visible contrast fills or `>= 3:1` active borders. |
| **Dialogs & Focus Management** | `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus moves into dialog on open, trapped via `Tab`/`Shift+Tab`, restored on `Esc`/close | **`SettingsModal.tsx` & `CommandPalette.tsx` have ZERO `role="dialog"`**, zero `aria-modal`, zero `Tab` focus traps, and fail to return focus to trigger! **`CommandPalette.tsx` uses `<div onClick>` instead of `<button>`/`role="option"`**. (`ui.tsx` `Modal` needs focus-trap check too). | **HIGH GAP:** Implement reusable focus-trapped accessible Dialog/Combobox wrappers (`role="dialog"`, `aria-modal="true"`, return focus ref, keyboard `aria-activedescendant` or `role="option"`). |
| **Live Announcements** | Status updates (stream start/stop, upload %, render state, error alerts, toasts) use `aria-live="polite"` / `role="alert"` | `Toast.tsx` & `Auth`/`Studio` alerts lack uniform `aria-live` (`Alert` lacks `role="alert"`, `Toast` lacks `role="status"`/`aria-live`). | **MEDIUM GAP:** Add `role="status" aria-live="polite"` to `Toast` container & upload/render status bars; `role="alert"` to blocking form/API errors. |
| **Keyboard & Shortcuts** | Full keyboard access without traps; shortcuts avoid browser conflicts | `Cmd/Ctrl+K` failed to open recognizable dialog in Chromium check (`SettingsModal` & `CommandPalette` missing dialog roles); `Sidebar.tsx` row action `...` buttons hidden at `opacity-0` unless hovered (invisible/hard to discover on keyboard focus unless `focus-within:opacity-100` added!). | **MEDIUM GAP:** Add `group-focus-within:opacity-100 focus-visible:opacity-100` to row action buttons; convert custom `<div>` menus to semantic menu/button controls. |
| **Reduced Motion & Touch Targets** | Respect `prefers-reduced-motion`; WCAG 2.2 AA minimum `24x24px` CSS target (mobile `44x44px` recommended) | Both `styles.css` & `theme.css` have `@media (prefers-reduced-motion: reduce)` rules; `AnimationStylePicker.tsx` listens via `matchMedia`. Close buttons / filter chips (`h-6` / `p-1`) drop below `24x24px` (`TopBar` `14px` icon with `p-1` = `22px`!). | **MEDIUM GAP:** Enforce minimum `24x24px` hit box everywhere (`>= 28px` desktop, `>= 44x44px` mobile `< 768px`) and verify spacing between adjacent footer/toolbar buttons. |

---

## 13. UI Quality Audit (Classified Findings)

### Critical
1. **[C-01] Unauthenticated Root Route `/` + Silent Mock Data Deception (`src/App.tsx:51-55`, `ClaudeCodeShell.tsx:162-206`)**: Root `/` renders `ClaudeCodeShell` without `<RequireAuth>`. Unauthenticated visitors (`HTTP 401`) silently see fake `Alex Rivera`, fake `420/1000` credits, fake render diffs, fake `"GPU NVENC accelerated"` logs, and inert mock streams — directly violating `CLAUDE.md` §2/§6.3 (`UI truthfulness`).
2. **[C-02] Broken Navigation Across Legacy Studio Routes (`src/components/AppShell.tsx:12-26`, `src/App.tsx:60-80`, `Dashboard.tsx`, `Projects.tsx`, `ScriptStudio.tsx`, `VideoStudio.tsx`, `Library.tsx`, `RenderQueue.tsx`)**: All navigation links target `/app/projects`, `/app/script`, `/app/video`, `/app/settings`, `/app/admin`, etc., whereas routes are nested under `/app/studios/*`. Every internal studio navigation link hits the `*` 404 screen `[VERIFIED]`.
3. **[C-03] Mobile (`390px`) & Tablet (`768px`) Layout Collapse (`Sidebar.tsx`, `TopBar.tsx`, `Composer.tsx`, `RightPanel.tsx`)**: Verified in static PNGs (`composer-390px-dark.png`, `768-dark-01-idle.png`) and live Chromium: open `280px` sidebar crushes chat input to `34px` wide at `390px`; `TopBar` badge overlaps `Export` by `9.1px` and `Composer` `Editing mode` overlaps Style pill by `10.9px` at `768px`; fixed `480px` `RightPanel` & `w-52` `SettingsModal` break small screens `[VERIFIED]`.
4. **[C-04] Approval Bypass UI vs Backend Invariant (`PermissionCard.tsx`, `Composer.tsx`, `render.ts:114-241`, `CLAUDE.md` §10.2)**: `PermissionCard` displays `"Always approve"` and Direction mode displays `"Auto-generate"`, `PermissionCard` never calls `/api/projects/:id/video/approve` (`planRevisionId` + SHA-256 `contentHash`), and `render.ts:170` explicitly rejects `autoApprove` (`409`).
5. **[C-05] Unresolved Theme System & Brand Conflict (`CONF-001`, `DESIGN.md` vs `CLAUDE.md`, `index.html`, `styles.css`, `theme.css`)**: Two active theme systems (`#FAF9F6` light-only `#6244C5` violet vs `#1F1E1D` dark-default `#D97757` terracotta), `<html class="light">` paired with `theme-color="#1F1E1D"` + `:root { color-scheme: light only }` causing `class="light claude-theme-dark"` flash/mismatch `[VERIFIED]`.

### High
6. **[H-01] WCAG 2.2 AA Accent & Hover Contrast Failures (`theme.css`, `ui.tsx`, screenshots)**: `#FFFFFF` on `#D97757` = `3.12:1` (fail), `#D97757` text/focus on `#FAF9F5` = `2.96:1` (fail), `#9A9893` on `#383835` hover = `4.08:1` (fail), `#16a34a` on `#FAF9F5` = `3.15:1` (fail) `[VERIFIED]`.
7. **[H-02] Inert Controls & `window.alert` / `window.confirm` Placeholders (`TopBar.tsx`, `SettingsModal.tsx`, `Sidebar.tsx`, `Projects.tsx`, `ProjectWorkspace.tsx`)**: Social `Publish` & storyboard export call `alert(...)`; Settings form inputs never save to API; `Log out` skips `/api/auth/signout`; Studio delete actions use blocking `confirm()` instead of `<ConfirmDialog>` `[VERIFIED]`.
8. **[H-03] Missing Auth Security UI for Implemented Backend Endpoints (`Auth.tsx` vs `server/routes/auth.ts:520-760`)**: Backend implements Email Verification (`verify-email/*`), Password Reset (`password-reset/*`), and Break-Glass Admin Recovery (`admin-recovery/*`), with zero UI routes, links, or unverified-account warnings `[VERIFIED]`.
9. **[H-04] Broken `Integrations` Tab Navigation (`Sidebar.tsx:459` vs `SettingsModal.tsx:36,48,231`)**: Sidebar passes `'connectors'`, `SettingsModal` expects `'integrations'` and lacks `useEffect` on `initialTab`, rendering blank content or stale tab state `[VERIFIED]`.
10. **[H-05] Undefined `--cc-bg` Token in `AdminAnimationLibrary.tsx:413,445` & Unscoped Popovers**: Modals in `AdminAnimationLibrary` use non-existent `var(--cc-bg)` rendering transparent panels; `Sidebar` filter/row menus, `TopBar` dropdowns, `SlashMenu`, `SettingsModal`, `CommandPalette` bypass `ComposerPortal` / proper z-layering (`--z-modal: 60`, `--z-toast: 70`) `[VERIFIED]`.
11. **[H-06] Missing Accessible Dialog Semantics & Traps (`SettingsModal.tsx`, `CommandPalette.tsx`, `Toast.tsx`)**: Missing `role="dialog"`, `aria-modal="true"`, focus traps, focus restoration, and live-region alerts `[VERIFIED]`.

### Medium
12. **[M-01] Duplicated Admin Consoles & Style Pickers**: `Admin.tsx` vs `AdminAnimationLibrary.tsx` (split capabilities: neither covers everything cleanly); `AnimationStylePicker.tsx` vs inline `Composer.tsx` panel `[VERIFIED]`.
13. **[M-02] Unsupported `4:5` Ratio & Stale `ModelOption` / `VideoDuration` Dead Code (`types.ts`, `mockData.ts`, `Composer.tsx`)**: Backend preflight (`render.ts:53`) supports only `9:16|16:9|1:1`, yet `Composer` ratio menu & `conversations.ts` accept `4:5` without render support; `AVAILABLE_MODELS` & `duration` still passed into `Composer` despite `DESIGN.md` ban `[VERIFIED]`.
14. **[M-03] Developer Terminology & Design-Check Blind Spots**: `RightPanel`, `DiffViewer`, `TerminalPane`, `TopBar`, `CLAUDE` types retain `diff`, `terminal`, `files`, `onCreatePR`, `branch`, `repo`, `"GPU NVENC accelerated"`; `scripts/check-design.js` emits 20 warnings (`LivePreviewPane` 12, `PreviewPane` 2, `TerminalPane` 6) and ignores all 28 files outside `src/claude-shell/` `[VERIFIED]`.
15. **[M-04] Unwired `plans.ts`, `search.ts`, & Missing Notification Center (`FRM-038`)**: Sidebar search ignores `GET /api/search` (searches loaded sessions only); `plans.ts` (`scene_plans` version history) has zero frontend consumption; `FRM-038` notifications UI is absent `[VERIFIED]`.
16. **[M-05] `ui.tsx` Terracotta Leakage in Legacy Violet Kit (`ui.tsx:27,246`, `shared.tsx:33`)**: `Button` `accent-ghost` (`hover:bg-[#f8e5db]`), `Avatar` default `#D97757`, `ScoreRing` `#D97757` conflict with legacy `#6244C5` theme `[VERIFIED]`.

### Low
17. **[L-01] Orphaned `src/pages/ChatWorkspace.tsx` & Stub `Templates.tsx`**: Unmounted 262-line file and placeholder 22-line page `[VERIFIED]`.
18. **[L-02] Historical Broken/Mismatched Visual Captures in Repo**: `toolbar-verification/1440-light-05-style-panel.png` & `390-light-05-style-panel.png` retain pre-portal transparent bug screenshots, and `popover-opacity.test.ts` sets light class only on `documentElement` rather than toggling the shell UI cleanly `[VERIFIED]`.
19. **[L-03] `Style` Category Pill Strip Horizontal Clipping (`Composer.tsx`)**: At 1440px, `"Retro and Glitch"` clips mid-word (`"Re..."`) with no scroll affordance/fade `[VERIFIED]`.

---

## 14. Existing File-to-Component Mapping (`58` `src/` Files + Config Assets) `[VERIFIED]`

| UI Element / Area | Existing File | Current Status | Required Change | Dependencies |
|---|---|---|---|---|
| HTML Entry & Pre-paint Theme | `index.html` | Light class + `#1F1E1D` theme-color conflict | Add inline zero-flash theme init script (if dual-theme approved); align `<meta name="color-scheme">` & `theme-color` | `CONF-001`, Phase 1 |
| App Manifest & Brand SVGs | `public/manifest.webmanifest`, `public/framora-*.svg` | Cream `#FAF9F6` manifest + dual dark/light wordmark SVGs | Sync SVG accent if brand resolves to `#6244C5` or retain if `#D97757` approved | `CONF-001` |
| Tailwind Config | `tailwind.config.js` | Dual palette (`cc.*` + hardcoded light tokens) | Point all palette tokens cleanly to theme CSS vars; add `Geist` & `JetBrains Mono` to `fontFamily` | Phase 1 |
| Legacy Global CSS | `src/styles.css` | Forces `color-scheme: light only` + `#6244C5` focus outline | Replace hardcoded light scrollbars/colors with CSS vars; align focus ring & `color-scheme` | `tailwind.config.js` |
| Shell CSS Tokens | `src/claude-shell/theme.css` | Dark `#1F1E1D` / Light `#FAF9F5` `--cc-*` tokens | Reconcile Prompt Theme A/B values vs `DESIGN.md`; fix `#9A9893`->`#A6A39C` & contrast pairs; fix `Composer` `@container` queries | `CONF-001`, WCAG audit |
| SPA Bootstrap & Providers | `src/main.tsx` | Mounts `BrowserRouter`, `AuthProvider`, `ToastProvider` | Keep structure; merge dual Toast providers into unified z-70 accessible toast system | `ui.tsx`, `Toast.tsx` |
| Router & Auth Gate | `src/App.tsx` | Unprotected `/` modern shell; broken `/app/studios/*` link targets; unused `ChatWorkspace` | Protect workspace routes (`RequireAuth`), unify `/app/*` routes, add `/verify-email`, `/forgot-password`, `/reset-password` | `AuthProvider`, `AppShell` |
| Shared API / Auth / Hooks / Format | `src/lib/{api.ts,auth.tsx,hooks.ts,format.ts}` | Typed API wrapper missing plans/billing/verify/reset calls; polling/autosave/debouncing hooks exist | Add `plansApi`, `authApi` (verify/reset), `searchApi`, `billingApi` (behind feature flag); sanitize errors | Backend `server/routes/*` |
| Legacy Shared Primitives | `src/components/{ui.tsx,shared.tsx,Icons.tsx,logo.tsx}` | Complete kit (`467`+`301` lines) hardcoded to light tokens + custom SVGs | Theme-tokenize; unify icons (`lucide-react`); add modal focus-trap & `aria-live`; fix terracotta leaks (`ui.tsx:27`) | Phase 1, Phase 3 |
| Legacy App Shell | `src/components/AppShell.tsx` | Responsive collapsible `248px`/`68px` rail + drawer; **all nav hrefs broken (`/app/*`)** | Fix all paths to canonical unified routes OR merge Studios navigation inside unified shell | `App.tsx`, Phase 2 |
| Legacy Style Picker | `src/components/AnimationStylePicker.tsx` | Duplicate style modal picker | Retire/merge with `Composer` shared `<StyleCatalogPicker>` | `Composer.tsx` |
| Chat-First Workspace Shell | `src/claude-shell/ClaudeCodeShell.tsx` | Unauthenticated `/` entry with mock fallback, transient theme state | Remove mock fallback when `!isMockMode`; enforce auth/CTA; wire `plans.ts`, real approval, real signout, persisted theme | `auth.tsx`, `api.ts` |
| Shell Sidebar & TopBar | `src/claude-shell/components/{Sidebar,TopBar}.tsx` | Desktop fixed `280px` sidebar; broken `'connectors'` tab; `alert()` publish; `768px` TopBar overlap | Off-canvas drawer `< 1024px`, `GET /api/search`, fix `'integrations'` key, remove `alert()`, portal dropdowns, fix `768px` truncation | `ComposerPortal`, `SettingsModal` |
| Composer & Portal overlays | `src/claude-shell/components/{Composer,ComposerPortal,SlashMenu,EmptyState}.tsx` | Floating popovers & chunked uploads; `4:5` ratio mismatch; `768px` chip overlap; static `MENTION_FILES` | Add CSS `@container` collapse rules, verify `4:5` policy, load real project assets in `@` menu, live-region upload status | `storageApi`, Phase 3 |
| Message & Action Cards | `src/claude-shell/components/{MessageList,UserMessage,AssistantMessage,ThinkingBlock,ToolCallBlock,TodoCard,PermissionCard,DiffBlock}.tsx` | Mock command approval (`PermissionCard`), local-only `TodoCard`, regex diff links (`2.96:1` light link contrast) | Bind `PermissionCard` to `planRevisionId`+`contentHash` `/approve`; replace CLI mock with real render preflight/step info; remove `Always approve` | `plans.ts`, `render.ts` |
| Right Panel & Panes | `src/claude-shell/components/{RightPanel,DiffViewer,FileTree,PreviewPane,TerminalPane,LivePreviewPane}.tsx` | Mock panes; fixed `480px` breaks `< 1024px`; 20 `design:check` hex warnings; dev naming (`diff/terminal/onCreatePR`) | Responsive full-screen drawer `< 1024px`; wire real `scene_plans`, project assets, render job logs, MP4 preview; fix hex warnings & dev labels | Phase 6, Phase 8 |
| Shell Overlays & Utilities | `src/claude-shell/components/{SettingsModal,CommandPalette,Toast,Logo}.tsx` | Missing `role="dialog"` / focus traps; inert settings; wrong z-index (`50`); `Ctrl+K`/mobile issues | Upgrade to `z-[60]`/`z-[70]` accessible dialogs; wire real profile/API settings or delegate to Settings view; fix mobile stacked layout | Phase 2, Phase 3 |
| Shell Types, Styles, Mock Data | `src/claude-shell/{types.ts,animationStyles.ts,mockData.ts}` | Holds `AVAILABLE_MODELS`, `VideoDuration`, dev types (`branch/repo/diff`), `Alex Rivera` mock | Strip forbidden `ModelOption`/`VideoDuration` & dev aliases; gate mock fixtures strictly to `VITE_USE_MOCK_DATA` dev tests | Phase 5 |
| Shell Admin Styles | `src/claude-shell/components/AdminAnimationLibrary.tsx` | Real admin skills/styles console; broken `var(--cc-bg)` CSS var | Replace `var(--cc-bg)` -> `var(--cc-card)`; unify with `Admin.tsx` into single Admin Console | `Admin.tsx`, `adminApi` |
| Legacy Marketing & Auth | `src/pages/{Landing,Auth}.tsx` | Clean light UI; missing Email Verify & Password Reset screens | Dual-theme tokenization; add Verify Email, Forgot Password, Reset Password views | `server/routes/auth.ts`, Phase 4 |
| Legacy Core Studio Pages | `src/pages/{Dashboard,Projects,ProjectWorkspace,ScriptStudio,DnaAnalyzer,ReferenceStudio,VideoStudio,Library,RenderQueue}.tsx` | Functional real-API React pages; broken `/app/*` links; `window.confirm()`; light-only classes; stale video approval flow | Fix all route hrefs, replace Tailwind hardcoded light classes with `--cc-*` tokens, replace `confirm()` with `ConfirmDialog`, align `/approve` plan-hash UI | `AppShell.tsx`, Phase 1, Phase 6 |
| Legacy Settings, Admin, Templates, Orphan | `src/pages/{Settings,Admin,Templates,ChatWorkspace}.tsx` | Real security/MFA & admin ops; `Templates` stub; `ChatWorkspace` unused | Merge/align `Admin` + `AdminAnimationLibrary`, tokenize `Settings`/`Admin`, integrate Razorpay UI ONLY when `COM-01..17` clear, remove `ChatWorkspace` dead code | Phase 7 |

---

## 15. Implementation Roadmap (Dependency-Aware Phases)

1. **Phase 1 — Governance Decision & Unified Design Token Architecture** (`BLOCKER: Owner sign-off on CONF-001` & AA Accent Ink):
   - *Scope:* Resolve `CONF-001` (light-only `#6244C5` vs dual Theme A/B `#D97757` + `#A6A39C`), define single token map (`theme.css` + `tailwind.config.js`), add flash-prevention `<script>` in `index.html`, remove `color-scheme: light only` from `src/styles.css`, expand `scripts/check-design.js` beyond `src/claude-shell/` to scan all `src/`.
   - *Risk / Gate:* Fixing `#FFFFFF` on `#D97757` contrast (`3.12:1`) MUST precede styling primary buttons; run contrast assertions & `design:check`.
2. **Phase 2 — Unified Routing, Auth Guarding & Navigation Consolidation** (`Deps: Phase 1`):
   - *Scope:* Audit `/`, `/app`, `/app/studios/*` route tree in `src/App.tsx`; enforce `<RequireAuth>` (no silent unauthenticated mock `Alex Rivera` leak); fix all broken `/app/*` links across `AppShell.tsx` & 8 pages; resolve/merge unified shell navigation; remove `ChatWorkspace.tsx` dead import.
   - *Test Gate:* Zero 404 internal links across route crawler E2E check; unauthenticated `/` shows clear sign-in / landing entry without fake metrics.
3. **Phase 3 — Accessible Shared Component, Dialog & Portal System** (`Deps: Phase 1`):
   - *Scope:* Unify `SettingsModal`, `CommandPalette`, `ui.tsx` `Modal`, & `Toast` onto standardized z-index scale (`10/20/40/50/60/70`), semantic `role="dialog"` + `aria-modal` + focus trap + `Esc` return, accessible `aria-live`, single `<StyleCatalogPicker>`, replace `confirm()` with `ConfirmDialog`, fix `AdminAnimationLibrary` `var(--cc-bg)` & 20 hex warnings in preview panes.
4. **Phase 4 — Authentication Recovery, Email Verification & Onboarding** (`Deps: Phases 2–3`):
   - *Scope:* Add `/verify-email` (`verify-email/request|confirm`), `/forgot-password` & `/reset-password` (`password-reset/*`), unverified-account prompt banner explaining `503` when `EMAIL_PROVIDER` absent, and concise creator onboarding checklist.
5. **Phase 5 — Chat Workspace Real Backend Wiring** (`Deps: Phases 2–4`):
   - *Scope:* Wire `ClaudeCodeShell` strictly to `workspaceApi` (`conversations`, `messages`, `plans.ts`, `search.ts`), strip dead `AVAILABLE_MODELS` / `VideoDuration` / developer strings, replace `alert()` publish/export with real downloadable outputs/disabled explanations, wire `SlashMenu` `@` mentions to project assets, connect `Sidebar` Settings key (`'integrations'` sync).
6. **Phase 6 — Production Workflows, Explicit Approval Gate & Render QA** (`Deps: Phases 3, 5`):
   - *Scope:* Replace mock `PermissionCard` `"Always approve"` with strict hash-bound approval (`/api/projects/:id/video/approve`), wire `RightPanel` tabs (`Assets`, `Changes`, `Video`, `Render log`, `Live preview`) to real project assets, `scene_plans` versions, job logs, and `MP4` stream player; fix `4:5` aspect-ratio UI vs preflight mismatch. (Note: full multitrack timeline `FRM-026..031` & ASR `FRM-019` scoped separately once engine contracts exist).
7. **Phase 7 — Settings, Billing Sandbox Integration (`CONF-006`) & Unified Admin** (`Deps: Phases 2–3`):
   - *Scope:* Combine `Admin.tsx` (Users, Audit Logs, Kill switches, Packages) & `AdminAnimationLibrary.tsx` (Style samples, isolated tests, adapters) under `<RequireAuth admin>`. Wire `Notifications` center (`FRM-038`) once notification table/route exists. Keep Razorpay billing UI behind commercial config flag until `COM-01..17` approved.
8. **Phase 8 — Responsive Layout Overhaul (`1440px`, `1024px`, `768px`, `390px`)** (`Deps: Phases 2–3`):
   - *Scope:* Convert `Sidebar` to off-canvas mobile/tablet drawer `< 1024px`, `RightPanel` to full-screen overlay `< 1024px`, `Composer` toolbar to true `@container` collapse order without `10.9px` overlap, `TopBar` badge suppression/truncation at `<= 768px`, responsive stacked `SettingsModal`, horizontal scroll tables, and `44x44px` mobile touch targets.
9. **Phase 9 — Accessibility, Cross-Theme & Visual Regression QA** (`Deps: Phases 1–8`):
   - *Scope:* Full Playwright + axe-core + keyboard-only + screen-reader verification across BOTH themes and 4 viewports (`1440`, `1024`, `768`, `390`), refresh screenshots in `docs/screenshots/`, verify `npm run design:check` = `0 violations, 0 warnings`, and `typecheck` + `build` green.

---

## 16. Testing & Acceptance Criteria

### 16.1 Baseline Verification Status in Current Workspace `[VERIFIED]`
- `npm run typecheck`: **PASS** (client + server `tsc --noEmit` cleanly exited `0`).
- `npm run design:check`: **0 violations, 20 warnings** in 3 files (`LivePreviewPane.tsx` 12, `PreviewPane.tsx` 2, `TerminalPane.tsx` 6) across 30 `src/claude-shell/` files; skips 28 non-shell `src/` files.
- `npm run test`: Requires `NODE_ENV=test python3 tests/isolated_regression.py` fixture; `tests/step5-composer-ui-components.test.ts` (static logic assertions only), `tests/popover-opacity.test.ts` & `scripts/verify-composer-popovers.mjs` (browser script checks).

### 16.2 Required Implementation Acceptance Gates (`PROPOSED` / `TEST_PLAN.md` §22 & §29–30)
1. **Build & Design Compliance Gate:** `npm run typecheck`, `npm run build`, `npm run design:check` expanded to all 58+ `src/` files with **0 violations & 0 warnings**.
2. **Route & Link Integrity Gate:** Authenticated & unauthenticated Playwright crawl verifying every `<Link>`/`<a>` in `AppShell`, `Landing`, `Auth`, `Sidebar`, and all 10 Studio pages renders valid non-404 UI (and `/app/studios/*` redirects unauthenticated users to `/signin`).
3. **Zero Mock / Truthfulness Gate:** With `VITE_USE_MOCK_DATA` unset, `127.0.0.1:3000/` never renders `Alex Rivera` or fake render progress/CLI flags (`--preset=ultra-hdr`, `"GPU NVENC accelerated"`), and `window.alert`/`window.confirm` count in `src/` equals `0`.
4. **Theme & Contrast Gate:** Zero unstyled flash across page reloads in Light & Dark modes; automated axe-core scan + manual contrast check ensuring `>= 4.5:1` normal text, `>= 3:1` UI borders/icons across both themes, and zero transparent portaled overlays (`backgroundColor !== 'rgba(0, 0, 0, 0)'`).
5. **Responsive Bounding-Box Gate:** At `1440x900`, `1024x768`, `768x1024`, and `390x844`: `document.documentElement.scrollWidth <= window.innerWidth`, zero bounding-box collisions across `TopBar` & `Composer` toolbar controls, collapsed drawer `< 1024px`, interactive targets `>= 24x24px` (`>= 44x44px` on `< 768px` primary controls).
6. **Keyboard & Screen-Reader Gate:** Full task completion (`SignIn` -> `Project` -> `Script` -> `Prepare` -> `Approve` -> `Queue`) via keyboard alone; focus trap & restoration on every modal/drawer; live-region status updates during chunked uploads and render polling.
7. **Approval & Auth Security Gate:** Attempting render without plan hash approval fails closed visibly; email unverified `403` displays actionable verify UI; no privilege/pricing/admin bypass in client state.

---

## 17. Open Questions & Requirement Conflicts

| ID | Conflict / Open Question | Conflicting Sources | Blocking Impact | Required Product Owner Decision |
|---|---|---|---|---|
| **CONF-UI-01** | **Light-Only Violet vs Dual Theme Terracotta** | `CONF-001` (`GEMINI.md`, `CLAUDE.md` §6, `PRD.md`, `FEATURES.md` light `#6244C5`) **vs** `DESIGN.md` Rev 2.1 (`#1F1E1D` dark default, `#FAF9F5` light, `#D97757`) **vs** Master Prompt Theme A + Theme B (`#D97757`) | Blocks Phase 1 tokens & all Studio theming | Explicitly approve EITHER (a) Light-only `#6244C5`, (b) Dual Theme `#6244C5`, or (c) Dual Theme Terracotta `#D97757` (updating `CLAUDE.md`/`CONF-001`). |
| **CONF-UI-02** | **Theme B Dark Hexes vs `theme.css`** | Master Prompt Theme B (`#1C1C1B`, `#242422`, `#2D2D2A`, `#F1F0EC`, `#A6A39C`) **vs** `DESIGN.md` / `theme.css` (`#1F1E1D`, `#262624`, `#30302E`, `#ECECEC`, `#9A9893`) | Notice `#A6A39C` **fixes** `#9A9893` hover AA fail (`4.67:1` vs `4.08:1`)! | Adopt Prompt Theme B `#A6A39C` secondary text (and clarify exact surface step `#1C1C1B` vs `#1F1E1D`). |
| **CONF-UI-03** | **Terracotta `#D97757` WCAG AA Text Contrast** | White on `#D97757` = `3.12:1` (fails AA) & `#D97757` on light = `2.96:1` | Blocks accessibility compliance if `#D97757` kept | Approve dark ink `#1F1E1D` on terracotta CTAs (`5.33:1`) OR darkened terracotta `#B34B2A` (`4.8:1+`), or switch to `#6244C5` (`6.66:1`). |
| **CONF-UI-04** | **Default Theme on First Visit** | `index.html` (`class="light"`) & `CLAUDE.md` (light) **vs** `ClaudeCodeShell.tsx` / `DESIGN.md` (`'dark'`) **vs** `types.ts` (`'system'`) | Determines initial pre-hydration paint | Choose default: `'light'`, `'dark'`, or `'system'`. |
| **CONF-UI-05** | **App Architecture: Pure Chat-First vs Hybrid Chat + Studios** | `DESIGN.md` §1 ("not through many separate pages") & `VERIFIED_IMPLEMENTATION_GAP_REPORT.md` **vs** `AppShell.tsx` + 10 Studio routes (`SYSTEM_DESIGN.md` §9, `PRD.md`) | Blocks unified sidebar design & `/app` route structure | Decide whether Studios stay dedicated routes linked cleanly inside a unified shell or convert into RightPanel/overlay workflows. |
| **CONF-UI-06** | **Approval Bypass Controls in UI (`Always approve` / `Auto-generate`)** | `Composer.tsx` & `PermissionCard.tsx` expose auto modes **vs** `CLAUDE.md` §10.2 & `server/routes/render.ts:170` forbid auto-render bypass | Compliance / security invariant bug | Confirm removal of `"Always approve"` for final renders and restrict `"Auto-generate"` to non-billable planning steps only. |
| **CONF-UI-07** | **Aspect Ratio `4:5` Support** | `Composer.tsx` & `conversations.ts:39` allow `'4:5'` **vs** `render.ts:53` (`9:16|16:9|1:1`) & `DESIGN.md` §12 (`9:16` guaranteed) | Users select `4:5` in chat, then fail at preflight | Remove `4:5` from UI until renderer & `render.ts` verify `4:5` QA, or badge as `"Planning preview only"`. |
| **CONF-UI-08** | **Admin UI Consolidation & Break-Glass Recovery** | Two separate Admin UIs (`Admin.tsx` vs `AdminAnimationLibrary.tsx`); backend `/api/auth/admin-recovery/*` has no UI | Operational & security blocker | Merge into unified `/app/studios/admin` & clarify whether admin break-glass recovery remains CLI-only. |
| **CONF-UI-09** | **Commercial Plan/Checkout UI (`COM-01..17` / `CONF-006`)** | `billing.ts` exists sandboxed, `SettingsModal` shows dummy plans/quotas | Blocks `Subscription` & top-up UI | Keep checkout disabled / labeled `"Controlled Beta"` until `COM-01..17` approved. |
| **CONF-UI-10** | **Unimplemented Required Features (`FRM-019..031`, `FRM-038`)** | Full timeline editor, ASR transcript correction, forced alignment, notifications center required by `FEATURES.md` | Roadmap phasing & scope boundary | Confirm MVP Stage 1 (`Scripts`, `DNA`, `References`, `Storyboard Approval`, `Render Queue`) vs Stage 2 (`Multitrack Editor`). |

---

## 18. Final Verification Checklist (Pre-Implementation Sign-Off)

- [ ] **No Application Files Modified During Audit:** Verified only `UI_IMPLEMENTATION_SPEC.md` created at app root; `src/`, `server/`, `package.json`, DB untouched.
- [ ] **Owner Conflict Approvals Recorded:** `CONF-UI-01` through `CONF-UI-09` signed off in writing before Phase 1 code edits start.
- [ ] **Full Spec Traceability:** All 16 server route modules (`server/routes/*.ts`), all 58 `src/` files, all inspected screenshots (`docs/screenshots/*`), and live `http://127.0.0.1:3000` observations mapped with explicit `VERIFIED`/`PROPOSED`/`BLOCKED` tags.
- [ ] **Honest Truthfulness Preserved:** Zero invented routes, dimensions, screenshots, or API endpoints; authenticated `/app/studios/*` pages explicitly flagged as visually uncaptured (`VERIFIED` by source only).
- [ ] **Zero-Regression Gates Defined:** `typecheck`, `build`, expanded `design:check` (0 warnings/0 violations), contrast audit (`>= 4.5:1`), `390px`/`768px`/`1024px`/`1440px` bounding-box & drawer QA, and WCAG 2.2 AA focus/ARIA verification established.
