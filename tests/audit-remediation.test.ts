import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const { app } = await import('../server/index.ts');
const { db } = await import('../server/db.ts');
const {
  createPlanRevision,
  approvePlanRevision,
  authorizeRenderFromApprovedPlan,
} = await import('../server/lib/production-plans.ts');
const { enqueueJob, runCreditRecoverySweep } = await import('../server/lib/jobs.ts');
const {
  grantCredits,
  reserveCredits,
  settleReservation,
  releaseReservation,
  expireStaleReservations,
  getRequiredRenderCredits,
  setRenderCostProvider,
} = await import('../server/lib/credits.ts');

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

let server: http.Server;
let base: string;
let userAId: string;
let userBId: string;
let cookieA: string;
let cookieB: string;
let projectAId: string;
let convAId: string;

const VALID_PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

test.before(async () => {
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const emailA = `aud-a-${Date.now()}@example.test`;
  const signupA = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: emailA, password: 'AuditPass!2026', displayName: 'Audit A' }),
  });
  assert.equal(signupA.status, 201);
  cookieA = (signupA.headers.get('set-cookie') ?? '').split(';')[0];
  userAId = ((await signupA.json()) as any).user.id;

  const emailB = `aud-b-${Date.now()}@example.test`;
  const signupB = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: emailB, password: 'AuditPass!2026', displayName: 'Audit B' }),
  });
  assert.equal(signupB.status, 201);
  cookieB = (signupB.headers.get('set-cookie') ?? '').split(';')[0];
  userBId = ((await signupB.json()) as any).user.id;

  const projRes = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'Audit Remediation Project' }),
  });
  assert.equal(projRes.status, 201);
  const projJson = (await projRes.json()) as any;
  projectAId = projJson.project.id;

  const convRes = await fetch(`${base}/api/projects/${projectAId}/conversations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ title: 'Audit Conv' }),
  });
  assert.equal(convRes.status, 201);
  convAId = ((await convRes.json()) as any).conversation.id;
});

test.after(async () => {
  setRenderCostProvider(null);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

test('AUD-09: duplicate signup returns non-disclosing error message', async () => {
  const dupEmail = `aud-dup-${Date.now()}@example.test`;
  const first = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: dupEmail, password: 'AuditPass!2026', displayName: 'First' }),
  });
  assert.equal(first.status, 201);

  const second = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: dupEmail, password: 'AuditPass!2026', displayName: 'Second' }),
  });
  assert.equal(second.status, 400);
  const body = (await second.json()) as any;
  assert.ok(!String(body.error).toLowerCase().includes('already exists'));
  assert.equal(body.error, 'Unable to complete registration. If you already have an account, sign in or reset your password.');
});

test('AUD-08: cross-tenant message feedback and retry return 404 instead of 403', async () => {
  const msgRes = await fetch(`${base}/api/conversations/${convAId}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ content: 'Generate a short explainer script' }),
  });
  assert.equal(msgRes.status, 201);
  const msgJson = (await msgRes.json()) as any;
  const assistantMsgId = msgJson.assistantMessage?.id ?? msgJson.userMessage.id;

  const fbCross = await fetch(`${base}/api/messages/${assistantMsgId}/feedback`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: cookieB },
    body: JSON.stringify({ feedback: 'up' }),
  });
  assert.equal(fbCross.status, 404);

  const retryCross = await fetch(`${base}/api/messages/${assistantMsgId}/retry`, {
    method: 'POST',
    headers: { cookie: cookieB },
  });
  assert.equal(retryCross.status, 404);
});

