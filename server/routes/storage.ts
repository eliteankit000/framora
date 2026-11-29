import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { STORAGE_DIR, uid, withTransaction } from '../db.ts';
import { requireAuth, requireVerifiedEmail } from '../lib/auth.ts';
import { sniffMime } from '../lib/media.ts';
import { scanBufferForMalware } from '../lib/malware-scanner.ts';
import { cleanOrphanAssets, processNextMediaProbeJob, resolveContainedStoragePath } from '../lib/media-probe-worker.ts';
import { getStorageProvider, type MultipartPartInput } from '../lib/storage/index.ts';
import { sha256Hex } from '../lib/canonical-hash.ts';
import {
  abortUploadReservationTx,
  cleanupExpiredUploadReservations,
  completeUploadReservationTx,
  createUploadReservationTx,
  getUploadReservationTx,
  mapUploadKindToAssetKind,
  updateUploadProgressTx,
  UploadQuotaError,
} from '../lib/upload-reservations.ts';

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

async function isUploadsEnabledTx(tx: { get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined> }): Promise<boolean> {
  const row = await tx.get<{ value: string }>(`SELECT value FROM settings WHERE key = 'uploads_disabled'`);
  return row?.value !== 'true';
}

async function requireUploadsEnabled(req: any, res: any, next: any) {
  const userId = req.user?.id ?? null;
  const enabled = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'check_uploads_enabled' },
    (tx) => isUploadsEnabledTx(tx),
  );
  if (!enabled) {
    return res.status(503).json({ error: 'Uploads are temporarily disabled' });
  }
  return next();
}

/**
 * 1. POST /api/storage/upload-intent
 * Atomically checks storage quota & persists durable upload reservation in PostgreSQL (no in-memory Map).
 */
storageRouter.post('/storage/upload-intent', requireVerifiedEmail, requireUploadsEnabled, async (req, res) => {
  const userId = req.user!.id;
  const { filename, size, mimeType, kind, conversationId, projectId } = req.body || {};

  if (!filename || typeof filename !== 'string') {
    return res.status(400).json({ error: 'Filename is required' });
  }
  if (!size || typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
    return res.status(400).json({ error: 'Valid file size is required' });
  }
  const validKinds = ['script', 'voiceover', 'broll', 'reference_image', 'reference_video', 'other'];
  const uploadKind = validKinds.includes(kind) ? kind : 'other';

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

  const ticketId = uid('tkt');
  const assetId = uid('ast');
  const sanitizedName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'upload.bin';
  const storageKey = `assets/${assetId}-${sanitizedName}`;
  const effectiveMime = typeof mimeType === 'string' && mimeType ? mimeType : 'application/octet-stream';
  const chunkSize = 5 * 1024 * 1024;
  const totalParts = Math.max(1, Math.ceil(size / chunkSize));
  const expiresAt = Date.now() + 30 * 60 * 1000;

  // Validate project/conversation & quota in Tx1 before calling object storage network API.
  try {
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'validate_upload_intent' },
      async (tx) => {
        if (projectId) {
          const proj = await tx.get<{ id: string }>(
            `SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
            [projectId, userId],
          );
          if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });
        }
        if (conversationId) {
          const conv = await tx.get<{ id: string }>(
            `SELECT id FROM conversations WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
            [conversationId, userId],
          );
          if (!conv) throw Object.assign(new Error('Conversation not found'), { status: 404 });
        }
      },
    );
  } catch (err: any) {
    if (err?.status === 404) return res.status(404).json({ error: err.message });
    throw err;
  }

  // Initiate multipart outside open DB transaction.
  const provider = getStorageProvider('api');
  let uploadId = `up_${ticketId}`;
  const partUrls: { partNumber: number; url: string }[] = [];
  let uploadMode: 'multipart' | 'direct_session' = 'direct_session';
  try {
    const mp = await provider.createMultipartUpload(storageKey, effectiveMime);
    uploadId = mp.uploadId;
    uploadMode = 'multipart';
    for (let i = 1; i <= totalParts; i++) {
      const partUrl = await provider.getPresignedUploadPartUrl(storageKey, uploadId, i, 1800);
      partUrls.push({ partNumber: i, url: partUrl });
    }
  } catch {
    uploadMode = 'direct_session';
  }

  // Persist reservation transactionally (locks user row for atomic quota enforcement).
  try {
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'persist_upload_reservation' },
      (tx) =>
        createUploadReservationTx(tx, {
          ticketId,
          userId,
          assetId,
          projectId: projectId || null,
          conversationId: conversationId || null,
          kind: uploadKind,
          filename: sanitizedName,
          originalName: filename,
          expectedMime: effectiveMime,
          expectedSize: size,
          storageKey,
          uploadId,
          uploadMode,
          expiresAt,
          maxTotalStorageBytes: UPLOAD_LIMITS.totalUserQuota,
        }),
    );
  } catch (err: any) {
    if (uploadMode === 'multipart') {
      await provider.abortMultipartUpload(storageKey, uploadId).catch(() => {});
    }
    if (err instanceof UploadQuotaError) {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }

  return res.status(201).json({
    ticketId,
    assetId,
    uploadId,
    chunkSize,
    partUrls,
    uploadUrl: `/api/storage/upload-chunk/${ticketId}`,
    confirmUrl: `/api/storage/confirm-upload/${ticketId}`,
    statusUrl: `/api/storage/upload-status/${ticketId}`,
    expiresAt,
  });
});

