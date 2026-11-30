import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, now, uid, STORAGE_DIR, logAudit, getSetting } from '../db.ts';
import { requireAuth, requireAdmin, ownedOr404 } from '../lib/auth.ts';
import { inspectZip, readZipTextEntries, classifyCapabilities } from '../lib/zip.ts';
import { sniffMime } from '../lib/media.ts';
import { hasIsolatedStyleVerification } from '../lib/style-verification.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../lib/render-capability.ts';

export const stylesRouter = Router();

function safeJson(val: any, fallback: any = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return val;
}

function toPublicStyle(row: any) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    description: row.description,
    capabilities: safeJson(row.capabilities, []),
    ratios: safeJson(row.ratios, []),
    resolutions: safeJson(row.resolutions, []),
    hasThumbnail: Boolean(row.thumbnail),
    hasExamplePreview: Boolean(row.example_video_key),
    example_status: row.example_status,
    status: row.status,
    version: row.version,
    tags: safeJson(row.tags, []),
    qa_report: safeJson(row.qa_report, null),
    published_at: row.published_at,
  };
}

/* ------------------------------ public library ------------------------------ */

stylesRouter.get('/animation-styles', requireAuth, (req, res) => {
  const isAdmin = req.user!.role === 'admin' && req.query.all === '1';
  const rows = isAdmin
    ? db.prepare('SELECT * FROM animation_styles ORDER BY updated_at DESC').all()
    : (db.prepare("SELECT * FROM animation_styles WHERE UPPER(status) = 'PUBLISHED' ORDER BY name").all() as any[])
      .filter((row) => hasIsolatedStyleVerification(row.id));
  return res.json({
    styles: isAdmin ? (rows as any[]).map(parseStyle) : (rows as any[]).map(toPublicStyle),
  });
});

stylesRouter.get('/animation-styles/:styleId', requireAuth, (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.styleId) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });
  const isAdmin = req.user!.role === 'admin';
  const isPub = String(s.status || '').toUpperCase() === 'PUBLISHED';
  if ((!isAdmin && !isPub) || (!isAdmin && !hasIsolatedStyleVerification(s.id))) return res.status(404).json({ error: 'Style not found' });
  return res.json({ style: isAdmin ? parseStyle(s) : toPublicStyle(s) });
});

/** Example MP4: an admin-uploaded preview or a verified test render. Never a renderer. */
stylesRouter.get('/animation-styles/:styleId/example', requireAuth, (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.styleId) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });
  const isPub = String(s.status || '').toUpperCase() === 'PUBLISHED';
  if (req.user!.role !== 'admin' && (!isPub || !hasIsolatedStyleVerification(s.id))) return res.status(404).json({ error: 'Style not found' });
  if (!s.example_video_key) return res.status(404).json({ error: 'No example preview for this style yet' });
  const abs = path.resolve(process.cwd(), s.example_video_key);
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'Example preview file missing' });
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Cache-Control', 'private, max-age=600');
  return fs.createReadStream(abs).pipe(res);
});

stylesRouter.get('/animation-styles/:styleId/thumbnail', requireAuth, (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.styleId) as any;
  if (!s || !s.thumbnail) return res.status(404).json({ error: 'No thumbnail' });
  const isPub = String(s.status || '').toUpperCase() === 'PUBLISHED';
  if (req.user!.role !== 'admin' && (!isPub || !hasIsolatedStyleVerification(s.id))) return res.status(404).json({ error: 'No thumbnail' });
  const abs = path.resolve(process.cwd(), s.thumbnail);
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'Thumbnail missing' });
  const imageType = path.extname(abs).toLowerCase() === '.png' ? 'image/png'
    : path.extname(abs).toLowerCase() === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', imageType);
  return fs.createReadStream(abs).pipe(res);
});

/* ---------------------------------- admin ---------------------------------- */

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 80 * 1024 * 1024, files: 1 } });

