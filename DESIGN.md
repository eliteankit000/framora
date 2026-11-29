# FRAMORA — Frontend Design Rulebook & Specification

> **Status:** ACTIVE AUTHORITATIVE BASELINE (`CONF-001` Resolved: Dual-System Separation — Ultra-Deep Matte Black `#080808` / Terracotta `#D97757` for `ClaudeCodeShell` at `/legacy-ui`; Light-Only `#FAF9F6` / Violet `#6244C5` for `/`, `/signin`, `/signup`, `/app/studios/*`)  
> **Product:** FRAMORA · *Where Ideas Become Motion.*  
> **Scope:** Repository-local design specification governing all active frontend files under `src/` (`src/claude-shell/*`, `src/pages/*`, `src/components/*`, `src/styles.css`, `tailwind.config.js`, `index.html`).  
> **Governance Decision (`CONF-001`):** **RESOLVED BY OWNER DECISION (2026-11-29).** The product owner explicitly approved ultra-deep matte black (`#080808`) with terracotta (`#D97757`) exclusively for the primary `ClaudeCodeShell` workspace (`/legacy-ui`), while keeping Landing (`/`), Auth (`/signin`, `/signup`), and Studio pages (`/app/studios/*`) strictly light-only (`#FAF9F6`) with violet (`#6244C5`). Global dark mode remains prohibited.

---

## 1. Governance Authority & Precedence

1. **Precedence:** This repository-local `/DESIGN.md` implements the active owner-approved visual baseline in `CLAUDE.md` §2/§3.3, `PRD.md` §3 (`DEC-005`, `DEC-006`, `UX-002..UX-004`), `FEATURES.md` §1.1, and `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`).
2. **Intentional Dual-System Separation (No Global Dark Mode):**
   - `ClaudeCodeShell` at `/legacy-ui` uses the owner-approved ultra-deep matte-black workspace palette (`#080808` background, `#111111` sidebar, `#181818` cards, `#D97757` terracotta accent) via centralized `--cc-*` CSS custom properties in `src/claude-shell/theme.css`.
   - Landing (`/`), Auth (`/signin`, `/signup`), and Studio sub-pages (`/app/studios/*`) remain strictly **light-only** (`#FAF9F6` background, `#F5F4F0` sidebar, `#FFFFFF` surface, `#6244C5` violet accent).
   - Global dark mode is **not** permitted; `ClaudeCodeShell` must clean up `data-theme` and `.claude-theme-*` classes on unmount, and dark-theme / `--cc-*` / `#D97757` tokens must **not** leak into `/`, `/signin`, `/signup`, or `/app/studios/*`.
3. **Primary Main Frontend (`ClaudeCodeShell` at `/legacy-ui`):** Per explicit owner directive on 2026-11-29, `ClaudeCodeShell` (`src/claude-shell/ClaudeCodeShell.tsx`) mounted at `/legacy-ui` (with `/app` and `/code` redirecting to `/legacy-ui`) is locked as the **primary main frontend UI**. The previous `/app/chat` (`ChatWorkspace.tsx`) route has been permanently removed. Landing (`/`), Auth (`/signin`, `/signup`), and Studio sub-pages (`/app/studios/*`) retain the `CONF-001` light-only `#FAF9F6` + `#6244C5` violet tokens.
4. **Compatibility Identifiers (`CONF-003`):** User-facing copy must say **FRAMORA** (*Where Ideas Become Motion.*); internal compatibility identifiers (`vistoon_session`, `VISTOON_*`, DB/API paths) follow `docs/BRAND_NAMING_DECISION.md`.

---

## 2. Active Layout & Navigation Architecture

1. **Entry & Routing Contract:**
   - `/` Public Marketing Landing page (`Landing`)
   - `/signin`, `/signup` Public Authentication routes
   - `/app` -> Redirects authenticated users to `/legacy-ui` (primary workspace using `ClaudeCodeShell`; `/app/chat` permanently removed)
   - `/app/studios/*` Dedicated production studios (`dashboard`, `projects`, `projects/:projectId`, `script`, `dna`, `references`, `video`, `library`, `templates`, `queue`, `settings`, `admin`)
