import fs from 'node:fs';
import path from 'node:path';
import { db, now, uid, STORAGE_DIR, trackUsage, getSetting } from '../db.ts';
import {
  ENGINE, planShots, alignWords, compileTimeline, renderShotFrames, renderStoryboardSheet,
  encodeVideo, mixAudio, masterVideo, runQualityChecks, type Episode, type StylePalette,
} from './engine.ts';
import { probeMedia } from './media.ts';
import { countText } from './text.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from './render-capability.ts';
import { processNextMediaProbeJob, cleanOrphanAssets } from './media-probe-worker.ts';
import { settleReservation, releaseReservation, expireStaleReservations } from './credits.ts';
import { scrubSecrets } from './security/log-scrubber.ts';

export const JOB_STATES = [
  'draft', 'validating', 'queued', 'preparing', 'aligning', 'planning', 'storyboarding',
  'awaiting_review', 'rendering', 'mixing', 'mastering', 'quality_checking', 'uploading',
  'completed', 'failed', 'cancelled',
] as const;
export type JobState = (typeof JOB_STATES)[number];

const PROGRESS: Record<string, number> = {
  validating: 4, preparing: 10, aligning: 18, planning: 26, storyboarding: 36,
  awaiting_review: 45, rendering: 62, mixing: 74, mastering: 84, quality_checking: 92, uploading: 97, completed: 100,
};

export function addEvent(jobId: string, type: string, message: string, metadata: Record<string, unknown> = {}) {
  db.prepare('INSERT INTO render_events (id,job_id,type,message,metadata,created_at) VALUES (?,?,?,?,?,?)').run(
    uid('evt'), jobId, type, message, JSON.stringify(metadata), now(),
  );
}

function setState(jobId: string, status: JobState, extra: Record<string, unknown> = {}) {
  const progress = PROGRESS[status] ?? undefined;
  const fields = ['status = ?', 'updated_at = ?'];
  const values: unknown[] = [status, now()];
  if (progress !== undefined) { fields.push('progress = ?'); values.push(progress); }
  for (const [k, v] of Object.entries(extra)) { fields.push(`${k} = ?`); values.push(v as never); }
  db.prepare(`UPDATE render_jobs SET ${fields.join(', ')} WHERE id = ?`).run(...(values as never[]), jobId);
}

class CancelledError extends Error {}

function assertNotCancelled(jobId: string) {
  const row = db.prepare('SELECT status FROM render_jobs WHERE id = ?').get(jobId) as { status: string } | undefined;
  if (!row) throw new CancelledError('job deleted');
  if (row.status === 'cancelled') throw new CancelledError('cancelled by user');
}

type JobCtx = {
  job: Record<string, any>;
  video: Record<string, any>;
  project: Record<string, any>;
  script: Record<string, any> | undefined;
  style: Record<string, any> | undefined;
  profile: Record<string, any> | undefined;
  voiceover: Record<string, any> | undefined;
  workspace: string;
};

function loadCtx(jobId: string): JobCtx {
  const job = db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(jobId) as Record<string, any> | undefined;
  if (!job) throw new Error('Job not found');
  const video = db.prepare('SELECT * FROM video_projects WHERE id = ?').get(job.video_project_id) as Record<string, any>;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(job.project_id) as Record<string, any>;
  const script = video.script_id ? (db.prepare('SELECT * FROM scripts WHERE id = ?').get(video.script_id) as Record<string, any>) : undefined;
  const style = video.style_id ? (db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(video.style_id) as Record<string, any>) : undefined;
  const profile = video.reference_profile_id ? (db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(video.reference_profile_id) as Record<string, any>) : undefined;
  const voiceover = video.voiceover_asset_id ? (db.prepare('SELECT * FROM project_assets WHERE id = ?').get(video.voiceover_asset_id) as Record<string, any>) : undefined;
  const workspace = job.workspace ?? path.join(STORAGE_DIR, 'cache', 'ws', jobId);
  fs.mkdirSync(workspace, { recursive: true });
  db.prepare('UPDATE render_jobs SET workspace = ? WHERE id = ?').run(workspace, jobId);
  return { job, video, project, script, style, profile, voiceover, workspace };
}

function safeJson<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val) as T; } catch { return fallback; }
  }
  return val as T;
}

