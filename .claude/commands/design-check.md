# /design-check Slash Command

Review the current git diff against `/DESIGN.md` and report any design violations with exact file paths and line numbers.

## Verification Checklist to Evaluate Against Git Diff:

1. **Color Tokens & Styling:**
   - Are there any hardcoded hex colors (e.g. `#D97757`, `#1F1E1D`, or other hex values) in JSX/TSX/CSS instead of using `var(--cc-...)` tokens?
   - Are there any arbitrary Tailwind color classes like `bg-[#...]` or `text-[#...]`?
   - Is there any accent border or glow added to the prompt composer textarea/inner box? (PROHIBITED)

2. **Typography & Layout:**
   - Has any font other than Geist / Inter (UI) or JetBrains Mono (Code) been introduced?
   - Has the 3-region viewport layout, sidebar width (280px), top bar height (48px), or conversation max-width (768px) been changed without approval?

3. **Iconography:**
   - Are all new icons imported exclusively from `lucide-react`?
   - Do all Lucide icons maintain `strokeWidth={1.75}` (or `2.0` for confirmation checkmarks/arrows)?

4. **Copy & Creator Terminology:**
   - Are any banned developer words introduced in user-facing copy?
     Check for: `session`, `diff`, `commit`, `terminal`, `command`, `repo`, `branch`, `PR`, `pull request`, `model`.
   - Are creator terms used instead (`video`, `project`, `changes`, `render log`, `motion engine`, `export`)?

5. **Motion & Animations:**
   - Are all animations using `cubic-bezier(0.22, 1, 0.36, 1)` and restricted to `transform` and `opacity`?
   - Is `prefers-reduced-motion` respected?

6. **Design Rulebook Sync:**
   - If a new UI token, icon, or component pattern was introduced, was `/DESIGN.md` updated in the same commit?

## Report Format:
- List each violation with `file:line`, the offending code/text, and the required fix according to `/DESIGN.md`.
- If no violations are found, state: `PASS: Current changes strictly adhere to DESIGN.md.`
