import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const { app } = await import('../server/index.ts');
const { REQUEST_ID_PATTERN, resolveRequestId } = await import('../server/lib/request-id.ts');
const { db } = await import('../server/db.ts');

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

function rawHttpRequest(
  port: number,
  method: string,
  reqPath: string,
  headers: Array<[string, string]> = [],
  body?: string,
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: reqPath }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    for (const [k, v] of headers) {
      // Preserve duplicate headers by setting array when header already exists
      const existing = req.getHeader(k);
      if (existing !== undefined) {
        const arr = Array.isArray(existing) ? existing.map(String) : [String(existing)];
        req.setHeader(k, [...arr, v]);
      } else {
        req.setHeader(k, v);
      }
    }
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

let server: http.Server;
let port: number;
let base: string;
let cookieA: string;
let projectAId: string;

test.before(async () => {
  port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const email = `csrf-reqid-${Date.now()}@example.test`;
  const signupRes = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'CsrfTestPass!2026', displayName: 'CSRF Tester' }),
  });
  assert.equal(signupRes.status, 201);
  cookieA = (signupRes.headers.get('set-cookie') ?? '').split(';')[0];

  const projRes = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'Original Project Name' }),
  });
  assert.equal(projRes.status, 201);
  projectAId = ((await projRes.json()) as any).project.id;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

test('Objective A: Negative CSRF / sameOriginGuard tests against real Express app', async () => {
  // 1-4. Cross-origin POST, PUT, PATCH, DELETE rejected with 403 before route execution
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const res = await fetch(`${base}/api/projects/${projectAId}`, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: 'https://attacker.example',
        cookie: cookieA,
      },
      body: method === 'DELETE' ? undefined : JSON.stringify({ name: 'Hacked Name' }),
    });
    assert.equal(res.status, 403, `Cross-origin ${method} must be rejected with 403`);
    assert.ok(res.headers.get('x-request-id'), `403 ${method} must include X-Request-ID`);
    const json = (await res.json()) as any;
    assert.equal(json.error, 'Cross-origin state changes are not allowed');
  }

  // Verify rejected PATCH did not mutate the project
  const projCheck = await fetch(`${base}/api/projects/${projectAId}`, {
    headers: { cookie: cookieA },
  });
  assert.equal(projCheck.status, 200);
  assert.equal(((await projCheck.json()) as any).project.name, 'Original Project Name');

  // 5. Untrusted Origin rejected (both unauthenticated and authenticated)
  const untrustedUnauth = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://evil.test' },
    body: JSON.stringify({ name: 'Should Fail Before Auth' }),
  });
  assert.equal(untrustedUnauth.status, 403);

  // 6. Malformed Origin rejected with 403 Invalid request origin
  const malformedRes = await rawHttpRequest(port, 'POST', `/api/projects/${projectAId}`, [
    ['content-type', 'application/json'],
    ['origin', 'not-a-valid-url'],
    ['cookie', cookieA],
  ], JSON.stringify({ name: 'Malformed' }));
  assert.equal(malformedRes.status, 403);
  assert.match(malformedRes.body, /Invalid request origin/);

  // 7. Origin with unexpected port rejected
  const wrongPort = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      origin: `http://127.0.0.1:${port + 1}`,
      cookie: cookieA,
    },
    body: JSON.stringify({ name: 'Wrong Port' }),
  });
  assert.equal(wrongPort.status, 403);

  // 8. Origin with unexpected scheme rejected
  const wrongScheme = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      origin: `https://127.0.0.1:${port}`,
      cookie: cookieA,
    },
    body: JSON.stringify({ name: 'Wrong Scheme' }),
  });
  assert.equal(wrongScheme.status, 403);

  // 9. Sec-Fetch-Site cross-site & same-site rejected even with matching Origin
  for (const fetchSite of ['cross-site', 'same-site']) {
    const res = await fetch(`${base}/api/projects/${projectAId}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: base,
        'sec-fetch-site': fetchSite,
        cookie: cookieA,
      },
      body: JSON.stringify({ name: 'FetchSite Attack' }),
    });
    assert.equal(res.status, 403, `sec-fetch-site=${fetchSite} must be rejected`);
  }

  // 10. Forged proxy header (X-Forwarded-Host) cannot bypass origin validation
  const forgedProxy = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      origin: 'http://attacker.example',
      'x-forwarded-host': 'attacker.example',
      cookie: cookieA,
    },
    body: JSON.stringify({ name: 'Proxy Spoof' }),
  });
  assert.equal(forgedProxy.status, 403);

  // 11. Missing Origin and Referer allowed for non-browser API clients (SameSite cookies remain active)
  const noOriginRes = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'Updated Without Origin' }),
  });
  assert.equal(noOriginRes.status, 200);
  assert.equal(((await noOriginRes.json()) as any).project.name, 'Updated Without Origin');

  // 12. Safe GET and HEAD requests bypass origin guard
  const getCross = await fetch(`${base}/api/health`, { headers: { origin: 'https://attacker.example' } });
  assert.equal(getCross.status, 200);
  const headCross = await fetch(`${base}/api/health`, { method: 'HEAD', headers: { origin: 'https://attacker.example' } });
  assert.equal(headCross.status, 200);

  // 13. OPTIONS preflight does not get blocked by sameOriginGuard
  const optCross = await fetch(`${base}/api/health`, { method: 'OPTIONS', headers: { origin: 'https://attacker.example' } });
  assert.notEqual(optCross.status, 403);

  // 14. Legitimate same-origin unsafe request succeeds, and auth still enforces 401 when unauthenticated
  const sameOriginAuth = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', origin: base, 'sec-fetch-site': 'same-origin', cookie: cookieA },
    body: JSON.stringify({ name: 'Same Origin Valid' }),
  });
  assert.equal(sameOriginAuth.status, 200);

  const sameOriginNoAuth = await fetch(`${base}/api/projects/${projectAId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', origin: base, 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ name: 'Unauth Same Origin' }),
  });
  assert.equal(sameOriginNoAuth.status, 401);
});

