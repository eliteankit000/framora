/**
 * FRAMORA Step 2 Integration Test Suite: Projects & Conversations
 *
 * Covers:
 * - Projects CRUD, cursor pagination, filtering (all / rendering / archived), title search, computed time groups
 * - Conversations CRUD, multiple threads per project, setting persistence (aspect ratio, style ID, editing mode, etc.)
 * - Messages CRUD, cursor pagination, assistant responder (structured parts, scenes), feedback, retry
 * - Assistant responder swapping (MockResponder vs StubResponder)
 * - Cross-user tenant isolation on projects, conversations, messages, search, and storage
 * - Global search (/api/search?q=...) scoped to user
 * - Private storage upload & download with ownership check
 */

import http from 'node:http';
import { setAssistantResponder, MockResponder, StubResponder } from '../server/lib/assistant-responder.ts';
import { app } from '../server/index.ts';

let server: http.Server | null = null;
let BASE = process.env.FRAMORA_TEST_BASE;
if (!BASE) {
  server = http.createServer(app);
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  BASE = `http://127.0.0.1:${addr.port}`;
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

type Jar = { cookie?: string };

async function call<T = any>(
  method: string,
  path: string,
  body?: unknown,
  jar: Jar = {},
  customHeaders: Record<string, string> = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { ...customHeaders };
  let reqBody: any = undefined;

  if (body instanceof FormData) {
    reqBody = body;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    reqBody = JSON.stringify(body);
  }

  if (jar.cookie) headers.cookie = jar.cookie;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: reqBody,
  });

  const setCookie = res.headers.get('set-cookie');
  if (setCookie) jar.cookie = setCookie.split(';')[0];

  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

const stamp = Date.now();
const rand = () => Math.random().toString(36).slice(2, 8);

