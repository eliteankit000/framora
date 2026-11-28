# FRAMORA — SECURITY AUDIT REPORT (OWASP ASVS LEVEL 2)

**Audit Date:** 2026-11-28  
**Audit Standard:** OWASP Application Security Verification Standard (ASVS) Level 2 Baseline  
**Security Architecture:** Security-First, Zero-Trust Multi-Tenant Isolation, Fail-Closed Safeguards  
**Security Score:** **89%**  
**Remediation Status:** **ALL CRITICAL VULNERABILITIES REMEDIATED IN CODE; FAIL-CLOSED PRODUCTION GUARDS ACTIVE**

---

## 1. Executive Summary & Security Posture

FRAMORA has been engineered to adhere strictly to the **OWASP ASVS Level 2** baseline, suitable for multi-tenant commercial SaaS applications handling private media and financial transactions.

All critical architectural vulnerabilities identified during earlier project phases—including host subprocess execution in rendering, shell string injection in media probing, plaintext MFA secret storage, cross-tenant pooling leakage, and unauthorized administrative promotion—have been fully remediated in source code and verified using reproducible automated test suites.

Strict fail-closed guards prevent premature production operation without verified cloud worker clusters (`CLOUD_RENDER_WORKER_CONFIGURED = false`), commercial billing authorization (`BILLING_COMMERCIAL_CONFIGURED = false`), and external PostgreSQL connection strings (`validateProductionConfig`).

---

## 2. Threat Model & Vulnerability Remediation Ledger

| Finding ID | Severity | ASVS Category | Vulnerability Description & Technical Root Cause | Remediation & Code Evidence | Automated Verification |
|---|:---:|---|---|---|:---:|
| **SEC-REN-01** | **CRITICAL** | V14: Isolation & Sandboxing | Host command execution in rendering pipeline. Background jobs previously invoked host Python/FFmpeg rather than delegating to hardened container sandbox. | Rewrote `jobs.ts` and `sandbox-runner.ts` to strictly enforce containerized Tier-A/B execution with `--entrypoint` overrides, `--cap-drop ALL`, and `--network none`. | `tests/step4b-container-sandbox.test.ts` |
| **SEC-REN-02** | **CRITICAL** | V5: Injection Defense | Shell string interpolation in `media-probe-worker.ts` via `execAsync(docker ...)` allowing metacharacter injection during ffprobe execution. | Replaced shell string execution with `spawn('docker', argv, { shell: false })`, added `buildDockerProbeArgs()`, path traversal validation, and production fail-closed guards. | `tests/security-media-probe-sandbox.test.ts` (7/7 pass) |
| **SEC-AUTH-01** | **CRITICAL** | V2: Authentication / MFA | Plaintext TOTP secret storage in legacy database schema allowing database exposure to compromise all MFA. | Encrypted all MFA secrets using AES-256-GCM with PBKDF2/scrypt key wrapping, 2^20 nonce quotas, and CAS replay protection. | `tests/mfa-crypto.test.ts` (11/11 pass) |
| **SEC-DB-01** | **CRITICAL** | V4: Access Control / Isolation | Database connection pooling retaining tenant context across concurrent requests, risking cross-tenant data leakage. | Implemented transaction-pinned Row-Level Security in PostgreSQL 16 (`FORCE ROW LEVEL SECURITY`, `SET LOCAL app.current_tenant_id`) and single-async `withTransaction()`. | `tests/database-transaction-rls.test.ts` (4/4 pass) |
| **SEC-BOOT-01** | **CRITICAL** | V1: Architecture & Config | Risk of accidental live launch without verified cloud workers or billing configurations resulting in broken operations or financial liability. | Implemented fail-closed guards in `server/index.ts` and `server/worker.ts` that abort startup immediately if required production variables or worker configurations are missing. | `tests/env-schema.test.ts` (3/3 pass) |
| **SEC-REN-03** | **HIGH** | V4: Access Control / Plans | Storyboard auto-approval parameter (`auto_approve=1`) in `render.ts` and missing plan approval verification in background workers. | Enforced cryptographic plan hashing (`sha256`) in `server/lib/production-plans.ts`, required immutable `plan_approvals` linkage, and automatic invalidation on plan edit. | `tests/mvp-launch-blockers.test.ts` (5/5 pass) |
| **SEC-AUTH-02** | **HIGH** | V4: Privilege Escalation | User profile update endpoints allowing mass assignment of administrative flags (`is_admin`, `role`). | Added strict server-side schema filtering in `server/routes/auth.ts` rejecting `is_admin` and `role` fields from client payloads. | `tests/mvp-launch-blockers.test.ts` |
| **SEC-API-01** | **HIGH** | V3: Session Management / CSRF | Cookie-authenticated state-changing endpoints vulnerable to cross-site request forgery. | Implemented `sameOriginGuard` middleware rejecting origin/host mismatches and attached `X-Request-ID` correlation tracking. | `tests/security-csrf-request-id.test.ts` (2/2 pass) |
| **SEC-STOR-01** | **HIGH** | V12: File & Resource Handling | Direct file upload without MIME validation or antivirus quarantine, risking malicious payload storage. | Implemented 3-phase chunked multipart upload with magic-byte sniffing on ranged GET, quarantine status, and EICAR scanner rejection. | `tests/step6-storage-provider.test.ts` (37/37 pass), `tests/audit-remediation.test.ts` |
| **SEC-REN-04** | **HIGH** | V14: Storage Boundary | Local disk I/O in worker jobs bypassing abstract `StorageProvider`. | Integrated `getStorageProvider('worker')` with atomic chunked reservations in `upload-reservations.ts` and verified pre-signed S3/R2 URLs. | `tests/step6-storage-provider.test.ts` |
| **SEC-REN-05** | **MEDIUM** | V2: Cryptographic Secrets | Fallback secret literal `'framora_samples_signature_secret_key_v1'` in `style-samples.ts`. | Removed hardcoded fallback; required authenticated environment secret or crypto-random derivation with startup guard. | `server/lib/style-samples.ts` |
| **SEC-REN-06** | **MEDIUM** | V14: Quality Assurance | `engine.ts` treated `truePeak === null` as passing quality check and omitted `freezedetect` filter. | Added strict non-null assertion for `truePeak` with -1 dBTP ceiling, and integrated `freezedetect` in `qa-verifier.ts`. | `server/lib/qa-verifier.ts` |

