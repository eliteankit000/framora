import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';

const origCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-tenant-sec-'));
fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
process.chdir(tempDir);
process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const keyFilePath = path.join(tempDir, 'mfa_keys.json');
fs.writeFileSync(keyFilePath, JSON.stringify({
  activeVersion: '2026-v1',
  keys: { '2026-v1': crypto.randomBytes(32).toString('hex') },
}), 'utf8');
process.env.MFA_KEY_PATH = keyFilePath;

const { db, uid, now } = await import('../server/db.ts');
const { attachUser, hashPassword, totpCode } = await import('../server/lib/auth.ts');
const { sameOriginGuard } = await import('../server/lib/origin-guard.ts');
const { authRouter } = await import('../server/routes/auth.ts');
const { projectsRouter } = await import('../server/routes/projects.ts');
const { conversationsRouter } = await import('../server/routes/conversations.ts');
const { messagesRouter } = await import('../server/routes/messages.ts');
const { plansRouter } = await import('../server/routes/plans.ts');
const { dnaRouter } = await import('../server/routes/dna.ts');
const { referencesRouter } = await import('../server/routes/references.ts');
const { storageRouter } = await import('../server/routes/storage.ts');
const { renderRouter } = await import('../server/routes/render.ts');
const { stylesRouter, adminRouter } = await import('../server/routes/styles.ts');
const { publicStylesRouter } = await import('../server/routes/public-styles.ts');

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(attachUser);
app.use('/api', sameOriginGuard);
app.use('/api/auth', authRouter);
app.use('/api', publicStylesRouter);
app.use('/api', projectsRouter);
app.use('/api', conversationsRouter);
app.use('/api', messagesRouter);
app.use('/api', plansRouter);
app.use('/api', dnaRouter);
app.use('/api', referencesRouter);
app.use('/api', storageRouter);
app.use('/api', stylesRouter);
app.use('/api/admin', adminRouter);
app.use('/api', renderRouter);

let baseUrl = '';
let server: ReturnType<typeof app.listen>;

