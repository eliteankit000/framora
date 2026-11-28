# MFA requirements traceability matrix

**Date:** 2026-11-13. **Scope:** read-only inspection; no implementation or live operational change authorized. This matrix covers 18 decision-level requirements; statuses do not claim completeness of unavailable requirements.

## Official FRAMORA specification update — 2026-11-13

The updated authoritative 30-day source is now present at `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`, copied byte-for-byte from the user attachment. The second required source, `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt`, is **missing**. Earlier VISTOON-path checks below are preserved as historical observations, not current filenames. The 18-decision matrix has not yet been reconciled against the new 30-day plan; source comparison remains incomplete and cross-plan reconciliation remains BLOCKED. Do not infer, verify or alter any decision status from this naming update. See `docs/BRAND_NAMING_DECISION.md`.

## Reconciliation checkpoint — 2026-11-13

**BLOCKED: both authoritative plans are absent at the exact requested paths.** `docs/reference/` itself is absent. A filename-pattern search under `/home/user` also found no matching plan. Neither document was read, and source wording, section references, conflicts, omissions and release-policy requirements cannot be reconciled. This does not establish whether the documents exist elsewhere. For **each D-01–D-18**, the governing-plan comparison remains **NOT INSPECTED / BLOCKED**; the implementation assessments below remain historical and are not fresh tests or updated implementation verification. Once both plans are supplied, transcribe their exact wording and sections, map each decision, identify conflicts and obtain owner resolution before changing status. The 18 implementation-assessment counts remain 0 VERIFIED, 12 PARTIAL, 3 MISSING, 3 BLOCKED, 0 NOT INSPECTED; those counts do not represent completion of the blocked source comparisons.

No tests, application/database changes or secrets access occurred in this checkpoint. The `stat` observation found backup directory/database modes 0755/0644 with parent `/home/user` 0700; ACLs and effective access elsewhere remain unverified. No permissions were changed.

## Source availability and evidence rules

- **30-day plan:** `VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` — **MISSING**: not found by filename search under `/home/user`, including project and uploads. Its exact requirements and section numbers are unavailable; cannot infer them from the draft.
- **Production Readiness Master Plan:** `VISTOON-—-PRODUCTION-READINESS-MASTER-PLAN.txt` — **MISSING**: not found by filename-pattern search under `/home/user`, including project and uploads. Exact requirements and section numbers unavailable. Neither absence proves it cannot exist elsewhere.
- **MFA design:** `/home/user/uploads/VISTOON_MFA_PRODUCTION_SECURITY_DESIGN_AND_APPROVAL.md` — present, fully read, 577 lines. The `(1)` attachment has the same SHA-256. This is a draft, not an authoritative substitute for missing plans. References to `design §` below refer to that file, whose §14 lists decisions and §15 gates A–E.
- **Independent review:** `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md`, fully read, with MFA-R01–R14 and follow-up synthetic fixture test.
- **Test matrix:** `docs/audit/MFA_REVIEW_TEST_MATRIX.md`, fully read. Progress ledger and security design, findings and remediation were inspected. No app source or database was changed.

**Status definitions:** VERIFIED = end-to-end requirement independently demonstrated in appropriate scope; PARTIAL = code or evidence exists but requirement is incomplete or not proven; MISSING = core feature absent in inspected relevant code; BLOCKED = necessary provider/authority or rehearsal unavailable; NOT INSPECTED = no evidence examined. These categories are a single predominant assessment per decision; PARTIAL is not a security pass. Source inspection does not prove runtime behavior. Counts: VERIFIED 0; PARTIAL 12; MISSING 3; BLOCKED 3; NOT INSPECTED 0. The unavailable source-plan requirements are separately **NOT INSPECTED** for all 18 decisions, not counted as an additional 36 decision statuses.

**Approval and evidence:** all 18 user responses approved direction/candidate or evaluation only; D-03 provider selection and all detailed decisions remain pending. This is not formal organizational owner approval, synthetic implementation permission, or production-change authorization. Tests below are required future tests, not tests run now. OWASP ASVS Level 2 is the stated baseline; no control-by-control assessment or compliance claim has been made. Existing 9/9 crypto fixture evidence is historical isolated evidence only; the test-provider guard test can false-positive and is not a valid production-guard pass.

