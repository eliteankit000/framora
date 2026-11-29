import { Router } from 'express';
import { z } from 'zod';
import { now, withTransaction } from '../db.ts';
import { requireVerifiedEmail } from '../lib/auth.ts';
import { generateSignedAssetUrl } from './storage.ts';
import { PLATFORM_EXPORT_CONFIGS, type SocialPlatformId } from '../lib/create-mode/timeline-exports.ts';
import {
  analyzeProjectMediaOutsideTx,
  attachTranscriptTx,
  registerEditMediaTx,
  searchProjectMediaTx,
} from '../lib/edit-mode/footage-intelligence.ts';
import {
  addStyleRecipeRevisionTx,
  analyzeReferenceStyleOutsideTx,
  cloneStyleRecipeTx,
} from '../lib/edit-mode/reference-styles.ts';
import {
  compileAndApproveManifestTx,
  createEditBriefTx,
  generateEditStoryboardTx,
  updateEditStoryboardRevisionTx,
} from '../lib/edit-mode/director-storyboard.ts';
import { executeApprovedEditJob } from '../lib/edit-mode/editing-engine.ts';
import {
  applyProposalAndOptionallyRender,
  createAndExecutePlatformExport,
  createEditProposalTx,
  redoTimelineRevisionAndOptionallyRender,
  repurposeLongVideoToShortsTx,
  undoTimelineRevisionAndOptionallyRender,
} from '../lib/edit-mode/selective-edit.ts';

export const editModeStudioRouter = Router();

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v || JSON.stringify(fb)) as T; } catch { return fb; }
  }
  return v as T;
}

/* ==================== MEDIA INTAKE & FOOTAGE INTELLIGENCE ==================== */

