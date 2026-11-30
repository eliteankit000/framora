import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TxClient } from './pg-pool.ts';
import {
  db,
  now,
  uid,
  STORAGE_DIR,
  trackUsageTx,
  withTransaction,
  withOptionalTransaction,
  logAuditTx,
} from '../db.ts';
import {
  ENGINE,
  planShots,
  alignWords,
  compileTimeline,
  renderShotFrames,
  renderStoryboardSheet,
  encodeVideo,
  mixAudio,
  masterVideo,
  runQualityChecks,
  type Episode,
  type StylePalette,
} from './engine.ts';
import { probeMedia } from './media.ts';
import { countText } from './text.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from './render-capability.ts';
import { processNextMediaProbeJob, cleanOrphanAssets, resolveContainedStoragePath } from './media-probe-worker.ts';
import { processNextReAnalysisJob } from './reverse-engineering/service.ts';
import { settleReservationTx, releaseReservationTx, expireStaleReservations } from './credits.ts';
import { authorizeRenderFromApprovedPlanTx, authorizeStoryboardRevisionTx } from './production-plans.ts';
import { assertStyleCanRenderTx } from './sandbox/sandbox-runner.ts';
import { hasIsolatedStyleVerificationTx, BUILTIN_STYLE_PRESET_IDS } from './style-verification.ts';
import { getStorageProvider } from './storage/index.ts';
import { enqueueRenderOutboxTx } from './render-outbox.ts';
import { detectR1SchemaCapabilities, type RendererContractV2, type RenderJobType } from './r1-db-contract.ts';
import { sha256Canonical, sha256Hex } from './canonical-hash.ts';
import { scrubSecrets } from './security/log-scrubber.ts';

export const JOB_STATES = [
  'draft',
  'queued',
  'validating',
  'preparing',
  'aligning',
  'planning',
  'storyboarding',
  'awaiting_review',
  'storyboard_ready',
  'rendering',
  'mixing',
  'mastering',
  'quality_checking',
  'uploading',
  'completed',
  'failed',
  'cancelled',
] as const;

export type JobState = (typeof JOB_STATES)[number];

const WORKER_ID = `worker_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;

export interface WorkerLeaseOptions {
  workerId?: string;
  leaseToken?: string;
  visibilityTimeoutSec?: number;
  engineOverrides?: {
    renderShotFrames?: typeof renderShotFrames;
    renderStoryboardSheet?: typeof renderStoryboardSheet;
  };
}

export async function addEventTx(
  tx: TxClient,
  jobId: string,
  type: string,
  message: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await tx.run(
    `INSERT INTO render_events (id, job_id, type, message, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [uid('evt'), jobId, type, scrubSecrets(message), JSON.stringify(metadata), now()],
  );
}

