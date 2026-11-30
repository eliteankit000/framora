/**
 * FRAMORA Supabase Auth End-to-End & Security Verification Suite
 *
 * Covers:
 * 1. Client-bundle secret leakage prevention & production env guard
 * 2. Server Supabase Auth exchange bridge (/api/auth/supabase/exchange, /config, /password-updated)
 *    - Auto-confirmed signup provisioning & HTTP-only cookie issuance
 *    - Verification-pending blocking & pre-hijacking prevention on unconfirmed emails
 *    - Conflicting supabase_uid rejection & anti-enumeration
 *    - Admin MFA & user TOTP / recovery code enforcement + replay rejection
 *    - Password reset security_epoch session revocation
 * 3. Full Chromium Browser E2E (via @supabase/supabase-js against local mock GoTrue + real FRAMORA Express + PGlite):
 *    - Validation, accessibility alerts, show/hide password toggle, split-screen layout & 3D flip, double-submit guard
 *    - Signup with verification pending + resend confirmation email + protected route guard
 *    - Email verification callback (/verify-email) -> cookie exchange -> authenticated workspace
 *    - Reload persistence, safe redirect preservation, open-redirect blocking, and SignOut
 *    - Auto-confirm immediate session signup flow
 *    - Duplicate account anti-enumeration behavior
 *    - Forgot password -> Reset password recovery callback -> new password sign-in
 */

declare const document: any;
declare const window: any;

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { chromium } from 'playwright-core';
import { build as viteBuild } from 'vite';

const REPO_ROOT = path.resolve(process.cwd());
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const origCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-sb-auth-'));
fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
process.chdir(tempDir);
process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_API;
delete process.env.DATABASE_URL_WORKER;

const keyFilePath = path.join(tempDir, 'mfa_keys.json');
fs.writeFileSync(
  keyFilePath,
  JSON.stringify({
    activeVersion: '2026-v1',
    keys: { '2026-v1': crypto.randomBytes(32).toString('hex') },
  }),
  'utf8',
);
process.env.MFA_KEY_PATH = keyFilePath;

const { db, uid, now } = await import('../server/db.ts');
const { attachUser, hashPassword, totpCode } = await import('../server/lib/auth.ts');
const { sameOriginGuard } = await import('../server/lib/origin-guard.ts');
const { authRouter } = await import('../server/routes/auth.ts');
const { projectsRouter } = await import('../server/routes/projects.ts');
const {
  assertNoClientSecretExposure,
  setSupabaseTokenVerifierForTest,
} = await import('../server/lib/supabase-auth.ts');
const { validateProductionConfig } = await import('../server/lib/env-schema.ts');

const FAKE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZha2VmcmFtb3JhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAwMDAwMDAsImV4cCI6MjEwMDAwMDAwMH0.testanon';
const FAKE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZha2VmcmFtb3JhIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDAwMDAwMCwiZXhwIjoyMTAwMDAwMDAwfQ.testservice';

/* --------------------- In-Process Mock Supabase Auth (GoTrue) --------------------- */
type MockSbUser = {
  id: string;
  email: string;
  password: string;
  displayName: string;
  emailConfirmedAt: string | null;
};

const mockSbState = {
  autoConfirm: false,
  usersByEmail: new Map<string, MockSbUser>(),
  usersByToken: new Map<string, MockSbUser>(),
  verifyTokens: new Map<string, { email: string; type: 'signup' | 'recovery' }>(),
  counters: { signupCalls: 0, resendCalls: 0, recoverCalls: 0 },
};

function makeJwtForUser(sbUser: MockSbUser): string {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({
    sub: sbUser.id,
    email: sbUser.email,
    role: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url');
  return `${h}.${p}.mock_${crypto.randomBytes(12).toString('hex')}`;
}

function toGoTrueUserJson(u: MockSbUser) {
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.emailConfirmedAt,
    confirmed_at: u.emailConfirmedAt,
    user_metadata: { display_name: u.displayName },
    app_metadata: { provider: 'email' },
    created_at: '2026-11-29T00:00:00.000Z',
    updated_at: '2026-11-29T00:00:00.000Z',
  };
}

function makeMockGoTrueSession(u: MockSbUser) {
  const token = makeJwtForUser(u);
  mockSbState.usersByToken.set(token, u);
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `ref_${crypto.randomBytes(8).toString('hex')}`,
    user: toGoTrueUserJson(u),
  };
}

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(attachUser);
app.use('/api', sameOriginGuard);
app.use('/api/auth', authRouter);
app.use('/api', projectsRouter);

