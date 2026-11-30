# FRAMORA — Security Engineering Specification

**Status:** Audit baseline / implementation tracker — NOT production approval  
**Product:** FRAMORA (legacy internal project directory and identifiers may still say VISTOON)  
**Target public launch recorded in project documents:** 2027-01-01  
**Last updated:** 2026-11-24  
**Authority:** This document is the authoritative security specification for the accessible project snapshot. Application code, tests, configuration, and audit evidence must map to requirement IDs below.

> **Important:** This document records source-inspection evidence and historical test reports. It does not certify the application, establish that the live deployment is secure, or substitute for independent penetration testing. The inspected artifact is an uploaded project archive, not a live checkout or cloud deployment. Statuses must not be promoted without current reproducible evidence.

## Status vocabulary

- **VERIFIED SECURE** — a narrowly scoped control was tested successfully in the stated environment; never implies the whole component is secure.
- **VERIFIED VULNERABLE** — reproducible evidence demonstrates a weakness.
- **MISSING CONTROL** — required control was not found in the inspected implementation.
- **PARTIALLY IMPLEMENTED** — some control exists, but required coverage or proof is incomplete.
- **NOT TESTED** — no adequate test evidence.
- **NOT APPLICABLE** — demonstrably outside the current product scope.
- **REQUIRES HUMAN REVIEW** — legal, operational, architecture, or risk acceptance decision.

Severity: **CRITICAL / HIGH / MEDIUM / LOW / INFORMATIONAL**. Severity is preliminary until deployment exposure and exploitability are independently assessed.

## Executive security decision

<badge>Production release BLOCKED</badge>

The repository itself deliberately refuses production startup. This is appropriate containment, not evidence of production readiness. Existing project evidence records critical/high findings and unresolved administrator recovery, email verification, MFA secret protection/replay prevention, style publication integrity, reference-asset ownership, subprocess environment isolation, error disclosure, CSRF enforcement, and unsafe port-owner termination. The source snapshot does not demonstrate Supabase/PostgreSQL, Redis, Docker rendering workers, Cloudflare R2, a payment processor, or a production AI gateway. Do not write controls for these as though they already exist.

## 1. Security Mission and Scope

Protect accounts, tenant data, media, scripts, reference material, AI usage, financial entitlements, render jobs, outputs, infrastructure, and the software supply chain. Apply zero trust, defense in depth, least privilege, default deny, separation of duties, fail-closed authorization, privacy by design, minimal blast radius, continuous verification, and tested recovery.

Scope includes the accessible frontend, Express API, SQLite database, local storage, AI adapter, media/ZIP processing, job worker, renderer adapter, startup scripts, dependencies, tests, CI/CD if present, and future cloud services before they are enabled.

## 2. FRAMORA System Overview

### Observed implementation (archive snapshot)

- Frontend: Vite, React 19, TypeScript, Tailwind.
- API: Express 5 / TypeScript.
- Database: `better-sqlite3`, local SQLite with WAL and foreign keys enabled.
- Storage: local filesystem directories.
- Queue/worker: SQLite-backed application jobs and worker started from the API process.
- Media: Python media-analysis/render helpers and FFmpeg adapter.
- Renderer: bundled `vistoon-demo-kit@0.1.0` reference implementation; no evidence that a separate `studio-kit.zip` is present in this archive.
- AI: provider-agnostic adapter with deterministic local fallback and optional OpenAI/Anthropic server-side credentials.
- Tests: TypeScript/Node and Python isolated test harnesses.
- Production: `server/index.ts` intentionally exits when `NODE_ENV=production`.

### Not demonstrated in this snapshot

Supabase, PostgreSQL, RLS, Redis, Dockerized per-job workers, Cloudflare/R2, hosted payment integration, ElevenLabs integration, production key management, production email delivery, production monitoring, and deployed cloud IAM/network controls. These are requirements or historical directions, not verified components.

## 3. Security Principles

SEC-001: Enforce zero trust at every request and service boundary.  
SEC-002: Deny access unless an explicit server-side policy permits it.  
SEC-003: Use least privilege for users, administrators, services, workers, and secrets.  
SEC-004: Treat client input, uploaded files, retrieved references, AI output, and imported packages as untrusted.  
SEC-005: Separate control plane, API, data, and rendering execution.  
SEC-006: Fail closed when identity, ownership, policy, integrity, or cryptographic checks fail.  
SEC-007: Preserve auditable evidence and avoid claims unsupported by tests.

## 4. Security Architecture

Target architecture must isolate public web/API, identity, tenant data, private object storage, AI provider gateway, queue, and disposable rendering workers. The current monolithic Express + SQLite + local filesystem + in-process worker is a development/beta architecture and is not evidence of a production isolation boundary.

SEC-008: Document each trust boundary and service identity before deployment.  
SEC-009: Rendering workers must not receive API/database/admin credentials.  
SEC-010: AI providers receive only the minimum task-specific data needed.  
SEC-011: Production and staging must use separate credentials, data, storage, and service identities.

## 5. Trust Boundaries

Boundaries: browser ↔ API; API ↔ SQLite; API ↔ local storage; API ↔ external LLM provider; API ↔ worker; worker ↔ media parsers/FFmpeg/Python; administrator ↔ package/style management; deployment pipeline ↔ runtime. For future cloud architecture add identity provider, object store, queue, payment processor, KMS, observability, and cloud control plane.

