import { Router } from 'express';
import { z } from 'zod';
import { now, withTransaction } from '../db.ts';
import { requireVerifiedEmail } from '../lib/auth.ts';
import { approvePlanRevisionTx } from '../lib/production-plans.ts';
import {
  analyzeVisualReferencesTx,
  createOrUpdateCharacterTx,
  upsertAssetMetadataTx,
} from '../lib/create-mode/visuals-assets.ts';
import {
  compileProductionGraphTx,
  generateStoryboardTx,
  updateStoryboardRevisionTx,
  type StoryboardHierarchy,
} from '../lib/create-mode/storyboard-graph.ts';
import {
  PLATFORM_EXPORT_CONFIGS,
  createPlatformExportTx,
  getRenderMonitorDashboardTx,
  initializeTimelineFromStoryboardTx,
  mutateTimelineTx,
  runRenderPreflightTx,
  type SocialPlatformId,
} from '../lib/create-mode/timeline-exports.ts';

export const createModeProductionRouter = Router();

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

/* ==================== MODULE H & I: VISUAL STYLES, ASSETS & CHARACTERS ==================== */

createModeProductionRouter.get('/visual-styles', async (req, res, next) => {
  try {
    const profiles = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_visual_styles' },
      (tx) => tx.all<any>(`SELECT * FROM cm_visual_style_profiles WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]),
    );
    return res.json({ profiles });
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.post('/visual-styles', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().optional().nullable(),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(600).optional(),
    applicationMode: z.enum(['faithful', 'enhanced_cinematic', 'original_framora']).optional(),
    sourceAssetIds: z.array(z.string()).optional().default([]),
    rightsConfirmed: z.boolean().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid visual style request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_analyze_visual_ref' },
      (tx) => analyzeVisualReferencesTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/visual-styles/:id/approve', requireVerifiedEmail, async (req, res, next) => {
  try {
    const updated = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_approve_visual_style' },
      async (tx) => {
        const p = await tx.get<any>(`SELECT * FROM cm_visual_style_profiles WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!p) return null;
        if (!p.rights_confirmed) throw Object.assign(new Error('Confirm rights before approving'), { status: 409 });
        const ts = now();
        await tx.run(
          `UPDATE cm_visual_style_profiles SET is_approved = true, approved_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          [ts, ts, p.id, req.user!.id],
        );
        return { id: p.id, approved: true, approvedAt: ts };
      },
    );
    if (!updated) return res.status(404).json({ error: 'Visual style profile not found' });
    return res.json(updated);
  } catch (err: any) {
    if (err?.status === 409) return res.status(409).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.get('/assets', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  try {
    const assets = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_assets' },
      async (tx) => {
        const rows = projectId
          ? await tx.all<any>(
            `SELECT a.*, m.category, m.display_name, m.license_type, m.rights_holder, m.rights_confirmed, m.archived
             FROM project_assets a
             LEFT JOIN cm_project_asset_metadata m ON m.asset_id = a.id
             WHERE a.user_id = ? AND a.project_id = ?
             ORDER BY a.created_at DESC LIMIT 200`,
            [req.user!.id, projectId],
          )
          : await tx.all<any>(
            `SELECT a.*, m.category, m.display_name, m.license_type, m.rights_holder, m.rights_confirmed, m.archived
             FROM project_assets a
             LEFT JOIN cm_project_asset_metadata m ON m.asset_id = a.id
             WHERE a.user_id = ?
             ORDER BY a.created_at DESC LIMIT 200`,
            [req.user!.id],
          );
        return rows.filter((r) => {
          if (category && (r.category || 'other') !== category) return false;
          if (q && !String(r.display_name || r.original_name || '').toLowerCase().includes(q)) return false;
          return true;
        });
      },
    );
    return res.json({ assets });
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.patch('/assets/:assetId/metadata', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    category: z.enum([
      'characters', 'backgrounds', 'images', 'videos', 'voiceovers',
      'music', 'sound_effects', 'fonts', 'logos', 'illustrations', 'overlays', 'other',
    ]),
    displayName: z.string().max(160).optional(),
    licenseType: z.string().max(80).optional(),
    rightsHolder: z.string().max(160).optional(),
    rightsConfirmed: z.boolean().optional(),
    archived: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid asset metadata payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_upsert_asset_meta' },
      (tx) => upsertAssetMetadataTx(tx, { userId: req.user!.id, assetId: String(req.params.assetId), ...parsed.data }),
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409 || err?.status === 422) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.get('/characters', async (req, res, next) => {
  try {
    const characters = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_characters' },
      async (tx) => {
        const chars = await tx.all<any>(`SELECT * FROM cm_characters WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]);
        const revs = await tx.all<any>(`SELECT * FROM cm_character_revisions WHERE user_id = ? ORDER BY revision_number DESC`, [req.user!.id]);
        return chars.map((c) => ({
          ...c,
          revisions: revs.filter((r) => r.character_id === c.id),
        }));
      },
    );
    return res.json({ characters });
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.post('/characters', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().optional().nullable(),
    characterId: z.string().optional(),
    name: z.string().trim().min(1).max(120),
    appearance: z.record(z.string(), z.unknown()),
    proportions: z.record(z.string(), z.unknown()).optional(),
    colors: z.record(z.string(), z.unknown()).optional(),
    clothing: z.record(z.string(), z.unknown()).optional(),
    expressions: z.array(z.string()).optional(),
    referenceAssetIds: z.array(z.string()).optional(),
    animationConstraints: z.record(z.string(), z.unknown()).optional(),
    approve: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid character payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_upsert_character' },
      (tx) => createOrUpdateCharacterTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409 || err?.status === 422) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

