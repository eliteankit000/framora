# FR-INFRA-01 — Supabase environment architecture

**Status:** PROPOSED / NOT IMPLEMENTED. **Date:** 2026-11-13. **Canonical repository:** `/home/user/framora`, explicitly confirmed by the owner. Historical security copies are evidence, not deployment targets. Supabase Auth is the owner-selected target identity provider for this task; this does not approve configuring a provider, implementing MFA, creating projects, or releasing production. Three project names below are intended labels, not evidence that projects exist. FR-SEC-01 and production startup remain blocked.

## 1. Current repository evidence

- `package.json`: Vite/React UI, Express/TypeScript server, `better-sqlite3`; no Supabase SDK or PostgreSQL driver is declared. `server/db.ts` opens `data/vistoon.db`, enables WAL, initializes SQLite tables, and uses local `storage/` directories; `server/index.ts` runs an additional ad hoc ALTER. No versioned PostgreSQL migration files were identified in the inspected tree. This is not PostgreSQL or a Supabase integration.
- `server/lib/auth.ts` and `server/routes/auth.ts` implement local password/session authentication with a legacy `vistoon_session` cookie, SQLite user records and admin TOTP. TOTP secret storage is plaintext and the separate `server/lib/security/mfa-crypto.ts` boundary is not wired to authentication. `requireAuth`, `requireAdmin` and `ownedOr404` exist; their presence is not proof all routes are safe. No JWT/AAL enforcement or Supabase Auth integration was established.
- `server/routes/projects.ts`, `references.ts`, `render.ts`, `styles.ts` and `server/lib/media.ts` use local files; examples include memory uploads, signature checks, checksums and selected ownership guards. No private Supabase buckets, signed-URL policies or complete tenant isolation have been verified. Some project and asset operations delete local files; this design does not execute them.
- Existing runtime configuration is read directly from `process.env`; no central validated server configuration loader was established in the inspected paths. `vite.config.ts`, `scripts/boot.sh` and project metadata were inspected; no Supabase deployment configuration or managed deployment descriptor was identified by the scoped filename scan. The boot script is unsafe on shared hosts. The explicit production guard is after DB import/init, so a refused start may still touch the database.
- `docs/SECURITY.md`, `docs/DEVELOPMENT_PROGRESS.md`, the 30-day plan §§19–20,23 and `docs/security/MFA_*` / `ADMIN_RECOVERY_PROCEDURE.md` retain the security hold. The supplied master production-readiness plan remains missing; reconcile it when supplied. Historical fixture results and containment state are not freshly verified here.

## 2. Environment topology

