# MFA Diagnostic Evidence Report

**Date:** 2026-11-27  
**Scope:** Read-only diagnostic evidence collection and test execution for FRAMORA MFA encryption, key management, authentication, replay protection, recovery, and session enforcement.  
**Overall Status:** `BLOCKED` (Implementation is `IMPLEMENTED` in code, `tests/mfa-crypto.test.ts` is `VERIFIED` 10/10, `tests/mfa-auth-integration.test.ts` is `BLOCKED` by an isolated test-harness deadlock; production MFA and release remain `BLOCKED` pending integration verification, key-custody/approval gates, and administrator recovery).

---

## 1. Executive Summary

FRAMORA's MFA architecture has transitioned from disconnected plaintext TOTP storage to an integrated AES-256-GCM encryption and replay-protected authentication design in the current working tree, but **end-to-end integration verification is currently `BLOCKED`**:

- **Unit Crypto Suite (`tests/mfa-crypto.test.ts`):** `VERIFIED` — **10 passed, 0 failed** (exit code `0`, `4262.472ms`). Verifies `MfaCryptoService` (AES-256-GCM, 12-byte nonces, 16-byte auth tags, user-bound AAD), `TestKeyProvider` production/non-isolated refusal, PGlite corrupted-record rejection, and `MountedSecretKeyProvider` key rotation and fail-closed missing-key behavior.
- **Integration Suite (`tests/mfa-auth-integration.test.ts`):** `BLOCKED` — hangs indefinitely before executing test cases. Root cause confirmed by source inspection: the test copies `server/lib/pg-worker.mjs` into an OS temp directory and calls `process.chdir(tempDir)` without symlinking `node_modules`. `PostgresClientBridge` (`server/lib/pg-client.ts:65-71`) spawns the worker and blocks synchronously on `Atomics.wait(this.int32, 0, 0)`. Because `server/lib/pg-worker.mjs:4` has a top-level `import { Pool } from 'pg'`, ESM resolution fails in `tempDir` before the `.catch()` handler (`pg-worker.mjs:179`) can signal `-1`, deadlocking the main thread.
- **Unresolved Governance & Security Blockers:**
  - `docs/security/MFA_APPROVAL_STATUS.md:3-5` records `0` decisions formally approved out of `18` (`D-01`–`D-18`), and `D-03` (production encryption provider) conflicts between `MFA_APPROVAL_STATUS.md:11` (pending) and `docs/OPERATIONS.md:508-547` (`MountedSecretKeyProvider` documented as production provider).
  - Nonce-per-key usage cap/quota (`MFA-R02`), break-glass admin recovery script (`docs/OPERATIONS.md:554` `server/scripts/admin-break-glass-recovery.ts` absent), legacy `users.mfa_secret` migration/cleanup, and `vistoon` legacy AAD/cookie identifiers remain open.

---

## 2. Repository and Environment Information

| Item | Observed Value | Evidence |
|---|---|---|
| Canonical Project Root | `FRAMORA/framora` (`c:\Users\LAPTOP WORLD\Downloads\FRAMORA\FRAMORA\FRAMORA\framora`) | `package.json:1-57` |
| Outer Git Root | `c:\Users\LAPTOP WORLD\Downloads\FRAMORA\FRAMORA` (`main` branch, no commits yet) | `git status --short`, `git log -n 5 --oneline` |
| Package Manager & Lockfile | `npm` `11.19.1`, `package-lock.json` present | `npm -v`, root listing |
| Node.js Runtime | `v24.22.1` | `node -v` |
| TypeScript | `7.0.2` (`strict: true`, `noEmit: true`) | `npx tsc -v`, `tsconfig.json:8`, `tsconfig.server.json:7` |
| Installed Dependencies | `node_modules` present (`tsx` `^4.23.15`, `pg` `^8.23.1`, `@electric-sql/pglite` `^0.5.17`, `express` `^5.3.0`, `zod` `^4.6.7`) | `package.json:22-56` |
| Test Runner | Node built-in `node:test` via `node --import tsx --test` | `tests/mfa-crypto.test.ts:1`, `tests/mfa-auth-integration.test.ts:1` |
| Database Engine | PostgreSQL via `PostgresClientBridge` (`pg` Pool in prod/dev when `DATABASE_URL` set; in-memory `PGlite` when `NODE_ENV=test`) | `server/lib/pg-client.ts:54-79`, `server/lib/pg-worker.mjs:14-53` |

