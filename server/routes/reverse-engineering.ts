import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { STORAGE_DIR, withTransaction } from '../db.ts';
import { requireAdmin, requireAuth, requireVerifiedEmail } from '../lib/auth.ts';
import { resolveContainedStoragePath } from '../lib/media-probe-worker.ts';
import { scrubSecrets } from '../lib/security/log-scrubber.ts';
import {
  getReverseEngineeringCapabilitiesTx,
  requireReverseEngineeringAccess,
  setReverseEngineeringReleaseGateTx,
} from '../lib/reverse-engineering/access.ts';
import {
  applyStyleToProjectTx,
  cancelReAnalysisJobTx,
  createAnalysisSetTx,
  createAndRenderStylePreview,
  createAstProposalTx,
  createPersonalVideoTemplateTx,
  decideAstProposalTx,
  enqueueReAnalysisJobTx,
  getAnalysisSetDetailTx,
  getPersonalTemplateDetailTx,
  getStyleDetailTx,
  listCuratedCatalogPublicTx,
  listMyStylesTx,
  listPersonalTemplatesTx,
  processNextReAnalysisJob,
  reviewStyleSubmissionAdminTx,
  rollbackStyleRevisionTx,
  submitStyleForPublicReviewTx,
} from '../lib/reverse-engineering/service.ts';
import { AstPatchOpSchema, validateEditAst } from '../lib/reverse-engineering/edit-ast.ts';
import { FRAMORA_ORIGINAL_DEMO_PACK } from '../lib/reverse-engineering/preview-renderer.ts';

export const reverseEngineeringRouter = Router();

function safeReError(res: any, err: any, fallbackCode = 'RE_INTERNAL_ERROR') {
  const status = typeof err?.status === 'number' ? err.status : 500;
  const code = err?.code || fallbackCode;
  if (status >= 500) {
    console.warn('[reverse-engineering] error', { code, msg: scrubSecrets(err?.message ?? 'unknown') });
  }
  return res.status(status).json({
    error: status >= 500 ? 'Reverse engineering operation could not be completed. Please try again.' : scrubSecrets(err?.message || 'Request failed'),
    code,
  });
}

function resolveContainedArtifact(storageKey: string): string | null {
  const fromWorker = resolveContainedStoragePath(storageKey);
  if (fromWorker && fs.existsSync(fromWorker)) return fromWorker;
  if (!storageKey || storageKey.includes('\0') || path.isAbsolute(storageKey) || /^[A-Za-z]:/.test(storageKey)) {
    return null;
  }
  const storageRoot = path.resolve(STORAGE_DIR);
  const candidate = path.resolve(storageRoot, storageKey);
  const rel = path.relative(storageRoot, candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  if (!fs.existsSync(candidate) || fs.lstatSync(candidate).isSymbolicLink()) return null;
  return candidate;
}

/* --------------------- Public / Catalog Discovery --------------------- */

reverseEngineeringRouter.get('/reverse-engineering/catalog', async (req, res) => {
  if (process.env.NODE_ENV === 'test' && !req.user && process.env.ALLOW_ANON_PUBLIC_STYLES !== 'true') {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const items = await withTransaction(
      { tenantId: req.user?.id ?? null, userId: req.user?.id ?? null, roleContext: 'admin', purpose: 're_public_catalog' },
      (tx) => listCuratedCatalogPublicTx(tx),
    );
    return res.json({ styles: items });
  } catch (err) {
    return safeReError(res, err);
  }
});

/* --------------------- Authenticated Capabilities --------------------- */

reverseEngineeringRouter.get('/reverse-engineering/capabilities', requireAuth, async (req, res) => {
  try {
    const caps = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_capabilities' },
      (tx) => getReverseEngineeringCapabilitiesTx(tx, req.user),
    );
    return res.json({
      ...caps,
      demoPack: {
        packId: FRAMORA_ORIGINAL_DEMO_PACK.packId,
        title: FRAMORA_ORIGINAL_DEMO_PACK.title,
        attribution: FRAMORA_ORIGINAL_DEMO_PACK.attribution,
        aspectRatio: '9:16',
        durationSec: 10,
      },
    });
  } catch (err) {
    return safeReError(res, err);
  }
});

/* --------------------- Admin Governance & Release Gate --------------------- */

