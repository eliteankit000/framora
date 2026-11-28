# FRAMORA — Privacy and Data Governance

> **Document status: INTERNAL POLICY DESIGN / INCOMPLETE.** This is not a published privacy notice, DPA, legal opinion, or evidence of regulatory compliance. Retention periods, legal bases, subprocessors, residency and customer rights workflows require owner and qualified legal review.

## 1. Document Control

| Field | Value |
|---|---|
| Canonical path | `docs/operations/PRIVACY_AND_DATA_GOVERNANCE.md` |
| Product | FRAMORA — Where Ideas Become Motion |
| Legacy identifiers | VISTOON; retain internal compatibility |
| Prepared | 2026-11-24 |
| Policy owner | Privacy lead / Legal (appointment required) |
| Technical owner | Security / Engineering |
| Classification | Internal — Confidential |
| Status | Draft; not customer-facing |
| Review | Before each new data category/provider/market and at least annually (proposed) |

## 2. Executive Summary

FRAMORA processes account data, project metadata, scripts, uploaded voice/audio, reference images/videos, scene plans, generated outputs, usage events and security/operational records. The inspected application stores data in local SQLite and filesystem directories; no deployed cloud storage, regional data residency, RLS or managed identity service was verified. AI text calls may transmit task input to OpenAI or Anthropic when configured. Voice generation, transcription, image generation, cloud object storage, payment processors and analytics providers were not verified as integrated.

Customer scripts, audio, reference materials, private outputs and credentials are confidential or restricted. Tenant isolation and secure deletion/export must be verified before public launch. This document defines governance requirements and a data inventory based on observed tables/code, with unverified data flows explicitly marked.

## 3. Purpose and Scope

Applies to FRAMORA account, project, script, media, AI, render, billing, telemetry, support and administrative data, including data processed by service providers and workers. Covers collection, access, use, sharing, storage, retention, export, deletion, incidents and privacy review. It is an internal governance baseline, not the published customer privacy policy or legal terms.

## 4. Privacy Principles

1. Purpose limitation: collect/process only for disclosed product, security, support and legal purposes.
2. Data minimization: send only task-required content to each provider.
3. Least privilege: user, admin, worker and provider access limited to necessary scope.
4. Tenant isolation: every project/asset/output query must enforce ownership server-side and at the database/storage boundary where supported.
5. Confidentiality by default: customer media and scripts private unless user explicitly publishes/shares through an approved feature.
6. Retention limitation: keep identifiable data only for approved operational/legal periods.
7. Transparency: explain AI providers, billing, retention and deletion limits before collection/use.
8. Accountability: log access and changes without logging content unnecessarily.
9. Security by design: validate hostile uploads and isolate render execution.
10. No compliance overclaim: legal applicability and compliance require counsel and evidence.

## 5. Data Governance Ownership

| Role | Responsibility | Status |
|---|---|---|
| Product owner | Approves purposes, customer disclosures, retention and feature policy | Assignment required |
| Privacy/legal lead | Legal basis, notices, DSR, DPIA/risk review, breach advice | Assignment required |
| Security lead | Access controls, encryption, incident coordination, audits | Assignment required |
| Data/system owner | Data inventory, schema, lifecycle and deletion execution | Assignment required |
| AI/provider owner | Provider review, minimization, contracts and data transfer | Assignment required |
| Finance/billing owner | Payment/credit records, reconciliation and retention | Assignment required |
| Support | Verified customer requests and escalation | Assignment required |

No individual is designated as a statutory privacy officer/DPO by this document.

## 6. Data Inventory

The following inventory reflects observed application entities and documented planned data. Exact live contents and all processing are not inferred from schema alone.

