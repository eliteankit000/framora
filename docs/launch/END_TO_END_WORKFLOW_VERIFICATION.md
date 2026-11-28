# FRAMORA — End-to-End Workflow Verification (Phase 2)

**Date:** 2026-11-27  
**Test Suite:** [launch-e2e-reliability.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/launch-e2e-reliability.test.ts) (3/3 passed, exit `0`) + [audit-remediation.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/audit-remediation.test.ts) (7/7 passed, exit `0`) + [step4-admin-style-review.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/step4-admin-style-review.test.ts) (55/55 passed, exit `0`).

| Journey | Scope & Steps | Expected | Actual | Status |
|---|---|---|---|---|
| **A — Account** | Signup -> `/auth/me` -> `/signout` -> 401 -> `/signin` | Session created, revoked on signout, re-issued on signin | Passed (`launch-e2e-reliability.test.ts`) | **VERIFIED** (Email delivery `BLOCKED` without `EMAIL_PROVIDER`) |
| **B — Project** | `POST /projects` -> `PATCH /projects/:id` -> `GET` -> cross-tenant `404` | Persists across reload; Tenant B gets `404` | Passed (`launch-e2e-reliability.test.ts`) | **VERIFIED** |
| **C — Chat & AI** | `POST /conversations/:id/messages` -> deterministic scene output | Structured assistant message persisted | Passed (`launch-e2e-reliability.test.ts`) | **VERIFIED** |
| **D — Video Production** | Upload -> Plan revision -> Approve hash -> Render -> Credit reserve/cancel | Plan hash enforced; render returns `503` while cloud worker unconfigured; reserve/cancel verified | Passed (`audit-remediation.test.ts`) | **BLOCKED (Cloud Render Execution)** |
| **E — Failure Recovery** | Prod Redis absent, prod ClamAV absent, credit expiry + late settle race | All fail closed; expired credits recovered once; late settle rejected | Passed (`launch-e2e-reliability.test.ts`) | **VERIFIED** |
| **F — Admin** | Ordinary user `GET /api/admin/settings` -> `403`; Admin skill/style review | Non-admin blocked `403`; admin workflows pass | Passed (`launch-e2e`, `step3` 39/39, `step4` 55/55) | **VERIFIED** |
