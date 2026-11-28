# MFA approval status and proposed register

**Date:** 2026-11-13. **Status:** DRAFT, design direction discussion completed; final design and implementation NOT APPROVED. User expressly approved one direction/candidate at a time in conversation. These responses are recorded as conversational input, not formal organizational approval. No identity of formal approvers has been independently authenticated. No project design document is modified by this register.

**Counts:** 18 conversational directions approved; 0 rejected; 0 decisions fully resolved/formally approved; 18 have technical details and/or formal approvals pending. D-03 provider selection and D-17 targets are additionally blocked by missing evidence. Counts reflect decisions, not separate work items.

| ID / topic | Conversational direction approved | Formal owner(s) / remaining approval |
|---|---|---|
| D-01 Administrator authentication policy | User-verified passkeys preferred; securely enrolled TOTP fallback; implementation/assurance not finalized. | Product + Security: formal approval and detailed specifications pending. |
| D-02 Ordinary-user MFA policy | Optional user MFA initially, strongly encouraged; define high-risk mandatory cases separately. | Product + Security: formal approval and detailed specifications pending. |
| D-03 Production encryption provider | Evaluate managed direct crypto and KMS-protected DEK/KEK envelope; provider selection remains pending. | Security + Infrastructure: formal approval and detailed specifications pending. |
| D-04 Key custody and administration | Separate runtime key use from human administration; independently controlled audited emergency access. | Security + Infrastructure: formal approval and detailed specifications pending. |
| D-05 Encryption algorithm and envelope | AES-256-GCM preferred candidate with strict versioned envelope; equivalent only after separate review. | Security: formal approval and detailed specifications pending. |
| D-06 Additional authenticated data (AAD) | Versioned AAD using server-derived user, purpose, credential, environment and applicable stable namespace. | Security + Architecture: formal approval and detailed specifications pending. |
| D-07 Nonce generation and accounting | Provider-specific nonce/accounting principles; thresholds and allocation method not approved. | Security/Cryptography: formal approval and detailed specifications pending. |
| D-08 TOTP parameters | Six digits, 30 seconds, HMAC-SHA-1 as compatibility candidate; drift and expiry pending. | Security + Product: formal approval and detailed specifications pending. |
| D-09 Atomic replay prevention | Persistent per-credential CAS and session-after-commit; exact DB and audit protocol pending. | Architecture + Database owner: formal approval and detailed specifications pending. |
| D-10 Recovery codes | High-entropy single-use codes; independent admin identity verification remains required. | Security + Product: formal approval and detailed specifications pending. |
| D-11 Administrator recovery | Two independent approvers and independent out-of-band identity proof for administrator recovery. | Security + Operations: formal approval and detailed specifications pending. |
| D-12 Secure administrator bootstrap | Controlled one-time bootstrap; no public setup; existing installations blocked; anti-rollback. | Security + Operations: formal approval and detailed specifications pending. |
| D-13 Protected audit logging | Protected audit; evaluate transactional outbox plus separate destination; activation acknowledgement. | Security + Operations: formal approval and detailed specifications pending. |
| D-14 Session revocation and security epochs | Event-based session rotation/revocation and epoch or equivalent; anti-rollback needed. | Architecture + Auth owner: formal approval and detailed specifications pending. |
| D-15 Legacy MFA migration | Classify and stage migration; reenroll compromised factors; no fallback on decrypt failure. | Database + Security: formal approval and detailed specifications pending. |
| D-16 Backup access permissions | Least-privilege effective backup access verified after creation, copy and restore. | Infrastructure + Security: formal approval and detailed specifications pending. |
| D-17 Disaster recovery and RPO/RTO | Measure representative restores before setting RPO/RTO; no restore authorized. | Operations + Product: formal approval and detailed specifications pending. |
| D-18 Independent security review and release evidence | Independent reviewer and evidence package; no release or exception authorized. | Security + Release owner: formal approval and detailed specifications pending. |

## Official FRAMORA specification update — 2026-11-13

The official current product name is FRAMORA; VISTOON is historical. The supplied 30-day plan is now at `docs/reference/FRAMORA_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md`; `docs/reference/FRAMORA_PRODUCTION_READINESS_MASTER_PLAN.txt` remains missing. The D-01–D-18 source reconciliation remains unfinished; no formal approval or implementation authorization follows from copying a specification. The older missing-document checkpoint below is historical.

## Reconciliation checkpoint — 2026-11-13

Authoritative-plan reconciliation for all 18 decisions is **BLOCKED**: neither requested plan exists at its specified `docs/reference/` path, and a workspace filename search found no matching copy. No plan conflicts or exceptions can be confirmed without the documents. The 18 conversational direction agreements remain recorded below/above as such, not formal organizational sign-off; unresolved technical decisions and their draft owner roles remain pending. No synthetic implementation or production change was authorized by this checkpoint.

## Authorization boundaries and release gates

- **Design-direction discussion:** completed in conversation; further technical decisions remain pending as shown in traceability matrix.
- **Formal owner approval:** not evidenced; draft §17 lists roles as TBD. Chat does not replace required organizational approval evidence.
- **Implementation authorization:** NONE. No synthetic or production code/schema changes authorized in this task. Gate A requires resolved decisions, owners, threat model and plan.
- **Production-change authorization:** NONE, even if design is later formally approved. Gate C requires verified real environment and a separately scoped authorization; administrator reactivation needs its own recovery case.
- **Release gates:** Gates A–E remain blocked, including production provider/custody, nonce accounting, safe encrypted auth, replay, recovery/bootstrap, protected audit, migration/restore, session anti-rollback and independent evidence. Prior fixture 9/9 is not production assurance; test-provider guard test is not conclusive.
- **Missing source documents:** the 30-day security plan and master plan were not found under `/home/user`. Do not infer their requirements. Obtain both, reconcile this register and verify the formal exception policy before sign-off.
- **ASVS:** Level 2 is the stated baseline; no control-by-control assessment or compliance attestation has been conducted.

Outstanding specifics, prerequisites and required verification are detailed in `MFA_REQUIREMENTS_TRACEABILITY.md` and `MFA_IMPLEMENTATION_GAP_ANALYSIS.md`.
