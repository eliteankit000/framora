/**
 * FRAMORA Scene Plans Routes (Step 6)
 *
 * Provides API endpoints to retrieve scene plans, version history, and scenes.
 * Access is strictly enforced: only the conversation owner can read plans.
 */

import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, ownedOr404 } from '../lib/auth.ts';

export const plansRouter = Router();
plansRouter.use(requireAuth);

const conversationOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as any, userId);

function parseJsonField(val: any, fallback: any = null) {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return val || fallback;
}

function parsePlanRow(plan: any, scenes: any[] = []) {
  return {
    id: plan.id,
    conversationId: plan.conversation_id,
    projectId: plan.project_id,
    userId: plan.user_id,
    version: plan.version,
    status: plan.status,
    styleId: plan.style_id,
    styleSource: plan.style_source,
    autoStyleReason: plan.auto_style_reason,
    visualMode: plan.visual_mode,
    aspectRatio: plan.aspect_ratio,
    directionMode: plan.direction_mode,
    targetDurationSeconds: plan.target_duration_seconds,
    timingSource: plan.timing_source,
    voiceoverAssetId: plan.voiceover_asset_id,
    inputsHash: plan.inputs_hash,
    idempotencyKey: plan.idempotency_key,
    plannerPromptVersion: plan.planner_prompt_version,
    analysis: parseJsonField(plan.analysis, {}),
    missingInformation: parseJsonField(plan.missing_information, []),
    unsupportedRequests: parseJsonField(plan.unsupported_requests, []),
    unusedAssets: parseJsonField(plan.unused_assets, []),
    meta: parseJsonField(plan.meta, {}),
    createdAt: plan.created_at,
    updatedAt: plan.updated_at,
    scenes: scenes.map((s) => ({
      id: s.id,
      planId: s.plan_id,
      conversationId: s.conversation_id,
      sceneNumber: s.scene_number,
      title: s.title,
      narration: s.narration,
      startSeconds: s.start_seconds,
      endSeconds: s.end_seconds,
      durationSeconds: s.duration_seconds,
      visualDescription: s.visual_description,
      charactersOrObjects: parseJsonField(s.characters_or_objects, []),
      background: s.background,
      animation: s.animation,
      cameraDirection: s.camera_direction,
      typography: s.typography,
      transition: s.transition,
      soundDesignSuggestion: s.sound_design_suggestion,
      requiredAssetReferences: parseJsonField(s.required_asset_references, []),
      visualSource: s.visual_source,
      visualSourceReason: s.visual_source_reason,
      createdAt: s.created_at,
    })),
  };
}

/**
 * GET /api/conversations/:conversationId/plans/latest
 * Retrieve the latest plan and its scenes for a conversation.
 */
plansRouter.get('/conversations/:conversationId/plans/latest', (req, res) => {
  const conv = conversationOwned(req.params.conversationId, req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const plan = db.prepare(`
    SELECT * FROM scene_plans
    WHERE conversation_id = ?
    ORDER BY version DESC LIMIT 1
  `).get(conv.id) as any;

  if (!plan) {
    return res.status(404).json({ error: 'No scene plan found for this conversation' });
  }

  const scenes = db.prepare(`
    SELECT * FROM scenes
    WHERE plan_id = ?
    ORDER BY scene_number ASC
  `).all(plan.id) as any[];

  return res.json({ plan: parsePlanRow(plan, scenes) });
});

/**
 * GET /api/conversations/:conversationId/plans
 * List version history of plans for a conversation.
 */
plansRouter.get('/conversations/:conversationId/plans', (req, res) => {
  const conv = conversationOwned(req.params.conversationId, req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const plans = db.prepare(`
    SELECT id, conversation_id, project_id, user_id, version, status, style_id,
           style_source, auto_style_reason, visual_mode, aspect_ratio, direction_mode,
           target_duration_seconds, timing_source, voiceover_asset_id, created_at, updated_at
    FROM scene_plans
    WHERE conversation_id = ?
    ORDER BY version DESC
  `).all(conv.id) as any[];

  return res.json({
    plans: plans.map((p) => ({
      id: p.id,
      conversationId: p.conversation_id,
      projectId: p.project_id,
      version: p.version,
      status: p.status,
      styleId: p.style_id,
      styleSource: p.style_source,
      autoStyleReason: p.auto_style_reason,
      visualMode: p.visual_mode,
      aspectRatio: p.aspect_ratio,
      directionMode: p.direction_mode,
      targetDurationSeconds: p.target_duration_seconds,
      timingSource: p.timing_source,
      voiceoverAssetId: p.voiceover_asset_id,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    })),
  });
});

/**
 * GET /api/conversations/:conversationId/plans/:planId
 * Retrieve a specific plan version and its scenes.
 */
plansRouter.get('/conversations/:conversationId/plans/:planId', (req, res) => {
  const conv = conversationOwned(req.params.conversationId, req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const plan = db.prepare(`
    SELECT * FROM scene_plans
    WHERE id = ? AND conversation_id = ?
  `).get(req.params.planId, conv.id) as any;

  if (!plan) {
    return res.status(404).json({ error: 'Scene plan not found' });
  }

  const scenes = db.prepare(`
    SELECT * FROM scenes
    WHERE plan_id = ?
    ORDER BY scene_number ASC
  `).all(plan.id) as any[];

  return res.json({ plan: parsePlanRow(plan, scenes) });
});

/**
 * GET /api/conversations/:conversationId/planning-jobs/:jobId
 * Check the status of a background scene planning job.
 */
plansRouter.get('/conversations/:conversationId/planning-jobs/:jobId', (req, res) => {
  const conv = conversationOwned(req.params.conversationId, req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const job = db.prepare(`
    SELECT id, conversation_id, status, plan_id, error, attempts, created_at, updated_at
    FROM scene_planning_jobs
    WHERE id = ? AND conversation_id = ? AND user_id = ?
  `).get(req.params.jobId, conv.id, req.user!.id) as any;

  if (!job) {
    return res.status(404).json({ error: 'Planning job not found' });
  }

  return res.json({ job });
});
