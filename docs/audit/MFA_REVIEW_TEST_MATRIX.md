# MFA independent review — test and evidence matrix

**Review date 2026-11-13.** `tsx` and application dependencies are absent in this restored workspace; **no test commands were run during this review**. Prior run evidence is taken from `SECURITY_REMEDIATION_REPORT.md:63-69` and is not independently reproduced. Code inspection is not a passing runtime test. `HISTORICAL` means documented earlier, `NOT RUN` means this review did not run it, `NOT IMPLEMENTED` means no underlying production flow exists.

| Area / case | Actual code or test location | Earlier evidence / review result | Required new verification |
|---|---|---|---|
| AES-GCM round trip / version | `tests/mfa-crypto.test.ts:14-18`; fixture `:15-27` | HISTORICAL 9/9 suite; NOT RUN now; no production provider | Known-answer vectors, selected provider interoperability and 256-bit key policy |
| Random nonce sample | test `:19-23`; service `:51-52` | HISTORICAL 1,000 samples; NOT RUN now; no quota | Multi-process stress, rollback-safe global reservation, limits/exhaustion, retries and DR; no uniqueness claim |
| Tampered ciphertext / nonce / tag | test `:24-29` | HISTORICAL; NOT RUN now | Exhaustive bit-flip, truncation, serialization and actual provider failure behavior |
| Wrong user | test `:24-29` | HISTORICAL; NOT RUN now | API-level server-derived identity and cross-tenant tests |
| Wrong purpose / environment | `mfa-crypto.ts:23-25` fixed purpose; no environment in AAD | NOT TESTED; purpose is hardwired | Versioned purpose/environment binding and cross-domain substitution test with approved design |
| Wrong/unknown version and wrong key | test `:24-35` | HISTORICAL; NOT RUN now | Real provider version mapping, aliases, cross-environment key separation and historical keys |
| Missing/unavailable provider | test `:41-47` | HISTORICAL; NOT RUN now | Login/API tests, outage/timeouts, retries, quotas, no plaintext fallback |
| Invalid algorithm/format/encoding/corrupt DB row | test `:36-40,48-57` | HISTORICAL; NOT RUN now; in-memory SQLite only | Actual schema and route fail-closed tests, malformed types and corruption recovery |
| Invalid provider result / partial plaintext | service `:53-54,65-71`, fixture `:24-27` | Only fixture inspected; 1-byte encryption result accepted while decrypt requires >=16 | Adversarial provider tests; exact GCM ciphertext length; no partial response on invalid tag |
| Provider failure leakage | test `:58-61` | HISTORICAL generic error test; NOT RUN now | Errors, logs, API, metrics, stack and timing; bounded timeouts/cancellation |
| Test provider in production | fixture `:8-10`; test `:62-66` | HISTORICAL refusal; NOT RUN now. Catch includes import failure, which can cause a false positive | Assert import success first, then specific guard rejection; package/artifact excludes tests; misconfigured environment tests |
| Concurrent encryption / key rotation | no implementation | NOT IMPLEMENTED | Reservations and rotation with multiple workers; historical key decrypt; atomic exhaustion; outage/crash |
| Valid and invalid TOTP | `server/lib/auth.ts:159-175`, `tests/run.ts` admin section | Earlier suite reports success; NOT RUN now | Isolated authentication tests against new encrypted path, fixed clock and code collisions |
| Expired TOTP / clock drift | `server/lib/auth.ts:170-175`; architecture doc | Prior targeted check reported elsewhere; NOT RUN now | Drift window boundaries, future acceptance, clock rollback, expiration and fixed-time tests |
| OTP replay and concurrent verification | no replay column in `server/db.ts:19-46` | NOT IMPLEMENTED | Same OTP raced across threads/processes; exactly one session; CAS, rollback, restart, credential swap and matching-code ambiguity |
| Enrollment pending/confirmation/replacement | `server/routes/auth.ts:105-124` | Existing enabled replacement check code inspected; new secure flow NOT IMPLEMENTED | Fresh reauth, pending expiry, no overwrites, correct confirmation, no-store responses, concurrency and unauthorized replacement |
| Decryption failure prevents auth | new service not wired to auth | NOT IMPLEMENTED | Corrupt ciphertext, wrong key, provider unavailable; no session and no plaintext fallback |
| Suspended admin and revoked session | `server/routes/auth.ts:50`, `server/lib/auth.ts:93-97`; immutable aggregate DB inspection | Current DB shows one suspended admin and zero unrevoked admin sessions; earlier report tested synthetic session; NOT RUN now | Isolated real HTTP tests with synthetic suspended admin and both previous/current session conditions; no live-token access |
| Recovery token reuse/expiry/rate limiting | design `docs/security/ADMIN_RECOVERY_PROCEDURE.md:9-15` | NOT IMPLEMENTED | Token entropy/hash, scope, expiry, single-use atomicity, concurrency, rate limits and denial response |
| Recovery state and independent approvals | same design | NOT IMPLEMENTED | Each forbidden transition; independent operators and identities, invalid/revoked approvals, no bypass or compromised-secret reuse |
| Protected audit and audit failure | `server/db.ts:49-58` local table only | NOT IMPLEMENTED for protected audit | Audit acknowledgement failure/timeout blocks activation; evidence immutability and privacy |
| Concurrent/repeated bootstrap | recovery design `:17-19` | NOT IMPLEMENTED | Atomic singleton marker, exactly one winner, all historic admin states block fresh bootstrap |
| Migration, WAL and partial resume | migration doc `:5-20` | NOT IMPLEMENTED; no actual schema or rehearsal | Isolated synthetic migration, count/ownership checks, invalid/dual-format rows, lock/contention, interruption and resume |
| Backup restore and rollback | migration doc `:11-18` | Prior backup integrity reported; no restore tested now; permissions reverted | Full offline restore, WAL handling, verify no compromised credential/session resurrection; verify backup ACLs after restore |
| No key/secret leak | generic error test `:58-61`; isolated regression logs test | Historical scoped checks only; NOT RUN now | Real provider logs, API responses, crash dumps, exports, frontend bundles and backup policy |
| Production startup guard | `server/index.ts:97-99` | Historical isolated exit 1; NOT RUN now; DB initialization precedes guard | Assert failed startup causes no schema/filesystem writes; absent/invalid mode fails before DB import |

