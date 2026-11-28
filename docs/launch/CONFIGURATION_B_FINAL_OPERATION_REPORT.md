# FRAMORA — Configuration B Final Operation Report

**Date:** 2026-11-27  
**Budget:** **₹3,563/mo incl. 18% GST** (+₹1,437 headroom under ₹5,000/mo ceiling)  
**Deployment / Purchases / Live Payments:** **NONE PERFORMED**

---

## A. Executive Decision

**`BLOCKED — APPROVED RENDERER ARTIFACT NOT FOUND`** *(alongside `COM-01..17` owner commercial decisions & external Razorpay sandbox/live credentials)*

---

## B. Renderer Artifact Evidence (`REQ-BE-28`)
- **Search Commands:** `Get-ChildItem -Path "C:\Users\admin\Downloads\FRAMORA" -Recurse -Filter "*.zip"` and `Get-ChildItem -Path "C:\Users\admin\Downloads\FRAMORA" -Recurse -Filter "*studio-kit*"`
- **Result:** **0 matches** for `studio-kit.zip` across the entire `C:\Users\admin\Downloads\FRAMORA` tree.
- **Required Owner Input:** Supply approved `studio-kit.zip` with version, SHA-256 checksum, and license.

## C. Infrastructure Evidence (Configuration B — ₹3,563/mo incl. GST)
- Hetzner **CX32** (`€6.80` ≈ **₹739/mo** incl. GST): Caddy HTTPS, API (`1024M`), Worker (`2048M`), Redis 7 AOF `noeviction` (`256M`), ClamAV (`2048M`).
- **Supabase Pro** (`$25` ≈ **₹2,508/mo** incl. GST): PostgreSQL 17, 7-day daily backups, no inactivity pause, `FORCE ROW LEVEL SECURITY` (`016`).
- **Cloudflare R2** (20 GB ≈ **₹151/mo** incl. GST, `0` egress) + **Amazon SES** (5K emails ≈ **₹80/mo** incl. GST) + **DNS** (**₹85/mo**).

## D. Razorpay Evidence (Local Sandbox Verified; Live Disabled)
- Implemented [017_razorpay_orders_sandbox.sql](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/migrations/017_razorpay_orders_sandbox.sql), [razorpay.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/payments/razorpay.ts), and [billing.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/billing.ts) mounted in [index.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/index.ts) (raw body webhook before `express.json()` and `sameOriginGuard`).
- Verified all 14 sandbox cases in [razorpay-sandbox.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/razorpay-sandbox.test.ts) against a local mock Razorpay HTTP server + real HMAC-SHA256 signatures. `rzp_live_*` keys remain strictly blocked (`403`/`503`).

## E–I. Code Changes, Tests, Blockers & Deployment Status
- **Files Created:** `server/migrations/017_razorpay_orders_sandbox.sql`, `server/lib/payments/razorpay.ts`, `server/routes/billing.ts`, `docker/Dockerfile.app`, `tests/razorpay-sandbox.test.ts`, plus the 18 Configuration B / Razorpay docs.
- **Files Modified:** `server/index.ts`, `docs/DEVELOPMENT_PROGRESS.md`.
- **Tests:** `typecheck`, `build`, `design:check`, `npm audit`, `test:security`, and **21/21 tests** across 5 core/sandbox suites exited `0`.
- **Deployment Status:** **No purchases made. No services activated. No live payments enabled. No production deployment performed.**
