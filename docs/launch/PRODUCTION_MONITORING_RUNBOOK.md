# FRAMORA — Production Monitoring Runbook (Phase 9)

**Date:** 2026-11-27

## 1. Telemetry & Health Endpoints
- **API Health:** `GET /api/health` (verifies Express process + DB readiness); `X-Request-ID` propagated on every response (`server/lib/request-id.ts`).
- **Log Scrubbing:** All 500 error logs and worker logs pass through `scrubSecrets()` (`server/lib/security/log-scrubber.ts`), redacting `sk-`, `Bearer`, `sb_`, `sk_`, JWTs, and `postgres://` passwords.
- **Security Audit Logs:** `audit_logs` table records auth events, MFA enrollment/recovery, admin actions, and style auto-reset triggers.

## 2. Operational Monitoring Gap
- **Alert Delivery:** No live external alerting channel (PagerDuty/Slack/Webhook) or metrics collector (Prometheus/OTel) is currently wired; alert delivery is **BLOCKED** pending infrastructure provisioning.
