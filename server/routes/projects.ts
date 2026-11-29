import { Router, type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { db, withTransaction, now, uid, STORAGE_DIR, trackUsage, getSetting, computeTimeGroup } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { countText, measureAgainstTarget, scoreScript } from '../lib/text.ts';
import { generateDraft, requestCorrection, activeProvider } from '../lib/llm.ts';
import { sniffMime, probeMedia, HAS_FFMPEG } from '../lib/media.ts';
import crypto from 'node:crypto';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

/* --------------------------------- helpers --------------------------------- */

const projectOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any, userId);

const scriptOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM scripts WHERE id = ?').get(id) as any, userId);

function touchProject(id: string) {
  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now(), id);
}

/* -------------------------------- projects -------------------------------- */

projectsRouter.get('/projects', (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 20, 1), 100);
  const cursor = (req.query.cursor as string) || null;
  const filter = (req.query.filter as string) || (req.query.status === 'archived' ? 'archived' : 'all');
  const search = (req.query.q as string)?.trim() || null;

  const conditions: string[] = ['p.user_id = ?', 'p.deleted_at IS NULL'];
  const params: any[] = [req.user!.id];

  if (filter === 'archived') {
    conditions.push("(p.is_archived = 1 OR p.status = 'archived')");
  } else if (filter === 'rendering') {
    conditions.push("(p.is_archived = 0 AND p.status != 'archived')");
    conditions.push("EXISTS (SELECT 1 FROM render_jobs rj WHERE rj.project_id = p.id AND rj.status IN ('queued', 'running', 'rendering'))");
  } else {
    // 'all' active unarchived
    conditions.push("(p.is_archived = 0 AND p.status != 'archived')");
  }

  if (search) {
    conditions.push('(p.title LIKE ? OR p.name LIKE ? OR p.description LIKE ?)');
    const likePattern = `%${search}%`;
    params.push(likePattern, likePattern, likePattern);
  }

  if (cursor) {
    conditions.push('(p.updated_at < ?)');
    params.push(cursor);
  }

  const whereClause = conditions.join(' AND ');
  const query = `
    SELECT p.*,
      COALESCE(p.title, p.name) AS title,
      (SELECT COUNT(*) FROM scripts s WHERE s.project_id = p.id) AS script_count,
      (SELECT COUNT(*) FROM project_assets a WHERE a.project_id = p.id) AS asset_count,
      (SELECT COUNT(*) FROM render_jobs j WHERE j.project_id = p.id) AS job_count,
      (SELECT COUNT(*) FROM conversations c WHERE c.project_id = p.id AND c.deleted_at IS NULL) AS conversation_count,
      (SELECT c.id FROM conversations c WHERE c.project_id = p.id AND c.deleted_at IS NULL ORDER BY c.updated_at DESC LIMIT 1) AS "defaultConversationId"
    FROM projects p
    WHERE ${whereClause}
    ORDER BY p.updated_at DESC, p.id DESC
    LIMIT ?
  `;

  const rows = db.prepare(query).all(...params, limit + 1) as any[];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].updated_at : null;

  const projectsWithTimeGroup = items.map((p) => ({
    ...p,
    timeGroup: computeTimeGroup(p.updated_at),
  }));

  const totalCount = (db.prepare(`SELECT COUNT(*) as c FROM projects p WHERE ${conditions.slice(0, cursor ? -1 : undefined).join(' AND ')}`).get(...params.slice(0, cursor ? -1 : undefined)) as any)?.c ?? 0;

  return res.json({
    projects: projectsWithTimeGroup,
    nextCursor,
    totalCount,
  });
});

