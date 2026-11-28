# FRAMORA — Launch Architecture Map (Phase 0)

**Date:** 2026-11-27

```text
[React 19 SPA (src/)]
   │  HTTPS + Same-Origin Cookie (vistoon_session) + X-Request-ID
   ▼
[Express 5 API (server/index.ts)]
   ├── Middleware: requestIdMiddleware -> securityHeaders -> sameOriginGuard -> rateLimitMiddleware (Redis Lua)
   ├── Auth: attachUser -> requireAuth -> requireVerifiedEmail -> requireAdmin
   ├── DB Layer: withTransaction(ctx, fn) [server/lib/pg-pool.ts] + PostgresClientBridge [pg-client.ts / pg-worker.mjs]
   │      └── Dedicated PoolClient: BEGIN -> set_config('app.tenant_id', ..., true) -> SQL -> COMMIT/ROLLBACK -> release()
   ├── Storage: S3StorageProvider (presigned URLs) / LocalStorageProvider (dev only, blocked in prod)
   └── Queue: render_jobs / media_probe_jobs + optional BullMqRenderQueue (Redis)
          │
          ▼
[Dedicated Worker Process (server/worker.ts)]
   ├── Durable Credit Recovery: startCreditRecoveryLoop(60s) -> runCreditRecoverySweep() -> expireStaleReservations()
   ├── Media Probe Worker: processNextMediaProbeJob() (out-of-process ffprobe, scrubbed env)
   └── Render Worker: claim_render_job() (FOR UPDATE SKIP LOCKED) -> Docker Sandbox (BLOCKED on host) -> QA -> settleReservation()
          │
          ▼
[PostgreSQL 16/17 (Migrations 001–016)]
   ├── Roles: framora_migration_owner (DDL), framora_api, framora_worker, framora_runner (no superuser, no BYPASSRLS)
   ├── RLS: FORCE ROW LEVEL SECURITY + app_current_tenant_id() / app_role_context()
   └── Immutability: Triggers on style_test_runs (002), plan_revisions & credit_ledger_entries (015)
```