| Category / observed entity | Data type and purpose | Source/location | Access | Sensitivity | Retention/deletion | Third party |
|---|---|---|---|---|---|---|
| Account (`users`) | ID, email, display name, role, plan/status, auth metadata | User input; SQLite | Account owner; restricted admin | Confidential; auth fields Restricted | Policy OPEN; deletion/cascade behavior needs audit | Email provider not verified |
| Sessions (`sessions`) | Token hash, user-agent, IP, MFA state, expiry/revocation | Auth flow; SQLite | Auth service/admin security | Restricted | Expiry/revocation and log retention to approve | None verified |
| Audit (`audit_logs`) | Actor identifiers, action, entity, details, time | App/admin actions; SQLite | Security/admin least privilege | Confidential; details may be Restricted | Legal/security retention OPEN | None verified |
| Projects (`projects`) | Name, description, format, language, niche, ratio/status | User input; SQLite | Owner and authorized service | Confidential | User deletion; backup limitations | AI only if included in request |
| Assets (`project_assets`) | Filename, MIME, size, checksum, storage key, duration/dimensions, metadata | User upload; local storage + SQLite | Owner, validated worker | Confidential | Retention/cleanup OPEN | Media tooling processes content |
| Scripts (`scripts`) | Script text, language, count, score, versions, DNA reference | User/AI; SQLite | Owner, authorized AI call | Confidential | Deletion/export policy OPEN | OpenAI/Anthropic if hosted call used |
| DNA (`dna_collections`, `dna_transcripts`, `dna_findings`) | Transcripts, analysis, evidence excerpts | User input/analysis; SQLite | Owner | Confidential | Retention OPEN | AI if analysis invokes provider |
| Reference profiles | Profile configuration and source asset IDs | User input; SQLite | Owner; source assets must be reauthorized | Confidential | Delete profile and review referenced assets | AI if external analysis used |
| Packages/styles/tests | Admin-uploaded package metadata, style config, test outcomes, examples | Admin; SQLite/local storage | Admin; published user view limited | Internal/Confidential | Version and retention policy OPEN | Untrusted package must not execute on API |
| Video projects/plans | Scene/production settings, approval fields, revisions | User/AI; SQLite | Owner/authorized worker | Confidential | Retention OPEN | AI provider only for planning input |
| Render jobs/events/outputs | State, progress, errors, worker metadata, output references | App/worker; SQLite/local filesystem | Owner, worker, admin as justified | Confidential; internal errors may be Restricted | Cleanup and audit schedule OPEN | Renderer/hosting once selected |
| Usage records | Kind, quantity, unit, cost estimate, metadata, timestamp | Application; SQLite | User summary/admin finance | Confidential | Financial retention policy OPEN | Provider usage may be reconciled |
| Payment/subscription/credit ledger | Not found as implemented; proposed future category | Future provider + DB | Finance service/customer limited views | Restricted | Legal/accounting schedule required | Payment provider when approved |
| Logs/analytics/support | Basic console/API logs; analytics/support platform not verified | Runtime/support | Least privilege | Internal to Restricted depending contents | Retention OPEN | Logging/support vendors unverified |

Do not treat absent entities as implemented. The `usage_records` table is usage/cost telemetry, not a customer credit wallet or financial ledger.

## 7. Data Classification

| Class | Definition | FRAMORA examples | Handling |
|---|---|---|---|
| Public | Approved for unrestricted publication | Public marketing site, intentionally published style examples | Integrity controls; no private identifiers |
| Internal | Non-public operational information with limited harm if disclosed | Internal runbooks, aggregate non-identifying metrics | Authenticated staff access; avoid external disclosure |
| Confidential | Customer/business information whose disclosure causes harm | Email/profile, project metadata, scripts, transcripts, reference assets, videos, usage history | Tenant-scoped access, encryption in transit/at rest, audited admin access |
| Restricted | Credentials, secrets, authentication tokens, MFA keys, payment-sensitive data, breach evidence | Password hashes, session token hashes, MFA secret/key material, API keys, webhook secrets, security backup | Strict role separation, managed secret/key controls, no ordinary logs/export, audited access |

## 8. Personal Data Categories

Potential personal data includes account email/display name, IP address, user-agent, account/session identifiers, support messages, payment customer references, voice recordings where identifiable, and media/scripts containing personal information. User-generated content may include third-party personal data. FRAMORA must not assume users have rights to upload another person's voice, likeness or copyrighted material. Provide rights/consent disclosures and reporting process after legal review.

