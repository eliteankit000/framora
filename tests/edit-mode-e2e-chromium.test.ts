declare const document: any;
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import { chromium } from 'playwright-core';
import { ffmpeg } from '../server/lib/media.ts';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.CREATE_MODE_ALLOW_DETERMINISTIC = 'true';
process.env.EDIT_MODE_WORKER_ENABLED = 'true';
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'edit-mode-chromium-e2e-secret-32chars!!';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const { app } = await import('../server/index.ts');
const distDir = path.resolve(process.cwd(), 'dist');
app.use(express.static(distDir, { index: false }));
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(distDir, 'index.html'));
  }
  return next();
});
const { db, closeDatabase } = await import('../server/db.ts');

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

test('Chromium E2E: Edit Mode Composer -> Upload Footage -> Analyze -> Reference Style -> Approve Storyboard -> Render -> Preview -> Selection Timeline -> Export', { timeout: 180_000 }, async () => {
  assert.ok(fs.existsSync(CHROME_PATH), `Expected Chrome at ${CHROME_PATH}`);
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'Run npm run build before browser E2E');

  const tmpDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'e2e-fixtures');
  fs.mkdirSync(tmpDir, { recursive: true });
  const footagePath = path.join(tmpDir, 'e2e_footage.mp4');
  const r = await ffmpeg([
    '-y',
    '-f', 'lavfi', '-t', '2.0', '-i', 'color=c=#3D5A80:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '2.0', '-i', 'color=c=#EE6C4D:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '4.0', '-i', 'sine=frequency=440:sample_rate=44100',
    '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v]',
    '-map', '[v]', '-map', '2:a',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    footagePath,
  ]);
  assert.equal(r.code, 0, r.stderr);

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const email = `em-e2e-${Date.now()}@framora.test`;
  const password = 'EditorPass!2026';

  const signup = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, displayName: 'Edit E2E Creator' }),
  });
  assert.equal(signup.status, 201);
  const { user } = (await signup.json()) as any;
  db.prepare(`UPDATE users SET email_verified = true, edit_mode_enabled = true, internal_tester = true WHERE id = ?`).run(user.id);

  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('401') && !m.text().includes('503')) {
        consoleErrors.push(m.text());
      }
    });

    await page.goto(`${baseUrl}/signin`, { waitUntil: 'networkidle' });
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/legacy-ui');

    // Switch left-side mode selector to Edit & open Edit Studio
    const selector = page.getByTestId('composer-mode-selector');
    await selector.waitFor({ timeout: 10_000 });
    await selector.click();
    await page.getByRole('menuitemradio', { name: /^Edit/i }).click();
    await page.getByTestId('edit-mode-suggestions').waitFor({ timeout: 5_000 });

    await page.getByRole('button', { name: 'Open Edit Studio' }).click();
    await page.waitForURL('**/app/studios/edit**');
    await page.getByRole('heading', { name: 'FRAMORA Edit Studio' }).waitFor({ timeout: 8_000 });

    // 1. Overview orchestrator
    await page.getByPlaceholder(/Inspect uploaded footage/i).fill('Analyze my uploaded footage and prepare a 9:16 launch cut');
    await page.getByRole('button', { name: 'Analyze Editing Instruction' }).click();
    await page.getByText(/Detected Intents:/i).waitFor({ timeout: 8_000 });

    // 2. Footage & Media tab -> upload real MP4 -> analyze
    await page.getByRole('tab', { name: /Footage & Media/i }).click();
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(footagePath);
    await page.getByText('e2e_footage.mp4', { exact: true }).waitFor({ timeout: 10_000 });

    await page.getByRole('button', { name: /Run Real FFprobe/i }).click();
    await page.getByText(/Analyzed Footage & Best-Take Segments \(1 assets/i).waitFor({ timeout: 25_000 });

    // 3. Reference Styles tab -> analyze with rights check
    await page.getByRole('tab', { name: /Reference Styles/i }).click();
    await page.getByLabel('Confirm reference rights').click();
    await page.getByRole('button', { name: /Extract Style Recipe/i }).click();
    await page.getByText('Fast Kinetic Rhythm Style').first().or(page.getByText('Fast Kinetic Reference Recipe')).first().waitFor({ timeout: 20_000 });

    // 4. Storyboard tab -> generate -> approve -> switches or opens Render & Verified QA
    await page.getByRole('tab', { name: /Brief & Storyboard/i }).click();
    await page.getByRole('button', { name: 'Generate Source-Grounded Storyboard' }).click();
    await page.getByRole('button', { name: /Approve Exact Revision/i }).waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: /Approve Exact Revision/i }).click();

    // 5. Render & Verified QA tab -> execute -> verify verified_draft + HTML5 video element
    await page.getByRole('tab', { name: /Render & Verified QA/i }).click();
    await page.getByRole('button', { name: 'Execute Approved Edit Job' }).click();
    await page.getByText('verified_draft').first().waitFor({ timeout: 45_000 });
    await page.locator('video').first().waitFor({ timeout: 10_000 });

    // 6. Selection Timeline tab -> select first clip checkbox -> propose edit -> apply selectively -> Undo
    await page.getByRole('tab', { name: /Selection Timeline/i }).click();
    await page.locator('input[type="checkbox"]').first().check();
    await page.getByRole('button', { name: 'Propose Targeted Edit for Selected Clips' }).click();
    await page.getByRole('button', { name: /Apply & Selectively Re-Render/i }).waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: /Apply & Selectively Re-Render/i }).first().click();
    await page.getByText(/Revision v2/i).waitFor({ timeout: 45_000 });

    // 7. Platform Exports tab -> render YouTube Shorts -> verified Download MP4 link
    await page.getByRole('tab', { name: /Platform Exports/i }).click();
    await page.getByRole('button', { name: 'Render Platform Export' }).click();
    await page.getByRole('link', { name: 'Download MP4' }).first().waitFor({ timeout: 45_000 });

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    await ctx.close();
  } finally {
    delete process.env.EDIT_MODE_WORKER_ENABLED;
    await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
  }
});
