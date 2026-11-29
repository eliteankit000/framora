import { now, uid, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { executeBoundedEditAgentTx } from './agents.ts';

export const EDIT_RENDERER_CAPABILITIES = {
  engineId: 'framora-edit-ffmpeg@1.0',
  videoOps: ['trim', 'concat', 'scale_crop_reframe', 'overlay_broll', 'speed_pts', 'color_eq', 'crossfade_cut'],
  audioOps: ['loudnorm_ebur128', 'sidechain_ducking', 'volume_gain', 'music_bed'],
  captionOps: ['drawtext_safe_zone'],
  maxSpeedFactor: 2.0,
  minSpeedFactor: 0.5,
  supportedAspectRatios: ['9:16', '16:9', '1:1'] as const,
} as const;

export interface EditStoryboardShot {
  id: string;
  order: number;
  title: string;
  assetId: string;
  originalName: string;
  mediaRole: string;
  inSec: number;
  outSec: number;
  durationSec: number;
  speedFactor: number;
  transition: 'cut' | 'crossfade' | 'slide' | 'wipe';
  cameraMotion: 'static' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right';
  brollOverlayAssetId?: string | null;
  brollInSec?: number;
  brollOutSec?: number;
  captionText: string;
  audioGainDb: number;
  locked: boolean;
}

export interface EditStoryboardScene {
  id: string;
  order: number;
  title: string;
  durationSec: number;
  locked: boolean;
  notes: string;
  shots: EditStoryboardShot[];
}

export interface EditStoryboardHierarchy {
  videoTitle: string;
  aspectRatio: '9:16' | '16:9' | '1:1';
  resolution: string;
  fps: number;
  totalDurationSec: number;
  sourceMode: 'native_project' | 'flattened_video' | 'multi_clip';
  shotsCount: number;
  sequences: Array<{
    id: string;
    order: number;
    title: string;
    scenes: EditStoryboardScene[];
  }>;
}

export function resolutionForAspectRatio(aspectRatio: string): string {
  if (aspectRatio === '16:9') return '1280x720';
  if (aspectRatio === '1:1') return '1080x1080';
  return '720x1280';
}

export async function createEditBriefTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    styleRecipeId?: string | null;
    title: string;
    editingGoal: string;
    targetPlatform?: string;
    aspectRatio?: string;
    targetDurationSec?: number;
    captionStyle?: string;
    colorDirection?: string;
    audioDirection?: string;
    constraints?: Record<string, unknown>;
  },
) {
  const proj = await tx.get<any>(`SELECT id, aspect_ratio FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });

  let styleRevId: string | null = null;
  if (params.styleRecipeId) {
    const sty = await tx.get<any>(`SELECT id, current_revision_id FROM em_style_recipes WHERE id = ? AND user_id = ?`, [params.styleRecipeId, params.userId]);
    if (!sty) throw Object.assign(new Error('Style recipe not found'), { status: 404 });
    styleRevId = sty.current_revision_id ?? null;
  }

  const mediaCountRow = await tx.get<{ c: number }>(`SELECT COUNT(*)::int AS c FROM em_project_media WHERE project_id = ? AND user_id = ?`, [params.projectId, params.userId]);
  const clarifications: string[] = [];
  if ((mediaCountRow?.c ?? 0) === 0) {
    clarifications.push('Upload at least one raw footage, B-roll, or existing video asset before generating shots.');
  }

  const ts = now();
  const id = uid('ebrf');
  await tx.run(
    `INSERT INTO em_edit_briefs
     (id, user_id, project_id, style_recipe_id, style_revision_id, title, editing_goal, target_platform, aspect_ratio, target_duration_sec, caption_style, color_direction, audio_direction, constraints_json, clarification_questions_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.userId,
      params.projectId,
      params.styleRecipeId ?? null,
      styleRevId,
      params.title,
      params.editingGoal,
      params.targetPlatform || 'youtube_shorts',
      params.aspectRatio || proj.aspect_ratio || '9:16',
      params.targetDurationSec ?? 45,
      params.captionStyle || 'bold_clean',
      params.colorDirection || 'neutral_balanced',
      params.audioDirection || 'voice_forward_ducking',
      JSON.stringify(params.constraints ?? {}),
      JSON.stringify(clarifications),
      clarifications.length > 0 ? 'draft' : 'ready',
      ts,
      ts,
    ],
  );
  return tx.get<any>(`SELECT * FROM em_edit_briefs WHERE id = ?`, [id]);
}

