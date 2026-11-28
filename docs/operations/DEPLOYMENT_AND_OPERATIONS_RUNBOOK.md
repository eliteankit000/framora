# FRAMORA — Deployment and Operations Runbook

> **Document status: INCOMPLETE / PRE-PRODUCTION.** This runbook records the inspected repository state and defines controlled target procedures. It is not evidence that production infrastructure exists or that FRAMORA is ready to launch.

## 1. Document Control

| Field | Value |
|---|---|
| Canonical path | `docs/operations/DEPLOYMENT_AND_OPERATIONS_RUNBOOK.md` |
| Product | FRAMORA — Where Ideas Become Motion |
| Legacy identifiers | VISTOON; preserve internal compatibility until approved migration |
| Prepared | 2026-11-24 |
| Owner | Engineering / Operations (role assignment required) |
| Review cadence | Proposed: before each release and quarterly |
| Classification | Internal — Confidential |
| Status vocabulary | CURRENT, APPROVED, PROPOSED, FUTURE, UNVERIFIED, BLOCKED |
| Release posture | Production startup blocked in inspected source |

**Evidence rule:** CURRENT means directly observed in the inspected repository snapshot. APPROVED means supported by an explicit available product decision. PROPOSED is a recommendation requiring owner approval. UNVERIFIED means no operational evidence was available. Never promote a proposed component to current infrastructure without deployment evidence.

## 2. Executive Summary

The inspected application is a Vite/React/TypeScript frontend and Express 5/TypeScript API backed by `better-sqlite3`, a local SQLite database, local filesystem storage, and a queue/worker loop running inside the API process. Rendering uses the bundled deterministic Python/Pillow/FFmpeg pipeline. Optional text AI adapters exist for OpenAI and Anthropic. The repository does **not** demonstrate a deployed production environment, managed PostgreSQL/Supabase, Redis, BullMQ, private cloud object storage, isolated cloud worker fleet, CDN, managed KMS, CI/CD deployment workflow, monitoring platform, payment gateway, or production secrets manager.

`server/index.ts` explicitly throws when `NODE_ENV=production`. Do not remove this guard to make deployment appear successful. Production remains BLOCKED until security findings, admin/MFA recovery, tenant isolation, renderer portability, cloud worker isolation, storage, backups, monitoring, and release gates are implemented and independently verified.

This runbook therefore provides: (1) truthful current inventory; (2) proposed target architecture, explicitly unapproved; (3) safe local/staging practices; (4) release, incident, backup, recovery and cost-control procedures that must be adapted to selected infrastructure.

## 3. Purpose and Scope

Covers application deployment, environments, configuration, secrets, database, storage, AI providers, render infrastructure, queue/worker operations, monitoring, incident response, recovery, capacity and cost controls. It complements rather than replaces `docs/SECURITY.md`, `docs/testing/TEST_PLAN.md`, `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`, `docs/ai/AI_PROVIDER_SPEC.md`, `docs/database/DATABASE_SCHEMA.md`, and `docs/billing/BILLING_AND_CREDITS_SPEC.md`.

Out of scope: changing application code, selecting vendors without approval, setting production credentials, declaring legal compliance, or authorizing production deployment.

## 4. System Overview

The intended product flow is idea/script/media intake → AI-assisted analysis and script work → voice/audio and scene planning → asset preparation → storyboard review → backend-enforced approval of the exact current plan revision → asynchronous cloud render → technical and visual/audio QA → private delivery. AI must not generate the final video; deterministic code-driven tools render it. MVP is cloud rendering only; no local renderer or desktop agent.

Current repository boundaries:

- Frontend: Vite, React 19, TypeScript, React Router and Tailwind.
- API: Express 5, TypeScript, Zod validation, cookie-parser.
- Persistence: SQLite through `better-sqlite3`, WAL and foreign keys.
- Queue: `render_jobs`/`render_events`; polling worker in API process.
- Media: Python scripts, Pillow and FFmpeg/FFprobe paths; `ffmpeg-static` package present.
- AI: fetch-based optional OpenAI/Anthropic text adapters plus deterministic local fallback.
- Storage: local `storage/assets`, `outputs`, `storyboards`, `cache`, and related directories.
- Tests: TypeScript and Python test files exist; prior reports are historical unless rerun in the current environment.