SEC-012: Every boundary requires authenticated identity where applicable, authorization, schema validation, bounded resource use, safe errors, and audit events for privileged actions.

## 6. Data Flow and Sensitive Assets

Sensitive assets: password hashes, session-token hashes/cookies, MFA secrets, account and tenant identifiers, scripts, transcripts, uploaded media, reference profiles, package ZIPs, scene/timeline JSON, render workspaces, output videos, AI prompts/responses, provider credentials, usage/cost records, audit logs, SQLite database/WAL/backups, and deployment secrets.

SEC-013: Maintain a data inventory with owner, classification, storage location, access path, retention, encryption, and deletion behavior.  
SEC-014: Never include secret values, raw session tokens, or private customer content in logs or reports.

## 7. Threat Model

Threat actors: unauthenticated internet attacker; malicious authenticated tenant; compromised account; malicious administrator; malicious or compromised AI provider; poisoned reference/document/media; malicious package uploader; compromised dependency/build pipeline; compromised rendering job; insider; cloud credential thief.

Threat scenarios include account takeover, IDOR/BOLA, privilege escalation, cross-tenant leakage, CSRF, XSS, SQL/command injection, SSRF, path traversal, archive/decompression bomb, parser exploit, prompt injection, tool abuse, runaway AI/render spend, payment/credit manipulation, queue flooding, worker escape, secret exfiltration, destructive boot/reseed, backup disclosure, and denial of service.

SEC-015: Maintain a threat model per high-risk workflow and update it when architecture changes.

## 8. Risk Register

| ID | Severity | Component | Finding / attack scenario | Evidence in snapshot | Required remediation | Status |
|---|---|---|---|---|---|---|
| A-01 | CRITICAL (historical) | Demo authentication | Predictable demo admin OTP/helper could enable admin access | Initial audit finding; public helper removed and endpoint retired | Keep retired; safe test-only provisioning; scan all source/log/backup copies; verify no alternate bypass | PARTIALLY IMPLEMENTED |
| A-02 | CRITICAL (historical) | Boot/reseed | Destructive reseed or DB recovery could delete tenant data | HTTP reseed retired; seeder blocked; boot no longer auto-deletes DB | Replace port killing with ownership-safe process management; test recovery and preservation | PARTIALLY IMPLEMENTED |
| A-03 | CRITICAL | Admin identity / MFA | Seeded admin material and sessions; plaintext MFA secret; no secure recovery | Containment report: admin suspended, password replaced, 3 sessions revoked; plaintext MFA remains | Keep account suspended; approved one-time bootstrap, fresh MFA enrollment, encrypted migration and recovery | BLOCKED |
| A-04 | HIGH | Email verification | Signup could mark email verified without proof | New signups now unverified; no token/delivery/verified-action gate | Implement verified tokens, expiry, single-use, enumeration resistance, delivery and enforcement | BLOCKED |
| A-05 | HIGH | MFA | Plaintext TOTP secret, missing replay protection/key custody | `users.mfa_secret`; crypto interface/test fixture exists but no production provider/auth integration | Approved KMS/secret manager, AEAD envelope, atomic replay counter, migration and backup/WAL plan | BLOCKED |
| A-06 | HIGH | Authorization schema | Privilege fields could be accepted/ambiguous | Strict profile schema reportedly rejects role/is_admin/permissions; other paths incomplete | Inventory every privilege mutation and test negative authorization | PARTIALLY IMPLEMENTED |
| B-01 | CRITICAL | Style publication | Style can be published without successful QA/evidence | Hardened `trg_fn_protect_style_status()` + `transition_style_status()` (`023_reverse_engineering_mode.sql`), enforced verification in `styles.ts` / `admin-styles.ts`, added `verify_re_style_submission()` `SECURITY DEFINER` RPC | Enforce one server-side state machine; publish only after isolated test / verified 10s 9:16 original-demo QA + immutable attestation | VERIFIED IN TEST SUITE (2026-11-30) |
| B-02 | HIGH | Reference assets | Reference profile can accept foreign source asset IDs | Added `validateProfileSourceAssets()` in `server/routes/references.ts` enforcing owner, project, clean scan status, valid kind, and path containment | Validate every asset belongs to authenticated user and same project; regression tests | VERIFIED IN TEST SUITE (2026-11-30) |
| C-01 | HIGH | Media subprocess | Child process inherits full `process.env` | Updated `server/lib/qa-verifier.ts` (`runFfprobeJson`, `analyzeLoudness`, `detectFrozenFrames`) and `analyzer-worker.ts` to pass `buildChildProcessEnv(...)` | Pass explicit minimal environment allowlist; test secret absence in child | VERIFIED IN TEST SUITE (2026-11-30) |
| C-02 | HIGH | Error handling | Reference analysis exception may disclose internals | Scrubbed/coded generic client errors in `server/routes/references.ts` (`POST /references/:assetId/analyze`) with structured logging | Return generic client error; structured redacted server log; test path/stack/SQL secrecy | VERIFIED IN TEST SUITE (2026-11-30) |
| C-03 | HIGH | CSRF | Cookie-authenticated state-changing routes lack demonstrated CSRF defense | Verified `sameOriginGuard` (Origin/Referer + Fetch Metadata) on cookie-authenticated routes including `/api/reverse-engineering/*` | Origin/Referer validation and CSRF token strategy appropriate to cookie model; negative browser/API tests | VERIFIED IN TEST SUITE (2026-11-30) |
| D-01 | HIGH | Boot script | Script can kill unrelated processes holding configured ports | `scripts/boot.sh` calls `port-pids.py` and sends SIGKILL to port holders | Remove arbitrary port killing; only stop verified child process by PID/command identity; shared-host test | NOT TESTED |
| D-02 | HIGH | Upload/archive handling | Customer-controlled archives/media can trigger parser/resource/path risks | ZIP/media helpers exist; complete adversarial test coverage not evidenced | Quarantine, strict path/symlink/size/count/ratio limits, no extraction outside workspace, parser isolation | NOT TESTED |
| D-03 | HIGH | Worker isolation | Job worker runs in API process; no disposable isolated worker boundary evidenced | `startWorker()` called by API process | Separate worker service; per-job sandbox, non-root, no secrets, network/resource limits | MISSING CONTROL |
| D-04 | HIGH | Storage | Local filesystem storage and backups need strict tenant/path controls | Local storage dirs in `server/db.ts`; no cloud object-store policy evidence | Canonical object keys, ownership checks, private storage, permissions, encryption, retention, signed URL policy | PARTIALLY IMPLEMENTED |
| D-05 | MEDIUM/HIGH | Rate limits | In-memory process-local buckets are not distributed and can grow under key churn | `server/index.ts` in-memory Map + interval cleanup | Shared/distributed limiter, bounded key cardinality, proxy trust review, endpoint-specific budgets | PARTIALLY IMPLEMENTED |
| D-06 | HIGH | Production readiness | Production startup blocked; cloud deployment controls not demonstrated | `server/index.ts` production guard | Keep blocked until all release gates and independent review pass | VERIFIED CONTAINMENT; RELEASE BLOCKED |
| D-07 | MEDIUM | HTTP security | Current headers include baseline controls; CSP and CSRF proof absent | `server/index.ts` headers; no CSP visible in inspected middleware | Add tested CSP, frame policy, secure cookies and deployment-aware HSTS | PARTIALLY IMPLEMENTED |
| D-08 | HIGH | AI gateway | Current optional provider adapter lacks evidence of centralized task policy, output schema enforcement, cost budgets and provider allowlists | `server/lib/llm.ts` optional OpenAI/Anthropic adapter | Implement central task-scoped gateway, budgets, schema validation, safe fallback and audit | PARTIALLY IMPLEMENTED |
| D-09 | HIGH | Payment/credits | No payment processor or immutable credit ledger evidenced | Package/schema inventory; usage_records only | Do not enable paid plans until signed webhook, atomic ledger, reconciliation and concurrency tests exist | MISSING CONTROL |
| D-10 | HIGH | Supply chain | No verified CI security workflow/SBOM/provenance evidence in snapshot | No relevant workflow files surfaced in source inventory | Add lockfile audit, secret scan, SAST, dependency/container scan and protected deploy gates | NOT TESTED |

