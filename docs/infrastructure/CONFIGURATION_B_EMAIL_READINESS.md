# FRAMORA — Configuration B Email Readiness (AWS SES)

**Date:** 2026-11-27

- **Provider:** Amazon SES Essentials (`$0/mo` base + `$0.16/1K` emails = ~₹80/mo for 5,000 emails incl. GST).
- **DNS Records Required:** SPF (`v=spf1 include:amazonses.com ~all`), 2048-bit DKIM CNAMEs, DMARC (`v=DMARC1; p=quarantine; rua=mailto:dmarc@framora...`), and SES production access approval.
- **Status:** **BLOCKED** pending domain verification, SES production access, and `EMAIL_PROVIDER` credentials.
