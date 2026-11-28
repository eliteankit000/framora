import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';

const origCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-auth-tok-'));
fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
process.chdir(tempDir);
process.env.NODE_ENV = 'test';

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

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachUser);
app.use('/api', sameOriginGuard);
app.use('/api/auth', authRouter);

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

test('Email verification & password reset tokens: fail-closed delivery, purpose-binding, single-use, and epoch revocation', async () => {
  const email = `tok-${crypto.randomBytes(4).toString('hex')}@example.test`;
  const password = 'TokenPassword!2026';
  const s = await call('POST', '/api/auth/signup', { email, password, displayName: 'Token User' });
  assert.equal(s.status, 201);
  const userId = s.json.user.id as string;

  // Fail closed when EMAIL_PROVIDER is unconfigured
  delete process.env.EMAIL_PROVIDER;
  assert.equal((await call('POST', '/api/auth/verify-email/request', {}, s.cookie)).status, 503);
  assert.equal((await call('POST', '/api/auth/password-reset/request', { email })).status, 503);

  // Configure test email provider
  process.env.EMAIL_PROVIDER = 'test-sink';
  assert.equal((await call('POST', '/api/auth/verify-email/request', {}, s.cookie)).status, 200);
  // Anti-enumeration on unknown email
  assert.equal((await call('POST', '/api/auth/password-reset/request', { email: 'nonexistent@example.test' })).status, 200);

  // Issue known synthetic email_verify and password_reset tokens to test confirmation & purpose binding
  const verifyRaw = crypto.randomBytes(32).toString('base64url');
  const verifyHash = crypto.createHash('sha256').update(`framora-token:email_verify:${verifyRaw}`).digest('hex');
  db.prepare(`INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at) VALUES (?, ?, 'email_verify', ?, ?, ?)`)
    .run(uid('tok'), userId, verifyHash, new Date(Date.now() + 60_000).toISOString(), now());

  // Purpose binding: email_verify token rejected by password-reset/confirm
  assert.equal((await call('POST', '/api/auth/password-reset/confirm', { token: verifyRaw, newPassword: 'NewPassword!2026' })).status, 400);

  // Confirm email verification succeeds once, then replay fails
  assert.equal((await call('POST', '/api/auth/verify-email/confirm', { token: verifyRaw })).status, 200);
  assert.equal((await call('POST', '/api/auth/verify-email/confirm', { token: verifyRaw })).status, 400);
  const me = await call('GET', '/api/auth/me', undefined, s.cookie);
  assert.equal(me.json.user.emailVerified, true);

  // Password reset token revokes existing session
  const resetRaw = crypto.randomBytes(32).toString('base64url');
  const resetHash = crypto.createHash('sha256').update(`framora-token:password_reset:${resetRaw}`).digest('hex');
  db.prepare(`INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at) VALUES (?, ?, 'password_reset', ?, ?, ?)`)
    .run(uid('tok'), userId, resetHash, new Date(Date.now() + 60_000).toISOString(), now());

  assert.equal((await call('POST', '/api/auth/password-reset/confirm', { token: resetRaw, newPassword: 'NewPassword!2026' })).status, 200);
  // Replay fails
  assert.equal((await call('POST', '/api/auth/password-reset/confirm', { token: resetRaw, newPassword: 'NewPassword!2026' })).status, 400);
  // Prior session invalidated by security_epoch bump
  assert.equal((await call('GET', '/api/auth/me', undefined, s.cookie)).status, 401);
});

test('Break-glass admin recovery requires fresh encrypted MFA before reactivation and prevents token replay', async () => {
  const adminId = uid('usr');
  const adminEmail = `bg-admin-${crypto.randomBytes(4).toString('hex')}@example.test`;
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, mfa_enabled, email_verified, status, created_at)
     VALUES (?, ?, ?, 'Contained Admin', 'admin', FALSE, TRUE, 'suspended', ?)`,
  ).run(adminId, adminEmail, hashPassword('LockedOut!2026'), now());

  const bgRaw = crypto.randomBytes(32).toString('base64url');
  const bgHash = crypto.createHash('sha256').update(`framora-token:admin_break_glass:${bgRaw}`).digest('hex');
  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_by, created_at)
     VALUES (?, ?, 'admin_break_glass', ?, ?, 'adm1,adm2', ?)`,
  ).run(uid('tok'), adminId, bgHash, new Date(Date.now() + 60_000).toISOString(), now());

  const start = await call('POST', '/api/auth/admin-recovery/start', { email: adminEmail, recoveryToken: bgRaw });
  assert.equal(start.status, 200);
  assert.ok(start.json.secret);

  const step0 = Math.floor(Date.now() / 30000);
  const code = totpCode(start.json.secret, step0);
  const complete = await call('POST', '/api/auth/admin-recovery/complete', {
    email: adminEmail,
    recoveryToken: bgRaw,
    newPassword: 'RecoveredAdmin!2026',
    mfaCode: code,
  });
  assert.equal(complete.status, 200);
  assert.equal(complete.json.recoveryCodes.length, 8);

  // Token replay rejected
  const replay = await call('POST', '/api/auth/admin-recovery/complete', {
    email: adminEmail,
    recoveryToken: bgRaw,
    newPassword: 'RecoveredAdmin!2026',
    mfaCode: code,
  });
  assert.equal(replay.status, 401);

  // Reactivated admin can now sign in with new password + next-step MFA code
  const login = await call('POST', '/api/auth/signin', {
    email: adminEmail,
    password: 'RecoveredAdmin!2026',
    mfaCode: totpCode(start.json.secret, step0 + 1),
  });
  assert.equal(login.status, 200);
  assert.ok(login.cookie);
});