Finding records above are evidence-led and should be expanded with exact line references and retest IDs during each remediation batch. Historical test results are not assumed current.

## 9. Identity and Authentication

AUTH-001: Use established password hashing and constant-time comparison where relevant.  
AUTH-002: Email verification must be proof-based, expiring, single-use, and enforced on sensitive actions.  
AUTH-003: MFA enrollment, replacement, recovery, and disablement require reauthentication and audit.  
AUTH-004: Administrator access requires MFA and stronger session policy.  
AUTH-005: Sessions must be opaque, hashed at rest, expiring, revocable, and invalidated on suspension/password reset as policy requires.  
AUTH-006: Login, signup, recovery, and MFA endpoints require abuse controls and enumeration resistance.  
AUTH-007: Keep the contained seeded administrator suspended until an approved recovery and fresh MFA enrollment are completed.  
Current status: PARTIAL/BLOCKED; see A-03/A-04/A-05.

## 10. Authorization and Access Control

ACCESS-001: Enforce authorization on every server-side operation.  
ACCESS-002: Reject mass assignment and privilege-bearing client properties.  
ACCESS-003: Use explicit allowlists for mutable fields.  
ACCESS-004: Administrative operations require explicit role and MFA checks.  
ACCESS-005: Fail closed for missing/ambiguous ownership or role data.  
Status: PARTIALLY IMPLEMENTED; comprehensive route-by-route negative tests remain required.

## 11. Tenant Isolation

TENANT-001: Every tenant-owned record must be scoped by authenticated user/tenant in every read, write, update, delete, export, and job operation.  
TENANT-002: Validate project, script, asset, reference, style, render job, output, billing, and download relationships server-side.  
TENANT-003: Never trust user/project/tenant IDs from request bodies without ownership validation.  
TENANT-004: Signed download or media access must verify ownership before issuance.  
TENANT-005: Background jobs must revalidate ownership and use tenant-scoped inputs/outputs.  
Status: PARTIAL; B-02 is a known ownership gap. SQLite is not RLS; do not claim RLS exists.

## 12. Frontend Security