const parseStyle = (s: any) => s && ({
  ...s,
  capabilities: safeJson(s.capabilities, []),
  ratios: safeJson(s.ratios, []),
  resolutions: safeJson(s.resolutions, []),
  tags: safeJson(s.tags, []),
  evidence: safeJson(s.evidence, []),
  qa_report: safeJson(s.qa_report, null),
});

adminRouter.get('/overview', (_req, res) => {
  const counts = {
    users: (db.prepare('SELECT COUNT(*) c FROM users').get() as any).c,
    projects: (db.prepare('SELECT COUNT(*) c FROM projects').get() as any).c,
    styles: (db.prepare('SELECT COUNT(*) c FROM animation_styles').get() as any).c,
    published: (db.prepare("SELECT COUNT(*) c FROM animation_styles WHERE UPPER(status)='PUBLISHED'").get() as any).c,
    packages: (db.prepare('SELECT COUNT(*) c FROM packages').get() as any).c,
    jobs: (db.prepare('SELECT COUNT(*) c FROM render_jobs').get() as any).c,
    failedJobs: (db.prepare("SELECT COUNT(*) c FROM render_jobs WHERE status='failed'").get() as any).c,
    renderMinutes: (db.prepare("SELECT COALESCE(SUM(quantity),0) s FROM usage_records WHERE kind='render_minutes'").get() as any).s,
  };
  const recent = db.prepare('SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 8').all();
  const audit = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 12').all();
  return res.json({ counts, recentJobs: recent, audit });
});

adminRouter.get('/users', (_req, res) => {
  const rows = db.prepare(
    `SELECT u.id,u.email,u.display_name,u.role,u.status,u.plan,u.mfa_enabled,u.created_at,u.last_login_at,
      (SELECT COUNT(*) FROM projects p WHERE p.user_id=u.id) projects,
      (SELECT COUNT(*) FROM render_jobs j WHERE j.user_id=u.id) jobs
     FROM users u ORDER BY u.created_at DESC`,
  ).all();
  return res.json({ users: rows });
});

adminRouter.post('/users/:id/suspend', (req, res) => {
  const u = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id) as any;
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.role === 'admin') return res.status(400).json({ error: 'Refusing to suspend an administrator' });
  const suspend = req.body?.suspend !== false;
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(suspend ? 'suspended' : 'active', u.id);
  if (suspend) db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ?').run(now(), u.id);
  logAudit(req.user!.id, req.user!.email, suspend ? 'admin.user_suspended' : 'admin.user_restored', 'user', u.id);
  return res.json({ ok: true });
});

adminRouter.get('/audit-logs', (req, res) => {
  const limit = Math.min(200, Number(req.query.limit ?? 60));
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  return res.json({ logs: rows });
});

adminRouter.get('/import-jobs', (_req, res) => {
  const rows = db.prepare('SELECT id,kind,name,version,sha256,size,status,created_at FROM packages ORDER BY created_at DESC').all();
  return res.json({ packages: rows });
});

adminRouter.get('/capabilities', (_req, res) => {
  const rows = db.prepare('SELECT id,name,kind,version,capabilities,status FROM packages').all() as any[];
  return res.json({
    capabilities: rows.map((r) => ({ packageId: r.id, name: r.name, kind: r.kind, version: r.version, status: r.status, capabilities: safeJson(r.capabilities, []) })),
  });
});

/* ------------------------------ package import ------------------------------ */

