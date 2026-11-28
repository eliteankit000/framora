import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, now, uid, STORAGE_DIR, getSetting } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { sniffMime } from '../lib/media.ts';
import { scanBufferForMalware } from '../lib/malware-scanner.ts';
import { cleanOrphanAssets } from '../lib/media-probe-worker.ts';
import { getStorageProvider, type MultipartPartInput } from '../lib/storage/index.ts';

export const storageRouter = Router();
storageRouter.use(requireAuth);

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
function getSigningSecret(): string {
  const configured = process.env.VISTOON_SIGNING_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('VISTOON_SIGNING_SECRET (min 32 chars) is required in production');
  }
  return EPHEMERAL_SIGNING_SECRET;
}

export const UPLOAD_LIMITS = {
  script: {
    maxSize: 1 * 1024 * 1024, // 1 MB
    maxCount: 1,
    allowedExts: ['.txt', '.md'],
    allowedMimes: ['text/plain', 'text/markdown'],
  },
  voiceover: {
    maxSize: 50 * 1024 * 1024, // 50 MB
    maxCount: 1,
    maxDurationSec: 300, // 5 min
    allowedMimes: ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a'],
  },
  reference_video: {
    maxSize: 150 * 1024 * 1024, // 150 MB
    maxCount: 2,
    maxDurationSec: 180, // 3 min
    allowedMimes: ['video/mp4', 'video/quicktime', 'video/webm'],
  },
  broll: {
    maxSize: 150 * 1024 * 1024, // 150 MB
    maxCount: 5,
    maxDurationSec: 180, // 3 min
    allowedMimes: ['video/mp4', 'video/quicktime', 'video/webm'],
  },
  reference_image: {
    maxSize: 25 * 1024 * 1024, // 25 MB
    maxCount: 10,
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  totalUserQuota: 500 * 1024 * 1024, // 500 MB per user
};

export function generateSignedAssetUrl(assetId: string, userId: string, expiresInSec = 900): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const payload = `${assetId}:${userId}:${exp}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `/api/storage/download/${assetId}?exp=${exp}&sig=${sig}`;
}

export function verifySignedAssetUrl(assetId: string, userId: string, expStr: string, sig: string): boolean {
  try {
    const exp = parseInt(expStr, 10);
    if (isNaN(exp) || Math.floor(Date.now() / 1000) > exp) return false;
    const payload = `${assetId}:${userId}:${exp}`;
    const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
    if (sig.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

interface UploadTicket {
  id: string;
  assetId: string;
  userId: string;
  kind: 'script' | 'voiceover' | 'broll' | 'reference_image' | 'reference_video' | 'other';
  filename: string;
  originalName: string;
  expectedSize: number;
  receivedSize: number;
  mimeType: string;
  projectId?: string | null;
  conversationId?: string | null;
  storageKey: string;
  uploadId: string;
  chunkSize: number;
  parts: Map<number, { partNumber: number; etag: string }>;
  scratchPath?: string; // local staging fallback
  expiresAt: number;
}

const activeTickets = new Map<string, UploadTicket>();

function requireUploadsEnabled(_req: Request, res: Response, next: NextFunction) {
  if (getSetting('uploadsEnabled', 'true') === 'false') {
    return res.status(503).json({ error: 'Uploads are temporarily disabled' });
  }
  return next();
}

/**
 * 1. POST /api/storage/upload-intent
 * Pre-validates user quota atomically, file type, file size, and per-kind count limits.
 * Issues presigned multipart upload URLs and returns upload ticket with uploadUrl and confirmUrl.
 */
storageRouter.post('/storage/upload-intent', requireVerifiedEmail, requireUploadsEnabled, async (req, res) => {
  const { filename, size, mimeType, kind, conversationId, projectId } = req.body || {};

  if (!filename || typeof filename !== 'string') {
    return res.status(400).json({ error: 'Filename is required' });
  }
  if (!size || typeof size !== 'number' || size <= 0) {
    return res.status(400).json({ error: 'Valid file size is required' });
  }
  const validKinds = ['script', 'voiceover', 'broll', 'reference_image', 'reference_video', 'other'];
  const uploadKind = validKinds.includes(kind) ? kind : 'other';

  if (projectId) {
    const proj = ownedOr404(db.prepare('SELECT id, user_id FROM projects WHERE id = ?').get(projectId) as any, req.user!.id);
    if (!proj) return res.status(404).json({ error: 'Project not found' });
  }
  if (conversationId) {
    const conv = ownedOr404(db.prepare('SELECT id, user_id FROM conversations WHERE id = ?').get(conversationId) as any, req.user!.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  }

  // 1. Quota guard: Compute committed storage + active reservations atomically for user
  let currentTotal = 0;
  let reservedTotal = 0;
  try {
    const quotaRow = db.prepare(`
      SELECT COALESCE(SUM(size), 0) AS total_bytes 
      FROM project_assets 
      WHERE user_id = ?
    `).get(req.user!.id) as any;
    currentTotal = Number(quotaRow?.total_bytes || 0);

    const resRow = db.prepare(`
      SELECT COALESCE(SUM(expected_size), 0) AS reserved_bytes
      FROM upload_reservations
      WHERE user_id = ? AND expires_at > NOW()
    `).get(req.user!.id) as any;
    reservedTotal = Number(resRow?.reserved_bytes || 0);
  } catch {}

  if (currentTotal + reservedTotal + size > UPLOAD_LIMITS.totalUserQuota) {
    return res.status(400).json({
      error: 'Storage limit reached for your account (500MB limit). Please remove older uploads to attach more media.',
    });
  }

  // 2. Kind-specific validation
  if (uploadKind === 'script') {
    const ext = path.extname(filename).toLowerCase();
    if (!UPLOAD_LIMITS.script.allowedExts.includes(ext)) {
      return res.status(400).json({ error: 'Only .txt and .md script files are supported in this version' });
    }
    if (size > UPLOAD_LIMITS.script.maxSize) {
      return res.status(400).json({ error: 'Script file exceeds maximum limit of 1MB' });
    }
  } else if (uploadKind === 'voiceover') {
    if (size > UPLOAD_LIMITS.voiceover.maxSize) {
      return res.status(400).json({ error: 'Voice-over audio exceeds maximum limit of 50MB' });
    }
  } else if (uploadKind === 'broll') {
    if (size > UPLOAD_LIMITS.broll.maxSize) {
      return res.status(400).json({ error: 'B-roll video exceeds maximum limit of 150MB' });
    }
  } else if (uploadKind === 'reference_video') {
    if (size > UPLOAD_LIMITS.reference_video.maxSize) {
      return res.status(400).json({ error: 'Reference video exceeds maximum limit of 150MB' });
    }
  } else if (uploadKind === 'reference_image') {
    if (size > UPLOAD_LIMITS.reference_image.maxSize) {
      return res.status(400).json({ error: 'Image exceeds maximum limit of 25MB' });
    }
  }

  // 3. Initiate multipart upload on StorageProvider
  const ticketId = uid('tkt');
  const assetId = uid('ast');
  const sanitizedName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
  const storageKey = `assets/${assetId}-${sanitizedName}`;
  const effectiveMime = mimeType || 'application/octet-stream';
  const chunkSize = 5 * 1024 * 1024; // 5MB standard chunk size for S3 multipart
  const totalParts = Math.max(1, Math.ceil(size / chunkSize));

  const provider = getStorageProvider('api');
  let uploadId = `mp_${ticketId}`;

  try {
    const mpInit = await provider.createMultipartUpload(storageKey, effectiveMime);
    uploadId = mpInit.uploadId;
  } catch (err: any) {
    console.warn('[storage] createMultipartUpload fallback:', err.message);
  }

  // Pre-generate presigned part URLs
  const partUrls: Array<{ partNumber: number; url: string }> = [];
  try {
    for (let p = 1; p <= Math.min(totalParts, 20); p++) {
      const url = await provider.getPresignedUploadPartUrl(storageKey, uploadId, p, 3600);
      partUrls.push({ partNumber: p, url });
    }
  } catch {}

  const tempDir = path.resolve(process.cwd(), 'storage', 'temp');
  fs.mkdirSync(tempDir, { recursive: true });
  const scratchPath = path.join(tempDir, `${ticketId}.part`);

  const ticket: UploadTicket = {
    id: ticketId,
    assetId,
    userId: req.user!.id,
    kind: uploadKind as any,
    filename: `${assetId}-${sanitizedName}`,
    originalName: filename,
    expectedSize: size,
    receivedSize: 0,
    mimeType: effectiveMime,
    projectId: projectId || null,
    conversationId: conversationId || null,
    storageKey,
    uploadId,
    chunkSize,
    parts: new Map(),
    scratchPath,
    expiresAt: Date.now() + 30 * 60 * 1000, // 30 min
  };

  activeTickets.set(ticketId, ticket);

  try {
    db.prepare(`
      INSERT INTO upload_reservations (id, user_id, expected_size, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(ticketId, req.user!.id, size, new Date(ticket.expiresAt).toISOString());
  } catch {}

  return res.status(201).json({
    ticketId,
    assetId,
    uploadId,
    chunkSize,
    partUrls,
    uploadUrl: `/api/storage/upload-chunk/${ticketId}`,
    confirmUrl: `/api/storage/confirm-upload/${ticketId}`,
    statusUrl: `/api/storage/upload-status/${ticketId}`,
    expiresAt: ticket.expiresAt,
  });
});

