# FEATURE GAP MATRIX
## FRAMORA Autonomous Engineering System — Feature Audit & Gap Reconciliation

**Audit Scope:** Comparison of authoritative requirements from `VISTOON_COMPLETE_30_DAY_PLAN_SECURITY_UPGRADED.md` and `PRODUCTION-READINESS-MASTER-PLAN.txt` against active FRAMORA code.

---

### Functional Module Gap Analysis

| Module | Required Capability | Active Implementation State | Defect / Gap Detail | Remediation Status |
|---|---|---|---|---|
| **Auth & Account** | Email / Password sign-up and sign-in | `server/routes/auth.ts`, `src/pages/Auth.tsx` | Complete. Uses scrypt password hashing and secure session tokens. | **VERIFIED** |
| **Auth & Account** | Admin Multi-Factor Authentication (MFA) | `server/lib/security/mfa-crypto.ts` | Complete. AES-256-GCM encryption, CAS replay prevention, PBKDF2/scrypt key derivation. | **VERIFIED** |
| **Auth & Account** | Live Email Verification Delivery | `server/lib/auth.ts` | Gated in code, but live AWS SES / SMTP provider is unconfigured in development. | **BLOCKED (Infra / SES)** |
| **Workspace & Projects** | Project creation, duplicate, archive, delete | `server/routes/projects.ts`, `src/pages/Projects.tsx` | Complete. Full CRUD with cascade cleanup and `ownedOr404` ownership validation. | **VERIFIED** |
| **Script Studio** | AI script generation & prompt templates | `server/lib/ai/`, `src/pages/ScriptStudio.tsx` | Provider-agnostic adapter implemented. Model keys server-only. | **VERIFIED** |
| **Script Studio** | Deterministic length validation (Word/Char) | `server/lib/script-length.ts`, `src/pages/ScriptStudio.tsx` | Complete. Exact counting for English, Hinglish, Hindi. Max 3 auto-corrections. | **VERIFIED** |
| **Script Studio** | Explainable quality scoring (/100) | `server/lib/scoring.ts`, `src/components/shared.tsx` | Complete. Explainable scoring dimensions with pass target 85. | **VERIFIED** |
| **DNA Analyzer** | Multi-transcript collection & cumulative analysis | `server/routes/dna.ts`, `src/pages/DnaAnalyzer.tsx` | Complete. Ingestion, evidence ledger, 5-tier classification labels. | **VERIFIED** |
| **DNA Analyzer** | JSON & Markdown export | `server/routes/dna.ts` | Complete. Formatted export with supporting quotes and confidence scores. | **VERIFIED** |
| **Reference Studio** | Image and video upload quarantine | `server/lib/storage/`, `src/pages/ReferenceStudio.tsx` | Complete. 3-phase chunked multipart upload with MIME & magic-byte validation. | **VERIFIED** |
| **Reference Studio** | Frame sampling & style analysis | `server/lib/media-probe-worker.ts`, `analyze_media.py` | Complete. Shell-free containerized ffprobe analysis. | **VERIFIED** |
| **Reference Studio** | Private reference profile editing & versioning | `server/routes/reference-profiles.ts` | Complete. Private ownership enforced; profiles never public by default. | **VERIFIED** |
| **Admin Skills & Styles** | Safe ZIP upload & static inspection | `server/routes/admin-styles.ts`, `server/lib/zip.ts` | Complete. Traversal, symlink, and zip-bomb rejection. Static inspection only. | **VERIFIED** |
| **Admin Skills & Styles** | 6-State Capability Classification | `server/lib/style-verification.ts` | Complete. DOCUMENTED, DETECTED, EXECUTABLE, VERIFIED, UNSUPPORTED, NEEDS_REVIEW. | **VERIFIED** |
| **Admin Skills & Styles** | Disposable sandbox testing | `server/lib/sandbox/sandbox-runner.ts` | Code complete with hardened Docker flags. Host Docker runtime absent on Windows. | **BLOCKED (Host Docker)** |
| **Renderer Integration** | Deterministic cloud rendering adapter | `server/lib/engine.ts`, `server/lib/render-capability.ts` | Adapter complete. Remotion compositions, forced alignment, and FFmpeg mastering. | **VERIFIED** |
| **Video Studio** | Revision-bound explicit storyboard approval | `server/routes/render.ts`, `server/lib/production-plans.ts` | Complete. Hash-bound approval; any plan mutation invalidates prior approval. | **VERIFIED** |
| **Queue & Worker** | Cloud queue & background rendering worker | `server/worker.ts`, `server/lib/jobs.ts` | BullMQ worker with outbox pattern. Live Redis URL required for production launch. | **VERIFIED / BLOCKED (Prod Redis)** |
| **Billing & Credits** | Double-entry ledger & quota enforcement | `server/lib/credits.ts`, `server/routes/billing.ts` | Complete. Atomic reservations, append-only ledger, balance checks. | **VERIFIED** |
| **Billing & Commercial** | Razorpay sandbox payment capture & webhooks | `server/lib/payments/razorpay.ts`, `server/routes/billing.ts` | Complete. Raw-body HMAC-SHA256 signature validation and idempotency. | **VERIFIED** |
| **Design System** | Light-only UI with `#FAF9F6` & `#6244C5` | `DESIGN.md`, `src/styles.css`, `tailwind.config.js` | Complete. 0 violations, 0 warnings across all 28 active frontend files. | **VERIFIED** |
