import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const origCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-sec-ren-02-'));
fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
process.chdir(tempDir);
process.env.NODE_ENV = 'test';

const { db, now, uid, STORAGE_DIR } = await import('../server/db.ts');
const {
  buildDockerProbeArgs,
  executeProbe,
  processNextMediaProbeJob,
  cleanOrphanAssets,
  resolveContainedStoragePath,
} = await import('../server/lib/media-probe-worker.ts');
const { buildHardenedDockerArgs, DEFAULT_SANDBOX_CONFIG } = await import('../server/lib/sandbox/sandbox-runner.ts');
const { getStorageProvider, resetStorageProviders } = await import('../server/lib/storage/index.ts');

test.after(() => {
  try {
    resetStorageProviders();
    if (typeof (db as any).close === 'function') (db as any).close();
  } finally {
    process.chdir(origCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('SEC-REN-02: buildDockerProbeArgs enforces hardening flags, overrides entrypoint, and neutralizes shell metacharacters', () => {
  const injectionName = 'evil";$(touch pwn)`id`&calc|.mp4';
  const maliciousPath = path.join(tempDir, 'media', injectionName);
  const { args, containerName } = buildDockerProbeArgs(maliciousPath);

  assert.match(containerName, /^framora-probe-[a-f0-9]{16}$/);
  assert.ok(args.includes('--rm'));
  assert.equal(args[args.indexOf('--network') + 1], 'none');
  assert.ok(args.includes('--read-only'));
  assert.equal(args[args.indexOf('--user') + 1], '10001:10001');
  assert.equal(args[args.indexOf('--cap-drop') + 1], 'ALL');
  assert.equal(args[args.indexOf('--security-opt') + 1], 'no-new-privileges');
  assert.equal(args[args.indexOf('--memory') + 1], '256m');
  assert.equal(args[args.indexOf('--memory-swap') + 1], '256m');
  assert.equal(args[args.indexOf('--pids-limit') + 1], '32');
  assert.equal(args[args.indexOf('--entrypoint') + 1], 'ffprobe');
  assert.equal(args[args.indexOf('-v') + 1], `${path.dirname(path.resolve(maliciousPath))}:/media:ro`);
  assert.equal(args[args.length - 1], `/media/${injectionName}`);
  assert.throws(() => buildDockerProbeArgs(path.join(tempDir, 'bad\0file.mp4')), /Invalid media file path/);
});

test('SEC-REN-02: executeProbe passes argv array without shell and parses valid container JSON', async () => {
  const injectionFile = path.join(tempDir, 'probe-$(whoami);test.mp4');
  let capturedArgs: string[] = [];
  let hostCalled = false;

  const result = await executeProbe(injectionFile, {
    env: { NODE_ENV: 'production' },
    checkDocker: async () => ({ available: true, runtime: 'runc' }),
    runContainerProbe: async (args) => {
      capturedArgs = args;
      return {
        code: 0,
        stderr: '',
        stdout: JSON.stringify({
          format: { duration: '4.52' },
          streams: [
            { codec_type: 'video', codec_name: 'h264', width: 720, height: 1280 },
            { codec_type: 'audio', codec_name: 'aac' },
          ],
        }),
      };
    },
    hostProbe: async () => {
      hostCalled = true;
      throw new Error('host probe must not run');
    },
  });

  assert.equal(hostCalled, false);
  assert.equal(capturedArgs[0], 'run');
  assert.equal(capturedArgs[capturedArgs.indexOf('--entrypoint') + 1], 'ffprobe');
  assert.equal(capturedArgs[capturedArgs.length - 1], '/media/probe-$(whoami);test.mp4');
  assert.deepEqual(result, {
    duration: 4.52,
    width: 720,
    height: 1280,
    videoCodec: 'h264',
    audioCodec: 'aac',
  });
});

test('SEC-REN-02: executeProbe fails closed in production when Docker is absent or container probe fails', async () => {
  let hostFallbackCalled = false;

  await assert.rejects(
    () =>
      executeProbe(path.join(tempDir, 'sample.mp4'), {
        env: { NODE_ENV: 'production' },
        checkDocker: async () => ({ available: false, runtime: 'none', error: 'missing' }),
        hostProbe: async () => {
          hostFallbackCalled = true;
          return { duration: 1, width: 720, height: 1280, hasAudio: false, hasVideo: true, raw: '' };
        },
      }),
    /Sandbox isolation required: Docker container runtime unavailable/,
  );

  await assert.rejects(
    () =>
      executeProbe(path.join(tempDir, 'sample.mp4'), {
        env: { NODE_ENV: 'production' },
        checkDocker: async () => ({ available: true, runtime: 'runc' }),
        runContainerProbe: async () => ({ code: 125, stdout: '', stderr: 'image not found' }),
        hostProbe: async () => {
          hostFallbackCalled = true;
          return { duration: 1, width: 720, height: 1280, hasAudio: false, hasVideo: true, raw: '' };
        },
      }),
    /Sandbox isolation required: containerized media probe failed/,
  );

  assert.equal(hostFallbackCalled, false, 'Production must never fall back to unsandboxed host probeMedia');
});

test('SEC-REN-02: executeProbe still allows host fallback in test/development when Docker is absent', async () => {
  let hostCalled = false;
  const out = await executeProbe(path.join(tempDir, 'dev.mp4'), {
    env: { NODE_ENV: 'test' },
    checkDocker: async () => ({ available: false, runtime: 'none' }),
    hostProbe: async () => {
      hostCalled = true;
      return {
        duration: 2.5,
        width: 1080,
        height: 1920,
        videoCodec: 'h264',
        audioCodec: 'aac',
        hasAudio: true,
        hasVideo: true,
        raw: '',
      };
    },
  });

  assert.equal(hostCalled, true);
  assert.equal(out.duration, 2.5);
  assert.equal(out.width, 1080);
});

test('SEC-REN-02: resolveContainedStoragePath and worker/cleanup reject path traversal keys', async () => {
  assert.equal(resolveContainedStoragePath('storage/../../.env'), null);
  assert.equal(resolveContainedStoragePath('storage/../package.json'), null);
  assert.equal(resolveContainedStoragePath('/etc/passwd'), null);
  assert.equal(resolveContainedStoragePath('storage/assets/foo\0.mp4'), null);
  assert.equal(resolveContainedStoragePath('users/u1/file.mp4'), null);
  assert.ok(resolveContainedStoragePath('storage/assets/clean.mp4')?.startsWith(path.resolve(STORAGE_DIR)));

  // Seed a canary file outside STORAGE_DIR that an attacker references via traversal storage_key
  const canaryOutsideStorage = path.join(tempDir, 'canary-secret.txt');
  fs.writeFileSync(canaryOutsideStorage, 'do-not-delete', 'utf8');

  const userId = uid('usr');
  db.prepare(`INSERT INTO users (id, email, password_hash, display_name, role) VALUES (?, ?, 'hash', 'Canary', 'user')`)
    .run(userId, `canary-${crypto.randomBytes(4).toString('hex')}@example.test`);

  const staleTime = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const assetId = uid('ast');
  db.prepare(
    `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, duration, width, height, checksum, storage_key, status, scan_status, meta, created_at)
     VALUES (?, ?, 'other', 'evil.txt', 'evil.txt', 'text/plain', 'text/plain', 5, 0, 0, 0, 'chk', 'storage/../canary-secret.txt', 'ready', 'clean', '{}', ?)`,
  ).run(assetId, userId, staleTime);

  const deleted = await cleanOrphanAssets(24);
  assert.equal(deleted, 1);
  assert.equal(fs.existsSync(canaryOutsideStorage), true, 'Path traversal storage_key must never delete files outside STORAGE_DIR');
});

test('SEC-REN-02: processNextMediaProbeJob enforces production fail-closed & quarantine gate', async () => {
  const workerStorage = getStorageProvider('worker');
  const userId = uid('usr');
  db.prepare(`INSERT INTO users (id, email, password_hash, display_name, role) VALUES (?, ?, 'hash', 'Worker Sec', 'user')`)
    .run(userId, `worker-sec-${crypto.randomBytes(4).toString('hex')}@example.test`);

  const key = `users/${userId}/probe_prod_test.mp4`;
  await workerStorage.putObject(key, Buffer.from('000000206674797069736f6d', 'hex'), 'video/mp4');

  const assetId = uid('ast');
  db.prepare(
    `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, duration, width, height, checksum, storage_key, status, scan_status, meta, created_at)
     VALUES (?, ?, 'voiceover', 'vo.mp4', 'vo.mp4', 'video/mp4', 'video/mp4', 12, 0, 0, 0, 'chk', ?, 'processing', 'clean', '{}', ?)`,
  ).run(assetId, userId, key, now());

  const probeId = uid('mpj');
  db.prepare(
    `INSERT INTO media_probe_jobs (id, asset_id, user_id, kind, storage_key, status, attempts, max_attempts, created_at, updated_at)
     VALUES (?, ?, ?, 'voiceover', ?, 'queued', 0, 3, NOW(), NOW())`,
  ).run(probeId, assetId, userId, key);

  const processed = await processNextMediaProbeJob('sec-worker', {
    env: { ...process.env, NODE_ENV: 'production' },
    probeOptions: {
      checkDocker: async () => ({ available: false, runtime: 'none' }),
    },
  });
  assert.equal(processed, true);

  const jobRow = db.prepare('SELECT status, error FROM media_probe_jobs WHERE id = ?').get(probeId) as any;
  const assetRow = db.prepare('SELECT status FROM project_assets WHERE id = ?').get(assetId) as any;
  assert.equal(jobRow.status, 'failed');
  assert.match(jobRow.error, /Sandbox isolation required/);
  assert.equal(assetRow.status, 'rejected');

  // Unscanned/pending_scan asset must also be rejected when NODE_ENV === 'production'
  const assetPendingId = uid('ast');
  db.prepare(
    `INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, duration, width, height, checksum, storage_key, status, scan_status, meta, created_at)
     VALUES (?, ?, 'voiceover', 'pending.mp4', 'pending.mp4', 'video/mp4', 'video/mp4', 12, 0, 0, 0, 'chk', ?, 'processing', 'pending_scan', '{}', ?)`,
  ).run(assetPendingId, userId, key, now());
  const probePendingId = uid('mpj');
  db.prepare(
    `INSERT INTO media_probe_jobs (id, asset_id, user_id, kind, storage_key, status, attempts, max_attempts, created_at, updated_at)
     VALUES (?, ?, ?, 'voiceover', ?, 'queued', 0, 3, NOW(), NOW())`,
  ).run(probePendingId, assetPendingId, userId, key);

  const processedPending = await processNextMediaProbeJob('sec-worker', {
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.equal(processedPending, true);
  const pendingJob = db.prepare('SELECT status, error FROM media_probe_jobs WHERE id = ?').get(probePendingId) as any;
  assert.equal(pendingJob.status, 'failed');
  assert.match(pendingJob.error, /quarantine|security scan/i);
});

test('SEC-REN-02: buildHardenedDockerArgs rejects Tier-B script path traversal', () => {
  assert.throws(
    () =>
      buildHardenedDockerArgs(
        'framora-sandbox-test',
        {
          runId: 'run_1',
          styleId: 'sty_1',
          tier: 'B',
          adapterHash: 'a'.repeat(64),
          packageHash: 'b'.repeat(64),
          adapterDefinitionPath: '/tmp/adapter.json',
          inputSpecPath: '/tmp/spec.json',
          entrypoint: {
            scriptFile: '../../etc/passwd',
            runtime: 'python',
            args: [],
          },
        },
        { scratchDir: tempDir, outputDir: tempDir, readOnlyMountDir: tempDir },
        DEFAULT_SANDBOX_CONFIG,
      ),
    /Invalid Tier-B sandbox entrypoint path/,
  );
});
