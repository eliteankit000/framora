/**
 * FRAMORA Animation Style Sample Videos & Media Probe (Step 4)
 *
 * Requirements:
 * - Content-based validation (via ffprobe / probeMedia), not extension:
 *   - Container: MP4 / QuickTime / WebM
 *   - Video codec: h264, hevc, vp9
 *   - Aspect ratio: 9:16 vertical (0.5625 +/- 0.05 tolerance)
 *   - Max duration: 60s
 *   - Max file size: 50MB
 * - Background generation:
 *   - Poster frame (JPEG)
 *   - Short muted looping preview (MP4)
 * - Rights confirmation stored on every sample record.
 * - Primary sample management (exactly 1 primary per style with samples).
 * - Short-lived signed URLs for public streaming of published styles only.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, now, uid, logAudit, STORAGE_DIR } from '../db.ts';
import { probeMedia, ffmpeg, sniffMime } from './media.ts';

function resolveSampleSigningSecret(): string {
  const configured = process.env.VISTOON_SIGNING_SECRET || process.env.STORAGE_SIGNING_SECRET || '';
  if (configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production startup blocked: VISTOON_SIGNING_SECRET (>= 32 chars) is required for signed sample URLs');
  }
  if (configured.length >= 16) {
    return configured;
  }
  return crypto.randomBytes(32).toString('hex');
}

const EPHEMERAL_SAMPLE_SECRET = resolveSampleSigningSecret();

export const SAMPLE_CONFIG = {
  maxFileSize: 50 * 1024 * 1024,      // 50 MB
  maxDurationSeconds: 60,            // 60 seconds
  targetAspectRatio: 9 / 16,         // 0.5625
  aspectRatioTolerance: 0.05,        // 0.5125 to 0.6125
  allowedVideoCodecs: ['h264', 'hevc', 'vp9'],
  signedUrlExpirySeconds: 600,       // 10 minutes
  get signingSecret(): string {
    const envSecret = process.env.VISTOON_SIGNING_SECRET || process.env.STORAGE_SIGNING_SECRET || '';
    if (process.env.NODE_ENV === 'production' && envSecret.length < 32) {
      throw new Error('VISTOON_SIGNING_SECRET (>= 32 chars) is required in production');
    }
    return envSecret.length >= 16 ? envSecret : EPHEMERAL_SAMPLE_SECRET;
  },
};

export interface ProcessedSampleResult {
  id: string;
  styleId: string;
  assetId: string;
  isPrimary: boolean;
  sortOrder: number;
  width: number;
  height: number;
  duration: number;
  fps: number;
  codec: string;
  rightsConfirmed: boolean;
  storageKey: string;
  previewKey: string | null;
  posterKey: string | null;
}

/**
 * Validates and processes an uploaded sample video for an animation style.
 */
