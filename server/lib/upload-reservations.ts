import fs from 'node:fs';
import path from 'node:path';
import type { TxClient } from './pg-pool.ts';
import { STORAGE_DIR, withTransaction } from '../db.ts';
import { detectR1SchemaCapabilities, type UploadReservationStatus } from './r1-db-contract.ts';
import type { MultipartPartInput, StorageProvider } from './storage/types.ts';

export class UploadQuotaError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'UploadQuotaError';
  }
}

export interface DurableUploadTicket {
  id: string;
  userId: string;
  assetId: string;
  projectId: string | null;
  conversationId: string | null;
  storageKey: string;
  uploadId: string;
  uploadMode: 'presigned_put' | 'multipart' | 'direct_session';
  filename: string;
  originalName: string;
  kind: string;
  expectedMime: string;
  expectedSize: number;
  receivedSize: number;
  parts: MultipartPartInput[];
  scratchPath: string;
  status: UploadReservationStatus;
  checksumSha256: string | null;
  scanStatus: string;
  expiresAt: number;
}

export function mapUploadKindToAssetKind(kind: string): 'voiceover' | 'reference_video' | 'reference_image' | 'skill_package' | 'other' {
  if (kind === 'voiceover') return 'voiceover';
  if (kind === 'reference_video' || kind === 'broll') return 'reference_video';
  if (kind === 'reference_image') return 'reference_image';
  if (kind === 'skill_package') return 'skill_package';
  return 'other';
}

export function scratchPathForTicket(ticketId: string): string {
  const dir = path.join(STORAGE_DIR, 'temp');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${ticketId}.tmp`);
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function createUploadReservationTx(
  tx: TxClient,
  params: {
    ticketId: string;
    userId: string;
    assetId: string;
    projectId: string | null;
    conversationId: string | null;
    kind: string;
    filename: string;
    originalName: string;
    expectedMime: string;
    expectedSize: number;
    storageKey: string;
    uploadId: string;
    uploadMode: 'presigned_put' | 'multipart' | 'direct_session';
    expiresAt: number;
    maxTotalStorageBytes: number;
  },
): Promise<DurableUploadTicket> {
  // Lock user row to prevent concurrent upload-intent race bypassing quota
  await tx.get(`SELECT id FROM users WHERE id = ? FOR UPDATE`, [params.userId]);

  const caps = await detectR1SchemaCapabilities(tx);

  const assetTotalRow = await tx.get<{ total_bytes: number | string }>(
    `SELECT COALESCE(SUM(size), 0) AS total_bytes FROM project_assets WHERE user_id = ?`,
    [params.userId],
  );
  const currentTotal = Number(assetTotalRow?.total_bytes ?? 0);

  const reservedTotalRow = caps.hasUploadReservationsDurableColumns
    ? await tx.get<{ reserved_bytes: number | string }>(
        `SELECT COALESCE(SUM(expected_size), 0) AS reserved_bytes
         FROM upload_reservations
         WHERE user_id = ? AND expires_at > NOW() AND status IN ('initiated', 'uploading', 'confirming') AND asset_id IS NULL`,
        [params.userId],
      )
    : await tx.get<{ reserved_bytes: number | string }>(
        `SELECT COALESCE(SUM(expected_size), 0) AS reserved_bytes
         FROM upload_reservations
         WHERE user_id = ? AND expires_at > NOW()`,
        [params.userId],
      );
  const reservedTotal = Number(reservedTotalRow?.reserved_bytes ?? 0);

  if (currentTotal + reservedTotal + params.expectedSize > params.maxTotalStorageBytes) {
    throw new UploadQuotaError(
      'Storage limit reached for your account (500MB limit). Please remove older uploads to attach more media.',
    );
  }

  const scratchPath = scratchPathForTicket(params.ticketId);
  const ticket: DurableUploadTicket = {
    id: params.ticketId,
    userId: params.userId,
    assetId: params.assetId,
    projectId: params.projectId,
    conversationId: params.conversationId,
    storageKey: params.storageKey,
    uploadId: params.uploadId,
    uploadMode: params.uploadMode,
    filename: params.filename,
    originalName: params.originalName,
    kind: params.kind,
    expectedMime: params.expectedMime,
    expectedSize: params.expectedSize,
    receivedSize: 0,
    parts: [],
    scratchPath,
    status: 'initiated',
    checksumSha256: null,
    scanStatus: 'pending_scan',
    expiresAt: params.expiresAt,
  };

  const expiresIso = new Date(params.expiresAt).toISOString();
  if (caps.hasUploadReservationsDurableColumns) {
    await tx.run(
      `INSERT INTO upload_reservations (
        id, user_id, project_id, conversation_id, kind, filename, original_name, expected_mime,
        expected_size, storage_key, upload_mode, s3_upload_id, status, uploaded_bytes,
        parts_json, scan_status, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'initiated', 0, '[]'::jsonb, 'pending_scan', ?, NOW(), NOW())`,
      [
        params.ticketId,
        params.userId,
        params.projectId,
        params.conversationId,
        mapUploadKindToAssetKind(params.kind),
        params.filename,
        params.originalName,
        params.expectedMime,
        params.expectedSize,
        params.storageKey,
        params.uploadMode,
        params.uploadId,
        expiresIso,
      ],
    );
    // Persist full session metadata in upload_reservations.parts_json / or session meta when using 018;
    // also store original unmapped kind in meta if needed by creating quarantined placeholder? No double counting!
  } else {
    await tx.run(
      `INSERT INTO upload_reservations (id, user_id, expected_size, expires_at, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [params.ticketId, params.userId, params.expectedSize, expiresIso],
    );
    // Pre-018 durable backing in PostgreSQL project_assets with size = 0 (quarantine) so restarts never lose tickets
    // and quota is never double-counted alongside upload_reservations.expected_size.
    await tx.run(
      `INSERT INTO project_assets (
        id, project_id, conversation_id, user_id, kind, filename, original_name,
        mime, detected_mime, size, checksum, storage_key, status, scan_status, meta, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, 'quarantine', 'pending_scan', ?, NOW())`,
      [
        params.assetId,
        params.projectId,
        params.conversationId,
        params.userId,
        mapUploadKindToAssetKind(params.kind),
        params.filename,
        params.originalName,
        params.expectedMime,
        params.expectedMime,
        params.storageKey,
        JSON.stringify({
          ticketId: params.ticketId,
          uploadSession: {
            id: params.ticketId,
            assetId: params.assetId,
            uploadId: params.uploadId,
            uploadMode: params.uploadMode,
            kind: params.kind,
            expectedMime: params.expectedMime,
            expectedSize: params.expectedSize,
            receivedSize: 0,
            parts: [],
            scratchPath,
            status: 'initiated',
            expiresAt: params.expiresAt,
          },
        }),
      ],
    );
  }

  return ticket;
}

