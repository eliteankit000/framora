# FRAMORA — Infrastructure & Commercial Readiness Evidence Log

**Date:** 2026-11-27  
**Workspace:** `c:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`

## 1. Commands Executed After Final Edit
- `npm run typecheck` -> **exit 0**
- `npm run build` -> **exit 0** (`vite build`, 2178 modules)
- `npm run design:check` -> **exit 0** (`0 violations, 20 warnings in 3 files`)
- `npm audit --omit=dev` -> **exit 0** (`found 0 vulnerabilities`)
- `npm run test:security` -> **exit 0** (`Security slice PASS`)
- `npx tsx --test tests/env-schema.test.ts` -> **exit 0** (`3 passed, 0 failed`)

## 2. Official Pricing Sources Checked (2026-11-27)
- Hetzner Cloud (`hetzner.com`): CX22 `€3.79/mo`, CX32 `€6.80/mo`
- Supabase (`supabase.com`): Pro `$25/mo` (8 GB DB, 7-day daily backups; PITR ~$100/mo add-on)
- Upstash (`upstash.com`): Free 500K cmds/mo; Fixed 250MB `$10/mo`
- Cloudflare R2 (`developers.cloudflare.com`): Free 10 GB/mo; `$0.015/GB-mo` Standard; `$0` egress
- Amazon SES (`aws.amazon.com`): Essentials `$0/mo` base + `$0.16 / 1,000 emails`
- Resend (`resend.com`): Pro `$20/mo` (50K emails)
- Razorpay (`razorpay.com`): Standard `2%` domestic / `3%` international + `18%` GST on fee (`₹0` setup/AMC)
