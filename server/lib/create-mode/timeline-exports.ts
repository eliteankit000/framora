import fs from 'node:fs';
import path from 'node:path';
import { now, STORAGE_DIR, uid, type TxClient } from '../../db.ts';
import { sha256Canonical, sha256Hex } from '../canonical-hash.ts';
import { getCreditBalanceTx, getRequiredRenderCredits } from '../credits.ts';
import { HAS_FFMPEG, ffmpeg, probeMedia } from '../media.ts';
import { runStrictMediaQa } from '../qa-verifier.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../render-capability.ts';
import { compileProductionGraphTx } from './storyboard-graph.ts';

export interface TimelineTrack {
  id: string;
  category: 'video' | 'audio' | 'text' | 'effects';
  subType: string;
  name: string;
  order: number;
  muted?: boolean;
  locked?: boolean;
  heightPx?: number;
}

export interface TimelineKeyframe {
  id: string;
  timeMs: number;
  property: 'position' | 'scale' | 'rotation' | 'opacity' | 'volume';
  value: number | { x: number; y: number };
  easing: 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';
}

export interface TimelineClip {
  id: string;
  trackId: string;
  sceneId?: string | null;
  assetId?: string | null;
  label: string;
  kind: 'video' | 'audio' | 'text' | 'effect';
  startMs: number;
  endMs: number;
  groupId?: string | null;
  properties: Record<string, unknown>;
  keyframes: TimelineKeyframe[];
}

export type SocialPlatformId =
  | 'youtube'
  | 'youtube_shorts'
  | 'instagram_reels'
  | 'tiktok'
  | 'facebook'
  | 'linkedin'
  | 'pinterest'
  | 'snapchat'
  | 'x';

export interface PlatformExportConfig {
  platform: SocialPlatformId;
  configVersion: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  resolution: string;
  width: number;
  height: number;
  maxDurationSec: number;
  titleSafeZone: { topPct: number; bottomPct: number; leftPct: number; rightPct: number };
  captionPlacement: { anchor: 'bottom_safe' | 'lower_third' | 'center_lower'; maxWidthPct: number };
  cropStrategy: 'smart_center' | 'scale_pad';
}

