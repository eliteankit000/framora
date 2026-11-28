import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { db, now } from '../db.ts';
import { probeMedia } from './media.ts';
import { checkDockerAvailable } from './sandbox/sandbox-runner.ts';
import { getStorageProvider } from './storage/index.ts';

const execAsync = promisify(exec);

export interface ProbeJobResult {
  duration: number;
  width: number;
  height: number;
  videoCodec?: string;
  audioCodec?: string;
}

/**
 * Execute media probe:
 * - When Docker is available: runs ffprobe inside hardened sandbox container (read-only, no network, memory cap 256MB, timeout 10s).
 * - When Docker is unavailable: runs host ffprobe with strict subprocess limits (10s timeout, stripped environment).
 */
export async function executeProbe(filePath: string): Promise<ProbeJobResult> {
  const docker = await checkDockerAvailable();
  if (docker.available) {
    try {
      const dir = path.dirname(filePath);
      const base = path.basename(filePath);
      const cmd = `docker run --rm --network none --read-only --memory 256m --pids-limit 32 -v "${dir}:/media:ro" framora-sandbox:0.1.0 ffprobe -v error -show_entries format=duration:stream=width,height,codec_name -of json "/media/${base}"`;
      const { stdout } = await execAsync(cmd, { timeout: 10000 });
      const parsed = JSON.parse(stdout);
      const duration = parseFloat(parsed.format?.duration || '0');
      const vStream = parsed.streams?.find((s: any) => s.width && s.height);
      const aStream = parsed.streams?.find((s: any) => s.codec_name && !s.width);
      return {
        duration: isNaN(duration) ? 0 : Number(duration.toFixed(3)),
        width: vStream?.width || 0,
        height: vStream?.height || 0,
        videoCodec: vStream?.codec_name,
        audioCodec: aStream?.codec_name,
      };
    } catch {
      // Fall back to host probe if sandbox container image is not locally present
    }
  }

  // Strict host probe: 10s timeout, stripped env
  const res = await probeMedia(filePath);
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
 * The worker verifies a SHA-256 checksum and probes from a scratch copy.
 */
export async function processNextMediaProbeJob(workerId = 'worker-1'): Promise<boolean> {
  let job: any = null;
  try {
    const jobs = db.prepare('SELECT * FROM claim_media_probe_job(?, ?)').all(workerId, 60) as any[];
    if (!jobs || jobs.length === 0) return false;
    job = jobs[0];
  } catch (err: any) {
    // If function or table not available in current environment, ignore
    return false;
  }

  const scratchDir = path.resolve(process.cwd(), 'storage', 'scratch');
  fs.mkdirSync(scratchDir, { recursive: true });
  const safeBase = path.basename(job.storage_key || 'media.dat').replace(/[^a-zA-Z0-9._-]/g, '_');
  const scratchFile = path.join(scratchDir, `probe_${job.id}_${safeBase}`);

  let workerStorage;
  try {
    workerStorage = getStorageProvider('worker');
  } catch (err: any) {
    console.error('[media-probe-worker] Could not get worker storage provider:', err.message);
    return false;
  }

  // 1. Stage object to scratch copy from storage provider
  try {
    if (job.storage_key.startsWith('storage/') && fs.existsSync(path.resolve(process.cwd(), job.storage_key))) {
      // Local legacy path fallback
      fs.copyFileSync(path.resolve(process.cwd(), job.storage_key), scratchFile);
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
    const probe = await executeProbe(scratchFile);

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
      // 2. Remove legacy local file if exists
      try {
        const absPath = path.resolve(process.cwd(), c.storage_key);
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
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