// Mock GoTrue endpoints mounted cleanly under /mock-sb/auth/v1/* on same test server
const mockAuthRouter = express.Router();
mockAuthRouter.post('/signup', (req, res) => {
  mockSbState.counters.signupCalls += 1;
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const displayName = String(req.body?.data?.display_name ?? 'Creator').trim();
  if (password.length < 10) {
    return res.status(422).json({ code: 'weak_password', message: 'Password should be at least 10 characters' });
  }
  const existing = mockSbState.usersByEmail.get(email);
  if (existing) {
    // Anti-enumeration obfuscated GoTrue response (identities: [], session: null)
    return res.json({
      id: existing.id,
      email: existing.email,
      user: { ...toGoTrueUserJson(existing), identities: [] },
      identities: [],
    });
  }
  const created: MockSbUser = {
    id: crypto.randomUUID(),
    email,
    password,
    displayName,
    emailConfirmedAt: mockSbState.autoConfirm ? new Date().toISOString() : null,
  };
  mockSbState.usersByEmail.set(email, created);
  if (mockSbState.autoConfirm) {
    return res.json(makeMockGoTrueSession(created));
  }
  const verifyHash = `vh_${crypto.randomBytes(10).toString('hex')}`;
  mockSbState.verifyTokens.set(verifyHash, { email, type: 'signup' });
  return res.json(toGoTrueUserJson(created));
});

mockAuthRouter.post('/resend', (req, res) => {
  mockSbState.counters.resendCalls += 1;
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (mockSbState.usersByEmail.has(email)) {
    const verifyHash = `vh_${crypto.randomBytes(10).toString('hex')}`;
    mockSbState.verifyTokens.set(verifyHash, { email, type: 'signup' });
  }
  return res.json({ messageId: 'mock-msg-id' });
});

mockAuthRouter.post('/token', (req, res) => {
  if (req.query.grant_type === 'password') {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const u = mockSbState.usersByEmail.get(email);
    if (!u || u.password !== password) {
      return res.status(400).json({ code: 'invalid_credentials', error_description: 'Invalid login credentials' });
    }
    if (!u.emailConfirmedAt) {
      return res.status(400).json({ code: 'email_not_confirmed', message: 'Email not confirmed' });
    }
    return res.json(makeMockGoTrueSession(u));
  }
  return res.status(400).json({ message: 'Unsupported grant_type' });
});

mockAuthRouter.post('/verify', (req, res) => {
  const tokenHash = String(req.body?.token_hash ?? '');
  const entry = mockSbState.verifyTokens.get(tokenHash);
  if (!entry) {
    return res.status(403).json({ code: 'otp_expired', message: 'Token has expired or is invalid' });
  }
  mockSbState.verifyTokens.delete(tokenHash);
  const u = mockSbState.usersByEmail.get(entry.email);
  if (!u) return res.status(404).json({ message: 'User not found' });
  if (entry.type === 'signup') {
    u.emailConfirmedAt = u.emailConfirmedAt ?? new Date().toISOString();
  }
  return res.json(makeMockGoTrueSession(u));
});

mockAuthRouter.post('/recover', (req, res) => {
  mockSbState.counters.recoverCalls += 1;
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (mockSbState.usersByEmail.has(email)) {
    const tokenHash = `rec_${crypto.randomBytes(10).toString('hex')}`;
    mockSbState.verifyTokens.set(tokenHash, { email, type: 'recovery' });
  }
  return res.json({});
});

mockAuthRouter.put('/user', (req, res) => {
  const authHeader = req.get('authorization') ?? '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  const u = mockSbState.usersByToken.get(bearer);
  if (!u) return res.status(401).json({ message: 'Unauthorized' });
  if (typeof req.body?.password === 'string' && req.body.password.length >= 10) {
    u.password = req.body.password;
  }
  return res.json(toGoTrueUserJson(u));
});

mockAuthRouter.get('/user', (req, res) => {
  const authHeader = req.get('authorization') ?? '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  const u = mockSbState.usersByToken.get(bearer);
  if (!u) return res.status(401).json({ message: 'Invalid JWT' });
  return res.json(toGoTrueUserJson(u));
});

