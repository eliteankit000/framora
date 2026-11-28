import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { db, now, uid, STORAGE_DIR, getSetting, trackUsage } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { enqueueJob, addEvent } from '../lib/jobs.ts';
import { countText } from '../lib/text.ts';
import { hasIsolatedStyleVerification } from '../lib/style-verification.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../lib/render-capability.ts';
import { createPlanRevision, approvePlanRevision, authorizeRenderFromApprovedPlan, PlanAuthorizationError } from '../lib/production-plans.ts';
import { getRequiredRenderCredits, reserveCredits, releaseReservation, InsufficientCreditsError } from '../lib/credits.ts';

export const renderRouter = Router();
renderRouter.use(requireAuth);

const projectOwned = (id: string, userId: string) => ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any, userId);
const jobOwned = (id: string, userId: string) => ownedOr404(db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(id) as any, userId);

/* ------------------------------ video project ------------------------------ */

function safeJson(val: any, fallback: any = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return val;
}

renderRouter.get('/projects/:projectId/video', (req, res) => {
  const project = projectOwned(req.params.projectId, req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const video = db.prepare('SELECT * FROM video_projects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1').get(project.id) as any;
  if (!video) return res.json({ videoProject: null });
  return res.json({
    videoProject: {
      ...video,
      episode: safeJson(video.episode_json, null),
      timeline: safeJson(video.timeline_json, null),
      words: safeJson(video.words_json, null),
    },
  });
});

renderRouter.post('/projects/:projectId/video/prepare', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    scriptId: z.string(),
    styleId: z.string(),
    referenceProfileId: z.string().nullable().optional(),
    voiceoverAssetId: z.string().nullable().optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
    resolution: z.string().regex(/^\d{3,4}x\d{3,4}$/).default('720x1280'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid production setup' });
  const d = parsed.data;

  const script = ownedOr404(db.prepare('SELECT * FROM scripts WHERE id = ?').get(d.scriptId) as any, req.user!.id);
  if (!script || script.project_id !== project.id) return res.status(404).json({ error: 'Script not found in this project' });
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(d.styleId) as any;
  if (!style || style.status !== 'published' || !hasIsolatedStyleVerification(style.id)) return res.status(404).json({ error: 'That animation style is not available or lacks isolated verification evidence' });
  const ratios = safeJson(style.ratios, []) as string[];
  const resolutions = safeJson(style.resolutions, []) as string[];

  const checks: { key: string; label: string; pass: boolean; detail: string }[] = [];
  checks.push({ key: 'script', label: 'Saved script version', pass: true, detail: `${countText(script.content).words} words` });
  checks.push({ key: 'style', label: 'Published style', pass: true, detail: `${style.name} v${style.version}` });
  checks.push({ key: 'ratio', label: 'Aspect ratio supported', pass: ratios.includes(d.aspectRatio), detail: ratios.includes(d.aspectRatio) ? d.aspectRatio : `${d.aspectRatio} not in [${ratios.join(', ')}]` });
  checks.push({ key: 'resolution', label: 'Resolution supported', pass: resolutions.includes(d.resolution), detail: resolutions.includes(d.resolution) ? d.resolution : `${d.resolution} not verified for this style` });

  if (d.voiceoverAssetId) {
    const vo = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(d.voiceoverAssetId) as any, req.user!.id);
    checks.push({ key: 'voiceover', label: 'Voiceover attached', pass: Boolean(vo) && vo.kind === 'voiceover', detail: vo ? `${vo.original_name} · ${vo.duration?.toFixed(1) ?? '?'}s` : 'Voiceover asset not found' });
  } else {
    checks.push({ key: 'voiceover', label: 'Voiceover attached', pass: true, detail: 'None — narration length will be estimated from word count' });
  }
  if (d.referenceProfileId) {
    const profile = ownedOr404(db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(d.referenceProfileId) as any, req.user!.id);
    checks.push({ key: 'reference', label: 'Private reference profile', pass: Boolean(profile), detail: profile ? `${profile.name} v${profile.version}` : 'Profile not found' });
  }

  const failed = checks.filter((c) => !c.pass);
  if (failed.length) return res.status(409).json({ error: 'This combination cannot be rendered', checks, blockers: failed.map((f) => `${f.label}: ${f.detail}`) });

  const existing = db.prepare('SELECT * FROM video_projects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1').get(project.id) as any;
  const fields = [script.id, style.id, d.referenceProfileId ?? null, d.voiceoverAssetId ?? null, d.aspectRatio, d.resolution];
  let videoId: string;
  if (existing) {
    videoId = existing.id;
    db.prepare('UPDATE video_projects SET script_id = ?, style_id = ?, reference_profile_id = ?, voiceover_asset_id = ?, aspect_ratio = ?, resolution = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(...(fields as never[]), 'prepared', now(), videoId);
  } else {
    videoId = uid('vid');
    db.prepare(
      `INSERT INTO video_projects (id,project_id,user_id,script_id,style_id,reference_profile_id,voiceover_asset_id,aspect_ratio,resolution,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,'prepared',?,?)`,
    ).run(videoId, project.id, req.user!.id, ...(fields as never[]), now(), now());
  }
  const updatedVideo = db.prepare('SELECT * FROM video_projects WHERE id = ?').get(videoId) as any;
  const { plan, revision } = createPlanRevision({
    projectId: String(project.id),
    ownerUserId: req.user!.id,
    scriptId: updatedVideo.script_id ?? null,
    styleId: updatedVideo.style_id ?? null,
    referenceProfileId: updatedVideo.reference_profile_id ?? null,
    voiceoverAssetId: updatedVideo.voiceover_asset_id ?? null,
    aspectRatio: updatedVideo.aspect_ratio,
    resolution: updatedVideo.resolution,
  });
  return res.json({ videoProject: updatedVideo, plan, revision, checks });
});

renderRouter.post('/projects/:projectId/video/approve', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    planRevisionId: z.string().min(1),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    note: z.string().max(500).optional(),
  }).strict().safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Valid planRevisionId and SHA-256 contentHash are required for approval' });

  try {
    const approval = approvePlanRevision({
      projectId: String(project.id),
      userId: req.user!.id,
      userEmail: req.user!.email,
      planRevisionId: parsed.data.planRevisionId,
      planHash: parsed.data.contentHash,
      note: parsed.data.note,
    });
    return res.json({ ok: true, approval });
  } catch (err) {
    if (err instanceof PlanAuthorizationError) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

/* --------------------------------- jobs --------------------------------- */

function assertRendersEnabled() {
  if (!CLOUD_RENDER_WORKER_CONFIGURED) {
    throw Object.assign(new Error(RENDERING_UNAVAILABLE_MESSAGE), { status: 503 });
  }
  if (getSetting('rendersEnabled', 'true') === 'false') {
    throw Object.assign(new Error('Rendering is temporarily paused by the operator'), { status: 503 });
  }
}

renderRouter.post('/projects/:projectId/video/storyboard', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  try { assertRendersEnabled(); } catch (err) { return res.status(503).json({ error: (err as Error).message }); }
  const video = db.prepare('SELECT * FROM video_projects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1').get(project.id) as any;
  if (!video) return res.status(409).json({ error: 'Prepare the production setup first' });
  if ((video.storyboard_round ?? 0) >= 2) return res.status(409).json({ error: 'Storyboard round limit reached (2 rounds). Accept the current storyboard or start a new production.' });
  db.prepare('UPDATE video_projects SET status = ?, auto_approve = 0, updated_at = ? WHERE id = ?').run('storyboarding', now(), video.id);
  const jobId = enqueueJob({ videoProjectId: video.id, projectId: project.id, userId: req.user!.id });
  return res.status(202).json({ job: db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(jobId) });
});