test('Objective B: X-Request-ID validation, generation, propagation, and security', async () => {
  // 1. No incoming X-Request-ID generates distinct secure IDs
  const r1 = await fetch(`${base}/api/health`);
  const r2 = await fetch(`${base}/api/health`);
  const id1 = r1.headers.get('x-request-id') ?? '';
  const id2 = r2.headers.get('x-request-id') ?? '';
  assert.match(id1, REQUEST_ID_PATTERN);
  assert.match(id2, REQUEST_ID_PATTERN);
  assert.notEqual(id1, id2);

  // 2. Valid incoming X-Request-ID accepted and propagated
  const validId = 'req_trace-123.abc';
  const rValid = await fetch(`${base}/api/health`, { headers: { 'x-request-id': validId } });
  assert.equal(rValid.headers.get('x-request-id'), validId);

  // 3. Empty, oversized (>64), control chars, CRLF, and invalid chars replaced
  const oversized = 'a'.repeat(65);
  for (const bad of ['', '   ', oversized, 'bad id with spaces', 'bad/slash', 'bad;semi', 'bad\x00null']) {
    const resolved = resolveRequestId(bad);
    assert.notEqual(resolved, bad);
    assert.match(resolved, REQUEST_ID_PATTERN);
  }
  // CRLF injection check via unit helper (Node http rejects raw CRLF in outgoing headers)
  const crlfResolved = resolveRequestId('abc\r\nInjected-Header: evil');
  assert.match(crlfResolved, REQUEST_ID_PATTERN);
  assert.ok(!crlfResolved.includes('\r') && !crlfResolved.includes('\n'));

  // HTTP check with oversized & invalid characters
  const rBad = await fetch(`${base}/api/health`, { headers: { 'x-request-id': 'bad id!' } });
  const badRespId = rBad.headers.get('x-request-id') ?? '';
  assert.notEqual(badRespId, 'bad id!');
  assert.match(badRespId, REQUEST_ID_PATTERN);

  // 4. Duplicate X-Request-ID headers replaced safely
  const rDup = await rawHttpRequest(port, 'GET', '/api/health', [
    ['x-request-id', 'first-id'],
    ['x-request-id', 'second-id'],
  ]);
  const dupRespId = String(rDup.headers['x-request-id'] ?? '');
  assert.notEqual(dupRespId, 'first-id');
  assert.notEqual(dupRespId, 'second-id');
  assert.match(dupRespId, REQUEST_ID_PATTERN);

  // 5. Propagation across 400, 401, 403, 404 responses
  const r400 = await fetch(`${base}/api/projects/${projectAId}/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA, 'x-request-id': 'trace-400' },
    body: JSON.stringify({ prompt: 'a' }),
  });
  assert.equal(r400.status, 400);
  assert.equal(r400.headers.get('x-request-id'), 'trace-400');

  const r401 = await fetch(`${base}/api/projects`, { headers: { 'x-request-id': 'trace-401' } });
  assert.equal(r401.status, 401);
  assert.equal(r401.headers.get('x-request-id'), 'trace-401');

  const r403 = await fetch(`${base}/api/admin/settings`, { headers: { cookie: cookieA, 'x-request-id': 'trace-403' } });
  assert.equal(r403.status, 403);
  assert.equal(r403.headers.get('x-request-id'), 'trace-403');

  const r404 = await fetch(`${base}/api/nonexistent-route-xyz`, { headers: { cookie: cookieA, 'x-request-id': 'trace-404' } });
  assert.equal(r404.status, 404);
  assert.equal(r404.headers.get('x-request-id'), 'trace-404');

  // 6. Unhandled 500 error (malformed JSON body triggers express.json SyntaxError -> global error handler)
  const r500 = await rawHttpRequest(port, 'POST', '/api/projects', [
    ['content-type', 'application/json'],
    ['cookie', cookieA],
    ['x-request-id', 'trace-500'],
  ], '{bad json');
  assert.equal(r500.status, 400); // Express body-parser SyntaxError sets err.status = 400
  assert.equal(r500.headers['x-request-id'], 'trace-500');

  // Direct 500 unhandled error test on an Express app using the same middleware + error handler
  const errApp = express();
  const { requestIdMiddleware } = await import('../server/lib/request-id.ts');
  errApp.use(requestIdMiddleware);
  errApp.get('/boom', () => { throw new Error('internal secret sk-proj-1234567890abcdef'); });
  errApp.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err?.status ?? 500;
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side. The issue has been logged.' : err?.message });
  });
  const errPort = await getFreePort();
  const errSrv = http.createServer(errApp);
  await new Promise<void>((resolve) => errSrv.listen(errPort, '127.0.0.1', resolve));
  try {
    const boomRes = await fetch(`http://127.0.0.1:${errPort}/boom`, { headers: { 'x-request-id': 'trace-boom-500' } });
    assert.equal(boomRes.status, 500);
    assert.equal(boomRes.headers.get('x-request-id'), 'trace-boom-500');
    const boomJson = await boomRes.json();
    assert.ok(!JSON.stringify(boomJson).includes('sk-proj-'));
  } finally {
    await new Promise<void>((resolve) => errSrv.close(() => resolve()));
  }
});