function paletteOf(style: Record<string, any> | undefined, profile: Record<string, any> | undefined): StylePalette {
  const caps = style ? safeJson<any[]>(style.capabilities, []) : [];
  const fromStyle = caps.find?.((c: any) => c.palette)?.palette as StylePalette | undefined;
  const profileJson = profile ? safeJson<Record<string, any> | null>(profile.profile, null) : null;
  const profilePalette: string[] = profileJson?.palette?.map((p: any) => p.hex).filter(Boolean).slice(0, 3) ?? [];
  const base: StylePalette = fromStyle ?? { bg: '#FAF9F6', ink: '#262624', accent: '#D97757', muted: '#77756F', surface: '#FFFFFF' };
  if (profilePalette.length >= 2) {
    // Reference profile influences background + accent, never copies source footage.
    return { ...base, bg: profilePalette[0], accent: profilePalette[1] };
  }
  return base;
}

/** Steps 1–7: validate -> prepare -> align -> plan -> storyboard. */
export async function runToStoryboard(jobId: string): Promise<void> {
  const ctx = loadCtx(jobId);
  const { job } = ctx;
  try {
    assertNotCancelled(jobId);
    setState(jobId, 'validating', { started_at: job.started_at ?? now(), attempts: (job.attempts ?? 0) + 1 });
    addEvent(jobId, 'step', 'Validating project inputs');
    if (!ctx.video) throw new Error('Video project missing');
    if (!ctx.script) throw new Error('A saved script version is required before rendering');
    if (!ctx.style) throw new Error('Select a published animation style');
    if (ctx.style.status !== 'published') throw new Error('Selected style is not published — it cannot be rendered');
    const ratios = safeJson<string[]>(ctx.style.ratios, []);
    if (ratios.length && !ratios.includes(ctx.video.aspect_ratio)) {
      throw new Error(`Style does not support ${ctx.video.aspect_ratio}. Supported: ${ratios.join(', ')}. No silent crop is performed.`);
    }
    if (!countText(ctx.script.content).words) throw new Error('Script is empty');
    addEvent(jobId, 'step', 'Input validation passed', { engine: ENGINE.engineId, style: ctx.style.name });

    assertNotCancelled(jobId);
    setState(jobId, 'preparing');
    addEvent(jobId, 'step', 'Preparing isolated job workspace');
    let voDuration = 0;
    let timingSource: 'voiceover' | 'estimated' = 'estimated';
    if (ctx.voiceover) {
      if (ctx.voiceover.scan_status && ctx.voiceover.scan_status !== 'clean') {
        throw new Error('Voiceover asset has not passed security scanning');
      }
      const abs = path.resolve(process.cwd(), ctx.voiceover.storage_key);
      if (!fs.existsSync(abs)) throw new Error('Voiceover asset file is missing from storage');
      const probe = await probeMedia(abs);
      voDuration = probe.duration;
      timingSource = 'voiceover';
      addEvent(jobId, 'step', `Voiceover probed: ${probe.duration.toFixed(2)}s, ${probe.audioCodec ?? 'audio'}`, { probe });
    } else {
      voDuration = Number((countText(ctx.script.content).words / 2.6).toFixed(2));
      addEvent(jobId, 'warn', 'No voiceover attached — narration duration is estimated from word count', { estimatedSec: voDuration });
    }

    assertNotCancelled(jobId);
    setState(jobId, 'aligning');
    const words = alignWords(ctx.script.content, voDuration, timingSource);
    fs.writeFileSync(path.join(ctx.workspace, 'words.json'), JSON.stringify(words, null, 2));
    addEvent(jobId, 'step', `Timing data generated for ${words.wordCount} words (${timingSource})`);

    assertNotCancelled(jobId);
    setState(jobId, 'planning');
    const [w, h] = String(ctx.video.resolution).split('x').map(Number);
    const episode: Episode = {
      engine: ENGINE.engineId,
      projectId: ctx.project.id,
      title: ctx.project.name,
      language: ctx.project.language,
      format: ctx.project.format,
      aspectRatio: ctx.video.aspect_ratio,
      width: w || 720,
      height: h || 1280,
      fps: 30,
      style: { id: ctx.style.id, name: ctx.style.name, version: ctx.style.version, palette: paletteOf(ctx.style, ctx.profile) },
      referenceProfile: ctx.profile
        ? {
            id: ctx.profile.id, name: ctx.profile.name,
            palette: (safeJson<Record<string, any>>(ctx.profile.profile, {})?.palette ?? []).map((p: any) => p.hex),
            pacing: safeJson<Record<string, any>>(ctx.profile.profile, {})?.pacing?.label ?? 'measured',
          }
        : null,
      audio: { voiceoverAssetId: ctx.voiceover?.id ?? null, duration: voDuration, timingSource },
      shots: [],
      script: ctx.script.content,
    };
    const plan = planShots(ctx.script.content, {
      maxShots: 12, aspectRatio: ctx.video.aspect_ratio, styleId: ctx.style.id, styleVersion: ctx.style.version, totalDuration: voDuration,
    });
    const timeline = compileTimeline({ ...episode, shots: [] }, plan);
    fs.writeFileSync(path.join(ctx.workspace, 'episode.json'), JSON.stringify({ ...episode, shots: plan }, null, 2));
    fs.writeFileSync(path.join(ctx.workspace, 'timeline.json'), JSON.stringify(timeline, null, 2));
    db.prepare('UPDATE video_projects SET episode_json = ?, words_json = ?, timeline_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify({ ...episode, shots: plan }), JSON.stringify(words), JSON.stringify(timeline), now(), ctx.video.id,
    );
    addEvent(jobId, 'step', `Deterministic timeline compiled: ${timeline.shots.length} shots, ${timeline.totalDuration}s`, { shots: timeline.shots.length });

    assertNotCancelled(jobId);
    setState(jobId, 'storyboarding');
    const framesDir = path.join(ctx.workspace, 'frames');
    const cacheDir = path.join(STORAGE_DIR, 'cache', 'shots');
    const render = await renderShotFrames(timeline, episode, framesDir, cacheDir);
    addEvent(jobId, 'cache', `Shot cache: ${render.hits.length} hit / ${render.misses.length} miss`, { hits: render.hits.length, misses: render.misses.length });
    db.prepare('UPDATE render_jobs SET cache_hits = ?, cache_misses = ? WHERE id = ?').run(render.hits.length, render.misses.length, jobId);

    const sheetPath = path.join(STORAGE_DIR, 'storyboards', `${jobId}-r${(ctx.video.storyboard_round ?? 0) + 1}.png`);
    fs.mkdirSync(path.dirname(sheetPath), { recursive: true });
    await renderStoryboardSheet(framesDir, sheetPath, `${ctx.project.name} — storyboard`);
    db.prepare('UPDATE video_projects SET storyboard_round = storyboard_round + 1, status = ?, updated_at = ? WHERE id = ?').run(
      'awaiting_review', now(), ctx.video.id,
    );
    addEvent(jobId, 'storyboard', `Storyboard round ${(ctx.video.storyboard_round ?? 0) + 1} ready for review`, { sheet: path.relative(process.cwd(), sheetPath) });
    setState(jobId, 'awaiting_review');
  } catch (err) {
    if (err instanceof CancelledError) {
      addEvent(jobId, 'cancelled', 'Job cancelled');
      setState(jobId, 'cancelled', { finished_at: now() });
      return;
    }
    markFailed(jobId, err as Error);
  }
}