/* ==================== MODULE K & L: STORYBOARD STUDIO & PRODUCTION GRAPH ==================== */

createModeProductionRouter.get('/storyboards', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_storyboards' },
      async (tx) => {
        const storyboards = await tx.all<any>(`SELECT * FROM cm_storyboards WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`, [projectId, req.user!.id]);
        const revisions = await tx.all<any>(`SELECT * FROM cm_storyboard_revisions WHERE project_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 40`, [projectId, req.user!.id]);
        return { storyboards, revisions };
      },
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.post('/storyboards/generate', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    scriptId: z.string().optional().nullable(),
    scriptRevisionId: z.string().optional().nullable(),
    voiceoverSessionId: z.string().optional().nullable(),
    visualStyleProfileId: z.string().optional().nullable(),
    styleId: z.string().optional().nullable(),
    characterIds: z.array(z.string()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid storyboard request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_generate_storyboard' },
      (tx) => generateStoryboardTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409 || err?.status === 422) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/storyboards/:id/revisions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    hierarchy: z.record(z.string(), z.unknown()),
    lockedSceneIds: z.array(z.string()).optional(),
    approvedSceneIds: z.array(z.string()).optional(),
    editSource: z.enum(['manual_edit', 'composer_patch', 'restore']).optional(),
    changeSummary: z.string().max(300).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid storyboard revision payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_update_storyboard' },
      (tx) => updateStoryboardRevisionTx(tx, {
        userId: req.user!.id,
        storyboardId: String(req.params.id),
        hierarchy: parsed.data.hierarchy as unknown as StoryboardHierarchy,
        lockedSceneIds: parsed.data.lockedSceneIds,
        approvedSceneIds: parsed.data.approvedSceneIds,
        editSource: parsed.data.editSource,
        changeSummary: parsed.data.changeSummary,
      }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/storyboards/:id/composer-patch', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    instruction: z.string().trim().min(2).max(1000),
    sceneIndex: z.number().int().min(1).optional(),
    apply: z.boolean().optional().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid storyboard composer patch' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_composer_storyboard_patch' },
      async (tx) => {
        const sb = await tx.get<any>(`SELECT * FROM cm_storyboards WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!sb) throw Object.assign(new Error('Storyboard not found'), { status: 404 });
        const rev = await tx.get<any>(`SELECT * FROM cm_storyboard_revisions WHERE id = ? AND user_id = ?`, [sb.current_revision_id, req.user!.id]);
        const hierarchy: StoryboardHierarchy = safeJson(rev.hierarchy_json, { videoTitle: '', aspectRatio: '9:16', totalDurationSec: 0, sequences: [] });
        const lockedIds = new Set<string>(safeJson(rev.locked_scene_ids_json, []));

        const sceneNumMatch = parsed.data.instruction.match(/scene\s+(\d+)/i);
        const targetOrder = parsed.data.sceneIndex ?? (sceneNumMatch ? Number.parseInt(sceneNumMatch[1], 10) : 1);

        const nextHierarchy: StoryboardHierarchy = {
          ...hierarchy,
          sequences: hierarchy.sequences.map((seq) => ({
            ...seq,
            scenes: seq.scenes.map((scn) => {
              if (scn.order !== targetOrder || lockedIds.has(scn.id)) return scn;
              const nextShots = scn.shots.map((sh) => ({
                ...sh,
                cameraMove: /close-up|dramatic|zoom/i.test(parsed.data.instruction) ? ('zoom_in' as const) : sh.cameraMove,
                animationInstruction: /dramatic/i.test(parsed.data.instruction) ? 'high_contrast_dramatic_ease' : sh.animationInstruction,
              }));
              const reduceMatch = parsed.data.instruction.match(/(?:reduce|set).*(?:to\s+)?(\d+)\s*s/i);
              const nextDur = reduceMatch ? Math.max(2, Number.parseInt(reduceMatch[1], 10)) : scn.durationSec;
              return {
                ...scn,
                durationSec: nextDur,
                transition: /smooth|crossfade/i.test(parsed.data.instruction) ? ('crossfade' as const) : scn.transition,
                shots: nextShots,
              };
            }),
          })),
        };

        if (!parsed.data.apply) {
          return { applied: false, targetSceneOrder: targetOrder, proposedHierarchy: nextHierarchy };
        }

        const updated = await updateStoryboardRevisionTx(tx, {
          userId: req.user!.id,
          storyboardId: sb.id,
          hierarchy: nextHierarchy,
          editSource: 'composer_patch',
          changeSummary: `Composer patch: ${parsed.data.instruction.slice(0, 120)}`,
        });
        return { applied: true, ...updated };
      },
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/storyboards/:id/approve', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({ note: z.string().max(300).optional() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid storyboard approval' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_approve_storyboard' },
      async (tx) => {
        const sb = await tx.get<any>(`SELECT * FROM cm_storyboards WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!sb) throw Object.assign(new Error('Storyboard not found'), { status: 404 });
        const planRev = await tx.get<any>(`SELECT * FROM plan_revisions WHERE id = ? AND owner_user_id = ?`, [sb.plan_revision_id, req.user!.id]);
        if (!planRev) throw Object.assign(new Error('Linked plan revision missing'), { status: 409 });

        const approval = await approvePlanRevisionTx(tx, {
          projectId: sb.project_id,
          userId: req.user!.id,
          userEmail: req.user!.email,
          planRevisionId: planRev.id,
          planHash: planRev.content_hash,
          note: parsed.data.note,
        });
        const ts = now();
        await tx.run(
          `UPDATE cm_storyboards SET approved_revision_id = current_revision_id, status = 'approved', updated_at = ? WHERE id = ? AND user_id = ?`,
          [ts, sb.id, req.user!.id],
        );
        await tx.run(
          `UPDATE cm_storyboard_revisions SET approved_at = ? WHERE id = ? AND user_id = ?`,
          [ts, sb.current_revision_id, req.user!.id],
        );
        return { storyboardId: sb.id, planRevisionId: planRev.id, planHash: planRev.content_hash, approvalId: approval.id };
      },
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/graphs/compile', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    storyboardRevisionId: z.string().optional().nullable(),
    planRevisionId: z.string().optional().nullable(),
    planApprovalId: z.string().optional().nullable(),
    planHash: z.string().optional(),
    globalFps: z.number().int().min(15).max(60).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid graph compile request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_compile_graph' },
      (tx) => compileProductionGraphTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409 || err?.status === 422) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

/* ==================== MODULE M, N, O, P, Q: PREFLIGHT, MONITOR, TIMELINE & EXPORTS ==================== */

createModeProductionRouter.post('/render/preflight', async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    planRevisionId: z.string().min(1),
    planHash: z.string().min(1),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'projectId, planRevisionId, and planHash required' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_render_preflight' },
      (tx) => runRenderPreflightTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.json(out);
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.get('/render/monitor', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });

  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_render_monitor' },
      (tx) => getRenderMonitorDashboardTx(tx, { userId: req.user!.id, projectId }),
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.get('/timelines', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_timelines' },
      async (tx) => {
        const timelines = await tx.all<any>(`SELECT * FROM cm_timelines WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`, [projectId, req.user!.id]);
        const revisions = await tx.all<any>(`SELECT * FROM cm_timeline_revisions WHERE project_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 30`, [projectId, req.user!.id]);
        return { timelines, revisions };
      },
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.post('/timelines/initialize', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    storyboardRevisionId: z.string().optional().nullable(),
    renderJobId: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'projectId is required' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_init_timeline' },
      (tx) => initializeTimelineFromStoryboardTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409 || err?.status === 422) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.post('/timelines/:id/revisions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    clips: z.array(z.record(z.string(), z.unknown())).optional(),
    tracks: z.array(z.record(z.string(), z.unknown())).optional(),
    markers: z.array(z.object({ id: z.string(), timeMs: z.number(), label: z.string() })).optional(),
    selectedIdsForValidation: z.array(z.string()).optional(),
    multiOpName: z.string().optional(),
    editSource: z.enum(['manual_edit', 'composer_patch', 'undo', 'redo', 'restore']).optional(),
    summary: z.string().max(300).optional(),
    triggerSelectiveGraphCheck: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid timeline mutation payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_mutate_timeline' },
      (tx) => mutateTimelineTx(tx, {
        userId: req.user!.id,
        timelineId: String(req.params.id),
        clips: parsed.data.clips as any,
        tracks: parsed.data.tracks as any,
        markers: parsed.data.markers,
        selectedIdsForValidation: parsed.data.selectedIdsForValidation,
        multiOpName: parsed.data.multiOpName,
        editSource: parsed.data.editSource,
        summary: parsed.data.summary,
        triggerSelectiveGraphCheck: parsed.data.triggerSelectiveGraphCheck,
      }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message, conflicts: err.conflicts });
    return next(err);
  }
});