test('AUD-01: chunked confirm-upload scans for malware, rejects EICAR with 422, and persists scan_status + asset_scan_results on clean upload', async () => {
  // 1. EICAR in chunked upload
  const eicarPng = Buffer.concat([
    VALID_PNG_1X1,
    Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'),
  ]);
  const initBad = await fetch(`${base}/api/storage/upload-intent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({
      projectId: projectAId,
      conversationId: convAId,
      filename: 'bad.png',
      size: eicarPng.length,
      mimeType: 'image/png',
      kind: 'reference_image',
    }),
  });
  assert.equal(initBad.status, 201);
  const badTicket = ((await initBad.json()) as any).ticketId;

  const chunkBad = await fetch(`${base}/api/storage/upload-chunk/${badTicket}?offset=0`, {
    method: 'PUT',
    headers: { cookie: cookieA, 'content-type': 'application/octet-stream' },
    body: eicarPng,
  });
  assert.equal(chunkBad.status, 200);

  const confirmBad = await fetch(`${base}/api/storage/confirm-upload/${badTicket}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({}),
  });
  assert.equal(confirmBad.status, 422);

  // 2. Clean chunked upload
  const initGood = await fetch(`${base}/api/storage/upload-intent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({
      projectId: projectAId,
      conversationId: convAId,
      filename: 'clean.png',
      size: VALID_PNG_1X1.length,
      mimeType: 'image/png',
      kind: 'reference_image',
    }),
  });
  assert.equal(initGood.status, 201);
  const goodTicket = ((await initGood.json()) as any).ticketId;

  const chunkGood = await fetch(`${base}/api/storage/upload-chunk/${goodTicket}?offset=0`, {
    method: 'PUT',
    headers: { cookie: cookieA, 'content-type': 'application/octet-stream' },
    body: VALID_PNG_1X1,
  });
  assert.equal(chunkGood.status, 200);

  const confirmGood = await fetch(`${base}/api/storage/confirm-upload/${goodTicket}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({}),
  });
  assert.equal(confirmGood.status, 201);
  const assetId = ((await confirmGood.json()) as any).asset.id;

  const assetRow = db.prepare('SELECT scan_status FROM project_assets WHERE id = ?').get(assetId) as any;
  assert.equal(assetRow.scan_status, 'clean');

  const scanRows = db.prepare('SELECT * FROM asset_scan_results WHERE asset_id = ?').all(assetId) as any[];
  assert.equal(scanRows.length, 1);
  assert.equal(scanRows[0].status, 'clean');
});