| Decision | 30-day plan exact requirement | Master plan exact requirement | MFA draft section | Implementation evidence and predominant status |
|---|---|---|---|---|
| D-01 Administrator authentication policy | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §3, §4.1–4.3, §11.4 | PARTIAL: server/routes/auth.ts:44–66,105–124; server/lib/auth.ts:93–97; tests/run.ts:177–190 |
| D-02 Ordinary-user MFA policy | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §4.1–4.3 | PARTIAL: server/routes/auth.ts:51–66,105–108; server/db.ts:19–30 |
| D-03 Production encryption provider | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.1–5.2 | BLOCKED: server/lib/security/key-provider.ts:1–9; server/lib/security/mfa-crypto.ts:37–42; tests/fixtures/mfa-test-provider.ts:5–27 |
| D-04 Key custody and administration | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.2, §5.5 | BLOCKED: server/lib/security/key-provider.ts:1–9; tests/fixtures/mfa-test-provider.ts:5–16; docs/security/MFA_ENCRYPTION_ARCHITECTURE.md:25–27 |
| D-05 Encryption algorithm and envelope | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.1, §5.3, §11.1 | PARTIAL: server/lib/security/mfa-crypto.ts:5–12,20–35,44–71; tests/fixtures/mfa-test-provider.ts:10,15–27 |
| D-06 Additional authenticated data (AAD) | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.3 | PARTIAL: server/lib/security/mfa-crypto.ts:23–25,50,64; tests/mfa-crypto.test.ts:24–29 |
| D-07 Nonce generation and accounting | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.4, §11.2 | PARTIAL: server/lib/security/mfa-crypto.ts:51–53; tests/mfa-crypto.test.ts:19–23 |
| D-08 TOTP parameters | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §4.2–4.4, §11.3 | PARTIAL: server/lib/auth.ts:159–175; server/routes/auth.ts:109–124 |
| D-09 Atomic replay prevention | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §4.3–4.4, §11.3 | PARTIAL: server/lib/auth.ts:170–175; server/routes/auth.ts:58–66; server/db.ts:19–46 |
| D-10 Recovery codes | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §6.1, §11.4 | MISSING: server/db.ts:19–59; server/routes/auth.ts:1–147; docs/security/ADMIN_RECOVERY_PROCEDURE.md:15 |
| D-11 Administrator recovery | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §6.2, §11.4 | MISSING: docs/security/ADMIN_RECOVERY_PROCEDURE.md:7–15,21–23; server/db.ts:19–59 |
| D-12 Secure administrator bootstrap | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §6.3, §11.4 | MISSING: docs/security/ADMIN_RECOVERY_PROCEDURE.md:17–23; server/db.ts:19–59 |
| D-13 Protected audit logging | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §8.1–8.3, §11.5 | PARTIAL: server/db.ts:49–58,317–321; server/routes/auth.ts:58–66,124–125 |
| D-14 Session revocation and security epochs | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §7, §11.5 | PARTIAL: server/lib/auth.ts:53–80,83–104; server/routes/auth.ts:84–101,138–145; server/db.ts:35–46 |
| D-15 Legacy MFA migration | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §9.1–9.4, §11.6 | PARTIAL: docs/security/MFA_MIGRATION_PLAN.md:3–20; server/db.ts:19–30,308; server/index.ts:16–17 |
| D-16 Backup access permissions | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §9.5, §11.6 | PARTIAL: docs/operations/WORKSPACE_STORAGE_AUDIT.md: security and permissions; docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md: finding MFA-R08; filesystem stat 2026-11-13 |
| D-17 Disaster recovery and RPO/RTO | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §5.5, §9.2–9.5, §11.6 | BLOCKED: docs/security/MFA_MIGRATION_PLAN.md:9–20; docs/audit/MFA_REVIEW_TEST_MATRIX.md:29–30 |
| D-18 Independent security review and release evidence | UNAVAILABLE — source missing | UNAVAILABLE — source missing | §11–§15, §17 | PARTIAL: docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md:5–10,32–51; docs/audit/MFA_REVIEW_TEST_MATRIX.md:34–36; docs/DEVELOPMENT_PROGRESS.md:48–56 |

## Detailed decision traceability

### D-01 — Administrator authentication policy [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §3, §4.1–4.3, §11.4; `server/routes/auth.ts:44–66,105–124; server/lib/auth.ts:93–97; tests/run.ts:177–190`. Design is proposed, not implementation proof.
- **Security gap:** Admin TOTP exists but plaintext/replayable; WebAuthn absent; suspended admin cannot securely reenroll.
- **Required implementation / decision tasks:** Build approved user-verified passkey and encrypted TOTP enrollment/verification; maintain privileged gate.
- **Required tests:** Unit: method/state validation; integration: admin gate and suspended account; security: origin/phishing, no bypass, factor replacement.
- **Formal owner:** Product + Security. **Dependencies / release gates:** D-03–09, D-11–14; Gates A–E.