/** Steps 8–13: render shots -> audio -> master -> QA -> publish output. */
export async function runToCompletion(jobId: string): Promise<void> {
  const ctx = loadCtx(jobId);
  const { job } = ctx;
  try {
    assertNotCancelled(jobId);
    const episode = JSON.parse(fs.readFileSync(path.join(ctx.workspace, 'episode.json'), 'utf8')) as Episode;
    const timeline = JSON.parse(fs.readFileSync(path.join(ctx.workspace, 'timeline.json'), 'utf8'));
    const framesDir = path.join(ctx.workspace, 'frames');

    setState(jobId, 'rendering', { started_at: job.started_at ?? now() });
    addEvent(jobId, 'step', `Rendering ${timeline.shots.length} shots (${episode.width}x${episode.height}@${episode.fps})`);
    const voiceoverAbs = ctx.voiceover ? path.resolve(process.cwd(), ctx.voiceover.storage_key) : null;
    const silent = path.join(ctx.workspace, 'silent.mp4');
    await encodeVideo(framesDir, timeline, null, silent);
    assertNotCancelled(jobId);

    setState(jobId, 'mixing');
    addEvent(jobId, 'step', voiceoverAbs ? 'Mixing narration with synthesized bed (sidechain ducking)' : 'Generating synthesized audio bed');
    const mixed = path.join(ctx.workspace, 'mixed.mp4');
    await mixAudio(silent, voiceoverAbs, mixed, timeline.totalDuration);
    assertNotCancelled(jobId);

    setState(jobId, 'mastering');
    addEvent(jobId, 'step', 'Mastering to -14 LUFS integrated / -1 dBTP true peak');
    const mastered = path.join(ctx.workspace, 'mastered.mp4');
    const master = await masterVideo(mixed, mastered);
    assertNotCancelled(jobId);

    setState(jobId, 'quality_checking');
    addEvent(jobId, 'step', 'Running FFmpeg QA (container, loudness, blackdetect)');
    const qa = await runQualityChecks(mastered, { width: episode.width, height: episode.height, minDuration: timeline.totalDuration });
    addEvent(jobId, qa.pass ? 'qa_pass' : 'qa_fail', qa.pass ? 'All QA checks passed' : 'QA checks failed — output not published', { checks: qa.checks });
    if (!qa.pass) throw new Error(`Quality checks failed: ${qa.checks.filter((c) => !c.pass).map((c) => c.label).join('; ')}`);

    assertNotCancelled(jobId);
    setState(jobId, 'uploading');
    const outDir = path.join(STORAGE_DIR, 'outputs');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `${jobId}.mp4`);
    fs.copyFileSync(mastered, outPath);
    const relKey = path.relative(process.cwd(), outPath);
    db.prepare('INSERT INTO render_outputs (id,job_id,storage_key,size,duration,width,height,codec,qa_report,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(
      uid('out'), jobId, relKey, qa.file.sizeBytes, qa.file.durationSec, qa.file.width, qa.file.height, qa.file.codec, JSON.stringify(qa), now(),
    );
    trackUsage(job.user_id, 'render_minutes', Number((qa.file.durationSec / 60).toFixed(3)), 'minutes', Number((qa.file.durationSec / 60 * 0.004).toFixed(4)), { jobId });
    setState(jobId, 'completed', { finished_at: now(), progress: 100 });
    if (job.credit_reservation_id) {
      settleReservation({
        reservationId: job.credit_reservation_id,
        userId: job.user_id,
        idempotencyKey: `settle:${jobId}`,
      });
    }
    db.prepare("UPDATE video_projects SET status = 'rendered', updated_at = ? WHERE id = ?").run(now(), ctx.video.id);
    addEvent(jobId, 'completed', `Render complete — ${(qa.file.sizeBytes / 1024 / 1024).toFixed(1)} MiB, ${qa.file.durationSec}s, ${qa.loudness.integratedLufs ?? '—'} LUFS`);
    fs.rmSync(path.join(ctx.workspace, 'silent.mp4'), { force: true });
    fs.rmSync(path.join(ctx.workspace, 'mixed.mp4'), { force: true });
  } catch (err) {
    if (err instanceof CancelledError) {
      addEvent(jobId, 'cancelled', 'Job cancelled during rendering');
      setState(jobId, 'cancelled', { finished_at: now() });
      return;
    }
    markFailed(jobId, err as Error);
  }
}