---

## 3. Relevant Requirements

Inspected `AGENTS.md`, `CLAUDE.md`, `docs/SECURITY.md`, `docs/OPERATIONS.md`, `docs/DEVELOPMENT_PROGRESS.md`, `docs/security/MFA_APPROVAL_STATUS.md`, `docs/security/MFA_ENCRYPTION_ARCHITECTURE.md`, `docs/security/MFA_IMPLEMENTATION_GAP_ANALYSIS.md`, `docs/security/MFA_MIGRATION_PLAN.md`, `docs/security/MFA_REQUIREMENTS_TRACEABILITY.md`, `docs/security/ADMIN_RECOVERY_PROCEDURE.md`, and `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md`.

Key MFA & authentication requirements:
1. **Encryption at rest (`MFA-R01`, `D-05`, `D-06`):** TOTP secrets must be encrypted with AES-256-GCM using a versioned envelope and server-derived user-bound AAD; never stored or read as plaintext, with no plaintext fallback on decrypt failure.
2. **Key management (`D-03`, `D-04`, `MFA-R02`, `MFA-R03`):** Versioned keys, separation of runtime key access from workers/runners, key rotation without breaking historical envelopes, and per-key nonce usage limits (`2^20` hard cap proposed in `MFA_INDEPENDENT_SECURITY_REVIEW.md:65`).
3. **Replay prevention (`MFA-R04`, `D-09`):** Persistent per-credential `last_accepted_step` with atomic compare-and-set (`UPDATE ... WHERE last_accepted_step IS NULL OR last_accepted_step < :matched`) in the same transaction as session issuance.
4. **Enrollment & replacement (`GAP-02`):** Fresh password reauthentication (plus current MFA if already enrolled), separate `pending` credential with expiry, `Cache-Control: no-store`, atomic promotion to `active`.
5. **Recovery & disablement (`D-10`, `D-11`, `GAP-04`):** High-entropy single-use hashed recovery codes; admins cannot disable MFA; dual-custody break-glass recovery for suspended admins.
6. **Sessions & epochs (`D-14`, `GAP-01`):** Event-based `security_epoch` invalidation on password change, MFA enrollment/replacement/disablement, and `revoke-all`.
7. **Admin enforcement (`D-01`, `AGENTS.md:15`):** Admin login blocked without active MFA; suspended admin remains contained until approved recovery.

*Note:* `PRD.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPEC.md`, and `TEST_PLAN.md` do not exist at those exact filenames in `FRAMORA/framora`; equivalent specifications reside in `docs/OPERATIONS.md`, `docs/BACKEND.md`, `docs/SECURITY.md`, and `docs/security/*`.

---

## 4. MFA Architecture and Execution Flow

1. **Enrollment (`POST /api/auth/mfa/enroll`, `server/routes/auth.ts:198-262`):**
   - `requireAuth` -> `Cache-Control: no-store` -> validates `currentPassword` against `users.password_hash`.
   - If `user.mfa_enabled` is true, requires `mfaCode`, decrypts active `mfa_credentials.encrypted_secret` via `MountedSecretKeyProvider`, verifies via `verifyTotpWithStep`, and performs atomic CAS on `last_accepted_step`.
   - Generates 20-byte Base32 TOTP secret (`generateTotpSecret()`), encrypts via `MfaCryptoService.encrypt(user.id, secret)`, revokes prior `pending` credentials, and inserts a `pending` row with 10-minute `expires_at`.