## 9. Customer Content and Uploaded Media

All uploaded scripts, audio, video, images, documents, reference files and generated outputs are private customer content by default. The uploader is responsible for lawful rights/permissions, subject to final Terms. Store immutable originals and separate derived artifacts. Record owner, project, content type, detected MIME, size, checksum, storage key and processing status. Reject or quarantine unsupported/malicious files. Do not publish assets merely because they are used as references. No predictable public URLs. Ensure every worker read/write is scoped to a job and project. The current local filesystem is not sufficient evidence of production-grade isolation or backup.

## 10. Data Collection and Processing

| Processing activity | Purpose | Data involved | Current evidence | Governance requirement |
|---|---|---|---|---|
| Signup/login/session | Account security | Email, password hash, session, IP/user-agent | Current auth routes and SQLite | Notice, access restriction, secure session lifecycle |
| Project editing | User workspace | Project metadata, scripts, assets | Current routes/UI | Owner checks on every operation |
| AI script generation | Transform user prompt/script | Submitted task content, provider metadata | Optional OpenAI/Anthropic adapter | Disclose provider; minimize; track usage/cost |
| DNA/reference analysis | Analyze uploaded transcript/media | Source content, derived findings | Current modules; external provider behavior task-specific | Verify data transmitted per task and retention |
| Rendering | Produce video | Plan, media, assets, audio | Local Python/Pillow/FFmpeg worker | Isolated worker and private storage |
| Usage reporting | Show activity/cost estimates | Usage records and render counts | Current telemetry | Do not present estimates as wallet/charge truth |
| Payment | Charge/renew/refund | Not implemented | No gateway/webhooks found | Provider and financial data flow review before launch |

## 11. Data Storage and Residency

Current application data is stored in a local SQLite file (`data/vistoon.db`) and local filesystem paths under `storage/`. No production hosting region, cloud database, object store, CDN, backup region or cross-border transfer route is established. Target region/residency policy is OPEN. Before launch, map each service's processing/storage region, subprocessors, backup region, support access and transfer mechanism. Do not advertise data residency or regional deletion guarantees until verified contractually and technically.

## 12. Authentication and Identity Data

Passwords are scrypt-hashed in source. Sessions use cookie tokens with token hashes persisted in SQLite; admin sessions require MFA state. MFA key protection, recovery/bootstrap, replay protection and secure production key provider remain blockers per audit documents. Do not log passwords, cookies, tokens, MFA seeds or recovery secrets. Apply session revocation on password/security changes and suspension. Do not claim password reset/email verification flows are fully implemented without end-to-end verification. Access logs should capture admin actions without secrets.

## 13. AI Provider Data Sharing

Current source can call OpenAI or Anthropic text endpoints when configured. The actual provider, model, account terms, retention setting and training/data-use terms depend on the configured account and current contract; they were not inspected. No claim is made that content is never retained or used for training. Voice generation (ElevenLabs), transcription/alignment, image generation and embeddings are not verified integrations.

Before enabling a provider:

1. Record provider legal entity, service, data region, subprocessor list, DPA, security certifications and contractual retention/training terms.
2. Identify exact fields sent for each task and exclude unrelated account/profile/project data.
3. Redact identifiers where possible; use pseudonymous IDs for request correlation.
4. Disclose provider and purpose in product privacy notice/consent where required.
5. Set retention/deletion controls and review provider logs/abuse monitoring behavior.
6. Test failure behavior and ensure prompts/content are not copied into application logs.
7. Reassess when model, endpoint, region, contract or provider changes.

Provider failure must not cause hidden transfer to an unapproved provider. Fallbacks require approved provider list, capability floor, user notice when materially different, and cost attribution.

## 14. Voice and Audio Data

Voice recordings may identify a person and may be sensitive depending on use/context. Current repository supports voiceover assets; ElevenLabs voice generation is only an intended candidate, not verified integration. Require rights/consent for uploaded or cloned voices; prohibit impersonation/unauthorized cloning in product policy subject to legal review. Define purpose, provider, retention, deletion, access and user notice before voice features launch. Audio alignment/transcription must use approved providers only and minimize data. Avoid retaining temporary waveforms/transcripts beyond documented need.

