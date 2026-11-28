import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';

// Isolated temp workspace before importing db.ts (worker stays in repo location)
const origCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-mfa-int-'));
fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
process.chdir(tempDir);
process.env.NODE_ENV = 'test';

const keyFilePath = path.join(tempDir, 'mfa_keys.json');
const writeKeys = (activeVersion: string, keys: Record<string, string>) => {
  fs.writeFileSync(keyFilePath, JSON.stringify({ activeVersion, keys }), 'utf8');
};
const keyV1 = crypto.randomBytes(32).toString('hex');
const keyV2 = crypto.randomBytes(32).toString('hex');
writeKeys('2026-v1', { '2026-v1': keyV1 });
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
  return { status: res.status, json, cookie: setCookie, headers: res.headers };
}

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  try {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    db.close();
    process.chdir(origCwd);
    try {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch { /* Windows worker handle release */ }
  }
});

test('MFA lifecycle: encrypted enrollment, replay prevention, recovery codes, replacement, and epoch revocation', async () => {
  const email = `mfa-user-${crypto.randomBytes(4).toString('hex')}@example.test`;
  const password = 'StrongPassword!2026';

  // 1. Unauthenticated MFA routes reject
  assert.equal((await call('POST', '/api/auth/mfa/enroll', { currentPassword: password })).status, 401);
  assert.equal((await call('POST', '/api/auth/mfa/confirm', { code: '123456' })).status, 401);
  assert.equal((await call('POST', '/api/auth/mfa/disable', { currentPassword: password })).status, 401);

  // 2. Sign up user and open a second session
  const s1 = await call('POST', '/api/auth/signup', { email, password, displayName: 'MFA User' });
  assert.equal(s1.status, 201);
  assert.ok(s1.cookie);
  const userId = s1.json.user.id as string;

  const s2 = await call('POST', '/api/auth/signin', { email, password });
  assert.equal(s2.status, 200);
  assert.ok(s2.cookie);

  // 3. Enrollment requires currentPassword
  const missingPw = await call('POST', '/api/auth/mfa/enroll', {}, s1.cookie);
  assert.equal(missingPw.status, 400);
  const wrongPw = await call('POST', '/api/auth/mfa/enroll', { currentPassword: 'WrongPassword!1' }, s1.cookie);
  assert.equal(wrongPw.status, 401);

  // 4. Missing key provider fails closed (503) and stores no plaintext
  process.env.MFA_KEY_PATH = path.join(tempDir, 'nonexistent.json');
  const unavailableEnroll = await call('POST', '/api/auth/mfa/enroll', { currentPassword: password }, s1.cookie);
  assert.equal(unavailableEnroll.status, 503);
  process.env.MFA_KEY_PATH = keyFilePath;

  // 5. Valid enrollment returns secret + FRAMORA otpauth with Cache-Control: no-store
  const enroll = await call('POST', '/api/auth/mfa/enroll', { currentPassword: password }, s1.cookie);
  assert.equal(enroll.status, 200);
  assert.equal(enroll.headers.get('cache-control'), 'no-store');
  assert.ok(enroll.json.secret);
  assert.match(enroll.json.otpauth, /issuer=FRAMORA/);
  assert.ok(!enroll.json.otpauth.includes('VISTOON'));

  // Verify DB stores encrypted envelope, NOT plaintext secret column
  const userRow = db.prepare('SELECT mfa_enabled FROM users WHERE id = ?').get(userId) as any;
  assert.equal(Boolean(userRow.mfa_enabled), false);
  const legacyCol = db.prepare(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'mfa_secret'`,
  ).get();
  assert.equal(legacyCol, undefined);

  const pendingCred = db.prepare(`SELECT id, state, encrypted_secret FROM mfa_credentials WHERE user_id = ? AND state = 'pending'`).get(userId) as any;
  assert.ok(pendingCred);
  const envStr = JSON.stringify(pendingCred.encrypted_secret);
  assert.equal(envStr.includes(enroll.json.secret), false);
  assert.equal(pendingCred.encrypted_secret.formatVersion, 1);
  assert.equal(pendingCred.encrypted_secret.keyVersion, '2026-v1');

  // 6. Invalid TOTP on confirm rejects
  const badConfirm = await call('POST', '/api/auth/mfa/confirm', { code: '000000' }, s1.cookie);
  if (totpCode(enroll.json.secret) !== '000000') {
    assert.equal(badConfirm.status, 400);
  }

  // 7. Valid TOTP on confirm activates MFA, returns 8 recovery codes, and revokes s2 via security_epoch
  const step0 = Math.floor(Date.now() / 30000);
  const confirmCode = totpCode(enroll.json.secret, step0);
  const confirm = await call('POST', '/api/auth/mfa/confirm', { code: confirmCode }, s1.cookie);
  assert.equal(confirm.status, 200);
  assert.equal(confirm.headers.get('cache-control'), 'no-store');
  assert.equal(confirm.json.ok, true);
  assert.equal(confirm.json.recoveryCodes.length, 8);

  // s1 remains valid; s2 was revoked by epoch bump
  assert.equal((await call('GET', '/api/auth/me', undefined, s1.cookie)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', undefined, s2.cookie)).status, 401);

  // /me never leaks sensitive columns
  const me = await call('GET', '/api/auth/me', undefined, s1.cookie);
  assert.equal(me.json.user.mfaEnabled, true);
  assert.equal('mfa_secret' in me.json.user, false);
  assert.equal('password_hash' in me.json.user, false);

  // 8. Signin requires MFA and blocks replay of the confirm code
  const noMfaLogin = await call('POST', '/api/auth/signin', { email, password });
  assert.equal(noMfaLogin.status, 401);
  assert.equal(noMfaLogin.json.mfaRequired, true);

  const replayLogin = await call('POST', '/api/auth/signin', { email, password, mfaCode: confirmCode });
  assert.equal(replayLogin.status, 401);

  // 9. Future step (+1) succeeds once, then replay of +1 is blocked
  const nextCode = totpCode(enroll.json.secret, step0 + 1);
  const validLogin = await call('POST', '/api/auth/signin', { email, password, mfaCode: nextCode });
  assert.equal(validLogin.status, 200);
  assert.ok(validLogin.cookie);

  const replayNext = await call('POST', '/api/auth/signin', { email, password, mfaCode: nextCode });
  assert.equal(replayNext.status, 401);

  // 10. Key rotation: add 2026-v2, existing 2026-v1 credential still works with recovery code
  writeKeys('2026-v2', { '2026-v1': keyV1, '2026-v2': keyV2 });
  const rc1 = confirm.json.recoveryCodes[0] as string;
  const rcLogin = await call('POST', '/api/auth/signin', { email, password, recoveryCode: rc1 });
  assert.equal(rcLogin.status, 200);
  assert.ok(rcLogin.cookie);

  // Reusing same recovery code fails
  const rcReplay = await call('POST', '/api/auth/signin', { email, password, recoveryCode: rc1 });
  assert.equal(rcReplay.status, 401);

  // 11. Tampering with encrypted_secret in DB fails closed (no plaintext fallback)
  const rc2 = confirm.json.recoveryCodes[1] as string;
  db.prepare(`UPDATE mfa_credentials SET encrypted_secret = jsonb_set(encrypted_secret, '{tag}', '"AAAAAAAAAAAAAAAAAAAAAA"') WHERE user_id = ? AND state = 'active'`).run(userId);
  const tamperedLogin = await call('POST', '/api/auth/signin', { email, password, mfaCode: totpCode(enroll.json.secret, step0 + 1) });
  assert.equal(tamperedLogin.status, 401);

  // 12. Disable MFA using password + unused recovery code
  const disable = await call('POST', '/api/auth/mfa/disable', { currentPassword: password, recoveryCode: rc2 }, rcLogin.cookie);
  assert.equal(disable.status, 200);
  const postDisableLogin = await call('POST', '/api/auth/signin', { email, password });
  assert.equal(postDisableLogin.status, 200);
});

test('Admin MFA enforcement: unenrolled admin blocked, enrolled admin cannot disable MFA', async () => {
  const adminId = uid('usr');
  const adminEmail = `admin-${crypto.randomBytes(4).toString('hex')}@example.test`;
  const password = 'AdminPassword!2026';

  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, mfa_enabled, email_verified, status, created_at)
     VALUES (?, ?, ?, 'Test Admin', 'admin', FALSE, TRUE, 'active', ?)`,
  ).run(adminId, adminEmail, hashPassword(password), now());

  // Unenrolled admin cannot sign in
  const blocked = await call('POST', '/api/auth/signin', { email: adminEmail, password });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.mfaEnrollmentRequired, true);

  // Enroll admin via DB/crypto boundary and verify admin cannot disable MFA
  const { MfaCryptoService } = await import('../server/lib/security/mfa-crypto.ts');
  const { MountedSecretKeyProvider } = await import('../server/lib/security/key-provider.ts');
  const cryptoSvc = new MfaCryptoService(new MountedSecretKeyProvider(keyFilePath));
  const secret = 'JBSWY3DPEHPK3PXP';
  const env = await cryptoSvc.encrypt(adminId, secret);

  db.prepare(
    `INSERT INTO mfa_credentials (id, user_id, state, encrypted_secret, created_at, activated_at)
     VALUES (?, ?, 'active', ?, ?, ?)`,
  ).run(uid('mfa'), adminId, JSON.stringify(env), now(), now());
  db.prepare(`UPDATE users SET mfa_enabled = TRUE WHERE id = ?`).run(adminId);

  const code = totpCode(secret);
  const adminLogin = await call('POST', '/api/auth/signin', { email: adminEmail, password, mfaCode: code });
  assert.equal(adminLogin.status, 200);
  assert.ok(adminLogin.cookie);

  const disableAttempt = await call('POST', '/api/auth/mfa/disable', { currentPassword: password, mfaCode: code }, adminLogin.cookie);
  assert.equal(disableAttempt.status, 403);
});
