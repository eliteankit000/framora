# FRAMORA — Recommended Low-Cost Architectures (Configurations A, B, C)

**Date:** 2026-11-27 | **Ceiling:** ₹5,000 INR/month

## Configuration A — Minimum Secure Launch (~₹3,435/mo incl. GST)
- **Compute + Redis + ClamAV:** Hetzner **CX32** (€6.80 ≈ ₹738/mo incl. GST) — 8 GB RAM required for ClamAV (~2 GB) + API + Worker + Redis. *(CX22 4 GB is too tight for ClamAV + FFmpeg).*
- **PostgreSQL:** Supabase **Pro** ($25 ≈ ₹2,508/mo incl. GST) — 7-day automated daily backups, no inactivity pause.
- **Storage:** Cloudflare **R2** Free tier (<=10 GB, ₹0) + **AWS SES** (~₹20/mo) + Domain/DNS (~₹85/mo amortized).
- **Total:** **~₹3,351/mo** (fits comfortably under ₹5,000/mo).

## Configuration B — Recommended Paid Beta (~₹3,500–₹3,800/mo incl. GST)
- Same as Configuration A, plus **Cloudflare R2 paid overage** for 20–30 GB (~₹150–₹300/mo) and **off-box daily `pg_dump` to R2** for encrypted secondary backup redundancy.
- **Best balance** of security (ClamAV + Docker `--network none` + RLS), zero cold starts, and ₹1,200+ monthly contingency under the ₹5,000 cap.

## Configuration C — 10K MAU Preparation (₹4,950/mo vs Upgrade Boundary)
- **Within ₹5,000/mo:** CX32 (8 GB RAM, 4 vCPU) + Supabase Pro (8 GB DB) + R2 (50 GB = ~₹60/mo + GST) + AWS SES (20K emails = ~₹320/mo) + Upstash Fixed 250MB ($10 = ₹1,003/mo) = **~₹4,670/mo**.
- **Honest Upgrade Boundary for Full 10K MAU Render Concurrency:** If >2 concurrent FFmpeg/Docker renders run simultaneously or PITR (RPO < 5 min) is mandated, a dedicated 2nd render worker (+₹738/mo) and Supabase PITR (+$100/mo ≈ ₹10,030/mo) **exceed** ₹5,000/mo and require owner budget approval.
