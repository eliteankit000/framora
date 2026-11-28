# FRAMORA — Razorpay Sandbox Integration Report

**Date:** 2026-11-27  
**Mode:** Local Sandbox / Mock HTTP Verification (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` unset in host env)

## 1. Implementation
- [017_razorpay_orders_sandbox.sql](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/migrations/017_razorpay_orders_sandbox.sql): `payment_orders` table with `FORCE ROW LEVEL SECURITY` (`framora_api` tenant-scoped).
- [razorpay.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/payments/razorpay.ts): `createRazorpaySandboxOrder`, `verifyCheckoutCallback`, `processRazorpayWebhook`, `rzp_live_*` guard, timing-safe HMAC-SHA256, `payment_webhook_events` deduplication, atomic `grantCredits('topup')`.
- [billing.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/routes/billing.ts) & [index.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/index.ts): `POST /api/billing/orders`, `POST /api/billing/checkout/verify`, `POST /api/billing/webhooks/razorpay` (raw body before `express.json()` and `sameOriginGuard`).

## 2. Verified Sandbox Test Cases ([razorpay-sandbox.test.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/tests/razorpay-sandbox.test.ts))
- Valid order & checkout callback credit grant (once), live-key (`rzp_live_*`) rejection, wrong-user denial (`404`), forged checkout signature (`400`), forged webhook signature (`400`), duplicate/delayed webhook deduplication (no double credit), amount mismatch (`400`), currency mismatch (`400`), `payment.failed` state transition, `refund.processed` state transition, provider timeout (`504`) + idempotent retry (`201`).
- *Note:* Executed against local mock Razorpay HTTP server with real HMAC-SHA256; external Razorpay sandbox API credentials still required for live sandbox smoke test.