export const PLATFORM_EXPORT_CONFIGS: Record<SocialPlatformId, PlatformExportConfig> = {
  youtube: {
    platform: 'youtube',
    configVersion: '2026.1',
    aspectRatio: '16:9',
    resolution: '1920x1080',
    width: 1920,
    height: 1080,
    maxDurationSec: 43200,
    titleSafeZone: { topPct: 5, bottomPct: 8, leftPct: 5, rightPct: 5 },
    captionPlacement: { anchor: 'lower_third', maxWidthPct: 82 },
    cropStrategy: 'smart_center',
  },
  youtube_shorts: {
    platform: 'youtube_shorts',
    configVersion: '2026.1',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    width: 1080,
    height: 1920,
    maxDurationSec: 180,
    titleSafeZone: { topPct: 12, bottomPct: 22, leftPct: 8, rightPct: 14 },
    captionPlacement: { anchor: 'center_lower', maxWidthPct: 76 },
    cropStrategy: 'smart_center',
  },
  instagram_reels: {
    platform: 'instagram_reels',
    configVersion: '2026.1',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    width: 1080,
    height: 1920,
    maxDurationSec: 90,
    titleSafeZone: { topPct: 14, bottomPct: 24, leftPct: 8, rightPct: 16 },
    captionPlacement: { anchor: 'center_lower', maxWidthPct: 74 },
    cropStrategy: 'smart_center',
  },
  tiktok: {
    platform: 'tiktok',
    configVersion: '2026.1',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    width: 1080,
    height: 1920,
    maxDurationSec: 600,
    titleSafeZone: { topPct: 12, bottomPct: 24, leftPct: 8, rightPct: 18 },
    captionPlacement: { anchor: 'center_lower', maxWidthPct: 74 },
    cropStrategy: 'smart_center',
  },
  facebook: {
    platform: 'facebook',
    configVersion: '2026.1',
    aspectRatio: '1:1',
    resolution: '1080x1080',
    width: 1080,
    height: 1080,
    maxDurationSec: 240,
    titleSafeZone: { topPct: 8, bottomPct: 12, leftPct: 8, rightPct: 8 },
    captionPlacement: { anchor: 'bottom_safe', maxWidthPct: 84 },
    cropStrategy: 'smart_center',
  },
  linkedin: {
    platform: 'linkedin',
    configVersion: '2026.1',
    aspectRatio: '16:9',
    resolution: '1920x1080',
    width: 1920,
    height: 1080,
    maxDurationSec: 600,
    titleSafeZone: { topPct: 6, bottomPct: 10, leftPct: 6, rightPct: 6 },
    captionPlacement: { anchor: 'lower_third', maxWidthPct: 84 },
    cropStrategy: 'smart_center',
  },
  pinterest: {
    platform: 'pinterest',
    configVersion: '2026.1',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    width: 1080,
    height: 1920,
    maxDurationSec: 900,
    titleSafeZone: { topPct: 10, bottomPct: 16, leftPct: 8, rightPct: 8 },
    captionPlacement: { anchor: 'bottom_safe', maxWidthPct: 80 },
    cropStrategy: 'smart_center',
  },
  snapchat: {
    platform: 'snapchat',
    configVersion: '2026.1',
    aspectRatio: '9:16',
    resolution: '1080x1920',
    width: 1080,
    height: 1920,
    maxDurationSec: 180,
    titleSafeZone: { topPct: 14, bottomPct: 18, leftPct: 8, rightPct: 8 },
    captionPlacement: { anchor: 'center_lower', maxWidthPct: 78 },
    cropStrategy: 'smart_center',
  },
  x: {
    platform: 'x',
    configVersion: '2026.1',
    aspectRatio: '16:9',
    resolution: '1280x720',
    width: 1280,
    height: 720,
    maxDurationSec: 140,
    titleSafeZone: { topPct: 6, bottomPct: 10, leftPct: 6, rightPct: 6 },
    captionPlacement: { anchor: 'lower_third', maxWidthPct: 84 },
    cropStrategy: 'smart_center',
  },
};

