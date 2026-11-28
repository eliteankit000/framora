# FRAMORA — 10,000 MAU Financial & Capacity Feasibility

**Date:** 2026-11-27 | **Budget Ceiling:** ₹5,000 INR/month

1. **Maximum Capacity Demonstrated (Verified):** Single Node.js API process sustained **152.69 RPS** (`p95 = 268.69ms`, `0%` errors) in [load-benchmark.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/load-benchmark.ts), exceeding the hypothetical 60–100 RPS peak API demand of 10,000 MAU (2,000 DAU).
2. **Estimated Capacity Within ₹5,000/mo (Config C = ₹4,957/mo):**
   - **API + PostgreSQL + Redis + R2 + SES:** Sufficient for 10,000 MAU API/auth/project/chat traffic (~₹4,957/mo incl. GST).
   - **Limiting Component:** **Video Rendering Concurrency** on a single CX32 (4 vCPU, 8 GB RAM shared with API, Redis, and ClamAV) caps safe rendering at ~1–2 concurrent jobs (~300–500 renders/day).
3. **Capacity Requiring Budget Upgrades (>₹5,000/mo):**
   - High render concurrency (>2 simultaneous renders): Dedicated 2nd CX32 worker (**+₹739/mo**).
   - Sub-5-minute RPO (PostgreSQL PITR): Supabase PITR add-on (**+$100/mo ≈ +₹10,030/mo**).