function markFailed(jobId: string, err: Error) {
  const admin = (err?.stack ?? String(err)).slice(0, 4000);
  const user = (err?.message ?? 'Render failed').slice(0, 500);
  db.prepare('UPDATE render_jobs SET status = ?, error_user = ?, error_admin = ?, finished_at = ?, claimed_at = NULL, claimed_by = NULL, updated_at = ? WHERE id = ?')
    .run('failed', user, admin, now(), now(), jobId);
  addEvent(jobId, 'error', user, { admin: admin.slice(0, 800) });
  const job = db.prepare('SELECT user_id, credit_reservation_id FROM render_jobs WHERE id = ?').get(jobId) as { user_id: string; credit_reservation_id?: string | null } | undefined;
  if (job?.credit_reservation_id) {
    try {
      releaseReservation({
        reservationId: job.credit_reservation_id,
        userId: job.user_id,
        idempotencyKey: `release:failed:${jobId}`,
      });
    } catch (relErr) {
      console.error('[jobs] Failed to release credit reservation on job failure:', relErr);
    }
  }
}

/* ---------------------------------- worker ---------------------------------- */

let running = false;
let timer: NodeJS.Timeout | null = null;
let recoveryTimer: NodeJS.Timeout | null = null;
const WORKER_ID = `worker_${uid('w')}`;