projectsRouter.post('/projects', requireVerifiedEmail, async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(600).optional().default(''),
    format: z.enum(['short', 'long']).optional().default('short'),
    language: z.enum(['en', 'hi', 'hinglish']).optional().default('en'),
    niche: z.string().max(80).optional().default(''),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional().default('9:16'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Project name or title is required' });
  
  const id = uid('prj');
  const d = parsed.data;
  const title = d.title || d.name || 'Untitled Project';
  const name = d.name || title;
  const timestamp = now();
  const convId = uid('cnv');

  const row = await withTransaction(
    { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'create_project' },
    async (tx) => {
      await tx.run(
        `INSERT INTO projects (id,user_id,name,title,description,format,language,niche,aspect_ratio,status,is_archived,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,'active',0,?,?)`,
        [id, req.user!.id, name, title, d.description, d.format, d.language, d.niche, d.aspectRatio, timestamp, timestamp],
      );
      await tx.run(
        `INSERT INTO conversations (id, project_id, user_id, title, aspect_ratio, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [convId, id, req.user!.id, title, d.aspectRatio, timestamp, timestamp],
      );
      return tx.get('SELECT * FROM projects WHERE id = ?', [id]);
    },
  );

  return res.status(201).json({
    project: {
      ...row,
      timeGroup: computeTimeGroup(row.updated_at),
      defaultConversationId: convId,
    },
  });
});

projectsRouter.get('/projects/:projectId', async (req, res) => {
  const projectId = String(req.params.projectId);
  const data = await withTransaction(
    { tenantId: req.user!.id, userId: req.user!.id, roleContext: 'api', purpose: 'get_project' },
    async (tx) => {
      const projRow = await tx.get<any>('SELECT * FROM projects WHERE id = ?', [projectId]);
      const project = ownedOr404(projRow, req.user!.id) as Record<string, any> | null;
      if (!project || project.deleted_at) return null;
      const scripts = await tx.all('SELECT id,title,language,format,target_type,target_count,actual_count,count_pass,score,version,created_at,updated_at FROM scripts WHERE project_id = ? ORDER BY created_at DESC', [project.id]);
      const assets = await tx.all('SELECT * FROM project_assets WHERE project_id = ? ORDER BY created_at DESC', [project.id]);
      const video = await tx.get('SELECT * FROM video_projects WHERE project_id = ? ORDER BY created_at DESC LIMIT 1', [project.id]);
      const jobs = await tx.all('SELECT * FROM render_jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT 10', [project.id]);
      const profiles = await tx.all('SELECT id,name,description,version,updated_at,rights_confirmed FROM reference_profiles WHERE user_id = ? ORDER BY updated_at DESC', [req.user!.id]);
      const conversations = await tx.all('SELECT * FROM conversations WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC', [project.id]);
      return { project, scripts, assets, video, jobs, profiles, conversations };
    },
  );
  if (!data) return res.status(404).json({ error: 'Project not found' });

  return res.json({
    project: { ...data.project, timeGroup: computeTimeGroup(data.project.updated_at) },
    scripts: data.scripts,
    assets: data.assets,
    videoProject: data.video ?? null,
    jobs: data.jobs,
    profiles: data.profiles,
    conversations: data.conversations,
  });
});

projectsRouter.patch('/projects/:projectId', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project || project.deleted_at) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(600).optional(),
    format: z.enum(['short', 'long']).optional(),
    language: z.enum(['en', 'hi', 'hinglish']).optional(),
    niche: z.string().max(80).optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(),
    status: z.enum(['active', 'archived']).optional(),
    isArchived: z.boolean().optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid project fields' });

  const d = parsed.data;
  if (d.title !== undefined) {
    db.prepare('UPDATE projects SET title = ?, name = ? WHERE id = ?').run(d.title, d.title, project.id);
  } else if (d.name !== undefined) {
    db.prepare('UPDATE projects SET name = ?, title = ? WHERE id = ?').run(d.name, d.name, project.id);
  }
  if (d.description !== undefined) db.prepare('UPDATE projects SET description = ? WHERE id = ?').run(d.description, project.id);
  if (d.format !== undefined) db.prepare('UPDATE projects SET format = ? WHERE id = ?').run(d.format, project.id);
  if (d.language !== undefined) db.prepare('UPDATE projects SET language = ? WHERE id = ?').run(d.language, project.id);
  if (d.niche !== undefined) db.prepare('UPDATE projects SET niche = ? WHERE id = ?').run(d.niche, project.id);
  if (d.aspectRatio !== undefined) db.prepare('UPDATE projects SET aspect_ratio = ? WHERE id = ?').run(d.aspectRatio, project.id);
  if (d.status !== undefined) {
    const isArchived = d.status === 'archived' ? 1 : 0;
    db.prepare('UPDATE projects SET status = ?, is_archived = ? WHERE id = ?').run(d.status, isArchived, project.id);
  }
  if (d.isArchived !== undefined) {
    const status = d.isArchived ? 'archived' : 'active';
    db.prepare('UPDATE projects SET is_archived = ?, status = ? WHERE id = ?').run(d.isArchived ? 1 : 0, status, project.id);
  }

  touchProject(project.id);
  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(project.id) as any;
  return res.json({ project: { ...updated, timeGroup: computeTimeGroup(updated.updated_at) } });
});

projectsRouter.patch('/projects/:projectId/archive', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project || project.deleted_at) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    archived: z.boolean().optional(),
  }).safeParse(req.body);
  const shouldArchive = parsed.success && parsed.data.archived !== undefined ? parsed.data.archived : !project.is_archived;

  const status = shouldArchive ? 'archived' : 'active';
  const isArchived = shouldArchive ? 1 : 0;
  db.prepare('UPDATE projects SET is_archived = ?, status = ?, updated_at = ? WHERE id = ?').run(isArchived, status, now(), project.id);

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(project.id) as any;
  return res.json({ project: { ...updated, timeGroup: computeTimeGroup(updated.updated_at) } });
});

projectsRouter.delete('/projects/:projectId', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const isPermanent = req.query.permanent === 'true';
  if (isPermanent) {
    // remove owned asset files from private storage
    const assets = db.prepare('SELECT storage_key FROM project_assets WHERE project_id = ?').all(project.id) as { storage_key: string }[];
    for (const a of assets) fs.rmSync(path.resolve(process.cwd(), a.storage_key), { force: true });
    db.prepare('DELETE FROM projects WHERE id = ?').run(project.id);
    return res.json({ ok: true, permanent: true });
  }

  // Soft delete
  const timestamp = now();
  db.prepare('UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ?').run(timestamp, timestamp, project.id);
  db.prepare('UPDATE conversations SET deleted_at = ? WHERE project_id = ?').run(timestamp, project.id);
  return res.json({ ok: true, softDeleted: true });
});

projectsRouter.post('/projects/:projectId/duplicate', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const id = uid('prj');
  db.prepare(
    `INSERT INTO projects (id,user_id,name,description,format,language,niche,aspect_ratio,status,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,'active',?,?)`,
  ).run(id, req.user!.id, `${project.name} (copy)`, project.description, project.format, project.language, project.niche, project.aspect_ratio, now(), now());
  const scripts = db.prepare('SELECT * FROM scripts WHERE project_id = ?').all(project.id) as any[];
  for (const s of scripts) {
    db.prepare(
      `INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,dna_collection_id,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(uid('scr'), id, req.user!.id, s.title, s.content, s.language, s.format, s.target_type, s.target_count, s.actual_count, s.count_pass, s.correction_rounds, s.score, s.score_report, s.version, s.dna_collection_id, now(), now());
  }
  return res.status(201).json({ project: db.prepare('SELECT * FROM projects WHERE id = ?').get(id) });
});

/* ------------------------------ script studio ------------------------------ */

const COUNT_POLICY = `Words: a maximal run of letters/digits, optionally joined by an apostrophe (don't) or hyphen (well-known); surrounding punctuation is excluded; numbers count once; emoji are not words. Characters: Unicode code points with all whitespace removed. Measured by code, never by the model.`;

projectsRouter.post('/projects/:projectId/scripts/generate', requireVerifiedEmail, async (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    topic: z.string().trim().min(2).max(300),
    niche: z.string().max(80).optional().default(''),
    audience: z.string().max(120).optional().default(''),
    format: z.enum(['short', 'long']).optional().default('short'),
    language: z.enum(['en', 'hi', 'hinglish']).optional().default('en'),
    targetType: z.enum(['words', 'characters']).default('words'),
    targetCount: z.number().int().min(10).max(20000),
    tone: z.string().max(80).optional().default(''),
    cta: z.string().max(160).optional().default(''),
    direction: z.string().max(600).optional().default(''),
    facts: z.string().max(600).optional().default(''),
    dnaCollectionId: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid generation input' });
  const input = parsed.data;

  let dnaProfile: string | undefined;
  if (input.dnaCollectionId) {
    const coll = ownedOr404(db.prepare('SELECT * FROM dna_collections WHERE id = ?').get(input.dnaCollectionId) as any, req.user!.id);
    if (!coll) return res.status(404).json({ error: 'DNA collection not found' });
    const findings = db.prepare("SELECT technique,label FROM dna_findings WHERE collection_id = ? AND status != 'rejected'").all(coll.id) as any[];
    dnaProfile = findings.map((f) => `${f.technique} (${f.label})`).join('; ');
  }

  const rounds: { round: number; actual: number; provider: string; note: string }[] = [];
  let draft = await generateDraft({ ...input, target: input.targetCount, dnaProfile });
  let measure = measureAgainstTarget(draft.text, input.targetType, input.targetCount);
  rounds.push({ round: 0, actual: measure.actual, provider: draft.provider, note: 'Initial draft' });

  // deterministic verification loop, hard-capped at three correction rounds
  let round = 0;
  while (!measure.pass && round < 3) {
    round++;
    const corrected = await requestCorrection({
      script: draft.text, targetType: input.targetType, target: input.targetCount, actual: measure.actual, language: input.language, round,
    });
    draft = corrected;
    measure = measureAgainstTarget(draft.text, input.targetType, input.targetCount);
    rounds.push({ round, actual: measure.actual, provider: corrected.provider, note: measure.pass ? 'Corrected to exact target' : 'Still off target' });
  }

  const report = scoreScript(draft.text, { language: input.language, format: input.format });
  const id = uid('scr');
  const title = input.topic.slice(0, 100);
  db.prepare(
    `INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,dna_collection_id,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, project.id, req.user!.id, title, draft.text, input.language, input.format, input.targetType, input.targetCount,
    measure.actual, measure.pass ? 1 : 0, round, report.overall, JSON.stringify(report), 1, input.dnaCollectionId ?? null, now(), now());
  touchProject(project.id);
  trackUsage(req.user!.id, 'script_generation', 1, 'generation', 0.002, { provider: draft.provider });

  const script = db.prepare('SELECT * FROM scripts WHERE id = ?').get(id);
  return res.status(201).json({
    script, rounds, measurement: measure, provider: activeProvider(),
    countPolicy: COUNT_POLICY,
    exact: measure.pass,
  });
});

projectsRouter.get('/scripts/:scriptId', (req, res) => {
  const script = scriptOwned(req.params.scriptId, req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  return res.json({ script });
});

projectsRouter.post('/scripts/:scriptId/validate-length', requireVerifiedEmail, (req, res) => {
  const script = scriptOwned(String(req.params.scriptId), req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  const measurement = measureAgainstTarget(script.content, script.target_type, script.target_count);
  db.prepare('UPDATE scripts SET actual_count = ?, count_pass = ?, updated_at = ? WHERE id = ?').run(measurement.actual, measurement.pass ? 1 : 0, now(), script.id);
  return res.json({ measurement, countPolicy: COUNT_POLICY });
});

projectsRouter.post('/scripts/:scriptId/score', requireVerifiedEmail, (req, res) => {
  const script = scriptOwned(String(req.params.scriptId), req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  const report = scoreScript(script.content, { language: script.language, format: script.format });
  db.prepare('UPDATE scripts SET score = ?, score_report = ?, updated_at = ? WHERE id = ?').run(report.overall, JSON.stringify(report), now(), script.id);
  return res.json({ report });
});

projectsRouter.patch('/scripts/:scriptId', requireVerifiedEmail, (req, res) => {
  const script = scriptOwned(String(req.params.scriptId), req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  const parsed = z.object({ content: z.string().max(60000).optional(), title: z.string().max(140).optional(), targetCount: z.number().int().min(10).max(20000).optional() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid script fields' });
  const content = parsed.data.content ?? script.content;
  const targetCount = parsed.data.targetCount ?? script.target_count;
  const measurement = measureAgainstTarget(content, script.target_type, targetCount);
  db.prepare('UPDATE scripts SET content = ?, title = ?, target_count = ?, actual_count = ?, count_pass = ?, updated_at = ? WHERE id = ?')
    .run(content, parsed.data.title ?? script.title, targetCount, measurement.actual, measurement.pass ? 1 : 0, now(), script.id);
  touchProject(script.project_id);
  return res.json({ script: db.prepare('SELECT * FROM scripts WHERE id = ?').get(script.id), measurement });
});

projectsRouter.post('/scripts/:scriptId/revise', requireVerifiedEmail, (req, res) => {
  const script = scriptOwned(String(req.params.scriptId), req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  const parsed = z.object({ content: z.string().max(60000).optional(), reason: z.string().max(200).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid revision' });
  const content = parsed.data.content ?? script.content;
  const maxVersion = (db.prepare('SELECT MAX(version) v FROM scripts WHERE project_id = ? AND title = ?').get(script.project_id, script.title) as any)?.v ?? script.version;
  const measurement = measureAgainstTarget(content, script.target_type, script.target_count);
  const report = scoreScript(content, { language: script.language, format: script.format });
  const id = uid('scr');
  db.prepare(
    `INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,parent_id,dna_collection_id,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, script.project_id, req.user!.id, script.title, content, script.language, script.format, script.target_type, script.target_count,
    measurement.actual, measurement.pass ? 1 : 0, script.correction_rounds, report.overall, JSON.stringify(report), maxVersion + 1, script.id, script.dna_collection_id, now(), now());
  return res.status(201).json({ script: db.prepare('SELECT * FROM scripts WHERE id = ?').get(id), measurement });
});

projectsRouter.get('/scripts/:scriptId/versions', (req, res) => {
  const script = scriptOwned(req.params.scriptId, req.user!.id);
  if (!script) return res.status(404).json({ error: 'Script not found' });
  const rows = db.prepare('SELECT id,version,actual_count,count_pass,score,created_at,content FROM scripts WHERE project_id = ? AND title = ? ORDER BY version DESC')
    .all(script.project_id, script.title);
  return res.json({ versions: rows });
});

/* ------------------------------- project assets ------------------------------- */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024, files: 1 },
});