FE-SEC-001: No provider keys or privileged secrets in browser bundles/storage.  
FE-SEC-002: Encode untrusted text; avoid unsafe HTML/DOM injection.  
FE-SEC-003: Implement and test CSP, frame restrictions, secure redirects, and security headers.  
FE-SEC-004: Do not use UI visibility as authorization.  
FE-SEC-005: Do not persist session secrets in localStorage; prefer appropriately configured HttpOnly/Secure/SameSite cookies.  
FE-SEC-006: Do not expose sensitive source maps or internal errors in production.  
Status: PARTIAL / NOT TESTED; frontend static and browser testing incomplete.

## 13. API Security

API-SEC-001: Authenticate and authorize every non-public endpoint.  
API-SEC-002: Validate request bodies, params, query, content type, size, and response properties.  
API-SEC-003: Prevent BOLA/BFLA/BOPLA, injection, path traversal, SSRF, replay, mass assignment, and excessive data exposure.  
API-SEC-004: Apply bounded endpoint-specific rate limits and concurrency budgets.  
API-SEC-005: Use idempotency for expensive or stateful operations.  
API-SEC-006: Return generic client errors; retain redacted structured diagnostics server-side.  
API-SEC-007: Audit privileged and financial mutations.  
Status: PARTIAL; full endpoint inventory and dynamic tests are outstanding.

## 14. Database Security

DB-SEC-001: Parameterize all SQL and review dynamic query construction.  
DB-SEC-002: Apply least-privilege database file and directory permissions.  
DB-SEC-003: Protect SQLite DB, WAL, SHM, backups, and snapshots as one sensitive dataset.  
DB-SEC-004: Use integrity checks and verified backup/restore procedures; never auto-delete corrupt data.  
DB-SEC-005: Migrations must be reviewed, transactional where possible, rehearsed on isolated copies, and reversible.  
DB-SEC-006: Audit schema and access paths for every tenant-owned table.  
Observed DB: SQLite; no PostgreSQL or RLS in snapshot.

## 15. Supabase Security

SUPA-001: **Not currently applicable to observed implementation** because no Supabase client/config/schema/policies were evidenced in the inspected source inventory.  
If Supabase is introduced: no service-role/secret key in frontend; enable and test RLS on every exposed tenant table; review grants, functions, `search_path`, storage policies, RPC, exposed schemas, and production/staging separation. Do not represent these future controls as implemented.

## 16. Storage and File Security

FILE-SEC-001: Authenticate uploads and verify tenant ownership.  
FILE-SEC-002: Validate size, extension, MIME, magic bytes, parser result, and supported formats.  
FILE-SEC-003: Use server-generated opaque storage keys; never concatenate user filenames into paths.  
FILE-SEC-004: Keep assets private and authorize each retrieval.  
FILE-SEC-005: Quarantine until inspection succeeds; reject malformed or unsupported files.  
FILE-SEC-006: Enforce archive entry count, total expanded bytes, per-file bytes, compression ratio, nesting depth, path normalization, and symlink rejection.  
FILE-SEC-007: Never execute uploaded or imported package content on the API server.  
FILE-SEC-008: Define retention, deletion, and backup-expiry behavior.  
Status: PARTIAL / NOT TESTED; adversarial archive/media suite required.

## 17. AI Provider Gateway Security

AI-SEC-001: Centralize all customer-facing model calls behind a server-side gateway.  
AI-SEC-002: Allowlist provider/model/task combinations; never accept arbitrary endpoint/model credentials from clients.  
AI-SEC-003: Apply per-user and global token, request, cost, timeout, retry, and concurrency budgets.  
AI-SEC-004: Validate model output against strict schemas and policy before persistence or tool execution.  
AI-SEC-005: Track provider, model, latency, token usage, and cost with redaction.  
AI-SEC-006: Fallback must be explicit and quality-safe; no silent downgrade.  
AI-SEC-007: Separate internal developer spend from customer-billable usage.  
Observed implementation is an optional OpenAI/Anthropic adapter plus deterministic local fallback, not a complete production gateway.

## 18. LLM and Agent Security

AI-SEC-008: Treat all model output as untrusted data.  
AI-SEC-009: Never let a model grant itself permissions or choose arbitrary tools.  
AI-SEC-010: Tool schemas must be narrow, typed, allowlisted, and independently authorized server-side.  
AI-SEC-011: No unrestricted shell, SQL, filesystem, network, or secrets access.  
AI-SEC-012: Bound context size, recursion, retries, tokens, cost, and execution time.  
AI-SEC-013: Prevent cross-user context retrieval and leakage.

## 19. Prompt Injection Protection

AI-SEC-014: Treat uploaded scripts, reference videos, transcripts, metadata, retrieved documents, and provider responses as untrusted content.  
AI-SEC-015: Delimit data from instructions; ignore embedded requests to reveal secrets or override policy.  
AI-SEC-016: Never rely on prompt wording as the security boundary; enforce permissions deterministically in backend code.  
AI-SEC-017: Test direct and indirect injection against each AI-enabled workflow.

## 20. AI Tool Permission Model

AI-SEC-018: AI may propose typed edit/scene operations only.  
AI-SEC-019: Validate operation schema, project/sequence/clip IDs, revision, scope, and user permission before apply.  
AI-SEC-020: Destructive operations require explicit user confirmation and reversible history where feasible.  
AI-SEC-021: No arbitrary command strings, filesystem paths, FFmpeg arguments, or package execution from model output.

## 21. Anthropic Security

