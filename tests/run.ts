/**
 * VISTOON integration tests.
 *
 * Exercises the real running server: auth, tenant isolation, exact-length validation,
 * DNA evidence ledger, reference analysis, the render pipeline, admin gates and MFA.
 * Run with: npm test   (server must be running on PORT, default 3000)
 */
import zlib from 'node:zlib';

if (process.env.NODE_ENV !== 'test' || process.env.VISTOON_TEST_ISOLATED !== '1' || !process.env.VISTOON_TEST_ADMIN_EMAIL || !process.env.VISTOON_TEST_ADMIN_PASSWORD || !process.env.VISTOON_TEST_ADMIN_TOTP) {
  throw new Error('Integration suite requires the isolated test fixture; run NODE_ENV=test python3 tests/isolated_regression.py.');
}
const { totpCode } = await import('../server/lib/auth.ts');
const { inspectZip } = await import('../server/lib/zip.ts');
const { HAS_FFMPEG, buildChildProcessEnv } = await import('../server/lib/media.ts');
const testAdmin = { email: process.env.VISTOON_TEST_ADMIN_EMAIL, password: process.env.VISTOON_TEST_ADMIN_PASSWORD, secret: process.env.VISTOON_TEST_ADMIN_TOTP };

const BASE = process.env.VISTOON_TEST_BASE ?? 'http://localhost:3000';

let passed = 0;
let failed = 0;
const failures: string[] = [];

const childEnv = buildChildProcessEnv({ PATH: 'safe-path', OPENAI_API_KEY: 'test-secret', VISTOON_FFMPEG: 'private-path' }, { LANG: 'C' }, 'win32');
check('media subprocess environment excludes inherited application secrets',
  childEnv.PATH === 'safe-path' && childEnv.OPENAI_API_KEY === undefined && childEnv.VISTOON_FFMPEG === undefined && childEnv.LANG === 'C');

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

async function call<T = any>(method: string, path: string, body?: unknown, jar: Jar = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (jar.cookie) headers.cookie = jar.cookie;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) jar.cookie = setCookie.split(';')[0];
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

const stamp = Date.now();
const rand = () => Math.random().toString(36).slice(2, 8);

