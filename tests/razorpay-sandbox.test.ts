import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const TEST_KEY_ID = 'rzp_test_framora_sandbox_001';
const TEST_KEY_SECRET = 'rzp_test_secret_framora_2026_abc';
const TEST_WEBHOOK_SECRET = 'rzp_webhook_secret_framora_2026_xyz';

let mockDelayMs = 0;
let mockFailStatus = 0;
let mockSeq = 1;

const mockRzpServer = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/v1/orders') {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      setTimeout(() => {
        if (mockFailStatus > 0) {
          res.writeHead(mockFailStatus, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { description: 'Mock provider error' } }));
          return;
        }
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: `order_rzp_${mockSeq++}`,
          amount: body.amount,
          currency: body.currency,
          status: 'created',
        }));
      }, mockDelayMs);
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo;
      srv.close(() => resolve(addr.port));
    });
  });
}

let apiServer: http.Server;
let apiBase: string;
let rzpBase: string;
let cookieA: string;
let cookieB: string;
let userAId: string;

test.before(async () => {
  const rzpPort = await getFreePort();
  await new Promise<void>((resolve) => mockRzpServer.listen(rzpPort, '127.0.0.1', resolve));
  rzpBase = `http://127.0.0.1:${rzpPort}/v1`;

  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  process.env.RAZORPAY_API_BASE_URL = rzpBase;
  process.env.RAZORPAY_TIMEOUT_MS = '300';

  const { app } = await import('../server/index.ts');
  const apiPort = await getFreePort();
  apiBase = `http://127.0.0.1:${apiPort}`;
  apiServer = http.createServer(app);
  await new Promise<void>((resolve) => apiServer.listen(apiPort, '127.0.0.1', resolve));

  const sA = await fetch(`${apiBase}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `rzp-a-${Date.now()}@example.test`, password: 'RzpPass!2026', displayName: 'Rzp A' }),
  });
  cookieA = (sA.headers.get('set-cookie') ?? '').split(';')[0];
  userAId = ((await sA.json()) as any).user.id;

  const sB = await fetch(`${apiBase}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `rzp-b-${Date.now()}@example.test`, password: 'RzpPass!2026', displayName: 'Rzp B' }),
  });
  cookieB = (sB.headers.get('set-cookie') ?? '').split(';')[0];
});

test.after(async () => {
  const { db } = await import('../server/db.ts');
  await new Promise<void>((resolve) => apiServer.close(() => resolve()));
  await new Promise<void>((resolve) => mockRzpServer.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

function signPayment(orderId: string, paymentId: string): string {
  return crypto.createHmac('sha256', TEST_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(rawBody: string): string {
  return crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(rawBody).digest('hex');
}

test('Razorpay sandbox: valid payment, duplicate webhook, checkout verify, and live-key block', async () => {
  const { getRazorpayConfig } = await import('../server/lib/payments/razorpay.ts');
  const { db } = await import('../server/db.ts');

  // Live keys strictly prohibited
  assert.throws(
    () => getRazorpayConfig({ NODE_ENV: 'test', RAZORPAY_KEY_ID: 'rzp_live_123', RAZORPAY_KEY_SECRET: 'sec' } as any),
    /prohibited/,
  );

  // 1. Create server-side order
  const ordRes = await fetch(`${apiBase}/api/billing/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ packId: 'sandbox_starter_100', idempotencyKey: `ord-valid-${Date.now()}` }),
  });
  assert.equal(ordRes.status, 201);
  const ordJson = (await ordRes.json()) as any;
  const providerOrderId = ordJson.order.provider_order_id;
  assert.equal(ordJson.order.amount_minor, 49900);

  // 2. Wrong user cannot verify callback for User A's order
  const payId = `pay_valid_${Date.now()}`;
  const wrongUser = await fetch(`${apiBase}/api/billing/checkout/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieB },
    body: JSON.stringify({
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: payId,
      razorpay_signature: signPayment(providerOrderId, payId),
    }),
  });
  assert.equal(wrongUser.status, 404);

  // 3. Invalid signature rejected
  const forgedCb = await fetch(`${apiBase}/api/billing/checkout/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: payId,
      razorpay_signature: '0'.repeat(64),
    }),
  });
  assert.equal(forgedCb.status, 400);

  // 4. Valid checkout callback grants 100 credits once
  const validCb = await fetch(`${apiBase}/api/billing/checkout/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: payId,
      razorpay_signature: signPayment(providerOrderId, payId),
    }),
  });
  assert.equal(validCb.status, 200);
  const acc1 = db.prepare('SELECT available_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(acc1.available_balance, 100);

  // 5. Delayed / duplicate webhook for same order does NOT double-grant credits
  const rawEvt = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: payId, order_id: providerOrderId, amount: 49900, currency: 'INR' } } },
  });
  const wh1 = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(rawEvt), 'x-razorpay-event-id': `evt_${Date.now()}` },
    body: rawEvt,
  });
  assert.equal(wh1.status, 200);
  const wh1Json = (await wh1.json()) as any;
  assert.equal(wh1Json.deduplicated, true);
  const acc2 = db.prepare('SELECT available_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(acc2.available_balance, 100);

  // 6. Refund webhook marks order refunded
  const rawRef = JSON.stringify({
    event: 'refund.processed',
    payload: { refund: { entity: { id: `rfnd_${Date.now()}`, payment_id: payId } } },
  });
  const whRef = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(rawRef), 'x-razorpay-event-id': `evt_ref_${Date.now()}` },
    body: rawRef,
  });
  assert.equal(whRef.status, 200);
  const ordAfterRef = db.prepare('SELECT status FROM payment_orders WHERE provider_order_id = ?').get(providerOrderId) as any;
  assert.equal(ordAfterRef.status, 'refunded');
});