One organization is the default **only if** actual plan/role capabilities enforce required project-level isolation. Organization owners/admins can have cross-project power. The provider documents project-scoped roles and default no-access as plan-dependent; validate availability and cost before committing. If required separation cannot be enforced within one organization, document the access-control justification, cost and owner approval before considering separate organizations. See [Supabase access control](https://supabase.com/docs/guides/platform/access-control).

| Environment | Intended project label | Data and access | Independent resources |
|---|---|---|---|
| Development | `framora-development` | Synthetic/test data only; engineering identities limited to this project. | Its own project URL, publishable key, server secrets, Auth, database, migration history, private buckets/policies, backup policy and access grants. |
| Staging | `framora-staging` | Synthetic, production-like security tests; controlled QA and release operators. No production credentials or data copies without separate approval. | Separate equivalents, including signing keys, users, database roles, secrets, policies, backups and recovery. |
| Production | `framora-production` | Real users only after all release gates; tightly scoped operations and explicit deployment approval. | Separate equivalents, recovery permissions, key material, monitoring, backup/restore and audit destinations or access boundaries. |

Never place production credentials in development, staging, CI for untrusted code, or browser bundles. A project's URL and publishable key are public configuration, but must still be environment-specific to avoid misrouting. Map each environment to an allowlisted exact project reference and expected issuer; reject mismatched URL, issuer, environment or credential bindings before any connection. A future validated loader must fail closed; it does not exist today. Keep org/project access separately controlled, use operator MFA, and review membership, invitations and deletion privileges. No live project inspection was conducted.

## 3. Responsibilities and data flow

1. Browser signs in through **Supabase Auth** using only the environment's public project URL and publishable key. Browser is untrusted. Preferred future session transport is a reviewed secure, HttpOnly, SameSite cookie/BFF pattern with CSRF/origin protection; do not put session tokens in localStorage. Exact provider flow and token refresh custody require design and verification.
2. Express verifies each JWT and derives a trusted subject; it checks active account, FRAMORA role, tenant/resource membership and action, plus current `aal2` for every administrator endpoint. It authorizes every request independently of frontend controls and RLS.
3. For tenant queries, use either user-scoped Supabase Data API requests with the publishable key and verified user JWT, with RLS, **or** an independently reviewed transaction-local PostgreSQL context through a non-owner runtime role. Choose and test the actual integration before implementation. Neither route makes a client-supplied tenant ID authoritative.
4. Object uploads land only in private quarantine. An isolated worker verifies content and checksum before a trusted service promotes approved data to its correct private destination. Express verifies ownership before granting narrowly scoped upload/download access. Package code is never executed on the API server.
5. Security events flow to an independently protected audit destination; recovery activation awaits the designed protected acknowledgement. Audit destination and provider are not selected or configured.

## 4. Authentication and admin boundary

- Supabase Auth is the selected target; enable and test administrator TOTP enrollment and challenge under an independently approved design. Plan §19.2 prefers phishing-resistant passkeys/WebAuthn when supported; document how the selected deployment will satisfy or resolve that preference. TOTP is not phishing-resistant. Provider factor ownership, TOTP secret custody, replay guarantees and security operational evidence require verification; do not assume the disconnected FRAMORA crypto prototype protects Supabase-managed factors.
- Verify JWT signature using trusted project-specific issuer/JWKS and allowlisted algorithms, plus issuer, audience, expiry, not-before when present, subject and required claim types. Handle key rotation, cache lifetime, unknown keys, network failures and clock skew with bounded fail-closed behavior. Never authorize from decoded-but-unverified tokens or a browser session object. For symmetric signing, use the provider-supported server verification path; do not distribute signing secrets to browsers. See [verified claims](https://supabase.com/docs/reference/javascript/auth-mfa) and [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields).
- For every privileged request require an independently verified FRAMORA admin role, active/non-suspended account, current verified JWT `aal=aal2`, and recent reauthentication where required. `aal2` means a second factor, not necessarily TOTP; if policy requires TOTP specifically, validate trustworthy method/assurance evidence under an approved design. Never treat the Supabase database JWT `role` or user-editable metadata as FRAMORA administrator authority. Store role/membership in protected server-managed records; prevent self-promotion.
- Supabase sign-out revokes refresh capability but already-issued access JWTs may remain valid until expiry. Use short approved JWT lifetimes plus an authoritative server-side session/status or security-epoch check for immediate sensitive-operation denial; specify availability and anti-rollback behavior. Test revoked, suspended, stale, cross-project and previously valid tokens. See [Supabase Auth reference](https://supabase.com/docs/reference/javascript/auth-mfa).
- Recovery codes, enrollment replacement, two independent approvers, out-of-band identity proof, scoped one-time recovery, protected audit, session invalidation and bootstrap remain separate FR-SEC-01 gates. Provider recovery-code features and factor/reset procedures must be independently evaluated against these requirements, not assumed sufficient. Never expose public admin signup, demo bypass, bootstrap shortcut or compromised-factor reuse.

## 5. PostgreSQL security and migration design

- Define versioned, reviewed migrations in source control, in a dedicated future migration directory, with checksums, ownership, dependencies and an environment-local migration ledger. Promote the same reviewed artifact dev → staging → production; do not use schema reset or destructive push. Reconcile schema and policies on every environment independently.
- Map the existing SQLite entities and text IDs to an explicitly reviewed PostgreSQL model; account for Auth UUIDs through a stable user mapping rather than assuming existing IDs match. Preserve ownership, project/media relationships, suspended state and revocations. Define additive schema, validation, dual-read/write or maintenance-window behavior as appropriate, backfill, reconciliation and rollback before any data is moved. Existing DB and media remain intact.
- **Migration identity:** a separate, approval-gated DDL role; schema ownership/privileges narrowly assigned. **Runtime identity:** distinct non-owner, non-superuser, `NOBYPASSRLS` role; no membership that can assume table owner, bypass-RLS, migration or service roles. Explicit least-privilege GRANT/REVOKE and schema restrictions, default privileges and function permissions. Apply RLS to all tenant-owned tables, including child records and relationship joins; use `FORCE ROW LEVEL SECURITY` where appropriate and test actual provider/platform roles. Deny by default, include `USING` and `WITH CHECK` for each operation, immutable ownership and tenant relationships. Review views, security-definer functions, search paths and default EXECUTE privileges. Policies need reviewed migrations, not conceptual claims.
- For user-scoped Data API access, Supabase applies JWT identity and RLS. Supabase secret/service-role credentials bypass RLS; they must not be the normal tenant-query runtime. Exceptional service operations require an isolated privileged identity/process, narrowly scoped operation, explicit server authorization, audit, separate approval and tests; secret keys are not granular database roles. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).
- For direct pooled PostgreSQL, only a trusted backend may set context derived from a verified JWT and membership; a shared runtime credential capable of setting arbitrary claims is **not** safe if exposed to a client or attacker-controlled SQL. Use a transaction pinned to one connection, parameterized `set_config(..., true)`/transaction-local settings, reviewed authenticated role assumptions supported by the actual pooler, and commit/rollback cleanup. Fail closed on absent/malformed context. Prove no cross-request leakage on commit, rollback, errors, cancellation and reused pooled connections; verify grants and role membership prevent privilege escalation. The direct-DB design requires separate security review before implementation. See [Supabase server PostgreSQL middleware](https://supabase.com/docs/reference/server/middleware-postgrespooloptions).
- Test User A versus User B for SELECT/INSERT/UPDATE/DELETE, exports, object IDs, references, jobs and signed URLs; include ownership reassignment, child-parent mismatch, missing context, anon, suspended user, forged claims, privileged API paths and actual runtime-role RLS tests. Negative tests are required; none were run here.

## 6. Private storage design

Each project has independent private buckets, policies, retention, keys and audit. Bucket labels below are proposed; no buckets exist by virtue of this document.

| Bucket | Content | Intended access |
|---|---|---|
| `quarantine` | New user/admin uploads | Submitter can initiate only authorized upload; no general read or promotion. Isolated scanner/processor only. |
| `processing-temp` | Per-job scratch/intermediates | Narrow job/service access, no general browser listing; short retention and cleanup. |
| `approved-packages` | Reviewed, pinned animation packages | Approved privileged pipeline/workers only; unpublished package content remains private. |
| `project-assets` | Approved user project inputs | Owning tenant/project after server authorization and RLS. |
| `rendered-videos` | Validated final output | Owning tenant/project after server authorization and RLS. |

Use opaque server-generated keys, tenant/project/job binding and database metadata with owner, checksum, size, content type, lifecycle state and provenance. Apply storage-object RLS plus server ownership checks; quarantine, inspection, trusted promotion, extension/magic/actual content checks, upload and decompression limits, resource quotas and checksum verification are required. No public read/list. Workers get least-privilege short-lived access only to approved job inputs and outputs, no production master credentials or untrusted execution on API host.

Signed download URLs are bearer capabilities: issue only after authorization, exact-object scope, short approved TTL, no logging, and understand that access may persist until expiry despite later role changes. Supabase documents signed **upload** URLs as valid for two hours; do not claim a shorter native lifetime without verifying a supported mechanism. If that lifetime is unacceptable, use an approved controlled upload proxy or other verified design; never silently weaken the requirement. Verify bucket/global size limits and actual MIME/content server-side. See [private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals) and [signed upload URLs](https://supabase.com/docs/reference/javascript/storage-from-uploadtosignedurl).

Define retention per category, legal holds, deletion authorization, audit, orphan reconciliation, object version/restore strategy, quota and lifecycle. Never delete or overwrite current assets during this design task.

## 7. Environment-variable inventory

`.env.example` is a placeholder-only inventory, not a runnable config or loader. Values are unique per project/environment; nothing is provisioned.

| Variable | Scope | Purpose / rule |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser-visible, proposed | Environment-specific URL and public project identifier; RLS still required. Only use if browser Auth flow is approved. |
| `FRAMORA_ENV` | Server, proposed | Explicit environment label; future loader must validate against project/issuer allowlist. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Server, proposed | Project endpoint and public key for user-scoped requests; match environment. |
| `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE` | Server, proposed | Explicit trusted verification inputs; validated against the expected project and provider. |
| `DATABASE_RUNTIME_URL` | Server-only secret, proposed | Environment-specific connection for non-owner, non-bypass runtime identity. |
| `DATABASE_MIGRATION_URL` | Restricted migration job only, proposed | Separate migration identity; never injected into app runtime or browser. |
| `SUPABASE_SECRET_KEY` | Exceptional server-only secret, proposed | Bypasses RLS; only a separately approved privileged component if necessary, not ordinary tenant queries or browser. |
| `PORT`, `NODE_ENV`, `VISTOON_PYTHON`, `VISTOON_FFMPEG`, `VISTOON_LLM_PROVIDER`, `VISTOON_LLM_MODEL`, provider API key names | Existing | Preserve legacy names for compatibility. Provider API keys are server-only. `VISTOON_DEMO` is retired; it must not re-enable demo endpoints. |

No `VITE_` variable may carry secrets. Supply secrets through the approved environment-specific secret manager; never hardcode, share, print, commit or place in build output. Design fail-closed validation for missing/mixed-project config. Separate credentials and access per environment. Secret values and current deployed configuration were not inspected.

## 8. Access-control matrix (target)

| Principal | Dev | Staging | Production | Data / privileges |
|---|---|---|---|---|
| Browser/user | Own account | Synthetic own account | Own account | Public key + user token, tenant RLS; no secret keys. |
| Express runtime | Dev only | Staging only | Production only | User-scoped requests/non-owner RLS role; server authorization; no migration or org admin rights. |
| Job worker | Dev scoped | Staging scoped | Production scoped | Only task/object-specific credentials, no broad account/database secrets. |
| Migration pipeline | Dev DDL | Staging DDL after review | Production DDL only with separate approval | Separate non-runtime migration role; artifact and change log. |
| QA/developer human | Approved dev access | Project-scoped as needed | No default access | No production credentials or user data by default. |
| Production operator | No implicit grant | As needed | Explicit, least-privilege, time-limited | Changes and recovery auditable; no unilateral security bypass. |
| Security/audit operator | Scoped | Scoped | Independent protected audit access | Separate duties; no unreviewed recovery activation. |
| Organization owner | Only designated custodians | Only designated custodians | High-impact cross-project authority | MFA, minimal count, review and independent approval; platform RBAC limits verified before selection. |

## 9. Backups, migration and recovery

- Database backup, PITR eligibility, retention, encryption, access boundaries, monitoring and billing are per environment and must be selected/verified for the actual plan. Database backup contains Storage **metadata**, not Storage API objects; separately protect and restore objects and test metadata/object consistency. [Supabase database backups](https://supabase.com/docs/guides/platform/backups).
- Set candidate RPO/RTO with Product and Operations, then measure synthetic representative database and object restores before accepting/claiming targets. Protect backup access from runtime roles, preserve security/identity and key history, and test post-restore access, anti-rollback and stale session/factor denial. Do not assume snapshot mode bits persist; verify effective permissions after copy and restore.
- Migration sequence: inventory and classify data/ownership → reviewed schema and RLS design → synthetic-only migration and failed/resumed/rollback rehearsals → independent review and staging tests → separately authorized production preflight with protected verified backups and maintenance/rollback → bounded migration, reconciliation, security validation and explicit release decision. No real-data copy, restore or cutover is authorized by this architecture.
- Prefer additive/forward-compatible migrations and reviewed forward fixes. A destructive restore replaces state and may lose later writes; restore to a separately approved isolated target first where feasible, preserve current state, and obtain explicit restore approval. Account/session revocation and compromised-factor containment must survive rollback. SQLite/WAL and Supabase storage object recovery each need their own runbooks.

## 10. Deployment sequence and gates

1. Obtain missing master plan; reconcile FR-SEC-01, choose regional/privacy requirements, identity custody/recovery model, roles and named approvers. Confirm organization/project RBAC and plan/cost feasibility.
2. Threat-model and independently review exact project topology, tenant isolation, secrets, audit, auth and storage. Explicitly approve deployment cost and separate project creation; this task creates nothing.
3. Only after scoped approval, provision development and test with synthetic data; establish independent migration history, private policies and secret separation. Do not connect production or weaken existing guards.
4. After reviewed artifacts and tests, separately provision staging and exercise the full negative-test, rotation, backup/restore, alerting and incident procedure using synthetic material.
5. Before production: approve precise provisioning, access, backup, migration, recovery and rollback runbooks and maintenance window. Independently validate expected project/issuer, roles, RLS, audit, guard and isolation. Production changes and admin recovery each require separate authorization.
6. Release only after 30-day plan §20.2 gates and FR-SEC-01 gates A–E are satisfied, including independent security review and permitted risk disposition. A client build is not a production deployment or security pass.

## 11. Risks, cost categories and acceptance

Risks: org-wide privilege can span projects; plan-dependent RBAC may not meet separation needs; RLS bypass by service-role keys; spoofed or stale tokens and pool context leaks; ID mapping/ownership drift; unresolved IdP MFA recovery/custody, TOTP phishing and replay assurances; public/mis-scoped objects and long-lived bearer URLs; missed objects in DB backups; restored compromised sessions; missing governing plan; startup side effects; recurring costs and vendor dependence. No paid plan or external service is approved by this design.

Recurring cost categories to estimate from current vendor quotes and workload: three project compute/storage; database capacity, PITR/backup retention and restores; object storage and egress; Auth/MAU and email/SMS delivery; logging/audit retention and alerting; network/WAF/compute; KMS/secrets where chosen; CI/CD and monitoring; security review, operations and DR exercises. No prices or capacity targets are asserted.

**Design acceptance:** three distinct environments and credentials, independent Auth/DB/storage/policies/backups, server authorization plus RLS, private ownership-checked storage, JWT/AAL2 boundary, migration/restore gates and cost categories are documented. **Operational acceptance:** BLOCKED until independently configured, approved and tested. No project, bucket, IAM role, key, migration, integration or production change was made by this task.
