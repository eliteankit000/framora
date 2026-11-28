# Phase 1 security findings — initial inspection

Status reflects evidence, not acceptance. Production release is blocked. Findings are not a complete audit; inspection and later-batch tests remain outstanding.

| ID | Severity | Component and evidence | Scenario / mitigation / evidence | Status and limits |
|---|---|---|---|---|
| A-01 | CRITICAL | `server/routes/auth.ts`: formerly returned an enrolled admin TOTP to anonymous callers; demo enabled by default. `src/pages/Auth.tsx` included demo credential helper. | Attacker with predictable seeded credentials obtains admin access. Removed public helper and UI; isolated HTTP tests return 404. Seeded credentials and existing sessions still require controlled removal. | IN_PROGRESS |
| A-02 | CRITICAL | `scripts/boot.sh`, `server/index.ts`, `server/seed.ts`: forced demo flag, automatic empty-DB seeding, destructive unauthenticated reseed and corrupt-DB deletion. | Remote reseed could delete user data/media; corruption check could destroy data. Removed HTTP route and automatic seed; stop without deletion on failed check; blocked seeder pending safe redesign. Isolated route and production seed tests passed; destructive-corruption scenario not tested. | IN_PROGRESS |
| A-03 | CRITICAL | `server/seed.ts`, existing DB: predictable admin and user credentials; seed writes them in summary and logs. | Compromised accounts or sessions may persist; public code helper compounded risk. Seeder blocked, UI credential display removed, production startup blocked. Existing records/sessions, source/log/backup disclosures and secure bootstrap unresolved. | BLOCKED |
| A-04 | HIGH | `server/routes/auth.ts`: signup set email_verified=1 without proof. | An account can claim an email it does not control. New accounts now start unverified (tested); no token delivery or verification, enumeration resistance, verified-operation gate, or legacy verification cleanup. | BLOCKED |
| A-05 | HIGH | `server/routes/auth.ts`, `server/db.ts`: TOTP secrets stored plaintext; existing MFA enrollment can overwrite a secret. | Database exposure compromises MFA; a compromised session can affect enrollment. Prevented overwriting enrolled MFA; encrypted storage, reauthentication, replay prevention and migration not implemented. No secure key has been supplied. | BLOCKED |
| A-06 | HIGH | `server/routes/auth.ts`: profile schema previously silently stripped unknown privilege fields. | Crafted profile updates are ambiguous even though SQL updates only allowlisted fields. Strict schema now rejects role/is_admin/permissions; focused HTTP tests passed. Other privilege paths and admin management need review. | IN_PROGRESS |
| B-01 | CRITICAL | `server/seed.ts:seedStyleExamples`: sets published independent of `qa.pass`; `server/routes/styles.ts` unpublish maps arbitrary current state to verified without evidence validation. | Failed or unverified styles can become published via alternate transition; seed blocked as containment. No isolated verification infrastructure established; no style migration or runtime test yet. | NOT_STARTED |
| B-02 | HIGH | `server/routes/references.ts` PATCH accepts sourceAssetIds without ownership or project checks. | Foreign asset references may be persisted; downstream impact not yet tested. | NOT_STARTED |
| C-01 | HIGH | `server/lib/media.ts`: subprocess inherits `process.env`. | Media tools receive unrelated server secrets; no restricted environment test. | NOT_STARTED |
| C-02 | HIGH | `server/routes/references.ts`: analysis returns caught exception message. | Internal details may reach clients; full error-disclosure review pending. | NOT_STARTED |
| C-03 | HIGH | Cookie auth (`server/lib/auth.ts`), state-changing routes: no dedicated CSRF enforcement found. | Cross-site state-changing requests may be possible under some browser/request conditions. Full threat-model and tests pending. | NOT_STARTED |
| D-01 | HIGH | `scripts/boot.sh`: kills arbitrary holders of hard-coded ports without checking process ownership. | An unrelated service may be terminated. Not changed in Batch A. Avoid boot script on a shared machine until fixed. | NOT_STARTED |

No Git repository exists, so Git history and tracked-file credential review cannot be performed. Existing README security claims are not independently verified. Severity is preliminary and should be reviewed against deployment context.

### A-03 containment update

The unique seeded administrator was matched by role, seed email and a password-hash comparison without exposing the credential. An offline transaction replaced its password with an undisclosed random value, suspended the same account, revoked its three unrevoked sessions and wrote one audit event. The account and ownership were preserved; no unrelated users or sessions changed. Post-change isolated HTTP tests rejected a synthetic pre-containment session and the old seeded password; the original session tokens are unavailable, so their actual replay could not be tested. SQLite confirms no unrevoked target sessions remain. MFA material remains plaintext and unchanged; the account must not be restored without fresh MFA enrollment and safe recovery. One-time bootstrap, recovery, and enforcement of that reenrollment remain **BLOCKED** pending approved key provisioning and recovery design. Overall A-03 is **BLOCKED**, not verified.

