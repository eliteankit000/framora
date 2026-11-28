import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, now, uid, logAudit, STORAGE_DIR, getSetting } from '../db.ts';
import { requireAuth, requireAdmin } from '../lib/auth.ts';
import { processSkillPackage, safeUnpackZip, SKILL_LIMITS } from '../lib/skill-analyzer.ts';

export const adminSkillsRouter = Router();

// Protect ALL routes in this router with requireAuth AND requireAdmin
adminSkillsRouter.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: SKILL_LIMITS.maxArchiveSize, files: 1 },
});

function requireUploadsEnabled(_req: Request, res: Response, next: NextFunction) {
  if (getSetting('uploadsEnabled', 'true') === 'false') {
    return res.status(503).json({ error: 'Uploads are temporarily disabled by an administrator' });
  }
  return next();
}

function parseStyleRow(s: any) {
  if (!s) return null;
  let thumb = s.thumbnail;
  if (thumb && !thumb.startsWith('<svg')) {
    const abs = path.resolve(process.cwd(), thumb);
    if (fs.existsSync(abs)) {
      try {
        thumb = fs.readFileSync(abs, 'utf8');
      } catch {
        // keep path if read fails
      }
    }
  }
  return {
    ...s,
    thumbnail: thumb,
    capabilities: typeof s.capabilities === 'string' ? JSON.parse(s.capabilities || '[]') : s.capabilities,
    ratios: typeof s.ratios === 'string' ? JSON.parse(s.ratios || '[]') : s.ratios,
    resolutions: typeof s.resolutions === 'string' ? JSON.parse(s.resolutions || '[]') : s.resolutions,
    evidence: typeof s.evidence === 'string' ? JSON.parse(s.evidence || '[]') : s.evidence,
    tags: typeof s.tags === 'string' ? JSON.parse(s.tags || '[]') : s.tags,
    limits: typeof s.limits === 'string' ? JSON.parse(s.limits || '[]') : s.limits,
    dependencies: typeof s.dependencies === 'string' ? JSON.parse(s.dependencies || '[]') : s.dependencies,
    discarded_evidence: typeof s.discarded_evidence === 'string' ? JSON.parse(s.discarded_evidence || '[]') : s.discarded_evidence,
    qa_report: typeof s.qa_report === 'string' ? JSON.parse(s.qa_report || 'null') : s.qa_report,
  };
}

function parseSkillRow(sk: any) {
  if (!sk) return null;
  return {
    ...sk,
    inventory: typeof sk.inventory === 'string' ? JSON.parse(sk.inventory || '[]') : sk.inventory,
    warnings: typeof sk.warnings === 'string' ? JSON.parse(sk.warnings || '[]') : sk.warnings,
    report: typeof sk.report === 'string' ? JSON.parse(sk.report || '{}') : sk.report,
  };
}

/* ------------------------------- Skill Endpoints ------------------------------- */

