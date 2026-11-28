# FRAMORA — Payment Provider Readiness (`REQ-BE-32`)

**Date:** 2026-11-27

- **Recommended Provider for India + International:** **Razorpay** (`0` setup fee, `0` AMC, `2%` domestic UPI/cards/netbanking, `3%` international cards, `+18% GST` on fee per `razorpay.com`).
- **Existing Code Foundations:** `payment_webhook_events` table (`013_credit_ledger_foundation.sql`) and atomic `grantCredits()` / `credit_ledger_entries` (`013`, `015`) are implemented and verified.
- **Missing Integration (Blocked on `COM-12` & Merchant KYC):**
  - Payment adapter + hosted checkout route
  - Raw-body HMAC webhook signature verification endpoint
  - Subscription lifecycle state machine & reconciliation job