## 15. Video and Image Data

Reference and generated videos/images may include faces, locations, documents, screens or third parties. Treat as Confidential. Restrict access to owner and necessary worker. Strip unnecessary metadata where appropriate and approved; preserve evidence needed for project editing. Do not use customer media for marketing, training or public examples without explicit documented permission and rights review. Admin example uploads must be separate from private customer assets and publication must require approval.

## 16. Billing and Payment Data

No payment processor, subscription lifecycle, webhook integration, credit wallet, payment table or immutable customer credit ledger was found. Current `usage_records` includes usage/cost telemetry only. When billing is implemented, prefer provider-hosted checkout/tokenization; do not store card PAN/CVV. Store only provider customer/payment/subscription references, amount/currency/status, invoice references, verified webhook IDs, tax data required by law and credit ledger references. Restrict financial records to customer self-service and finance roles. Use `BILLING_AND_COMMERCIAL_POLICY.md` and `BILLING_AND_CREDITS_SPEC.md` as linked authorities.

## 17. Analytics and Telemetry

Current evidence includes basic API console error logging, health endpoint and usage records; no dedicated analytics platform was verified. Prefer aggregate, pseudonymous event metrics. Avoid collecting full scripts, prompt content, audio/video, raw IP or unnecessary user identifiers in analytics. Define event schema, retention, access and opt-out/consent where applicable before adding analytics. Operational logs and security audit records have different purposes and retention; do not merge them into unrestricted analytics datasets.

## 18. Cookies and Tracking

Current authentication uses cookies; cookie settings are defined in `server/lib/auth.ts`. No consent-management or marketing tracking implementation was verified. Inventory cookie names, purpose, lifetime, Secure/HttpOnly/SameSite settings, domain/path, third-party scripts and local storage before publishing a cookie notice. Determine consent requirements by market and cookie purpose with counsel. Do not add analytics/ad tracking without review. CSRF protection is a documented security gap; cookie-based sessions require CSRF defenses appropriate to actual request patterns.

## 19. Access Control

- Users access only their own projects, scripts, assets, reference profiles, jobs, outputs, usage and future billing records.
- Admin access is exceptional, role-bound, MFA-protected and audited.
- Workers receive narrowly scoped job and asset access, not general database/admin credentials.
- Support access should be time-bound, ticket-linked and preferably customer-consented.
- Provider access uses service identities and minimal scopes.
- Every access path must enforce ownership server-side; hidden UI controls are not security.
- Reference-profile source asset IDs must be individually reauthorized.
- Current app uses application-level SQLite ownership checks; no RLS/database tenant policy was found.

Cross-user access, IDOR/BOLA, signed URL misuse, cache leakage and admin privilege escalation are release-blocking test cases.

## 20. Encryption and Key Management

Use TLS for network transport and encryption at rest for database, object storage, backups and managed secrets in target environment. Current local SQLite/filesystem encryption at rest is not demonstrated. MFA secrets require approved envelope encryption/KMS provider, versioned keys, AAD binding, nonce/key usage controls, rotation and recovery. Existing audit notes legacy plaintext MFA material; no migration or production key provider is complete. Do not put keys in source or `.env.example` values. Key loss/recovery and backup decryption must be tested before relying on encrypted backups.

## 21. Data Retention

No numeric retention periods are approved. Establish a schedule with purpose, trigger, system, period, legal basis/requirement, deletion mechanism, backup delay, legal hold and owner. Proposed schedule categories:

| Data | Retention trigger | Required decision |
|---|---|---|
| Account/profile | Account active/closure | Account lifecycle and legal hold |
| Project/scripts/media/output | User creation/deletion or inactivity | User control, storage cost, support window |
| Temporary render files/cache | Job terminal state | Short cleanup window; preserve retry/review dependencies |
| Sessions | Expiry/revocation | Security audit needs |
| Audit/security logs | Event creation | Security/legal retention |
| Payment/invoices/tax | Transaction/period close | Statutory accounting requirements |
| Credit ledger | Financial event | Immutable retention and dispute period |
| Backups | Backup creation | Rotation and deletion lag |

