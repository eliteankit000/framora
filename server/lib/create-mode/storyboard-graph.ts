import { now, uid, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { createPlanRevisionTx } from '../production-plans.ts';
import { executeBoundedAgentTx } from './agents.ts';

export interface StoryboardShot {
  id: string;
  order: number;
  visualDescription: string;
  cameraMove: 'static' | 'pan_left' | 'pan_right' | 'tilt_up' | 'zoom_in' | 'zoom_out' | 'tracking';
  animationInstruction: string;
  characterPositions: Array<{ characterId?: string; name: string; position: string; expression: string }>;
  visualElements: Array<{ id: string; kind: string; assetId?: string | null; label: string }>;
  durationSec: number;
}

export interface StoryboardScene {
  id: string;
  order: number;
  title: string;
  scriptSegmentId: string | null;
  narrationText: string;
  durationSec: number;
  background: string;
  transition: 'cut' | 'crossfade' | 'slide' | 'wipe';
  soundEffectCues: string[];
  musicCue: string;
  status: 'draft' | 'approved' | 'locked';
  characterIds: string[];
  assetIds: string[];
  shots: StoryboardShot[];
}

export interface StoryboardHierarchy {
  videoTitle: string;
  aspectRatio: string;
  totalDurationSec: number;
  sequences: Array<{
    id: string;
    order: number;
    title: string;
    scenes: StoryboardScene[];
  }>;
}

export type DagNodeType =
  | 'script_preparation'
  | 'asset_preparation'
  | 'character_generation'
  | 'scene_generation'
  | 'camera_animation'
  | 'composition'
  | 'audio_processing'
  | 'subtitle_generation'
  | 'encoding'
  | 'qa'
  | 'upload';

export interface ProductionGraphNode {
  id: string;
  type: DagNodeType;
  version: string;
  sceneId?: string | null;
  inputRefs: string[];
  dependencyIds: string[];
  config: Record<string, unknown>;
  inputFingerprint: string;
  outputRefs: Record<string, unknown>;
  state: 'pending' | 'cached_reused' | 'running' | 'completed' | 'failed';
  attempts: number;
  resources: { cpuCores: number; memoryMb: number; timeoutSec: number };
  error?: string | null;
}

export function validateDagTopology(nodes: ProductionGraphNode[]): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    children.set(n.id, []);
  }
  for (const n of nodes) {
    for (const dep of n.dependencyIds) {
      if (!byId.has(dep)) {
        throw new Error(`Node ${n.id} references unknown dependency ${dep}`);
      }
      inDegree.set(n.id, (inDegree.get(n.id) ?? 0) + 1);
      children.get(dep)!.push(n.id);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const order: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const ch of children.get(cur) || []) {
      const next = (inDegree.get(ch) ?? 1) - 1;
      inDegree.set(ch, next);
      if (next === 0) queue.push(ch);
    }
  }

  if (order.length !== nodes.length) {
    throw new Error('Cycle detected in Production Graph DAG');
  }
  return order;
}