reverseEngineeringRouter.patch('/reverse-engineering/admin/release-gate', requireAuth, requireAdmin, async (req, res) => {
  const parsed = z.object({
    killSwitch: z.boolean().optional(),
    internalOnly: z.boolean().optional(),
    publicEnabled: z.boolean().optional(),
    publicCatalogEnabled: z.boolean().optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid release gate flags', code: 'INVALID_RELEASE_GATE' });

  try {
    await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'admin', purpose: 're_admin_release_gate' },
      (tx) =>
        setReverseEngineeringReleaseGateTx(tx, {
          actorId: req.user!.id,
          actorEmail: req.user!.email,
          ...parsed.data,
        }),
    );
    return res.json({ ok: true });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/admin/submissions', requireAuth, requireAdmin, async (req, res) => {
  try {
    const submissions = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'admin', purpose: 're_admin_list_submissions' },
      (tx) =>
        tx.all<any>(
          `SELECT s.*, u.email AS author_email, p.status AS preview_status, p.qa_passed AS preview_qa_passed, p.measured_duration_sec AS preview_duration_sec
           FROM re_style_submissions s
           JOIN users u ON u.id = s.user_id
           LEFT JOIN re_style_previews p ON p.id = s.preview_id
           ORDER BY s.created_at DESC LIMIT 100`,
        ),
    );
    return res.json({ submissions });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/admin/submissions/:submissionId/review', requireAuth, requireAdmin, requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    decision: z.enum(['approve_publish', 'request_changes', 'reject']),
    reviewNotes: z.string().max(1000).optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid review decision', code: 'INVALID_REVIEW' });

  try {
    const result = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'admin', purpose: 're_admin_review_submission' },
      (tx) =>
        reviewStyleSubmissionAdminTx(tx, {
          reviewerId: req.user!.id,
          reviewerEmail: req.user!.email,
          submissionId: String(req.params.submissionId),
          decision: parsed.data.decision,
          reviewNotes: parsed.data.reviewNotes,
        }),
    );
    return res.json(result);
  } catch (err) {
    return safeReError(res, err);
  }
});

/* --------------------- Protected User Reverse Engineering Endpoints --------------------- */

reverseEngineeringRouter.use('/reverse-engineering', requireAuth, requireReverseEngineeringAccess);

reverseEngineeringRouter.get('/reverse-engineering/sets', async (req, res) => {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;
  try {
    const sets = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_list_sets' },
      (tx) =>
        projectId
          ? tx.all<any>(`SELECT * FROM re_analysis_sets WHERE user_id = ? AND project_id = ? ORDER BY updated_at DESC`, [req.user!.id, projectId])
          : tx.all<any>(`SELECT * FROM re_analysis_sets WHERE user_id = ? ORDER BY updated_at DESC`, [req.user!.id]),
    );
    return res.json({ sets });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/sets', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(1).max(120).optional().default('Reference Analysis Set'),
    notes: z.string().max(1200).optional().default(''),
    projectId: z.string().nullable().optional().default(null),
    conversationId: z.string().nullable().optional().default(null),
    modeGoal: z.enum(['extract_style', 'build_template', 'style_and_template']).optional().default('extract_style'),
    targetAspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional().default('9:16'),
    sources: z.array(
      z.object({
        assetId: z.string().min(1),
        role: z.enum(['overall', 'pacing', 'color', 'typography', 'transitions', 'audio', 'camera']).optional().default('overall'),
        rightsConfirmed: z.boolean(),
      }),
    ).min(1).max(8),
    autoStart: z.boolean().optional().default(true),
    idempotencyKey: z.string().max(120).optional(),
    styleName: z.string().trim().min(1).max(120).optional(),
  }).strict().safeParse(req.body ?? {});

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reference set payload', code: 'INVALID_SET_PAYLOAD' });
  }

  try {
    const result = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_create_set' },
      async (tx) => {
        const detail = await createAnalysisSetTx(tx, {
          userId: req.user!.id,
          projectId: parsed.data.projectId,
          conversationId: parsed.data.conversationId,
          title: parsed.data.title,
          notes: parsed.data.notes,
          modeGoal: parsed.data.modeGoal,
          targetAspectRatio: parsed.data.targetAspectRatio,
          sources: parsed.data.sources,
        });
        let jobInfo: { job: any; deduplicated: boolean } | null = null;
        if (parsed.data.autoStart && detail?.set) {
          jobInfo = await enqueueReAnalysisJobTx(tx, {
            userId: req.user!.id,
            setId: detail.set.id,
            idempotencyKey: parsed.data.idempotencyKey,
            styleName: parsed.data.styleName || parsed.data.title,
          });
        }
        return { detail: await getAnalysisSetDetailTx(tx, req.user!.id, detail!.set.id), job: jobInfo?.job ?? null };
      },
    );
    return res.status(201).json({ ...result.detail, job: result.job });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/sets/:setId', async (req, res) => {
  try {
    const detail = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_set' },
      (tx) => getAnalysisSetDetailTx(tx, req.user!.id, String(req.params.setId)),
    );
    if (!detail) return res.status(404).json({ error: 'Analysis set not found', code: 'RE_SET_NOT_FOUND' });
    return res.json(detail);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/sets/:setId/analyze', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    idempotencyKey: z.string().max(120).optional(),
    styleName: z.string().trim().min(1).max(120).optional(),
    autoRenderPreview: z.boolean().optional().default(true),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid analyze payload', code: 'INVALID_PAYLOAD' });

  try {
    const out = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_enqueue_analysis' },
      (tx) =>
        enqueueReAnalysisJobTx(tx, {
          userId: req.user!.id,
          setId: String(req.params.setId),
          ...parsed.data,
        }),
    );
    return res.status(out.deduplicated ? 200 : 202).json(out);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/jobs/:jobId', async (req, res) => {
  try {
    const job = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_job' },
      (tx) => tx.get<any>(`SELECT * FROM re_analysis_jobs WHERE id = ? AND user_id = ?`, [String(req.params.jobId), req.user!.id]),
    );
    if (!job) return res.status(404).json({ error: 'Analysis job not found', code: 'RE_JOB_NOT_FOUND' });
    return res.json({ job });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/jobs/:jobId/cancel', requireVerifiedEmail, async (req, res) => {
  try {
    const job = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_cancel_job' },
      (tx) => cancelReAnalysisJobTx(tx, req.user!.id, String(req.params.jobId)),
    );
    if (!job) return res.status(404).json({ error: 'Analysis job not found', code: 'RE_JOB_NOT_FOUND' });
    return res.json({ job });
  } catch (err) {
    return safeReError(res, err);
  }
});