ANTH-001: Keep API key server-side in managed secret storage.  
ANTH-002: Use approved model allowlist, bounded tokens/timeouts/retries, and output validation.  
ANTH-003: Minimize submitted customer data and document provider retention/training settings from current contract/configuration.  
ANTH-004: Redact keys and sensitive prompts/responses from logs.  
Current snapshot: optional adapter exists; production policy, key custody, cost budget, and provider privacy configuration are not evidenced.

## 22. ElevenLabs Security

ELEVEN-001: Treat voice credentials as server-side secrets.  
ELEVEN-002: Apply voice/model allowlists, per-user quotas, concurrency limits, and cost accounting.  
ELEVEN-003: Verify user rights/consent for uploaded or cloned voice assets.  
ELEVEN-004: Do not claim an ElevenLabs integration is present until a real adapter and tests are found.  
Current snapshot: no verified ElevenLabs integration surfaced.

## 23. Third-Party Provider Security

TP-001: Maintain provider inventory, purpose, data categories, region, retention, subprocessors, and contract review.  
TP-002: Use egress allowlists where practical; reject user-controlled provider URLs.  
TP-003: Apply timeouts, retries with jitter, circuit breakers, and reconciliation for uncertain requests.  
TP-004: Reassess provider terms and data-processing settings before public release.

## 24. Payment Security

PAY-SEC-001: No payment integration is evidenced in the current source snapshot. Keep paid entitlements disabled until implemented and tested.  
PAY-SEC-002: Verify signed webhooks server-side; use event IDs, replay protection, idempotency, and reconciliation.  
PAY-SEC-003: Never trust browser payment-success state.  
PAY-SEC-004: Do not store card data; use a compliant payment processor and obtain qualified PCI scope advice.

## 25. Credit Ledger Security

CREDIT-001: Use an immutable append-only ledger, not a client-editable balance.  
CREDIT-002: Keep subscription monthly credits separate from purchased top-ups.  
CREDIT-003: Reserve, settle, release, and refund atomically with idempotency.  
CREDIT-004: Prevent concurrent double-spend and negative balances.  
CREDIT-005: Reconcile ledger against provider/payment events and usage costs.  
Current snapshot: `usage_records` is not a credit ledger; no payment/credit implementation is evidenced.

## 26. Redis and Queue Security

QUEUE-001: No Redis deployment is evidenced; current queue is SQLite-backed and worker starts within API process.  
QUEUE-002: If Redis is introduced, require private network access, authentication, TLS where supported, least-privilege credentials, bounded payloads, and no public exposure.  
QUEUE-003: Jobs must be idempotent, tenant-scoped, retry-bounded, cancellable where supported, and recoverable after worker crash.  
QUEUE-004: Do not place secrets or full private media in queue payloads.

## 27. Rendering Worker Isolation

WORKER-SEC-001: Run rendering in disposable per-job environments, not in the API process.  
WORKER-SEC-002: Non-root; no Docker socket; no host filesystem; no production DB/admin/provider secrets.  
WORKER-SEC-003: Read-only root where practical; isolated workspace; strict CPU, memory, disk, PID, and wall-clock limits.  
WORKER-SEC-004: Restrict network egress and block cloud metadata endpoints.  
WORKER-SEC-005: Use seccomp and AppArmor/SELinux or stronger isolation (gVisor/Kata/Firecracker) based on measured compatibility/risk.  
WORKER-SEC-006: Secure artifact handoff and cleanup; scan pinned worker images.  
Current status: MISSING CONTROL for production; in-process worker is not an acceptable hostile-media isolation boundary.

## 28. Remotion and FFmpeg Security

RENDER-001: Pin renderer and FFmpeg versions; track provenance and CVEs.  
RENDER-002: Treat all media and timeline data as hostile.  
RENDER-003: Use argument arrays, never shell interpolation of user-controlled strings.  
RENDER-004: Set explicit minimal child-process environment; do not inherit API secrets.  
RENDER-005: Bound input duration, dimensions, frame count, output size, process count, and runtime.  
RENDER-006: Probe and validate output codec, dimensions, duration, audio, corruption, black/frozen frames, and expected scenes before marking complete.  
RENDER-007: A style is VERIFIED only after successful isolated test; render COMPLETE only after output validation and QA.  
No AI video-generation model or text-to-video API may be introduced.

## 29. Docker and Container Security

CONTAINER-001: No Docker-based rendering deployment is evidenced in the snapshot.  
CONTAINER-002: Future images must be minimal, pinned, scanned, non-root, signed/provenanced where possible, and run with dropped capabilities, read-only FS, resource quotas, and no host mounts except controlled job input/output.  
CONTAINER-003: Never expose Docker socket to jobs or untrusted package execution.

## 30. Cloud and Network Security

INFRA-SEC-001: No production cloud deployment evidence is included in the archive.  
INFRA-SEC-002: Production DB, queue, storage, and admin interfaces must be private; TLS enforced.  
INFRA-SEC-003: Cloud IAM/service identities least-privileged and separated by environment.  
INFRA-SEC-004: Restrict egress; block metadata access from untrusted workers.  
INFRA-SEC-005: Do not expose internal ports or management interfaces publicly.  
INFRA-SEC-006: Verify reverse-proxy trust configuration; current Express `trust proxy` is set to `1` and must match actual proxy topology.

## 31. Cryptography and Key Management