2. **Confirmation (`POST /api/auth/mfa/confirm`, `server/routes/auth.ts:264-328`):**
   - Validates 6-digit `code`, fetches latest `pending` credential, checks `expires_at`, decrypts via `MfaCryptoService.decrypt`, verifies TOTP via `verifyTotpWithStep`.
   - Inside `db.transaction`: revokes any prior `active` credential, promotes `pending` -> `active` with `last_accepted_step = matchedStep`, sets `users.mfa_enabled = TRUE`, clears `users.mfa_secret = NULL`, increments `users.security_epoch`, updates current session's `security_epoch` + `mfa_passed = TRUE`, revokes all other sessions, stores 8 hashed recovery codes in `mfa_recovery_codes`, and logs `auth.mfa_enrolled` / `auth.mfa_replaced`.
3. **Sign-in (`POST /api/auth/signin`, `server/routes/auth.ts:51-155`):**
   - Validates email + password; checks `user.status === 'active'`.
   - Blocks `admin` with `!user.mfa_enabled` (HTTP `403`, `mfaEnrollmentRequired: true`).
   - If `user.mfa_enabled`:
     - **TOTP path:** Fetches `active` row from `mfa_credentials`, decrypts with `MfaCryptoService.decrypt`, verifies with `verifyTotpWithStep`, and inside `db.transaction` re-checks user status/epoch, performs atomic CAS on `last_accepted_step`, updates `last_login_at`, creates session with `mfa_passed = true` and `security_epoch`, and logs `auth.signin`.
     - **Recovery-code path:** Hashes code with `hashRecoveryCode`, inside `db.transaction` locates unused code and atomically sets `used_at`, creates session, and logs `auth.mfa_recovery_code_used` + `auth.signin`.
   - Sets `vistoon_session` HttpOnly `SameSite=Lax` cookie **after** transaction commit.

---

## 5. MFA Encryption and Key Management

- **`server/lib/security/mfa-crypto.ts:1-73` (`MfaCryptoService`):**
  - Envelope (`MfaEnvelope`, lines `6-13`): `formatVersion: 1`, `algorithm: 'AES-256-GCM'`, `keyVersion` (`/^[A-Za-z0-9._-]{1,128}$/`), canonical unpadded `base64url` `nonce` (12 bytes), `ciphertext` (16–128 bytes on decrypt; 1–128 bytes on encrypt), `tag` (16 bytes).
  - AAD (`aad()`, lines `23-26`): `JSON.stringify(['vistoon', 'mfa-totp-secret', 1, 'AES-256-GCM', version, userId])`.
  - Error sanitization (`MfaCryptoError`, lines `16-18`): uniform `'MFA cryptographic operation failed'` message.
- **`server/lib/security/key-provider.ts:26-106` (`MountedSecretKeyProvider`):**
  - Reads `filePath || process.env.MFA_KEY_PATH || '/run/secrets/mfa_keys.json'` (`line 30`).
  - Validates `activeVersion` and 64-hex-char (256-bit) keys (`lines 53-58, 76, 96`).
  - Uses Node `createCipheriv` / `createDecipheriv('aes-256-gcm', keyBuf, nonce, { authTagLength: 16 })` with `setAAD` and `setAuthTag`.
  - Supports multi-version rotation: old versions remain in `keys` for `decrypt()` while `activeVersion` is used for new `encrypt()` calls (`docs/OPERATIONS.md:530-546`).
- **Missing / Incomplete:**
  - No durable per-key nonce counter or `2^20` hard cap (`MFA-R02`).
  - `mfa-crypto.ts:25` retains legacy `'vistoon'` literal in AAD and omits environment/deployment namespace (`MFA-R10`).
  - `MFA_APPROVAL_STATUS.md:11` still marks `D-03` provider selection pending formal sign-off.

---

## 6. Authentication and TOTP Verification