export async function generateEditStoryboardTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    editBriefId?: string | null;
    styleRecipeId?: string | null;
    goal?: string;
    aspectRatio?: '9:16' | '16:9' | '1:1';
    targetDurationSec?: number;
    removeSilences?: boolean;
  },
) {
  const proj = await tx.get<any>(`SELECT id, COALESCE(title, name) AS name, aspect_ratio FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });

  const media = await tx.all<any>(
    `SELECT m.*, a.original_name, a.mime
     FROM em_project_media m
     JOIN project_assets a ON a.id = m.asset_id
     WHERE m.project_id = ? AND m.user_id = ?
     ORDER BY m.created_at ASC`,
    [params.projectId, params.userId],
  );
  if (media.length === 0) {
    throw Object.assign(new Error('Register and analyze at least one media asset in Edit Studio before generating an Edit Storyboard.'), { status: 400 });
  }

  const segments = await tx.all<any>(
    `SELECT s.*, m.media_role, a.original_name
     FROM em_media_segments s
     JOIN em_project_media m ON m.id = s.media_id
     JOIN project_assets a ON a.id = s.asset_id
     WHERE s.project_id = ? AND s.user_id = ?
     ORDER BY s.quality_score DESC, s.segment_index ASC`,
    [params.projectId, params.userId],
  );

  const transcripts = await tx.all<any>(
    `SELECT * FROM em_transcripts WHERE project_id = ? AND user_id = ?`,
    [params.projectId, params.userId],
  );
  const trByAsset = new Map(transcripts.map((t) => [t.asset_id, t]));

  let styleRev: any = null;
  if (params.styleRecipeId) {
    const sty = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [params.styleRecipeId, params.userId]);
    if (sty?.current_revision_id) {
      styleRev = await tx.get<any>(`SELECT * FROM em_style_recipe_revisions WHERE id = ?`, [sty.current_revision_id]);
    }
  }

  const hasNative = media.some((m) => m.source_origin === 'native_framora_project');
  const hasFlattened = media.some((m) => Boolean(m.is_flattened_warning) || m.source_origin === 'flattened_import');
  const sourceMode: 'native_project' | 'flattened_video' | 'multi_clip' =
    hasNative ? 'native_project' : hasFlattened ? 'flattened_video' : 'multi_clip';

  const ratio: '9:16' | '16:9' | '1:1' = (params.aspectRatio || proj.aspect_ratio || '9:16') as any;
  const targetSec = Math.max(2, Math.min(180, Number(params.targetDurationSec ?? 15)));

  const parseJ = (v: any, fb: any) => (typeof v === 'string' ? JSON.parse(v || JSON.stringify(fb)) : (v ?? fb));
  const pacingRules = parseJ(styleRev?.pacing_rules_json, { avgShotSec: 2.5, silenceGapMaxSec: 0.35 });
  const transRules = parseJ(styleRev?.transition_rules_json, { primary: 'cut' });

  const aRollMedia = media.filter((m) => ['raw_footage', 'existing_framora_video', 'flattened_video'].includes(m.media_role));
  const bRollMedia = media.filter((m) => ['b_roll', 'image_graphic'].includes(m.media_role));
  const primaryList = aRollMedia.length > 0 ? aRollMedia : media.filter((m) => String(m.mime).startsWith('video/'));

  const cutDecisions: Array<Record<string, unknown>> = [];
  const brollMatches: Array<Record<string, unknown>> = [];
  const missingFootage: Array<string> = [];
  const shots: EditStoryboardShot[] = [];

  if (primaryList.length === 0) {
    missingFootage.push('No video footage found; upload MP4/MOV/WebM footage for editing cuts.');
  }

  let accumulatedSec = 0;
  let brollCursor = 0;
  let order = 1;

  for (const m of primaryList) {
    const probe = parseJ(m.probe_json, {});
    const totalDur = Math.max(0.8, Number(probe.duration ?? 4));
    const silences = parseJ(m.silence_intervals_json, []) as Array<{ startSec: number; endSec: number; durationSec: number }>;
    const tr = trByAsset.get(m.asset_id);
    const trWords = parseJ(tr?.words_json, []) as Array<{ word: string; startSec: number; endSec: number }>;

    // Build speech-active keep ranges excluding leading/trailing silence if removeSilences !== false
    let keepRanges: Array<{ startSec: number; endSec: number; reason: string }> = [];
    if (params.removeSilences !== false && silences.length > 0 && totalDur > 1.2) {
      let cur = 0;
      for (const s of silences) {
        if (s.startSec - cur >= 0.6) {
          keepRanges.push({ startSec: cur, endSec: s.startSec, reason: 'Speech / active action before pause' });
        }
        if (s.durationSec >= 0.45) {
          cutDecisions.push({
            assetId: m.asset_id,
            action: 'trim_silence',
            removedRangeSec: [s.startSec, s.endSec],
            reason: `Removed ${s.durationSec.toFixed(2)}s silence interval per pacing rule`,
          });
        }
        cur = Math.min(totalDur, s.endSec);
      }
      if (totalDur - cur >= 0.6) {
        keepRanges.push({ startSec: cur, endSec: totalDur, reason: 'Remaining active segment' });
      }
    }
    if (keepRanges.length === 0) {
      const mSegs = segments.filter((s) => s.asset_id === m.asset_id);
      if (mSegs.length > 0) {
        keepRanges = mSegs.slice(0, 3).map((s) => ({
          startSec: Number(s.start_sec),
          endSec: Number(s.end_sec),
          reason: s.is_best_take ? 'Best-take ranked segment' : 'Detected shot segment',
        }));
      } else {
        keepRanges = [{ startSec: 0, endSec: Math.min(totalDur, Math.max(1, targetSec - accumulatedSec)), reason: 'Full source clip bounded to target duration' }];
      }
    }

    for (const kr of keepRanges) {
      if (accumulatedSec >= targetSec) break;
      const inSec = Number(Math.max(0, kr.startSec).toFixed(3));
      const rawOut = Math.min(totalDur, kr.endSec, inSec + Math.max(1.0, Number(pacingRules.avgShotSec ?? 3.0)));
      const outSec = Number(Math.max(inSec + 0.5, rawOut).toFixed(3));
      const dur = Number((outSec - inSec).toFixed(3));
      if (dur <= 0.3) continue;

      let matchedBroll: any = null;
      if (bRollMedia.length > 0 && order % 2 === 0) {
        matchedBroll = bRollMedia[brollCursor % bRollMedia.length];
        brollCursor++;
        brollMatches.push({
          shotOrder: order,
          brollAssetId: matchedBroll.asset_id,
          brollName: matchedBroll.original_name,
          reason: 'Alternating cutaway to maintain visual rhythm without repeating consecutive clips',
        });
      }

      const wordsInWin = trWords.filter((w) => w.startSec >= inSec && w.startSec <= outSec).map((w) => w.word).slice(0, 7);
      const captionText = wordsInWin.length > 0 ? wordsInWin.join(' ') : (order === 1 ? (proj.name || 'Highlight') : '');

      shots.push({
        id: uid('esht'),
        order,
        title: `Shot ${order} · ${m.original_name}`,
        assetId: m.asset_id,
        originalName: m.original_name,
        mediaRole: m.media_role,
        inSec,
        outSec,
        durationSec: dur,
        speedFactor: 1.0,
        transition: transRules.primary === 'crossfade' && order > 1 ? 'crossfade' : 'cut',
        cameraMotion: order === 1 ? 'zoom_in' : 'static',
        brollOverlayAssetId: matchedBroll?.asset_id ?? null,
        brollInSec: matchedBroll ? 0 : undefined,
        brollOutSec: matchedBroll ? Math.min(dur, 2.5) : undefined,
        captionText,
        audioGainDb: 0,
        locked: false,
      });
      cutDecisions.push({
        shotId: shots[shots.length - 1].id,
        assetId: m.asset_id,
        inSec,
        outSec,
        reason: kr.reason,
      });
      accumulatedSec += dur;
      order++;
    }
  }

  if (accumulatedSec < targetSec * 0.5 && bRollMedia.length === 0) {
    missingFootage.push(
      `Available usable footage (${accumulatedSec.toFixed(1)}s) is shorter than requested target duration (${targetSec}s); upload additional clips or shorten target.`,
    );
  }

  const hierarchy: EditStoryboardHierarchy = {
    videoTitle: proj.name || 'Edited Video',
    aspectRatio: ratio,
    resolution: resolutionForAspectRatio(ratio),
    fps: 30,
    totalDurationSec: Number(accumulatedSec.toFixed(3)),
    sourceMode,
    shotsCount: shots.length,
    sequences: [
      {
        id: uid('eseq'),
        order: 1,
        title: 'Main Edit Sequence',
        scenes: [
          {
            id: uid('escn'),
            order: 1,
            title: 'Opening Hook & Core Edit',
            durationSec: Number(accumulatedSec.toFixed(3)),
            locked: false,
            notes: hasFlattened
              ? 'Flattened import mode: surface cuts, overlays, color, captions, and audio applied non-destructively.'
              : 'Multi-clip non-destructive edit grounded in analyzed source timestamps.',
            shots,
          },
        ],
      },
    ],
  };

  const existingSb = await tx.get<any>(
    `SELECT * FROM em_edit_storyboards WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`,
    [params.projectId, params.userId],
  );
  const ts = now();
  const sbId = existingSb?.id || uid('emsb');
  const maxRev = existingSb
    ? ((await tx.get<{ mx: number }>(`SELECT COALESCE(MAX(revision_number), 0)::int AS mx FROM em_edit_storyboard_revisions WHERE storyboard_id = ?`, [sbId]))?.mx ?? 0)
    : 0;
  const revNum = maxRev + 1;
  const revId = uid('emsbrev');
  const contentHash = sha256Canonical({ hierarchy, cutDecisions, brollMatches, sourceMode });

  if (!existingSb) {
    await tx.run(
      `INSERT INTO em_edit_storyboards (id, user_id, project_id, edit_brief_id, style_recipe_id, current_revision_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
      [sbId, params.userId, params.projectId, params.editBriefId ?? null, params.styleRecipeId ?? null, revId, ts, ts],
    );
  }

  await tx.run(
    `INSERT INTO em_edit_storyboard_revisions
     (id, storyboard_id, user_id, project_id, revision_number, parent_revision_id, source_mode, hierarchy_json, cut_decisions_json, broll_matches_json, missing_footage_json, locked_node_ids_json, qa_notes_json, change_summary, edit_source, content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]'::jsonb, ?, ?, 'generated', ?, ?)`,
    [
      revId,
      sbId,
      params.userId,
      params.projectId,
      revNum,
      existingSb?.current_revision_id ?? null,
      sourceMode,
      JSON.stringify(hierarchy),
      JSON.stringify(cutDecisions),
      JSON.stringify(brollMatches),
      JSON.stringify(missingFootage),
      JSON.stringify(hasFlattened ? ['Flattened source video layer warning acknowledged'] : []),
      params.goal ? `Generated from goal: ${params.goal.slice(0, 120)}` : `Generated storyboard v${revNum}`,
      contentHash,
      ts,
    ],
  );

  await tx.run(
    `UPDATE em_edit_storyboards SET current_revision_id = ?, edit_brief_id = COALESCE(?, edit_brief_id), style_recipe_id = COALESCE(?, style_recipe_id), updated_at = ? WHERE id = ?`,
    [revId, params.editBriefId ?? null, params.styleRecipeId ?? null, ts, sbId],
  );

  await executeBoundedEditAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId,
    orchestratorRunId: uid('eor'),
    agentName: 'EditDirectorAgent',
    input: { shotsCount: shots.length, sourceMode, totalDurationSec: hierarchy.totalDurationSec },
    executor: async () => ({
      output: { sbId, revId, contentHash, shotsCount: shots.length, missingFootage },
      tokensUsed: 140,
    }),
  });

  return {
    storyboard: await tx.get<any>(`SELECT * FROM em_edit_storyboards WHERE id = ?`, [sbId]),
    revision: await tx.get<any>(`SELECT * FROM em_edit_storyboard_revisions WHERE id = ?`, [revId]),
  };
}

export async function updateEditStoryboardRevisionTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    hierarchy: EditStoryboardHierarchy;
    lockedNodeIds?: string[];
    changeSummary?: string;
    editSource?: 'manual_edit' | 'composer_patch' | 'restore';
  },
) {
  const sb = await tx.get<any>(
    `SELECT * FROM em_edit_storyboards WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`,
    [params.projectId, params.userId],
  );
  if (!sb) throw Object.assign(new Error('Edit storyboard not found'), { status: 404 });

  const curRev = await tx.get<any>(`SELECT * FROM em_edit_storyboard_revisions WHERE id = ?`, [sb.current_revision_id]);
  const prevLocks: string[] = curRev
    ? (typeof curRev.locked_node_ids_json === 'string' ? JSON.parse(curRev.locked_node_ids_json || '[]') : curRev.locked_node_ids_json || [])
    : [];

  // Enforce node locks unless caller is merely toggling lockedNodeIds explicitly
  if (prevLocks.length > 0 && curRev) {
    const prevHierarchy: EditStoryboardHierarchy =
      typeof curRev.hierarchy_json === 'string' ? JSON.parse(curRev.hierarchy_json) : curRev.hierarchy_json;
    const mapShots = (h: EditStoryboardHierarchy) => {
      const m = new Map<string, EditStoryboardShot>();
      for (const seq of h.sequences) for (const scn of seq.scenes) for (const sh of scn.shots) m.set(sh.id, sh);
      return m;
    };
    const oldMap = mapShots(prevHierarchy);
    const newMap = mapShots(params.hierarchy);
    for (const lid of prevLocks) {
      const oldS = oldMap.get(lid);
      const newS = newMap.get(lid);
      if (oldS && (!newS || sha256Canonical({ ...oldS, locked: false }) !== sha256Canonical({ ...newS, locked: false }))) {
        throw Object.assign(new Error(`Shot/Scene ${lid} is locked. Unlock before modifying.`), { status: 409, code: 'LOCKED_STORYBOARD_NODE' });
      }
    }
  }

  // Validate asset grounding: every shot assetId must exist in em_project_media for this project
  const allowedAssets = new Set(
    (await tx.all<{ asset_id: string }>(`SELECT asset_id FROM em_project_media WHERE project_id = ? AND user_id = ?`, [params.projectId, params.userId]))
      .map((r) => r.asset_id),
  );
  let totalSec = 0;
  let shotsCount = 0;
  for (const seq of params.hierarchy.sequences) {
    for (const scn of seq.scenes) {
      let scDur = 0;
      for (const sh of scn.shots) {
        if (!allowedAssets.has(sh.assetId)) {
          throw Object.assign(new Error(`Storyboard shot references unregistered asset ${sh.assetId}`), { status: 400 });
        }
        sh.durationSec = Number(Math.max(0.25, (sh.outSec - sh.inSec) / Math.max(0.5, Math.min(2.0, sh.speedFactor || 1))).toFixed(3));
        scDur += sh.durationSec;
        shotsCount++;
      }
      scn.durationSec = Number(scDur.toFixed(3));
      totalSec += scDur;
    }
  }
  params.hierarchy.totalDurationSec = Number(totalSec.toFixed(3));
  params.hierarchy.shotsCount = shotsCount;

  const mx = (await tx.get<{ mx: number }>(`SELECT COALESCE(MAX(revision_number), 0)::int AS mx FROM em_edit_storyboard_revisions WHERE storyboard_id = ?`, [sb.id]))?.mx ?? 0;
  const revId = uid('emsbrev');
  const nextLocks = params.lockedNodeIds ?? prevLocks;
  const contentHash = sha256Canonical({ hierarchy: params.hierarchy, locks: nextLocks });
  const ts = now();

  await tx.run(
    `INSERT INTO em_edit_storyboard_revisions
     (id, storyboard_id, user_id, project_id, revision_number, parent_revision_id, source_mode, hierarchy_json, locked_node_ids_json, change_summary, edit_source, content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      revId,
      sb.id,
      params.userId,
      params.projectId,
      mx + 1,
      sb.current_revision_id,
      params.hierarchy.sourceMode,
      JSON.stringify(params.hierarchy),
      JSON.stringify(nextLocks),
      params.changeSummary || `Revision v${mx + 1}`,
      params.editSource || 'manual_edit',
      contentHash,
      ts,
    ],
  );
  await tx.run(`UPDATE em_edit_storyboards SET current_revision_id = ?, updated_at = ? WHERE id = ?`, [revId, ts, sb.id]);
  return tx.get<any>(`SELECT * FROM em_edit_storyboard_revisions WHERE id = ?`, [revId]);
}

export async function compileAndApproveManifestTx(
  tx: TxClient,
  params: {
    userId: string;
    userEmail: string;
    projectId: string;
    storyboardRevisionId: string;
    storyboardHash: string;
    note?: string;
  },
) {
  const rev = await tx.get<any>(
    `SELECT r.*, sb.style_recipe_id
     FROM em_edit_storyboard_revisions r
     JOIN em_edit_storyboards sb ON sb.id = r.storyboard_id
     WHERE r.id = ? AND r.project_id = ? AND r.user_id = ?`,
    [params.storyboardRevisionId, params.projectId, params.userId],
  );
  if (!rev) throw Object.assign(new Error('Storyboard revision not found'), { status: 404 });

  if (rev.content_hash !== params.storyboardHash) {
    throw Object.assign(
      new Error('Approval denied: storyboard revision hash does not match latest content_hash. Refresh and approve the exact displayed revision.'),
      { status: 409, code: 'REVISION_HASH_MISMATCH' },
    );
  }

  const hierarchy: EditStoryboardHierarchy =
    typeof rev.hierarchy_json === 'string' ? JSON.parse(rev.hierarchy_json) : rev.hierarchy_json;
  if (!hierarchy.sequences?.length || hierarchy.shotsCount === 0) {
    throw Object.assign(new Error('Cannot approve an empty edit storyboard with 0 shots'), { status: 400 });
  }

  let styleRev: any = null;
  if (rev.style_recipe_id) {
    const sty = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [rev.style_recipe_id, params.userId]);
    if (sty?.approved_revision_id || sty?.current_revision_id) {
      styleRev = await tx.get<any>(`SELECT * FROM em_style_recipe_revisions WHERE id = ?`, [sty.approved_revision_id || sty.current_revision_id]);
    }
  }

  const mediaRows = await tx.all<any>(
    `SELECT asset_id, checksum_sha256, media_role FROM em_project_media WHERE project_id = ? AND user_id = ?`,
    [params.projectId, params.userId],
  );
  const checksumMap = Object.fromEntries(mediaRows.map((m) => [m.asset_id, m.checksum_sha256 || '']));

  const operations: Array<Record<string, unknown>> = [];
  const captionCues: Array<Record<string, unknown>> = [];
  let timelineCursor = 0;

  for (const seq of hierarchy.sequences) {
    for (const scn of seq.scenes) {
      for (const sh of scn.shots) {
        if (!checksumMap.hasOwnProperty(sh.assetId)) {
          throw Object.assign(new Error(`Referenced asset ${sh.assetId} missing from project media`), { status: 400 });
        }
        const safeSpeed = Math.max(0.5, Math.min(2.0, Number(sh.speedFactor || 1)));
        const outDur = Number(((sh.outSec - sh.inSec) / safeSpeed).toFixed(3));
        operations.push({
          shotId: sh.id,
          sceneId: scn.id,
          assetId: sh.assetId,
          inSec: sh.inSec,
          outSec: sh.outSec,
          speedFactor: safeSpeed,
          transition: sh.transition,
          cameraMotion: sh.cameraMotion,
          brollOverlayAssetId: sh.brollOverlayAssetId ?? null,
          brollInSec: sh.brollInSec ?? 0,
          brollOutSec: sh.brollOutSec ?? Math.min(outDur, 2.5),
          timelineStartSec: Number(timelineCursor.toFixed(3)),
          timelineEndSec: Number((timelineCursor + outDur).toFixed(3)),
        });
        if (sh.captionText?.trim()) {
          captionCues.push({
            shotId: sh.id,
            text: sh.captionText.trim(),
            startSec: Number(timelineCursor.toFixed(3)),
            endSec: Number((timelineCursor + outDur).toFixed(3)),
          });
        }
        timelineCursor += outDur;
      }
    }
  }

  const parseJ = (v: any, fb: any) => (typeof v === 'string' ? JSON.parse(v || JSON.stringify(fb)) : (v ?? fb));
  const colorGrade = parseJ(styleRev?.color_grade_json, { targetBrightness: 0.5, targetContrast: 0.18, saturationBoost: 1.0 });
  const audioRules = parseJ(styleRev?.audio_mix_rules_json, { targetLufs: -14, maxTruePeakDbtp: -1.0, duckingDb: -16 });

  const manifestId = uid('emman');
  const manifestPayload = {
    storyboardRevisionId: rev.id,
    aspectRatio: hierarchy.aspectRatio,
    resolution: hierarchy.resolution,
    fps: hierarchy.fps,
    operations,
    captionPlan: { cues: captionCues, placement: 'lower_third_safe' },
    audioPlan: { ...audioRules, normalize: true },
    colorGrade,
    sourceChecksums: checksumMap,
  };
  const manifestHash = sha256Canonical(manifestPayload);
  const ts = now();

  await tx.run(
    `INSERT INTO em_edit_manifests
     (id, user_id, project_id, storyboard_id, storyboard_revision_id, style_recipe_id, style_revision_id, manifest_version, aspect_ratio, resolution, fps, renderer_capabilities_json, operations_json, caption_plan_json, audio_plan_json, source_asset_checksums_json, manifest_hash, is_immutable, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '1.0', ?, ?, ?, ?, ?, ?, ?, ?, ?, true, ?)`,
    [
      manifestId,
      params.userId,
      params.projectId,
      rev.storyboard_id,
      rev.id,
      rev.style_recipe_id ?? null,
      styleRev?.id ?? null,
      hierarchy.aspectRatio,
      hierarchy.resolution,
      hierarchy.fps,
      JSON.stringify(EDIT_RENDERER_CAPABILITIES),
      JSON.stringify(operations),
      JSON.stringify(manifestPayload.captionPlan),
      JSON.stringify({ ...manifestPayload.audioPlan, colorGrade }),
      JSON.stringify(checksumMap),
      manifestHash,
      ts,
    ],
  );

  // Supersede prior approvals cleanly & record new exact revision+manifest approval
  await tx.run(
    `UPDATE em_manifest_approvals SET approval_status = 'superseded' WHERE project_id = ? AND user_id = ? AND approval_status = 'approved'`,
    [params.projectId, params.userId],
  );
  const approvalId = uid('emapr');
  await tx.run(
    `INSERT INTO em_manifest_approvals
     (id, user_id, project_id, manifest_id, storyboard_revision_id, manifest_hash, storyboard_hash, approval_status, approved_by_email, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?)`,
    [
      approvalId,
      params.userId,
      params.projectId,
      manifestId,
      rev.id,
      manifestHash,
      rev.content_hash,
      params.userEmail,
      params.note ?? 'Explicit user approval for deterministic edit execution',
      ts,
    ],
  );

  await tx.run(`UPDATE em_edit_storyboard_revisions SET approved_at = ? WHERE id = ?`, [ts, rev.id]);
  await tx.run(`UPDATE em_edit_storyboards SET approved_revision_id = ?, status = 'approved', updated_at = ? WHERE id = ?`, [rev.id, ts, rev.storyboard_id]);

  // Compile deterministic Edit Dependency DAG right alongside the approved manifest
  const dagNodes: Array<Record<string, unknown>> = [];
  const execOrder: string[] = [];
  const trimNodeIds: string[] = [];
  for (const op of operations) {
    const nid = `node_trim_${String(op.shotId)}`;
    const shotCaption = captionCues.find((c) => c.shotId === op.shotId)?.text || '';
    // Extraction/trim cache fingerprint intentionally excludes cumulative timeline offsets
    // so downstream timing shifts reuse untouched shot nodes cleanly from em_edit_node_cache.
    const { timelineStartSec: _ts, timelineEndSec: _te, ...opIntrinsic } = op as Record<string, unknown>;
    const fp = sha256Canonical({
      opIntrinsic,
      shotCaption,
      resolution: hierarchy.resolution,
      fps: hierarchy.fps,
      colorGrade,
      srcChecksum: checksumMap[String(op.assetId)] || '',
      ver: '1',
    });
    dagNodes.push({
      id: nid,
      type: 'extract_trim_shot',
      version: '1',
      shotId: op.shotId,
      dependencyIds: [],
      inputFingerprint: fp,
      config: op,
      state: 'pending',
    });
    execOrder.push(nid);
    trimNodeIds.push(nid);
  }
  const composeId = 'node_compose_master';
  const audioId = 'node_audio_mix';
  const captionId = 'node_caption_overlay';
  const masterId = 'node_encode_loudnorm';
  const qaId = 'node_qa_verify';

  dagNodes.push(
    {
      id: composeId,
      type: 'compose_video',
      version: '1',
      dependencyIds: trimNodeIds,
      inputFingerprint: sha256Canonical({ deps: dagNodes.map((n) => n.inputFingerprint), ratio: hierarchy.aspectRatio, colorGrade }),
      config: { resolution: hierarchy.resolution, fps: hierarchy.fps, colorGrade },
      state: 'pending',
    },
    {
      id: audioId,
      type: 'audio_mix',
      version: '1',
      dependencyIds: [composeId],
      inputFingerprint: sha256Canonical({ dep: composeId, audioPlan: manifestPayload.audioPlan }),
      config: manifestPayload.audioPlan,
      state: 'pending',
    },
    {
      id: captionId,
      type: 'caption_burnin',
      version: '1',
      dependencyIds: [audioId],
      inputFingerprint: sha256Canonical({ dep: audioId, captions: manifestPayload.captionPlan }),
      config: manifestPayload.captionPlan,
      state: 'pending',
    },
    {
      id: masterId,
      type: 'master_encode',
      version: '1',
      dependencyIds: [captionId],
      inputFingerprint: sha256Canonical({ dep: captionId, resolution: hierarchy.resolution }),
      config: { codec: 'h264', pixFmt: 'yuv420p' },
      state: 'pending',
    },
    {
      id: qaId,
      type: 'qa_verification',
      version: '1',
      dependencyIds: [masterId],
      inputFingerprint: sha256Canonical({ dep: masterId, maxPeak: -1.0 }),
      config: { strict: true },
      state: 'pending',
    },
  );
  execOrder.push(composeId, audioId, captionId, masterId, qaId);

  const graphId = uid('emdag');
  await tx.run(
    `INSERT INTO em_edit_graphs (id, user_id, project_id, manifest_id, manifest_hash, graph_hash, nodes_json, execution_order_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'compiled', ?, ?)`,
    [graphId, params.userId, params.projectId, manifestId, manifestHash, sha256Canonical(dagNodes), JSON.stringify(dagNodes), JSON.stringify(execOrder), ts, ts],
  );

  return {
    manifest: await tx.get<any>(`SELECT * FROM em_edit_manifests WHERE id = ?`, [manifestId]),
    approval: await tx.get<any>(`SELECT * FROM em_manifest_approvals WHERE id = ?`, [approvalId]),
    graph: await tx.get<any>(`SELECT * FROM em_edit_graphs WHERE id = ?`, [graphId]),
  };
}