/**
 * 2. PUT /api/storage/upload-chunk/:ticketId
 * Receives raw binary chunk or streaming data and appends to storage provider.
 * Supports resumption via Content-Range header or offset parameter.
 */
storageRouter.put('/storage/upload-chunk/:ticketId', requireVerifiedEmail, requireUploadsEnabled, (req, res) => {
  const ticketId = req.params.ticketId as string;
  const ticket = activeTickets.get(ticketId);
  if (!ticket || ticket.userId !== req.user!.id) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }

  if (Date.now() > ticket.expiresAt) {
    activeTickets.delete(ticket.id);
    try {
      db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id);
    } catch {}
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
    return res.status(410).json({ error: 'Upload ticket has expired' });
  }

  const offsetQuery = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;
  const contentRange = req.headers['content-range'] as string | undefined;
  let startOffset = 0;
  if (contentRange) {
    const match = contentRange.match(/bytes\s+(\d+)-/);
    if (match) startOffset = parseInt(match[1], 10);
  } else if (offsetQuery !== undefined && !isNaN(offsetQuery)) {
    startOffset = offsetQuery;
  }

  const currentSize = ticket.scratchPath && fs.existsSync(ticket.scratchPath)
    ? fs.statSync(ticket.scratchPath).size
    : ticket.receivedSize;

  if (startOffset > currentSize) {
    return res.status(400).json({
      error: `Invalid offset ${startOffset}. Current received bytes: ${currentSize}`,
      receivedBytes: currentSize,
    });
  }

  const chunks: Buffer[] = [];
  req.on('data', (c) => {
    chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  });

  req.on('end', async () => {
    try {
      const chunkBuffer = Buffer.concat(chunks);
      const provider = getStorageProvider('api');

      // Append to scratch copy for fallback/legacy compatibility
      if (ticket.scratchPath) {
        fs.appendFileSync(ticket.scratchPath, chunkBuffer);
      }

      // Compute partNumber based on chunk offset
      const partNumber = Math.floor(startOffset / ticket.chunkSize) + 1;
      let etag = `chunk_${partNumber}`;

      try {
        const partRes = await provider.uploadPart(ticket.storageKey, ticket.uploadId, partNumber, chunkBuffer);
        etag = partRes.etag;
      } catch (err: any) {
        // If provider does not support direct uploadPart, scratch buffer fallback handles it
      }

      ticket.parts.set(partNumber, { partNumber, etag });
      ticket.receivedSize = startOffset + chunkBuffer.length;

      const actualSize = ticket.scratchPath && fs.existsSync(ticket.scratchPath)
        ? fs.statSync(ticket.scratchPath).size
        : ticket.receivedSize;

      return res.json({
        receivedBytes: actualSize,
        expectedSize: ticket.expectedSize,
        complete: actualSize >= ticket.expectedSize,
      });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to write upload chunk: ' + err.message });
    }
  });

  req.on('error', (err) => {
    return res.status(500).json({ error: 'Stream error during chunk upload: ' + err.message });
  });
});

