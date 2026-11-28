# FRAMORA repository migration — first incremental checkpoint

Date: 2026-11-13. Overall status: **IN PROGRESS / BLOCKED**, not a complete rename. Owner approved repository identity migration subject to preserving compatibility, data and security. A filename/text inventory and targeted source inspection were performed, not a complete line-by-line inspection of the entire repository. Security-copy contents and live database contents were not inspected.

## Changes in this checkpoint

- `package.json`, `package-lock.json`: package/root lock metadata changed to FRAMORA.
- `server/index.ts`: log prefix changed; production guard unchanged.
- `server/engine/py/render_shots.py`: visible fallback style label changed; render behavior beyond the label unchanged.
- `server/lib/llm.ts`: user-facing script-writer prompt branding changed; provider and model identifiers preserved.
- This report and `docs/DEVELOPMENT_PROGRESS.md`: record scope, evidence and blockers.

Earlier checkpoints renamed the project directory, uploaded documents, and three security-copy directories. Database basename, storage, accounts, sessions, MFA, environment variable names, cookies, API contracts, engine identifiers and cryptographic AAD have **not** been migrated. No compatibility layer was added in this checkpoint.

## Compatibility assessment and outstanding work

- SQLite `data/vistoon.db` and WAL/SHM: the application opens this exact name and can create a new empty DB when missing. A fail-closed transition, verified backup, exclusive access, coordinated WAL checkpoint and rollback are prerequisites. See `FRAMORA_FILENAME_MIGRATION_PLAN.md`. Renaming only the file is unsafe. Backup permissions reverted after workspace snapshots; verify again before any migration.
- `vistoon_session`: changing the cookie without a tested transitional read/clear strategy can invalidate sessions. Preserve until such a strategy has been reviewed and tested; no session revocation approved as a side effect.
- Environment variables and test-only security guards: legacy names remain operational. New aliases need deterministic precedence, safe conflict handling, tests and documentation; never weaken the production guard or isolated-test restriction.
- Cryptographic AAD contains the historical identity. Altering it can make ciphertext unreadable; a versioned compatibility and approved key-management migration is necessary. MFA production work remains blocked.
- Engine, analyzer, runner, model and persisted schema defaults may be stored in records or consumed as contracts; assess readers, historical records and rollback before changing. Export filenames, TOTP issuer, UI/admin identifiers, prompt text and renderer branding must be reviewed individually, including externally visible effects. Historical seed material must not be treated as real users or run.
- Browser `vistoon.nav` is a user preference; migration should read the old value when the new one is absent without changing unrelated state. Old absolute security-backup paths in `tests/isolated_regression.py` are now stale; that harness copies sensitive material and must not run without a separately approved redesign. Historical audit references must remain identifiable as historical, not silently rewritten.
- No API endpoints or table names were changed. No full application, API, render, accessibility or browser testing was performed.

## Verification

- `npm ci --no-audit --no-fund`: PASS (242 packages installed; npm deprecation notice).
- `npm run typecheck`: PASS.
- `npm run build`: PASS (client build only; not production readiness).
- Synthetic static check: PASS for package/lock agreement, Python renderer syntax and presence of updated branding strings. It does not exercise a render or LLM provider.
- Integration/regression tests: NOT RUN; existing harness touches/copies live or security-backup data. Production startup remains intentionally blocked. Browser/visual QA NOT RUN.

## Remaining references — inventory, not an endorsement

The following file-level list records every textual match found in the scoped post-change scan. Some are deliberately retained compatibility identifiers or historical evidence; others are **unresolved migration work**, not automatically intentional. Counts are case-insensitive occurrences. To avoid exposing private content, matched lines are not reproduced. Scan excluded generated/dependency directories, `data/` (live database/logs), `storage/` (user/media/cache data), binary/unreadable/large files and external security copies; consequently this is **not** an exhaustive report of every repository or data reference. Excluded areas require a separately approved safe inventory. Names in the scanned scope containing the old brand: none. Files scanned: 98; binary/unreadable/large skipped: 4.

| File | Occurrences |
|---|---:|
| `.env.example` | 5 |
| `AGENTS.md` | 1 |
| `README.md` | 9 |
| `docs/BRAND_NAMING_DECISION.md` | 2 |
| `docs/BRAND_REFERENCE_INVENTORY.md` | 1 |
| `docs/DEVELOPMENT_PROGRESS.md` | 7 |
| `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md` | 4 |
| `docs/audit/MFA_REVIEW_TEST_MATRIX.md` | 2 |
| `docs/audit/SECURITY_REMEDIATION_REPORT.md` | 4 |
| `docs/operations/FRAMORA_FILENAME_MIGRATION_PLAN.md` | 5 |
| `docs/operations/GOOGLE_DRIVE_ARCHIVE_MANIFEST.md` | 3 |
| `docs/operations/WORKSPACE_STORAGE_AUDIT.md` | 43 |
| `docs/security/MFA_APPROVAL_STATUS.md` | 1 |
| `docs/security/MFA_ENCRYPTION_ARCHITECTURE.md` | 1 |
| `docs/security/MFA_IMPLEMENTATION_GAP_ANALYSIS.md` | 3 |
| `docs/security/MFA_REQUIREMENTS_TRACEABILITY.md` | 4 |
| `scripts/boot.sh` | 4 |
| `server/db.ts` | 2 |
| `server/engine/py/analyze_media.py` | 1 |
| `server/engine/py/render_shots.py` | 1 |
| `server/index.ts` | 1 |
| `server/lib/auth.ts` | 1 |
| `server/lib/engine.ts` | 4 |
| `server/lib/llm.ts` | 6 |
| `server/lib/media.ts` | 2 |
| `server/lib/refs.ts` | 1 |
| `server/lib/security/mfa-crypto.ts` | 1 |
| `server/routes/auth.ts` | 2 |
| `server/routes/render.ts` | 2 |
| `server/routes/styles.ts` | 4 |
| `server/seed.ts` | 14 |
| `src/components/AppShell.tsx` | 2 |
| `src/pages/Admin.tsx` | 1 |
| `tests/contain_admin_test.py` | 1 |
| `tests/fixtures/mfa-test-provider.ts` | 1 |
| `tests/isolated_regression.py` | 14 |
| `tests/mfa-crypto.test.ts` | 3 |
| `tests/run.ts` | 13 |
| `tests/security-batch-a.ts` | 1 |

This report itself and the ledger entry added after this scan naturally contain the historical name and are not counted in this snapshot. Re-run the inventory after each phase.