### D-02 — Ordinary-user MFA policy [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §4.1–4.3; `server/routes/auth.ts:51–66,105–108; server/db.ts:19–30`. Design is proposed, not implementation proof.
- **Security gap:** Sign-in enforces TOTP only for admin and enrollment is admin-only; optional user MFA is absent.
- **Required implementation / decision tasks:** Define high-risk cases; build opt-in enrollment and enforce factor on enrolled user sign-in.
- **Required tests:** Unit: enrollment policy; integration: enrolled/unenrolled login; security: bypass and recovery tests.
- **Formal owner:** Product + Security. **Dependencies / release gates:** D-01, D-08–10, D-13–14; Gate A and synthetic verification.

### D-03 — Production encryption provider [BLOCKED]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.1–5.2; `server/lib/security/key-provider.ts:1–9; server/lib/security/mfa-crypto.ts:37–42; tests/fixtures/mfa-test-provider.ts:5–27`. Design is proposed, not implementation proof.
- **Security gap:** No approved production provider, key or conformance evidence; direct KMS interface compatibility unknown.
- **Required implementation / decision tasks:** Evaluate managed direct authenticated encryption versus separately reviewed DEK/KEK envelope; select after owner and cost approval.
- **Required tests:** Unit: contract failures; integration: synthetic provider vectors and versioning; security: IAM denial, outage, no fallback, non-exportability.
- **Formal owner:** Security + Infrastructure. **Dependencies / release gates:** D-04–07, D-13, D-16–17; Gate A; production configuration Gate C.

### D-04 — Key custody and administration [BLOCKED]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.2, §5.5; `server/lib/security/key-provider.ts:1–9; tests/fixtures/mfa-test-provider.ts:5–16; docs/security/MFA_ENCRYPTION_ARCHITECTURE.md:25–27`. Design is proposed, not implementation proof.
- **Security gap:** No production runtime/human roles, break-glass, historical key retention or independent recovery process.
- **Required implementation / decision tasks:** Specify owners, least-privilege roles, separation, audited emergency access, rotation, revocation, retained-key and disaster-recovery runbooks.
- **Required tests:** Unit: policy validation; integration: disposable role operations/rotation; security: denied export/admin and audited break-glass, restore old key.
- **Formal owner:** Security + Infrastructure. **Dependencies / release gates:** D-03, D-13, D-16–17; Gates A,C.

### D-05 — Encryption algorithm and envelope [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.1, §5.3, §11.1; `server/lib/security/mfa-crypto.ts:5–12,20–35,44–71; tests/fixtures/mfa-test-provider.ts:10,15–27`. Design is proposed, not implementation proof.
- **Security gap:** Fixture AES-256-GCM and strict v1 parsing only; no provider strength proof, contract assurance or ciphertext-length equality enforcement.
- **Required implementation / decision tasks:** Approve AEAD and format; review provider semantics, strict lengths, timeouts and no partial plaintext.
- **Required tests:** Unit: vectors, malformed fields, tags, canonical base64url; integration: actual provider with synthetic keys; security: downgrade and tampering.
- **Formal owner:** Security. **Dependencies / release gates:** D-03, D-06–07; Gates A–C.

### D-06 — Additional authenticated data (AAD) [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.3; `server/lib/security/mfa-crypto.ts:23–25,50,64; tests/mfa-crypto.test.ts:24–29`. Design is proposed, not implementation proof.
- **Security gap:** v1 binds fixed purpose/version/user but not credential, environment or stable tenant/deployment namespace.
- **Required implementation / decision tasks:** Define server-derived stable context and canonical versioned AAD; plan explicit format transition.
- **Required tests:** Unit: deterministic encoding; integration: format migration; security: cross-user, credential, purpose and environment substitution.
- **Formal owner:** Security + Architecture. **Dependencies / release gates:** D-03, D-05, D-15; Gate A.

### D-07 — Nonce generation and accounting [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.4, §11.2; `server/lib/security/mfa-crypto.ts:51–53; tests/mfa-crypto.test.ts:19–23`. Design is proposed, not implementation proof.
- **Security gap:** Random 96-bit nonces exist, but no durable cross-instance per-key accounting or hard stop; sampling is not uniqueness proof.
- **Required implementation / decision tasks:** Select allocation scheme, provider-validated limits, monitoring and non-rollbackable reservations; define emergency rotation.
- **Required tests:** Unit: boundaries; integration: distributed allocation and restore; security: retry/crash/exhaustion and fail-closed encryption.
- **Formal owner:** Security/Cryptography. **Dependencies / release gates:** D-03–05, D-13, D-17; Gates A–C.

