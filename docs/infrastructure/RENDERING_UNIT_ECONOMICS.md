# FRAMORA — Rendering Unit Economics

**Date:** 2026-11-27

- **Measured Status:** Real Docker-sandboxed render duration & RAM/CPU telemetry are **UNVERIFIED / BLOCKED** (`docker=False` on Windows host).
- **Bounded Compute Model (CX32: 4 vCPU, 8 GB RAM, ₹739/mo):**
  - Worker container allocated `2048M` RAM; concurrency capped at `1–2` simultaneous renders per CX32 to avoid OOM/CPU starvation alongside API + ClamAV + Redis.
  - **Example Parametric Estimate (NOT measured):** At an assumed 60–90s render time per 30s 1080p video, 1 CX32 worker supports ~40–60 renders/hr (~960–1,440/day theoretical max, ~300–500/day safe sustained peak).
  - **Storage & Egress (Cloudflare R2):** ~15 MB per 30s MP4; 1,000 renders = ~15 GB = **₹22/mo** storage + **₹0** egress (R2 zero egress).
  - **Next:** Measure actual CPU/RAM/duration on Linux Docker host before finalizing `COM-04` credit conversion.
