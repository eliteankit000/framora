# FRAMORA — Configuration B Redis Decision

**Date:** 2026-11-27

- **Decision:** Use **single self-hosted `redis:7-alpine`** inside [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml) (`₹0` extra cost) rather than an external Upstash subscription.
- **Consumers:** `RedisRateLimiter` (`server/lib/rate-limiter.ts`, Lua `EVAL` atomic `INCR` + `PEXPIRE`) and `BullMqRenderQueue` (`server/lib/render-queue.ts`).
- **Configuration:** `--requirepass ${REDIS_PASSWORD}`, `--appendonly yes` (AOF persistence), `--maxmemory 256mb`, `--maxmemory-policy noeviction` (prevents BullMQ job key eviction), isolated on `framora_internal` Docker network.
- **Failure Behavior:** API rate limiter fails closed (`503`) if Redis is unreachable in production (`NODE_ENV=production`).