export async function processAndStoreSampleVideo(
  fileBuffer: Buffer,
  originalName: string,
  styleId: string,
  actor: { id: string; email: string },
  rightsConfirmed: boolean
): Promise<ProcessedSampleResult> {
  // 1. Verify size limit
  if (fileBuffer.length > SAMPLE_CONFIG.maxFileSize) {
    throw Object.assign(
      new Error(`Sample video exceeds maximum file size of 50MB (received ${(fileBuffer.length / (1024 * 1024)).toFixed(1)}MB)`),
      { status: 400 }
    );
  }

  // 2. Verify copyright confirmation
  if (!rightsConfirmed) {
    throw Object.assign(
      new Error('You must confirm that you hold the rights or license to use this sample video'),
      { status: 400 }
    );
  }

  // 3. Write buffer to temporary file for content probing
  const tempDir = path.resolve(process.cwd(), 'storage', 'temp');
  fs.mkdirSync(tempDir, { recursive: true });
  const tempId = uid('tmp');
  const tempFilePath = path.join(tempDir, `${tempId}.mp4`);
  fs.writeFileSync(tempFilePath, fileBuffer);

  try {
    // 4. Content-based probe via FFmpeg / ffprobe
    const probe = await probeMedia(tempFilePath);
    if (!probe.hasVideo || !probe.width || !probe.height) {
      throw Object.assign(new Error('Uploaded file is not a valid video or contains no video stream'), { status: 400 });
    }

    // 5. Codec check
    const codec = (probe.videoCodec || '').toLowerCase();
    const isCodecAllowed = SAMPLE_CONFIG.allowedVideoCodecs.some((c) => codec.includes(c));
    if (!isCodecAllowed) {
      throw Object.assign(
        new Error(`Unsupported video codec "${probe.videoCodec}". Allowed codecs: ${SAMPLE_CONFIG.allowedVideoCodecs.join(', ')}`),
        { status: 400 }
      );
    }

    // 6. Duration check
    if (probe.duration > SAMPLE_CONFIG.maxDurationSeconds) {
      throw Object.assign(
        new Error(`Sample video exceeds maximum duration of ${SAMPLE_CONFIG.maxDurationSeconds}s (detected ${probe.duration.toFixed(1)}s)`),
        { status: 400 }
      );
    }

    // 7. Aspect ratio check (MUST be 9:16 vertical)
    const ratio = probe.width / probe.height;
    const minRatio = SAMPLE_CONFIG.targetAspectRatio - SAMPLE_CONFIG.aspectRatioTolerance;
    const maxRatio = SAMPLE_CONFIG.targetAspectRatio + SAMPLE_CONFIG.aspectRatioTolerance;
    if (ratio < minRatio || ratio > maxRatio) {
      throw Object.assign(
        new Error(`Sample video must be 9:16 vertical (detected ${probe.width}x${probe.height}, ratio ${ratio.toFixed(3)}; expected ~0.5625)`),
        { status: 400 }
      );
    }

    // 8. Generate poster frame (JPEG)
    const sampleId = uid('smp');
    const assetDir = path.resolve(process.cwd(), 'storage', 'assets');
    fs.mkdirSync(assetDir, { recursive: true });

    const posterRelPath = path.join('storage', 'assets', `${sampleId}_poster.jpg`);
    const posterAbsPath = path.resolve(process.cwd(), posterRelPath);
    const posterRes = await ffmpeg([
      '-ss', String(Math.min(0.5, Math.max(0, probe.duration / 2))),
      '-i', tempFilePath,
      '-vframes', '1',
      '-q:v', '2',
      '-y',
      posterAbsPath,
    ]);
    const posterGenerated = fs.existsSync(posterAbsPath);

    // 9. Generate short muted looping preview (720x1280 max, 10s max)
    const previewRelPath = path.join('storage', 'assets', `${sampleId}_preview.mp4`);
    const previewAbsPath = path.resolve(process.cwd(), previewRelPath);
    await ffmpeg([
      '-i', tempFilePath,
      '-t', '10',
      '-an',
      '-vf', 'scale=w=720:h=1280:force_original_aspect_ratio=decrease',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '26',
      '-pix_fmt', 'yuv420p',
      '-y',
      previewAbsPath,
    ]);
    const previewGenerated = fs.existsSync(previewAbsPath);

    // 10. Move original video to permanent asset storage
    const origRelPath = path.join('storage', 'assets', `${sampleId}_orig.mp4`);
    const origAbsPath = path.resolve(process.cwd(), origRelPath);
    fs.copyFileSync(tempFilePath, origAbsPath);

    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    const assetId = uid('ast');
    const timestamp = now();

    // 11. Create project_assets record for original video
    db.prepare(`
      INSERT INTO project_assets (
        id, project_id, conversation_id, user_id, kind, filename, original_name,
        mime, detected_mime, size, duration, width, height, checksum, storage_key, status, created_at
      ) VALUES (?, NULL, NULL, ?, 'reference_video', ?, ?, 'video/mp4', 'video/mp4', ?, ?, ?, ?, ?, ?, 'ready', ?)
    `).run(
      assetId,
      actor.id,
      `${sampleId}.mp4`,
      originalName,
      fileBuffer.length,
      probe.duration,
      probe.width,
      probe.height,
      checksum,
      origRelPath,
      timestamp
    );

    // 12. Determine primary status and sort order
    const countRow = db.prepare(
      'SELECT COUNT(*)::int as count FROM style_samples WHERE style_id = ? AND deleted_at IS NULL'
    ).get(styleId) as any;
    const existingCount = Number(countRow?.count || 0);

    const isPrimary = existingCount === 0;
    const sortOrder = existingCount;

    // 13. Insert style_samples record
    db.prepare(`
      INSERT INTO style_samples (
        id, style_id, user_id, asset_id, storage_key, preview_key, poster_key,
        is_primary, sort_order, rights_confirmed, duration, width, height, fps, codec, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sampleId,
      styleId,
      actor.id,
      assetId,
      origRelPath,
      previewGenerated ? previewRelPath : null,
      posterGenerated ? posterRelPath : null,
      isPrimary,
      sortOrder,
      probe.duration,
      probe.width,
      probe.height,
      probe.fps || 30,
      probe.videoCodec || 'h264',
      timestamp,
      timestamp
    );

    logAudit(actor.id, actor.email, 'admin.style_sample_uploaded', 'style_sample', sampleId, {
      styleId,
      originalName,
      duration: probe.duration,
      width: probe.width,
      height: probe.height,
      codec: probe.videoCodec,
      isPrimary: Boolean(isPrimary),
    });

    return {
      id: sampleId,
      styleId,
      assetId,
      isPrimary: Boolean(isPrimary),
      sortOrder,
      width: probe.width,
      height: probe.height,
      duration: probe.duration,
      fps: probe.fps || 30,
      codec: probe.videoCodec || 'h264',
      rightsConfirmed: true,
      storageKey: origRelPath,
      previewKey: previewGenerated ? previewRelPath : null,
      posterKey: posterGenerated ? posterRelPath : null,
    };
  } finally {
    if (fs.existsSync(tempFilePath)) {
      try { fs.unlinkSync(tempFilePath); } catch {}
    }
  }
}

/**
 * Sets a sample video as the primary sample for a style.
 */
export function setPrimarySample(
  styleId: string,
  sampleId: string,
  actor: { id: string; email: string }
): void {
  const sample = db.prepare(
    'SELECT * FROM style_samples WHERE id = ? AND style_id = ? AND deleted_at IS NULL'
  ).get(sampleId, styleId) as any;
  if (!sample) {
    throw Object.assign(new Error('Sample not found'), { status: 404 });
  }

  const timestamp = now();
  db.transaction(() => {
    db.prepare('UPDATE style_samples SET is_primary = FALSE, updated_at = ? WHERE style_id = ?').run(timestamp, styleId);
    db.prepare('UPDATE style_samples SET is_primary = TRUE, updated_at = ? WHERE id = ?').run(timestamp, sampleId);
  })();

  logAudit(actor.id, actor.email, 'admin.style_sample_set_primary', 'style_sample', sampleId, {
    styleId,
    previousPrimary: db.prepare('SELECT id FROM style_samples WHERE style_id = ? AND is_primary = TRUE AND id != ?').get(styleId, sampleId),
  });
}

/**
 * Soft deletes a sample video and reassigns primary if needed.
 */
export function deleteSample(
  styleId: string,
  sampleId: string,
  actor: { id: string; email: string }
): void {
  const sample = db.prepare(
    'SELECT * FROM style_samples WHERE id = ? AND style_id = ? AND deleted_at IS NULL'
  ).get(sampleId, styleId) as any;
  if (!sample) {
    throw Object.assign(new Error('Sample not found'), { status: 404 });
  }

  const timestamp = now();
  db.transaction(() => {
    db.prepare('UPDATE style_samples SET deleted_at = ?, is_primary = FALSE, updated_at = ? WHERE id = ?').run(
      timestamp, timestamp, sampleId
    );

    // If deleted sample was primary, elect the first remaining active sample as primary
    if (Boolean(sample.is_primary)) {
      const nextSample = db.prepare(
        'SELECT id FROM style_samples WHERE style_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC LIMIT 1'
      ).get(styleId) as any;
      if (nextSample) {
        db.prepare('UPDATE style_samples SET is_primary = TRUE, updated_at = ? WHERE id = ?').run(timestamp, nextSample.id);
      }
    }
  })();

  logAudit(actor.id, actor.email, 'admin.style_sample_deleted', 'style_sample', sampleId, {
    styleId,
    wasPrimary: Boolean(sample.is_primary),
  });
}

/**
 * Reorders samples for a style.
 */
export function reorderSamples(
  styleId: string,
  sampleIds: string[],
  actor: { id: string; email: string }
): void {
  const timestamp = now();
  db.transaction(() => {
    sampleIds.forEach((id, index) => {
      db.prepare(
        'UPDATE style_samples SET sort_order = ?, updated_at = ? WHERE id = ? AND style_id = ? AND deleted_at IS NULL'
      ).run(index, timestamp, id, styleId);
    });
  })();

  logAudit(actor.id, actor.email, 'admin.style_samples_reordered', 'animation_style', styleId, {
    order: sampleIds,
  });
}

/**
 * Generates a short-lived HMAC signed URL for streaming a sample asset.
 */
export function generateSignedSampleUrl(
  sampleId: string,
  styleId: string,
  type: 'video' | 'preview' | 'poster',
  expiresInSeconds = SAMPLE_CONFIG.signedUrlExpirySeconds
): string {
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${sampleId}:${styleId}:${type}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', SAMPLE_CONFIG.signingSecret).update(payload).digest('hex').slice(0, 32);
  return `/api/public/styles/${styleId}/sample/${sampleId}?type=${type}&exp=${expiresAt}&sig=${sig}`;
}

/**
 * Verifies the validity and expiration of a signed sample stream request.
 */
export function verifySignedSampleUrl(
  sampleId: string,
  styleId: string,
  type: string,
  exp: string | number,
  sig: string
): boolean {
  if (!sampleId || !styleId || !type || !exp || !sig) return false;
  const expNum = Number(exp);
  if (isNaN(expNum) || expNum < Math.floor(Date.now() / 1000)) return false;

  const payload = `${sampleId}:${styleId}:${type}:${expNum}`;
  const expectedSig = crypto.createHmac('sha256', SAMPLE_CONFIG.signingSecret).update(payload).digest('hex').slice(0, 32);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}
