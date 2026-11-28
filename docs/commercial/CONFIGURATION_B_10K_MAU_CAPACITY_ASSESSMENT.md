# FRAMORA — Configuration B 10,000 MAU Capacity Assessment

**Date:** 2026-11-27

- **API & Database Capacity (Verified):** Single Node.js API process sustained **152.69 RPS** (`p95 = 268.69ms`, `0%` errors) in [load-benchmark.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/load-benchmark.ts), and Embedded PG 16 RLS executed 10 sequential tx in `18.12ms` (`1.81ms/tx`). This covers the hypothetical 60–100 RPS peak API demand for 10,000 MAU (2,000 DAU).
- **Render Worker Bottleneck (Unverified / Capped):** Single Hetzner CX32 (4 vCPU, 8 GB RAM shared with API, Redis, ClamAV) caps safe concurrent rendering at **1–2 simultaneous jobs** (~300–500 renders/day). Higher render concurrency requires an additional CX32 worker (+₹739/mo).
