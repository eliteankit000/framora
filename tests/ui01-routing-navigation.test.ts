/**
 * FRAMORA UI-01 Routing & Navigation End-to-End Verification Suite
 *
 * Verifies:
 * 1. Static source invariants (light-only, no ClaudeCodeShell on active routes,
 *    zero stale legacy /app/* links in pages/components, SPA breadcrumb Links).
 * 2. Real Chromium browser routing against the real Express API + Vite SPA:
 *    - Public routes (/, /signin, /signup)
 *    - Auth guard & safe returnUrl preservation (?project=... across signin)
 *    - /app -> /app/chat default workspace mounting real ChatWorkspace
 *    - All 16 canonical routes & titles (including Dashboard title, Admin guard)
 *    - Legacy redirects (/classic, /code, /app/code, /app/studios, /app/*)
 *      preserving query params (?project=..., ?tab=..., etc.) and /app/projects/:id
 *    - Project context (?project=<id>) across sidebar Studios links & Topbar
 *    - Active sidebar highlights & aria-current on Chat, Projects, Conversation vs Workspace
 *    - SPA breadcrumb clicks (no full-page reload)
 *    - Browser back/forward navigation without history traps or redirect loops
 *    - Admin route protection (non-admin denied + working SPA fallback; MFA admin allowed)
 *    - Unknown * routes render clean 404 with SPA navigation back to /app/chat
 *    - Responsive desktop (1440x900), tablet (768x1024), and mobile (390x844) layouts
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

declare const document: any;
declare const window: any;
declare const PopStateEvent: any;

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO_ROOT = path.resolve(process.cwd());

// Force isolated in-memory database and ephemeral MFA key before importing server modules.
delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_API;
delete process.env.DATABASE_URL_WORKER;
process.env.NODE_ENV = 'test';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-ui01-test-'));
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

const { app } = await import('../server/index.ts');
const { db } = await import('../server/db.ts');
const { totpCode } = await import('../server/lib/auth.ts');
const express = (await import('express')).default;
const { build: viteBuild } = await import('vite');

after(() => {
  db.close();
});

function listActiveSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'claude-shell') continue;
      out.push(...listActiveSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('Static UI-01 routing & theme invariants', () => {
  const appTsx = fs.readFileSync(path.join(REPO_ROOT, 'src', 'App.tsx'), 'utf8');
  assert.ok(!appTsx.includes('ClaudeCodeShell'), 'src/App.tsx must not reference ClaudeCodeShell');

  const uiTsx = fs.readFileSync(path.join(REPO_ROOT, 'src', 'components', 'ui.tsx'), 'utf8');
  assert.ok(uiTsx.includes('<Link className="hover:text-ink transition-colors" to={b.href}>'), 'PageHeader breadcrumbs must use React Router Link');

  const stylesCss = fs.readFileSync(path.join(REPO_ROOT, 'src', 'styles.css'), 'utf8');
  assert.ok(stylesCss.includes('color-scheme: light only'), 'src/styles.css must enforce light-only color scheme');
  assert.ok(stylesCss.toLowerCase().includes('#6244c5'), 'src/styles.css must keep #6244c5 violet accent');

  const activeFiles = listActiveSourceFiles(path.join(REPO_ROOT, 'src'));
  const legacyLinkPattern = /(['"`])\/app\/(dashboard|projects|script|dna|references|video|library|templates|queue|settings|admin|code)(\/|\?|\1)/;

  for (const file of activeFiles) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes('ClaudeCodeShell'), `${rel} must not reference ClaudeCodeShell`);
    if (rel === 'src/App.tsx') continue;
    assert.ok(
      !legacyLinkPattern.test(content),
      `${rel} still contains non-canonical /app/* link/navigation`,
    );
  }
});

test('Live browser routing, guards, redirects, project context, and responsive layouts', { timeout: 120_000 }, async () => {
  assert.ok(fs.existsSync(CHROME_PATH), `Expected Chromium/Chrome binary at ${CHROME_PATH}`);

  // Build fresh production SPA bundle so React StrictMode double-effects do not multiply API polling in fast e2e navigation.
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    await viteBuild({ root: REPO_ROOT, mode: 'production', logLevel: 'silent' });
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }
  const distDir = path.join(REPO_ROOT, 'dist');
  app.use(express.static(distDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    return res.sendFile(path.join(distDir, 'index.html'));
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const uncaughtErrors: string[] = [];
  const severeConsoleErrors: string[] = [];
  const apiCalls: Array<{ url: string; status: number }> = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('response', (res) => {
      const u = new URL(res.url());
      if (u.pathname.startsWith('/api/')) {
        apiCalls.push({ url: u.pathname, status: res.status() });
      }
    });
    page.on('pageerror', (err) => uncaughtErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        // Initial unauthenticated AuthProvider check (/api/auth/me) returns HTTP 401 intentionally.
        if (!txt.includes('status of 401')) {
          severeConsoleErrors.push(txt);
        }
      }
    });

    const expectNoClaudeShell = async (label: string) => {
      const hasClaudeShell = await page.evaluate(() => Boolean(document.querySelector('.claude-shell, .claude-theme-dark')));
      assert.equal(hasClaudeShell, false, `ClaudeCodeShell must not mount on ${label}`);
    };

    /* ---------------------- 1. Public & Unauthenticated ---------------------- */
    console.log('[ui01] step 1: public & unauthenticated routes');
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Sign in' }).first().waitFor({ timeout: 15_000 });
    await expectNoClaudeShell('/');

    await page.goto(`${baseUrl}/classic`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/', '/classic must redirect cleanly to /');

    await page.goto(`${baseUrl}/code`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', '/code must redirect via auth guard to /signin');

    await page.goto(`${baseUrl}/app`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', '/app unauthenticated must redirect to /signin');

    await page.goto(`${baseUrl}/app/studios/video?project=pending_p`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', 'Protected deep link unauthenticated must redirect to /signin');
    const savedState = await page.evaluate(() => window.history.state?.usr?.from);
    assert.equal(savedState, '/app/studios/video?project=pending_p', 'RequireAuth must preserve pathname+search in state.from');

    /* ------------------ 2. SignUp -> Default /app/chat Entry ------------------ */
    console.log('[ui01] step 2: signup -> /app/chat');
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    const creatorEmail = `ui01-creator-${Date.now()}@framora.test`;
    const creatorPass = 'CreatorPass!2026';
    await page.getByLabel('Display name').fill('UI01 Creator');
    await page.getByLabel('Work email').fill(creatorEmail);
    await page.locator('input[type="password"]').nth(0).fill(creatorPass);
    await page.locator('input[type="password"]').nth(1).fill(creatorPass);
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/chat');
    await page.getByRole('heading', { name: 'New Chat' }).waitFor();
    await expectNoClaudeShell('/app/chat');

    // Create 2 projects via same-origin browser fetch using authenticated session cookie.
    const [proj1Id, proj2Id] = await page.evaluate(async () => {
      const ids: string[] = [];
      for (const name of ['Project Alpha', 'Project Beta']) {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, description: 'UI01 routing test', language: 'en', format: 'short' }),
        });
        if (!res.ok) throw new Error(`Create project failed: ${res.status}`);
        const data = (await res.json()) as { project: { id: string } };
        ids.push(data.project.id);
      }
      return ids;
    });

    /* ------------- 3. SignOut + Protected Return-URL SignIn Flow ------------- */
    console.log('[ui01] step 3: protected deep-link return URL across signin');
    await page.evaluate(async () => {
      await fetch('/api/auth/signout', { method: 'POST' });
    });
    await page.goto(`${baseUrl}/app/studios/script?project=${encodeURIComponent(proj2Id)}`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', 'Signed out user accessing deep studio URL must land on /signin');
    await page.getByLabel('Email').fill(creatorEmail);
    await page.getByLabel('Password').fill(creatorPass);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((u) => u.pathname === '/app/studios/script' && u.searchParams.get('project') === proj2Id);
    await page.getByRole('heading', { name: 'Script Studio', level: 1 }).nth(1).waitFor();

    /* -------------------- 4. All Canonical Authenticated Routes -------------------- */
    console.log('[ui01] step 4: canonical authenticated routes (via SPA navigation + direct entry)');
    await page.goto(`${baseUrl}/app`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/app/chat', '/app must redirect authenticated user to /app/chat');
    await expectNoClaudeShell('/app/chat');

    await page.goto(`${baseUrl}/app/studios`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/app/studios/projects', '/app/studios index must redirect to /app/studios/projects');

    // Use client-side router navigation for route checks to exercise real SPA transitions
    // without multiplying cold page-reload API fetches against the 90/60s project rate limiter.
    const navigateSpa = async (targetPath: string) => {
      await page.evaluate((p) => {
        window.history.pushState({}, '', p);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, targetPath);
    };

    const canonicalRoutes: Array<[string, string, string | RegExp]> = [
      ['/app/studios/dashboard', 'Dashboard', /UI01/],
      ['/app/studios/projects', 'Projects', 'Projects'],
      ['/app/studios/script', 'Script Studio', 'Script Studio'],
      ['/app/studios/dna', 'DNA Analyzer', 'Viral Script DNA Analyzer'],
      ['/app/studios/references', 'Reference Studio', 'Reference Studio'],
      ['/app/studios/video', 'Video Studio', 'Video Studio'],
      ['/app/studios/library', 'Library', 'Animation Library'],
      ['/app/studios/templates', 'Templates', 'Animation Library'],
      ['/app/studios/queue', 'Render Queue', 'Render Queue'],
      ['/app/studios/settings', 'Settings', 'Settings'],
    ];

    for (const [route, shellTitle, pageHeading] of canonicalRoutes) {
      await navigateSpa(route);
      await page.locator('header h1').filter({ hasText: shellTitle }).waitFor();
      await page.getByRole('heading', { name: pageHeading }).first().waitFor();
      assert.equal(new URL(page.url()).pathname, route, `Canonical route stayed at ${route}`);
      await expectNoClaudeShell(route);
    }

    /* ---------------- 5. Non-Admin Guard on /app/studios/admin ---------------- */
    console.log('[ui01] step 5: non-admin guard');
    await page.goto(`${baseUrl}/app/studios/admin`, { waitUntil: 'networkidle' });
    await page.getByText('Admin access required').waitFor();
    await page.getByRole('link', { name: 'Back to workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/chat');

    /* --------- 6. Legacy Redirects Preserving Query & Project Params --------- */
    console.log('[ui01] step 6: legacy redirects preserving query params');
    const legacyChecks: Array<[string, string, string | null]> = [
      ['/app/code', '/app/chat', null],
      ['/app/dashboard', '/app/studios/dashboard', null],
      ['/app/projects', '/app/studios/projects', null],
      [`/app/projects/${proj1Id}?tab=script`, `/app/studios/projects/${proj1Id}`, 'tab=script'],
      [`/app/script?project=${proj2Id}`, '/app/studios/script', `project=${proj2Id}`],
      ['/app/dna', '/app/studios/dna', null],
      [`/app/references?project=${proj2Id}`, '/app/studios/references', `project=${proj2Id}`],
      [`/app/video?project=${proj2Id}`, '/app/studios/video', `project=${proj2Id}`],
      ['/app/library', '/app/studios/library', null],
      ['/app/templates?tab=references', '/app/studios/templates', 'tab=references'],
      ['/app/queue', '/app/studios/queue', null],
      ['/app/settings', '/app/studios/settings', null],
    ];
    for (const [legacyUrl, expectedPath, expectedSearchFragment] of legacyChecks) {
      await navigateSpa(legacyUrl);
      await page.waitForURL((u) => u.pathname === expectedPath);
      const current = new URL(page.url());
      if (expectedSearchFragment) {
        assert.ok(current.search.includes(expectedSearchFragment), `${legacyUrl} must preserve ${expectedSearchFragment}, got ${current.search}`);
      }
    }

    /* ----- 7. Project Context Continuity & Sidebar Active State Highlight ----- */
    console.log('[ui01] step 7: project context & sidebar active states');
    await navigateSpa(`/app/chat?project=${encodeURIComponent(proj2Id)}`);
    await page.waitForURL((u) => u.pathname === '/app/chat' && u.searchParams.get('project') === proj2Id);
    await page.getByRole('heading', { name: 'Project Beta' }).waitFor();

    // Verify topbar Video Studio link carries ?project=proj2Id and Recents marks Project Beta as aria-current="page"
    const topbarVideoHref = await page.locator('header a[title="Video Studio"]').getAttribute('href');
    assert.equal(topbarVideoHref, `/app/studios/video?project=${encodeURIComponent(proj2Id)}`);

    const recentActive = await page
      .locator(`aside[aria-label="FRAMORA navigation"] a[href="/app/chat?project=${encodeURIComponent(proj2Id)}"]`)
      .first()
      .getAttribute('aria-current');
    assert.equal(recentActive, 'page', 'Active chat project in sidebar Recents must have aria-current="page"');

    // Click Studios -> Video Studio in sidebar and verify project param is preserved + nav highlighted
    await page.locator('aside[aria-label="FRAMORA navigation"] nav[aria-label="Studios"] a', { hasText: 'Video Studio' }).click();
    await page.waitForURL((u) => u.pathname === '/app/studios/video' && u.searchParams.get('project') === proj2Id);
    const videoNavCurrent = await page
      .locator('aside[aria-label="FRAMORA navigation"] nav[aria-label="Studios"] a', { hasText: 'Video Studio' })
      .getAttribute('aria-current');
    assert.equal(videoNavCurrent, 'page', 'Video Studio nav item must have aria-current="page"');

    // Verify Project Workspace nested route active states (Projects active, Workspace active, Conversation NOT aria-current)
    await navigateSpa(`/app/studios/projects/${proj2Id}`);
    await page.waitForURL((u) => u.pathname === `/app/studios/projects/${proj2Id}`);
    await page.getByRole('heading', { name: 'Project Beta' }).waitFor();
    const projectsPrimaryCurrent = await page
      .locator('aside[aria-label="FRAMORA navigation"] nav[aria-label="Primary navigation"] a', { hasText: 'Projects' })
      .getAttribute('aria-current');
    assert.equal(projectsPrimaryCurrent, 'page', 'Projects primary nav item must stay active on /app/studios/projects/:id');

    const projBtn = page.locator(`aside[aria-label="FRAMORA navigation"] button[aria-controls="proj-${proj2Id}"]`);
    if ((await projBtn.getAttribute('aria-expanded')) !== 'true') {
      await projBtn.click();
    }
    const convCurrent = await page.locator(`#proj-${proj2Id} a`, { hasText: 'Conversation' }).getAttribute('aria-current');
    const wsCurrent = await page.locator(`#proj-${proj2Id} a`, { hasText: 'Workspace' }).getAttribute('aria-current');
    assert.equal(convCurrent, null, 'Conversation sub-link must not be aria-current on Workspace page');
    assert.equal(wsCurrent, 'page', 'Workspace sub-link must be aria-current on Workspace page');

    /* --------- 8. SPA Breadcrumbs & Browser Back/Forward Navigation --------- */
    console.log('[ui01] step 8: breadcrumbs & back/forward history');
    await page.evaluate(() => { window.__ui01SpaAlive = true; });
    await page.locator('main nav a', { hasText: 'Projects' }).click(); // Breadcrumb click
    await page.waitForURL((u) => u.pathname === '/app/studios/projects');
    const spaAlive = await page.evaluate(() => window.__ui01SpaAlive === true);
    assert.equal(spaAlive, true, 'Breadcrumb click must navigate client-side without full document reload');

    // Navigate sequentially and verify clean Back/Forward without ?project auto-replace trap
    await page.locator(`main a[href="/app/studios/projects/${proj1Id}"]`).first().click();
    await page.waitForURL((u) => u.pathname === `/app/studios/projects/${proj1Id}`);
    await page.locator('aside[aria-label="FRAMORA navigation"] nav[aria-label="Studios"] a', { hasText: 'Video Studio' }).click();
    await page.waitForURL((u) => u.pathname === '/app/studios/video' && u.searchParams.get('project') === proj1Id);

    await page.goBack();
    await page.waitForURL((u) => u.pathname === `/app/studios/projects/${proj1Id}`);
    await page.goBack();
    await page.waitForURL((u) => u.pathname === '/app/studios/projects');
    await page.goForward();
    await page.waitForURL((u) => u.pathname === `/app/studios/projects/${proj1Id}`);

    /* ------------------ 9. Unknown * Routes Render Clean 404 ------------------ */
    console.log('[ui01] step 9: unknown * routes');
    await navigateSpa('/nonexistent-public-route');
    await page.getByText('Page not found').waitFor();
    await page.getByRole('link', { name: 'Back to workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/chat');

    /* ---------------- 10. Responsive Viewports (1440 / 768 / 390) ---------------- */
    console.log('[ui01] step 10: responsive viewports');
    // Desktop collapse toggle via Ctrl+B
    await page.setViewportSize({ width: 1440, height: 900 });
    const aside = page.locator('aside[aria-label="FRAMORA navigation"]');
    await aside.waitFor({ state: 'visible' });
    const openWidth = await aside.evaluate((el) => el.getBoundingClientRect().width);
    await page.keyboard.press('Control+b');
    await page.waitForTimeout(320);
    const collapsedWidth = await aside.evaluate((el) => el.getBoundingClientRect().width);
    assert.ok(openWidth >= 260 && collapsedWidth <= 80, `Expected desktop sidebar collapse (${openWidth} -> ${collapsedWidth})`);
    await page.keyboard.press('Control+b'); // restore open

    for (const vp of [
      { width: 768, height: 1024, name: 'tablet' },
      { width: 390, height: 844, name: 'mobile' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await navigateSpa('/app/studios/dashboard');
      assert.equal(await aside.isVisible(), false, `Desktop sidebar must be hidden on ${vp.name}`);

      const menuBtn = page.getByRole('button', { name: 'Open navigation' });
      await menuBtn.waitFor({ state: 'visible' });
      const menuRect = await menuBtn.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, insideHeader: Boolean(el.closest('header')) };
      });
      assert.equal(menuRect.insideHeader, true, `Mobile menu button must sit inside top header on ${vp.name}`);
      assert.ok(menuRect.top >= 0 && menuRect.bottom <= 60, `Mobile menu button must be near top of viewport on ${vp.name}`);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      assert.equal(overflow, false, `No horizontal overflow allowed on ${vp.name}`);

      await menuBtn.click();
      const drawer = page.locator('aside.sidebar-drawer');
      await drawer.waitFor({ state: 'visible' });
      await drawer.locator('a', { hasText: 'Projects' }).first().click();
      await page.waitForURL((u) => u.pathname === '/app/studios/projects');
      assert.equal(await drawer.count(), 0, `Mobile drawer must auto-close after navigation on ${vp.name}`);
    }

    /* ---------------- 11. Admin Route Access (With TOTP MFA) ---------------- */
    console.log('[ui01] step 11: admin access & MFA guard');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    await page.evaluate(async () => { await fetch('/api/auth/signout', { method: 'POST' }); });

    const adminEmail = `ui01-admin-${Date.now()}@framora.test`;
    const adminPass = 'AdminSecure!2026';
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    await page.getByLabel('Display name').fill('UI01 Admin');
    await page.getByLabel('Work email').fill(adminEmail);
    await page.locator('input[type="password"]').nth(0).fill(adminPass);
    await page.locator('input[type="password"]').nth(1).fill(adminPass);
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/chat');

    // Enroll MFA as user, verify secret, then elevate role='admin' in test DB and sign in cleanly via /signin + TOTP.
    const secret = await page.evaluate(async (pwd) => {
      const enrollRes = await fetch('/api/auth/mfa/enroll', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword: pwd }),
      });
      if (!enrollRes.ok) throw new Error(`MFA enroll failed: ${enrollRes.status}`);
      const { secret: sec } = (await enrollRes.json()) as { secret: string };
      return sec;
    }, adminPass);

    // Confirm with previous step (S - 1) so immediate sign-in at current step S satisfies TOTP replay protection.
    const currentStep = Math.floor(Date.now() / 30000);
    const confirmCode = totpCode(secret, currentStep - 1);
    await page.evaluate(async (c) => {
      const confirmRes = await fetch('/api/auth/mfa/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: c }),
      });
      if (!confirmRes.ok) throw new Error(`MFA confirm failed: ${confirmRes.status}`);
      await fetch('/api/auth/signout', { method: 'POST' });
    }, confirmCode);

    db.prepare("UPDATE users SET role = 'admin', email_verified = 1 WHERE email = ?").run(adminEmail);

    await page.goto(`${baseUrl}/app/admin`, { waitUntil: 'networkidle' });
    assert.equal(new URL(page.url()).pathname, '/signin', 'Signed out admin accessing /app/admin must land on /signin');
    await page.getByLabel('Email').fill(adminEmail);
    await page.getByLabel('Password').fill(adminPass);
    await page.getByRole('button', { name: 'Sign in' }).click();
    // Password step prompts for MFA code
    await page.getByLabel('Authenticator code').fill(totpCode(secret, currentStep));
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((u) => u.pathname === '/app/studios/admin');
    await page.getByRole('heading', { name: 'Admin Console' }).first().waitFor();
    await expectNoClaudeShell('/app/studios/admin');

    assert.deepEqual(uncaughtErrors, [], `Expected zero uncaught page errors, got: ${uncaughtErrors.join('; ')}`);
    assert.deepEqual(severeConsoleErrors, [], `Expected zero console errors, got: ${severeConsoleErrors.join('; ')}`);
  } catch (err) {
    const byUrl = apiCalls.reduce<Record<string, number>>((acc, c) => {
      acc[c.url] = (acc[c.url] ?? 0) + 1;
      return acc;
    }, {});
    console.log('[ui01 failure api summary]', JSON.stringify({
      error: String(err),
      apiCallCount: apiCalls.length,
      topEndpoints: Object.entries(byUrl).sort((a, b) => b[1] - a[1]).slice(0, 12),
      status429Urls: apiCalls.filter((c) => c.status === 429).map((c) => c.url),
      uncaughtErrors,
      severeConsoleErrors: severeConsoleErrors.slice(0, 10),
    }, null, 2));
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      const active = pages[0];
      if (active) {
        const snap = await active.evaluate(() => ({
          url: window.location.href,
          title: document.title,
          text: document.body?.innerText?.slice(0, 800) ?? '',
        }));
        console.log('[ui01 failure dom]', JSON.stringify(snap, null, 2));
      }
    } catch (snapErr) {
      console.log('[ui01 snapErr]', String(snapErr));
    }
    throw err;
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
