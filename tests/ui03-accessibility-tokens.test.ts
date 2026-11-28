/**
 * FRAMORA UI-03 Accessibility & Design Token Verification Suite
 *
 * Verifies:
 * 1. Token normalization & zero arbitrary neutral hex warnings (`npm run design:check`).
 * 2. Exact WCAG 2.2 contrast ratios (>= 4.5:1 normal text, >= 3:1 interactive controls)
 *    for approved light-only tokens and semantic status-ink companions.
 * 3. Real Chromium keyboard, ARIA, dialog focus-management, landmark/heading hierarchy,
 *    accessible control labeling, and responsive overflow checks across public and studio routes.
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

declare const document: any;
declare const window: any;

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO_ROOT = path.resolve(process.cwd());

delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_API;
delete process.env.DATABASE_URL_WORKER;
process.env.NODE_ENV = 'test';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-ui03-test-'));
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
const express = (await import('express')).default;
const { build: viteBuild } = await import('vite');

after(() => {
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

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

test('UI-03 static token normalization, zero warnings, and WCAG contrast baseline', () => {
  const checkOut = execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'check-design.js')], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.ok(checkOut.includes('0 violations, 0 warnings'), `Expected 0 violations & 0 warnings from design:check, got:\n${checkOut}`);

  const activeFiles = listActiveSourceFiles(path.join(REPO_ROOT, 'src'));
  for (const file of activeFiles) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes('placeholder:text-muted/70'), `${rel} must not use low-contrast placeholder:text-muted/70`);
    if (rel.startsWith('src/pages/') || rel.startsWith('src/components/')) {
      assert.ok(!/\bconfirm\s*\(/.test(content), `${rel} must use ConfirmDialog instead of blocking window.confirm()`);
    }
  }

  // Verified palette & WCAG AA contrast checks
  const palette = {
    bg: '#FAF9F6',
    sidebar: '#F5F4F0',
    surface: '#FFFFFF',
    subtle: '#ECEAE5',
    ink: '#262624',
    muted: '#66636D',
    control: '#8E8A84',
    accent: '#6244C5',
    accentsoft: '#F0EDFF',
    successInk: '#2A6845',
    successsoft: '#EAF3ED',
    dangerInk: '#B53D3D',
    dangersoft: '#FBEDED',
    warnInk: '#8A5E18',
    warnsoft: '#FAF1E2',
    info: '#4A6FA5',
    infosoft: '#EDF1F8',
  };

  const textPairs: Array<[string, string, string]> = [
    ['ink on bg', palette.ink, palette.bg],
    ['ink on surface', palette.ink, palette.surface],
    ['ink on sidebar', palette.ink, palette.sidebar],
    ['ink on subtle', palette.ink, palette.subtle],
    ['muted on bg', palette.muted, palette.bg],
    ['muted on surface', palette.muted, palette.surface],
    ['muted on sidebar', palette.muted, palette.sidebar],
    ['muted on subtle', palette.muted, palette.subtle],
    ['white on accent', '#FFFFFF', palette.accent],
    ['accent on bg', palette.accent, palette.bg],
    ['accent on accentsoft', palette.accent, palette.accentsoft],
    ['successInk on successsoft', palette.successInk, palette.successsoft],
    ['successInk on surface', palette.successInk, palette.surface],
    ['dangerInk on dangersoft', palette.dangerInk, palette.dangersoft],
    ['dangerInk on surface', palette.dangerInk, palette.surface],
    ['warnInk on warnsoft', palette.warnInk, palette.warnsoft],
    ['warnInk on surface', palette.warnInk, palette.surface],
    ['info on infosoft', palette.info, palette.infosoft],
  ];

  for (const [label, fg, bg] of textPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `Expected ${label} contrast >= 4.5:1, got ${ratio}:1`);
  }

  const switchOffRatio = contrastRatio(palette.control, palette.surface);
  assert.ok(switchOffRatio >= 3.0, `Expected Switch off-track control contrast >= 3.0:1, got ${switchOffRatio}:1`);
});

test('UI-03 Chromium accessibility, keyboard flows, dialogs, headings, labels, and responsive audit', { timeout: 120_000 }, async () => {
  assert.ok(fs.existsSync(CHROME_PATH), `Expected Chrome binary at ${CHROME_PATH}`);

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

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('status of 401')) {
        consoleErrors.push(msg.text());
      }
    });

    const auditDomA11y = async (routeLabel: string) => {
      await page.waitForSelector('h1', { timeout: 15_000 });
      await page.waitForFunction(() => document.querySelectorAll('.skeleton').length === 0, null, { timeout: 15_000 });
      const report = await page.evaluate(`(() => {
        function isVisible(el) {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          if (el.closest('[hidden],[aria-hidden="true"]')) return false;
          return el.getClientRects().length > 0;
        }

        const h1s = Array.from(document.querySelectorAll('h1')).filter(isVisible);
        const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
          .filter(isVisible)
          .map((el) => Number(el.tagName.slice(1)));

        const skippedLevels = [];
        for (let i = 1; i < headings.length; i++) {
          if (headings[i] - headings[i - 1] > 1) {
            skippedLevels.push('h' + headings[i - 1] + ' -> h' + headings[i]);
          }
        }

        function getAccName(el) {
          const aria = el.getAttribute('aria-label');
          if (aria && aria.trim()) return aria.trim();
          const labelledBy = el.getAttribute('aria-labelledby');
          if (labelledBy) {
            const text = labelledBy
              .split(/\\s+/)
              .map((id) => (document.getElementById(id)?.textContent || '').trim())
              .join(' ')
              .trim();
            if (text) return text;
          }
          if (el.id) {
            const explicitLabel = document.querySelector('label[for="' + el.id + '"]');
            if (explicitLabel && explicitLabel.textContent && explicitLabel.textContent.trim()) {
              return explicitLabel.textContent.trim();
            }
          }
          const wrapLabel = el.closest('label');
          if (wrapLabel && wrapLabel.textContent && wrapLabel.textContent.trim()) return wrapLabel.textContent.trim();
          const title = el.getAttribute('title');
          if (title && title.trim()) return title.trim();
          const text = (el.innerText || el.textContent || '').trim();
          if (text) return text;
          const imgAlt = Array.from(el.querySelectorAll('img[alt]'))
            .map((img) => img.getAttribute('alt') || '')
            .join(' ')
            .trim();
          return imgAlt;
        }

        const unlabeledControls = [];
        const controls = Array.from(document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea'));
        for (const el of controls) {
          if (!isVisible(el)) continue;
          const name = getAccName(el);
          if (!name) {
            unlabeledControls.push(el.tagName.toLowerCase() + '.' + (el.className ? String(el.className).slice(0, 40) : ''));
          }
        }

        return {
          hasMain: Boolean(document.querySelector('main')),
          h1Count: h1s.length,
          skippedLevels,
          unlabeledControls,
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      })()`) as {
        hasMain: boolean;
        h1Count: number;
        skippedLevels: string[];
        unlabeledControls: string[];
        overflowX: boolean;
      };

      assert.equal(report.hasMain, true, `${routeLabel}: missing <main> landmark`);
      assert.equal(report.h1Count, 1, `${routeLabel}: expected exactly 1 visible <h1>, got ${report.h1Count}`);
      assert.deepEqual(report.skippedLevels, [], `${routeLabel}: skipped heading hierarchy (${report.skippedLevels.join(', ')})`);
      assert.deepEqual(report.unlabeledControls, [], `${routeLabel}: unlabeled interactive controls (${report.unlabeledControls.join(', ')})`);
      assert.equal(report.overflowX, false, `${routeLabel}: horizontal overflow detected`);
    };

    /* ---------------------- 1. Public Landing Page Audit ---------------------- */
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { level: 1 }).waitFor();
    await auditDomA11y('Landing /');

    // Keyboard Skip link works on Tab -> Enter
    await page.keyboard.press('Tab');
    const skipText = await page.evaluate(() => document.activeElement?.textContent?.trim());
    assert.equal(skipText, 'Skip to main content', 'First Tab stop on Landing must be Skip to main content');
    await page.keyboard.press('Enter');
    const focusedMain = await page.evaluate(() => document.activeElement?.id);
    assert.equal(focusedMain, 'main-content', 'Activating skip link must focus #main-content');

    // Mobile Landing nav toggle exposes aria-expanded
    await page.setViewportSize({ width: 390, height: 844 });
    const landingMenuBtn = page.getByRole('button', { name: 'Open navigation menu' });
    assert.equal(await landingMenuBtn.getAttribute('aria-expanded'), 'false');
    await landingMenuBtn.click();
    const closeLandingMenuBtn = page.getByRole('button', { name: 'Close navigation menu' });
    assert.equal(await closeLandingMenuBtn.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.getElementById('landing-mobile-nav') !== null), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await page.setViewportSize({ width: 1440, height: 900 });

    /* ------------------- 2. SignUp Form Labels & Error Alert ------------------- */
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    await auditDomA11y('/signup');

    const pwAriaDesc = await page.getByLabel('Password', { exact: true }).getAttribute('aria-describedby');
    assert.ok(pwAriaDesc, 'Password field must connect aria-describedby to its hint text');

    const email = `ui03-creator-${Date.now()}@framora.test`;
    const pass = 'StrongPass!2026';
    await page.getByLabel('Display name').fill('UI03 Creator');
    await page.getByLabel('Work email').fill(email);
    await page.locator('input[type="password"]').nth(0).fill(pass);
    await page.locator('input[type="password"]').nth(1).fill('DifferentPass!2026');
    await page.getByRole('button', { name: 'Create workspace' }).click();

    await page.getByRole('alert').filter({ hasText: 'Passwords do not match' }).waitFor();
    const strengthNotice = await page.getByText(/Password strength:/).textContent();
    assert.ok(strengthNotice && strengthNotice.includes('Password strength:'), 'Password strength must be exposed in text, not color alone');

    await page.locator('input[type="password"]').nth(1).fill(pass);
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL((u) => u.pathname === '/app/chat');
    await page.getByRole('heading', { name: 'New Chat' }).waitFor();

    /* ---------------- 3. AppShell Skip Link, Dropdown, Chat ---------------- */
    await auditDomA11y('/app/chat');
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'Skip to main content',
      'First Tab stop in AppShell must be Skip to main content',
    );
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');

    // Account dropdown keyboard ARIA flow
    const accountTrigger = page.getByRole('button', { name: 'Open account menu' });
    assert.equal(await accountTrigger.getAttribute('aria-haspopup'), 'menu');
    assert.equal(await accountTrigger.getAttribute('aria-expanded'), 'false');
    await accountTrigger.focus();
    await page.keyboard.press('Enter');
    assert.equal(await accountTrigger.getAttribute('aria-expanded'), 'true');
    await page.getByRole('menu').waitFor();
    const activeRoleAfterOpen = await page.evaluate(() => document.activeElement?.getAttribute('role'));
    assert.equal(activeRoleAfterOpen, 'menuitem', 'Opening Dropdown must focus first menuitem');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('menu').count(), 0, 'Escape must close Dropdown');
    assert.equal(await accountTrigger.getAttribute('aria-expanded'), 'false');
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
      'Open account menu',
      'Escape must restore focus to Dropdown trigger',
    );

    /* ---------- 4. Modal Focus Trap + Escape Restore & ConfirmDialog ---------- */
    await page.goto(`${baseUrl}/app/studios/projects`, { waitUntil: 'networkidle' });
    await auditDomA11y('/app/studios/projects');

    const newProjBtn = page.getByRole('button', { name: 'New project' });
    await newProjBtn.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ state: 'visible' });
    assert.equal(await dialog.getAttribute('aria-modal'), 'true');
    const labelledBy = await dialog.getAttribute('aria-labelledby');
    assert.ok(labelledBy && (await page.evaluate((id) => document.getElementById(id)?.textContent?.trim(), labelledBy)) === 'New project');

    await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement));
    // Cycle Tab 10 times and assert focus stays inside [role="dialog"]
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      const stayedInside = await page.evaluate(() => Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement)));
      assert.equal(stayedInside, true, `Modal Tab trap escaped dialog on step ${i + 1}`);
    }

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'New project',
      'Closing Modal with Escape must restore focus to triggering New project button',
    );

    // Create a real project cleanly via Modal UI (creating navigates to /app/studios/projects/:id)
    await newProjBtn.click();
    await page.getByLabel('Project name').fill('Accessible Motion');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.waitForURL((u) => /^\/app\/studios\/projects\/[^/]+$/.test(u.pathname));
    const projectId = new URL(page.url()).pathname.split('/').pop() ?? '';
    assert.ok(projectId, 'Expected created project ID');

    // Return to /app/studios/projects and verify ConfirmDialog replaces native window.confirm() on delete
    await page.goto(`${baseUrl}/app/studios/projects`, { waitUntil: 'networkidle' });
    await page.locator('#main-content').getByRole('link', { name: 'Accessible Motion' }).waitFor();
    await page.getByRole('button', { name: 'Project actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const alertDialog = page.getByRole('alertdialog');
    await alertDialog.waitFor({ state: 'visible' });
    assert.equal(await alertDialog.getAttribute('aria-modal'), 'true');
    await page.keyboard.press('Escape');
    await alertDialog.waitFor({ state: 'hidden' });
    // Cancel via Escape kept project alive
    await page.locator('#main-content').getByRole('link', { name: 'Accessible Motion' }).waitFor();

    /* --------- 5. Dashboard Keyboard Cards & Progressbar Semantics --------- */
    await page.goto(`${baseUrl}/app/studios/dashboard`, { waitUntil: 'networkidle' });
    await page.locator('#main-content').getByRole('link', { name: /Accessible Motion/ }).waitFor();
    await auditDomA11y('/app/studios/dashboard');
    assert.ok((await page.getByRole('progressbar').count()) >= 3, 'Expected quota progressbar roles on Dashboard');

    /* ------------ 6. ProjectWorkspace Tabs Arrow Keyboard Nav ------------ */
    await page.goto(`${baseUrl}/app/studios/projects/${projectId}`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { level: 1, name: 'Accessible Motion' }).waitFor();
    await auditDomA11y('/app/studios/projects/:id');
    const overviewTab = page.getByRole('tab', { name: 'Overview' });
    await overviewTab.focus();
    await page.keyboard.press('ArrowRight');
    const scriptsTab = page.getByRole('tab', { name: /Scripts/ });
    assert.equal(await scriptsTab.getAttribute('aria-selected'), 'true', 'ArrowRight in Tabs must activate Scripts tab');

    /* ------------------ 7. Remaining Studio Routes Sweep ------------------ */
    for (const route of [
      `/app/studios/script?project=${projectId}`,
      '/app/studios/dna',
      `/app/studios/references?project=${projectId}`,
      `/app/studios/video?project=${projectId}`,
      '/app/studios/library',
      '/app/studios/templates',
      '/app/studios/queue',
      '/app/studios/settings',
    ]) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('h1');
      await auditDomA11y(route);
    }

    // Settings current section marker
    const profileBtn = page.getByRole('button', { name: 'Profile', exact: true });
    assert.equal(await profileBtn.getAttribute('aria-current'), 'page');

    /* ----------- 8. Responsive Overflow & Mobile Drawer Escape ----------- */
    const viewports = [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'tablet', width: 768, height: 1024 },
      { name: 'mobile', width: 390, height: 844 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/app/chat', '/app/studios/dashboard', '/app/studios/projects', '/app/studios/settings']) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        assert.equal(overflow, false, `${vp.name} horizontal overflow on ${route}`);
      }
      if (vp.width < 1024) {
        const menuTrigger = page.getByRole('button', { name: 'Open navigation' });
        await menuTrigger.focus();
        await menuTrigger.click();
        const drawer = page.locator('aside.sidebar-drawer[role="dialog"][aria-modal="true"]');
        await drawer.waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.querySelector('aside.sidebar-drawer')?.contains(document.activeElement));
        await page.keyboard.press('Escape');
        await drawer.waitFor({ state: 'hidden' });
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
          'Open navigation',
          `Closing mobile drawer on Escape must restore focus to Open navigation button (${vp.name})`,
        );
      }
    }

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await browser.close();
    server.close();
  }
});
