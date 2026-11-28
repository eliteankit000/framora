# FRAMORA former-name reference inventory

**Date:** 2026-11-13. Search of case-insensitive `VISTOON` in UTF-8 readable text files under the project, excluding `.git`, `node_modules`, `dist`, `build`, `data`, `storage`, `.cache`, binary files, and this generated inventory itself. Security-sensitive file contents were not reproduced. Line numbers refer to the files at scan time and can move with later documentation edits. No database, private user asset, backup copy or dependency cache was searched. Attachments outside the project are not part of this inventory. A match can have more than one implication; user-visible legacy labels are flagged even when changing them could affect compatibility.

**Categories:** historical / naming evidence; internal compatibility; unintended current-brand surface requiring review. Listing does not authorize changing application code, MFA issuer, exports, security identifiers, or historical evidence.

| File | Classification | Matching line(s) |
|---|---|---|
| `.env.example` | Internal compatibility identifier / implementation | 4, 6, 8, 9, 10 |
| `AGENTS.md` | Historical / naming decision / evidence context | 3 |
| `README.md` | Historical / naming decision / evidence context | 3, 15 |
| `README.md` | Internal compatibility identifier / documented historical context | 32, 60, 114, 115, 117, 118, 119 |
| `docs/BRAND_NAMING_DECISION.md` | Historical / naming decision / evidence context | 3, 5 |
| `docs/DEVELOPMENT_PROGRESS.md` | Historical / naming decision / evidence context | 64 |
| `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md` | Historical / naming decision / evidence context | 1, 9, 51 |
| `docs/audit/MFA_REVIEW_TEST_MATRIX.md` | Historical / naming decision / evidence context | 36, 43 |
| `docs/audit/SECURITY_REMEDIATION_REPORT.md` | Historical / naming decision / evidence context | 7, 20, 22, 69 |
| `docs/operations/GOOGLE_DRIVE_ARCHIVE_MANIFEST.md` | Historical / naming decision / evidence context | 1, 3, 5 |
| `docs/operations/WORKSPACE_STORAGE_AUDIT.md` | Historical / naming decision / evidence context | 1, 10, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 68, 70, 71, 80, 85 |
| `docs/security/MFA_APPROVAL_STATUS.md` | Historical / naming decision / evidence context | 30 |
| `docs/security/MFA_ENCRYPTION_ARCHITECTURE.md` | Historical / naming decision / evidence context | 15 |
| `docs/security/MFA_IMPLEMENTATION_GAP_ANALYSIS.md` | Historical / naming decision / evidence context | 7, 11 |
| `docs/security/MFA_REQUIREMENTS_TRACEABILITY.md` | Historical / naming decision / evidence context | 7, 17, 18, 19 |
| `package-lock.json` | Internal compatibility identifier / implementation | 2, 8 |
| `package.json` | Internal compatibility identifier / implementation | 2 |
| `scripts/boot.sh` | Historical or test/tooling context; preserve evidence | 2, 70, 79, 80 |
| `server/db.ts` | Internal compatibility identifier / implementation | 8, 249 |
| `server/engine/py/analyze_media.py` | Historical or test/tooling context; preserve evidence | 2 |
| `server/engine/py/render_shots.py` | Historical or test/tooling context; preserve evidence | 2 |
| `server/engine/py/render_shots.py` | Unintended current-brand surface; compatibility/security review needed before change | 65 |
| `server/index.ts` | Internal compatibility identifier / implementation | 115, 116, 121 |
| `server/lib/auth.ts` | Internal compatibility identifier / implementation | 5 |
| `server/lib/engine.ts` | Historical or test/tooling context; preserve evidence | 2, 5 |
| `server/lib/engine.ts` | Internal compatibility identifier / implementation | 17 |
| `server/lib/llm.ts` | Internal compatibility identifier / implementation | 13, 15, 18, 20, 184, 219 |
| `server/lib/llm.ts` | Unintended current-brand surface; compatibility/security review needed before change | 172 |
| `server/lib/media.ts` | Internal compatibility identifier / implementation | 7, 8 |
| `server/lib/refs.ts` | Internal compatibility identifier / implementation | 148 |
| `server/lib/security/mfa-crypto.ts` | Internal compatibility identifier / implementation | 25 |
| `server/routes/auth.ts` | Unintended current-brand surface; compatibility/security review needed before change | 111, 114 |
| `server/routes/render.ts` | Unintended current-brand surface; compatibility/security review needed before change | 240, 312 |
| `server/routes/styles.ts` | Internal compatibility identifier / implementation | 220, 229, 315, 317 |
| `server/seed.ts` | Historical or test/tooling context; preserve evidence | 2, 214, 217, 323, 327, 328, 520, 521, 524, 525 |
| `src/components/AppShell.tsx` | Internal compatibility identifier / implementation | 29, 36 |
| `src/pages/Admin.tsx` | Internal compatibility identifier / implementation | 256 |
| `tests/contain_admin_test.py` | Historical or test/tooling context; preserve evidence | 13 |
| `tests/fixtures/mfa-test-provider.ts` | Historical or test/tooling context; preserve evidence | 9 |
| `tests/isolated_regression.py` | Historical or test/tooling context; preserve evidence | 41, 47, 57, 58, 70, 85, 87, 100, 113 |
| `tests/mfa-crypto.test.ts` | Historical or test/tooling context; preserve evidence | 8, 63 |
| `tests/run.ts` | Historical or test/tooling context; preserve evidence | 2, 10, 14, 16, 52, 57, 70, 79 |
| `tests/security-batch-a.ts` | Historical or test/tooling context; preserve evidence | 4 |

## Action required after separate approval

- TOTP provisioning issuer/label (`server/routes/auth.ts`) is user-visible but authentication-sensitive; assess existing authenticator registrations and compatibility before any change.
- Renderer fallback text and downloadable filenames, and the script-writer system prompt, contain legacy current-brand text; assess generated output and API/client compatibility before any code changes. The admin console displays a legacy engine identifier intentionally as an actual engine identifier; it is not a product-name label.
- Historical Drive destinations, audit reports, storage paths and progress must remain accurate; future destination names require their own approval and cannot be silently changed.
- This inventory does not claim to identify strings embedded in private assets, existing rendered files, databases, external integrations, compiled artifacts or inaccessible files.
