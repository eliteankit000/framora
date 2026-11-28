/**
 * FRAMORA Step 5 Test Suite:
 * - Dynamic Published Style Catalog & Fallback Guarantees
 * - Strict Style Selection Guards (rejection of unpublished, discovered, and forged IDs)
 * - Mid-session Unpublishing Graceful Fallback
 * - Selection Persistence (aspect ratio, visual mode, direction mode, editing mode)
 * - Multi-Kind Attachment Upload Pipeline (Intent -> Chunk -> Confirm)
 * - Magic-byte Sniffing & Corrupt/Spoofed Upload Rejection
 * - Quota & File Size Limit Enforcement
 * - Script Text Extraction & Orphan Cleanup
 * - Submit Payload Validation & Editing Mode Source Video Requirements
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import child_process from 'node:child_process';
import { db, uid, now } from '../server/db.ts';
import { hashPassword, createSession } from '../server/lib/auth.ts';
import { app } from '../server/index.ts';
import { ffmpeg } from '../server/lib/media.ts';
import { isAllowedPublicStyle } from '../server/lib/style-verification.ts';
import { buildStyleAdapter } from '../server/lib/style-adapter.ts';
import { signSandboxAttestation } from '../server/lib/sandbox/attestation.ts';
import { processNextMediaProbeJob } from '../server/lib/media-probe-worker.ts';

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

function req(
  server: http.Server,
  method: string,
  urlPath: string,
  headers: Record<string, string> = {},
  body?: string | Buffer
): Promise<{ status: number; headers: http.IncomingHttpHeaders; json: any; text: string }> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as any;
    const reqOptions: http.RequestOptions = {
      hostname: '127.0.0.1',
      port: addr.port,
      path: urlPath,
      method,
      headers: {
        Origin: `http://127.0.0.1:${addr.port}`,
        ...headers,
      },
    };

    if (body) {
      reqOptions.headers = {
        ...reqOptions.headers,
        'Content-Length': Buffer.isBuffer(body) ? body.length : Buffer.byteLength(body),
      };
    }

    const clientReq = http.request(reqOptions, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {}
        resolve({ status: res.statusCode || 0, headers: res.headers, json, text });
      });
    });

    clientReq.on('error', reject);
    if (body) clientReq.write(body);
    clientReq.end();
  });
}

async function runTests() {
  console.log('\n============================================================');
  console.log('  FRAMORA Step 5: Composer Styles, Attachments & Submit Tests');
  console.log('============================================================\n');

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  // 1. Seed Admin, Users & Sessions
  const adminId = `usr_adm_${uid()}`;
  const userA = {
    id: `usr_${uid()}`,
    email: `step5_user_a_${Date.now()}@example.com`,
    passwordHash: hashPassword('password123'),
  };
  const userB = {
    id: `usr_${uid()}`,
    email: `step5_user_b_${Date.now()}@example.com`,
    passwordHash: hashPassword('password123'),
  };

  db.prepare(`
    INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, plan, mfa_enabled, email_verified, created_at)
    VALUES (?, 'step5_admin@example.com', ?, 'Admin', 'admin', '#D97757', 'enterprise', 1, 1, ?),
           (?, ?, ?, 'User A', 'user', '#D97757', 'free', 0, 1, ?),
           (?, ?, ?, 'User B', 'user', '#2563EB', 'free', 0, 1, ?)
  `).run(
    adminId, hashPassword('admin123'), now(),
    userA.id, userA.email, userA.passwordHash, now(),
    userB.id, userB.email, userB.passwordHash, now()
  );

  const tokenAdmin = createSession(adminId, { headers: { 'user-agent': 'step5-test' }, ip: '127.0.0.1' } as any, true);
  const tokenA = createSession(userA.id, { headers: { 'user-agent': 'step5-test' }, ip: '127.0.0.1' } as any, true);
  const tokenB = createSession(userB.id, { headers: { 'user-agent': 'step5-test' }, ip: '127.0.0.1' } as any, true);

  const cookieAdmin = `vistoon_session=${tokenAdmin}`;
  const cookieA = `vistoon_session=${tokenA}`;
  const cookieB = `vistoon_session=${tokenB}`;

  // 2. Seed Animation Skill, Adapter & Authentic Published Style
  const skillId = `skl_${uid()}`;
  const packageHash = crypto.randomBytes(32).toString('hex');
  const skillAssetId = `ast_skl_${uid()}`;

  db.prepare(`
    INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
    VALUES (?, ?, 'other', 'skill.zip', 'skill.zip', 'application/zip', 'application/zip', 1024, ?, 'storage/skills/skill.zip', 'ready', ?)
  `).run(skillAssetId, adminId, packageHash, now());

  db.prepare(`
    INSERT INTO animation_skills (
      id, name, description, version, asset_id, storage_key, checksum, size, status, uploaded_by, created_at, updated_at
    ) VALUES (?, 'Test Kinetic Pack', 'Kinetic pack for step 5', '1.0.0', ?, 'storage/skills/skill.zip', ?, 1024, 'analyzed', ?, ?, ?)
  `).run(skillId, skillAssetId, packageHash, adminId, now(), now());

  const stylePublishedId = `stl_pub_${uid()}`;
  const styleDiscoveredId = `stl_disc_${uid()}`;
  const styleVerifiedId = `stl_ver_${uid()}`;
  const styleDeletedId = `stl_del_${uid()}`;

  // Insert styles as DISCOVERED first
  db.prepare(`
    INSERT INTO animation_styles (
      id, skill_id, skill_package_id, name, slug, category, description, capabilities, ratios, resolutions, status, published, version, package_version, created_at, updated_at
    ) VALUES
      (?, ?, ?, 'Neon Kinetic', ?, 'typography', 'Real published neon kinetic text style', '["glow", "kinetic"]'::jsonb, '["9:16"]'::jsonb, '["1080p"]'::jsonb, 'DISCOVERED', FALSE, 1, '1.0.0', ?, ?),
      (?, ?, ?, 'Rough Draft', ?, 'cartoon', 'Discovered but unverified cartoon style', '["cartoon"]'::jsonb, '["9:16"]'::jsonb, '["720p"]'::jsonb, 'DISCOVERED', FALSE, 1, '1.0.0', ?, ?),
      (?, ?, ?, 'Verified Only', ?, '3d', 'Verified style awaiting publishing approval', '["3d"]'::jsonb, '["9:16"]'::jsonb, '["1080p"]'::jsonb, 'DISCOVERED', FALSE, 1, '1.0.0', ?, ?),
      (?, ?, ?, 'Archived Style', ?, 'retro', 'Soft-deleted style', '["retro"]'::jsonb, '["9:16"]'::jsonb, '["1080p"]'::jsonb, 'DISCOVERED', FALSE, 1, '1.0.0', ?, ?)
  `).run(
    stylePublishedId, skillId, skillId, `neon-kinetic-${uid()}`, now(), now(),
    styleDiscoveredId, skillId, skillId, `rough-draft-${uid()}`, now(), now(),
    styleVerifiedId, skillId, skillId, `verified-only-${uid()}`, now(), now(),
    styleDeletedId, skillId, skillId, `archived-style-${uid()}`, now(), now()
  );

  // Authentically verify stylePublishedId, styleVerifiedId, and styleDeletedId
  for (const sId of [stylePublishedId, styleVerifiedId, styleDeletedId]) {
    const adapter = await buildStyleAdapter(sId, { id: adminId, email: 'step5_admin@example.com' });

    const outAssetId = `ast_out_${uid()}`;
    db.prepare(`
      INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
      VALUES (?, ?, 'other', 'test_out.mp4', 'test_out.mp4', 'video/mp4', 'video/mp4', 1024, 'dummy_out_chk', 'storage/assets/test.mp4', 'ready', ?)
    `).run(outAssetId, adminId, now());

    const runId = `tst_${uid()}`;
    const validSig = signSandboxAttestation({
      runId,
      styleId: sId,
      isolationType: 'container',
      packageHash,
      adapterHash: adapter.adapter_hash,
      outputAssetId: outAssetId,
    });

    db.prepare(`
      INSERT INTO style_test_runs (
        id, style_id, actor_id, status, environment, isolation_type, input_spec,
        checks_report, output_asset_id, duration_ms, package_hash, adapter_hash, attestation_signature, created_at, updated_at
      ) VALUES (?, ?, ?, 'passed', 'isolated_container', 'container', '{}', '{"overallPass":true}', ?, 1500, ?, ?, ?, ?, ?)
    `).run(runId, sId, adminId, outAssetId, packageHash, adapter.adapter_hash, validSig, now(), now());

    db.prepare(`
      UPDATE animation_styles
      SET current_adapter_id = ?,
          status = 'VERIFIED',
          verified_at = ?,
          verified_package_hash = ?,
          verified_adapter_hash = ?,
          test_run_id = ?,
          updated_at = ?
      WHERE id = ?
    `).run(adapter.id, now(), packageHash, adapter.adapter_hash, runId, now(), sId);
  }

  // Upload primary sample for stylePublishedId and publish it
  const sampleId = `smp_${uid()}`;
  db.prepare(`
    INSERT INTO style_samples (
      id, style_id, user_id, duration, width, height, is_primary, rights_confirmed, storage_key, preview_key, poster_key, created_at
    ) VALUES (?, ?, ?, 15.0, 1080, 1920, TRUE, TRUE, 'samples/sample.mp4', 'samples/preview.mp4', 'samples/poster.jpg', ?)
  `).run(sampleId, stylePublishedId, adminId, now());

  const pubActionRes = await req(server, 'POST', `/api/admin/styles/${stylePublishedId}/publish`, { cookie: cookieAdmin });
  if (pubActionRes.status !== 200) {
    throw new Error(`Failed to publish style: ${pubActionRes.text}`);
  }

  // Also publish styleDeletedId, then soft-delete it
  const sampleDeletedId = `smp_del_${uid()}`;
  db.prepare(`
    INSERT INTO style_samples (
      id, style_id, user_id, duration, width, height, is_primary, rights_confirmed, storage_key, preview_key, poster_key, created_at
    ) VALUES (?, ?, ?, 15.0, 1080, 1920, TRUE, TRUE, 'samples/sample.mp4', 'samples/preview.mp4', 'samples/poster.jpg', ?)
  `).run(sampleDeletedId, styleDeletedId, adminId, now());
  await req(server, 'POST', `/api/admin/styles/${styleDeletedId}/publish`, { cookie: cookieAdmin });
  db.prepare(`UPDATE animation_styles SET deleted_at = ? WHERE id = ?`).run(now(), styleDeletedId);

  // 3. Seed Project & Conversation for User A
  const projRes = await req(server, 'POST', '/api/projects', { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({
    title: 'Step 5 Composer Project',
    aspectRatio: '9:16',
  }));
  const projectId = projRes.json?.project?.id;
  const conversationId = projRes.json?.project?.defaultConversationId;

  /* ====================================================================
     SECTION 1: Public Catalog & Published Style Selection
     ==================================================================== */
  console.log('1. Public Catalog & Published Style Selection:');

  const pubRes = await req(server, 'GET', '/api/public/styles', { cookie: cookieA });
  check('GET /api/public/styles returns 200 OK', pubRes.status === 200);
  check('GET /api/public/styles returns showBuiltinStyles boolean configuration', typeof pubRes.json?.showBuiltinStyles === 'boolean');

  const returnedStyles = pubRes.json?.styles || [];
  const foundPublished = returnedStyles.some((s: any) => s.id === stylePublishedId);
  const foundDiscovered = returnedStyles.some((s: any) => s.id === styleDiscoveredId);
  const foundVerified = returnedStyles.some((s: any) => s.id === styleVerifiedId);
  const foundDeleted = returnedStyles.some((s: any) => s.id === styleDeletedId);

  check('Catalog includes strictly PUBLISHED styles', foundPublished);
  check('Catalog excludes DISCOVERED styles', !foundDiscovered);
  check('Catalog excludes un-published VERIFIED styles', !foundVerified);
  check('Catalog excludes soft-deleted styles', !foundDeleted);

  const pubStyleObj = returnedStyles.find((s: any) => s.id === stylePublishedId);
  check(
    'Published style has HMAC-signed preview and poster URLs',
    Boolean(pubStyleObj?.previewVideo?.previewUrl?.includes('sig=') && pubStyleObj?.previewVideo?.posterUrl?.includes('sig='))
  );

  // Test isAllowedPublicStyle helper directly
  check('isAllowedPublicStyle permits "auto"', isAllowedPublicStyle('auto'));
  check('isAllowedPublicStyle permits null/undefined', isAllowedPublicStyle(null) && isAllowedPublicStyle(undefined));
  check('isAllowedPublicStyle permits built-in preset "kinetic-typography"', isAllowedPublicStyle('kinetic-typography'));
  check('isAllowedPublicStyle permits verified PUBLISHED database style', isAllowedPublicStyle(stylePublishedId));
  check('isAllowedPublicStyle rejects DISCOVERED database style', !isAllowedPublicStyle(styleDiscoveredId));
  check('isAllowedPublicStyle rejects VERIFIED but un-published style', !isAllowedPublicStyle(styleVerifiedId));
  check('isAllowedPublicStyle rejects arbitrary forged ID', !isAllowedPublicStyle('forged_hacker_style_id'));

  /* ====================================================================
     SECTION 2: Style Selection Guards on Conversation & Message Endpoints
     ==================================================================== */
  console.log('\n2. Style Selection Guards on Conversation & Message Endpoints:');

  // PATCH conversation with 'auto' -> 200
  const patchAuto = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ selectedStyleId: 'auto' })
  );
  check('PATCH conversation with "auto" succeeds', patchAuto.status === 200);

  // PATCH conversation with built-in style -> 200
  const patchBuiltin = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ selectedStyleId: 'retro-vhs' })
  );
  check('PATCH conversation with built-in preset succeeds', patchBuiltin.status === 200);

  // PATCH conversation with real PUBLISHED style -> 200
  const patchPub = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ selectedStyleId: stylePublishedId })
  );
  check('PATCH conversation with published style succeeds', patchPub.status === 200);

  // PATCH conversation with DISCOVERED style -> 400
  const patchDisc = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ selectedStyleId: styleDiscoveredId })
  );
  check('PATCH conversation with DISCOVERED style fails with 400', patchDisc.status === 400);

  // PATCH conversation with un-published VERIFIED style -> 400
  const patchVer = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ selectedStyleId: styleVerifiedId })
  );
  check('PATCH conversation with un-published VERIFIED style fails with 400', patchVer.status === 400);

  // POST message with DISCOVERED style -> 400
  const msgDisc = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Make an intro video',
      animationStyle: styleDiscoveredId,
    })
  );
  check('POST message with DISCOVERED style rejected with 400', msgDisc.status === 400);

  // POST message with published style -> 201
  const msgPub = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Make an intro video with neon glow',
      animationStyle: stylePublishedId,
    })
  );
  check('POST message with PUBLISHED style succeeds with 201', msgPub.status === 201);

  /* ====================================================================
     SECTION 3: Mid-Session Unpublishing Graceful Fallback
     ==================================================================== */
  console.log('\n3. Mid-Session Unpublishing Graceful Fallback:');

  // Conversation currently has stylePublishedId. Now unpublish via admin API:
  await req(server, 'POST', `/api/admin/styles/${stylePublishedId}/unpublish`, { cookie: cookieAdmin });

  // Fetch conversation -> should not crash
  const getConv = await req(server, 'GET', `/api/conversations/${conversationId}`, { cookie: cookieA });
  check('GET conversation after style unpublishing succeeds', getConv.status === 200);

  // Send message without explicit animationStyle: should fall back gracefully to 'auto'
  const msgFallback = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Continue video generation',
    })
  );
  check('POST message falls back gracefully to "auto" when previously selected style is unpublished', msgFallback.status === 201);

  // Re-publish the style for remaining tests
  await req(server, 'POST', `/api/admin/styles/${stylePublishedId}/publish`, { cookie: cookieAdmin });

  /* ====================================================================
     SECTION 4: Selection Persistence (Aspect Ratio, Visual Mode, etc.)
     ==================================================================== */
  console.log('\n4. Selection Persistence & Format Validation:');

  // Test valid aspect ratios
  for (const ratio of ['9:16', '1:1', '4:5', '16:9']) {
    const res = await req(
      server,
      'PATCH',
      `/api/conversations/${conversationId}`,
      { cookie: cookieA, 'Content-Type': 'application/json' },
      JSON.stringify({ aspectRatio: ratio })
    );
    check(`PATCH aspectRatio to "${ratio}" succeeds`, res.status === 200 && res.json?.conversation?.aspect_ratio === ratio);
  }

  // Reject invalid aspect ratio
  const invalidRatio = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ aspectRatio: '21:9' })
  );
  check('Reject invalid aspect ratio (21:9) with 400', invalidRatio.status === 400);

  // Test visual modes: custom, user_selected, hybrid
  for (const vm of ['custom', 'user_selected', 'hybrid']) {
    const res = await req(
      server,
      'PATCH',
      `/api/conversations/${conversationId}`,
      { cookie: cookieA, 'Content-Type': 'application/json' },
      JSON.stringify({ visualMode: vm })
    );
    check(`PATCH visualMode to "${vm}" succeeds`, res.status === 200 && res.json?.conversation?.visual_mode === vm);
  }

  // Reject obsolete visual mode "strict"
  const rejectStrict = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ visualMode: 'strict' })
  );
  check('Reject obsolete visual mode "strict" with 400', rejectStrict.status === 400);

  // Reject invalid visual mode
  const invalidVm = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ visualMode: 'unconstrained' })
  );
  check('Reject invalid visual mode with 400', invalidVm.status === 400);

  // Test direction modes: ask, auto, plan
  for (const dm of ['ask', 'auto', 'plan']) {
    const res = await req(
      server,
      'PATCH',
      `/api/conversations/${conversationId}`,
      { cookie: cookieA, 'Content-Type': 'application/json' },
      JSON.stringify({ directionMode: dm })
    );
    check(`PATCH directionMode to "${dm}" succeeds`, res.status === 200 && res.json?.conversation?.direction_mode === dm);
  }

  // Test editing mode toggle
  const editToggle = await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ editingMode: true })
  );
  check('PATCH editingMode to true succeeds', editToggle.status === 200 && Boolean(editToggle.json?.conversation?.editing_mode));

  /* ====================================================================
     SECTION 5: Multi-Stage Attachment Upload Pipeline & Limits
     ==================================================================== */
  console.log('\n5. Attachment Upload Pipeline & Quota Security:');

  // 1. Quota & Limits Check on upload-intent
  // Oversized script (> 1MB)
  const overScript = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'huge_script.txt',
      size: 2 * 1024 * 1024,
      mimeType: 'text/plain',
      kind: 'script',
      conversationId,
    })
  );
  check('Upload intent rejects script > 1MB with 400', overScript.status === 400);

  // Oversized voiceover (> 50MB)
  const overAudio = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'huge_audio.wav',
      size: 55 * 1024 * 1024,
      mimeType: 'audio/wav',
      kind: 'voiceover',
      conversationId,
    })
  );
  check('Upload intent rejects voiceover > 50MB with 400', overAudio.status === 400);

  // Oversized video (> 150MB)
  const overVideo = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'huge_video.mp4',
      size: 160 * 1024 * 1024,
      mimeType: 'video/mp4',
      kind: 'broll',
      conversationId,
    })
  );
  check('Upload intent rejects video > 150MB with 400', overVideo.status === 400);

  // Oversized image (> 25MB)
  const overImage = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'huge_photo.png',
      size: 30 * 1024 * 1024,
      mimeType: 'image/png',
      kind: 'reference_image',
      conversationId,
    })
  );
  check('Upload intent rejects image > 25MB with 400', overImage.status === 400);

  // 2. Valid Script Upload Flow (Intent -> Chunk -> Confirm)
  const scriptContent = 'INT. STUDIO - DAY\nA creator is directing an AI animation video with Framora.';
  const scriptBuffer = Buffer.from(scriptContent, 'utf8');

  const intentScript = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'scene1.txt',
      size: scriptBuffer.length,
      mimeType: 'text/plain',
      kind: 'script',
      conversationId,
      projectId,
    })
  );
  check('Valid script upload intent returns 201 with ticket', intentScript.status === 201 && Boolean(intentScript.json?.ticketId));

  const ticketId = intentScript.json?.ticketId;
  const chunkUrl = intentScript.json?.uploadUrl;
  const confirmUrl = intentScript.json?.confirmUrl;

  // Upload chunk
  const chunkRes = await req(server, 'PUT', chunkUrl, { cookie: cookieA, 'Content-Type': 'application/octet-stream' }, scriptBuffer);
  check('PUT chunk streams binary bytes to scratch', chunkRes.status === 200 && chunkRes.json?.receivedBytes === scriptBuffer.length);

  // Confirm upload
  const confirmScript = await req(server, 'POST', confirmUrl, { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({}));
  check('POST confirm-upload returns 201 with asset', confirmScript.status === 201 && Boolean(confirmScript.json?.asset?.id));
  check('Script text safely extracted and returned in confirm payload', confirmScript.json?.asset?.scriptText === scriptContent);

  const scriptAssetId = confirmScript.json?.asset?.id;
  const scriptDownloadUrl = confirmScript.json?.asset?.downloadUrl;

  // 3. Download Verification & Tampering Protection
  const dlRes = await req(server, 'GET', scriptDownloadUrl, { cookie: cookieA });
  check('GET download with valid HMAC signature succeeds', dlRes.status === 200 && dlRes.text === scriptContent);

  // Tampered signature -> 403
  const tamperedUrl = scriptDownloadUrl.replace(/sig=[a-f0-9]{8}/, 'sig=deadbeef');
  const tamperedRes = await req(server, 'GET', tamperedUrl, { cookie: cookieA });
  check('GET download with tampered signature rejected with 403', tamperedRes.status === 403);

  // Cross-user download access -> 404 (ownedOr404 conceals existence)
  const crossUserDl = await req(server, 'GET', scriptDownloadUrl, { cookie: cookieB });
  check('Cross-user download rejected with 404', crossUserDl.status === 404);

  // 4. Magic Byte MIME Sniffing: Text disguised as .mp4
  const fakeVideoContent = 'This is a text file renamed to fake.mp4';
  const fakeVideoBuf = Buffer.from(fakeVideoContent, 'utf8');

  const intentFake = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'fake.mp4',
      size: fakeVideoBuf.length,
      mimeType: 'video/mp4',
      kind: 'broll',
      conversationId,
    })
  );
  await req(server, 'PUT', intentFake.json?.uploadUrl, { cookie: cookieA, 'Content-Type': 'application/octet-stream' }, fakeVideoBuf);
  const confirmFake = await req(server, 'POST', intentFake.json?.confirmUrl, { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({}));
  check('Confirm rejects text disguised as video (magic byte sniffing)', confirmFake.status === 400);

  // 5. Valid Mock Video Upload for Editing Mode
  const fixturesDir = path.resolve(process.cwd(), 'storage', 'temp', 'test_fixtures');
  fs.mkdirSync(fixturesDir, { recursive: true });
  const testMp4File = path.join(fixturesDir, 'valid_step5_video.mp4');
  if (!fs.existsSync(testMp4File)) {
    await ffmpeg([
      '-f', 'lavfi', '-i', 'color=c=blue:s=720x1280:d=1.0',
      '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-y', testMp4File,
    ]);
  }
  const validMp4 = fs.readFileSync(testMp4File);

  const intentVid = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'source_broll.mp4',
      size: validMp4.length,
      mimeType: 'video/mp4',
      kind: 'broll',
      conversationId,
      projectId,
    })
  );
  await req(server, 'PUT', intentVid.json?.uploadUrl, { cookie: cookieA, 'Content-Type': 'application/octet-stream' }, validMp4);

  // Intercept child_process to assert API process NEVER spawns ffprobe or ffmpeg
  let apiSpawnCount = 0;
  const origSpawn = child_process.spawn;
  const origExecFile = child_process.execFile;
  (child_process as any).spawn = function(...args: any[]) {
    apiSpawnCount++;
    return (origSpawn as any).apply(this, args);
  };
  (child_process as any).execFile = function(...args: any[]) {
    apiSpawnCount++;
    return (origExecFile as any).apply(this, args);
  };

  const confirmVid = await req(server, 'POST', intentVid.json?.confirmUrl, { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({}));

  // Restore child_process
  child_process.spawn = origSpawn;
  child_process.execFile = origExecFile;

  check('API process confirm-upload NEVER spawns ffprobe or ffmpeg subprocess', apiSpawnCount === 0);
  check('Valid video header confirmed and marked "processing"', confirmVid.status === 201 && confirmVid.json?.asset?.status === 'processing');
  const videoAssetId = confirmVid.json?.asset?.id;

  // Background worker probe execution
  const workerProbeDone = await processNextMediaProbeJob('test-worker');
  check('Background worker claimed and processed media probe job', workerProbeDone === true);

  const probedAsset = await req(server, 'GET', `/api/storage/assets/${videoAssetId}`, { cookie: cookieA });
  check('Probed asset status updated to "ready"', probedAsset.status === 200 && probedAsset.json?.asset?.status === 'ready');
  check('Probed asset contains measured duration and dimensions', probedAsset.json?.asset?.duration > 0 && probedAsset.json?.asset?.width > 0);

  // 6. Resumable Upload Test (Interrupt mid-stream -> Check Status -> Resume -> Verify SHA-256)
  const resumePayload = Buffer.alloc(120 * 1024, 0x5a); // 120KB test payload
  const resumeSha = crypto.createHash('sha256').update(resumePayload).digest('hex');
  const part1 = resumePayload.subarray(0, 60 * 1024);
  const part2 = resumePayload.subarray(60 * 1024);

  const intentResume = await req(
    server,
    'POST',
    '/api/storage/upload-intent',
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      filename: 'resumable_notes.txt',
      size: resumePayload.length,
      mimeType: 'text/plain',
      kind: 'script',
      conversationId,
      projectId,
    })
  );
  check('Resumable upload intent created with 201', intentResume.status === 201);
  const resTktId = intentResume.json?.ticketId;

  // Upload first 60KB
  await req(server, 'PUT', `/api/storage/upload-chunk/${resTktId}?offset=0`, { cookie: cookieA, 'Content-Type': 'application/octet-stream' }, part1);

  // Inspect upload status endpoint
  const statusRes = await req(server, 'GET', `/api/storage/upload-status/${resTktId}`, { cookie: cookieA });
  check('Upload status returns partial received bytes (60KB)', statusRes.json?.receivedBytes === 60 * 1024 && !statusRes.json?.complete);

  // Resume remaining 60KB
  await req(server, 'PUT', `/api/storage/upload-chunk/${resTktId}?offset=${60 * 1024}`, { cookie: cookieA, 'Content-Type': 'application/octet-stream' }, part2);

  // Confirm resumed upload
  const confirmResume = await req(server, 'POST', `/api/storage/confirm-upload/${resTktId}`, { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({}));
  check('Confirm resumed upload succeeds with 201', confirmResume.status === 201);
  const resumedAssetId = confirmResume.json?.asset?.id;
  const assetRecord = db.prepare('SELECT checksum FROM project_assets WHERE id = ?').get(resumedAssetId) as any;
  check('Final resumed asset SHA-256 checksum matches original content', assetRecord?.checksum === resumeSha);

  // 7. Atomic Upload Quota Reservation Test
  // Pad user quota to 450MB out of 500MB (leaving 50MB remaining)
  const padAssetId = `ast_pad_${uid()}`;
  db.prepare(`
    INSERT INTO project_assets (
      id, project_id, conversation_id, user_id, kind, filename, original_name,
      mime, detected_mime, size, duration, width, height, checksum, storage_key, status, meta, created_at
    ) VALUES (?, ?, ?, ?, 'other', 'pad.dat', 'pad.dat', 'application/octet-stream', 'application/octet-stream', 450 * 1024 * 1024, 0, 0, 0, 'chkpad', 'storage/assets/pad.dat', 'ready', '{}', NOW())
  `).run(padAssetId, projectId, conversationId, userA.id);

  // Two concurrent intents for 35MB each: 35MB is within kind limit (150MB),
  // but together they require 70MB, which exceeds the remaining 50MB user quota.
  const contestSize = 35 * 1024 * 1024; // 35MB

  const [contest1, contest2] = await Promise.all([
    req(server, 'POST', '/api/storage/upload-intent', { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({
      filename: 'contest1.mp4', size: contestSize, mimeType: 'video/mp4', kind: 'broll', conversationId
    })),
    req(server, 'POST', '/api/storage/upload-intent', { cookie: cookieA, 'Content-Type': 'application/json' }, JSON.stringify({
      filename: 'contest2.mp4', size: contestSize, mimeType: 'video/mp4', kind: 'broll', conversationId
    })),
  ]);

  const passes = [contest1, contest2].filter((r) => r.status === 201).length;
  const rejections = [contest1, contest2].filter((r) => r.status === 400).length;
  check('Atomic quota reservation: exactly one competing upload intent succeeds', passes === 1);
  check('Atomic quota reservation: competing intent exceeding 500MB is rejected with 400', rejections === 1);

  // Clean up pad asset and reservation
  db.prepare('DELETE FROM project_assets WHERE id = ?').run(padAssetId);
  db.prepare('DELETE FROM upload_reservations WHERE user_id = ?').run(userA.id);

  /* ====================================================================
     SECTION 6: Submit Rules & Editing Mode Enforcements
     ==================================================================== */
  console.log('\n6. Submit Rules & Editing Mode Enforcements:');

  // Turn editing mode ON
  await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ editingMode: true })
  );

  // Submit in editing mode WITHOUT sourceVideo -> 400
  const editWithoutVideo = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Cut the first 3 seconds',
      editingMode: true,
      // no sourceVideo
    })
  );
  check('Submit in editing mode without sourceVideo rejected with 400', editWithoutVideo.status === 400);

  // Submit in editing mode WITH sourceVideo -> 201
  const editWithVideo = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Cut the first 3 seconds and add captions',
      editingMode: true,
      sourceVideo: videoAssetId,
      attachments: [videoAssetId],
      animationStyle: stylePublishedId,
      visualMode: 'user_selected',
      aspectRatio: '9:16',
    })
  );
  check('Submit in editing mode with valid sourceVideo succeeds with 201', editWithVideo.status === 201);

  const assistantMsg = editWithVideo.json?.assistantMessage;
  check('Assistant response contains structured parts', Boolean(assistantMsg?.structured_parts));

  // Turn editing mode OFF
  await req(
    server,
    'PATCH',
    `/api/conversations/${conversationId}`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({ editingMode: false })
  );

  // Submit empty prompt with no attachments -> 400
  const emptySubmit = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: '',
      attachments: [],
    })
  );
  check('Submit empty prompt without attachments rejected with 400', emptySubmit.status === 400);

  // Submit prompt with script attachment -> 201
  const scriptSubmit = await req(
    server,
    'POST',
    `/api/conversations/${conversationId}/messages`,
    { cookie: cookieA, 'Content-Type': 'application/json' },
    JSON.stringify({
      content: 'Generate scenes from attached script',
      attachments: [scriptAssetId],
      animationStyle: stylePublishedId,
      visualMode: 'hybrid',
      aspectRatio: '9:16',
    })
  );
  check('Submit prompt with attached script succeeds with 201', scriptSubmit.status === 201);

  /* ====================================================================
     SECTION 7: Orphan Asset Cleanup
     ==================================================================== */
  console.log('\n7. Orphan Asset Cleanup:');

  // Insert an unreferenced asset with old timestamp (>24h ago)
  const orphanAssetId = `ast_orph_${uid()}`;
  const oldTimestamp = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const orphanFile = path.resolve(process.cwd(), 'storage', 'assets', `${orphanAssetId}.txt`);
  fs.mkdirSync(path.dirname(orphanFile), { recursive: true });
  fs.writeFileSync(orphanFile, 'temporary unused script');

  db.prepare(`
    INSERT INTO project_assets (
      id, project_id, conversation_id, user_id, kind, filename, original_name,
      mime, detected_mime, size, checksum, storage_key, status, meta, created_at
    ) VALUES (?, ?, NULL, ?, 'other', 'orph.txt', 'orph.txt', 'text/plain', 'text/plain', 22, 'chk', ?, 'ready', '{}', ?)
  `).run(orphanAssetId, projectId, userA.id, path.join('storage', 'assets', `${orphanAssetId}.txt`), oldTimestamp);

  // Regular user attempt -> 403 Forbidden
  const regCleanup = await req(server, 'POST', '/api/storage/cleanup-orphans', { cookie: cookieA });
  check('Regular user cannot invoke orphan cleanup (403 Forbidden)', regCleanup.status === 403);

  // Admin attempt -> 200 OK
  const cleanupRes = await req(server, 'POST', '/api/storage/cleanup-orphans', { cookie: cookieAdmin });
  check('Admin can invoke orphan cleanup (200 OK)', cleanupRes.status === 200);
  check('Orphan asset older than 24h was safely removed', cleanupRes.json?.deletedCount >= 1);
  check('Orphan disk file was unlinked', !fs.existsSync(orphanFile));

  // Close server
  await new Promise<void>((resolve) => server.close(() => resolve()));

  console.log('\n============================================================');
  console.log(`Step 5 Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log('Failures:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('ALL STEP 5 TESTS PASSED WITH 0 FAILURES!');
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