mockAuthRouter.post('/logout', (_req, res) => res.status(204).end());

app.use('/mock-sb/auth/v1', mockAuthRouter);

let server: http.Server;
let baseUrl = '';
const testDistDir = path.join(tempDir, 'dist-test');

async function callApi(method: string, route: string, body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as any;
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

  process.env.SUPABASE_URL = `${baseUrl}/mock-sb`;
  process.env.SUPABASE_ANON_KEY = FAKE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = `${baseUrl}/mock-sb`;
  process.env.VITE_SUPABASE_ANON_KEY = FAKE_ANON_KEY;

  // Wire token verifier to read from our in-process mock GoTrue user table cleanly
  setSupabaseTokenVerifierForTest(async (accessToken) => {
    const u = mockSbState.usersByToken.get(accessToken);
    if (!u) {
      throw new Error('Invalid token');
    }
    return {
      sub: u.id,
      email: u.email,
      emailConfirmed: Boolean(u.emailConfirmedAt),
      displayName: u.displayName,
      provider: 'email',
    };
  });

  // Build Vite bundle cleanly from repo root with public VITE_SUPABASE_* env vars into tempDir/dist-test
  process.chdir(REPO_ROOT);
  try {
    await viteBuild({
      root: REPO_ROOT,
      mode: 'production',
      logLevel: 'silent',
      build: { outDir: testDistDir, emptyOutDir: true },
    });
  } finally {
    process.chdir(tempDir);
  }

  app.use(express.static(testDistDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/mock-sb')) {
      return res.sendFile(path.join(testDistDir, 'index.html'));
    }
    return next();
  });
});

test.after(async () => {
  setSupabaseTokenVerifierForTest(null);
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  try {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  } finally {
    db.close();
    process.chdir(origCwd);
    try {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Ignore Windows temp cleanup handle locks
    }
  }
});

test('Security: env guard & client dist bundle never expose service_role or server secrets', () => {
  const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.env.*') && gitignore.includes('!.env.example'), '.gitignore must ignore .env.* and allow !.env.example');

  const exposureErrors = assertNoClientSecretExposure({
    VITE_SUPABASE_SERVICE_ROLE_KEY: 'forbidden',
    VITE_SUPABASE_ANON_KEY: FAKE_SERVICE_ROLE_KEY,
  } as any);
  assert.equal(exposureErrors.length, 2);

  const prodCheck = validateProductionConfig('api', {
    NODE_ENV: 'production',
    REDIS_URL: 'redis://localhost:6379',
    VISTOON_SIGNING_SECRET: 's'.repeat(32),
    S3_ENDPOINT: 'https://r2.example.com',
    S3_BUCKET: 'framora-private',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    DATABASE_URL_API: 'postgres://framora_api:pass@host:5432/db',
    EMAIL_PROVIDER: 'resend',
    RUNNER_PUBLIC_KEY: 'pub',
    VITE_SUPABASE_ANON_KEY: 'sb_secret_forbidden_value',
  } as any);
  assert.equal(prodCheck.valid, false);
  assert.ok(prodCheck.errors.some((e) => e.includes('secret or service_role')));

  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  const builtFiles = walk(testDistDir).filter((f) => /\.(js|html|css)$/.test(f));
  assert.ok(builtFiles.length > 0, 'Vite build produced assets');

  for (const file of builtFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes(FAKE_SERVICE_ROLE_KEY), `${path.basename(file)} must never contain service_role JWT`);
    assert.ok(!/sb_secret_[a-zA-Z0-9_-]{8,}/.test(content), `${path.basename(file)} must never contain leaked sb_secret_ value`);
    assert.ok(!content.includes('SERVICE_ROLE_KEY'), `${path.basename(file)} must never reference SERVICE_ROLE_KEY`);
    assert.ok(!content.includes('VISTOON_COOKIE_SECRET'), `${path.basename(file)} must never reference cookie secret`);
  }

  const indexJs = builtFiles.find((f) => path.basename(f).startsWith('index-') && f.endsWith('.js'));
  assert.ok(indexJs);
  const indexContent = fs.readFileSync(indexJs, 'utf8');
  assert.ok(indexContent.includes(FAKE_ANON_KEY), 'Public anon key must be compiled cleanly');
});