2. **One Transforming Sidebar (`src/components/AppShell.tsx`):**
   - Full-viewport workspace shell (`flex h-dvh min-h-0 overflow-hidden bg-bg`).
   - Desktop (`>= 1024px` / `lg:`): single sidebar rail transforming smoothly (`260ms` width transition) between **expanded labeled (`280px`)** and **collapsed icon-only (`68px`)** states via sidebar toggle or `Ctrl/Cmd+B`.
   - Mobile & Tablet (`< 1024px`): desktop sidebar hides; navigation trigger button renders inside the top `52px` `<header>`, opening an accessible slide-over drawer (`aside.sidebar-drawer`) that auto-closes on navigation.
   - Main content pane scrolls cleanly (`overflow-hidden` for centered `max-w-[880px]` chat view; `overflow-y-auto` + `max-w-[1280px]` for studios and admin pages).

---

## 3. Approved Design Tokens (`tailwind.config.js`, `src/styles.css`, `index.html`)

### 3.1 Root Theme Enforcement
- `index.html`: `<html lang="en" class="light">`, `<meta name="color-scheme" content="light" />`, `<meta name="theme-color" content="#FAF9F6" />`
- `src/styles.css`: `:root { color-scheme: light only; }`, `:focus-visible { outline: 2px solid #6244c5; outline-offset: 2px; border-radius: 4px; }`, `::selection { background: #e9e2ff; }`

### 3.2 Canonical Tailwind Color Palette (`tailwind.config.js`)

| Token (`theme.extend.colors`) | Hex | Role |
|---|---|---|
| `bg` | `#FAF9F6` | Primary warm-cream canvas |
| `sidebar` | `#F5F4F0` | Transforming sidebar & subtle surface |
| `surface` | `#FFFFFF` | Cards, panels, modals, inputs |
| `subtle` | `#ECEAE5` | Active navigation fills, user chat bubbles, metric/progress tracks |
| `ink` | `#262624` | Primary charcoal body/heading text |
| `ink-hover` / `ink-active` | `#3A3A37` / `#2F2F2C` | Primary ink button hover and pressed states |
| `muted` | `#66636D` | Secondary labels, metadata, captions (`5.59:1` on `bg`, `5.88:1` on `surface`) |
| `line` | `#E8E6E1` | Hairline 1px borders and dividers |
| `line-strong` | `#D8D4CC` | Card/dropzone hover borders and subtle indicators |
| `control` | `#8E8A84` | Toggle track off-state (`3.43:1` WCAG 1.4.11 UI contrast on `surface`) |
| `media` | `#1D1D1C` | Video letterbox frame exclusively inside `MediaPlayer` |
| `accent` | `#6244C5` | Primary owner-approved FRAMORA violet accent (`6.66:1` white-on-accent) |
| `accentsoft` | `#F0EDFF` | Soft violet tint (active badges, subtle accent fills) |
| `hover` | `#F0EFEB` | Subtle warm hover surface |
| `success` / `successsoft` / `success-ink` | `#39845A` / `#EAF3ED` / `#2A6845` | Verified/pass fill/icon, tint, and WCAG AA (`5.86:1`) status ink |
| `danger` / `dangersoft` / `danger-ink` | `#C45454` / `#FBEDED` / `#B53D3D` | Error/rejected fill/icon, tint, and WCAG AA (`4.98:1`) status ink |
| `warn` / `warnsoft` / `warn-ink` | `#B07D2B` / `#FAF1E2` / `#8A5E18` | Caution/pending fill/icon, tint, and WCAG AA (`5.07:1`) status ink |
| `info` / `infosoft` | `#4A6FA5` / `#EDF1F8` | Informational states (`4.51:1` on `infosoft`) |

*(Note: `tailwind.config.js` retains a legacy `cc` object mapped to `var(--cc-*)` solely so `src/claude-shell/` continues to compile cleanly while unmounted. Active components under `src/` must never reference `cc-*` utilities or `var(--cc-*)`.)*

### 3.3 Typography, Spacing, Radii, Elevation & Layers
- **Font Sans:** `Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
- **Font Mono:** `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`
- **Border Radii:** `xs: 4px`, `sm: 6px`, `md: 8px`, `lg: 12px`, `xl: 16px`
- **Shadows:** `xs`, `sm`, `md`, `lg` anchored in neutral `#262624` alpha opacity (`tailwind.config.js`)
- **Z-index Scale:** `composer: 10`, `popover: 50`, `modal: 60`, `toast: 70` (keep AppShell drawer/headers aligned cleanly inside layout stacking contexts)

