import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { uid } from '../db.ts';
import { requireAuth, requireVerifiedEmail } from '../lib/auth.ts';
import {
  createRazorpaySandboxOrder,
  verifyCheckoutCallback,
  processRazorpayWebhook,
  PaymentError,
} from '../lib/payments/razorpay.ts';

export const billingRouter = Router();
billingRouter.use(requireAuth);

billingRouter.post('/billing/orders', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    packId: z.string().min(1),
    idempotencyKey: z.string().min(4).max(120).optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Valid packId is required' });

  try {
    const idempotencyKey = parsed.data.idempotencyKey || (typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : uid('ordk'));
    const out = await createRazorpaySandboxOrder({
      userId: req.user!.id,
      packId: parsed.data.packId,
      idempotencyKey,
    });
    return res.status(out.deduplicated ? 200 : 201).json(out);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

billingRouter.post('/billing/checkout/verify', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    razorpay_order_id: z.string().min(1),
    razorpay_payment_id: z.string().min(1),
    razorpay_signature: z.string().min(1),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Valid Razorpay payment parameters are required' });

  try {
    const result = await verifyCheckoutCallback({
      userId: req.user!.id,
      orderId: parsed.data.razorpay_order_id,
      paymentId: parsed.data.razorpay_payment_id,
      signature: parsed.data.razorpay_signature,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

export async function razorpayWebhookHandler(req: Request, res: Response) {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body ?? ''), 'utf8');
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const eventIdHeader = typeof req.headers['x-razorpay-event-id'] === 'string' ? req.headers['x-razorpay-event-id'] : undefined;

  try {
    const result = await processRazorpayWebhook({ rawBody, signature, eventIdHeader });
    return res.json(result);
  } catch (err) {
    if (err instanceof PaymentError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
}
