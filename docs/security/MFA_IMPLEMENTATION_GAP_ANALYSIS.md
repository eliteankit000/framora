# MFA implementation security gap analysis

**Date:** 2026-11-13. **Decision:** production MFA BLOCKED. P0–P3 are remediation priorities, not replacements for the independent review's severity labels. All findings below are OPEN/BLOCKED; no finding is fixed by this documentation. The two governing plans are missing; requirements may change when obtained. No ASVS Level 2 compliance is claimed.

## Official FRAMORA specification update — 2026-11-13

The authoritative updated 30-day plan is present at `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`. The required `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` remains missing. The earlier VISTOON-path observations below are historical. GAP-05 remains open: D-01–D-18 have not yet been reconciled against the supplied plan, and cross-plan reconciliation is blocked. No finding is closed by this branding update.

## Reconciliation checkpoint — 2026-11-13

The two plans requested at `docs/reference/VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` and `docs/reference/VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` are missing; `docs/reference/` does not exist. **GAP-05 remains open and blocks authoritative requirements reconciliation.** No cross-plan conflict or consistency can be confirmed without the source texts. The P0/P1/P2 findings below are preserved from previous inspection, not freshly retested or independently reverified in this checkpoint. Backup directory/database modes were re-observed as 0755/0644, parent 0700; no permissions changed. Obtain both plans and compare exact text, owners and release gates before closing GAP-05.

## Existing functionality and evidence limitations

- Code contains an admin TOTP sign-in check, suspension/revocation checks, token-hash sessions and local audit events (`server/routes/auth.ts:44–66`; `server/lib/auth.ts:53–104`; `server/db.ts:35–58`). These do not establish production security.
- A disconnected v1 envelope and disposable AES-GCM test fixture exist (`server/lib/security/mfa-crypto.ts:5–71`; `tests/fixtures/mfa-test-provider.ts:5–27`). Previous isolated run reported 9/9; the fixture guard test catches any import failure and is **not valid proof of production refusal** (`tests/mfa-crypto.test.ts:62–66`). No tests executed in this audit.
- Production startup throws when explicitly set to production, but database initialization and ALTER run earlier (`server/db.ts:10–16,308`; `server/index.ts:5,16–21,97–99`). Do not weaken this block.
- Prior review reports a suspended admin and zero unrevoked admin sessions; no live database read was performed during this audit. This is historical, not fresh state verification.

## Findings and closure evidence