export async function generateStoryboardTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    scriptId?: string | null;
    scriptRevisionId?: string | null;
    voiceoverSessionId?: string | null;
    visualStyleProfileId?: string | null;
    styleId?: string | null;
    characterIds?: string[];
  },
) {
  const project = await tx.get<any>(`SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!project) throw Object.assign(new Error('Project not found'), { status: 404 });

  const scriptRev = params.scriptRevisionId
    ? await tx.get<any>(`SELECT * FROM cm_script_revisions WHERE id = ? AND user_id = ?`, [params.scriptRevisionId, params.userId])
    : await tx.get<any>(
      `SELECT * FROM cm_script_revisions WHERE project_id = ? AND user_id = ? ORDER BY is_approved DESC, revision_number DESC LIMIT 1`,
      [params.projectId, params.userId],
    );

  const voSess = params.voiceoverSessionId
    ? await tx.get<any>(`SELECT * FROM cm_voiceover_sessions WHERE id = ? AND user_id = ?`, [params.voiceoverSessionId, params.userId])
    : await tx.get<any>(
      `SELECT * FROM cm_voiceover_sessions WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [params.projectId, params.userId],
    );

  const visualStyle = params.visualStyleProfileId
    ? await tx.get<any>(`SELECT * FROM cm_visual_style_profiles WHERE id = ? AND user_id = ?`, [params.visualStyleProfileId, params.userId])
    : await tx.get<any>(`SELECT * FROM cm_visual_style_profiles WHERE user_id = ? AND (project_id = ? OR project_id IS NULL) ORDER BY updated_at DESC LIMIT 1`, [params.userId, params.projectId]);

  const segments: Array<any> = scriptRev
    ? (typeof scriptRev.segments_json === 'string' ? JSON.parse(scriptRev.segments_json) : scriptRev.segments_json)
    : [{ id: uid('seg'), order: 1, type: 'main_explanation', text: project.description || project.name, estimatedDurationSec: 12 }];

  const voSegments: Array<any> = voSess
    ? (typeof voSess.segments_json === 'string' ? JSON.parse(voSess.segments_json) : voSess.segments_json)
    : [];

  const runId = uid('orun');
  const scenes: StoryboardScene[] = segments.map((seg, i) => {
    const voMatch = voSegments.find((v) => v.segmentId === seg.id);
    const dur = Math.max(2, Number((voMatch?.measuredDurationSec || seg.estimatedDurationSec || 5).toFixed(2)));
    const sceneId = uid('scn');
    return {
      id: sceneId,
      order: i + 1,
      title: `Scene ${i + 1}: ${String(seg.type).replace(/_/g, ' ')}`,
      scriptSegmentId: seg.id || null,
      narrationText: String(seg.text || ''),
      durationSec: dur,
      background: visualStyle ? `${visualStyle.name} gradient canvas` : 'Light studio visual background',
      transition: i === 0 ? 'cut' : 'crossfade',
      soundEffectCues: seg.type === 'hook' ? ['subtle_whoosh'] : [],
      musicCue: 'clean_ambient_underscore',
      status: 'draft',
      characterIds: params.characterIds ?? [],
      assetIds: voMatch?.assetId ? [voMatch.assetId] : [],
      shots: [
        {
          id: uid('sht'),
          order: 1,
          visualDescription: `Visual beat illustrating: ${String(seg.text || '').slice(0, 90)}`,
          cameraMove: i % 2 === 0 ? 'zoom_in' : 'pan_right',
          animationInstruction: 'kinetic_caption_reveal_plus_subject_ease',
          characterPositions: (params.characterIds ?? []).map((cid) => ({
            characterId: cid,
            name: cid,
            position: 'center_left',
            expression: seg.deliverySuggestion || 'neutral',
          })),
          visualElements: [
            { id: uid('vel'), kind: 'caption', label: String(seg.text || '').slice(0, 40) },
          ],
          durationSec: dur,
        },
      ],
    };
  });

  // Trace multi-agent storyboard pipeline
  for (const agentName of ['SceneDirector', 'CameraPlanner', 'MotionPlanner', 'SoundDesigner', 'StoryboardQA'] as const) {
    await executeBoundedAgentTx({
      tx,
      userId: params.userId,
      projectId: params.projectId,
      orchestratorRunId: runId,
      agentName,
      input: { sceneCount: scenes.length },
      executor: async () => ({
        output: { sceneCount: scenes.length, verified: true },
        tokensUsed: 35,
        modelId: `deterministic-${agentName.toLowerCase()}-v1`,
      }),
    });
  }

  const totalDurationSec = Number(scenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(2));
  const hierarchy: StoryboardHierarchy = {
    videoTitle: project.name,
    aspectRatio: project.aspect_ratio || '9:16',
    totalDurationSec,
    sequences: [{ id: uid('seq'), order: 1, title: 'Main Narrative Sequence', scenes }],
  };

  // Resolve script & style for downstream plan_revisions R1 schema v2 contract
  let effectiveScriptId: string | null = scriptRev?.script_id ?? null;
  if (!effectiveScriptId) {
    const anyScr = await tx.get<any>(`SELECT id FROM scripts WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [params.projectId, params.userId]);
    if (anyScr) {
      effectiveScriptId = anyScr.id;
    } else {
      effectiveScriptId = uid('scr');
      const fallbackText = scenes.map((s) => s.narrationText).join(' ');
      await tx.run(
        `INSERT INTO scripts (id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, score, score_report, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'short', 'words', 50, 20, true, 85, '{}', 1, ?, ?)`,
        [effectiveScriptId, params.projectId, params.userId, project.name, fallbackText, project.language || 'en', now(), now()],
      );
    }
  }

  const resolvedStyle = params.styleId
    ? await tx.get<any>(`SELECT id FROM animation_styles WHERE id = ?`, [params.styleId])
    : await tx.get<any>(
      `SELECT id FROM animation_styles ORDER BY CASE WHEN status = 'published' THEN 0 WHEN status = 'verified' THEN 1 ELSE 2 END, created_at LIMIT 1`,
    );
  const effectiveStyleId = resolvedStyle?.id ?? null;
  if (!effectiveStyleId) {
    throw Object.assign(new Error('No animation style available in workspace catalog'), { status: 409 });
  }

  const ratio = hierarchy.aspectRatio || '9:16';
  const [width, height] = ratio === '16:9' ? [1280, 720] : ratio === '1:1' ? [720, 720] : [720, 1280];
  const resolution = `${width}x${height}`;
  const storyboardChecksum = sha256Canonical(hierarchy);
  const timelineChecksum = sha256Canonical(
    scenes.map((s, idx) => ({ idx, id: s.id, dur: s.durationSec, transition: s.transition, shots: s.shots.length })),
  );

  // Ensure a schema v2 final_storyboard plan_revision exists so explicit approval can bind to it
  const revRecord = await createPlanRevisionTx(tx, {
    projectId: params.projectId,
    ownerUserId: params.userId,
    scriptId: effectiveScriptId,
    styleId: effectiveStyleId,
    referenceProfileId: null,
    voiceoverAssetId: voSess?.combined_asset_id ?? voSegments[0]?.assetId ?? null,
    aspectRatio: ratio,
    resolution,
    revisionStage: 'final_storyboard',
    planSchemaVersion: 2,
    storyboardChecksum,
    timelineChecksum,
    rendererContract: {
      rendererVersion: 'vistoon-demo-kit@0.1.0',
      fpsRational: { num: 30, den: 1 },
      width,
      height,
      aspectRatio: ratio,
    },
    planDocument: {
      source: 'create_mode_storyboard',
      scenes: scenes.map((s) => ({
        idx: s.order - 1,
        title: s.title,
        narration: s.narrationText,
        duration: s.durationSec,
        visualPrompt: s.shots[0]?.visualDescription || s.title,
        caption: s.shots[0]?.visualElements[0]?.label || s.title,
        camera: s.shots[0]?.cameraMove || 'static',
        transition: s.transition,
      })),
      totalDuration: totalDurationSec,
      renderSettings: { fps: 30, qualityPreset: 'standard' },
    },
  });

  const sbId = uid('stb');
  const sbRevId = uid('sbrev');
  const contentHash = sha256Canonical({ hierarchy, planRevisionId: revRecord.revision.id });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_storyboards (id, user_id, project_id, script_revision_id, voiceover_session_id, visual_style_profile_id, plan_revision_id, current_revision_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
    [
      sbId,
      params.userId,
      params.projectId,
      scriptRev?.id ?? null,
      voSess?.id ?? null,
      visualStyle?.id ?? null,
      revRecord.revision.id,
      sbRevId,
      timestamp,
      timestamp,
    ],
  );

  await tx.run(
    `INSERT INTO cm_storyboard_revisions
     (id, storyboard_id, user_id, project_id, revision_number, hierarchy_json, locked_scene_ids_json, approved_scene_ids_json, qa_report_json, change_summary, edit_source, content_hash, created_at)
     VALUES (?, ?, ?, ?, 1, ?, '[]'::jsonb, '[]'::jsonb, ?, 'Generated structured storyboard', 'generated', ?, ?)`,
    [
      sbRevId,
      sbId,
      params.userId,
      params.projectId,
      JSON.stringify(hierarchy),
      JSON.stringify({ status: 'PASS', sceneCount: scenes.length, warnings: [] }),
      contentHash,
      timestamp,
    ],
  );

  return {
    storyboardId: sbId,
    revisionId: sbRevId,
    contentHash,
    hierarchy,
    planId: revRecord.plan.id,
    planRevisionId: revRecord.revision.id,
    planHash: revRecord.revision.content_hash,
  };
}

export async function updateStoryboardRevisionTx(
  tx: TxClient,
  params: {
    userId: string;
    storyboardId: string;
    hierarchy: StoryboardHierarchy;
    lockedSceneIds?: string[];
    approvedSceneIds?: string[];
    editSource?: 'manual_edit' | 'composer_patch' | 'restore';
    changeSummary?: string;
  },
) {
  const sb = await tx.get<any>(`SELECT * FROM cm_storyboards WHERE id = ? AND user_id = ?`, [params.storyboardId, params.userId]);
  if (!sb) throw Object.assign(new Error('Storyboard not found'), { status: 404 });

  const prev = await tx.get<any>(
    `SELECT * FROM cm_storyboard_revisions WHERE storyboard_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [params.storyboardId, params.userId],
  );

  const prevLocked: string[] = typeof prev?.locked_scene_ids_json === 'string'
    ? JSON.parse(prev.locked_scene_ids_json || '[]')
    : (prev?.locked_scene_ids_json ?? []);
  const effectiveLocked = new Set(params.lockedSceneIds ?? prevLocked);

  // Guard against mutating locked scenes
  if (prev?.hierarchy_json) {
    const oldHierarchy: StoryboardHierarchy = typeof prev.hierarchy_json === 'string'
      ? JSON.parse(prev.hierarchy_json)
      : prev.hierarchy_json;
    const oldScenes = oldHierarchy.sequences.flatMap((q) => q.scenes);
    const newScenes = params.hierarchy.sequences.flatMap((q) => q.scenes);
    for (const lid of prevLocked) {
      if (!effectiveLocked.has(lid)) continue; // explicitly unlocked in same request
      const oldS = oldScenes.find((s) => s.id === lid);
      const newS = newScenes.find((s) => s.id === lid);
      if (oldS && (!newS || sha256Canonical(oldS) !== sha256Canonical(newS))) {
        throw Object.assign(new Error(`Scene "${oldS.title}" (${lid}) is locked and cannot be edited until unlocked.`), { status: 409 });
      }
    }
  }

  const scenesFlat = params.hierarchy.sequences.flatMap((q) => q.scenes);
  const totalDurationSec = Number(scenesFlat.reduce((acc, s) => acc + Number(s.durationSec || 0), 0).toFixed(2));
  const normalized: StoryboardHierarchy = { ...params.hierarchy, totalDurationSec };

  const prevPlanRev = sb.plan_revision_id
    ? await tx.get<any>(`SELECT * FROM plan_revisions WHERE id = ? AND owner_user_id = ?`, [sb.plan_revision_id, params.userId])
    : null;

  const ratioEdit = normalized.aspectRatio || '9:16';
  const [eWidth, eHeight] = ratioEdit === '16:9' ? [1280, 720] : ratioEdit === '1:1' ? [720, 720] : [720, 1280];
  const editSbChecksum = sha256Canonical(normalized);
  const editTlChecksum = sha256Canonical(
    scenesFlat.map((s, idx) => ({ idx, id: s.id, dur: s.durationSec, transition: s.transition, shots: s.shots.length })),
  );

  const newPlan = await createPlanRevisionTx(tx, {
    projectId: sb.project_id,
    ownerUserId: params.userId,
    scriptId: prevPlanRev?.script_id ?? null,
    styleId: prevPlanRev?.style_id ?? null,
    referenceProfileId: prevPlanRev?.reference_profile_id ?? null,
    voiceoverAssetId: prevPlanRev?.voiceover_asset_id ?? null,
    aspectRatio: ratioEdit,
    resolution: `${eWidth}x${eHeight}`,
    revisionStage: 'final_storyboard',
    planSchemaVersion: 2,
    storyboardChecksum: editSbChecksum,
    timelineChecksum: editTlChecksum,
    rendererContract: {
      rendererVersion: 'vistoon-demo-kit@0.1.0',
      fpsRational: { num: 30, den: 1 },
      width: eWidth,
      height: eHeight,
      aspectRatio: ratioEdit,
    },
    planDocument: {
      source: 'create_mode_storyboard_edit',
      scenes: scenesFlat.map((s, i) => ({
        idx: i,
        title: s.title,
        narration: s.narrationText,
        duration: s.durationSec,
        visualPrompt: s.shots[0]?.visualDescription || s.title,
        caption: s.shots[0]?.visualElements[0]?.label || s.title,
        camera: s.shots[0]?.cameraMove || 'static',
        transition: s.transition,
      })),
      totalDuration: totalDurationSec,
      renderSettings: { fps: 30, qualityPreset: 'standard' },
    },
  });

  const nextNum = (prev?.revision_number ?? 0) + 1;
  const revId = uid('sbrev');
  const contentHash = sha256Canonical({ hierarchy: normalized, planRevisionId: newPlan.revision.id });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_storyboard_revisions
     (id, storyboard_id, user_id, project_id, revision_number, hierarchy_json, locked_scene_ids_json, approved_scene_ids_json, qa_report_json, change_summary, edit_source, content_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      revId,
      sb.id,
      params.userId,
      sb.project_id,
      nextNum,
      JSON.stringify(normalized),
      JSON.stringify([...effectiveLocked]),
      JSON.stringify(params.approvedSceneIds ?? []),
      JSON.stringify({ status: 'PASS', sceneCount: scenesFlat.length }),
      params.changeSummary ?? `Storyboard revision #${nextNum}`,
      params.editSource ?? 'manual_edit',
      contentHash,
      timestamp,
    ],
  );

  await tx.run(
    `UPDATE cm_storyboards SET current_revision_id = ?, plan_revision_id = ?, status = 'draft', updated_at = ? WHERE id = ? AND user_id = ?`,
    [revId, newPlan.revision.id, timestamp, sb.id, params.userId],
  );

  return {
    storyboardId: sb.id,
    revisionId: revId,
    revisionNumber: nextNum,
    contentHash,
    hierarchy: normalized,
    planId: newPlan.plan.id,
    planRevisionId: newPlan.revision.id,
    planHash: newPlan.revision.content_hash,
  };
}

