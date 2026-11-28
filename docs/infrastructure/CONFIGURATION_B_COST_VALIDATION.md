# FRAMORA — Configuration B Cost Validation (Official Pricing Checked 2026-11-27)

**FX Assumptions:** `1 USD = ₹85.00 INR`, `1 EUR = ₹92.00 INR` | **Tax:** `18% GST`

| Item | Official Source Price | Base INR | 18% GST | Total INR/mo | Source URL |
|---|---|---|---|---|---|
| Hetzner CX32 (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB) | €6.80/mo | ₹626 | ₹113 | **₹739** | `hetzner.com` |
| Supabase Pro (8 GB DB, 7d daily backups) | $25.00/mo | ₹2,125 | ₹383 | **₹2,508** | `supabase.com` |
| Redis 7 (`redis:7-alpine` on CX32) | €0.00 | ₹0 | ₹0 | **₹0** | Self-hosted |
| ClamAV (`clamav/clamav:stable` on CX32) | €0.00 | ₹0 | ₹0 | **₹0** | Self-hosted |
| Cloudflare R2 (10 GB free + 10 GB @ $0.015/GB + ops) | $1.50/mo est. | ₹128 | ₹23 | **₹151** | `developers.cloudflare.com` |
| Amazon SES Essentials (5,000 emails @ $0.16/1K) | $0.80/mo | ₹68 | ₹12 | **₹80** | `aws.amazon.com/ses/pricing` |
| Domain & DNS (~$12/yr amortized) | $1.00/mo | ₹85 | ₹0 | **₹85** | Registrar |
| **Total Recurring Infrastructure** | — | **₹3,032** | **₹531** | **₹3,563** | **+₹1,437 headroom vs ₹5,000** |

*Payment-processing fees (separate): Razorpay Standard = 2.0% domestic / 3.0% international + 18% GST on fee (`₹0` setup/AMC per `razorpay.com`).*
