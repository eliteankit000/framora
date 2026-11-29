import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { now, uid, withTransaction } from '../db.ts';
import { requireVerifiedEmail } from '../lib/auth.ts';
import { sha256Canonical } from '../lib/canonical-hash.ts';
import { countText } from '../lib/text.ts';
import {
  SUGGESTED_NICHES,
  addBrandRevisionTx,
  analyzeBrandSourcesAgentTx,
  createBrandProfileTx,
  extractHtmlSummary,
  extractLocalAssetMetadata,
  safeFetchPublicUrl,
} from '../lib/create-mode/brand.ts';
import {
  computeJaccardSimilarity,
  runEvidenceBackedResearchTx,
} from '../lib/create-mode/research.ts';
import {
  DURATION_PRESETS,
  WRITING_STYLE_CATALOG,
  analyzeReferenceWritingStyle,
  approveScriptRevisionTx,
  calibrateScriptLength,
  createScriptRevisionTx,
  generateStructuredScriptTx,
  type ScriptSegment,
} from '../lib/create-mode/scripts.ts';
import {
  ELEVENLABS_MODEL_CAPABILITIES,
  buildDeterministicWordAlignment,
  createVoiceoverSessionTx,
  listElevenLabsVoices,
  synthesizeVoiceoverSegmentTx,
} from '../lib/create-mode/voiceover.ts';

export const createModeStudioRouter = Router();

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

/* ==================== MODULE B: BRAND INTELLIGENCE ==================== */