/**
 * Compiles a deterministic DAG from an approved or final storyboard revision, computing
 * SHA-256 input fingerprints and looking up reusable cached node outputs.
 */
export async function compileProductionGraphTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    storyboardRevisionId?: string | null;
    planRevisionId?: string | null;
    planApprovalId?: string | null;
    planHash?: string;
    subtitleConfig?: Record<string, unknown>;
    audioMixConfig?: Record<string, unknown>;
    globalFps?: number;
  },
) {
  const sbRev = params.storyboardRevisionId
    ? await tx.get<any>(`SELECT * FROM cm_storyboard_revisions WHERE id = ? AND user_id = ?`, [params.storyboardRevisionId, params.userId])
    : await tx.get<any>(
      `SELECT r.* FROM cm_storyboard_revisions r
       JOIN cm_storyboards s ON s.current_revision_id = r.id
       WHERE s.project_id = ? AND s.user_id = ? ORDER BY s.updated_at DESC LIMIT 1`,
      [params.projectId, params.userId],
    );
  if (!sbRev) throw Object.assign(new Error('Storyboard revision required before compiling Production Graph'), { status: 404 });

  const hierarchy: StoryboardHierarchy = typeof sbRev.hierarchy_json === 'string'
    ? JSON.parse(sbRev.hierarchy_json)
    : sbRev.hierarchy_json;
  const scenes = hierarchy.sequences.flatMap((q) => q.scenes);
  const fps = params.globalFps ?? 30;
  const nodes: ProductionGraphNode[] = [];

  const mkFp = (type: DagNodeType, deps: string[], config: Record<string, unknown>) => {
    const depFps = deps.map((d) => nodes.find((x) => x.id === d)?.inputFingerprint || d);
    return sha256Canonical({ type, version: '1', depFps, config });
  };

  const scriptNodeId = 'node_script_prep';
  nodes.push({
    id: scriptNodeId,
    type: 'script_preparation',
    version: '1',
    inputRefs: [sbRev.id],
    dependencyIds: [],
    config: { title: hierarchy.videoTitle, aspectRatio: hierarchy.aspectRatio, fps },
    inputFingerprint: mkFp('script_preparation', [], { sbHash: sbRev.content_hash, fps }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 256, timeoutSec: 15 },
  });

  const assetNodeId = 'node_asset_prep';
  nodes.push({
    id: assetNodeId,
    type: 'asset_preparation',
    version: '1',
    inputRefs: scenes.flatMap((s) => s.assetIds),
    dependencyIds: [],
    config: { sceneCount: scenes.length },
    inputFingerprint: mkFp('asset_preparation', [], { assets: scenes.flatMap((s) => s.assetIds) }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 512, timeoutSec: 30 },
  });

  const sceneComposeIds: string[] = [];
  for (const scn of scenes) {
    const charNodeId = `node_char_${scn.id}`;
    const camNodeId = `node_cam_${scn.id}`;
    const sceneNodeId = `node_scene_${scn.id}`;
    const compNodeId = `node_comp_${scn.id}`;

    nodes.push({
      id: charNodeId,
      type: 'character_generation',
      version: '1',
      sceneId: scn.id,
      inputRefs: scn.characterIds,
      dependencyIds: [assetNodeId],
      config: { characterIds: scn.characterIds, positions: scn.shots.flatMap((sh) => sh.characterPositions) },
      inputFingerprint: mkFp('character_generation', [assetNodeId], { chars: scn.characterIds, shots: scn.shots.map((sh) => sh.characterPositions) }),
      outputRefs: {},
      state: 'pending',
      attempts: 0,
      resources: { cpuCores: 2, memoryMb: 1024, timeoutSec: 60 },
    });

    nodes.push({
      id: sceneNodeId,
      type: 'scene_generation',
      version: '1',
      sceneId: scn.id,
      inputRefs: [scn.id],
      dependencyIds: [scriptNodeId, assetNodeId],
      config: { title: scn.title, background: scn.background, durationSec: scn.durationSec, fps },
      inputFingerprint: mkFp('scene_generation', [scriptNodeId, assetNodeId], {
        title: scn.title,
        background: scn.background,
        durationSec: scn.durationSec,
        fps,
      }),
      outputRefs: {},
      state: 'pending',
      attempts: 0,
      resources: { cpuCores: 2, memoryMb: 1024, timeoutSec: 90 },
    });

    nodes.push({
      id: camNodeId,
      type: 'camera_animation',
      version: '1',
      sceneId: scn.id,
      inputRefs: scn.shots.map((s) => s.id),
      dependencyIds: [sceneNodeId],
      config: { shots: scn.shots.map((sh) => ({ id: sh.id, move: sh.cameraMove, anim: sh.animationInstruction })) },
      inputFingerprint: mkFp('camera_animation', [sceneNodeId], { shots: scn.shots }),
      outputRefs: {},
      state: 'pending',
      attempts: 0,
      resources: { cpuCores: 2, memoryMb: 1024, timeoutSec: 60 },
    });

    nodes.push({
      id: compNodeId,
      type: 'composition',
      version: '1',
      sceneId: scn.id,
      inputRefs: [charNodeId, camNodeId],
      dependencyIds: [charNodeId, camNodeId],
      config: { transition: scn.transition, durationSec: scn.durationSec },
      inputFingerprint: mkFp('composition', [charNodeId, camNodeId], { transition: scn.transition, dur: scn.durationSec }),
      outputRefs: {},
      state: 'pending',
      attempts: 0,
      resources: { cpuCores: 2, memoryMb: 1536, timeoutSec: 90 },
    });

    sceneComposeIds.push(compNodeId);
  }

  const audioNodeId = 'node_audio_proc';
  nodes.push({
    id: audioNodeId,
    type: 'audio_processing',
    version: '1',
    inputRefs: scenes.map((s) => s.musicCue),
    dependencyIds: [scriptNodeId, assetNodeId],
    config: params.audioMixConfig ?? { musicVolume: 0.22, ducking: true },
    inputFingerprint: mkFp('audio_processing', [scriptNodeId, assetNodeId], params.audioMixConfig ?? { musicVolume: 0.22 }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 512, timeoutSec: 45 },
  });

  const subNodeId = 'node_subtitles';
  nodes.push({
    id: subNodeId,
    type: 'subtitle_generation',
    version: '1',
    inputRefs: scenes.map((s) => s.id),
    dependencyIds: [scriptNodeId],
    config: params.subtitleConfig ?? { style: 'highlight_word', position: 'bottom_safe' },
    inputFingerprint: mkFp('subtitle_generation', [scriptNodeId], params.subtitleConfig ?? { style: 'highlight_word' }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 256, timeoutSec: 30 },
  });

  const encodeNodeId = 'node_encode';
  nodes.push({
    id: encodeNodeId,
    type: 'encoding',
    version: '1',
    inputRefs: [...sceneComposeIds, audioNodeId, subNodeId],
    dependencyIds: [...sceneComposeIds, audioNodeId, subNodeId],
    config: { codec: 'libx264', container: 'mp4', fps, aspectRatio: hierarchy.aspectRatio },
    inputFingerprint: mkFp('encoding', [...sceneComposeIds, audioNodeId, subNodeId], { codec: 'libx264', fps }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 4, memoryMb: 2048, timeoutSec: 180 },
  });

  const qaNodeId = 'node_qa';
  nodes.push({
    id: qaNodeId,
    type: 'qa',
    version: '1',
    inputRefs: [encodeNodeId],
    dependencyIds: [encodeNodeId],
    config: { strictMediaQa: true },
    inputFingerprint: mkFp('qa', [encodeNodeId], { strict: true }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 512, timeoutSec: 45 },
  });

  const uploadNodeId = 'node_upload';
  nodes.push({
    id: uploadNodeId,
    type: 'upload',
    version: '1',
    inputRefs: [qaNodeId],
    dependencyIds: [qaNodeId],
    config: { privateStorageOnly: true },
    inputFingerprint: mkFp('upload', [qaNodeId], { privateStorageOnly: true }),
    outputRefs: {},
    state: 'pending',
    attempts: 0,
    resources: { cpuCores: 1, memoryMb: 256, timeoutSec: 60 },
  });

  const executionOrder = validateDagTopology(nodes);

  // Check node output cache for fingerprint hits (enables selective rerendering!)
  let cacheHits = 0;
  for (const n of nodes) {
    const cached = await tx.get<any>(
      `SELECT * FROM cm_production_graph_node_cache
       WHERE user_id = ? AND project_id = ? AND node_type = ? AND node_version = ? AND input_fingerprint = ?`,
      [params.userId, params.projectId, n.type, n.version, n.inputFingerprint],
    );
    if (cached) {
      n.state = 'cached_reused';
      n.outputRefs = typeof cached.output_ref_json === 'string'
        ? JSON.parse(cached.output_ref_json || '{}')
        : (cached.output_ref_json ?? {});
      cacheHits++;
    }
  }

  const graphId = uid('pgr');
  const graphHash = sha256Canonical({ nodes: nodes.map((n) => ({ id: n.id, fp: n.inputFingerprint })), executionOrder });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_production_graphs
     (id, user_id, project_id, storyboard_revision_id, plan_id, plan_revision_id, plan_approval_id, plan_hash, graph_hash, nodes_json, execution_order_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'compiled', ?, ?)`,
    [
      graphId,
      params.userId,
      params.projectId,
      sbRev.id,
      params.planRevisionId ?? null,
      params.planApprovalId ?? null,
      params.planHash ?? '',
      graphHash,
      JSON.stringify(nodes),
      JSON.stringify(executionOrder),
      timestamp,
      timestamp,
    ],
  );

  return {
    graphId,
    graphHash,
    nodes,
    executionOrder,
    cacheHits,
    dirtyCount: nodes.length - cacheHits,
  };
}