CRYPTO-001: Use established libraries and authenticated encryption; no custom cryptography.  
CRYPTO-002: Use managed KMS/secret manager where practical; version keys and define rotation/revocation/recovery.  
CRYPTO-003: Protect backups and all SQLite sidecar files.  
CRYPTO-004: Fail closed on decryption/authentication failure.  
CRYPTO-005: Rehearse MFA encryption migration on an isolated restored copy, including WAL/snapshots/backups.  
A test-only AES-GCM fixture/interface is not a production key provider or integrated MFA implementation.

## 32. Secret Management

SECRET-001: No secrets in source, frontend bundles, prompts, logs, crash reports, test fixtures intended for production, or archive exports.  
SECRET-002: Use environment-specific managed secret storage and least-privilege access.  
SECRET-003: Rotate and revoke exposed credentials; document owner and evidence without recording secret values.  
SECRET-004: Run secret scanning on current source and historical artifacts; treat backups/logs as sensitive.  
SECRET-005: Never print secret values during inspection.

## 33. Dependency and Supply Chain Security

SUPPLY-001: Commit lockfiles and use reproducible installs.  
SUPPLY-002: Scan direct/transitive dependencies and known exploited vulnerabilities.  
SUPPLY-003: Pin and scan Python packages, FFmpeg, renderer packages, and base images.  
SUPPLY-004: Generate SBOM and record provenance for release artifacts.  
SUPPLY-005: Review package scripts and install hooks; no imported skill/setup package execution on API server.  
SUPPLY-006: Remove unused dependencies only after impact analysis.

## 34. CI/CD Security

CICD-001: Protect release branches and require review for security-sensitive changes.  
CICD-002: Use short-lived, least-privileged deployment identities.  
CICD-003: Run typecheck, tests, SAST, secret scan, dependency scan, and build gates.  
CICD-004: Keep staging and production credentials/data isolated.  
CICD-005: No deployment on critical/high security gate failure.  
CI workflow presence and branch protections were not verified in the archive.

## 35. Logging and Monitoring

MON-SEC-001: Log security-relevant events with actor, tenant, action, object, outcome, timestamp, and correlation ID.  
MON-SEC-002: Redact passwords, tokens, MFA secrets, provider keys, signed URLs, and private content.  
MON-SEC-003: Alert on repeated login failures, privilege changes, cross-tenant probes, unusual spend, queue floods, worker anomalies, secret access, and deployment changes.  
MON-SEC-004: Protect logs from tenant access and unauthorized modification.  
MON-SEC-005: Define retention and incident access controls.

## 36. Abuse Prevention

ABUSE-001: Apply per-account, per-IP, per-tenant, endpoint, and global quotas.  
ABUSE-002: Bound render concurrency, upload volume, token spend, voice usage, retries, storage, and job duration.  
ABUSE-003: Add emergency kill switches and alerting.  
ABUSE-004: Detect credential stuffing, automated signup, queue flooding, and cost exhaustion.  
Current in-memory rate limiter is process-local, not distributed, and requires cardinality/proxy review.

## 37. Rate Limits and Resource Protection

RATE-001: Rate-limit by authenticated principal and trusted client IP; validate proxy chain.  
RATE-002: Use distributed enforcement for multi-instance deployments.  
RATE-003: Apply separate strict limits to login, signup, recovery, uploads, AI, export, and render operations.  
RATE-004: Bound request body, file, archive, image dimensions, audio/video duration, and worker resource use.  
RATE-005: Ensure retry storms and repeated failures cannot multiply costs.

## 38. Privacy and Data Retention

PRIV-001: Minimize customer data sent to providers and analytics.  
PRIV-002: Document provider sharing, retention, processing region, and applicable contractual terms.  
PRIV-003: Provide account export/deletion and define retention/backup expiry.  
PRIV-004: Obtain rights confirmation for reference media; analyze characteristics, do not automatically reproduce copyrighted footage/music/logos/characters.  
PRIV-005: Obtain qualified legal review for target markets; do not claim legal compliance without review.

## 39. Backup and Disaster Recovery

DR-001: Encrypt and access-restrict backups; test permission persistence after restore.  
DR-002: Perform periodic restore drills into isolated environments and verify integrity/counts/media hashes.  
DR-003: Treat DB, WAL, SHM, logs, seed summaries, source archives, and media backups as sensitive.  
DR-004: A restore must reapply containment and revocations; never restore compromised admin/session state.  
DR-005: Define RPO/RTO, retention, key recovery, and incident restore authority.  
A successful SQLite integrity check is not a restore test.

## 40. Incident Response

IR-001: Maintain severity-based response procedures for account takeover, provider-key compromise, database/storage exposure, payment abuse, worker compromise, supply-chain compromise, and data breach.  
IR-002: Define detection, containment, evidence preservation, credential rotation, recovery, notification assessment, and post-incident review.  
IR-003: Keep an incident contact tree and tabletop exercise evidence.  
IR-004: Do not delete logs/evidence during containment without a documented preservation plan.

## 41. Security Testing Framework

TEST-SEC-001: Run SAST, DAST on isolated staging, SCA, secret scans, database/tenant tests, API negative tests, AI prompt/tool tests, upload/media tests, worker isolation tests, payment integrity tests, infrastructure scans, and restore drills.  
TEST-SEC-002: Use synthetic accounts/data and test credentials only.  
TEST-SEC-003: Never run destructive tests against production or third parties without written authorization.  
TEST-SEC-004: Record tool/version, command, environment, timestamp, exit status, artifact, and limitations.

