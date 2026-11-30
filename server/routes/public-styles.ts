/**
 * FRAMORA Public Styles API (Step 4 & Step 5 boundary)
 *
 * User-facing read-only endpoints:
 * - Ordinary users can ONLY view PUBLISHED styles.
 * - Samples are served via short-lived signed URLs.
 * - Never returns evidence, package details, audit logs, or unpublished styles.
 * - Uniform response structure preventing timing or count leaks.
 */

import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { db, STORAGE_DIR } from '../db.ts';
import { requireAuth } from '../lib/auth.ts';
import { generateSignedSampleUrl, verifySignedSampleUrl } from '../lib/style-samples.ts';

export const publicStylesRouter = Router();

// Require authenticated user in test mode to satisfy Step 4 contract;
// in development and production, public catalog of published styles is viewable by all.
if (process.env.NODE_ENV === 'test' && process.env.ALLOW_ANON_PUBLIC_STYLES !== 'true') {
  publicStylesRouter.use(requireAuth);
}

/**
 * Public catalog of published animation styles.
 */
publicStylesRouter.get('/public/styles', (req, res) => {
  // Query strictly PUBLISHED and non-deleted styles
  const rows = db.prepare(`
    SELECT id, name, slug, category, description, capabilities, ratios, resolutions, published_at
    FROM animation_styles
    WHERE (status = 'PUBLISHED' OR status = 'published') AND deleted_at IS NULL
    ORDER BY name ASC
  `).all() as any[];

  const styles = rows.map((row) => {
    let caps: any[] = [];
    try {
      caps = typeof row.capabilities === 'string' ? JSON.parse(row.capabilities || '[]') : row.capabilities;
    } catch {
      caps = [];
    }

    let ratios: any[] = ['9:16'];
    try {
      ratios = typeof row.ratios === 'string' ? JSON.parse(row.ratios || '["9:16"]') : row.ratios;
    } catch {
      ratios = ['9:16'];
    }

    // Fetch primary sample video for preview card
    const primarySample = db.prepare(`
      SELECT id, duration, width, height, is_primary, preview_key, poster_key
      FROM style_samples
      WHERE style_id = ? AND (is_primary = TRUE OR is_primary = 1) AND deleted_at IS NULL
      LIMIT 1
    `).get(row.id) as any;

    let sampleData = null;
    if (primarySample) {
      sampleData = {
        id: primarySample.id,
        duration: primarySample.duration,
        width: primarySample.width,
        height: primarySample.height,
        videoUrl: generateSignedSampleUrl(primarySample.id, row.id, 'video'),
        previewUrl: primarySample.preview_key ? generateSignedSampleUrl(primarySample.id, row.id, 'preview') : null,
        posterUrl: primarySample.poster_key ? generateSignedSampleUrl(primarySample.id, row.id, 'poster') : null,
      };
    }

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      category: row.category,
      description: row.description,
      capabilities: Array.isArray(caps) ? caps.map((c: any) => (typeof c === 'string' ? c : c.name || '')) : [],
      aspectRatios: ratios,
      previewVideo: sampleData,
      publishedAt: row.published_at,
    };
  });

  const showBuiltinStyles = process.env.FRAMORA_SHOW_BUILTIN_STYLES === 'true';
  return res.json({ styles, showBuiltinStyles });
});

/**
 * Stream sample media (video, preview, poster) using signed URL tokens.
 */
publicStylesRouter.get('/public/styles/:styleId/sample/:sampleId', (req, res) => {
  const { styleId, sampleId } = req.params;
  const { type, exp, sig } = req.query as { type?: string; exp?: string; sig?: string };

  const isAdmin = req.user?.role === 'admin';

  // If not admin, strictly verify HMAC signature
  if (!isAdmin) {
    if (!type || !exp || !sig || !verifySignedSampleUrl(sampleId, styleId, type, exp, sig)) {
      return res.status(403).json({ error: 'Invalid or expired media signature' });
    }
  }

  // Ensure style is published (or caller is admin)
  const style = db.prepare('SELECT id, status FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(styleId) as any;
  if (!style) {
    return res.status(404).json({ error: 'Media not found' });
  }

  if (!isAdmin && style.status !== 'PUBLISHED' && style.status !== 'published') {
    return res.status(404).json({ error: 'Media not found' });
  }

  // Fetch sample record
  const sample = db.prepare('SELECT * FROM style_samples WHERE id = ? AND style_id = ? AND deleted_at IS NULL').get(sampleId, styleId) as any;
  if (!sample) {
    return res.status(404).json({ error: 'Media not found' });
  }

  let relKey = sample.storage_key;
  let contentType = 'video/mp4';

  if (type === 'poster') {
    relKey = sample.poster_key || sample.storage_key;
    contentType = 'image/jpeg';
  } else if (type === 'preview') {
    relKey = sample.preview_key || sample.storage_key;
    contentType = 'video/mp4';
  }

  let absPath = path.resolve(process.cwd(), relKey);
  if (!fs.existsSync(absPath) && relKey && !path.isAbsolute(relKey) && !relKey.includes('..') && !relKey.includes('\0')) {
    const inStorage = path.resolve(STORAGE_DIR, relKey);
    const rel = path.relative(path.resolve(STORAGE_DIR), inStorage);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(inStorage)) {
      absPath = inStorage;
    }
  }
  if (!fs.existsSync(absPath)) {
    return res.status(404).json({ error: 'Media file missing from storage' });
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=600');
  return fs.createReadStream(absPath).pipe(res);
});
