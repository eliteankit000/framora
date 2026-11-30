import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { buildChildProcessEnv } from '../server/lib/media.ts';
import { buildFrameSampleTimestamps, buildShotStructure } from '../server/lib/refs.ts';
import { BullMqRenderQueue, buildRenderRedisConnectionOptions, parseRenderQueueMessage } from '../server/lib/render-queue.ts';
import { inspectZip } from '../server/lib/zip.ts';

const root = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-security-slice-'));
let server;
let db;

function zip(names) {
  return zipFiles(names.map((name) => ({ name, data: Buffer.alloc(0) })));
}

function zipFiles(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = Buffer.from(file.data);
    const method = file.method ?? 0;
    const compressed = method === 8 ? deflateRawSync(data) : data;
    const local = Buffer.alloc(30 + name.length + compressed.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    compressed.copy(local, 30 + name.length);
    locals.push(local);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centrals.push(central);
    offset += local.length;
  }
  const localData = Buffer.concat(locals);
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(localData.length, 16);
  return Buffer.concat([localData, directory, end]);
}

async function reservePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function signup(base, email) {
  const response = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'SecuritySlice!2026', displayName: 'Security Slice' }),
  });
  assert.equal(response.status, 201, `signup failed: ${response.status}`);
  return { cookie: response.headers.get('set-cookie')?.split(';')[0], user: (await response.json()).user };
}

async function createProject(base, cookie) {
  const response = await fetch(`${base}/api/projects`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ name: 'Security validation project' }),
  });
  assert.equal(response.status, 201, `project creation failed: ${response.status}`);
  return (await response.json()).project.id;
}

async function upload(base, cookie, projectId, bytes, kind, name, mime) {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', new Blob([bytes], { type: mime }), name);
  return fetch(`${base}/api/projects/${projectId}/assets`, { method: 'POST', headers: { cookie }, body: form });
}

async function updateSettings(base, cookie, settings) {
  const response = await fetch(`${base}/api/admin/settings`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(settings),
  });
  assert.equal(response.status, 200, `admin settings update failed: ${response.status}`);
}

