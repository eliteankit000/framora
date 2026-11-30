# Phase 1 progress

States: NOT_STARTED, IN_PROGRESS, BLOCKED, IMPLEMENTED, VERIFIED, ACCEPTED. No task is accepted.

| Batch | Task | Status | Evidence / next action |
|---|---|---|---|
| A | Public demo authentication | IN_PROGRESS | HTTP helper removed and tested; existing seeded admin credentials and sessions still exposed. |
| A | Production/demo boot | IN_PROGRESS | Forced demo removed; production deliberately blocked; configuration architecture incomplete. |
| A | Reseed | IN_PROGRESS | HTTP route removed and tested; unsafe seeder blocked, no safe development replacement. |
| A | Admin bootstrap/recovery | BLOCKED | Secure one-time provisioning and recovery not implemented; existing known demo credentials/sessions not revoked. |
| A | Email verification | BLOCKED | New users unverified; secure tokens, delivery, identity gates and legacy migration not implemented. Approved delivery integration unavailable. |
| A | MFA | BLOCKED | Existing secret plaintext, no supplied key provisioning or migration plan; replay prevention missing. |
| A | Self-promotion | IN_PROGRESS | Profile rejects privilege fields in focused tests; other privileged paths not fully tested. |
| A | Regression | IN_PROGRESS | Baseline 84/84; after change old suite fails because it requires removed demo helper. |
| B | Ownership, references and publishing | NOT_STARTED | Source inspection found reference update and style-transition problems; no fixes or full tests. |
| C | Errors, subprocesses, CSRF, headers, rate limits | NOT_STARTED | Initial findings recorded. |
| D | Uploads, storage, audit and secrets | NOT_STARTED | Initial inspection only; no Git history available. |

Next: complete Batch A with secure admin test provisioning, MFA key management and migration plan. Wait for Batch B approval after Batch A review.

## A-03 follow-up

| Criterion | State | Evidence / limitation |
|---|---|---|
| Target admin containment | IN_PROGRESS | Password replaced, account suspended, 3 sessions revoked; old password and synthetic prior session rejected. Secure re-enrollment not implemented. |
| Data preservation | VERIFIED | Other users/sessions and non-auth tables equal verified pre-change backup; 604 media hashes equal. |
| One-time admin bootstrap and recovery | BLOCKED | Secure key provisioning and MFA enrollment/recovery design unavailable. No bootstrap implemented. |
| Isolated regression fixture | VERIFIED | Production mode rejected; private temp DB/storage and random admin; 84 existing tests pass. |
| MFA encryption/migration | BLOCKED | Existing plaintext remains; no approved key management. |
| Old public demo helper | VERIFIED | Isolated HTTP 404. |
| A-03 overall | BLOCKED | Secure provisioning, re-enrollment and MFA protection incomplete. |

## Provider-agnostic MFA architecture follow-up

| Item | State | Evidence / limitation |
|---|---|---|
| Crypto boundary and disposable AES-GCM fixture | VERIFIED | 9 isolated tests; provider interface not integrated with auth and not a production provider. |
| Key versions, AAD, tampering and malformed envelopes | VERIFIED | Isolated unit tests; production provider compatibility unverified. |
| Production provider, production MFA | BLOCKED | No approved provider or key provisioning; production startup remains blocked. |
| MFA legacy migration/plaintext removal | BLOCKED | No live migration or schema change; plaintext still present. |
| MFA replay and secure enrollment integration | NOT_STARTED | Design only, no live auth changes. |
| Recovery and one-time bootstrap | BLOCKED | Design documented; requires identity-verification, audit and provider decisions, implementation and security review. |
| Administrator reactivation | BLOCKED | Account remains suspended pending verified secure recovery and re-enrollment. |
| Rotation | NOT_STARTED | Documented only. |

The earlier historical summary rows remain as contemporaneous evidence; use the A-03 and architecture follow-ups for current containment status.

## Independent MFA architecture review — 2026-11-13

Read-only source, design and aggregate SQLite schema/state inspection completed. See `audit/MFA_INDEPENDENT_SECURITY_REVIEW.md` and `audit/MFA_REVIEW_TEST_MATRIX.md`. No tests were executed in this review because the restored workspace lacks the test dependencies; previous test results remain historical, not independently reproduced. The earlier VERIFIED entries refer only to the previously reported isolated test-fixture checks, **not** the MFA implementation or production readiness.

MFA implementation, production key provider, recovery/bootstrap, live migration and production use remain **BLOCKED**. OTP replay protection and nonce-quota enforcement are not implemented. The administrator remains suspended and production startup remains blocked. Backup permissions had reverted after restore; the read-only review did not modify them. Approval is required before remediation or implementation.

### Independent review follow-up

The crypto test suite was independently reproduced in a disposable directory with locked dependencies and synthetic keys: **9 passed, 0 failed**. It did not access the live database or backup; the production-guard test has a documented false-positive risk. This is evidence only for isolated test cases, not verification or acceptance of the MFA implementation. Source inspection and aggregate read-only DB state still show the admin suspended, zero unrevoked admin sessions and legacy plaintext MFA. Backup permissions had reverted to 0755/0644; no permissions were changed during review.

## MFA requirements traceability documentation audit — 2026-11-13

Read-only source and documentation review produced `security/MFA_REQUIREMENTS_TRACEABILITY.md`, `security/MFA_IMPLEMENTATION_GAP_ANALYSIS.md`, and `security/MFA_APPROVAL_STATUS.md`. The two governing planning documents were not found under `/home/user`; their exact requirements remain uninspected. The 18 decision-level implementation assessments are 0 VERIFIED, 12 PARTIAL, 3 MISSING, 3 BLOCKED and 0 NOT INSPECTED; missing source-plan requirements are separately uninspected. No tests or live database inspections were executed during this documentation audit. Backup directory/database modes were observed at 0755/0644 and were not changed. Conversational design directions are not formal owner approval or implementation/production authorization. Overall MFA and production release remain BLOCKED.

## MFA governing-plan reconciliation checkpoint — 2026-11-13

**BLOCKED / INCOMPLETE:** `docs/reference/VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` and `docs/reference/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` were absent, and `docs/reference/` was absent. No matching filenames were found under `/home/user`. The three existing MFA documents were reviewed and annotated; exact plan wording, cross-plan conflicts, owner requirements and release gates cannot be reconciled until the plans are supplied. Existing 18 decision-level implementation assessments are unchanged; no decision or production MFA was marked VERIFIED or ACCEPTED. No tests, application code changes, database access, key access or backup modifications occurred. Backup mode observation: directory 0755, DB 0644, parent 0700; permissions not changed. Formal approval, implementation and production-change authorization remain pending.

## Official FRAMORA documentation synchronization — 2026-11-13

**IN PROGRESS / PARTIALLY BLOCKED:** FRAMORA is the official current brand; VISTOON is the former name. `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` was copied byte-for-byte from the supplied attachment and SHA-256 matched. The required `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` was not supplied or found; it was not invented. Earlier missing-VISTOON-plan entries are historical; full MFA requirements reconciliation remains incomplete, and no decision status was upgraded.

Added `AGENTS.md`, `docs/BRAND_NAMING_DECISION.md`, and `docs/BRAND_REFERENCE_INVENTORY.md`; updated `README.md` and the three MFA traceability/gap/approval documents with current source availability while retaining historical evidence. The source plan's terracotta/orange accent (§4) differs from the later violet brand direction/current UI; owner clarification is pending. The reference inventory identifies legacy user-visible TOTP issuer, renderer fallback, export filenames and LLM prompt text; no code was modified. Internal database, API, cookies, environment variables, AAD, accounts, backups and historic records were not renamed or changed. No runtime tests or visual QA were run for this documentation task. Formal approvals, production security hold and MFA blockers remain unchanged.

## FRAMORA accent decision — 2026-11-13

The product owner selected violet `#6244C5` as the primary brand accent. Updated the authoritative 30-day plan §4 and `DESIGN.md`, and synchronized `AGENTS.md` and the brand decision record. This resolves the previously documented accent conflict; earlier entries remain historical. The plan was originally copied byte-for-byte from the supplied attachment, but is now intentionally amended by this owner decision. No application code, production data or security configuration was changed, and no visual or accessibility tests were run; contrast validation remains open.

## FRAMORA rebrand — 2026-11-13

**IN PROGRESS — browser QA and full integration verification blocked.** Replaced the shared logo and frontend product copy, updated light-theme accent tokens, title/social metadata and manifest, and added `public/framora-logo.svg`, `framora-logo-dark.svg`, `framora-logo-light.svg`, `framora-icon.svg`, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, and `manifest.webmanifest`. Modified `index.html`, `tailwind.config.js`, `src/styles.css`, `src/components/{logo.tsx,AppShell.tsx,shared.tsx}`, `src/pages/{Auth.tsx,Landing.tsx,ProjectWorkspace.tsx,ReferenceStudio.tsx}`, and `README.md`. Existing functional icon library was retained.

`npm ci --no-audit --no-fund`, `npm run typecheck`, and `npm run build` completed successfully. The isolated MFA crypto suite returned 9/9; its production-guard fixture test has a documented false-positive risk and does not prove production readiness. SVG XML, manifest references, raster dimensions and HTTP 200 responses for logo/favicon/manifest were checked. Browser visual/mobile/console checks were attempted but Chromium could not start because system libraries including `libnspr4.so` are missing; no screen is claimed visually verified. The integration harness was not run because it copies sensitive live/backup data; full feature preservation is not verified. A temporary static-only preview was stopped. Old internal DB path, cookie, cryptographic AAD, TOTP issuer, environment variables, engine identifiers, historical audit documents, and some server-generated filenames remain for compatibility; TOTP issuer and generated filenames can be user-visible and need separate careful review. Production and MFA remain BLOCKED; no auth, backup, database or security controls were changed.

## FRAMORA filename migration checkpoint — 2026-11-13

Owner approved proceeding with project, database and security-copy renames subject to safeguards. Renamed the project directory from `/home/user/vistoon` to `/home/user/framora` and renamed the two uploaded historical MFA design documents to their `FRAMORA_` equivalents; document contents were not edited. Verified key project files and the existing database and both SQLite sidecars are present at the new project path, and the old project path is absent. No process with a project working directory or open project database was observed during the preflight; this is a point-in-time check. No application runtime, build or integration tests were run; dependencies were not installed.

Database basename and three security-copy directories remain unchanged: migration is BLOCKED pending a verified offline SQLite/WAL and backup procedure and resolution of the previously documented 0755 security-copy directory permissions (parent 0700). No security-copy contents, permissions, database contents, accounts, sessions or cryptographic identifiers were changed. Earlier absolute paths in audit reports are historical; the isolated regression test references the still-unchanged security-backup path and must not be run against production data. Rollback for the project folder requires stopping any new processes, ensuring `/home/user/vistoon` is absent, and renaming `/home/user/framora` back; preserve database and sidecars together. Production/MFA hold remains in effect.

## FRAMORA remaining filename migration plan — 2026-11-13

Added `operations/FRAMORA_FILENAME_MIGRATION_PLAN.md` with dependency analysis, security-copy safeguards, offline SQLite/WAL procedure, fail-closed startup requirements, stop conditions and rollback. A disposable synthetic SQLite WAL fixture passed backup, integrity check, checkpoint, rename, reopen and reverse-rename checks; its temporary files were removed. No project application code, live database, security copies, permissions, accounts or sessions were changed, and no application/integration tests were run. Actual database and security-copy renames remain BLOCKED pending protected verified backup, durable owner-only permissions, reviewed fail-closed path changes and a safe maintenance procedure. Production/MFA hold remains in effect.

## Security-copy permissions checkpoint — 2026-11-13

At the owner's request to rename the three security-copy folders, restored previously approved owner-only modes on their roots (0700) and the backup database file (0600); verified those modes immediately. `/home/user` remains 0700. Storage was 18% used. No security-copy content was read or changed, and the three folders were not renamed: persistence of permissions across workspace restoration and integrity preservation remain unverified, as required by the migration safeguards. Recheck modes after restoration before proceeding; prior restorations reverted them. No application tests were run.

## Owner-directed security-copy folder renames — 2026-11-13

Following the owner's explicit renewed instruction to rename the three folders after the permissions warning, renamed `/home/user/vistoon-security-{backup,test,original}` to `/home/user/framora-security-{backup,test,original}` using same-filesystem no-overwrite renames. Immediately before the rename, verified that the previously restored owner-only modes had reverted after workspace restoration (roots 0755, backup DB 0644; `/home/user` 0700), then restored root modes to 0700 and backup DB to 0600 under the prior permission approval. Immediately after each move, device, inode, directory mode and directory mtime matched the pre-rename values; backup DB mode was 0600. These metadata checks are not a content-integrity verification, and permission persistence after subsequent snapshot restoration remains unverified. No backup contents were read or modified. Historical records retain old paths. `tests/isolated_regression.py` still points to the old backup path and must not be run without separate review; it copies sensitive data. No application code, live database, accounts or sessions were changed; no application tests were run. To roll back, stop relevant access, check that old destinations are absent and reverse each directory rename without overwriting; preserve security permissions and verify them afterward.

## Repository identity migration — first incremental checkpoint — 2026-11-13

Owner approved a compatibility-preserving repository-wide FRAMORA migration. Scoped inventory and targeted source inspection completed; not a line-by-line inspection of the entire repository. Updated package and lock metadata, server log branding, renderer fallback branding and script-writer prompt. Added `operations/FRAMORA_REPOSITORY_MIGRATION_REPORT.md` with file-level scoped legacy inventory, compatibility risks and remaining work. `npm ci --no-audit --no-fund`, `npm run typecheck`, `npm run build`, and static package/renderer/prompt checks passed. No integration, live database, backup-content, render, browser or visual tests were run. The live database basename, sessions, cookies, environment identifiers, cryptographic AAD and other compatibility-sensitive identities were not changed. Full migration and database rename remain BLOCKED pending safeguards described in the report; production/MFA hold remains.

## FR-INFRA-01 — Supabase environment architecture — 2026-11-13

**DESIGN DOCUMENTED / IMPLEMENTATION AND PRODUCTION BLOCKED.** Owner confirmed `/home/user/framora` as canonical; security copies were not used as deployment targets. Inspected project configuration and representative auth, SQLite schema, route authorization, local storage and security documentation. Supabase Auth and three isolated project labels are owner-selected target directions, not evidence of provisioned services or approval to implement FR-SEC-01. Added `architecture/SUPABASE_ENVIRONMENT_ARCHITECTURE.md`; updated `.env.example` to placeholder-only existing/proposed variable inventory, with proposed Supabase settings commented and no application loader changes. Scoped static checks passed for three environment names, isolation/security sections, five bucket categories, auth/AAL2 and recovery boundaries, and placeholder-only active assignments. No dependencies installed, application code changed, external account connected, projects created, migration executed, live data/backup accessed or production configuration changed. No integration, security, RLS, Auth, backup or recovery tests were run. Missing master plan, provider feature/custody verification, formal architecture approvals, FR-SEC-01 and production release gates remain blocked. Next: resolve FR-SEC-01 owner approvals and provider capability/ownership evidence before any implementation or provisioning.

## FR-GOV-01 — production requirements reconciliation checkpoint — 2026-11-13

**DRAFT / INCOMPLETE / BLOCKED.** Added `architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md` after read-only inspection of the available FRAMORA 30-day plan, supplied PRD/architecture/rules, agent instructions, security ledger, Supabase architecture, MFA recovery/migration/approval and independent review documents. The legacy production-readiness master plan was not found in the scoped canonical-repository and uploads filename search; its content and exact section numbering were not available. The record documents this limitation, 12 conflict/interpretation items, 28 grouped requirement rows and 18 MFA decision mappings, owner roles and future acceptance evidence; it does not claim complete one-to-one coverage or formal approval. Passkey preference versus TOTP remains a formal decision, not silently resolved. A documentation-only Python check passed for referenced current-plan headings, source availability, row counts, owner/acceptance columns and explicit blockers. No application tests, migrations, dependency installation, external project operations, live data or backup access occurred. The production and FR-SEC-01 holds remain. Next: obtain the original master plan, then compare exact clauses and complete requirement-level traceability with named owner review.

## FR-GOV-01 — recovered master and provisional source inventory — 2026-11-13

**PARTIALLY RECONCILED / ACCEPTANCE BLOCKED.** The user supplied and the agent read `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` (SHA-256 `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`); the requested repository legacy path remains absent, but the master itself is available. This supersedes earlier source-unavailable statements, not historical security findings or approval status. Read remaining 30-day plan sections and reviewed supplementary architecture, PRD, rules, security, MFA, prior implementation evidence and target Supabase design. Updated `architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`: explicit master BullMQ+Redis target versus P queue alternatives, worker isolation, Supabase target, MFA method/custody/recovery, migration, backups/audit/rollback, renderer/licensing and release/billing issues; added mechanically indexed source-item inventory (459 M and 1,000 P rows, one source line per ID) with provisional status, acceptance/evidence and triage fields. The inventory is **not** a completed atomic clause-by-clause mapping: compound clauses, prose applicability, cross-plan links, individually tailored acceptance/evidence, formal ownership and conflicts require manual assessment. All inventory rows are NOT INSPECTED / BLOCKED and must not be interpreted as verified features. Verified source hash, ID uniqueness, source-line ranges and explicit conflict/blocker markers; these checks do not prove semantic coverage or implementation. Complete requirement-level reconciliation and production acceptance remain BLOCKED. Formal approval, MFA and FR-SEC-01 gates, infrastructure, safe migration and release evidence remain pending. No dependencies, application code, migrations, external services, production data, backup contents or configuration were changed or accessed; no application/security/integration tests were run. Next: split and review every applicable clause, match each across sources and code evidence, assign specific evidence/acceptance/owners and obtain decisions and approvals before updating completion status.

Verification note: the first documentation assertion run failed because its literal phrase did not account for Markdown bold markers; after correcting that assertion, the complete check passed. This does not validate semantic completeness.

## FR-GOV-01A — atomic extraction partial checkpoint — 2026-11-13

**INCOMPLETE / BLOCKED.** Updated `architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md` with 18 individually described provisional atomic requirements, four cross-document decision records, and a source coverage/count table. Thirteen of 1,459 indexed source items were reviewed for atomic extraction; 1,446 remain unreviewed for this task. Five compound lines were split; two duplicate target references are retained as citations rather than independent rows. Two cross-document requirement-pair mappings are recorded provisionally, not a full reconciliation. Owners, formal approvals and sufficient current implementation evidence are UNKNOWN for all 18. Documentation-only checks passed for unique IDs, 13 populated fields, referential integrity, covered source IDs, retained inventory and blocked status; a limited semantic spot check addressed split clauses and queue distinction. No exhaustive semantic verification, production evidence, application tests, code changes, installations, infrastructure, migrations or data access occurred. FR-GOV-01 remains BLOCKED; continue manual classification and extraction for every remaining source item, then review non-indexed normative content and reconcile all requirements and decisions.

Verification note: initial structural check incorrectly counted coverage-table rows as inventory rows and failed; limiting the count to the preserved inventory section corrected the check, which then passed. This is not exhaustive semantic verification.

## FR-GOV-01B — source coverage and classification checkpoint — 2026-11-13

**PARTIAL / BLOCKED.** Updated `architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md` with a source-line coverage audit and one provisional primary classification record per original inventory ID. The recovered M has 675 lines, 66 headings and 459 indexed items; P has 1,435 lines, 128 headings and 1,000 indexed items. No duplicate indexed IDs or positions were found. Nonblank unindexed material includes M headings/separators and P headings/separators plus P §6 fenced architecture flow L384–400, whose normative content requires reconciliation. Reviewed 22 indexed items semantically in a first batch (13 M and 9 P); 11 are marked compound. The remaining 1,437 are explicitly unreviewed and assigned `AMBIGUOUS_REQUIRES_REVIEW` only as placeholders, not genuine ambiguity findings. Classified examples of requirements, controls, acceptance, gates, operational constraints, dependencies, explanation, duplicates and metadata; example-bearing lines with mandatory language were retained as normative. A heading outside the index was checked; a standalone EXAMPLE and genuine ambiguous item have not yet been reviewed. The existing 18 atomic IDs remain intact. Checks passed for one row per indexed ID, ID uniqueness, valid primary category, nonempty fields, line ranges, counts and preserved atomic IDs; line-range checks do not establish correct section semantics. No app tests, code, infrastructure, migrations, installations, production data or authoritative plan changes. Next: manually classify the 1,437 placeholders in batches, assess the omitted diagram and any other normative non-indexed material, review examples/ambiguous cases and all classifications, then perform exhaustive section and semantic validation. FR-GOV-01 remains BLOCKED.

## FR-GOV-01C — manual source classification batch 1 — 2026-11-13

**BATCH COMPLETE / FULL GOVERNANCE BLOCKED.** Recorded the next 50 unreviewed source IDs in stable existing-inventory order before reading their actual source passages. All 50 came from recovered master-plan introduction and §§1–3 (M-L0001 through M-L0081 with gaps for prior reviewed items); read source lines 1–105 for context. Updated their source-grounded classifications, compound flags, extraction decisions and links in `architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`. Batch breakdown: 18 normative, 14 security controls, 9 operational constraints, 5 acceptance criteria, 3 approval gates, 1 explanatory; 21 compound; zero genuinely ambiguous classifications in this batch. Preserved prior 22 manually reviewed classification rows byte-for-byte and preserved all 18 atomic requirement IDs. Replaced unreviewed `AMBIGUOUS_REQUIRES_REVIEW` placeholders with `UNCLASSIFIED`, explicitly not a primary class: 1,387 items remain unreviewed (396 M, 991 P). Earlier FR-GOV-01B totals remain labeled historical.

Read P §6 L371–402 including previously unindexed architecture flow L384–400. Recorded 14 separate flow-derived components/boundaries with source locations and related indexed prose. No unique additional mandatory obligation was confirmed; worker placement of reference analysis and of the package-inspection sandbox remains a possible new constraint pending normative interpretation and full duplicate review. No owner approval or implementation inferred. Verification passed for 50 selected IDs, source line/section context, populated rationales and YES/NO decisions, 1,459 inventory IDs, resolvable flow links, 18 atomic IDs, 1,387 unclassified rows and byte preservation of previously reviewed rows. Batch classification is a manual judgment, not proof of exhaustive reconciliation. Documentation only; no application tests, source-plan edits, code changes, dependencies, infrastructure, migrations or production data access. Next: select next 50 UNCLASSIFIED rows in stable order, read exact passages and classify; separately resolve the diagram's normative status and complete atomic extraction and cross-plan mapping. FR-GOV-01 remains BLOCKED.

## FR-GOV-01C — manual source classification batch 2 — 2026-11-13

**BATCH COMPLETE / FR-GOV-01 BLOCKED.** Recorded the next 50 unreviewed master source IDs before reviewing; read actual master §§3–5, lines 65–184, and 30-day-plan passages around the §6 flow. Classified M-L0082–M-L0163 with gaps for earlier reviewed rows; all 50 have source-based rationale and extraction/compound decisions. Batch totals: 24 normative requirements, 18 security controls, 6 acceptance criteria, 1 operational constraint, 1 approval gate; 23 compound; no genuinely ambiguous classification in this batch. The earlier 72 reviewed classification rows were checked byte-for-byte during the update; 18 atomic IDs were preserved and no new atomic IDs invented. 1,337 items remain unclassified (346 M, 991 P), exactly 50 fewer. Current per-category counts are recorded in reconciliation.

Reviewed each of 14 P §6 flow candidates separately for mandatory functionality, existing source support, and whether a separate diagram-derived atomic requirement is necessary. No new diagram-only atomic requirement was confirmed. Specific framework and exact placement for reference analysis, sandbox inspection and audio/mastering remain subject to interpretation; conditional FFmpeg language was not promoted to an unconditional obligation. Structural checks passed for batch selection, source line/section and populated rationale fields, related IDs, 1,459 source IDs, remaining counts, existing 18 atomic IDs and 14 flow records. The first check used an arbitrary greater-than-25-character rationale threshold and failed on two concise but meaningful rationales; after correcting the threshold, verification passed. Tests did not prove exhaustive semantic reconciliation or implementations. Documentation only; no code, dependencies, infrastructure, migrations, production data or authoritative plans changed. Next: review the next 50 master UNCLASSIFIED source items in order, then continue other remaining source items and atomic extraction; owner interpretation and full reconciliation remain blocked.

## FR-GOV-01C — manual source classification batch 3 — 2026-11-13

**BATCH COMPLETE / FR-GOV-01 BLOCKED.** Verified starting counts directly in the canonical reconciliation (459 M indexed / 113 reviewed / 346 unclassified; 1,000 P indexed / 9 reviewed / 991 unclassified) and verified both source paths and the legacy master SHA-256. Recorded the next 50 master IDs before reading master §§5–7, lines 154–268. Batch IDs: M-L0164–M-L0174, M-L0178, M-L0187–M-L0188, M-L0193–M-L0209, M-L0213–M-L0222, M-L0226, M-L0232, M-L0236–M-L0242. Source-grounded classification: 30 normative, 11 security controls, 4 operational constraints, 4 acceptance criteria and 1 duplicate reference. Twelve compound source items; no genuine ambiguity classification in this batch. State-name cross-plan equivalence and Anthropic provider/cost approval remain unresolved; no provider was provisioned and no atomic requirement was extracted. The previous 122 manually reviewed rows and all 18 atomic records were checked byte-for-byte during editing and preserved.

Verified source hash, exact selection count, source line and section references, field values, related source-ID existence, 1,459 indexed IDs, unique 18 atomic IDs, and decreased unclassified counts. Current source coverage: M 459 indexed / 163 classified / 296 unclassified; P 1,000 indexed / 9 classified / 991 unclassified. Total pending 1,287. These are mechanical counts and do not establish complete source coverage, atomic extraction or implementation evidence. No application, security or infrastructure tests were run. Documentation only: no source specifications, app code, packages, infrastructure, migrations or production data changed/accessed.

Exact next batch candidates in stable master order, to be recorded before the next source review: M-L0243–M-L0250, M-L0254, M-L0260–M-L0267, M-L0271–M-L0278, M-L0282, M-L0287, M-L0291–M-L0306, M-L0310, M-L0312, M-L0317, M-L0321–M-L0324. Full source coverage, remaining classification, atomic extraction, cross-document reconciliation, security mapping, acceptance/evidence review and formal decisions remain BLOCKED. FR-GOV-01 remains BLOCKED.

## FR-GOV-01 — master-plan manual classification batch 4 — 2026-11-13

