/**
 * FRAMORA Landing Page Functional, Accessibility, and Responsive Verification Suite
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

const REPO_ROOT = path.resolve(process.cwd());
const CHROME_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter((p): p is string => Boolean(p && fs.existsSync(p)));

delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_API;
delete process.env.DATABASE_URL_WORKER;
process.env.NODE_ENV = 'test';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-landing-test-'));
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

test('Landing page passes design:check and preserves SEO/brand invariants', () => {
  const checkOut = execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'check-design.js')], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.ok(checkOut.includes('0 violations, 0 warnings'), `Expected clean design:check, got:\n${checkOut}`);

  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('<title>FRAMORA — Where Ideas Become Motion</title>'));
  assert.ok(indexHtml.includes('AI-assisted video production workspace'));

  const landingTsx = fs.readFileSync(path.join(REPO_ROOT, 'src', 'pages', 'Landing.tsx'), 'utf8');
  assert.ok(!landingTsx.includes('ClaudeCodeShell'));
  assert.ok(!landingTsx.includes('dark:'));
});

test('Landing page sections, interactions, routes, accessibility, and viewports', { timeout: 120_000 }, async () => {
  assert.ok(CHROME_CANDIDATES[0], 'Expected Chromium or Edge executable for browser tests');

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
    executablePath: CHROME_CANDIDATES[0],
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

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { level: 1, name: /Where ideas\s*become motion\./i }).waitFor();

    // Verify all 11 required sections and heading hierarchy
    const audit = await page.evaluate(() => {
      const h1s = Array.from(document.querySelectorAll('h1'));
      const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((el: any) => ({
        level: Number(el.tagName.slice(1)),
        text: (el.textContent || '').trim(),
      }));
      const skipped: string[] = [];
      for (let i = 1; i < headings.length; i++) {
        if (headings[i].level - headings[i - 1].level > 1) {
          skipped.push(`h${headings[i - 1].level} -> h${headings[i].level}`);
        }
      }

      const anchors = Array.from(document.querySelectorAll('a[href^="#"]')).map((a: any) =>
        a.getAttribute('href'),
      );
      const missingAnchors = anchors.filter((href) => {
        if (!href || href === '#') return true;
        return !document.getElementById(href.slice(1));
      });

      const brokenImages = Array.from(document.querySelectorAll('img')).filter(
        (img: any) => !img.complete || img.naturalWidth === 0,
      ).length;

      return {
        h1Count: h1s.length,
        skipped,
        missingAnchors,
        brokenImages,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        text: document.body.innerText,
      };
    });

    assert.equal(audit.h1Count, 1);
    assert.deepEqual(audit.skipped, []);
    assert.deepEqual(audit.missingAnchors, []);
    assert.equal(audit.brokenImages, 0);
    assert.equal(audit.overflowX, false);

    assert.ok(!audit.text.includes('Security is a release gate, not a feature'), 'Old security heading must be removed');
    assert.ok(!audit.text.includes('Your work deserves control at every stage.'), 'Old security section heading must be removed');
    assert.ok(!audit.text.includes('Server-side authorization'), 'Internal security card must be removed from public experience section');
    assert.ok(!audit.text.includes('ClamAV'), 'Internal ClamAV disclosure must be removed from public experience section');
    assert.ok(!audit.text.includes('EBU R128'), 'Internal EBU R128 details must be removed from public experience section');

    for (const requiredPhrase of [
      'AI assists. You decide. Code creates the output.',
      'Start with an idea. Build a complete video plan.',
      'Your footage. Your vision. A more controlled editing workflow.',
      'Script Studio',
      'DNA Analyzer',
      'Reference Studio',
      'Video Studio',
      'Four steps, each one auditable',
      'THE FRAMORA EXPERIENCE',
      'Your entire creative process. Connected.',
      'ILLUSTRATIVE WORKSPACE PREVIEW',
      'YOUR PROJECT CONTEXT',
      'SHARED COMPOSER',
      'One connected workspace',
      'AI-assisted creativity',
      'Creative control through conversation',
      'From planning to production',
      'Built on evidence, not inflated promises',
      'Your next video starts with an idea.',
    ]) {
      assert.ok(audit.text.includes(requiredPhrase), `Missing landing copy: "${requiredPhrase}"`);
    }

    // Verify header and footer FRAM/ORA wordmark matches auth branding while preserving icon asset
    const wordmarkChecks = await page.evaluate(() => {
      return ['header', 'footer'].map((region) => {
        const container = document.querySelector(region);
        const img = container?.querySelector('img');
        const wordmark = container?.querySelector('.landing-wordmark');
        const fram = container?.querySelector('.landing-wordmark-fram');
        const ora = container?.querySelector('.landing-wordmark-ora');
        const framRect = fram?.getBoundingClientRect();
        const oraRect = ora?.getBoundingClientRect();
        return {
          region,
          imgSrc: img?.getAttribute('src'),
          imgWidth: img?.getAttribute('width'),
          wordmarkAria: wordmark?.getAttribute('aria-label'),
          text: wordmark?.textContent,
          framColor: fram ? window.getComputedStyle(fram).color : null,
          oraColor: ora ? window.getComputedStyle(ora).color : null,
          sameLine: framRect && oraRect ? Math.abs(framRect.top - oraRect.top) < 2 : false,
          noGap: framRect && oraRect ? Math.abs(oraRect.left - framRect.right) < 2 : false,
        };
      });
    });

    for (const wm of wordmarkChecks) {
      assert.equal(wm.imgSrc, '/framora-icon.svg', `${wm.region} must preserve /framora-icon.svg`);
      assert.equal(wm.imgWidth, wm.region === 'header' ? '28' : '20');
      assert.equal(wm.wordmarkAria, 'FRAMORA');
      assert.equal(wm.text, 'FRAMORA');
      assert.equal(wm.framColor, 'rgb(37, 37, 35)', `${wm.region} FRAM must be charcoal #252523`);
      assert.equal(wm.oraColor, 'rgb(233, 135, 104)', `${wm.region} ORA must be FRAMORA orange #e98768`);
      assert.equal(wm.sameLine, true, `${wm.region} FRAM and ORA must stay on one line`);
      assert.equal(wm.noGap, true, `${wm.region} FRAM and ORA must have zero gap`);
    }

    // Verify interactive hero storyboard shot selector updates selection cleanly
    const shot3Btn = page.getByRole('button', { name: /03\s+05\.5s/i });
    await shot3Btn.click();
    assert.equal(await shot3Btn.getAttribute('aria-pressed'), 'true');
    await page.getByText('Shot 03 — Footage Cut').waitFor();

    // Verify Skip to main content keyboard flow
    await page.reload({ waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'Skip to main content',
    );
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');

    // Verify CTA routes navigate to /signup and /signin without modifying auth
    await page.locator('main').getByRole('link', { name: /Start free beta/i }).first().click();
    await page.waitForURL((u) => u.pathname === '/signup');

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.locator('header').getByRole('link', { name: 'Sign in' }).click();
    await page.waitForURL((u) => u.pathname === '/signin');

    // Verify responsive viewports and mobile menu + Escape dismissal
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflow, false, `Unexpected horizontal overflow at ${vp.width}x${vp.height}`);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const openMenu = page.getByRole('button', { name: 'Open navigation menu' });
    await openMenu.click();
    assert.equal(await page.evaluate(() => Boolean(document.getElementById('landing-mobile-nav'))), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('landing-mobile-nav')), null);

    // Verify reduced-motion preference disables transition/animation duration
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const cardTransition = await page.evaluate(() => {
      const card = document.querySelector('.landing-card-hover');
      return card ? window.getComputedStyle(card).transitionDuration : null;
    });
    assert.equal(cardTransition, '0s');

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await browser.close();
    server.close();
  }
});