Do not promise immediate backup deletion. Workspace audit found cache and historical copies can contain user media and sensitive auth/MFA evidence; cleanup must be reference- and evidence-aware, never blind deduplication.

## 22. Data Deletion

Deletion workflow requirements: authenticate requester; verify account ownership; explain scope and exceptions; create request/audit ID; locate account/project/assets/derived outputs/provider copies; stop future processing; delete or de-identify eligible records; revoke signed links/sessions; request provider deletion where supported; schedule backup expiry per approved policy; retain legally required records under restricted access; verify completion and communicate exclusions. Deletion must be idempotent and must not break immutable financial/audit records that law or dispute handling requires. No complete end-to-end deletion workflow was verified.

## 23. User Data Export

A current authenticated `/api/account/export` route is documented in API inventory, but full content coverage, secure archive handling, export completeness and privacy review require verification. Export should include machine-readable account/project/script/asset metadata and downloadable content the user is entitled to; exclude secrets, other tenants, internal security notes and provider credentials. Verify every asset ownership check, archive path safety, expiry and secure download. Log request ID and completion without copying content into logs. Provide a clear export format and timing policy after product/legal approval.

## 24. User Consent and Preferences

Maintain versioned records for privacy notice acceptance, AI/provider disclosures, optional voice processing, marketing communications and optional analytics where required. Consent must be specific, informed, freely given where applicable, withdrawable, and not bundled with unrelated purposes. Record policy version, timestamp, user action and scope. Product owner/legal must decide lawful basis and consent requirements per processing activity and market. No full consent-management system was verified.

## 25. Third-Party Processors

Current or candidate providers must be inventoried with purpose, data categories, region, subprocessors, contract/DPA, security review, retention, deletion, incident notice, transfer terms and owner. Current optional OpenAI/Anthropic adapter does not prove a production account/contract. Candidate ElevenLabs, payment provider, cloud hosting, storage, analytics, support and email providers remain unapproved unless separately documented. No provider may receive production customer data before security/privacy review and contract approval.

## 26. International Data Transfers

FRAMORA targets India and international customers, but target operating entity, processing regions, transfer paths, data residency commitments and vendor regions are unresolved. Build a data-flow map and legal transfer assessment for each market/provider. Review adequacy/transfer mechanisms, contractual clauses, localization rules, onward transfers and government access terms with counsel. Do not advertise “data stays in India”, “global residency”, or equivalent without verified infrastructure and contract evidence.

## 27. Data Subject Requests

Define intake, identity verification, scope search, response deadlines, exemptions, fee rules where lawful, extension, appeal and evidence retention with counsel. Request types may include access, correction, deletion, portability/export, objection/withdrawal and consent withdrawal depending on applicable law. Route requests to privacy owner; do not disclose another person's content based on an unverified email. Maintain request register with minimal personal data and completion evidence. Timelines must be jurisdiction-specific and legally approved.

## 28. Privacy Incident Response

On suspected disclosure/loss/misuse: open incident; preserve evidence; contain access/token/bucket/provider exposure; identify data subjects, categories, region, volume, sensitivity and likely harm; engage security/privacy/legal; determine statutory/customer/provider notification obligations; remediate; document decision and evidence; conduct post-incident review. Do not wait for complete certainty before escalation. Do not publish speculative details. Breach notification windows depend on applicable law and counsel assessment.

## 29. Data Breach Management

Classify breach by confidentiality, integrity, availability, affected people, children/sensitive data, credential/payment risk and cross-border reach. Maintain a decision log for notification and regulator engagement. Preserve forensic copies with restricted access and chain of custody. Rotate exposed credentials and invalidate sessions/signed URLs. Verify containment from external vantage. Notification content must be approved by counsel and accurately state known facts, risks, mitigations and support route.

## 30. Audit Logging