- **`server/lib/auth.ts:135-194`:**
  - `generateTotpSecret(bytes = 20)` (`lines 135-144`): 160-bit `crypto.randomBytes(20)` encoded as Base32.
  - `totpCode(secret, timeStep)` (`lines 159-168`): RFC 6238 6-digit, 30-second HMAC-SHA-1.
  - `verifyTotpWithStep(secret, code)` (`lines 182-194`): validates `/^\d{6}$/`, compares `[-1, 0, 1]` drift steps using `crypto.timingSafeEqual`, and returns the greatest matching step (or `null`).
  - `verifyTotp(secret, code)` (`lines 196-198`): delegates to `verifyTotpWithStep(...) !== null`.
- **Rate Limiting (`server/index.ts:82-84`):**
  - `/api/auth/signin`: 20 requests / 5 minutes.
  - `/api/auth/signup`: 10 requests / 60 minutes.
  - `/api/auth/mfa`: 15 requests / 5 minutes.
  - *Limitation:* Rate-limit buckets are process-local in-memory (`server/index.ts:54`), not shared across instances (`MFA-R11`).

---

## 7. Replay Protection

- **Implemented (`server/routes/auth.ts:103-118, 232-238, 294-298, 370-377`):**
  - Every TOTP verification in `/signin`, `/mfa/enroll` (replacement), `/mfa/confirm`, and `/mfa/disable` records `last_accepted_step` on `mfa_credentials` using atomic CAS:
    `UPDATE mfa_credentials SET last_accepted_step = ? WHERE id = ? AND user_id = ? AND state = 'active' AND (last_accepted_step IS NULL OR last_accepted_step < ?)`
  - Executed inside `db.transaction(...)` alongside session creation (`signin`), credential activation (`mfa/confirm`), or credential revocation (`mfa/disable`).
  - Note: in `/mfa/enroll` (`server/routes/auth.ts:232-238`), the CAS check runs before the `pending` insert transaction (acceptable since it only updates `last_accepted_step` on the existing active credential, though wrapping both in one transaction would be tighter).
- **Status:** `IMPLEMENTED` (pending `VERIFIED` once integration test execution is unblocked).

---

## 8. Recovery and Reenrollment

- **User Recovery Codes (`server/lib/auth.ts:200-211`, `server/routes/auth.ts:285-321`):**
  - `generateRecoveryCodes(8)` creates 8 codes of 10 random bytes (80 bits of entropy each, formatted `XXXX-XXXX-XXXX-XXXX-XXXX`).
  - `hashRecoveryCode` normalizes and hashes with SHA-256 (`framora-recovery:${normalized}`).
  - Stored in `mfa_recovery_codes`, returned once in `POST /api/auth/mfa/confirm` (`no-store`), and consumed atomically via `UPDATE mfa_recovery_codes SET used_at = ? WHERE id = ? AND user_id = ? AND used_at IS NULL`.
- **MFA Disablement (`POST /api/auth/mfa/disable`, `server/routes/auth.ts:330-401`):**
  - Explicitly blocks `admin` role with HTTP `403`.
  - Requires `currentPassword` + (`mfaCode` or `recoveryCode`); revokes credentials, deletes recovery codes, increments `security_epoch`, revokes other sessions.
- **Admin Break-Glass Recovery:**
  - `docs/OPERATIONS.md:554` references `server/scripts/admin-break-glass-recovery.ts`, which **does not exist** in `server/scripts/`. Dual-custody admin recovery remains `NOT_STARTED` / `BLOCKED`.

---

## 9. Session and Authorization Enforcement

