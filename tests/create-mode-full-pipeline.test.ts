import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.CREATE_MODE_ALLOW_DETERMINISTIC = 'true';
const testTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-cm-full-'));
const mfaKeyPath = path.join(testTempDir, 'mfa_keys.json');
fs.writeFileSync(mfaKeyPath, JSON.stringify({ activeVersion: '2026-v1', keys: { '2026-v1': crypto.randomBytes(32).toString('hex') } }));
process.env.MFA_KEY_PATH = mfaKeyPath;
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'create-mode-pipeline-cookie-secret-32c!!';

const { app } = await import('../server/index.ts');
const { db, closeDatabase, now, uid, withTransaction } = await import('../server/db.ts');
const { ffmpeg, HAS_FFMPEG } = await import('../server/lib/media.ts');
const { generateTotpSecret, totpCode, hashPassword } = await import('../server/lib/auth.ts');
const { validateDagTopology } = await import('../server/lib/create-mode/storyboard-graph.ts');
const { calibrateScriptLength, runScriptQaChecks } = await import('../server/lib/create-mode/scripts.ts');
const { ELEVENLABS_MODEL_CAPABILITIES, listElevenLabsVoices } = await import('../server/lib/create-mode/voiceover.ts');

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

function makeTinyPng(width = 32, height = 32): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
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
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x++) {
      const i = y * rowSize + 1 + x * 3;
      raw[i] = 98;
      raw[i + 1] = 68;
      raw[i + 2] = 197;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function createAuthedUser(baseUrl: string, prefix: string) {
  const email = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@framora.test`;
  const password = 'CreatorPass!2026';
  const signup = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, displayName: prefix }),
  });
  assert.equal(signup.status, 201);
  const cookie = (signup.headers.get('set-cookie') || '').split(';')[0];
  const { user } = (await signup.json()) as any;
  db.prepare(`UPDATE users SET email_verified = true WHERE id = ?`).run(user.id);
  return { userId: user.id, email, password, cookie };
}

async function apiJson(baseUrl: string, cookie: string, method: string, urlPath: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      cookie,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json };
}

test('Full Create Mode Production Pipeline, Security Isolation, DAG Caching, and Real FFmpeg QA', { timeout: 120_000 }, async () => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  try {
    const userA = await createAuthedUser(baseUrl, 'creatorA');
    const userB = await createAuthedUser(baseUrl, 'creatorB');

    // Ensure published builtin animation style exists for FK constraint via authentic isolated verification
    if (!db.prepare('SELECT id FROM animation_styles WHERE id = ?').get('minimal-motion')) {
      const { buildStyleAdapter } = await import('../server/lib/style-adapter.ts');
      const { signSandboxAttestation } = await import('../server/lib/sandbox/attestation.ts');
      const pkgHash = crypto.randomBytes(32).toString('hex');
      const ts = now();
      db.prepare(
        `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
         VALUES ('ast_mm_pkg', ?, 'other', 'mm.zip', 'mm.zip', 'application/zip', 'application/zip', 512, ?, 'storage/skills/mm.zip', 'ready', ?)`,
      ).run(userA.userId, pkgHash, ts);
      db.prepare(
        `INSERT INTO animation_skills (id, name, description, version, asset_id, storage_key, checksum, size, status, uploaded_by, created_at, updated_at)
         VALUES ('skl_mm_pkg', 'Minimal Motion Pack', 'Builtin pack', '1.0.0', 'ast_mm_pkg', 'storage/skills/mm.zip', ?, 512, 'analyzed', ?, ?, ?)`,
      ).run(pkgHash, userA.userId, ts, ts);
      db.prepare(
        `INSERT INTO animation_styles (id, name, slug, category, description, skill_id, skill_package_id, capabilities, ratios, resolutions, example_status, status, published, version, evidence, tags, created_at, updated_at)
         VALUES ('minimal-motion', 'Minimal Motion', 'minimal-motion', '2d', 'Builtin preset', 'skl_mm_pkg', 'skl_mm_pkg', '[]', '["9:16","16:9","1:1"]', '["1080x1920","1920x1080","1280x720","720x1280"]', 'placeholder', 'DISCOVERED', FALSE, 1, '[]', '[]', ?, ?)`,
      ).run(ts, ts);
      const adapter = await buildStyleAdapter('minimal-motion', { id: userA.userId, email: userA.email || 'creatorA@framora.test' });
      db.prepare(
        `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
         VALUES ('ast_mm_out', ?, 'other', 'mm_out.mp4', 'mm_out.mp4', 'video/mp4', 'video/mp4', 1024, 'chk_mm_out', 'storage/assets/mm_out.mp4', 'ready', ?)`,
      ).run(userA.userId, ts);
      const sig = signSandboxAttestation({
        runId: 'tst_mm_run',
        styleId: 'minimal-motion',
        isolationType: 'container',
        packageHash: pkgHash,
        adapterHash: adapter.adapter_hash,
        outputAssetId: 'ast_mm_out',
      });
      db.prepare(
        `INSERT INTO style_test_runs (id, style_id, actor_id, status, environment, isolation_type, input_spec, checks_report, output_asset_id, duration_ms, package_hash, adapter_hash, attestation_signature, created_at, updated_at)
         VALUES ('tst_mm_run', 'minimal-motion', ?, 'passed', 'isolated_container', 'container', '{}', '{"overallPass":true}', 'ast_mm_out', 1000, ?, ?, ?, ?, ?)`,
      ).run(userA.userId, pkgHash, adapter.adapter_hash, sig, ts, ts);
      db.prepare(
        `UPDATE animation_styles SET current_adapter_id = ?, current_adapter_hash = ?, status = 'VERIFIED', verified_at = ?, verified_package_hash = ?, verified_adapter_hash = ?, test_run_id = 'tst_mm_run', updated_at = ? WHERE id = 'minimal-motion'`,
      ).run(adapter.id, adapter.adapter_hash, ts, pkgHash, adapter.adapter_hash, ts);
      db.prepare(`SELECT transition_style_status('minimal-motion', 'PUBLISHED', ?, 'system@framora.test', 'Seeded verified builtin test style')`).get(userA.userId);
    }

    // Create MFA-enabled Admin cleanly to test admin entitlement grant/revoke & release gate enforcement
    const adminSecret = generateTotpSecret();
    const adminId = uid('usr');
    const adminEmail = `cm-admin-${Date.now()}@framora.test`;
    const adminPass = 'AdminPass!2026';
    await db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, mfa_enabled, created_at)
       VALUES (?, ?, ?, 'Create Admin', 'admin', true, false, ?)`,
    ).run(adminId, adminEmail, hashPassword(adminPass), now());

    const { MfaCryptoService } = await import('../server/lib/security/mfa-crypto.ts');
    const { MountedSecretKeyProvider } = await import('../server/lib/security/key-provider.ts');
    const cryptoSvc = new MfaCryptoService(new MountedSecretKeyProvider(mfaKeyPath));
    const secret = generateTotpSecret();
    const env = await cryptoSvc.encrypt(adminId, secret);
    db.prepare(
      `INSERT INTO mfa_credentials (id, user_id, state, encrypted_secret, created_at, activated_at)
       VALUES (?, ?, 'active', ?, ?, ?)`,
    ).run(uid('mfa'), adminId, JSON.stringify(env), now(), now());
    db.prepare(`UPDATE users SET mfa_enabled = TRUE WHERE id = ?`).run(adminId);

    const adminLoginRes = await fetch(`${baseUrl}/api/auth/signin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPass, mfaCode: totpCode(secret) }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookie = (adminLoginRes.headers.get('set-cookie') || '').split(';')[0];
    void adminSecret;

    // 1. Server-enforced internal-only gate: userA denied before grant
    const preDenied = await apiJson(baseUrl, userA.cookie, 'GET', '/api/create/brand-profiles');
    assert.equal(preDenied.status, 403);
    assert.equal(preDenied.json.code, 'CREATE_MODE_INTERNAL_ONLY');

    // Public enablement without explicit release confirmation must be blocked with 409
    const gateBlocked = await apiJson(baseUrl, adminCookie, 'PATCH', '/api/create/admin/release-gate', {
      publicEnabled: true,
    });
    assert.equal(gateBlocked.status, 409);
    assert.equal(gateBlocked.json.code, 'RELEASE_APPROVAL_REQUIRED');

    // Admin grants Create Mode entitlement to userA & userB for multi-tenant isolation checks
    const grantA = await apiJson(baseUrl, adminCookie, 'POST', '/api/create/admin/entitlements', {
      userId: userA.userId,
      enabled: true,
      note: 'Internal QA A',
    });
    assert.equal(grantA.status, 200);
    const grantB = await apiJson(baseUrl, adminCookie, 'POST', '/api/create/admin/entitlements', {
      userId: userB.userId,
      enabled: true,
      note: 'Internal QA B',
    });
    assert.equal(grantB.status, 200);

    // Project creation for userA
    const prjA = await apiJson(baseUrl, userA.cookie, 'POST', '/api/projects', {
      title: 'Full Pipeline Film',
      aspectRatio: '16:9',
      language: 'en',
      format: 'short',
    });
    assert.equal(prjA.status, 201);
    const projectId = prjA.json.project.id;

    // 2. Module B: Brand Profile + Local Doc & Image extraction + SSRF block + Evidence + Versioning/Approval
    const brp = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/brand-profiles', {
      name: 'Framora Creative Studio',
      industry: 'Creator Software',
      niche: 'Technology & AI',
      writingIdentity: { wordsToAvoid: ['miracle_secret', 'guaranteed_profit'] },
    });
    assert.equal(brp.status, 201);
    const brandId = brp.json.profileId;

    // Seed clean PNG asset directly for userA in storage to test Pillow visual/brand extraction
    const pngBuf = makeTinyPng(64, 64);
    const imgKey = path.join('storage', 'assets', userA.userId, `${uid('img')}.png`);
    fs.mkdirSync(path.dirname(path.resolve(imgKey)), { recursive: true });
    fs.writeFileSync(path.resolve(imgKey), pngBuf);
    const imgAssetId = uid('ast');
    await db.prepare(
      `INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, width, height, storage_key, status, scan_status, created_at)
       VALUES (?, ?, ?, 'reference_image', 'logo.png', 'logo.png', 'image/png', 'image/png', ?, ?, 64, 64, ?, 'ready', 'clean', ?)`,
    ).run(imgAssetId, projectId, userA.userId, pngBuf.length, crypto.createHash('sha256').update(pngBuf).digest('hex'), imgKey, now());

    const srcLogo = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/brand-profiles/${brandId}/sources`, {
      category: 'logo_visual',
      title: 'Studio Violet Brand Mark',
      projectId,
      assetId: imgAssetId,
    });
    assert.equal(srcLogo.status, 201);
    assert.equal(srcLogo.json.extractionStatus, 'extracted');

    // SSRF guard rejects localhost/private IP URL
    const ssrfUrl = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/brand-profiles/${brandId}/sources`, {
      category: 'website_url',
      title: 'Blocked Localhost URL',
      sourceUrl: 'https://127.0.0.1/metadata',
    });
    assert.equal(ssrfUrl.status, 201);
    assert.equal(ssrfUrl.json.extractionStatus, 'blocked');

    const brandAnalyze = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/brand-profiles/${brandId}/analyze`, {});
    assert.equal(brandAnalyze.status, 200);
    assert.ok(brandAnalyze.json.evidenceCount >= 1);

    const brandDetail = await apiJson(baseUrl, userA.cookie, 'GET', `/api/create/brand-profiles/${brandId}`);
    assert.equal(brandDetail.status, 200);
    const latestBrandRev = brandDetail.json.revisions[0];
    const parsedEvidence = typeof latestBrandRev.evidence_json === 'string'
      ? JSON.parse(latestBrandRev.evidence_json)
      : latestBrandRev.evidence_json;
    assert.equal(parsedEvidence[0].verifiedByUser, false);
    assert.equal(parsedEvidence[0].evidenceStatus, 'extracted');

    const brandApprove = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/brand-profiles/${brandId}/approve`, {
      revisionId: latestBrandRev.id,
      contentHash: latestBrandRev.content_hash,
    });
    assert.equal(brandApprove.status, 200);

    // 3. Module C & D: Bounded Research + Limitations + Idea Lifecycle + Campaign Brief
    const rsh = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/research/run', {
      projectId,
      query: 'AI video workflows for developer teams',
      niche: 'Developer Video Production',
      requestedCount: 6,
      enableNetworkSignals: false,
    });
    assert.equal(rsh.status, 201);
    assert.equal(rsh.json.ideas.length, 6);
    assert.ok(rsh.json.limitations.length >= 1);

    const firstIdeaId = rsh.json.ideas[0].id;
    const selIdea = await apiJson(baseUrl, userA.cookie, 'PATCH', `/api/create/ideas/${firstIdeaId}`, {
      status: 'SELECTED',
      calendarDate: '2026-12-05',
    });
    assert.equal(selIdea.status, 200);
    assert.equal(selIdea.json.idea.status, 'SELECTED');

    const simIdeas = await apiJson(baseUrl, userA.cookie, 'GET', `/api/create/ideas/${firstIdeaId}/similar`);
    assert.equal(simIdeas.status, 200);
    assert.ok(Array.isArray(simIdeas.json.similarIdeas));

    const cmp = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/campaigns', {
      projectId,
      brandProfileId: brandId,
      brandRevisionId: brandApprove.json.approvedRevisionId,
      title: 'Dev Architecture Launch Series',
      primaryPlatform: 'youtube',
      aspectRatio: '16:9',
      durationTargetSec: 60,
    });
    assert.equal(cmp.status, 201);

    // 4. Module E & F: Writing Styles, Length Calibration, Script Generation, Lock Protection, QA Blocking, Hash Approval
    const wsList = await apiJson(baseUrl, userA.cookie, 'GET', '/api/create/writing-styles');
    assert.equal(wsList.status, 200);
    assert.ok(wsList.json.catalog.length >= 14);

    const wsCreate = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/writing-styles', {
      name: 'Direct Tech Documentary',
      baseStyle: 'investigative_documentary',
      referenceText: 'Why did the render fail at midnight? Here is the exact root cause we uncovered.',
      customDirection: 'Keep sentences clear and analytical.',
    });
    assert.equal(wsCreate.status, 201);
    assert.ok(wsCreate.json.analysis.copyrightNotice.includes('never reproduced'));

    const cal = calibrateScriptLength({ language: 'en', targetDurationSec: 60 });
    assert.equal(cal.targetWordCount, 140);

    // Separate QA blocks guaranteed/prohibited wording and hides nothing behind good hook scores
    const blockedQa = runScriptQaChecks({
      segments: [{ id: 's1', order: 1, type: 'hook', text: 'This guaranteed 100% proven overnight riches trick works.', wordCount: 8, estimatedDurationSec: 4, writingDirection: '', deliverySuggestion: 'neutral', sourceRefs: [], qaStatus: 'PASS' }],
      expectedWpm: 140,
      targetWordCount: 10,
      wordsToAvoid: ['overnight riches'],
    });
    assert.equal(blockedQa.overallStatus, 'BLOCKED');

    const genScr = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/scripts/generate', {
      projectId,
      topic: 'How deterministic production graphs save render credits',
      writingStyleId: wsCreate.json.styleId,
      targetDurationSec: 60,
    });
    assert.equal(genScr.status, 201);
    const scriptId = genScr.json.scriptId;

    // Test segment locking prevents subsequent mutation (returns 409)
    const segs = genScr.json.segments;
    const lockedAttempt = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/scripts/${scriptId}/revisions`, {
      segments: segs,
      lockedSegmentIds: [segs[0].id],
      editSummary: 'Lock segment 0',
    });
    assert.equal(lockedAttempt.status, 201);

    const mutateLocked = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/scripts/${scriptId}/revisions`, {
      segments: [{ ...segs[0], text: 'Trying illegal edit on locked segment' }, ...segs.slice(1)],
      editSummary: 'Illegal locked edit',
    });
    assert.equal(mutateLocked.status, 409);

    // Composer patch preview & apply
    const patchPreview = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/scripts/${scriptId}/composer-edit`, {
      instruction: 'Shorten paragraphs across unlocked segments',
      selectedSegmentIds: [segs[1].id],
      apply: false,
    });
    assert.equal(patchPreview.status, 200);
    assert.equal(patchPreview.json.applied, false);

    const patchApply = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/scripts/${scriptId}/composer-edit`, {
      instruction: 'Shorten paragraphs across unlocked segments',
      selectedSegmentIds: [segs[1].id],
      apply: true,
    });
    assert.equal(patchApply.status, 200);
    assert.equal(patchApply.json.applied, true);

    const latestScriptRevId = patchApply.json.revision.revisionId;
    const latestScriptHash = patchApply.json.revision.contentHash;

    // Approve exact hash
    const approveScr = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/scripts/${scriptId}/approve`, {
      revisionId: latestScriptRevId,
      contentHash: latestScriptHash,
    });
    assert.equal(approveScr.status, 200);

    // 5. Module G: ElevenLabs Capability Registry + Honest Unconfigured Check + Real WAV Upload Audio QA & Timing
    assert.equal(ELEVENLABS_MODEL_CAPABILITIES.eleven_flash_v2_5.supportsAudioTags, false);
    assert.equal(ELEVENLABS_MODEL_CAPABILITIES.eleven_v3.supportsAudioTags, true);

    const noKeyCheck = await listElevenLabsVoices({ apiKey: '' });
    assert.equal(noKeyCheck.configured, false);

    const voSessRes = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/voiceover/sessions', {
      projectId,
      scriptId,
      scriptRevisionId: latestScriptRevId,
      modelId: 'eleven_multilingual_v2',
    });
    assert.equal(voSessRes.status, 201);
    const voSessionId = voSessRes.json.sessionId;
    const firstSegId = voSessRes.json.segments[0].segmentId;

    // Unconfigured ElevenLabs returns honest 503 BLOCKED
    const blockedTts = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/voiceover/sessions/${voSessionId}/segments/${firstSegId}/synthesize`, {});
    assert.equal(blockedTts.status, 503);
    assert.equal(blockedTts.json.code, 'ELEVENLABS_UNCONFIGURED');

    // Generate genuine clean WAV via FFmpeg and verify uploaded recording + real Audio QA + alignment
    if (HAS_FFMPEG) {
      const wavKey = path.join('storage', 'assets', userA.userId, `${uid('vo')}.wav`);
      const wavAbs = path.resolve(wavKey);
      fs.mkdirSync(path.dirname(wavAbs), { recursive: true });
      const ffWav = await ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2.0', '-af', 'volume=-8dB', '-y', wavAbs]);
      assert.equal(ffWav.code, 0);
      const wavBuf = fs.readFileSync(wavAbs);
      const voAssetId = uid('ast');
      await db.prepare(
        `INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, duration, storage_key, status, scan_status, created_at)
         VALUES (?, ?, ?, 'voiceover', 'narration.wav', 'narration.wav', 'audio/wav', 'audio/wav', ?, ?, 2.0, ?, 'ready', 'clean', ?)`,
      ).run(voAssetId, projectId, userA.userId, wavBuf.length, crypto.createHash('sha256').update(wavBuf).digest('hex'), wavKey, now());

      const synthReal = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/voiceover/sessions/${voSessionId}/segments/${firstSegId}/synthesize`, {
        uploadedAssetId: voAssetId,
        delivery: 'confident',
      });
      assert.equal(synthReal.status, 200);
      assert.ok(synthReal.json.measuredTotalDurationSec >= 1.9);
      assert.ok(synthReal.json.segment.wordTimings.length > 0);
    }

    // 6. Module H–L: Visual Style (rights required), Asset Categorization, Canonical Character, Storyboard, DAG Cycle Check & Approval
    const rightsMissing = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/visual-styles', {
      projectId,
      name: 'Unconfirmed',
      rightsConfirmed: false,
    });
    assert.equal(rightsMissing.status, 400);

    const visStyle = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/visual-styles', {
      projectId,
      name: 'Clean Daylight Architecture',
      applicationMode: 'enhanced_cinematic',
      sourceAssetIds: [imgAssetId],
      rightsConfirmed: true,
    });
    assert.equal(visStyle.status, 201);

    const char1 = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/characters', {
      projectId,
      name: 'Ada Narrator',
      appearance: { hair: 'dark_bob', palette: ['#6244C5'] },
      approve: true,
    });
    assert.equal(char1.status, 201);

    const genSb = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/storyboards/generate', {
      projectId,
      scriptId,
      scriptRevisionId: latestScriptRevId,
      visualStyleProfileId: visStyle.json.id,
      characterIds: [char1.json.characterId],
    });
    assert.equal(genSb.status, 201);
    const sbId = genSb.json.storyboardId;

    const appSb = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/storyboards/${sbId}/approve`, {
      note: 'Approved storyboard for DAG compile',
    });
    assert.equal(appSb.status, 200);

    const graphRes = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/graphs/compile', {
      projectId,
      storyboardRevisionId: genSb.json.revisionId,
      planRevisionId: appSb.json.planRevisionId,
      planApprovalId: appSb.json.approvalId,
      planHash: appSb.json.planHash,
    });
    assert.equal(graphRes.status, 201);
    assert.ok(graphRes.json.nodes.length >= 10);

    // Cycle detection unit verification on Production Graph validator
    assert.throws(() => validateDagTopology([
      { id: 'a', type: 'script_preparation', version: '1', inputRefs: [], dependencyIds: ['b'], config: {}, inputFingerprint: '1', outputRefs: {}, state: 'pending', attempts: 0, resources: { cpuCores: 1, memoryMb: 128, timeoutSec: 10 } },
      { id: 'b', type: 'asset_preparation', version: '1', inputRefs: [], dependencyIds: ['a'], config: {}, inputFingerprint: '2', outputRefs: {}, state: 'pending', attempts: 0, resources: { cpuCores: 1, memoryMb: 128, timeoutSec: 10 } },
    ]), /Cycle detected/);

    // 7. Module M–Q: Render Preflight (fails closed honestly on cloud flag), Timeline Multi-Select Conflict, Selective Cache, Real FFmpeg Social Export + QA
    const preflight = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/render/preflight', {
      projectId,
      planRevisionId: appSb.json.planRevisionId,
      planHash: appSb.json.planHash,
    });
    assert.equal(preflight.status, 200);
    assert.equal(preflight.json.ok, false); // CLOUD_RENDER_WORKER_CONFIGURED === false in default env!

    const initTl = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/timelines/initialize', { projectId });
    assert.equal(initTl.status, 201);
    const timelineId = initTl.json.timelineId;
    const videoClip = initTl.json.clips.find((c: any) => c.kind === 'video');
    const audioClip = initTl.json.clips.find((c: any) => c.kind === 'audio');
    assert.ok(videoClip && audioClip);

    // Mixed incompatible multi-selection rejected with 409 conflict
    const mixedConflict = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/timelines/${timelineId}/revisions`, {
      selectedIdsForValidation: [videoClip.id, audioClip.id],
      multiOpName: 'set_volume',
    });
    assert.equal(mixedConflict.status, 409);

    // Valid timeline Composer edit triggers selective DAG graph compilation
    const tlPatch = await apiJson(baseUrl, userA.cookie, 'POST', `/api/create/timelines/${timelineId}/composer-patch`, {
      instruction: 'Make video clip warmer and reduce transition duration',
      selectedClipIds: [videoClip.id],
      apply: true,
    });
    assert.equal(tlPatch.status, 200);
    assert.equal(tlPatch.json.applied, true);

    // Real FFmpeg social platform reframe & export QA verification (16:9 -> 9:16 YouTube Shorts smart crop)
    if (HAS_FFMPEG) {
      const srcMp4Key = path.join('storage', 'assets', userA.userId, `${uid('srcvid')}.mp4`);
      const srcMp4Abs = path.resolve(srcMp4Key);
      fs.mkdirSync(path.dirname(srcMp4Abs), { recursive: true });
      const genMp4 = await ffmpeg([
        '-f', 'lavfi', '-i', 'color=c=#6244C5:s=1280x720:r=24:d=1.2',
        '-f', 'lavfi', '-i', 'sine=frequency=520:duration=1.2',
        '-af', 'volume=-12dB',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-y', srcMp4Abs,
      ]);
      assert.equal(genMp4.code, 0);
      const mp4Buf = fs.readFileSync(srcMp4Abs);
      const srcVidId = uid('ast');
      await db.prepare(
        `INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, width, height, duration, storage_key, status, scan_status, created_at)
         VALUES (?, ?, ?, 'reference_video', 'master.mp4', 'master.mp4', 'video/mp4', 'video/mp4', ?, ?, 1280, 720, 1.2, ?, 'ready', 'clean', ?)`,
      ).run(srcVidId, projectId, userA.userId, mp4Buf.length, crypto.createHash('sha256').update(mp4Buf).digest('hex'), srcMp4Key, now());

      const expShorts = await apiJson(baseUrl, userA.cookie, 'POST', '/api/create/exports', {
        projectId,
        platform: 'youtube_shorts',
        sourceVideoAssetId: srcVidId,
        timelineRevisionId: tlPatch.json.revisionId,
        executeFfmpegNow: true,
      });
      assert.equal(expShorts.status, 201);
      assert.equal(expShorts.json.status, 'completed');
      assert.equal(expShorts.json.aspectRatio, '9:16');
      assert.equal(expShorts.json.resolution, '1080x1920');
      assert.ok(expShorts.json.outputChecksum.length === 64);
      assert.equal(expShorts.json.qaReport.passed, true);
    }

    // 8. Cross-tenant isolation: userB receives 404 across userA resources
    assert.equal((await apiJson(baseUrl, userB.cookie, 'GET', `/api/create/brand-profiles/${brandId}`)).status, 404);
    assert.equal((await apiJson(baseUrl, userB.cookie, 'GET', `/api/create/scripts?projectId=${projectId}`)).json.scripts.length, 0);
    assert.equal((await apiJson(baseUrl, userB.cookie, 'POST', `/api/create/storyboards/${sbId}/approve`, {})).status, 404);
    assert.equal((await apiJson(baseUrl, userB.cookie, 'GET', `/api/create/exports?projectId=${projectId}`)).json.exports.length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
    try { fs.rmSync(testTempDir, { recursive: true, force: true }); } catch {}
  }
});
