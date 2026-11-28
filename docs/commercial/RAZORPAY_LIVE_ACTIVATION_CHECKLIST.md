# FRAMORA — Razorpay Live Activation Checklist

**Date:** 2026-11-27 | **Live Payments:** **DISABLED**

1. Owner resolves `COM-01` through `COM-17` (plans, INR/USD prices, credit conversion, refunds, GST invoicing).
2. Complete Razorpay KYC & business verification.
3. Supply live `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` via production secret manager.
4. Set `BILLING_COMMERCIAL_CONFIGURED = true` with approved `RenderCostProvider` rate card.
5. Configure live webhook URL `https://<domain>/api/billing/webhooks/razorpay` for `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
6. Execute ₹1 controlled live smoke test and reconcile against Razorpay settlement report.