## 5. Current Infrastructure Inventory

| Component | Current evidence | Status | Operational implication |
|---|---|---|---|
| Web frontend | Vite build scripts; React app | CURRENT in repository; deployment UNVERIFIED | Build exists; no hosted frontend proven |
| API | Express 5 process in `server/index.ts` | CURRENT locally; production BLOCKED | Do not bypass production guard |
| Database | `data/vistoon.db`, SQLite WAL, foreign keys | CURRENT local | Single-node/local; no managed HA demonstrated |
| Schema changes | `CREATE TABLE IF NOT EXISTS` and ad-hoc `ALTER TABLE` | CURRENT | No formal migration runner demonstrated; production migration unsafe |
| Queue/worker | SQLite jobs and `startWorker()` in API process | CURRENT | Not an independently scalable worker service |
| Storage | Local filesystem | CURRENT | Not private cloud object storage; host loss/capacity risk |
| Renderer | Python/Pillow/FFmpeg | CURRENT bundled path | Portability and isolation require verification |
| Remotion | Mentioned in target documentation; no production Remotion integration verified | UNVERIFIED / planned | Do not claim Remotion execution is deployed |
| AI | OpenAI/Anthropic fetch adapters optional | PARTIAL | Provider credentials and production reliability unverified |
| Payments | No gateway/webhooks found | NOT IMPLEMENTED | Paid billing launch blocked |
| Credit ledger | `usage_records` telemetry only | NOT IMPLEMENTED | No authoritative customer wallet/reservations |
| Secrets manager/KMS | No provider configured | NOT IMPLEMENTED / UNVERIFIED | MFA key-management blocker |
| CI/CD deployment | No verified pipeline | NOT FOUND | Manual release cannot satisfy launch gates |
| Monitoring/alerting | Basic `/api/health`, console logging | PARTIAL | No external SLO/alert system evidenced |
| CDN/DNS/TLS | Not evidenced | UNVERIFIED | No public endpoint assumed |

## 6. Target Infrastructure Architecture

**PROPOSED, requires architecture/security/finance approval:** separately deploy static frontend, API service, PostgreSQL with tenant controls, durable queue, isolated render worker pool, private object storage, managed secrets/KMS, observability/alerting, and provider adapters. Candidate technologies in prior specifications (PostgreSQL/Supabase, Redis/BullMQ or managed queue, Docker workers, private object storage such as R2, CDN, Remotion) are options, not selected or deployed facts.

| Component | Purpose | Dependencies/configuration | Failure and monitoring | Recovery/scaling/cost |
|---|---|---|---|---|
| Frontend hosting | Serve static app | Build artifact, domain, cache headers | Availability, JS errors | Roll back immutable build; bandwidth/CDN cost |
| API | Auth, projects, approvals, jobs, billing boundary | Runtime, secrets, DB/queue/storage URLs | 5xx, latency, saturation | Multiple stateless instances only after session/rate-limit redesign; compute cost |
| PostgreSQL | Durable relational state | Backups, migrations, TLS, roles, tenant policies | connections, locks, replication/backup lag | PITR/restore drills; storage/compute cost |
| Queue | Durable asynchronous dispatch | Redis/BullMQ or approved managed queue | depth, age, retry/dead-letter count | Replay/reconcile idempotently; memory/operation cost |
| Render workers | Execute approved render jobs | Container image, pinned renderer, CPU/RAM/disk/network quotas | worker heartbeat, OOM, duration, exit codes | replace workers; autoscale within budget; dominant variable cost |
| Object storage | Private assets/outputs | bucket policy, encryption, lifecycle, signed URLs | 4xx/5xx, growth, egress | versioning/replication policy; GB-month/egress cost |
| AI gateway/adapters | Script/scene planning/voice integrations | server-side keys, model/rate registry | latency, provider errors, usage/cost | bounded retry/fallback; token/audio cost |
| KMS/secrets manager | Protect keys and credentials | key policy, rotation, audit | access failures, key age | documented recovery/rotation; service cost |
| Observability | Logs, metrics, traces, alerts | redaction, retention, access control | ingestion gaps, alert delivery | alternate contact path; ingest/storage cost |