editModeStudioRouter.get('/projects/:projectId/media', async (req, res, next) => {
  const projectId = String(req.params.projectId);
  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_list_media' },
      async (tx) => {
        const proj = await tx.get<any>(`SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [projectId, req.user!.id]);
        if (!proj) return null;
        const media = await tx.all<any>(
          `SELECT m.*, a.original_name, a.mime, a.size, a.storage_key, a.duration
           FROM em_project_media m
           JOIN project_assets a ON a.id = m.asset_id
           WHERE m.project_id = ? AND m.user_id = ?
           ORDER BY m.created_at DESC`,
          [projectId, req.user!.id],
        );
        const segments = await tx.all<any>(
          `SELECT * FROM em_media_segments WHERE project_id = ? AND user_id = ? ORDER BY quality_score DESC, segment_index ASC`,
          [projectId, req.user!.id],
        );
        const transcripts = await tx.all<any>(
          `SELECT * FROM em_transcripts WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`,
          [projectId, req.user!.id],
        );
        return { media, segments, transcripts };
      },
    );
    if (!out) return res.status(404).json({ error: 'Project not found' });
    return res.json(out);
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/media', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    assetId: z.string().min(1),
    mediaRole: z.enum([
      'raw_footage', 'b_roll', 'voiceover', 'music', 'sound_effect',
      'image_graphic', 'logo_watermark', 'font_file', 'reference_video',
      'reference_image', 'existing_framora_video', 'flattened_video', 'other',
    ]).optional(),
    sourceOrigin: z.enum(['uploaded', 'native_framora_project', 'flattened_import']).optional(),
    sourceProjectId: z.string().optional().nullable(),
    rightsConfirmed: z.boolean().optional().default(true),
    notes: z.string().max(400).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid media intake payload' });

  try {
    const media = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_register_media' },
      (tx) => registerEditMediaTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.status(201).json({ media });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/media/analyze', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({ assetIds: z.array(z.string()).optional() }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid analyze payload' });

  try {
    const results = await analyzeProjectMediaOutsideTx({
      userId: req.user!.id,
      projectId: String(req.params.projectId),
      assetIds: parsed.data.assetIds,
    });
    return res.json({ analyzed: results });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/transcripts', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    assetId: z.string().min(1),
    language: z.string().max(16).optional().default('en'),
    fullText: z.string().min(1).max(100000),
    segments: z.array(z.object({ startSec: z.number(), endSec: z.number(), text: z.string() })).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transcript payload' });

  try {
    const transcript = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_attach_transcript' },
      (tx) => attachTranscriptTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.status(201).json({ transcript });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.get('/projects/:projectId/media/search', async (req, res, next) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) return res.json({ matches: [] });
  try {
    const matches = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_search_media' },
      (tx) => searchProjectMediaTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), query: q }),
    );
    return res.json({ matches });
  } catch (err) {
    return next(err);
  }
});

/* ==================== REFERENCE STYLES & CUSTOM LIBRARY ==================== */

editModeStudioRouter.get('/styles', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;
  try {
    const styles = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_list_styles' },
      (tx) =>
        projectId
          ? tx.all<any>(
              `SELECT * FROM em_style_recipes WHERE user_id = ? AND (project_id = ? OR project_id IS NULL) ORDER BY is_archived ASC, updated_at DESC`,
              [req.user!.id, projectId],
            )
          : tx.all<any>(`SELECT * FROM em_style_recipes WHERE user_id = ? ORDER BY is_archived ASC, updated_at DESC`, [req.user!.id]),
    );
    return res.json({ styles });
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/styles/analyze', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().optional().nullable(),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(600).optional().default(''),
    applicationMode: z.enum(['close_style_match', 'enhanced_style', 'original_interpretation', 'custom_hybrid']).optional(),
    references: z.array(z.object({
      assetId: z.string().min(1),
      role: z.enum(['overall', 'rhythm', 'color', 'sound', 'typography', 'transitions']).default('overall'),
    })).min(1),
    rightsConfirmed: z.boolean().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid style analysis payload' });

  try {
    const out = await analyzeReferenceStyleOutsideTx({ userId: req.user!.id, ...parsed.data });
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.get('/styles/:id', async (req, res, next) => {
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_get_style' },
      async (tx) => {
        const style = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!style) return null;
        const revisions = await tx.all<any>(
          `SELECT * FROM em_style_recipe_revisions WHERE style_recipe_id = ? AND user_id = ? ORDER BY revision_number DESC`,
          [style.id, req.user!.id],
        );
        return { style, revisions };
      },
    );
    if (!data) return res.status(404).json({ error: 'Style recipe not found' });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/styles/:id/revisions', requireVerifiedEmail, async (req, res, next) => {
  try {
    const rev = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_add_style_rev' },
      (tx) => addStyleRecipeRevisionTx(tx, { userId: req.user!.id, styleId: String(req.params.id), ...(req.body || {}) }),
    );
    return res.status(201).json({ revision: rev });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.post('/styles/:id/clone', requireVerifiedEmail, async (req, res, next) => {
  try {
    const style = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_clone_style' },
      (tx) => cloneStyleRecipeTx(tx, { userId: req.user!.id, sourceStyleId: String(req.params.id), name: req.body?.name }),
    );
    return res.status(201).json({ style });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.patch('/styles/:id', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(600).optional(),
    isArchived: z.boolean().optional(),
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid style update payload' });
  try {
    const style = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_update_style' },
      async (tx) => {
        const s = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!s) return null;
        await tx.run(
          `UPDATE em_style_recipes SET name = ?, description = ?, is_archived = ?, updated_at = ? WHERE id = ?`,
          [
            parsed.data.name ?? s.name,
            parsed.data.description ?? s.description,
            parsed.data.isArchived ?? s.is_archived,
            now(),
            s.id,
          ],
        );
        return tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ?`, [s.id]);
      },
    );
    if (!style) return res.status(404).json({ error: 'Style recipe not found' });
    return res.json({ style });
  } catch (err) {
    return next(err);
  }
});

/* ==================== EDIT BRIEF, STORYBOARD & APPROVAL ==================== */