## Follow-up independent test run — 2026-11-13

In a fresh owner-only disposable directory containing only copied lockfile, package metadata, security modules and crypto test/fixture, `npm ci --no-audit --no-fund` installed the locked dependencies with a cleared environment. `NODE_ENV=test VISTOON_TEST_ISOLATED=1 node --import tsx --test tests/mfa-crypto.test.ts` returned **9 passed, 0 failed**. No workspace database or backup was copied or accessed during that test run; temporary files and dependencies were removed afterward. This supersedes the earlier 'NOT RUN now' descriptions only for that crypto test suite. The integration, migration, provider, recovery and concurrency tests remain not run or not implemented. The production-guard test's catch-all false-positive risk remains and its result is not conclusive evidence of the guard.

## Suggested isolated execution after approval

Run only in a disposable private copy with synthetic data and a verified isolated environment. Commands for the existing prior suites (do not point at the real database):

```sh
NODE_ENV=test VISTOON_TEST_ISOLATED=1 node --import tsx --test tests/mfa-crypto.test.ts
NODE_ENV=test python3 tests/isolated_regression.py
```

The second current harness copies the real workspace DB/media and compromised backup into a temporary directory; it is **not synthetic-only**. Do not run it against production or expose the temp server. Replace or adapt it under separate implementation approval before relying on it for a production privacy/security review. No new migration, recovery or production tests are currently available.