No component is considered selected until decision record, threat model, vendor contract, data-processing review, cost estimate and operational owner are recorded.

## 7. Environment Strategy

| Environment | Purpose | Data | External services | Release rule |
|---|---|---|---|---|
| Local | Developer feedback | Synthetic fixtures only | Mock providers by default | Never use production credentials/data |
| CI | Deterministic verification | Disposable synthetic DB/media | Mock AI/payment | Isolated ephemeral resources |
| Staging | Production-like integration | Synthetic or explicitly sanitized data | Provider sandbox/test endpoints | Must not share production secrets or buckets |
| Production | Customer service | Live customer data | Approved contracted services | Currently BLOCKED; all release gates required |

Environment separation must include accounts/projects, credentials, buckets, database, queue namespace, encryption keys, webhook secrets, domains and alert channels. Never make production data available to test suites. Production-safe monitoring must be read-only and avoid destructive actions.

## 8. Prerequisites and Dependencies

Before any production deployment: approved architecture; vendor accounts and contracts; data-processing terms; domain/DNS ownership; TLS; secret manager/KMS; managed database and tested restore; private object storage and access policy; isolated workers; queue; provider limits; CI/CD; incident contacts; monitoring; approved pricing and credit rules; renderer licensing and cloud portability evidence; security review; privacy/legal review. Missing any mandatory dependency means BLOCKED, not “temporarily use local”.

## 9. Configuration Management