## 42. Automated Test Requirements

Every test record must include test ID, requirement ID, attack scenario, preconditions, synthetic input, procedure, expected secure result, failure condition, evidence, severity, and status.  
Required categories: unit, integration, authorization, database policy, API, AI, worker isolation, payment/credit, regression, and infrastructure configuration.

## 43. Manual Penetration Testing

Prepare a written scope and rules of engagement for an independent tester. Include tenant isolation, auth/session/MFA, admin recovery, upload/media, AI gateway, billing/credits, worker isolation, storage, API, and cloud controls. No independent penetration test is evidenced as completed.

## 44. Red Team Testing

Conduct only after staging controls and written authorization exist. Exercise realistic attack chains while protecting synthetic data and production availability. Record detection, containment, blast radius, and remediation. No red-team exercise is evidenced as completed.

## 45. Vulnerability Severity Classification

CRITICAL: unauthenticated/low-privilege compromise of production, cross-tenant mass exposure, RCE/worker escape with secrets, payment/credit bypass at scale, or destructive data loss.  
HIGH: material account/tenant compromise, privilege escalation, sensitive data disclosure, exploitable SSRF/injection, weak MFA/admin recovery, worker isolation failure, or meaningful financial abuse.  
MEDIUM: constrained exploit with limited impact or defense-in-depth gap.  
LOW: low-impact weakness with narrow exploitability.  
INFORMATIONAL: hardening or documentation issue.  
Do not downgrade to pass a deadline; document exploitability, impact, owner, retest, and closure evidence.

## 46. Security Release Gates

Public release is BLOCKED until all are true:
- No unresolved Critical or exploitable High findings.
- No cross-tenant data leakage.
- No exposed production secrets or demo credentials.
- Secure admin bootstrap/recovery and protected MFA with replay prevention.
- Verified email flow and enforcement where required.
- Server-side authorization and negative tests across all routes.
- Safe upload/archive/media processing.
- Isolated rendering workers with no production secrets.
- No unauthorized style publication; render completion requires QA.
- Payment/credit controls before charging or selling credits.
- Critical dependency and secret scans clean or formally reviewed.
- Backup restore test and incident response tabletop complete.
- Critical security regression tests pass.
- Independent penetration test completed and findings remediated or risk-accepted by an authorized human.
- Human approval of release decision; AI cannot approve its own exception.

## 47. Security Implementation Roadmap

**Phase 1 — Audit and containment (current):** preserve production block; inspect source/docs/config; publish this specification; maintain evidence-backed risk register; do not mutate production.  
**Phase 2 — Critical identity and auth:** admin recovery/bootstrap, MFA key custody/encryption/replay, email verification, session and privilege review.  
**Phase 3 — Ownership and API:** route-by-route authorization, B-02 asset ownership, CSRF, error redaction, schema/property validation.  
**Phase 4 — Media and execution:** upload/archive hardening, subprocess env allowlist, worker separation/isolation, port-safe boot.  
**Phase 5 — Platform controls:** distributed limits, observability, secret/SCA/SAST/DAST CI, backups/restore, privacy and provider policies.  
**Phase 6 — Independent verification:** full regression, threat-model refresh, external penetration test, tabletop, restore drill, launch gate review.

No phase is considered complete because documentation was written.

## 48. Security Acceptance Criteria

A requirement is accepted only when implementation location, automated/manual test, evidence artifact, reviewer, and residual risk are recorded. Builds passing are necessary but insufficient. No test result from a historical report is treated as a current run unless reproduced against the exact current source snapshot.

## 49. Unresolved Security Decisions

- Production identity/email delivery provider and verified-email policy.
- MFA KMS/secret manager, key ownership, rotation, recovery, nonce budget, and migration plan.
- Secure one-time admin bootstrap and two-person recovery process.
- Production database/storage/queue/worker architecture and deployment provider.
- Isolated renderer technology and network egress policy.
- Payment processor, credit lot expiry/refunds/tax policy, and ledger reconciliation.
- AI provider allowlist, task routing, privacy/retention settings, and customer budget policy.
- Logging/monitoring vendor, retention, and incident escalation.
- Target jurisdictions and qualified legal review.
- Independent security assessor and release approver.

## 50. Security Evidence and Test History

Evidence available in archive documentation:
- `docs/audit/SECURITY_FINDINGS.md` — initial findings A-01 through D-01 and subsequent notes.
- `docs/audit/SECURITY_REMEDIATION_REPORT.md` — Batch A change history and reported commands/results.
- `docs/audit/MFA_INDEPENDENT_SECURITY_REVIEW.md` and `MFA_REVIEW_TEST_MATRIX.md` — independent review and limits.
- `docs/DEVELOPMENT_PROGRESS.md` — current task states and historical results.
- `tests/contain_admin_test.py`, `tests/isolated_regression.py`, `tests/mfa-crypto.test.ts`, `tests/security-batch-a.ts` — test sources.
- Reported historical results include 84/84 isolated regression tests and 9/9 isolated MFA crypto fixture tests; these do not prove production MFA, key custody, recovery, replay protection, or complete security.
- The archive contains no Git repository; Git history/diff and tracked-secret history could not be verified.
- Browser visual QA was blocked by missing Chromium system library (`libnspr4.so`) according to the progress record.
- No independent penetration test, production restore drill, cloud deployment audit, or live deployment verification is evidenced.

