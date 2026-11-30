/**
 * FRAMORA Admin Animation Styles Management (Step 4)
 *
 * Secure admin-only endpoints for:
 * - Style review & editing (title, description, category)
 * - Sample video management (probe, 9:16 validation, poster generation, rights)
 * - Dev-stub isolated test runner invocation & cancellation
 * - Test history & scrubbed log inspection
 * - Publish checklist verification & state machine transitions
 */

import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { db, now, logAudit } from '../db.ts';
import { requireAuth, requireAdmin } from '../lib/auth.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../lib/render-capability.ts';
import { hasIsolatedStyleVerification } from '../lib/style-verification.ts';
import { ALLOWED_STYLE_CATEGORIES } from '../lib/skill-analyzer.ts';
import {
  checkPrePublishRequirements,
  transitionStyle,
  type StyleStatus,
} from '../lib/style-state-machine.ts';
import {
  processAndStoreSampleVideo,
  setPrimarySample,
  deleteSample,
  reorderSamples,
  generateSignedSampleUrl,
} from '../lib/style-samples.ts';
import {
  runStyleTest,
  cancelStyleTest,
  TEST_CONFIG,
} from '../lib/style-test-runner.ts';
import {
  buildStyleAdapter,
  computeAdapterDiff,
  type StyleAdapterRecord,
} from '../lib/style-adapter.ts';
import {
  executeStyleVerificationPipeline,
} from '../lib/style-test-pipeline.ts';

export const adminStylesRouter = Router();

// Enforce admin authentication across all endpoints in this router
adminStylesRouter.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024, files: 1 }, // 60 MB buffer limit
});

function sanitizePlainText(input: string): string {
  if (!input) return '';
  return input.replace(/<[^>]*>?/gm, '').trim();
}

/**
 * 1. List animation styles with filtering, search, and status badges.
 */
adminStylesRouter.get('/styles', (req, res) => {
  const { status, category, q } = req.query as { status?: string; category?: string; q?: string };

  let query = 'SELECT * FROM animation_styles WHERE deleted_at IS NULL';
  const params: any[] = [];

  if (status && status !== 'all') {
    query += ' AND status = ?';
    params.push(status);
  }

  if (category && category !== 'all') {
    query += ' AND category = ?';
    params.push(category);
  }

  if (q && q.trim()) {
    query += ' AND (name LIKE ? OR description LIKE ? OR slug LIKE ?)';
    const search = `%${q.trim()}%`;
    params.push(search, search, search);
  }

  query += ' ORDER BY updated_at DESC';

  const rows = db.prepare(query).all(...params) as any[];

  const styles = rows.map((s) => {
    // Count active samples
    const sampleCount = (db.prepare(
      'SELECT COUNT(*) as c FROM style_samples WHERE style_id = ? AND deleted_at IS NULL'
    ).get(s.id) as any)?.c || 0;

    // Check primary sample
    const primarySample = db.prepare(
      'SELECT id, poster_key, preview_key FROM style_samples WHERE style_id = ? AND (is_primary = TRUE OR is_primary = 1) AND deleted_at IS NULL'
    ).get(s.id) as any;

    // Latest test run
    const latestTest = db.prepare(
      'SELECT id, status, environment, duration_ms, created_at FROM style_test_runs WHERE style_id = ? ORDER BY created_at DESC LIMIT 1'
    ).get(s.id) as any;

    let caps: any[] = [];
    try { caps = JSON.parse(s.capabilities || '[]'); } catch {}

    let deps: string[] = [];
    try { deps = JSON.parse(s.dependencies || '[]'); } catch {}

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      category: s.category,
      description: s.description,
      status: s.status,
      version: s.version,
      packageVersion: s.package_version,
      skillId: s.skill_id,
      capabilitiesCount: Array.isArray(caps) ? caps.length : 0,
      dependencies: deps,
      sampleCount,
      hasPrimarySample: Boolean(primarySample),
      primaryPosterUrl: primarySample?.poster_key
        ? generateSignedSampleUrl(primarySample.id, s.id, 'poster')
        : null,
      latestTest: latestTest || null,
      prePublishChecklist: checkPrePublishRequirements(s.id).checklist,
      publishedAt: s.published_at,
      verifiedAt: s.verified_at,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
    };
  });

  // Calculate summary counts
  const counts = {
    total: (db.prepare('SELECT COUNT(*) c FROM animation_styles WHERE deleted_at IS NULL').get() as any).c,
    discovered: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE status = 'DISCOVERED' AND deleted_at IS NULL").get() as any).c,
    tested: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE status = 'TESTED' AND deleted_at IS NULL").get() as any).c,
    verified: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE status = 'VERIFIED' AND deleted_at IS NULL").get() as any).c,
    published: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE (status = 'PUBLISHED' OR status = 'published') AND deleted_at IS NULL").get() as any).c,
    failedTest: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE status = 'FAILED_TEST' AND deleted_at IS NULL").get() as any).c,
  };

  return res.json({ styles, counts });
});