Current `.env.example` names include `PORT`, `NODE_ENV`, `VISTOON_DEMO`, `VISTOON_LLM_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `VISTOON_LLM_MODEL`, `VISTOON_FFMPEG`, and `VISTOON_PYTHON`. Preserve legacy variable names until a compatibility migration is approved. Example values are not production configuration. `VISTOON_DEMO=1` is present in the template and must never be enabled in shared or production environments; demo routes are retired in current API. Maintain an environment-variable registry with owner, purpose, requiredness, environment, rotation, and exposure classification. Validate required settings at startup; fail closed for missing security-critical settings.

## 10. Secrets Management

Do not store real secrets in Git, frontend bundles, issue trackers, logs, screenshots, test fixtures or this runbook. Use a managed secret store and KMS-backed encryption after provider selection. Restrict read access by service identity; separate production/staging keys; rotate on personnel change, suspected compromise and scheduled policy; audit reads and rotations. MFA encryption key provisioning is a release blocker. Never paste secret values into deployment logs. Rotation procedure: authorize change → create new version → deploy dual-read/controlled transition if needed → verify dependent service → revoke old version → record evidence and rollback window. Exact commands depend on the selected provider and are intentionally not invented.

## 11. Database Deployment and Migration Operations

Current SQLite database is `data/vistoon.db`; `server/db.ts` creates tables at process startup and `server/index.ts` performs an ad-hoc `ALTER TABLE` for `auto_approve`. This is not a controlled production migration system. No PostgreSQL/Supabase/RLS deployment was verified.

**Before migration:** approved schema diff; backup and restore proof; migration tested on production-like copy; compatibility/lock analysis; owner approval; maintenance/rollback plan. **Execution:** stop or drain writers where required; take fresh backup; apply versioned migration once; verify schema and invariants; deploy compatible app; monitor errors; record checksum/operator/time. **Failure:** stop rollout; preserve logs; restore or forward-fix according to tested plan; never improvise destructive rollback. Never run `seed --force` against customer data. Existing seed script contains destructive reset behavior and is not a deployment procedure.

## 12. Object Storage Operations

Current storage is local filesystem; no cloud object storage, signed URL service, lifecycle policy or backup evidence. Target storage must be private by default, tenant-scoped by authorization, encrypted, access logged, malware/file validated, and served through short-lived signed URLs only after authorization. Store metadata and checksums; keep original upload immutable; generated outputs reference exact project/plan revision. Configure lifecycle only after retention policy and legal holds are approved. Test restore and access revocation. Never expose predictable public paths or use a public bucket for private customer media.

## 13. AI Provider Operations

Current `server/lib/llm.ts` can call OpenAI or Anthropic when configured, and has deterministic local fallback. Current code does not demonstrate a full task-aware provider registry, versioned price catalog, normalized token usage, reliable per-call cost reconciliation, voice generation, transcription, image generation or ElevenLabs integration. Keep provider credentials server-side. For each call record task, provider, model, request/correlation ID, pricing version, token counts when supplied, latency, retry/fallback, outcome and estimated/actual cost. Do not send full projects or unrelated PII when task-minimal content suffices. Retry only transient/idempotent requests with bounded budget. A fallback must meet task capability and quality thresholds and be disclosed when materially different. Provider outage must fail gracefully; no silent unlimited retries.

## 14. Video Rendering Infrastructure

Current bundled deterministic path uses Python/Pillow and FFmpeg; `ffmpeg-static` is a dependency. Remotion/Chromium/forced-alignment production runtime is not verified. The production design must reuse and inspect the supplied prebuilt setup rather than rebuild the renderer. Verify licenses, versions, fonts, codecs, Python packages, headless browser dependencies, CPU/RAM/disk/network needs and cloud portability in an isolated worker. User uploads, scene JSON and AI output are untrusted data. Never interpolate them into shell commands; use fixed executable paths and argument arrays, strict schema validation, allowlisted assets and sandboxed workers with minimal environment/network access.

## 15. Queue and Worker Operations

Current SQLite worker polls in the API process; no separate durable distributed queue, worker fleet or dead-letter service is evidenced. Target requirements: durable enqueue; idempotency key; lease/visibility timeout; bounded attempts; retry classification; cancellation; heartbeat; job state transitions; event history; dead-letter/manual review; reconciliation after crash. Worker receives job ID and scoped storage references, not arbitrary shell instructions. Apply per-job CPU, memory, disk, wall-clock, file-size and output-duration limits. On crash, expire lease and reconcile state before retry. Do not mark COMPLETE until output integrity, ffprobe and required QA pass. Preserve partial output for controlled cleanup/evidence; never deliver partial files as final.

## 16. Application Deployment

### Local development (verified repository commands; use in project root)

Prerequisites: compatible Node/npm per lockfile, Python runtime, FFmpeg availability, native build prerequisites for `better-sqlite3`. Inspect `scripts/ensure-deps.sh` before running scripts. The repository declares `npm run dev`, `npm run server`, `npm run typecheck`, `npm run build`, and `npm test`; actual success must be recorded only after execution. Use synthetic data. Never use `npm run seed -- --force` against a database with data.

### Shared development/staging/production (template only)

1. Preconditions: target infrastructure selected, access approved, backup restored in drill, secrets configured, security gates passed.
2. Required permission: release operator plus independent approver for production.
3. Steps: build immutable artifact in CI; scan dependencies; publish artifact; deploy API/frontend/worker as separately approved units; apply reviewed migrations; run smoke tests; observe canary; gradually route traffic.
4. Verify: health/readiness, login, tenant isolation, upload/download, AI sandbox, approved test render, output QA, queue, cost events, webhook sandbox, alerts.
5. Failure: halt rollout; preserve correlation IDs and artifacts; use rollback criteria below.
6. Rollback: restore previous immutable app/worker image and compatible schema path; never roll back financial ledger entries by deleting history; use compensating events.

Production procedure is **not executable yet** because deployment provider, infrastructure, scripts and production config are absent and production startup is intentionally blocked.

## 17. CI/CD Pipeline

No verified deployment workflow was found. Proposed pipeline: formatting/lint → typecheck → unit tests → DB/API integration → tenant-isolation/security tests → dependency/SAST/secrets scan → renderer deterministic tests → build → artifact signing/provenance → staging deploy → end-to-end smoke → approval → production canary → post-deploy checks. PR gates must run quickly and deterministically; nightly jobs can run extended fuzz/load/AI evaluations; release gates include restore, security review and cost guard tests. Do not add or configure CI in this documentation task.

## 18. Domain, DNS, TLS, and CDN

No production domain, DNS zone, TLS certificate, CDN or origin policy was verified. Before launch assign registrar/DNS ownership, least-privilege DNS access, DNSSEC decision, TLS automation, HSTS policy, origin restrictions, CORS allowlist, upload/download hostnames, cache-control rules and certificate renewal monitoring. Private user media must bypass public cache or use carefully scoped private caching and expiring signed authorization. Never cache authenticated responses across tenants.

## 19. Monitoring and Observability

Current `/api/health` returns basic process/engine and kill-switch state. It is not readiness, dependency health, worker health or customer SLO evidence. No external metrics/tracing/alert platform was found.

Required metrics: API availability/latency/error rate; DB query latency/connections/backup lag; queue depth/oldest age/retries; worker heartbeats/CPU/RAM/disk; render success/failure/duration by profile; output QA failures; provider latency/errors/tokens/cost; credit reservation/settlement discrepancies; payment webhook age/failures; storage GB/egress; per-successful-video cost; budget burn. Add trace/correlation IDs across API → job → provider → worker → output. Redact scripts, audio, tokens, secrets and payment-sensitive data from telemetry.

## 20. Logging and Alerting

Use structured logs with timestamp, severity, environment, service, trace ID, tenant/user pseudonymous ID, job/payment event IDs and error class. Avoid raw media, prompts, full scripts, passwords, cookies, auth tokens, API keys and payment instrument data. Define alert severities:

| Severity | Meaning | Initial response |
|---|---|---|
| SEV-1 | Data exposure/loss, financial ledger corruption, critical outage | Incident commander immediately; stop affected traffic/operations; executive/legal escalation |
| SEV-2 | Major workflow or provider/worker degradation | On-call engineer; mitigate and communicate status |
| SEV-3 | Limited functionality/elevated errors | Assigned engineer; track workaround and trend |
| SEV-4 | Minor defect/maintenance warning | Backlog or scheduled maintenance |

Contact paths, paging targets and response-time SLAs are OPEN and must be approved. Alert delivery itself must be tested.

## 21. Backup and Disaster Recovery

Current local SQLite and filesystem do not have a verified managed backup/restore service. A workspace storage audit notes that backups and test copies contain sensitive auth/MFA material and private media; they must remain restricted and must not be uploaded to ordinary shared drives. Existing backup evidence is not equivalent to a current verified restore point.

Target: encrypted database backups/PITR, object versioning or replication, configuration-as-code without secrets, key recovery procedures, immutable/offsite copy where appropriate, restricted restore roles, and scheduled restore drills. Protect audit and financial ledgers as well as media. Define RPO/RTO only after business-impact analysis; no numeric RPO/RTO is approved. Drill steps: declare test → isolate restore account → restore to clean environment → verify schema, tenant boundaries, ledger balances, asset checksums and sample playback → record elapsed recovery/data loss → securely destroy test restore under policy → approve corrective actions.

## 22. Incident Response

1. Detect and open incident with severity, start time, affected services/tenants and incident lead.
2. Preserve logs, job events, webhook evidence and relevant immutable backups; avoid copying unnecessary personal data.
3. Contain: disable affected feature/route/provider/worker or revoke credentials using approved kill switch; preserve customer data.
4. Assess scope, integrity, confidentiality, availability, financial exposure and legal notification obligations with privacy/legal owner.
5. Recover from trusted state; reconcile jobs, payments and credits before resuming.
6. Communicate through approved customer/status channels; do not speculate.
7. Complete root-cause analysis, corrective actions, owner and due dates; conduct post-incident review.

Security incident, privacy breach, payment/ledger anomaly and media exposure each require specialist escalation. Notification deadlines are jurisdiction-specific and must be determined by counsel, not this runbook.

## 23. Rollback and Release Recovery

Rollback triggers include increased 5xx/latency, authentication failure, cross-tenant access, data corruption, approval bypass, wrong/duplicate credit entries, payment duplication, render output corruption, secret exposure or runaway cost. For financial records, do not delete or overwrite transactions; stop admission, preserve evidence and issue reviewed compensating entries. For schema changes use expand/contract migrations and tested backward compatibility. For renderer updates retain previous immutable worker image and validate output equivalence. Resume only after owner-approved verification.

## 24. Capacity Planning and Scaling

100,000 registered users is a long-term ambition, not a concurrency target. Capacity must be modeled from active users, job arrival rate, render duration distribution, media sizes, provider limits, storage retention and egress. Separate API capacity from render worker capacity. Measure queue age and p95/p99 duration before scaling. Use admission control, plan concurrency, per-user quotas, job deadlines and bounded retries. Never autoscale workers without a global budget cap. Benchmark the actual prebuilt renderer with representative media and worst-case profiles; no capacity number is currently evidenced.

## 25. Cost Monitoring and Infrastructure Budgets

Track daily/monthly actuals by service and environment: API/database, queue, workers, AI providers/models, voice/audio, storage, bandwidth, monitoring, backups, payment fees and support. Join cost to generation/job/user/plan using privacy-safe identifiers. Required calculations: cost per successful video = all attributable variable costs / successful videos; cost per attempt includes failed/retried resources; free cohort cost; idle worker cost; storage cost/customer; provider cost by task/model. Budget thresholds, monthly limits and alert percentages are OPEN configuration decisions. Emergency controls: pause new high-cost generations, reduce concurrency, disable optional expensive models, stop nonessential worker pools, enforce storage/upload caps, and notify customers according to policy. Do not silently block paid entitlements.

## 26. Security Operations

Use `docs/SECURITY.md` and `docs/audit/SECURITY_FINDINGS.md` as authority. Known blockers include MFA/admin bootstrap and key management, email verification, privilege controls, reference source ownership, style publication transition, subprocess environment minimization, CSRF, rate limiting, upload/storage hardening and independent review. Rate limiting is currently an in-memory Map and cannot coordinate across replicas. `trust proxy=1` must be matched to actual trusted proxy topology before exposure. Production guard remains active. Never execute untrusted setup packages on API host; admin uploads require isolated inspection/test/publish workflow. Security review, incident tabletop and restore drill are mandatory before public release.

## 27. Maintenance Procedures

- Dependency updates: review changelog/license/advisories; update lockfile in branch; run full regression/security tests.
- Renderer updates: pin versions; test in isolated worker; compare output QA and cost; staged rollout.
- Key rotation: approved secret-store workflow; verify service before revoking old key.
- Storage lifecycle: only after retention/legal hold and reference checks; dry-run inventory first.
- Database maintenance: backup, load/lock assessment, maintenance window, post-checks.
- Access review: periodic least-privilege review and immediate offboarding revocation.
- Incident drills: tabletop plus restore/rollback tests on a scheduled approved cadence.

## 28. Production Readiness Checklist

- [ ] Production architecture/vendor decisions approved and documented.
- [ ] Production startup guard remains until all gates pass.
- [ ] Critical/high security findings remediated or formally approved exception (high blocks by default).
- [ ] Admin bootstrap/MFA encryption/recovery independently verified.
- [ ] Tenant isolation tested at API and database boundaries.
- [ ] Renderer prebuilt package, licensing and cloud portability verified.
- [ ] Isolated worker fleet and durable queue tested.
- [ ] Private object storage and signed access tested.
- [ ] Database migrations and rollback tested.
- [ ] Backup restoration and RPO/RTO approved.
- [ ] Payment provider, webhook, credit ledger and reconciliation implemented/tested before paid launch.
- [ ] AI cost attribution and global spend controls operational.
- [ ] Monitoring, paging and incident contacts tested.
- [ ] Privacy/legal review complete for target markets.
- [ ] Load and failure-recovery tests pass at approved targets.
- [ ] Renderer output QA and secure download verified.

## 29. Operational Metrics and SLOs

No SLO values are approved. Establish service-specific SLOs after baseline/load tests. Candidate metrics:

| Metric | Definition | Source | Frequency | Owner |
|---|---|---|---|---|
| API availability | Successful eligible requests / total | API probes/metrics | 5-min + monthly | SRE |
| API latency | p50/p95/p99 by route | API telemetry | 5-min | Backend |
| Queue wait | enqueue-to-worker-start | job events | 5-min | Worker ops |
| Render success | QA-passing completions / admitted jobs | job + QA events | Daily | Video platform |
| Render duration | worker start-to-finish by profile | worker telemetry | Daily | Video platform |
| AI cost/video | attributed AI spend / successful outputs | provider usage | Daily/monthly | AI + Finance |
| Credit discrepancy | ledger invariant/reconciliation failures | ledger | Near-real-time | Finance engineering |
| Webhook lag | received-to-processed time | inbox/event store | Near-real-time | Billing ops |
| Storage growth | net GB and egress | object storage | Daily | Infrastructure |
| Restore result | restore duration and data loss | drill report | Each drill | DBA/SRE |

Thresholds, targets, error budgets and escalation windows require approval. Do not publish numeric SLOs without measured evidence.

## 30. Troubleshooting Guide

| Symptom | First checks | Safe response | Do not |
|---|---|---|---|
| API fails to start | Node version, env names, DB path/permissions, startup logs | Reproduce in isolated copy; preserve DB | Disable production guard |
| Production startup error | `server/index.ts` production guard | Treat as intentional release hold; resolve gates | Change `NODE_ENV` to disguise deployment |
| FFmpeg missing | `VISTOON_FFMPEG`, `ffmpeg-static`, runtime binary | Verify pinned binary and license in test env | Download/execute arbitrary binary in prod |
| Worker stuck | job state, heartbeat, workspace, disk, last event | Reconcile lease/state in test first | Blindly requeue or delete workspace |
| Render output corrupt | ffprobe, stderr, QA report, asset refs | Mark failed; preserve evidence; bounded retry policy | Mark COMPLETE manually |
| AI provider errors | credential presence (never print), provider status, rate/timeout | Backoff and approved fallback | Log keys/prompts or retry indefinitely |
| Storage access denied | bucket policy, signed URL expiry, owner check | Reissue after authorization | Make bucket public |
| Billing mismatch | provider event ID, idempotency, ledger journal | Pause affected billing operation and reconcile | Edit balances directly |
| Cost spike | provider/model, retry count, queue concurrency, free cohort | Apply approved spend kill switch | Disable all paid access without policy |

## 31. Open Decisions and Dependencies

| ID | Decision | Current evidence | Required owner | Status |
|---|---|---|---|---|
| OPS-01 | Production cloud/provider and regions | None selected in repository | CTO/Finance | OPEN |
| OPS-02 | PostgreSQL/Supabase and tenant enforcement | Proposed only | Architecture/Security | OPEN |
| OPS-03 | Queue/worker platform | SQLite in-process current; target open | Architecture | OPEN |
| OPS-04 | Private object storage/CDN | Local filesystem current | Architecture/Privacy | OPEN |
| OPS-05 | Renderer package/version/licensing | Python/Pillow/FFmpeg current; prebuilt Remotion kit not verified | Video lead/Legal | BLOCKED |
| OPS-06 | KMS/secrets provider | No provider verified | Security | BLOCKED |
| OPS-07 | CI/CD and observability vendors | Not found | DevOps | OPEN |
| OPS-08 | RPO/RTO/SLOs and budget | No approved values | Product/Finance | OPEN |
| OPS-09 | Payment provider and billing launch | Not implemented | Finance/Legal/Engineering | BLOCKED |
| OPS-10 | Incident on-call and notification matrix | Not supplied | Operations/Legal | OPEN |
| OPS-11 | Original planning conversation | Not accessible | Product owner | BLOCKED |

### Cross-document references

- Security: `docs/SECURITY.md`, `docs/audit/SECURITY_FINDINGS.md`, `docs/audit/SECURITY_REMEDIATION_REPORT.md`.
- Testing: `docs/testing/TEST_PLAN.md`.
- Renderer: `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`.
- AI: `docs/ai/AI_PROVIDER_SPEC.md`.
- Billing: `docs/billing/BILLING_AND_CREDITS_SPEC.md` and `docs/operations/BILLING_AND_COMMERCIAL_POLICY.md`.
- Privacy: `docs/operations/PRIVACY_AND_DATA_GOVERNANCE.md`.
- Development status: `docs/DEVELOPMENT_PROGRESS.md`.