async function runStep2Tests() {
  console.log('\n======================================================');
  console.log('  FRAMORA Step 2: Projects & Conversations Test Suite  ');
  console.log('======================================================\n');

  /* ------------------------ Setup Users ------------------------ */
  console.log('1. User Setup & Auth');
  const userA: Jar = {};
  const emailA = `step2-userA-${stamp}-${rand()}@framora.test`;
  const signupA = await call(
    'POST',
    '/api/auth/signup',
    { email: emailA, password: 'SecurePassword!123', displayName: 'Creator Alpha' },
    userA
  );
  check('User A signed up successfully', signupA.status === 201 && Boolean(userA.cookie));

  const userB: Jar = {};
  const emailB = `step2-userB-${stamp}-${rand()}@framora.test`;
  const signupB = await call(
    'POST',
    '/api/auth/signup',
    { email: emailB, password: 'SecurePassword!123', displayName: 'Creator Beta' },
    userB
  );
  check('User B signed up successfully', signupB.status === 201 && Boolean(userB.cookie));

  /* ------------------------ Projects CRUD ------------------------ */
  console.log('\n2. Projects API & Lifecycle');
  const createProj = await call(
    'POST',
    '/api/projects',
    { title: 'Cyberpunk Sneaker Promo', description: 'High-octane neon motion reel', aspectRatio: '9:16' },
    userA
  );
  check('User A creates project with title and aspect ratio', createProj.status === 201);
  const projA = createProj.data.project;
  check('Project returned has id and timeGroup', Boolean(projA.id) && projA.timeGroup === 'today');
  check('Initial conversation thread auto-seeded', Boolean(projA.defaultConversationId));

  // Rename project
  const renameProj = await call(
    'PATCH',
    `/api/projects/${projA.id}`,
    { title: 'Cyberpunk Sneaker Promo v2' },
    userA
  );
  check('User A renames project', renameProj.status === 200 && renameProj.data.project.title === 'Cyberpunk Sneaker Promo v2');

  // Archive and unarchive project
  const archiveProj = await call(
    'PATCH',
    `/api/projects/${projA.id}/archive`,
    { archived: true },
    userA
  );
  check('User A archives project', archiveProj.status === 200 && (archiveProj.data.project.is_archived === 1 || archiveProj.data.project.is_archived === true));

  const listArchived = await call('GET', '/api/projects?filter=archived', undefined, userA);
  check('Archived filter returns archived project', listArchived.status === 200 && listArchived.data.projects.some((p: any) => p.id === projA.id));

  const listActiveAfterArchive = await call('GET', '/api/projects?filter=all', undefined, userA);
  check('Active filter does not return archived project', listActiveAfterArchive.status === 200 && !listActiveAfterArchive.data.projects.some((p: any) => p.id === projA.id));

  const unarchiveProj = await call(
    'PATCH',
    `/api/projects/${projA.id}/archive`,
    { archived: false },
    userA
  );
  check('User A unarchives project', unarchiveProj.status === 200 && (unarchiveProj.data.project.is_archived === 0 || unarchiveProj.data.project.is_archived === false));

  // Search projects by title query
  const searchProj = await call('GET', '/api/projects?q=Cyberpunk', undefined, userA);
  check('Search projects by query matches title', searchProj.status === 200 && searchProj.data.projects.length >= 1);

  // Pagination test: create 3 more projects
  for (let i = 1; i <= 3; i++) {
    await call('POST', '/api/projects', { title: `Paging Project ${i}`, aspectRatio: '16:9' }, userA);
  }
  const paged = await call('GET', '/api/projects?limit=2', undefined, userA);
  check('Pagination limits items to requested count', paged.status === 200 && paged.data.projects.length === 2);
  check('Pagination returns nextCursor', Boolean(paged.data.nextCursor));

  /* ------------------------ Conversations API ------------------------ */
  console.log('\n3. Conversations API & Multi-threading');
  const convList = await call('GET', `/api/projects/${projA.id}/conversations`, undefined, userA);
  check('List conversations returns seeded initial thread', convList.status === 200 && convList.data.conversations.length >= 1);
  const conv1 = convList.data.conversations[0];

  // Create second conversation in same project
  const conv2Create = await call(
    'POST',
    `/api/projects/${projA.id}/conversations`,
    { title: 'Alternate Angle Cut', aspectRatio: '1:1' },
    userA
  );
  check('User A can create multiple conversations per project', conv2Create.status === 201);
  const conv2 = conv2Create.data.conversation;

  // Persist conversation settings
  const patchConv = await call(
    'PATCH',
    `/api/conversations/${conv2.id}`,
    {
      aspectRatio: '4:5',
      directionMode: 'auto',
      visualMode: 'custom',
      editingMode: true,
      lastRightPanelTab: 'preview',
      rightPanelOpen: true,
    },
    userA
  );
  check('Persist conversation settings (aspect ratio, modes, right panel tab)', patchConv.status === 200);
  const updatedConv = patchConv.data?.conversation;
  check('Settings updated in DB', Boolean(updatedConv) && updatedConv.aspect_ratio === '4:5' && Boolean(updatedConv.editing_mode) && updatedConv.last_right_panel_tab === 'preview');

  /* ------------------------ Messages & Assistant Responder ------------------------ */
  console.log('\n4. Messages API & Assistant Responder');
  // Send message using MockResponder
  setAssistantResponder(new MockResponder());
  const sendMsg = await call(
    'POST',
    `/api/conversations/${conv1.id}/messages`,
    { content: 'Create a dynamic 15-second sneaker reveal with bold kinetic typography.' },
    userA
  );
  check('Sending message creates user and assistant message', sendMsg.status === 201 && Boolean(sendMsg.data.userMessage) && Boolean(sendMsg.data.assistantMessage));
  const userMessage = sendMsg.data.userMessage;
  const assistantMessage = sendMsg.data.assistantMessage;
  check('Assistant message contains structured parts (scenes)', Boolean(assistantMessage.structured_parts?.scenes?.length));
  check('Structured scenes include shot details and duration', assistantMessage.structured_parts.scenes[0].durationSeconds > 0);

  // Record feedback
  const feedbackUp = await call(
    'PATCH',
    `/api/messages/${assistantMessage.id}/feedback`,
    { feedback: 'up' },
    userA
  );
  check('Record positive feedback thumbs up', feedbackUp.status === 200 && feedbackUp.data.message.feedback === 'up');

  // Retry message
  const retryMsg = await call(
    'POST',
    `/api/messages/${assistantMessage.id}/retry`,
    {},
    userA
  );
  check('Retry assistant message regenerates content', retryMsg.status === 200 && Boolean(retryMsg.data.assistantMessage.content));

  // Switch to StubResponder and test
  const stubSend = await call(
    'POST',
    `/api/conversations/${conv2.id}/messages`,
    { content: 'Stub response test prompt', editingMode: false },
    userA,
    { 'x-assistant-responder': 'stub' }
  );
  check('StubResponder produces placeholder response', stubSend.status === 201 && stubSend.data.assistantMessage.content.includes('Video planning engine is standing by'));

  // Message list cursor pagination
  const msgList = await call('GET', `/api/conversations/${conv1.id}/messages?limit=10`, undefined, userA);
  check('List messages returns conversation history', msgList.status === 200 && msgList.data.messages.length >= 2);

  /* ------------------------ Global Search ------------------------ */
  console.log('\n5. Scoped Global Search');
  const searchResults = await call('GET', '/api/search?q=Cyberpunk', undefined, userA);
  check('Global search finds project', searchResults.status === 200 && searchResults.data.projects.length >= 1);

  const searchMsg = await call('GET', '/api/search?q=sneaker', undefined, userA);
  check('Global search finds conversation messages', searchMsg.status === 200 && searchMsg.data.messages.length >= 1);

  // Cross-user search isolation: User B searches for User A's unique query
  const searchUserB = await call('GET', '/api/search?q=Cyberpunk', undefined, userB);
  check('Tenant isolation: User B cannot find User A projects or messages in search', searchUserB.status === 200 && searchUserB.data.total === 0);

  /* ------------------------ Tenant Isolation Guard ------------------------ */
  console.log('\n6. Cross-Tenant Authorization & Privacy');
  const crossGetConv = await call('GET', `/api/conversations/${conv1.id}`, undefined, userB);
  check('User B cannot read User A conversation (404)', crossGetConv.status === 404);

  const crossPatchConv = await call('PATCH', `/api/conversations/${conv1.id}`, { title: 'Hacked' }, userB);
  check('User B cannot patch User A conversation (404)', crossPatchConv.status === 404);

  const crossMsgSend = await call('POST', `/api/conversations/${conv1.id}/messages`, { content: 'Intrusion' }, userB);
  check('User B cannot send messages to User A conversation (404)', crossMsgSend.status === 404);

  const crossFeedback = await call('PATCH', `/api/messages/${assistantMessage.id}/feedback`, { feedback: 'down' }, userB);
  check('User B cannot give feedback on User A messages (403/404)', crossFeedback.status === 403 || crossFeedback.status === 404);

  /* ------------------------ Storage & Private Attachments ------------------------ */
  console.log('\n7. Storage & Private Attachments');
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const blob = new Blob([pngHeader], { type: 'image/png' });
  const fd = new FormData();
  fd.append('file', blob, 'brand-logo.png');
  fd.append('conversationId', conv1.id);
  fd.append('kind', 'reference_image');

  const uploadRes = await call('POST', '/api/storage/upload', fd, userA);
  check('User A uploads image asset', uploadRes.status === 201 && Boolean(uploadRes.data.asset?.id));
  const assetId = uploadRes.data.asset?.id;

  // User A downloads owned asset
  const downloadResA = await call('GET', `/api/storage/download/${assetId}`, undefined, userA);
  check('User A can download owned asset', downloadResA.status === 200);

  // User B tries to download User A's asset (ownedOr404 conceals existence with 404)
  const downloadResB = await call('GET', `/api/storage/download/${assetId}`, undefined, userB);
  check('Tenant isolation: User B cannot download User A private asset (404)', downloadResB.status === 404);

  /* ------------------------ Soft Delete ------------------------ */
  console.log('\n8. Soft Delete Verification');
  // Soft delete conversation
  const delConv = await call('DELETE', `/api/conversations/${conv2.id}`, undefined, userA);
  check('Soft delete conversation succeeds', delConv.status === 200 && delConv.data.ok === true);

  const getDeletedConv = await call('GET', `/api/conversations/${conv2.id}`, undefined, userA);
  check('Soft-deleted conversation returns 404', getDeletedConv.status === 404);

  // Soft delete project
  const delProj = await call('DELETE', `/api/projects/${projA.id}`, undefined, userA);
  check('Soft delete project succeeds', delProj.status === 200 && delProj.data.ok === true);

  const getDeletedProj = await call('GET', `/api/projects/${projA.id}`, undefined, userA);
  check('Soft-deleted project returns 404', getDeletedProj.status === 404);

  /* ------------------------ Summary ------------------------ */
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }

  console.log('\n------------------------------------------------------');
  console.log(`Step 2 Suite Results: ${passed} passed, ${failed} failed.`);
  if (failures.length > 0) {
    console.log('Failures:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('All Step 2 workspace tests passed cleanly!');
    console.log('------------------------------------------------------\n');
    process.exit(0);
  }
}

runStep2Tests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