adminRouter.post('/packages/import', (req, res, next) => {
  if (getSetting('uploadsEnabled', 'true') === 'false') return res.status(503).json({ error: 'Uploads are temporarily disabled by an administrator' });
  return next();
}, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No archive received' });
  const kind = req.body?.kind === 'setup' ? 'setup' : 'skill';
  const inspection = inspectZip(req.file.buffer);
  logAudit(req.user!.id, req.user!.email, 'admin.package_import_attempt', kind, undefined, {
    ok: inspection.ok, errors: inspection.errors, sha256: inspection.sha256, filename: req.file.originalname,
  });
  if (!inspection.ok) {
    return res.status(422).json({ error: 'Archive rejected by static inspection', inspection });
  }
  const id = uid('pkg');
  const safeName = `${id}-${(req.file.originalname || 'package.zip').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)}`;
  const relKey = path.join('storage', 'assets', 'packages', safeName);
  const abs = path.resolve(process.cwd(), relKey);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, req.file.buffer);
  const name = (req.body?.name as string)?.trim() || req.file.originalname.replace(/\.zip$/i, '');
  db.prepare(
    `INSERT INTO packages (id,uploaded_by,kind,name,version,storage_key,sha256,size,status,inventory,capabilities,report,created_at)
     VALUES (?,?,?,?,?,?,?,?,'imported',?,?,?,?)`,
  ).run(id, req.user!.id, kind, name.slice(0, 140), String(req.body?.version ?? '0.1.0').slice(0, 30), relKey,
    inspection.sha256, req.file.size, JSON.stringify({ counts: inspection.counts, extensions: inspection.extensions, entries: inspection.entries.slice(0, 120), compiled: { uncompressedBytes: inspection.uncompressedBytes, ratio: inspection.compressionRatio } }),
    JSON.stringify([]), JSON.stringify({ warnings: inspection.warnings }), now());
  logAudit(req.user!.id, req.user!.email, 'admin.package_imported', kind, id, { sha256: inspection.sha256 });
  return res.status(201).json({ package: db.prepare('SELECT * FROM packages WHERE id = ?').get(id), inspection });
});

