# FRAMORA — Frontend Design Rulebook & Specification

> **Status:** ACTIVE AUTHORITATIVE BASELINE (`CONF-001` Light-Only / Violet `#6244C5`)  
> **Product:** FRAMORA · *Where Ideas Become Motion.*  
> **Scope:** Repository-local design specification governing all active frontend files under `src/` (`src/pages/*`, `src/components/*`, `src/styles.css`, `tailwind.config.js`, `index.html`).  
> **Governance Conflict (`CONF-001`):** `OPEN / BLOCKED` for unapproved Rev 2.1 dark/terracotta draft (`../../DESIGN.md` outside `.git`). Active UI remains **light-only** with violet `#6244C5` accent per `CLAUDE.md` §2/§3.3, `PRD.md` §3 (`DEC-005`), `FEATURES.md` §1.1, `docs/BRAND_NAMING_DECISION.md`, and `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md`.

---

## 1. Governance Authority & Precedence

1. **Precedence:** This repository-local `/DESIGN.md` implements the active owner-approved visual baseline in `CLAUDE.md` §2/§3.3, `PRD.md` §3 (`DEC-005`, `DEC-006`, `UX-002..UX-004`), `FEATURES.md` §1.1, and `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`).
2. **Dark Mode & Terracotta Prohibited Without Owner Approval:** Dark themes (`.claude-theme-dark`, `data-theme="dark"`, Tailwind `dark:` variants, `<meta theme-color="#1F1E1D">`), dark-mode switches, `--cc-*` CSS custom properties, `ClaudeCodeShell`, and terracotta `#D97757` accent colors must **not** be used in active frontend routes or components unless the product owner explicitly resolves `CONF-001`.
3. **Unmounted Legacy Mock Shell:** Files under `src/claude-shell/` are legacy unmounted artifacts retained temporarily on disk (still inspected by `tests/step5-composer-ui-components.test.ts`) and are excluded from active route mounting and active UI compliance validation until their removal is authorized.
4. **Compatibility Identifiers (`CONF-003`):** User-facing copy must say **FRAMORA** (*Where Ideas Become Motion.*); internal compatibility identifiers (`vistoon_session`, `VISTOON_*`, DB/API paths) follow `docs/BRAND_NAMING_DECISION.md`.

---

## 2. Active Layout & Navigation Architecture

1. **Entry & Routing Contract:**
   - `/` Public Marketing Landing page (`Landing`)
   - `/signin`, `/signup` Public Authentication routes
   - `/app` -> Redirects authenticated users to `/app/chat` (chat-first entry point using `ChatWorkspace`)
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
| `ink` | `#262624` | Primary charcoal body/heading text |
| `muted` | `#66636D` | Secondary labels, metadata, captions |
| `line` | `#E8E6E1` | Hairline 1px borders and dividers |
| `accent` | `#6244C5` | Primary owner-approved FRAMORA violet accent |
| `accentsoft` | `#F0EDFF` | Soft violet tint (active badges, subtle accent fills) |
| `hover` | `#F0EFEB` | Subtle warm hover surface |
| `success` / `successsoft` | `#39845A` / `#EAF3ED` | Verified/pass states |
| `danger` / `dangersoft` | `#C45454` / `#FBEDED` | Error/rejected states |
| `warn` / `warnsoft` | `#B07D2B` / `#FAF1E2` | Caution/pending states |
| `info` / `infosoft` | `#4A6FA5` / `#EDF1F8` | Informational states |

*(Note: `tailwind.config.js` retains a legacy `cc` object mapped to `var(--cc-*)` solely so `src/claude-shell/` continues to compile cleanly while unmounted. Active components under `src/` must never reference `cc-*` utilities or `var(--cc-*)`.)*

### 3.3 Typography, Spacing, Radii, Elevation & Layers
- **Font Sans:** `Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
- **Font Mono:** `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`
- **Border Radii:** `xs: 4px`, `sm: 6px`, `md: 8px`, `lg: 12px`, `xl: 16px`
- **Shadows:** `xs`, `sm`, `md`, `lg` anchored in neutral `#262624` alpha opacity (`tailwind.config.js`)
- **Z-index Scale:** `composer: 10`, `popover: 50`, `modal: 60`, `toast: 70` (keep AppShell drawer/headers aligned cleanly inside layout stacking contexts)

---

## 4. Iconography, Branding, Motion & Accessibility

1. **Iconography (`src/components/Icons.tsx`):** Active UI uses the curated `Icon` SVG component set (`strokeWidth={1.7}`, `aria-hidden="true"`). Ad-hoc third-party icon packages (`@heroicons/*`, `react-icons`, `*-icons`) are prohibited.
2. **Brand Lockups (`public/`):** Use `Logo` (`src/components/logo.tsx` referencing `/framora-logo.svg` and `/framora-icon.svg`). Do not rebrand to legacy `VISTOON` in active UI copy or visual marks.
3. **Motion & Reduced Motion (`src/styles.css`, `tailwind.config.js`):** Honor `@media (prefers-reduced-motion: reduce)` (`animation: none !important; transition: none !important;`), restricting sidebar/panel animations to GPU-friendly opacity, transform, or bounded sidebar width transitions.
4. **Creator Terminology:** Avoid exposing developer/Git wording (`new session`, `search sessions`, `create pr`, `pull request`, `git diff`) in customer-facing JSX copy.
5. **Accessibility Baseline:** Maintain visible `:focus-visible` outlines (`2px solid #6244c5`), explicit `aria-current="page"` on active navigation links, `aria-expanded` on disclosures/menus, and keyboard dismissal (`Esc`). Contrast audit against WCAG 2.2 AA (`UX-003`) remains tracked as a required pre-launch verification milestone.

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