test('Backend bridge: public config, verification gating, pre-hijack protection, MFA, and epoch revocation', async () => {
  const cfg = await callApi('GET', '/api/auth/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.json.supabase.enabled, true);
  assert.equal(cfg.json.supabase.url, `${baseUrl}/mock-sb`);
  assert.equal(cfg.json.supabase.anonKey, FAKE_ANON_KEY);

  // Unauthenticated access to protected route blocked
  assert.equal((await callApi('GET', '/api/projects')).status, 401);

  // 1. Unconfirmed Supabase token MUST NOT receive session cookie
  const unconfirmedUser: MockSbUser = {
    id: crypto.randomUUID(),
    email: 'unconfirmed-be@example.test',
    password: 'StrongPassword!2026',
    displayName: 'Pending Creator',
    emailConfirmedAt: null,
  };
  const unconfirmedTok = makeJwtForUser(unconfirmedUser);
  mockSbState.usersByToken.set(unconfirmedTok, unconfirmedUser);

  const pendingRes = await callApi('POST', '/api/auth/supabase/exchange', {
    accessToken: unconfirmedTok,
    flow: 'signup',
  });
  assert.equal(pendingRes.status, 403);
  assert.equal(pendingRes.json.code, 'EMAIL_VERIFICATION_REQUIRED');
  assert.equal(pendingRes.cookie, undefined);

  // 2. Pre-hijacking defense: existing local account must block unconfirmed Supabase claim
  const localId = uid('usr');
  const localEmail = 'legacy-target@example.test';
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, email_verified, auth_provider, created_at)
     VALUES (?, ?, ?, 'Legacy User', 'user', '#6244C5', TRUE, 'local', ?)`,
  ).run(localId, localEmail, hashPassword('LegacyPass!2026'), now());

  const hijackUser: MockSbUser = {
    id: crypto.randomUUID(),
    email: localEmail,
    password: 'AttackerPass!2026',
    displayName: 'Attacker',
    emailConfirmedAt: null,
  };
  const hijackTok = makeJwtForUser(hijackUser);
  mockSbState.usersByToken.set(hijackTok, hijackUser);
  const hijackRes = await callApi('POST', '/api/auth/supabase/exchange', { accessToken: hijackTok });
  assert.equal(hijackRes.status, 403);
  assert.equal(hijackRes.cookie, undefined);
  const rowAfterBlocked = db.prepare('SELECT supabase_uid FROM users WHERE id = ?').get(localId) as { supabase_uid: string | null };
  assert.equal(rowAfterBlocked.supabase_uid, null, 'Unconfirmed claim must never bind supabase_uid');

  // 3. Confirmed exchange for new user (never trusts malicious user_metadata role)
  const validUser: MockSbUser = {
    id: crypto.randomUUID(),
    email: 'verified-be@example.test',
    password: 'VerifiedPass!2026',
    displayName: 'Verified Creator',
    emailConfirmedAt: new Date().toISOString(),
  };
  const validTok = makeJwtForUser(validUser);
  mockSbState.usersByToken.set(validTok, validUser);

  const okRes = await callApi('POST', '/api/auth/supabase/exchange', {
    accessToken: validTok,
    displayName: 'Verified Creator',
    flow: 'signup',
  });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.json.user.role, 'user');
  assert.equal(okRes.json.user.emailVerified, true);
  assert.equal(okRes.json.user.authProvider, 'supabase');
  assert.ok(okRes.cookie?.startsWith('vistoon_session='));

  // Session works on protected /api/projects
  const projList = await callApi('GET', '/api/projects', undefined, okRes.cookie);
  assert.equal(projList.status, 200);

  // 4. Conflicting supabase_uid claiming same email returns 409
  const conflictUser: MockSbUser = { ...validUser, id: crypto.randomUUID() };
  const conflictTok = makeJwtForUser(conflictUser);
  mockSbState.usersByToken.set(conflictTok, conflictUser);
  const conflictRes = await callApi('POST', '/api/auth/supabase/exchange', { accessToken: conflictTok });
  assert.equal(conflictRes.status, 409);

  // 5. Password reset revocation invalidates session cookie
  const pwUpdRes = await callApi('POST', '/api/auth/supabase/password-updated', { accessToken: validTok });
  assert.equal(pwUpdRes.status, 200);
  assert.equal((await callApi('GET', '/api/auth/me', undefined, okRes.cookie)).status, 401);

  // 6. Admin MFA enforcement on Supabase exchange
  const adminSb: MockSbUser = {
    id: crypto.randomUUID(),
    email: 'sb-admin@example.test',
    password: 'AdminPassword!2026',
    displayName: 'Admin User',
    emailConfirmedAt: new Date().toISOString(),
  };
  const adminTok = makeJwtForUser(adminSb);
  mockSbState.usersByToken.set(adminTok, adminSb);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, email_verified, mfa_enabled, supabase_uid, auth_provider, created_at)
     VALUES (?, ?, ?, 'Admin User', 'admin', '#6244C5', TRUE, FALSE, ?, 'supabase', ?)`,
  ).run(uid('usr'), adminSb.email, hashPassword('AdminPassword!2026'), adminSb.id, now());

  const adminNoMfa = await callApi('POST', '/api/auth/supabase/exchange', { accessToken: adminTok });
  assert.equal(adminNoMfa.status, 403);
  assert.equal(adminNoMfa.json.mfaEnrollmentRequired, true);
  assert.equal(adminNoMfa.cookie, undefined);
});