async function call(method: string, route: string, body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({})) as any;
  const setCookie = res.headers.get('set-cookie')?.split(';')[0];
  return { status: res.status, json, cookie: setCookie };
}

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  try {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  } finally {
    db.close();
    process.chdir(origCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Cross-tenant isolation (User A vs User B), admin private-asset boundary, upload MIME guard, and B-01/B-02', async () => {
  const pw = 'TenantIsolation!2026';
  const userA = await call('POST', '/api/auth/signup', { email: 'user-a@example.test', password: pw, displayName: 'User A' });
  const userB = await call('POST', '/api/auth/signup', { email: 'user-b@example.test', password: pw, displayName: 'User B' });
  assert.equal(userA.status, 201);
  assert.equal(userB.status, 201);
  const cookieA = userA.cookie!;
  const cookieB = userB.cookie!;

  // Create User A project + conversation
  const projA = await call('POST', '/api/projects', { title: 'User A Secret Project' }, cookieA);
  assert.equal(projA.status, 201);
  const projectAId = projA.json.project.id as string;

  const convsA = await call('GET', `/api/projects/${projectAId}/conversations`, undefined, cookieA);
  assert.equal(convsA.status, 200);
  const convAId = convsA.json.conversations[0].id as string;

  // Create User A DNA collection + transcript
  const dnaA = await call('POST', '/api/dna/collections', { name: 'User A DNA' }, cookieA);
  assert.equal(dnaA.status, 201);
  const dnaAId = dnaA.json.collection.id as string;

  // User A uploads a valid PNG asset
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const formValid = new FormData();
  formValid.append('projectId', projectAId);
  formValid.append('conversationId', convAId);
  formValid.append('kind', 'reference_image');
  formValid.append('file', new Blob([pngBytes], { type: 'image/png' }), 'a-ref.png');
  const upA = await fetch(`${baseUrl}/api/storage/upload`, { method: 'POST', headers: { cookie: cookieA }, body: formValid });
  assert.equal(upA.status, 201);
  const assetAId = ((await upA.json()) as any).asset.id as string;

  // User B creates own reference profile
  const refB = await call('POST', '/api/reference-profiles', { name: 'B Profile', rightsConfirmed: true }, cookieB);
  assert.equal(refB.status, 201);
  const refBId = refB.json.profile.id as string;

  // --- Cross-tenant denial matrix (User B -> User A) ---
  assert.equal((await call('GET', `/api/projects/${projectAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('PATCH', `/api/projects/${projectAId}`, { title: 'Hijacked' }, cookieB)).status, 404);
  assert.equal((await call('DELETE', `/api/projects/${projectAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/projects/${projectAId}/conversations`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/conversations/${convAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('PATCH', `/api/conversations/${convAId}`, { title: 'Hijacked' }, cookieB)).status, 404);
  assert.equal((await call('DELETE', `/api/conversations/${convAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/conversations/${convAId}/messages`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/conversations/${convAId}/plans/latest`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/dna/collections/${dnaAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('DELETE', `/api/dna/collections/${dnaAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/dna/collections/${dnaAId}/export`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/storage/assets/${assetAId}`, undefined, cookieB)).status, 404);
  assert.equal((await call('GET', `/api/storage/download/${assetAId}`, undefined, cookieB)).status, 404);

  // User B cannot attach User A's projectId/conversationId via upload-intent or upload
  assert.equal((await call('POST', '/api/storage/upload-intent', {
    filename: 'x.png', size: 100, kind: 'reference_image', projectId: projectAId,
  }, cookieB)).status, 404);
  assert.equal((await call('POST', '/api/storage/upload-intent', {
    filename: 'x.png', size: 100, kind: 'reference_image', conversationId: convAId,
  }, cookieB)).status, 404);

  const formCross = new FormData();
  formCross.append('projectId', projectAId);
  formCross.append('kind', 'reference_image');
  formCross.append('file', new Blob([pngBytes], { type: 'image/png' }), 'b.png');
  const crossUp = await fetch(`${baseUrl}/api/storage/upload`, { method: 'POST', headers: { cookie: cookieB }, body: formCross });
  assert.equal(crossUp.status, 404);

  // B-02: User B cannot attach User A's assetId to reference profile (POST or PATCH)
  assert.equal((await call('POST', '/api/reference-profiles', {
    name: 'Steal Ref', rightsConfirmed: true, sourceAssetIds: [assetAId],
  }, cookieB)).status, 404);
  assert.equal((await call('PATCH', `/api/reference-profiles/${refBId}`, {
    sourceAssetIds: [assetAId],
  }, cookieB)).status, 404);

  // Upload MIME guard: reject HTML/XSS payload disguised or sent directly
  const formHtml = new FormData();
  formHtml.append('kind', 'other');
  formHtml.append('file', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'xss.html');
  const htmlUp = await fetch(`${baseUrl}/api/storage/upload`, { method: 'POST', headers: { cookie: cookieB }, body: formHtml });
  assert.equal(htmlUp.status, 400);

  // RBAC: ordinary user cannot access admin routes
  assert.equal((await call('GET', '/api/admin/overview', undefined, cookieB)).status, 403);
  assert.equal((await call('GET', '/api/admin/users', undefined, cookieB)).status, 403);
  assert.equal((await call('GET', '/api/admin/audit-logs', undefined, cookieB)).status, 403);

  // Admin setup (with encrypted MFA)
  const adminId = uid('usr');
  const adminEmail = 'sec-admin@example.test';
  const { MfaCryptoService } = await import('../server/lib/security/mfa-crypto.ts');
  const { MountedSecretKeyProvider } = await import('../server/lib/security/key-provider.ts');
  const secret = 'JBSWY3DPEHPK3PXP';
  const env = await new MfaCryptoService(new MountedSecretKeyProvider(keyFilePath)).encrypt(adminId, secret);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, mfa_enabled, email_verified, status, created_at)
     VALUES (?, ?, ?, 'Sec Admin', 'admin', TRUE, TRUE, 'active', ?)`,
  ).run(adminId, adminEmail, hashPassword(pw), now());
  db.prepare(
    `INSERT INTO mfa_credentials (id, user_id, state, encrypted_secret, created_at, activated_at)
     VALUES (?, ?, 'active', ?, ?, ?)`,
  ).run(uid('mfa'), adminId, JSON.stringify(env), now(), now());

  const adminLogin = await call('POST', '/api/auth/signin', { email: adminEmail, password: pw, mfaCode: totpCode(secret) });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.cookie!;

  // Admin CANNOT casually read/download User A's private asset
  assert.equal((await call('GET', `/api/storage/assets/${assetAId}`, undefined, adminCookie)).status, 404);
  assert.equal((await call('GET', `/api/storage/download/${assetAId}`, undefined, adminCookie)).status, 404);

  // B-01: Unverified style cannot be published or exposed in public catalog
  const styleId = uid('sty');
  db.prepare(
    `INSERT INTO animation_styles (id, name, slug, category, description, status, version, ratios, resolutions, created_at, updated_at)
     VALUES (?, 'Unverified Style', 'unverified-style', 'kinetic', 'desc', 'draft', 1, '["9:16"]', '["720x1280"]', ?, ?)`,
  ).run(styleId, now(), now());
  const pubRes = await call('POST', `/api/admin/styles/${styleId}/publish`, {}, adminCookie);
  assert.notEqual(pubRes.status, 200);
  assert.equal((await call('GET', `/api/animation-styles/${styleId}`, undefined, cookieA)).status, 404);
});