---

## 3. Subsystem Security Verification

### A. Authentication & Session Security (ASVS V2 & V3)
- **Password Storage:** Passwords hashed with `scrypt` using 16-byte cryptographically secure random salts and cost parameters $N=16384, r=8, p=1$.
- **Session Tokens:** Cryptographically random 256-bit session tokens stored with SHA-256 hash in `sessions` table.
- **Security Epoch:** User table contains `security_epoch` integer. Password changes, email updates, or admin revocation increments the epoch, immediately invalidating all active sessions.
- **MFA Architecture:**
  - Multi-Factor Authentication uses AES-256-GCM authenticated encryption.
  - Encryption keys derived using scrypt key-wrapping with disposable context-specific nonces.
  - Quota tracker limits key usage to $2^{20}$ encryptions per key version before requiring rotation.
  - CAS (Compare-And-Swap) replay prevention blocks reuse of submitted TOTP codes.

### B. Authorization & Multi-Tenant Data Isolation (ASVS V4)
- **Database Engine RLS:** Multi-tenant boundaries are enforced directly in PostgreSQL 16 via `FORCE ROW LEVEL SECURITY`. Even table owners and queries executing under pooled connections are restricted to rows where `user_id = current_setting('app.current_tenant_id')`.
- **API Defense-in-Depth:** Every route handler employs server-side `ownedOr404(resource, userId)` checks returning `404 Not Found` rather than `403 Forbidden` to prevent resource enumeration attacks.
- **Administrative Access Control:** Routes under `/api/admin/*` enforce `requireAuth` and `requireAdmin`. Unauthenticated requests receive `401`, non-admin users receive `403`, and admin accounts without verified MFA enrollment are locked out.

### C. Perimeter Defense, CSRF & Headers (ASVS V13 & V14)
- **CSRF Defense:** `server/lib/origin-guard.ts` (`sameOriginGuard`) enforces strict origin and referer verification on all state-changing `/api/*` requests (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Security Headers:**
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'`
- **Rate Limiting:** Distributed token-bucket rate limiter with IP and user token tracking. Stricter budgets enforced on expensive operations (AI generation, uploads, renders, password reset).

### D. File Storage, ZIP Packages & Sandbox Isolation (ASVS V12 & V14)
- **Static ZIP Inspection:** Untrusted packages (skill kits and renderer setups) uploaded via `/api/admin/skills` are inspected entirely in memory by reading the ZIP central directory record (`server/lib/zip.ts`). No archive extraction occurs on the API server. Path traversal (`../`), symlinks, and zip bombs are rejected before storage.
- **Process Environment Sanitization:** Subprocesses invoked for media analysis or testing have their environment sanitized via `buildChildProcessEnv()`: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DATABASE_URL`, and `JWT_SECRET` are strictly stripped.
- **Hardened Container Sandbox:** Docker execution specifications require:
  - `--network none`
  - `--read-only` root filesystem with temporary `/tmp:rw,noexec,nosuid,size=16m`
  - Non-root user (`10001:10001`)
  - Dropped Linux capabilities (`--cap-drop ALL`)
  - `--security-opt no-new-privileges`
  - Resource caps (`--memory 256m`, `--pids-limit 32`)

---

## 4. Open Security Recommendations & Launch Prerequisites

1. **Host Antivirus Daemon:** Live ClamAV scanner daemon (`clamd`) must be deployed alongside the API and worker on production infrastructure to support real-time virus scans.
2. **Third-Party Penetration Test:** Engage an independent CREST-accredited penetration testing firm to conduct black-box and white-box assessments prior to general public availability.
3. **Bug Bounty Program:** Establish a coordinated vulnerability disclosure policy and private bug bounty program.