### D-08 — TOTP parameters [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §4.2–4.4, §11.3; `server/lib/auth.ts:159–175; server/routes/auth.ts:109–124`. Design is proposed, not implementation proof.
- **Security gap:** Existing 6-digit, 30-second HMAC-SHA-1 and ±1 drift; no pending expiry and final policy unapproved.
- **Required implementation / decision tasks:** Finalize compatibility, drift, pending expiry and shared rate limits.
- **Required tests:** Unit: RFC vectors and fixed clock; integration: authenticator compatibility; security: drift boundaries, brute force, expiry and rollback.
- **Formal owner:** Security + Product. **Dependencies / release gates:** D-01–02, D-09; Gate A.

### D-09 — Atomic replay prevention [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §4.3–4.4, §11.3; `server/lib/auth.ts:170–175; server/routes/auth.ts:58–66; server/db.ts:19–46`. Design is proposed, not implementation proof.
- **Security gap:** TOTP validation and sessions exist, but no persistent last accepted step or atomic session transaction.
- **Required implementation / decision tasks:** Design credential-bound monotonic compare-and-set, state recheck, commit then cookie; explicit ambiguous match/commit handling.
- **Required tests:** Unit: matching-step rules; integration: transaction rollback and restart; security: multi-process concurrent replay at most one success.
- **Formal owner:** Architecture + Database owner. **Dependencies / release gates:** D-08, D-13–15; Gates A,B,E.

### D-10 — Recovery codes [MISSING]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §6.1, §11.4; `server/db.ts:19–59; server/routes/auth.ts:1–147; docs/security/ADMIN_RECOVERY_PROCEDURE.md:15`. Design is proposed, not implementation proof.
- **Security gap:** No recovery-code table, issuance, verifier or consumption flow found in inspected auth/schema.
- **Required implementation / decision tasks:** Approve count/entropy/hash/expiry; design scoped issuance, atomic use, regeneration, audit and notification.
- **Required tests:** Unit: verifier and expiry; integration: enrollment/regeneration; security: concurrent reuse, guessing, leakage and admin-approval bypass.
- **Formal owner:** Security + Product. **Dependencies / release gates:** D-04, D-11, D-13–14; verified notification channel; Gate A.

### D-11 — Administrator recovery [MISSING]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §6.2, §11.4; `docs/security/ADMIN_RECOVERY_PROCEDURE.md:7–15,21–23; server/db.ts:19–59`. Design is proposed, not implementation proof.
- **Security gap:** States and approvals are conceptual; no capability, independent identity proof or protected audit acknowledgement.
- **Required implementation / decision tasks:** Specify independent approvers and proofing; implement bounded, single-use recovery and fresh factor enrollment only after approval.
- **Required tests:** Unit: state transitions; integration: audit and approval failure; security: self-approval, reuse, expiry, compromised secret and stale session denial.
- **Formal owner:** Security + Operations. **Dependencies / release gates:** D-03–04, D-09–10, D-13–14; Gates A,B,E.

### D-12 — Secure administrator bootstrap [MISSING]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §6.3, §11.4; `docs/security/ADMIN_RECOVERY_PROCEDURE.md:17–23; server/db.ts:19–59`. Design is proposed, not implementation proof.
- **Security gap:** No approved one-time bootstrap marker or controlled workflow; existing suspended admin is not a fresh-install candidate.
- **Required implementation / decision tasks:** Design offline authorized singleton with anti-rollback, MFA before privilege and protected audit.
- **Required tests:** Unit: marker/state; integration: restored installation; security: concurrent one-winner, repeat, unauthorized and suspended-admin bypass.
- **Formal owner:** Security + Operations. **Dependencies / release gates:** D-01, D-11, D-13–14, D-17; Gates A,B,E.

### D-13 — Protected audit logging [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §8.1–8.3, §11.5; `server/db.ts:49–58,317–321; server/routes/auth.ts:58–66,124–125`. Design is proposed, not implementation proof.
- **Security gap:** SQLite logs exist but not independently immutable or protected; recovery/bootstrap acknowledgement absent.
- **Required implementation / decision tasks:** Define protected backend/roles/retention; design transactional outbox and acknowledgement for activation.
- **Required tests:** Unit: event redaction; integration: outbox retry/ack failure; security: unauthorized deletion, tampering and secret leakage.
- **Formal owner:** Security + Operations. **Dependencies / release gates:** D-03–04, D-09, D-11–12; Gate A and audit evidence Gate C.