renderRouter.post('/projects/:projectId/video/render', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  try { assertRendersEnabled(); } catch (err) { return res.status(503).json({ error: (err as Error).message }); }
  const video = db.prepare('SELECT * FROM video_projects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1').get(project.id) as any;
  if (!video) return res.status(409).json({ error: 'Prepare the production setup first' });

  if (req.body?.autoApprove === true) {
    return res.status(409).json({ error: 'autoApprove bypass is disabled; explicit approval of the current plan revision is required' });
  }

  const idempotencyKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined;
  if (idempotencyKey) {
    const dupe = db.prepare('SELECT * FROM render_jobs WHERE user_id = ? AND idempotency_key = ?').get(req.user!.id, idempotencyKey) as any;
    if (dupe) return res.status(200).json({ job: dupe, deduplicated: true });
  }

  const planRevisionId = typeof req.body?.planRevisionId === 'string' ? req.body.planRevisionId : undefined;
  const contentHash = typeof req.body?.contentHash === 'string' ? req.body.contentHash : undefined;

  try {
    const job = db.transaction(() => {
      const authorized = authorizeRenderFromApprovedPlan({
        projectId: project.id,
        userId: req.user!.id,
        planRevisionId,
        planHash: contentHash,
      });
      const active = db.prepare("SELECT * FROM render_jobs WHERE project_id = ? AND status NOT IN ('completed','failed','cancelled')").get(project.id) as any;
      if (active) throw new PlanAuthorizationError('A render is already in progress for this project', 409);

      const requiredCredits = getRequiredRenderCredits({
        aspectRatio: video.aspect_ratio || '16:9',
        resolution: video.resolution || '1080p',
      });
      let creditReservationId: string | undefined;
      if (requiredCredits > 0) {
        const reserved = reserveCredits({
          userId: req.user!.id,
          operationType: 'render',
          operationId: idempotencyKey || `${project.id}:${authorized.planRevisionId}`,
          credits: requiredCredits,
          idempotencyKey: idempotencyKey ? `render:${idempotencyKey}` : `render:${uid('rsvkey')}`,
        });
        creditReservationId = reserved.reservation.id;
      }

      db.prepare('UPDATE video_projects SET status = ?, auto_approve = 0, updated_at = ? WHERE id = ?').run('storyboard_approved', now(), video.id);
      const jobId = enqueueJob({
        videoProjectId: video.id,
        projectId: project.id,
        userId: req.user!.id,
        idempotencyKey,
        planRevisionId: authorized.planRevisionId,
        approvedPlanHash: authorized.contentHash,
        creditReservationId,
      });
      return db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(jobId);
    })();
    return res.status(202).json({ job });
  } catch (err) {
    if (err instanceof PlanAuthorizationError) return res.status(err.status).json({ error: err.message });
    if (err instanceof InsufficientCreditsError) return res.status(err.status).json({ error: err.message });
    if (err instanceof Error && err.message.includes('Commercial pricing')) return res.status(503).json({ error: err.message });
    throw err;
  }
});