export async function getUploadReservationTx(
  tx: TxClient,
  ticketId: string,
  userId: string,
): Promise<DurableUploadTicket | null> {
  const caps = await detectR1SchemaCapabilities(tx);
  const resRow = await tx.get<Record<string, any>>(
    `SELECT * FROM upload_reservations WHERE id = ? AND user_id = ?`,
    [ticketId, userId],
  );
  if (!resRow) return null;

  if (caps.hasUploadReservationsDurableColumns) {
    const expMs = new Date(resRow.expires_at).getTime();
    return {
      id: resRow.id,
      userId: resRow.user_id,
      assetId: resRow.asset_id || `ast_${resRow.id.slice(4)}`,
      projectId: resRow.project_id ?? null,
      conversationId: resRow.conversation_id ?? null,
      storageKey: resRow.storage_key,
      uploadId: resRow.s3_upload_id || '',
      uploadMode: (resRow.upload_mode as any) || 'multipart',
      filename: resRow.filename || '',
      originalName: resRow.original_name || resRow.filename || '',
      kind: resRow.kind || 'other',
      expectedMime: resRow.expected_mime || 'application/octet-stream',
      expectedSize: Number(resRow.expected_size),
      receivedSize: Number(resRow.uploaded_bytes ?? 0),
      parts: safeParseJson<MultipartPartInput[]>(resRow.parts_json, []),
      scratchPath: scratchPathForTicket(resRow.id),
      status: (resRow.status as UploadReservationStatus) || 'initiated',
      checksumSha256: resRow.checksum_sha256 ?? null,
      scanStatus: resRow.scan_status || 'pending_scan',
      expiresAt: expMs,
    };
  }

  const assetRow = await tx.get<Record<string, any>>(
    `SELECT * FROM project_assets
     WHERE user_id = ? AND (meta::jsonb)->>'ticketId' = ?
     LIMIT 1`,
    [userId, ticketId],
  );
  if (!assetRow) return null;
  const meta = safeParseJson<Record<string, any>>(assetRow.meta, {});
  const sess = meta.uploadSession || {};
  const expMs = typeof sess.expiresAt === 'number' ? sess.expiresAt : new Date(resRow.expires_at).getTime();

  return {
    id: resRow.id,
    userId: resRow.user_id,
    assetId: assetRow.id,
    projectId: assetRow.project_id ?? null,
    conversationId: assetRow.conversation_id ?? null,
    storageKey: assetRow.storage_key,
    uploadId: String(sess.uploadId ?? ''),
    uploadMode: sess.uploadMode ?? 'multipart',
    filename: assetRow.filename,
    originalName: assetRow.original_name,
    kind: String(sess.kind ?? assetRow.kind),
    expectedMime: String(sess.expectedMime ?? assetRow.mime),
    expectedSize: Number(resRow.expected_size),
    receivedSize: Number(sess.receivedSize ?? 0),
    parts: Array.isArray(sess.parts) ? sess.parts : [],
    scratchPath: String(sess.scratchPath ?? scratchPathForTicket(resRow.id)),
    status: (sess.status as UploadReservationStatus) || 'initiated',
    checksumSha256: null,
    scanStatus: assetRow.scan_status || 'pending_scan',
    expiresAt: expMs,
  };
}