/**
 * 2. PUT /api/storage/upload-chunk/:ticketId
 * Durable chunk ingestion using PostgreSQL reservation state (NO DB lock held while streaming).
 */
storageRouter.put('/storage/upload-chunk/:ticketId', requireVerifiedEmail, requireUploadsEnabled, async (req, res) => {
  const userId = req.user!.id;
  const ticketId = String(req.params.ticketId);

  const ticket = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'read_upload_ticket_for_chunk' },
    (tx) => getUploadReservationTx(tx, ticketId, userId),
  );
  if (!ticket) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }
  if (ticket.status === 'completed') {
    return res.status(409).json({ error: 'Upload ticket has already been finalized' });
  }
  if (Date.now() > ticket.expiresAt || ticket.status === 'expired' || ticket.status === 'aborted') {
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'expire_upload_ticket' },
      (tx) => abortUploadReservationTx(tx, ticket, 'expired'),
    );
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
      try { fs.unlinkSync(ticket.scratchPath); } catch {}
    }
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

  // Stream incoming HTTP payload OUTSIDE any DB transaction
  let incomingBuf: Buffer;
  try {
    incomingBuf = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      const hardCap = ticket.expectedSize + 64 * 1024;
      req.on('data', (c) => {
        const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
        total += buf.length;
        if (currentSize + total > hardCap) {
          req.destroy(new Error('Chunk exceeds declared upload size'));
          return;
        }
        chunks.push(buf);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  } catch (err: any) {
    return res.status(400).json({ error: `Failed to receive upload chunk: ${err?.message ?? 'stream error'}` });
  }

  fs.mkdirSync(path.dirname(ticket.scratchPath), { recursive: true });
  if (startOffset === 0 && !fs.existsSync(ticket.scratchPath)) {
    fs.writeFileSync(ticket.scratchPath, incomingBuf);
  } else {
    const fd = fs.openSync(ticket.scratchPath, fs.existsSync(ticket.scratchPath) ? 'r+' : 'w+');
    try {
      fs.writeSync(fd, incomingBuf, 0, incomingBuf.length, startOffset);
    } finally {
      fs.closeSync(fd);
    }
  }

  const actualSize = fs.statSync(ticket.scratchPath).size;
  const parts = [...ticket.parts];

  if (actualSize >= ticket.expectedSize || incomingBuf.length === ticket.expectedSize) {
    try {
      const provider = getStorageProvider('api');
      const uploadedPart = await provider.uploadPart(ticket.storageKey, ticket.uploadId, 1, fs.readFileSync(ticket.scratchPath));
      const idx = parts.findIndex((p) => p.partNumber === 1);
      if (idx >= 0) parts[idx] = { partNumber: uploadedPart.partNumber, etag: uploadedPart.etag };
      else parts.push({ partNumber: uploadedPart.partNumber, etag: uploadedPart.etag });
    } catch {
      // uploadFromFile fallback happens at confirm-upload
    }
  }

  // Short Tx2 to persist durable uploaded offset & part ETags in PostgreSQL
  await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'update_upload_progress' },
    (tx) => updateUploadProgressTx(tx, ticket, actualSize, parts),
  );

  return res.json({
    receivedBytes: actualSize,
    expectedSize: ticket.expectedSize,
    complete: actualSize >= ticket.expectedSize,
  });
});

