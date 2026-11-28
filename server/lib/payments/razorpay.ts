import crypto from 'node:crypto';
import type { TxClient } from '../pg-pool.ts';
import { logAuditTx, uid, withTransaction } from '../../db.ts';
import { BILLING_COMMERCIAL_CONFIGURED, grantCreditsTx } from '../credits.ts';
import { sha256Hex } from '../canonical-hash.ts';
import { detectR1SchemaCapabilities } from '../r1-db-contract.ts';

export class PaymentError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PaymentError';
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
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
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
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}) {
  if ((params.env ?? process.env).NODE_ENV === 'production' && !BILLING_COMMERCIAL_CONFIGURED) {
    throw new PaymentError('Live billing is disabled pending COM-01..17 approval', 503);
  }
  const pack = SANDBOX_TEST_PACKS[params.packId];
  if (!pack) throw new PaymentError('Unknown credit pack', 400);

  const existing = await withTransaction(
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'check_existing_payment_order' },
    async (tx) =>
      tx.get<Record<string, any>>(
        `SELECT * FROM payment_orders WHERE user_id = ? AND idempotency_key = ?`,
        [params.userId, params.idempotencyKey],
      ),
  );
  if (existing) {
    if (existing.pack_id !== params.packId) {
      throw new PaymentError('Idempotency key already used for a different pack', 409);
    }
    return { order: existing, deduplicated: true };
  }

  const cfg = getRazorpayConfig(params.env);
  const authHeader = 'Basic ' + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
  const localId = uid('ord');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  const doFetch = params.fetchImpl ?? fetch;
  let rzpOrder: { id: string; amount: number; currency: string };
  try {
    const resp = await doFetch(`${cfg.apiBaseUrl}/orders`, {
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
    if (!rzpOrder.id || rzpOrder.amount !== pack.amountMinor || rzpOrder.currency !== pack.currency) {
      throw new PaymentError('Razorpay order response did not match pack specification', 502);
    }
  } catch (err: any) {
    if (err instanceof PaymentError) throw err;
    if (err?.name === 'AbortError') throw new PaymentError('Razorpay provider timeout', 504);
    throw new PaymentError('Razorpay provider unreachable', 502);
  } finally {
    clearTimeout(timer);
  }

  const created = await withTransaction(
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'insert_payment_order' },
    async (tx) => {
      await tx.run(
        `INSERT INTO payment_orders (id, user_id, provider, provider_order_id, pack_id, credits, amount_minor, currency, status, idempotency_key)
         VALUES (?, ?, 'razorpay', ?, ?, ?, ?, ?, 'created', ?)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [localId, params.userId, rzpOrder.id, params.packId, pack.credits, pack.amountMinor, pack.currency, params.idempotencyKey],
      );
      return tx.get<Record<string, any>>(
        `SELECT * FROM payment_orders WHERE user_id = ? AND idempotency_key = ?`,
        [params.userId, params.idempotencyKey],
      );
    },
  );

  return { order: created!, keyId: cfg.keyId, deduplicated: false };
}

export async function settlePaidOrderTx(
  tx: TxClient,
  params: {
    providerOrderId: string;
    paymentId: string;
    amountMinor: number;
    currency: string;
    expectedUserId?: string;
    source: 'checkout_verify' | 'webhook';
  },
) {
  const order = await tx.get<Record<string, any>>(
    `SELECT * FROM payment_orders WHERE provider_order_id = ? FOR UPDATE`,
    [params.providerOrderId],
  );
  if (!order) throw new PaymentError('Payment order not found', 404);
  if (params.expectedUserId && order.user_id !== params.expectedUserId) {
    throw new PaymentError('Payment order does not belong to current user', 403);
  }
  if (Number(order.amount_minor) !== Number(params.amountMinor)) {
    throw new PaymentError('Payment amount mismatch', 400);
  }
  if (order.currency !== params.currency) {
    throw new PaymentError('Payment currency mismatch', 400);
  }
  if (order.status === 'failed' || order.status === 'refunded') {
    throw new PaymentError(`Cannot settle payment order in status '${order.status}'`, 409);
  }
  if (order.status === 'paid') {
    if (order.provider_payment_id && order.provider_payment_id !== params.paymentId) {
      throw new PaymentError('Order already settled with a different payment id', 409);
    }
    return { order, deduplicated: true };
  }

  await tx.run(
    `UPDATE payment_orders
     SET status = 'paid', provider_payment_id = ?, updated_at = NOW()
     WHERE id = ?`,
    [params.paymentId, order.id],
  );

  await grantCreditsTx(tx, {
    userId: order.user_id,
    credits: Number(order.credits),
    lotType: 'topup',
    idempotencyKey: `rzp_order:${order.provider_order_id}`,
    referenceType: params.source,
    referenceId: params.paymentId,
  });

  await logAuditTx(tx, order.user_id, null, 'billing.order_paid', 'payment_order', order.id, {
    providerOrderId: order.provider_order_id,
    paymentId: params.paymentId,
    credits: Number(order.credits),
    source: params.source,
  });

  const updated = await tx.get<Record<string, any>>(`SELECT * FROM payment_orders WHERE id = ?`, [order.id]);
  return { order: updated, deduplicated: false };
}

export async function verifyCheckoutCallback(params: {
  userId: string;
  orderId: string;
  paymentId: string;
  signature: string;
  env?: NodeJS.ProcessEnv;
}) {
  const cfg = getRazorpayConfig(params.env);

  return withTransaction(
    {
      tenantId: params.userId,
      userId: params.userId,
      roleContext: 'api',
      purpose: 'razorpay_verify_checkout',
    },
    async (tx) => {
      const order = await tx.get<Record<string, any>>(
        `SELECT * FROM payment_orders WHERE provider_order_id = ? AND user_id = ? FOR UPDATE`,
        [params.orderId, params.userId],
      );
      if (!order) throw new PaymentError('Payment order not found', 404);

      if (!verifyRazorpayPaymentSignature(order.provider_order_id, params.paymentId, params.signature, cfg.keySecret)) {
        throw new PaymentError('Invalid payment signature', 400);
      }

      return settlePaidOrderTx(tx, {
        providerOrderId: order.provider_order_id,
        paymentId: params.paymentId,
        amountMinor: Number(order.amount_minor),
        currency: order.currency,
        expectedUserId: params.userId,
        source: 'checkout_verify',
      });
    },
  );
}

export async function processRazorpayWebhook(params: {
  rawBody: Buffer | string;
  signature: string;
  eventIdHeader?: string;
  env?: NodeJS.ProcessEnv;
}) {
  const cfg = getRazorpayConfig(params.env);
  if (!verifyRazorpayWebhookSignature(params.rawBody, params.signature, cfg.webhookSecret)) {
    throw new PaymentError('Invalid webhook signature', 400);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(typeof params.rawBody === 'string' ? params.rawBody : params.rawBody.toString('utf8'));
  } catch {
    throw new PaymentError('Invalid webhook JSON payload', 400);
  }

  const eventType = String(parsed.event || 'unknown');
  const payment = parsed.payload?.payment?.entity;
  const refund = parsed.payload?.refund?.entity;
  const eventId = String(params.eventIdHeader || parsed.id || payment?.id || refund?.id || '');
  if (!eventId) {
    throw new PaymentError('Missing webhook event id', 400);
  }

  const payloadHash = sha256Hex(params.rawBody);
  const providerOrderId = payment?.order_id ? String(payment.order_id) : null;
  const providerPaymentId = payment?.id ? String(payment.id) : (refund?.payment_id ? String(refund.payment_id) : null);

  // Deduplicate & resolve owning user via short admin/RPC transaction before tenant-pinned mutations.
  const prep = await withTransaction(
    {
      tenantId: null,
      userId: null,
      roleContext: 'admin',
      purpose: 'razorpay_webhook_dedupe',
    },
    async (tx) => {
      const caps = await detectR1SchemaCapabilities(tx);
      if (caps.hasWebhookSecurityDefinerRpc) {
        const rpcRes = await tx.get<{ status: string; is_duplicate?: boolean; existing_status?: string; payload_hash?: string; owner_user_id?: string }>(
          `SELECT * FROM record_payment_webhook_event(?, ?, ?, ?, ?, ?)`,
          ['razorpay', eventId, eventType, true, payloadHash, providerOrderId],
        );
        if (rpcRes?.is_duplicate) {
          if (rpcRes.payload_hash && rpcRes.payload_hash !== payloadHash) {
            throw new PaymentError('Webhook replay detected with conflicting payload hash', 409);
          }
          return { deduplicated: true, status: rpcRes.existing_status || rpcRes.status, ownerUserId: rpcRes.owner_user_id ?? null };
        }
      } else {
        const existingEvent = await tx.get<{ id: string; status: string; payload_hash: string }>(
          `SELECT id, status, payload_hash FROM payment_webhook_events WHERE provider = 'razorpay' AND event_id = ? FOR UPDATE`,
          [eventId],
        );
        if (existingEvent) {
          if (existingEvent.payload_hash !== payloadHash) {
            throw new PaymentError('Webhook replay detected with conflicting payload hash', 409);
          }
          return { deduplicated: true, status: existingEvent.status, ownerUserId: null };
        }

        await tx.run(
          `INSERT INTO payment_webhook_events (id, provider, event_id, event_type, signature_verified, payload_hash, status)
           VALUES (?, 'razorpay', ?, ?, TRUE, ?, 'received')`,
          [uid('pwh'), eventId, eventType, payloadHash],
        );
      }

      let ownerUserId: string | null = null;
      if (providerOrderId) {
        const row = await tx.get<{ user_id: string }>(
          `SELECT user_id FROM payment_orders WHERE provider_order_id = ?`,
          [providerOrderId],
        );
        ownerUserId = row?.user_id ?? null;
      } else if (providerPaymentId) {
        const row = await tx.get<{ user_id: string }>(
          `SELECT user_id FROM payment_orders WHERE provider_payment_id = ?`,
          [providerPaymentId],
        );
        ownerUserId = row?.user_id ?? null;
      }
      return { deduplicated: false, status: 'received', ownerUserId };
    },
  );

  if (prep.deduplicated) {
    return { ok: true, deduplicated: true, eventId };
  }

  let handledOrder: Record<string, any> | undefined;
  let deduplicated = false;
  let finalStatus: 'processed' | 'rejected' = 'processed';
  let failureError: Error | null = null;

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    if (!providerOrderId || !providerPaymentId) {
      finalStatus = 'rejected';
      failureError = new PaymentError('Missing order_id or payment_id in captured payment webhook', 400);
    } else if (!prep.ownerUserId) {
      finalStatus = 'rejected';
      failureError = new PaymentError('Payment order not found', 404);
    } else {
      try {
        const settlement = await withTransaction(
          {
            tenantId: prep.ownerUserId,
            userId: prep.ownerUserId,
            roleContext: 'api',
            purpose: 'razorpay_webhook_settle',
          },
          (tx) =>
            settlePaidOrderTx(tx, {
              providerOrderId,
              paymentId: providerPaymentId,
              amountMinor: Number(payment.amount),
              currency: String(payment.currency || ''),
              expectedUserId: prep.ownerUserId!,
              source: 'webhook',
            }),
        );
        handledOrder = settlement.order;
        deduplicated = settlement.deduplicated;
      } catch (err: any) {
        finalStatus = 'rejected';
        failureError = err instanceof Error ? err : new PaymentError('Webhook settlement failed', 400);
      }
    }
  } else if (eventType === 'payment.failed') {
    if (providerOrderId && prep.ownerUserId) {
      await withTransaction(
        {
          tenantId: prep.ownerUserId,
          userId: prep.ownerUserId,
          roleContext: 'api',
          purpose: 'razorpay_webhook_fail',
        },
        async (tx) => {
          await tx.run(
            `UPDATE payment_orders SET status = 'failed', updated_at = NOW() WHERE provider_order_id = ? AND status = 'created'`,
            [providerOrderId],
          );
          await logAuditTx(tx, prep.ownerUserId, null, 'billing.order_failed', 'payment_order', providerOrderId, {
            eventId,
            paymentId: providerPaymentId,
          });
        },
      );
    }
  } else if (eventType === 'refund.processed' || eventType === 'refund.created') {
    if (providerPaymentId && prep.ownerUserId) {
      await withTransaction(
        {
          tenantId: prep.ownerUserId,
          userId: prep.ownerUserId,
          roleContext: 'api',
          purpose: 'razorpay_webhook_refund',
        },
        async (tx) => {
          await tx.run(
            `UPDATE payment_orders SET status = 'refunded', updated_at = NOW() WHERE provider_payment_id = ? AND user_id = ?`,
            [providerPaymentId, prep.ownerUserId],
          );
          await logAuditTx(tx, prep.ownerUserId, null, 'billing.order_refunded', 'payment_order', providerPaymentId, {
            eventId,
            refundId: refund?.id ?? null,
          });
        },
      );
    }
  }

  await withTransaction(
    {
      tenantId: null,
      userId: null,
      roleContext: 'admin',
      purpose: 'razorpay_webhook_complete',
    },
    async (tx) => {
      const caps = await detectR1SchemaCapabilities(tx);
      if (caps.hasWebhookSecurityDefinerRpc) {
        await tx.run(
          `SELECT complete_payment_webhook_event(?, ?, ?, ?)`,
          ['razorpay', eventId, finalStatus, failureError?.message ?? null],
        );
      } else {
        await tx.run(
          `UPDATE payment_webhook_events SET status = ?, processed_at = NOW() WHERE provider = 'razorpay' AND event_id = ?`,
          [finalStatus, eventId],
        );
      }
    },
  );

  if (failureError) {
    throw failureError;
  }

  return { ok: true, deduplicated, eventId, order: handledOrder };
}
