# FRAMORA — Toolkit Installation Report

**Date:** 2026-11-27  
**Host Environment:** Windows (PowerShell `5.1.26100.6584`), Node `v24.22.1`, npm `11.19.1`, Git `2.56.0.windows.2`, Python `3.14.9`, `uv 0.13.10`.  
**Antigravity Surface:** Antigravity IDE (`agy` CLI not installed).

| Tool | Source Repository | Installed | Version | Installation Location | Integration Method | Verification |
|---|---|---|---|---|---|---|
| **BMAD Method** | `bmad-code-org/BMAD-METHOD` | **PASS** | `6.12.4` | `_bmad/`, `.agents/skills/bmad-*` | `npx --yes bmad-method install --yes --all-stable --modules bmm --tools antigravity-cli --no-shims` | `29` skills in `.agents/skills/`, `_bmad/_config/manifest.yaml` present |
| **OpenSpec** | `Fission-AI/OpenSpec` | **PASS** | `2.2.0` | `C:\Users\LAPTOP WORLD\AppData\Local\Programs\openspec\openspec.exe`, `openspec/`, `.agents/skills/openspec-*` | `irm https://openspec.dev/cli/install.ps1 \| iex` + `openspec init --tools antigravity-cli --scope project --no-animation` | `openspec --version` -> `2.2.0`, `openspec list` -> `No active changes found.`, `7` skills |
| **Graphify** | `Graphify-Labs/graphify` (`graphifyy`) | **PASS** | `0.9.121` | `uv` tool env (`graphify`, `graphify-mcp`), `.agents/skills/graphify/` | `winget install astral-sh.uv` + `uv tool install graphifyy` + `graphify install --project --platform antigravity-windows` | `graphify --version` -> `0.9.121`; AST extraction on `server/lib/security` extracted 38 nodes, 65 edges (temp output cleaned) |
| **Ponytail** | `DietrichGebert/ponytail` | **PASS** | `main` (official repo) | `.agents/rules/ponytail.md`, `.agents/skills/ponytail*` | Workspace rules + skills copied from official repo (`agy` CLI absent) | `.agents/rules/ponytail.md` + `6` skills verified |
| **Claude-Mem** | `thedotmack/claude-mem` | **BLOCKED** | N/A | Not installed | Official Antigravity integration (`AntigravityCliHooksInstaller.ts`) targets `antigravity-cli` (`agy`), which is absent in this IDE-only environment | Preserved engineering context in `FRAMORA/framora/docs/DEVELOPMENT_PROGRESS.md` instead |
| **Unslop** | `heydamir/unslop` | **PASS** | `main` (official repo) | `.agents/skills/unslop/` | Official `skills/unslop/` copied into `.agents/skills/unslop/` | `SKILL.md` (`32,295` bytes), `references/`, `scripts/` verified |

## Runtime Separation Verification
- `FRAMORA/framora/package.json` contains `0` references to `bmad`, `openspec`, `graphify`, `ponytail`, `claude-mem`, or `unslop`.
- No dev tool was added to API server, worker, or Docker runtime images.