/** Static inspection only. No package code is extracted or executed here. */
adminRouter.post('/packages/:id/inspect', (req, res) => {
  const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(req.params.id) as any;
  if (!pkg) return res.status(404).json({ error: 'Package not found' });
  const packageRoot = path.resolve(process.cwd(), 'storage', 'assets', 'packages');
  const abs = path.resolve(process.cwd(), pkg.storage_key);
  const relative = path.relative(packageRoot, abs);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return res.status(422).json({ error: 'Package storage path is invalid' });
  if (!fs.existsSync(abs)) return res.status(410).json({ error: 'Package archive is missing from storage' });
  const archive = fs.readFileSync(abs);
  const sha256 = crypto.createHash('sha256').update(archive).digest('hex');
  if (sha256 !== pkg.sha256) return res.status(409).json({ error: 'Stored package hash changed; inspection was refused' });
  const inspection = inspectZip(archive);
  if (!inspection.ok) return res.status(422).json({ error: 'Stored package no longer passes archive inspection', inspection });
  const textRead = readZipTextEntries(archive);
  const names: string[] = inspection.entries.map((entry) => entry.name);
  const docsText = textRead.documents.map((document) => document.text).join('\n');
  const skillManifest = textRead.documents.find((document) => /(^|\/)SKILL\.md$/i.test(document.name));
  const manifestBlock = skillManifest?.text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/m)?.[1] ?? '';
  const yamlScalar = (key: string) => {
    const value = manifestBlock.match(new RegExp(`^\\s*${key}\\s*:\\s*(.+?)\\s*$`, 'mi'))?.[1]?.trim();
    return value?.replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_match, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted) ?? null;
  };
  const manifest = skillManifest ? {
    name: (yamlScalar('name') ?? skillManifest.text.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? null)?.slice(0, 120) ?? null,
    description: yamlScalar('description')?.slice(0, 1000) ?? null,
    source: skillManifest.name,
  } : null;

  const has = (re: RegExp) => names.some((n) => re.test(n));
  const detected: Record<string, unknown> = {
    skillManifest: Boolean(skillManifest),
    readme: has(/(^|\/)readme(\.md)?$/i),
    packageJson: has(/(^|\/)package\.json$/i),
    lockfile: has(/(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i),
    requirements: has(/(^|\/)requirements\.txt$/i),
    bootstrap: has(/(bootstrap|setup|install)\.(sh|py|js|mjs)$/i),
    compositions: has(/compositions?\//i),
    remotion: names.some((n) => /remotion/i.test(n)),
    fonts: has(/fonts?\//i),
    templates: has(/templates?\//i),
    ffmpegRefs: has(/ffmpeg/i),
    pythonScripts: has(/\.py$/i),
    tsxSources: has(/\.tsx$/i),
    assets: has(/\.(png|jpg|jpeg|svg|webp|mp4)$/i),
    entryPoints: names.filter((n) => /(^|\/)(index|main|render|plan|bootstrap)\.(ts|tsx|js|mjs|py)$/i.test(n)).slice(0, 12),
  };

  const capabilities = classifyCapabilities({
    docsText, fileNames: names, hasEntryPoint: Boolean((detected.entryPoints as string[]).length), kind: pkg.kind,
  });

  const report = {
    inspectedAt: now(),
    executionPolicy: 'static-only — no package code executed on the API server',
    detected,
    manifest,
    textInspection: {
      documentsRead: textRead.documents.map((document) => document.name),
      bytesRead: textRead.documents.reduce((total, document) => total + Buffer.byteLength(document.text), 0),
      warnings: textRead.warnings,
      execution: 'No archive content was extracted to disk or executed.',
    },
    missing: [
      detected.skillManifest ? null : 'No SKILL.md manifest',
      detected.lockfile ? null : 'No dependency lockfile (builds are not reproducible)',
      detected.requirements ? null : 'No Python requirements file',
      detected.entryPoints ? null : 'No recognisable entry point',
    ].filter(Boolean),
    licences: 'Not yet reviewed — dependency licence review is required before publication',
    warnings: safeJson(pkg.report, {}).warnings ?? [],
  };

  db.prepare("UPDATE packages SET status = 'inspected', capabilities = ?, report = ? WHERE id = ?").run(JSON.stringify(capabilities), JSON.stringify(report), pkg.id);
  logAudit(req.user!.id, req.user!.email, 'admin.package_inspected', pkg.kind, pkg.id, { capabilityCount: capabilities.length });
  return res.json({ package: db.prepare('SELECT * FROM packages WHERE id = ?').get(pkg.id), report, capabilities });
});

/** Uploaded package execution is unavailable until a dedicated sandbox runner exists. */
adminRouter.post('/packages/:id/test', (_req, res) => {
  return res.status(503).json({ error: 'Package testing is unavailable: no isolated runner is configured. The uploaded package has not been executed.' });
});

/* ------------------------------ style drafts ------------------------------ */

adminRouter.post('/styles/generate-drafts', (req, res) => {
  const packageIds = z.array(z.string()).parse(req.body?.packageIds ?? []);
  const created: any[] = [];
  for (const pid of packageIds) {
    const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(pid) as any;
    if (!pkg) continue;
    const caps = safeJson(pkg.capabilities, []) as { name: string; status: string; evidence: string[] }[];
    for (const cap of caps) {
      if (cap.name === 'Unknown capability') continue;
      const slug = `${cap.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${uid().slice(0, 4)}`;
      const id = uid('sty');
      const description = `Draft generated from ${pkg.name}. ${cap.status === 'DOCUMENTED' ? 'Documentation only — no implementation evidence.' : 'Implementation evidence found; verification pending.'}`;
      db.prepare(
        `INSERT INTO animation_styles (id,name,slug,category,description,setup_package_id,skill_package_id,capabilities,ratios,resolutions,example_status,status,version,evidence,tags,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,'placeholder','needs_review',1,?,'[]',?,?)`,
      ).run(
        id, `${cap.name} (draft)`, slug, cap.name, description,
        pkg.kind === 'setup' ? pkg.id : null,
        pkg.kind === 'skill' ? pkg.id : null,
        JSON.stringify([{ name: cap.name, status: cap.status, evidence: cap.evidence }]),
        '["9:16"]', '[]',
        JSON.stringify(cap.evidence), now(), now(),
      );
      created.push(db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(id));
    }
  }
  logAudit(req.user!.id, req.user!.email, 'admin.style_drafts_generated', 'style', undefined, { count: created.length });
  return res.status(201).json({ styles: created.map(parseStyle) });
});

adminRouter.patch('/styles/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.id) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.string().max(80).optional(),
    description: z.string().max(1200).optional(),
    ratios: z.array(z.string()).optional(),
    resolutions: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    status: z.enum(['draft', 'analyzing', 'needs_review', 'testing', 'disabled', 'archived']).optional(),
    engineMapping: z.object({ engine: z.string().max(120), setupPackageId: z.string().nullable().optional(), skillPackageId: z.string().nullable().optional() }).optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid style fields' });
  const d = parsed.data;
  if (d.name) db.prepare('UPDATE animation_styles SET name = ? WHERE id = ?').run(d.name, s.id);
  if (d.category) db.prepare('UPDATE animation_styles SET category = ? WHERE id = ?').run(d.category, s.id);
  if (d.description !== undefined) db.prepare('UPDATE animation_styles SET description = ? WHERE id = ?').run(d.description, s.id);
  if (d.ratios) db.prepare('UPDATE animation_styles SET ratios = ? WHERE id = ?').run(JSON.stringify(d.ratios), s.id);
  if (d.resolutions) db.prepare('UPDATE animation_styles SET resolutions = ? WHERE id = ?').run(JSON.stringify(d.resolutions), s.id);
  if (d.tags) db.prepare('UPDATE animation_styles SET tags = ? WHERE id = ?').run(JSON.stringify(d.tags), s.id);
  if (d.status) db.prepare('UPDATE animation_styles SET status = ? WHERE id = ?').run(d.status, s.id);
  if (d.engineMapping) {
    db.prepare('UPDATE animation_styles SET setup_package_id = ?, skill_package_id = ? WHERE id = ?')
      .run(d.engineMapping.setupPackageId ?? null, d.engineMapping.skillPackageId ?? null, s.id);
  }
  db.prepare('UPDATE animation_styles SET updated_at = ? WHERE id = ?').run(now(), s.id);
  logAudit(req.user!.id, req.user!.email, 'admin.style_updated', 'style', s.id, d);
  return res.json({ style: parseStyle(db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(s.id)) });
});

/** Style testing stays unavailable until isolated cloud verification exists. */
adminRouter.post('/styles/:id/test', (_req, res) => {
  if (!CLOUD_RENDER_WORKER_CONFIGURED) return res.status(503).json({ error: RENDERING_UNAVAILABLE_MESSAGE });
  if (getSetting('rendersEnabled', 'true') === 'false') return res.status(503).json({ error: 'Render processing is temporarily paused by an administrator' });
  return res.status(503).json({ error: 'Isolated style verification is not implemented.' });
});

/** Admin-uploaded example preview (MP4 + optional thumbnail). Preview only — never a renderer. */
adminRouter.post('/styles/:id/example', (req, res, next) => {
  if (getSetting('uploadsEnabled', 'true') === 'false') return res.status(503).json({ error: 'Uploads are temporarily disabled by an administrator' });
  return next();
}, upload.fields([{ name: 'video', maxCount: 1 }, { name: 'thumbnail', maxCount: 1 }]), (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.id) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const video = files?.video?.[0];
  const thumb = files?.thumbnail?.[0];
  if (!video && !thumb) return res.status(400).json({ error: 'Attach a video or thumbnail' });
  const dir = path.join(STORAGE_DIR, 'styles');
  fs.mkdirSync(dir, { recursive: true });
  if (video) {
    const detected = sniffMime(video.buffer.subarray(0, 64));
    if (detected !== 'video/mp4') return res.status(415).json({ error: 'Example preview must be a real MP4 file' });
    const key = path.join('storage', 'styles', `${s.id}-uploaded.mp4`);
    fs.writeFileSync(path.resolve(process.cwd(), key), video.buffer);
    db.prepare("UPDATE animation_styles SET example_video_key = ?, example_status = 'uploaded', updated_at = ? WHERE id = ?").run(key, now(), s.id);
  }
  if (thumb) {
    const detected = sniffMime(thumb.buffer.subarray(0, 64));
    if (!detected || !['image/png', 'image/jpeg', 'image/webp'].includes(detected)) return res.status(415).json({ error: 'Thumbnail must be a PNG, JPEG or WebP image' });
    const ext = detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
    const key = path.join('storage', 'styles', `${s.id}-thumb${ext}`);
    fs.writeFileSync(path.resolve(process.cwd(), key), thumb.buffer);
    db.prepare('UPDATE animation_styles SET thumbnail = ?, updated_at = ? WHERE id = ?').run(key, now(), s.id);
  }
  logAudit(req.user!.id, req.user!.email, 'admin.style_example_uploaded', 'style', s.id, { video: Boolean(video), thumbnail: Boolean(thumb) });
  return res.json({ style: parseStyle(db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(s.id)) });
});

