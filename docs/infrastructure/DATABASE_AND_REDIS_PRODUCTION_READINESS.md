# FRAMORA — Database & Redis Production Readiness

**Date:** 2026-11-27

## 1. PostgreSQL (Supabase Pro)
- **Compatibility:** PostgreSQL 16/17 verified (`step4c` 56/56, `step4d` 40/40, `database-transaction-rls` 4/4).
- **Pooling & RLS:** `withTransaction()` pins one `PoolClient` (`max=20` API + `max=10` worker = 30 max connections) and sets transaction-local `app.tenant_id` (`016_transaction_pinned_tenant_rls.sql`, `FORCE ROW LEVEL SECURITY`).
- **Backups & Recovery:** Supabase Pro provides automated daily backups (7-day retention); local isolated PG 16 restore drill measured **1.28 s RTO**. **Remaining Gap:** Live restore drill on provisioned Supabase Pro pending account activation.

## 2. Redis (`redis:7-alpine` / Upstash)
- **Code Readiness:** `server/lib/rate-limiter.ts` uses Redis 2.6–7.x compatible Lua `EVAL` and fails closed (`503`) in production if `REDIS_URL` is absent or unreachable; `docker-compose.prod.yml` configures `--requirepass`, `--appendonly yes`, `--maxmemory 256mb`, `--maxmemory-policy noeviction`.
- **Remaining Gap:** Live Redis connection, TLS/auth, and BullMQ queue recovery test **BLOCKED** until Redis is provisioned.