test('Razorpay sandbox: webhook invalid sig, amount/currency mismatch, payment.failed, timeout & retry', async () => {
  // 1. Invalid webhook signature
  const rawBad = JSON.stringify({ event: 'payment.captured', payload: {} });
  const badWh = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'bad_sig' },
    body: rawBad,
  });
  assert.equal(badWh.status, 400);

  // 2. Provider timeout -> 504, then retry succeeds
  mockDelayMs = 500;
  const idk = `ord-retry-${Date.now()}`;
  const timedOut = await fetch(`${apiBase}/api/billing/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ packId: 'sandbox_starter_100', idempotencyKey: idk }),
  });
  assert.equal(timedOut.status, 504);

  mockDelayMs = 0;
  const retryOk = await fetch(`${apiBase}/api/billing/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ packId: 'sandbox_starter_100', idempotencyKey: idk }),
  });
  assert.equal(retryOk.status, 201);
  const ord2Id = ((await retryOk.json()) as any).order.provider_order_id;

  // 3. Amount mismatch & currency mismatch rejected
  const rawAmtMismatch = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_amt_${Date.now()}`, order_id: ord2Id, amount: 100, currency: 'INR' } } },
  });
  const whAmt = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(rawAmtMismatch), 'x-razorpay-event-id': `evt_amt_${Date.now()}` },
    body: rawAmtMismatch,
  });
  assert.equal(whAmt.status, 400);

  const rawCurMismatch = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_cur_${Date.now()}`, order_id: ord2Id, amount: 49900, currency: 'USD' } } },
  });
  const whCur = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(rawCurMismatch), 'x-razorpay-event-id': `evt_cur_${Date.now()}` },
    body: rawCurMismatch,
  });
  assert.equal(whCur.status, 400);

  // 4. payment.failed marks order failed without granting credits
  const rawFail = JSON.stringify({
    event: 'payment.failed',
    payload: { payment: { entity: { id: `pay_fail_${Date.now()}`, order_id: ord2Id } } },
  });
  const whFail = await fetch(`${apiBase}/api/billing/webhooks/razorpay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signWebhook(rawFail), 'x-razorpay-event-id': `evt_fail_${Date.now()}` },
    body: rawFail,
  });
  assert.equal(whFail.status, 200);
  const { db } = await import('../server/db.ts');
  const ordFailed = db.prepare('SELECT status FROM payment_orders WHERE provider_order_id = ?').get(ord2Id) as any;
  assert.equal(ordFailed.status, 'failed');
});