/** Test/dev-only isolated worker step trigger (NEVER available in production HTTP process). */
reverseEngineeringRouter.post('/reverse-engineering/worker/step', requireVerifiedEmail, async (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Worker execution is isolated to dedicated worker processes in production', code: 'WORKER_ISOLATED' });
  }
  try {
    const outcome = await processNextReAnalysisJob(`re_step_${process.pid}`);
    return res.json(outcome);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/artifacts/:artifactId/download', async (req, res) => {
  try {
    const art = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_artifact' },
      (tx) => tx.get<any>(`SELECT * FROM re_analysis_artifacts WHERE id = ? AND user_id = ?`, [String(req.params.artifactId), req.user!.id]),
    );
    if (!art) return res.status(404).json({ error: 'Artifact not found', code: 'RE_ARTIFACT_NOT_FOUND' });
    const abs = resolveContainedArtifact(art.storage_key);
    if (!abs) return res.status(410).json({ error: 'Artifact file unavailable', code: 'RE_ARTIFACT_MISSING' });
    res.setHeader('content-type', art.mime || 'application/octet-stream');
    return res.sendFile(abs);
  } catch (err) {
    return safeReError(res, err);
  }
});

/* --------------------- My Styles, Previews, Prompt-to-Diff & Rollback --------------------- */

