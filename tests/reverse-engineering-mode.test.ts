declare const document: any;
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { chromium } from 'playwright-core';
import { ffmpeg } from '../server/lib/media.ts';
import { runStrictMediaQa } from '../server/lib/qa-verifier.ts';
import { buildAnalyzerCapabilityRegistry, probeReverseEngineeringEnvironment } from '../server/lib/reverse-engineering/capabilities.ts';
import { getComposerModeOptions } from '../src/claude-shell/types.ts';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.CREATE_MODE_ALLOW_DETERMINISTIC = 'true';
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'reverse-engineering-mode-cookie-secret-32chars!';
process.env.VISTOON_SIGNING_SECRET =
  process.env.VISTOON_SIGNING_SECRET || 'reverse-engineering-signing-secret-32chars!!';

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

async function signupVerifiedUser(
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
  const cookie = (signup.headers.get('set-cookie') || '').split(';')[0];
  const body = (await signup.json()) as { user: { id: string } };
  db.prepare(`UPDATE users SET email_verified = true WHERE id = ?`).run(body.user.id);
  return { cookie, userId: body.user.id };
}

async function uploadChunkedAsset(
  baseUrl: string,
  cookie: string,
  filePath: string,
  projectId: string,
  kind: 'reference_video' | 'reference_image' = 'reference_video',
): Promise<string> {
  const buf = fs.readFileSync(filePath);
  const filename = path.basename(filePath);
  const intentRes = await fetch(`${baseUrl}/api/storage/upload-intent`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({
      filename,
      size: buf.length,
      mimeType: kind === 'reference_image' ? 'image/png' : 'video/mp4',
      kind,
      projectId,
    }),
  });
  assert.equal(intentRes.status, 201, `Upload intent failed for ${filename}`);
  const intent = (await intentRes.json()) as any;

  const putRes = await fetch(`${baseUrl}${intent.uploadUrl}`, {
    method: 'PUT',
    headers: { cookie, 'content-type': 'application/octet-stream' },
    body: buf,
  });
  assert.equal(putRes.status, 200);

  const confirmRes = await fetch(`${baseUrl}${intent.confirmUrl}`, {
    method: 'POST',
    headers: { cookie },
  });
  assert.equal(confirmRes.status, 201);
  const confirmJson = (await confirmRes.json()) as any;
  const assetId = confirmJson.asset.id;

  // Ensure background probe marks asset ready (force status ready if probe worker isn't running)
  db.prepare(`UPDATE project_assets SET status = 'ready', scan_status = 'clean' WHERE id = ?`).run(assetId);
  return assetId;
}