createModeStudioRouter.get('/brand-profiles', async (req, res, next) => {
  try {
    const profiles = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_brand_profiles' },
      (tx) => tx.all<any>(`SELECT * FROM cm_brand_profiles WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]),
    );
    return res.json({ profiles, suggestedNiches: SUGGESTED_NICHES });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/brand-profiles', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120),
    industry: z.string().max(120).optional().default(''),
    niche: z.string().max(120).optional().default(''),
    customNiche: z.string().max(120).optional().default(''),
    identity: z.record(z.string(), z.unknown()).optional(),
    audience: z.record(z.string(), z.unknown()).optional(),
    writingIdentity: z.record(z.string(), z.unknown()).optional(),
    visualIdentity: z.record(z.string(), z.unknown()).optional(),
    contentStrategy: z.record(z.string(), z.unknown()).optional(),
    businessInfo: z.record(z.string(), z.unknown()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid brand profile' });

  try {
    const created = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_create_brand_profile' },
      (tx) => createBrandProfileTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(created);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.get('/brand-profiles/:id', async (req, res, next) => {
  const id = String(req.params.id);
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_get_brand_profile' },
      async (tx) => {
        const profile = await tx.get<any>(`SELECT * FROM cm_brand_profiles WHERE id = ? AND user_id = ?`, [id, req.user!.id]);
        if (!profile) return null;
        const revisions = await tx.all<any>(
          `SELECT * FROM cm_brand_profile_revisions WHERE brand_profile_id = ? AND user_id = ? ORDER BY revision_number DESC`,
          [id, req.user!.id],
        );
        const sources = await tx.all<any>(
          `SELECT * FROM cm_brand_sources WHERE brand_profile_id = ? AND user_id = ? ORDER BY created_at DESC`,
          [id, req.user!.id],
        );
        return { profile, revisions, sources };
      },
    );
    if (!data) return res.status(404).json({ error: 'Brand profile not found' });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/brand-profiles/:id/revisions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    identity: z.record(z.string(), z.unknown()).optional(),
    audience: z.record(z.string(), z.unknown()).optional(),
    writingIdentity: z.record(z.string(), z.unknown()).optional(),
    visualIdentity: z.record(z.string(), z.unknown()).optional(),
    contentStrategy: z.record(z.string(), z.unknown()).optional(),
    businessInfo: z.record(z.string(), z.unknown()).optional(),
    evidence: z.array(z.record(z.string(), z.unknown())).optional(),
    createdByKind: z.enum(['user', 'ai_suggestion', 'restore', 'extraction']).optional(),
    summary: z.string().max(300).optional(),
    restoreFromRevisionId: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid revision payload' });

  try {
    const rev = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_add_brand_revision' },
      async (tx) => {
        if (parsed.data.restoreFromRevisionId) {
          const oldRev = await tx.get<any>(
            `SELECT * FROM cm_brand_profile_revisions WHERE id = ? AND brand_profile_id = ? AND user_id = ?`,
            [parsed.data.restoreFromRevisionId, String(req.params.id), req.user!.id],
          );
          if (!oldRev) throw Object.assign(new Error('Target revision to restore not found'), { status: 404 });
          return addBrandRevisionTx(tx, {
            userId: req.user!.id,
            brandProfileId: String(req.params.id),
            identity: safeJson(oldRev.identity_json, {}),
            audience: safeJson(oldRev.audience_json, {}),
            writingIdentity: safeJson(oldRev.writing_identity_json, {}),
            visualIdentity: safeJson(oldRev.visual_identity_json, {}),
            contentStrategy: safeJson(oldRev.content_strategy_json, {}),
            businessInfo: safeJson(oldRev.business_info_json, {}),
            evidence: safeJson(oldRev.evidence_json, []),
            createdByKind: 'restore',
            summary: `Restored from revision #${oldRev.revision_number}`,
          });
        }
        return addBrandRevisionTx(tx, {
          userId: req.user!.id,
          brandProfileId: String(req.params.id),
          ...parsed.data,
        });
      },
    );
    return res.status(201).json(rev);
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/brand-profiles/:id/approve', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({ revisionId: z.string().min(1), contentHash: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'revisionId and contentHash required' });

  try {
    const approved = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_approve_brand_profile' },
      async (tx) => {
        const rev = await tx.get<any>(
          `SELECT * FROM cm_brand_profile_revisions WHERE id = ? AND brand_profile_id = ? AND user_id = ?`,
          [parsed.data.revisionId, String(req.params.id), req.user!.id],
        );
        if (!rev) throw Object.assign(new Error('Brand revision not found'), { status: 404 });
        if (rev.content_hash !== parsed.data.contentHash) {
          throw Object.assign(new Error('Brand revision hash mismatch'), { status: 409 });
        }
        const ts = now();
        await tx.run(
          `UPDATE cm_brand_profile_revisions SET approved_at = ?, approved_by = ? WHERE id = ? AND user_id = ?`,
          [ts, req.user!.email, rev.id, req.user!.id],
        );
        await tx.run(
          `UPDATE cm_brand_profiles SET approved_revision_id = ?, current_revision_id = ?, status = 'approved', updated_at = ? WHERE id = ? AND user_id = ?`,
          [rev.id, rev.id, ts, String(req.params.id), req.user!.id],
        );
        return { approvedRevisionId: rev.id, contentHash: rev.content_hash, approvedAt: ts };
      },
    );
    return res.json(approved);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/brand-profiles/:id/sources', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    category: z.enum([
      'brand_doc', 'logo_visual', 'audience_research', 'script_caption',
      'product_material', 'audio_ref', 'image_ref', 'video_ref', 'website_url',
    ]),
    title: z.string().trim().min(1).max(160),
    projectId: z.string().optional().nullable(),
    assetId: z.string().optional(),
    sourceUrl: z.string().url().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid source payload' });

  try {
    const sourceId = uid('bsr');
    let extractionStatus: 'extracted' | 'unsupported' | 'failed' | 'blocked' = 'extracted';
    let extractedText = '';
    let metadata: Record<string, unknown> = {};
    let checksum = '';

    if (parsed.data.sourceUrl) {
      const fetched = await safeFetchPublicUrl(parsed.data.sourceUrl);
      if (!fetched.ok) {
        extractionStatus = 'blocked';
        metadata = { url: parsed.data.sourceUrl, error: fetched.error };
      } else {
        const sum = extractHtmlSummary(fetched.body);
        extractedText = `${sum.title}\n${sum.description}\n${sum.textExcerpt}`.trim();
        metadata = { url: fetched.url, contentType: fetched.contentType, title: sum.title };
      }
    }

    const result = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_add_brand_source' },
      async (tx) => {
        const profile = await tx.get<any>(`SELECT * FROM cm_brand_profiles WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!profile) throw Object.assign(new Error('Brand profile not found'), { status: 404 });

        if (parsed.data.assetId) {
          const asset = await tx.get<any>(
            `SELECT * FROM project_assets WHERE id = ? AND user_id = ? AND scan_status = 'clean'`,
            [parsed.data.assetId, req.user!.id],
          );
          if (!asset) throw Object.assign(new Error('Verified clean asset not found'), { status: 404 });
          const abs = path.resolve(process.cwd(), asset.storage_key);
          const ext = await extractLocalAssetMetadata(abs, asset.mime, asset.original_name);
          extractionStatus = ext.extractionStatus;
          extractedText = ext.extractedText;
          metadata = ext.metadata;
          checksum = asset.checksum || String(ext.metadata.checksum || '');
        }

        await tx.run(
          `INSERT INTO cm_brand_sources (id, brand_profile_id, user_id, project_id, category, title, asset_id, source_url, extraction_status, extracted_text, metadata_json, checksum, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sourceId,
            profile.id,
            req.user!.id,
            parsed.data.projectId ?? null,
            parsed.data.category,
            parsed.data.title,
            parsed.data.assetId ?? null,
            parsed.data.sourceUrl ?? null,
            extractionStatus,
            extractedText,
            JSON.stringify(metadata),
            checksum,
            now(),
          ],
        );
        return { sourceId, extractionStatus, extractedTextPreview: extractedText.slice(0, 280), metadata };
      },
    );
    return res.status(201).json(result);
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/brand-profiles/:id/analyze', requireVerifiedEmail, async (req, res, next) => {
  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_analyze_brand' },
      (tx) => analyzeBrandSourcesAgentTx(tx, { userId: req.user!.id, brandProfileId: String(req.params.id) }),
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    return next(err);
  }
});

