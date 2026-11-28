import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const { app } = await import('../server/index.ts');
const { db } = await import('../server/db.ts');
const { createApiRateLimiter } = await import('../server/lib/rate-limiter.ts');
const { scanBufferForMalware } = await import('../server/lib/malware-scanner.ts');
const { grantCredits, reserveCredits, settleReservation, expireStaleReservations } = await import('../server/lib/credits.ts');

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

let server: http.Server;
let base: string;

test.before(async () => {
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

test('Journey A & F: Account lifecycle, session revocation, and admin RBAC boundary', async () => {
  const email = `e2e-a-${Date.now()}@example.test`;
  const signup = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'LaunchPass!2026', displayName: 'Journey User' }),
  });
  assert.equal(signup.status, 201);
  const cookie = (signup.headers.get('set-cookie') ?? '').split(';')[0];

  const me1 = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
  assert.equal(me1.status, 200);

  // Ordinary user blocked from admin endpoints
  const adminDenied = await fetch(`${base}/api/admin/settings`, { headers: { cookie } });
  assert.equal(adminDenied.status, 403);

  // Logout revokes session
  const signout = await fetch(`${base}/api/auth/signout`, { method: 'POST', headers: { cookie } });
  assert.equal(signout.status, 200);
  const meAfter = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
  assert.equal(meAfter.status, 401);

  // Re-login succeeds
  const signin = await fetch(`${base}/api/auth/signin`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'LaunchPass!2026' }),
  });
  assert.equal(signin.status, 200);
});

test('Journey B & C: Project CRUD, cross-tenant denial, and AI chat persistence', async () => {
  const email1 = `e2e-b1-${Date.now()}@example.test`;
  const email2 = `e2e-b2-${Date.now()}@example.test`;
  const s1 = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: email1, password: 'LaunchPass!2026', displayName: 'U1' }),
  });
  const s2 = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: email2, password: 'LaunchPass!2026', displayName: 'U2' }),
  });
  const c1 = (s1.headers.get('set-cookie') ?? '').split(';')[0];
  const c2 = (s2.headers.get('set-cookie') ?? '').split(';')[0];

  const create = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: c1 },
    body: JSON.stringify({ title: 'Launch E2E Project', format: 'short', aspectRatio: '16:9' }),
  });
  assert.equal(create.status, 201);
  const created = (await create.json()) as any;
  const projectId = created.project.id;
  const convId = created.project.defaultConversationId;

  // Edit & reload
  const patch = await fetch(`${base}/api/projects/${projectId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: c1 },
    body: JSON.stringify({ title: 'Launch E2E Updated' }),
  });
  assert.equal(patch.status, 200);

  const get1 = await fetch(`${base}/api/projects/${projectId}`, { headers: { cookie: c1 } });
  assert.equal(get1.status, 200);
  assert.equal(((await get1.json()) as any).project.title, 'Launch E2E Updated');

  // Cross-tenant denial
  const getCross = await fetch(`${base}/api/projects/${projectId}`, { headers: { cookie: c2 } });
  assert.equal(getCross.status, 404);

  // Chat operation
  const msg = await fetch(`${base}/api/conversations/${convId}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: c1 },
    body: JSON.stringify({ content: 'Create a 3-scene explainer about solar energy' }),
  });
  assert.equal(msg.status, 201);
  const msgJson = (await msg.json()) as any;
  assert.ok(msgJson.assistantMessage?.id);
});

test('Journey E: Failure recovery (Redis outage, AV unavailable in prod, credit expiry/settlement race)', async () => {
  // 1. Production rate limiter fails closed without REDIS_URL
  assert.throws(
    () => createApiRateLimiter({ NODE_ENV: 'production' } as any),
    /REDIS_URL/,
  );

  // 2. Malware scanner unavailable in production fails closed (scan_failed)
  const avCheck = scanBufferForMalware(Buffer.from('clean'), 'a.txt', {
    NODE_ENV: 'production',
    CLAMSCAN_PATH: 'nonexistent_clamscan_binary_xyz',
  } as any);
  assert.equal(avCheck.status, 'scan_failed');

  // 3. Credit expiry & duplicate settlement race
  const uidRace = `usr_race_${Date.now()}`;
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, created_at)
     VALUES (?, ?, 'h', 'Race', 'user', 1, ?)`,
  ).run(uidRace, `race-${Date.now()}@example.test`, new Date().toISOString());
  await grantCredits({ userId: uidRace, credits: 20, lotType: 'grant', idempotencyKey: `race-g-${Date.now()}` });

  const r1 = await reserveCredits({
    userId: uidRace,
    operationType: 'render',
    operationId: 'op-r1',
    credits: 8,
    idempotencyKey: `race-r1-${Date.now()}`,
    ttlSeconds: -5,
  });
  // Concurrent duplicate reservation with same key deduplicates
  const r1Dup = await reserveCredits({
    userId: uidRace,
    operationType: 'render',
    operationId: 'op-r1',
    credits: 8,
    idempotencyKey: r1.reservation!.idempotency_key,
  });
  assert.equal(r1Dup.deduplicated, true);

  const expired = await expireStaleReservations();
  assert.ok(expired >= 1);
  await assert.rejects(
    () => settleReservation({ reservationId: r1.reservation!.id, userId: uidRace, idempotencyKey: `race-s-${Date.now()}` }),
    /Cannot settle reservation in status released/,
  );
});