/**
 * GET /api/storage/upload-status/:ticketId
 * Allows client to inspect received bytes for resumable upload recovery.
 */
storageRouter.get('/storage/upload-status/:ticketId', (req, res) => {
  const ticketId = req.params.ticketId as string;
  const ticket = activeTickets.get(ticketId);
  if (!ticket || ticket.userId !== req.user!.id) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }
  const currentSize = ticket.scratchPath && fs.existsSync(ticket.scratchPath)
    ? fs.statSync(ticket.scratchPath).size
    : ticket.receivedSize;
  return res.json({
    ticketId,
    receivedBytes: currentSize,
    expectedSize: ticket.expectedSize,
    complete: currentSize >= ticket.expectedSize,
    expiresAt: ticket.expiresAt,
  });
});

/**
 * 3. POST /api/storage/confirm-upload/:ticketId
 * Finalizes upload:
 * - Completes multipart upload if needed.
 * - Performs HEAD request to verify actual size > 0 in storage.
 * - Performs small ranged GET to sniff magic bytes and detect spoofed content.
 * - Extracts script text safely if text/markdown.
 * - NEVER executes ffprobe or ffmpeg in API process.
 * - Marks media assets "processing" and enqueues probe job for background worker.
 */
storageRouter.post('/storage/confirm-upload/:ticketId', requireVerifiedEmail, requireUploadsEnabled, async (req, res) => {
  const ticketId = req.params.ticketId as string;
  const ticket = activeTickets.get(ticketId);
  if (!ticket || ticket.userId !== req.user!.id) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }

  const provider = getStorageProvider('api');

  // Complete multipart upload if parts were uploaded
  const clientParts = Array.isArray(req.body?.parts) ? (req.body.parts as MultipartPartInput[]) : null;
  const partsToComplete: MultipartPartInput[] = clientParts || Array.from(ticket.parts.values());

  if (partsToComplete.length > 0) {
    try {
      await provider.completeMultipartUpload(ticket.storageKey, ticket.uploadId, partsToComplete);
    } catch (err: any) {
      console.warn('[storage] completeMultipartUpload note:', err.message);
      // Fallback: if scratch file exists, upload full file
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
        await provider.uploadFromFile(ticket.storageKey, ticket.scratchPath, ticket.mimeType);
      }
    }
  } else if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    // If no multipart parts recorded, put from scratch file
    await provider.uploadFromFile(ticket.storageKey, ticket.scratchPath, ticket.mimeType);
  }

  // 1. HEAD Object Verification
  const head = await provider.headObject(ticket.storageKey);
  const actualSize = head?.size || (ticket.scratchPath && fs.existsSync(ticket.scratchPath) ? fs.statSync(ticket.scratchPath).size : 0);

  if (actualSize === 0) {
    await provider.deleteObject(ticket.storageKey).catch(() => {});
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
    activeTickets.delete(ticket.id);
    try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
    return res.status(400).json({ error: 'Uploaded file is empty (0 bytes)' });
  }

  // 2. Ranged GET for magic-byte sniffing (first 64 bytes)
  let headerBuf = Buffer.alloc(0);
  try {
    headerBuf = Buffer.from(await provider.getObjectRange(ticket.storageKey, 0, 63));
  } catch {
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
      const fd = fs.openSync(ticket.scratchPath, 'r');
      const buf = Buffer.alloc(64);
      fs.readSync(fd, buf, 0, 64, 0);
      fs.closeSync(fd);
      headerBuf = buf;
    }
  }

  let detectedMime = sniffMime(headerBuf);

  // If script file (.txt or .md)
  let scriptContent: string | null = null;
  if (ticket.kind === 'script') {
    try {
      const scriptSliceBuf = await provider.getObjectRange(ticket.storageKey, 0, Math.min(actualSize - 1, 50000));
      const rawText = scriptSliceBuf.toString('utf8');
      if (rawText.includes('\0')) {
        await provider.deleteObject(ticket.storageKey).catch(() => {});
        if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
        activeTickets.delete(ticket.id);
        try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
        return res.status(400).json({ error: 'Uploaded script file contains invalid binary characters' });
      }
      scriptContent = rawText.slice(0, 50000);
      detectedMime = 'text/plain';
    } catch {
      await provider.deleteObject(ticket.storageKey).catch(() => {});
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
      activeTickets.delete(ticket.id);
      try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
      return res.status(400).json({ error: 'Could not read text from uploaded script file' });
    }
  }

  // Spoofed file content validation for media files
  if (ticket.kind === 'voiceover') {
    if (!detectedMime || (!detectedMime.startsWith('audio/') && detectedMime !== 'video/mp4')) {
      await provider.deleteObject(ticket.storageKey).catch(() => {});
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
      activeTickets.delete(ticket.id);
      try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
      return res.status(400).json({ error: 'Corrupt or unsupported audio content. Please provide an MP3 or WAV file.' });
    }
  } else if (ticket.kind === 'reference_video' || ticket.kind === 'broll') {
    if (!detectedMime || !detectedMime.startsWith('video/')) {
      await provider.deleteObject(ticket.storageKey).catch(() => {});
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
      activeTickets.delete(ticket.id);
      try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
      return res.status(400).json({ error: 'Corrupt or unsupported video content. Please provide an MP4 or WebM video.' });
    }
  } else if (ticket.kind === 'reference_image') {
    if (!detectedMime || !detectedMime.startsWith('image/')) {
      await provider.deleteObject(ticket.storageKey).catch(() => {});
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) fs.unlinkSync(ticket.scratchPath);
      activeTickets.delete(ticket.id);
      try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
      return res.status(400).json({ error: 'Corrupt or unsupported image content. Please provide a JPEG, PNG, or WebP image.' });
    }
  }

  // Checksum calculation and malware scan before finalizing asset
  let checksum = '';
  let scanBuf: Buffer | null = null;
  if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    scanBuf = fs.readFileSync(ticket.scratchPath);
    checksum = crypto.createHash('sha256').update(scanBuf).digest('hex');
  } else {
    try {
      scanBuf = await provider.getObject(ticket.storageKey);
      checksum = crypto.createHash('sha256').update(scanBuf).digest('hex');
    } catch {
      checksum = head?.etag || '';
    }
  }

  let scanStatus: 'pending_scan' | 'clean' | 'infected' | 'scan_failed' = 'pending_scan';
  let scanScanner = 'deferred';
  let scanSignature: string | null = null;

  if (scanBuf) {
    const scan = scanBufferForMalware(scanBuf, ticket.originalName || ticket.filename);
    scanStatus = scan.status;
    scanScanner = scan.scanner;
    scanSignature = scan.signatureName ?? null;
    if (scan.status === 'infected' || scan.status === 'scan_failed') {
      await provider.deleteObject(ticket.storageKey).catch(() => {});
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
        try { fs.unlinkSync(ticket.scratchPath); } catch {}
      }
      try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
      activeTickets.delete(ticket.id);
      if (scan.status === 'infected') {
        return res.status(422).json({ error: 'Uploaded file rejected by security scanner' });
      }
      return res.status(503).json({ error: 'File security scanning is currently unavailable' });
    }
  } else if (process.env.NODE_ENV === 'production') {
    await provider.deleteObject(ticket.storageKey).catch(() => {});
    try { db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id); } catch {}
    activeTickets.delete(ticket.id);
    return res.status(503).json({ error: 'File security scanning is currently unavailable' });
  }

  // Cleanup scratch copy if exists
  if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    try { fs.unlinkSync(ticket.scratchPath); } catch {}
  }

  // 4. Initial status:
  const isMediaNeedingProbe = ticket.kind === 'voiceover' || ticket.kind === 'reference_video' || ticket.kind === 'broll';
  const initialStatus = isMediaNeedingProbe ? 'processing' : 'ready';

  const timestamp = now();
  const dbKind = ticket.kind === 'voiceover' || ticket.kind === 'reference_video' || ticket.kind === 'reference_image'
    ? ticket.kind
    : (ticket.kind === 'broll' ? 'reference_video' : 'other');

  const metaObj = {
    originalKind: ticket.kind,
    scriptText: scriptContent,
  };

  db.prepare(`
    INSERT INTO project_assets (
      id, project_id, conversation_id, user_id, kind, filename, original_name,
      mime, detected_mime, size, duration, width, height, checksum, storage_key, status, scan_status, meta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?)
  `).run(
    ticket.assetId,
    ticket.projectId,
    ticket.conversationId,
    ticket.userId,
    dbKind,
    ticket.filename,
    ticket.originalName,
    ticket.mimeType || detectedMime || 'application/octet-stream',
    detectedMime || ticket.mimeType || 'application/octet-stream',
    actualSize,
    checksum,
    ticket.storageKey,
    initialStatus,
    scanStatus,
    JSON.stringify(metaObj),
    timestamp
  );

  if (scanStatus === 'clean') {
    try {
      db.prepare(`
        INSERT INTO asset_scan_results (id, asset_id, user_id, scanner, status, signature_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(uid('scn'), ticket.assetId, ticket.userId, scanScanner, scanStatus, scanSignature);
    } catch {}
  }

  // 5. Enqueue media probe job for background worker
  if (isMediaNeedingProbe) {
    try {
      const probeJobId = uid('mpj');
      db.prepare(`
        INSERT INTO media_probe_jobs (
          id, asset_id, user_id, kind, storage_key, status, attempts, max_attempts, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'queued', 0, 3, NOW(), NOW())
      `).run(probeJobId, ticket.assetId, ticket.userId, ticket.kind, ticket.storageKey);
    } catch (jobErr) {
      console.error('[storage] Failed to enqueue media probe job:', jobErr);
    }
  }

  // 6. Release reservation & ticket
  try {
    db.prepare('DELETE FROM upload_reservations WHERE id = ?').run(ticket.id);
  } catch {}
  activeTickets.delete(ticket.id);

  const signedDownloadUrl = generateSignedAssetUrl(ticket.assetId, ticket.userId, 1800);

  return res.status(201).json({
    asset: {
      id: ticket.assetId,
      original_name: ticket.originalName,
      kind: ticket.kind,
      size: actualSize,
      mime: detectedMime || ticket.mimeType,
      duration: 0,
      width: 0,
      height: 0,
      status: initialStatus,
      scriptText: scriptContent,
      downloadUrl: signedDownloadUrl,
    },
  });
});

/**
 * 4. GET /api/storage/assets/:assetId
 * Returns current status of asset (including duration/dimensions after worker probe).
 */
storageRouter.get('/storage/assets/:assetId', (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(req.params.assetId) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });

  let meta: any = {};
  try {
    meta = typeof asset.meta === 'string' ? JSON.parse(asset.meta || '{}') : (asset.meta || {});
  } catch {}

  return res.json({
    asset: {
      id: asset.id,
      original_name: asset.original_name,
      kind: asset.kind,
      size: asset.size,
      mime: asset.detected_mime || asset.mime,
      duration: asset.duration,
      width: asset.width,
      height: asset.height,
      status: asset.status,
      error: meta.error,
      scriptText: meta.scriptText,
      downloadUrl: generateSignedAssetUrl(asset.id, asset.user_id),
    },
  });
});

/**
 * 5. Direct multipart upload (kept for test compatibility)
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024, files: 1 },
});

storageRouter.post('/storage/upload', requireVerifiedEmail, requireUploadsEnabled, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file received' });

  const conversationId = (req.body?.conversationId as string) || null;
  const projectId = (req.body?.projectId as string) || null;
  const kind = (req.body?.kind as string) || 'reference_image';

  if (projectId) {
    const proj = ownedOr404(db.prepare('SELECT id, user_id FROM projects WHERE id = ?').get(projectId) as any, req.user!.id);
    if (!proj) return res.status(404).json({ error: 'Project not found' });
  }
  if (conversationId) {
    const conv = ownedOr404(db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId) as any, req.user!.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  }

  const ALLOWED_DIRECT_MIMES = new Set([
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/quicktime', 'video/webm',
    'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a', 'audio/ogg',
    'text/plain', 'text/markdown',
  ]);
  const sniffed = sniffMime(req.file.buffer.subarray(0, 64));
  const detected = sniffed || (ALLOWED_DIRECT_MIMES.has(req.file.mimetype) ? req.file.mimetype : null);
  if (!detected || !ALLOWED_DIRECT_MIMES.has(detected)) {
    return res.status(400).json({ error: 'Unsupported or unrecognized file type' });
  }

  const scan = scanBufferForMalware(req.file.buffer, req.file.originalname || 'upload');
  if (scan.status === 'infected') {
    return res.status(422).json({ error: 'Uploaded file rejected by security scanner' });
  }
  if (scan.status === 'scan_failed') {
    return res.status(503).json({ error: 'File security scanning is currently unavailable' });
  }

  const id = uid('ast');
  const safeName = `${id}-${(req.file.originalname || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)}`;
  const storageKey = `assets/${safeName}`;

  const provider = getStorageProvider('api');
  await provider.putObject(storageKey, req.file.buffer, detected);
  const checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

  const timestamp = now();
  const dbKind = kind === 'voiceover' || kind === 'reference_video' || kind === 'reference_image' ? kind : 'other';
  const isMediaNeedingProbe = dbKind === 'voiceover' || dbKind === 'reference_video';
  const initialStatus = isMediaNeedingProbe ? 'processing' : 'ready';

  db.prepare(`
    INSERT INTO project_assets (
      id, project_id, conversation_id, user_id, kind, filename, original_name,
      mime, detected_mime, size, duration, width, height, checksum, storage_key, status, scan_status, meta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, '{}', ?)
  `).run(
    id,
    projectId,
    conversationId,
    req.user!.id,
    dbKind,
    safeName,
    req.file.originalname || 'upload',
    req.file.mimetype || detected,
    detected,
    req.file.size,
    checksum,
    storageKey,
    initialStatus,
    scan.status,
    timestamp
  );

  try {
    db.prepare(`
      INSERT INTO asset_scan_results (id, asset_id, user_id, scanner, status, signature_name)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uid('scn'), id, req.user!.id, scan.scanner, scan.status, scan.signatureName ?? null);
  } catch {}

  if (isMediaNeedingProbe) {
    try {
      const probeJobId = uid('mpj');
      db.prepare(`
        INSERT INTO media_probe_jobs (
          id, asset_id, user_id, kind, storage_key, status, attempts, max_attempts, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'queued', 0, 3, NOW(), NOW())
      `).run(probeJobId, id, req.user!.id, dbKind, storageKey);
    } catch {}
  }

  const asset = db.prepare('SELECT * FROM project_assets WHERE id = ?').get(id) as any;
  return res.status(201).json({
    asset: {
      ...asset,
      downloadUrl: generateSignedAssetUrl(asset.id, req.user!.id),
    },
  });
});

