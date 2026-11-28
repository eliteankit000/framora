# FRAMORA — Monthly Cost Model (INR)

**Date:** 2026-11-27 | **FX:** `1 USD = ₹85`, `1 EUR = ₹92` | **Tax:** `18% GST`

| Line Item | Config A (Min Secure) | Config B (Paid Beta — Recommended) | Config C (10K MAU Prep) |
|---|---|---|---|
| Hetzner CX32 (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB) | ₹626 + ₹113 GST = **₹739** | ₹626 + ₹113 GST = **₹739** | ₹626 + ₹113 GST = **₹739** |
| Supabase Pro (8 GB PG, 7d daily backups) | ₹2,125 + ₹383 GST = **₹2,508** | ₹2,125 + ₹383 GST = **₹2,508** | ₹2,125 + ₹383 GST = **₹2,508** |
| Redis (`redis:7-alpine` on CX32 vs Upstash Fixed) | **₹0** (self-hosted) | **₹0** (self-hosted) | **₹1,003** (Upstash $10 + GST) |
| Cloudflare R2 (10 GB free; $0.015/GB above) | **₹0** (<=10 GB) | **₹151** (20 GB) | **₹301** (30 GB) |
| Amazon SES Essentials ($0.16 / 1K emails) | **₹16** (1K emails) | **₹80** (5K emails) | **₹321** (20K emails) |
| Domain & DNS (~$12/yr amortized) | **₹85** | **₹85** | **₹85** |
| **Total Recurring Infrastructure (incl. GST)** | **₹3,348 / mo** | **₹3,563 / mo** | **₹4,957 / mo** |
| **Budget Headroom vs ₹5,000/mo Ceiling** | **+₹1,652** | **+₹1,437** | **+₹43** |

*Payment processing fees (reported separately): Razorpay India Standard = 2.0% domestic / 3.0% international + 18% GST on fee (₹0 fixed/AMC).*
