import crypto from 'node:crypto';
import { db, now, uid, logAudit } from '../../db.ts';
import { BILLING_COMMERCIAL_CONFIGURED, grantCredits } from '../credits.ts';

export class PaymentError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  apiBaseUrl: string;
  timeoutMs: number;
}

/** Non-production sandbox test pack catalog ONLY. Never active in production without COM-01..17 approval. */
export const SANDBOX_TEST_PACKS: Record<string, { credits: number; amountMinor: number; currency: 'INR' }> = {
  sandbox_starter_100: { credits: 100, amountMinor: 49900, currency: 'INR' },
  sandbox_pro_500: { credits: 500, amountMinor: 199900, currency: 'INR' },
};

export function getRazorpayConfig(env: NodeJS.ProcessEnv = process.env): RazorpayConfig {
  const keyId = env.RAZORPAY_KEY_ID || '';
  const keySecret = env.RAZORPAY_KEY_SECRET || '';
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!keyId || !keySecret) {
    throw new PaymentError('Razorpay sandbox credentials are not configured', 503);
  }
  if (keyId.startsWith('rzp_live_') && (!BILLING_COMMERCIAL_CONFIGURED || env.NODE_ENV !== 'production')) {
    throw new PaymentError('Live Razorpay keys (rzp_live_*) are strictly prohibited until commercial approval', 403);
  }
  return {
    keyId,
    keySecret,
    webhookSecret,
    apiBaseUrl: env.RAZORPAY_API_BASE_URL || 'https://api.razorpay.com/v1',
    timeoutMs: Number(env.RAZORPAY_TIMEOUT_MS ?? 8000),
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function verifyRazorpayPaymentSignature(
  serverOrderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${serverOrderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!webhookSecret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

export async function createRazorpaySandboxOrder(params: {
  userId: string;
  packId: string;
  idempotencyKey: string;
  env?: NodeJS.ProcessEnv;
}) {
  if (params.env?.NODE_ENV === 'production' && !BILLING_COMMERCIAL_CONFIGURED) {
    throw new PaymentError('Live billing is disabled pending COM-01..17 approval', 503);
  }
  const pack = SANDBOX_TEST_PACKS[params.packId];
  if (!pack) throw new PaymentError('Unknown credit pack', 400);

  const existing = db.prepare('SELECT * FROM payment_orders WHERE user_id = ? AND idempotency_key = ?').get(params.userId, params.idempotencyKey) as any;
  if (existing) return { order: existing, deduplicated: true };

  const cfg = getRazorpayConfig(params.env);
  const authHeader = 'Basic ' + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
  const localId = uid('ord');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  let rzpOrder: { id: string; amount: number; currency: string };
  try {
    const resp = await fetch(`${cfg.apiBaseUrl}/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: authHeader },
      body: JSON.stringify({
        amount: pack.amountMinor,
        currency: pack.currency,
        receipt: localId,
        notes: { userId: params.userId, packId: params.packId },
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new PaymentError(`Razorpay order creation failed (${resp.status})`, 502);
    }
    rzpOrder = (await resp.json()) as { id: string; amount: number; currency: string };
  } catch (err: any) {
    if (err instanceof PaymentError) throw err;
    if (err?.name === 'AbortError') throw new PaymentError('Razorpay provider timeout', 504);
    throw new PaymentError('Razorpay provider unreachable', 502);
  } finally {
    clearTimeout(timer);
  }

  const ts = now();
  db.prepare(
    `INSERT INTO payment_orders (id, user_id, provider, provider_order_id, pack_id, credits, amount_minor, currency, status, idempotency_key, created_at, updated_at)
     VALUES (?, ?, 'razorpay', ?, ?, ?, ?, ?, 'created', ?, ?, ?)`,
  ).run(localId, params.userId, rzpOrder.id, params.packId, pack.credits, pack.amountMinor, pack.currency, params.idempotencyKey, ts, ts);

  const created = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(localId);
  return { order: created, keyId: cfg.keyId, deduplicated: false };
}

export function verifyCheckoutCallback(params: {
  userId: string;
  orderId: string;
  paymentId: string;
  signature: string;
  env?: NodeJS.ProcessEnv;
}) {
  const cfg = getRazorpayConfig(params.env);
  const order = db.prepare('SELECT * FROM payment_orders WHERE provider_order_id = ? AND user_id = ?').get(params.orderId, params.userId) as any;
  if (!order) throw new PaymentError('Payment order not found', 404);

  if (!verifyRazorpayPaymentSignature(order.provider_order_id, params.paymentId, params.signature, cfg.keySecret)) {
    throw new PaymentError('Invalid payment signature', 400);
  }

  return settlePaidOrder({
    providerOrderId: order.provider_order_id,
    paymentId: params.paymentId,
    amountMinor: order.amount_minor,
    currency: order.currency,
    expectedUserId: params.userId,
    source: 'checkout_verify',
  });
}

function settlePaidOrder(params: {
  providerOrderId: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  expectedUserId?: string;
  source: string;
}) {
  return db.transaction(() => {
    const order = db.prepare('SELECT * FROM payment_orders WHERE provider_order_id = ? FOR UPDATE').get(params.providerOrderId) as any;
    if (!order) throw new PaymentError('Payment order not found', 404);
    if (params.expectedUserId && order.user_id !== params.expectedUserId) {
      throw new PaymentError('Payment order does not belong to user', 403);
    }
    if (order.amount_minor !== params.amountMinor) {
      throw new PaymentError('Order amount mismatch', 400);
    }
    if (order.currency !== params.currency) {
      throw new PaymentError('Order currency mismatch', 400);
    }
    if (order.status === 'paid') {
      return { order, deduplicated: true, grantedCredits: 0 };
    }
    if (order.status !== 'created') {
      throw new PaymentError(`Cannot settle order in status ${order.status}`, 409);
    }

    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(order.user_id);

    grantCredits({
      userId: order.user_id,
      lotType: 'topup',
      credits: order.credits,
      idempotencyKey: `rzp_grant:${order.provider_order_id}`,
    });

    db.prepare(
      `UPDATE payment_orders SET status = 'paid', provider_payment_id = ?, updated_at = ? WHERE id = ?`,
    ).run(params.paymentId, now(), order.id);

    logAudit(order.user_id, null, 'billing.razorpay.paid', 'payment_order', order.id, {
      providerOrderId: order.provider_order_id,
      paymentId: params.paymentId,
      credits: order.credits,
      source: params.source,
    });

    return {
      order: db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id),
      deduplicated: false,
      grantedCredits: order.credits,
    };
  })();
}

export function processRazorpayWebhook(params: {
  rawBody: Buffer;
  signature: string;
  eventIdHeader?: string;
  env?: NodeJS.ProcessEnv;
}) {
  const cfg = getRazorpayConfig(params.env);
  if (!verifyRazorpayWebhookSignature(params.rawBody, params.signature, cfg.webhookSecret)) {
    throw new PaymentError('Invalid webhook signature', 400);
  }

  let payload: any;
  try {
    payload = JSON.parse(params.rawBody.toString('utf8'));
  } catch {
    throw new PaymentError('Invalid webhook JSON', 400);
  }

  const eventType = String(payload?.event || '');
  const paymentEntity = payload?.payload?.payment?.entity;
  const refundEntity = payload?.payload?.refund?.entity;
  const eventId = params.eventIdHeader || `${eventType}:${paymentEntity?.id || refundEntity?.id || crypto.createHash('sha256').update(params.rawBody).digest('hex')}`;
  const payloadHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');

  const existingEvt = db.prepare("SELECT * FROM payment_webhook_events WHERE provider = 'razorpay' AND event_id = ?").get(eventId) as any;
  if (existingEvt) {
    return { ok: true, deduplicated: true, eventId };
  }

  const evtRowId = uid('pwe');
  db.prepare(
    `INSERT INTO payment_webhook_events (id, provider, event_id, event_type, signature_verified, payload_hash, status, created_at)
     VALUES (?, 'razorpay', ?, ?, true, ?, 'received', ?)`,
  ).run(evtRowId, eventId, eventType, payloadHash, now());

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    const orderId = String(paymentEntity?.order_id || payload?.payload?.order?.entity?.id || '');
    const paymentId = String(paymentEntity?.id || '');
    const amountMinor = Number(paymentEntity?.amount ?? 0);
    const currency = String(paymentEntity?.currency || '');
    const res = settlePaidOrder({
      providerOrderId: orderId,
      paymentId,
      amountMinor,
      currency,
      source: `webhook:${eventType}`,
    });
    db.prepare(`UPDATE payment_webhook_events SET status = 'processed', processed_at = ? WHERE id = ?`).run(now(), evtRowId);
    return { ok: true, deduplicated: res.deduplicated, eventId, grantedCredits: res.grantedCredits };
  }

  if (eventType === 'payment.failed') {
    const orderId = String(paymentEntity?.order_id || '');
    if (orderId) {
      db.prepare(`UPDATE payment_orders SET status = 'failed', updated_at = ? WHERE provider_order_id = ? AND status = 'created'`).run(now(), orderId);
    }
    db.prepare(`UPDATE payment_webhook_events SET status = 'processed', processed_at = ? WHERE id = ?`).run(now(), evtRowId);
    return { ok: true, deduplicated: false, eventId, status: 'failed' };
  }

  if (eventType === 'refund.processed') {
    const paymentId = String(refundEntity?.payment_id || paymentEntity?.id || '');
    if (paymentId) {
      db.prepare(`UPDATE payment_orders SET status = 'refunded', updated_at = ? WHERE provider_payment_id = ?`).run(now(), paymentId);
    }
    db.prepare(`UPDATE payment_webhook_events SET status = 'processed', processed_at = ? WHERE id = ?`).run(now(), evtRowId);
    return { ok: true, deduplicated: false, eventId, status: 'refunded' };
  }

  db.prepare(`UPDATE payment_webhook_events SET status = 'processed', processed_at = ? WHERE id = ?`).run(now(), evtRowId);
  return { ok: true, deduplicated: false, eventId, ignored: true };
}
