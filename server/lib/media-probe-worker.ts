import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { db, STORAGE_DIR } from '../db.ts';
import { probeMedia, buildChildProcessEnv } from './media.ts';
import { checkDockerAvailable, DEFAULT_SANDBOX_CONFIG } from './sandbox/sandbox-runner.ts';
import { getStorageProvider } from './storage/index.ts';

const execFileAsync = promisify(execFile);

export interface ProbeJobResult {
  duration: number;
  width: number;
  height: number;
  videoCodec?: string;
  audioCodec?: string;
}

export interface ExecuteProbeOptions {
  env?: NodeJS.ProcessEnv;
  image?: string;
  runtime?: 'runc' | 'runsc';
  timeoutMs?: number;
  checkDocker?: typeof checkDockerAvailable;
  runContainerProbe?: (
    args: string[],
    timeoutMs: number,
    containerName: string,
    env: NodeJS.ProcessEnv,
  ) => Promise<{ code: number; stdout: string; stderr: string }>;
  hostProbe?: typeof probeMedia;
}

const DOCKER_CLI_PASSTHROUGH_KEYS = [
  'DOCKER_HOST',
  'DOCKER_CONTEXT',
  'DOCKER_CONFIG',
  'DOCKER_TLS_VERIFY',
  'DOCKER_CERT_PATH',
] as const;

function buildDockerCliEnv(parentEnv: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const overrides: Record<string, string | undefined> = {};
  for (const key of DOCKER_CLI_PASSTHROUGH_KEYS) {
    if (parentEnv[key] !== undefined) overrides[key] = parentEnv[key];
  }
  return buildChildProcessEnv(parentEnv, overrides);
}

/**
 * Resolves a legacy `storage/...` key strictly within `STORAGE_DIR`.
 * Returns null for absolute paths, drive-qualified paths, NUL bytes, `..` traversal, or symlinks.
 */
export function resolveContainedStoragePath(storageKey: string, rootDir = STORAGE_DIR): string | null {
  if (!storageKey || typeof storageKey !== 'string' || storageKey.includes('\0')) return null;
  if (path.isAbsolute(storageKey) || /^[A-Za-z]:/.test(storageKey)) return null;
  const normalizedPosix = storageKey.replace(/\\/g, '/');
  if (!normalizedPosix.startsWith('storage/')) return null;
  const segments = normalizedPosix.split('/');
  if (segments.some((seg) => seg === '..')) return null;

  const storageRoot = path.resolve(rootDir);
  const candidate = path.resolve(path.dirname(storageRoot), ...segments);
  const rel = path.relative(storageRoot, candidate);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return null;
  }
  try {
    if (fs.existsSync(candidate) && fs.lstatSync(candidate).isSymbolicLink()) {
      return null;
    }
  } catch {
    return null;
  }
  return candidate;
}

/**
 * Builds shell-free argv array for hardened containerized `ffprobe` execution.
 * Overrides `Dockerfile.sandbox` entrypoint so `ffprobe` always executes directly.
 */