### 3.4 Ultra-Deep Matte Black Workspace Palette (`src/claude-shell/theme.css`, `/legacy-ui`)

| Token (`--cc-*`) | Value | Role |
|---|---|---|
| `--cc-page` | `#080808` | Primary matte-black workspace canvas |
| `--cc-sidebar` | `#111111` | Sidebar background |
| `--cc-card` | `#181818` | Elevated card & panel surfaces |
| `--cc-card-hover` | `#202020` | Hover and selected surfaces |
| `--cc-code-bg` | `#050505` | Code blocks & terminal canvas |
| `--cc-input` | `#181818` | Input surfaces |
| `--cc-composer-inner-bg` | `#111111` | Chat composer inner surface |
| `--cc-text` | `#F5F5F5` | Headings and primary body text |
| `--cc-muted` | `#A1A1AA` | Secondary labels and metadata |
| `--cc-subtle` | `#737373` | Less prominent supporting text |
| `--cc-border` | `#292929` | Default hairline borders |
| `--cc-border-strong` | `#383838` | Focused and emphasized borders |
| `--cc-accent` | `#D97757` | Primary terracotta accent |
| `--cc-accent-hover` | `#E48666` | Terracotta hover state |
| `--cc-accent-pressed` | `#C56546` | Terracotta pressed state |
| `--cc-accent-subtle` | `rgba(217, 119, 87, 0.15)` | Subtle terracotta fill |
| `--cc-accent-glow` | `rgba(217, 119, 87, 0.25)` | Restrained terracotta focus/accent glow |

---

## 4. Iconography, Branding, Motion & Accessibility

1. **Iconography (`src/components/Icons.tsx`):** Active UI uses the curated `Icon` SVG component set (`strokeWidth={1.7}`, `aria-hidden="true"`). Ad-hoc third-party icon packages (`@heroicons/*`, `react-icons`, `*-icons`) are prohibited.
2. **Brand Lockups (`public/`):** Use `Logo` (`src/components/logo.tsx` referencing `/framora-logo.svg` and `/framora-icon.svg`). Do not rebrand to legacy `VISTOON` in active UI copy or visual marks.
3. **Motion & Reduced Motion (`src/styles.css`, `tailwind.config.js`):** Honor `@media (prefers-reduced-motion: reduce)` (`animation: none !important; transition: none !important;`), restricting sidebar/panel animations to GPU-friendly opacity, transform, or bounded sidebar width transitions.
4. **Creator Terminology:** Avoid exposing developer/Git wording (`new session`, `search sessions`, `create pr`, `pull request`, `git diff`) in customer-facing JSX copy.
5. **Accessibility Baseline (`UI-03`):**
   - Landmarks & Heading Structure: Every route provides a `<main>` landmark, a skip-to-main-content link (`Landing.tsx`, `AppShell.tsx`), a single visible `<h1>`, and non-skipping heading hierarchy (`EmptyState` defaults to `<h2>`).
   - Focus & Overlays: Visible `:focus-visible` outlines (`2px solid #6244c5`), shared `useDialogA11y` focus movement, `Tab` focus trapping, `Escape` dismissal, and trigger focus restoration across `Modal`, `ConfirmDialog`, and mobile `AppShell` navigation drawer.
   - Interactive Semantics & Forms: Explicit `aria-current="page"` on active navigation links, `aria-expanded`/`aria-controls`/`Arrow` key support on `Dropdown` and `Tabs`, `aria-pressed` on `Segmented` and toggle lists, `Field`/`Input`/`Textarea`/`Select`/`Switch` automatic `id` and `aria-describedby` wiring, accessible status/error `Alert` and `ToastProvider` live regions, and non-blocking `ConfirmDialog` replacing `window.confirm()`.
   - Palette Contrast & Remaining Verification: Normal text and semantic `-ink` badge/alert tokens clear WCAG 2.2 AA (`>= 4.5:1`) and `Switch` off-track `control` `#8E8A84` clears `>= 3.0:1` UI component contrast in automated checks. Manual screen-reader / assistive-technology (NVDA, VoiceOver, JAWS) evaluation (`UX-003`) remains required prior to production sign-off.