// 1. Upload Skill Package (.zip)
adminSkillsRouter.post('/skills/upload', requireUploadsEnabled, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No skill package archive received (.zip required)' });
  }

  const checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

  // Safe static inspection upfront before storage
  const inspection = safeUnpackZip(req.file.buffer);
  if (!inspection.ok) {
    logAudit(req.user!.id, req.user!.email, 'admin.skill_upload_rejected', 'skill', undefined, {
      errors: inspection.errors,
      checksum,
    });
    return res.status(400).json({
      error: `Invalid or unsafe animation skill archive: ${inspection.errors.join('; ')}`,
      errors: inspection.errors,
    });
  }

  // Check for duplicate pack with identical checksum
  const existing = db.prepare('SELECT id, name, version, status FROM animation_skills WHERE checksum = ? AND deleted_at IS NULL').get(checksum) as any;
  if (existing) {
    return res.status(409).json({
      error: `An identical animation pack ("${existing.name}") already exists in the library.`,
      existingSkillId: existing.id,
    });
  }

  const skillId = uid('skl');
  const assetId = uid('ast');
  const originalName = req.file.originalname || 'skill-package.zip';
  const safeFilename = `${skillId}-${originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)}`;
  const relKey = path.join('storage', 'assets', 'packages', safeFilename);
  const absPath = path.resolve(process.cwd(), relKey);

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, req.file.buffer);

  const timestamp = now();

  // Create project_assets record of kind 'skill_package'
  db.prepare(`
    INSERT INTO project_assets (
      id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at
    ) VALUES (?, ?, 'skill_package', ?, ?, 'application/zip', 'application/zip', ?, ?, ?, 'ready', ?)
  `).run(
    assetId,
    req.user!.id,
    safeFilename,
    originalName,
    req.file.size,
    checksum,
    relKey,
    timestamp
  );

  const skillName = (req.body?.name as string)?.trim() || originalName.replace(/\.zip$/i, '');
  const version = (req.body?.version as string)?.trim() || '1.0.0';

  db.prepare(`
    INSERT INTO animation_skills (
      id, name, description, version, asset_id, storage_key, checksum, size,
      status, progress, status_message, uploaded_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', 10, 'Package uploaded. Preparing analysis...', ?, ?, ?)
  `).run(
    skillId,
    skillName,
    '',
    version,
    assetId,
    relKey,
    checksum,
    req.file.size,
    req.user!.id,
    timestamp,
    timestamp
  );

  logAudit(req.user!.id, req.user!.email, 'admin.skill_upload', 'skill', skillId, {
    checksum,
    filename: originalName,
    size: req.file.size,
  });

  // Execute processing pipeline
  try {
    await processSkillPackage(skillId);
  } catch (err: any) {
    db.prepare("UPDATE animation_skills SET status = 'failed', status_message = ?, updated_at = ? WHERE id = ?")
      .run(err.message || 'Processing failed', now(), skillId);
  }

  const resultRow = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(skillId);
  const styles = (db.prepare('SELECT * FROM animation_styles WHERE skill_id = ? AND deleted_at IS NULL').all(skillId) as any[]).map(parseStyleRow);

  return res.status(201).json({
    skill: parseSkillRow(resultRow),
    styles,
  });
});

// 2. List Skills
adminSkillsRouter.get('/skills', (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit as string, 10) || 20, 1), 100);
  const cursor = (req.query.cursor as string) || null;
  const statusFilter = (req.query.status as string)?.trim() || null;
  const search = (req.query.q as string)?.trim() || null;

  const conditions: string[] = ['deleted_at IS NULL'];
  const params: any[] = [];

  if (statusFilter && statusFilter !== 'all') {
    conditions.push('status = ?');
    params.push(statusFilter);
  }

  if (search) {
    conditions.push('(name LIKE ? OR description LIKE ?)');
    const p = `%${search}%`;
    params.push(p, p);
  }

  if (cursor) {
    conditions.push('created_at < ?');
    params.push(cursor);
  }

  const query = `
    SELECT s.*,
      (SELECT COUNT(*) FROM animation_styles st WHERE st.skill_id = s.id AND st.deleted_at IS NULL) as style_count
    FROM animation_skills s
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC, id DESC
    LIMIT ?
  `;

  const rows = db.prepare(query).all(...params, limit + 1) as any[];
  const hasMore = rows.length > limit;
  const items = (hasMore ? rows.slice(0, limit) : rows).map(parseSkillRow);
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].created_at : null;

  const countQuery = `SELECT COUNT(*) as c FROM animation_skills WHERE ${conditions.slice(0, cursor ? -1 : undefined).join(' AND ')}`;
  const totalCount = (db.prepare(countQuery).get(...params.slice(0, cursor ? -1 : undefined)) as any)?.c ?? 0;

  return res.json({
    skills: items,
    nextCursor,
    totalCount,
  });
});