export function addEvent(jobId: string, type: string, message: string, metadata: Record<string, unknown> = {}) {
  db.prepare(`INSERT INTO render_events (id, job_id, type, message, metadata, created_at) VALUES (?,?,?,?,?,?)`)
    .run(uid('evt'), jobId, type, scrubSecrets(message), JSON.stringify(metadata), now());
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function paletteOf(style: any, profile?: any): StylePalette {
  const refColors = profile?.profile ? safeJsonParse<any>(profile.profile, null)?.palette : null;
  if (refColors && refColors.bg && refColors.ink && refColors.accent) {
    return {
      bg: refColors.bg,
      ink: refColors.ink,
      accent: refColors.accent,
      muted: refColors.muted ?? '#6B7280',
      surface: refColors.surface ?? '#FFFFFF',
    };
  }
  const cat = String(style?.category ?? '2d').toLowerCase();
  if (cat.includes('3d')) return { bg: '#F4F4F5', ink: '#18181B', accent: '#6D28D9', muted: '#71717A', surface: '#FFFFFF' };
  if (cat.includes('neon')) return { bg: '#FFFFFF', ink: '#0F172A', accent: '#2563EB', muted: '#64748B', surface: '#F8FAFC' };
  return { bg: '#FFFFFF', ink: '#111827', accent: '#4F46E5', muted: '#6B7280', surface: '#F9FAFB' };
}

interface JobCtx {
  job: Record<string, any>;
  video: Record<string, any>;
  project: Record<string, any>;
  script?: Record<string, any>;
  style?: Record<string, any>;
  profile?: Record<string, any>;
  voiceover?: Record<string, any>;
  jobType: RenderJobType;
  workspace: string;
}

async function resolveJobOwnerId(jobId: string): Promise<string | null> {
  const row = await withTransaction(
    { tenantId: null, userId: null, roleContext: 'admin', purpose: 'resolve_job_owner' },
    (tx) => tx.get<{ user_id: string }>(`SELECT user_id FROM render_jobs WHERE id = ?`, [jobId]),
  );
  return row?.user_id ?? null;
}

async function loadJobCtxTx(tx: TxClient, jobId: string): Promise<JobCtx> {
  const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [jobId]);
  if (!job) throw new Error('Job not found');
  const video = await tx.get<Record<string, any>>(`SELECT * FROM video_projects WHERE id = ?`, [job.video_project_id]);
  const project = await tx.get<Record<string, any>>(`SELECT * FROM projects WHERE id = ?`, [job.project_id]);
  const script = video?.script_id ? await tx.get<Record<string, any>>(`SELECT * FROM scripts WHERE id = ?`, [video.script_id]) : undefined;
  const style = video?.style_id ? await tx.get<Record<string, any>>(`SELECT * FROM animation_styles WHERE id = ?`, [video.style_id]) : undefined;
  const profile = video?.reference_profile_id
    ? await tx.get<Record<string, any>>(`SELECT * FROM reference_profiles WHERE id = ?`, [video.reference_profile_id])
    : undefined;
  const voiceover = video?.voiceover_asset_id
    ? await tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ?`, [video.voiceover_asset_id])
    : undefined;

  let jobType: RenderJobType = job.job_type === 'storyboard' ? 'storyboard' : 'render';
  if (!job.job_type) {
    const metaEvt = await tx.get<{ metadata: unknown }>(
      `SELECT metadata FROM render_events WHERE job_id = ? AND type = 'job_meta' ORDER BY created_at DESC LIMIT 1`,
      [job.id],
    );
    const meta = safeJsonParse<Record<string, any>>(metaEvt?.metadata, {});
    if (meta.jobType === 'storyboard') jobType = 'storyboard';
  }

  const workspace = job.workspace || fs.mkdtempSync(path.join(os.tmpdir(), `framora-job-${jobId}-`));
  fs.mkdirSync(workspace, { recursive: true });
  if (!job.workspace) {
    await tx.run(`UPDATE render_jobs SET workspace = ?, updated_at = NOW() WHERE id = ?`, [workspace, jobId]);
  }
  return { job, video: video!, project: project!, script, style, profile, voiceover, jobType, workspace };
}

/**
 * Worker preflight authorization gate (R1 + SEC-REN-03):
 * Runs in a short worker-pinned transaction before downloading assets or executing rendering.
 */
export async function assertWorkerCanExecuteJobTx(tx: TxClient, ctx: JobCtx): Promise<void> {
  const { job, video, project, style, voiceover, jobType } = ctx;
  if (!video) throw new Error('Video project missing');
  if (!project) throw new Error('Project missing');

  if (!job.plan_revision_id || !job.approved_plan_hash) {
    throw new Error('Plan approval required: render job is missing bound plan_revision_id or approved_plan_hash');
  }

  let authorizedRev: Record<string, any>;
  if (jobType === 'storyboard') {
    const authSb = await authorizeStoryboardRevisionTx(tx, {
      projectId: project.id,
      userId: job.user_id,
      planRevisionId: job.plan_revision_id,
      planHash: job.approved_plan_hash,
    });
    authorizedRev = authSb.revision;
  } else {
    const authRender = await authorizeRenderFromApprovedPlanTx(tx, {
      projectId: project.id,
      userId: job.user_id,
      planRevisionId: job.plan_revision_id,
      planHash: job.approved_plan_hash,
    });
    authorizedRev = authRender.revision;
  }

  if (
    (authorizedRev.source_script_id ?? null) !== (video.script_id ?? null) ||
    (authorizedRev.style_id ?? null) !== (video.style_id ?? null) ||
    (authorizedRev.reference_profile_id ?? null) !== (video.reference_profile_id ?? null) ||
    (authorizedRev.voiceover_asset_id ?? null) !== (video.voiceover_asset_id ?? null) ||
    authorizedRev.aspect_ratio !== video.aspect_ratio ||
    authorizedRev.resolution !== video.resolution
  ) {
    throw new Error('Video project setup no longer matches the approved plan revision');
  }

  const presetStyleId = String(video.style_id ?? '');
  if (!BUILTIN_STYLE_PRESET_IDS.has(presetStyleId)) {
    if (!style || style.deleted_at) {
      throw new Error('Select a published animation style');
    }
    const usesAdapterContract = Boolean(
      style.current_adapter_id ||
        style.current_adapter_hash ||
        style.skill_package_id ||
        style.skill_id ||
        style.verified_adapter_hash,
    );
    if (usesAdapterContract) {
      if (style.status !== 'PUBLISHED') {
        throw new Error('Selected style is not published for rendering');
      }
      const check = await assertStyleCanRenderTx(tx, style.id, String(style.current_adapter_hash ?? ''));
      if (!check.ok) {
        throw new Error(check.reason ?? 'Style package/adapter verification failed');
      }
    } else {
      const stylePublished =
        style.status === 'published' ||
        (style.status === 'PUBLISHED' && (style.published === true || style.published === 1));
      if (!stylePublished) {
        throw new Error('Selected style is not published for rendering');
      }
      const hasIsolated = await hasIsolatedStyleVerificationTx(tx, style.id);
      if (!hasIsolated) {
        throw new Error('Selected style has not passed isolated verification');
      }
    }
  }

  if (voiceover) {
    if (voiceover.user_id !== job.user_id) {
      throw new Error('Voiceover asset ownership mismatch');
    }
    if (voiceover.status === 'quarantine' || voiceover.status === 'rejected') {
      throw new Error('Voiceover asset is quarantined or rejected and cannot be rendered');
    }
    if (voiceover.scan_status !== 'clean') {
      throw new Error('Voiceover asset has not passed security scanning');
    }
  }
}

export async function resolveWorkerVoiceoverPath(voiceover: Record<string, any>, workspace: string): Promise<string> {
  if (voiceover.scan_status !== 'clean') {
    throw new Error('Voiceover asset has not passed security scanning');
  }
  if (voiceover.status === 'quarantine' || voiceover.status === 'rejected') {
    throw new Error('Voiceover asset is quarantined or rejected and cannot be rendered');
  }

  const rawKey = String(voiceover.storage_key || '');
  if (!rawKey || rawKey.includes('\0') || rawKey.includes('..') || path.isAbsolute(rawKey)) {
    throw new Error('Invalid voiceover storage key');
  }

  const targetPath = path.join(workspace, `voiceover_${path.basename(rawKey).replace(/[^a-zA-Z0-9._-]/g, '_') || 'audio.bin'}`);
  const storage = getStorageProvider('worker');

  try {
    await storage.downloadToFile(rawKey, targetPath);
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
      return targetPath;
    }
  } catch {
    // Allow strictly contained project storage fallback in local dev/test only.
  }

  const contained = resolveContainedStoragePath(rawKey, STORAGE_DIR);
  if (contained && fs.existsSync(contained)) {
    fs.copyFileSync(contained, targetPath);
    return targetPath;
  }

  throw new Error('Voiceover asset file is missing from object storage');
}

async function renewLeaseAndCheckActive(
  userId: string,
  jobId: string,
  lease?: WorkerLeaseOptions,
): Promise<boolean> {
  return withTransaction(
    { tenantId: userId, userId, roleContext: 'worker', purpose: 'renew_render_lease' },
    async (tx) => {
      const row = await tx.get<{ status: string; claimed_by: string | null; lease_token?: string | null }>(
        `SELECT status, claimed_by FROM render_jobs WHERE id = ?`,
        [jobId],
      );
      if (!row || ['cancelled', 'failed', 'completed', 'storyboard_ready'].includes(row.status)) {
        return false;
      }
      if (lease?.workerId && row.claimed_by && row.claimed_by !== lease.workerId) {
        return false;
      }
      const caps = await detectR1SchemaCapabilities(tx);
      if (caps.hasRenewLeaseRpc && lease?.workerId && lease?.leaseToken) {
        const res = await tx.get<{ renew_render_job_lease: boolean }>(
          `SELECT renew_render_job_lease(?, ?, ?, ?)`,
          [jobId, lease.workerId, lease.leaseToken, lease.visibilityTimeoutSec ?? 300],
        );
        return Boolean(res?.renew_render_job_lease);
      }
      await tx.run(`UPDATE render_jobs SET claimed_at = NOW(), updated_at = NOW() WHERE id = ?`, [jobId]);
      return true;
    },
  );
}

async function setJobStatePinned(
  userId: string,
  jobId: string,
  status: JobState,
  extraFields: { progress?: number; startedAt?: boolean; finishedAt?: boolean; errorUser?: string | null; errorAdmin?: string | null; cacheHits?: number; cacheMisses?: number } = {},
) {
  const PROGRESS_BY_STATE: Record<JobState, number> = {
    draft: 0,
    queued: 5,
    validating: 10,
    preparing: 18,
    aligning: 25,
    planning: 34,
    storyboarding: 42,
    awaiting_review: 50,
    storyboard_ready: 100,
    rendering: 64,
    mixing: 76,
    mastering: 84,
    quality_checking: 92,
    uploading: 96,
    completed: 100,
    failed: 0,
    cancelled: 0,
  };
  await withTransaction(
    { tenantId: userId, userId, roleContext: 'worker', purpose: `job_state_${status}` },
    async (tx) => {
      const sets: string[] = [`status = ?`, `progress = ?`, `updated_at = NOW()`];
      const vals: unknown[] = [status, extraFields.progress ?? PROGRESS_BY_STATE[status] ?? 0];
      if (extraFields.startedAt) sets.push(`started_at = COALESCE(started_at, NOW())`);
      if (extraFields.finishedAt) sets.push(`finished_at = COALESCE(finished_at, NOW())`);
      if (extraFields.errorUser !== undefined) {
        sets.push(`error_user = ?`);
        vals.push(extraFields.errorUser);
      }
      if (extraFields.errorAdmin !== undefined) {
        sets.push(`error_admin = ?`);
        vals.push(extraFields.errorAdmin ? scrubSecrets(extraFields.errorAdmin) : null);
      }
      if (extraFields.cacheHits !== undefined) {
        sets.push(`cache_hits = ?`);
        vals.push(extraFields.cacheHits);
      }
      if (extraFields.cacheMisses !== undefined) {
        sets.push(`cache_misses = ?`);
        vals.push(extraFields.cacheMisses);
      }
      vals.push(jobId);
      await tx.run(`UPDATE render_jobs SET ${sets.join(', ')} WHERE id = ?`, vals);
    },
  );
}

async function failJobSafely(userId: string, jobId: string, err: any, reservationId?: string | null) {
  console.error('[failJobSafely] Job failed:', jobId, err);
  const msg = scrubSecrets(String(err?.message ?? err ?? 'Render execution failed'));
  await withTransaction(
    { tenantId: userId, userId, roleContext: 'worker', purpose: 'fail_render_job' },
    async (tx) => {
      if (reservationId) {
        const resRow = await tx.get<{ status: string }>(
          `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
          [reservationId, userId],
        );
        if (resRow?.status === 'reserved') {
          await releaseReservationTx(tx, {
            reservationId,
            userId,
            idempotencyKey: `job-fail:${jobId}`,
          });
        }
      }
      await tx.run(
        `UPDATE render_jobs
         SET status = 'failed', finished_at = NOW(), error_user = ?, error_admin = ?, updated_at = NOW()
         WHERE id = ? AND status NOT IN ('completed', 'cancelled')`,
        [msg, scrubSecrets(err?.stack ?? msg), jobId],
      );
      await addEventTx(tx, jobId, 'error', msg);
    },
  );
}