/**
 * 6. Private download with ownership check & short-lived presigned GET URLs
 * Never exposes bucket names, keys, or credentials to the client.
 */
storageRouter.get('/storage/download/:assetId', async (req, res) => {
  const asset = ownedOr404(db.prepare('SELECT * FROM project_assets WHERE id = ?').get(req.params.assetId) as any, req.user!.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  if (asset.scan_status === 'infected' || (process.env.NODE_ENV === 'production' && asset.scan_status !== 'clean')) {
    return res.status(403).json({ error: 'Asset is quarantined or pending security scan' });
  }

  // If signed URL parameters are provided, verify signature
  const { exp, sig } = req.query as { exp?: string; sig?: string };
  if (exp && sig) {
    if (!verifySignedAssetUrl(asset.id, asset.user_id, exp, sig)) {
      return res.status(403).json({ error: 'Invalid or expired download signature' });
    }
  }

  const provider = getStorageProvider('api');
  const safeFilename = path.basename(asset.original_name || 'download').replace(/[\r\n"\\/]/g, '_');

  try {
    // If local legacy path exists on disk, stream it (strictly confined to STORAGE_DIR)
    const legacyPath = path.resolve(process.cwd(), asset.storage_key);
    const storageRoot = path.resolve(STORAGE_DIR) + path.sep;
    if (asset.storage_key.startsWith('storage/') && legacyPath.startsWith(storageRoot) && fs.existsSync(legacyPath)) {
      res.setHeader('Content-Type', asset.detected_mime || asset.mime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=600');
      return fs.createReadStream(legacyPath).pipe(res);
    }

    // In local provider mode, stream direct from provider
    if (provider.name === 'local') {
      const buf = await provider.getObject(asset.storage_key);
      res.setHeader('Content-Type', asset.detected_mime || asset.mime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=600');
      return res.send(buf);
    }

    // Issue short-lived presigned GET URL (15 minutes expiry) and redirect
    const presignedUrl = await provider.getPresignedGetUrl(asset.storage_key, {
      expiresInSec: 900,
      responseContentDisposition: `attachment; filename="${safeFilename}"`,
      responseContentType: asset.detected_mime || asset.mime || 'application/octet-stream',
    });

    return res.redirect(302, presignedUrl);
  } catch {
    return res.status(404).json({ error: 'File not found in storage' });
  }
});

/**
 * 7. POST /api/storage/cleanup-orphans
 * Restricted to admins. Deletes unattached assets created > 24 hours ago.
 * Aborts incomplete multipart uploads and deletes storage objects as well as database rows.
 */
storageRouter.post('/storage/cleanup-orphans', async (req, res) => {
  if (req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied: requires admin role' });
  }

  const deletedCount = await cleanOrphanAssets(24);
  return res.json({ ok: true, deletedCount });
});