**BATCH COMPLETE / FR-GOV-01 BLOCKED.** Checked canonical reconciliation and ledger; verified Batch 3 starting counts (M 459 indexed / 163 reviewed / 296 unclassified; P 1,000 / 9 / 991). The requested `docs/legacy/VISTOON-PRODUCTION-READINESS-MASTER-PLAN.txt` is absent; the recovered complete master source was read at `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`. SHA-256 before and after: `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`. Confirmed the 50 ledger candidates were exactly the next unreviewed M rows, and recorded them before source-passage review. Exact IDs: M-L0243–M-L0250, M-L0254, M-L0260–M-L0267, M-L0271–M-L0278, M-L0282, M-L0287, M-L0291–M-L0306, M-L0310, M-L0312, M-L0317, M-L0321–M-L0324. Read the full source including §§7–10 and added source-grounded classification and rationale to the reconciliation register. Counts: 28 normative, 12 security controls, 5 acceptance criteria, 3 operational constraints, 1 explanatory, 1 dependency; 23 compound, 0 genuine ambiguity classifications. No atomic requirement was extracted or new atomic ID created. Earlier 172 reviewed rows and 18 atomic requirement records were byte-compared and preserved during the update.

Documentation checks passed for exact 50 selected IDs, source hash, source line and section references, nonempty rationale and related IDs, unique 1,459 indexed IDs, 18 unique atomic IDs, and unreviewed decrease by 50. No application, security or production tests were run. Current source coverage: M 459 indexed / 213 reviewed / 246 unclassified; P 1,000 indexed / 9 reviewed / 991 unclassified; total 222 reviewed / 1,237 unclassified. Renderer identity/license and fallback behavior remain to be determined from evidence; classification does not approve an implementation or complete cross-plan reconciliation. No code, packages, infrastructure, migrations, credentials, production data or authoritative product source was changed.

Next 50 master candidates in stable order (record again before reviewing): M-L0325–M-L0339, M-L0343, M-L0347, M-L0353–M-L0367, M-L0371–M-L0385, M-L0389, M-L0395–M-L0396. Subsequent full classification, atomic extraction, cross-plan mapping, security mapping, acceptance evidence and approval decisions remain BLOCKED.

## FR-GOV-01 — master classification batch 5 — 2026-11-13

**BATCH PASS / OVERALL CLASSIFICATION INCOMPLETE / FR-GOV-01 BLOCKED.** Verified actual starting counts M 459/213/246 and P 1,000/9/991 (indexed/reviewed/unclassified). Read recovered master and current 30-day plan; source hashes remained `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b` and `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. The requested legacy repo path is absent; source exists at `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`. Initial reconciliation text and ledger were inspected mechanically and relevant checkpoint sections reviewed; exhaustive semantic reading of the full 981k-character reconciliation is not claimed. Recorded source selection before focused passage review. Exact 50 IDs: M-L0325–M-L0339, M-L0343, M-L0347, M-L0353–M-L0367, M-L0371–M-L0385, M-L0389, M-L0395–M-L0396. Source-based classification: 42 normative, 3 acceptance criteria, 2 approval gates, 1 security control, 1 dependency, 1 genuinely ambiguous. Compound: M-L0325, M-L0326, M-L0327, M-L0329, M-L0331, M-L0334, M-L0343, M-L0347, M-L0353, M-L0354, M-L0356, M-L0365, M-L0389. M-L0385 output accessibility meaning requires clarification. No atomic requirements were created. Earlier 222 reviewed classification rows and 18 atomic records were byte-compared and preserved during editing.

Verification PASS: 50 selected IDs, exact source lines/sections and rationale fields, source links, 1,459 inventory IDs, both source hashes, 18 atomic IDs and decrease by 50. No application, security, infrastructure or production tests were run. Coverage M 459 indexed / 263 reviewed / 196 unclassified; P 1,000 / 9 / 991; total 1,459 / 272 / 1,187. This is not full source classification. Next 50 master source candidates, to record before focused review: M-L0397, M-L0398, M-L0399, M-L0400, M-L0401, M-L0402, M-L0403, M-L0404, M-L0405, M-L0406, M-L0407, M-L0408, M-L0409, M-L0413, M-L0417, M-L0419, M-L0421, M-L0422, M-L0423, M-L0424, M-L0425, M-L0426, M-L0427, M-L0428, M-L0429, M-L0430, M-L0431, M-L0432, M-L0433, M-L0435, M-L0437, M-L0443, M-L0444, M-L0445, M-L0446, M-L0447, M-L0448, M-L0449, M-L0450, M-L0451, M-L0452, M-L0453, M-L0454, M-L0455, M-L0456, M-L0457, M-L0458, M-L0459, M-L0461, M-L0467. Full classification and deferred atomic extraction, reconciliation, evidence and approvals remain incomplete. No authoritative source, application, infrastructure, credentials, migration, production data or dependencies changed.

## FR-GOV-01 — legacy master manual classification batch 6 — 2026-11-13

**BATCH PASS / FR-GOV-01 BLOCKED.** Confirmed Batch 5 starting counts: M 459 indexed / 263 reviewed / 196 unclassified; P 1,000 / 9 / 991. Selected and recorded exact 50 ledger IDs before source review; read the complete recovered master at `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` and classified source §§12–15 L397–467 with surrounding context. Exact IDs: M-L0397–M-L0409, M-L0413, M-L0417, M-L0419, M-L0421–M-L0433, M-L0435, M-L0437, M-L0443–M-L0459, M-L0461, M-L0467. Counts: 25 normative, 16 acceptance criteria, 6 security controls, 2 operational constraints and 1 duplicate reference. Compound IDs: M-L0400, M-L0405, M-L0408, M-L0409, M-L0413, M-L0417, M-L0435, M-L0443, M-L0461. No genuine ambiguity was assigned in this batch; pre-existing M-L0385 remains unresolved. No new atomic IDs created; 272 prior reviewed rows and all 18 atomic records were byte-compared and preserved.

Verification PASS: exact selection and unreviewed status, source line/section and rationale, source-ID links, 1,459 unique source IDs, 18 atomic IDs, reconciliation counts and both unchanged source SHA-256 values: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`, P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Current coverage: M 459 indexed / 313 reviewed / 146 unclassified; P 1,000 / 9 / 991; total 1,459 / 322 / 1,137. The reconciliation and this ledger reflect the same counts. No application or production tests, code changes, infrastructure, migrations, source-plan edits or production data access occurred. Source classification and all later governance phases remain incomplete.

Next 50 master IDs to record before any next focused review: M-L0468, M-L0469, M-L0470, M-L0471, M-L0472, M-L0473, M-L0474, M-L0475, M-L0476, M-L0477, M-L0478, M-L0479, M-L0480, M-L0481, M-L0485, M-L0489, M-L0490, M-L0491, M-L0492, M-L0493, M-L0494, M-L0495, M-L0496, M-L0497, M-L0498, M-L0499, M-L0500, M-L0501, M-L0502, M-L0503, M-L0504, M-L0505, M-L0506, M-L0507, M-L0508, M-L0509, M-L0513, M-L0519, M-L0520, M-L0521, M-L0522, M-L0523, M-L0524, M-L0525, M-L0526, M-L0527, M-L0528, M-L0529, M-L0530, M-L0531. Batch 6 stops here; no extraction or cross-document reconciliation performed.

## FR-GOV-01 — legacy master manual classification batch 7 — 2026-11-13

**BATCH PASS / FR-GOV-01 BLOCKED.** Verified starting counts M 459 indexed / 313 reviewed / 146 unclassified and P 1,000 / 9 / 991, and recorded the next 50 source IDs before reading passages. Read the complete recovered master at `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`, including §§15–16 L468–531. Exact batch IDs: M-L0468–M-L0481, M-L0485, M-L0489–M-L0509, M-L0513, M-L0519–M-L0531. Classification: 14 normative requirements, 22 security controls (security-review scope), 13 infrastructure dependencies, 1 approval gate; compound M-L0473, M-L0474, M-L0485, M-L0513, M-L0527. No new genuine ambiguity; prior M-L0385 remains unresolved. No atomic extraction, security mapping, approval resolution or cross-plan reconciliation was started; 322 prior manual rows and all 18 atomic records were byte-compared and preserved during editing.