storageRouter.get('/storage/upload-status/:ticketId', async (req, res) => {
  const userId = req.user!.id;
  const ticketId = String(req.params.ticketId);
  const ticket = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'get_upload_status' },
    (tx) => getUploadReservationTx(tx, ticketId, userId),
  );
  if (!ticket) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }
  const currentSize = ticket.scratchPath && fs.existsSync(ticket.scratchPath)
    ? fs.statSync(ticket.scratchPath).size
    : ticket.receivedSize;

  return res.json({
    ticketId,
    status: ticket.status,
    receivedBytes: currentSize,
    expectedSize: ticket.expectedSize,
    complete: currentSize >= ticket.expectedSize || ticket.status === 'completed',
    expiresAt: ticket.expiresAt,
  });
});

/**
 * 3. POST /api/storage/confirm-upload/:ticketId
 * Finalizes multipart upload, verifies magic bytes + malware scan outside DB locks,
 * then commits final project_assets + asset_scan_results + media_probe_jobs atomically.
 */
storageRouter.post('/storage/confirm-upload/:ticketId', requireVerifiedEmail, requireUploadsEnabled, async (req, res) => {
  const userId = req.user!.id;
  const ticketId = String(req.params.ticketId);

  const ticket = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'read_upload_ticket_for_confirm' },
    (tx) => getUploadReservationTx(tx, ticketId, userId),
  );
  if (!ticket) {
    return res.status(404).json({ error: 'Upload ticket not found or expired' });
  }
  if (ticket.status === 'completed') {
    return res.status(409).json({ error: 'Upload ticket already confirmed' });
  }
  if (Date.now() > ticket.expiresAt || ticket.status === 'expired' || ticket.status === 'aborted') {
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'expire_upload_on_confirm' },
      (tx) => abortUploadReservationTx(tx, ticket, 'expired'),
    );
    return res.status(410).json({ error: 'Upload ticket has expired' });
  }

  const provider = getStorageProvider('api');
  const clientParts = Array.isArray(req.body?.parts) ? (req.body.parts as MultipartPartInput[]) : null;
  const partsToComplete: MultipartPartInput[] = clientParts || ticket.parts;

  if (partsToComplete.length > 0) {
    try {
      await provider.completeMultipartUpload(ticket.storageKey, ticket.uploadId, partsToComplete);
    } catch {
      if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
        await provider.uploadFromFile(ticket.storageKey, ticket.scratchPath, ticket.expectedMime);
      }
    }
  } else if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    await provider.uploadFromFile(ticket.storageKey, ticket.scratchPath, ticket.expectedMime);
  }

  const head = await provider.headObject(ticket.storageKey);
  const actualSize = head?.size || (ticket.scratchPath && fs.existsSync(ticket.scratchPath) ? fs.statSync(ticket.scratchPath).size : 0);
  if (!actualSize || actualSize <= 0) {
    await provider.deleteObject(ticket.storageKey).catch(() => {});
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'abort_empty_upload' },
      (tx) => abortUploadReservationTx(tx, ticket, 'aborted'),
    );
    return res.status(400).json({ error: 'Uploaded file is empty (0 bytes)' });
  }

  let headerBuf = Buffer.alloc(0);
  try {
    headerBuf = Buffer.from(await provider.getObjectRange(ticket.storageKey, 0, 63));
  } catch {
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
      const fd = fs.openSync(ticket.scratchPath, 'r');
      const buf = Buffer.alloc(64);
      const bytesRead = fs.readSync(fd, buf, 0, 64, 0);
      fs.closeSync(fd);
      headerBuf = buf.subarray(0, bytesRead);
    }
  }

  let detectedMime = headerBuf.length > 0 ? sniffMime(headerBuf) : null;
  if (!detectedMime && ticket.kind === 'script') {
    detectedMime = ticket.expectedMime;
  }

  let scriptContent: string | undefined;
  const failCleanup = async () => {
    await provider.deleteObject(ticket.storageKey).catch(() => {});
    if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
      try { fs.unlinkSync(ticket.scratchPath); } catch {}
    }
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'cleanup_rejected_upload' },
      (tx) => abortUploadReservationTx(tx, ticket, 'aborted'),
    );
  };

  if (ticket.kind === 'script') {
    try {
      const fullBuf = ticket.scratchPath && fs.existsSync(ticket.scratchPath)
        ? fs.readFileSync(ticket.scratchPath)
        : Buffer.from(await provider.getObject(ticket.storageKey));
      const rawText = fullBuf.toString('utf8');
      if (rawText.includes('\0')) {
        await failCleanup();
        return res.status(400).json({ error: 'Uploaded script file contains invalid binary characters' });
      }
      scriptContent = rawText.slice(0, 50000);
      detectedMime = 'text/plain';
    } catch {
      await failCleanup();
      return res.status(400).json({ error: 'Could not read text from uploaded script file' });
    }
  } else if (ticket.kind === 'voiceover') {
    if (!detectedMime || (!detectedMime.startsWith('audio/') && detectedMime !== 'video/mp4')) {
      await failCleanup();
      return res.status(400).json({ error: 'Corrupt or unsupported audio content. Please provide an MP3 or WAV file.' });
    }
  } else if (ticket.kind === 'reference_video' || ticket.kind === 'broll') {
    if (!detectedMime || !detectedMime.startsWith('video/')) {
      await failCleanup();
      return res.status(400).json({ error: 'Corrupt or unsupported video content. Please provide an MP4 or WebM video.' });
    }
  } else if (ticket.kind === 'reference_image') {
    if (!detectedMime || !detectedMime.startsWith('image/')) {
      await failCleanup();
      return res.status(400).json({ error: 'Corrupt or unsupported image content. Please provide a JPEG, PNG, or WebP image.' });
    }
  }

  let scanBuf: Buffer | null = null;
  if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    scanBuf = fs.readFileSync(ticket.scratchPath);
  } else {
    try {
      scanBuf = Buffer.from(await provider.getObject(ticket.storageKey));
    } catch {
      scanBuf = null;
    }
  }
  const checksum = scanBuf ? sha256Hex(scanBuf) : sha256Hex(Buffer.from(ticket.storageKey));

  let scanStatus: 'pending_scan' | 'clean' | 'infected' | 'scan_failed' = 'clean';
  let scanScanner = 'heuristic';
  let scanSignature: string | null = null;

  if (scanBuf) {
    const scan = scanBufferForMalware(scanBuf, ticket.originalName || ticket.filename);
    scanStatus = scan.status;
    scanScanner = scan.scanner;
    scanSignature = scan.signatureName ?? null;
    if (scan.status === 'infected' || scan.status === 'scan_failed') {
      await failCleanup();
      if (scan.status === 'infected') {
        return res.status(422).json({ error: 'Uploaded file rejected by security scanner' });
      }
      return res.status(503).json({ error: 'File security scanning is currently unavailable' });
    }
  } else if (process.env.NODE_ENV === 'production') {
    await failCleanup();
    return res.status(503).json({ error: 'File security scanning is currently unavailable' });
  }

  if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
    try { fs.unlinkSync(ticket.scratchPath); } catch {}
  }

  const isMediaNeedingProbe = ticket.kind === 'voiceover' || ticket.kind === 'reference_video' || ticket.kind === 'broll';
  const initialStatus = isMediaNeedingProbe ? 'processing' : 'ready';

  await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'commit_confirmed_upload' },
    (tx) =>
      completeUploadReservationTx(tx, {
        ticket,
        detectedMime: detectedMime || ticket.expectedMime,
        actualSize,
        checksumSha256: checksum,
        assetStatus: initialStatus,
        scanStatus,
        scannerName: scanScanner,
        signatureName: scanSignature,
        finalMeta: { originalKind: ticket.kind, scriptText: scriptContent },
        enqueueMediaProbe: isMediaNeedingProbe,
        probeJobId: isMediaNeedingProbe ? uid('mpj') : undefined,
      }),
  );

  const signedDownloadUrl = generateSignedAssetUrl(ticket.assetId, ticket.userId, 1800);
  return res.status(201).json({
    asset: {
      id: ticket.assetId,
      original_name: ticket.originalName,
      kind: ticket.kind,
      size: actualSize,
      mime: detectedMime || ticket.expectedMime,
      duration: 0,
      width: 0,
      height: 0,
      status: initialStatus,
      scriptText: scriptContent,
      downloadUrl: signedDownloadUrl,
    },
  });
});

