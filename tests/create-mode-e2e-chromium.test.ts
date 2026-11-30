declare const document: any;
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import { chromium } from 'playwright-core';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.CREATE_MODE_ALLOW_DETERMINISTIC = 'true';
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'create-mode-chromium-e2e-secret-32chars!!';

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
const { db, closeDatabase, now } = await import('../server/db.ts');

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

test('Chromium E2E: Create Mode Composer -> Studio Multi-Module Production Journey', { timeout: 120_000 }, async () => {
  assert.ok(fs.existsSync(CHROME_PATH), `Expected Chrome at ${CHROME_PATH}`);
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'Run npm run build before browser E2E');

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  try {
    const email = `cm-e2e-${Date.now()}@framora.test`;
    const password = 'CreatorPass!2026';

    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, displayName: 'Create E2E Creator' }),
    });
    assert.equal(signup.status, 201);
    const { user } = (await signup.json()) as any;
    db.prepare(`UPDATE users SET email_verified = true, create_mode_enabled = true, internal_tester = true WHERE id = ?`).run(user.id);
    if (!db.prepare('SELECT id FROM animation_styles WHERE id = ?').get('minimal-motion')) {
      const cryptoMod = await import('node:crypto');
      const { buildStyleAdapter } = await import('../server/lib/style-adapter.ts');
      const { signSandboxAttestation } = await import('../server/lib/sandbox/attestation.ts');
      const pkgHash = cryptoMod.randomBytes(32).toString('hex');
      const ts = now();
      db.prepare(
        `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
         VALUES ('ast_mm_e2e_pkg', ?, 'other', 'mm.zip', 'mm.zip', 'application/zip', 'application/zip', 512, ?, 'storage/skills/mm.zip', 'ready', ?)`,
      ).run(user.id, pkgHash, ts);
      db.prepare(
        `INSERT INTO animation_skills (id, name, description, version, asset_id, storage_key, checksum, size, status, uploaded_by, created_at, updated_at)
         VALUES ('skl_mm_e2e_pkg', 'Minimal Motion Pack', 'Builtin pack', '1.0.0', 'ast_mm_e2e_pkg', 'storage/skills/mm.zip', ?, 512, 'analyzed', ?, ?, ?)`,
      ).run(pkgHash, user.id, ts, ts);
      db.prepare(
        `INSERT INTO animation_styles (id, name, slug, category, description, skill_id, skill_package_id, capabilities, ratios, resolutions, example_status, status, published, version, evidence, tags, created_at, updated_at)
         VALUES ('minimal-motion', 'Minimal Motion', 'minimal-motion', '2d', 'Builtin preset', 'skl_mm_e2e_pkg', 'skl_mm_e2e_pkg', '[]', '["9:16","16:9","1:1"]', '["1080x1920","1920x1080","1280x720","720x1280"]', 'placeholder', 'DISCOVERED', FALSE, 1, '[]', '[]', ?, ?)`,
      ).run(ts, ts);
      const adapter = await buildStyleAdapter('minimal-motion', { id: user.id, email });
      db.prepare(
        `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
         VALUES ('ast_mm_e2e_out', ?, 'other', 'mm_out.mp4', 'mm_out.mp4', 'video/mp4', 'video/mp4', 1024, 'chk_mm_out', 'storage/assets/mm_out.mp4', 'ready', ?)`,
      ).run(user.id, ts);
      const sig = signSandboxAttestation({
        runId: 'tst_mm_e2e_run',
        styleId: 'minimal-motion',
        isolationType: 'container',
        packageHash: pkgHash,
        adapterHash: adapter.adapter_hash,
        outputAssetId: 'ast_mm_e2e_out',
      });
      db.prepare(
        `INSERT INTO style_test_runs (id, style_id, actor_id, status, environment, isolation_type, input_spec, checks_report, output_asset_id, duration_ms, package_hash, adapter_hash, attestation_signature, created_at, updated_at)
         VALUES ('tst_mm_e2e_run', 'minimal-motion', ?, 'passed', 'isolated_container', 'container', '{}', '{"overallPass":true}', 'ast_mm_e2e_out', 1000, ?, ?, ?, ?, ?)`,
      ).run(user.id, pkgHash, adapter.adapter_hash, sig, ts, ts);
      db.prepare(
        `UPDATE animation_styles SET current_adapter_id = ?, current_adapter_hash = ?, status = 'VERIFIED', verified_at = ?, verified_package_hash = ?, verified_adapter_hash = ?, test_run_id = 'tst_mm_e2e_run', updated_at = ? WHERE id = 'minimal-motion'`,
      ).run(adapter.id, adapter.adapter_hash, ts, pkgHash, adapter.adapter_hash, ts);
      db.prepare(`SELECT transition_style_status('minimal-motion', 'PUBLISHED', ?, 'system@framora.test', 'Seeded verified builtin test style')`).get(user.id);
    }

    browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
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

    // Verify left-side two-mode selector defaults cleanly to Create (with NO Chat option)
    const selector = page.getByTestId('composer-mode-selector');
    await selector.waitFor({ timeout: 10_000 });
    assert.ok((await selector.textContent())?.includes('Create'));
    await selector.click();
    assert.equal(await page.getByTestId('composer-mode-option-chat').count(), 0);
    await page.getByRole('menuitemradio', { name: /^Create/i }).click();
    await page.getByTestId('create-mode-suggestions').waitFor({ timeout: 5_000 });

    // Open Create Studio directly from Composer bar
    await page.getByRole('button', { name: 'Open Create Studio' }).click();
    await page.waitForURL('**/app/studios/create**');
    await page.getByRole('heading', { name: 'Create Studio' }).waitFor({ timeout: 10_000 });

    // Run Create Mode Orchestrator inside Studio
    const promptInput = page.locator('textarea').first();
    await promptInput.fill('Find trending topics in software design and write a 60-second script');
    await page.getByRole('button', { name: 'Plan / Direct' }).click();
    await page.getByText(/Orchestration Run/i).waitFor({ timeout: 8_000 });

    // Exercise Brand Intelligence panel
    await page.getByRole('tab', { name: 'Brand Intelligence' }).click();
    await page.getByPlaceholder('e.g. Framora Labs').fill('Daylight Studio Brand');
    await page.getByRole('button', { name: 'Create Brand Profile' }).click();
    await page.getByText('Daylight Studio Brand', { exact: true }).waitFor({ timeout: 8_000 });

    // Exercise Research & Brief panel
    await page.getByRole('tab', { name: 'Research & Brief' }).click();
    await page.getByPlaceholder('Ask: Find 20 trending topics in my niche...').fill('AI design systems');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await page.getByText(/Idea History & Ranking/i).waitFor({ timeout: 8_000 });

    // Exercise Script Studio panel: generate & approve script
    await page.getByRole('tab', { name: 'Script Studio' }).click();
    await page.getByPlaceholder('Write a documentary or explainer script...').fill('Why determinism beats guesswork in video production');
    await page.getByRole('button', { name: 'Generate Structured Script', exact: true }).click();
    await page.getByRole('button', { name: 'Approve Revision Hash', exact: true }).waitFor({ timeout: 8_000 });
    await page.getByRole('button', { name: 'Approve Revision Hash', exact: true }).click();
    await page.getByText('Hash Approved', { exact: true }).waitFor({ timeout: 8_000 });

    // Exercise Voiceover Studio (honest unconfigured banner)
    await page.getByRole('tab', { name: 'Voiceover' }).click();
    await page.getByText(/ElevenLabs Credentials Not Configured/i).waitFor({ timeout: 8_000 });

    // Exercise Storyboard & Graph
    await page.getByRole('tab', { name: 'Storyboard & Graph' }).click();
    await page.getByRole('button', { name: 'Generate Storyboard', exact: true }).click();
    await page.getByRole('button', { name: 'Approve & Compile DAG', exact: true }).waitFor({ timeout: 8_000 });
    await page.getByRole('button', { name: 'Approve & Compile DAG', exact: true }).click();
    await page.getByText(/Compiled Production Graph/i).waitFor({ timeout: 8_000 });

    // Exercise Render & Timeline
    await page.getByRole('tab', { name: 'Render & Timeline' }).click();
    await page.getByRole('button', { name: 'Initialize Timeline', exact: true }).click();
    await page.getByText(/Main Scenes/i).waitFor({ timeout: 8_000 });

    // Exercise Social Exports
    await page.getByRole('tab', { name: 'Social Exports' }).click();
    await page.getByRole('button', { name: 'Create Export Variant', exact: true }).click();
    await page.getByText(/Spec v2026\.1/).waitFor({ timeout: 8_000 });

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
    await ctx.close();
  } finally {
    await browser?.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
  }
});