The backup's permissions were found reset to 0755/0644 on workspace restore, despite the earlier report. They were corrected to 0700 directories and 0600 files for the current environment. Snapshot persistence of permissions is not guaranteed; verify and reapply restrictions after restores. Backup and test copies contain sensitive data.

### MFA architecture follow-up (design and isolated crypto only)

A-05 remains **BLOCKED**: live `users.mfa_secret` is still plaintext; direct route reads/writes and OTP replay acceptance remain, no key provider is configured, and the encrypted service is not wired into authentication. Production startup is blocked; admin remains suspended. A server-only version-addressed crypto boundary and isolated AES-256-GCM test fixture were added; no schema or data migration. Disposable-key tests verify generic rejection of tampering/missing providers, not end-to-end production authentication. Review nonce allocation/limits, provider contract, data retention, audit protection and recovery design before integration.


---

## Security Hardening Master Program Update — 2026-11-27

| ID | Severity | Component and evidence | Remediation and test evidence | Status |
|---|---|---|---|---|
| A-01 / A-02 | CRITICAL | `server/index.ts:80`, `server/db.ts:6-14` | Retired `/api/auth/demo-admin-code` and `/api/dev/reseed` (`404`); fail-closed `NODE_ENV` guard. | `IMPLEMENTED` |
| A-03 / D-11 | CRITICAL | `server/scripts/admin-break-glass-recovery.ts`, `server/routes/auth.ts` | Dual-custody break-glass CLI (`--user`, `--approver1`, `--approver2`) + `/admin-recovery/start` & `/complete` requiring fresh password + encrypted MFA; tested in `tests/security-auth-tokens.test.ts`. Live seeded admin remains suspended until operational execution. | `VERIFIED` (isolated) / `BLOCKED` (prod execution) |
| A-04 | HIGH | `server/routes/auth.ts`, `server/migrations/010_auth_tokens_and_key_usage.sql` | Single-use, expiring, purpose-bound hashed `auth_tokens` for `email_verify` & `password_reset`, fail-closed `503` when `EMAIL_PROVIDER` unset; tested in `tests/security-auth-tokens.test.ts`. | `VERIFIED` (code) / `BLOCKED` (email provider) |
| A-05 / MFA-R02 | HIGH | `server/routes/auth.ts`, `server/lib/security/mfa-crypto.ts`, `009`, `010` | Encrypted `mfa_credentials`, atomic `last_accepted_step` CAS, `timingSafeEqual`, `security_epoch`, recovery codes, and `2^20` per-key nonce hard limit (`mfa_key_usage`). Tested in `mfa-crypto.test.ts` (11/11) & `mfa-auth-integration.test.ts` (2/2). | `VERIFIED` (isolated) / `BLOCKED` (D-03/D-04 approval) |
| A-06 / MFA-R09 | MEDIUM | `server/routes/styles.ts:122` | Replaced `SELECT * FROM users` with `SELECT id, role FROM users` on admin suspension route. | `IMPLEMENTED` |
| B-01 / B-02 | CRITICAL / HIGH | `server/routes/references.ts`, `server/lib/style-verification.ts`, `tests/security-tenant-isolation.test.ts` | Cross-tenant `sourceAssetIds` denial and unverified-style publication block verified in `tests/security-tenant-isolation.test.ts`. | `VERIFIED` |
| Tenant Storage / Signing | HIGH | `server/routes/storage.ts` | Removed hardcoded `SIGNING_SECRET` fallback (ephemeral random in dev/test, fail-closed in prod), removed `isAdmin` private-asset bypass (`ownedOr404` only), added `projectId`/`conversationId` ownership checks on upload/intent, MIME allowlist on direct upload, `STORAGE_DIR` path confinement, and generic `404` on storage errors. Verified in `tests/security-tenant-isolation.test.ts`. | `VERIFIED` |
| D-01 | HIGH | `scripts/boot.sh:43-50` | Verified process command (`ps -p "$pid" -o args=`) matches FRAMORA/Vite before `kill -TERM`; refuses unrelated PIDs. | `IMPLEMENTED` |
| Batch D (CSP & Limits) | MEDIUM | `server/index.ts:43-50, 82-89` | Added production `Content-Security-Policy` header and dedicated rate limits for `/api/auth/mfa`, `/password-reset`, `/verify-email`, `/admin-recovery`. | `IMPLEMENTED` |