export async function updateUploadProgressTx(
  tx: TxClient,
  ticket: DurableUploadTicket,
  receivedSize: number,
  parts: MultipartPartInput[],
): Promise<void> {
  const caps = await detectR1SchemaCapabilities(tx);
  if (caps.hasUploadReservationsDurableColumns) {
    await tx.run(
      `UPDATE upload_reservations
       SET uploaded_bytes = ?, parts_json = ?, status = 'uploading', updated_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [receivedSize, JSON.stringify(parts), ticket.id, ticket.userId],
    );
    return;
  }

  const assetRow = await tx.get<{ meta: unknown }>(
    `SELECT meta FROM project_assets WHERE id = ? AND user_id = ? FOR UPDATE`,
    [ticket.assetId, ticket.userId],
  );
  if (!assetRow) return;
  const meta = safeParseJson<Record<string, any>>(assetRow.meta, {});
  const nextMeta = {
    ...meta,
    uploadSession: {
      ...(meta.uploadSession ?? {}),
      receivedSize,
      parts,
      status: 'uploading',
    },
  };
  await tx.run(`UPDATE project_assets SET meta = ? WHERE id = ? AND user_id = ?`, [
    JSON.stringify(nextMeta),
    ticket.assetId,
    ticket.userId,
  ]);
}

export async function completeUploadReservationTx(
  tx: TxClient,
  params: {
    ticket: DurableUploadTicket;
    detectedMime: string;
    actualSize: number;
    checksumSha256: string;
    assetStatus: 'ready' | 'processing' | 'quarantine' | 'rejected';
    scanStatus: 'pending_scan' | 'clean' | 'infected' | 'scan_failed';
    scannerName: string;
    signatureName: string | null;
    finalMeta: Record<string, unknown>;
    enqueueMediaProbe?: boolean;
    probeJobId?: string;
  },
): Promise<Record<string, any>> {
  const caps = await detectR1SchemaCapabilities(tx);
  const dbKind = mapUploadKindToAssetKind(params.ticket.kind);

  if (caps.hasUploadReservationsDurableColumns) {
    await tx.run(
      `INSERT INTO project_assets (
        id, project_id, conversation_id, user_id, kind, filename, original_name,
        mime, detected_mime, size, checksum, storage_key, status, scan_status, meta, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        params.ticket.assetId,
        params.ticket.projectId,
        params.ticket.conversationId,
        params.ticket.userId,
        dbKind,
        params.ticket.filename,
        params.ticket.originalName,
        params.ticket.expectedMime,
        params.detectedMime,
        params.actualSize,
        params.checksumSha256,
        params.ticket.storageKey,
        params.assetStatus,
        params.scanStatus,
        JSON.stringify(params.finalMeta),
      ],
    );
    await tx.run(
      `UPDATE upload_reservations
       SET status = 'completed', asset_id = ?, checksum_sha256 = ?, scan_status = ?, uploaded_bytes = ?, updated_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [params.ticket.assetId, params.checksumSha256, params.scanStatus, params.actualSize, params.ticket.id, params.ticket.userId],
    );
  } else {
    const existing = await tx.get<{ id: string }>(`SELECT id FROM project_assets WHERE id = ? AND user_id = ?`, [
      params.ticket.assetId,
      params.ticket.userId,
    ]);
    if (existing) {
      await tx.run(
        `UPDATE project_assets
         SET detected_mime = ?, size = ?, checksum = ?, status = ?, scan_status = ?, meta = ?, created_at = NOW()
         WHERE id = ? AND user_id = ?`,
        [
          params.detectedMime,
          params.actualSize,
          params.checksumSha256,
          params.assetStatus,
          params.scanStatus,
          JSON.stringify(params.finalMeta),
          params.ticket.assetId,
          params.ticket.userId,
        ],
      );
    } else {
      await tx.run(
        `INSERT INTO project_assets (
          id, project_id, conversation_id, user_id, kind, filename, original_name,
          mime, detected_mime, size, checksum, storage_key, status, scan_status, meta, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          params.ticket.assetId,
          params.ticket.projectId,
          params.ticket.conversationId,
          params.ticket.userId,
          dbKind,
          params.ticket.filename,
          params.ticket.originalName,
          params.ticket.expectedMime,
          params.detectedMime,
          params.actualSize,
          params.checksumSha256,
          params.ticket.storageKey,
          params.assetStatus,
          params.scanStatus,
          JSON.stringify(params.finalMeta),
        ],
      );
    }
    await tx.run(`DELETE FROM upload_reservations WHERE id = ? AND user_id = ?`, [params.ticket.id, params.ticket.userId]);
  }

  await tx.run(
    `INSERT INTO asset_scan_results (id, asset_id, user_id, scanner, status, signature_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [`scn_${params.ticket.assetId.slice(4)}`, params.ticket.assetId, params.ticket.userId, params.scannerName, params.scanStatus === 'pending_scan' ? 'clean' : params.scanStatus, params.signatureName],
  );

  if (params.enqueueMediaProbe && params.probeJobId) {
    await tx.run(
      `INSERT INTO media_probe_jobs (id, asset_id, user_id, kind, storage_key, status)
       VALUES (?, ?, ?, ?, ?, 'queued')`,
      [params.probeJobId, params.ticket.assetId, params.ticket.userId, params.ticket.kind, params.ticket.storageKey],
    );
  }

  return (await tx.get<Record<string, any>>(`SELECT * FROM project_assets WHERE id = ?`, [params.ticket.assetId]))!;
}

export async function abortUploadReservationTx(
  tx: TxClient,
  ticket: DurableUploadTicket,
  terminalStatus: 'aborted' | 'expired' = 'aborted',
): Promise<void> {
  const caps = await detectR1SchemaCapabilities(tx);
  if (caps.hasUploadReservationsDurableColumns) {
    await tx.run(
      `UPDATE upload_reservations SET status = ?, updated_at = NOW() WHERE id = ? AND user_id = ? AND status IN ('initiated','uploading','confirming')`,
      [terminalStatus, ticket.id, ticket.userId],
    );
  } else {
    await tx.run(
      `DELETE FROM project_assets WHERE id = ? AND user_id = ? AND status = 'quarantine' AND size = 0`,
      [ticket.assetId, ticket.userId],
    );
    await tx.run(`DELETE FROM upload_reservations WHERE id = ? AND user_id = ?`, [ticket.id, ticket.userId]);
  }
}

export async function cleanupExpiredUploadReservations(storage?: StorageProvider): Promise<number> {
  const rows = await withTransaction(
    { tenantId: null, userId: null, roleContext: 'admin', purpose: 'list_expired_upload_reservations' },
    (tx) =>
      tx.all<Record<string, any>>(
        `SELECT * FROM upload_reservations WHERE expires_at <= NOW()`,
      ),
  );

  let cleaned = 0;
  for (const row of rows) {
    await withTransaction(
      { tenantId: row.user_id, userId: row.user_id, roleContext: 'api', purpose: 'cleanup_expired_upload_reservation' },
      async (tx) => {
        const ticket = await getUploadReservationTx(tx, row.id, row.user_id);
        if (!ticket) {
          await tx.run(`DELETE FROM upload_reservations WHERE id = ? AND user_id = ?`, [row.id, row.user_id]);
          cleaned++;
          return;
        }
        if (ticket.status === 'completed') return;
        if (storage && ticket.uploadId) {
          await storage.abortMultipartUpload(ticket.storageKey, ticket.uploadId).catch(() => {});
        }
        if (storage && ticket.storageKey) {
          await storage.deleteObject(ticket.storageKey).catch(() => {});
        }
        if (ticket.scratchPath && fs.existsSync(ticket.scratchPath)) {
          try { fs.unlinkSync(ticket.scratchPath); } catch {}
        }
        await abortUploadReservationTx(tx, ticket, 'expired');
        cleaned++;
      },
    );
  }
  return cleaned;
}