/**
 * 2. Get detailed animation style record.
 */
adminStylesRouter.get('/styles/:id', (req, res) => {
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  // Parse JSON fields
  let capabilities = [];
  try { capabilities = JSON.parse(style.capabilities || '[]'); } catch {}

  let evidence = [];
  try { evidence = JSON.parse(style.evidence || '[]'); } catch {}

  let discardedEvidence = [];
  try { discardedEvidence = JSON.parse(style.discarded_evidence || '[]'); } catch {}

  let dependencies = [];
  try { dependencies = JSON.parse(style.dependencies || '[]'); } catch {}

  let limits = [];
  try { limits = JSON.parse(style.limits || '[]'); } catch {}

  // Fetch samples
  const sampleRows = db.prepare(`
    SELECT * FROM style_samples
    WHERE style_id = ? AND deleted_at IS NULL
    ORDER BY sort_order ASC, created_at ASC
  `).all(style.id) as any[];

  const samples = sampleRows.map((s) => ({
    id: s.id,
    assetId: s.asset_id,
    isPrimary: Boolean(s.is_primary),
    sortOrder: s.sort_order,
    rightsConfirmed: Boolean(s.rights_confirmed),
    duration: s.duration,
    width: s.width,
    height: s.height,
    fps: s.fps,
    codec: s.codec,
    videoUrl: generateSignedSampleUrl(s.id, style.id, 'video'),
    previewUrl: s.preview_key ? generateSignedSampleUrl(s.id, style.id, 'preview') : null,
    posterUrl: s.poster_key ? generateSignedSampleUrl(s.id, style.id, 'poster') : null,
    createdAt: s.created_at,
  }));

  // Fetch latest test runs
  const testRuns = db.prepare(`
    SELECT id, actor_id, status, environment, isolation_type, runtime, image_digest,
           adapter_hash, package_hash, duration_ms, error_message, checks_report, created_at
    FROM style_test_runs
    WHERE style_id = ?
    ORDER BY created_at DESC
    LIMIT 10
  `).all(style.id) as any[];

  const formattedTestRuns = testRuns.map((t) => {
    let report = null;
    try { report = JSON.parse(t.checks_report || 'null'); } catch {}
    return {
      id: t.id,
      status: t.status,
      environment: t.environment,
      isolationType: t.isolation_type || 'dev_stub',
      runtime: t.runtime,
      imageDigest: t.image_digest,
      adapterHash: t.adapter_hash,
      packageHash: t.package_hash,
      durationMs: t.duration_ms,
      errorMessage: t.error_message,
      checksReport: report,
      createdAt: t.created_at,
    };
  });

  // Fetch adapters
  const adapterRows = db.prepare(`
    SELECT id, style_id, version, tier, status, schema_version,
           adapter_hash, package_hash, evidence_hash, prompt_version,
           definition, declared_inputs, limits, builder_log, created_at, updated_at
    FROM style_adapters
    WHERE style_id = ?
    ORDER BY version DESC
  `).all(style.id) as any[];

  const adapters = adapterRows.map((a) => {
    let def = {};
    try { def = JSON.parse(a.definition); } catch {}
    return {
      ...a,
      definition: def,
    };
  });

  const currentAdapter = adapters.find((a) => a.id === style.current_adapter_id) || adapters[0] || null;
  const hashChanged = Boolean(
    style.verified_adapter_hash &&
    style.current_adapter_hash &&
    style.verified_adapter_hash !== style.current_adapter_hash
  );

  const validation = checkPrePublishRequirements(style.id);

  return res.json({
    style: {
      id: style.id,
      name: style.name,
      slug: style.slug,
      category: style.category,
      description: style.description,
      status: style.status,
      version: style.version,
      packageVersion: style.package_version,
      skillId: style.skill_id,
      capabilities,
      evidence,
      discardedEvidence,
      dependencies,
      limits,
      confidence: style.confidence,
      samples,
      testRuns: formattedTestRuns,
      currentAdapter,
      adapters,
      currentAdapterId: style.current_adapter_id,
      currentAdapterHash: style.current_adapter_hash,
      verifiedPackageHash: style.verified_package_hash,
      verifiedAdapterHash: style.verified_adapter_hash,
      hashChanged,
      prePublishValidation: validation,
      testEnvironmentInfo: {
        environment: TEST_CONFIG.environment,
        isIsolatedContainerAvailable: TEST_CONFIG.isIsolatedContainerAvailable,
        unavailableMessage: TEST_CONFIG.unavailableMessage,
      },
      verifiedAt: style.verified_at,
      publishedAt: style.published_at,
      createdAt: style.created_at,
      updatedAt: style.updated_at,
    },
  });
});