storageRouter.get('/storage/assets/:assetId', async (req, res) => {
  const userId = req.user!.id;
  let asset = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'get_storage_asset' },
    (tx) => tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ? AND user_id = ?`, [req.params.assetId, userId]),
  );
  if (!asset) return res.status(404).json({ error: 'Asset not found' });

  // Outside production, single-process dev/test hosts advance queued media probe jobs when status is polled
  if (process.env.NODE_ENV !== 'production' && asset.status === 'processing') {
    let drained = 0;
    while (drained < 5 && (await processNextMediaProbeJob('api-inline-probe').catch(() => false))) {
      drained++;
    }
    asset = (await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_storage_asset_refetch' },
      (tx) => tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ? AND user_id = ?`, [req.params.assetId, userId]),
    )) || asset;
  }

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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 },
});

storageRouter.post('/storage/upload', requireVerifiedEmail, requireUploadsEnabled, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file received' });
  const userId = req.user!.id;
  const conversationId = (req.body?.conversationId as string) || null;
  const projectId = (req.body?.projectId as string) || null;
  const kind = (req.body?.kind as string) || 'reference_image';

  const ALLOWED_DIRECT_MIMES = new Set([
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/quicktime', 'video/webm',
    'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a', 'audio/ogg',
    'text/plain', 'text/markdown',
  ]);
  const sniffed = sniffMime(req.file.buffer.subarray(0, 64));
  const isTextScript =
    kind === 'script' &&
    (req.file.mimetype === 'text/plain' || req.file.mimetype === 'text/markdown') &&
    !req.file.buffer.subarray(0, 1024).includes(0);
  const claimedBinaryMedia =
    req.file.mimetype.startsWith('video/') || req.file.mimetype.startsWith('audio/') || req.file.mimetype.startsWith('image/');
  const detected = sniffed || (isTextScript ? req.file.mimetype : null);
  if (!detected || !ALLOWED_DIRECT_MIMES.has(detected)) {
    return res.status(claimedBinaryMedia ? 415 : 400).json({ error: 'Unsupported or unrecognized file signature' });
  }

  const scan = scanBufferForMalware(req.file.buffer, req.file.originalname || 'upload');
  if (scan.status === 'infected') {
    return res.status(422).json({ error: 'Uploaded file rejected by security scanner' });
  }
  if (scan.status === 'scan_failed') {
    return res.status(503).json({ error: 'File security scanning is currently unavailable' });
  }

  try {
    await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'direct_upload_preflight' },
      async (tx) => {
        await tx.get(`SELECT id FROM users WHERE id = ? FOR UPDATE`, [userId]);
        if (projectId) {
          const proj = await tx.get(`SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [projectId, userId]);
          if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });
        }
        if (conversationId) {
          const conv = await tx.get(`SELECT id FROM conversations WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [conversationId, userId]);
          if (!conv) throw Object.assign(new Error('Conversation not found'), { status: 404 });
        }
        const totalRow = await tx.get<{ total_bytes: number }>(`SELECT COALESCE(SUM(size), 0)::bigint AS total_bytes FROM project_assets WHERE user_id = ?`, [userId]);
        if (Number(totalRow?.total_bytes ?? 0) + req.file!.size > UPLOAD_LIMITS.totalUserQuota) {
          throw Object.assign(new Error('Storage limit reached for your account (500MB limit).'), { status: 400 });
        }
      },
    );
  } catch (err: any) {
    if (err?.status) return res.status(err.status).json({ error: err.message });
    throw err;
  }

  const id = uid('ast');
  const sanitized = path.basename(req.file.originalname || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'file';
  const storageKey = `assets/${id}-${sanitized}`;
  const provider = getStorageProvider('api');
  await provider.putObject(storageKey, req.file.buffer, detected);

  const checksum = sha256Hex(req.file.buffer);
  const dbKind = mapUploadKindToAssetKind(kind);
  const isMedia = dbKind === 'voiceover' || dbKind === 'reference_video';
  const initialStatus = isMedia ? 'processing' : 'ready';

  const asset = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'direct_upload_commit' },
    async (tx) => {
      await tx.run(
        `INSERT INTO project_assets (
          id, project_id, conversation_id, user_id, kind, filename, original_name,
          mime, detected_mime, size, checksum, storage_key, status, scan_status, meta, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          id,
          projectId,
          conversationId,
          userId,
          dbKind,
          sanitized,
          req.file!.originalname || sanitized,
          req.file!.mimetype,
          detected,
          req.file!.size,
          checksum,
          storageKey,
          initialStatus,
          scan.status,
          JSON.stringify({ originalKind: kind }),
        ],
      );
      await tx.run(
        `INSERT INTO asset_scan_results (id, asset_id, user_id, scanner, status, signature_name) VALUES (?, ?, ?, ?, ?, ?)`,
        [`scn_${id.slice(4)}`, id, userId, scan.scanner, scan.status, scan.signatureName ?? null],
      );
      if (isMedia) {
        await tx.run(
          `INSERT INTO media_probe_jobs (id, asset_id, user_id, kind, storage_key, status) VALUES (?, ?, ?, ?, ?, 'queued')`,
          [uid('mpj'), id, userId, kind, storageKey],
        );
      }
      return tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ?`, [id]);
    },
  );

  return res.status(201).json({
    asset: {
      ...asset,
      downloadUrl: generateSignedAssetUrl(id, userId),
    },
  });
});

