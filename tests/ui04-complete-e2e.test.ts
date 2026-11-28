declare const document: any;
declare const window: any;
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import { chromium } from 'playwright-core';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET = process.env.VISTOON_COOKIE_SECRET || 'ui04-test-cookie-secret-at-least-32-chars!!';

const { app } = await import('../server/index.ts');
const distDir = path.resolve(process.cwd(), 'dist');
app.use(express.static(distDir, { index: false }));
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(distDir, 'index.html'));
  }
  return next();
});
const { db, now } = await import('../server/db.ts');
const { totpCode } = await import('../server/lib/auth.ts');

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

function makeTinyPng(width = 16, height = 16): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x++) {
      const idx = y * rowSize + 1 + x * 3;
      raw[idx] = 98;
      raw[idx + 1] = 68;
      raw[idx + 2] = 197;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let server: http.Server;
let baseUrl = '';
const screenshotDir = process.env.UI04_SCREENSHOT_DIR || '';
const tmpAssetsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-ui04-assets-'));
const samplePngPath = path.join(tmpAssetsDir, 'sample-ref.png');
fs.writeFileSync(samplePngPath, makeTinyPng(24, 24));

test.before(async () => {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  // Seed one published & isolated-verified animation style so VideoStudio workflow can execute E2E
  const ts = now();
  db.prepare(
    `INSERT INTO animation_styles
     (id, name, slug, category, description, capabilities, ratios, resolutions, status, published, version, example_status, qa_report, created_at, updated_at, published_at)
     VALUES ('sty_ui04_verified', 'UI04 Verified Kinetic', 'ui04-verified-kinetic', 'Kinetic Type', 'Verified test animation style for UI04.', ?, ?, ?, 'published', 0, 1, 'uploaded', ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET status = 'published', updated_at = excluded.updated_at`,
  ).run(
    JSON.stringify([{ name: 'kinetic_captions', status: 'VERIFIED' }]),
    JSON.stringify(['9:16', '16:9', '1:1']),
    JSON.stringify(['720x1280', '1280x720', '1080x1080']),
    JSON.stringify({ pass: true, checks: [] }),
    ts,
    ts,
    ts,
  );
  db.prepare(
    `INSERT INTO style_tests
     (id, style_id, status, results, created_at)
     VALUES ('stst_ui04_verified', 'sty_ui04_verified', 'isolated_verified', ?, ?)
     ON CONFLICT (id) DO UPDATE SET status = 'isolated_verified'`,
  ).run(
    JSON.stringify({ verified: true, verificationBoundary: 'os_network_sandbox', qa: { pass: true, checks: [] } }),
    ts,
  );
});

test.after(async () => {
  server?.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
  fs.rmSync(tmpAssetsDir, { recursive: true, force: true });
});

test('UI-04 complete frontend E2E, accessibility, and multi-viewport verification', async () => {
  if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
  const snap = async (page: any, name: string) => {
    if (!screenshotDir) return;
    await page.screenshot({ path: path.join(screenshotDir, `${name}.png`), fullPage: false });
  };

  const candidatePaths = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    chromium.executablePath(),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter((p): p is string => Boolean(p && fs.existsSync(p)));
  const browser = await chromium.launch({
    headless: true,
    ...(candidatePaths[0] ? { executablePath: candidatePaths[0] } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const log = (msg: string) => console.error(`[ui04] ${msg}`);

  const pageErrors: string[] = [];
  const unexpectedConsoleErrors: string[] = [];
  let allowNext503 = 0;
  let allowNextAuthChallenge = 0;

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('503') && allowNext503 > 0) {
      allowNext503--;
      return;
    }
    if ((text.includes('401') || text.includes('403')) && allowNextAuthChallenge > 0) {
      allowNextAuthChallenge--;
      return;
    }
    unexpectedConsoleErrors.push(text);
  });

  const assertDomHealthy = async (label: string) => {
    assert.deepEqual(pageErrors, [], `${label}: uncaught pageerror: ${pageErrors.join('; ')}`);
    await page.locator('h1').first().waitFor();
    const res = await page.evaluate(() => {
      const nestedInteractive = Array.from(document.querySelectorAll('a button, a [role="button"], button a, [role="button"] a')).length;
      const h1s = Array.from(document.querySelectorAll('h1')).filter((el: any) => el.getClientRects().length > 0 || el.textContent?.trim()).length;
      const mains = document.querySelectorAll('main').length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
      const tabIds = Array.from(document.querySelectorAll('[role="tab"]')).map((tab: any) => ({
        id: tab.id,
        selected: tab.getAttribute('aria-selected'),
        controls: tab.getAttribute('aria-controls'),
      }));
      const badPanels = tabIds
        .filter((t) => t.selected === 'true' && t.controls)
        .filter((t) => {
          const panel = document.getElementById(t.controls!);
          return !panel || panel.getAttribute('role') !== 'tabpanel' || panel.getAttribute('aria-labelledby') !== t.id;
        }).length;
      return { nestedInteractive, h1s, mains, overflow, badPanels };
    });
    assert.equal(res.nestedInteractive, 0, `${label}: nested interactive controls found`);
    assert.ok(res.h1s >= 1, `${label}: expected >= 1 <h1>, got ${res.h1s}`);
    assert.ok(res.mains >= 1, `${label}: expected >= 1 <main>, got ${res.mains}`);
    assert.equal(res.overflow, false, `${label}: horizontal overflow detected`);
    assert.equal(res.badPanels, 0, `${label}: role="tab" missing paired aria-controls -> role="tabpanel"`);
  };

  try {
    /* 1. Landing, Forgot Password, Reset Password, Verify Email, Backslash Open-Redirect */
    log('1: Landing & Auth recovery routes');
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await assertDomHealthy('Landing');
    await snap(page, 'desktop-01-landing');

    await page.goto(`${baseUrl}/forgot-password`, { waitUntil: 'networkidle' });
    await assertDomHealthy('ForgotPassword');
    await page.getByLabel('Email').fill('nobody@framora.test');
    allowNext503++;
    await page.getByRole('button', { name: /Send reset instructions/i }).click();
    await page.getByRole('alert').waitFor();

    await page.goto(`${baseUrl}/reset-password`, { waitUntil: 'networkidle' });
    await assertDomHealthy('ResetPassword');

    await page.goto(`${baseUrl}/verify-email`, { waitUntil: 'networkidle' });
    await assertDomHealthy('VerifyEmail');

    /* 2. SignUp + Create Project + Global Scoped Search */
    log('2: SignUp, Modal Shift+Tab, Projects Edit, Global Search');
    const email = `ui04-${Date.now()}@framora.test`;
    await page.goto(`${baseUrl}/signup`, { waitUntil: 'networkidle' });
    await assertDomHealthy('SignUp');
    await page.getByLabel('Display name').fill('UI04 Director');
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('StrongPass!2026');
    await page.getByLabel('Confirm password').fill('StrongPass!2026');
    await page.getByRole('button', { name: /Create workspace/i }).click();
    await page.waitForURL('**/app/chat');

    // Create Project via /app/studios/projects & test Modal Reverse Shift+Tab trap + Edit Details
    await page.goto(`${baseUrl}/app/studios/projects`, { waitUntil: 'networkidle' });
    await assertDomHealthy('Projects');
    await page.getByRole('button', { name: 'New project' }).click();
    const createModal = page.getByRole('dialog');
    await createModal.waitFor();
    // Verify background #root has inert attribute while modal is open
    assert.equal(await page.evaluate(() => document.getElementById('root')?.hasAttribute('inert')), true, 'Background #root must be inert while Modal is open');
    // Reverse Shift+Tab from first focusable in modal wraps to last focusable inside modal
    const modalFocusables = createModal.locator('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
    const firstEl = modalFocusables.first();
    await firstEl.focus();
    await page.keyboard.press('Shift+Tab');
    const wrappedInsideModal = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && dlg.contains(document.activeElement) && document.activeElement !== dlg.querySelector('button[aria-label="Close"]'));
    });
    assert.equal(wrappedInsideModal, true, 'Reverse Shift+Tab inside Modal must wrap to last focusable inside Modal');

    await page.getByLabel(/Project name/i).fill('UI04 Launch Film');
    await page.getByLabel('Description').fill('Short-form vertical opener');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.waitForURL('**/app/studios/projects/prj_*');
    const projectId = page.url().split('/projects/')[1].split('?')[0];

    // Edit project directly on /app/studios/projects list via Edit details modal
    await page.goto(`${baseUrl}/app/studios/projects`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Project actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Edit details' }).click();
    await page.getByLabel(/Project name/i).fill('UI04 Launch Film Edited');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByRole('heading', { name: 'UI04 Launch Film Edited' }).waitFor();
    await snap(page, 'desktop-02-projects');

    // Global Scoped Search (Ctrl+K)
    await page.keyboard.press('Control+k');
    const searchDialog = page.getByRole('dialog', { name: /Search workspace/i });
    await searchDialog.waitFor();
    await page.getByLabel(/Search projects, conversations, and messages/i).fill('UI04 Launch');
    await searchDialog.getByRole('button', { name: /UI04 Launch Film Edited/i }).first().waitFor();
    await snap(page, 'desktop-03-search-modal');
    await page.keyboard.press('Escape');

    /* 3. ChatWorkspace Multi-Thread + Attachment + Scene Plan + Feedback + Script Draft + Context Panel */
    log('3: ChatWorkspace multi-thread, attachment, scene plan, feedback, retry, panel');
    await page.goto(`${baseUrl}/app/chat?project=${projectId}`, { waitUntil: 'networkidle' });
    await assertDomHealthy('ChatWorkspace');

    // Upload real PNG attachment in ChatWorkspace
    const [fc] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Add project file' }).click(),
    ]);
    await fc.setFiles(samplePngPath);
    await page.getByText('sample-ref.png', { exact: true }).first().waitFor();

    // Send Scene Plan prompt
    await page.locator('#chat-prompt').fill('Plan a punchy 15 second vertical intro about clean design systems.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.getByText(/Storyboard Plan/i).waitFor();
    const helpfulBtn = page.getByRole('button', { name: 'Helpful response', exact: true }).first();
    await helpfulBtn.click();
    await page.locator('button[aria-label="Helpful response"][aria-pressed="true"]').first().waitFor();
    assert.equal(await helpfulBtn.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Retry response', exact: true }).first().click();
    await page.waitForTimeout(400);

    // Open Contextual Workspace Panel and test TabPanel keyboard nav
    await page.getByRole('button', { name: 'Toggle workspace panel' }).click();
    const panel = page.getByRole('complementary', { name: 'Conversation workspace panel' });
    await panel.waitFor();
    await assertDomHealthy('ChatWorkspace+Panel');
    await snap(page, 'desktop-04-chat-panel');

    const sceneTab = panel.getByRole('tab', { name: 'Scene Plan' });
    await sceneTab.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await panel.getByRole('tab', { name: /Files/ }).getAttribute('aria-selected'), 'true');

    // Switch to Script Draft mode and generate measured script
    await page.getByRole('button', { name: 'Script draft', exact: true }).click();
    await page.locator('#chat-prompt').fill('Write a 120 word launch script for creators.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.getByRole('link', { name: 'Edit in Script Studio', exact: true }).waitFor();

    // Multi-thread creation, rename & delete
    await page.getByRole('button', { name: 'New conversation thread' }).click();
    await page.getByRole('button', { name: 'Rename conversation' }).click();
    await page.getByLabel('Title').fill('Secondary Hook Concept');
    await page.getByRole('button', { name: 'Save title' }).click();
    await page.waitForTimeout(300);

    /* 4. Script Studio + Dashboard Row Keyboard Enter */
    log('4: Script Studio & Dashboard keyboard Tr');
    await page.goto(`${baseUrl}/app/studios/script?project=${projectId}`, { waitUntil: 'networkidle' });
    await assertDomHealthy('ScriptStudio');
    await page.getByRole('button', { name: 'Check length' }).click();
    await snap(page, 'desktop-05-script-studio');

    await page.goto(`${baseUrl}/app/studios/dashboard`, { waitUntil: 'networkidle' });
    await assertDomHealthy('Dashboard');
    const scriptRow = page.locator('tbody tr[tabindex="0"]').first();
    await scriptRow.waitFor();
    await scriptRow.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/app/studios/projects/**');

    /* 5. DNA Analyzer Edit Collection & Edit Finding */
    log('5: DNA Analyzer collection & finding edits');
    await page.goto(`${baseUrl}/app/studios/dna`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Create a collection|New collection/i }).first().click();
    await page.getByLabel('Name').fill('UI04 Hook Research');
    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByRole('heading', { name: 'UI04 Hook Research' }).waitFor();

    await page.getByRole('button', { name: 'Edit collection' }).click();
    const editColDlg = page.getByRole('dialog', { name: 'Edit collection' });
    await editColDlg.getByRole('textbox', { name: /Name/i }).fill('UI04 Hook Research Revised');
    await editColDlg.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('heading', { name: 'UI04 Hook Research Revised' }).waitFor();

    await page.getByRole('button', { name: 'Add transcript' }).click();
    const addDlg = page.getByRole('dialog', { name: 'Add a transcript' });
    await addDlg.getByRole('textbox', { name: /Title/i }).fill('Hook Sample One');
    await addDlg.getByRole('textbox', { name: /Transcript/i }).fill(
      'Most creators lose viewers in the first two seconds because they start with hello everyone instead of showing the visual conflict immediately on screen.',
    );
    await addDlg.getByRole('button', { name: 'Add transcript' }).click();
    await page.getByRole('button', { name: 'Re-analyse all transcripts' }).click();
    await page.getByRole('button', { name: 'Edit finding' }).first().waitFor();
    await page.getByRole('button', { name: 'Edit finding' }).first().click();
    const editFindDlg = page.getByRole('dialog', { name: /Edit finding/i });
    await editFindDlg.getByRole('textbox', { name: /Explanation/i }).fill('Verified user-edited causal boundary explanation.');
    await editFindDlg.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('edited', { exact: true }).first().waitFor();

    /* 6. Reference Studio Upload + Analyze + Edit Profile (No Crash, Saves Attrs) */
    log('6: Reference Studio analyze & profile edit persistence');
    await page.goto(`${baseUrl}/app/studios/references?project=${projectId}`, { waitUntil: 'networkidle' });
    await assertDomHealthy('ReferenceStudio');
    await page.getByRole('button', { name: 'Analyse reference' }).click();
    await page.getByRole('button', { name: 'Save as profile' }).waitFor();
    await page.getByRole('button', { name: 'Save as profile' }).click();
    const saveProfDlg = page.getByRole('dialog', { name: 'Save as reference profile' });
    await saveProfDlg.getByRole('checkbox').check();
    await saveProfDlg.getByRole('button', { name: 'Save profile' }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).first().waitFor();

    // Edit existing saved profile -> verify zero crash & modified attribute persists!
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const editProfDlg = page.getByRole('dialog', { name: 'Edit reference profile' });
    await editProfDlg.waitFor();
    const firstSwitch = editProfDlg.getByRole('switch').first();
    const wasChecked = (await firstSwitch.getAttribute('aria-checked')) === 'true';
    await firstSwitch.click();
    const firstAttrTextarea = editProfDlg.locator('textarea').first();
    await firstAttrTextarea.fill('Custom studio palette value v2');
    await editProfDlg.getByRole('button', { name: 'Save profile' }).click();

    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const editProfDlg2 = page.getByRole('dialog', { name: 'Edit reference profile' });
    await editProfDlg2.waitFor();
    assert.equal(await editProfDlg2.locator('textarea').first().inputValue(), 'Custom studio palette value v2');
    assert.equal(await editProfDlg2.getByRole('switch').first().getAttribute('aria-checked'), wasChecked ? 'false' : 'true');
    await editProfDlg2.getByRole('button', { name: 'Cancel' }).click();
    await snap(page, 'desktop-06-reference-studio');

    /* 7. Video Studio Plan Gate + Invalidation + Honest Render 503 */
    log('7: Video Studio plan gate, invalidation, honest 503');
    await page.goto(`${baseUrl}/app/studios/video?project=${projectId}&style=sty_ui04_verified`, { waitUntil: 'networkidle' });
    await assertDomHealthy('VideoStudio');
    await page.getByRole('button', { name: 'Validate' }).click();
    await page.getByText('Production Plan Gate').waitFor();
    await page.getByRole('button', { name: 'Approve plan' }).click();
    await page.getByRole('button', { name: 'Plan approved' }).waitFor();

    // Changing Aspect Ratio must invalidate approval cleanly
    await page.getByLabel('Aspect ratio').selectOption('16:9');
    await page.getByText(/Needs re-validation/i).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Render video' }).isDisabled(), true);

    await page.getByRole('button', { name: 'Validate' }).click();
    await page.getByRole('button', { name: 'Approve plan' }).click();
    allowNext503++;
    await page.getByRole('button', { name: 'Render video' }).click();
    await page.getByText(/Render unavailable/i).first().waitFor();
    await snap(page, 'desktop-07-video-studio');

    /* 8. Settings Human Swatch Labels + MFA Enrol + SignIn Recovery Code + Disable MFA + Non-admin / 404 */
    log('8: Settings, MFA, Recovery SignIn, Admin Tabs, 404');
    await page.goto(`${baseUrl}/app/studios/settings`, { waitUntil: 'networkidle' });
    await assertDomHealthy('Settings');
    const violetSwatch = page.getByRole('button', { name: 'Select avatar colour Violet' });
    await violetSwatch.waitFor();
    assert.equal(await page.locator('button[aria-label*="#"]').count(), 0, 'Swatch buttons must use color names, not raw hex');
    await page.getByRole('button', { name: 'Select avatar colour Green' }).click();
    await page.getByRole('button', { name: 'Save profile' }).click();
    await page.getByText('Profile updated').waitFor();

    await page.getByRole('button', { name: 'Security' }).click();
    await page.getByLabel('Current password').fill('StrongPass!2026');
    await page.getByRole('button', { name: 'Enrol authenticator' }).click();
    const secretText = (await page.locator('code').first().textContent())?.trim() ?? '';
    assert.ok(secretText.length > 10, 'Expected base32 MFA secret');
    await page.getByLabel('Confirmation 6-digit MFA code').fill(totpCode(secretText));
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByText(/Save these single-use recovery codes/i).waitFor();
    const firstRecoveryCode = (await page.locator('code').first().textContent())?.trim() ?? '';
    assert.ok(firstRecoveryCode.includes('-'), 'Expected recovery code');
    await snap(page, 'desktop-08-settings-mfa');

    // Verify Non-admin Admin Guard + Backslash Open Redirect + SignIn with Recovery Code + Admin TabPanel
    await page.goto(`${baseUrl}/app/studios/admin`, { waitUntil: 'networkidle' });
    await assertDomHealthy('AdminDenied');
    await page.getByRole('heading', { level: 1, name: 'Admin access required' }).waitFor();

    // Sign out & test SignIn with recovery code + backslash redirect target sanitization
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await page.waitForURL(`${baseUrl}/`);

    await page.goto(`${baseUrl}/signin`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      window.history.replaceState({ ...(window.history.state ?? {}), usr: { from: '/\\evil.example' } }, '', '/signin');
    });
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill('StrongPass!2026');
    allowNextAuthChallenge++;
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('button', { name: /Use a single-use recovery code instead/i }).click();
    await page.getByLabel('MFA recovery code').fill(firstRecoveryCode);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/app/chat');
    assert.ok(page.url().startsWith(baseUrl), 'Backslash redirect must stay on local origin /app/chat');

    // Disable MFA cleanly
    await page.goto(`${baseUrl}/app/studios/settings`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Security' }).click();
    await page.getByLabel('Current password').fill('StrongPass!2026');
    await page.getByLabel('Current 6-digit MFA code').fill(totpCode(secretText));
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      page.getByRole('button', { name: 'Disable MFA' }).click(),
    ]);
    await page.getByText('not enrolled').waitFor();

    // Admin Console TabPanel check (promote + re-enroll MFA in test harness)
    const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string };
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(userRow.id);
    await page.goto(`${baseUrl}/app/studios/admin`, { waitUntil: 'networkidle' });
    await assertDomHealthy('AdminConsole');
    const overviewTab = page.getByRole('tab', { name: 'Overview' });
    await overviewTab.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.getByRole('tab', { name: /Styles/ }).getAttribute('aria-selected'), 'true');
    await snap(page, 'desktop-09-admin');

    // Unknown route 404 check
    await page.goto(`${baseUrl}/completely-missing-route`, { waitUntil: 'networkidle' });
    await assertDomHealthy('NotFound404');
    await page.getByRole('heading', { level: 1, name: 'Page not found' }).waitFor();

    /* 9. Responsive Check across 1280x800, 768x1024, 390x844, 360x800 + Mobile Drawer Inertness */
    log('9: Responsive breakpoints & mobile drawer inertness');
    for (const [w, h] of [[1280, 800], [768, 1024], [390, 844], [360, 800]] as const) {
      await page.setViewportSize({ width: w, height: h });
      for (const route of ['/app/chat', '/app/studios/projects', '/app/studios/video', '/app/studios/settings']) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
        await assertDomHealthy(`viewport-${w}x${h}${route}`);
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/app/chat?project=${projectId}`, { waitUntil: 'networkidle' });
    await snap(page, 'mobile-01-chat');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('dialog', { name: 'Navigation menu' }).waitFor();
    assert.equal(
      await page.evaluate(() => Boolean(document.querySelector('#main-content')?.closest('[inert]'))),
      true,
      'Main content wrapper must be inert when mobile drawer is open',
    );
    await snap(page, 'mobile-02-drawer-open');
    await page.keyboard.press('Escape');

    assert.deepEqual(pageErrors, [], `Expected zero uncaught page errors, got: ${pageErrors.join('; ')}`);
    assert.deepEqual(unexpectedConsoleErrors, [], `Expected zero unexpected console errors, got: ${unexpectedConsoleErrors.join('; ')}`);
  } finally {
    await browser.close();
  }
});
