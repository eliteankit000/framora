# FRAMORA — Production Email Configuration

**Date:** 2026-11-27

- **Selected Provider (Budget Fit):** **Amazon SES (Essentials)** — `$0/mo` base + `$0.16 per 1,000 emails` (~₹16/1K emails incl. GST), fitting comfortably inside the ₹5,000/mo ceiling (unlike Resend Pro at `$20/mo` = ₹2,006/mo).
- **Required DNS & Domain Setup:**
  1. Verified sender domain (e.g. `noreply@framora.in` / `framora.com`).
  2. SPF (`v=spf1 include:amazonses.com ~all`), DKIM (SES 2048-bit CNAME records), and DMARC (`v=DMARC1; p=quarantine; rua=...`).
  3. Exit SES Sandbox (production sending access approval).
- **Code Readiness:** `auth_tokens` (`010`) + `requireVerifiedEmail` fail closed (`503`) when `EMAIL_PROVIDER` is unset.
- **Status:** **BLOCKED** pending domain verification, SES production access, and `EMAIL_PROVIDER` wiring.