reverseEngineeringRouter.get('/reverse-engineering/styles', async (req, res) => {
  try {
    const styles = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_list_styles' },
      (tx) => listMyStylesTx(tx, req.user!.id),
    );
    return res.json({ styles });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/styles/:styleId', async (req, res) => {
  try {
    const detail = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_style' },
      (tx) => getStyleDetailTx(tx, req.user!.id, String(req.params.styleId)),
    );
    if (!detail) return res.status(404).json({ error: 'Style profile not found', code: 'RE_STYLE_NOT_FOUND' });
    return res.json(detail);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/preview', requireVerifiedEmail, async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(503).json({
      error: 'Synchronous preview generation is restricted to worker queues in production.',
      code: 'PREVIEW_WORKER_ONLY',
    });
  }
  try {
    const detail = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_load_style_for_preview' },
      (tx) => getStyleDetailTx(tx, req.user!.id, String(req.params.styleId)),
    );
    if (!detail || !detail.currentRevision) {
      return res.status(404).json({ error: 'Style profile or revision not found', code: 'RE_STYLE_NOT_FOUND' });
    }
    const ast = validateEditAst(detail.currentRevision.edit_ast_json);
    const preview = await createAndRenderStylePreview({
      userId: req.user!.id,
      projectId: detail.style.project_id,
      styleProfileId: detail.style.id,
      styleName: detail.style.name,
      revisionId: detail.currentRevision.id,
      revisionNumber: detail.currentRevision.revision_number,
      revisionContentHash: detail.currentRevision.content_hash,
      editAst: ast,
    });
    return res.status(201).json({ preview });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/previews/:previewId/media/:kind', async (req, res) => {
  const kind = String(req.params.kind);
  if (!['video', 'storyboard', 'poster'].includes(kind)) {
    return res.status(400).json({ error: 'Invalid preview media kind', code: 'INVALID_KIND' });
  }
  try {
    const prev = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_preview_media' },
      (tx) => tx.get<any>(`SELECT * FROM re_style_previews WHERE id = ? AND user_id = ?`, [String(req.params.previewId), req.user!.id]),
    );
    if (!prev) return res.status(404).json({ error: 'Preview not found', code: 'RE_PREVIEW_NOT_FOUND' });
    const key =
      kind === 'video' ? prev.video_storage_key : kind === 'storyboard' ? prev.storyboard_storage_key : prev.poster_storage_key;
    const abs = resolveContainedArtifact(key);
    if (!abs) return res.status(410).json({ error: 'Preview media file not found', code: 'RE_PREVIEW_MEDIA_MISSING' });
    res.setHeader('content-type', kind === 'video' ? 'video/mp4' : 'image/png');
    return res.sendFile(abs);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/proposals', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    prompt: z.string().trim().min(1).max(1000),
    expectedBaseHash: z.string().optional(),
    ops: z.array(AstPatchOpSchema).optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid prompt refinement payload', code: 'INVALID_PROPOSAL' });

  try {
    const result = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_create_proposal' },
      (tx) =>
        createAstProposalTx(tx, {
          userId: req.user!.id,
          styleProfileId: String(req.params.styleId),
          promptText: parsed.data.prompt,
          expectedBaseHash: parsed.data.expectedBaseHash,
          explicitOps: parsed.data.ops,
        }),
    );
    return res.status(201).json(result);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/proposals/:proposalId/decide', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    decision: z.enum(['approve', 'reject']),
    expectedBaseHash: z.string().optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid decision payload', code: 'INVALID_DECISION' });

  try {
    const result = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_decide_proposal' },
      (tx) =>
        decideAstProposalTx(tx, {
          userId: req.user!.id,
          styleProfileId: String(req.params.styleId),
          proposalId: String(req.params.proposalId),
          decision: parsed.data.decision,
          expectedBaseHash: parsed.data.expectedBaseHash,
        }),
    );
    return res.json(result);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/rollback', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    targetRevisionId: z.string().min(1),
    expectedBaseHash: z.string().optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid rollback request', code: 'INVALID_ROLLBACK' });

  try {
    const revision = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_rollback_revision' },
      (tx) =>
        rollbackStyleRevisionTx(tx, {
          userId: req.user!.id,
          styleProfileId: String(req.params.styleId),
          targetRevisionId: parsed.data.targetRevisionId,
          expectedBaseHash: parsed.data.expectedBaseHash,
        }),
    );
    return res.status(201).json({ revision });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/apply', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    projectId: z.string().min(1),
    targetMode: z.enum(['create', 'edit']),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid apply style payload', code: 'INVALID_APPLY' });

  try {
    const applied = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_apply_style' },
      (tx) =>
        applyStyleToProjectTx(tx, {
          userId: req.user!.id,
          styleProfileId: String(req.params.styleId),
          projectId: parsed.data.projectId,
          targetMode: parsed.data.targetMode,
        }),
    );
    return res.status(201).json(applied);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/styles/:styleId/submit', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(1000).optional(),
    category: z.string().max(80).optional(),
    rightsAttested: z.boolean(),
    submissionNotes: z.string().max(600).optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid submission payload', code: 'INVALID_SUBMISSION' });

  try {
    const submission = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_submit_public' },
      (tx) =>
        submitStyleForPublicReviewTx(tx, {
          userId: req.user!.id,
          styleProfileId: String(req.params.styleId),
          ...parsed.data,
        }),
    );
    return res.status(201).json({ submission });
  } catch (err) {
    return safeReError(res, err);
  }
});

/* --------------------- Separate Personal Video Templates --------------------- */

reverseEngineeringRouter.get('/reverse-engineering/templates', async (req, res) => {
  try {
    const templates = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_list_templates' },
      (tx) => listPersonalTemplatesTx(tx, req.user!.id),
    );
    return res.json({ templates });
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.post('/reverse-engineering/templates', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().max(800).optional().default(''),
    projectId: z.string().nullable().optional().default(null),
    sourceStyleProfileId: z.string().nullable().optional().default(null),
    defaultAspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(),
    targetDurationSec: z.number().int().min(5).max(300).optional().default(30),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid template payload', code: 'INVALID_TEMPLATE' });

  try {
    const created = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_create_template' },
      (tx) =>
        createPersonalVideoTemplateTx(tx, {
          userId: req.user!.id,
          ...parsed.data,
        }),
    );
    return res.status(201).json(created);
  } catch (err) {
    return safeReError(res, err);
  }
});

reverseEngineeringRouter.get('/reverse-engineering/templates/:templateId', async (req, res) => {
  try {
    const detail = await withTransaction(
      { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 're_get_template' },
      (tx) => getPersonalTemplateDetailTx(tx, req.user!.id, String(req.params.templateId)),
    );
    if (!detail) return res.status(404).json({ error: 'Personal template not found', code: 'RE_TEMPLATE_NOT_FOUND' });
    return res.json(detail);
  } catch (err) {
    return safeReError(res, err);
  }
});
