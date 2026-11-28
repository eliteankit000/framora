# FRAMORA — Razorpay Official Documentation Review (Checked 2026-11-27)

**Sources:** `razorpay.com/docs/api/orders/`, `razorpay.com/docs/payments/payment-gateway/web-integration/standard/`, `razorpay.com/docs/webhooks/`

1. **Orders API:** Server creates order (`POST /v1/orders`) with server-computed `amount` (in paise/minor units) and `currency`; returns `order.id`.
2. **Checkout Signature Verification:** HMAC-SHA256 of `server_order_id + "|" + razorpay_payment_id` using `key_secret` (timing-safe comparison). Never use client-supplied `razorpay_order_id` without binding to DB `payment_orders.user_id`.
3. **Webhook Verification:** `X-Razorpay-Signature` header is HMAC-SHA256 of the **exact raw unparsed request body** using `webhook_secret`. Express must capture raw `Buffer` via `express.raw({ type: 'application/json' })` before JSON parsing.
4. **Key Events:** `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
5. **Pricing (India Standard):** 2% domestic, 3% international + 18% GST on processing fee (`₹0` setup/AMC).