// 3. Get Skill Details
adminSkillsRouter.get('/skills/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(req.params.id) as any;
  if (!row || row.deleted_at) {
    return res.status(404).json({ error: 'Animation pack not found' });
  }

  const styles = (db.prepare('SELECT * FROM animation_styles WHERE skill_id = ? AND deleted_at IS NULL ORDER BY created_at ASC').all(row.id) as any[]).map(parseStyleRow);

  return res.json({
    skill: parseSkillRow(row),
    styles,
  });
});

// 4. Re-analyze Skill
adminSkillsRouter.post('/skills/:id/analyze', async (req, res) => {
  const row = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(req.params.id) as any;
  if (!row || row.deleted_at) {
    return res.status(404).json({ error: 'Animation pack not found' });
  }

  logAudit(req.user!.id, req.user!.email, 'admin.skill_reanalyzed', 'skill', row.id);

  try {
    await processSkillPackage(row.id);
  } catch (err: any) {
    db.prepare("UPDATE animation_skills SET status = 'failed', status_message = ?, updated_at = ? WHERE id = ?")
      .run(err.message || 'Re-analysis failed', now(), row.id);
  }

  const updated = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(row.id);
  const styles = (db.prepare('SELECT * FROM animation_styles WHERE skill_id = ? AND deleted_at IS NULL ORDER BY created_at ASC').all(row.id) as any[]).map(parseStyleRow);

  return res.json({
    skill: parseSkillRow(updated),
    styles,
  });
});

// 5. Delete Skill (Soft delete; blocked if any style is published)
adminSkillsRouter.delete('/skills/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(req.params.id) as any;
  if (!row || row.deleted_at) {
    return res.status(404).json({ error: 'Animation pack not found' });
  }

  // Block deletion if any style from this pack is published
  const publishedStyle = db.prepare("SELECT id, name FROM animation_styles WHERE skill_id = ? AND (status = 'PUBLISHED' OR status = 'published' OR published = TRUE) AND deleted_at IS NULL LIMIT 1").get(row.id) as any;
  if (publishedStyle) {
    return res.status(400).json({
      error: `Refusing to delete animation pack: the style "${publishedStyle.name}" from this pack is currently published in the creator catalog. Unpublish it first.`,
    });
  }

  const timestamp = now();
  db.prepare('UPDATE animation_skills SET deleted_at = ?, updated_at = ? WHERE id = ?').run(timestamp, timestamp, row.id);
  db.prepare('UPDATE animation_styles SET deleted_at = ?, updated_at = ? WHERE skill_id = ?').run(timestamp, timestamp, row.id);

  logAudit(req.user!.id, req.user!.email, 'admin.skill_delete', 'skill', row.id);

  return res.json({ ok: true, deleted: true });
});

// 6. Get Analysis Report
adminSkillsRouter.get('/skills/:id/report', (req, res) => {
  const row = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(req.params.id) as any;
  if (!row || row.deleted_at) {
    return res.status(404).json({ error: 'Animation pack not found' });
  }

  const report = typeof row.report === 'string' ? JSON.parse(row.report || '{}') : row.report;
  const warnings = typeof row.warnings === 'string' ? JSON.parse(row.warnings || '[]') : row.warnings;

  return res.json({
    report,
    warnings,
  });
});

// 7. Get Admin Discovered Styles
adminSkillsRouter.get('/styles', (req, res) => {
  const skillId = req.query.skillId as string;
  let query = 'SELECT * FROM animation_styles WHERE deleted_at IS NULL';
  const params: any[] = [];

  if (skillId) {
    query += ' AND skill_id = ?';
    params.push(skillId);
  }

  query += ' ORDER BY created_at DESC';
  const rows = db.prepare(query).all(...params) as any[];

  return res.json({
    styles: rows.map(parseStyleRow),
  });
});

adminSkillsRouter.get('/styles/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });

  return res.json({ style: parseStyleRow(s) });
});