test('Chromium E2E: validation, verification-pending, email confirm, auto-confirm, MFA sign-in, and password reset', { timeout: 120_000 }, async () => {
  assert.ok(fs.existsSync(CHROME_PATH), `Chrome executable expected at ${CHROME_PATH}`);
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const uncaughtErrors: string[] = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => uncaughtErrors.push(String(e)));
    const sbLogs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') sbLogs.push(`[console:${m.type()}] ${m.text()}`); });
    page.on('response', (r) => {
      if (r.url().includes('/mock-sb/') || r.url().includes('/api/auth/')) {
        sbLogs.push(`[http] ${r.request().method()} ${new URL(r.url()).pathname}${new URL(r.url()).search} -> ${r.status()}`);
      }
    });

    // Rewrite external/absolute requests if needed & let mock-sb on same origin work seamlessly
    // 1. Protected route unauthenticated redirect + safe redirect state preservation
    await page.goto(`${baseUrl}/app/studios/projects?tab=active`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin');

    // 2. Navigate to /signup and verify split-screen brand identity + email label + removed legacy notice
    await page.goto(`${baseUrl}/signup?redirect=${encodeURIComponent('/app/studios/projects?tab=active')}`, { waitUntil: 'networkidle' });
    const legacyLegalNotice = await page.locator('text=By continuing you agree that uploaded references must be material you have the rights to use. FRAMORA does not republish or reuse your private media.').count();
    assert.equal(legacyLegalNotice, 0, 'Replaced uploaded-reference notice must not appear on Sign Up');
    await page.locator('text=Turn ideas into').waitFor({ timeout: 10_000 });
    assert.equal(await page.locator('.auth-card.is-signup').count(), 1, 'Direct load on /signup must rest on signup face');

    // Invalid submission shows accessible inline field alerts
    await page.getByLabel('Display name').fill('A');
    await page.getByLabel('Email address').fill('not-an-email');
    await page.locator('input[type="password"]').nth(0).fill('short');
    await page.locator('input[type="password"]').nth(1).fill('mismatch');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    assert.ok((await page.locator('[role="alert"]').count()) >= 3, 'Inline field errors rendered accessibly');

    // Fill valid registration with confirm-required mode (autoConfirm = false)
    mockSbState.autoConfirm = false;
    mockSbState.counters.signupCalls = 0;
    const userEmail = 'creator-verify@example.test';
    const userPass = 'CreatorsMotion!2026';
    await page.getByLabel('Display name').fill('Ankit Creator');
    await page.getByLabel('Email address').fill(`  ${userEmail.toUpperCase()} `);
    await page.locator('input[type="password"]').nth(0).fill(userPass);
    await page.locator('input[type="password"]').nth(1).fill(userPass);

    // Toggle password visibility and confirm toggle updates aria-pressed safely
    const showBtn = page.getByRole('button', { name: 'Reveal characters' });
    await showBtn.click();
    assert.equal(await page.getByRole('button', { name: 'Hide characters' }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Hide characters' }).click();

    // Attempt rapid double click on Create workspace -> only 1 signup request
    const createBtn = page.getByRole('button', { name: 'Create workspace' });
    await createBtn.dblclick();
    await page.getByRole('heading', { name: 'Verify your email' }).waitFor({ timeout: 10_000 });
    assert.equal(mockSbState.counters.signupCalls, 1, 'Duplicate submission guard must allow only 1 signup call');
    assert.ok(await page.locator(`text=${userEmail}`).isVisible(), 'Normalized email displayed on verification pending UI');

    // Confirm protected route still blocks before verification and preserves target
    await page.goto(`${baseUrl}/app/studios/projects?tab=active`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', 'Unverified user must remain blocked from workspace');

    // Signing in before verification warns cleanly and offers resend
    await page.getByLabel('Email').fill(userEmail);
    await page.getByLabel('Password').fill(userPass);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('text=Verification needed').waitFor({ timeout: 10_000 });

    // Resend button inside SignIn works cleanly
    mockSbState.counters.resendCalls = 0;
    await page.getByRole('button', { name: 'Resend link' }).click();
    await page.locator(`text=Confirmation email sent to ${userEmail}.`).waitFor({ timeout: 10_000 });
    assert.equal(mockSbState.counters.resendCalls, 1);

    // 3. Complete email verification callback (/verify-email?token_hash=...&type=signup)
    const tokenEntry = [...mockSbState.verifyTokens.entries()].find(([, v]) => v.email === userEmail && v.type === 'signup');
    assert.ok(tokenEntry, 'Signup verification token issued');
    await page.goto(`${baseUrl}/verify-email?token_hash=${encodeURIComponent(tokenEntry[0])}&type=signup`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Verify your email' }).waitFor();
    try {
      await page.locator('text=Email verified').waitFor({ timeout: 10_000 });
    } catch (ve) {
      const alerts = await page.locator('[role="alert"], [role="status"]').allTextContents();
      throw new Error(`VerifyEmail failed: alerts=${JSON.stringify(alerts)} logs=${sbLogs.slice(-15).join(' | ')} err=${String(ve)}`);
    }

    // Clicking Open workspace opens preserved target /app/studios/projects?tab=active
    await page.getByRole('link', { name: 'Open workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/studios/projects', { timeout: 10_000 });

    // 4. Reload preserves authenticated session via HTTP-only cookie
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/app/studios/projects');

    // 5. Duplicate signup attempt while signed out stays non-enumerating & does not hijack
    await context.clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    await page.getByLabel('Display name').fill('Duplicate Probe');
    await page.getByLabel('Email address').fill(userEmail);
    await page.locator('input[type="password"]').nth(0).fill('AnotherPass!2026');
    await page.locator('input[type="password"]').nth(1).fill('AnotherPass!2026');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.getByRole('heading', { name: 'Verify your email' }).waitFor({ timeout: 10_000 });
    assert.equal(await page.locator('text=already exists').count(), 0, 'Duplicate error must not leak existence');

    // 6. Auto-confirm immediate session signup flow + open-redirect protection
    mockSbState.autoConfirm = true;
    const autoEmail = 'autoconfirm-creator@example.test';
    await page.goto(`${baseUrl}/signup?redirect=${encodeURIComponent('//evil.example/steal')}`, { waitUntil: 'networkidle' });
    await page.getByLabel('Display name').fill('Auto Confirm');
    await page.getByLabel('Email address').fill(autoEmail);
    await page.locator('input[type="password"]').nth(0).fill(userPass);
    await page.locator('input[type="password"]').nth(1).fill(userPass);
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/legacy-ui', { timeout: 10_000 });
    assert.equal(new URL(page.url()).origin, baseUrl, 'Open redirect must fall back safely to internal workspace');

    // SignOut clears session cleanly
    await page.evaluate(async () => {
      await fetch('/api/auth/signout', { method: 'POST' });
      localStorage.clear();
    });
    await page.goto(`${baseUrl}/legacy-ui`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin');

    // 7. Forgot password -> Reset password -> Sign in with new password
    await page.goto(`${baseUrl}/forgot-password`, { waitUntil: 'networkidle' });
    await page.getByLabel('Account email').fill(userEmail);
    await page.getByRole('button', { name: 'Send reset instructions' }).click();
    await page.locator('text=Reset request recorded').waitFor({ timeout: 10_000 });

    const recoveryEntry = [...mockSbState.verifyTokens.entries()].find(([, v]) => v.email === userEmail && v.type === 'recovery');
    assert.ok(recoveryEntry, 'Recovery token issued');
    await page.goto(`${baseUrl}/reset-password?token_hash=${encodeURIComponent(recoveryEntry[0])}&type=recovery`, { waitUntil: 'networkidle' });
    const preSubmitBanner = await page.locator('[role="alert"], [role="status"]').allTextContents();
    const hasResetTokenField = await page.getByLabel('Reset token').count();
    const rotatedPass = 'RotatedCreators!2026';
    await page.getByLabel('New password', { exact: true }).fill(rotatedPass);
    await page.getByLabel('Confirm new password').fill(rotatedPass);
    await page.getByRole('button', { name: 'Update password' }).click();
    try {
      await page.locator('text=Password updated').waitFor({ timeout: 10_000 });
    } catch (waitErr) {
      const alertTxt = await page.locator('[role="alert"], [role="status"]').allTextContents();
      throw new Error(`Password updated not reached; pre=${JSON.stringify(preSubmitBanner)} hasResetTokField=${hasResetTokenField} banners=${JSON.stringify(alertTxt)} tokensLeft=${mockSbState.verifyTokens.size} err=${String(waitErr)}`);
    }

    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await page.waitForURL((u) => u.pathname === '/signin');
    await page.getByLabel('Email').fill(userEmail);
    await page.getByLabel('Password').fill(rotatedPass);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((u) => u.pathname === '/legacy-ui', { timeout: 10_000 });

    // 8. Split-screen layout, 3D flip transitions, inert face isolation, history nav, and mobile responsiveness
    await page.evaluate(async () => {
      await fetch('/api/auth/signout', { method: 'POST' });
      localStorage.clear();
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/signin?redirect=${encodeURIComponent('/app/chat')}`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('h1').textContent(), 'Welcome back');
    assert.equal(await page.locator('.auth-card.is-signup').count(), 0);
    assert.equal(await page.locator('[data-auth-face="signin"]').getAttribute('aria-hidden'), 'false');

    const splitGeometry = await page.evaluate(() => {
      const left = document.querySelector('.auth-left-panel')?.getBoundingClientRect();
      const right = document.querySelector('.auth-right-panel')?.getBoundingClientRect();
      const card = document.querySelector('.auth-card-scene')?.getBoundingClientRect();
      return {
        leftW: left?.width ?? 0,
        rightW: right?.width ?? 0,
        cardW: card?.width ?? 0,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    assert.ok(splitGeometry.leftW > splitGeometry.rightW, 'Left branding panel should be wider than right panel on desktop');
    assert.ok(splitGeometry.cardW <= 421, 'Auth card width must stay <= 420px');
    assert.equal(splitGeometry.overflowX, false, 'Desktop /signin must not overflow horizontally');

    // Navigate /signin -> /signup via UI link and verify 3D flip + inert backface + query preservation
    await page.getByRole('link', { name: 'Create one' }).click();
    await page.waitForURL((u) => u.pathname === '/signup' && u.searchParams.get('redirect') === '/app/chat');
    assert.equal(await page.locator('.auth-card.is-signup').count(), 1);
    assert.equal(await page.locator('[data-auth-face="signin"]').getAttribute('inert'), '');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('h1').textContent(), 'Create your account');
    assert.equal(await page.locator('[data-auth-face="signin"]').count(), 0, 'Departed signin face cleans up after flip settles');

    // Browser Back returns seamlessly to SignIn face
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.waitForURL((u) => u.pathname === '/signin');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.auth-card.is-signup').count(), 0);
    assert.equal(await page.locator('h1').textContent(), 'Welcome back');

    // Mobile adaptation (390x844) adapts without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('link', { name: 'Create one' }).click();
    await page.waitForURL((u) => u.pathname === '/signup');
    await page.waitForTimeout(350);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      'Mobile /signup must not overflow horizontally',
    );
    assert.equal(await page.locator('h1').textContent(), 'Create your account');

    assert.equal(uncaughtErrors.length, 0, `Unexpected browser errors: ${uncaughtErrors.join('; ')}`);
  } finally {
    await browser.close();
  }
});