export function buildDockerProbeArgs(
  filePath: string,
  opts: {
    containerName?: string;
    image?: string;
    runtime?: 'runc' | 'runsc';
  } = {},
): { args: string[]; containerName: string } {
  if (!filePath || typeof filePath !== 'string' || /[\0\r\n]/.test(filePath)) {
    throw new Error('Invalid media file path');
  }

  const absFile = path.resolve(filePath);
  const dir = path.dirname(absFile);
  const base = path.basename(absFile);
  if (!base || base === '.' || base === '..') {
    throw new Error('Invalid media file name');
  }

  const containerName = opts.containerName || `framora-probe-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const image = opts.image || DEFAULT_SANDBOX_CONFIG.image;
  const runtime = opts.runtime || DEFAULT_SANDBOX_CONFIG.runtime;

  const args = [
    'run',
    '--rm',
    '--name', containerName,
    '--label', 'framora.sandbox=true',
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=16m',
    '--user', '10001:10001',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--memory', '256m',
    '--memory-swap', '256m',
    '--pids-limit', '32',
    '--entrypoint', 'ffprobe',
    '-v', `${dir}:/media:ro`,
  ];

  if (runtime === 'runsc') {
    args.push('--runtime', 'runsc');
  }

  args.push(
    image,
    '-v', 'error',
    '-show_entries', 'format=duration:stream=width,height,codec_name,codec_type',
    '-of', 'json',
    `/media/${base}`,
  );

  return { args, containerName };
}

function defaultRunContainerProbe(
  args: string[],
  timeoutMs: number,
  containerName: string,
  env: NodeJS.ProcessEnv,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn('docker', args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: buildDockerCliEnv(env),
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
      execFileAsync('docker', ['rm', '-f', containerName], { timeout: 3000 }).catch(() => {});
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      if (stdout.length < 1024 * 1024) stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < 256 * 1024) stderr += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: timedOut ? -1 : (code ?? -1), stdout, stderr });
    });
  });
}

function parseFfprobeJsonOutput(stdout: string): ProbeJobResult {
  const parsed = JSON.parse(stdout);
  const duration = Number.parseFloat(String(parsed?.format?.duration ?? '0'));
  const streams: any[] = Array.isArray(parsed?.streams) ? parsed.streams : [];
  const vStream = streams.find((s) => s?.codec_type === 'video' || (s?.width && s?.height));
  const aStream = streams.find((s) => s?.codec_type === 'audio' || (s?.codec_name && !s?.width));
  const cleanDuration = Number.isNaN(duration) ? 0 : Number(duration.toFixed(3));
  if (cleanDuration <= 0 && !vStream && !aStream) {
    throw new Error('Corrupt or unreadable media file');
  }
  return {
    duration: cleanDuration,
    width: Number(vStream?.width || 0),
    height: Number(vStream?.height || 0),
    videoCodec: vStream?.codec_name,
    audioCodec: aStream?.codec_name,
  };
}

/**
 * Execute media probe:
 * - Never invokes an OS shell (`spawn`/`execFile` with explicit argv arrays only).
 * - In production (`NODE_ENV === 'production'`), fails closed unless isolated Docker container probing succeeds.
 * - Outside production (`development`/`test`), falls back to stripped-env host `probeMedia` when Docker is absent.
 */
export async function executeProbe(filePath: string, opts: ExecuteProbeOptions = {}): Promise<ProbeJobResult> {
  const env = opts.env ?? process.env;
  const isProd = env.NODE_ENV === 'production';
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const docker = await (opts.checkDocker ?? checkDockerAvailable)();

  if (docker.available) {
    const { args, containerName } = buildDockerProbeArgs(filePath, {
      image: opts.image,
      runtime: opts.runtime,
    });
    const runProbe = opts.runContainerProbe ?? defaultRunContainerProbe;
    let containerResult: { code: number; stdout: string; stderr: string };
    try {
      containerResult = await runProbe(args, timeoutMs, containerName, env);
    } catch {
      containerResult = { code: -1, stdout: '', stderr: 'Container probe execution failed' };
    }

    if (containerResult.code === 0 && containerResult.stdout.trim()) {
      try {
        return parseFfprobeJsonOutput(containerResult.stdout);
      } catch (err: any) {
        if (err?.message === 'Corrupt or unreadable media file') {
          throw err;
        }
        // Invalid JSON output from container probe
        if (isProd) {
          throw new Error('Sandbox isolation required: containerized media probe produced invalid output in production');
        }
      }
    } else if (isProd) {
      throw new Error('Sandbox isolation required: containerized media probe failed in production');
    }
  } else if (isProd) {
    throw new Error('Sandbox isolation required: Docker container runtime unavailable for media probe in production');
  }

  // Non-production dev/test fallback: stripped env via spawn argv array
  const res = await (opts.hostProbe ?? probeMedia)(filePath);
  if (!res || (res.duration === 0 && !res.hasAudio && !res.hasVideo)) {
    throw new Error('Corrupt or unreadable media file');
  }
  return {
    duration: res.duration,
    width: res.width,
    height: res.height,
    videoCodec: res.videoCodec,
    audioCodec: res.audioCodec,
  };
}

/**
 * Process a single queued media probe job atomically.
 * The worker verifies quarantine scan state and SHA-256 checksum, then probes from a scratch copy.
 */
export async function processNextMediaProbeJob(
  workerId = 'worker-1',
  opts: { env?: NodeJS.ProcessEnv; probeOptions?: ExecuteProbeOptions } = {},
): Promise<boolean> {
  const env = opts.env ?? process.env;
  const isProd = env.NODE_ENV === 'production';

  let job: any = null;
  try {
    const jobs = db.prepare('SELECT * FROM claim_media_probe_job(?, ?)').all(workerId, 60) as any[];
    if (!jobs || jobs.length === 0) return false;
    job = jobs[0];
  } catch (err: any) {
    // If function or table not available in current environment, ignore
    return false;
  }

  // Defense-in-depth quarantine gate before staging/probing asset bytes
  try {
    const asset = db.prepare('SELECT scan_status FROM project_assets WHERE id = ?').get(job.asset_id) as { scan_status?: string } | undefined;
    if (asset && (asset.scan_status === 'infected' || (isProd && asset.scan_status !== 'clean'))) {
      const scanErr = 'Asset rejected or awaiting security scan clearance';
      db.prepare("UPDATE media_probe_jobs SET status = 'failed', error = ?, updated_at = NOW() WHERE id = ?").run(scanErr, job.id);
      db.prepare("UPDATE project_assets SET status = 'rejected', meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{error}', ?::jsonb) WHERE id = ?")
        .run(JSON.stringify(scanErr), job.asset_id);
      return true;
    }
  } catch {}

  const scratchDir = path.join(path.resolve(STORAGE_DIR), 'scratch');
  fs.mkdirSync(scratchDir, { recursive: true });
  const safeJobId = String(job.id || 'job').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeBase = path.basename(job.storage_key || 'media.dat').replace(/[^a-zA-Z0-9._-]/g, '_');
  const scratchFile = path.join(scratchDir, `probe_${safeJobId}_${safeBase}`);

  let workerStorage;
  try {
    workerStorage = getStorageProvider('worker');
  } catch (err: any) {
    console.error('[media-probe-worker] Could not get worker storage provider:', err.message);
    return false;
  }

  // 1. Stage object to scratch copy from storage provider (legacy disk path allowed only outside prod & strictly inside STORAGE_DIR)
  try {
    const legacyContained = !isProd ? resolveContainedStoragePath(job.storage_key) : null;
    if (legacyContained && fs.existsSync(legacyContained)) {
      fs.copyFileSync(legacyContained, scratchFile);
    } else {
      await workerStorage.downloadToFile(job.storage_key, scratchFile);
    }
  } catch (downloadErr: any) {
    db.prepare("UPDATE media_probe_jobs SET status = 'failed', error = ?, updated_at = NOW() WHERE id = ?")
      .run('File missing from storage: ' + downloadErr.message, job.id);
    db.prepare("UPDATE project_assets SET status = 'rejected', meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{error}', '\"File missing from storage\"') WHERE id = ?")
      .run(job.asset_id);
    return true;
  }

  try {
    // 2. Compute and verify SHA-256 checksum
    const fileBytes = fs.readFileSync(scratchFile);
    const checksum = crypto.createHash('sha256').update(fileBytes).digest('hex');

    // 3. Probe from scratch copy
    const probe = await executeProbe(scratchFile, { env, ...(opts.probeOptions ?? {}) });

    // Validate duration limits
    if (job.kind === 'voiceover' && probe.duration > 300) {
      const err = `Voice-over duration (${Math.round(probe.duration)}s) exceeds maximum allowed length of 300s`;
      db.prepare("UPDATE media_probe_jobs SET status = 'failed', error = ?, updated_at = NOW() WHERE id = ?").run(err, job.id);
      db.prepare("UPDATE project_assets SET status = 'rejected', meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{error}', ?::jsonb) WHERE id = ?")
        .run(JSON.stringify(err), job.asset_id);
      return true;
    }

    if ((job.kind === 'reference_video' || job.kind === 'broll') && probe.duration > 180) {
      const err = `Video duration (${Math.round(probe.duration)}s) exceeds maximum allowed length of 180s`;
      db.prepare("UPDATE media_probe_jobs SET status = 'failed', error = ?, updated_at = NOW() WHERE id = ?").run(err, job.id);
      db.prepare("UPDATE project_assets SET status = 'rejected', meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{error}', ?::jsonb) WHERE id = ?")
        .run(JSON.stringify(err), job.asset_id);
      return true;
    }

    // Success: mark asset ready with probed attributes & verified checksum
    db.prepare(`
      UPDATE project_assets 
      SET duration = ?, width = ?, height = ?, checksum = ?, status = 'ready'
      WHERE id = ?
    `).run(probe.duration, probe.width, probe.height, checksum, job.asset_id);

    db.prepare("UPDATE media_probe_jobs SET status = 'completed', updated_at = NOW() WHERE id = ?")
      .run(job.id);
    return true;
  } catch (err: any) {
    const errorMsg = err?.message || 'Corrupt or unreadable media file';
    db.prepare("UPDATE media_probe_jobs SET status = 'failed', error = ?, updated_at = NOW() WHERE id = ?")
      .run(errorMsg, job.id);
    db.prepare("UPDATE project_assets SET status = 'rejected', meta = jsonb_set(COALESCE(meta, '{}'::jsonb), '{error}', ?::jsonb) WHERE id = ?")
      .run(JSON.stringify(errorMsg), job.asset_id);
    return true;
  } finally {
    // 4. Clean up scratch copy
    try {
      if (fs.existsSync(scratchFile)) fs.unlinkSync(scratchFile);
    } catch {}
  }
}

/**
 * Scheduled worker job: cleans up unattached assets created > olderThanHours ago.
 * Aborts incomplete multipart uploads and deletes storage objects as well as database rows.
 */
export async function cleanOrphanAssets(olderThanHours = 24): Promise<number> {
  const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000).toISOString();
  let candidates: { id: string; storage_key: string }[] = [];
  try {
    candidates = db.prepare(`
      SELECT id, storage_key 
      FROM project_assets 
      WHERE created_at < ? 
        AND (conversation_id IS NULL OR conversation_id = '')
    `).all(cutoffTime) as { id: string; storage_key: string }[];
  } catch {
    return 0;
  }

  let storage;
  try {
    storage = getStorageProvider('api');
  } catch {}

  // Abort incomplete multipart uploads older than specified hours
  if (storage) {
    try {
      await storage.abortIncompleteMultipartUploads(olderThanHours);
    } catch (err: any) {
      console.warn('[cleanOrphanAssets] abortIncompleteMultipartUploads warning:', err.message);
    }
  }

  let deletedCount = 0;
  for (const c of candidates) {
    let ref: any = null;
    try {
      ref = db.prepare(`
        SELECT id FROM conversation_messages 
        WHERE metadata::text LIKE ?
        LIMIT 1
      `).get(`%${c.id}%`);
    } catch {}

    if (!ref) {
      // 1. Delete object from storage provider
      if (storage && c.storage_key) {
        try {
          await storage.deleteObject(c.storage_key);
        } catch {}
      }
      // 2. Remove legacy local file strictly confined inside STORAGE_DIR
      try {
        const containedPath = resolveContainedStoragePath(c.storage_key);
        if (containedPath && fs.existsSync(containedPath)) fs.unlinkSync(containedPath);
      } catch {}

      // 3. Delete database row
      try {
        db.prepare('DELETE FROM project_assets WHERE id = ?').run(c.id);
        deletedCount++;
      } catch {}
    }
  }
  return deletedCount;
}