/**
 * 3. Update style title, description, and category.
 */
adminStylesRouter.patch('/styles/:id', (req, res) => {
  const { name, description, category } = req.body;

  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  const updates: string[] = [];
  const params: any[] = [];
  const auditDetails: Record<string, unknown> = {};

  if (name !== undefined) {
    const cleanName = sanitizePlainText(String(name));
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Style name must be between 2 and 100 characters' });
    }
    updates.push('name = ?');
    params.push(cleanName);
    auditDetails.oldName = style.name;
    auditDetails.newName = cleanName;
  }

  if (description !== undefined) {
    const cleanDesc = sanitizePlainText(String(description));
    if (cleanDesc.length > 1000) {
      return res.status(400).json({ error: 'Style description must not exceed 1000 characters' });
    }
    updates.push('description = ?');
    params.push(cleanDesc);
    auditDetails.oldDesc = style.description;
    auditDetails.newDesc = cleanDesc;
  }

  if (category !== undefined) {
    const cat = String(category).trim();
    if (!ALLOWED_STYLE_CATEGORIES.includes(cat as any)) {
      return res.status(400).json({
        error: `Invalid category "${cat}". Allowed: ${ALLOWED_STYLE_CATEGORIES.join(', ')}`,
      });
    }
    updates.push('category = ?');
    params.push(cat);
    auditDetails.oldCategory = style.category;
    auditDetails.newCategory = cat;
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'No valid fields provided for update' });
  }

  updates.push('updated_at = ?');
  params.push(now());
  params.push(style.id);

  db.prepare(`UPDATE animation_styles SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  logAudit(req.user!.id, req.user!.email, 'admin.style_updated', 'animation_style', style.id, auditDetails);

  const updated = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(style.id) as any;
  return res.json({ style: updated });
});

/**
 * 4. Upload a sample video for an animation style.
 */
adminStylesRouter.post('/styles/:id/samples', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file received (.mp4 required)' });
  }

  const rightsConfirmed = req.body?.rightsConfirmed === 'true' || req.body?.rightsConfirmed === '1' || req.body?.rightsConfirmed === true;
  if (!rightsConfirmed) {
    return res.status(400).json({
      error: 'You must confirm that you have the right or authorization to use this video as a preview.',
    });
  }

  const style = db.prepare('SELECT id, name FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  try {
    const result = await processAndStoreSampleVideo(
      req.file.buffer,
      req.file.originalname || 'preview.mp4',
      style.id,
      { id: req.user!.id, email: req.user!.email },
      rightsConfirmed
    );

    return res.status(201).json({
      sample: {
        ...result,
        videoUrl: generateSignedSampleUrl(result.id, style.id, 'video'),
        previewUrl: result.previewKey ? generateSignedSampleUrl(result.id, style.id, 'preview') : null,
        posterUrl: result.posterKey ? generateSignedSampleUrl(result.id, style.id, 'poster') : null,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to process sample video' });
  }
});

/**
 * 5. Set primary sample or update sample order.
 */
adminStylesRouter.patch('/styles/:id/samples/:sampleId', (req, res) => {
  const { id: styleId, sampleId } = req.params;
  const { isPrimary, sortOrder } = req.body;

  if (isPrimary === true) {
    setPrimarySample(styleId, sampleId, { id: req.user!.id, email: req.user!.email });
  }

  if (typeof sortOrder === 'number') {
    db.prepare('UPDATE style_samples SET sort_order = ?, updated_at = ? WHERE id = ? AND style_id = ?').run(
      sortOrder, now(), sampleId, styleId
    );
  }

  return res.json({ ok: true });
});

/**
 * 6. Soft delete a sample video.
 */
adminStylesRouter.delete('/styles/:id/samples/:sampleId', (req, res) => {
  const { id: styleId, sampleId } = req.params;
  deleteSample(styleId, sampleId, { id: req.user!.id, email: req.user!.email });
  return res.json({ ok: true });
});

/**
 * 7. Trigger a test render (runs dev-only stub in this environment).
 */
adminStylesRouter.post('/styles/:id/test', async (req, res) => {
  const style = db.prepare('SELECT id, name, status, skill_id FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  if (!CLOUD_RENDER_WORKER_CONFIGURED && !style.skill_id) {
    return res.status(503).json({ error: RENDERING_UNAVAILABLE_MESSAGE });
  }

  // If container verification pipeline is requested
  if (req.body?.usePipeline || req.query?.pipeline === 'true') {
    try {
      const pipelineResult = await executeStyleVerificationPipeline(
        style.id,
        { id: req.user!.id, email: req.user!.email }
      );
      return res.json({
        testRun: pipelineResult,
        pipeline: true,
      });
    } catch (err: any) {
      const status = typeof err.status === 'number' ? err.status : 500;
      return res.status(status).json({ error: err.message || 'Pipeline test run failed' });
    }
  }

  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        error: 'DEV STUB style test execution is blocked in production. Use an isolated sandbox container runner instead.',
      });
    }
    const result = await runStyleTest(style.id, { id: req.user!.id, email: req.user!.email });
    return res.json({
      testRun: result,
      notice: 'Executed in DEV STUB mode. Production verification requires an isolated container.',
    });
  } catch (err: any) {
    const status = typeof err.status === 'number' ? err.status : 500;
    return res.status(status).json({ error: err.message || 'Style test run failed' });
  }
});

/**
 * 8. Cancel an active test render.
 */
adminStylesRouter.post('/styles/:id/test/cancel', (req, res) => {
  const { testRunId } = req.body;
  if (!testRunId) {
    return res.status(400).json({ error: 'testRunId is required' });
  }

  const cancelled = cancelStyleTest(testRunId, { id: req.user!.id, email: req.user!.email });
  return res.json({ cancelled });
});

/**
 * 9. Get detailed logs and checks for a test run.
 */
adminStylesRouter.get('/styles/:id/tests/:testId', (req, res) => {
  const { id: styleId, testId } = req.params;

  const testRun = db.prepare(`
    SELECT t.*, a.storage_key as log_storage_key
    FROM style_test_runs t
    LEFT JOIN project_assets a ON t.log_asset_id = a.id
    WHERE t.id = ? AND t.style_id = ?
  `).get(testId, styleId) as any;

  if (!testRun) {
    return res.status(404).json({ error: 'Test run record not found' });
  }

  let logs = '';
  if (testRun.log_storage_key) {
    const logPath = path.resolve(process.cwd(), testRun.log_storage_key);
    if (fs.existsSync(logPath)) {
      logs = fs.readFileSync(logPath, 'utf8');
    }
  }

  let checksReport = null;
  try {
    checksReport = JSON.parse(testRun.checks_report || 'null');
  } catch {}

  return res.json({
    testRun: {
      id: testRun.id,
      styleId: testRun.style_id,
      actorId: testRun.actor_id,
      status: testRun.status,
      environment: testRun.environment,
      durationMs: testRun.duration_ms,
      errorMessage: testRun.error_message,
      checksReport,
      logs,
      outputAssetId: testRun.output_asset_id,
      createdAt: testRun.created_at,
    },
  });
});

/**
 * 10. Publish an animation style.
 */
adminStylesRouter.post('/styles/:id/publish', (req, res) => {
  const style = db.prepare('SELECT id, status, skill_id, example_video_key FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  const normStatus = String(style.status || '').toUpperCase();
  const blockers: string[] = [];
  if (normStatus !== 'VERIFIED' && normStatus !== 'UNPUBLISHED') {
    blockers.push(`Style must be verified first (current: ${style.status})`);
  }
  if (!style.skill_id && !hasIsolatedStyleVerification(style.id)) {
    blockers.push('A passing isolated style test with recorded OS/network sandbox evidence is required');
  }
  if (style.skill_id && style.status === 'DISCOVERED') {
    blockers.push('Skill-backed style must complete isolated container verification');
  }
  if (!style.skill_id && !style.example_video_key) {
    blockers.push('A verified test render or admin-uploaded example MP4 is required');
  }
  if (blockers.length) {
    return res.status(409).json({ error: 'Publication blocked', blockers });
  }

  // Check pre-publish requirements
  const validation = checkPrePublishRequirements(style.id);
  if (!validation.ok) {
    return res.status(400).json({
      error: `Cannot publish style: ${validation.missing.join('; ')}`,
      missing: validation.missing,
      checklist: validation.checklist,
    });
  }

  const result = transitionStyle(style.id, 'PUBLISHED', { id: req.user!.id, email: req.user!.email }, {
    reason: 'Admin published style after verified checklist validation',
  });

  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  return res.json({ ok: true, status: 'PUBLISHED' });
});

/**
 * 11. Unpublish an animation style.
 */
adminStylesRouter.post('/styles/:id/unpublish', (req, res) => {
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!style) {
    return res.status(404).json({ error: 'Animation style not found' });
  }

  if (!style.skill_id) {
    db.prepare('UPDATE animation_styles SET status = ?, published = FALSE, updated_at = ? WHERE id = ?')
      .run('needs_review', now(), style.id);
    logAudit(req.user!.id, req.user!.email, 'admin.style_unpublish', 'style', style.id, { from: style.status, to: 'needs_review' });

    return res.json({
      ok: true,
      status: 'UNPUBLISHED',
      style: { id: style.id, status: 'needs_review' },
    });
  }

  const result = transitionStyle(style.id, 'UNPUBLISHED', { id: req.user!.id, email: req.user!.email }, {
    reason: 'Admin manually unpublished style',
  });

  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  return res.json({
    ok: true,
    status: 'UNPUBLISHED',
    style: { id: style.id, status: 'needs_review' },
  });
});

/**
 * 12. Trigger "Build adapter" background job per style.
 */
adminStylesRouter.post('/styles/:id/adapters', async (req, res) => {
  const { id: styleId } = req.params;
  const { tier, entrypoint } = req.body || {};
  try {
    const adapter = await buildStyleAdapter(
      styleId,
      { id: req.user!.id, email: req.user!.email },
      { tier, entrypoint }
    );
    return res.status(201).json({ adapter });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to compile style adapter' });
  }
});

/**
 * 13. List all adapter versions for this style.
 */
adminStylesRouter.get('/styles/:id/adapters', (req, res) => {
  const { id: styleId } = req.params;
  const adapters = db.prepare(`
    SELECT id, style_id, version, tier, status, schema_version,
           adapter_hash, package_hash, evidence_hash, prompt_version,
           declared_inputs, limits, builder_log, created_at, updated_at
    FROM style_adapters
    WHERE style_id = ?
    ORDER BY version DESC
  `).all(styleId);

  return res.json({ adapters });
});

/**
 * 14. Read structured adapter definition and diff against previous version.
 */
adminStylesRouter.get('/styles/:id/adapters/:adapterId', (req, res) => {
  const { id: styleId, adapterId } = req.params;
  const adapter = db.prepare('SELECT * FROM style_adapters WHERE id = ? AND style_id = ?').get(adapterId, styleId) as any;
  if (!adapter) {
    return res.status(404).json({ error: 'Style adapter not found' });
  }

  const prevAdapter = db.prepare(`
    SELECT * FROM style_adapters
    WHERE style_id = ? AND version < ?
    ORDER BY version DESC
    LIMIT 1
  `).get(styleId, adapter.version) as any;

  const diff = computeAdapterDiff(prevAdapter || null, adapter);

  let structuredDefinition = {};
  try {
    structuredDefinition = typeof adapter.definition === 'string' ? JSON.parse(adapter.definition) : (adapter.definition || {});
  } catch {}

  return res.json({
    adapter: {
      ...adapter,
      definition: structuredDefinition,
    },
    diff,
  });
});
