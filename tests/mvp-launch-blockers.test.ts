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
  PlanAuthorizationError,
} = await import('../server/lib/production-plans.ts');
const {
  grantCredits,
  reserveCredits,
  releaseReservation,
  settleReservation,
  InsufficientCreditsError,
} = await import('../server/lib/credits.ts');
const { createApiRateLimiter, rateLimitMiddleware } = await import('../server/lib/rate-limiter.ts');
const { scanBufferForMalware } = await import('../server/lib/malware-scanner.ts');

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

test.before(async () => {
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const signupA = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `mvp-a-${Date.now()}@example.test`, password: 'MvpPass!2026', displayName: 'User A' }),
  });
  assert.equal(signupA.status, 201);
  cookieA = (signupA.headers.get('set-cookie') ?? '').split(';')[0];
  userAId = ((await signupA.json()) as any).user.id;

  const signupB = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `mvp-b-${Date.now()}@example.test`, password: 'MvpPass!2026', displayName: 'User B' }),
  });
  assert.equal(signupB.status, 201);
  cookieB = (signupB.headers.get('set-cookie') ?? '').split(';')[0];
  userBId = ((await signupB.json()) as any).user.id;

  const projRes = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieA },
    body: JSON.stringify({ name: 'MVP Blocker Test Project' }),
  });
  assert.equal(projRes.status, 201);
  projectAId = ((await projRes.json()) as any).project.id;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
});

test('Workstream A: Immutable plan revisions, hash-bound approval, and autoApprove bypass block', async () => {
  const ts = new Date().toISOString();
  const scriptId = `scr_mvp_${Date.now()}`;
  const styleId = `sty_mvp_${Date.now()}`;
  db.prepare(
    `INSERT INTO scripts (id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, correction_rounds, score, score_report, version, created_at, updated_at)
     VALUES (?, ?, ?, 'MVP Script', 'Ten clear test words for immutable production plan revision approval.', 'en', 'short', 'words', 10, 10, 1, 0, 90, '{}', 1, ?, ?)`,
  ).run(scriptId, projectAId, userAId, ts, ts);
  db.prepare(
    `INSERT INTO animation_styles (id, name, slug, category, description, capabilities, ratios, resolutions, example_status, status, version, evidence, tags, created_at, updated_at)
     VALUES (?, 'MVP Style', ?, '2d', 'Test', '[]', '["9:16","16:9"]', '["1080x1920","1920x1080"]', 'placeholder', 'published', 1, '[]', '[]', ?, ?)`,
  ).run(styleId, `mvp-sty-${Date.now()}`, ts, ts);

  // Setup draft cannot be approved directly
  const rDraft = await createPlanRevision({
    projectId: projectAId,
    ownerUserId: userAId,
    scriptId,
    styleId,
    referenceProfileId: null,
    voiceoverAssetId: null,
    aspectRatio: '9:16',
    resolution: '1080x1920',
    revisionStage: 'setup_draft',
    planSchemaVersion: 2,
  });
  await assert.rejects(
    () =>
      approvePlanRevision({
        projectId: projectAId,
        userId: userAId,
        userEmail: 'a@example.test',
        planRevisionId: rDraft.revision.id,
        planHash: rDraft.revision.content_hash,
      }),
    (err: any) => err instanceof PlanAuthorizationError && err.status === 409,
  );

  const contract = { rendererVersion: 'vistoon-demo-kit@0.1.0', fpsRational: { num: 30, den: 1 }, width: 1080, height: 1920, aspectRatio: '9:16' };
  const r1 = await createPlanRevision({
    projectId: projectAId,
    ownerUserId: userAId,
    scriptId,
    styleId,
    referenceProfileId: null,
    voiceoverAssetId: null,
    aspectRatio: '9:16',
    resolution: '1080x1920',
    revisionStage: 'final_storyboard',
    planSchemaVersion: 2,
    storyboardChecksum: 'a'.repeat(64),
    timelineChecksum: 'b'.repeat(64),
    rendererContract: contract,
  });
  assert.equal(r1.revision.revision_number, 2);
  assert.match(r1.revision.content_hash, /^[a-f0-9]{64}$/);

  // Unapproved render fails closed
  await assert.rejects(
    () => authorizeRenderFromApprovedPlan({ projectId: projectAId, userId: userAId, planRevisionId: r1.revision.id, planHash: r1.revision.content_hash }),
    (err: any) => err instanceof PlanAuthorizationError && err.status === 409,
  );

  // Cross-tenant approval fails
  await assert.rejects(
    () =>
      approvePlanRevision({
        projectId: projectAId,
        userId: userBId,
        userEmail: 'b@example.test',
        planRevisionId: r1.revision.id,
        planHash: r1.revision.content_hash,
      }),
    (err: any) => err instanceof PlanAuthorizationError && err.status === 404,
  );

  // Hash mismatch fails
  await assert.rejects(
    () =>
      approvePlanRevision({
        projectId: projectAId,
        userId: userAId,
        userEmail: 'a@example.test',
        planRevisionId: r1.revision.id,
        planHash: '0'.repeat(64),
      }),
    /hash mismatch/i,
  );

  // Exact revision + hash approval succeeds
  const apr1 = (await approvePlanRevision({
    projectId: projectAId,
    userId: userAId,
    userEmail: 'a@example.test',
    planRevisionId: r1.revision.id,
    planHash: r1.revision.content_hash,
    note: 'Looks good',
  })) as any;
  assert.equal(apr1.approval_status, 'approved');

  // Duplicate approval rejected
  await assert.rejects(
    () =>
      approvePlanRevision({
        projectId: projectAId,
        userId: userAId,
        userEmail: 'a@example.test',
        planRevisionId: r1.revision.id,
        planHash: r1.revision.content_hash,
      }),
    /already approved/i,
  );

  // Exact revision + hash authorizes render
  const auth1 = await authorizeRenderFromApprovedPlan({
    projectId: projectAId,
    userId: userAId,
    planRevisionId: r1.revision.id,
    planHash: r1.revision.content_hash,
  });
  assert.equal(auth1.planRevisionId, r1.revision.id);

  // Plan modification creates rev 3 and invalidates rev 2 approval
  const r2 = await createPlanRevision({
    projectId: projectAId,
    ownerUserId: userAId,
    scriptId,
    styleId,
    referenceProfileId: null,
    voiceoverAssetId: null,
    aspectRatio: '16:9',
    resolution: '1920x1080',
    revisionStage: 'final_storyboard',
    planSchemaVersion: 2,
    storyboardChecksum: 'c'.repeat(64),
    timelineChecksum: 'd'.repeat(64),
    rendererContract: { ...contract, aspectRatio: '16:9', width: 1920, height: 1080 },
  });
  assert.equal(r2.revision.revision_number, 3);
  assert.notEqual(r2.revision.content_hash, r1.revision.content_hash);

  // Outdated rev 1 or unapproved rev 2 cannot render
  await assert.rejects(
    () => authorizeRenderFromApprovedPlan({ projectId: projectAId, userId: userAId, planRevisionId: r1.revision.id, planHash: r1.revision.content_hash }),
    /outdated/i,
  );
  await assert.rejects(
    () => authorizeRenderFromApprovedPlan({ projectId: projectAId, userId: userAId, planRevisionId: r2.revision.id, planHash: r2.revision.content_hash }),
    /Explicit approval/,
  );
});

