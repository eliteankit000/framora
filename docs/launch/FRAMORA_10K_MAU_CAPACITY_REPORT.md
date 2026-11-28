# FRAMORA — 10,000 MAU Capacity & Performance Report (Phase 7)

**Date:** 2026-11-27

## 1. Workload Assumptions (EXPLICITLY HYPOTHETICAL — No Live Customer Telemetry)
- **MAU:** 10,000 | **DAU (20%):** 2,000 | **Peak Concurrent Users (5% DAU):** ~100
- **API Request Rate:** ~15–30 RPS steady, **~60–100 RPS peak**
- **Renders:** ~0.5 renders/DAU = 1,000 renders/day (~40–80/hr peak); avg 30s video = ~10–20 GB/mo storage growth.
- **DB Connections:** API (`PG_POOL_MAX=20`) + Worker (`PG_POOL_MAX=10`) = **30 max connections**.

## 2. Measured Local Load & DB Benchmark Results

| Test | Environment | Measured Result |
|---|---|---|
| **HTTP + DB API Load ([load-benchmark.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/load-benchmark.ts))** | Express 5 + PGlite (`25` concurrent workers, `300` requests across `/projects`, `/projects/:id`, `/render-jobs`, `/auth/me`) | **152.69 RPS**, `0` errors (`0%`), **p50 = 154.14 ms**, **p95 = 268.69 ms**, **p99 = 281.25 ms**, RSS = `447.5 MB` |
| **PostgreSQL 16 Transaction Pinning ([database-transaction-rls.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/database-transaction-rls.test.ts))** | Embedded PostgreSQL 16.16 (`framora_api` with `016` RLS) | **10 sequential tx:** `15.22 ms` (`1.52 ms/tx`); **10 concurrent tx:** `176.48 ms` |

## 3. Maximum Verified Capacity vs. Unverified Extrapolations
- **Verified API/DB Capacity:** Single Node.js API process sustained **152.69 RPS** at `p95 = 268.69 ms` with `0%` errors, exceeding the hypothetical **60–100 RPS** peak API demand for 10,000 MAU.
- **Unverified / Blocked Capacity:** Cloud video rendering throughput, Redis rate-limiter latency under load, and ClamAV scanning throughput are **UNVERIFIED** (0 renders/sec verified) because Docker, Redis, and ClamAV are absent on the host.