Log administrative access, authentication/security events, data export/deletion, asset permission changes, provider configuration, package/style publication, render access, financial adjustments and privacy request actions. Use actor/role, timestamp, action, entity ID, reason, correlation ID and result. Do not log raw content, password, session token, MFA secret, API key, card data or full signed URL. Protect logs from tenant access/tampering; define access, retention and deletion policy. Current `audit_logs` exists but coverage and tamper resistance require verification.

## 31. Privacy Risk Assessment

| Risk | Data/process | Likelihood/impact | Mitigation | Status |
|---|---|---|---|---|
| Cross-tenant asset exposure | Projects/media/output | High impact | Server ownership + storage policy + API tests | Release blocker until verified |
| Provider over-sharing | Scripts/transcripts/media | High | Task minimization, provider register, contracts | Partial/open |
| Plaintext MFA secret | Authentication | Critical | KMS envelope encryption, migration, replay protection | BLOCKED |
| Local storage loss/exposure | Media/database | High | Private managed storage, backups, access control | Current architecture inadequate for launch |
| Logs expose sensitive content | Runtime/audit | High | Redaction, access/retention policy | Partial/unverified |
| Incomplete deletion | Customer data | High | Data map, deletion orchestration, provider/backup policy | Not implemented/verified |
| Unapproved voice/likeness use | Audio/video | High | Consent/rights policy, moderation and legal review | Open |
| Payment data mishandling | Future billing | High | Hosted checkout, token references, restricted finance access | Billing not implemented |

A formal DPIA/privacy impact assessment may be required depending on data and markets; counsel decides applicability.

## 32. Data Governance Testing

Use `docs/testing/TEST_PLAN.md`. Minimum release evidence: cross-tenant API/database/storage denial; private signed URL expiry/revocation; export completeness and no cross-tenant data; deletion including derived files/provider requests; retention cleanup dry-run; log redaction; admin access audit; AI payload minimization; consent version/withdrawal; backup restore and deletion limitations; provider outage/fallback behavior. Test with synthetic data in isolated environments. Never run destructive privacy tests against production customer data.

## 33. Open Legal and Business Decisions

| ID | Decision | Owner | Status |
|---|---|---|---|
| PRIV-01 | Operating legal entity and target markets | Founder/Legal | OPEN |
| PRIV-02 | Applicable privacy laws and lawful basis by purpose | Counsel | OPEN |
| PRIV-03 | Public privacy notice, DPA and cookie notice | Legal/Product | BLOCKED |
| PRIV-04 | Data residency and region map | CTO/Privacy | OPEN |
| PRIV-05 | Provider list, contracts, retention and training terms | AI/Legal | OPEN |
| PRIV-06 | Retention schedule and backup deletion lag | Privacy/Engineering | OPEN |
| PRIV-07 | User export/deletion SLA and exceptions | Product/Legal | OPEN |
| PRIV-08 | Voice/likeness consent and rights policy | Legal/Product | OPEN |
| PRIV-09 | Support/admin break-glass access | Security/Privacy | OPEN |
| PRIV-10 | Privacy officer/DPO appointment if applicable | Legal | OPEN |
| PRIV-11 | Incident notification matrix and contacts | Legal/Security | OPEN |
| PRIV-12 | Consent-management and analytics choices | Product/Legal | OPEN |

### Cross-document references

- Security: `docs/SECURITY.md`, `docs/audit/SECURITY_FINDINGS.md`.
- Test verification: `docs/testing/TEST_PLAN.md`.
- AI payloads/providers: `docs/ai/AI_PROVIDER_SPEC.md`.
- Database: `docs/database/DATABASE_SCHEMA.md`.
- Billing/payment records: `docs/billing/BILLING_AND_CREDITS_SPEC.md` and `docs/operations/BILLING_AND_COMMERCIAL_POLICY.md`.
- Operational logging, backups and incidents: `docs/operations/DEPLOYMENT_AND_OPERATIONS_RUNBOOK.md`.

**Legal note:** India's DPDP Act/rules and GDPR may apply depending on FRAMORA's entity, users, processing and market reach. This document does not interpret their application or certify compliance. Obtain qualified India and relevant international privacy counsel review before public launch.