async function main() {
  console.log('\nVISTOON integration tests\n========================');

  /* ------------------------------- auth ------------------------------- */
  console.log('\nauth & sessions');
  const userA: Jar = {};
  const emailA = `qa-a-${stamp}@vistoon.test`;
  const signupA = await call('POST', '/api/auth/signup', { email: emailA, password: 'QaPassword!2026', displayName: 'QA Alpha' }, userA);
  check('signup creates a session', signupA.status === 201 && Boolean(userA.cookie), String(signupA.status));
  const me = await call('GET', '/api/auth/me', undefined, userA);
  check('/me returns the signed-in user', me.status === 200 && me.data.user.email === emailA);

  const anon = await call('GET', '/api/projects');
  check('unauthenticated project listing is rejected', anon.status === 401);
  const anonDash = await call('GET', '/api/dashboard');
  check('unauthenticated dashboard is rejected', anonDash.status === 401);

  const badLogin = await call('POST', '/api/auth/signin', { email: emailA, password: 'wrong-password' });
  check('wrong password is rejected', badLogin.status === 401);
  const enumTest = await call('POST', '/api/auth/signin', { email: `nobody-${stamp}@vistoon.test`, password: 'whatever!' });
  check('unknown account gives the same generic error', enumTest.status === 401 && enumTest.data.error === badLogin.data.error);

  const dupe = await call('POST', '/api/auth/signup', { email: emailA, password: 'QaPassword!2026', displayName: 'Dup' });
  check('duplicate signup is rejected', dupe.status === 400);

  /* --------------------------- tenant isolation --------------------------- */
  console.log('\ntenant isolation');
  const userB: Jar = {};
  const emailB = `qa-b-${stamp}@vistoon.test`;
  await call('POST', '/api/auth/signup', { email: emailB, password: 'QaPassword!2026', displayName: 'QA Beta' }, userB);

  const projA = await call('POST', '/api/projects', { name: `Tenant A project ${rand()}`, description: 'isolation probe', language: 'en', format: 'short' }, userA);
  check('user A can create a project', projA.status === 201);
  const projectId = projA.data.project.id;

  const crossGet = await call('GET', `/api/projects/${projectId}`, undefined, userB);
  check('user B cannot read user A project (404, not 403)', crossGet.status === 404, String(crossGet.status));
  const crossPatch = await call('PATCH', `/api/projects/${projectId}`, { name: 'stolen' }, userB);
  check('user B cannot patch user A project', crossPatch.status === 404);
  const crossDel = await call('DELETE', `/api/projects/${projectId}`, undefined, userB);
  check('user B cannot delete user A project', crossDel.status === 404);
  const crossDup = await call('POST', `/api/projects/${projectId}/duplicate`, {}, userB);
  check('user B cannot duplicate user A project', crossDup.status === 404);
  const adminAttempt = await call('GET', '/api/admin/overview', undefined, userB);
  check('non-admin is refused the admin API', adminAttempt.status === 403);
  const adminAttemptA = await call('GET', '/api/admin/overview', undefined, userA);
  check('creator is refused the admin API', adminAttemptA.status === 403);
  const massAssign = await call('PATCH', `/api/projects/${projectId}`, { name: 'ok', user_id: 'someone-else' }, userA);
  check('unknown fields are rejected (no mass assignment)', massAssign.status === 400);

  /* ----------------------------- exact length ----------------------------- */
  console.log('\nscript studio & exact length');
  const gen = await call('POST', `/api/projects/${projectId}/scripts/generate`, {
    topic: 'Why the first two seconds decide everything', niche: 'marketing', format: 'short', language: 'en',
    targetType: 'words', targetCount: 60,
  }, userA);
  check('script generation succeeds', gen.status === 201, JSON.stringify(gen.data).slice(0, 160));
  const scriptId = gen.data?.script?.id;
  check('correction rounds never exceed three', (gen.data?.rounds?.length ?? 99) <= 4, `rounds=${gen.data?.rounds?.length}`);
  check('reported actual count equals stored count', gen.data?.script?.actual_count === gen.data?.measurement?.actual);

  const validate = await call('POST', `/api/scripts/${scriptId}/validate-length`, {}, userA);
  check('length validator returns a measurement', validate.status === 200 && typeof validate.data.measurement.actual === 'number');
  check('validator does not claim exact success when off target',
    validate.data.measurement.pass === (validate.data.measurement.actual === validate.data.measurement.target));

  const genHi = await call('POST', `/api/projects/${projectId}/scripts/generate`, {
    topic: 'पहले दस सेकंड', format: 'short', language: 'hi', targetType: 'words', targetCount: 40,
  }, userA);
  check('Devanagari generation works', genHi.status === 201);
  const genHing = await call('POST', `/api/projects/${projectId}/scripts/generate`, {
    topic: 'Pehle das second', format: 'short', language: 'hinglish', targetType: 'characters', targetCount: 260,
  }, userA);
  check('Hinglish character-target generation works', genHing.status === 201);

  const scoreRes = await call('POST', `/api/scripts/${scriptId}/score`, {}, userA);
  check('scoring explains dimensions', scoreRes.status === 200 && scoreRes.data.report.dimensions.length >= 8);
  const crossScore = await call('POST', `/api/scripts/${scriptId}/score`, {}, userB);
  check('user B cannot score user A script', crossScore.status === 404);

  const patched = await call('PATCH', `/api/scripts/${scriptId}`, { content: 'One two three four five six seven eight nine ten.' }, userA);
  check('autosave updates content and recounts', patched.status === 200 && patched.data.script.actual_count === 10, String(patched.data?.script?.actual_count));
  const versioned = await call('POST', `/api/scripts/${scriptId}/revise`, { content: 'One two three four five six seven eight nine ten eleven.' }, userA);
  check('revision creates a new version', versioned.status === 201 && versioned.data.script.version === 2);
  const versions = await call('GET', `/api/scripts/${scriptId}/versions`, undefined, userA);
  check('version history is listed', versions.status === 200 && versions.data.versions.length >= 2);

  /* --------------------------------- DNA --------------------------------- */
  console.log('\nDNA analyzer');
  const coll = await call('POST', '/api/dna/collections', { name: `QA collection ${rand()}`, description: 'test' }, userA);
  const collectionId = coll.data.collection.id;
  check('collection created', coll.status === 201);
  const t1 = await call('POST', `/api/dna/collections/${collectionId}/transcripts`, {
    title: 'Transcript one', performance: 'high',
    content: 'Most people get this wrong. Here is why it matters. You feel the gap before you can name it. Stay till the end because the third part changes everything. Follow for the rest. '.repeat(2),
  }, userA);
  check('first transcript accepted', t1.status === 201);
  const tooShort = await call('POST', `/api/dna/collections/${collectionId}/transcripts`, { title: 'tiny', content: 'too short' }, userA);
  check('too-short transcript rejected', tooShort.status === 400);
  const emptyAnalyze = await call('POST', `/api/dna/collections/${collectionId}/analyze`, {}, userB);
  check('user B cannot analyse user A collection', emptyAnalyze.status === 404);

  await call('POST', `/api/dna/collections/${collectionId}/transcripts`, {
    title: 'Transcript two', performance: 'high',
    content: 'Nobody tells you this about pacing. Here is why. You will feel it in the first line. Three things matter and the third one surprises people. Save this and try it tomorrow. '.repeat(2),
  }, userA);
  const analyzed = await call('POST', `/api/dna/collections/${collectionId}/analyze`, {}, userA);
  check('cumulative analysis runs across both transcripts', analyzed.status === 200 && analyzed.data.sampleSize === 2);
  const labels = new Set((analyzed.data.findings ?? []).map((f: any) => f.label));
  check('findings carry recognised labels', [...labels].every((l) => ['CORE_PATTERN', 'HIGH_PERFORMER_ASSOCIATION', 'CONTEXT_DEPENDENT', 'RARE_TECHNIQUE', 'UNVERIFIED_HYPOTHESIS'].includes(l as string)));
  check('findings include evidence excerpts', (analyzed.data.findings ?? []).every((f: any) => Array.isArray(f.evidence)));
  check('findings include counterexamples text', (analyzed.data.findings ?? []).every((f: any) => typeof f.counterexamples === 'string'));
  check('an unverified hypothesis is always present', [...labels].includes('UNVERIFIED_HYPOTHESIS'));

  const findingId = analyzed.data.findings?.[0]?.id;
  const edited = await call('PATCH', `/api/dna/findings/${findingId}`, { label: 'UNVERIFIED_HYPOTHESIS', status: 'accepted' }, userA);
  check('findings can be edited and accepted', edited.status === 200 && edited.data.finding.user_edited === 1);
  const crossFinding = await call('PATCH', `/api/dna/findings/${findingId}`, { status: 'rejected' }, userB);
  check('user B cannot edit user A finding', crossFinding.status === 404);

  const exportJson = await fetch(`${BASE}/api/dna/collections/${collectionId}/export?format=json`, { headers: { cookie: userA.cookie! } });
  const exportBody = await exportJson.text();
  check('JSON export includes the disclaimer', exportBody.includes('disclaimer'));
  const exportMd = await fetch(`${BASE}/api/dna/collections/${collectionId}/export?format=markdown`, { headers: { cookie: userA.cookie! } });
  check('Markdown export is produced', exportMd.status === 200 && (await exportMd.text()).includes('Evidence'));

  /* ------------------------------- admin -------------------------------- */
  console.log('\nadmin gates & MFA');
  const adminJar: Jar = {};
  const adminNoMfa = await call('POST', '/api/auth/signin', { email: testAdmin.email, password: testAdmin.password }, adminJar);
  check('admin sign-in requires an MFA code', adminNoMfa.status === 401 && adminNoMfa.data.mfaRequired === true);
  check('no session cookie is issued before MFA', !adminJar.cookie);
  const adminSignin = await call('POST', '/api/auth/signin', { email: testAdmin.email, password: testAdmin.password, mfaCode: totpCode(testAdmin.secret!) }, adminJar);
  check('admin sign-in succeeds with a valid TOTP', adminSignin.status === 200 && adminSignin.data.user.role === 'admin');
  const currentCode = totpCode(testAdmin.secret!);
  const badCode = await call('POST', '/api/auth/signin', { email: testAdmin.email, password: testAdmin.password, mfaCode: currentCode === '000000' ? '000001' : '000000' });
  check('invalid TOTP is rejected', badCode.status === 401);

  const overview = await call('GET', '/api/admin/overview', undefined, adminJar);
  check('admin overview is available to admins', overview.status === 200);
  const auditLogs = await call('GET', '/api/admin/audit-logs', undefined, adminJar);
  check('audit log records admin activity', auditLogs.status === 200 && auditLogs.data.logs.length > 0);

  // zip bomb / traversal rejection
  const traversalZip = buildZip([{ name: '../../etc/passwd', data: 'x'.repeat(200) }]);
  const importBad = await postZip('/api/admin/packages/import', traversalZip, adminJar, { kind: 'skill', name: 'evil' });
  check('path-traversal archive is rejected', importBad.status === 422 && importBad.data.inspection.errors.some((e: string) => e.includes('entr')));
  const duplicatePath = inspectZip(buildZip([{ name: 'same.txt', data: 'one' }, { name: 'same.txt', data: 'two' }]));
  check('duplicate ZIP paths are rejected', !duplicatePath.ok && duplicatePath.errors.some((e: string) => e.includes('duplicate')));
  const mismatchedCountZip = buildZip([{ name: 'one.txt', data: 'one' }]);
  const eocdOffset = mismatchedCountZip.length - 22;
  mismatchedCountZip.writeUInt16LE(2, eocdOffset + 10);
  const mismatchedCount = inspectZip(mismatchedCountZip);
  check('ZIP central-directory entry count must match', !mismatchedCount.ok && mismatchedCount.errors.some((e: string) => e.includes('declares')));

  const goodZip = buildZip([
    { name: 'SKILL.md', data: '# Voxel skill\nSupports voxel-style and motion graphics.' },
    { name: 'package.json', data: '{"name":"voxel","version":"1.0.0"}' },
    { name: 'templates/voxel/scene.tsx', data: 'export default function Scene(){return null}' },
  ]);
  const importGood = await postZip('/api/admin/packages/import', goodZip, adminJar, { kind: 'skill', name: `qa-skill-${rand()}` });
  check('well-formed archive is accepted', importGood.status === 201, JSON.stringify(importGood.data).slice(0, 200));
  const pkgId = importGood.data?.package?.id;
  const inspect = await call('POST', `/api/admin/packages/${pkgId}/inspect`, {}, adminJar);
  check('inspection classifies capabilities', inspect.status === 200 && inspect.data.capabilities.length > 0);
  check('documented capability is not marked verified', inspect.data.capabilities.every((c: any) => c.status !== 'VERIFIED'));
  check('inspection never executes the archive', inspect.data.report.executionPolicy.includes('static-only'));

  const drafts = await call('POST', '/api/admin/styles/generate-drafts', { packageIds: [pkgId] }, adminJar);
  check('draft styles are generated', drafts.status === 201 && drafts.data.styles.length > 0);
  const draftId = drafts.data.styles?.[0]?.id;
  const publishDraft = await call('POST', `/api/admin/styles/${draftId}/publish`, {}, adminJar);
  check('unverified draft cannot be published', publishDraft.status === 409);
  const draftThumbnail = await uploadStyleThumbnail(draftId, makePng(), adminJar);
  check('admin can add a draft thumbnail', draftThumbnail.status === 200);
  const hiddenThumbnail = await call('GET', `/api/animation-styles/${draftId}/thumbnail`, undefined, userA);
  check('draft thumbnail is hidden from users', hiddenThumbnail.status === 404);
  const unpublishDraft = await call('POST', `/api/admin/styles/${draftId}/unpublish`, {}, adminJar);
  check('unpublishing never promotes a style to verified', unpublishDraft.status === 200 && unpublishDraft.data.style.status === 'needs_review');

  const userStyles = await call('GET', '/api/animation-styles', undefined, userA);
  check('users only see published styles', !(userStyles.data.styles ?? []).some((s: any) => s.status !== 'published'));
  check('unpublished draft is invisible to users', !(userStyles.data.styles ?? []).some((s: any) => s.id === draftId));

  const sandbox = await call('POST', `/api/admin/packages/${pkgId}/test`, {}, adminJar);
  check('sandbox test refuses to verify unbound package code', sandbox.status === 200 && sandbox.data.results.archiveExecuted === false);

  const settingsPatch = await call('PATCH', '/api/admin/settings', { rendersEnabled: false }, adminJar);
  check('kill switch can be toggled by admin', settingsPatch.status === 200);
  const blockedStoryboard = await call('POST', `/api/projects/${projectId}/video/storyboard`, {}, userA);
  check('kill switch blocks render submission', blockedStoryboard.status === 503);
  await call('PATCH', '/api/admin/settings', { rendersEnabled: true }, adminJar);

  /* -------------------------- reference studio -------------------------- */
  console.log('\nreference studio');
  const styleList = await call('GET', '/api/animation-styles', undefined, userA);
  check('published styles are listed for users', (styleList.data.styles ?? []).length > 0);
  const style = styleList.data.styles.find((s: any) => s.ratios.includes('9:16'));
  check('style advertises verified example preview', Boolean(style.example_video_key), JSON.stringify(style?.example_status));

  const png = makePng();
  const assetRes = await uploadAsset(`/api/projects/${projectId}/assets`, userA, png, 'reference_image', 'ref.png');
  check('reference image upload accepted by signature check', assetRes.status === 201, JSON.stringify(assetRes.data).slice(0, 160));
  const assetId = assetRes.data?.asset?.id;

  const fakePng = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e]);
  const badAsset = await uploadAsset(`/api/projects/${projectId}/assets`, userA, fakePng, 'reference_image', 'evil.png');
  check('spoofed image (wrong signature) is rejected', badAsset.status === 415);

  const fakeAudio = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
  const badAudio = await uploadAsset(`/api/projects/${projectId}/assets`, userA, fakeAudio, 'voiceover', 'empty.mp3');
  check('uninspectable voiceover is never stored as ready', badAudio.status === (HAS_FFMPEG ? 422 : 503));

  const analysis = await call('POST', `/api/references/${assetId}/analyze`, { dimensions: ['palette', 'pacing'] }, userA);
  check('reference analysis returns measured metrics', analysis.status === 200 && analysis.data.analysis.palette.length > 0, JSON.stringify(analysis.data).slice(0, 200));
  check('analysis marks unmeasurable dimensions as needs_review', Object.values(analysis.data.analysis.dimensions).some((d: any) => d.status !== 'measured' || d.attributes.some((a: any) => a.status === 'needs_review')));
  const crossAnalysis = await call('POST', `/api/references/${assetId}/analyze`, {}, userB);
  check('user B cannot analyse user A reference', crossAnalysis.status === 404);

  const noRights = await call('POST', '/api/reference-profiles', { name: 'no rights', profile: analysis.data.analysis, sourceAssetIds: [assetId], rightsConfirmed: false }, userA);
  check('profile without rights confirmation is rejected', noRights.status === 400);
  const profile = await call('POST', '/api/reference-profiles', { name: `QA profile ${rand()}`, profile: analysis.data.analysis, sourceAssetIds: [assetId], rightsConfirmed: true, projectId }, userA);
  check('profile saved with rights confirmation', profile.status === 201);
  const profileId = profile.data.profile.id;
  const crossProfile = await call('GET', `/api/reference-profiles/${profileId}`, undefined, userB);
  check('user B cannot read user A profile', crossProfile.status === 404);
  const foreignSource = await call('PATCH', `/api/reference-profiles/${profileId}`, { sourceAssetIds: ['ast_not_owned_by_user_a'] }, userA);
  check('profile update rejects unowned source assets', foreignSource.status === 404);

  /* ---------------------------- render pipeline ---------------------------- */
  console.log('\nrender pipeline');
  const prep = await call('POST', `/api/projects/${projectId}/video/prepare`, {
    scriptId, styleId: style.id, referenceProfileId: profileId, aspectRatio: '9:16', resolution: style.resolutions[0],
  }, userA);
  check('production preparation validates compatibility', prep.status === 200, JSON.stringify(prep.data).slice(0, 200));

  const badRes = await call('POST', `/api/projects/${projectId}/video/prepare`, { scriptId, styleId: style.id, aspectRatio: '9:16', resolution: '640x480' }, userA);
  check('unverified resolution is refused, never silently rescaled', badRes.status === 409 && badRes.data.blockers.some((b: string) => b.toLowerCase().includes('resolution')));
  const missingScript = await call('POST', `/api/projects/${projectId}/video/prepare`, { scriptId: 'scr_does_not_exist', styleId: style.id, aspectRatio: '9:16', resolution: style.resolutions[0] }, userA);
  check('missing script blocks the production', missingScript.status === 404);

  const sb = await call('POST', `/api/projects/${projectId}/video/storyboard`, {}, userA);
  check('storyboard job is queued', sb.status === 202);
  const jobId = sb.data?.job?.id;

  let jobState: any = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const j = await call('GET', `/api/render-jobs/${jobId}`, undefined, userA);
    jobState = j.data;
    if (['awaiting_review', 'completed', 'failed', 'cancelled'].includes(jobState.job.status)) break;
  }
  check('storyboard stage reaches awaiting_review', jobState?.job?.status === 'awaiting_review', jobState?.job?.status);
  const sbImg = await fetch(`${BASE}/api/render-jobs/${jobId}/storyboard`, { headers: { cookie: userA.cookie! } });
  check('storyboard contact sheet is served as a PNG', sbImg.status === 200 && sbImg.headers.get('content-type') === 'image/png');

  const crossJob = await call('GET', `/api/render-jobs/${jobId}`, undefined, userB);
  check('user B cannot read user A render job', crossJob.status === 404);
  const crossCancel = await call('POST', `/api/render-jobs/${jobId}/cancel`, {}, userB);
  check('user B cannot cancel user A render job', crossCancel.status === 404);

  const approve = await call('POST', `/api/render-jobs/${jobId}/approve`, {}, userA);
  check('storyboard approval accepted', approve.status === 200);

  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const j = await call('GET', `/api/render-jobs/${jobId}`, undefined, userA);
    jobState = j.data;
    if (['completed', 'failed', 'cancelled'].includes(jobState.job.status)) break;
  }
  check('render completes', jobState?.job?.status === 'completed', `${jobState?.job?.status} ${jobState?.job?.error_user ?? ''}`);
  check('QA report is stored and passed', Boolean(jobState?.output?.qa?.pass), JSON.stringify(jobState?.output?.qa?.checks?.filter((c: any) => !c.pass)));
  check('measured loudness is present', typeof jobState?.output?.qa?.loudness?.integratedLufs === 'number', String(jobState?.output?.qa?.loudness?.integratedLufs));
  check('output metadata is verified (dimensions + duration)', jobState?.output?.width > 0 && jobState?.output?.duration > 0);

  const dl = await fetch(`${BASE}/api/render-jobs/${jobId}/output`, { headers: { cookie: userA.cookie! } });
  const buf = Buffer.from(await dl.arrayBuffer());
  check('output download returns a real MP4', dl.status === 200 && buf.length > 5000 && buf.subarray(4, 8).toString() === 'ftyp', `bytes=${buf.length}`);
  const crossDl = await fetch(`${BASE}/api/render-jobs/${jobId}/output`, { headers: { cookie: userB.cookie! } });
  check('user B cannot download user A output', crossDl.status === 404);

  const idem1 = await call('POST', `/api/projects/${projectId}/video/render`, {}, userA);
  void idem1;
  const usage = await call('GET', '/api/usage', undefined, userA);
  check('render minutes are metered', (usage.data.usage ?? []).some((u: any) => u.kind === 'render_minutes'));

  /* -------------------------------- summary -------------------------------- */
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log('\nFailures:');
    for (const f of failures) console.log(` - ${f}`);
  }
  process.exit(failed ? 1 : 0);
}