editModeStudioRouter.get('/projects/:projectId/briefs', async (req, res, next) => {
  try {
    const briefs = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_list_briefs' },
      (tx) => tx.all<any>(`SELECT * FROM em_edit_briefs WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`, [String(req.params.projectId), req.user!.id]),
    );
    return res.json({ briefs });
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/briefs', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    styleRecipeId: z.string().optional().nullable(),
    title: z.string().trim().min(1).max(160),
    editingGoal: z.string().trim().min(1).max(2000),
    targetPlatform: z.string().optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1']).optional(),
    targetDurationSec: z.number().min(2).max(600).optional(),
    captionStyle: z.string().optional(),
    colorDirection: z.string().optional(),
    audioDirection: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid EditBrief payload' });

  try {
    const brief = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_create_brief' },
      (tx) => createEditBriefTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.status(201).json({ brief });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.get('/projects/:projectId/storyboard', async (req, res, next) => {
  const pid = String(req.params.projectId);
  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_get_storyboard' },
      async (tx) => {
        const storyboard = await tx.get<any>(`SELECT * FROM em_edit_storyboards WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, req.user!.id]);
        const revisions = storyboard
          ? await tx.all<any>(`SELECT * FROM em_edit_storyboard_revisions WHERE storyboard_id = ? AND user_id = ? ORDER BY revision_number DESC`, [storyboard.id, req.user!.id])
          : [];
        const latestManifest = await tx.get<any>(`SELECT * FROM em_edit_manifests WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`, [pid, req.user!.id]);
        const latestApproval = await tx.get<any>(`SELECT * FROM em_manifest_approvals WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`, [pid, req.user!.id]);
        return { storyboard: storyboard ?? null, revisions, latestManifest: latestManifest ?? null, latestApproval: latestApproval ?? null };
      },
    );
    return res.json(out);
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/storyboard/generate', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    editBriefId: z.string().optional().nullable(),
    styleRecipeId: z.string().optional().nullable(),
    goal: z.string().max(1000).optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1']).optional(),
    targetDurationSec: z.number().min(2).max(300).optional(),
    removeSilences: z.boolean().optional().default(true),
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid storyboard generation payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_generate_storyboard' },
      (tx) => generateEditStoryboardTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/storyboard/revisions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    hierarchy: z.any(),
    lockedNodeIds: z.array(z.string()).optional(),
    changeSummary: z.string().max(300).optional(),
    editSource: z.enum(['manual_edit', 'composer_patch', 'restore']).optional(),
  }).safeParse(req.body);
  if (!parsed.success || !parsed.data.hierarchy) return res.status(400).json({ error: 'hierarchy is required' });

  try {
    const revision = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_update_storyboard' },
      (tx) => updateEditStoryboardRevisionTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.status(201).json({ revision });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/approve', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    storyboardRevisionId: z.string().min(1),
    storyboardHash: z.string().min(10),
    note: z.string().max(400).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'storyboardRevisionId and storyboardHash are required' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_approve_manifest' },
      (tx) =>
        compileAndApproveManifestTx(tx, {
          userId: req.user!.id,
          userEmail: req.user!.email,
          projectId: String(req.params.projectId),
          ...parsed.data,
        }),
    );
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

/* ==================== EXECUTION, QA & VERIFIED DRAFT PREVIEW ==================== */

editModeStudioRouter.get('/projects/:projectId/jobs', async (req, res, next) => {
  const pid = String(req.params.projectId);
  try {
    const jobs = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_list_jobs' },
      (tx) =>
        tx.all<any>(`SELECT * FROM em_edit_jobs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30`, [pid, req.user!.id]),
    );
    return res.json({
      jobs: jobs.map((j) => ({
        ...j,
        qa_passed: Boolean(j.qa_passed),
        technicalQa: safeJson(j.technical_qa_json, {}),
        editorialQa: safeJson(j.editorial_qa_json, {}),
        downloadUrl: j.status === 'verified_draft' && j.output_asset_id ? generateSignedAssetUrl(j.output_asset_id, req.user!.id, 1800) : null,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/jobs/execute', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    manifestId: z.string().min(1),
    approvalId: z.string().min(1),
    jobKind: z.enum(['full_edit', 'selective_reedit', 'repurpose_shorts', 'qa_repair']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'manifestId and approvalId are required' });

  try {
    const result = await executeApprovedEditJob({
      userId: req.user!.id,
      projectId: String(req.params.projectId),
      ...parsed.data,
    });
    return res.status(201).json({
      ...result,
      downloadUrl: result.job.output_asset_id ? generateSignedAssetUrl(result.job.output_asset_id, req.user!.id, 1800) : null,
    });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

/* ==================== SELECTION TIMELINE, REVERSIBLE PROPOSALS & EXPORTS ==================== */

editModeStudioRouter.get('/projects/:projectId/timeline', async (req, res, next) => {
  const pid = String(req.params.projectId);
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_get_timeline' },
      async (tx) => {
        const timeline = await tx.get<any>(`SELECT * FROM em_timelines WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, req.user!.id]);
        if (!timeline) return { timeline: null, revisions: [], proposals: [] };
        const revisions = await tx.all<any>(
          `SELECT * FROM em_timeline_revisions WHERE timeline_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 30`,
          [timeline.id, req.user!.id],
        );
        const proposals = await tx.all<any>(
          `SELECT * FROM em_edit_proposals WHERE timeline_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30`,
          [timeline.id, req.user!.id],
        );
        return { timeline, revisions, proposals };
      },
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/timelines/:timelineId/proposals', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    instruction: z.string().trim().min(1).max(1000),
    selection: z.object({
      sceneIds: z.array(z.string()).optional(),
      clipIds: z.array(z.string()).optional(),
      trackIds: z.array(z.string()).optional(),
      timeRangeSec: z.object({ start: z.number(), end: z.number() }).nullable().optional(),
      playheadSec: z.number().nullable().optional(),
      lockedClipIds: z.array(z.string()).optional(),
    }).default({}),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid proposal payload' });

  try {
    const proposal = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_create_proposal' },
      (tx) => createEditProposalTx(tx, { userId: req.user!.id, timelineId: String(req.params.timelineId), ...parsed.data }),
    );
    return res.status(201).json({ proposal });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

editModeStudioRouter.post('/proposals/:proposalId/apply', requireVerifiedEmail, async (req, res, next) => {
  const executeSelective = Boolean(req.body?.executeSelective);
  try {
    const out = await applyProposalAndOptionallyRender({
      userId: req.user!.id,
      userEmail: req.user!.email,
      proposalId: String(req.params.proposalId),
      executeSelective,
    });
    return res.json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

editModeStudioRouter.post('/timelines/:timelineId/undo', requireVerifiedEmail, async (req, res, next) => {
  const executeSelective = Boolean(req.body?.executeSelective);
  try {
    const out = await undoTimelineRevisionAndOptionallyRender({
      userId: req.user!.id,
      userEmail: req.user!.email,
      timelineId: String(req.params.timelineId),
      executeSelective,
    });
    return res.json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

editModeStudioRouter.post('/timelines/:timelineId/redo', requireVerifiedEmail, async (req, res, next) => {
  const executeSelective = Boolean(req.body?.executeSelective);
  try {
    const out = await redoTimelineRevisionAndOptionallyRender({
      userId: req.user!.id,
      userEmail: req.user!.email,
      timelineId: String(req.params.timelineId),
      executeSelective,
    });
    return res.json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/repurpose-shorts', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    count: z.number().int().min(1).max(8).optional().default(3),
    aspectRatio: z.enum(['9:16', '16:9', '1:1']).optional().default('9:16'),
    clipDurationSec: z.number().min(1.5).max(60).optional().default(4),
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid repurpose payload' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_repurpose_shorts' },
      (tx) => repurposeLongVideoToShortsTx(tx, { userId: req.user!.id, projectId: String(req.params.projectId), ...parsed.data }),
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

editModeStudioRouter.get('/projects/:projectId/exports', async (req, res, next) => {
  try {
    const exports = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'em_list_exports' },
      (tx) =>
        tx.all<any>(`SELECT * FROM em_platform_exports WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30`, [String(req.params.projectId), req.user!.id]),
    );
    return res.json({
      exports: exports.map((e) => ({
        ...e,
        downloadUrl: e.status === 'completed' && e.output_asset_id ? generateSignedAssetUrl(e.output_asset_id, req.user!.id, 1800) : null,
      })),
      platforms: Object.values(PLATFORM_EXPORT_CONFIGS),
    });
  } catch (err) {
    return next(err);
  }
});

editModeStudioRouter.post('/projects/:projectId/exports', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    platform: z.enum(['youtube', 'youtube_shorts', 'instagram_reels', 'tiktok', 'facebook', 'linkedin', 'pinterest', 'snapchat', 'x']),
    editJobId: z.string().optional().nullable(),
    trimStartSec: z.number().min(0).optional(),
    trimEndSec: z.number().positive().optional().nullable(),
    cropStrategy: z.enum(['smart_center', 'scale_pad']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid export payload' });

  try {
    const exp = await createAndExecutePlatformExport({
      userId: req.user!.id,
      projectId: String(req.params.projectId),
      platform: parsed.data.platform as SocialPlatformId,
      editJobId: parsed.data.editJobId,
      trimStartSec: parsed.data.trimStartSec,
      trimEndSec: parsed.data.trimEndSec,
      cropStrategy: parsed.data.cropStrategy,
    });
    return res.status(201).json({
      export: exp,
      downloadUrl: exp?.output_asset_id ? generateSignedAssetUrl(exp.output_asset_id, req.user!.id, 1800) : null,
    });
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    return next(err);
  }
});