- **`server/lib/auth.ts:53-129`:**
  - `createSession` (`lines 53-64`): 256-bit `crypto.randomBytes(32)` token, stored as SHA-256 `token_hash` with `security_epoch` and `mfa_passed`.
  - `attachUser` (`lines 85-118`): uses explicit column projection (no `u.*`), rejects revoked/expired sessions, non-`active` users, `row.session_security_epoch !== row.user_security_epoch` (`line 107`), and `admin` sessions where `!row.mfa_passed || !row.mfa_enabled` (`line 109`).
  - `requireAuth` (`lines 120-123`), `requireAdmin` (`lines 125-132`), `ownedOr404` (`lines 138-141`): fail-closed server-side authorization.
  - `sameOriginGuard` (`server/lib/origin-guard.ts:6-30`): blocks cross-origin/cross-site mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`).
- **Remaining Gap:** `server/routes/styles.ts:122` still executes `SELECT * FROM users WHERE id = ?` in the admin user suspension handler.

---

## 10. Database Schema and Migrations

- **`server/migrations/001_initial_schema.sql:18-49`:** `users` (`mfa_secret TEXT`, `mfa_enabled BOOLEAN`) and `sessions` (`mfa_passed BOOLEAN`).
- **`server/migrations/009_mfa_credentials_and_recovery.sql:1-86`:**
  - Adds `security_epoch INTEGER NOT NULL DEFAULT 1` to `users` and `sessions` (`lines 4-5`).
  - Creates `mfa_credentials` (`id`, `user_id` FK `ON DELETE CASCADE`, `state` CHECK `('pending','active','revoked')`, `encrypted_secret JSONB`, `last_accepted_step BIGINT`, `expires_at`, `created_at`, `activated_at`, `revoked_at`) with partial unique index `idx_mfa_credentials_one_active` (`WHERE state = 'active'`) (`lines 8-21`).
  - Creates `mfa_recovery_codes` (`id`, `user_id` FK `ON DELETE CASCADE`, `code_hash`, `used_at`, `created_at`) (`lines 24-32`).
  - Hardens RLS and revokes `PUBLIC`, `anon`, `authenticated`, `service_role`; grants `framora_migration_owner` and `framora_api` (`lines 35-81`).
  - *Note:* No data migration script has been run against any live database to classify/remediate legacy `users.mfa_secret` rows (`MFA_MIGRATION_PLAN.md`).

---

## 11. Unit Test Results

- **Command:** `$env:NODE_ENV="test"; $env:VISTOON_TEST_ISOLATED="1"; node --import tsx --test --test-reporter=spec tests/mfa-crypto.test.ts`
- **Exit Code:** `0` (`PASS`)
- **Counts:** `10` total, `10` passed, `0` failed, `0` skipped (`4262.472ms`)
- **Cases Verified:**
  1. AES-256-GCM round-trip & version preservation (`tests/mfa-crypto.test.ts:19-23`)
  2. 1,000-sample nonce distinctness (`lines 24-28`)
  3. Wrong key, wrong user AAD, tampered ciphertext/nonce/tag rejection (`lines 29-34`)
  4. Key version selection & AAD binding (`lines 35-40`)
  5. Malformed/incomplete/noncanonical record fail-closed (`lines 41-45`)
  6. Missing/unavailable provider fail-closed (`lines 46-52`)
  7. Corrupted record retrieved from PGlite rejected (`lines 53-63`)
  8. Provider exception text never surfaced (`lines 64-67`)
  9. `TestKeyProvider` refusal in `production` and non-isolated mode (`lines 68-74`)
  10. `MountedSecretKeyProvider` enroll-then-login, `2026-v1` -> `2026-v2` key rotation, and missing-file fail-closed (`lines 76-136`)

---

## 12. Integration Test Results

- **Command:** `$env:NODE_ENV="test"; $env:VISTOON_TEST_ISOLATED="1"; node --import tsx --test --test-reporter=spec --test-timeout=15000 tests/mfa-auth-integration.test.ts`
- **Result:** `BLOCKED` (process hung indefinitely with empty output; cancelled after timeout).
- **Exact Failure Mechanism:**
  1. `tests/mfa-auth-integration.test.ts:12-16` copies `server/migrations` and `server/lib/pg-worker.mjs` to `tempDir` and calls `process.chdir(tempDir)` without creating a `node_modules` symlink/junction (unlike `tests/security-slice.mjs:127`).
  2. `server/db.ts:31` instantiates `new PostgresClientBridge()`.
  3. `server/lib/pg-client.ts:65-71` spawns `tempDir/server/lib/pg-worker.mjs` and calls `Atomics.wait(this.int32, 0, 0)` synchronously on the main thread.
  4. `server/lib/pg-worker.mjs:4` executes top-level `import { Pool } from 'pg'`, which throws `ERR_MODULE_NOT_FOUND` in `tempDir` before `initBackend().catch(...)` (`pg-worker.mjs:179`) can write `-1` to `int32[0]`, causing an unrecoverable main-thread deadlock.

---

## 13. Security Findings

| ID | Severity | Finding & Evidence | Status |
|---|---|---|---|
| MFA-DIAG-01 | **HIGH** | **Integration test deadlock blocks runtime verification of MFA auth:** `tests/mfa-auth-integration.test.ts:12-16` + `server/lib/pg-client.ts:65-71` + `server/lib/pg-worker.mjs:4` deadlock when `pg-worker.mjs` is run from a directory lacking `node_modules`. Furthermore, `PostgresClientBridge` has no `worker.on('error')` / `worker.on('exit')` handler or bounded `Atomics.wait` timeout to break deadlocks if the worker crashes during ESM import. | `OPEN` |
| MFA-DIAG-02 | **HIGH** | **Uncontrolled nonce quota under AES-256-GCM (`MFA-R02`):** `server/lib/security/mfa-crypto.ts:52` uses `randomBytes(12)` with no persistent per-key invocation counter or `2^20` hard stop. | `OPEN` |
| MFA-DIAG-03 | **HIGH** | **Admin break-glass recovery unimplemented & `D-03` governance conflict:** `docs/OPERATIONS.md:554` documents `server/scripts/admin-break-glass-recovery.ts`, which is absent. `docs/security/MFA_APPROVAL_STATUS.md:11` still lists `D-03` pending formal approval. | `BLOCKED` |
| MFA-DIAG-04 | **MEDIUM** | **Legacy `vistoon` AAD and session cookie identifiers:** `server/lib/security/mfa-crypto.ts:25` uses `'vistoon'` in AAD (without environment/deployment namespace, `MFA-R10`); `server/lib/auth.ts:5` uses `'vistoon_session'`. | `OPEN` |
| MFA-DIAG-05 | **MEDIUM** | **In-memory rate limiting (`server/index.ts:54-66`):** `/api/auth/mfa` rate limit (15 / 5m) is process-local and resets on restart or across replicas. | `OPEN` |
| MFA-DIAG-06 | **LOW** | **`SELECT * FROM users` in admin route (`server/routes/styles.ts:122`):** Pulls `password_hash` and legacy `mfa_secret` into memory on admin user-suspension lookups. | `OPEN` |
| MFA-DIAG-07 | **INFORMATIONAL** | **Plaintext MFA & replay gaps remediated in code:** `server/routes/auth.ts` and `server/lib/auth.ts` now encrypt via `MfaCryptoService`, enforce atomic `last_accepted_step` CAS, `timingSafeEqual`, `security_epoch`, `no-store`, and `FRAMORA` TOTP issuer—awaiting integration test pass to move from `IMPLEMENTED` to `VERIFIED`. | `IMPLEMENTED` |

---

## 14. Code Change History

Because the outer Git repository (`c:\Users\LAPTOP WORLD\Downloads\FRAMORA\FRAMORA`) has **no commits yet** (`fatal: your current branch 'main' does not have any commits yet`), all files in `FRAMORA/framora` appear as untracked (`?? ../`) in `git status --short`. Based on `docs/DEVELOPMENT_PROGRESS.md` and current file inspection:
- **Current session (uncommitted) MFA changes:**
  - `server/migrations/009_mfa_credentials_and_recovery.sql` (new)
  - `server/lib/auth.ts` (modified: `security_epoch`, `verifyTotpWithStep` with `timingSafeEqual`, `generateRecoveryCodes`, `hashRecoveryCode`, explicit column projection in `attachUser`)
  - `server/routes/auth.ts` (modified: wired `MountedSecretKeyProvider` + `MfaCryptoService`, atomic CAS replay protection, recovery codes, `/mfa/disable`, `no-store`, `FRAMORA` issuer)
  - `server/index.ts` (modified: `/api/auth/mfa` rate limit)
  - `src/pages/Settings.tsx` (modified: `MfaControl` with `currentPassword` + `currentMfaCode` reauth and recovery code display)
  - `tests/mfa-auth-integration.test.ts` (new)
- **Previously existing in checkout:**
  - `server/lib/security/key-provider.ts` (`MountedSecretKeyProvider`)
  - `server/lib/security/mfa-crypto.ts` (`MfaCryptoService`)
  - `tests/mfa-crypto.test.ts` (including `MountedSecretKeyProvider` rotation test)

---

## 15. Requirements-to-Implementation Traceability

| Requirement / Finding | Status | Evidence |
|---|---|---|
| Encrypted MFA storage (`MFA-R01`, `D-05`) | `IMPLEMENTED` | `server/routes/auth.ts:242-255, 294-301`; `tests/mfa-crypto.test.ts:19-136` (`VERIFIED` at unit level) |
| TOTP constant-time & replay CAS (`MFA-R04`, `D-09`) | `IMPLEMENTED` | `server/lib/auth.ts:182-194`; `server/routes/auth.ts:103-118` |
| Enrollment reauth & pending expiry (`GAP-02`) | `IMPLEMENTED` | `server/routes/auth.ts:198-262`; `src/pages/Settings.tsx:235-308` |
| Recovery codes & disablement (`D-10`, `GAP-04`) | `IMPLEMENTED` | `server/lib/auth.ts:200-211`; `server/routes/auth.ts:127-148, 330-401` |
| Session `security_epoch` invalidation (`D-14`) | `IMPLEMENTED` | `server/migrations/009_mfa_credentials_and_recovery.sql:4-5`; `server/lib/auth.ts:107` |
| Admin MFA enforcement (`D-01`) | `IMPLEMENTED` | `server/routes/auth.ts:66-72, 332`; `server/lib/auth.ts:109` |
| Integration test verification | `BLOCKED` | `tests/mfa-auth-integration.test.ts` deadlocks in `pg-client.ts:71` / `pg-worker.mjs:4` |
| Production key provider & custody sign-off (`D-03`, `D-04`) | `BLOCKED` | `docs/security/MFA_APPROVAL_STATUS.md:11-12` vs `docs/OPERATIONS.md:508-547` |
| Break-glass admin recovery (`D-11`) | `NOT_STARTED` | `server/scripts/admin-break-glass-recovery.ts` missing |

---

## 16. Missing Evidence and Limitations

1. `tests/mfa-auth-integration.test.ts` could not execute due to the `pg-worker.mjs` ESM resolution deadlock in `tempDir`.
2. `npm run test:security` (`tests/security-slice.mjs`) previously failed at server startup because `PLANNER_ALLOW_DETERMINISTIC` was not `true` and no AI provider key was set (`[ai-provider] No AI provider keys configured and PLANNER_ALLOW_DETERMINISTIC is not true`).
3. No live production PostgreSQL database, `/run/secrets/mfa_keys.json` file, or suspended-admin record was accessed or modified.
4. `PRD.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPEC.md`, and `TEST_PLAN.md` do not exist at root; specifications are distributed under `docs/`.

---

## 17. Recommended Next Actions

1. **Fix `tests/mfa-auth-integration.test.ts` & `PostgresClientBridge` worker error handling (Highest Priority):**
   - Symlink `node_modules` into `tempDir` in `tests/mfa-auth-integration.test.ts` (matching `tests/security-slice.mjs:127`) so `pg-worker.mjs` resolves `pg` and `@electric-sql/pglite`.
   - Harden `server/lib/pg-client.ts` with a bounded `Atomics.wait` timeout and `worker.on('error')` / `worker.on('exit')` cleanup so worker startup failures fail fast instead of deadlocking.
2. **Re-run `tests/mfa-auth-integration.test.ts`** and verify all HTTP MFA lifecycle, replay, recovery, tamper, and admin-enforcement assertions pass.
3. **Resolve formal `D-03` / `D-04` sign-off** reconciling `MFA_APPROVAL_STATUS.md` with `MountedSecretKeyProvider` (`docs/OPERATIONS.md:508-547`), and implement `server/scripts/admin-break-glass-recovery.ts`.
4. **Replace `SELECT * FROM users` at `server/routes/styles.ts:122`** with explicit non-secret columns.

---

## 18. Overall Status

- **MFA Crypto Unit Layer (`MfaCryptoService`, `MountedSecretKeyProvider`):** `VERIFIED` (10/10 passing).
- **MFA Auth & Replay Integration Layer (`server/routes/auth.ts`, `server/lib/auth.ts`, `009_mfa_credentials_and_recovery.sql`):** `IMPLEMENTED` (execution `BLOCKED` by `tests/mfa-auth-integration.test.ts` worker deadlock).
- **Production MFA & Release Readiness:** `BLOCKED`.

---

## 19. Acceptance Review Addendum — 2026-11-27

**Acceptance Decision:** `CONDITIONALLY VERIFIED FOR ISOLATED DEV/TEST; PRODUCTION MFA REMAINS BLOCKED`

### Verified Controls (Source + Passing Tests)
- **Worker Startup & Bounded Timeouts:** `server/lib/pg-client.ts` resolves `pg-worker.mjs` via `import.meta.url`, sets `execArgv: []`, passes `migrationsDir`/`dataDir` in `workerData`, and enforces bounded `Atomics.wait` timeouts (`30_000ms` default) with worker termination on failure/timeout. Verified by `tests/pg-client-worker.test.ts` (3/3).
- **Encrypted MFA Storage & Key Rotation:** `server/routes/auth.ts` encrypts all TOTP secrets via `MfaCryptoService` (`MountedSecretKeyProvider`), stores `MfaEnvelope` JSONB in `mfa_credentials`, sets `users.mfa_secret = NULL`, and fails closed on missing/corrupted keys or tampered envelopes. Verified by `tests/mfa-crypto.test.ts` (10/10) and `tests/mfa-auth-integration.test.ts` (2/2).
- **TOTP Replay Prevention & Constant-Time Comparison:** `server/lib/auth.ts` (`verifyTotpWithStep`) uses `crypto.timingSafeEqual` and `server/routes/auth.ts` enforces atomic `last_accepted_step` CAS inside `db.transaction`. Verified in `tests/mfa-auth-integration.test.ts`.
- **Recovery Codes, Replacement, Disablement & Epochs:** Single-use SHA-256 hashed recovery codes, password-reauthenticated enrollment/replacement, `Cache-Control: no-store`, `security_epoch` session invalidation, admin MFA enforcement, and admin disablement refusal (`403`) verified in `tests/mfa-auth-integration.test.ts`.
- **Alternate Auth Paths:** Codebase search for `createSession` / `setSessionCookie` confirms session issuance occurs exclusively in `server/routes/auth.ts` (`/signup`, `/signin`); `/api/auth/demo-admin-code` and `/api/dev/reseed` return `404` (`server/index.ts:80`).

### Remaining Production Blockers (Keep `BLOCKED`)
1. Formal organizational approval for `D-03` (`MountedSecretKeyProvider` vs KMS) and `D-04` (key custody) in `docs/security/MFA_APPROVAL_STATUS.md`.
2. Per-key nonce usage cap/quota (`MFA-R02`) in `server/lib/security/mfa-crypto.ts`.
3. Dual-custody break-glass admin recovery (`server/scripts/admin-break-glass-recovery.ts`, `D-11`).
4. Legacy `users.mfa_secret` migration/cleanup (`D-15`) and removing `SELECT * FROM users` at `server/routes/styles.ts:122`.
