# /design-check Slash Command

Review the current git diff against repository `/DESIGN.md` and report any design violations with exact file paths and line numbers, or run `npm run design:check`.

## Verification Checklist to Evaluate Against Git Diff:

1. **Color Tokens & Theme Lock:**
   - Are active `src/` files, `src/styles.css`, `index.html`, and `tailwind.config.js` strictly light-only (`#FAF9F6` canvas) with `#6244C5` violet accent?
   - Are there any terracotta accent leaks (`#D97757`, `#f8e5db`), dark-mode toggles (`claude-theme-dark`, `data-theme="dark"`, `dark:`), or legacy `--cc-*` / `*-cc-*` references introduced in active UI?
   - Note any arbitrary Tailwind color classes (`bg-[#...]`, `text-[#...]`) that should reuse semantic tokens (`bg-bg`, `bg-sidebar`, `bg-surface`, `text-ink`, `text-muted`, `border-line`, `bg-accent`, `bg-accentsoft`, `bg-hover`).

2. **Typography & Layout:**
   - Has any unapproved font family been introduced instead of Inter (UI) / monospace?
   - Is the chat-first workspace (`/app/chat`) and single transforming sidebar (`AppShell.tsx`: 280px expanded / 68px collapsed / mobile drawer) preserved without mounting legacy `ClaudeCodeShell`?

3. **Iconography & Brand:**
   - Are icons kept within `src/components/Icons.tsx` (or `lucide-react` if explicitly consistent) with no third-party `@heroicons` or `react-icons` imports?
   - Does branding consistently use `FRAMORA` without exposing legacy `VISTOON` copy in UI?

4. **Copy & Creator Terminology:**
   - Are banned developer words (`new session`, `search sessions`, `create pr`, `pull request`, `git diff`) avoided in user-facing JSX strings?

5. **Motion & Accessibility:**
   - Is `prefers-reduced-motion: reduce` respected in CSS transitions/animations?
   - Are `:focus-visible` violet rings and `aria-current="page"` / `aria-expanded` attributes preserved?

6. **Design Rulebook Sync:**
   - Was repository `/DESIGN.md` updated in the same commit if a new token or component rule was introduced?
   - Confirm `npm run design:check` passes with 0 violations.