storageRouter.get('/storage/download/:assetId', async (req, res) => {
  const userId = req.user!.id;
  const asset = await withTransaction(
    { tenantId: userId, userId, roleContext: 'api', purpose: 'download_storage_asset' },
    (tx) => tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ? AND user_id = ?`, [req.params.assetId, userId]),
  );
  if (!asset) return res.status(404).json({ error: 'Asset not found' });
  if (asset.scan_status === 'infected' || (process.env.NODE_ENV === 'production' && asset.scan_status !== 'clean')) {
    return res.status(403).json({ error: 'Asset is quarantined or pending security scan' });
  }

  const { exp, sig } = req.query as { exp?: string; sig?: string };
  if (exp && sig) {
    if (!verifySignedAssetUrl(asset.id, asset.user_id, exp, sig)) {
      return res.status(403).json({ error: 'Invalid or expired download signature' });
    }
  }

  const provider = getStorageProvider('api');
  const safeFilename = path.basename(asset.original_name || 'download').replace(/[\r\n"\\/]/g, '_');

  try {
    if (provider.name === 'local') {
      const buf = await provider.getObject(asset.storage_key);
      res.setHeader('Content-Type', asset.detected_mime || asset.mime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=600');
      return res.send(buf);
    }
    const url = await provider.getPresignedGetUrl(asset.storage_key, {
      expiresInSec: 300,
      responseContentType: asset.detected_mime || asset.mime || 'application/octet-stream',
      responseContentDisposition: `attachment; filename="${safeFilename}"`,
    });
    return res.redirect(302, url);
  } catch {
    const contained = resolveContainedStoragePath(asset.storage_key, STORAGE_DIR);
    if (contained && fs.existsSync(contained)) {
      res.setHeader('Content-Type', asset.detected_mime || asset.mime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=600');
      return fs.createReadStream(contained).pipe(res);
    }
    return res.status(404).json({ error: 'Asset object missing from storage' });
  }
});

storageRouter.post('/storage/cleanup-orphans', async (req, res) => {
  if (req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied: requires admin role' });
  }

  const expiredCleaned = await cleanupExpiredUploadReservations(getStorageProvider('api')).catch(() => 0);
  const deletedCount = await cleanOrphanAssets(24);
  return res.json({ ok: true, deletedCount: deletedCount + expiredCleaned });
});
