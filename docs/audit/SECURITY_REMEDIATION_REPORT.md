# Security remediation report — Batch A in progress

## Executive summary
Production is blocked and Phase 1 is incomplete. Public demo-code and reseed HTTP routes were removed, automatic/demo-forced boot and destructive automatic DB recovery were stopped, new accounts are unverified, and profile privilege fields are rejected. Existing seeded credentials/sessions, email verification, MFA encryption and secure admin provisioning remain unresolved. The original integration suite now fails because its admin flow depends on the removed public TOTP helper; do not treat the prior green run as post-change verification.

## Scope and backup
Inspected source inventory, package configuration, startup, schema, auth, selected frontend flows, route/worker ownership and style paths, media/ZIP logic and existing integration tests. This was a targeted initial review, not a complete line-by-line audit. No pre-existing audit docs or Git repository found. Private backup at `/home/user/vistoon-security-backup` (directory mode 0700) includes source archive, SQLite online backup (integrity check `ok`), and storage; it contains sensitive existing demo material and must remain private. No live database migration or account/session revocation was performed.

## Changes
- `server/index.ts`: retire demo OTP/reseed endpoints for all methods; remove automatic seed; fail closed for production pending gates.
- `scripts/boot.sh`: no forced demo flag; no automatic seed or deletion on database integrity failure; production blocked.
- `server/seed.ts`: block destructive seeding while insecure admin provisioning and failed-QA publishing remain.
- `server/routes/auth.ts`: new signup email unverified; strict profile input; prohibit overwriting enabled MFA via enrollment; remove demo code route.
- `src/pages/Auth.tsx`: remove public demo credential and TOTP helpers.
- `tests/security-batch-a.ts`: isolated targeted security checks.
- `docs/audit/SECURITY_FINDINGS.md`, `docs/audit/SECURITY_REMEDIATION_REPORT.md`, `docs/SECURITY.md`, `docs/DEVELOPMENT_PROGRESS.md`: this ledger.

## Evidence and commands
- `bash scripts/ensure-deps.sh`: 242 packages installed; no infrastructure installed.
- Baseline integration suite on isolated copy, `VISTOON_TEST_BASE=http://127.0.0.1:3100 ... tests/run.ts`: **84 passed, 0 failed** before changes. Isolated copy includes its own database and media.
- `NODE_ENV=production ... tsx server/index.ts`: exit 1, production startup blocked. `NODE_ENV=production ... tsx server/seed.ts --force`: exit 1, seeder blocked. Executed on isolated copy.
- Targeted `tests/security-batch-a.ts`: **13 checks passed** against local isolated copy with `VISTOON_DEMO=1`: retired endpoints, anonymous access, unverified signup, privilege fields, normal user login, valid/invalid/expired TOTP unit checks. These are not replay, encryption, admin MFA login or email-verification tests.
- Post-change original `tests/run.ts`: **FAIL**, exits 1 after admin login no longer succeeds using the removed demo helper; subsequently attempts to read undefined capability data. Tests were not altered. First targeted run also failed 3 endpoint-status checks because generic auth middleware returned 401 instead of 404; explicit retirement routes added, targeted retest passed.
- `npm run typecheck`, `npm run build`, and `bash -n scripts/boot.sh`: passed after correcting an initial TS error in the new test. Build produced client bundle; no secret scan has been run.
- Changes compared against source backup with `diff`; not a Git diff because no Git repository is present.

## Blockers and operational actions
1. Provision an approved email delivery mechanism before verification and resend can be implemented; user requested not to introduce one now. New signups remain usable while unverified, so verified-identity enforcement is not complete.
2. Supply a secure server-side encryption-key provisioning and rotation mechanism; design and rehearse a reversible migration for existing plaintext MFA. Do not paste keys into reports or chat.
3. Establish a one-time, auditable administrator bootstrap and recovery path, then revoke exposed seeded credentials and sessions and reassess existing verified flags. User approved controlled account/session impact, but no change to live records has been performed.
4. Existing legacy tests need a safe isolated test-only admin provisioning mechanism; do not restore the public helper.
5. Genuine isolated style verification infrastructure is not established; style claims and publication gates remain a release blocker.
6. Current demo DB, old log and backup can contain predictable demo credentials or sensitive content. Restrict access and rotate affected credentials through an approved process. No live credential was rotated.

## Compatibility and test-server caveat
Production and the demo seeder intentionally do not start; seeded admin UI access is unavailable without an independently provisioned authenticator. Existing user sessions have not been revoked and plaintext MFA remains. A baseline test server was briefly started on 0.0.0.0:3100 for about two seconds before being stopped; subsequent test servers bound the HTTP listener to loopback. The copy still had the old vulnerable demo endpoints during that first brief baseline start. Exposure through the preview platform cannot be ruled out; treat seeded demo credentials/sessions and admin TOTP as compromised. All test servers have been stopped. Do not expose the development app publicly.

## A-03 administrator containment follow-up

### Backup and identity
Before changing the account, both live and backup SQLite integrity checks returned `ok`, foreign-key checks returned zero, all tables compared equal, and all 604 media files matched by SHA-256. Counts: 8 users, 6 projects, 5 assets, 15 scripts, 7 jobs, 4 outputs, 16 sessions. Backup permissions had reverted to 0755/0644 on restoration; corrected to directory 0700/files 0600 and checked (zero backup files with group/other permissions). Other old security copies were also restricted. Repeat permission checks after each workspace restore: permission persistence cannot be assumed. Backup contains the old compromised credentials and MFA secret; never restore it over the live database without reapplying containment.

The administrator was uniquely identified using the seed signature and a local password-hash comparison, without displaying secrets. No production or preview server was running.