function requireUploadsEnabled(_req: Request, res: Response, next: NextFunction) {
  if (getSetting('uploadsEnabled', 'true') === 'false') {
    return res.status(503).json({ error: 'Uploads are temporarily disabled by an administrator' });
  }
  return next();
}

const KIND_MIME: Record<string, string[]> = {
  voiceover: ['audio/mpeg', 'audio/wav'],
  reference_video: ['video/mp4', 'video/webm', 'video/quicktime'],
  reference_image: ['image/jpeg', 'image/png', 'image/webp'],
};

projectsRouter.post('/projects/:projectId/assets', requireVerifiedEmail, requireUploadsEnabled, upload.single('file'), async (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!req.file) return res.status(400).json({ error: 'No file received' });
  const kind = String(req.body?.kind ?? '');
  const allowed = KIND_MIME[kind];
  if (!allowed) return res.status(400).json({ error: 'Unknown asset kind' });

  // signature-based detection, not extension or declared MIME
  const detected = sniffMime(req.file.buffer.subarray(0, 64));
  if (!detected || !allowed.includes(detected)) {
    return res.status(415).json({ error: `File content does not match an allowed ${kind.replace('_', ' ')} format (detected: ${detected ?? 'unknown'})` });
  }

  // Signature checks alone do not prove that an audio/video container is readable
  // or contains the stream claimed by its kind. Do not persist uninspected media as ready.
  if (kind !== 'reference_image' && !HAS_FFMPEG) {
    return res.status(503).json({ error: 'Media inspection is unavailable; audio and video uploads are temporarily disabled' });
  }

  const id = uid('ast');
  const safeName = `${id}-${(req.file.originalname || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)}`;
  const relKey = path.join('storage', 'assets', safeName);
  const abs = path.resolve(process.cwd(), relKey);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, req.file.buffer);
  const checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

  let duration: number | null = null;
  let width: number | null = null;
  let height: number | null = null;
  if (kind !== 'reference_image') {
    try {
      const probe = await probeMedia(abs);
      if (!Number.isFinite(probe.duration) || probe.duration <= 0) {
        fs.rmSync(abs, { force: true });
        return res.status(422).json({ error: 'Media file could not be decoded or has no valid duration' });
      }
      duration = probe.duration || null;
      width = probe.width || null;
      height = probe.height || null;
      if (kind === 'reference_video' && (!probe.hasVideo || probe.width <= 0 || probe.height <= 0)) {
        fs.rmSync(abs, { force: true });
        return res.status(422).json({ error: 'No valid video stream found in that file' });
      }
      if (kind === 'reference_video' && probe.duration > 300) {
        fs.rmSync(abs, { force: true });
        return res.status(422).json({ error: 'Reference videos are limited to 5 minutes in the beta' });
      }
      if (kind === 'voiceover' && (!probe.hasAudio || probe.hasVideo)) {
        fs.rmSync(abs, { force: true });
        return res.status(422).json({ error: 'Voiceover must contain a valid audio stream and no video stream' });
      }
    } catch {
      fs.rmSync(abs, { force: true });
      return res.status(422).json({ error: 'Media file could not be inspected' });
    }
  }

  db.prepare(
    `INSERT INTO project_assets (id,project_id,user_id,kind,filename,original_name,mime,detected_mime,size,duration,width,height,checksum,storage_key,status,meta,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'ready','{}',?)`,
  ).run(id, project.id, req.user!.id, kind, safeName, req.file.originalname, req.file.mimetype, detected, req.file.size,
    duration, width, height, checksum, relKey, now());
  trackUsage(req.user!.id, 'storage', req.file.size, 'bytes', 0, { assetId: id });
  touchProject(project.id);
  const row = db.prepare('SELECT * FROM project_assets WHERE id = ?').get(id);
  return res.status(201).json({ asset: row });
});

projectsRouter.delete('/assets/:assetId', requireVerifiedEmail, (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(String(req.params.assetId)) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  fs.rmSync(path.resolve(process.cwd(), asset.storage_key), { force: true });
  db.prepare('DELETE FROM project_assets WHERE id = ?').run(asset.id);
  return res.json({ ok: true });
});

projectsRouter.get('/assets/:assetId/file', (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(req.params.assetId) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  const abs = path.resolve(process.cwd(), asset.storage_key);
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'Asset file missing from storage' });
  res.setHeader('Content-Type', asset.detected_mime);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('Content-Disposition', `inline; filename="${asset.original_name.replace(/[^\w.-]/g, '_')}"`);
  return fs.createReadStream(abs).pipe(res);
});