export function runCreditRecoverySweep(): number {
  try {
    return expireStaleReservations();
  } catch (err: any) {
    console.error('[worker] Credit recovery sweep failed:', scrubSecrets(err?.message ?? String(err)));
    return 0;
  }
}

export function startCreditRecoveryLoop(intervalMs = 60_000): () => void {
  if (!recoveryTimer) {
    recoveryTimer = setInterval(() => {
      runCreditRecoverySweep();
    }, intervalMs);
    runCreditRecoverySweep();
  }
  return () => {
    if (recoveryTimer) {
      clearInterval(recoveryTimer);
      recoveryTimer = null;
    }
  };
}

export function claimJobForWorker(workerId = WORKER_ID, visibilityTimeoutSec = 300): Record<string, any> | undefined {
  const claimed = db.prepare('SELECT * FROM claim_render_job(?, ?)').get(workerId, visibilityTimeoutSec) as Record<string, any> | undefined;
  return claimed;
}

async function tick() {
  if (!CLOUD_RENDER_WORKER_CONFIGURED) return;
  if (running) return;
  // Seed/maintenance can pause the worker so demo data is built deterministically.
  if (getSetting('workerPaused', 'false') === 'true') return;
  // Keep queued, approved, and interrupted jobs untouched while render processing is disabled.
  if (getSetting('rendersEnabled', 'true') === 'false') return;
  running = true;
  try {
    // 0. Recover any stale/expired credit reservations
    runCreditRecoverySweep();

    // 1. Process queued media probe jobs
    try {
      await processNextMediaProbeJob(WORKER_ID);
    } catch {}

    // Atomic queue claim using PostgreSQL FOR UPDATE SKIP LOCKED and visibility timeout
    const queued = claimJobForWorker(WORKER_ID, 300);
    if (queued) {
      await runToStoryboard(queued.id);
      return;
    }

    const approved = db.prepare(
      `SELECT j.id FROM render_jobs j JOIN video_projects v ON v.id = j.video_project_id
       WHERE j.status = 'awaiting_review' AND v.status = 'storyboard_approved' ORDER BY j.created_at LIMIT 1`,
    ).get() as { id: string } | undefined;
    if (approved) await runToCompletion(approved.id);
  } catch (err) {
    console.error('[worker] tick error', err);
  } finally {
    running = false;
  }
}

export function startWorker(intervalMs = 900) {
  if (!CLOUD_RENDER_WORKER_CONFIGURED) {
    console.log('[worker] cloud renderer is not configured; local rendering is disabled');
    return;
  }
  if (timer) return;
  timer = setInterval(() => { void tick(); }, intervalMs);
  void tick();
  console.log('[worker] render worker started');
}

export function stopWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}

export function enqueueJob(input: {
  videoProjectId: string;
  projectId: string;
  userId: string;
  idempotencyKey?: string;
  planRevisionId?: string;
  approvedPlanHash?: string;
  creditReservationId?: string;
}) {
  if (input.idempotencyKey) {
    const existing = db.prepare('SELECT id FROM render_jobs WHERE user_id = ? AND idempotency_key = ?').get(input.userId, input.idempotencyKey) as { id: string } | undefined;
    if (existing) return existing.id;
  }
  const id = uid('job');
  db.prepare(
    `INSERT INTO render_jobs (id,video_project_id,project_id,user_id,status,progress,engine,idempotency_key,plan_revision_id,approved_plan_hash,credit_reservation_id,queued_at,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    id,
    input.videoProjectId,
    input.projectId,
    input.userId,
    'queued',
    0,
    ENGINE.engineId,
    input.idempotencyKey ?? null,
    input.planRevisionId ?? null,
    input.approvedPlanHash ?? null,
    input.creditReservationId ?? null,
    now(),
    now(),
    now(),
  );
  addEvent(id, 'queued', 'Job accepted and durably queued', { engine: ENGINE.engineId, planRevisionId: input.planRevisionId ?? null });
  return id;
}
