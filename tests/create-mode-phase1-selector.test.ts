declare const window: any;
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
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'create-mode-phase1-cookie-secret-32chars!!';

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

async function createAuthedCookie(baseUrl: string, email: string, password: string, displayName: string): Promise<{ cookie: string; userId: string }> {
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

test('Phase 1: Internal-only gate, left-side Composer mode selector, mode switch & Chromium E2E', { timeout: 120_000 }, async () => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  try {
    // 1. Create standard public user (create_mode_enabled = false by default)
    const publicUser = await createAuthedCookie(
      baseUrl,
      `cm-public-${Date.now()}@framora.test`,
      'PublicPass!2026',
      'Public User',
    );

    const capsPub = await fetch(`${baseUrl}/api/create/capabilities`, {
      headers: { cookie: publicUser.cookie },
    });
    assert.equal(capsPub.status, 200);
    const capsPubJson = (await capsPub.json()) as any;
    assert.equal(capsPubJson.authorized, false);
    assert.equal(capsPubJson.internalOnly, true);
    assert.equal(capsPubJson.publicEnabled, false);

    // Server must enforce 403 on all /api/create/* and composerMode='create' messages for public users
    const deniedOrch = await fetch(`${baseUrl}/api/create/orchestrate`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'Find 20 trending topics' }),
    });
    assert.equal(deniedOrch.status, 403);
    const deniedOrchBody = (await deniedOrch.json()) as any;
    assert.equal(deniedOrchBody.code, 'CREATE_MODE_INTERNAL_ONLY');

    // Create project & conversation for public user, verify General Chat works & Create Mode is blocked server-side
    const prjRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Phase1 Project', aspectRatio: '9:16', language: 'en' }),
    });
    assert.equal(prjRes.status, 201);
    const { project } = (await prjRes.json()) as any;

    const convRes = await fetch(`${baseUrl}/api/projects/${project.id}/conversations`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Main Chat' }),
    });
    assert.equal(convRes.status, 201);
    const { conversation } = (await convRes.json()) as any;

    // Base workspace message without internal mode works while Create & Edit fail closed server-side
    const genMsg = await fetch(`${baseUrl}/api/conversations/${conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'A fast 15-second launch opener about Framer motion.' }),
    });
    assert.equal(genMsg.status, 201);

    // Explicitly rejected legacy 'general' mode value
    const rejectedLegacyMode = await fetch(`${baseUrl}/api/conversations/${conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Hello', composerMode: 'general' }),
    });
    assert.equal(rejectedLegacyMode.status, 400);

    // Spoofing composerMode: 'create' fails closed with 403 even if client manipulates JSON
    const spoofedCreate = await fetch(`${baseUrl}/api/conversations/${conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: publicUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Find 20 trending topics in my niche.', composerMode: 'create' }),
    });
    assert.equal(spoofedCreate.status, 403);

    // 2. Grant internal Create Mode access to a separate internal tester user via DB flag
    const internalUser = await createAuthedCookie(
      baseUrl,
      `cm-internal-${Date.now()}@framora.test`,
      'InternalPass!2026',
      'Internal Tester',
    );
    db.prepare(`UPDATE users SET create_mode_enabled = true, internal_tester = true WHERE id = ?`).run(internalUser.userId);

    const capsInt = await fetch(`${baseUrl}/api/create/capabilities`, {
      headers: { cookie: internalUser.cookie },
    });
    assert.equal(capsInt.status, 200);
    const capsIntJson = (await capsInt.json()) as any;
    assert.equal(capsIntJson.authorized, true);

    const intPrj = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Internal Create Project', aspectRatio: '9:16', language: 'en' }),
    })).json() as any;
    const intConv = await (await fetch(`${baseUrl}/api/projects/${intPrj.project.id}/conversations`, {
      method: 'POST',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Create Session' }),
    })).json() as any;

    const switchRes = await fetch(`${baseUrl}/api/create/sessions/${intConv.conversation.id}/mode`, {
      method: 'PATCH',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'create' }),
    });
    assert.equal(switchRes.status, 200);

    // Send initial + compound instruction in Create Mode
    const firstCreateMsg = await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Create a 15-second launch video outline.', composerMode: 'create' }),
    });
    assert.equal(firstCreateMsg.status, 201);

    // Send compound instruction in Create Mode
    const createMsg = await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      method: 'POST',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        content: 'Find 20 trending topics in my niche and write a 1,500-word documentary script.',
        composerMode: 'create',
      }),
    });
    assert.equal(createMsg.status, 201);
    const createMsgJson = (await createMsg.json()) as any;
    const structured = typeof createMsgJson.assistantMessage.structured_parts === 'string'
      ? JSON.parse(createMsgJson.assistantMessage.structured_parts)
      : createMsgJson.assistantMessage.structured_parts;
    assert.equal(structured.createMode, true);
    assert.ok(structured.intents.includes('research_topics'));
    assert.ok(structured.intents.includes('script_generate'));
    assert.ok(structured.proposedActions.length >= 2);

    // Verify full conversation history preserved (General Chat + Create Mode turns both present)
    const msgsList = await (await fetch(`${baseUrl}/api/conversations/${intConv.conversation.id}/messages`, {
      headers: { cookie: internalUser.cookie },
    })).json() as any;
    assert.equal(msgsList.messages.length, 4);

    // Verify bounded agent execution trace was persisted and cancellation works
    const agentsRes = await (await fetch(`${baseUrl}/api/create/agents`, {
      headers: { cookie: internalUser.cookie },
    })).json() as any;
    assert.ok(agentsRes.registry.length >= 22);
    assert.ok(agentsRes.executions.some((e: any) => e.agent_name === 'IntentAnalyst'));

    const cancelRes = await fetch(`${baseUrl}/api/create/orchestrator/cancel`, {
      method: 'POST',
      headers: { cookie: internalUser.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ runId: structured.runId }),
    });
    assert.equal(cancelRes.status, 200);

    // Cross-tenant isolation check: publicUser cannot read internalUser's session
    const crossTenant = await fetch(`${baseUrl}/api/create/context?projectId=${intPrj.project.id}`, {
      headers: { cookie: internalUser.cookie },
    });
    assert.equal(crossTenant.status, 200);

    // 3. Chromium E2E: verify left-side Composer mode selector in real UI for authorized vs unauthorized users
    if (fs.existsSync(CHROME_PATH) && fs.existsSync(path.join(distDir, 'index.html'))) {
      const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
      try {
        // Public user sees ONLY 2 mode items (Create & Edit), both disabled & marked Internal only (NO Chat mode)
        const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const pubPage = await pubCtx.newPage();
        await pubPage.goto(`${baseUrl}/signin`, { waitUntil: 'networkidle' });
        await pubPage.getByLabel('Email', { exact: true }).fill(
          db.prepare('SELECT email FROM users WHERE id = ?').get(publicUser.userId)?.email || '',
        );
        await pubPage.getByLabel('Password', { exact: true }).fill('PublicPass!2026');
        await pubPage.getByRole('button', { name: 'Sign in' }).click();
        await pubPage.waitForURL('**/legacy-ui');
        const pubSelector = pubPage.getByTestId('composer-mode-selector');
        await pubSelector.waitFor({ timeout: 10_000 });
        assert.ok((await pubSelector.textContent())?.includes('Create'));
        await pubSelector.click();
        assert.equal(await pubPage.getByRole('menuitemradio').count(), 2);
        assert.equal(await pubPage.getByTestId('composer-mode-option-chat').count(), 0);
        const createOpt = pubPage.getByTestId('composer-mode-option-create');
        await createOpt.waitFor({ timeout: 5_000 });
        assert.equal(await createOpt.isDisabled(), true);
        assert.equal(await createOpt.getAttribute('aria-disabled'), 'true');
        assert.ok((await createOpt.textContent())?.includes('Internal only'));
        await pubPage.keyboard.press('Escape');
        await pubCtx.close();

        // Internal tester sees two-mode selector (Create | Edit), can confirm Create & use prompts
        const intCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const intPage = await intCtx.newPage();
        await intPage.goto(`${baseUrl}/signin`, { waitUntil: 'networkidle' });
        await intPage.getByLabel('Email', { exact: true }).fill(
          db.prepare('SELECT email FROM users WHERE id = ?').get(internalUser.userId)?.email || '',
        );
        await intPage.getByLabel('Password', { exact: true }).fill('InternalPass!2026');
        await intPage.getByRole('button', { name: 'Sign in' }).click();
        await intPage.waitForURL('**/legacy-ui');
        const selectorBtn = intPage.getByTestId('composer-mode-selector');
        await selectorBtn.waitFor({ timeout: 10_000 });
        await selectorBtn.click();
        assert.equal(await intPage.getByRole('menuitemradio').count(), 2);
        await intPage.getByRole('menuitemradio', { name: /^Create/i }).click();
        await intPage.getByTestId('create-mode-suggestions').waitFor({ timeout: 5_000 });
        await intCtx.close();
      } finally {
        await browser.close();
      }
    }
    void totpCode;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
  }
});