test('AUD-05: requireVerifiedEmail enforces verification on secondary mutating routes', async () => {
  const unverifiedEmail = `aud-unv-${Date.now()}@example.test`;
  const signup = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: unverifiedEmail, password: 'AuditPass!2026', displayName: 'Unverified' }),
  });
  assert.equal(signup.status, 201);
  const unvCookie = (signup.headers.get('set-cookie') ?? '').split(';')[0];
  const unvUserId = ((await signup.json()) as any).user.id;
  db.prepare('UPDATE users SET email_verified = 0 WHERE id = ?').run(unvUserId);

  const prevEnforce = process.env.ENFORCE_EMAIL_VERIFICATION;
  process.env.ENFORCE_EMAIL_VERIFICATION = 'true';
  try {
    const endpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'PATCH', path: `/api/projects/${projectAId}`, body: { name: 'Blocked' } },
      { method: 'POST', path: `/api/projects/${projectAId}/conversations`, body: { title: 'Blocked' } },
      { method: 'POST', path: '/api/dna/collections', body: { name: 'Blocked' } },
      { method: 'POST', path: '/api/reference-profiles', body: { name: 'Blocked' } },
      { method: 'POST', path: `/api/conversations/${convAId}/messages`, body: { content: 'Blocked' } },
      { method: 'POST', path: `/api/projects/${projectAId}/video/prepare`, body: {} },
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${base}${ep.path}`, {
        method: ep.method,
        headers: { 'content-type': 'application/json', cookie: unvCookie },
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.equal(res.status, 403, `Expected 403 for unverified ${ep.method} ${ep.path}, got ${res.status}`);
    }
  } finally {
    if (prevEnforce === undefined) delete process.env.ENFORCE_EMAIL_VERIFICATION;
    else process.env.ENFORCE_EMAIL_VERIFICATION = prevEnforce;
  }
});

test('AUD-02 & AUD-06: credit reservation lifecycle, stale expiry, and render credit gating', async () => {
  // Production fail-closed when BILLING_COMMERCIAL_CONFIGURED=false
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  setRenderCostProvider(null);
  assert.throws(() => getRequiredRenderCredits({ aspectRatio: '16:9', resolution: '1080p' }), /Commercial pricing/);
  process.env.NODE_ENV = prevEnv;

  // Stale reservation expiry + release-after-settle rejection
  await grantCredits({ userId: userBId, credits: 30, lotType: 'grant', idempotencyKey: `aud06-g-${Date.now()}` });
  const r1 = await reserveCredits({
    userId: userBId,
    operationType: 'render',
    operationId: 'op-stale-1',
    credits: 10,
    idempotencyKey: `aud06-stale-${Date.now()}`,
    ttlSeconds: -5,
  });
  assert.equal(r1.deduplicated, false);
  const expiredCount = await expireStaleReservations();
  assert.ok(expiredCount >= 1);

  const accAfterExpire = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userBId) as any;
  assert.equal(accAfterExpire.available_balance, 30);
  assert.equal(accAfterExpire.reserved_balance, 0);

  const r2Key = `aud06-settle-${Date.now()}`;
  const r2 = await reserveCredits({ userId: userBId, operationType: 'render', operationId: 'op-settle-1', credits: 12, idempotencyKey: r2Key });
  const r2Dup = await reserveCredits({ userId: userBId, operationType: 'render', operationId: 'op-settle-1', credits: 12, idempotencyKey: r2Key });
  assert.equal(r2Dup.deduplicated, true);

  await settleReservation({ reservationId: r2.reservation!.id, userId: userBId, idempotencyKey: `s-${Date.now()}` });
  await assert.rejects(
    () => releaseReservation({ reservationId: r2.reservation!.id, userId: userBId, idempotencyKey: `rel-${Date.now()}` }),
    /Cannot release reservation in status settled/,
  );

  // Render route credit reservation & cancel release
  setRenderCostProvider(() => 10);
  const ts = new Date().toISOString();
  const styId = `sty_aud_${Date.now()}`;
  db.prepare(
    `INSERT INTO animation_styles (id, name, slug, category, description, capabilities, ratios, resolutions, example_status, status, version, evidence, tags, created_at, updated_at)
     VALUES (?, 'Audit Style', ?, '2d', 'Test style', '[]', '["16:9"]', '["1920x1080"]', 'placeholder', 'published', 1, '[]', '[]', ?, ?)`,
  ).run(styId, `audit-style-${Date.now()}`, ts, ts);
  const scriptId = `scr_aud_${Date.now()}`;
  db.prepare(
    `INSERT INTO scripts (id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, correction_rounds, score, score_report, version, created_at, updated_at)
     VALUES (?, ?, ?, 'Audit Script', 'Hello world this is a test script for render credit gating.', 'en', 'short', 'words', 10, 10, 1, 0, 90, '{}', 1, ?, ?)`,
  ).run(scriptId, projectAId, userAId, ts, ts);

  const vpId = `vp_aud_${Date.now()}`;
  db.prepare(
    `INSERT INTO video_projects (id, project_id, user_id, script_id, style_id, aspect_ratio, resolution, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, '16:9', '1920x1080', 'prepared', ?, ?)`,
  ).run(vpId, projectAId, userAId, scriptId, styId, ts, ts);

  const { revision } = await createPlanRevision({
    projectId: projectAId,
    ownerUserId: userAId,
    scriptId,
    styleId: styId,
    referenceProfileId: null,
    voiceoverAssetId: null,
    aspectRatio: '16:9',
    resolution: '1920x1080',
    revisionStage: 'final_storyboard',
    planSchemaVersion: 2,
    storyboardChecksum: 'a'.repeat(64),
    timelineChecksum: 'b'.repeat(64),
    rendererContract: { rendererVersion: 'vistoon-demo-kit@0.1.0', fpsRational: { num: 30, den: 1 }, width: 1920, height: 1080, aspectRatio: '16:9' },
  });

  // Approve first so plan check passes and credit check is reached
  const appRes = await fetch(`${base}/api/projects/${projectAId}/video/approve`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ planRevisionId: revision.id, contentHash: revision.content_hash }),
  });
  assert.equal(appRes.status, 200);

  // Render endpoint is 503 while CLOUD_RENDER_WORKER_CONFIGURED=false
  const renderDisabled = await fetch(`${base}/api/projects/${projectAId}/video/render`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ planRevisionId: revision.id, contentHash: revision.content_hash }),
  });
  assert.equal(renderDisabled.status, 503);

  // Simulate render credit reservation + enqueueJob + HTTP cancel release
  await grantCredits({ userId: userAId, credits: 25, lotType: 'grant', idempotencyKey: `aud02-g-${Date.now()}` });
  const authorized = await authorizeRenderFromApprovedPlan({
    projectId: projectAId,
    userId: userAId,
    planRevisionId: revision.id,
    planHash: revision.content_hash,
  });
  const required = getRequiredRenderCredits({ aspectRatio: '16:9', resolution: '1920x1080' });
  assert.equal(required, 10);
  const reserved = await reserveCredits({
    userId: userAId,
    operationType: 'render',
    operationId: `${projectAId}:${authorized.planRevisionId}`,
    credits: required,
    idempotencyKey: `aud02-rsv-${Date.now()}`,
  });
  const jobId = await enqueueJob({
    videoProjectId: vpId,
    projectId: projectAId,
    userId: userAId,
    planId: authorized.planId,
    planRevisionId: authorized.planRevisionId,
    planApprovalId: authorized.planApprovalId,
    approvedPlanHash: authorized.contentHash,
    creditReservationId: reserved.reservation!.id,
  });
  const job = db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(jobId) as any;
  assert.equal(job.credit_reservation_id, reserved.reservation!.id);

  const accReserved = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(accReserved.available_balance, 15);
  assert.equal(accReserved.reserved_balance, 10);

  const cancelRes = await fetch(`${base}/api/render-jobs/${job.id}/cancel`, {
    method: 'POST',
    headers: { cookie: cookieA },
  });
  assert.equal(cancelRes.status, 200);

  const accReleased = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(accReleased.available_balance, 25);
  assert.equal(accReleased.reserved_balance, 0);
});

test('AUD-04: PostgreSQL immutability triggers block UPDATE/DELETE on plan_revisions and credit_ledger_entries', () => {
  const rev = db.prepare('SELECT id FROM plan_revisions LIMIT 1').get() as { id: string } | undefined;
  assert.ok(rev, 'Expected at least one plan_revisions row');
  assert.throws(
    () => db.prepare("UPDATE plan_revisions SET content_hash = 'tampered' WHERE id = ?").run(rev.id),
    /immutable/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM plan_revisions WHERE id = ?').run(rev.id),
    /immutable/,
  );

  const cle = db.prepare('SELECT id FROM credit_ledger_entries LIMIT 1').get() as { id: string } | undefined;
  assert.ok(cle, 'Expected at least one credit_ledger_entries row');
  assert.throws(
    () => db.prepare('UPDATE credit_ledger_entries SET delta_available = 9999 WHERE id = ?').run(cle.id),
    /append-only/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM credit_ledger_entries WHERE id = ?').run(cle.id),
    /append-only/,
  );
});

test('AUD-06 recovery: runCreditRecoverySweep recovers expired reservations idempotently and blocks late settlement', async () => {
  const before = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userBId) as any;
  const stale = await reserveCredits({
    userId: userBId,
    operationType: 'render',
    operationId: `op-recovery-${Date.now()}`,
    credits: 5,
    idempotencyKey: `aud06-rec-${Date.now()}`,
    ttlSeconds: -10,
  });
  const settledRes = await reserveCredits({
    userId: userBId,
    operationType: 'render',
    operationId: `op-settled-race-${Date.now()}`,
    credits: 4,
    idempotencyKey: `aud06-race-${Date.now()}`,
    ttlSeconds: -10,
  });
  // Simulate concurrent settlement winning before recovery sweep runs
  await settleReservation({ reservationId: settledRes.reservation!.id, userId: userBId, idempotencyKey: `race-s-${Date.now()}` });

  // First sweep (e.g., on worker restart) recovers only the expired 'reserved' row
  const recovered1 = await runCreditRecoverySweep();
  assert.equal(recovered1, 1);
  // Duplicate sweep must be a no-op (zero double-crediting)
  const recovered2 = await runCreditRecoverySweep();
  assert.equal(recovered2, 0);

  const after = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userBId) as any;
  assert.equal(after.available_balance, before.available_balance - 4);
  assert.equal(after.reserved_balance, before.reserved_balance);

  // Late settlement of already-expired/released reservation must fail
  await assert.rejects(
    () => settleReservation({ reservationId: stale.reservation!.id, userId: userBId, idempotencyKey: `late-s-${Date.now()}` }),
    /Cannot settle reservation in status released/,
  );
});