### D-14 — Session revocation and security epochs [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §7, §11.5; `server/lib/auth.ts:53–80,83–104; server/routes/auth.ts:84–101,138–145; server/db.ts:35–46`. Design is proposed, not implementation proof.
- **Security gap:** Has hashed sessions, revocation, expiry and suspension checks; no security epoch or restore-safe anti-rollback.
- **Required implementation / decision tasks:** Approve event-by-event rotation and revocation, server-side epoch and independent restore boundary.
- **Required tests:** Unit: state/epoch rules; integration: per-event rotation; security: stale cookie, suspended user and restored snapshot denial.
- **Formal owner:** Architecture + Auth owner. **Dependencies / release gates:** D-09, D-11–13, D-15, D-17; Gates A,B,E.

### D-15 — Legacy MFA migration [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §9.1–9.4, §11.6; `docs/security/MFA_MIGRATION_PLAN.md:3–20; server/db.ts:19–30,308; server/index.ts:16–17`. Design is proposed, not implementation proof.
- **Security gap:** Migration is a proposal only; schema initialization/ad hoc ALTER exists but no reviewed MFA migration or restore rehearsal.
- **Required implementation / decision tasks:** Approve additive schema, classifications and constraints; synthetic rehearsal, reconcile, cutover and anti-resurrection rollback; compromised factor reenroll.
- **Required tests:** Unit: classification and idempotency; integration: interruptions, WAL/restore and counts; security: no fallback, suspension/session anti-rollback.
- **Formal owner:** Database + Security. **Dependencies / release gates:** D-03–09, D-11, D-13–14, D-16–17; Gates A–D.

### D-16 — Backup access permissions [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §9.5, §11.6; `docs/operations/WORKSPACE_STORAGE_AUDIT.md: security and permissions; docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md: finding MFA-R08; filesystem stat 2026-11-13`. Design is proposed, not implementation proof.
- **Security gap:** Backup root 0755, DB 0644 after restore; /home/user 0700; ACLs and deployment restore identity not verified.
- **Required implementation / decision tasks:** Review actual platform and ACLs; seek separate approval for remediation; verify effective least privilege after every copy/restore.
- **Required tests:** Unit: permission-policy validation; integration: synthetic restore as intended identity; security: unauthorized access/ACL and post-restore drift.
- **Formal owner:** Infrastructure + Security. **Dependencies / release gates:** D-04, D-15, D-17; Gates C,D.

### D-17 — Disaster recovery and RPO/RTO [BLOCKED]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §5.5, §9.2–9.5, §11.6; `docs/security/MFA_MIGRATION_PLAN.md:9–20; docs/audit/MFA_REVIEW_TEST_MATRIX.md:29–30`. Design is proposed, not implementation proof.
- **Security gap:** No representative full MFA restore rehearsal or approved RPO/RTO; integrity check is not restore proof.
- **Required implementation / decision tasks:** Design separately authorized isolated synthetic restore; measure timing/loss; approve targets and key/ledger restoration policy.
- **Required tests:** Unit: recovery preflight; integration: measured restore; security: stale admin/session and nonce/audit anti-rollback.
- **Formal owner:** Operations + Product. **Dependencies / release gates:** D-03–04, D-07, D-13–16; Gates A,C,E.

### D-18 — Independent security review and release evidence [PARTIAL]

- **30-day plan exact requirement:** NOT INSPECTED — document missing. **Master plan exact requirement:** NOT INSPECTED — document missing.
- **Design and actual evidence:** §11–§15, §17; `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md:5–10,32–51; docs/audit/MFA_REVIEW_TEST_MATRIX.md:34–36; docs/DEVELOPMENT_PROGRESS.md:48–56`. Design is proposed, not implementation proof.
- **Security gap:** Independent review and prior fixture evidence exist; no production-provider, end-to-end, migration/restore or ASVS control-by-control evidence.
- **Required implementation / decision tasks:** Name independent reviewer; specify evidence, owner sign-offs, exception policy and release gate.
- **Required tests:** Unit: positive guard failure cause; integration: full synthetic suite; security: independent review, guard no-write and release evidence trace.
- **Formal owner:** Security + Release owner. **Dependencies / release gates:** All decisions, missing governing plans and Gates A–E.