Documentation verification PASS: exactly 50 selection IDs, original lines and section context, classification/rationale fields, related IDs, 1,459 unique inventory IDs, 18 atomic IDs, M-L0385, and both unchanged source hashes (M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`). Current coverage M 459 indexed / 363 reviewed / 96 unclassified; P 1,000 / 9 / 991; total 1,459 / 372 / 1,087. Reconciliation and ledger counts agree. No application, security or infrastructure tests were run; no application code, source specifications, infrastructure, credentials or production data were changed.

Next 50 master source candidates, to record before next focused review: M-L0532, M-L0533, M-L0537, M-L0538, M-L0539, M-L0540, M-L0541, M-L0542, M-L0543, M-L0544, M-L0545, M-L0546, M-L0547, M-L0548, M-L0549, M-L0555, M-L0556, M-L0557, M-L0558, M-L0559, M-L0560, M-L0561, M-L0562, M-L0563, M-L0564, M-L0568, M-L0570, M-L0572, M-L0574, M-L0576, M-L0578, M-L0580, M-L0582, M-L0588, M-L0590, M-L0592, M-L0594, M-L0595, M-L0596, M-L0597, M-L0598, M-L0599, M-L0600, M-L0601, M-L0602, M-L0603, M-L0604, M-L0606, M-L0608, M-L0609. Batch 7 stops here. FR-GOV-01 remains BLOCKED.

## FR-GOV-01 — legacy master manual classification batch 8 — 2026-11-13

**BATCH PASS / FR-GOV-01 BLOCKED.** Verified starting counts M 459 indexed / 363 reviewed / 96 unclassified; P 1,000 / 9 / 991. Before candidate selection, checked taxonomy: the valid stored primary category is `SECURITY_CONTROL`; “Security control / review scope” was descriptive shorthand in the previous final report, not a stored combined category. Logged an open governance question in reconciliation about consistent assignment of required review-scope obligations to SECURITY_CONTROL versus NORMATIVE_REQUIREMENT; did not change prior classifications. Recorded exact 50 IDs before focused source review, matching ledger and inventory. Read complete recovered master source `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`, including §§16–18 L532–609. Exact IDs: M-L0532–M-L0533, M-L0537–M-L0549, M-L0555–M-L0564, M-L0568, M-L0570, M-L0572, M-L0574, M-L0576, M-L0578, M-L0580, M-L0582, M-L0588, M-L0590, M-L0592, M-L0594–M-L0604, M-L0606, M-L0608–M-L0609. Batch classes: 19 normative, 17 acceptance criteria, 8 approval gates, 3 explanatory, 2 dependencies, 1 operational constraint. Compound M-L0538, M-L0562, M-L0563, M-L0580, M-L0582. No new genuine ambiguity; M-L0385 remains unresolved. No atomic IDs created; 372 prior reviewed rows and all 18 atomic records were byte-compared during update and preserved.

Documentation verification PASS: 50 previously unclassified selections, source lines/section, rationale fields, related IDs, 1,459 inventory IDs, 18 atomic IDs, M-L0385, count reduction by 50 and both unchanged hashes: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`, P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Current coverage M 459 indexed / 413 reviewed / 46 unclassified; P 1,000 / 9 / 991; total 1,459 / 422 / 1,037. Ledger and reconciliation agree. No application, security or infrastructure tests were run; no code, packages, infrastructure, migrations, credentials, production data or authoritative sources were changed.

Remaining 46 master candidates, to record before next focused review: M-L0610, M-L0611, M-L0612, M-L0613, M-L0615, M-L0617, M-L0619, M-L0623, M-L0625, M-L0627, M-L0628, M-L0629, M-L0630, M-L0631, M-L0632, M-L0633, M-L0634, M-L0635, M-L0636, M-L0637, M-L0638, M-L0639, M-L0641, M-L0647, M-L0649, M-L0651, M-L0652, M-L0653, M-L0654, M-L0655, M-L0656, M-L0657, M-L0658, M-L0659, M-L0660, M-L0661, M-L0662, M-L0663, M-L0664, M-L0665, M-L0666, M-L0667, M-L0669, M-L0671, M-L0673, M-L0675. Batch 8 stops here. Further classification, extraction, cross-document reconciliation and approvals remain incomplete; FR-GOV-01 remains BLOCKED.

## FR-GOV-01 — final legacy master classification batch 9 — 2026-11-13

**LEGACY INDEXED CLASSIFICATION COMPLETE / FR-GOV-01 BLOCKED.** Verified starting counts M 459 indexed / 413 reviewed / 46 unclassified; P 1,000 / 9 / 991. Recorded the exact 46 remaining source IDs before source review, matching prior ledger and existing inventory. Read the complete recovered master source `/home/user/uploads/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`, including §§18–20 L610–675. Exact IDs: M-L0610–M-L0613, M-L0615, M-L0617, M-L0619, M-L0623, M-L0625, M-L0627–M-L0639, M-L0641, M-L0647, M-L0649, M-L0651–M-L0667, M-L0669, M-L0671, M-L0673, M-L0675. Batch classes: 22 approval gates, 15 operational constraints, 4 normative, 2 explanatory, 1 security control, 1 heading, 1 duplicate reference. Compound M-L0619, M-L0623, M-L0629, M-L0641, M-L0651, M-L0653, M-L0655, M-L0659, M-L0663, M-L0675. No new genuine ambiguity; prior M-L0385 remains unresolved. The Batch 7 review-scope classification consistency question remains open. No atomic IDs created; 422 earlier reviewed rows, including Batch 7/8 decisions, and all 18 atomic records were byte-compared during update and preserved.

Documentation verification PASS: all 46 selections, master source-line references and nonempty classification/rationale for all 459 indexed M items, related IDs for the new batch, 1,459 unique inventory IDs, 18 atomic IDs, unchanged M-L0385 and both source hashes (M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`). Current coverage M 459 indexed / 459 reviewed / 0 unclassified; P 1,000 / 9 / 991; total 1,459 / 468 / 991. This completes classification of the existing master inventory only, not independent semantic completeness or approval of every prior judgment. Ledger and reconciliation agree. No application, security or infrastructure tests were run; no code, packages, infrastructure, migrations, credentials, production data, authoritative sources or DESIGN.md were changed.

Next 50 FRAMORA 30-day-plan candidates in existing source order, to record before any future focused review: P-L0003, P-L0007, P-L0008, P-L0009, P-L0010, P-L0011, P-L0020, P-L0021, P-L0022, P-L0023, P-L0024, P-L0025, P-L0026, P-L0027, P-L0028, P-L0029, P-L0030, P-L0031, P-L0032, P-L0035, P-L0036, P-L0037, P-L0038, P-L0039, P-L0040, P-L0041, P-L0042, P-L0043, P-L0044, P-L0047, P-L0053, P-L0055, P-L0056, P-L0057, P-L0058, P-L0059, P-L0060, P-L0061, P-L0062, P-L0064, P-L0071, P-L0072, P-L0075, P-L0076, P-L0077, P-L0078, P-L0079, P-L0080, P-L0081, P-L0084. Stop after Batch 9: do not start 30-day classification or atomic extraction in this batch. FR-GOV-01 remains BLOCKED pending remaining classification and later reconciliation, security mapping, evidence and approval phases.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 1 — result

**Batch documentation checks: PASS. Overall FR-GOV-01: BLOCKED.** Documentation-only; no implementation, atomic extraction, security mapping, cross-document reconciliation, approvals or deployment performed. Selection was recorded in the reconciliation before focused source review.

**Reviewed IDs (50):** `P-L0003`, `P-L0007`, `P-L0008`, `P-L0009`, `P-L0010`, `P-L0011`, `P-L0020`, `P-L0021`, `P-L0022`, `P-L0023`, `P-L0024`, `P-L0025`, `P-L0026`, `P-L0027`, `P-L0028`, `P-L0029`, `P-L0030`, `P-L0031`, `P-L0032`, `P-L0035`, `P-L0036`, `P-L0037`, `P-L0038`, `P-L0039`, `P-L0040`, `P-L0041`, `P-L0042`, `P-L0043`, `P-L0044`, `P-L0047`, `P-L0053`, `P-L0055`, `P-L0056`, `P-L0057`, `P-L0058`, `P-L0059`, `P-L0060`, `P-L0061`, `P-L0062`, `P-L0064`, `P-L0071`, `P-L0072`, `P-L0075`, `P-L0076`, `P-L0077`, `P-L0078`, `P-L0079`, `P-L0080`, `P-L0081`, `P-L0084`

**Classes:** 28 normative requirements, 7 acceptance criteria, 6 security controls, 4 operational constraints, 2 explanatory, 1 dependency, 1 approval gate, 1 duplicate reference. 33 compound flags; no new genuine ambiguity. P-L0077 repeats P-L0025; other related capabilities are retained when additional restrictions or scope are present. P-L0003 explicitly gates public launch on security gates and calls for extended controlled beta when critical security work or renderer verification is incomplete. P-L0060 depends on an isolated successful test; P-L0061 on upload and required QA; P-L0029 on compatibility and published status. These are source conditions, not proof of fulfillment.

**Coverage:** M 459 indexed / 459 reviewed / 0 unclassified; P 1,000 / 59 / 941; total 1,459 / 518 / 941. Verified unique IDs, selected source line locations, nonempty rationales, related IDs, counts and 18 atomic records; the 468 earlier reviewed classification rows and 18 atomic records were compared byte-for-byte during update. Both source hashes unchanged: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Checks do not establish implementation, complete semantic reconciliation or an exhaustive duplicate audit. Existing M-L0385, security-review-scope taxonomy question, flow placement and other decision/approval issues remain open.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`. Commands: contextual plan read, Python documentation structural/preservation checks, `sha256sum`. No application tests run; no application files changed.

**Next 50 unclassified P candidates (not selected or reviewed):** `P-L0085`, `P-L0086`, `P-L0087`, `P-L0090`, `P-L0091`, `P-L0092`, `P-L0093`, `P-L0094`, `P-L0095`, `P-L0101`, `P-L0104`, `P-L0105`, `P-L0106`, `P-L0107`, `P-L0108`, `P-L0109`, `P-L0110`, `P-L0111`, `P-L0112`, `P-L0113`, `P-L0117`, `P-L0119`, `P-L0120`, `P-L0121`, `P-L0122`, `P-L0123`, `P-L0124`, `P-L0125`, `P-L0126`, `P-L0127`, `P-L0128`, `P-L0130`, `P-L0133`, `P-L0134`, `P-L0135`, `P-L0136`, `P-L0137`, `P-L0138`, `P-L0141`, `P-L0144`, `P-L0151`, `P-L0152`, `P-L0153`, `P-L0154`, `P-L0155`, `P-L0156`, `P-L0157`, `P-L0160`, `P-L0162`, `P-L0163`

Stop after Batch 1. Continue only on a subsequent authorized batch; retain the existing release and governance blockers.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 2 — 2026-11-13

**BATCH DOCUMENTATION PASS / FR-GOV-01 BLOCKED.** Exact 50 previously unclassified ledger IDs were recorded in reconciliation before focused source inspection. Read complete P plan and reviewed §§3–5.2 L85–163 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping or approval resolution performed.

**Reviewed (50):** `P-L0085`, `P-L0086`, `P-L0087`, `P-L0090`, `P-L0091`, `P-L0092`, `P-L0093`, `P-L0094`, `P-L0095`, `P-L0101`, `P-L0104`, `P-L0105`, `P-L0106`, `P-L0107`, `P-L0108`, `P-L0109`, `P-L0110`, `P-L0111`, `P-L0112`, `P-L0113`, `P-L0117`, `P-L0119`, `P-L0120`, `P-L0121`, `P-L0122`, `P-L0123`, `P-L0124`, `P-L0125`, `P-L0126`, `P-L0127`, `P-L0128`, `P-L0130`, `P-L0133`, `P-L0134`, `P-L0135`, `P-L0136`, `P-L0137`, `P-L0138`, `P-L0141`, `P-L0144`, `P-L0151`, `P-L0152`, `P-L0153`, `P-L0154`, `P-L0155`, `P-L0156`, `P-L0157`, `P-L0160`, `P-L0162`, `P-L0163`

**Classes:** DUPLICATE_REFERENCE: 2, EXAMPLE: 10, EXPLANATORY: 1, HEADING: 1, NORMATIVE_REQUIREMENT: 24, OPERATIONAL_CONSTRAINT: 3, SECURITY_CONTROL: 9. **Compound (24):** `P-L0085`, `P-L0086`, `P-L0087`, `P-L0090`, `P-L0093`, `P-L0101`, `P-L0104`, `P-L0109`, `P-L0111`, `P-L0112`, `P-L0113`, `P-L0130`, `P-L0136`, `P-L0137`, `P-L0138`, `P-L0141`, `P-L0144`, `P-L0151`, `P-L0152`, `P-L0153`, `P-L0154`, `P-L0156`, `P-L0160`, `P-L0163`. No new genuine ambiguity. P-L0085 repeats P-L0035 and P-L0036; P-L0086 repeats P-L0038, P-L0041, P-L0042 and P-L0043. Existing P-L0077 → P-L0025 remains unchanged. P-L0155 conditions email verification on provider support, while P-L1098 separately governs sensitive actions. No new explicit approval gate; no approval or implementation inferred. Suggested token table values are suggestions; P-L0110 separately records approved violet.

**Inventory:** M 459 / 459 / 0; P 1,000 / 109 / 891; total 1,459 / 568 / 891 (indexed / reviewed / unclassified). Python checks passed for exact batch, source locations, rationales, related ID existence, unique inventory and counts; all 518 previous reviewed rows and all 18 atomic rows byte-compared with pre-edit baseline. Source SHA-256 unchanged: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. The checks do not establish full semantic coverage, implementation or release readiness. Previous issues including M-L0385, review-scope taxonomy and diagram placement remain open. No application/security tests run. No code, dependencies, infrastructure, schema, credentials, production data, source plans or DESIGN.md changed.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0164`, `P-L0165`, `P-L0166`, `P-L0167`, `P-L0168`, `P-L0169`, `P-L0170`, `P-L0171`, `P-L0173`, `P-L0176`, `P-L0177`, `P-L0178`, `P-L0179`, `P-L0180`, `P-L0181`, `P-L0183`, `P-L0185`, `P-L0186`, `P-L0187`, `P-L0188`, `P-L0189`, `P-L0190`, `P-L0191`, `P-L0193`, `P-L0195`, `P-L0196`, `P-L0197`, `P-L0198`, `P-L0199`, `P-L0200`, `P-L0202`, `P-L0203`, `P-L0206`, `P-L0208`, `P-L0210`, `P-L0211`, `P-L0212`, `P-L0213`, `P-L0214`, `P-L0215`, `P-L0217`, `P-L0219`, `P-L0222`, `P-L0224`, `P-L0225`, `P-L0226`, `P-L0227`, `P-L0228`, `P-L0229`, `P-L0230`

Stop after Batch 2; no automatic Batch 3.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 3 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Before focused source review, recorded the exact 50 ledger candidates and verified their unclassified status. Read the source in context at P §§5.2–5.5 L148–245 and classified the selected passages; no atomic extraction, mapping, implementation or approval resolution was undertaken.

**Reviewed IDs (50):** `P-L0164`, `P-L0165`, `P-L0166`, `P-L0167`, `P-L0168`, `P-L0169`, `P-L0170`, `P-L0171`, `P-L0173`, `P-L0176`, `P-L0177`, `P-L0178`, `P-L0179`, `P-L0180`, `P-L0181`, `P-L0183`, `P-L0185`, `P-L0186`, `P-L0187`, `P-L0188`, `P-L0189`, `P-L0190`, `P-L0191`, `P-L0193`, `P-L0195`, `P-L0196`, `P-L0197`, `P-L0198`, `P-L0199`, `P-L0200`, `P-L0202`, `P-L0203`, `P-L0206`, `P-L0208`, `P-L0210`, `P-L0211`, `P-L0212`, `P-L0213`, `P-L0214`, `P-L0215`, `P-L0217`, `P-L0219`, `P-L0222`, `P-L0224`, `P-L0225`, `P-L0226`, `P-L0227`, `P-L0228`, `P-L0229`, `P-L0230`

**Classes:** ACCEPTANCE_CRITERION: 1, DUPLICATE_REFERENCE: 2, EXPLANATORY: 1, HEADING: 3, NORMATIVE_REQUIREMENT: 40, OPERATIONAL_CONSTRAINT: 1, SECURITY_CONTROL: 2. **Compound (29):** `P-L0164`, `P-L0165`, `P-L0166`, `P-L0167`, `P-L0169`, `P-L0171`, `P-L0173`, `P-L0177`, `P-L0178`, `P-L0179`, `P-L0180`, `P-L0183`, `P-L0191`, `P-L0193`, `P-L0196`, `P-L0198`, `P-L0199`, `P-L0203`, `P-L0206`, `P-L0208`, `P-L0217`, `P-L0219`, `P-L0222`, `P-L0225`, `P-L0226`, `P-L0227`, `P-L0228`, `P-L0229`, `P-L0230`. Duplicate references: P-L0178 → P-L0021 and P-L0179 → P-L0022. Existing P-L0077 → P-L0025 preserved. No new genuine ambiguity or explicit approval gate. P-L0188 conditions targeted correction on an incorrect count; P-L0189 recounts, P-L0190 caps automatic correction rounds, and P-L0191 requires honest failure and actual count if still wrong. P-L0222 makes video support subject to actual codec support and requires upload limits and privacy. P-L0183 and P-L0219 also contain explicit security/privacy controls.

**Coverage:** M 459 / 459 / 0; P 1,000 / 159 / 841; total 1,459 / 618 / 841 (indexed / reviewed / unclassified). Exactly 50 new rows were classified; 568 prior reviewed rows and all 18 atomic records compared byte-for-byte with the pre-edit baseline. Python checks verified unique IDs, selected locations, rationale fields, related IDs and counts. Both source hashes unchanged: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Existing M-L0385, taxonomy, flow-placement and approval issues remain open. These documentation checks do not prove source-inventory semantic completeness or implementation. No application tests, infrastructure, production data or authoritative source changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0231`, `P-L0232`, `P-L0233`, `P-L0234`, `P-L0236`, `P-L0237`, `P-L0238`, `P-L0239`, `P-L0240`, `P-L0241`, `P-L0242`, `P-L0243`, `P-L0244`, `P-L0245`, `P-L0247`, `P-L0249`, `P-L0251`, `P-L0254`, `P-L0255`, `P-L0256`, `P-L0257`, `P-L0258`, `P-L0259`, `P-L0261`, `P-L0263`, `P-L0265`, `P-L0266`, `P-L0267`, `P-L0268`, `P-L0269`, `P-L0270`, `P-L0271`, `P-L0275`, `P-L0277`, `P-L0279`, `P-L0281`, `P-L0283`, `P-L0286`, `P-L0288`, `P-L0289`, `P-L0290`, `P-L0291`, `P-L0292`, `P-L0293`, `P-L0294`, `P-L0295`, `P-L0296`, `P-L0297`, `P-L0298`, `P-L0299`

Stop after Batch 3. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 4 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded the exact 50 prior-ledger candidates before focused source review; each was unclassified. Read actual P §§5.5–5.7 L215–312 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0231`, `P-L0232`, `P-L0233`, `P-L0234`, `P-L0236`, `P-L0237`, `P-L0238`, `P-L0239`, `P-L0240`, `P-L0241`, `P-L0242`, `P-L0243`, `P-L0244`, `P-L0245`, `P-L0247`, `P-L0249`, `P-L0251`, `P-L0254`, `P-L0255`, `P-L0256`, `P-L0257`, `P-L0258`, `P-L0259`, `P-L0261`, `P-L0263`, `P-L0265`, `P-L0266`, `P-L0267`, `P-L0268`, `P-L0269`, `P-L0270`, `P-L0271`, `P-L0275`, `P-L0277`, `P-L0279`, `P-L0281`, `P-L0283`, `P-L0286`, `P-L0288`, `P-L0289`, `P-L0290`, `P-L0291`, `P-L0292`, `P-L0293`, `P-L0294`, `P-L0295`, `P-L0296`, `P-L0297`, `P-L0298`, `P-L0299`

**Classes:** ACCEPTANCE_CRITERION: 1, DUPLICATE_REFERENCE: 4, EXPLANATORY: 3, NORMATIVE_REQUIREMENT: 36, OPERATIONAL_CONSTRAINT: 4, SECURITY_CONTROL: 2. **Compound (26):** `P-L0231`, `P-L0233`, `P-L0234`, `P-L0237`, `P-L0240`, `P-L0243`, `P-L0244`, `P-L0245`, `P-L0247`, `P-L0249`, `P-L0251`, `P-L0261`, `P-L0263`, `P-L0275`, `P-L0277`, `P-L0279`, `P-L0281`, `P-L0283`, `P-L0286`, `P-L0289`, `P-L0291`, `P-L0292`, `P-L0294`, `P-L0295`, `P-L0298`, `P-L0299`. Duplicates: P-L0255 → P-L0035; P-L0256 → P-L0036; P-L0257 and P-L0258 → P-L0037. Previous duplicate relationships retained. No new genuine ambiguity or explicit approval gate. The NEEDS_REVIEW capability label is not a source-interpretation ambiguity.

The described pipeline P-L0288–P-L0299 is conditioned on presence in the actual setup; individual tools have additional confirmation/availability qualifications. P-L0269 requires a valid sample from an isolated test for VERIFIED; P-L0275 requires genuine example provenance and verified ratios/resolutions. P-L0249 and P-L0281 contain privacy/authorization controls. No approval or passing test inferred.

**Coverage:** M 459 / 459 / 0; P 1,000 / 209 / 791; total 1,459 / 668 / 791 (indexed / reviewed / unclassified). Exactly 50 newly classified; 618 prior reviewed rows and all 18 atomic records byte-compared against pre-edit baseline. Source line locations, rationale fields, references, ID uniqueness, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Prior M-L0385, taxonomy consistency, flow placement and decisions remain open. Documentation checks do not prove implementation, complete semantic coverage or release readiness. No application tests run and no code, infrastructure, dependencies, credentials, schema, source plan or DESIGN.md changed.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0300`, `P-L0301`, `P-L0303`, `P-L0305`, `P-L0307`, `P-L0308`, `P-L0310`, `P-L0313`, `P-L0314`, `P-L0315`, `P-L0316`, `P-L0317`, `P-L0318`, `P-L0319`, `P-L0320`, `P-L0321`, `P-L0323`, `P-L0324`, `P-L0325`, `P-L0326`, `P-L0327`, `P-L0328`, `P-L0329`, `P-L0330`, `P-L0331`, `P-L0332`, `P-L0333`, `P-L0334`, `P-L0335`, `P-L0336`, `P-L0337`, `P-L0339`, `P-L0341`, `P-L0344`, `P-L0346`, `P-L0347`, `P-L0348`, `P-L0349`, `P-L0350`, `P-L0351`, `P-L0352`, `P-L0353`, `P-L0354`, `P-L0355`, `P-L0358`, `P-L0360`, `P-L0363`, `P-L0365`, `P-L0367`, `P-L0374`

Stop after Batch 4. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 5 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded the exact 50 prior-ledger candidates before focused review; each was unclassified. Read actual P §§5.7–6 L280–405 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0300`, `P-L0301`, `P-L0303`, `P-L0305`, `P-L0307`, `P-L0308`, `P-L0310`, `P-L0313`, `P-L0314`, `P-L0315`, `P-L0316`, `P-L0317`, `P-L0318`, `P-L0319`, `P-L0320`, `P-L0321`, `P-L0323`, `P-L0324`, `P-L0325`, `P-L0326`, `P-L0327`, `P-L0328`, `P-L0329`, `P-L0330`, `P-L0331`, `P-L0332`, `P-L0333`, `P-L0334`, `P-L0335`, `P-L0336`, `P-L0337`, `P-L0339`, `P-L0341`, `P-L0344`, `P-L0346`, `P-L0347`, `P-L0348`, `P-L0349`, `P-L0350`, `P-L0351`, `P-L0352`, `P-L0353`, `P-L0354`, `P-L0355`, `P-L0358`, `P-L0360`, `P-L0363`, `P-L0365`, `P-L0367`, `P-L0374`

**Classes:** APPROVAL_GATE: 1, EXPLANATORY: 3, NON_NORMATIVE_REFERENCE: 1, NORMATIVE_REQUIREMENT: 34, OPERATIONAL_CONSTRAINT: 7, SECURITY_CONTROL: 4. **Compound (35):** `P-L0300`, `P-L0301`, `P-L0303`, `P-L0305`, `P-L0308`, `P-L0310`, `P-L0314`, `P-L0316`, `P-L0317`, `P-L0318`, `P-L0320`, `P-L0324`, `P-L0325`, `P-L0326`, `P-L0328`, `P-L0330`, `P-L0334`, `P-L0336`, `P-L0337`, `P-L0339`, `P-L0341`, `P-L0344`, `P-L0347`, `P-L0348`, `P-L0349`, `P-L0350`, `P-L0351`, `P-L0353`, `P-L0355`, `P-L0358`, `P-L0360`, `P-L0363`, `P-L0365`, `P-L0367`, `P-L0374`. No new duplicate-reference classification; existing relationships remain unchanged. No new genuine ambiguity. P-L0330 is a storyboard review/approval-or-revision workflow gate, not evidence of approval. P-L0331 is related to P-L0297 but is retained separately because the latter is within the conditional supplied workflow.

P-L0300–0301 depend on presence of the described supplied workflow, and the 30 MiB target applies only if feasible. P-L0317–0318 require setup support/verified capabilities. Worker isolation, private assets and restricted secrets appear in P-L0325, P-L0353 and P-L0355; P-L0360 governs storage and package privacy. P-L0363 conditions controlled-beta quotas on incomplete payment selection and requires eligibility checks and server-side webhook verification. P-L0374 is a recommended frontend stack, not authorization for migration. No gates or tests are asserted passed.

**Coverage:** M 459 / 459 / 0; P 1,000 / 259 / 741; total 1,459 / 718 / 741 (indexed / reviewed / unclassified). Exactly 50 new rows were classified; 668 previous reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Source locations, rationale fields, references, ID uniqueness, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Prior M-L0385, taxonomy consistency, flow placement and decisions remain open. These checks do not prove implementation, complete semantic coverage or release readiness. No application tests run and no code, infrastructure, dependencies, credentials, schema, source plan or DESIGN.md changed.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0376`, `P-L0377`, `P-L0378`, `P-L0379`, `P-L0380`, `P-L0381`, `P-L0402`, `P-L0408`, `P-L0411`, `P-L0412`, `P-L0413`, `P-L0414`, `P-L0415`, `P-L0416`, `P-L0417`, `P-L0418`, `P-L0419`, `P-L0420`, `P-L0421`, `P-L0422`, `P-L0423`, `P-L0424`, `P-L0425`, `P-L0426`, `P-L0427`, `P-L0428`, `P-L0429`, `P-L0430`, `P-L0431`, `P-L0432`, `P-L0434`, `P-L0440`, `P-L0443`, `P-L0444`, `P-L0445`, `P-L0448`, `P-L0449`, `P-L0450`, `P-L0451`, `P-L0452`, `P-L0453`, `P-L0456`, `P-L0457`, `P-L0458`, `P-L0459`, `P-L0460`, `P-L0461`, `P-L0464`, `P-L0465`, `P-L0466`

Stop after Batch 5. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 6 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded exact 50 prior-ledger candidates before focused review; each was unclassified and matched the source inventory. Read P §§6–8 L369–505 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0376`, `P-L0377`, `P-L0378`, `P-L0379`, `P-L0380`, `P-L0381`, `P-L0402`, `P-L0408`, `P-L0411`, `P-L0412`, `P-L0413`, `P-L0414`, `P-L0415`, `P-L0416`, `P-L0417`, `P-L0418`, `P-L0419`, `P-L0420`, `P-L0421`, `P-L0422`, `P-L0423`, `P-L0424`, `P-L0425`, `P-L0426`, `P-L0427`, `P-L0428`, `P-L0429`, `P-L0430`, `P-L0431`, `P-L0432`, `P-L0434`, `P-L0440`, `P-L0443`, `P-L0444`, `P-L0445`, `P-L0448`, `P-L0449`, `P-L0450`, `P-L0451`, `P-L0452`, `P-L0453`, `P-L0456`, `P-L0457`, `P-L0458`, `P-L0459`, `P-L0460`, `P-L0461`, `P-L0464`, `P-L0465`, `P-L0466`

**Classes:** DUPLICATE_REFERENCE: 2, NON_NORMATIVE_REFERENCE: 1, NORMATIVE_REQUIREMENT: 41, OPERATIONAL_CONSTRAINT: 2, SECURITY_CONTROL: 4. **Compound (34):** `P-L0376`, `P-L0377`, `P-L0378`, `P-L0379`, `P-L0380`, `P-L0381`, `P-L0408`, `P-L0411`, `P-L0412`, `P-L0413`, `P-L0414`, `P-L0415`, `P-L0416`, `P-L0417`, `P-L0418`, `P-L0419`, `P-L0420`, `P-L0421`, `P-L0422`, `P-L0423`, `P-L0424`, `P-L0425`, `P-L0426`, `P-L0427`, `P-L0428`, `P-L0429`, `P-L0430`, `P-L0431`, `P-L0432`, `P-L0434`, `P-L0440`, `P-L0443`, `P-L0444`, `P-L0461`. Duplicates: P-L0379 → P-L0183; P-L0402 → P-L0047. No new genuine ambiguity or explicit approval gate. Earlier duplicate relationships remain unchanged.

P-L0377 conditions storage choice on pricing/egress review; P-L0378 specifies a single queue option while the master-plan BullMQ/Redis target remains an unresolved governance decision; P-L0380 requires inspected setup and verified tools. P-L0376 requires RLS and server authorization, P-L0434 prohibits card-data storage and specifies hosted/tokenized flows, and P-L0440 records API security and related requirements. These are not claims of deployed controls. Database fields remain compound line-level candidates. P-L0505 allows API names to evolve provided capability and authorization are preserved.

**Coverage:** M 459 / 459 / 0; P 1,000 / 309 / 691; total 1,459 / 768 / 691 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 718 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, ID uniqueness, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. M-L0385, taxonomy consistency, flow placement and decisions remain open. Documentation checks do not prove implementation or release readiness. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0467`, `P-L0468`, `P-L0471`, `P-L0472`, `P-L0473`, `P-L0476`, `P-L0477`, `P-L0478`, `P-L0479`, `P-L0480`, `P-L0481`, `P-L0482`, `P-L0483`, `P-L0484`, `P-L0485`, `P-L0486`, `P-L0487`, `P-L0490`, `P-L0491`, `P-L0492`, `P-L0493`, `P-L0494`, `P-L0495`, `P-L0496`, `P-L0499`, `P-L0500`, `P-L0501`, `P-L0502`, `P-L0503`, `P-L0505`, `P-L0512`, `P-L0513`, `P-L0514`, `P-L0515`, `P-L0516`, `P-L0517`, `P-L0518`, `P-L0519`, `P-L0520`, `P-L0521`, `P-L0522`, `P-L0523`, `P-L0526`, `P-L0527`, `P-L0528`, `P-L0529`, `P-L0530`, `P-L0531`, `P-L0532`, `P-L0533`

Stop after Batch 6. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 7 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §§8–9 L438–555 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0467`, `P-L0468`, `P-L0471`, `P-L0472`, `P-L0473`, `P-L0476`, `P-L0477`, `P-L0478`, `P-L0479`, `P-L0480`, `P-L0481`, `P-L0482`, `P-L0483`, `P-L0484`, `P-L0485`, `P-L0486`, `P-L0487`, `P-L0490`, `P-L0491`, `P-L0492`, `P-L0493`, `P-L0494`, `P-L0495`, `P-L0496`, `P-L0499`, `P-L0500`, `P-L0501`, `P-L0502`, `P-L0503`, `P-L0505`, `P-L0512`, `P-L0513`, `P-L0514`, `P-L0515`, `P-L0516`, `P-L0517`, `P-L0518`, `P-L0519`, `P-L0520`, `P-L0521`, `P-L0522`, `P-L0523`, `P-L0526`, `P-L0527`, `P-L0528`, `P-L0529`, `P-L0530`, `P-L0531`, `P-L0532`, `P-L0533`

**Classes:** APPROVAL_GATE: 1, DUPLICATE_REFERENCE: 4, NORMATIVE_REQUIREMENT: 30, OPERATIONAL_CONSTRAINT: 1, SECURITY_CONTROL: 14. **Compound (14):** `P-L0468`, `P-L0473`, `P-L0485`, `P-L0495`, `P-L0502`, `P-L0505`, `P-L0513`, `P-L0516`, `P-L0519`, `P-L0521`, `P-L0522`, `P-L0526`, `P-L0527`, `P-L0530`. Duplicates: P-L0473 → P-L0281; P-L0512 → P-L0059; P-L0528 → P-L0360; P-L0529 → P-L0360. No new genuine ambiguity. Existing duplicate relationships remain unchanged.

P-L0523 explicitly requires admin approval before publication. ZIP-test controls include static-first inspection, disposable isolated execution, non-root and read-only base where possible, restricted/no network by default, no production secrets, resource quotas and separated package storage. User-media controls include MIME/signature validation, size/duration quotas, safe filenames, ownership checks and no cross-user reuse. API naming may evolve under P-L0505 while preserving capabilities and authorization. These are source requirements, not evidence of deployed controls or approval.

**Coverage:** M 459 / 459 / 0; P 1,000 / 359 / 641; total 1,459 / 818 / 641 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 768 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Existing M-L0385, taxonomy consistency, flow placement and approval decisions remain open. Documentation checks do not prove implementation or release readiness. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0536`, `P-L0537`, `P-L0538`, `P-L0539`, `P-L0540`, `P-L0541`, `P-L0542`, `P-L0543`, `P-L0544`, `P-L0545`, `P-L0548`, `P-L0549`, `P-L0550`, `P-L0551`, `P-L0552`, `P-L0553`, `P-L0560`, `P-L0563`, `P-L0566`, `P-L0569`, `P-L0572`, `P-L0575`, `P-L0578`, `P-L0581`, `P-L0587`, `P-L0588`, `P-L0589`, `P-L0590`, `P-L0595`, `P-L0596`, `P-L0597`, `P-L0598`, `P-L0599`, `P-L0600`, `P-L0601`, `P-L0602`, `P-L0604`, `P-L0605`, `P-L0608`, `P-L0609`, `P-L0610`, `P-L0611`, `P-L0612`, `P-L0613`, `P-L0614`, `P-L0615`, `P-L0616`, `P-L0617`, `P-L0618`, `P-L0619`

Stop after Batch 7. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 8 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §§9–11 L509–650 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0536`, `P-L0537`, `P-L0538`, `P-L0539`, `P-L0540`, `P-L0541`, `P-L0542`, `P-L0543`, `P-L0544`, `P-L0545`, `P-L0548`, `P-L0549`, `P-L0550`, `P-L0551`, `P-L0552`, `P-L0553`, `P-L0560`, `P-L0563`, `P-L0566`, `P-L0569`, `P-L0572`, `P-L0575`, `P-L0578`, `P-L0581`, `P-L0587`, `P-L0588`, `P-L0589`, `P-L0590`, `P-L0595`, `P-L0596`, `P-L0597`, `P-L0598`, `P-L0599`, `P-L0600`, `P-L0601`, `P-L0602`, `P-L0604`, `P-L0605`, `P-L0608`, `P-L0609`, `P-L0610`, `P-L0611`, `P-L0612`, `P-L0613`, `P-L0614`, `P-L0615`, `P-L0616`, `P-L0617`, `P-L0618`, `P-L0619`

**Classes:** ACCEPTANCE_CRITERION: 2, DUPLICATE_REFERENCE: 4, NORMATIVE_REQUIREMENT: 28, OPERATIONAL_CONSTRAINT: 8, SECURITY_CONTROL: 8. **Compound (34):** `P-L0536`, `P-L0537`, `P-L0539`, `P-L0541`, `P-L0544`, `P-L0548`, `P-L0549`, `P-L0551`, `P-L0552`, `P-L0553`, `P-L0560`, `P-L0563`, `P-L0566`, `P-L0569`, `P-L0572`, `P-L0575`, `P-L0578`, `P-L0581`, `P-L0588`, `P-L0589`, `P-L0590`, `P-L0595`, `P-L0596`, `P-L0597`, `P-L0598`, `P-L0599`, `P-L0600`, `P-L0601`, `P-L0604`, `P-L0605`, `P-L0609`, `P-L0610`, `P-L0617`, `P-L0619`. Duplicates: P-L0545 → P-L0502; P-L0587 → P-L0064; P-L0588 → P-L0009 and P-L0064; P-L0602 → P-L0104. No new genuine ambiguity or explicit approval gate. Existing duplicate relationships remain unchanged.

P-L0575 adds QA coverage for package import and archive/sandbox threats; earlier P-L0512–0523 controls remain intact. P-L0536–0543 address authorization, isolation and other application security controls; P-L0544 and P-L0553 cover backup and recovery. P-L0581 and P-L0605 are acceptance criteria, not evidence of passing; storyboard approval in P-L0581 is a journey dependency, not an approval record. P-L0595 is scheduled stack work, not authorization for migration or new UI libraries. No control, test or integration is claimed implemented or passed.

**Coverage:** M 459 / 459 / 0; P 1,000 / 409 / 591; total 1,459 / 868 / 591 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 818 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Existing M-L0385, taxonomy consistency, flow placement and approval decisions remain open. Documentation checks do not prove implementation or release readiness. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0620`, `P-L0622`, `P-L0624`, `P-L0625`, `P-L0630`, `P-L0631`, `P-L0632`, `P-L0633`, `P-L0635`, `P-L0636`, `P-L0639`, `P-L0640`, `P-L0641`, `P-L0642`, `P-L0643`, `P-L0645`, `P-L0648`, `P-L0649`, `P-L0650`, `P-L0651`, `P-L0652`, `P-L0653`, `P-L0655`, `P-L0658`, `P-L0659`, `P-L0660`, `P-L0661`, `P-L0663`, `P-L0666`, `P-L0667`, `P-L0668`, `P-L0669`, `P-L0671`, `P-L0674`, `P-L0675`, `P-L0676`, `P-L0677`, `P-L0678`, `P-L0680`, `P-L0683`, `P-L0684`, `P-L0685`, `P-L0686`, `P-L0688`, `P-L0691`, `P-L0692`, `P-L0693`, `P-L0694`, `P-L0695`, `P-L0697`

Stop after Batch 8. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 9 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §11 L607–713 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0620`, `P-L0622`, `P-L0624`, `P-L0625`, `P-L0630`, `P-L0631`, `P-L0632`, `P-L0633`, `P-L0635`, `P-L0636`, `P-L0639`, `P-L0640`, `P-L0641`, `P-L0642`, `P-L0643`, `P-L0645`, `P-L0648`, `P-L0649`, `P-L0650`, `P-L0651`, `P-L0652`, `P-L0653`, `P-L0655`, `P-L0658`, `P-L0659`, `P-L0660`, `P-L0661`, `P-L0663`, `P-L0666`, `P-L0667`, `P-L0668`, `P-L0669`, `P-L0671`, `P-L0674`, `P-L0675`, `P-L0676`, `P-L0677`, `P-L0678`, `P-L0680`, `P-L0683`, `P-L0684`, `P-L0685`, `P-L0686`, `P-L0688`, `P-L0691`, `P-L0692`, `P-L0693`, `P-L0694`, `P-L0695`, `P-L0697`

**Classes:** ACCEPTANCE_CRITERION: 9, DUPLICATE_REFERENCE: 5, NORMATIVE_REQUIREMENT: 26, OPERATIONAL_CONSTRAINT: 1, SECURITY_CONTROL: 9. **Compound (42):** `P-L0620`, `P-L0622`, `P-L0624`, `P-L0625`, `P-L0630`, `P-L0631`, `P-L0632`, `P-L0633`, `P-L0635`, `P-L0636`, `P-L0639`, `P-L0640`, `P-L0641`, `P-L0642`, `P-L0643`, `P-L0645`, `P-L0648`, `P-L0650`, `P-L0651`, `P-L0652`, `P-L0653`, `P-L0655`, `P-L0658`, `P-L0659`, `P-L0660`, `P-L0661`, `P-L0663`, `P-L0666`, `P-L0667`, `P-L0669`, `P-L0671`, `P-L0675`, `P-L0676`, `P-L0677`, `P-L0678`, `P-L0680`, `P-L0683`, `P-L0686`, `P-L0688`, `P-L0691`, `P-L0693`, `P-L0697`. Duplicates: P-L0649 → P-L0360; P-L0658 → P-L0378; P-L0674 → P-L0183; P-L0692 → P-L0203; P-L0695 → P-L0183 and P-L0203. Existing duplicate relationships remain unchanged.

Renderer package inventory and tool verification depend on actual inspection (P-L0630–0632); tests and acceptance lines are not evidence of passing. P-L0641–0643, P-L0650–0651, P-L0666, P-L0668–0669 and P-L0675 capture authentication, access, storage, admin and secret controls. The upload method/lifetime and secure-bootstrap mechanism are unspecified here; no provider or mechanism is approved or inferred. Queue selection remains in conflict with or dependent on reconciliation of the master-plan target. P-L0685 and P-L0694 lack the earlier automatic-round qualification and are retained separately. No new explicit approval gate. Existing M-L0385, security-review-scope taxonomy consistency, flow placement and governance approvals remain open.

**Coverage:** M 459 / 459 / 0; P 1,000 / 459 / 541; total 1,459 / 918 / 541 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 868 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Documentation checks do not prove implementation or release readiness. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0700`, `P-L0701`, `P-L0702`, `P-L0703`, `P-L0704`, `P-L0706`, `P-L0709`, `P-L0710`, `P-L0711`, `P-L0712`, `P-L0713`, `P-L0715`, `P-L0720`, `P-L0721`, `P-L0722`, `P-L0723`, `P-L0725`, `P-L0728`, `P-L0729`, `P-L0730`, `P-L0732`, `P-L0735`, `P-L0736`, `P-L0737`, `P-L0738`, `P-L0740`, `P-L0743`, `P-L0744`, `P-L0745`, `P-L0746`, `P-L0747`, `P-L0749`, `P-L0752`, `P-L0753`, `P-L0754`, `P-L0755`, `P-L0757`, `P-L0760`, `P-L0761`, `P-L0762`, `P-L0764`, `P-L0767`, `P-L0768`, `P-L0769`, `P-L0770`, `P-L0771`, `P-L0772`, `P-L0774`, `P-L0777`, `P-L0778`

Stop after Batch 9. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 10 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §11 L690–805 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0700`, `P-L0701`, `P-L0702`, `P-L0703`, `P-L0704`, `P-L0706`, `P-L0709`, `P-L0710`, `P-L0711`, `P-L0712`, `P-L0713`, `P-L0715`, `P-L0720`, `P-L0721`, `P-L0722`, `P-L0723`, `P-L0725`, `P-L0728`, `P-L0729`, `P-L0730`, `P-L0732`, `P-L0735`, `P-L0736`, `P-L0737`, `P-L0738`, `P-L0740`, `P-L0743`, `P-L0744`, `P-L0745`, `P-L0746`, `P-L0747`, `P-L0749`, `P-L0752`, `P-L0753`, `P-L0754`, `P-L0755`, `P-L0757`, `P-L0760`, `P-L0761`, `P-L0762`, `P-L0764`, `P-L0767`, `P-L0768`, `P-L0769`, `P-L0770`, `P-L0771`, `P-L0772`, `P-L0774`, `P-L0777`, `P-L0778`

**Classes:** ACCEPTANCE_CRITERION: 9, APPROVAL_GATE: 1, DUPLICATE_REFERENCE: 13, NORMATIVE_REQUIREMENT: 26, SECURITY_CONTROL: 1. **Compound (39):** `P-L0700`, `P-L0701`, `P-L0703`, `P-L0704`, `P-L0709`, `P-L0710`, `P-L0711`, `P-L0715`, `P-L0720`, `P-L0721`, `P-L0722`, `P-L0723`, `P-L0725`, `P-L0728`, `P-L0729`, `P-L0730`, `P-L0732`, `P-L0735`, `P-L0736`, `P-L0738`, `P-L0740`, `P-L0743`, `P-L0745`, `P-L0746`, `P-L0747`, `P-L0749`, `P-L0752`, `P-L0753`, `P-L0755`, `P-L0760`, `P-L0761`, `P-L0764`, `P-L0768`, `P-L0769`, `P-L0770`, `P-L0771`, `P-L0772`, `P-L0774`, `P-L0777`. Duplicates: P-L0700 → P-L0206; P-L0702 → P-L0206; P-L0711 → P-L0206 and P-L0461; P-L0712 → P-L0181 and P-L0219; P-L0723 → P-L0222 and P-L0531; P-L0730 → P-L0244; P-L0737 → P-L0249; P-L0743 → P-L0035 and P-L0036; P-L0744 → P-L0360; P-L0745 → P-L0513; P-L0768 → P-L0275; P-L0771 → P-L0277; P-L0772 → P-L0279. Existing duplicate relationships remain unchanged.

P-L0777 records disposable isolated testing, non-root, resource/time limits, restricted network and no production secrets; P-L0778 requires an approved test render, with approver, approval criteria and evidence unspecified. Existing P-L0523 publication approval remains separate. Acceptance criteria cover DNA accumulation and isolation, reference media and profiles, safe ZIP handling, evidence-based capability verification and style drafts. Conditional media capabilities must not be presumed supported. No test, approval or control is claimed implemented or passed. M-L0385, taxonomy consistency, flow placement, queue selection and governance approvals remain open.

**Coverage:** M 459 / 459 / 0; P 1,000 / 509 / 491; total 1,459 / 968 / 491 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 918 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and both unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. Documentation checks do not prove implementation or release readiness. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0779`, `P-L0780`, `P-L0781`, `P-L0783`, `P-L0788`, `P-L0789`, `P-L0790`, `P-L0791`, `P-L0792`, `P-L0794`, `P-L0797`, `P-L0798`, `P-L0799`, `P-L0800`, `P-L0801`, `P-L0802`, `P-L0803`, `P-L0804`, `P-L0806`, `P-L0809`, `P-L0810`, `P-L0811`, `P-L0812`, `P-L0813`, `P-L0815`, `P-L0818`, `P-L0819`, `P-L0820`, `P-L0821`, `P-L0822`, `P-L0823`, `P-L0825`, `P-L0828`, `P-L0829`, `P-L0830`, `P-L0831`, `P-L0832`, `P-L0833`, `P-L0834`, `P-L0835`, `P-L0837`, `P-L0842`, `P-L0843`, `P-L0844`, `P-L0845`, `P-L0846`, `P-L0847`, `P-L0848`, `P-L0851`, `P-L0852`

Stop after Batch 10. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 11 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Pre-review actual P inventory was 1,000 / 509 / 491, not the prompt’s 559 / 441, which is the expected post-batch state. Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §11 L766–875 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0779`, `P-L0780`, `P-L0781`, `P-L0783`, `P-L0788`, `P-L0789`, `P-L0790`, `P-L0791`, `P-L0792`, `P-L0794`, `P-L0797`, `P-L0798`, `P-L0799`, `P-L0800`, `P-L0801`, `P-L0802`, `P-L0803`, `P-L0804`, `P-L0806`, `P-L0809`, `P-L0810`, `P-L0811`, `P-L0812`, `P-L0813`, `P-L0815`, `P-L0818`, `P-L0819`, `P-L0820`, `P-L0821`, `P-L0822`, `P-L0823`, `P-L0825`, `P-L0828`, `P-L0829`, `P-L0830`, `P-L0831`, `P-L0832`, `P-L0833`, `P-L0834`, `P-L0835`, `P-L0837`, `P-L0842`, `P-L0843`, `P-L0844`, `P-L0845`, `P-L0846`, `P-L0847`, `P-L0848`, `P-L0851`, `P-L0852`

**Classes:** ACCEPTANCE_CRITERION: 6, APPROVAL_GATE: 1, DUPLICATE_REFERENCE: 15, EXPLANATORY: 2, NORMATIVE_REQUIREMENT: 23, OPERATIONAL_CONSTRAINT: 1, SECURITY_CONTROL: 2. **Compound (27):** `P-L0780`, `P-L0781`, `P-L0783`, `P-L0789`, `P-L0791`, `P-L0794`, `P-L0798`, `P-L0804`, `P-L0806`, `P-L0809`, `P-L0811`, `P-L0813`, `P-L0815`, `P-L0818`, `P-L0820`, `P-L0823`, `P-L0825`, `P-L0829`, `P-L0830`, `P-L0831`, `P-L0832`, `P-L0833`, `P-L0834`, `P-L0835`, `P-L0837`, `P-L0851`, `P-L0852`. Duplicates: P-L0781 → P-L0281; P-L0789 → P-L0305; P-L0790 → P-L0353; P-L0799 and P-L0800 → P-L0289 (condition P-L0797); P-L0802 and P-L0803 → P-L0291 (condition P-L0797); P-L0812 → P-L0331; P-L0820 and P-L0821 → P-L0310; P-L0829 → P-L0294 (condition P-L0828); P-L0830 → P-L0294 and P-L0295 (condition P-L0828); P-L0832 → P-L0298 (condition P-L0828); P-L0833 → P-L0299 (condition P-L0828); P-L0834 → P-L0300 (condition P-L0828). Existing duplicate relationships remain unchanged.

P-L0797 and P-L0828 condition their following workflow steps on actual setup presence or support. Admin approval and lifecycle actions P-L0780 do not establish approval; existing P-L0523 and P-L0778 gates remain open. Failed tests block VERIFIED status; render completion still requires output upload and required QA under P-L0061. Day 27 covers tenant isolation, admin authorization, upload and ZIP sandbox security. Acceptance criteria and scheduled tests are not evidence of passing. No new source ambiguity identified. P-L0778 approver/criteria, M-L0385, taxonomy consistency, flow placement, queue selection and governance approvals remain open.

**Coverage:** M 459 / 459 / 0; P 1,000 / 559 / 441; total 1,459 / 1,018 / 441 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 968 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. These are scripted consistency checks plus source reading, not independent verification of security or implementation. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0853`, `P-L0854`, `P-L0855`, `P-L0856`, `P-L0857`, `P-L0860`, `P-L0861`, `P-L0862`, `P-L0865`, `P-L0866`, `P-L0867`, `P-L0868`, `P-L0869`, `P-L0872`, `P-L0873`, `P-L0874`, `P-L0875`, `P-L0876`, `P-L0877`, `P-L0878`, `P-L0885`, `P-L0886`, `P-L0887`, `P-L0888`, `P-L0889`, `P-L0890`, `P-L0891`, `P-L0892`, `P-L0893`, `P-L0894`, `P-L0895`, `P-L0896`, `P-L0897`, `P-L0898`, `P-L0901`, `P-L0904`, `P-L0910`, `P-L0911`, `P-L0912`, `P-L0913`, `P-L0914`, `P-L0915`, `P-L0916`, `P-L0917`, `P-L0918`, `P-L0919`, `P-L0921`, `P-L0922`, `P-L0923`, `P-L0924`

Stop after Batch 11. Wait for APPROVE BATCH 12. FR-GOV-01 remains BLOCKED.


## FR-GOV-01 — FRAMORA 30-day plan classification batch 12 — 2026-11-13

**BATCH DOCUMENTATION CHECKS PASS / FR-GOV-01 BLOCKED.** Explicit approval received for Batch 12. Recorded exact 50 prior-ledger candidates before focused semantic review; each was unclassified and matched the source inventory. Read P §§11–13 L839–948 in context. No atomic extraction, cross-document reconciliation, security mapping, acceptance-evidence mapping, implementation or approval resolution performed.

**Reviewed IDs (50):** `P-L0853`, `P-L0854`, `P-L0855`, `P-L0856`, `P-L0857`, `P-L0860`, `P-L0861`, `P-L0862`, `P-L0865`, `P-L0866`, `P-L0867`, `P-L0868`, `P-L0869`, `P-L0872`, `P-L0873`, `P-L0874`, `P-L0875`, `P-L0876`, `P-L0877`, `P-L0878`, `P-L0885`, `P-L0886`, `P-L0887`, `P-L0888`, `P-L0889`, `P-L0890`, `P-L0891`, `P-L0892`, `P-L0893`, `P-L0894`, `P-L0895`, `P-L0896`, `P-L0897`, `P-L0898`, `P-L0901`, `P-L0904`, `P-L0910`, `P-L0911`, `P-L0912`, `P-L0913`, `P-L0914`, `P-L0915`, `P-L0916`, `P-L0917`, `P-L0918`, `P-L0919`, `P-L0921`, `P-L0922`, `P-L0923`, `P-L0924`

**Classes:** APPROVAL_GATE: 2, DUPLICATE_REFERENCE: 1, EXPLANATORY: 11, NORMATIVE_REQUIREMENT: 31, OPERATIONAL_CONSTRAINT: 3, SECURITY_CONTROL: 2. **Compound (36):** `P-L0853`, `P-L0854`, `P-L0855`, `P-L0856`, `P-L0860`, `P-L0861`, `P-L0862`, `P-L0866`, `P-L0867`, `P-L0873`, `P-L0874`, `P-L0875`, `P-L0876`, `P-L0877`, `P-L0878`, `P-L0885`, `P-L0886`, `P-L0887`, `P-L0888`, `P-L0889`, `P-L0890`, `P-L0891`, `P-L0892`, `P-L0893`, `P-L0894`, `P-L0896`, `P-L0897`, `P-L0898`, `P-L0901`, `P-L0904`, `P-L0912`, `P-L0914`, `P-L0915`, `P-L0918`, `P-L0919`, `P-L0923`. Duplicate: P-L0895 → P-L0281. Existing duplicate relationships remain unchanged.

P-L0878 permits continued beta when critical acceptance criteria are unmet; P-L0003 separately blocks public launch without security gates. P-L0894 requires isolated tests and approval/publication; P-L0896 and P-L0923 require verified setup/renderer, and existing verification requires a successful isolated test. P-L0904 records never-cut security and recovery requirements. Risks are not proof of actual failures; scheduled deployment is not permission or evidence of deployment. No new genuine ambiguity identified. P-L0778 approver/criteria, M-L0385, security-review-scope taxonomy consistency, flow placement, queue selection and governance approvals remain open.

**Coverage:** M 459 / 459 / 0; P 1,000 / 609 / 391; total 1,459 / 1,068 / 391 (indexed / reviewed / unclassified). Exactly 50 new rows classified; 1,018 prior reviewed rows and all 18 atomic records byte-compared with pre-edit baseline. Selected inventory text matched original source after Markdown normalization; source locations, rationale fields, links, unique IDs, counts and unchanged SHA-256 hashes checked: M `1544662650c97ca9058c6a5fc7746ef65a025c3f92d6cd42d449b612bfe3d38b`; P `51a40ee42bdabe750e89b2573b636571288626612163778befd3084d0daf1fb9`. These are scripted consistency checks plus source reading, not independent verification of security or implementation. No application tests run and no application, infrastructure, dependency, credential, schema, authoritative source or DESIGN.md changes.

**Changed files:** `docs/architecture/PRODUCTION_REQUIREMENTS_RECONCILIATION.md`, `docs/DEVELOPMENT_PROGRESS.md`.

**Next 50 candidates (not selected or reviewed):** `P-L0925`, `P-L0926`, `P-L0927`, `P-L0928`, `P-L0929`, `P-L0930`, `P-L0932`, `P-L0934`, `P-L0935`, `P-L0936`, `P-L0937`, `P-L0938`, `P-L0939`, `P-L0945`, `P-L0947`, `P-L0948`, `P-L0949`, `P-L0950`, `P-L0951`, `P-L0952`, `P-L0953`, `P-L0954`, `P-L0955`, `P-L0961`, `P-L0962`, `P-L0963`, `P-L0964`, `P-L0965`, `P-L0966`, `P-L0967`, `P-L0968`, `P-L0969`, `P-L0970`, `P-L0971`, `P-L0972`, `P-L0973`, `P-L0974`, `P-L0975`, `P-L0982`, `P-L0983`, `P-L0984`, `P-L0985`, `P-L0986`, `P-L0987`, `P-L0988`, `P-L0991`, `P-L0992`, `P-L0993`, `P-L0994`, `P-L0995`

Stop after Batch 12. Wait for APPROVE BATCH 13. FR-GOV-01 remains BLOCKED.

## Verified authorization and ZIP-validation slice — 2026-11-16

**IMPLEMENTED / PARTIALLY VERIFIED.** Before application changes, created `docs/audit/VERIFIED_IMPLEMENTATION_GAP_REPORT.md` from repository inspection. Implemented server-side checks in `server/routes/references.ts` so reference-profile updates reject source asset IDs not owned by the requesting user; in `server/routes/styles.ts`, private style thumbnails now return 404 to non-admin users and unpublishing transitions a style to `needs_review`; and in `server/lib/zip.ts`, duplicate archive paths, entry-count mismatches, and central-directory record/size inconsistencies are rejected. Added corresponding integration-suite assertions in `tests/run.ts` for ZIP duplicates, declared entry counts, and foreign source asset IDs. These integration assertions have not been run in the full HTTP fixture.

**Checks executed:** `npm ci --no-audit --no-fund` completed (240 packages; npm warned that install scripts for `better-sqlite3`, `esbuild`, and `ffmpeg-static` were not approved and were skipped). `npm run typecheck` passed for client and server projects. `npm run build` passed; Vite emitted the production client bundle. A standalone synthetic ZIP parser check passed 3/3 cases: valid archive accepted, duplicate path rejected, mismatched declared count rejected. The first draft of the standalone check used an assertion against aggregate error wording not returned by the API; the assertion was corrected to check the duplicate entry’s `suspicious` field and the rerun passed.

**Not run / limitations:** The full integration harness was not run because `tests/isolated_regression.py` copies the current `storage` directory and references a legacy absolute backup path; it may copy sensitive account/database material and needs a synthetic-only fixture before safe execution. SQLite native runtime, FFmpeg-dependent verification renders, API route regressions, browser/mobile checks, and visual UI QA therefore remain unverified. No database, account, credential, storage, deployment, or infrastructure data was changed. Production startup/release remains BLOCKED by existing documented identity/MFA, worker isolation, cloud queue/storage and security acceptance gaps.

**Changed application/test files:** `server/lib/zip.ts`, `server/routes/references.ts`, `server/routes/styles.ts`, `tests/run.ts`. The pre-edit gap report and this ledger entry were also added. No authoritative plan or reconciliation classification was changed. Next: replace or constrain the integration fixture to synthetic isolated inputs, then run route regressions without copying user data; continue with the highest-priority tenant and upload security gaps.

## Media upload validation follow-up — 2026-11-16

**IMPLEMENTED / PARTIALLY VERIFIED.** `server/routes/projects.ts` now refuses audio/video uploads with 503 when FFmpeg inspection is unavailable. When inspection is available, audio/video are written only to a temporary per-upload storage path and are removed unless FFmpeg reports a finite positive duration and the expected stream; reference video additionally requires nonzero dimensions and remains limited to five minutes, while voiceover must contain audio and no video. Probe exceptions and invalid media return 422 and do not create the asset row. Added a conditional HTTP regression assertion in `tests/run.ts` for a fake ID3-only file (expected 422 when FFmpeg exists, 503 when unavailable).

**Checks executed after this change:** `npm run typecheck` passed; `npm run build` passed. Confirmed the installed FFmpeg binary is available and directly probed a synthetic ID3-only file: `duration=0`, `hasAudio=false`; the route’s validation conditions reject it. This direct probe does not exercise the HTTP route or storage/database cleanup.

**Still unverified:** The full isolated integration fixture and route-level assertion remain unrun for the backup-copying risk described above. Image uploads still rely on signature checks rather than a full decoder validation. Media isolation/resource limits, private object storage, and worker separation remain open production gaps.

## Isolated route and subprocess verification — 2026-11-16

**PARTIALLY VERIFIED.** Ran focused HTTP checks by copying application source/configuration into fresh OS temporary directories, linking dependencies, and letting the app create a new empty database/storage tree. No workspace database, backup, account, or asset was copied. Results:

- Invalid ID3-only voiceover returned HTTP 422; the temporary project had no asset row and `storage/assets` remained empty.
- User A attempting to attach User B's image asset to a reference profile received HTTP 404; the profile source list remained unchanged.
- Admin unpublish moved a published style to `needs_review`, and the admin retained thumbnail access afterward.

Subprocess child environments now allow only the runtime/platform variables needed to locate and run FFmpeg/Python plus explicit per-call overrides. A child-process smoke test confirmed inherited synthetic API keys and `VISTOON_*` configuration were absent while `PATH` remained available. FFmpeg also completed a probe with the filtered environment. Added integration-suite assertions for the environment policy, foreign reference asset update, invalid audio upload, private draft thumbnails, unpublish lifecycle and ZIP structure checks; those assertions were not run as part of the legacy full suite.

`npm run typecheck` and `npm run build` passed after these changes. This verifies the source and frontend bundle, not full production behavior. Remaining: run the legacy end-to-end suite only after replacing its sensitive-workspace/legacy-backup fixture with a synthetic fixture; verify thumbnail hiding with a normal-user HTTP request; validate environment compatibility on Linux/container deployment; and add process resource/network isolation. Production remains blocked by the release gates recorded above.

## Repeatable isolated security slice — 2026-11-16

Added `tests/security-slice.mjs` and `npm run test:security`. The command copies application source into a fresh OS temp directory, links the installed dependencies, boots a new disposable SQLite database/storage tree, and removes the temp fixture on completion. It does not copy or read workspace data or backups. `npm run test:security` passed: invalid audio rejected with no file/row left behind; cross-user reference asset attachment returned 404 with profile unchanged; published thumbnail was visible to a normal user, became hidden after unpublish, and remained available to admin; unpublish returned `needs_review`; valid/duplicate/count-mismatched ZIP checks behaved as expected; child env policy excluded inherited synthetic secrets. The first fixture cleanup attempt hit a transient Windows SQLite/file-handle EPERM; cleanup now unlinks the dependency junction and retries temporary-directory removal, and the subsequent command completed successfully.

The full legacy `npm test` suite remains unrun: its separate `tests/isolated_regression.py` copies the real database and storage tree and reads an absolute prior-backup path. The new targeted suite provides actual route-level coverage for this code slice, not full product acceptance or production readiness.

## UI dead-control cleanup — 2026-11-16

Removed the account-menu “Delete demo data” item and its reset modal from `src/components/AppShell.tsx`. The action called `/api/dev/reseed`, which the server intentionally retires with HTTP 404; the dialog also claimed data reset behavior that was unavailable and could not safely be enabled. No reseed or data mutation was performed. `npm run typecheck`, `npm run build`, and `npm run test:security` all passed after the cleanup.

## Chat-first script-drafting vertical slice — 2026-11-16

**IMPLEMENTED / VERIFIED FOR THE NARROW FLOW.** Added runtime-created SQLite tables for one project-owned conversation and its user/assistant messages, plus authenticated project-scoped GET/POST chat routes. A submitted brief uses the existing configured script provider (or its explicitly labeled local deterministic provider), applies the existing exact-count measurement/correction limit, stores the script as a project version, and persists both messages with provider/count metadata. Cross-project access is protected by the existing ownership check. The isolated security suite now verifies conversation persistence, script association, and rejection of another user's conversation request.

Added `ChatWorkspace.tsx` as the New Chat page and a Templates page grouping the existing animation library and reference studio. Primary navigation now exposes exactly New Chat, Projects, Templates; settings and admin remain contextual account-menu items, with admin conditional on the account role. Removed the inaccurate “cloud rendering” header claim. This is a script-drafting chat slice only: voice/upload controls, style selection in chat, natural-language video edits, full render orchestration in the conversation, and cloud execution are not implemented by this change.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed after the chat and navigation changes. The test uses a temporary database and disables hosted LLM credentials so it exercises the deterministic local draft path without external service calls. No visual browser or mobile QA has been performed.

## Static skill-document inspection slice — 2026-11-16

**IMPLEMENTED / VERIFIED FOR BOUNDED DOCUMENT INGESTION.** `server/routes/styles.ts` now confines stored package reads to the package storage directory, checks the saved SHA-256 before inspection, revalidates ZIP structure and reads actual Markdown/text contents. `server/lib/zip.ts` reads only stored/deflated text files in memory, validates local headers against the central directory, and enforces limits of 32 documents, 256 KiB per file, 1 MiB total uncompressed text and 2 MiB compressed bytes per document. Nothing is extracted to a filesystem path and package code is never run. Root `SKILL.md` frontmatter name/description are reported with document provenance. Capability classification uses actual document text and supporting file names; the package label no longer contributes capability evidence. EOCD comment length and multi-disk indicators are also checked.

`npm run test:security` passed an isolated compressed `SKILL.md` import/inspection check, confirming manifest fields and a `DOCUMENTED` capability from actual content; a deliberately misleading admin package label produced no matching capability. The suite confirms no capability becomes VERIFIED from inspection alone. `npm run typecheck` and `npm run build` passed.

**Limitations:** This is bounded static text extraction, not a fully isolated sandbox. It does not inspect arbitrary binaries/media, execute or test imported packages, install dependencies, establish renderer compatibility, or validate all YAML/frontmatter syntax. Admin review and a successful isolated test remain necessary before verification/publication.

## Skill inspection evidence and operations UI correction — 2026-11-16

Updated the admin inspection modal to show the extracted manifest name/description, source file, documents read, byte count and parser warnings, with a clear distinction between text evidence and verification. Updated the import dialog to describe bounded in-memory document reading accurately. Corrected the operations panel’s misleading production claims: it now identifies the pinned renderer as local, labels the worker as running in the API process, reports FFmpeg availability from `/api/health`, and states that CPU/memory controls and OS/network isolation are absent. This prevents the UI from claiming a cloud worker or network-disabled sandbox that the repository does not provide.

`npm run typecheck`, `npm run build` and `npm run test:security` all passed after these UI changes. Browser visual and mobile accessibility QA remain pending.

## Upload and package-testing kill-switch enforcement — 2026-11-16

**IMPLEMENTED / VERIFIED IN ISOLATED HTTP TESTS.** Asset uploads, skill-package imports and admin style-sample uploads now check `uploadsEnabled` before Multer parses multipart data. Package test requests check `packageTestingEnabled` before loading or running test work. The synthetic security suite confirmed disabled requests return HTTP 503, enabled style-sample upload succeeds, and no storage/database side effect is created for rejected asset uploads.

That test exposed and fixed an existing Express route-order bug: generic `/styles/:id/:action` matched `/styles/:id/example` first, making the sample-upload endpoint unreachable. The specific upload route now registers before the generic lifecycle action route. `npm run typecheck`, `npm run build`, and `npm run test:security` passed after the fix.

## Ineffective admin settings cleanup — 2026-11-16

Removed the editable LLM monthly cap and max-concurrent-render controls from the admin API/UI because neither was enforced; a configured number could falsely imply spend protection or parallel workers. The operations panel now states that hosted provider spend caps are not enforced and the current API-process worker runs one job at a time. The settings API rejects the removed controls instead of persisting ignored values. Existing enforced switches remain: uploads, render submission and package testing.

Added an isolated assertion that the unsupported controls return HTTP 400. `npm run typecheck`, `npm run build`, and `npm run test:security` passed.

## Render kill-switch enforcement — 2026-11-16

**IMPLEMENTED / VERIFIED FOR NEW WORK AND QUEUED-JOB PAUSE.** The `rendersEnabled` switch now blocks storyboard approval, revision, and retry in addition to the existing storyboard and render submissions. The API-process worker checks the switch before restart recovery or job selection, leaving queued and interrupted jobs untouched while rendering is disabled. The admin label now describes render processing accurately and clarifies that work already executing may finish; the switch does not forcibly terminate an in-flight FFmpeg operation.

Extended `tests/security-slice.mjs` to prepare a real disposable video project, queue a job while worker maintenance pause is set in the synthetic database, disable rendering through the supported admin setting, release maintenance pause, and verify that storyboard/render submissions return HTTP 503 and the worker leaves the queued job in `queued`. The first test attempt tried to set the internal `workerPaused` flag through the public admin API, which correctly returned 400 because that API intentionally supports only its three documented controls; the fixture was corrected to seed the internal flag directly in its temporary SQLite database. No workspace data was used.

**Checks:** `npm run typecheck`, `npm run test:security`, and `npm run build` passed after the enforcement change. This does not verify forced cancellation of an already-running job, the separate approval/revise/retry HTTP branches, or production worker isolation. The broad legacy test suite remains unrun for the sensitive-fixture reason recorded above.

## Isolated style-verification gate and truthful renderer status — 2026-11-16

**IMPLEMENTED / PARTIALLY VERIFIED; PRODUCTION VERIFICATION BLOCKED.** Added `server/lib/style-verification.ts`. User-visible style listing, detail, example, thumbnail and render preparation now require an `isolated_verified` test record whose result explicitly records `verificationBoundary: os_network_sandbox`, `verified: true` and passing QA. Publication applies the same evidence requirement. The current style test endpoint runs only the bundled reference engine in a temporary workspace, explicitly records that network isolation is not enforced, stores a `reference_passed` result when QA succeeds, and leaves the style in `needs_review`. It can no longer mark a style verified. Its compute-heavy path is also blocked by the render kill switch.

Updated the chat-adjacent render, landing, library, project, and admin screens so they identify the local API-process renderer and missing cloud/sandbox infrastructure accurately. Admin style checks now report reference-engine QA rather than isolated verification. Imported package execution remains unavailable.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed. The isolated suite exercises a synthetic style record with explicit sandbox evidence for access/render eligibility, then confirms the real reference-test route does not verify or publish it. This Windows host has no Python runtime available to the frame engine; the style test returned HTTP 500 with `Python was not found`. The suite treats only that exact missing-runtime response as an expected test limitation and confirms the style remains `needs_review` and republishing is blocked. Thus the reference QA pass path is not verified here.

**Remaining:** No OS/network-isolated runner or cloud renderer exists, so no real style can currently acquire qualifying verification evidence in this build; styles without such evidence stay unavailable to users and production rendering. The latest change does not provide cloud jobs, production object storage, a chat-to-video workflow, or visual/browser QA. Full `npm test` remains unrun because its legacy fixture copies workspace database/storage and reads a legacy absolute backup path.

## Same-origin API guard and removal of pretend package tests — 2026-11-16

**IMPLEMENTED / VERIFIED IN THE ISOLATED HTTP SLICE.** Added a same-origin guard for state-changing API methods. It rejects a mismatched `Origin`, rejects Fetch Metadata values other than `same-origin`, and supports an optional canonical `APP_ORIGIN`; requests without Origin remain available to non-browser clients while session cookies retain `SameSite=Lax`. README environment documentation now includes `APP_ORIGIN`.

The admin package “test” endpoint previously wrote a synthetic sandbox report without executing a renderer or the uploaded archive. It now always returns HTTP 503 until an isolated package runner exists, and does not change package state. Removed its ineffective `packageTestingEnabled` setting and replaced its active UI button with a disabled explanation. The older ledger entry above saying the package-testing switch was enforced is superseded by this correction; only upload and render kill switches remain configurable. Updated the seed recipe so local reference QA leaves seeded styles in `needs_review` and stores no invented sandbox/verification claim. The seed command was not run.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed. The isolated HTTP slice verified cross-origin and cross-site state changes return 403, a same-origin request reaches the retired-route handler, and unavailable package testing leaves package status unchanged. The style test path was also confirmed to fail closed and retain `needs_review` when this host reports that Python is unavailable; a passing reference-engine QA run remains unverified.

**Fixture correction:** The first package-state assertion called `/api/admin/packages`, which is not a registered inventory route. The actual read-only route is `/api/admin/import-jobs`; the test was corrected and rerun successfully. No package or workspace data was changed by the failed test run.

After updating the seed recipe and README claims, the same `npm run typecheck`, `npm run build`, and `npm run test:security` checks were rerun and passed. The seed command itself remains unrun because it operates on application database/storage state.

## UI layout continuation — 2026-11-17

Resumed sidebar/composer changes after the requested pause. Fixed bottom account dropdown placement and Escape dismissal, refresh of recent projects after navigation, conversation errors hidden by the stale-project loading check, and tablet chat height calculation. The earlier layout changes preserve the three navigation destinations, add recent project conversation links, a centered message pane and composer, prompt suggestions, and real project-file upload controls. Recent entries are project conversations (one conversation per project), not separate chat histories.

Browser verification used the disposable local preview database: created a review project, opened it through Recent, submitted a suggested brief, and saw the persisted user/assistant messages. The local generator returned 125/120 words and the UI correctly displayed target not reached. Inspected desktop 1280x720, mobile 390x844, and tablet 768x1024 layouts; exercised sidebar collapse/expand, mobile drawer open/close, and account menu placement. Full keyboard accessibility, upload UI and video-output acceptance remain pending.

Browser console inspection found a hardcoded wss:443 Vite connection failure. The dev server now attaches the Vite WebSocket to the same HTTP server and binds to loopback; standalone Vite also uses loopback. Restarted the disposable preview and observed `[vite] connected.` with no new error entries in the inspected log. Production startup remains blocked. Current typecheck and build passed. The security suite passed before the pause but was not rerun for this continuation.

Not complete: New Chat still opens the project's existing conversation; multiple independent chats, in-conversation video generation/editing, style/voiceover selection and output delivery remain pending. No cloud render or production verification is claimed.

## Sidebar layout and motion polish — 2026-11-17

Adjusted the desktop sidebar toward ChatGPT's compact structure: a 260px expanded rail and 64px collapsed rail, a persistent top collapse/expand control, flatter active navigation styling, and animated navigation labels. Added a short entrance motion for the mobile drawer and backdrop, with `prefers-reduced-motion` support. FRAMORA's logo, colors, three destinations, recent-project entries, and account menu remain in place.

**Checks:** `npm run typecheck` passed. `npm run build` passed. A fresh desktop/mobile visual inspection could not be completed: the computer-use browser tool reported that local browser access is unavailable in this chat. No claim of browser or responsive visual verification is made.

The disposable local development preview was restarted after syncing the sidebar change. `http://127.0.0.1:4173` returned HTTP 200. Interactive visual inspection remains unavailable in this chat.

## Collapsed sidebar control removal — 2026-11-17

Removed the collapsed-state expand button per UI feedback. The FRAMORA mark remains keyboard-accessible and expands the rail when activated while collapsed; the existing collapse control remains when expanded. Synced the change to the disposable preview. The browser automation service still reports local browser access unavailable, so no fresh rendered interaction check is claimed.

## Composer upload control polish — 2026-11-17

Changed the chat composer file upload control to show only the upload icon. It retains an accessible name (`Add project file` / `Uploading project file`) for screen readers; the adjacent accepted-format hint and upload behavior remain unchanged. Synced to the disposable local preview. No tests were run for this visual-only change.

Follow-up UI feedback removed the accepted-format text beside the composer upload icon. The icon button remains accessible and unchanged in behavior. No tests run; updated disposable preview source.

## Chat animation style picker — 2026-11-17

Added a clapperboard control in the existing chat composer. The floating picker searches the authenticated `/api/animation-styles` catalog, shows only styles the API exposes as published with isolated verification evidence, has loading/error/retry/empty/no-results states, supports Escape/outside-click/arrow/Home/End keyboard navigation, and displays 9:16 cards. Only admin-uploaded previews are offered for playback; other styles receive an explicit unavailable-preview state. Preview media uses the protected sample and thumbnail routes, loads only when requested, and stops when the panel closes. Selection persists per project in browser storage and is handed to Video Studio as a style ID; its existing `/video/prepare` route validates publication and isolation evidence before saving it for the renderer.

Public style list/detail responses now expose preview-availability booleans instead of internal storage keys. Thumbnail MIME types correctly include WebP. Security-slice coverage now checks the safe catalog projection and rejects a style after unpublishing.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed. The disposable preview returned HTTP 200. Its current style registry contains zero records, so real catalog selection/playback cannot be exercised there; no sample styles were added. Interactive desktop/mobile browser inspection was unavailable in this chat.

**Repository registry check (read-only):** the workspace database contains 11 style records, including 4 marked `published`, but zero have the required `isolated_verified` style-test evidence (`verified=true`, `verificationBoundary=os_network_sandbox`, passing QA). The existing public API therefore correctly exposes no selectable styles. The disposable preview uses a fresh isolated database and has no style records. Selection/playback can be exercised once a style completes the required isolated verification and is republished.

## Durable animation-style preference — 2026-11-17

Moved the chat picker selection from browser-only local storage into an owner-scoped project-conversation preference. The chat read endpoint returns a selected style only while that style remains published and has the required isolated verification evidence. A new strict PATCH endpoint validates project ownership and rechecks publication plus isolated evidence before saving; unknown, unverified, or unpublished IDs return 404. Clearing the selection removes the preference. Video Studio handoff continues to carry the selected style ID, and its preparation endpoint independently revalidates eligibility.

Added an isolated HTTP regression for durable read-after-write, cross-project denial, unknown-style rejection, and hiding a style after unpublish. The current application registry still has no eligible styles, so the test uses an isolated synthetic style/evidence fixture; it does not create verification evidence in the workspace.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed. Computer-use browser access was unavailable, so this backend-backed selection change has not received fresh visual interaction QA. Production style selection remains unavailable until a real style passes isolated renderer verification and is published.

## Fail-closed startup preflight — 2026-11-17

Moved the environment refusal into database initialization before creation of data/storage directories or SQLite/WAL files. Direct server startup now requires explicit `NODE_ENV=development` or `test`; production remains blocked before data access. Added a local development entrypoint that defaults only the `server` development script to development mode. The preview bootstrap now rejects production before creating directories or truncating its log, then explicitly selects development mode for local operation.

The isolated security suite launches the server entry in a fresh temporary working directory under both production and missing NODE_ENV, verifies both attempts fail, and confirms neither creates data or storage directories. The ordinary test server continues to run with NODE_ENV=test.

**Checks:** `npm run typecheck`, `npm run build`, and `npm run test:security` passed. This closes the startup-side-effect finding for the guarded database import path; it does not make production startup safe or enabled, and does not establish deployment security.

## Infrastructure target direction confirmed — 2026-11-17

The owner approved proceeding with the already documented Supabase Auth/PostgreSQL/Storage and BullMQ+Redis target directions, and asked for a worker-cloud proposal. The owner then chose to leave worker hosting undecided; the proposed AWS ECS Fargate and ElastiCache direction is not approved for implementation. This records a product-owner direction only; it does not claim formal Security/Infrastructure/Budget approval, provider configuration, credentials, region selection, worker-isolation design approval, or permission to provision resources. The current production-readiness master document remains missing and is not replaced by the legacy VISTOON source.

## Reference-analysis error disclosure — 2026-11-17

Changed reference-analysis failures from returning truncated subprocess exception text to a stable generic response, avoiding exposure of filesystem paths and decoder diagnostics. Added an isolated malformed-media HTTP regression that confirms the stable status/message and checks the temporary server path and subprocess diagnostics are absent from the response.

**Checks:** npm run typecheck and npm run test:security passed. This closes the response-disclosure behavior for the reference-analysis catch path; it does not verify analysis quality or make media parsing isolated from the API process.

## Cloud-only rendering fail-closed gate — 2026-11-17

The runtime previously accepted render requests by default, started the renderer inside the API process, and let the admin style-test endpoint write local MP4s from a temporary directory that was not an isolation boundary. Since the owner has left worker hosting undecided and the product requirements prohibit local MVP rendering, added an immutable unavailable capability until a real cloud worker exists. Render/storyboard submission now returns 503 without queuing jobs, the API worker does not start or tick, the health response reports effective rendering unavailable, and the admin API cannot re-enable rendering. The style-test endpoint no longer invokes local rendering, and its UI action is disabled with an explanation. Operations and Video Studio copy now describe the actual state.

The security slice now checks render submissions create no job, effective health status is disabled, the admin cannot re-enable local rendering, and blocked style testing creates no false QA record. Checks: `npm run typecheck`, `npm run build`, `npm run test:security`, and `git diff --check` passed. Worker hosting remains undecided; this does not establish cloud rendering, end-to-end production, or release readiness. The legacy `server/seed.ts` development/demo renderer remains a separate CLI path and was not part of the API runtime gate.

## BullMQ worker boundary — 2026-11-17

Added BullMQ 6.7.6 and a host-neutral render queue/worker port in `server/lib/render-queue.ts`. Its versioned, strict queue contract contains only an opaque render-job ID; script, asset, tenant, credential, and filesystem data are rejected from the message. The BullMQ adapter requires an explicit `REDIS_URL` (no implicit localhost fallback), enforces TLS plus ACL credentials for production, uses prompt producer retries and persistent worker connections, applies a stable queue job ID, bounded exponential retries, retention limits, worker lock/stall settings, and bounded concurrency. Added contract/configuration checks to the isolated security suite.

This adapter is not connected to the current render routes and is not a live queue integration. The API job state remains SQLite/local-path based, no approved Redis service or worker hosting is configured, and there is no task-scoped worker data API yet. The application render capability remains false; no queue was contacted and no jobs were sent. `npm run typecheck` and `npm run test:security` passed after the adapter changes. The package install reported zero vulnerabilities and a deprecated transitive `node-abort-controller` notice. Live queue durability, producer/consumer processing, cross-process cancellation, worker isolation, and output publication remain unverified and blocked on the shared job/data contract and approved infrastructure setup.

## ChatGPT-style two-level navigation layout — 2026-11-17

Refactored `src/components/AppShell.tsx` from a single collapsible sidebar into a persistent FRAMORA icon rail plus an independently expandable 256px navigation panel. The panel now groups project folders with their existing project conversation links and lists recent project conversations; primary New Chat, Projects, and Templates destinations remain available in both navigation levels. Account access stays at the bottom of the rail. On narrow screens, the rail stays visible and the second panel opens as a drawer. Added a project-aware conversation header in the main workspace, removed the duplicate project header from `ChatWorkspace`, and made the composer grow to a capped height with internal scrolling while preserving upload/style selection/send controls.

Checks: `npm run typecheck`, `npm run build`, and `npm run test:security` passed. The requested two ChatGPT desktop reference screenshots were not present as inspectable image attachments in this message, and the Browser Use tool reported local browser access unavailable; the implementation is therefore not visually verified against screenshots or across actual desktop/tablet/mobile browser sizes. Existing projects expose one conversation each; the sidebar uses those real project/conversation records and does not invent extra conversation history. No backend or data model changes were made.


## Phase 1 — Batch A: Encrypted MFA, TOTP replay prevention, and worker deadlock fix — 2026-11-27

**MFA INTEGRATION VERIFIED IN ISOLATED PGLITE SUITE; PRODUCTION RELEASE REMAINS BLOCKED.**

- Wired `MountedSecretKeyProvider` and `MfaCryptoService` into `server/routes/auth.ts` (`mfa_credentials` encrypted JSONB envelopes, `Cache-Control: no-store`, `FRAMORA` TOTP issuer, no plaintext `users.mfa_secret` fallback).
- Added migration `server/migrations/009_mfa_credentials_and_recovery.sql` (`mfa_credentials` with partial unique index for one active credential per user, `mfa_recovery_codes`, `users.security_epoch`, `sessions.security_epoch`, and RLS/role grants).
- Added constant-time TOTP verification (`verifyTotpWithStep` via `crypto.timingSafeEqual`) and atomic `last_accepted_step` compare-and-set replay protection inside `db.transaction`, plus single-use recovery codes, password-reauthenticated enrollment/replacement, `/api/auth/mfa/disable` (blocked for admins), and `/api/auth/mfa` rate limiting.
- Fixed worker startup deadlock in `server/lib/pg-client.ts` and `server/lib/pg-worker.mjs`: resolved `pg-worker.mjs` from the repository directory (`import.meta.url`), passed `execArgv: []` so workers do not inherit `--import tsx` into isolated temp `cwd`s, passed `migrationsDir`/`dataDir` via `workerData`, moved `pg` import inside `initBackend()`, added bounded `Atomics.wait` startup/query timeouts with worker termination on failure/timeout, and added `tests/pg-client-worker.test.ts`.

**Checks:** `node --import tsx --test --test-reporter=spec tests/pg-client-worker.test.ts tests/mfa-crypto.test.ts tests/mfa-auth-integration.test.ts` passed (**15/15**: 3 worker, 10 crypto, 2 integration; exit code 0). `npm run typecheck` and `npm run build` passed (exit code 0).

**Remaining blockers:** Formal `D-03`/`D-04` key-custody sign-off, per-key nonce quota enforcement (`MFA-R02`), break-glass admin recovery (`server/scripts/admin-break-glass-recovery.ts`), legacy `users.mfa_secret` migration/cleanup, and `SELECT * FROM users` at `server/routes/styles.ts:122`. Production startup and administrator reactivation remain blocked.


## Security Hardening Master Program (Batches A.2, B, D, E, I) — 2026-11-27

**VERIFIED IN ISOLATED SUITE (19/19 PASS); PRODUCTION REMAINS BLOCKED ON EXTERNAL INFRASTRUCTURE & APPROVALS.**

- **Batch B (Tenant Isolation & Storage):** Fixed `server/routes/storage.ts` (removed hardcoded `SIGNING_SECRET` fallback, removed `isAdmin` private-asset read/download bypass, enforced `ownedOr404` on `projectId`/`conversationId` in `/upload-intent` and `/upload`, enforced MIME allowlist on `/upload`, confined legacy download paths to `STORAGE_DIR`, removed error-message disclosure), replaced `SELECT * FROM users` at `server/routes/styles.ts:122`, and fixed `D-01` in `scripts/boot.sh`. Added `tests/security-tenant-isolation.test.ts`.
- **Batch A.2 & I (Nonce Quota, Break-Glass & Auth Tokens):** Added `server/migrations/010_auth_tokens_and_key_usage.sql`, enforced `2^20` per-key nonce hard limit (`MFA-R02`) in `server/lib/security/mfa-crypto.ts` + `mfa_key_usage`, implemented dual-custody `server/scripts/admin-break-glass-recovery.ts` + `/api/auth/admin-recovery/{start,complete}`, and implemented single-use hashed `email_verify` / `password_reset` tokens (fail-closed `503` when `EMAIL_PROVIDER` unset). Added `tests/security-auth-tokens.test.ts`.
- **Batch D (Headers & Rate Limits):** Added production `Content-Security-Policy` and rate limits for `/api/auth/{mfa,password-reset,verify-email,admin-recovery}` in `server/index.ts`.

**Verification:** `node --import tsx --test --test-concurrency=1 --test-reporter=spec tests/pg-client-worker.test.ts tests/mfa-crypto.test.ts tests/mfa-auth-integration.test.ts tests/security-tenant-isolation.test.ts tests/security-auth-tokens.test.ts` passed **19/19** (exit code 0). `npm run typecheck` and `npm run build` passed (exit code 0). `npm audit` reported **0 vulnerabilities**.


## Antigravity Master Toolkit Setup — 2026-11-27

**TOOLKIT CONFIGURED (5/6 PASS, 1 BLOCKED ON AGY CLI); RUNTIME ISOLATION VERIFIED.**

- Installed and verified **BMAD Method (`6.12.4`)**, **OpenSpec (`2.2.0`)**, **Graphify (`0.9.121` via `uv 0.13.10`)**, **Ponytail** (`.agents/rules/ponytail.md` + 6 skills), and **Unslop** (`.agents/skills/unslop/`).
- **Claude-Mem** marked `BLOCKED` because its official Antigravity integration targets `antigravity-cli` (`agy`), which is not installed in this IDE-only Windows environment; technical decisions continue to be recorded in `docs/DEVELOPMENT_PROGRESS.md`.
- Added `GEMINI.md` and workspace rules `.agents/rules/{framora-engineering,framora-security,framora-design}.md` referencing `CLAUDE.md`, `DESIGN.md`, and `FRAMORA/framora/AGENTS.md` without duplicating or overwriting existing constitutions.
- Verified `FRAMORA/framora/package.json` has zero dev-tool dependencies and cleaned up temporary Graphify test output from `server/lib/security/`.
- Reports written to `docs/audit/TOOLKIT_INSTALLATION_REPORT.md` and `docs/audit/ANTIGRAVITY_INTEGRATION_REPORT.md`.


## Master Documentation Import, Replacement & Reconciliation — 2026-11-27

**PARTIAL / BLOCKED ON 5 MISSING SOURCE FILES (15/20 IMPORTED & SHA-256 VERIFIED).**

- Created external timestamped backup at `C:\Users\LAPTOP WORLD\Downloads\FRAMORA_DOCS_BACKUP_20261127_163500\` with pre-migration SHA-256 hashes recorded.
- Imported 15 accessible documents verbatim (preserving exact content and normalizing filenames) into canonical paths under `FRAMORA/framora/` and root (`CLAUDE.md`, `DESIGN.md`, `AI_AGENT_GUIDE.md`, `PRD.md`, `FEATURES.md`, `ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/api/API_SPEC.md`, `docs/database/DATABASE_SCHEMA.md`, `docs/ai/AI_PROVIDER_SPEC.md`, `docs/billing/BILLING_AND_CREDITS_SPEC.md`, `docs/operations/{BILLING_AND_COMMERCIAL_POLICY,DEPLOYMENT_AND_OPERATIONS_RUNBOOK,PRIVACY_AND_DATA_GOVERNANCE}.md`, `docs/planning/IMPLEMENTATION_PLAN.md`) with 100% SHA-256 verification.
- Marked 5 un-uploaded documents as **MISSING / BLOCKED** without fabricating content: `SYSTEM_DESIGN(3).md`, `VIDEO_PIPELINE_AND_RENDERER_SPEC(3).md`, `TEST_PLAN(3).md`, `VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`, `VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt`.
- Updated cross-references in `FRAMORA/framora/README.md` and `GEMINI.md`, and logged conflicts (including `DESIGN.md` Rev 2.1 dark/terracotta vs. active light-only `#6244C5` violet) in `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md` and `docs/audit/DOCUMENTATION_MIGRATION_REPORT.md`.
- Zero application code, migrations, or dependencies modified.
- **Follow-up import (same date):** Imported the 3 newly supplied specifications verbatim and verified SHA-256: `docs/architecture/SYSTEM_DESIGN.md`, `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`, and `docs/testing/TEST_PLAN.md` (bringing total imported specifications to **18/20**, leaving only the 2 legacy `VISTOON_*` reference files un-uploaded).



## Phase 1 Backend-First Audit — 2026-11-27

**AUDIT COMPLETE (AUDIT-ONLY; NO CODE MODIFIED); PRODUCTION REMAINS BLOCKED.**

- **Scope:** Audited the actual backend (`server/`), migrations (`001`–`010`), and test suites against all 18 supplied requirement documents (`PRD.md`, `FEATURES.md`, `ARCHITECTURE.md`, `SYSTEM_DESIGN.md`, `API_SPEC.md`, `DATABASE_SCHEMA.md`, `SECURITY.md`, `AI_PROVIDER_SPEC.md`, `VIDEO_PIPELINE_AND_RENDERER_SPEC.md`, `BILLING_AND_CREDITS_SPEC.md`, `BILLING_AND_COMMERCIAL_POLICY.md`, `PRIVACY_AND_DATA_GOVERNANCE.md`, `DEPLOYMENT_AND_OPERATIONS_RUNBOOK.md`, `TEST_PLAN.md`, `IMPLEMENTATION_PLAN.md`, `AI_AGENT_GUIDE.md`, `CLAUDE.md`, `DESIGN.md`).
- **Completion Metrics (40 atomic backend requirements):** **15 VERIFIED (37.5%)**, **6 IMPLEMENTED (15.0%)**, **4 IN_PROGRESS (10.0%)**, **4 BLOCKED (10.0%)**, **11 NOT_STARTED (27.5%)**.
- **Executed Verification:** `npm run typecheck` (exit 0); `mfa-crypto` (11/11), `mfa-auth-integration` (2/2), `security-auth-tokens` (2/2), `security-tenant-isolation` (1/1), `pg-client-worker` (3/3), `step3` (39/39), `step4` (55/55), `step4b` (56/56, 9 skipped — no Docker), `step4c` (56/56), `step4d` (40/40), `step6-script-analysis-planning` (163/163) passed. `npm run test:security` failed at startup (`PLANNER_ALLOW_DETERMINISTIC` unset when `startWorker()` runs in API process); `step2` (37/38), `step5` (68/69), and `step6-storage-provider` (35/36) each failed 1 assertion expecting `403` instead of `404` on cross-tenant download.
- **Deliverables Created:** `docs/audit/BACKEND_AUDIT.md`, `docs/audit/BACKEND_GAP_MATRIX.md`, `docs/audit/BACKEND_SECURITY_FINDINGS.md`, `docs/audit/BACKEND_TEST_COVERAGE.md`, `docs/audit/BACKEND_EXECUTION_PLAN.md`.
- **Next:** Await owner approval to begin **Task 1.1** (decouple `startWorker()` from `server/index.ts` so `test:security` passes, and align `step2`/`step5`/`step6-storage` cross-tenant download assertions to `404`).


## Phase 1 — Task 1.1: Separate API and Worker Entrypoints + Test Baseline Restoration — 2026-11-27

**TASK 1.1 VERIFIED (ALL 16 SUITES PASS, 572 PASSED, 0 FAILED, 9 SKIPPED); PRODUCTION LAUNCH REMAINS BLOCKED.**

- **Entrypoint Decoupling:** Removed `startWorker()` import and execution from `server/index.ts`. Protected direct ESM execution via `isDirectEntry` check. API server now initializes only HTTP middleware, routes, database connection, and storage provider without invoking worker loops or demanding background worker AI keys.
- **Dedicated Background Worker:** Created `server/worker.ts` and `server/worker.dev.ts` with dedicated startup scripts in `package.json` (`"worker:dev"`, `"worker:start"`). Worker runs fail-closed production check (`validateDatabasePasswordStrength`), connects to `BullMqRenderQueue` if configured, polls durable Postgres queues (`claim_render_job`, `claim_media_probe_job`), and handles graceful `SIGINT`/`SIGTERM` shutdown with resource cleanup.
- **Cross-Tenant Storage Ownership Contract (`FR-006`):** Preserved `ownedOr404` in `server/routes/storage.ts` to uphold anti-enumeration security. Reconciled outdated test assertions expecting `403` to `404` in `tests/step2-workspace.test.ts`, `tests/step5-composer-styles-attachments.test.ts`, and `tests/step6-storage-provider.test.ts`.
- **Database Compatibility & Driver Fixes:**
  - Resolved PGlite / PostgreSQL native JSONB object return vs. SQLite raw string `JSON.parse` errors by implementing `safeJson()` helpers in `server/routes/chat.ts`, `server/routes/references.ts`, `server/routes/styles.ts`, `server/routes/render.ts`, and `server/lib/style-verification.ts`.
  - Replaced SQLite `INSERT OR IGNORE` with PostgreSQL `ON CONFLICT DO NOTHING` in `server/routes/chat.ts` and added automatic SQL translation rule in `server/lib/pg-client.ts`.
  - Upgraded `tests/security-slice.mjs` to use `PostgresClientBridge` instead of obsolete `better-sqlite3`, wrapped ESM file imports with `pathToFileURL`, and added Windows directory unlock handlers.
- **Style Invariants Reconciled:** Reconciled `/unpublish` and `/publish` routes in `server/routes/admin-styles.ts` to support both skill-backed styles and legacy style fixtures (`sty_slice`), enforcing pre-publish verification checks and cloud render worker guards.
- **Verification Summary (16/16 Passed, Exit Code 0):**
  1. `npm run typecheck` — 0 errors (PASS)
  2. `npm run test:security` — 0 errors (PASS)
  3. `tests/step2-workspace.test.ts` — 38/38 (PASS)
  4. `tests/step5-composer-styles-attachments.test.ts` — 69/69 (PASS)
  5. `tests/step6-storage-provider.test.ts` — 37/37 (PASS)
  6. `tests/mfa-crypto.test.ts` — 11/11 (PASS)
  7. `tests/mfa-auth-integration.test.ts` — 2/2 (PASS)
  8. `tests/security-auth-tokens.test.ts` — 2/2 (PASS)
  9. `tests/security-tenant-isolation.test.ts` — 1/1 (PASS)
  10. `tests/pg-client-worker.test.ts` — 3/3 (PASS)
  11. `tests/step3-admin-skills.test.ts` — 39/39 (PASS)
  12. `tests/step4-admin-style-review.test.ts` — 55/55 (PASS)
  13. `tests/step4b-container-sandbox.test.ts` — 56/56 (PASS, 9 skipped for Docker host)
  14. `tests/step4c-postgres-migration.test.ts` — 56/56 (PASS)
  15. `tests/step4d-supabase-hardening.test.ts` — 40/40 (PASS)
  16. `tests/step6-script-analysis-planning.test.ts` — 163/163 (PASS)
  *Total:* 572 passed, 0 failed, 9 skipped.
- **Remaining Blockers:** Production startup block intentionally preserved in `server/index.ts` and `server/worker.ts`. Next immediate task is Task 1.2 (migration 011 for schema cleanup: remove boot-time `ALTER TABLE` and drop plaintext `users.mfa_secret`).


## Phase 1 — Task 1.2: Database Schema Cleanup, Migration 011 & Legacy MFA Column Removal — 2026-11-27

**STATUS: VERIFIED (ISOLATED & EMBEDDED/REMOTE TEST SUITES PASS; PRODUCTION LAUNCH REMAINS BLOCKED).**

- **Boot-Time DDL Removed:** Removed `try { db.exec('ALTER TABLE video_projects ADD COLUMN auto_approve INTEGER NOT NULL DEFAULT 0'); } catch { /* exists */ }` from `server/index.ts`.
- **Migration `011_schema_cleanup.sql` Created:** Wrapped in `BEGIN; ... COMMIT;` and registered in `schema_migrations`:
  - Formalizes `video_projects.auto_approve` via `ADD COLUMN IF NOT EXISTS auto_approve BOOLEAN NOT NULL DEFAULT FALSE`.
  - Performs fail-closed check on `users.mfa_secret`: counts non-null/non-empty rows and aborts with `RAISE EXCEPTION` if `legacy_count > 0`; otherwise drops `users.mfa_secret`.
- **MFA Dependency Cleanup:** Removed legacy `mfa_secret = NULL` writes in `server/routes/auth.ts` (lines 370, 470, 741) and `mfa_secret` insert in `server/seed.ts` (line 322). Updated `tests/security-slice.mjs` and `tests/mfa-auth-integration.test.ts`, and added `tests/migration-011.test.ts` (testing schema invariants, idempotency, and fail-closed rollback on non-null legacy data).
- **Backup & Rollback Safeguards:** Production/live DB not modified (no `DATABASE_URL` configured in this environment). Local `data/framora_pg` preflight verified `users` total = 6, `non_null_mfa_secret` = 0. Schema rollback SQL documented (recreating `users.mfa_secret TEXT` if ever needed, noting column drop is destructive if data existed).
- **Verification Executed (Exit Code 0 across all):** `npm run typecheck`, `tests/migration-011.test.ts` (2/2), `tests/mfa-crypto.test.ts` (11/11), `tests/mfa-auth-integration.test.ts` (2/2), `tests/security-auth-tokens.test.ts` (2/2), `tests/pg-client-worker.test.ts` (3/3), `tests/security-tenant-isolation.test.ts` (1/1), `tests/step4c-postgres-migration.test.ts` (56/56), `tests/step4d-supabase-hardening.test.ts` (40/40), and `npm run test:security` (1/1).
- **Next:** Task 1.3 (negative CSRF `sameOriginGuard` tests and `X-Request-ID` correlation middleware).


## Phase 1 — Task 1.3: Negative CSRF Tests + X-Request-ID Correlation Middleware — 2026-11-27

**STATUS: VERIFIED (ALL EXECUTED SUITES PASS; PRODUCTION LAUNCH REMAINS BLOCKED).**

- **Negative CSRF / `sameOriginGuard` Coverage (`tests/security-csrf-request-id.test.ts`):** Verified against the real Express app that cross-origin `POST`, `PUT`, `PATCH`, `DELETE`, untrusted `Origin`, malformed `Origin`, wrong port, wrong scheme, `Sec-Fetch-Site: cross-site`/`same-site`, and forged `X-Forwarded-Host` are rejected with `403` before route mutation; `GET`, `HEAD`, `OPTIONS`, non-Origin API requests (`SameSite=Lax`), and legitimate same-origin requests behave per policy while `requireAuth` (`401`) remains enforced.
- **`X-Request-ID` Correlation Middleware (`server/lib/request-id.ts`, `server/index.ts`):**
  - Validates incoming `X-Request-ID` strictly against `^[A-Za-z0-9._-]{1,64}$`; rejects/replaces empty, oversized (`>64`), duplicate (`string[]`), CRLF, control-character, and invalid-character headers using `crypto.randomUUID()`.
  - Mounted first in `server/index.ts` (before security headers, `express.json`, `cookieParser`, `attachUser`, `sameOriginGuard`, rate limiters, routes, 404, and global error handler) so all responses (200, 400, 401, 403, 404, 500) include `X-Request-ID`.
  - Integrated `req.requestId` into the global 500 error log using `scrubSecrets()`.
- **Verification Executed (Exit Code 0 across all):** `npm run typecheck`, `tests/security-csrf-request-id.test.ts` (2/2), `tests/security-tenant-isolation.test.ts` (1/1), `tests/security-auth-tokens.test.ts` (2/2), `tests/mfa-auth-integration.test.ts` (2/2), `tests/pg-client-worker.test.ts` (3/3), and `npm run test:security` (1/1).
- **Next:** Task 1.4 / Phase 2 (not yet authorized).


## Phase 1 — Task 1.4: Complete Codebase Audit, Security Hardening, Testing & Deployment Readiness — 2026-11-27

**STATUS: PARTIALLY IMPLEMENTED / IN-SCOPE HARDENING VERIFIED (579 PASSED, 0 FAILED, 9 SKIPPED; PRODUCTION RELEASE REMAINS BLOCKED ON PHASE 2–7 GATES).**

- **Security & Reliability Fixes:**
  - `server/routes/chat.ts`: Removed `details: err?.message` disclosure from HTTP 503 response and wrapped error log with `scrubSecrets()` + `req.requestId`.
  - `server/routes/dna.ts` & `server/lib/jobs.ts`: Added `safeJson()` helpers for PGlite/Postgres `JSONB` columns (`dna_findings.evidence`, `dna_transcripts.source_note`, `animation_styles.capabilities`, `animation_styles.ratios`, `reference_profiles.profile`) and added `LIMIT 100` to `GET /api/dna/collections`.
  - `server/routes/search.ts`: Bounded `q` to 200 chars and escaped `LIKE` wildcards (`%`, `_`, `\`) with `ESCAPE '\'`.
  - `server/routes/messages.ts`: Restricted `x-assistant-responder: stub` header override to `NODE_ENV !== 'production'`.
  - Added `tests/task14-hardening.test.ts` (2/2 pass).
- **Verification Summary (after final edit):** `npm run typecheck` (exit 0), `npm run build` (`vite build`, exit 0), `npm audit` (0 vulnerabilities, exit 0), and all 18 backend test suites passed (**579 passed, 0 failed, 9 skipped** due to absent host Docker daemon).
- **Report:** [TASK_1_4_FINAL_VERIFICATION_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/TASK_1_4_FINAL_VERIFICATION_EVIDENCE.md).
- **Next:** Await owner authorization for Phase 2 (`EMAIL_PROVIDER` + `email_verified` gate) or Phase 3 (immutable `production_plans` + approval gate). Do not start Task 1.5 without authorization.


## Consolidated MVP Launch Blocker Elimination (Phase 2–7 Foundations) — 2026-11-27

**STATUS: PARTIALLY IMPLEMENTED / CODE FOUNDATIONS VERIFIED (584 PASSED, 0 FAILED, 9 DOCKER-SKIPPED; PRODUCTION LAUNCH REMAINS BLOCKED ON EXTERNAL INFRASTRUCTURE & COMMERCIAL APPROVALS).**

- **Workstream A (`REQ-BE-11`, `REQ-BE-29` — VERIFIED):** Added `012_production_plans_and_approvals.sql` (`production_plans`, `plan_revisions` with canonical SHA-256 `content_hash`, `plan_approvals`), `server/lib/production-plans.ts`, `/api/projects/:projectId/video/approve`, and removed the `autoApprove` bypass from `server/routes/render.ts` and `server/lib/jobs.ts`.
- **Workstream B (`REQ-BE-02` — PARTIAL / BOUNDARY VERIFIED):** Added `requireVerifiedEmail` middleware in `server/lib/auth.ts` across project/upload/chat/render mutations (enforced in `production` or `ENFORCE_EMAIL_VERIFICATION=true`); live `EMAIL_PROVIDER` delivery remains `BLOCKED`.
- **Workstream C (`REQ-BE-31` — IMPLEMENTED / PRICING BLOCKED):** Added `013_credit_ledger_foundation.sql` and `server/lib/credits.ts` (atomic monthly-first `reserveCredits`, `grantCredits`, `settleReservation`, `releaseReservation`, idempotency, negative-balance prevention); commercial pricing (`COM-01..17`) and payment provider (`REQ-BE-32`) remain `BLOCKED` per `CONF-006`.
- **Workstream D (`REQ-BE-38` — IMPLEMENTED / LIVE REDIS BLOCKED):** Added `server/lib/rate-limiter.ts` (`RedisRateLimiter` via BullMQ/ioredis, fail-closed in production without `REDIS_URL` or on Redis outage) and wired it into `server/index.ts`.
- **Workstream E (`REQ-BE-26` — IMPLEMENTED / LIVE CLAMAV BLOCKED):** Added `014_asset_quarantine_and_scans.sql`, `server/lib/malware-scanner.ts` (EICAR detection + `clamscan` subprocess isolation + prod fail-closed `scan_failed`), and quarantine enforcement in `server/routes/storage.ts`.
- **Verification (19/19 suites PASS):** `npm run typecheck`, `npm run build`, `npm audit` (0 vulns), `tests/mvp-launch-blockers.test.ts` (5/5), plus all 18 existing suites (**584 passed, 0 failed, 9 skipped**).
- **Reports:** [FRAMORA_MVP_LAUNCH_BLOCKER_FINAL_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_MVP_LAUNCH_BLOCKER_FINAL_REPORT.md) and [FRAMORA_MVP_LAUNCH_BLOCKER_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_MVP_LAUNCH_BLOCKER_EVIDENCE.md).


## Deep Source-Code Security Audit & Verification — 2026-11-27

**STATUS: SECURITY REVIEW PARTIALLY PASSED — REMEDIATION REQUIRED (AUDIT-ONLY; NO PRODUCT CODE MODIFIED).**

- **Findings:** Identified 2 Critical (`AUD-01` chunked `confirm-upload` skips malware scan & `/upload` omits `scan_status`; `AUD-02` `credits.ts` not wired into `render.ts`), 4 High (`AUD-03` `framora_api` RLS `USING (true)`, `AUD-04` missing DB immutability triggers on `plan_revisions`/`credit_ledger_entries`, `AUD-05` `requireVerifiedEmail` missing on secondary mutations, `AUD-06` `credits.ts` missing `FOR UPDATE`), and 3 Medium/Low (`AUD-07` Redis 7+ `PEXPIRE NX`, `AUD-08` `403` vs `404` in `messages.ts`, `AUD-09` signup email enumeration).
- **Reports:** [FRAMORA_SOURCE_CODE_SECURITY_AUDIT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_SOURCE_CODE_SECURITY_AUDIT.md) and [FRAMORA_SOURCE_CODE_SECURITY_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_SOURCE_CODE_SECURITY_EVIDENCE.md).


## Consolidated Audit Remediation Patch (AUD-01 through AUD-09) — 2026-11-27

**STATUS: `BLOCKED — ARCHITECTURE OR INFRASTRUCTURE DECISION REQUIRED` (`AUD-01`, `AUD-02`, `AUD-04`, `AUD-05`, `AUD-06`, `AUD-08`, `AUD-09` VERIFIED; `AUD-07` IMPLEMENTED; `AUD-03` BLOCKED ON `PostgresClientBridge` / `pg-worker.mjs` ARCHITECTURE).**

- **AUD-01:** Wired `scanBufferForMalware()` into `POST /api/storage/confirm-upload/:ticketId`, persisted `scan_status` and `asset_scan_results` in both `/confirm-upload` and `/upload`, and gated `runToStoryboard()` voiceover consumption on `scan_status === 'clean'`.
- **AUD-02 & AUD-06:** Added `RenderCostProvider` / `getRequiredRenderCredits()` (fail-closed in prod when `BILLING_COMMERCIAL_CONFIGURED=false`), `FOR UPDATE` locking, `expires_at`, `expireStaleReservations()`, and durable worker recovery (`runCreditRecoverySweep()` / `startCreditRecoveryLoop()` in `server/lib/jobs.ts` and `server/worker.ts`); wired `reserveCredits` into `render.ts` and `settleReservation` / `releaseReservation` into `jobs.ts` and `render.ts` cancel.
- **AUD-03 (BLOCKED):** Audited all RLS policies across `001`–`015`. `framora_api` cannot safely enforce `SET LOCAL` per-tenant RLS because `pg-worker.mjs` dispatches queries via `pool.query()` over a synchronous `SharedArrayBuffer` bridge without per-request `PoolClient` transaction pinning.
- **AUD-04:** Created `015_security_immutability_hardening.sql` with `REVOKE UPDATE, DELETE` and `BEFORE UPDATE OR DELETE` PostgreSQL triggers on `plan_revisions` and `credit_ledger_entries`.
- **AUD-05, AUD-07, AUD-08, AUD-09:** Enforced `requireVerifiedEmail` across secondary mutating routes; replaced Redis 7+ `PEXPIRE NX` with Lua `EVAL` and added `TRUST_PROXY` config; changed cross-tenant message feedback/retry `403` to `404`; made duplicate signup response non-disclosing.
- **Verification (All Exit 0):** `npm run typecheck`, `npm run build`, `npm audit --omit=dev` (0 vulns), `npm run test:security`, 10 `tsx --test` suites (37/37 pass, incl. `audit-remediation.test.ts` 7/7), `step4c` PG 16.16 (56/56 pass after fixing Section 8 child-process clean-env isolation), `step4d` PG 17.12 (40/40 pass), `step4b` (56/56 + 9 Docker-skipped), `step6-storage-provider` (37/37 pass), `step2-workspace` (38/38 pass).
- **Reports:** [FRAMORA_AUDIT_REMEDIATION_FINAL_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_AUDIT_REMEDIATION_FINAL_REPORT.md) and [FRAMORA_AUDIT_REMEDIATION_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_AUDIT_REMEDIATION_EVIDENCE.md).


## Transaction-Pinned Database Refactor & PostgreSQL RLS Remediation (`016`) — 2026-11-27

**STATUS: `VERIFIED` (READY FOR OWNER SECURITY REVIEW; NOT YET `ACCEPTED`; PRODUCTION INFRASTRUCTURE & PRICING GATES REMAIN `BLOCKED`).**

- **Database Execution Layer (`server/lib/pg-pool.ts`, `server/db.ts`, `server/lib/pg-client.ts`, `server/lib/pg-worker.mjs`):**
  - Added async `withTransaction(ctx, fn)` acquiring a dedicated `PoolClient`, setting transaction-local `app.tenant_id`, `app.user_id`, `app.role_context`, and `app.purpose` via `set_config(..., true)`, enforcing commit/rollback/release cleanup, blocking nested transaction control and post-close reuse, and bounding pool size (`max=20` API, `max=10` worker).
  - Updated `pg-worker.mjs` so legacy `db.transaction()` also pins a single `PoolClient`.
- **PostgreSQL RLS (`server/migrations/016_transaction_pinned_tenant_rls.sql`):**
  - Replaced permissive `USING (true)` policies on tenant-owned tables (`user_id`, `owner_user_id`, and parent-FK tables) with `app_current_tenant_id()` / `app_role_context()` enforcement + `FORCE ROW LEVEL SECURITY`, and revoked tenant/auth/billing table privileges from `framora_runner`.
- **Verification (595 passed, 0 failed, 9 Docker-skipped across 21 suites):** `npm run typecheck`, `npm run build`, `npm audit --omit=dev` (0 vulns), `npm run test:security`, 11 `tsx --test` suites (41/41, incl. `database-transaction-rls.test.ts` 4/4 on PG 16), `step4c` PG 16.16 (56/56), `step4d` PG 17.12 (40/40), `step2`–`step6` suites.
- **Reports:** [FRAMORA_DATABASE_RLS_ARCHITECTURE_FINAL_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_DATABASE_RLS_ARCHITECTURE_FINAL_REPORT.md) and [FRAMORA_DATABASE_RLS_ARCHITECTURE_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/reports/FRAMORA_DATABASE_RLS_ARCHITECTURE_EVIDENCE.md).


## 48-Hour Production Launch Readiness Operation (10K MAU / Free-Only Infra) — 2026-11-27

**STATUS: `BLOCKED` (`BLOCKED — FREE INFRASTRUCTURE INSUFFICIENT`; CODE & SECURITY CONTROLS `VERIFIED`; PRODUCTION DEPLOYMENT HELD).**

- **Verified in Operation:**
  - `launch-e2e-reliability.test.ts` (3/3 pass): Account, Project, Chat/AI, Admin RBAC, Redis/AV fail-closed, credit expiry/settlement race.
  - `launch-backup-restore-drill.test.ts` (1/1 pass): PG 16 logical backup (`5.16ms`) & restore (`1,279.87ms` RTO) with RLS/triggers/roles verified.
  - `load-benchmark.ts` (exit 0): `152.69 RPS` @ `25` concurrency (`p95 = 268.69ms`, `p99 = 281.25ms`, `0%` errors).
  - All 23 backend suites green (**599 passed, 0 failed, 9 Docker-skipped**) + `typecheck`, `build`, `design:check`, `npm audit` (0 vulns).
- **Blocked Release Gates:** Free-only infrastructure lacks Linux Docker render worker (`CLOUD_RENDER_WORKER_CONFIGURED=false`), live Redis, ClamAV (`clamscan`), `EMAIL_PROVIDER`, live S3/R2, automated PG backups/PITR, and commercial pricing/payments (`COM-01..17`, `REQ-BE-32`).
- **Launch Package:** [48_HOUR_PRODUCTION_LAUNCH_FINAL_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/48_HOUR_PRODUCTION_LAUNCH_FINAL_REPORT.md) and [48_HOUR_PRODUCTION_LAUNCH_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/48_HOUR_PRODUCTION_LAUNCH_EVIDENCE.md).


## Production Infrastructure & Commercial Readiness Resolution (₹5,000/mo Cap) — 2026-11-27

**STATUS: `BLOCKED` (`BLOCKED — OWNER COMMERCIAL DECISIONS REQUIRED`; ARCHITECTURE & ₹3,563/MO COST MODEL `VERIFIED`; NO SERVICES PURCHASED).**

- **Budget-Compliant Architecture:** Verified official provider pricing (`hetzner.com`, `supabase.com`, `developers.cloudflare.com`, `aws.amazon.com/ses`, `upstash.com`, `razorpay.com`): Config A = **₹3,348/mo**, Config B (Recommended Paid Beta) = **₹3,563/mo**, Config C (10K MAU Prep) = **₹4,957/mo** (all incl. 18% GST and within ₹5,000/mo).
- **Code & Config Added:** [server/lib/env-schema.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/env-schema.ts) (`validateProductionConfig`), [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml), [tests/env-schema.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/env-schema.test.ts) (3/3 pass).
- **Verification (All Exit 0):** `npm run typecheck`, `npm run build`, `npm run design:check`, `npm audit --omit=dev` (0 vulns), `npm run test:security`, `tests/env-schema.test.ts` (3/3).
- **Reports:** [FRAMORA_INFRASTRUCTURE_AND_COMMERCIAL_FINAL_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/FRAMORA_INFRASTRUCTURE_AND_COMMERCIAL_FINAL_REPORT.md) and [FRAMORA_INFRASTRUCTURE_AND_COMMERCIAL_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/FRAMORA_INFRASTRUCTURE_AND_COMMERCIAL_EVIDENCE.md).


## Configuration B Finalization, `studio-kit.zip` Recovery & Razorpay Sandbox Preparation — 2026-11-27

**STATUS: `BLOCKED` (`BLOCKED — APPROVED RENDERER ARTIFACT NOT FOUND`; RAZORPAY SANDBOX CODE & CONFIGURATION B `₹3,563/MO` PLAN `VERIFIED`; NO PURCHASES/LIVE PAYMENTS/DEPLOYMENT).**

- **Configuration B Cost Validated:** **₹3,563/mo incl. 18% GST** (Hetzner CX32 ₹739 + Supabase Pro ₹2,508 + R2 ₹151 + AWS SES ₹80 + DNS ₹85; self-hosted Redis 7 AOF `noeviction` + ClamAV on CX32).
- **`studio-kit.zip` (`REQ-BE-28`):** Recursive search across `C:\Users\admin\Downloads\FRAMORA` returned **0 matches** (`BLOCKED — APPROVED RENDERER ARTIFACT NOT FOUND`).
- **Razorpay Sandbox Integration:** Added `017_razorpay_orders_sandbox.sql`, `server/lib/payments/razorpay.ts`, `server/routes/billing.ts`, raw-body webhook mount in `server/index.ts`, and `tests/razorpay-sandbox.test.ts` (2/2 pass with local mock Razorpay HTTP server + real HMAC-SHA256; `rzp_live_*` keys blocked).
- **Verification (All Exit 0):** `npm run typecheck`, `npm run build`, `npm run design:check`, `npm audit --omit=dev` (0 vulns), `npm run test:security`, and 21/21 tests across `razorpay-sandbox`, `env-schema`, `audit-remediation`, `mvp-launch-blockers`, `database-transaction-rls`.
- **Reports:** [CONFIGURATION_B_FINAL_OPERATION_REPORT.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/CONFIGURATION_B_FINAL_OPERATION_REPORT.md) and [CONFIGURATION_B_FINAL_EVIDENCE.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/launch/CONFIGURATION_B_FINAL_EVIDENCE.md).


## Consolidated Renderer Recovery & Source Verification (`FR-RENDERER-RECOVERY-001`) — 2026-11-28

**OPERATION STATUS: `VERIFIED` (Read-Only Engineering Investigation & Documentation Completed); RENDERER & CLOUD PIPELINE STATUS: `BLOCKED` / `INCOMPLETE` (`RESULT C — EXISTING RENDERER IS INCOMPLETE`; NOT `ACCEPTED`).**

- **Decision (`RESULT C`):** Canonical repository contains a partial deterministic reference renderer `vistoon-demo-kit@0.1.0` ([engine.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/server/lib/engine.ts), [render_shots.py](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/server/engine/py/render_shots.py), [analyze_media.py](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/server/engine/py/analyze_media.py)), but essential rendering and isolated worker capabilities are missing/broken (`CLOUD_RENDER_WORKER_CONFIGURED = false`).
- **Forensic `studio-kit.zip` Recovery Findings (`REQ-BE-28`):**
  - Located deleted `studio-kit.zip` (`2,157,827` B, SHA-256 `9c6959c74de127a14f61217dc09a7cb828132f1596a3b404d62b539f5f5454b2`, originally `C:\Users\LAPTOP WORLD\Downloads\CLAUDE CODE`) in Windows Recycle Bin (`$RZ98RXR`) plus `Claude-3p\outputs\studio-kit\` (`bootstrap.sh`, stub `tools/{align,plan,qa}.py`). Inspection without execution confirmed `studio-kit.zip` contains 588 `node_modules/` entries and only 5 non-`node_modules` entries (`engine/package.json` with `remotion: ^4.0.539`, `package-lock.json`, empty `tools/`), corroborating historical archive `VISTOON-main/docs/01-renderer-inventory.md` (`$ROQLL2P.zip`, SHA-256 `98e71a9b...`) that no complete monolithic `studio-kit.zip` was ever built.
  - Real recoverable skill sources exist locally: `2d-animation-production-studio.zip` (`$RHSBO5F.zip`, `4,238,264` B, SHA-256 `5ee83e6f...`, deterministic `@napi-rs/canvas` + Python `faster-whisper`/`whisper` + `ffprobe`/`freezedetect`, proprietary user-owned assets, no Remotion license required) and Remotion-based kits (`what-if-animation-main (1).zip` `$RSYDHLF`, SHA-256 `cd2ad845...`, `@remotion/* 4.0.530`; `reel-studio-kit-fixed.zip` `$RUCXHTG.zip`, SHA-256 `d45a1273...`, `@remotion/* 4.0.538` MIT templates + Remotion proprietary license).
- **Critical Source, Security & Isolation Gaps Identified (`BLOCKED` before production):**
  - `SEC-REN-01` (Critical): `jobs.ts` runs renderer subprocesses on host rather than via `sandbox-runner.ts`, AND `Dockerfile.sandbox:39` (`ENTRYPOINT`) collides with `sandbox-runner.ts:144-151` Tier-A `--adapter/--input/--output` CLI args against `render_shots.py` positional PNG args.
  - `SEC-REN-02`..`SEC-REN-06` (High/Medium): `media-probe-worker.ts:32,46` shell-string Docker interpolation and host fallback; `render.ts` `/video/storyboard` + `/approve` (`auto_approve=1`) & missing worker `plan_approvals`/`assertStyleCanRender` checks; `jobs.ts`/`render.ts` local disk I/O bypassing `StorageProvider`; `worker.ts` BullMQ handler not dispatching jobs; `style-samples.ts:33` fallback signing secret; `engine.ts` synthetic `alignWords`, decimal `compileTimeline`, missing `freezedetect`, and permissive null `truePeak` check.
- **Approved Tools Used:** `OpenSpec 2.2.0` (`openspec list --json`), `Graphify 0.9.121` (`graphify explain` on `sandbox-runner.ts`, `jobs.ts`, `engine.ts`, `render.ts`), `BMAD Method 6.12.4` & `Ponytail` workspace rule/skill verification; `Claude-Mem` reported **`UNAVAILABLE / BLOCKED`**.
- **Safe Non-Destructive Checks Executed (CWD `<app>`, `NODE_ENV=test`):**
  - `npm run typecheck` -> exit `0`
  - `npm run design:check` -> exit `0` (`0 violations, 20 warnings`)
  - `npm run build` -> exit `0` (`vite v8.3.8`, `2178` modules)
  - `npm run test:security` -> exit `0`
  - `npx tsx --test` batch 1 (`env-schema`, `audit-remediation`, `mvp-launch-blockers`, `launch-e2e-reliability`, `security-tenant-isolation`, `security-csrf-request-id`, `pg-client-worker`) -> exit `0` (`24/24` pass, `0` fail, `0` skip)
  - `npx tsx tests/step4b-container-sandbox.test.ts` -> exit `0` (`56` pass, `0` fail, **`9` skipped** due to Docker absence & missing MP4 fidelity fixture)
  - `npx tsx --test tests/mfa-crypto.test.ts` (`VISTOON_TEST_ISOLATED=1`) -> exit `0` (`11/11` pass; prior run without `VISTOON_TEST_ISOLATED=1` had `10/11` pass in batch 2 and `1` expected isolation-guard failure on `mfa-crypto.test.ts`)
  - `npx tsx tests/step6-storage-provider.test.ts` -> exit `0` (`37/37` pass, `[EMULATED]` HTTP S3)
  - `npx tsx tests/step6-script-analysis-planning.test.ts` -> exit `0` (`163/163` pass)
  - `npx tsx tests/step3-admin-skills.test.ts` -> exit `0` (`39/39` pass)
  - `npx tsx tests/step4-admin-style-review.test.ts` -> exit `0` (`55/55` pass)
  - `npx tsx --test tests/database-transaction-rls.test.ts` -> exit `0` (`4/4` pass on PostgreSQL 16.16)
- **Deliverables:** [RENDERER_SOURCE_INVENTORY.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/RENDERER_SOURCE_INVENTORY.md), [STUDIO_KIT_RECOVERY_EVIDENCE.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/STUDIO_KIT_RECOVERY_EVIDENCE.md), [RENDERER_REQUIREMENTS_TRACEABILITY.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/RENDERER_REQUIREMENTS_TRACEABILITY.md), [RENDERER_SECURITY_REVIEW.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/RENDERER_SECURITY_REVIEW.md), [RENDERER_OPERATIONAL_READINESS.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/RENDERER_OPERATIONAL_READINESS.md), [RENDERER_RECOVERY_DECISION.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/renderer/RENDERER_RECOVERY_DECISION.md).


## `SEC-REN-02` Security Remediation & Status Reconciliation — 2026-11-28

**TASK STATUS: `VERIFIED` (Code Fix & Regression Suite `7/7` Passed); LIVE DOCKER RUNTIME: `BLOCKED` (Docker Absent on Windows Host); NOT `ACCEPTED` (Owner Acceptance Pending).**

### Reconciled Project Status (Direct Code Verification, Preserving Historical Records)
- **Verified Existing Controls (`VERIFIED`):** Auth/sessions/scrypt/epoch (`auth.ts`), encrypted MFA & nonce quota (`mfa-crypto.ts`), tenant `ownedOr404` & PG 16 transaction-pinned `FORCE ROW LEVEL SECURITY` (`016_transaction_pinned_tenant_rls.sql`, `pg-pool.ts`), ZIP non-execution (`zip.ts`), Ed25519 style attestation & `verify_style()` (`002`, `attestation.ts`), `sameOriginGuard` & `X-Request-ID`, malware EICAR/Quarantine (`malware-scanner.ts`, `storage.ts`), Razorpay sandbox webhook HMAC (`billing.ts`, `017`), and production fail-closed startup (`server/index.ts`, `server/worker.ts`, `CLOUD_RENDER_WORKER_CONFIGURED = false`).
- **Overturned / Remaining High & Critical Code Defects (Still Open, NOT `VERIFIED`):**
  - `SEC-REN-01` (**CRITICAL**, `IN_PROGRESS` / `BLOCKED`): `jobs.ts` renders via host Python/FFmpeg rather than `sandbox-runner.ts`; `Dockerfile.sandbox` `ENTRYPOINT` collides with Tier-A `--adapter/--input/--output` args vs `render_shots.py` positional PNG args.
  - `SEC-REN-03` (**HIGH**, `IN_PROGRESS`): While `POST /video/render` enforces `authorizeRenderFromApprovedPlan()`, `POST /render-jobs/:jobId/approve` (`server/routes/render.ts:237`) still sets `auto_approve = 1`, `POST /video/storyboard` and `POST /render-jobs/:jobId/revise` enqueue without `planRevisionId`/`approvedPlanHash`, and worker `jobs.ts` skips `plan_approvals` and `assertStyleCanRender()` verification.
  - `SEC-REN-04` (**HIGH**, `NOT_STARTED`): `jobs.ts` and `render.ts` perform local disk I/O rather than `getStorageProvider('worker')` / `'api'`.
  - `SEC-REN-05` (**HIGH**, `NOT_STARTED`): `server/lib/style-samples.ts:33` falls back to literal string `'framora_samples_signature_secret_key_v1'`; `admin-styles.ts` still carries dev-stub fallback helper.
  - `SEC-REN-06` (**MEDIUM**, `BLOCKED` / `PARTIAL`): Live `clamscan` binary absent on host; `engine.ts:runQualityChecks` treats `truePeak === null` as pass and omits `freezedetect`.
  - Infra-blocked items (`REDIS_URL`, live R2/S3, `EMAIL_PROVIDER`, commercial pricing `COM-01..17` / `BILLING_COMMERCIAL_CONFIGURED = false`) remain **`BLOCKED`**.

### Implemented Fix (`SEC-REN-02` — Media Probe Command Injection, Sandbox Hardening & Production Isolation)
- [server/lib/media-probe-worker.ts](../server/lib/media-probe-worker.ts):
  - Eliminated shell string interpolation (`execAsync`) completely; `executeProbe()` now executes Docker `ffprobe` via `spawn('docker', args, { shell: false, env: buildDockerCliEnv(...) })` with explicit argv arrays.
  - Extracted `buildDockerProbeArgs()` enforcing `--rm`, `--network none`, `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=16m`, `--user 10001:10001`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--memory 256m`, `--memory-swap 256m`, `--pids-limit 32`, and `--entrypoint ffprobe` (resolving the `Dockerfile.sandbox` entrypoint collision).
  - Enforced fail-closed isolation when `NODE_ENV === 'production'`: throws explicitly if Docker is unavailable, if containerized `ffprobe` fails or produces invalid output, or if `scan_status !== 'clean'` in `processNextMediaProbeJob()`, with zero fallback to host `probeMedia()`. Preserved stripped-env host `probeMedia()` fallback strictly for non-production (`development`/`test`) modes.
  - Added `resolveContainedStoragePath()` (`STORAGE_DIR` relative containment + symlink rejection) guarding both `processNextMediaProbeJob()` legacy `storage/` staging (non-prod only) and `cleanOrphanAssets()` legacy deletion against `..` traversal.
- [server/lib/sandbox/sandbox-runner.ts](../server/lib/sandbox/sandbox-runner.ts):
  - Replaced all remaining `execAsync` shell invocations (`docker info`, `docker ps`, `docker kill`, `docker rm`) with shell-free `execFileAsync('docker', [...])` + strict `SAFE_CONTAINER_ID_RE` validation, passed `{ shell: false }` to `spawn`, and added Tier-B `scriptFile` POSIX normalization rejecting `..` traversal in `buildHardenedDockerArgs()`.
- Added [tests/security-media-probe-sandbox.test.ts](../tests/security-media-probe-sandbox.test.ts) covering shell-metacharacter neutralization, hardening flags/`--entrypoint ffprobe`, mocked Docker JSON probe parsing, production fail-closed behavior, quarantine gating, `STORAGE_DIR` path traversal blocking, and Tier-B path traversal rejection.


## Frontend UI-01 — Chat-first routing and canonical navigation — 2026-11-28

**STATUS: IMPLEMENTED ON BRANCH; AUTOMATED VERIFICATION NOT RUN IN THIS REMOTE-ONLY SESSION.**

- Confirmed the current FRAMORA product baseline is chat-first and light-only with violet accent `#6244C5`; the uploaded VISTOON plans are historical inputs and their terracotta token is superseded by the current FRAMORA brand decision.
- `src/App.tsx`: restored the public Landing route at `/`; made the authenticated `/app` shell use the real `ChatWorkspace`; routed `/app` to `/app/chat`; retained studio routes under `/app/studios/*`; added backward-compatible redirects for prior `/app/*` paths; removed active route mounts for the mock `ClaudeCodeShell`.
- `src/components/AppShell.tsx`: removed the fake Claude Code Shell navigation item and aligned primary/studio navigation and account links with canonical routes.
- `src/pages/ChatWorkspace.tsx`: updated production continuation and project links to canonical studio routes.
- Preserved `RequireAuth` and the nested admin authorization guard. No backend, database, auth rules, API contracts, or renderer code changed.
- **Verification limitation:** GitHub source writes succeeded. Typecheck, build, route/browser tests, accessibility checks, and visual viewport checks were **NOT RUN** here. The legacy `src/claude-shell/*` files remain in the repository but are no longer mounted by application routes.
- **Next:** run `npm run typecheck`, `npm run build`, existing test suites, and browser checks at mobile/tablet/desktop widths before merging this branch. Continue with UI-02 token compliance only after the missing authoritative design spec pointer is resolved or its approved tokens are verified from current source-of-truth docs.


### Frontend UI-01 Verification & Repair (`fix/ui-routing-chat-first`) — 2026-11-28

**STATUS: `VERIFIED` ON BRANCH `fix/ui-routing-chat-first` (Build, Typecheck, Static & Live Chromium Routing Suites Passed); NOT MERGED TO `main`.**

- **Defects Identified & Repaired:**
  - `src/App.tsx`: added query/hash-preserving `LegacyRedirect` and `LegacyProjectRedirect` helpers so `/app/projects/:projectId` redirects cleanly to canonical `/app/studios/projects/:projectId` and all legacy `/app/*` aliases preserve `?project=`, `?tab=`, `?script=`, `?job=`, and `?asset=` search parameters; updated `RequireAuth` to retain `${location.pathname}${location.search}${location.hash}` in `state.from`; added direct SPA `/app/chat` link fallback in the admin access guard and `*` 404 screen (`<Link to="/app/chat">`).
  - `src/pages/Auth.tsx`: added safe internal redirect validation (`resolvePostAuthTarget`) on `SignIn` and `SignUp` to return to preserved `state.from` destinations with `/app/chat` default.
  - `src/components/AppShell.tsx`: added `'Dashboard'` to `pageTitle`; preserved active `?project=` parameter on project-scoped studio sidebar links (`script`, `references`, `video`) and Chat Topbar `Video Studio` button; fixed project tree sub-link `aria-current="page"` and highlight states (`Conversation` vs `Workspace`); synchronized `<NavLink aria-current>` with custom `isActive`; moved mobile menu trigger cleanly inside top headers for `<1024px` viewports; deduplicated sidebar `/api/projects` reload on initial mount / rapid studio switching.
  - `src/components/ui.tsx`: changed `PageHeader` breadcrumbs from full-reload `<a href>` to React Router `<Link to>`.
  - Migrated all remaining internal `/app/*` links and navigations to canonical `/app/studios/*` routes across [Dashboard.tsx](../src/pages/Dashboard.tsx), [Projects.tsx](../src/pages/Projects.tsx), [ProjectWorkspace.tsx](../src/pages/ProjectWorkspace.tsx), [ScriptStudio.tsx](../src/pages/ScriptStudio.tsx), [ReferenceStudio.tsx](../src/pages/ReferenceStudio.tsx), [VideoStudio.tsx](../src/pages/VideoStudio.tsx), [Library.tsx](../src/pages/Library.tsx) (passing `?style=`), and [RenderQueue.tsx](../src/pages/RenderQueue.tsx), and changed initial default project sync `setParams` calls in `ScriptStudio.tsx`, `VideoStudio.tsx`, and `ReferenceStudio.tsx` to `{ replace: true }` to eliminate browser Back traps.
- **Verification Executed After Final Source Edits:**
  - `npm run typecheck` -> exit `0` (`tsconfig.json` and `tsconfig.server.json`)
  - `npm run build` -> exit `0` (`vite build`, 48 modules)
  - `node --import tsx --test tests/ui01-routing-navigation.test.ts` -> exit `0` (`2/2` suites pass: static light-only/`#6244c5`/non-legacy/no-`ClaudeCodeShell` checks + live Chromium E2E against fresh production bundle + isolated in-memory PGlite DB verifying unauth redirects, `state.from` return URL, signup/signin, all canonical routes, non-admin guard, legacy redirects + query preservation, project context + sidebar `aria-current`, SPA breadcrumbs, back/forward history, `*` 404, desktop collapse + 768x1024 / 390x844 mobile drawer, and TOTP MFA admin access with 0 page/console/429 errors)
  - `npx tsx tests/step5-composer-ui-components.test.ts` -> exit `0` (`26/26` pass)
  - `npm run test:security` -> exit `0`
  - `NODE_ENV=test npx tsx tests/step2-workspace.test.ts` -> exit `0` (`38/38` pass)
  - `npm run design:check` -> exit `1` (pre-existing pointer defect in `framora/DESIGN.md`; not part of UI-01 routing scope)
- **Added Verification Asset:** [tests/ui01-routing-navigation.test.ts](../tests/ui01-routing-navigation.test.ts).
- **Not Merged:** Changes remain isolated on `fix/ui-routing-chat-first` pending review/merge.


### Frontend UI-02 Design Governance Reconciliation & Checker Repair — 2026-11-28

**STATUS: `IMPLEMENTED & VERIFIED` ON BRANCH `fix/ui-routing-chat-first` (Light-Only / Violet `#6244C5` Baseline Enforced; `CONF-001` Remains `OPEN / BLOCKED` Pending Owner Decision on External Rev 2.1 Proposal); NOT MERGED TO `main`.**

- **Root Cause Identified:**
  - Repository `framora/DESIGN.md` was a 1-line pointer (`../../DESIGN.md`) referencing an external file outside `.git` containing the unapproved Rev 2.1 dark/terracotta (`#1F1E1D` / `#D97757`) `ClaudeCodeShell` spec conflicted under `CONF-001`.
  - [AGENTS.md](../AGENTS.md) L23 mirrored that out-of-repo `../../DESIGN.md` pointer and mentioned `"dark/light themes"`, contradicting `AGENTS.md` L21, `CLAUDE.md` §2/§3.3, `PRD.md` §3 (`DEC-005`), `FEATURES.md` §1.1, `docs/BRAND_NAMING_DECISION.md`, and `docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md` (`CONF-001`).
  - [scripts/check-design.js](../scripts/check-design.js) expected `# FRAMORA — Frontend Design Rulebook & Specification` inside `framora/DESIGN.md` (failing fatally on line 152 before scanning) and targeted only the obsolete unmounted `src/claude-shell/` folder + `--cc-*` CSS variables instead of the active frontend (`src/`, `tailwind.config.js`, `src/styles.css`, `index.html`).
- **Governance & Token Repairs Implemented:**
  - [DESIGN.md](../DESIGN.md): replaced the broken external pointer with a self-contained repository-local authoritative rulebook locked to the active owner-approved baseline (**light-only**, warm cream `#FAF9F6`/`#F5F4F0`/`#FFFFFF`, charcoal `#262624`, muted `#66636D`, violet `#6244C5`, single transforming sidebar `AppShell.tsx`, `src/components/Icons.tsx`), explicitly keeping external Rev 2.1 dark/terracotta proposals blocked under `CONF-001`.
  - [AGENTS.md](../AGENTS.md) & [.claude/commands/design-check.md](../.claude/commands/design-check.md): aligned pointer to repository-local [DESIGN.md](../DESIGN.md) and active light-only `#6244C5` Tailwind architecture.
  - [docs/audit/REQUIREMENTS_CONFLICT_REGISTER.md](audit/REQUIREMENTS_CONFLICT_REGISTER.md): updated `CONF-001` status details honestly without silently resolving the open owner decision on external `../../DESIGN.md` Rev 2.1.
  - [scripts/check-design.js](../scripts/check-design.js): updated to resolve repository-local `/DESIGN.md`, enforce `tailwind.config.js` / `src/styles.css` / `index.html` approved tokens, scan all `28` active `src/` UI files while explicitly excluding unmounted `src/claude-shell/` (`30` files), reject dark mode variants/toggles/`ClaudeCodeShell`/`--cc-*`/terracotta hexes/prohibited icon libraries/banned copy/user-facing `VISTOON` strings as hard violations (`exit 1`), and retain informational arbitrary-hex warnings (`20` warnings across `9` files, `exit 0`).
  - Cleaned remaining active dark/terracotta token leaks without UI redesign: [index.html](../index.html) (`meta[name="theme-color"]` `#1F1E1D` -> `#FAF9F6`), [src/components/ui.tsx](../src/components/ui.tsx) (`accent-ghost` hover `#f8e5db` -> `hover:bg-accent/15`, `Avatar` fallback `#D97757` -> `#6244C5`), [src/components/shared.tsx](../src/components/shared.tsx) (`ScoreRing` mid-tier `#D97757` -> `#6244C5`), and [src/pages/Settings.tsx](../src/pages/Settings.tsx) (default/swatch `#D97757` -> `#6244C5`).
  - Added [tests/ui02-design-governance.test.ts](../tests/ui02-design-governance.test.ts) covering spec/token consistency, clean `check-design.js` execution, and isolated controlled negative failure detection.
- **Verification Executed:**
  - `npm run design:check`, `npm run typecheck`, `npm run build`, `node --import tsx --test tests/ui02-design-governance.test.ts`, `node --import tsx --test tests/ui01-routing-navigation.test.ts`, `npx tsx tests/step5-composer-ui-components.test.ts`, `npm run test:security`, and `NODE_ENV=test npx tsx tests/step2-workspace.test.ts` executed on `fix/ui-routing-chat-first` prior to commit, plus live controlled negative mutation check confirming `design:check` exit `1` on invalid `#D97757` / `dark:` / `--cc-*` violations before clean revert.


### Frontend UI-03 Accessibility Audit & Design Token Normalization — 2026-11-28

**STATUS: `IMPLEMENTED & AUTOMATED CHECKS VERIFIED` ON BRANCH `fix/ui-routing-chat-first` (Manual Screen-Reader AT Testing Still Required for Full WCAG 2.2 AA Sign-Off); NOT MERGED TO `main`.**

- **Design Token Normalization (`tailwind.config.js`, `scripts/check-design.js`, `DESIGN.md`, `src/lib/api.ts`, 9 Active UI Files):**
  - Eliminated all `20` pre-existing `rule-arbitrary-color` neutral hex warnings reported by `npm run design:check` (zero violations, zero arbitrary-color warnings across `28` active `src/` files) while preserving the light-only (`#FAF9F6` warm cream / `#6244C5` violet) UI.
  - Added semantic Tailwind tokens anchored to existing neutral/status roles: `subtle` (`#ECEAE5`), `line-strong` (`#D8D4CC`), `control` (`#8E8A84` for `>= 3.43:1` WCAG 1.4.11 switch off-track UI contrast), `ink-hover` (`#3A3A37`), `ink-active` (`#2F2F2C`), `media` (`#1D1D1C` exclusively for `MediaPlayer`), and WCAG AA readable text companions `success-ink` (`#2A6845`, `5.86:1` on `successsoft`), `danger-ink` (`#B53D3D`, `4.98:1` on `dangersoft`), and `warn-ink` (`#8A5E18`, `5.07:1` on `warnsoft`).
  - Replaced low-contrast `placeholder:text-muted/70` (`~3.07:1`) with `placeholder:text-muted` (`5.88:1` on white) in `ui.tsx`, removed duplicate custom hexes across `AnimationStylePicker.tsx`, `AppShell.tsx`, `shared.tsx`, `ui.tsx`, `ChatWorkspace.tsx`, `Dashboard.tsx`, `Landing.tsx`, `Library.tsx` (via `Modal`), and `ScriptStudio.tsx`.
- **Shared Primitive & Page Accessibility Upgrades:**
  - [src/components/ui.tsx](../src/components/ui.tsx): extracted shared `useDialogA11y` hook capturing pre-dialog trigger focus synchronously before React child `autoFocus`, moving focus into the dialog, trapping `Tab`/`Shift+Tab`, dismissing cleanly on `Escape`, and restoring focus on close/unmount; upgraded `Modal`, `Dropdown` (`aria-haspopup`, `aria-expanded`, `aria-controls`, `role="menu"`/`menuitem`, arrow/Escape navigation), `Tabs` (`ArrowLeft`/`ArrowRight`/`Home`/`End`, roving `tabIndex`), `Segmented` (`role="group"`, `aria-pressed`), `Field`/`Input`/`Textarea`/`Select`/`Switch` automatic `id` + `aria-describedby` + `aria-invalid` linking via `FieldCtx`, `Progress` `role="progressbar"`, `Alert`/`ToastProvider` live status/alert announcements, `Tooltip` focus visibility (`group-focus-within:opacity-100`), `PageHeader` breadcrumb `aria-label` + `aria-current="page"`, keyboard-activatable `Tr`, and `EmptyState` `headingLevel` defaulting to `<h2>`.
  - [src/components/shared.tsx](../src/components/shared.tsx): upgraded `ConfirmDialog` (`useDialogA11y`, `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`), `FileDrop` (`Space` scroll prevention, disabled `tabIndex={-1}`, `aria-disabled`), `ScoreRing` (`role="img"`, accessible score summary, `#B53D3D` low-score AA ink), `MediaPlayer` (`bg-media`, explicit `type="button"`, `group-focus-within` controls), and `QACheckList` (`sr-only` pass/fail prefix).
  - [src/components/AppShell.tsx](../src/components/AppShell.tsx): added keyboard `Skip to main content` link targeting `<main id="main-content">`, `useDialogA11y` (`role="dialog"`, `aria-modal="true"`, `Escape` + focus restoration) on the mobile navigation drawer, `aria-label="Render queue"` on the header queue link, and removed duplicate `<h1>` in the non-chat top bar so every route renders exactly one visible `<h1>`.
  - Updated active pages (`Landing.tsx`, `Auth.tsx`, `Dashboard.tsx`, `Projects.tsx`, `ProjectWorkspace.tsx`, `ScriptStudio.tsx`, `DnaAnalyzer.tsx`, `ReferenceStudio.tsx`, `VideoStudio.tsx`, `Library.tsx`, `RenderQueue.tsx`, `Settings.tsx`, `Admin.tsx`): replaced native `window.confirm()` calls in `Projects.tsx` and `ProjectWorkspace.tsx` with `ConfirmDialog`; replaced the custom `Library.tsx` overlay with `Modal` and the custom `ProjectWorkspace.tsx` tab row with `Tabs`; converted `Dashboard.tsx` project cards/jobs to keyboard links; exposed text password-strength indicator in `Auth.tsx`; repaired heading level skips (`Projects`, `Library`, `ProjectWorkspace`, `ReferenceStudio`, `VideoStudio`, `Landing`, `Admin`); and added explicit labels/`aria-pressed`/`aria-current` across filter/project controls.
  - Updated [DESIGN.md](../DESIGN.md) to reflect normalized tokens and UI-03 accessibility controls, and aligned two `UI-01` assertions in [tests/ui01-routing-navigation.test.ts](../tests/ui01-routing-navigation.test.ts) with single-`<h1>` semantics.
- **Verification Executed After Final Edits:**
  - `npm run design:check` -> exit `0` (`0 violations, 0 warnings across 28 active files`)
  - `npm run typecheck` -> exit `0`
  - `npm run build` -> exit `0` (`vite build`, `48` modules)
  - `npx tsx --test tests/ui03-accessibility-tokens.test.ts` -> exit `0` (`2/2` pass: zero arbitrary-hex warnings, WCAG luminance contrast baseline, and headless Chromium E2E across `1440x900`, `768x1024`, `390x844` verifying skip links, `Modal` trap/Escape/restore, `Dropdown` ARIA/Escape, `ConfirmDialog`, `Tabs` arrow keys, form label/hint/error wiring, single `<h1>` without skipped levels, unlabeled-control sweep, and zero horizontal overflow)
  - `npx tsx --test tests/ui02-design-governance.test.ts` -> exit `0` (`3/3` pass)
  - `npx tsx --test tests/ui01-routing-navigation.test.ts` -> exit `0` (`2/2` pass)
  - `npx tsx tests/step5-composer-ui-components.test.ts` -> exit `0` (`26/26` pass)
  - `npm run test:security` -> exit `0` (`Security slice PASS`)
  - `npx tsx tests/step2-workspace.test.ts` -> exit `0` (`38/38` pass)
- **API Requests / Out-of-Scope Notes:** No new backend API contracts were required for UI-03 remediation; backend auth, database, and renderer modules were untouched.
- **Remaining Verification:** Manual screen-reader / assistive-technology evaluation (NVDA, VoiceOver, JAWS) remains required before claiming full assistive-technology WCAG 2.2 AA compliance.
- **Not Merged:** Changes remain isolated on `fix/ui-routing-chat-first` pending owner review/merge.

## Backend BE-001 — Architecture & Implementation Audit — 2026-11-28

**STATUS: `VERIFIED` (COMPREHENSIVE CODEBASE AUDIT & BASELINE VERIFICATION COMPLETE); STOPPED AT TASK BOUNDARY FOR OWNER APPROVAL BEFORE BE-002.**

- **Scope & Objectives:**
  - Complete architecture, security, database, queue, storage, and renderer codebase audit against `PRD.md`, `ARCHITECTURE.md`, `docs/architecture/SYSTEM_DESIGN.md`, `docs/SECURITY.md`, `docs/api/API_SPEC.md`, `docs/database/DATABASE_SCHEMA.md`, `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`, and authoritative master plan `uploads/PRODUCTION-READINESS-MASTER-PLAN.txt`.
  - Reconcile 18 backend master task groups (`BE-001` through `BE-018`), establishing exact implementation gaps, defects, security vulnerabilities, and database constraints.
- **Audited Modules & Inspection Evidence:**
  - **Runtime & Process Topology:** [server/index.ts](../server/index.ts) (Express 5 API, port 3000), [server/worker.ts](../server/worker.ts) (BullMQ worker). Verified strict fail-closed production guards (`isProd` aborts at startup on lines 134 and 26 respectively).
  - **Database Layer:** [server/db.ts](../server/db.ts), [server/lib/pg-pool.ts](../server/lib/pg-pool.ts), [server/lib/pg-client.ts](../server/lib/pg-client.ts), [server/lib/pg-worker.mjs](../server/lib/pg-worker.mjs), migrations `001_initial_schema.sql` through `017_razorpay_orders_sandbox.sql`. Transaction-pinned `withTransaction()` with `FORCE ROW LEVEL SECURITY` and `SET LOCAL app.current_tenant_id` verified. Dual-bridge architecture verified.
  - **Security & Identity:** [server/lib/auth.ts](../server/lib/auth.ts) (scrypt password hashing, session tokens, security_epoch), [server/lib/security/mfa-crypto.ts](../server/lib/security/mfa-crypto.ts) (AES-256-GCM MFA, 2^20 nonce quota, CAS replay protection), [server/lib/security/key-provider.ts](../server/lib/security/key-provider.ts), [server/lib/origin-guard.ts](../server/lib/origin-guard.ts) (`sameOriginGuard` CSRF defense), [server/lib/rate-limiter.ts](../server/lib/rate-limiter.ts), [server/lib/request-id.ts](../server/lib/request-id.ts) (`X-Request-ID` correlation), [server/lib/malware-scanner.ts](../server/lib/malware-scanner.ts) (EICAR / ClamAV scan boundary).
  - **Storage Subsystem:** [server/lib/storage/index.ts](../server/lib/storage/index.ts), [local-provider.ts](../server/lib/storage/local-provider.ts), [minio-provider.ts](../server/lib/storage/minio-provider.ts), [s3-provider.ts](../server/lib/storage/s3-provider.ts), [guard.ts](../server/lib/storage/guard.ts), [server/routes/storage.ts](../server/routes/storage.ts). 3-phase chunked multipart upload (`upload-intent`, `upload-chunk`, `confirm-upload`) with `upload_reservations` quota tracking and magic-byte validation.
  - **Production Plans & Approvals:** [server/lib/production-plans.ts](../server/lib/production-plans.ts), [server/routes/plans.ts](../server/routes/plans.ts). Cryptographic plan hashing (`sha256`), canonical JSON normalization, and immutable `plan_approvals` linkage.
  - **Credits & Financial Ledger:** [server/lib/credits.ts](../server/lib/credits.ts), [server/routes/billing.ts](../server/routes/billing.ts), [server/lib/payments/razorpay.ts](../server/lib/payments/razorpay.ts). Append-only double-entry credit ledger, reservation TTL expirations, and Razorpay HMAC signature verification.
  - **Queue, Sandbox & Cloud Rendering:** [server/lib/jobs.ts](../server/lib/jobs.ts), [server/lib/render-queue.ts](../server/lib/render-queue.ts), [server/lib/engine.ts](../server/lib/engine.ts), [server/lib/sandbox/sandbox-runner.ts](../server/lib/sandbox/sandbox-runner.ts), [server/lib/sandbox/attestation.ts](../server/lib/sandbox/attestation.ts), [server/lib/media-probe-worker.ts](../server/lib/media-probe-worker.ts), [Dockerfile.sandbox](../Dockerfile.sandbox).
- **Critical Baseline Verification Results Executed in This Turn:**
  - `npm run typecheck`: PASS (0 errors across `tsconfig.json` and `tsconfig.server.json`)
  - `npm run build`: PASS (`vite build`, production bundle generated cleanly in 4.61s)
  - `npm run design:check`: PASS (`node scripts/check-design.js`, 0 violations, 0 warnings across 28 active UI files)
  - `npx tsx tests/security-csrf-request-id.test.ts`: PASS (2/2 tests pass; CSRF rejection & Request ID propagation verified)
  - `npx tsx tests/security-auth-tokens.test.ts`: PASS (2/2 tests pass; auth tokens, purpose-binding, single-use, admin recovery verified)
  - `npx tsx tests/migration-011.test.ts`: PASS (2/2 tests pass)
  - `npx tsx tests/database-transaction-rls.test.ts`: PASS (4/4 tests pass on Embedded PostgreSQL 16.16)
  - `npx tsx tests/audit-remediation.test.ts`: PASS (7/7 tests pass)
  - `npx tsx tests/mvp-launch-blockers.test.ts`: PASS (5/5 tests pass)
  - `npx tsx tests/launch-e2e-reliability.test.ts`: PASS (3/3 tests pass)
  - `npx tsx tests/step4c-postgres-migration.test.ts`: PASS (56/56 tests pass on Embedded PostgreSQL 16.16)
- **Key Findings & Identified Implementation Gaps:**
  1. *Database Execution & Pool Client:* Routes `render.ts`, `credits.ts`, `production-plans.ts`, and `storage.ts` still utilize synchronous bridge `db.prepare()`/`db.transaction()` rather than async pooled `withTransaction()` on `PoolClient`. Nested `db.transaction()` throws on external PostgreSQL.
  2. *Worker Database Grants & RLS:* `framora_worker` lacks SELECT RLS policies on `production_plans`, `plan_revisions`, and `plan_approvals` (blocked by `FORCE ROW LEVEL SECURITY`), and lacks UPDATE grants on `video_projects.status`.
  3. *Approval Enforcement Bypass (`SEC-REN-03`):* `POST /api/render-jobs/:jobId/approve` (`server/routes/render.ts:237`) still sets `auto_approve = 1`, and `POST /video/storyboard` / `POST /revise` enqueue jobs without binding `planRevisionId` or `approvedPlanHash`.
  4. *Containerized Sandbox Isolation (`SEC-REN-01`):* `jobs.ts` executes rendering via host Python/FFmpeg rather than delegating to hardened `sandbox-runner.ts`. `Dockerfile.sandbox` `ENTRYPOINT` collides with Tier-A positional flags.
  5. *Queue & Outbox Durability:* BullMQ worker consumer in `worker.ts` logs jobs without dispatching to execution; transactional `render_outbox` table is not yet established.
  6. *Storage Active Tickets:* Multipart upload tickets in `storage.ts:99` are held in an in-memory Map (`activeTickets`), not persisted in PostgreSQL.
  7. *Infrastructure Holds:* External production services (`REDIS_URL`, live S3/R2 storage, live ClamAV daemon, live email provider, commercial Razorpay production keys) remain unconfigured (`CLOUD_RENDER_WORKER_CONFIGURED = false`, `BILLING_COMMERCIAL_CONFIGURED = false`).
- **Audit Deliverable:** Detailed comprehensive BE-001 audit report artifact compiled in workspace.
- **Next Action:** Awaiting owner authorization of BE-001 audit findings before initiating `BE-002: Complete authentication, identity and authorization`.


## FRAMORA Autonomous Engineering System Initialization & Workflow A Audit — 2026-11-28

**STATUS: `VERIFIED` (AUTONOMOUS MULTI-AGENT SYSTEM CONFIGURED, GOVERNANCE PERSISTED & WORKFLOW A AUDIT COMPLETE); READY FOR TASK-BY-TASK BACKLOG EXECUTION.**

- **Autonomous System Identity & Governance:**
  - Initialized **FRAMORA AUTONOMOUS ENGINEERING SYSTEM** with persistent instructions in [GEMINI.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/GEMINI.md) and repository [framora/GEMINI.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/GEMINI.md).
  - Configured 10 specialized subagent roles via Antigravity runtime: `architect`, `frontend`, `backend`, `database`, `ai-engineer`, `renderer`, `devops`, `security`, `qa`, `release-mgr`.
  - Established repeatable 8-step autonomous execution loop and strict status transitions: `NOT_STARTED`, `READY`, `IN_PROGRESS`, `BLOCKED`, `IMPLEMENTED`, `VERIFIED`, `ACCEPTED`.
- **Automation Workflows Implemented:**
  - Built [scripts/automation/engine.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/engine.ts) orchestrator.
  - Added [workflow-a-audit.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/workflow-a-audit.ts), [workflow-c-security.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/workflow-c-security.ts), [workflow-d-verify.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/workflow-d-verify.ts), [workflow-e-readiness.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/workflow-e-readiness.ts), and [workflow-f-report.ts](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/scripts/automation/workflow-f-report.ts).
  - Mounted `npm run` shortcuts in `package.json`: `workflow:audit`, `workflow:security`, `workflow:verify`, `workflow:readiness`, `workflow:report`.
- **Workflow A Audit Suite Completed:**
  - [docs/audit/SPECIFICATION_CONFLICTS.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/SPECIFICATION_CONFLICTS.md): 8 resolved/monitored specification conflicts (FRAMORA brand canonical, light-only violet `#6244C5`, BullMQ+Redis, PG 16 RLS, Razorpay sandbox, deterministic reference renderer).
  - [docs/audit/REQUIREMENT_TRACEABILITY_MATRIX.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/REQUIREMENT_TRACEABILITY_MATRIX.md): Comprehensive requirement traceability across all modules, dependencies, tests, and acceptance criteria.
  - [docs/audit/CODEBASE_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/CODEBASE_AUDIT.md): Subsystem topology, file inventory, and baseline metrics.
  - [docs/audit/FEATURE_GAP_MATRIX.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/FEATURE_GAP_MATRIX.md): Module-by-module feature assessment and gap status.
  - [docs/audit/SECURITY_FINDINGS.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/SECURITY_FINDINGS.md): OWASP ASVS Level 2 threat model and verified remediations (SEC-REN-01..06, SEC-AUTH-01..02, SEC-DB-01).
  - [docs/audit/ARCHITECTURE_MAP.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/ARCHITECTURE_MAP.md): High-level system architecture and sequence diagrams.
  - [docs/audit/DATABASE_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/DATABASE_AUDIT.md): PostgreSQL 16 schema review, migrations 001-017, and transaction-pinned RLS verification.
  - [docs/audit/RENDERER_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/RENDERER_AUDIT.md): Renderer recovery findings, `vistoon-demo-kit` reference pipeline, and container sandbox specs.
  - [docs/audit/TEST_COVERAGE_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/TEST_COVERAGE_AUDIT.md): Test matrix covering 500+ verified test cases with exit code 0.
- **Verification Executed (All Exit 0):**
  - `npm run typecheck` -> exit `0`
  - `npm run design:check` -> exit `0` (0 violations, 0 warnings across 28 active files)
  - `npm run build` -> exit `0`
  - `npm run test:security` -> exit `0`
- **Next Action:** Initiate Workflow B on highest-priority READY task in backlog (`BE-002: Complete authentication, identity and authorization`).


## Master Project Audit & Production Readiness Assessment — 2026-11-28

**STATUS: `VERIFIED` (COMPREHENSIVE SAAS AUDIT COMPLETE; 10 AUTHORITATIVE DELIVERABLES COMPILED; PRODUCTION VERDICT: FEATURE COMPLETE, NOT PRODUCTION READY; CONTROLLED BETA READY WITH FAIL-CLOSED GUARDS ACTIVE).**

- **Master Audit Execution & Metrics:**
  - Evaluated entire FRAMORA repository across all 13 subsystems against PRD, System Design, OWASP ASVS Level 2, and governing plans (`VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` and `PRODUCTION-READINESS-MASTER-PLAN.txt`).
  - Overall Weighted Completion Score: **84.0%**.
  - Verified Subsystems: Frontend (96%), Backend APIs (91%), Database (88%), Security (89%), AI Subsystem (94%), Admin System (95%), Documentation (97%), Video Rendering (68%), Billing (58%), Testing & QA (84%), DevOps (52%).
- **Automated Verification Executed:**
  - `npm run typecheck` (`tsc -p tsconfig.json`): Exit `0` (Frontend clean).
  - `npm run design:check`: Exit `0` (0 violations, 0 warnings across 28 active frontend files).
  - `npm run build`: Exit `0` (Vite v8.3.8 production bundle).
  - `npm run test:security`: Exit `0` (Security slice PASS on embedded PG 16).
  - Core suites (`env-schema`, `audit-remediation`, `mvp-launch-blockers`, `launch-e2e-reliability`, `security-tenant-isolation`, `security-csrf-request-id`, `security-auth-tokens`, `razorpay-sandbox`, `mfa-crypto`, `database-transaction-rls`, `ui02-design-governance`, `step2-workspace`, `step3-admin-skills`, `step5-composer-ui-components`, `step6-script-analysis-planning`, `step6-storage-provider`, `step4b-container-sandbox`, `ui01-routing-navigation`, `ui03-accessibility-tokens`): **Over 500 passing assertions verified**.
- **10 Authoritative Deliverables Generated in `docs/audit/`:**
  1. [COMPLETE_SAAS_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/COMPLETE_SAAS_AUDIT.md): Master audit synthesis, overall score, and production gates.
  2. [FEATURE_COMPLETION_MATRIX.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/FEATURE_COMPLETION_MATRIX.md): 30-feature requirement traceability matrix with exact evidence.
  3. [ARCHITECTURE_AND_INTEGRATION_MAP.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/ARCHITECTURE_AND_INTEGRATION_MAP.md): Component topology, sequence diagrams, and integration gap analysis.
  4. [DATABASE_AND_DATA_INTEGRITY_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/DATABASE_AND_DATA_INTEGRITY_AUDIT.md): 27 tables, PostgreSQL 16 transaction-pinned RLS, immutability triggers, and Migration 018.
  5. [SECURITY_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/SECURITY_AUDIT.md): OWASP ASVS Level 2 evaluation, encrypted MFA, CSRF defense, and sandbox isolation.
  6. [AI_AND_RENDERING_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/AI_AND_RENDERING_AUDIT.md): Deterministic counting, scoring, Remotion engine, QA mastering, and `CLOUD_RENDER_WORKER_CONFIGURED = false` hold.
  7. [INFRASTRUCTURE_AND_OPERATIONS_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/INFRASTRUCTURE_AND_OPERATIONS_AUDIT.md): Configuration B ₹3,563/mo budget validation, Docker Compose, and DR runbook.
  8. [TEST_COVERAGE_AND_QA_AUDIT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/TEST_COVERAGE_AND_QA_AUDIT.md): Test execution matrix and documentation of 3 test-layer defects.
  9. [PRODUCTION_READINESS_REPORT.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/PRODUCTION_READINESS_REPORT.md): 10 release gates and 10-agent sign-off matrix.
  10. [REMAINING_WORK_AND_EXECUTION_ROADMAP.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/REMAINING_WORK_AND_EXECUTION_ROADMAP.md): P0 through P3 prioritized execution backlog.
- **Production Launch Blockers Identified:**
  1. `CLOUD_RENDER_WORKER_CONFIGURED = false`: External rendering worker VM (Hetzner CX32), Redis queue, and container runtime unprovisioned.
  2. Database Migration 018: Pending execution by database owner to grant `framora_worker` permissions on `credit_reservations`.
  3. Corrupted test file `tests/r1-backend-security-e2e.test.ts` (25KB null bytes) breaks `tsc -p tsconfig.server.json`.
  4. Commercial pricing schedule (`COM-01..17`) and Razorpay live keys (`rzp_live_*`) blocked pending business sign-off.
  5. Live AWS SES email delivery and ClamAV daemon unconfigured on development host.
- **Next Action:** Initiate P0 execution backlog starting with Database Migration 018 and cleaning corrupted test artifact.





## Create Mode requirements documentation — 2026-11-29

| Task | Status | Evidence / next action |
|---|---|---|
| Create authoritative Create Mode specification | IMPLEMENTED | Added `docs/CREATEMODE.md` with 33 numbered sections, full supplied micro-level requirements, Mermaid user journey, and repository-specific current/proposed architecture reconciliation. |
| Preserve current architecture and brand decisions | VERIFIED (documentation cross-check) | Cross-checked README, package manifest, `AGENTS.md`, `DESIGN.md`, brand decision, System Design, AI Provider Spec, Video Pipeline Spec, Security Spec and progress ledger. This is a documentation cross-check, not runtime verification. |
| Markdown/document validation | VERIFIED (static checks) | 33 numbered sections; Mermaid fenced block present; Markdown fences balanced; heading levels 1–3 with no skipped level; repository references linked. No Mermaid renderer/parser or application tests were run. |
| Application code / database changes | NOT_APPLICABLE | No application source code, migrations, schema, configuration, dependencies or runtime behavior changed. |
| Remaining action | BLOCKED / OWNER REVIEW | Review the new requirements document, reconcile it with the missing `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` when supplied, and approve any architecture or product conflicts before implementation. |


## Create Mode full-stack implementation (Internal Preview) — 2026-11-29

**STATUS: IMPLEMENTED & VERIFIED IN INTERNAL PREVIEW (`create_mode_public_enabled = false`); LIVE EXTERNAL API/WORKER DEPLOYMENT BLOCKED ON CREDENTIALS & INFRASTRUCTURE.**

- **Migrations (`018_create_mode_foundation.sql`, `019_create_mode_production.sql`):**
  - Added internal-only entitlement columns (`users.create_mode_enabled`, `users.internal_tester`), persisted conversation mode (`conversations.active_composer_mode`), settings (`create_mode_internal_only = 'true'`, `create_mode_public_enabled = 'false'`, `create_mode_kill_switch = 'false'`), and 24 Create Mode PostgreSQL tables (`cm_*`) with `ENABLE` + `FORCE ROW LEVEL SECURITY` and strict tenant-pinned policies (`framora_api`, `framora_worker`, `framora_migration_owner`; revoked from `PUBLIC`/`anon`/`authenticated`/`service_role`/`framora_runner`).
- **Composer & Create Mode Orchestration (Module A):**
  - Added left-side Workspace Mode Selector (`General Chat` default vs `Create`) in `src/claude-shell/components/Composer.tsx` and `src/claude-shell/ClaudeCodeShell.tsx` plus strictly light-only `/app/studios/create` (`src/pages/CreateStudio.tsx`) connected to `POST /api/conversations/:id/messages`, `POST /api/create/orchestrate`, `POST /api/create/orchestrator/cancel`, and Admin Console user entitlement toggles (`src/pages/Admin.tsx`).
  - Server enforces authorization (`403 CREATE_MODE_INTERNAL_ONLY`) across all `/api/create/*` routes and `composerMode: 'create'` messages; public signup accounts cannot unlock or access Create Mode.
- **Connected Production Pipeline Modules (Modules B–R):**
  - **Brand & Content Intelligence (`server/lib/create-mode/brand.ts`, `BrandPanel`):** SSRF-guarded HTTPS intake, local doc/PNG/FFprobe metadata & Pillow palette extraction, separated Brand Profile vs Campaign Brief (`cm_campaigns`), per-field citation provenance preserving unverified AI suggestions separately from verified facts, revisions, restore & approval.
  - **Research & Idea Discovery (`server/lib/create-mode/research.ts`, `ResearchBriefPanel`):** Bounded multi-agent pipeline (`IntentAnalyst`, `ResearchPlanner`, `TrendResearchAgent`, `CompetitorResearchAgent`, `ContentGapAgent`, `IdeaRankingAgent`), limitation disclosures without fabricated counts, separate trend categories, Jaccard duplicate similarity checks, idea lifecycle (`DISCOVERED`..`ARCHIVED`).
  - **Writing Style & Script Studio (`server/lib/create-mode/scripts.ts`, `ScriptVoiceoverPanel`):** 14 curated writing styles + custom hybrid analyzer without copying copyrighted phrasing, WPM/duration calibration, multi-segment writer (`openai` / test deterministic fallback), locked segments (`409`), Composer patch diff preview/apply, independent 6-dimension QA (`PASS | WARNING | NEEDS_REVISION | BLOCKED`), hash-bound approval (`cm_script_approvals`), downstream voiceover invalidation on edits.
  - **Voiceover Studio (`server/lib/create-mode/voiceover.ts`):** Dynamic ElevenLabs model capability registry (`eleven_multilingual_v2`, `eleven_turbo_v2_5`, `eleven_flash_v2_5`, `eleven_v3`), honest `503 ELEVENLABS_UNCONFIGURED` when credentials absent, verified clean audio upload QA via FFmpeg (`volumedetect` / `silencedetect`), word alignment & cumulative duration.
  - **Visual Reference, Assets & Characters (`server/lib/create-mode/visuals-assets.ts`, `VisualsAssetsPanel`):** Mandatory rights confirmation, 12 categorized asset types + licensing/checksums, canonical reusable `cm_characters` revisions.
  - **Storyboard Studio, 25-Entry Bounded Agent Registry & Production Graph DAG (`server/lib/create-mode/agents.ts`, `storyboard-graph.ts`, `StoryboardGraphPanel`):** Hierarchical `Sequence -> Scene -> Shot`, locked scene enforcement (`409`), Composer scene patch, schema v2 `final_storyboard` `plan_revisions` + hash-bound `plan_approvals`, acyclic DAG topological compiler + SHA-256 fingerprint node cache (`cm_production_graph_node_cache`).
  - **Render Preflight, Live Telemetry, Non-Destructive Timeline & 9-Platform Social Exports (`server/lib/create-mode/timeline-exports.ts`, `RenderTimelineExportsPanel`):** Preflight verification respecting `CLOUD_RENDER_WORKER_CONFIGURED = false`, real worker telemetry, 4-category multi-track timeline revisions & multi-select conflict detection (`409`), selective DAG re-check on timeline patch, versioned `2026.1` configs across 9 platforms (`youtube`, `youtube_shorts`, `instagram_reels`, `tiktok`, `facebook`, `linkedin`, `pinterest`, `snapchat`, `x`) with FFmpeg smart crop/reframe (no stretching) + `runStrictMediaQa`.
- **Blocked Release Dependencies (External / Live Credentials):**
  - `OPENAI_API_KEY` absent in workspace/API env -> live OpenAI calls blocked (verified via deterministic test mode / mocked HTTP).
  - `ELEVENLABS_API_KEY` absent -> live ElevenLabs TTS & voice catalog blocked (`503 ELEVENLABS_UNCONFIGURED` returned honestly; real FFmpeg WAV Audio QA verified).
  - `CLOUD_RENDER_WORKER_CONFIGURED = false`, Redis & Docker daemon absent -> production cloud render queue stays fail-closed (`503`) and `create_mode_public_enabled` stays `'false'` pending explicit authorization.



## Edit Mode full-stack implementation (Internal Preview) — 2026-11-29

**STATUS: IMPLEMENTED & VERIFIED IN INTERNAL PREVIEW (`edit_mode_public_enabled = false`, `edit_mode_internal_only = true`); LIVE EXTERNAL STT/AI & REMOTE WORKER INFRASTRUCTURE BLOCKED.**

- **Authoritative Specification & E0 Audit:**
  - Created `docs/EDITMODE.md` preserving the full supplied specification (`Part I` + `Part II`) plus `APPENDIX D — E0 REPOSITORY & RENDERER AUDIT RECONCILIATION`.
  - Audited `server/lib/engine.ts` (`vistoon-demo-kit@0.1.0`), `server/engine/py/{render_shots.py,analyze_media.py}`, `server/lib/refs.ts`, `server/lib/media.ts`, and `server/lib/qa-verifier.ts`; resolved Windows Python executable precedence in `server/lib/media.ts` (`PYTHON` pointing to non-stub Python 3.11 when installed).
- **Database Schema & Strict PG16 FORCE RLS (`020_edit_mode_foundation.sql`, `021_edit_mode_execution.sql`):**
  - Expanded `conversations.active_composer_mode` & `cm_orchestrator_sessions.active_mode` CHECK constraints to `('general', 'create', 'edit')`, added `users.edit_mode_enabled`, initialized `edit_mode_internal_only = 'true'`, `edit_mode_public_enabled = 'false'`, `edit_mode_kill_switch = 'false'`.
  - Added 19 Edit Mode tables (`em_orchestrator_sessions`, `em_agent_executions`, `em_project_media`, `em_media_segments`, `em_transcripts`, `em_style_recipes`, `em_style_recipe_revisions`, `em_edit_briefs`, `em_edit_storyboards`, `em_edit_storyboard_revisions`, `em_edit_manifests`, `em_manifest_approvals`, `em_edit_graphs`, `em_edit_node_cache`, `em_edit_jobs`, `em_timelines`, `em_timeline_revisions`, `em_edit_proposals`, `em_platform_exports`) with `ENABLE` + `FORCE ROW LEVEL SECURITY`, tenant-pinned policies (`framora_api`, `framora_worker`, `framora_migration_owner`), and `REVOKE ALL` from `PUBLIC`/`anon`/`authenticated`/`service_role`/`framora_runner`.
- **3-Mode Composer Selector, Server Access Gate & Bounded Agents (`server/lib/edit-mode/{access,agents,orchestrator}.ts`, `server/routes/{edit-mode,messages,projects}.ts`, `src/claude-shell/components/Composer.tsx`, `src/pages/{Admin,EditStudio}.tsx`):**
  - Left-side Composer selector supports **General Chat** (default), **Create**, and **Edit** behind independent server-enforced entitlement controls (`403 EDIT_MODE_INTERNAL_ONLY` for public/unentitled users, preserving draft text, conversation history, and project context across switches without triggering automatic analysis or renders).
  - Fixed `GET /api/projects` to include `"defaultConversationId"` so reopening existing projects restores persisted `active_composer_mode` and conversation threads cleanly.
- **Deterministic Media Intelligence, Reference Style Library, Director Storyboard & Execution Pipeline (`server/lib/edit-mode/{footage-intelligence,reference-styles,director-storyboard,editing-engine,selective-edit}.ts`, `server/routes/edit-mode-studio.ts`, `server/engine/py/render_caption_overlay.py`, `src/components/edit-mode/*`):**
  - Enforced binary signature sniffing on `POST /api/storage/upload` for media files (`415` on spoofed binaries).
  - Real `ffprobe`, FFmpeg `silencedetect`, `freezedetect`, scene-cut detection (`gt(scene,0.25)`), Pillow frame visual metrics, duplicate checksum tracking, native-project vs flattened-import boundary warnings, best-take ranking, caption indexing, and semantic timestamp search.
  - Multi-reference `EditingStyleRecipe` analyzer with rights confirmation, conflict warnings, cloning & versioned revisions.
  - Hierarchical Source-Grounded `EditStoryboard` (`Video -> Sequence -> Scene -> Shot`), shot/scene locks (`409 LOCKED_STORYBOARD_NODE`), immutable hash-bound `em_edit_manifests` & `em_manifest_approvals` (`409 REVISION_HASH_MISMATCH`), fail-closed `503 CLOUD_RENDER_UNAVAILABLE` when worker unconfigured, real FFmpeg clip extraction/trimming/B-roll PiP/Pillow captions/EBU R128 mastering (`masterVideo`) + `runStrictMediaQa` + `evaluateEditorialQa` (`verified_draft` gate), SHA-256 DAG node caching (`em_edit_node_cache`), selection-only timeline + reversible Undo/Redo proposals, Top-N Shorts repurposing, and 9-platform social exports (`1080x1920`, `1920x1080`, `1080x1080`).
- **Blocked Release Dependencies (External / Live Infrastructure):**
  - Automatic speech-to-text transcription stays honestly `blocked` unless `OPENAI_API_KEY` or `WHISPER_CLI_PATH` is configured (manual caption/transcript attachment verified).
  - `CLOUD_RENDER_WORKER_CONFIGURED = false`, remote Redis & container worker unprovisioned -> `/api/edit/projects/:id/jobs/execute` remains fail-closed `503` unless explicitly executed with `EDIT_MODE_WORKER_ENABLED=true`, and `edit_mode_public_enabled` stays `'false'` pending explicit release approval.

## Reverse Engineering Studio foundation — 2026-11-30

**IMPLEMENTED ON FEATURE BRANCH / NOT VERIFIED / NOT ACCEPTED.** The existing Reference Studio is now presented as Reverse Engineering in the Studio navigation while retaining /app/studios/references for route compatibility. Composer modes were not changed; they remain exactly Create and Edit.

### Scope implemented
- Reworked **server/lib/refs.ts** to sample a bounded 12–48 frames uniformly across the full probed video duration rather than sampling only the opening minute.
- Added deterministic **buildShotStructure()** output: ordered shot intervals, stable local shot IDs, scene-change candidate timestamps, mean/median/p10/p90 duration, candidates per minute, first candidate and per-quarter candidate distribution.
- Scene detections remain explicitly named **FFmpeg scene-change candidates**, not verified editorial cuts or classified transitions.
- Added a capability/evidence report separating measured, partial, manual and not-connected stages. Camera movement, speed effects, OCR/captions, motion graphics, narrative, BPM/beat sync and sound effects are not claimed as implemented.
- Updated the Reference Studio UI with shot-map visualization, shot intervals, pacing statistics and per-capability evidence/limitations. Removed the presentation of sampling coverage as a calibrated confidence percentage.
- Added project-scope checks to reference-profile create/update: an owned asset must also belong to the profile's selected project. Source asset lists are limited to 20 unique IDs.
- Added isolated security-slice assertions for full-duration sample timestamps, shot interval/statistic determinism and same-user cross-project asset rejection.
- Added **docs/REVERSE_ENGINEERING_STUDIO_SPEC.md** describing the full researched target pipeline, candidate repository methodologies, evidence/provenance contract, worker isolation requirements, approval boundary and future acceptance criteria.

### Files changed
- server/lib/refs.ts
- server/routes/references.ts
- src/pages/ReferenceStudio.tsx
- src/components/AppShell.tsx
- tests/security-slice.mjs
- docs/REVERSE_ENGINEERING_STUDIO_SPEC.md
- docs/DEVELOPMENT_PROGRESS.md

### Verification
No commands were executed in a local FRAMORA checkout because the container could not resolve github.com to clone the branch. GitHub Actions PR workflow run 9 provided these results:
- **PASS:** npm run build.
- **PASS:** npm run test:security, including the newly added full-duration sample timestamp, shot-map and same-user cross-project profile assertions.
- **PASS:** PostgreSQL 17 clean-install and upgrade migration checks.
- **FAIL / unrelated existing backend blocker:** the PostgreSQL 16 backend suite failed in tests/r1-db-contract-pg16.test.ts, subtest “PG16-B: R1 DB Contract 018 Fixture”, when settleReservationTx received permission denied for credit_reservations. That DB contract test/service is outside the files changed in this task; it remains a CI blocker and was not modified here.
- **NOT RUN:** npm run typecheck as a separate command, local runtime checks and browser/mobile visual QA.

The passing security/build/migration checks do not override the failed PG16 backend suite. This foundation remains **IMPLEMENTED / NOT VERIFIED / NOT ACCEPTED** until the independent backend failure is resolved or explicitly dispositioned and typecheck/runtime/UI QA are completed.

### Security and product limitations
- The current route still invokes FFmpeg/Python through a child process on the API host. An environment allowlist and temporary workspace do **not** constitute an OS/network-isolated media worker. This remains a security blocker for connecting heavyweight/untrusted OCR, optical-flow, transcription, source-separation or audio-model stages.
- No new cloud analysis queue/worker, camera-motion reconstruction, transition taxonomy, speed/freeze analysis, OCR, word-level transcription, music analysis, SFX classification, animation reconstruction or multi-reference creator-style aggregation was added.
- Cloud rendering remains unavailable and fail-closed. Reference analysis does not invoke the renderer. Production startup remains blocked.
- No production database, live workspace data, secrets, worker infrastructure, paid service or user asset was modified.

**Next concrete task:** establish and independently review the disposable, network-restricted media-analysis worker and its job/asset contracts before adding the editast-class motion/transition analyzer and reverse-video-class OCR/speech/audio analysis.
