# FRAMORA — Antigravity Integration Report

**Date:** 2026-11-27

## Workspace Instruction & Discovery Structure

- **Root Entry Point:** `GEMINI.md` (points to `CLAUDE.md`, `FRAMORA/framora/AGENTS.md`, `DESIGN.md`, `DEVELOPMENT_PROGRESS.md`, `SECURITY_FINDINGS.md`, and `.agents/`).
- **Workspace Rules (`.agents/rules/`):**
  - `framora-engineering.md`: deterministic rendering, no AI text-to-video, dev-tool runtime isolation, mandatory verification commands.
  - `framora-security.md`: OWASP ASVS Level 2 baseline, `ownedOr404` tenant isolation, encrypted MFA + replay CAS, subprocess/upload/CSP guards.
  - `framora-design.md`: light-only UI, `#6244C5` violet accent, `DESIGN.md` authority, Unslop scope boundary.
  - `ponytail.md`: minimal maintainable edits without omitting security or tests.
  - `graphify.md`: existing knowledge-graph query rule.
- **Workspace Skills (`.agents/skills/`):**
  - `29` BMAD skills (`bmad-*`)
  - `7` OpenSpec skills (`openspec-*`)
  - `6` Ponytail skills (`ponytail*`)
  - `1` Graphify skill (`graphify`)
  - `1` Unslop skill (`unslop`)

## Limitations
- Antigravity CLI (`agy`) is not installed on this Windows host, so `claude-mem` CLI hook integration is `BLOCKED` and Ponytail uses workspace `.agents/rules/` + `.agents/skills/` instead of `agy plugin install`.
- Existing `CLAUDE.md`, `DESIGN.md`, and `FRAMORA/framora/AGENTS.md` were preserved untouched.