/* ==================== MODULE C & D: RESEARCH & CAMPAIGNS ==================== */

createModeStudioRouter.get('/campaigns', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;
  try {
    const campaigns = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_campaigns' },
      (tx) =>
        projectId
          ? tx.all<any>(`SELECT * FROM cm_campaigns WHERE user_id = ? AND project_id = ? ORDER BY updated_at DESC`, [req.user!.id, projectId])
          : tx.all<any>(`SELECT * FROM cm_campaigns WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]),
    );
    return res.json({ campaigns });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/campaigns', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().optional().nullable(),
    brandProfileId: z.string().optional().nullable(),
    brandRevisionId: z.string().optional().nullable(),
    title: z.string().trim().min(1).max(160),
    objective: z.string().max(600).optional().default(''),
    niche: z.string().max(120).optional().default(''),
    targetAudience: z.string().max(300).optional().default(''),
    primaryPlatform: z.string().max(60).optional().default('youtube_shorts'),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional().default('9:16'),
    language: z.string().max(20).optional().default('en'),
    writingDirection: z.string().max(400).optional().default(''),
    visualDirection: z.string().max(400).optional().default(''),
    durationTargetSec: z.number().int().min(10).max(3600).optional().default(60),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign payload' });

  try {
    const campaignId = uid('cmp');
    const ts = now();
    await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_create_campaign' },
      async (tx) => {
        if (parsed.data.projectId) {
          const pr = await tx.get(`SELECT id FROM projects WHERE id = ? AND user_id = ?`, [parsed.data.projectId, req.user!.id]);
          if (!pr) throw Object.assign(new Error('Project not found'), { status: 404 });
        }
        await tx.run(
          `INSERT INTO cm_campaigns (id, user_id, project_id, brand_profile_id, brand_revision_id, title, objective, niche, target_audience, primary_platform, aspect_ratio, language, writing_direction, visual_direction, duration_target_sec, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
          [
            campaignId, req.user!.id, parsed.data.projectId ?? null, parsed.data.brandProfileId ?? null, parsed.data.brandRevisionId ?? null,
            parsed.data.title, parsed.data.objective, parsed.data.niche, parsed.data.targetAudience, parsed.data.primaryPlatform,
            parsed.data.aspectRatio, parsed.data.language, parsed.data.writingDirection, parsed.data.visualDirection, parsed.data.durationTargetSec, ts, ts,
          ],
        );
      },
    );
    return res.status(201).json({ campaignId });
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/research/run', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().optional().nullable(),
    campaignId: z.string().optional().nullable(),
    query: z.string().trim().min(2).max(500),
    niche: z.string().max(120).optional(),
    country: z.string().max(16).optional(),
    language: z.string().max(24).optional(),
    platform: z.string().max(40).optional(),
    dateWindow: z.string().max(24).optional(),
    requestedCount: z.number().int().min(1).max(25).optional(),
    enableNetworkSignals: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid research request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_research_run' },
      (tx) => runEvidenceBackedResearchTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(out);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.get('/research/runs', async (req, res, next) => {
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_research' },
      async (tx) => {
        const runs = await tx.all<any>(`SELECT * FROM cm_research_runs WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`, [req.user!.id]);
        const ideas = await tx.all<any>(`SELECT * FROM cm_research_ideas WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100`, [req.user!.id]);
        return { runs, ideas };
      },
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.patch('/ideas/:id', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    status: z.enum(['DISCOVERED', 'SAVED', 'SELECTED', 'IN_PRODUCTION', 'PUBLISHED', 'REJECTED', 'ARCHIVED']).optional(),
    calendarDate: z.string().max(32).optional().nullable(),
    alternativeAnglePrompt: z.string().max(240).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid idea update' });

  try {
    const updated = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_update_idea' },
      async (tx) => {
        const idea = await tx.get<any>(`SELECT * FROM cm_research_ideas WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!idea) return null;
        const ts = now();
        const nextStatus = parsed.data.status ?? idea.status;
        const nextCal = parsed.data.calendarDate === undefined ? idea.calendar_date : parsed.data.calendarDate;
        const nextAngle = parsed.data.alternativeAnglePrompt
          ? `${idea.original_angle} · Alt: ${parsed.data.alternativeAnglePrompt}`
          : idea.original_angle;
        await tx.run(
          `UPDATE cm_research_ideas SET status = ?, calendar_date = ?, original_angle = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          [nextStatus, nextCal, nextAngle, ts, idea.id, req.user!.id],
        );
        return { ...idea, status: nextStatus, calendar_date: nextCal, original_angle: nextAngle };
      },
    );
    if (!updated) return res.status(404).json({ error: 'Idea not found' });
    return res.json({ idea: updated });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.get('/ideas/:id/similar', async (req, res, next) => {
  try {
    const matches = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_similar_ideas' },
      async (tx) => {
        const target = await tx.get<any>(`SELECT * FROM cm_research_ideas WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!target) return null;
        const all = await tx.all<any>(`SELECT * FROM cm_research_ideas WHERE user_id = ? AND id != ?`, [req.user!.id, target.id]);
        return all
          .map((other) => ({
            id: other.id,
            title: other.title,
            status: other.status,
            similarity: Number(computeJaccardSimilarity(`${target.title} ${target.topic_description}`, `${other.title} ${other.topic_description}`).toFixed(2)),
          }))
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, 10);
      },
    );
    if (!matches) return res.status(404).json({ error: 'Idea not found' });
    return res.json({ similarIdeas: matches });
  } catch (err) {
    return next(err);
  }
});

/* ==================== MODULE E & F: WRITING STYLE & SCRIPT STUDIO ==================== */

createModeStudioRouter.get('/writing-styles', async (req, res, next) => {
  try {
    const profiles = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_writing_styles' },
      (tx) => tx.all<any>(`SELECT * FROM cm_writing_style_profiles WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]),
    );
    return res.json({ catalog: WRITING_STYLE_CATALOG, durationPresets: DURATION_PRESETS, profiles });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/writing-styles', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120),
    baseStyle: z.string().max(64).optional().default('educational_explainer'),
    isHybrid: z.boolean().optional().default(false),
    hybridComponents: z.array(z.string()).optional().default([]),
    referenceText: z.string().max(40000).optional(),
    customDirection: z.string().max(800).optional().default(''),
    brandProfileId: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid writing style' });

  const styleId = uid('wst');
  const analysis = parsed.data.referenceText ? analyzeReferenceWritingStyle(parsed.data.referenceText) : {};
  const ts = now();

  try {
    await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_create_writing_style' },
      (tx) =>
        tx.run(
          `INSERT INTO cm_writing_style_profiles
           (id, user_id, brand_profile_id, name, base_style, is_hybrid, hybrid_components_json, analysis_json, example_hook, tone_description, custom_direction, verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true, ?, ?)`,
          [
            styleId,
            req.user!.id,
            parsed.data.brandProfileId ?? null,
            parsed.data.name,
            parsed.data.baseStyle,
            parsed.data.isHybrid,
            JSON.stringify(parsed.data.hybridComponents),
            JSON.stringify(analysis),
            WRITING_STYLE_CATALOG.find((c) => c.id === parsed.data.baseStyle)?.exampleHook || '',
            WRITING_STYLE_CATALOG.find((c) => c.id === parsed.data.baseStyle)?.toneDescription || 'Custom calibrated direction',
            parsed.data.customDirection,
            ts,
            ts,
          ],
        ),
    );
    return res.status(201).json({ styleId, analysis });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/writing-styles/calibrate', (req, res) => {
  const parsed = z.object({
    language: z.string().optional(),
    targetDurationSec: z.number().int().positive().max(7200).optional(),
    targetWordCount: z.number().int().positive().max(30000).optional(),
    narrationStyle: z.string().optional(),
    pauseIntensity: z.enum(['tight', 'balanced', 'dramatic']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid calibration input' });
  return res.json(calibrateScriptLength(parsed.data));
});

createModeStudioRouter.get('/scripts', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  try {
    const data = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_scripts' },
      async (tx) => {
        const scripts = await tx.all<any>(`SELECT * FROM scripts WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`, [projectId, req.user!.id]);
        const revisions = await tx.all<any>(`SELECT * FROM cm_script_revisions WHERE project_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 50`, [projectId, req.user!.id]);
        const approvals = await tx.all<any>(`SELECT * FROM cm_script_approvals WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 25`, [projectId, req.user!.id]);
        return { scripts, revisions, approvals };
      },
    );
    return res.json(data);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/scripts/generate', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    title: z.string().max(140).optional(),
    topic: z.string().trim().min(2).max(2000),
    language: z.string().max(20).optional(),
    writingStyleId: z.string().optional().nullable(),
    writingDirection: z.string().max(500).optional(),
    targetDurationSec: z.number().int().min(10).max(3600).optional(),
    targetWordCount: z.number().int().min(20).max(15000).optional(),
    format: z.enum(['short', 'explainer', 'documentary']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid script generate request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_generate_script' },
      (tx) => generateStructuredScriptTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    if (out.blocked) return res.status(503).json({ error: out.reason, code: 'AI_PROVIDER_UNCONFIGURED' });
    return res.status(201).json(out);
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/scripts/:id/revisions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    segments: z.array(z.object({
      id: z.string().optional(),
      order: z.number().int().optional(),
      type: z.string().optional(),
      text: z.string().min(1),
      writingDirection: z.string().optional(),
      deliverySuggestion: z.string().optional(),
      sourceRefs: z.array(z.string()).optional(),
      locked: z.boolean().optional(),
    })).min(1),
    editSource: z.enum(['manual_edit', 'composer_patch', 'restore']).optional().default('manual_edit'),
    editSummary: z.string().max(300).optional().default('Manual script revision'),
    lockedSegmentIds: z.array(z.string()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid script revision' });

  try {
    const rev = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_add_script_revision' },
      (tx) => createScriptRevisionTx(tx, {
        userId: req.user!.id,
        scriptId: String(req.params.id),
        segments: parsed.data.segments as Array<Partial<ScriptSegment>>,
        editSource: parsed.data.editSource,
        editSummary: parsed.data.editSummary,
        lockedSegmentIds: parsed.data.lockedSegmentIds,
      }),
    );
    return res.status(201).json(rev);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/scripts/:id/composer-edit', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    instruction: z.string().trim().min(2).max(1000),
    selectedSegmentIds: z.array(z.string()).optional(),
    apply: z.boolean().optional().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid script composer edit request' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_composer_script_edit' },
      async (tx) => {
        const prev = await tx.get<any>(
          `SELECT * FROM cm_script_revisions WHERE script_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
          [String(req.params.id), req.user!.id],
        );
        if (!prev) throw Object.assign(new Error('Script revision not found'), { status: 404 });

        const segments: ScriptSegment[] = safeJson(prev.segments_json, []);
        const lockedIds = new Set<string>(safeJson(prev.locked_segment_ids_json, []));
        const targetIds = parsed.data.selectedSegmentIds?.length
          ? new Set(parsed.data.selectedSegmentIds)
          : /hook|opening/i.test(parsed.data.instruction)
            ? new Set([segments[0]?.id].filter(Boolean))
            : new Set(segments.map((s) => s.id));

        const updatedSegments = segments.map((seg) => {
          if (!targetIds.has(seg.id) || lockedIds.has(seg.id)) return seg;
          let nextText = seg.text;
          if (/question/i.test(parsed.data.instruction) && !nextText.includes('?')) {
            nextText = `Have you ever wondered why ${nextText.charAt(0).toLowerCase()}${nextText.slice(1).replace(/\.$/, '')}?`;
          } else if (/shorten|reduce/i.test(parsed.data.instruction)) {
            const words = nextText.split(/\s+/);
            nextText = words.slice(0, Math.max(8, Math.round(words.length * 0.72))).join(' ').replace(/[,;:]$/, '') + '.';
          } else if (/mysterious|stronger/i.test(parsed.data.instruction)) {
            nextText = `${nextText} Notice what stays hidden until step two.`;
          }
          return { ...seg, text: nextText, wordCount: countText(nextText).words };
        });

        const diff = segments.map((oldS, idx) => ({
          segmentId: oldS.id,
          type: oldS.type,
          changed: oldS.text !== updatedSegments[idx].text,
          locked: lockedIds.has(oldS.id),
          before: oldS.text,
          after: updatedSegments[idx].text,
        }));

        if (!parsed.data.apply) {
          return { applied: false, previewDiff: diff, instruction: parsed.data.instruction };
        }

        const appliedRev = await createScriptRevisionTx(tx, {
          userId: req.user!.id,
          scriptId: String(req.params.id),
          segments: updatedSegments,
          editSource: 'composer_patch',
          editSummary: `Composer edit: ${parsed.data.instruction.slice(0, 120)}`,
        });
        return { applied: true, previewDiff: diff, revision: appliedRev };
      },
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/scripts/:id/approve', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    revisionId: z.string().min(1),
    contentHash: z.string().min(1),
    note: z.string().max(300).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'revisionId and contentHash are required' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_approve_script' },
      (tx) => approveScriptRevisionTx(tx, {
        userId: req.user!.id,
        userEmail: req.user!.email,
        scriptId: String(req.params.id),
        revisionId: parsed.data.revisionId,
        contentHash: parsed.data.contentHash,
        note: parsed.data.note,
      }),
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

/* ==================== MODULE G: VOICEOVER STUDIO ==================== */

createModeStudioRouter.get('/voiceover/models', (_req, res) => {
  res.json({ models: Object.values(ELEVENLABS_MODEL_CAPABILITIES) });
});

createModeStudioRouter.get('/voiceover/voices', async (req, res, next) => {
  try {
    const result = await listElevenLabsVoices({
      filters: {
        language: typeof req.query.language === 'string' ? req.query.language : undefined,
        accent: typeof req.query.accent === 'string' ? req.query.accent : undefined,
        presentation: typeof req.query.presentation === 'string' ? req.query.presentation : undefined,
      },
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.get('/voiceover/sessions', async (req, res, next) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) return res.status(400).json({ error: 'projectId is required' });
  try {
    const sessions = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_list_vo_sessions' },
      (tx) => tx.all<any>(`SELECT * FROM cm_voiceover_sessions WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC`, [projectId, req.user!.id]),
    );
    return res.json({ sessions });
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/voiceover/sessions', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    scriptId: z.string().min(1),
    scriptRevisionId: z.string().min(1),
    provider: z.enum(['elevenlabs', 'uploaded', 'custom']).optional(),
    voiceId: z.string().optional(),
    voiceName: z.string().optional(),
    modelId: z.string().optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
    globalDelivery: z.enum(['neutral', 'calm', 'excited', 'suspenseful', 'sad', 'confident', 'curious', 'serious', 'humorous', 'energetic', 'dramatic', 'custom']).optional(),
    pronunciationDict: z.array(z.object({ term: z.string().min(1), spokenAs: z.string().min(1) })).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid voiceover session' });

  try {
    const created = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_create_vo_session' },
      (tx) => createVoiceoverSessionTx(tx, { userId: req.user!.id, ...parsed.data }),
    );
    return res.status(201).json(created);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/voiceover/sessions/:id/segments/:segmentId/synthesize', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({
    delivery: z.enum(['neutral', 'calm', 'excited', 'suspenseful', 'sad', 'confident', 'curious', 'serious', 'humorous', 'energetic', 'dramatic', 'custom']).optional(),
    deliveryInstruction: z.string().max(240).optional(),
    pauseAfterSec: z.number().min(0).max(4).optional(),
    uploadedAssetId: z.string().optional(),
  }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid segment synthesis options' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_synthesize_vo_segment' },
      (tx) => synthesizeVoiceoverSegmentTx(tx, {
        userId: req.user!.id,
        sessionId: String(req.params.id),
        segmentId: String(req.params.segmentId),
        ...parsed.data,
      }),
    );
    if (out.blocked) return res.status(503).json({ error: out.reason, code: 'ELEVENLABS_UNCONFIGURED', segment: out.segment });
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

createModeStudioRouter.post('/voiceover/sessions/:id/realign', requireVerifiedEmail, async (req, res, next) => {
  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_realign_vo' },
      async (tx) => {
        const sess = await tx.get<any>(`SELECT * FROM cm_voiceover_sessions WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!sess) return null;
        const segments = safeJson<any[]>(sess.segments_json, []);
        let cursor = 0;
        const words: any[] = [];
        for (const s of segments) {
          const wt = Array.isArray(s.wordTimings) && s.wordTimings.length > 0
            ? s.wordTimings
            : buildDeterministicWordAlignment(s.text, s.measuredDurationSec || s.estimatedDurationSec || 3, cursor);
          words.push(...wt);
          cursor += (s.measuredDurationSec || s.estimatedDurationSec || 3) + (s.pauseAfterSec ?? 0.25);
        }
        const total = Number(cursor.toFixed(3));
        await tx.run(
          `UPDATE cm_voiceover_sessions SET alignment_json = ?, measured_duration_sec = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          [JSON.stringify({ totalMeasuredDurationSec: total, words }), total, now(), sess.id, req.user!.id],
        );
        return { sessionId: sess.id, totalDurationSec: total, wordCount: words.length };
      },
    );
    if (!out) return res.status(404).json({ error: 'Voiceover session not found' });
    return res.json(out);
  } catch (err) {
    return next(err);
  }
});

createModeStudioRouter.post('/voiceover/sessions/:id/approve', requireVerifiedEmail, async (req, res, next) => {
  const parsed = z.object({ contentHash: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'contentHash is required' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'cm_approve_vo' },
      async (tx) => {
        const sess = await tx.get<any>(`SELECT * FROM cm_voiceover_sessions WHERE id = ? AND user_id = ?`, [String(req.params.id), req.user!.id]);
        if (!sess) throw Object.assign(new Error('Voiceover session not found'), { status: 404 });
        if (sess.content_hash !== parsed.data.contentHash) {
          throw Object.assign(new Error('Voiceover revision hash mismatch'), { status: 409 });
        }
        if (sess.qa_status === 'BLOCKED' || sess.status === 'invalidated') {
          throw Object.assign(new Error(`Voiceover cannot be approved in state ${sess.status} / QA ${sess.qa_status}`), { status: 409 });
        }
        const ts = now();
        await tx.run(
          `UPDATE cm_voiceover_sessions SET status = 'approved', approved_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          [ts, ts, sess.id, req.user!.id],
        );
        return { sessionId: sess.id, status: 'approved', approvedAt: ts, contentHash: sess.content_hash };
      },
    );
    return res.json(out);
  } catch (err: any) {
    if (err?.status === 404 || err?.status === 409) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});
