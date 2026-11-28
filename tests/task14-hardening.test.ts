import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const { app } = await import('../server/index.ts');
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

let server: http.Server;
let base: string;
let cookieA: string;
let projectId: string;

test.before(async () => {
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const email = `hardening-${Date.now()}@example.test`;
  const signup = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'HardeningPass!2026', displayName: 'Hardener' }),
  });
  assert.equal(signup.status, 201);
  cookieA = (signup.headers.get('set-cookie') ?? '').split(';')[0];

  const proj = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'Normal Project Alpha' }),
  });
  assert.equal(proj.status, 201);
  projectId = ((await proj.json()) as any).project.id;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

test('DNA routes handle PGlite JSONB objects safely without JSON.parse crashes', async () => {
  const createColl = await fetch(`${base}/api/dna/collections`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'JSONB Test Collection' }),
  });
  assert.equal(createColl.status, 201);
  const collId = ((await createColl.json()) as any).collection.id;

  const addTrn = await fetch(`${base}/api/dna/collections/${collId}/transcripts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({
      title: 'Hook Analysis Sample',
      content: 'Most people get this completely wrong in the first three seconds of their video. Here is the exact pattern that keeps viewers watching until the end.',
      performance: 'high',
    }),
  });
  assert.equal(addTrn.status, 201);

  const analyze = await fetch(`${base}/api/dna/collections/${collId}/analyze`, {
    method: 'POST',
    headers: { cookie: cookieA },
  });
  assert.equal(analyze.status, 200);
  const analyzeJson = (await analyze.json()) as any;
  assert.ok(Array.isArray(analyzeJson.findings));

  const getColl = await fetch(`${base}/api/dna/collections/${collId}`, {
    headers: { cookie: cookieA },
  });
  assert.equal(getColl.status, 200);

  const exportJson = await fetch(`${base}/api/dna/collections/${collId}/export`, {
    headers: { cookie: cookieA },
  });
  assert.equal(exportJson.status, 200);
});

test('Search escapes LIKE wildcards (% and _) so arbitrary rows are not matched', async () => {
  const wildcardSearch = await fetch(`${base}/api/search?q=${encodeURIComponent('%')}`, {
    headers: { cookie: cookieA },
  });
  assert.equal(wildcardSearch.status, 200);
  const data = (await wildcardSearch.json()) as any;
  assert.equal(data.projects.length, 0);

  const exactSearch = await fetch(`${base}/api/search?q=${encodeURIComponent('Alpha')}`, {
    headers: { cookie: cookieA },
  });
  assert.equal(exactSearch.status, 200);
  const exactData = (await exactSearch.json()) as any;
  assert.ok(exactData.projects.some((p: any) => p.id === projectId));
});