renderRouter.post('/render-jobs/:jobId/approve', requireVerifiedEmail, (req, res) => {
  const job = jobOwned(String(req.params.jobId), req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  try { assertRendersEnabled(); } catch (err) { return res.status(503).json({ error: (err as Error).message }); }
  if (job.status !== 'awaiting_review') return res.status(409).json({ error: `Job is ${job.status}, not awaiting storyboard review` });
  const note = z.object({ note: z.string().max(500).optional() }).safeParse(req.body ?? {});
  db.prepare("UPDATE video_projects SET status = 'storyboard_approved', auto_approve = 1, updated_at = ? WHERE id = ?").run(now(), job.video_project_id);
  addEvent(job.id, 'approved', `Storyboard approved${note.success && note.data.note ? ` — ${note.data.note}` : ''}`);
  addEvent(job.id, 'step', 'Queued for shot rendering');
  return res.json({ ok: true, job: db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(job.id) });
});

renderRouter.post('/render-jobs/:jobId/revise', requireVerifiedEmail, (req, res) => {
  const job = jobOwned(String(req.params.jobId), req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  try { assertRendersEnabled(); } catch (err) { return res.status(503).json({ error: (err as Error).message }); }
  if (job.status !== 'awaiting_review') return res.status(409).json({ error: `Job is ${job.status}, not awaiting storyboard review` });
  const parsed = z.object({ note: z.string().trim().min(3).max(500) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Describe what should change' });
  const video = db.prepare('SELECT * FROM video_projects WHERE id = ?').get(job.video_project_id) as any;
  if ((video.storyboard_round ?? 0) >= 2) return res.status(409).json({ error: 'Storyboard revision limit reached (2 rounds by default)' });
  db.prepare("UPDATE render_jobs SET status = 'cancelled', finished_at = ?, updated_at = ? WHERE id = ?").run(now(), now(), job.id);
  addEvent(job.id, 'cancelled', `Superseded by revision request: ${parsed.data.note}`);
  db.prepare("UPDATE video_projects SET status = 'storyboarding', auto_approve = 0, updated_at = ? WHERE id = ?").run(now(), video.id);
  const newJobId = enqueueJob({ videoProjectId: video.id, projectId: video.project_id, userId: req.user!.id });
  addEvent(newJobId, 'step', `Revision requested: ${parsed.data.note}`);
  return res.status(202).json({ ok: true, job: db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(newJobId) });
});

renderRouter.post('/render-jobs/:jobId/cancel', (req, res) => {
  const job = jobOwned(req.params.jobId, req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  if (['completed', 'failed', 'cancelled'].includes(job.status)) return res.status(409).json({ error: `Job already ${job.status}` });
  db.prepare('UPDATE render_jobs SET status = ?, finished_at = ?, updated_at = ? WHERE id = ?').run('cancelled', now(), now(), job.id);
  addEvent(job.id, 'cancelled', 'Cancelled by user');
  if (job.credit_reservation_id) {
    try {
      releaseReservation({
        reservationId: job.credit_reservation_id,
        userId: req.user!.id,
        idempotencyKey: `release:cancel:${job.id}`,
      });
    } catch (relErr) {
      console.error('[render] Failed to release credit reservation on cancel:', relErr);
    }
  }
  trackUsage(req.user!.id, 'render_cancelled', 1, 'job', 0, { jobId: job.id });
  return res.json({ job: db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(job.id) });
});

renderRouter.post('/render-jobs/:jobId/retry', requireVerifiedEmail, (req, res) => {
  const job = jobOwned(String(req.params.jobId), req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  try { assertRendersEnabled(); } catch (err) { return res.status(503).json({ error: (err as Error).message }); }
  if (!['failed', 'cancelled'].includes(job.status)) return res.status(409).json({ error: 'Only failed or cancelled jobs can be retried' });
  if (job.attempts >= 3) return res.status(409).json({ error: 'Retry limit reached for this job (3 attempts)' });
  db.prepare("UPDATE render_jobs SET status = 'queued', error_user = NULL, error_admin = NULL, finished_at = NULL, updated_at = ? WHERE id = ?").run(now(), job.id);
  addEvent(job.id, 'retry', `Retry requested (attempt ${job.attempts + 1})`);
  // Retries never re-charge usage; only a successful render meters minutes.
  return res.json({ job: db.prepare('SELECT * FROM render_jobs WHERE id = ?').get(job.id) });
});

renderRouter.get('/render-jobs', (req, res) => {
  const limit = Math.min(100, Number(req.query.limit ?? 40));
  const rows = db.prepare(
    `SELECT j.*, p.name AS project_name,
       (SELECT COUNT(*) FROM render_outputs o WHERE o.job_id = j.id) AS output_count
     FROM render_jobs j JOIN projects p ON p.id = j.project_id
     WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT ?`,
  ).all(req.user!.id, limit);
  return res.json({ jobs: rows });
});

renderRouter.get('/render-jobs/:jobId', (req, res) => {
  const job = jobOwned(req.params.jobId, req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  const events = db.prepare('SELECT * FROM render_events WHERE job_id = ? ORDER BY created_at').all(job.id);
  const output = db.prepare('SELECT * FROM render_outputs WHERE job_id = ? ORDER BY created_at DESC LIMIT 1').get(job.id) as any;
  const video = db.prepare('SELECT * FROM video_projects WHERE id = ?').get(job.video_project_id) as any;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(job.project_id) as any;
  const style = video?.style_id ? db.prepare('SELECT id,name,category FROM animation_styles WHERE id = ?').get(video.style_id) : null;
  return res.json({
    job,
    project,
    videoProject: video ? { ...video, timeline: safeJson(video.timeline_json, null), episode: safeJson(video.episode_json, null), words: safeJson(video.words_json, null) } : null,
    style,
    events,
    output: output ? { ...output, qa: safeJson(output.qa_report, null) } : null,
    storyboardUrl: `/api/render-jobs/${job.id}/storyboard`,
  });
});

renderRouter.get('/render-jobs/:jobId/events', (req, res) => {
  const job = jobOwned(req.params.jobId, req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  return res.json({ events: db.prepare('SELECT * FROM render_events WHERE job_id = ? ORDER BY created_at').all(job.id) });
});

renderRouter.get('/render-jobs/:jobId/storyboard', (req, res) => {
  const job = jobOwned(req.params.jobId, req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  const video = db.prepare('SELECT storyboard_round FROM video_projects WHERE id = ?').get(job.video_project_id) as any;
  const candidates = [
    path.join(STORAGE_DIR, 'storyboards', `${job.id}-r${video?.storyboard_round ?? 1}.png`),
    path.join(STORAGE_DIR, 'storyboards', `${job.id}-r1.png`),
  ];
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) return res.status(404).json({ error: 'Storyboard not generated yet' });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, no-cache');
  return fs.createReadStream(found).pipe(res);
});

renderRouter.get('/render-jobs/:jobId/output', (req, res) => {
  const job = jobOwned(req.params.jobId, req.user!.id);
  if (!job) return res.status(404).json({ error: 'Render job not found' });
  const output = db.prepare('SELECT * FROM render_outputs WHERE job_id = ? ORDER BY created_at DESC LIMIT 1').get(job.id) as any;
  if (!output) return res.status(404).json({ error: 'No output for this job yet' });
  const abs = path.resolve(process.cwd(), output.storage_key);
  if (!fs.existsSync(abs)) return res.status(410).json({ error: 'Output file has been cleaned up' });
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Content-Length', String(output.size));
  res.setHeader('Content-Disposition', `inline; filename="vistoon-${job.id}.mp4"`);
  return fs.createReadStream(abs).pipe(res);
});

/* ------------------------------ usage & plans ------------------------------ */

renderRouter.get('/usage', (req, res) => {
  const rows = db.prepare(
    `SELECT kind, SUM(quantity) quantity, SUM(cost_usd) cost, COUNT(*) events FROM usage_records WHERE user_id = ? GROUP BY kind`,
  ).all(req.user!.id) as any[];
  const storage = db.prepare('SELECT COALESCE(SUM(size),0) s, COUNT(*) c FROM project_assets WHERE user_id = ?').get(req.user!.id) as any;
  const jobs = db.prepare("SELECT COUNT(*) c FROM render_jobs WHERE user_id = ? AND status = 'completed'").get(req.user!.id) as any;
  const quotas = { rendersPerMonth: 20, storageBytes: 2 * 1024 * 1024 * 1024, scriptGenerations: 100, referenceMinutes: 60 };
  return res.json({
    usage: rows,
    storage: { bytes: storage.s, assets: storage.c },
    completedRenders: jobs.c,
    quotas,
    costUsd: rows.reduce((a, r) => a + (r.cost ?? 0), 0),
  });
});

renderRouter.get('/plans', (_req, res) => {
  res.json({
    plans: [
      { id: 'beta', name: 'Controlled beta', price: 'Free', features: ['20 cloud renders / month', '2 GB private storage', '100 script generations', '60 reference minutes'], current: true },
      { id: 'studio', name: 'Studio', price: 'Planned', features: ['Higher render concurrency', 'Long-form renders', 'Priority queue'], current: false, note: 'Payment provider eligibility is still being verified — no card data is collected in the beta.' },
    ],
  });
});

renderRouter.get('/dashboard', (req, res) => {
  const uidUser = req.user!.id;
  const projects = db.prepare(
    `SELECT p.*, (SELECT COUNT(*) FROM scripts s WHERE s.project_id = p.id) script_count
     FROM projects p WHERE p.user_id = ? AND p.status = 'active' ORDER BY p.updated_at DESC LIMIT 6`,
  ).all(uidUser);
  const jobs = db.prepare(
    `SELECT j.*, p.name project_name FROM render_jobs j JOIN projects p ON p.id = j.project_id
     WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT 6`,
  ).all(uidUser);
  const scripts = db.prepare(
    `SELECT s.id, s.title, s.score, s.actual_count, s.target_count, s.count_pass, s.updated_at, s.project_id
     FROM scripts s WHERE s.user_id = ? ORDER BY s.updated_at DESC LIMIT 5`,
  ).all(uidUser);
  const counts = {
    projects: (db.prepare("SELECT COUNT(*) c FROM projects WHERE user_id = ? AND status='active'").get(uidUser) as any).c,
    scripts: (db.prepare('SELECT COUNT(*) c FROM scripts WHERE user_id = ?').get(uidUser) as any).c,
    renders: (db.prepare("SELECT COUNT(*) c FROM render_jobs WHERE user_id = ? AND status='completed'").get(uidUser) as any).c,
    dna: (db.prepare('SELECT COUNT(*) c FROM dna_collections WHERE user_id = ?').get(uidUser) as any).c,
    profiles: (db.prepare('SELECT COUNT(*) c FROM reference_profiles WHERE user_id = ?').get(uidUser) as any).c,
  };
  const storage = db.prepare('SELECT COALESCE(SUM(size),0) s FROM project_assets WHERE user_id = ?').get(uidUser) as any;
  const usageRows = db.prepare('SELECT kind, SUM(quantity) q FROM usage_records WHERE user_id = ? GROUP BY kind').all(uidUser);
  return res.json({ projects, jobs, scripts, counts, storageBytes: storage.s, usage: usageRows });
});


/* ------------------------------ account data ------------------------------ */

renderRouter.get('/account/export', (req, res) => {
  const u = req.user!.id;
  const projects = db.prepare('SELECT * FROM projects WHERE user_id = ?').all(u) as any[];
  const scripts = db.prepare('SELECT id,project_id,title,language,format,target_type,target_count,actual_count,count_pass,score,version,content,created_at FROM scripts WHERE user_id = ?').all(u);
  const collections = db.prepare('SELECT * FROM dna_collections WHERE user_id = ?').all(u) as any[];
  const transcripts = db.prepare('SELECT * FROM dna_transcripts WHERE user_id = ?').all(u);
  const findings = db.prepare('SELECT * FROM dna_findings WHERE user_id = ?').all(u);
  const profiles = db.prepare('SELECT * FROM reference_profiles WHERE user_id = ?').all(u);
  const assets = db.prepare('SELECT id,project_id,kind,original_name,size,detected_mime,checksum,duration,width,height,created_at FROM project_assets WHERE user_id = ?').all(u);
  const jobs = db.prepare('SELECT id,project_id,status,progress,engine,cache_hits,cache_misses,created_at,finished_at FROM render_jobs WHERE user_id = ?').all(u);
  const usage = db.prepare('SELECT * FROM usage_records WHERE user_id = ?').all(u);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="vistoon-export-${u}.json"`);
  return res.send(JSON.stringify({
    exportedAt: now(), account: { id: req.user!.id, email: req.user!.email, displayName: req.user!.display_name },
    projects, scripts, dna: { collections, transcripts, findings }, referenceProfiles: profiles, assets, renderJobs: jobs, usage,
    note: 'Media binaries are not embedded; checksums are provided so you can verify what is held in private storage.',
  }, null, 2));
});
