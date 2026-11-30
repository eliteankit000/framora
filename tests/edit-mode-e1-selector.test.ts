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
  process.env.VISTOON_COOKIE_SECRET || 'edit-mode-e1-cookie-secret-32chars!!';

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

async function createAuthedCookie(
  baseUrl: string,
  email: string,
  password: string,
  displayName: string,
): Promise<{ cookie: string; userId: string }> {
  const signup = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, displayName }),
  });
  assert.equal(signup.status, 201, `Signup failed for ${email}`);
  const setCookie = signup.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  const body = (await signup.json()) as { user: { id: string } };
  db.prepare(`UPDATE users SET email_verified = true WHERE id = ?`).run(body.user.id);
  return { cookie, userId: body.user.id };
}

test('E1: Internal-only Edit Mode gate, 3-mode left-side Composer selector, history & draft preservation, and Chromium E2E', { timeout: 120_000 }, async () => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  try {
    // 1. Public user has NO Edit Mode access and gets fail-closed 403
    const publicUser = await createAuthedCookie(
      baseUrl,
      `em-public-${Date.now()}@framora.test`,
      'PublicPass!2026',
      'Public User',
    );
    const pubCaps = await (await fetch(`${baseUrl}/api/edit/capabilities`, {
      headers: { cookie: publicUser.cookie },
    })).json() as any;
    assert.equal(pubCaps.authorized, false);
    assert.equal(pubCaps.internalOnly, true);
    assert.equal(pubCaps.publicEnabled, false);

    const deniedOrch = await fetch(`${baseUrl}/api/edit/orchestrate`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'Cut pauses from my footage' }),
    });
    assert.equal(deniedOrch.status, 403);
    assert.equal(((await deniedOrch.json()) as any).code, 'EDIT_MODE_INTERNAL_ONLY');

    const pubPrj = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Public Project', aspectRatio: '9:16', language: 'en' }),
    })).json() as any;
    const pubConv = await (await fetch(`${baseUrl}/api/projects/${pubPrj.project.id}/conversations`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Chat' }),
    })).json() as any;

    const spoofEditMsg = await fetch(`${baseUrl}/api/conversations/${pubConv.conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Trim my clips', composerMode: 'edit' }),
    });
    assert.equal(spoofEditMsg.status, 403);

    // Create-only internal tester does NOT implicitly receive Edit Mode
    const createOnlyUser = await createAuthedCookie(
      baseUrl,
      `em-create-only-${Date.now()}@framora.test`,
      'CreateOnly!2026',
      'Create Only',
    );
    db.prepare(`UPDATE users SET create_mode_enabled = true, internal_tester = true WHERE id = ?`).run(createOnlyUser.userId);
    const createOnlyEditCaps = await (await fetch(`${baseUrl}/api/edit/capabilities`, {
      headers: { cookie: createOnlyUser.cookie },
    })).json() as any;
    assert.equal(createOnlyEditCaps.authorized, false);

    // 2. Grant BOTH Create Mode and Edit Mode to an authorized internal tester
    const internalEditor = await createAuthedCookie(
      baseUrl,
      `em-internal-${Date.now()}@framora.test`,
      'EditorPass!2026',
      'Internal Editor',
    );
    db.prepare(`UPDATE users SET create_mode_enabled = true, edit_mode_enabled = true, internal_tester = true WHERE id = ?`).run(internalEditor.userId);

    const edCaps = await (await fetch(`${baseUrl}/api/edit/capabilities`, {
      headers: { cookie: internalEditor.cookie },
    })).json() as any;
    assert.equal(edCaps.authorized, true);

    const intPrj = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: internalEditor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Edit Mode Test Project', aspectRatio: '9:16', language: 'en' }),
    })).json() as any;
    const intConv = await (await fetch(`${baseUrl}/api/projects/${intPrj.project.id}/conversations`, {
      method: 'POST',
      headers: { cookie: internalEditor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Three-Mode Session' }),
    })).json() as any;

    // Initial Create Mode prompt first
    const createMsg = await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: internalEditor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Initial create mode brainstorm', composerMode: 'create' }),
    });
    assert.equal(createMsg.status, 201);

    // Switch mode via server API to Edit — verify NO edit jobs or media probes were auto-triggered
    const switchRes = await fetch(`${baseUrl}/api/composer/sessions/${intConv.conversation.id}/mode`, {
      method: 'PATCH',
      headers: { cookie: internalEditor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'edit' }),
    });
    assert.equal(switchRes.status, 200);
    const jobsAfterSwitch = db.prepare(`SELECT COUNT(*) AS c FROM em_edit_jobs WHERE project_id = ?`).get(intPrj.project.id) as any;
    assert.equal(Number(jobsAfterSwitch?.c ?? 0), 0);

    // Send Edit Mode conversational prompt
    const editMsg = await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: internalEditor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        content: 'Analyze my footage, match this fast reference style, and cut pauses cleanly.',
        composerMode: 'edit',
      }),
    });
    assert.equal(editMsg.status, 201);
    const editMsgJson = (await editMsg.json()) as any;
    const parts = typeof editMsgJson.assistantMessage.structured_parts === 'string'
      ? JSON.parse(editMsgJson.assistantMessage.structured_parts)
      : editMsgJson.assistantMessage.structured_parts;
    assert.equal(parts?.analysis?.mode, 'edit');
    assert.ok(Array.isArray(parts?.analysis?.intents) && parts.analysis.intents.includes('analyze_footage'));
    assert.ok(Array.isArray(parts?.missingInformation) && parts.missingInformation.length >= 1);

    // Preserved conversation history across mode switches (General + Edit turns both stored)
    const hist = await (await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      headers: { cookie: internalEditor.cookie },
    })).json() as any;
    assert.equal(hist.messages.length, 4);

    // Registered Edit agents & execution telemetry recorded
    const agentsRes = await (await fetch(`${baseUrl}/api/edit/agents`, {
      headers: { cookie: internalEditor.cookie },
    })).json() as any;
    assert.ok(agentsRes.registry.length >= 15);
    assert.ok(agentsRes.executions.some((e: any) => e.agent_name === 'EditIntentAnalyst'));

    // 3. Real Chromium E2E test: 3-mode left-side selector preserves typed text & switches Chat | Create | Edit -> Edit Studio
    if (fs.existsSync(CHROME_PATH) && fs.existsSync(path.join(distDir, 'index.html'))) {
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
        const editorEmail = (db.prepare('SELECT email FROM users WHERE id = ?').get(internalEditor.userId) as any).email;
        await page.getByLabel('Email', { exact: true }).fill(editorEmail);
        await page.getByLabel('Password', { exact: true }).fill('EditorPass!2026');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL('**/legacy-ui');

        const selectorBtn = page.getByTestId('composer-mode-selector');
        await selectorBtn.waitFor({ timeout: 10_000 });
        // Reopened conversation preserved its last persisted server mode ('edit') & history
        await page.getByTestId('edit-mode-suggestions').waitFor({ timeout: 10_000 });
        assert.ok((await selectorBtn.textContent())?.includes('Edit'));

        // Type draft text BEFORE switching modes and verify it stays intact across Edit <-> Create
        const textarea = page.locator('textarea').first();
        await textarea.fill('Keep this draft instruction while switching modes');

        await selectorBtn.click();
        assert.equal(await page.getByRole('menuitemradio').count(), 3);
        assert.equal(await page.getByTestId('composer-mode-option-chat').count(), 0);
        await page.getByRole('menuitemradio', { name: /^Create/i }).waitFor();
        await page.getByRole('menuitemradio', { name: /^Edit/i }).waitFor();
        await page.getByRole('menuitemradio', { name: /^Reverse Engineering/i }).waitFor();
        await page.getByRole('menuitemradio', { name: /^Create/i }).click();
        assert.ok((await selectorBtn.textContent())?.includes('Create'));
        assert.equal(await textarea.inputValue(), 'Keep this draft instruction while switching modes');

        await selectorBtn.click();
        await page.getByRole('menuitemradio', { name: /^Edit/i }).click();
        await page.getByTestId('edit-mode-suggestions').waitFor({ timeout: 5_000 });
        await page.getByTestId('edit-media-upload-toggle').waitFor({ timeout: 5_000 });
        assert.equal(await textarea.inputValue(), 'Keep this draft instruction while switching modes');
        assert.ok((await selectorBtn.textContent())?.includes('Edit'));

        // Navigate directly from Composer bar to light-only Edit Studio
        await page.getByRole('button', { name: 'Open Edit Studio' }).click();
        await page.waitForURL('**/app/studios/edit**');
        await page.getByTestId('edit-studio-mode-selector').waitFor({ timeout: 8_000 });

        assert.deepEqual(pageErrors, []);
        assert.deepEqual(consoleErrors, []);
        await ctx.close();
      } finally {
        await browser.close();
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
  }
});