try {
  assert.deepEqual(parseRenderQueueMessage({ contractVersion: 1, renderJobId: 'job_abcdef-1234' }), {
    contractVersion: 1, renderJobId: 'job_abcdef-1234',
  });
  assert.throws(() => parseRenderQueueMessage({ contractVersion: 1, renderJobId: 'job:invalid' }));
  assert.throws(() => parseRenderQueueMessage({ contractVersion: 1, renderJobId: 'job_abcdef', script: 'must not enter queue' }));

  assert.deepEqual(buildFrameSampleTimestamps(180, 12), [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165], 'sample timestamps must span the full source duration');
  assert.deepEqual(buildFrameSampleTimestamps(0, 3), [0, 0, 0], 'zero-duration inputs must not produce invalid timestamps');
  assert.deepEqual(buildFrameSampleTimestamps(10, 0), [], 'zero sample count must return an empty plan');

  const shotMap = buildShotStructure([-1, 0, 2, 4, 7, 8, 9, 10, 11, 4], 10);
  assert.deepEqual(shotMap.sceneChangeCandidates, [2, 4, 7, 8, 9], 'shot map should filter out-of-range and duplicate scene candidates');
  assert.equal(shotMap.stats.shotCount, 6, 'shot map should create an ordered interval for each pair of valid boundaries');
  assert.equal(shotMap.stats.candidateCount, 5);
  assert.equal(shotMap.stats.averageShotSeconds, 1.667);
  assert.equal(shotMap.stats.medianShotSeconds, 1.5);
  assert.equal(shotMap.stats.p10ShotSeconds, 1);
  assert.equal(shotMap.stats.p90ShotSeconds, 2.5);
  assert.equal(shotMap.stats.cutsPerMinute, 30);
  assert.deepEqual(shotMap.shots.map((shot) => [shot.startSeconds, shot.endSeconds]), [
    [0, 2], [2, 4], [4, 7], [7, 8], [8, 9], [9, 10],
  ]);
  const producerRedis = buildRenderRedisConnectionOptions('redis://localhost:6379/2', 'producer', 'development');
  assert.equal(producerRedis.maxRetriesPerRequest, 1, 'HTTP producers must fail promptly when Redis is unavailable');
  assert.equal(producerRedis.host, 'localhost');
  assert.equal(producerRedis.db, 2);
  const workerRedis = buildRenderRedisConnectionOptions('rediss://queue-user:synthetic%40secret@redis.example:6380/0', 'worker', 'production');
  assert.equal(workerRedis.maxRetriesPerRequest, null, 'BullMQ workers must retain their Redis connection');
  assert.deepEqual(workerRedis.tls, {}, 'production Redis connections must use TLS');
  assert.throws(() => buildRenderRedisConnectionOptions('redis://redis.example:6379', 'worker', 'production'), /TLS and ACL credentials/);
  assert.throws(() => buildRenderRedisConnectionOptions('http://localhost:6379', 'producer', 'development'));
  assert.throws(() => buildRenderRedisConnectionOptions('redis://localhost:6379/?token=must-not-be-in-config', 'producer', 'development'));
  await assert.rejects(() => BullMqRenderQueue.connect({ NODE_ENV: 'test' }), /REDIS_URL is not configured/);

  for (const name of ['server', 'src', 'public']) fs.cpSync(path.join(root, name), path.join(temp, name), { recursive: true });
  for (const name of ['package.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.server.json', 'index.html', 'postcss.config.js', 'tailwind.config.js']) {
    fs.copyFileSync(path.join(root, name), path.join(temp, name));
  }
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'junction');

  const startupProbe = path.join(temp, 'production-startup-probe');
  fs.mkdirSync(startupProbe);
  const refusedProduction = spawnSync(process.execPath, [
    path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    path.join(root, 'server', 'index.ts'),
  ], { cwd: startupProbe, env: { ...process.env, NODE_ENV: 'production' }, stdio: 'ignore' });
  assert.notEqual(refusedProduction.status, 0, 'production startup must remain blocked');
  assert.equal(fs.existsSync(path.join(startupProbe, 'data')), false, 'production refusal must happen before creating a database directory');
  assert.equal(fs.existsSync(path.join(startupProbe, 'storage')), false, 'production refusal must happen before creating storage directories');
  const missingModeEnv = { ...process.env };
  delete missingModeEnv.NODE_ENV;
  const refusedMissingMode = spawnSync(process.execPath, [
    path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
    path.join(root, 'server', 'index.ts'),
  ], { cwd: startupProbe, env: missingModeEnv, stdio: 'ignore' });
  assert.notEqual(refusedMissingMode.status, 0, 'startup without an explicit runtime mode must fail closed');
  assert.equal(fs.existsSync(path.join(startupProbe, 'data')), false, 'missing-mode refusal must not initialize SQLite');

  process.chdir(temp);
  process.env.NODE_ENV = 'test';
  process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';
  const { app } = await import(pathToFileURL(path.join(temp, 'server', 'index.ts')).href);
  const dbModule = await import(pathToFileURL(path.join(temp, 'server', 'db.ts')).href);
  db = dbModule.db;

  const port = await reservePort();
  const base = `http://127.0.0.1:${port}`;
  server = createServer(app);
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));

  const owner = await signup(base, 'slice-owner@example.test');
  const other = await signup(base, 'slice-other@example.test');
  const ownerProject = await createProject(base, owner.cookie);
  const otherProject = await createProject(base, other.cookie);

  const crossOriginMutation = await fetch(`${base}/api/dev/reseed`, {
    method: 'POST', headers: { origin: 'https://attacker.example', cookie: owner.cookie },
  });
  assert.equal(crossOriginMutation.status, 403, 'cross-origin state-changing requests must be rejected');
  const crossSiteMutation = await fetch(`${base}/api/dev/reseed`, {
    method: 'POST', headers: { origin: base, 'sec-fetch-site': 'cross-site', cookie: owner.cookie },
  });
  assert.equal(crossSiteMutation.status, 403, 'Fetch Metadata must reject cross-site state changes');
  const sameOriginMutation = await fetch(`${base}/api/dev/reseed`, {
    method: 'POST', headers: { origin: base, cookie: owner.cookie },
  });
  assert.equal(sameOriginMutation.status, 404, 'same-origin request should pass origin guard and reach retired-route handler');

  const chatResponse = await fetch(`${base}/api/projects/${ownerProject}/chat`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ prompt: 'Explain why a clear opening matters', targetType: 'words', targetCount: 80 }),
  });
  assert.equal(chatResponse.status, 201, 'chat brief should create a real script draft');
  const chatResult = await chatResponse.json();
  assert.equal(chatResult.messages.length, 2);
  assert.equal(chatResult.messages[0].role, 'user');
  assert.equal(chatResult.messages[1].role, 'assistant');
  assert.equal(chatResult.messages[1].metadata.scriptId, chatResult.script.id);
  const history = await fetch(`${base}/api/projects/${ownerProject}/chat`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(history.messages.length, 2, 'conversation messages should persist');
  const privateChat = await fetch(`${base}/api/projects/${ownerProject}/chat`, { headers: { cookie: other.cookie } });
  assert.equal(privateChat.status, 404, 'conversation history must follow project ownership');

  const fakeAudio = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
  const invalidAudio = await upload(base, owner.cookie, ownerProject, fakeAudio, 'voiceover', 'empty.mp3', 'audio/mpeg');
  assert.equal(invalidAudio.status, 422, 'uninspectable audio must be rejected');
  const ownerDetails = await fetch(`${base}/api/projects/${ownerProject}`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(ownerDetails.assets.length, 0, 'rejected media must not create an asset row');
  assert.equal(fs.readdirSync(path.join(temp, 'storage', 'assets')).length, 0, 'rejected media must not leave a stored file');

  const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const otherAssetResponse = await upload(base, other.cookie, otherProject, pngHeader, 'reference_image', 'reference.png', 'image/png');
  assert.equal(otherAssetResponse.status, 201);
  const foreignAssetId = (await otherAssetResponse.json()).asset.id;
  const failedAnalysisResponse = await fetch(base + '/api/references/' + foreignAssetId + '/analyze', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: other.cookie },
    body: JSON.stringify({ dimensions: ['palette'] }),
  });
  const failedAnalysisBody = await failedAnalysisResponse.text();
  assert.equal(failedAnalysisResponse.status, 503, 'failed media analysis should return a stable service error');
  assert.ok(failedAnalysisBody.includes('temporarily unavailable'), 'the user-facing analysis error should be actionable');
  assert.ok(!failedAnalysisBody.includes(temp), 'analysis errors must not disclose server filesystem paths');
  assert.ok(!failedAnalysisBody.includes('Traceback') && !failedAnalysisBody.includes('stderr'), 'analysis errors must not expose subprocess diagnostics');
  const profileResponse = await fetch(`${base}/api/reference-profiles`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ name: 'Owned profile', sourceAssetIds: [], rightsConfirmed: true }),
  });
  assert.equal(profileResponse.status, 201);
  const profileId = (await profileResponse.json()).profile.id;
  const foreignUpdate = await fetch(`${base}/api/reference-profiles/${profileId}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ sourceAssetIds: [foreignAssetId] }),
  });
  assert.equal(foreignUpdate.status, 404, 'foreign asset references must be hidden');
  const unchangedProfile = await fetch(`${base}/api/reference-profiles/${profileId}`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.deepEqual(unchangedProfile.profile.source_asset_ids, [], 'rejected update must not change profile sources');

  const ownerOtherProject = await createProject(base, owner.cookie);
  const ownerOtherAssetResponse = await upload(base, owner.cookie, ownerOtherProject, pngHeader, 'reference_image', 'other-project-reference.png', 'image/png');
  assert.equal(ownerOtherAssetResponse.status, 201);
  const ownerOtherAssetId = (await ownerOtherAssetResponse.json()).asset.id;
  const projectProfileResponse = await fetch(`${base}/api/reference-profiles`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ name: 'Project-scoped profile', projectId: ownerProject, sourceAssetIds: [], rightsConfirmed: true }),
  });
  assert.equal(projectProfileResponse.status, 201);
  const projectProfileId = (await projectProfileResponse.json()).profile.id;
  const crossProjectCreate = await fetch(`${base}/api/reference-profiles`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ name: 'Invalid source binding', projectId: ownerProject, sourceAssetIds: [ownerOtherAssetId], rightsConfirmed: true }),
  });
  assert.equal(crossProjectCreate.status, 404, 'a project-scoped profile must not bind a reference asset from another project owned by the same user');
  const crossProjectPatch = await fetch(`${base}/api/reference-profiles/${projectProfileId}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ sourceAssetIds: [ownerOtherAssetId] }),
  });
  assert.equal(crossProjectPatch.status, 404, 'a project-scoped profile must reject source assets from another project');
  const unchangedProjectProfile = await fetch(`${base}/api/reference-profiles/${projectProfileId}`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.deepEqual(unchangedProjectProfile.profile.source_asset_ids, [], 'rejected cross-project source binding must not mutate the profile');

  const privateThumb = 'storage/styles/private.png';
  const privateExample = 'storage/styles/private-example.mp4';
  fs.mkdirSync(path.join(temp, 'storage', 'styles'), { recursive: true });
  fs.mkdirSync(path.join(root, 'storage', 'styles'), { recursive: true });
  fs.writeFileSync(path.join(temp, privateThumb), pngHeader);
  fs.writeFileSync(path.join(root, privateThumb), pngHeader);
  fs.writeFileSync(path.join(temp, privateExample), Buffer.from('synthetic protected preview'));
  fs.writeFileSync(path.join(root, privateExample), Buffer.from('synthetic protected preview'));
  db.prepare("UPDATE users SET role='admin',mfa_enabled=1 WHERE id=?").run(owner.user.id);
  db.prepare('UPDATE sessions SET mfa_passed=1 WHERE user_id=?').run(owner.user.id);
  db.prepare("INSERT INTO settings(key,value) VALUES('workerPaused','true') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value").run();
  const timestamp = new Date().toISOString();
  db.prepare("INSERT INTO animation_styles(id,name,slug,category,thumbnail,example_video_key,example_status,status,published_at,created_at,updated_at) VALUES('sty_slice','Slice','slice-style','Motion',?,?,'uploaded','published',?,?,?)")
    .run(privateThumb, privateExample, timestamp, timestamp, timestamp);
  db.prepare("INSERT INTO style_tests(id,style_id,status,results,created_at) VALUES('test_isolated_fixture','sty_slice','isolated_verified',?,?)")
    .run(JSON.stringify({ verified: true, verificationBoundary: 'os_network_sandbox', qa: { pass: true } }), timestamp);

  const publicStylesResponse = await fetch(`${base}/api/animation-styles`, { headers: { cookie: other.cookie } });
  assert.equal(publicStylesResponse.status, 200);
  const publicStyles = await publicStylesResponse.json();
  const visibleStyle = publicStyles.styles.find((style) => style.id === 'sty_slice');
  assert.ok(visibleStyle, 'only isolated-verified published styles should appear in the user catalog');
  assert.equal(visibleStyle.hasExamplePreview, true);
  assert.equal(visibleStyle.hasThumbnail, true);
  assert.equal('example_video_key' in visibleStyle, false, 'public catalog must not disclose internal video storage keys');
  assert.equal('thumbnail' in visibleStyle, false, 'public catalog must not disclose internal thumbnail storage keys');
  const unavailableSelection = await fetch(base + '/api/projects/' + ownerProject + '/chat/style', {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: other.cookie },
    body: JSON.stringify({ styleId: 'sty_slice' }),
  });
  assert.equal(unavailableSelection.status, 404, 'style preference writes must require project ownership');
  const initialChat = await fetch(base + '/api/projects/' + ownerProject + '/chat', { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(initialChat.selectedStyleId, null, 'a new project conversation has no selected style');
  const unavailableStyle = await fetch(base + '/api/projects/' + ownerProject + '/chat/style', {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ styleId: 'sty_missing' }),
  });
  assert.equal(unavailableStyle.status, 404, 'unknown styles must not be saved as preferences');
  const savedStyle = await fetch(base + '/api/projects/' + ownerProject + '/chat/style', {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ styleId: 'sty_slice' }),
  });
  assert.equal(savedStyle.status, 200);
  assert.equal((await savedStyle.json()).selectedStyleId, 'sty_slice');
  const persistedChat = await fetch(base + '/api/projects/' + ownerProject + '/chat', { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(persistedChat.selectedStyleId, 'sty_slice', 'eligible selection must persist in the project conversation');

  const preparedVideo = await fetch(`${base}/api/projects/${ownerProject}/video/prepare`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ scriptId: chatResult.script.id, styleId: 'sty_slice', resolution: '1080x1920' }),
  });
  assert.equal(preparedVideo.status, 200, 'owned script and published style should prepare a video project');
  const submittedRender = await fetch(`${base}/api/projects/${ownerProject}/video/render`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie }, body: JSON.stringify({}),
  });
  assert.equal(submittedRender.status, 503, 'rendering must fail closed without a configured cloud worker');
  assert.match((await submittedRender.json()).error, /Cloud rendering is not configured; local rendering is disabled/);
  const renderingHealth = await fetch(`${base}/api/health`).then((r) => r.json());
  assert.equal(renderingHealth.killSwitches.renders, false);
  assert.equal(renderingHealth.rendering.cloudWorkerConfigured, false);
  assert.equal(renderingHealth.rendering.localRenderingEnabled, false);
  const renderJobsAfterBlockedSubmission = await fetch(`${base}/api/render-jobs`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(renderJobsAfterBlockedSubmission.jobs.length, 0, 'blocked rendering must not create a queued job');
  await updateSettings(base, owner.cookie, { rendersEnabled: false });
  const pausedStoryboard = await fetch(`${base}/api/projects/${ownerProject}/video/storyboard`, {
    method: 'POST', headers: { cookie: owner.cookie },
  });
  assert.equal(pausedStoryboard.status, 503, 'unavailable cloud renderer must block storyboard submissions');
  const pausedRender = await fetch(`${base}/api/projects/${ownerProject}/video/render`, {
    method: 'POST', headers: { cookie: owner.cookie }, body: JSON.stringify({}),
  });
  assert.equal(pausedRender.status, 503, 'unavailable cloud renderer must block render submissions');
  const cannotEnableLocalRendering = await fetch(`${base}/api/admin/settings`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ rendersEnabled: true }),
  });
  assert.equal(cannotEnableLocalRendering.status, 409, 'admin settings must not re-enable local rendering');
  assert.match((await cannotEnableLocalRendering.json()).error, /Cloud rendering is not configured/);
  const renderSettings = await fetch(`${base}/api/admin/settings`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(renderSettings.settings.rendersEnabled, false, 'admin UI must report effective rendering availability');

  const skillArchive = zipFiles([{
    name: 'SKILL.md',
    method: 8,
    data: Buffer.from('---\nname: Frame Rhythm\ndescription: Whiteboard scenes and kinetic type.\n---\n# Frame Rhythm\nSupports whiteboard animation and motion graphics with kinetic type.\n'),
  }]);
  await updateSettings(base, owner.cookie, { uploadsEnabled: false });
  const blockedAsset = await upload(base, other.cookie, otherProject, pngHeader, 'reference_image', 'blocked.png', 'image/png');
  assert.equal(blockedAsset.status, 503, 'uploads kill switch must block project assets');
  const blockedPackageForm = new FormData();
  blockedPackageForm.append('kind', 'skill');
  blockedPackageForm.append('file', new Blob([skillArchive], { type: 'application/zip' }), 'blocked.zip');
  const blockedPackage = await fetch(`${base}/api/admin/packages/import`, { method: 'POST', headers: { cookie: owner.cookie }, body: blockedPackageForm });
  assert.equal(blockedPackage.status, 503, 'uploads kill switch must block skill packages');
  const blockedExampleForm = new FormData();
  blockedExampleForm.append('thumbnail', new Blob([pngHeader], { type: 'image/png' }), 'blocked.png');
  const blockedExample = await fetch(`${base}/api/admin/styles/sty_slice/example`, { method: 'POST', headers: { cookie: owner.cookie }, body: blockedExampleForm });
  assert.equal(blockedExample.status, 503, 'uploads kill switch must block style samples');
  await updateSettings(base, owner.cookie, { uploadsEnabled: true });
  const allowedExampleForm = new FormData();
  allowedExampleForm.append('thumbnail', new Blob([pngHeader], { type: 'image/png' }), 'allowed.png');
  const allowedExample = await fetch(`${base}/api/admin/styles/sty_slice/example`, { method: 'POST', headers: { cookie: owner.cookie }, body: allowedExampleForm });
  assert.equal(allowedExample.status, 200, 'specific style sample route should be reachable');

  const packageForm = new FormData();
  packageForm.append('kind', 'skill');
  packageForm.append('name', 'Uploaded skill test');
  packageForm.append('version', '0.1.0');
  packageForm.append('file', new Blob([skillArchive], { type: 'application/zip' }), 'skill.zip');
  const importedPackage = await fetch(`${base}/api/admin/packages/import`, { method: 'POST', headers: { cookie: owner.cookie }, body: packageForm });
  assert.equal(importedPackage.status, 201, 'well-formed skill archive should import');
  const packageId = (await importedPackage.json()).package.id;
  const packageInspection = await fetch(`${base}/api/admin/packages/${packageId}/inspect`, { method: 'POST', headers: { cookie: owner.cookie } });
  assert.equal(packageInspection.status, 200, 'static package inspection should succeed');
  const packageResult = await packageInspection.json();
  assert.equal(packageResult.report.manifest.name, 'Frame Rhythm');
  assert.equal(packageResult.report.manifest.description, 'Whiteboard scenes and kinetic type.');
  assert.ok(packageResult.report.textInspection.documentsRead.includes('SKILL.md'));
  assert.ok(packageResult.capabilities.some((item) => item.name === 'Motion graphics' && item.status === 'DOCUMENTED'));
  assert.ok(packageResult.capabilities.every((item) => item.status !== 'VERIFIED'));
  const blockedPackageTest = await fetch(`${base}/api/admin/packages/${packageId}/test`, { method: 'POST', headers: { cookie: owner.cookie } });
  assert.equal(blockedPackageTest.status, 503, 'package testing must remain unavailable without isolation');
  assert.match((await blockedPackageTest.json()).error, /no isolated runner is configured/);
  const packageInventoryAfterBlockedTest = await fetch(`${base}/api/admin/import-jobs`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(packageInventoryAfterBlockedTest.packages.find((item) => item.id === packageId).status, 'inspected', 'unavailable package testing must not mutate package state');
  const misleadingForm = new FormData();
  misleadingForm.append('kind', 'skill');
  misleadingForm.append('name', 'Motion graphics');
  misleadingForm.append('file', new Blob([zipFiles([{ name: 'SKILL.md', data: Buffer.from('---\nname: Plain Skill\ndescription: A simple package.\n---\nNo animation methods are documented here.\n') }])], { type: 'application/zip' }), 'plain.zip');
  const misleadingImport = await fetch(`${base}/api/admin/packages/import`, { method: 'POST', headers: { cookie: owner.cookie }, body: misleadingForm });
  assert.equal(misleadingImport.status, 201);
  const misleadingPackageId = (await misleadingImport.json()).package.id;
  const misleadingInspection = await fetch(`${base}/api/admin/packages/${misleadingPackageId}/inspect`, { method: 'POST', headers: { cookie: owner.cookie } });
  const misleadingResult = await misleadingInspection.json();
  assert.equal(misleadingInspection.status, 200);
  assert.ok(misleadingResult.capabilities.every((item) => item.name !== 'Motion graphics'), 'user-entered package label must not create a capability');

  const visibleBefore = await fetch(`${base}/api/animation-styles/sty_slice/thumbnail`, { headers: { cookie: other.cookie } });
  assert.equal(visibleBefore.status, 200, 'published thumbnails should be visible to users');
  const unpublished = await fetch(`${base}/api/admin/styles/sty_slice/unpublish`, { method: 'POST', headers: { cookie: owner.cookie } });
  const unpublishedData = await unpublished.json();
  assert.equal(unpublished.status, 200);
  assert.equal(unpublishedData.style.status, 'needs_review', 'unpublish must require review before republishing');
  const hiddenAfter = await fetch(`${base}/api/animation-styles/sty_slice/thumbnail`, { headers: { cookie: other.cookie } });
  assert.equal(hiddenAfter.status, 404, 'unpublished thumbnails must be private');
  const revokedPreference = await fetch(base + '/api/projects/' + ownerProject + '/chat', { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(revokedPreference.selectedStyleId, null, 'a revoked style must no longer be exposed as selected');
  const revokedPrepare = await fetch(`${base}/api/projects/${ownerProject}/video/prepare`, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ scriptId: chatResult.script.id, styleId: 'sty_slice', resolution: '1080x1920' }),
  });
  assert.equal(revokedPrepare.status, 404, 'unpublished styles must be rejected again at production preparation');
  const adminPreview = await fetch(`${base}/api/animation-styles/sty_slice/thumbnail`, { headers: { cookie: owner.cookie } });
  assert.equal(adminPreview.status, 200, 'admin review access should remain available');
  const priorStyleTestCount = Number(db.prepare('SELECT COUNT(*) AS count FROM style_tests WHERE style_id=?').get('sty_slice')?.count ?? 0);
  const referenceCheck = await fetch(`${base}/api/admin/styles/sty_slice/test`, { method: 'POST', headers: { cookie: owner.cookie } });
  const referenceResult = await referenceCheck.json();
  assert.equal(referenceCheck.status, 503, 'style testing must not invoke local rendering without an isolated cloud worker');
  assert.match(referenceResult.error, /Cloud rendering is not configured; local rendering is disabled/);
  const subsequentStyleTestCount = Number(db.prepare('SELECT COUNT(*) AS count FROM style_tests WHERE style_id=?').get('sty_slice')?.count ?? 0);
  assert.equal(subsequentStyleTestCount, priorStyleTestCount, 'blocked style testing must not persist a false test result');
  const reviewedStyle = await fetch(`${base}/api/animation-styles?all=1`, { headers: { cookie: owner.cookie } }).then((r) => r.json());
  assert.equal(reviewedStyle.styles.find((style) => style.id === 'sty_slice').status, 'needs_review', 'reference QA must leave style in review');
  const republish = await fetch(`${base}/api/admin/styles/sty_slice/publish`, { method: 'POST', headers: { cookie: owner.cookie } });
  assert.equal(republish.status, 409, 'a reference-engine run must not permit style publication');
  assert.ok((await republish.json()).blockers.some((blocker) => blocker.includes('verified first')));
  const fakeControls = await fetch(`${base}/api/admin/settings`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', cookie: owner.cookie },
    body: JSON.stringify({ llmMonthlyCapUsd: 10, maxConcurrentRenders: 8, packageTestingEnabled: true }),
  });
  assert.equal(fakeControls.status, 400, 'unenforced budget, concurrency, and package-test controls must not be accepted');

  const goodZip = inspectZip(zip(['SKILL.md']));
  const duplicateZip = inspectZip(zip(['same.txt', 'same.txt']));
  const wrongCount = zip(['SKILL.md']);
  wrongCount.writeUInt16LE(2, wrongCount.length - 12);
  const mismatchedZip = inspectZip(wrongCount);
  assert.equal(goodZip.ok, true);
  assert.equal(duplicateZip.ok, false);
  assert.ok(duplicateZip.entries[1].suspicious.includes('duplicate archive path'));
  assert.equal(mismatchedZip.ok, false);

  const env = buildChildProcessEnv({ PATH: 'safe-path', OPENAI_API_KEY: 'synthetic-secret', VISTOON_FFMPEG: 'private-path' }, { LANG: 'C' }, 'win32');
  assert.equal(env.PATH, 'safe-path');
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.VISTOON_FFMPEG, undefined);
  assert.equal(env.LANG, 'C');

console.log('Security slice PASS: origin protection, chat ownership/persistence, cloud-render fail-closed behavior, package-test fail-closed behavior, bounded skill inspection, media validation, style publication evidence/privacy, ZIP validation, and subprocess secret filtering.');
} finally {
  try {
    process.chdir(root);
  } catch {}
  if (db && typeof db.close === 'function') {
    try { db.close(); } catch {}
  }
  if (server) {
    if (typeof server.close === 'function') {
      await new Promise((resolve) => server.close(resolve));
    } else if (typeof server.kill === 'function') {
      server.kill();
      await new Promise((resolve) => {
        if (server.exitCode !== null) return resolve();
        const timeout = setTimeout(resolve, 3000);
        server.once('exit', () => { clearTimeout(timeout); resolve(); });
      });
    }
  }
  try {
    fs.rmSync(path.join(root, 'storage', 'styles', 'private.png'), { force: true });
    fs.rmSync(path.join(root, 'storage', 'styles', 'private-example.mp4'), { force: true });
  } catch {}
  try {
    const dependencyLink = path.join(temp, 'node_modules');
    if (fs.existsSync(dependencyLink)) fs.unlinkSync(dependencyLink);
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch {}
  process.exit(0);
}