test('Reverse Engineering Mode V2: capability truth, B-01/B-02/C-01..C-03 blockers, multi-video forensics, 10s 9:16 preview, diff lock, templates, catalog & Chromium E2E', { timeout: 240_000 }, async () => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-re-v2-'));
  const fastRefPath = path.join(tmpDir, 'fast_pacing_ref.mp4');
  const calmRefPath = path.join(tmpDir, 'warm_color_ref.mp4');

  try {
    // 1. Verify Composer Three-Mode Descriptor (Create | Edit | Reverse Engineering)
    const threeModes = getComposerModeOptions({
      create: { authorized: true },
      edit: { authorized: true },
      reverseEngineering: { authorized: true },
    });
    assert.deepEqual(
      threeModes.map((m) => m.id),
      ['create', 'edit', 'reverse_engineering'],
    );

    // 2. Verify Capability Registry reports honest runtime states (measured vs unavailable vs blocked)
    const probe = await probeReverseEngineeringEnvironment(true);
    const registry = buildAnalyzerCapabilityRegistry(probe);
    const byId = new Map(registry.map((r) => [r.id, r]));
    assert.equal(byId.get('A1_MEDIA_CONTAINER_PROBE')?.state, 'measured');
    assert.equal(byId.get('B1_SHOT_CUT_DETECTION')?.state, 'measured');
    assert.equal(byId.get('C1_DOMINANT_PALETTE_EXTRACTION')?.state, 'measured');
    assert.equal(byId.get('H1_DEMO_10S_9X16_PREVIEW_RENDERER')?.state, 'measured');
    assert.equal(byId.get('A5_EXTERNAL_URL_DOWNLOAD')?.state, 'blocked');
    assert.equal(byId.get('D2_OCR_TEXT_AND_FONT_RECOGNITION')?.state, 'unavailable');
    assert.equal(byId.get('E4_SPEECH_ASR_AND_WORD_TIMESTAMPS')?.state, 'unavailable');
    assert.equal(byId.get('E5_VOCAL_STEM_SEPARATION')?.state, 'unavailable');

    // 3. Build 2 synthetic reference videos with ground-truth differences (fast strobe cuts vs warm steady hold)
    // Video A: 4 hard color cuts over 3.2s (~56 cuts/min) + 440Hz tone
    const segA = path.join(tmpDir, 'a1.mp4');
    const segB = path.join(tmpDir, 'a2.mp4');
    assert.equal((await ffmpeg(['-y', '-f', 'lavfi', '-t', '0.8', '-i', 'color=c=#FF3B30:s=720x1280:r=30', '-f', 'lavfi', '-t', '0.8', '-i', 'sine=frequency=440:sample_rate=44100', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', segA])).code, 0);
    assert.equal((await ffmpeg(['-y', '-f', 'lavfi', '-t', '0.8', '-i', 'color=c=#1E90FF:s=720x1280:r=30', '-f', 'lavfi', '-t', '0.8', '-i', 'sine=frequency=523:sample_rate=44100', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', segB])).code, 0);
    const concatTxt = path.join(tmpDir, 'concat.txt');
    fs.writeFileSync(concatTxt, `file '${segA.replace(/\\/g, '/')}'\nfile '${segB.replace(/\\/g, '/')}'\nfile '${segA.replace(/\\/g, '/')}'\nfile '${segB.replace(/\\/g, '/')}'\n`);
    assert.equal((await ffmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', fastRefPath])).code, 0);

    // Video B: Single calm warm hold (3.5s, 0 cuts) + 330Hz tone
    assert.equal((await ffmpeg(['-y', '-f', 'lavfi', '-t', '3.5', '-i', 'color=c=#D9822B:s=720x1280:r=30', '-f', 'lavfi', '-t', '3.5', '-i', 'sine=frequency=330:sample_rate=44100', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', calmRefPath])).code, 0);

    // 4. Create creatorA, creatorB (cross-tenant), and admin user
    const creatorA = await signupVerifiedUser(baseUrl, `re-a-${Date.now()}@framora.test`, 'CreatorAPass!2026', 'Creator A');
    const creatorB = await signupVerifiedUser(baseUrl, `re-b-${Date.now()}@framora.test`, 'CreatorBPass!2026', 'Creator B');
    const admin = await signupVerifiedUser(baseUrl, `re-admin-${Date.now()}@framora.test`, 'AdminPass!2026', 'Curator Admin');
    const totpSecret = 'JBSWY3DPEHPK3PXP';
    db.prepare(`UPDATE users SET role = 'admin', mfa_enabled = 1 WHERE id = ?`).run(admin.userId);
    const code = totpCode(totpSecret);
    assert.ok(code);
    db.prepare(`UPDATE sessions SET mfa_passed = 1 WHERE user_id = ?`).run(admin.userId);

    const prjRes1 = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'RE Lab Project 1', aspectRatio: '9:16' }),
    })).json() as any;
    const prjRes2 = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'RE Lab Project 2', aspectRatio: '16:9' }),
    })).json() as any;
    const prjId1 = prjRes1.project.id;
    const prjId2 = prjRes2.project.id;

    // 5. Security Blocker Checks (B-01, B-02, C-02, C-03)
    // B-01: Case-bypass direct INSERT/UPDATE with 'published'/'PUBLISHED' must throw inside DB
    assert.throws(() => {
      db.prepare(`INSERT INTO animation_styles (id, name, slug, category, status, published) VALUES ('sty_forged', 'Forged', 'forged-slug', 'Minimal', 'published', true)`).run();
    });
    const fakeDraftId = `sty_b01_${Date.now()}`;
    db.prepare(`INSERT INTO animation_styles (id, name, slug, category, status, published) VALUES (?, 'Draft', ?, 'Minimal', 'DISCOVERED', false)`).run(fakeDraftId, fakeDraftId);
    assert.throws(() => {
      db.prepare(`UPDATE animation_styles SET status = 'published', published = true WHERE id = ?`).run(fakeDraftId);
    });
    const pubBlocked = await fetch(`${baseUrl}/api/admin/styles/${fakeDraftId}/publish`, {
      method: 'POST',
      headers: { cookie: admin.cookie },
    });
    assert.equal(pubBlocked.status, 409, 'B-01: Unverified style cannot publish even via admin');

    // C-03: CSRF / Origin check blocks cross-origin mutation
    const csrfBlocked = await fetch(`${baseUrl}/api/reverse-engineering/sets`, {
      method: 'POST',
      headers: {
        cookie: creatorA.cookie,
        'content-type': 'application/json',
        origin: 'https://evil.example.com',
        'sec-fetch-site': 'cross-site',
      },
      body: JSON.stringify({ title: 'Evil Set' }),
    });
    assert.equal(csrfBlocked.status, 403);

    // Upload real reference videos & test B-02 cross-project / quarantined / rights checks
    const assetFastId = await uploadChunkedAsset(baseUrl, creatorA.cookie, fastRefPath, prjId1);
    const assetCalmId = await uploadChunkedAsset(baseUrl, creatorA.cookie, calmRefPath, prjId1);
    const assetPrj2Id = await uploadChunkedAsset(baseUrl, creatorA.cookie, calmRefPath, prjId2);
    const infectedAssetId = await uploadChunkedAsset(baseUrl, creatorA.cookie, calmRefPath, prjId1);
    db.prepare(`UPDATE project_assets SET scan_status = 'infected', status = 'rejected' WHERE id = ?`).run(infectedAssetId);

    // B-02: reference-profiles rejects cross-project asset & quarantined asset
    const b02CrossPrj = await fetch(`${baseUrl}/api/reference-profiles`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'CrossPrjRef',
        projectId: prjId1,
        sourceAssetIds: [assetPrj2Id],
        rightsConfirmed: true,
      }),
    });
    assert.equal(b02CrossPrj.status, 403);

    const b02Quarantined = await fetch(`${baseUrl}/api/reference-profiles`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'InfectedRef',
        projectId: prjId1,
        sourceAssetIds: [infectedAssetId],
        rightsConfirmed: true,
      }),
    });
    assert.equal(b02Quarantined.status, 400);

    // RE set rejects missing rights confirmation
    const missingRights = await fetch(`${baseUrl}/api/reverse-engineering/sets`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'No Rights Set',
        projectId: prjId1,
        sources: [{ assetId: assetFastId, role: 'pacing', rightsConfirmed: false }],
      }),
    });
    assert.equal(missingRights.status, 400);

    // 6. Create valid multi-video Reverse Engineering Set + execute isolated worker step
    const createSetRes = await fetch(`${baseUrl}/api/reverse-engineering/sets`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Multi-Reference Brand Punch',
        projectId: prjId1,
        modeGoal: 'style_and_template',
        targetAspectRatio: '9:16',
        sources: [
          { assetId: assetFastId, role: 'pacing', rightsConfirmed: true },
          { assetId: assetCalmId, role: 'color', rightsConfirmed: true },
        ],
        autoStart: true,
        idempotencyKey: `re-test-${Date.now()}`,
      }),
    });
    assert.equal(createSetRes.status, 201);
    const createdSet = (await createSetRes.json()) as any;
    const setId = createdSet.set.id;
    const jobId = createdSet.job.id;

    // Trigger worker step (isolated execution path outside API analysis request)
    const workerRes = await fetch(`${baseUrl}/api/reverse-engineering/worker/step`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie },
    });
    assert.equal(workerRes.status, 200);
    const workerJson = (await workerRes.json()) as any;
    const jobDetailBeforeAssert = await (await fetch(`${baseUrl}/api/reverse-engineering/jobs/${jobId}`, {
      headers: { cookie: creatorA.cookie },
    })).json() as any;
    assert.equal(workerJson.processed, true);
    assert.equal(workerJson.status, 'completed', `Job failed: ${jobDetailBeforeAssert.job?.error_message || 'no error_message'}`);

    const jobDetail = await (await fetch(`${baseUrl}/api/reverse-engineering/jobs/${jobId}`, {
      headers: { cookie: creatorA.cookie },
    })).json() as any;
    assert.equal(jobDetail.job.status, 'completed');
    const styleProfileId = jobDetail.job.style_profile_id;
    assert.ok(styleProfileId);

    // Inspect Set provenance, artifacts & cross-video conflicts
    const setDetail = await (await fetch(`${baseUrl}/api/reverse-engineering/sets/${setId}`, {
      headers: { cookie: creatorA.cookie },
    })).json() as any;
    assert.equal(setDetail.sources.length, 2);
    assert.ok(setDetail.sources.every((s: any) => s.analysis_status === 'completed'));
    assert.ok(setDetail.artifacts.some((a: any) => a.artifact_kind === 'contact_sheet'));
    assert.ok(setDetail.artifacts.some((a: any) => a.artifact_kind === 'motion_strip'));
    const contactArt = setDetail.artifacts.find((a: any) => a.artifact_kind === 'contact_sheet');
    const artDownload = await fetch(`${baseUrl}/api/reverse-engineering/artifacts/${contactArt.id}/download`, {
      headers: { cookie: creatorA.cookie },
    });
    assert.equal(artDownload.status, 200);
    const artBytes = Buffer.from(await artDownload.arrayBuffer());
    assert.equal(artBytes.subarray(0, 4).toString('hex'), '89504e47', 'Contact sheet must be valid PNG');

    // Verify fast vs calm cut-rate conflict detected and attributed
    assert.ok(
      setDetail.set.conflicts_json.some((c: any) => c.dimension === 'pacing'),
      `Expected cross-video pacing conflict between 4-cut fast video and 0-cut calm video; got pacing=${JSON.stringify(
        setDetail.sources.map((s: any) => ({ file: s.filename, pacing: s.per_video_analysis_json?.pacing })),
      )}`,
    );

    // 7. Inspect private style profile + verify 10s 9:16 original-asset demo preview MP4 independently with ffprobe/QA!
    const styleDetail = await (await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}`, {
      headers: { cookie: creatorA.cookie },
    })).json() as any;
    assert.equal(styleDetail.style.visibility, 'private');
    assert.ok(styleDetail.latestPreview?.qa_passed, 'Latest 10s 9:16 demo preview must pass QA');
    assert.equal(styleDetail.latestPreview.aspect_ratio, '9:16');
    assert.equal(styleDetail.latestPreview.target_duration_sec, 10);

    const previewVidRes = await fetch(`${baseUrl}/api/reverse-engineering/previews/${styleDetail.latestPreview.id}/media/video`, {
      headers: { cookie: creatorA.cookie },
    });
    assert.equal(previewVidRes.status, 200);
    const previewMp4Path = path.join(tmpDir, 'downloaded_preview_10s.mp4');
    fs.writeFileSync(previewMp4Path, Buffer.from(await previewVidRes.arrayBuffer()));

    const qaIndependent = await runStrictMediaQa(previewMp4Path, {
      width: 720,
      height: 1280,
      minDuration: 9.6,
    });
    assert.equal(qaIndependent.pass, true, `10s 9:16 demo preview failed independent QA: ${qaIndependent.failures.join('; ')}`);
    assert.ok(Math.abs(qaIndependent.durationSec - 10) <= 0.6, `Expected ~10s duration, got ${qaIndependent.durationSec}`);

    // Cross-tenant isolation: Creator B cannot read Creator A's private style, set, or preview
    assert.equal((await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}`, { headers: { cookie: creatorB.cookie } })).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/reverse-engineering/sets/${setId}`, { headers: { cookie: creatorB.cookie } })).status, 404);

    // Private style is NOT in public catalog yet
    const catBefore = await (await fetch(`${baseUrl}/api/reverse-engineering/catalog`, { headers: { cookie: creatorB.cookie } })).json() as any;
    assert.equal(catBefore.styles.length, 0);

    // 8. Prompt-to-Diff Refinement, Optimistic Concurrency Conflict (409), Approval -> v2, and Rollback -> v3
    const rev1Hash = styleDetail.currentRevision.content_hash;
    const propRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/proposals`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make cuts faster, warmer highlights, and move captions to center',
        expectedBaseHash: rev1Hash,
      }),
    });
    assert.equal(propRes.status, 201);
    const propJson = (await propRes.json()) as any;
    assert.ok(propJson.diffs.length >= 2);
    assert.equal(propJson.nextAstPreview.captions.position, 'center');

    // Approving with stale expectedBaseHash fails cleanly with 409 REVISION_CONFLICT
    const staleDecide = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/proposals/${propJson.proposal.id}/decide`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approve', expectedBaseHash: 'stale_hash_123' }),
    });
    assert.equal(staleDecide.status, 409);

    // Re-propose fresh proposal and approve -> creates immutable v2
    const propRes2 = await (await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/proposals`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make cuts faster and move captions to center',
        expectedBaseHash: rev1Hash,
      }),
    })).json() as any;
    const approveRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/proposals/${propRes2.proposal.id}/decide`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approve' }),
    });
    assert.equal(approveRes.status, 200);
    const approvedJson = (await approveRes.json()) as any;
    assert.equal(approvedJson.newRevision.revision_number, 2);
    assert.equal(approvedJson.newRevision.edit_ast_json.captions.position, 'center');

    // Immutability check: DB trigger forbids modifying revision v1 row
    assert.throws(() => {
      db.prepare(`UPDATE re_style_profile_revisions SET change_summary = 'tampered' WHERE id = ?`).run(styleDetail.currentRevision.id);
    });

    // Rollback to v1 creates forward v3 revision restoring original hash
    const rbRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/rollback`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ targetRevisionId: styleDetail.currentRevision.id }),
    });
    assert.equal(rbRes.status, 201);
    const rbJson = (await rbRes.json()) as any;
    assert.equal(rbJson.revision.revision_number, 3);
    assert.equal(rbJson.revision.content_hash, rev1Hash);

    // Render preview for current revision v3 so current revision has a passing 10s 9:16 preview before public submission
    const prevV3Res = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/preview`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie },
    });
    assert.equal(prevV3Res.status, 201);

    // 9. Apply style to Create Mode & Edit Mode + Create Separate Personal Video Template
    const applyEditRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/apply`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ projectId: prjId1, targetMode: 'edit' }),
    });
    assert.equal(applyEditRes.status, 201);
    assert.equal(((await applyEditRes.json()) as any).appliedMode, 'edit');

    const applyCreateRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/apply`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ projectId: prjId1, targetMode: 'create' }),
    });
    assert.equal(applyCreateRes.status, 201);
    assert.equal(((await applyCreateRes.json()) as any).appliedMode, 'create');

    const tplRes = await fetch(`${baseUrl}/api/reverse-engineering/templates`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Fast Punch Personal Template',
        projectId: prjId1,
        sourceStyleProfileId: styleProfileId,
        defaultAspectRatio: '9:16',
        targetDurationSec: 30,
      }),
    });
    assert.equal(tplRes.status, 201);
    const tplJson = (await tplRes.json()) as any;
    assert.equal(tplJson.template.source_style_hash, rev1Hash);
    assert.equal(tplJson.currentRevision.slots_json.length, 4);

    // 10. Optional Public Submission -> Admin Review & Publish -> Appears in Curated & Public Catalog
    const subRes = await fetch(`${baseUrl}/api/reverse-engineering/styles/${styleProfileId}/submit`, {
      method: 'POST',
      headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Punchy Multi-Cut Aesthetic',
        rightsAttested: true,
        submissionNotes: 'Verified original demo preview',
      }),
    });
    assert.equal(subRes.status, 201);
    const subId = ((await subRes.json()) as any).submission.id;

    // Non-admin user cannot review/publish submissions
    assert.equal(
      (await fetch(`${baseUrl}/api/reverse-engineering/admin/submissions/${subId}/review`, {
        method: 'POST',
        headers: { cookie: creatorA.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approve_publish' }),
      })).status,
      403,
    );

    const adminApprove = await fetch(`${baseUrl}/api/reverse-engineering/admin/submissions/${subId}/review`, {
      method: 'POST',
      headers: { cookie: admin.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approve_publish', reviewNotes: 'Approved after 10s 9:16 demo QA' }),
    });
    assert.equal(adminApprove.status, 200);
    const adminApproveJson = (await adminApprove.json()) as any;
    assert.ok(adminApproveJson.animationStyleId);

    const catAfter = await (await fetch(`${baseUrl}/api/reverse-engineering/catalog`, { headers: { cookie: creatorB.cookie } })).json() as any;
    assert.equal(catAfter.styles.length, 1);
    assert.equal(catAfter.styles[0].name, 'Punchy Multi-Cut Aesthetic');
    assert.ok(catAfter.styles[0].previewVideo?.videoUrl);

    // Signed public sample video stream succeeds cleanly
    const signedSampleStream = await fetch(`${baseUrl}${catAfter.styles[0].previewVideo.videoUrl}`, {
      headers: { cookie: creatorB.cookie },
    });
    assert.equal(signedSampleStream.status, 200);

    // 11. Real Chromium Browser E2E: Select 3rd Mode, Left-side Multi-Video Upload, Isolated from Create/Edit
    if (fs.existsSync(CHROME_PATH) && fs.existsSync(path.join(distDir, 'index.html'))) {
      const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
      const pageErrors: string[] = [];
      try {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => pageErrors.push(e.message));

        await page.goto(`${baseUrl}/signin`, { waitUntil: 'networkidle' });
        const aEmail = (db.prepare('SELECT email FROM users WHERE id = ?').get(creatorA.userId) as any).email;
        await page.getByLabel('Email', { exact: true }).fill(aEmail);
        await page.getByLabel('Password', { exact: true }).fill('CreatorAPass!2026');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.waitForURL('**/legacy-ui');

        const selector = page.getByTestId('composer-mode-selector');
        await selector.waitFor({ timeout: 10_000 });
        await selector.click();
        assert.equal(await page.getByRole('menuitemradio').count(), 3);
        await page.getByTestId('composer-mode-option-reverse_engineering').click();
        assert.equal(await selector.getAttribute('data-composer-mode'), 'reverse_engineering');

        // Left-side multi-reference upload control visible inside prompt box
        await page.getByTestId('re-left-upload-trigger').waitFor({ timeout: 5_000 });
        const fileInput = page.getByTestId('re-left-file-input');
        await fileInput.setInputFiles([fastRefPath, calmRefPath]);

        // Both reference chips appear cleanly
        await page.getByTestId('re-ref-chip-fast_pacing_ref.mp4').waitFor({ timeout: 15_000 });
        await page.getByTestId('re-ref-chip-warm_color_ref.mp4').waitFor({ timeout: 15_000 });

        // Style Lab right panel opened automatically (or via Open Style Lab button) with 10s 9:16 preview player
        const labBtn = page.getByTestId('open-re-lab-btn');
        if (await labBtn.count()) {
          const panelVisible = await page.getByTestId('reverse-engineering-panel').isVisible().catch(() => false);
          if (!panelVisible) await labBtn.click();
        }
        await page.getByTestId('reverse-engineering-panel').waitFor({ timeout: 8_000 });
        await page.getByTestId('re-preview-player-card').waitFor({ timeout: 10_000 });

        assert.deepEqual(pageErrors, []);
        await ctx.close();
      } finally {
        await browser.close();
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