---

## Iconography, Interaction States & Motion System

### Official icon philosophy
FRAMORA uses a minimal, outlined, lightweight SVG icon language (`src/components/Icons.tsx`) based on the owner's supplied visual references: monochrome by default, white on hover emphasis, and terracotta (`#D97757`) exclusively for active/selected states and primary actions.

### Icon geometry
- **Stroke caps & joins:** Rounded (`strokeLinecap="round"`, `strokeLinejoin="round"`).
- **Default stroke width:** `1.75` (`1.7–1.9` range).
- **Standard sizes (`ICON_SIZES`):** `xs: 14px`, `sm: 16px`, `md: 18px`, `lg: 20px`, `xl: 24px` inside consistent hit areas (`h-8 w-8` / `32px+`).
- **Components:** `Icon`, `AnimatedIcon`, `IconContainer`, and `IconActionButton` in `src/components/Icons.tsx`.

### Container variants
1. **Minimal (`minimal`):** Transparent background, no permanent border — used for compact toolbar and sidebar collapse/expand controls.
2. **Rounded-square (`square`):** `#111111` container, `#292929` border, `8px` radius — used for external-link, search, and action menu triggers.
3. **Circular (`circle`):** `#111111` container, `#292929` border, full radius — used for layers and selected compact inspection/navigation controls.

### Icon color tokens (`src/claude-shell/theme.css`)
- **Default:** `--cc-icon: #B8B8B8` | Container `--cc-icon-container: #111111` | Border `--cc-border: #292929`
- **Hover:** `--cc-icon-hover: #F5F5F5` | Container `--cc-icon-container-hover: #202020` | Border `--cc-border-strong: #383838`
- **Active / Selected:** `--cc-icon-active: #D97757` | Container `--cc-icon-container-active: rgba(217, 119, 87, 0.15)` | Border `--cc-icon-border-active: rgba(217, 119, 87, 0.45)`

### Animation specifications
- **Timings:** Hover `180ms cubic-bezier(0.2, 0.8, 0.2, 1)`, press `100ms` (`scale(0.96)`), focus-visible `150ms ease-out`.
- **Purposeful SVG motion:**
  - `external`: arrow translates `(+1.5px, -1.5px)` on hover.
  - `layers`: top/bottom layers shift vertically by `±1.5px` on hover.
  - `search`: subtle `scale(1.06)` emphasis on hover.
  - `close`: subtle `90deg` rotation on hover.
  - `sidebar`: subtle `-1px` directional shift on hover.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables all non-essential icon transitions and transforms.

### Accessibility
- Interactive icons render as semantic `<button type="button">` (`IconActionButton`) with `aria-label`, optional `tooltip`, `aria-pressed` for toggles, `2px solid #D97757` `:focus-visible` outlines, and `disabled` opacity (`0.45`) without hover motion.

### Design governance
- **Main `ClaudeCodeShell` dark workspace (`/legacy-ui`):** Uses `--cc-icon*` tokens on `#080808` / `#111111` / `#181818`.
- **Landing (`/`), Auth (`/signin`, `/signup`), and Studios (`/app/studios/*`):** Retain the light-only `#FAF9F6` + `#6244C5` violet token system; dark icon tokens must never leak onto light-only routes.

---

## 5. Design Compliance Checklist (`npm run design:check`)

Run `npm run design:check` after any frontend UI or token edit:
1. Repository `/DESIGN.md` exists at repo root (`framora/DESIGN.md`) with authoritative active header and tokens.
2. `index.html`, `src/styles.css`, and `tailwind.config.js` define and agree on light-only (`#FAF9F6`) and `#6244C5` violet tokens.
3. Active `src/` files (excluding unmounted legacy `src/claude-shell/`) contain **zero**:
   - prohibited icon library imports;
   - dark-mode toggles, dark theme classes, or `ClaudeCodeShell` references;
   - terracotta `#D97757` (and `#C56546` / `#E48666` / `#f8e5db` / `#E8A07F`) accent leaks;
   - legacy `--cc-*` variables or `bg-cc-*`/`text-cc-*`/`border-cc-*` classes;
   - banned developer or legacy `VISTOON` UI copy.
4. `npm run typecheck` and `npm run build` succeed alongside visual responsive checks (`1440px`, `768px`, `390px`).