test('Workstream B: Email verification enforcement blocks unverified mutations when enabled', async () => {
  process.env.ENFORCE_EMAIL_VERIFICATION = 'true';
  try {
    const blockedProj = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieA },
      body: JSON.stringify({ name: 'Should Be Blocked' }),
    });
    assert.equal(blockedProj.status, 403);
    assert.equal(((await blockedProj.json()) as any).code, 'EMAIL_VERIFICATION_REQUIRED');

    const blockedUpload = await fetch(`${base}/api/storage/upload-intent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieA },
      body: JSON.stringify({ filename: 'test.txt', size: 10, kind: 'script' }),
    });
    assert.equal(blockedUpload.status, 403);

    // Mark user A verified in DB and confirm mutation succeeds
    db.prepare('UPDATE users SET email_verified = TRUE WHERE id = ?').run(userAId);
    const allowedProj = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieA },
      body: JSON.stringify({ name: 'Verified User Project' }),
    });
    assert.equal(allowedProj.status, 201);
  } finally {
    delete process.env.ENFORCE_EMAIL_VERIFICATION;
  }
});

test('Workstream C: Transactional credit ledger (monthly-first, idempotency, negative-balance block, release/settle)', async () => {
  const gTopup = await grantCredits({ userId: userAId, lotType: 'topup', credits: 100, idempotencyKey: 'topup-1' });
  const gMonthly = await grantCredits({ userId: userAId, lotType: 'monthly', credits: 40, idempotencyKey: 'monthly-1' });
  assert.equal(gTopup.deduplicated, false);
  assert.equal(gMonthly.deduplicated, false);

  // Duplicate grant deduplicates
  const gDupe = await grantCredits({ userId: userAId, lotType: 'monthly', credits: 40, idempotencyKey: 'monthly-1' });
  assert.equal(gDupe.deduplicated, true);

  // Reserve 60 credits: must take 40 from monthly first, 20 from topup
  const res1 = await reserveCredits({
    userId: userAId,
    operationType: 'render',
    operationId: 'job_test_1',
    credits: 60,
    idempotencyKey: 'res-job-1',
  });
  assert.equal(res1.deduplicated, false);
  const allocs = typeof res1.reservation!.lot_allocations === 'string'
    ? JSON.parse(res1.reservation!.lot_allocations)
    : res1.reservation!.lot_allocations;
  assert.equal(allocs[0].lotType, 'monthly');
  assert.equal(allocs[0].amount, 40);
  assert.equal(allocs[1].lotType, 'topup');
  assert.equal(allocs[1].amount, 20);

  // Duplicate reservation deduplicates
  const resDupe = await reserveCredits({
    userId: userAId,
    operationType: 'render',
    operationId: 'job_test_1',
    credits: 60,
    idempotencyKey: 'res-job-1',
  });
  assert.equal(resDupe.deduplicated, true);

  // Negative balance prevented (80 remaining, request 90)
  await assert.rejects(
    () => reserveCredits({ userId: userAId, operationType: 'render', operationId: 'job_over', credits: 90, idempotencyKey: 'res-over' }),
    InsufficientCreditsError,
  );

  // Release restores 60 credits back to available
  await releaseReservation({ reservationId: res1.reservation!.id, userId: userAId, idempotencyKey: 'rel-1' });
  const accAfterRelease = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(accAfterRelease.available_balance, 140);
  assert.equal(accAfterRelease.reserved_balance, 0);

  // Reserve and settle 25 credits (plus partial settle test: reserve 15, settle 10 -> 5 released back)
  const res2 = await reserveCredits({
    userId: userAId,
    operationType: 'render',
    operationId: 'job_test_2',
    credits: 25,
    idempotencyKey: 'res-job-2',
  });
  await settleReservation({ reservationId: res2.reservation!.id, userId: userAId, idempotencyKey: 'set-2' });
  const accAfterSettle = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(accAfterSettle.available_balance, 115);
  assert.equal(accAfterSettle.reserved_balance, 0);

  const res3 = await reserveCredits({
    userId: userAId,
    operationType: 'render',
    operationId: 'job_test_3',
    credits: 15,
    idempotencyKey: 'res-job-3',
  });
  await settleReservation({ reservationId: res3.reservation!.id, userId: userAId, idempotencyKey: 'set-3', settledCredits: 10 });
  const accAfterPartial = db.prepare('SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?').get(userAId) as any;
  assert.equal(accAfterPartial.available_balance, 105);
  assert.equal(accAfterPartial.reserved_balance, 0);
});

test('Workstream D: Distributed rate limiter fails closed in production without Redis or on Redis error', async () => {
  assert.throws(
    () => createApiRateLimiter({ NODE_ENV: 'production' }),
    /Production rate limiter requires REDIS_URL/,
  );

  const failingBackend = {
    mode: 'redis' as const,
    async check() { throw new Error('Redis connection lost'); },
    async close() {},
  };
  const mw = rateLimitMiddleware(failingBackend, 'auth', 5, 60_000, true);
  let statusCode = 0;
  let nextCalled = false;
  await mw(
    { ip: '127.0.0.1' } as any,
    { status(code: number) { statusCode = code; return { json: () => {} }; } } as any,
    () => { nextCalled = true; },
  );
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 503);
});

test('Workstream E: Malware scanner rejects EICAR and fails closed in production without ClamAV', async () => {
  const eicar = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', 'utf8');
  const eicarResult = scanBufferForMalware(eicar, 'eicar.txt');
  assert.equal(eicarResult.status, 'infected');

  const cleanResultProdNoClam = scanBufferForMalware(Buffer.from('hello world'), 'clean.txt', {
    NODE_ENV: 'production',
    CLAMSCAN_PATH: 'nonexistent-clamscan-binary-xyz',
  });
  assert.equal(cleanResultProdNoClam.status, 'scan_failed');

  // Upload EICAR via HTTP API must be rejected with 422
  const form = new FormData();
  form.append('kind', 'script');
  form.append('file', new Blob([eicar], { type: 'text/plain' }), 'eicar.txt');
  const uploadRes = await fetch(`${base}/api/storage/upload`, {
    method: 'POST',
    headers: { cookie: cookieA },
    body: form,
  });
  assert.equal(uploadRes.status, 422);
});