adminRouter.post('/styles/:id/:action', (req, res) => {
  const s = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(req.params.id) as any;
  if (!s) return res.status(404).json({ error: 'Style not found' });
  const allowed = ['publish', 'unpublish', 'disable', 'archive'] as const;
  const action = String((req.params as any).action) as (typeof allowed)[number];
  if (!allowed.includes(action)) return res.status(404).json({ error: 'Unknown style action' });
  // A published style must be retested before it can be published again.
  // The existing test endpoint is still bound to the bundled reference engine,
  // so this transition deliberately returns to review rather than asserting VERIFIED.
  const map = { publish: 'PUBLISHED', unpublish: 'needs_review', disable: 'disabled', archive: 'archived' } as const;
  if (action === 'publish') {
    const blockers: string[] = [];
    if (String(s.status || '').toUpperCase() !== 'VERIFIED') blockers.push(`Style must be verified first (current: ${s.status})`);
    if (!hasIsolatedStyleVerification(s.id)) blockers.push('A passing isolated style test with recorded OS/network sandbox evidence is required');
    if (!s.verified_at || !s.verified_package_hash || !s.verified_adapter_hash) blockers.push('Verified attestation hashes are required before publishing');
    if (!s.example_video_key) blockers.push('A verified test render or admin-uploaded example MP4 is required');
    if (!safeJson(s.ratios, []).length) blockers.push('At least one supported ratio is required');
    if (blockers.length) return res.status(409).json({ error: 'Publication blocked', blockers });
  }
  const nextStatus = map[action];
  if (action === 'publish') {
    db.prepare('SELECT transition_style_status(?, ?, ?, ?, ?)').get(
      s.id,
      'PUBLISHED',
      req.user!.id,
      req.user!.email,
      'Admin published verified style',
    );
  } else {
    db.prepare('UPDATE animation_styles SET status = ?, published = FALSE, updated_at = ? WHERE id = ?')
      .run(nextStatus, now(), s.id);
    logAudit(req.user!.id, req.user!.email, `admin.style_${action}`, 'style', s.id, { from: s.status, to: nextStatus });
  }
  return res.json({ style: parseStyle(db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(s.id)) });
});

/* ------------------------------- kill switches ------------------------------- */

adminRouter.get('/settings', (_req, res) => {
  const rows = db.prepare('SELECT * FROM settings').all() as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return res.json({
    settings: {
      uploadsEnabled: map.uploadsEnabled !== 'false',
      rendersEnabled: CLOUD_RENDER_WORKER_CONFIGURED && map.rendersEnabled !== 'false',
    },
  });
});

adminRouter.patch('/settings', (req, res) => {
  const parsed = z.object({
    uploadsEnabled: z.boolean().optional(),
    rendersEnabled: z.boolean().optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid settings' });
  if (parsed.data.rendersEnabled === true && !CLOUD_RENDER_WORKER_CONFIGURED) {
    return res.status(409).json({ error: RENDERING_UNAVAILABLE_MESSAGE });
  }
  for (const [k, v] of Object.entries(parsed.data)) {
    db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));
  }
  logAudit(req.user!.id, req.user!.email, 'admin.settings_updated', 'settings', undefined, parsed.data);
  return res.json({ ok: true });
});