### Transaction and preservation
`scripts/contain-admin.py` was run offline on the existing database for the verified target. It generated a random unknown password and stored its scrypt hash, suspended the administrator, revoked 3 previously unrevoked target sessions, and inserted one audit event atomically. It did not print the generated value or hash. No refresh-token table was found in the SQLite schema; sessions are opaque random cookie identifiers, stored as hashes, validated against expiry, revocation, account status and admin MFA. No application refresh token mechanism was identified.

Post-change: old password no longer matches the stored hash; zero unrevoked target sessions; administrator ID/role preserved; all other users and sessions byte-for-byte logically unchanged; all non-user/session/audit tables unchanged; media hashes unchanged; database integrity `ok`, foreign-key violations 0, one audit event added. The MFA field was deliberately left unchanged. Suspension and the unknown password prevent normal login, but secure recovery must force a fresh enrollment; that recovery/enforcement does not yet exist.

### Tests
- `python3 tests/contain_admin_test.py`: passed synthetic temporary-DB test of confirmation, target-only containment, audit, preservation and repeat refusal.
- `NODE_ENV=production python3 tests/isolated_regression.py`: refused with exit 2 before creating fixture.
- `NODE_ENV=test python3 tests/isolated_regression.py`: passed isolated HTTP checks (synthetic old session accepted before containment and rejected afterward; old seeded password rejected; retired demo endpoint 404; signup cannot grant admin; repeat containment rejected); randomly generated test-only admin credentials absent from captured logs and selected API responses. Existing suite: **84 passed, 0 failed**. The harness copies database/media to a private temporary directory, creates a random test admin locally, binds HTTP to loopback, and cleans up. It uses a test-only plaintext TOTP fixture in the disposable database; this is not a production MFA solution. It temporarily reconstructs the old admin's pre-containment state only in the private copy.
- `npm run typecheck` and `npm run build`: passed.
- The actual historical session tokens are unavailable, so direct replay of those specific tokens was not tested. Revocation rows and synthetic session behavior were tested.
- Diff reviewed against the pre-change test copy; new files inspected; there is no Git repository.

### Provisioning and MFA assessment — BLOCKED
No secure administrator bootstrap, recovery or MFA migration has been implemented. The current schema stores TOTP material in plaintext `users.mfa_secret`; `mfa_enabled` tracks activation. Enrollment returns the secret to the signed-in browser, and sign-in verifies the stored value. The contained account is suspended with unknown password; current flow cannot securely enroll or recover it. Leaving it suspended is intentional until an approved recovery process is available. Source and historical files still contain predictable demo credential references; old backups and logs are sensitive and require controlled retention/restriction.

For a future reviewed migration: provision an external, access-controlled, versioned server-side key using an approved secret manager or equivalent; use an established AEAD such as AES-256-GCM with unique nonces, authentication tags and key version identifiers, with decryption failure closed. Restrict key access; design rotation, recovery, audit and separation of duties. Rehearse an atomic, reversible migration on a restored *isolated copy*, compare counts and valid MFA flows, verify no plaintext remains in live rows, logs, WAL, snapshots and backups as applicable, and retain a controlled rollback plan. A rollback to the pre-containment backup must not reactivate the compromised account or sessions. Compromised administrator MFA must be re-enrolled, not merely encrypted. No key has been generated, requested in chat, or stored. Bootstrap should be one-time, offline/auditable and gated by approved secret provisioning and MFA enrollment; it must not create an active privileged account before secure MFA is configured. Infrastructure and identity/recovery decisions remain required.

## Provider-agnostic MFA architecture follow-up

Repository/schema inspection confirmed legacy plaintext `users.mfa_secret`, `mfa_enabled`, direct sign-in/enrollment reads, no replay counter, no recovery/backup-code or refresh-token table, suspension enforcement at sign-in and session attachment, and no immutable audit service. The only admin remains suspended, and aggregate unrevoked admin sessions remain zero. Backup permissions had again reset on restore; repaired to directory 0700, file 0600; backup and live SQLite integrity checks `ok`.

Added `server/lib/security/key-provider.ts` and `mfa-crypto.ts` as an asynchronous, server-only interface and strict AES-256-GCM envelope/AAD service. Only a disposable test fixture implements cryptography; no real provider, key, provider configuration, auth integration, enrollment or recovery endpoint was created. Nonce sampling is not a mathematical uniqueness proof; a reviewed per-key usage cap and provider/rotation scheme remain mandatory. New design documents: `docs/security/MFA_ENCRYPTION_ARCHITECTURE.md`, `ADMIN_RECOVERY_PROCEDURE.md`, `MFA_MIGRATION_PLAN.md`. No live database schema or MFA migration performed.

Commands and observed results: `NODE_ENV=test VISTOON_TEST_ISOLATED=1 node --import tsx --test tests/mfa-crypto.test.ts`: **9 passed, 0 failed**; `python3 tests/contain_admin_test.py`: passed; `NODE_ENV=test python3 tests/isolated_regression.py`: **84 passed, 0 failed**; `npm run typecheck` and `npm run build`: passed; a production startup invocation from a disposable working directory exited 1 with the expected production-block message. No production provider is selectable and test provider construction rejects production mode. Provider output, API authentication with decrypt failures, recovery, replay, bootstrap, migration and rotation are not end-to-end tested because those flows are not implemented. The SQLite corruption test uses an in-memory synthetic record, not a migration rehearsal.

Future work remains subject to independent security review and explicit approval: provider selection and secure key custody; key/nonce usage policy; schema and rollback rehearsal; auth integration with atomic replay prevention and provider errors; approved two-person recovery and protected audit; migration including backups, WAL and snapshots; final re-enrollment of compromised admin. Preserve suspension and session revocations during any restore.
