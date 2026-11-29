import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { HAS_FFMPEG, ffmpeg } from '../server/lib/media.ts';
import { runFfprobeJson } from '../server/lib/qa-verifier.ts';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
process.env.CREATE_MODE_ALLOW_DETERMINISTIC = 'true';
process.env.VISTOON_MFA_ENCRYPTION_KEY =
  process.env.VISTOON_MFA_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.VISTOON_COOKIE_SECRET =
  process.env.VISTOON_COOKIE_SECRET || 'edit-mode-full-pipeline-secret-32chars!!';

const { app } = await import('../server/index.ts');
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

async function createAuthedUser(baseUrl: string, email: string, password: string, displayName: string, grantEdit = false) {
  const signup = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, displayName }),
  });
  assert.equal(signup.status, 201);
  const cookie = (signup.headers.get('set-cookie') || '').split(';')[0];
  const { user } = (await signup.json()) as any;
  db.prepare(`UPDATE users SET email_verified = true, edit_mode_enabled = ?, internal_tester = ? WHERE id = ?`).run(grantEdit, grantEdit, user.id);
  return { cookie, userId: user.id as string };
}

async function uploadFixture(baseUrl: string, cookie: string, projectId: string, filePath: string, kind: string) {
  const buf = fs.readFileSync(filePath);
  const form = new FormData();
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.mp4' ? 'video/mp4' : 'image/png';
  form.append('file', new Blob([buf], { type: mime }), path.basename(filePath));
  form.append('projectId', projectId);
  form.append('kind', kind);
  const res = await fetch(`${baseUrl}/api/storage/upload`, {
    method: 'POST',
    headers: { cookie },
    body: form,
  });
  assert.equal(res.status, 201, `Upload failed for ${filePath}: ${await res.clone().text()}`);
  return ((await res.json()) as any).asset;
}

