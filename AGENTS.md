# Design rules (mandatory)
Before creating or editing ANY UI, component, style, icon, animation, copy or logo, read /DESIGN.md and follow it exactly. Never invent new colors, fonts, spacing, radii, shadows, icons, animations or UI wording that is not defined there. Reuse existing tokens and components. Do not change the layout. If a task needs something DESIGN.md does not cover, stop and ask, then update DESIGN.md in the same commit. After UI changes, run the design checklist in DESIGN.md and report it.

---

# FRAMORA coding-agent instructions

FRAMORA is the official current product name. Its tagline is “Where Ideas Become Motion.” VISTOON is the former product name, not a second product. See `docs/BRAND_NAMING_DECISION.md` for compatibility and historical-evidence boundaries.

## Authoritative specifications and continuity

- Read `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`, especially §17 and security §§19–23, before making code changes. Preserve its security requirements, acceptance criteria and development sequence.
- `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` is required but **not supplied** as of this entry. Do not invent its contents or substitute an older document. When supplied, read it and reconcile conflicts before relying on it.
- Read `docs/DEVELOPMENT_PROGRESS.md`, `docs/SECURITY.md` and relevant audit findings first. Continue existing work; do not restart Day 1 or erase historical evidence. Explicit approval is required for scope changes and production operations.
- Production remains blocked; the contained administrator stays suspended, and MFA, encrypted credential migration, secure recovery and key custody remain blocked. Prior isolated fixture results do not establish production readiness. Never re-enable demo authentication or weaken the production guard.

## Engineering and security constraints

Inspect before changes, make small reversible milestones, report files, commands, actual tests and blockers. Preserve user data and backups. Do not print secrets or run destructive seeders. Do not rename internal identifiers, DB names, API contracts, environment variables, cookies, cryptographic AAD, paths or historical records solely to rebrand; require impact analysis and explicit authorization.

Maintain a light-only interface; reuse the verified pre-built renderer setup and never add AI video-generation model APIs. Do not present mock data as real, fake render-complete states, mark capabilities verified without isolated evidence, execute imported packages on the API server, or weaken server-side authorization and tenant isolation. Exact-length counting must be deterministic with at most three correction rounds and the convention displayed. Report unavailable integrations; do not silently substitute infrastructure.

**Approved design decision:** Refer to [/DESIGN.md](DESIGN.md) for the authoritative active design system tokens, color palette (`#FAF9F6` warm-cream canvas, `#6244C5` violet accent), light-only theme, typography, and component styling rules. Keep `CONF-001` dark/terracotta proposals in external historical drafts blocked unless explicitly approved by the product owner; maintain strict token compliance and validate contrast and accessibility via `npm run design:check`.