| Priority / severity / ID | Evidence and gap | Required action and evidence to close |
|---|---|---|
| P0 / CRITICAL / MFA-R01 | Plaintext `server/db.ts:27`; `server/routes/auth.ts:53–58,105–124`; crypto disconnected `mfa-crypto.ts:37–39`. | Approved provider and encrypted enrollment/auth, compromised-factor reenrollment, no fallback, independent end-to-end tamper/outage and no-plaintext evidence, controlled migration. |
| P0 / HIGH / MFA-R04 | `server/lib/auth.ts:170–175`, `server/routes/auth.ts:58–66`: no durable step or CAS. | Per-credential atomic CAS and session-after-commit; independently observed multi-process replay, rollback, drift and ambiguous-commit tests. |
| P0 / HIGH / MFA-R07 | `server/index.ts:5,16–21,97–99`, `server/db.ts:10–16,308`: guard after initialization. | Explicit environment validation before DB access; synthetic proof failed startup performs no writes and no privileged traffic; preserve current guard. |
| P1 / HIGH / MFA-R02 | `mfa-crypto.ts:51–53`: random nonces without aggregate cap or coordination. | Approved provider-specific limits or allocation; durable restore-safe accounting, hard-stop, concurrency/exhaustion and restore tests. |
| P1 / HIGH / MFA-R03 | `key-provider.ts:5–9`, fixture `:10,15–27`: no production provider or key proof. | Independently verified provider/key strength and AAD/tag/nonce contract, access boundaries, outage and historical-key tests. |
| P1 / HIGH / MFA-R05 | `ADMIN_RECOVERY_PROCEDURE.md:7–23`: recovery/bootstrap and protected approval/audit not implemented. | Approved identity-proofing and independent operators, secure capability/state machine and protected audit acknowledgement; race and failure tests. |
| P1 / HIGH / MFA-R06 | `MFA_MIGRATION_PLAN.md:5–20`: no reviewed migration or restore. | Approved DDL and runbook; synthetic idempotency, WAL/locking, reconciliation, failure, restore and anti-resurrection evidence. |
| P1 / HIGH / MFA-R08 | Backup root 0755 and DB 0644 observed 2026-11-13; parent /home/user 0700. | Separately approved effective ACL/ownership remediation, post-restore verification and encrypted backup/restore under intended identity; no change made now. |
| P1 / HIGH / GAP-01 | `server/db.ts:35–46`; `server/lib/auth.ts:83–97`: no security epoch or restore-safe session revocation. | Reviewed session event policy and independent anti-rollback; tests on synthetic restored snapshots and stale sessions. |
| P1 / HIGH / GAP-02 | `server/routes/auth.ts:51–66,105–124`: no ordinary-user MFA; pending enrollment lacks expiry and fresh reauth. | Enforce approved policy, encrypted lifecycle, reauth, confirmations and shared limits; synthetic enrollment/replacement/bypass tests. |
| P1 / HIGH / GAP-03 | `server/db.ts:49–58,317–321`: local SQLite audit not independently protected; no delivery acknowledgement. | Approved protected sink and fail-closed activation semantics; prove integrity, delivery, acknowledgement, availability and no secrets. |
| P1 / HIGH / GAP-04 | `server/db.ts:19–59`, auth routes: no recovery-code flow or approved verifier. | Design entropy, verifier, issuance and atomic use; concurrent reuse/expiry/rate/notification tests and admin recovery controls. |
| P2 / MEDIUM / MFA-R09 | `server/lib/auth.ts:89–101`, `server/routes/auth.ts:44,79,121,134,141`: broad rows carry sensitive fields. | Minimize projections; query/API/export, memory/logging and dump controls evidence. |
| P2 / MEDIUM / MFA-R10 | `mfa-crypto.ts:23–25`: v1 AAD omits environment/credential/deployment namespace. | Versioned server-derived context, isolated cross-record/environment/purpose substitution and restore compatibility tests. |
| P2 / MEDIUM / MFA-R11 | `server/index.ts:41–50,68–70`; `server/lib/auth.ts:170–174`; distinct auth errors. | Shared account/IP budgets, approved drift, constant-time checks, generic failure tests and abuse-resilience evidence. |
| P2 / MEDIUM / MFA-R12 | `tests/mfa-crypto.test.ts:62–66` catches import errors; `tests/isolated_regression.py:26–29,47–58,69–74` copies sensitive data. | Make guard test assert successful import and exact rejection; synthetic-only harness, packaging and production-mode tests. |
| P2 / MEDIUM / MFA-R13 | `mfa-crypto.ts:53–54,63–70`; fixture `:24–27`: length inconsistency and JS plaintext lifetime. | Enforce GCM lengths, minimize plaintext and best-effort wiping; adversarial provider and leak/dump tests without zeroization guarantees. |
| P2 / MEDIUM / MFA-R14 | `key-provider.ts:5–9`; `mfa-crypto.ts:40–42,56,71`: no deadlines or bounded retries. | Approved timeouts, cancellation, concurrency and sanitized telemetry; tests for outage, hung calls and error leakage. |
| P3 / OPERATIONAL / GAP-05 | Two governing documents missing; formal owners, release exceptions and RPO/RTO unverified. | Obtain exact documents, reconcile requirements; signed decisions and independent release evidence; measured synthetic restore before setting objectives. |

## Dependency-driven remediation order (only after separate approval)

1. Recover governing requirements, assign owners, resolve D-01–18 details, approve threat model and synthetic implementation scope. Keep release block.
2. Resolve provider/custody, algorithm, AAD, nonce accounting, protected audit and restore/backup security as a coherent architecture; approve costs separately.
3. Design additive credentials, replay CAS, sessions/epochs and startup boundary, then implement and test using synthetic material in an isolated environment only.
4. Design and verify recovery codes, two-person admin recovery, one-time bootstrap and independent audit acknowledgement; coordinate encrypted enrollment and session invalidation.
5. Rehearse synthetic migration, failure/resume, WAL handling, backup restore, anti-rollback and measurable RPO/RTO; resolve all abort conditions.
6. Independently review code, provider and operational evidence. Separate approval for exact production runbook and production changes; release only under documented gates.

The admin must remain suspended; a previously compromised factor must never be reused. No production key, account, session, live database, backup or service is changed by this document.