export async function runRenderPreflightTx(
  tx: TxClient,
  params: { userId: string; projectId: string; planRevisionId: string; planHash: string; ignoreCloudWorkerFlag?: boolean },
) {
  const blockers: string[] = [];
  const checks: Array<{ key: string; ok: boolean; detail: string }> = [];

  const rev = await tx.get<any>(
    `SELECT pr.*, pp.project_id FROM plan_revisions pr JOIN production_plans pp ON pp.id = pr.plan_id
     WHERE pr.id = ? AND pr.owner_user_id = ? AND pp.project_id = ?`,
    [params.planRevisionId, params.userId, params.projectId],
  );
  if (!rev) {
    blockers.push('Target plan revision not found for project.');
    return { ok: false, blockers, checks };
  }
  const hashMatch = rev.content_hash === params.planHash;
  checks.push({ key: 'manifest_hash', ok: hashMatch, detail: hashMatch ? 'Manifest hash matches' : 'Manifest hash mismatch' });
  if (!hashMatch) blockers.push('Manifest hash mismatch; re-approve latest revision.');

  const approval = await tx.get<any>(
    `SELECT * FROM plan_approvals WHERE plan_revision_id = ? AND plan_hash = ? AND owner_user_id = ? AND approval_status = 'approved'`,
    [params.planRevisionId, params.planHash, params.userId],
  );
  checks.push({ key: 'approval', ok: Boolean(approval), detail: approval ? `Approved (${approval.id})` : 'Missing explicit approval for this revision hash' });
  if (!approval) blockers.push('Production revision is not explicitly approved.');

  if (rev.script_id) {
    const scrRev = await tx.get<any>(
      `SELECT qa_status, is_approved FROM cm_script_revisions WHERE script_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
      [rev.script_id, params.userId],
    );
    const scriptOk = !scrRev || scrRev.qa_status !== 'BLOCKED';
    checks.push({ key: 'script_qa', ok: scriptOk, detail: scrRev ? `Script QA: ${scrRev.qa_status}` : 'Legacy script attached' });
    if (!scriptOk) blockers.push('Linked script revision has BLOCKED QA status.');
  }

  if (rev.voiceover_asset_id) {
    const asset = await tx.get<any>(
      `SELECT id, scan_status, status FROM project_assets WHERE id = ? AND user_id = ?`,
      [rev.voiceover_asset_id, params.userId],
    );
    const assetOk = Boolean(asset && asset.scan_status === 'clean');
    checks.push({ key: 'voiceover_asset', ok: assetOk, detail: assetOk ? 'Voiceover verified clean' : 'Voiceover missing or failed malware scan' });
    if (!assetOk) blockers.push('Voiceover asset missing or not clean.');
  }

  let requiredCredits = 0;
  let creditPolicyError: string | null = null;
  try {
    requiredCredits = getRequiredRenderCredits({ aspectRatio: rev.aspect_ratio || '9:16', resolution: rev.resolution || '720x1280', durationSec: 10 });
  } catch (e: any) {
    creditPolicyError = String(e?.message || 'Credit pricing schedule not approved');
  }
  const balance = await getCreditBalanceTx(tx, params.userId);
  const creditOk = !creditPolicyError && (requiredCredits === 0 || balance.available_balance >= requiredCredits);
  checks.push({
    key: 'credits',
    ok: creditOk,
    detail: creditPolicyError || `Available ${balance.available_balance}, required ${requiredCredits}`,
  });
  if (!creditOk) blockers.push(creditPolicyError || `Insufficient credits (${balance.available_balance} < ${requiredCredits}).`);

  const workerOk = Boolean(params.ignoreCloudWorkerFlag || CLOUD_RENDER_WORKER_CONFIGURED);
  checks.push({ key: 'cloud_worker', ok: workerOk, detail: workerOk ? 'Cloud render worker configured' : RENDERING_UNAVAILABLE_MESSAGE });
  if (!workerOk) blockers.push(RENDERING_UNAVAILABLE_MESSAGE);

  checks.push({ key: 'ffmpeg', ok: HAS_FFMPEG, detail: HAS_FFMPEG ? 'FFmpeg binary available' : 'FFmpeg unavailable' });
  if (!HAS_FFMPEG) blockers.push('FFmpeg binary not available.');

  return { ok: blockers.length === 0, blockers, checks, approvalId: approval?.id ?? null };
}

export async function getRenderMonitorDashboardTx(tx: TxClient, params: { userId: string; projectId: string }) {
  const jobs = await tx.all<any>(
    `SELECT * FROM render_jobs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 10`,
    [params.projectId, params.userId],
  );
  const latest = jobs[0] || null;
  const events = latest
    ? await tx.all<any>(`SELECT * FROM render_events WHERE job_id = ? ORDER BY seq ASC LIMIT 100`, [latest.id])
    : [];
  const outputs = latest
    ? await tx.all<any>(`SELECT * FROM render_outputs WHERE job_id = ? ORDER BY created_at DESC LIMIT 20`, [latest.id])
    : [];
  const graph = await tx.get<any>(
    `SELECT * FROM cm_production_graphs WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`,
    [params.projectId, params.userId],
  );

  const nodes = graph ? (typeof graph.nodes_json === 'string' ? JSON.parse(graph.nodes_json) : graph.nodes_json) : [];
  const completedScenes = nodes.filter((n: any) => n.type === 'composition' && (n.state === 'completed' || n.state === 'cached_reused')).length;
  const runningScenes = nodes.filter((n: any) => n.type === 'composition' && n.state === 'running').length;
  const failedScenes = nodes.filter((n: any) => n.type === 'composition' && n.state === 'failed').length;
  const waitingScenes = nodes.filter((n: any) => n.type === 'composition' && n.state === 'pending').length;

  return {
    latestJob: latest,
    history: jobs,
    events,
    outputs,
    telemetry: {
      status: latest?.status || 'idle',
      currentStage: events[events.length - 1]?.stage || latest?.status || 'none',
      progressPct: latest?.progress ?? 0,
      retryCount: latest?.attempts ?? 0,
      completedScenes,
      runningScenes,
      waitingScenes,
      failedScenes,
      qaReport: null,
      note: 'Progress reflects persisted worker checkpoints and real FFmpeg/Python execution only.',
    },
  };
}

export async function initializeTimelineFromStoryboardTx(
  tx: TxClient,
  params: { userId: string; projectId: string; storyboardRevisionId?: string | null; renderJobId?: string | null },
) {
  const project = await tx.get<any>(`SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!project) throw Object.assign(new Error('Project not found'), { status: 404 });

  const sbRev = params.storyboardRevisionId
    ? await tx.get<any>(`SELECT * FROM cm_storyboard_revisions WHERE id = ? AND user_id = ?`, [params.storyboardRevisionId, params.userId])
    : await tx.get<any>(
      `SELECT r.* FROM cm_storyboard_revisions r
       JOIN cm_storyboards s ON s.current_revision_id = r.id
       WHERE s.project_id = ? AND s.user_id = ? ORDER BY s.updated_at DESC LIMIT 1`,
      [params.projectId, params.userId],
    );

  const hierarchy = sbRev
    ? (typeof sbRev.hierarchy_json === 'string' ? JSON.parse(sbRev.hierarchy_json) : sbRev.hierarchy_json)
    : { aspectRatio: project.aspect_ratio || '9:16', totalDurationSec: 15, sequences: [{ scenes: [] }] };
  const scenes: Array<any> = hierarchy.sequences?.flatMap((q: any) => q.scenes) ?? [];

  const tracks: TimelineTrack[] = [
    { id: 'trk_v_main', category: 'video', subType: 'main_scenes', name: 'Main Scenes', order: 1 },
    { id: 'trk_v_char', category: 'video', subType: 'character_layers', name: 'Characters', order: 2 },
    { id: 'trk_v_bg', category: 'video', subType: 'background_layers', name: 'Backgrounds', order: 3 },
    { id: 'trk_a_vo', category: 'audio', subType: 'voiceover', name: 'Voiceover', order: 4 },
    { id: 'trk_a_music', category: 'audio', subType: 'music', name: 'Music Bed', order: 5 },
    { id: 'trk_a_sfx', category: 'audio', subType: 'sound_effects', name: 'SFX', order: 6 },
    { id: 'trk_t_sub', category: 'text', subType: 'subtitles', name: 'Captions / Subtitles', order: 7 },
    { id: 'trk_e_fx', category: 'effects', subType: 'transitions', name: 'Transitions & Effects', order: 8 },
  ];

  const clips: TimelineClip[] = [];
  let cursorMs = 0;
  for (const s of scenes) {
    const durMs = Math.max(500, Math.round(Number(s.durationSec || 5) * 1000));
    const endMs = cursorMs + durMs;
    clips.push({
      id: uid('clp'),
      trackId: 'trk_v_main',
      sceneId: s.id,
      label: s.title || 'Scene',
      kind: 'video',
      startMs: cursorMs,
      endMs,
      properties: { opacity: 1, scale: 1, rotation: 0, positionX: 0, positionY: 0, warmth: 0 },
      keyframes: [],
    });
    clips.push({
      id: uid('clp'),
      trackId: 'trk_t_sub',
      sceneId: s.id,
      label: String(s.narrationText || '').slice(0, 48),
      kind: 'text',
      startMs: cursorMs,
      endMs,
      properties: { text: s.narrationText, fontSize: 42, color: '#FFFFFF', position: 'bottom_safe' },
      keyframes: [],
    });
    if (s.assetIds?.[0]) {
      clips.push({
        id: uid('clp'),
        trackId: 'trk_a_vo',
        sceneId: s.id,
        assetId: s.assetIds[0],
        label: `VO: ${s.title}`,
        kind: 'audio',
        startMs: cursorMs,
        endMs,
        properties: { volume: 1, fadeInMs: 40, fadeOutMs: 60, muted: false },
        keyframes: [],
      });
    }
    clips.push({
      id: uid('clp'),
      trackId: 'trk_e_fx',
      sceneId: s.id,
      label: s.transition || 'crossfade',
      kind: 'effect',
      startMs: Math.max(0, endMs - 350),
      endMs,
      properties: { transitionType: s.transition || 'crossfade', durationMs: 350 },
      keyframes: [],
    });
    cursorMs = endMs;
  }

  if (cursorMs > 0) {
    clips.push({
      id: uid('clp'),
      trackId: 'trk_a_music',
      label: 'Background Score',
      kind: 'audio',
      startMs: 0,
      endMs: cursorMs,
      properties: { volume: 0.22, fadeInMs: 500, fadeOutMs: 800, muted: false },
      keyframes: [],
    });
  }

  const timelineId = uid('tml');
  const revId = uid('tmrev');
  const timestamp = now();
  const contentHash = sha256Canonical({ tracks, clips });

  await tx.run(
    `INSERT INTO cm_timelines (id, user_id, project_id, render_job_id, current_revision_id, fps, duration_ms, aspect_ratio, resolution, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 30, ?, ?, ?, ?, ?)`,
    [
      timelineId,
      params.userId,
      params.projectId,
      params.renderJobId ?? null,
      revId,
      cursorMs,
      hierarchy.aspectRatio || '9:16',
      hierarchy.aspectRatio === '16:9' ? '1280x720' : hierarchy.aspectRatio === '1:1' ? '720x720' : '720x1280',
      timestamp,
      timestamp,
    ],
  );

  await tx.run(
    `INSERT INTO cm_timeline_revisions
     (id, timeline_id, user_id, project_id, revision_number, tracks_json, clips_json, groups_json, markers_json, keyframes_json, operations_json, edit_source, summary, content_hash, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'initialized', 'Initialized multi-track timeline from storyboard', ?, ?)`,
    [revId, timelineId, params.userId, params.projectId, JSON.stringify(tracks), JSON.stringify(clips), contentHash, timestamp],
  );

  return { timelineId, revisionId: revId, tracks, clips, durationMs: cursorMs, contentHash };
}

export function validateMultiSelectConflicts(clips: TimelineClip[], selectedIds: string[], operation: string): string[] {
  const selected = clips.filter((c) => selectedIds.includes(c.id));
  if (selected.length === 0) return ['No valid clips selected'];
  const kinds = new Set(selected.map((c) => c.kind));
  if (operation === 'set_volume' && [...kinds].some((k) => k !== 'audio')) {
    return ['Cannot apply audio volume to non-audio clips in mixed selection.'];
  }
  if (operation === 'set_text_style' && [...kinds].some((k) => k !== 'text')) {
    return ['Cannot apply typography style to non-text clips in mixed selection.'];
  }
  if (operation === 'set_transition' && [...kinds].some((k) => k !== 'effect' && k !== 'video')) {
    return ['Transitions can only apply to video or effect clips.'];
  }
  return [];
}

export async function mutateTimelineTx(
  tx: TxClient,
  params: {
    userId: string;
    timelineId: string;
    clips?: TimelineClip[];
    tracks?: TimelineTrack[];
    markers?: Array<{ id: string; timeMs: number; label: string }>;
    operations?: Array<Record<string, unknown>>;
    selectedIdsForValidation?: string[];
    multiOpName?: string;
    editSource?: 'manual_edit' | 'composer_patch' | 'undo' | 'redo' | 'restore';
    summary?: string;
    triggerSelectiveGraphCheck?: boolean;
  },
) {
  const tml = await tx.get<any>(`SELECT * FROM cm_timelines WHERE id = ? AND user_id = ?`, [params.timelineId, params.userId]);
  if (!tml) throw Object.assign(new Error('Timeline not found'), { status: 404 });

  const prev = await tx.get<any>(
    `SELECT * FROM cm_timeline_revisions WHERE timeline_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [params.timelineId, params.userId],
  );
  const parseJson = (v: any, fb: any) => (typeof v === 'string' ? JSON.parse(v || JSON.stringify(fb)) : (v ?? fb));

  const nextTracks: TimelineTrack[] = params.tracks ?? parseJson(prev?.tracks_json, []);
  const nextClips: TimelineClip[] = params.clips ?? parseJson(prev?.clips_json, []);
  const nextMarkers = params.markers ?? parseJson(prev?.markers_json, []);

  if (params.selectedIdsForValidation && params.multiOpName) {
    const conflicts = validateMultiSelectConflicts(nextClips, params.selectedIdsForValidation, params.multiOpName);
    if (conflicts.length > 0) {
      throw Object.assign(new Error(conflicts.join(' ')), { status: 409, conflicts });
    }
  }

  const nextNum = (prev?.revision_number ?? 0) + 1;
  const revId = uid('tmrev');
  const durationMs = nextClips.reduce((m, c) => Math.max(m, Number(c.endMs || 0)), 0);
  const contentHash = sha256Canonical({ tracks: nextTracks, clips: nextClips, markers: nextMarkers });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_timeline_revisions
     (id, timeline_id, user_id, project_id, revision_number, parent_revision_id, tracks_json, clips_json, groups_json, markers_json, keyframes_json, operations_json, edit_source, summary, content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]'::jsonb, ?, '[]'::jsonb, ?, ?, ?, ?, ?)`,
    [
      revId,
      tml.id,
      params.userId,
      tml.project_id,
      nextNum,
      prev?.id ?? null,
      JSON.stringify(nextTracks),
      JSON.stringify(nextClips),
      JSON.stringify(nextMarkers),
      JSON.stringify(params.operations ?? []),
      params.editSource ?? 'manual_edit',
      params.summary ?? `Timeline edit #${nextNum}`,
      contentHash,
      timestamp,
    ],
  );

  await tx.run(
    `UPDATE cm_timelines SET current_revision_id = ?, duration_ms = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [revId, durationMs, timestamp, tml.id, params.userId],
  );

  let selectiveGraph = null;
  if (params.triggerSelectiveGraphCheck) {
    const subtitleClips = nextClips.filter((c) => c.kind === 'text').map((c) => ({ id: c.id, text: c.label, props: c.properties }));
    const audioClips = nextClips.filter((c) => c.kind === 'audio').map((c) => ({ id: c.id, props: c.properties }));
    selectiveGraph = await compileProductionGraphTx(tx, {
      userId: params.userId,
      projectId: tml.project_id,
      subtitleConfig: { clips: subtitleClips },
      audioMixConfig: { clips: audioClips },
      globalFps: tml.fps || 30,
    }).catch(() => null);
  }

  return { timelineId: tml.id, revisionId: revId, revisionNumber: nextNum, durationMs, contentHash, selectiveGraph };
}

export async function createPlatformExportTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    platform: SocialPlatformId;
    sourceVideoAssetId?: string | null;
    timelineRevisionId?: string | null;
    sourceRenderJobId?: string | null;
    trimStartSec?: number;
    trimEndSec?: number | null;
    executeFfmpegNow?: boolean;
  },
) {
  const cfg = PLATFORM_EXPORT_CONFIGS[params.platform];
  if (!cfg) throw Object.assign(new Error(`Unsupported platform: ${params.platform}`), { status: 400 });

  const project = await tx.get<any>(`SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!project) throw Object.assign(new Error('Project not found'), { status: 404 });

  let sourceAbsPath = '';
  if (params.sourceVideoAssetId) {
    const a = await tx.get<any>(
      `SELECT * FROM project_assets WHERE id = ? AND user_id = ? AND scan_status = 'clean'`,
      [params.sourceVideoAssetId, params.userId],
    );
    if (!a) throw Object.assign(new Error('Source video asset not found or not clean'), { status: 404 });
    sourceAbsPath = path.resolve(process.cwd(), a.storage_key);
  } else {
    const out = await tx.get<any>(
      `SELECT o.* FROM render_outputs o JOIN render_jobs j ON j.id = o.job_id
       WHERE j.project_id = ? AND j.user_id = ? AND j.status = 'completed' ORDER BY o.created_at DESC LIMIT 1`,
      [params.projectId, params.userId],
    );
    if (out?.storage_key) sourceAbsPath = path.resolve(process.cwd(), out.storage_key);
  }

  const expId = uid('exp');
  const timestamp = now();
  let status: 'queued' | 'completed' | 'failed' = 'queued';
  let outputAssetId: string | null = null;
  let outputRelKey = '';
  let outputChecksum = '';
  let qaReport: Record<string, unknown> = { status: 'PENDING' };
  let errMsg: string | null = null;

  if (params.executeFfmpegNow && sourceAbsPath && fs.existsSync(sourceAbsPath) && HAS_FFMPEG) {
    outputRelKey = path.join('storage', 'exports', params.userId, `${expId}-${cfg.platform}.mp4`);
    const absOut = path.resolve(process.cwd(), outputRelKey);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });

    // Non-stretching aspect adaptation (smart center crop after scale_increase)
    const vf = `scale=${cfg.width}:${cfg.height}:force_original_aspect_ratio=increase,crop=${cfg.width}:${cfg.height},format=yuv420p`;
    const args: string[] = [];
    if (typeof params.trimStartSec === 'number' && params.trimStartSec > 0) {
      args.push('-ss', String(params.trimStartSec));
    }
    args.push('-i', sourceAbsPath);
    if (typeof params.trimEndSec === 'number' && params.trimEndSec > 0) {
      args.push('-t', String(Math.min(cfg.maxDurationSec, params.trimEndSec)));
    } else {
      args.push('-t', String(cfg.maxDurationSec));
    }
    args.push('-vf', vf, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-movflags', '+faststart', '-y', absOut);

    try {
      const ff = await ffmpeg(args, { timeoutMs: 60000 });
      if (ff.code !== 0 || !fs.existsSync(absOut)) {
        throw new Error(`FFmpeg export failed (${ff.code})`);
      }
      const probe = await probeMedia(absOut);
      const strictQa = await runStrictMediaQa(absOut, {
        width: cfg.width,
        height: cfg.height,
        minDuration: 0.2,
        requireAudio: probe.hasAudio,
      });
      const buf = fs.readFileSync(absOut);
      outputChecksum = sha256Hex(buf);
      outputAssetId = uid('ast');
      await tx.run(
        `INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, width, height, duration, storage_key, status, scan_status, created_at)
         VALUES (?, ?, ?, 'other', ?, ?, 'video/mp4', 'video/mp4', ?, ?, ?, ?, ?, ?, 'ready', 'clean', ?)`,
        [outputAssetId, params.projectId, params.userId, `${expId}.mp4`, `${project.name}-${cfg.platform}.mp4`, buf.length, outputChecksum, probe.width, probe.height, probe.duration, outputRelKey, timestamp],
      );
      qaReport = strictQa as unknown as Record<string, unknown>;
      status = strictQa.passed ? 'completed' : 'failed';
      if (!strictQa.passed) errMsg = `Export QA failed: ${(strictQa.failures || []).join('; ') || 'strict check rejected output'}`;
    } catch (e: any) {
      status = 'failed';
      errMsg = String(e?.message || 'Platform export encoding error');
    }
  }

  await tx.run(
    `INSERT INTO cm_platform_exports
     (id, user_id, project_id, timeline_revision_id, source_render_job_id, platform, config_version, aspect_ratio, resolution, max_duration_sec, title_safe_zone_json, caption_placement_json, crop_strategy, trim_start_sec, trim_end_sec, output_asset_id, output_storage_key, output_checksum, metadata_json, qa_report_json, status, error_message, created_at, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      expId,
      params.userId,
      params.projectId,
      params.timelineRevisionId ?? null,
      params.sourceRenderJobId ?? null,
      cfg.platform,
      cfg.configVersion,
      cfg.aspectRatio,
      cfg.resolution,
      cfg.maxDurationSec,
      JSON.stringify(cfg.titleSafeZone),
      JSON.stringify(cfg.captionPlacement),
      cfg.cropStrategy,
      params.trimStartSec ?? 0,
      params.trimEndSec ?? null,
      outputAssetId,
      outputRelKey,
      outputChecksum,
      JSON.stringify({ configVersion: cfg.configVersion, autoPublish: false, note: 'Downloadable verified artifact only; social platform publishing is a separate authorized action.' }),
      JSON.stringify(qaReport),
      status,
      errMsg,
      timestamp,
      status === 'completed' || status === 'failed' ? now() : null,
    ],
  );

  return {
    exportId: expId,
    platform: cfg.platform,
    configVersion: cfg.configVersion,
    aspectRatio: cfg.aspectRatio,
    resolution: cfg.resolution,
    status,
    outputAssetId,
    outputStorageKey: outputRelKey,
    outputChecksum,
    qaReport,
    errorMessage: errMsg,
  };
}
