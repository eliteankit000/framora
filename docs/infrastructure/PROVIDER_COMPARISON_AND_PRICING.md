# FRAMORA — Official Provider Comparison & Pricing (Checked 2026-11-27)

**Currency Assumption:** `1 USD = ₹85.00 INR`, `1 EUR = ₹92.00 INR` (plus `18% GST` where applicable).  
*All prices verified from official provider pages on 2026-11-27.*

| Category | Provider & Plan | Official Price | Monthly INR (excl. GST) | Monthly INR (incl. 18% GST) | Key Limits / Notes |
|---|---|---|---|---|---|
| **Linux Docker VM** | Hetzner Cloud **CX22** (2 vCPU, 4 GB RAM, 40 GB NVMe, 20 TB) | €3.79/mo | ₹349 | ₹412 | Official `hetzner.com`; tight RAM if running ClamAV (2 GB) + render |
| **Linux Docker VM** | Hetzner Cloud **CX32** (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB) | €6.80/mo | ₹626 | **₹738** | Official `hetzner.com`; ample RAM for API + Worker + Redis + ClamAV |
| **PostgreSQL** | **Supabase Pro** (8 GB DB, 100K MAU, 7-day daily backups, no pause) | $25.00/mo | ₹2,125 | **₹2,508** | Official `supabase.com`; PITR add-on is ~$100/mo extra (exceeds ₹5K cap) |
| **Redis (Managed)** | **Upstash Fixed 250 MB** | $10.00/mo | ₹850 | ₹1,003 | Official `upstash.com`; Free = 500K cmds/mo |
| **Redis (Self-Hosted)** | `redis:7-alpine` on CX32 | €0 (included) | ₹0 | **₹0** | `--appendonly yes --maxmemory 256mb --maxmemory-policy noeviction` |
| **Object Storage** | **Cloudflare R2** Standard | Free 10 GB; $0.015/GB-mo; $0 egress | ₹0 – ₹128 (20 GB) | **₹0 – ₹151** | Official `developers.cloudflare.com`; 1M Class A, 10M Class B free |
| **Email** | **Resend Pro** (50K emails/mo) | $20.00/mo | ₹1,700 | ₹2,006 | Official `resend.com/pricing` |
| **Email (Low-Cost)** | **Amazon SES Essentials** | $0.16 / 1,000 emails ($0 base) | ~₹14 (1K) – ₹136 (10K) | **~₹16 – ₹160** | Official `aws.amazon.com/ses/pricing` |
| **Payments (Separate)** | **Razorpay India Standard** | 2% domestic (3% intl) + 18% GST on fee; ₹0 setup/AMC | Variable (% of GMV) | Variable | Official `razorpay.com`; reported separately from infra cap |