test('Full Edit Mode Pipeline: Real FFmpeg Media Intake, Intelligence, Reference Style, Storyboard Locks, Fail-Closed Cloud Render Gate, Verified Draft QA, Selective DAG Cache Reuse, Undo/Redo, Repurpose, & Multi-Platform Export', { timeout: 180_000 }, async () => {
  assert.ok(HAS_FFMPEG, 'FFmpeg must be present for real media Edit Mode tests');

  const tmpDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'test-fixtures');
  fs.mkdirSync(tmpDir, { recursive: true });

  // Synthesize real multi-segment raw footage (tone 0..2s, silence 2..3.2s, second color tone 3.2..5.5s -> clear cut + silence!),
  // B-roll MP4, fast-cut Reference MP4, and a Flattened MP4!
  const rawClip = path.join(tmpDir, 'raw_talking_takes.mp4');
  const rawClipDup = path.join(tmpDir, 'raw_talking_dup.mp4');
  const brollClip = path.join(tmpDir, 'broll_product.mp4');
  const refClip = path.join(tmpDir, 'reference_fast.mp4');
  const flattenedClip = path.join(tmpDir, 'flattened_export.mp4');

  const r1 = await ffmpeg([
    '-y',
    '-f', 'lavfi', '-t', '2.0', '-i', 'color=c=#2B4C7E:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '2.0', '-i', 'sine=frequency=440:sample_rate=44100',
    '-f', 'lavfi', '-t', '1.2', '-i', 'color=c=#1A1A1A:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '1.2', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-f', 'lavfi', '-t', '2.3', '-i', 'color=c=#8C2F39:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '2.3', '-i', 'sine=frequency=660:sample_rate=44100',
    '-filter_complex', '[0:v][2:v][4:v]concat=n=3:v=1:a=0[v];[1:a]aformat=channel_layouts=stereo:sample_rates=44100[a0];[5:a]aformat=channel_layouts=stereo:sample_rates=44100[a2];[a0][3:a][a2]concat=n=3:v=0:a=1[a]',
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    rawClip,
  ]);
  assert.equal(r1.code, 0, r1.stderr);
  fs.copyFileSync(rawClip, rawClipDup);

  const r2 = await ffmpeg([
    '-y', '-f', 'lavfi', '-t', '3.0', '-i', 'testsrc2=size=1280x720:rate=30',
    '-f', 'lavfi', '-t', '3.0', '-i', 'sine=frequency=330:sample_rate=44100',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2',
    brollClip,
  ]);
  assert.equal(r2.code, 0, r2.stderr);

  const r3 = await ffmpeg([
    '-y',
    '-f', 'lavfi', '-t', '1.0', '-i', 'color=c=#6244C5:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '1.0', '-i', 'color=c=#F4A261:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '1.0', '-i', 'color=c=#2A9D8F:s=720x1280:r=30',
    '-f', 'lavfi', '-t', '3.0', '-i', 'sine=frequency=520:sample_rate=44100',
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
    '-map', '[v]', '-map', '3:a',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2',
    refClip,
  ]);
  assert.equal(r3.code, 0, r3.stderr);
  fs.copyFileSync(brollClip, flattenedClip);

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  delete process.env.EDIT_MODE_WORKER_ENABLED;

  try {
    const editor = await createAuthedUser(baseUrl, `ed-pipe-${Date.now()}@framora.test`, 'EditPipe!2026', 'Editor', true);
    const other = await createAuthedUser(baseUrl, `ed-other-${Date.now()}@framora.test`, 'OtherPipe!2026', 'Other', false);

    const { project } = await (await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Edit Mode Real Pipeline', aspectRatio: '9:16', language: 'en' }),
    })).json() as any;

    // Upload fake .mp4 rejected cleanly by binary sniffMime
    const fakeForm = new FormData();
    fakeForm.append('file', new Blob([Buffer.from('NOT_A_REAL_MP4_PAYLOAD')], { type: 'video/mp4' }), 'fake.mp4');
    fakeForm.append('projectId', project.id);
    fakeForm.append('kind', 'broll');
    const fakeRes = await fetch(`${baseUrl}/api/storage/upload`, { method: 'POST', headers: { cookie: editor.cookie }, body: fakeForm });
    assert.equal(fakeRes.status, 415);

    // Upload real MP4 assets
    const rawAst = await uploadFixture(baseUrl, editor.cookie, project.id, rawClip, 'broll');
    const dupAst = await uploadFixture(baseUrl, editor.cookie, project.id, rawClipDup, 'broll');
    const brollAst = await uploadFixture(baseUrl, editor.cookie, project.id, brollClip, 'broll');
    const refAst = await uploadFixture(baseUrl, editor.cookie, project.id, refClip, 'reference_video');
    const flatAst = await uploadFixture(baseUrl, editor.cookie, project.id, flattenedClip, 'broll');

    // Register media roles + verify duplicate detection & flattened boundary warning
    await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetId: rawAst.id, mediaRole: 'raw_footage' }),
    });
    const dupReg = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetId: dupAst.id, mediaRole: 'raw_footage' }),
    })).json() as any;
    assert.equal(dupReg.media.duplicate_of_asset_id, rawAst.id);

    await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetId: brollAst.id, mediaRole: 'b_roll' }),
    });
    await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetId: refAst.id, mediaRole: 'reference_video' }),
    });
    const flatReg = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetId: flatAst.id, mediaRole: 'flattened_video' }),
    })).json() as any;
    assert.equal(Boolean(flatReg.media.is_flattened_warning), true);
    assert.equal(flatReg.media.source_origin, 'flattened_import');

    // Run real FFprobe/FFmpeg/Pillow Footage Intelligence analysis
    const analyzeRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/media/analyze`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assetIds: [rawAst.id, brollAst.id, refAst.id, flatAst.id] }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzeJson = (await analyzeRes.json()) as any;
    assert.equal(analyzeJson.analyzed.length, 4);
    const rawAnalysis = analyzeJson.analyzed.find((x: any) => x.assetId === rawAst.id);
    assert.ok(rawAnalysis.segmentsCount >= 2, 'Expected multiple detected shot/cut segments');
    assert.ok(rawAnalysis.silenceIntervalsCount >= 1, 'Expected detected silence gap around 2.0-3.2s');

    // Verify honest blocked transcript status before supplying transcript text
    const mediaList = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, {
      headers: { cookie: editor.cookie },
    })).json() as any;
    const rawTrBefore = mediaList.transcripts.find((t: any) => t.asset_id === rawAst.id);
    assert.equal(rawTrBefore.status, 'blocked');
    assert.equal(rawTrBefore.full_text, '');

    // Index real captions & verify natural-language moment search
    await fetch(`${baseUrl}/api/edit/projects/${project.id}/transcripts`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        assetId: rawAst.id,
        fullText: 'Welcome to Framora fast conversational video editing launch workflow',
        segments: [
          { startSec: 0, endSec: 2, text: 'Welcome to Framora launch' },
          { startSec: 3.2, endSec: 5.5, text: 'Fast conversational video editing workflow' },
        ],
      }),
    });
    const searchRes = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/media/search?q=conversational`, {
      headers: { cookie: editor.cookie },
    })).json() as any;
    assert.ok(searchRes.matches.some((m: any) => m.assetId === rawAst.id && m.startSec >= 3.0));

    // Reference Style Analyzer: reject missing rights, succeed with rightsConfirmed: true, clone recipe
    const badStyleRes = await fetch(`${baseUrl}/api/edit/styles/analyze`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        name: 'Blocked Style',
        references: [{ assetId: refAst.id, role: 'rhythm' }],
        rightsConfirmed: false,
      }),
    });
    assert.equal(badStyleRes.status, 400);

    const styleRes = await fetch(`${baseUrl}/api/edit/styles/analyze`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        name: 'Framora Kinetic Rhythm Style',
        applicationMode: 'close_style_match',
        references: [
          { assetId: refAst.id, role: 'rhythm' },
          { assetId: brollAst.id, role: 'color' },
        ],
        rightsConfirmed: true,
      }),
    });
    assert.equal(styleRes.status, 201);
    const { style } = (await styleRes.json()) as any;
    const cloneRes = await fetch(`${baseUrl}/api/edit/styles/${style.id}/clone`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Cloned Rhythm Hybrid' }),
    });
    assert.equal(cloneRes.status, 201);

    // Edit Brief & Storyboard Generation (source-grounded)
    const sbGenRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/storyboard/generate`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        styleRecipeId: style.id,
        goal: 'Create a tight punchy 9:16 launch edit with B-roll overlays',
        aspectRatio: '9:16',
        targetDurationSec: 8,
        removeSilences: true,
      }),
    });
    assert.equal(sbGenRes.status, 201);
    const sbGen = (await sbGenRes.json()) as any;
    const rev1 = sbGen.revision;
    const h1 = typeof rev1.hierarchy_json === 'string' ? JSON.parse(rev1.hierarchy_json) : rev1.hierarchy_json;
    assert.ok(h1.shotsCount >= 2, `Expected >=2 grounded shots, got ${h1.shotsCount}`);

    // Lock shot 1 and verify mutating locked shot 1 returns 409 LOCKED_STORYBOARD_NODE
    const shot1Id = h1.sequences[0].scenes[0].shots[0].id;
    const lockRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/storyboard/revisions`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ hierarchy: h1, lockedNodeIds: [shot1Id], changeSummary: 'Lock shot 1' }),
    });
    assert.equal(lockRes.status, 201);
    const { revision: lockedRev } = (await lockRes.json()) as any;

    const mutatedHierarchy = structuredClone(h1);
    mutatedHierarchy.sequences[0].scenes[0].shots[0].outSec -= 0.2;
    const blockedLockEdit = await fetch(`${baseUrl}/api/edit/projects/${project.id}/storyboard/revisions`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ hierarchy: mutatedHierarchy, changeSummary: 'Illegal edit on locked shot' }),
    });
    assert.equal(blockedLockEdit.status, 409);
    assert.equal(((await blockedLockEdit.json()) as any).code, 'LOCKED_STORYBOARD_NODE');

    // Reject forged/stale hash on approval, succeed on exact hash
    const staleApprove = await fetch(`${baseUrl}/api/edit/projects/${project.id}/approve`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ storyboardRevisionId: lockedRev.id, storyboardHash: 'tampered_hash_12345' }),
    });
    assert.equal(staleApprove.status, 409);

    const approveRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/approve`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ storyboardRevisionId: lockedRev.id, storyboardHash: lockedRev.content_hash }),
    });
    assert.equal(approveRes.status, 201);
    const { manifest, approval } = (await approveRes.json()) as any;

    // Fail-closed Cloud Render gate test when EDIT_MODE_WORKER_ENABLED is NOT set
    const failClosedExec = await fetch(`${baseUrl}/api/edit/projects/${project.id}/jobs/execute`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ manifestId: manifest.id, approvalId: approval.id }),
    });
    assert.equal(failClosedExec.status, 503);
    assert.equal(((await failClosedExec.json()) as any).code, 'CLOUD_RENDER_UNAVAILABLE');

    // Enable deterministic edit worker & execute REAL FFmpeg multi-clip edit + Technical/Editorial QA
    process.env.EDIT_MODE_WORKER_ENABLED = 'true';
    const execRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/jobs/execute`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ manifestId: manifest.id, approvalId: approval.id }),
    });
    assert.equal(execRes.status, 201, await execRes.clone().text());
    const execJson = (await execRes.json()) as any;
    assert.equal(execJson.job.status, 'verified_draft');
    assert.equal(Boolean(execJson.job.qa_passed), true);
    assert.equal(execJson.technicalQa.pass, true);
    assert.equal(execJson.editorialQa.passed, true);
    assert.ok(execJson.downloadUrl);

    // Download verified draft MP4 & verify non-empty
    const dlRes = await fetch(`${baseUrl}${execJson.downloadUrl}`, { headers: { cookie: editor.cookie } });
    assert.equal(dlRes.status, 200);
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.ok(dlBuf.length > 2000);

    // Verify Selection Timeline initialized -> incompatible selection 409 check -> propose targeted edit on clip 1 -> selective DAG cache reuse!
    const tlData = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/timeline`, {
      headers: { cookie: editor.cookie },
    })).json() as any;
    assert.ok(tlData.timeline?.id);
    const clips = typeof tlData.revisions[0].clips_json === 'string'
      ? JSON.parse(tlData.revisions[0].clips_json)
      : tlData.revisions[0].clips_json;
    assert.ok(clips.length >= 2);

    const incompatProp = await fetch(`${baseUrl}/api/edit/timelines/${tlData.timeline.id}/proposals`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        instruction: 'Speed up',
        selection: { clipIds: [clips[0].id], lockedClipIds: [clips[0].id] },
      }),
    });
    assert.equal(incompatProp.status, 409);

    const propRes = await fetch(`${baseUrl}/api/edit/timelines/${tlData.timeline.id}/proposals`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        instruction: 'Make clip 1 faster',
        selection: { clipIds: [clips[0].id] },
      }),
    });
    assert.equal(propRes.status, 201);
    const { proposal } = (await propRes.json()) as any;

    const applySelRes = await fetch(`${baseUrl}/api/edit/proposals/${proposal.id}/apply`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ executeSelective: true }),
    });
    assert.equal(applySelRes.status, 200, await applySelRes.clone().text());
    const applySelJson = (await applySelRes.json()) as any;
    assert.equal(applySelJson.selectiveRenderResult.job.status, 'verified_draft');
    const rawCached = applySelJson.selectiveRenderResult.job.cached_node_ids_json;
    const cachedNodes = Array.isArray(rawCached) ? rawCached : JSON.parse(rawCached || '[]');
    assert.ok(cachedNodes.length >= 1, 'Untouched shots must hit em_edit_node_cache on selective re-render!');

    // Test Undo -> Redo cleanly preserves reversible history
    const undoRes = await fetch(`${baseUrl}/api/edit/timelines/${tlData.timeline.id}/undo`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(undoRes.status, 200);
    const redoRes = await fetch(`${baseUrl}/api/edit/timelines/${tlData.timeline.id}/redo`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(redoRes.status, 200);

    // Repurpose top moments to Shorts
    const repRes = await (await fetch(`${baseUrl}/api/edit/projects/${project.id}/repurpose-shorts`, {
      method: 'POST',
      headers: { cookie: editor.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ count: 2, aspectRatio: '9:16' }),
    })).json() as any;
    assert.ok(repRes.candidates.length >= 1);

    // Real 9:16 + 16:9 Platform Social Exports & ffprobe resolution check
    for (const plat of ['youtube_shorts', 'youtube'] as const) {
      const expRes = await fetch(`${baseUrl}/api/edit/projects/${project.id}/exports`, {
        method: 'POST',
        headers: { cookie: editor.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ platform: plat }),
      });
      assert.equal(expRes.status, 201, await expRes.clone().text());
      const expJson = (await expRes.json()) as any;
      assert.equal(expJson.export.status, 'completed');
      const expDl = await fetch(`${baseUrl}${expJson.downloadUrl}`, { headers: { cookie: editor.cookie } });
      assert.equal(expDl.status, 200);
      const expOut = path.join(tmpDir, `verify_${plat}.mp4`);
      fs.writeFileSync(expOut, Buffer.from(await expDl.arrayBuffer()));
      const probe = await runFfprobeJson(expOut);
      const vs = probe.streams?.find((s) => s.codec_type === 'video');
      if (plat === 'youtube_shorts') {
        assert.equal(vs?.width, 1080);
        assert.equal(vs?.height, 1920);
      } else {
        assert.equal(vs?.width, 1920);
        assert.equal(vs?.height, 1080);
      }
    }

    // Security boundary: unauthorized / other user cannot access Edit endpoints or download outputs
    const unauthDownload = await fetch(`${baseUrl}${execJson.downloadUrl}`, { headers: { cookie: other.cookie } });
    assert.equal(unauthDownload.status, 404);
    const unauthEditRoute = await fetch(`${baseUrl}/api/edit/projects/${project.id}/media`, { headers: { cookie: other.cookie } });
    assert.equal(unauthEditRoute.status, 403);
  } finally {
    delete process.env.EDIT_MODE_WORKER_ENABLED;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase().catch(() => {});
  }
});