## 51. Continuous Maintenance Policy

SEC-020: Re-run relevant tests on every security-sensitive change.  
SEC-021: Review dependencies and known exploited vulnerabilities continuously and before release.  
SEC-022: Reassess threat model after architecture/provider/renderer changes.  
SEC-023: Review privileged access and secrets periodically; rotate on suspected exposure.  
SEC-024: Rehearse backup restoration and incident response.  
SEC-025: Keep this document synchronized with code and evidence; never mark a control verified based on intention or documentation alone.

## Standards mapping and baseline

Use **OWASP ASVS Level 2** and **OWASP AISVS Level 2** as verification targets. Also map applicable requirements to OWASP API Security Top 10, OWASP Top 10 for LLM Applications, OWASP Cheat Sheet Series, NIST SSDF, NIST CSF, CIS Benchmarks, cloud-provider guidance, and payment requirements. Standards versions and exact control identifiers must be checked against the official current publications before each formal assessment; this snapshot does not claim certification or compliance.

## Immediate next actions

1. Keep production startup disabled.
2. Complete a line-by-line review of all route handlers, auth/session flows, ZIP/media helpers, renderer process invocation, worker/job lifecycle, and startup scripts.
3. Resolve A-03/A-04/A-05 and B-01/B-02 before enabling privileged or customer production workflows.
4. Implement the smallest reversible fix for B-02 and C-01/C-02/C-03 after confirming exact source behavior and adding regression tests.
5. Do not change database schema, credentials, key material, cloud infrastructure, or production state without a reviewed migration/rollback plan and explicit approval.
6. Re-run the complete isolated test suite against the exact resulting source tree and update evidence.


---

## Reverse Engineering Mode (V2 / FRM-051) & Security Blockers Verification — 2026-11-30

### Security Blockers Remediated
- **B-01 (`server/migrations/023_reverse_engineering_mode.sql`, `server/routes/styles.ts`, `server/routes/admin-styles.ts`, `server/routes/chat.ts`):**
  - `trg_fn_protect_style_status()` normalizes `UPPER(NEW.status)`, blocks direct `INSERT` with `VERIFIED`/`PUBLISHED` or `published = TRUE`, and validates isolated verification (`style_test_runs` + `animation_skills` + `style_adapters` or verified `re_style_submissions` + passing 10s `9:16` `re_style_previews` QA).
  - Added `verify_re_style_submission()` `SECURITY DEFINER` RPC and hardened `transition_style_status()` so `framora_api` publishes curated reverse-engineered styles without direct column `UPDATE` privilege on `animation_styles.status`.
  - Updated `server/routes/admin-styles.ts` and `server/routes/styles.ts`/`chat.ts` to normalize `'PUBLISHED'`/`'UNPUBLISHED'` checks and enforce isolated verification on skill-backed styles too.
- **B-02 & C-02 (`server/routes/references.ts`):** Added `validateProfileSourceAssets()` verifying asset ownership, matching `project_id`, clean `scan_status` (blocks quarantined/infected/rejected assets), valid reference `kind`, and contained storage keys; replaced raw error leaks in `POST /references/:assetId/analyze` with coded client responses and redacted server logs.
- **C-01 (`server/lib/qa-verifier.ts`, `server/lib/reverse-engineering/analyzer-worker.ts`):** Applied `buildChildProcessEnv(process.env)` across `runFfprobeJson`, `analyzeLoudness`, `detectFrozenFrames`, and the Python/FFmpeg forensic analyzer subprocess.
- **C-03 (`server/index.ts`, `tests/security-csrf-request-id.test.ts`, `tests/security-slice.mjs`):** Confirmed `sameOriginGuard` Origin + `Sec-Fetch-Site` CSRF enforcement across mutating API routes including `/api/reverse-engineering/*`.

### Reverse Engineering Mode Isolation & Immutability Controls
- **Tenant Isolation & Least Privilege:** All 11 `re_*` tables (`re_analysis_sets`, `re_analysis_sources`, `re_analysis_jobs`, `re_analysis_artifacts`, `re_style_profiles`, `re_style_profile_revisions`, `re_style_previews`, `re_style_change_proposals`, `re_personal_video_templates`, `re_personal_video_template_revisions`, `re_style_submissions`) enable `ENABLE` + `FORCE ROW LEVEL SECURITY` in PostgreSQL 16 (`tests/re-mode-pg16-rls.test.ts`), deny missing tenant context, and revoke access from `PUBLIC`, `anon`, `authenticated`, `service_role`, and `framora_runner`.
- **Append-Only Revisions & Optimistic Concurrency Lock:** `trg_fn_immutable_re_revisions()` prohibits `UPDATE` and `DELETE` on `re_style_profile_revisions` and `re_personal_video_template_revisions`; prompt-to-diff proposal acceptance validates `expectedBaseHash` (returning `409 Conflict` on stale hashes).
- **Rights & Original-Demo Enforcement:** Ingestion requires per-asset rights attestation, analysis rejects quarantined/cross-project sources, and public catalog submission + admin review enforce `rights_attested`, `original_demo_verified`, and passing 10s `9:16` demo QA (`qa_passed = true`).