createModeProductionRouter.post('/timelines/:id/composer-patch', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    instruction: z.string().trim().min(2).max(1000),
    selectedClipIds: z.array(z.string()).optional(),
    apply: z.boolean().optional().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid timeline composer patch' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_composer_timeline_patch' },
      async (tx) => {
        const rev = await tx.get<any>(
          `SELECT * FROM cm_timeline_revisions WHERE timeline_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
          [String(req.params.id), req.user!.id],
        );
        if (!rev) throw Object.assign(new Error('Timeline not found'), { status: 404 });
        const clips = safeJson<any[]>(rev.clips_json, []);
        const targetIds = new Set(parsed.data.selectedClipIds?.length ? parsed.data.selectedClipIds : clips.map((c) => c.id));
        const nextClips = clips.map((c) => {
          if (!targetIds.has(c.id)) return c;
          const nextProps = { ...c.properties };
          if (/warmer/i.test(parsed.data.instruction) && c.kind === 'video') nextProps.warmth = 0.25;
          if (/transition/i.test(parsed.data.instruction) && c.kind === 'effect') nextProps.durationMs = 200;
          if (/quieter|lower.*music/i.test(parsed.data.instruction) && c.kind === 'audio') nextProps.volume = 0.14;
          return { ...c, properties: nextProps };
        });

        if (!parsed.data.apply) {
          return {
            applied: false,
            affectedClipIds: [...targetIds],
            instruction: parsed.data.instruction,
            previewClipsCount: nextClips.length,
            requiresApproval: false,
          };
        }

        const updated = await mutateTimelineTx(tx, {
          userId: req.user!.id,
          timelineId: String(req.params.id),
          clips: nextClips,
          editSource: 'composer_patch',
          summary: `Composer timeline edit: ${parsed.data.instruction.slice(0, 120)}`,
          triggerSelectiveGraphCheck: true,
        });
        return { applied: true, ...updated };
      },
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeProductionRouter.get('/exports/platforms', (_req, res) => {
  res.json({ platforms: Object.values(PLATFORM_EXPORT_CONFIGS) });
});

createModeProductionRouter.get('/exports', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  try {
    const exportsList = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_exports' },
      (tx) => tx.all<any>(`SELECT * FROM cm_platform_exports WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC`, [projectId, req.user!.id]),
    );
    return res.json({ exports: exportsList });
  } catch (err) {
    return next(err);
  }
});

createModeProductionRouter.post('/exports', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    platform: z.enum([
      'youtube', 'youtube_shorts', 'instagram_reels', 'tiktok',
      'facebook', 'linkedin', 'pinterest', 'snapchat', 'x',
    ]),
    sourceVideoAssetId: z.string().optional().nullable(),
    timelineRevisionId: z.string().optional().nullable(),
    sourceRenderJobId: z.string().optional().nullable(),
    trimStartSec: z.number().min(0).optional(),
    trimEndSec: z.number().positive().optional().nullable(),
    executeFfmpegNow: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid export request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_create_export' },
      (tx) => createPlatformExportTx(tx, {
        userId: req.user!.id,
        projectId: parsed.data.projectId,
        platform: parsed.data.platform as SocialPlatformId,
        sourceVideoAssetId: parsed.data.sourceVideoAssetId,
        timelineRevisionId: parsed.data.timelineRevisionId,
        sourceRenderJobId: parsed.data.sourceRenderJobId,
        trimStartSec: parsed.data.trimStartSec,
        trimEndSec: parsed.data.trimEndSec,
        executeFfmpegNow: parsed.data.executeFfmpegNow,
      }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});
