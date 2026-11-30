import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { db, now, uid, STORAGE_DIR, trackUsage } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { analyzeReferenceAsset, REFERENCE_DIMENSIONS, type DimensionKey, type ReferenceProfileJson } from '../lib/refs.ts';

export const referencesRouter = Router();
referencesRouter.use(requireAuth);

const DIMENSION_KEYS = REFERENCE_DIMENSIONS.map((d) => d.key) as unknown as [DimensionKey, ...DimensionKey[]];

referencesRouter.get('/references/dimensions', (_req, res) => res.json({ dimensions: REFERENCE_DIMENSIONS }));

/** Analyses an owned reference asset in a temporary workspace. This is not an OS/network-isolated worker; keep analysis bounded and do not connect heavyweight model stages here. */
referencesRouter.post('/references/:assetId/analyze', requireVerifiedEmail, async (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(req.params.assetId) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Reference asset not found' });
  if (!['reference_video', 'reference_image'].includes(asset.kind)) return res.status(400).json({ error: 'Only reference videos or images can be analysed' });
  const parsed = z.object({ dimensions: z.array(z.enum(DIMENSION_KEYS)).optional().default([]) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid analysis dimensions' });

  const workspace = path.join(STORAGE_DIR, 'cache', 'ref', `${asset.id}-${Date.now()}`);
  fs.mkdirSync(workspace, { recursive: true });
  try {
    const abs = path.resolve(process.cwd(), asset.storage_key);
    if (!fs.existsSync(abs)) return res.status(410).json({ error: 'Source file is no longer in storage' });
    const profile = await analyzeReferenceAsset({
      absPath: abs, assetId: asset.id, kind: asset.kind, filename: asset.original_name,
      dimensions: parsed.data.dimensions as DimensionKey[], workspace,
    });
    const previous = typeof asset.meta === 'string' ? JSON.parse(asset.meta || '{}') : (asset.meta || {});
    db.prepare('UPDATE project_assets SET meta = ? WHERE id = ?').run(JSON.stringify({ ...previous, analysis: profile }), asset.id);
    trackUsage(req.user!.id, 'reference_analysis', asset.duration ?? 0, 'seconds', 0.0002 * (asset.duration ?? 0), { assetId: asset.id });
    return res.json({ analysis: profile });
  } catch {
    return res.status(503).json({ error: 'Reference analysis is temporarily unavailable or could not process this file. Check the format and try again.' });
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

referencesRouter.get('/references/:assetId/analysis', (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(req.params.assetId) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Reference asset not found' });
  const meta = typeof asset.meta === 'string' ? JSON.parse(asset.meta || '{}') : (asset.meta || {});
  return res.json({ analysis: meta.analysis ?? null });
});

referencesRouter.get('/reference-profiles', (req, res) => {
  const rows = db.prepare('SELECT * FROM reference_profiles WHERE user_id = ? ORDER BY updated_at DESC').all(req.user!.id) as any[];
  return res.json({
    profiles: rows.map((r) => ({
      ...r,
      profile: typeof r.profile === 'string' ? JSON.parse(r.profile || '{}') : (r.profile || {}),
      source_asset_ids: typeof r.source_asset_ids === 'string' ? JSON.parse(r.source_asset_ids || '[]') : (r.source_asset_ids || []),
    })),
  });
});

referencesRouter.post('/reference-profiles', requireVerifiedEmail, (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().max(600).optional().default(''),
    projectId: z.string().optional().nullable(),
    sourceAssetIds: z.array(z.string()).max(20).refine((ids) => new Set(ids).size === ids.length, 'Source references must be unique').optional().default([]),
    profile: z.record(z.string(), z.any()).optional().default({}),
    rightsConfirmed: z.boolean().default(false),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile' });
  if (!parsed.data.rightsConfirmed) return res.status(400).json({ error: 'Confirm you have the rights to use these references before saving a profile' });
  if (parsed.data.projectId) {
    const project = ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(parsed.data.projectId) as any, req.user!.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
  }
  for (const assetId of parsed.data.sourceAssetIds) {
    const sourceAsset = ownedOr404(
      db.prepare('SELECT * FROM project_assets WHERE id = ?').get(assetId) as any,
      req.user!.id,
    );
    if (!sourceAsset || (parsed.data.projectId && sourceAsset.project_id !== parsed.data.projectId)) {
      return res.status(404).json({ error: 'One of the source references was not found in this project' });
    }
  }
  const id = uid('ref');
  db.prepare(
    `INSERT INTO reference_profiles (id,user_id,project_id,name,description,profile,source_asset_ids,rights_confirmed,version,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,1,?,?)`,
  ).run(id, req.user!.id, parsed.data.projectId ?? null, parsed.data.name, parsed.data.description, JSON.stringify(parsed.data.profile), JSON.stringify(parsed.data.sourceAssetIds), 1, now(), now());
  return res.status(201).json({ profile: db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(id) });
});

referencesRouter.get('/reference-profiles/:profileId', (req, res) => {
  const p = ownedOr404(db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(req.params.profileId) as any, req.user!.id);
  if (!p) return res.status(404).json({ error: 'Profile not found' });
  return res.json({
    profile: {
      ...p,
      profile: typeof p.profile === 'string' ? JSON.parse(p.profile || '{}') : (p.profile || {}),
      source_asset_ids: typeof p.source_asset_ids === 'string' ? JSON.parse(p.source_asset_ids || '[]') : (p.source_asset_ids || []),
    },
  });
});

referencesRouter.patch('/reference-profiles/:profileId', requireVerifiedEmail, (req, res) => {
  const p = ownedOr404(db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(req.params.profileId) as any, req.user!.id);
  if (!p) return res.status(404).json({ error: 'Profile not found' });
  const parsed = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(600).optional(),
    profile: z.record(z.string(), z.any()).optional(),
    sourceAssetIds: z.array(z.string()).max(20).refine((ids) => new Set(ids).size === ids.length, 'Source references must be unique').optional(),
    rightsConfirmed: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid profile fields' });
  if (parsed.data.sourceAssetIds) {
    for (const assetId of parsed.data.sourceAssetIds) {
      const sourceAsset = ownedOr404(
        db.prepare('SELECT * FROM project_assets WHERE id = ?').get(assetId) as any,
        req.user!.id,
      );
      if (!sourceAsset || (p.project_id && sourceAsset.project_id !== p.project_id)) {
        return res.status(404).json({ error: 'One of the source references was not found in this project' });
      }
    }
  }
  if (parsed.data.name) db.prepare('UPDATE reference_profiles SET name = ? WHERE id = ?').run(parsed.data.name, p.id);
  if (parsed.data.description !== undefined) db.prepare('UPDATE reference_profiles SET description = ? WHERE id = ?').run(parsed.data.description, p.id);
  if (parsed.data.profile) db.prepare('UPDATE reference_profiles SET profile = ? WHERE id = ?').run(JSON.stringify(parsed.data.profile), p.id);
  if (parsed.data.sourceAssetIds) db.prepare('UPDATE reference_profiles SET source_asset_ids = ? WHERE id = ?').run(JSON.stringify(parsed.data.sourceAssetIds), p.id);
  if (parsed.data.rightsConfirmed) db.prepare('UPDATE reference_profiles SET rights_confirmed = 1 WHERE id = ?').run(p.id);
  db.prepare('UPDATE reference_profiles SET version = version + 1, updated_at = ? WHERE id = ?').run(now(), p.id);
  const updated = db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(p.id) as any;
  return res.json({
    profile: {
      ...updated,
      profile: typeof updated.profile === 'string' ? JSON.parse(updated.profile || '{}') : (updated.profile || {}),
      source_asset_ids: typeof updated.source_asset_ids === 'string' ? JSON.parse(updated.source_asset_ids || '[]') : (updated.source_asset_ids || []),
    },
  });
});

referencesRouter.post('/reference-profiles/:profileId/duplicate', requireVerifiedEmail, (req, res) => {
  const p = ownedOr404(db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(req.params.profileId) as any, req.user!.id);
  if (!p) return res.status(404).json({ error: 'Profile not found' });
  const id = uid('ref');
  db.prepare(
    `INSERT INTO reference_profiles (id,user_id,project_id,name,description,profile,source_asset_ids,rights_confirmed,version,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,1,?,?)`,
  ).run(id, req.user!.id, p.project_id, `${p.name} (copy)`, p.description, p.profile, p.source_asset_ids, p.rights_confirmed, now(), now());
  return res.status(201).json({ profile: db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(id) });
});

referencesRouter.delete('/reference-profiles/:profileId', requireVerifiedEmail, (req, res) => {
  const p = ownedOr404(db.prepare('SELECT * FROM reference_profiles WHERE id = ?').get(req.params.profileId) as any, req.user!.id);
  if (!p) return res.status(404).json({ error: 'Profile not found' });
  db.prepare('DELETE FROM reference_profiles WHERE id = ?').run(p.id);
  return res.json({ ok: true });
});