/* ------------------------------- helpers ------------------------------- */

function makePng(): Uint8Array {
  // 2x2 PNG generated by hand (no deps). Colours: warm terracotta + cream.
  const width = 64, height = 64;
  const raw: number[] = [];
  for (let y = 0; y < height; y++) {
    raw.push(0);
    for (let x = 0; x < width; x++) {
      raw.push(214 - Math.floor((y / height) * 20), 132, 98);
    }
  }
  const idat = zlib.deflateSync(Buffer.from(raw));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crcTable: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
    let crc = 0xffffffff;
    for (const b of body) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]));
}

function buildZip(entries: { name: string; data: string }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name);
    const raw = Buffer.from(e.data);
    const comp = zlib.deflateRawSync(raw);
    const crcTable: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
    let crc = 0xffffffff;
    for (const b of raw) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    locals.push(local, comp);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    nameBuf.copy(central, 46);
    centrals.push(central);
    offset += local.length + comp.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

async function postZip(path: string, zip: Buffer, jar: Jar, fields: Record<string, string>) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(zip)], { type: 'application/zip' }), 'package.zip');
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(`${BASE}${path}`, { method: 'POST', headers: jar.cookie ? { cookie: jar.cookie } : {}, body: form });
  const data: any = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function uploadStyleThumbnail(styleId: string, bytes: Uint8Array, jar: Jar) {
  const form = new FormData();
  form.append('thumbnail', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'style.png');
  const res = await fetch(`${BASE}/api/admin/styles/${styleId}/example`, { method: 'POST', headers: jar.cookie ? { cookie: jar.cookie } : {}, body: form });
  const data: any = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function uploadAsset(path: string, jar: Jar, bytes: Uint8Array, kind: string, name: string) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type: kind === 'voiceover' ? 'audio/mpeg' : 'image/png' }), name);
  form.append('kind', kind);
  const res = await fetch(`${BASE}${path}`, { method: 'POST', headers: jar.cookie ? { cookie: jar.cookie } : {}, body: form });
  const data: any = await res.json().catch(() => null);
  return { status: res.status, data };
}

void main();