export async function runToStoryboard(jobId: string, lease?: WorkerLeaseOptions): Promise<void> {
  const ownerId = await resolveJobOwnerId(jobId);
  if (!ownerId) throw new Error('Render job not found');

  let reservationId: string | null = null;
  try {
    // Phase 1 Tx: preflight authorization & snapshot loading (short transaction)
    const ctx = await withTransaction(
      { tenantId: ownerId, userId: ownerId, roleContext: 'worker', purpose: 'storyboard_preflight' },
      async (tx) => {
        const loaded = await loadJobCtxTx(tx, jobId);
        reservationId = loaded.job.credit_reservation_id ?? null;
        if (['cancelled', 'completed', 'storyboard_ready', 'failed'].includes(loaded.job.status)) {
          throw new Error(`Job cannot execute in terminal status '${loaded.job.status}'`);
        }
        await assertWorkerCanExecuteJobTx(tx, loaded);
        if (!loaded.script || !countText(loaded.script.content).words) {
          throw new Error('Script is empty');
        }
        await tx.run(`UPDATE render_jobs SET status = 'validating', progress = 10, started_at = COALESCE(started_at, NOW()), updated_at = NOW() WHERE id = ?`, [jobId]);
        await addEventTx(tx, jobId, 'step', 'Storyboard preflight authorization passed', { engine: ENGINE.engineId });
        return loaded;
      },
    );

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'preparing');

    // Phase 2 (NO open DB transaction): download voiceover, probe, plan timeline, render PNG storyboard, upload
    let voDuration = 0;
    let timingSource: 'voiceover' | 'estimated' = 'estimated';
    if (ctx.voiceover) {
      const voPath = await resolveWorkerVoiceoverPath(ctx.voiceover, ctx.workspace);
      const probe = await probeMedia(voPath);
      voDuration = probe.duration;
      timingSource = 'voiceover';
    }

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'planning');

    const [w, h] = String(ctx.video.resolution ?? '720x1280').split('x').map(Number);
    const effectiveStyle = ctx.style ?? { id: ctx.video.style_id ?? 'auto', name: ctx.video.style_id ?? 'Auto', version: 1, category: '2d' };
    const profileJson = ctx.profile ? safeJsonParse<any>(ctx.profile.profile, {}) : null;
    const episode: Episode = {
      engine: ENGINE.engineId,
      projectId: ctx.project.id,
      title: String(ctx.project.title || ctx.project.name || 'Untitled'),
      language: String(ctx.script?.language || 'en'),
      format: String(ctx.project.format || 'short'),
      aspectRatio: ctx.video.aspect_ratio,
      width: w || 720,
      height: h || 1280,
      fps: 30,
      style: {
        id: effectiveStyle.id,
        name: effectiveStyle.name,
        version: Number(effectiveStyle.version ?? 1),
        palette: paletteOf(effectiveStyle, ctx.profile),
      },
      referenceProfile: ctx.profile
        ? {
            id: ctx.profile.id,
            name: ctx.profile.name,
            palette: Array.isArray(profileJson?.palette) ? profileJson.palette : Object.values(profileJson?.palette ?? {}).filter((v): v is string => typeof v === 'string'),
            pacing: String(profileJson?.pacing ?? 'balanced'),
          }
        : null,
      audio: {
        voiceoverAssetId: ctx.voiceover?.id ?? null,
        duration: voDuration,
        timingSource,
      },
      shots: [],
      script: ctx.script!.content,
    };

    const plan = planShots(ctx.script!.content, {
      maxShots: 12,
      aspectRatio: ctx.video.aspect_ratio,
      styleId: effectiveStyle.id,
      styleVersion: Number(effectiveStyle.version ?? 1),
      totalDuration: voDuration,
    });
    const timeline = compileTimeline({ ...episode, shots: [] }, plan);
    const words = alignWords(ctx.script!.content, timeline.totalDuration, timingSource);

    fs.mkdirSync(ctx.workspace, { recursive: true });
    fs.writeFileSync(path.join(ctx.workspace, 'episode.json'), JSON.stringify({ ...episode, shots: plan }, null, 2));
    fs.writeFileSync(path.join(ctx.workspace, 'timeline.json'), JSON.stringify(timeline, null, 2));
    fs.writeFileSync(path.join(ctx.workspace, 'words.json'), JSON.stringify(words, null, 2));

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'storyboarding');

    const framesDir = path.join(ctx.workspace, 'frames');
    const cacheDir = path.join(STORAGE_DIR, 'cache', 'shots');
    const execRenderShots = lease?.engineOverrides?.renderShotFrames ?? renderShotFrames;
    const execRenderStoryboard = lease?.engineOverrides?.renderStoryboardSheet ?? renderStoryboardSheet;
    const { hits, misses } = await execRenderShots(timeline, episode, framesDir, cacheDir);

    const nextRound = Number(ctx.video.storyboard_round ?? 0) + 1;
    const sbLocalPath = path.join(ctx.workspace, `storyboard-r${nextRound}.png`);
    await execRenderStoryboard(framesDir, sbLocalPath, `${ctx.project.name} · Round ${nextRound}`);
    const sbBuf = fs.readFileSync(sbLocalPath);
    const storyboardChecksum = sha256Hex(sbBuf);
    const timelineChecksum = sha256Canonical(timeline);
    const rendererContract: RendererContractV2 = {
      rendererVersion: ENGINE.engineId,
      fpsRational: { num: episode.fps, den: 1 },
      width: episode.width,
      height: episode.height,
      aspectRatio: episode.aspectRatio,
    };

    const storyboardKey = `storyboards/${ownerId}/${jobId}/r${nextRound}.png`;
    await getStorageProvider('worker').putObject(storyboardKey, sbBuf, 'image/png');

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;

    // Phase 3 Tx: persist storyboard artifact metadata + video timeline + settle storyboard credit hold (if any)
    await withTransaction(
      { tenantId: ownerId, userId: ownerId, roleContext: 'worker', purpose: 'storyboard_commit' },
      async (tx) => {
        const current = await tx.get<{ status: string }>(`SELECT status FROM render_jobs WHERE id = ? FOR UPDATE`, [jobId]);
        if (!current || current.status === 'cancelled') return;

        await tx.run(
          `UPDATE video_projects
           SET episode_json = ?, timeline_json = ?, words_json = ?, storyboard_round = ?, status = 'storyboard_ready', updated_at = NOW()
           WHERE id = ? AND user_id = ?`,
          [
            JSON.stringify({ ...episode, shots: plan }),
            JSON.stringify(timeline),
            JSON.stringify(words),
            nextRound,
            ctx.video.id,
            ownerId,
          ],
        );

        await tx.run(
          `INSERT INTO render_outputs (id, job_id, storage_key, size, duration, width, height, codec, qa_report, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'png', ?, NOW())`,
          [
            uid('out'),
            jobId,
            storyboardKey,
            sbBuf.length,
            timeline.totalDuration,
            episode.width,
            episode.height,
            JSON.stringify({
              type: 'storyboard',
              pass: true,
              passed: true,
              storyboardChecksum,
              timelineChecksum,
              rendererContract,
              sourceRevisionId: ctx.job.plan_revision_id,
              shotCount: plan.length,
            }),
          ],
        );

        if (reservationId) {
          const resRow = await tx.get<{ status: string }>(
            `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
            [reservationId, ownerId],
          );
          if (resRow?.status === 'reserved') {
            await settleReservationTx(tx, {
              reservationId,
              userId: ownerId,
              idempotencyKey: `sb-settle:${jobId}`,
            });
          }
        }

        await tx.run(
          `UPDATE render_jobs
           SET status = 'storyboard_ready', progress = 100, cache_hits = ?, cache_misses = ?, finished_at = NOW(), updated_at = NOW()
           WHERE id = ?`,
          [hits.length, misses.length, jobId],
        );

        await addEventTx(tx, jobId, 'step', `Storyboard ready (${plan.length} shots, ${hits.length} cached)`, {
          storyboardKey,
          storyboardChecksum,
          timelineChecksum,
        });
      },
    );
  } catch (err) {
    await failJobSafely(ownerId, jobId, err, reservationId);
  }
}

export async function runToCompletion(jobId: string, lease?: WorkerLeaseOptions): Promise<void> {
  const ownerId = await resolveJobOwnerId(jobId);
  if (!ownerId) throw new Error('Render job not found');

  let reservationId: string | null = null;
  try {
    // Phase 1 Tx: preflight authorization & metadata load
    const ctx = await withTransaction(
      { tenantId: ownerId, userId: ownerId, roleContext: 'worker', purpose: 'render_preflight' },
      async (tx) => {
        const loaded = await loadJobCtxTx(tx, jobId);
        reservationId = loaded.job.credit_reservation_id ?? null;
        if (['cancelled', 'completed', 'failed'].includes(loaded.job.status)) {
          throw new Error(`Job cannot execute in terminal status '${loaded.job.status}'`);
        }
        await assertWorkerCanExecuteJobTx(tx, loaded);
        await tx.run(
          `UPDATE render_jobs SET status = 'rendering', progress = 60, started_at = COALESCE(started_at, NOW()), updated_at = NOW() WHERE id = ?`,
          [jobId],
        );
        await addEventTx(tx, jobId, 'step', 'Worker preflight authorization passed');
        return loaded;
      },
    );

    // Phase 2 (NO open DB transaction): reconstruct or load episode/timeline, encode, mix, master, QA, upload
    const epPath = path.join(ctx.workspace, 'episode.json');
    const tlPath = path.join(ctx.workspace, 'timeline.json');
    let episode: Episode;
    let timeline: ReturnType<typeof compileTimeline>;

    if (fs.existsSync(epPath) && fs.existsSync(tlPath)) {
      episode = JSON.parse(fs.readFileSync(epPath, 'utf8')) as Episode;
      timeline = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
    } else if (ctx.video.episode_json && ctx.video.timeline_json) {
      episode = safeJsonParse<Episode>(ctx.video.episode_json, null as any);
      timeline = safeJsonParse<ReturnType<typeof compileTimeline>>(ctx.video.timeline_json, null as any);
    } else {
      if (!ctx.script) throw new Error('Script missing for render reconstruction');
      const [w, h] = String(ctx.video.resolution ?? '720x1280').split('x').map(Number);
      const effectiveStyle = ctx.style ?? { id: ctx.video.style_id ?? 'auto', name: ctx.video.style_id ?? 'Auto', version: 1, category: '2d' };
      const profileJson = ctx.profile ? safeJsonParse<any>(ctx.profile.profile, {}) : null;
      episode = {
        engine: ENGINE.engineId,
        projectId: ctx.project.id,
        title: String(ctx.project.title || ctx.project.name || 'Untitled'),
        language: String(ctx.script?.language || 'en'),
        format: String(ctx.project.format || 'short'),
        aspectRatio: ctx.video.aspect_ratio,
        width: w || 720,
        height: h || 1280,
        fps: 30,
        style: {
          id: effectiveStyle.id,
          name: effectiveStyle.name,
          version: Number(effectiveStyle.version ?? 1),
          palette: paletteOf(effectiveStyle, ctx.profile),
        },
        referenceProfile: ctx.profile
          ? {
              id: ctx.profile.id,
              name: ctx.profile.name,
              palette: Array.isArray(profileJson?.palette) ? profileJson.palette : Object.values(profileJson?.palette ?? {}).filter((v): v is string => typeof v === 'string'),
              pacing: String(profileJson?.pacing ?? 'balanced'),
            }
          : null,
        audio: {
          voiceoverAssetId: ctx.voiceover?.id ?? null,
          duration: 0,
          timingSource: 'estimated',
        },
        shots: [],
        script: ctx.script.content,
      };
      const plan = planShots(ctx.script.content, {
        maxShots: 12,
        aspectRatio: ctx.video.aspect_ratio,
        styleId: effectiveStyle.id,
        styleVersion: Number(effectiveStyle.version ?? 1),
        totalDuration: 0,
      });
      timeline = compileTimeline({ ...episode, shots: [] }, plan);
    }

    const framesDir = path.join(ctx.workspace, 'frames');
    const cacheDir = path.join(STORAGE_DIR, 'cache', 'shots');
    if (!fs.existsSync(framesDir) || fs.readdirSync(framesDir).length === 0) {
      await renderShotFrames(timeline, episode, framesDir, cacheDir);
    }

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;

    const voiceoverAbs = ctx.voiceover ? await resolveWorkerVoiceoverPath(ctx.voiceover, ctx.workspace) : null;
    const silent = path.join(ctx.workspace, 'silent.mp4');
    await encodeVideo(framesDir, timeline, null, silent);

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'mixing');
    const mixed = path.join(ctx.workspace, 'mixed.mp4');
    await mixAudio(silent, voiceoverAbs, mixed, timeline.totalDuration);

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'mastering');
    const finalPath = path.join(ctx.workspace, 'final.mp4');
    await masterVideo(mixed, finalPath);

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'quality_checking');
    const qa = await runQualityChecks(finalPath, {
      width: episode.width,
      height: episode.height,
      minDuration: timeline.totalDuration,
    });
    if (!qa.pass || qa.passed === false) {
      throw new Error(
        `Quality assurance failed: ${qa.checks.filter((c) => !c.pass).map((c) => `${c.key}: ${c.detail}`).join('; ')}`,
      );
    }

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;
    await setJobStatePinned(ownerId, jobId, 'uploading');

    const storageKey = `renders/${ownerId}/${jobId}/final.mp4`;
    await getStorageProvider('worker').uploadFromFile(storageKey, finalPath, 'video/mp4');
    const finalSize = fs.statSync(finalPath).size;

    if (!(await renewLeaseAndCheckActive(ownerId, jobId, lease))) return;

    // Phase 3 Tx: write render_outputs, settle credits atomically, mark job completed
    await withTransaction(
      { tenantId: ownerId, userId: ownerId, roleContext: 'worker', purpose: 'render_commit' },
      async (tx) => {
        const current = await tx.get<{ status: string }>(`SELECT status FROM render_jobs WHERE id = ? FOR UPDATE`, [jobId]);
        if (!current || current.status === 'cancelled') return;

        await tx.run(
          `INSERT INTO render_outputs (id, job_id, storage_key, size, duration, width, height, codec, qa_report, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            uid('out'),
            jobId,
            storageKey,
            finalSize,
            qa.file.durationSec,
            qa.file.width,
            qa.file.height,
            qa.file.codec,
            JSON.stringify(qa),
          ],
        );

        if (reservationId) {
          const resRow = await tx.get<{ status: string; reserved_credits: number }>(
            `SELECT status, reserved_credits FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
            [reservationId, ownerId],
          );
          if (resRow?.status === 'reserved') {
            await settleReservationTx(tx, {
              reservationId,
              userId: ownerId,
              idempotencyKey: `settle:${jobId}`,
            });
          }
        }

        await tx.run(
          `UPDATE video_projects SET status = 'completed', updated_at = NOW() WHERE id = ? AND user_id = ?`,
          [ctx.video.id, ownerId],
        );
        await trackUsageTx(tx, ownerId, 'render_seconds', qa.file.durationSec, 'seconds', 0, {
          jobId,
          resolution: `${qa.file.width}x${qa.file.height}`,
        });
        await tx.run(
          `UPDATE render_jobs SET status = 'completed', progress = 100, finished_at = NOW(), updated_at = NOW() WHERE id = ?`,
          [jobId],
        );
        await addEventTx(tx, jobId, 'step', `Render completed & uploaded (${(finalSize / (1024 * 1024)).toFixed(2)} MiB)`, {
          storageKey,
          qaPass: qa.pass,
        });
        await logAuditTx(tx, ownerId, null, 'render.job_completed', 'render_job', jobId, {
          storageKey,
          durationSec: qa.file.durationSec,
        });
      },
    );
  } catch (err) {
    await failJobSafely(ownerId, jobId, err, reservationId);
  }
}

export async function claimRenderJobById(
  jobId: string,
  workerId = WORKER_ID,
  leaseToken = uid('lease'),
  visibilityTimeoutSec = 300,
): Promise<Record<string, any> | undefined> {
  return withTransaction(
    { tenantId: null, userId: null, roleContext: 'worker', purpose: 'claim_render_job_by_id' },
    async (tx) => {
      const caps = await detectR1SchemaCapabilities(tx);
      if (caps.hasClaimByIdRpc) {
        return tx.get<Record<string, any>>(
          `SELECT * FROM claim_render_job_by_id(?, ?, ?, ?)`,
          [jobId, workerId, leaseToken, visibilityTimeoutSec],
        );
      }

      const vJob = await tx.get<Record<string, any>>(
        `SELECT * FROM render_jobs
         WHERE id = ?
           AND dead_lettered_at IS NULL
           AND (
             (status = 'queued' AND (claimed_at IS NULL OR claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))
             OR (
               status IN ('validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading')
               AND claimed_at IS NOT NULL
               AND claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()
             )
           )
         FOR UPDATE SKIP LOCKED`,
        [jobId],
      );
      if (!vJob) return undefined;

      if (vJob.status !== 'queued') {
        if (Number(vJob.retry_count ?? 0) >= Number(vJob.max_retries ?? 3)) {
          await tx.run(
            `UPDATE render_jobs
             SET status = 'failed', dead_lettered_at = NOW(), finished_at = COALESCE(finished_at, NOW()),
                 error_user = 'Job exceeded maximum retry attempts',
                 error_admin = 'Visibility timeout exceeded max_retries', updated_at = NOW()
             WHERE id = ?`,
            [vJob.id],
          );
          if (vJob.credit_reservation_id) {
            await releaseReservationTx(tx, {
              reservationId: vJob.credit_reservation_id,
              userId: vJob.user_id,
              idempotencyKey: `dlq:${vJob.id}`,
            });
          }
          await addEventTx(tx, vJob.id, 'error', 'Job dead-lettered after exceeding maximum retries');
          return undefined;
        }
        vJob.retry_count = Number(vJob.retry_count ?? 0) + 1;
      }

      await tx.run(
        `UPDATE render_jobs
         SET claimed_at = NOW(), claimed_by = ?, visibility_timeout_sec = ?, retry_count = ?, attempts = attempts + 1, updated_at = NOW()
         WHERE id = ?`,
        [workerId, visibilityTimeoutSec, vJob.retry_count ?? 0, vJob.id],
      );
      return tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [vJob.id]);
    },
  );
}

export async function processBullMqRenderJob(
  jobId: string,
  opts: WorkerLeaseOptions = {},
): Promise<{ claimed: boolean; jobType?: RenderJobType; finalStatus?: string }> {
  const workerId = opts.workerId ?? WORKER_ID;
  const leaseToken = opts.leaseToken ?? uid('lease');
  const claimed = await claimRenderJobById(jobId, workerId, leaseToken, opts.visibilityTimeoutSec ?? 300);
  if (!claimed) {
    return { claimed: false };
  }

  let jobType: RenderJobType = claimed.job_type === 'storyboard' ? 'storyboard' : 'render';
  if (!claimed.job_type) {
    const ownerId = claimed.user_id;
    const evt = await withTransaction(
      { tenantId: ownerId, userId: ownerId, roleContext: 'worker', purpose: 'inspect_job_type' },
      (tx) => tx.get<{ metadata: unknown }>(`SELECT metadata FROM render_events WHERE job_id = ? AND type = 'job_meta' ORDER BY created_at DESC LIMIT 1`, [jobId]),
    );
    const meta = safeJsonParse<Record<string, any>>(evt?.metadata, {});
    if (meta.jobType === 'storyboard') jobType = 'storyboard';
  }

  if (jobType === 'storyboard') {
    await runToStoryboard(jobId, { workerId, leaseToken, visibilityTimeoutSec: opts.visibilityTimeoutSec ?? 300, engineOverrides: opts.engineOverrides });
  } else {
    await runToCompletion(jobId, { workerId, leaseToken, visibilityTimeoutSec: opts.visibilityTimeoutSec ?? 300, engineOverrides: opts.engineOverrides });
  }

  const after = await withTransaction(
    { tenantId: claimed.user_id, userId: claimed.user_id, roleContext: 'worker', purpose: 'read_job_final_status' },
    (tx) => tx.get<{ status: string }>(`SELECT status FROM render_jobs WHERE id = ?`, [jobId]),
  );
  return { claimed: true, jobType, finalStatus: after?.status };
}

export async function runCreditRecoverySweep(): Promise<number> {
  return expireStaleReservations();
}

export function startCreditRecoveryLoop(intervalMs = 60_000): () => void {
  const timer = setInterval(() => {
    void runCreditRecoverySweep().catch((err: any) => {
      console.warn('[worker] credit recovery sweep error:', scrubSecrets(err?.message ?? String(err)));
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return () => clearInterval(timer);
}

export async function claimJobForWorker(workerId = WORKER_ID, visibilityTimeoutSec = 300): Promise<Record<string, any> | undefined> {
  return withTransaction(
    { tenantId: null, userId: null, roleContext: 'worker', purpose: 'claim_next_render_job' },
    (tx) => tx.get<Record<string, any>>(`SELECT * FROM claim_render_job(?, ?)`, [workerId, visibilityTimeoutSec]),
  );
}

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    await processNextMediaProbeJob().catch(() => {});
    await processNextReAnalysisJob(WORKER_ID).catch(() => {});
    if (Math.random() < 0.05) {
      await cleanOrphanAssets().catch(() => {});
    }
    if (!CLOUD_RENDER_WORKER_CONFIGURED) return;

    const job = await claimJobForWorker();
    if (job) {
      await processBullMqRenderJob(job.id, { workerId: WORKER_ID });
    }
  } catch (err: any) {
    console.error('[worker]', scrubSecrets(err?.message ?? String(err)));
  } finally {
    running = false;
  }
}

export function startWorker(intervalMs = 900) {
  if (timer) return;
  timer = setInterval(tick, intervalMs);
}

export function stopWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export async function enqueueJobTx(
  tx: TxClient,
  input: {
    videoProjectId: string;
    projectId: string;
    userId: string;
    idempotencyKey?: string;
    planId?: string;
    planRevisionId?: string;
    planApprovalId?: string;
    approvedPlanHash?: string;
    creditReservationId?: string;
    jobType?: RenderJobType;
    requestFingerprint?: string;
    storyboardJobId?: string;
    retriedFromJobId?: string;
  },
): Promise<{ jobId: string; outboxId: string }> {
  const jobId = uid('job');
  const jobType: RenderJobType = input.jobType ?? 'render';
  const caps = await detectR1SchemaCapabilities(tx);

  if (caps.hasRenderJobsR1Columns) {
    await tx.run(
      `INSERT INTO render_jobs (
        id, video_project_id, project_id, user_id, status, progress, engine,
        job_type, plan_id, plan_revision_id, plan_approval_id, approved_plan_hash,
        credit_reservation_id, idempotency_key, request_fingerprint, storyboard_job_id,
        retried_from_job_id, queued_payload_hash, queued_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'queued', 5, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), NOW())`,
      [
        jobId,
        input.videoProjectId,
        input.projectId,
        input.userId,
        ENGINE.engineId,
        jobType,
        input.planId ?? null,
        input.planRevisionId ?? null,
        input.planApprovalId ?? null,
        input.approvedPlanHash ?? null,
        input.creditReservationId ?? null,
        input.idempotencyKey ?? null,
        input.requestFingerprint ?? null,
        input.storyboardJobId ?? null,
        input.retriedFromJobId ?? null,
        input.approvedPlanHash ?? null,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO render_jobs (
        id, video_project_id, project_id, user_id, status, progress, engine,
        idempotency_key, plan_revision_id, approved_plan_hash, credit_reservation_id,
        queued_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'queued', 5, ?, ?, ?, ?, ?, NOW(), NOW(), NOW())`,
      [
        jobId,
        input.videoProjectId,
        input.projectId,
        input.userId,
        ENGINE.engineId,
        input.idempotencyKey ?? null,
        input.planRevisionId ?? null,
        input.approvedPlanHash ?? null,
        input.creditReservationId ?? null,
      ],
    );
  }

  await addEventTx(tx, jobId, 'job_meta', `Job queued (${jobType})`, {
    jobType,
    planId: input.planId ?? null,
    planRevisionId: input.planRevisionId ?? null,
    planApprovalId: input.planApprovalId ?? null,
    retriedFromJobId: input.retriedFromJobId ?? null,
    requestFingerprint: input.requestFingerprint ?? null,
    storyboardJobId: input.storyboardJobId ?? null,
    engine: ENGINE.engineId,
  });

  const { outboxId } = await enqueueRenderOutboxTx(tx, { jobId, userId: input.userId, topic: 'render.dispatch' });
  return { jobId, outboxId };
}

export async function enqueueJob(input: {
  videoProjectId: string;
  projectId: string;
  userId: string;
  idempotencyKey?: string;
  planId?: string;
  planRevisionId?: string;
  planApprovalId?: string;
  approvedPlanHash?: string;
  creditReservationId?: string;
  jobType?: RenderJobType;
  requestFingerprint?: string;
  storyboardJobId?: string;
  retriedFromJobId?: string;
}): Promise<string> {
  const { jobId } = await withOptionalTransaction(
    undefined,
    { tenantId: input.userId, userId: input.userId, roleContext: 'api', purpose: 'enqueue_render_job' },
    (tx) => enqueueJobTx(tx, input),
  );
  return jobId;
}
