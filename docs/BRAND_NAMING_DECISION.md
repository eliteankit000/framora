# Brand naming decision — FRAMORA

**Date:** 2026-11-13. **Decision:** FRAMORA is the official current product name; VISTOON is the former product name. **Tagline:** Where Ideas Become Motion.

Use FRAMORA in current product copy, branding instructions, user-facing terminology, future development documents and coding-agent prompts. Do not characterize FRAMORA as a temporary name, secondary brand or separate product. Preserve historical audit and progress records accurately: a historical VISTOON reference describes the product name or artifacts at that time, not a current competing identity.

## Compatibility boundary

Do not automatically rename internal identifiers, database names, file paths, environment variables, API contracts, cookies, cryptographic AAD, MFA issuer values, renderer identifiers or historical audit records. Changes can break sessions, decryption, migrations, integrations or evidentiary provenance. Require a documented impact analysis, separately scoped authorization, compatibility and rollback plans, and appropriate security review before any such change. Brand authorization alone does not authorize production changes.

The previously reported security hold, suspended administrator, MFA and recovery blockers remain in force. Rebranding does not verify any security control or authorize a migration, recovery, production deployment or key change.

## Source specifications

- `reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` — authoritative plan, originally copied byte-for-byte from the attachment and subsequently amended for the owner-approved violet accent.
- `reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` — **MISSING**; requested but not supplied. Do not infer contents or substitute another plan. Source reconciliation remains blocked until it is available.

**Accent decision — 2026-11-13:** the product owner selected restrained violet `#6244C5` as the primary FRAMORA accent. The 30-day plan §4 and `DESIGN.md` were updated to reflect that decision; the previous color conflict is resolved. This is a documentation decision, not verification of the existing UI's contrast or accessibility. Light-only remains mandatory.
