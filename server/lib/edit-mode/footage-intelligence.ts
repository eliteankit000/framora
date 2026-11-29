import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import { sha256File, ffmpeg, probeMedia, HAS_FFMPEG, PYTHON, PY_DIR, run } from '../media.ts';
import { resolveContainedStoragePath } from '../media-probe-worker.ts';
import { getStorageProvider } from '../storage/index.ts';
import { runFfprobeJson, analyzeLoudness, detectFrozenFrames } from '../qa-verifier.ts';
import { executeBoundedEditAgentTx } from './agents.ts';

export type EditMediaRole =
  | 'raw_footage'
  | 'b_roll'
  | 'voiceover'
  | 'music'
  | 'sound_effect'
  | 'image_graphic'
  | 'logo_watermark'
  | 'font_file'
  | 'reference_video'
  | 'reference_image'
  | 'existing_framora_video'
  | 'flattened_video'
  | 'other';

export interface SilenceInterval {
  startSec: number;
  endSec: number;
  durationSec: number;
}

/**
 * Safely materializes an authorized project asset to a contained scratch path outside DB transactions.
 */
export async function resolveAssetToLocalPath(asset: { id: string; storage_key: string; original_name?: string }): Promise<{
  absPath: string;
  isTemp: boolean;
}> {
  const contained = resolveContainedStoragePath(asset.storage_key);
  if (contained && fs.existsSync(contained)) {
    return { absPath: contained, isTemp: false };
  }

  const directRel = !path.isAbsolute(asset.storage_key) && !asset.storage_key.includes('..')
    ? path.resolve(process.cwd(), asset.storage_key)
    : null;
  if (directRel && fs.existsSync(directRel)) {
    return { absPath: directRel, isTemp: false };
  }

  const scratchDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'assets');
  await fsp.mkdir(scratchDir, { recursive: true });
  const safeBase = path.basename(asset.original_name || asset.id).replace(/[^a-zA-Z0-9._-]/g, '_').slice(-48) || 'media.bin';
  const scratchPath = path.join(scratchDir, `${asset.id}-${safeBase}`);
  const provider = getStorageProvider('api');
  await provider.downloadToFile(asset.storage_key, scratchPath);
  return { absPath: scratchPath, isTemp: true };
}

export async function detectSilenceIntervals(filePath: string, noiseDb = '-36dB', minDuration = 0.55): Promise<SilenceInterval[]> {
  if (!HAS_FFMPEG) return [];
  const res = await ffmpeg([
    '-i', filePath,
    '-af', `silencedetect=noise=${noiseDb}:d=${minDuration}`,
    '-f', 'null', '-',
  ], { timeoutMs: 60_000 });

  const intervals: SilenceInterval[] = [];
  let curStart: number | null = null;
  for (const line of res.stderr.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*(-?\d+(?:\.\d+)?)/);
    if (startMatch) {
      curStart = Math.max(0, Number(startMatch[1]));
      continue;
    }
    const endMatch = line.match(/silence_end:\s*(-?\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(\d+(?:\.\d+)?)/);
    if (endMatch) {
      const endSec = Math.max(0, Number(endMatch[1]));
      const durSec = Math.max(0, Number(endMatch[2]));
      const startSec = curStart !== null ? curStart : Math.max(0, endSec - durSec);
      intervals.push({
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        durationSec: Number(durSec.toFixed(3)),
      });
      curStart = null;
    }
  }
  return intervals;
}

export async function detectSceneCutTimestamps(filePath: string, threshold = 0.25): Promise<number[]> {
  if (!HAS_FFMPEG) return [];
  const res = await ffmpeg([
    '-i', filePath,
    '-filter:v', `select='gt(scene,${threshold})',showinfo`,
    '-f', 'null', '-',
  ], { timeoutMs: 60_000 });
  const cuts: number[] = [];
  for (const line of res.stderr.split(/\r?\n/)) {
    const m = line.match(/pts_time:\s*(\d+(?:\.\d+)?)/);
    if (m) cuts.push(Number(Number(m[1]).toFixed(3)));
  }
  return cuts;
}

export async function registerEditMediaTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    assetId: string;
    mediaRole?: EditMediaRole;
    sourceOrigin?: 'uploaded' | 'native_framora_project' | 'flattened_import';
    sourceProjectId?: string | null;
    rightsConfirmed?: boolean;
    notes?: string;
  },
) {
  const proj = await tx.get<any>(`SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });

  const asset = await tx.get<any>(
    `SELECT * FROM project_assets WHERE id = ? AND user_id = ?`,
    [params.assetId, params.userId],
  );
  if (!asset) throw Object.assign(new Error('Authorized asset not found'), { status: 404 });
  if (asset.scan_status === 'infected') {
    throw Object.assign(new Error('Infected asset rejected from Edit Mode intake'), { status: 422 });
  }

  let effectiveRole: EditMediaRole = params.mediaRole || 'raw_footage';
  let effectiveOrigin: 'uploaded' | 'native_framora_project' | 'flattened_import' = params.sourceOrigin || 'uploaded';
  let isFlattenedWarning = false;

  if (effectiveRole === 'existing_framora_video' && params.sourceProjectId) {
    const srcProj = await tx.get<any>(`SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.sourceProjectId, params.userId]);
    if (!srcProj) throw Object.assign(new Error('Referenced FRAMORA source project not found'), { status: 404 });
    const nativeSb = await tx.get<any>(`SELECT id FROM cm_storyboards WHERE project_id = ? AND user_id = ? LIMIT 1`, [params.sourceProjectId, params.userId]);
    const nativeEmSb = await tx.get<any>(`SELECT id FROM em_edit_storyboards WHERE project_id = ? AND user_id = ? LIMIT 1`, [params.sourceProjectId, params.userId]);
    if (nativeSb || nativeEmSb) {
      effectiveOrigin = 'native_framora_project';
    } else {
      effectiveOrigin = 'flattened_import';
      isFlattenedWarning = true;
    }
  } else if (effectiveRole === 'flattened_video' || effectiveRole === 'existing_framora_video') {
    effectiveOrigin = 'flattened_import';
    isFlattenedWarning = true;
  }

  const checksum = asset.checksum || '';
  const dup = checksum
    ? await tx.get<{ asset_id: string }>(
        `SELECT asset_id FROM em_project_media WHERE project_id = ? AND user_id = ? AND checksum_sha256 = ? AND asset_id <> ? LIMIT 1`,
        [params.projectId, params.userId, checksum, asset.id],
      )
    : null;

  const existing = await tx.get<any>(
    `SELECT id FROM em_project_media WHERE project_id = ? AND asset_id = ? AND user_id = ?`,
    [params.projectId, asset.id, params.userId],
  );
  const ts = now();
  const id = existing?.id || uid('emmd');

  if (existing) {
    await tx.run(
      `UPDATE em_project_media
       SET media_role = ?, source_origin = ?, source_project_id = ?, is_flattened_warning = ?, rights_confirmed = ?, checksum_sha256 = ?, duplicate_of_asset_id = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        effectiveRole,
        effectiveOrigin,
        params.sourceProjectId ?? null,
        isFlattenedWarning,
        Boolean(params.rightsConfirmed),
        checksum,
        dup?.asset_id ?? null,
        params.notes ?? '',
        ts,
        id,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO em_project_media
       (id, user_id, project_id, asset_id, media_role, source_origin, source_project_id, inspection_status, is_flattened_warning, rights_confirmed, checksum_sha256, duplicate_of_asset_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.userId,
        params.projectId,
        asset.id,
        effectiveRole,
        effectiveOrigin,
        params.sourceProjectId ?? null,
        isFlattenedWarning,
        Boolean(params.rightsConfirmed),
        checksum,
        dup?.asset_id ?? null,
        params.notes ?? '',
        ts,
        ts,
      ],
    );
  }

  const row = await tx.get<any>(`SELECT * FROM em_project_media WHERE id = ?`, [id]);
  return row;
}

export async function analyzeProjectMediaOutsideTx(params: {
  userId: string;
  projectId: string;
  assetIds?: string[];
}) {
  const mediaRows = await withTransaction(
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'em_fetch_media_to_analyze' },
    async (tx) => {
      const proj = await tx.get<any>(`SELECT id FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
      if (!proj) throw Object.assign(new Error('Project not found'), { status: 404 });

      if (params.assetIds && params.assetIds.length > 0) {
        const out: any[] = [];
        for (const aid of params.assetIds) {
          const r = await tx.get<any>(
            `SELECT m.*, a.original_name, a.mime, a.detected_mime, a.storage_key, a.size, a.checksum
             FROM em_project_media m
             JOIN project_assets a ON a.id = m.asset_id
             WHERE m.project_id = ? AND m.user_id = ? AND m.asset_id = ?`,
            [params.projectId, params.userId, aid],
          );
          if (r) out.push(r);
        }
        return out;
      }

      return tx.all<any>(
        `SELECT m.*, a.original_name, a.mime, a.detected_mime, a.storage_key, a.size, a.checksum
         FROM em_project_media m
         JOIN project_assets a ON a.id = m.asset_id
         WHERE m.project_id = ? AND m.user_id = ?
         ORDER BY m.created_at ASC`,
        [params.projectId, params.userId],
      );
    },
  );

  const inspectionResults: Array<Record<string, unknown>> = [];
  const pyCmd = PYTHON;

  for (const row of mediaRows) {
    let local: { absPath: string; isTemp: boolean } | null = null;
    try {
      local = await resolveAssetToLocalPath({
        id: row.asset_id,
        storage_key: row.storage_key,
        original_name: row.original_name,
      });

      const checksum = await sha256File(local.absPath);
      const mime = String(row.detected_mime || row.mime || '');
      const isVideo = mime.startsWith('video/');
      const isAudio = mime.startsWith('audio/');
      const isImage = mime.startsWith('image/');

      let probeData: Record<string, unknown> = { checksum, mime };
      let loudnessData: Record<string, unknown> = {};
      let silenceIntervals: SilenceInterval[] = [];
      let frozenIntervals: Array<Record<string, unknown>> = [];
      let thumbnails: string[] = [];
      const segments: Array<Record<string, unknown>> = [];
      let cameraType = 'unknown';
      let lightingQuality = 'unknown';
      let audioQuality = 'unknown';
      let stabilityScore = 0.75;
      let sharpnessScore = 0.75;
      let subjectSummary = row.original_name || 'Media asset';

      if (isVideo) {
        const [ffp, pm, loud, silences, freezes, cuts] = await Promise.all([
          runFfprobeJson(local.absPath).catch(() => ({} as any)),
          probeMedia(local.absPath).catch(() => null),
          analyzeLoudness(local.absPath).catch(() => ({ integratedLufs: null, truePeakDbtp: null, lraLu: null, threshold: null })),
          detectSilenceIntervals(local.absPath).catch(() => []),
          detectFrozenFrames(local.absPath, '-60dB', 1.5).catch(() => []),
          detectSceneCutTimestamps(local.absPath, 0.25).catch(() => []),
        ]);

        const streams = (ffp as any)?.streams ?? [];
        const vStream = streams.find((s: any) => s.codec_type === 'video');
        const aStream = streams.find((s: any) => s.codec_type === 'audio');
        const duration = Number((ffp as any)?.format?.duration ?? pm?.duration ?? 0);
        const width = Number(vStream?.width ?? pm?.width ?? 0);
        const height = Number(vStream?.height ?? pm?.height ?? 0);

        probeData = {
          duration: Number(duration.toFixed(3)),
          width,
          height,
          fps: pm?.fps ?? 30,
          videoCodec: vStream?.codec_name ?? pm?.videoCodec ?? null,
          pixelFormat: vStream?.pix_fmt ?? null,
          audioCodec: aStream?.codec_name ?? pm?.audioCodec ?? null,
          hasAudio: Boolean(aStream ?? pm?.hasAudio),
          sampleRate: aStream?.sample_rate ? Number(aStream.sample_rate) : null,
          channels: aStream?.channels ?? null,
          bitrate: pm?.bitrate ?? null,
          checksum,
        };
        loudnessData = loud as Record<string, unknown>;
        silenceIntervals = silences;
        frozenIntervals = freezes.map((f) => ({ ...f }));

        // Extract sample thumbnails & compute visual metrics
        const workDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'frames', row.project_id, row.asset_id);
        await fsp.mkdir(workDir, { recursive: true });
        if (HAS_FFMPEG && duration > 0) {
          const sampleTimes = [
            Math.min(0.2, duration * 0.1),
            duration * 0.5,
            Math.max(0.1, duration * 0.85),
          ];
          for (let idx = 0; idx < sampleTimes.length; idx++) {
            const thumbFile = path.join(workDir, `thumb_${idx + 1}.jpg`);
            await ffmpeg([
              '-y', '-ss', String(sampleTimes[idx].toFixed(2)),
              '-i', local.absPath,
              '-frames:v', '1',
              '-vf', 'scale=320:-2',
              thumbFile,
            ], { timeoutMs: 30_000 });
            if (fs.existsSync(thumbFile)) {
              thumbnails.push(path.relative(process.cwd(), thumbFile).replace(/\\/g, '/'));
            }
          }
          const metricsOut = path.join(workDir, 'metrics.json');
          if (thumbnails.length > 0 && fs.existsSync(path.join(PY_DIR, 'analyze_media.py'))) {
            const pyRes = await run(pyCmd, [path.join(PY_DIR, 'analyze_media.py'), 'metrics', workDir, metricsOut], { timeoutMs: 30_000 });
            if (pyRes.code === 0 && fs.existsSync(metricsOut)) {
              const m = JSON.parse(fs.readFileSync(metricsOut, 'utf8'));
              const meanLum = Number(m?.brightness?.mean ?? 0.5);
              lightingQuality = meanLum < 0.22 ? 'underexposed' : meanLum > 0.85 ? 'overexposed' : 'balanced';
              sharpnessScore = Number(Math.min(1, Number(m?.edgeDensity?.mean ?? 0.15) * 4).toFixed(3));
              stabilityScore = Number(Math.max(0.25, 1 - Number(m?.frameDifference?.max ?? 0.15)).toFixed(3));
              probeData.visualMetrics = m;
            }
          }
        }

        if (aStream && loud.integratedLufs !== null) {
          audioQuality =
            loud.integratedLufs < -32
              ? 'quiet_speech'
              : loud.truePeakDbtp !== null && loud.truePeakDbtp > -0.5
                ? 'hot_peak_needs_normalization'
                : 'clean_speech';
        } else {
          audioQuality = aStream ? 'unmeasured' : 'no_audio';
        }

        cameraType = width > 0 && height > width
          ? 'vertical_handheld_or_social'
          : row.media_role === 'b_roll'
            ? 'b_roll_wide_or_detail'
            : 'talking_head_or_primary';

        // Build scene segments grounded in cuts (or equal windows if no hard cut)
        const boundaryPts = [0, ...cuts.filter((c) => c > 0.2 && c < duration - 0.2), duration].filter(
          (v, idx, arr) => idx === 0 || v - arr[idx - 1] >= 0.25,
        );
        if (boundaryPts.length < 2 && duration > 0) {
          boundaryPts.splice(0, boundaryPts.length, 0, duration);
        }

        const totalFreezes = freezes.reduce((acc, f) => acc + f.durationSec, 0);
        for (let i = 0; i < boundaryPts.length - 1; i++) {
          const sSec = Number(boundaryPts[i].toFixed(3));
          const eSec = Number(boundaryPts[i + 1].toFixed(3));
          const dSec = Number(Math.max(0.1, eSec - sSec).toFixed(3));
          const segSilence = silences
            .filter((sl) => sl.startSec < eSec && sl.endSec > sSec)
            .reduce((acc, sl) => acc + Math.min(eSec, sl.endSec) - Math.max(sSec, sl.startSec), 0);
          const speechRatio = Math.max(0, 1 - segSilence / dSec);
          const qualityScore = Number(
            Math.max(0.2, Math.min(1, 0.55 * speechRatio + 0.25 * sharpnessScore + 0.2 * stabilityScore - (totalFreezes > 1 ? 0.15 : 0))).toFixed(3),
          );
          segments.push({
            segmentIndex: i,
            startSec: sSec,
            endSec: eSec,
            durationSec: dSec,
            segmentKind: row.media_role === 'b_roll' ? 'broll_candidate' : segSilence / dSec > 0.75 ? 'silence' : 'scene',
            cameraFraming: width > height ? 'wide_landscape' : 'vertical_portrait',
            visualSummary: `${row.media_role.replace(/_/g, ' ')} segment ${i + 1} (${dSec.toFixed(1)}s) from ${row.original_name}`,
            energyScore: Number((0.4 + speechRatio * 0.5).toFixed(3)),
            qualityScore,
            takeGroup: row.media_role === 'raw_footage' ? 'take_main' : row.media_role,
            isBestTake: i === 0,
            tags: [row.media_role, cameraType, lightingQuality, audioQuality],
            thumbnailPath: thumbnails[Math.min(i, Math.max(0, thumbnails.length - 1))] ?? '',
          });
        }

        // Mark highest-quality segment as best take
        if (segments.length > 0) {
          let bestIdx = 0;
          for (let i = 1; i < segments.length; i++) {
            if (Number(segments[i].qualityScore) > Number(segments[bestIdx].qualityScore)) bestIdx = i;
          }
          segments.forEach((s, idx) => { s.isBestTake = idx === bestIdx; });
        }

        subjectSummary = `${width}x${height} ${row.media_role.replace(/_/g, ' ')} · ${duration.toFixed(2)}s · ${segments.length} segments`;
      } else if (isAudio) {
        const [ffp, pm, loud, silences] = await Promise.all([
          runFfprobeJson(local.absPath).catch(() => ({} as any)),
          probeMedia(local.absPath).catch(() => null),
          analyzeLoudness(local.absPath).catch(() => ({ integratedLufs: null, truePeakDbtp: null, lraLu: null, threshold: null })),
          detectSilenceIntervals(local.absPath).catch(() => []),
        ]);
        const duration = Number((ffp as any)?.format?.duration ?? pm?.duration ?? 0);
        probeData = {
          duration: Number(duration.toFixed(3)),
          audioCodec: pm?.audioCodec ?? 'unknown',
          hasAudio: true,
          checksum,
        };
        loudnessData = loud as Record<string, unknown>;
        silenceIntervals = silences;
        audioQuality = loud.integratedLufs !== null && loud.integratedLufs >= -30 ? 'clean_audio' : 'quiet_audio';
        cameraType = 'audio_only';
        if (duration > 0) {
          segments.push({
            segmentIndex: 0,
            startSec: 0,
            endSec: duration,
            durationSec: duration,
            segmentKind: 'speech',
            cameraFraming: 'none',
            visualSummary: `Audio track ${row.original_name} (${duration.toFixed(1)}s)`,
            energyScore: 0.7,
            qualityScore: 0.85,
            takeGroup: row.media_role,
            isBestTake: true,
            tags: [row.media_role, audioQuality],
            thumbnailPath: '',
          });
        }
        subjectSummary = `Audio track (${row.media_role}) · ${duration.toFixed(2)}s`;
      } else if (isImage) {
        cameraType = 'still_graphic';
        lightingQuality = 'balanced';
        probeData = { mime, checksum, width: 1080, height: 1920, duration: 3 };
        segments.push({
          segmentIndex: 0,
          startSec: 0,
          endSec: 3,
          durationSec: 3,
          segmentKind: 'shot',
          cameraFraming: 'still',
          visualSummary: `Graphic / overlay ${row.original_name}`,
          energyScore: 0.6,
          qualityScore: 0.9,
          takeGroup: row.media_role,
          isBestTake: true,
          tags: [row.media_role, 'graphic'],
          thumbnailPath: '',
        });
        subjectSummary = `Visual asset (${row.media_role}) · ${row.original_name}`;
      }

      // Check transcription capability honestly without fabricating speech words
      const txProviderConfigured = Boolean(process.env.OPENAI_API_KEY || process.env.WHISPER_CLI_PATH);

      await withTransaction(
        { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'em_save_media_analysis' },
        async (tx) => {
          const ts = now();
          await tx.run(
            `UPDATE em_project_media
             SET inspection_status = 'ready',
                 probe_json = ?,
                 loudness_json = ?,
                 frozen_intervals_json = ?,
                 silence_intervals_json = ?,
                 camera_type = ?,
                 lighting_quality = ?,
                 audio_quality = ?,
                 stability_score = ?,
                 sharpness_score = ?,
                 subject_summary = ?,
                 tags_json = ?,
                 thumbnail_paths_json = ?,
                 checksum_sha256 = ?,
                 updated_at = ?
             WHERE id = ? AND user_id = ?`,
            [
              JSON.stringify(probeData),
              JSON.stringify(loudnessData),
              JSON.stringify(frozenIntervals),
              JSON.stringify(silenceIntervals),
              cameraType,
              lightingQuality,
              audioQuality,
              stabilityScore,
              sharpnessScore,
              subjectSummary,
              JSON.stringify([row.media_role, cameraType, lightingQuality, audioQuality]),
              JSON.stringify(thumbnails),
              checksum,
              ts,
              row.id,
              params.userId,
            ],
          );

          await tx.run(`DELETE FROM em_media_segments WHERE media_id = ? AND user_id = ?`, [row.id, params.userId]);
          for (const seg of segments) {
            await tx.run(
              `INSERT INTO em_media_segments
               (id, user_id, project_id, media_id, asset_id, segment_index, start_sec, end_sec, duration_sec, segment_kind, camera_framing, visual_summary, energy_score, quality_score, take_group, is_best_take, tags_json, thumbnail_path, metadata_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                uid('emseg'),
                params.userId,
                params.projectId,
                row.id,
                row.asset_id,
                seg.segmentIndex,
                seg.startSec,
                seg.endSec,
                seg.durationSec,
                seg.segmentKind,
                seg.cameraFraming,
                seg.visualSummary,
                seg.energyScore,
                seg.qualityScore,
                seg.takeGroup,
                Boolean(seg.isBestTake),
                JSON.stringify(seg.tags),
                seg.thumbnailPath,
                JSON.stringify({ silenceIntervalsCount: silenceIntervals.length }),
                ts,
              ],
            );
          }

          const existingTr = await tx.get<any>(
            `SELECT id, status FROM em_transcripts WHERE project_id = ? AND asset_id = ? AND user_id = ?`,
            [params.projectId, row.asset_id, params.userId],
          );
          if (!existingTr) {
            await tx.run(
              `INSERT INTO em_transcripts
               (id, user_id, project_id, media_id, asset_id, status, provider, language, full_text, pause_markers_json, blocked_reason, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 'unavailable', 'en', '', ?, ?, ?, ?)`,
              [
                uid('emtr'),
                params.userId,
                params.projectId,
                row.id,
                row.asset_id,
                txProviderConfigured ? 'blocked' : 'blocked',
                JSON.stringify(silenceIntervals),
                'Automatic speech-to-text transcription requires configured transcription credentials (OPENAI_API_KEY / WHISPER_CLI_PATH) or user-supplied captions.',
                ts,
                ts,
              ],
            );
          }

          await executeBoundedEditAgentTx({
            tx,
            userId: params.userId,
            projectId: params.projectId,
            orchestratorRunId: uid('eor'),
            agentName: 'FootageInspectorAgent',
            input: { assetId: row.asset_id, mediaRole: row.media_role },
            executor: async () => ({
              output: {
                probeData,
                segmentsCount: segments.length,
                silenceIntervalsCount: silenceIntervals.length,
                cameraType,
                lightingQuality,
                audioQuality,
              },
              tokensUsed: 90,
            }),
          });
        },
      );

      inspectionResults.push({
        mediaId: row.id,
        assetId: row.asset_id,
        originalName: row.original_name,
        inspectionStatus: 'ready',
        probe: probeData,
        silenceIntervalsCount: silenceIntervals.length,
        segmentsCount: segments.length,
        cameraType,
        lightingQuality,
        audioQuality,
      });
    } catch (err: any) {
      await withTransaction(
        { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'em_mark_media_failed' },
        (tx) =>
          tx.run(`UPDATE em_project_media SET inspection_status = 'failed', notes = ?, updated_at = ? WHERE id = ?`, [
            String(err?.message ?? 'Analysis failed').slice(0, 300),
            now(),
            row.id,
          ]),
      );
      inspectionResults.push({
        mediaId: row.asset_id,
        status: 'failed',
        error: err?.message ?? 'Inspection failed',
      });
    } finally {
      if (local?.isTemp && fs.existsSync(local.absPath)) {
        try { fs.unlinkSync(local.absPath); } catch {}
      }
    }
  }

  return inspectionResults;
}

export async function attachTranscriptTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    assetId: string;
    language?: string;
    fullText: string;
    segments?: Array<{ startSec: number; endSec: number; text: string }>;
  },
) {
  const media = await tx.get<any>(
    `SELECT * FROM em_project_media WHERE project_id = ? AND asset_id = ? AND user_id = ?`,
    [params.projectId, params.assetId, params.userId],
  );
  if (!media) throw Object.assign(new Error('Project media record not found'), { status: 404 });

  const probe = typeof media.probe_json === 'string' ? JSON.parse(media.probe_json || '{}') : (media.probe_json || {});
  const totalDur = Math.max(1, Number(probe.duration ?? 5));
  const rawWords = params.fullText.trim().split(/\s+/).filter(Boolean);
  const fillerRegex = /^(um+|uh+|like|basically|actually|so)$/i;

  const builtSegments =
    params.segments && params.segments.length > 0
      ? params.segments
      : [{ startSec: 0, endSec: totalDur, text: params.fullText.trim() }];

  const wordsJson: Array<{ word: string; startSec: number; endSec: number; isFiller: boolean }> = [];
  if (rawWords.length > 0) {
    const step = totalDur / rawWords.length;
    for (let i = 0; i < rawWords.length; i++) {
      wordsJson.push({
        word: rawWords[i],
        startSec: Number((i * step).toFixed(3)),
        endSec: Number(((i + 1) * step).toFixed(3)),
        isFiller: fillerRegex.test(rawWords[i].replace(/[^a-zA-Z]/g, '')),
      });
    }
  }
  const fillers = wordsJson.filter((w) => w.isFiller);

  const silences = typeof media.silence_intervals_json === 'string'
    ? JSON.parse(media.silence_intervals_json || '[]')
    : (media.silence_intervals_json || []);

  const ts = now();
  const existing = await tx.get<any>(
    `SELECT id FROM em_transcripts WHERE project_id = ? AND asset_id = ? AND user_id = ?`,
    [params.projectId, params.assetId, params.userId],
  );
  const trId = existing?.id || uid('emtr');
  if (existing) {
    await tx.run(
      `UPDATE em_transcripts
       SET status = 'ready', provider = 'uploaded_captions', language = ?, full_text = ?, segments_json = ?, words_json = ?, pause_markers_json = ?, filler_markers_json = ?, blocked_reason = '', updated_at = ?
       WHERE id = ?`,
      [
        params.language || 'en',
        params.fullText.trim(),
        JSON.stringify(builtSegments),
        JSON.stringify(wordsJson),
        JSON.stringify(silences),
        JSON.stringify(fillers),
        ts,
        trId,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO em_transcripts
       (id, user_id, project_id, media_id, asset_id, status, provider, language, full_text, segments_json, words_json, pause_markers_json, filler_markers_json, blocked_reason, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'ready', 'uploaded_captions', ?, ?, ?, ?, ?, ?, '', ?, ?)`,
      [
        trId,
        params.userId,
        params.projectId,
        media.id,
        params.assetId,
        params.language || 'en',
        params.fullText.trim(),
        JSON.stringify(builtSegments),
        JSON.stringify(wordsJson),
        JSON.stringify(silences),
        JSON.stringify(fillers),
        ts,
        ts,
      ],
    );
  }

  return tx.get<any>(`SELECT * FROM em_transcripts WHERE id = ?`, [trId]);
}

export async function searchProjectMediaTx(
  tx: TxClient,
  params: { userId: string; projectId: string; query: string },
) {
  const tokens = params.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const segments = await tx.all<any>(
    `SELECT s.*, a.original_name, m.media_role, m.camera_type, m.lighting_quality, m.audio_quality
     FROM em_media_segments s
     JOIN project_assets a ON a.id = s.asset_id
     JOIN em_project_media m ON m.id = s.media_id
     WHERE s.project_id = ? AND s.user_id = ?
     ORDER BY s.quality_score DESC`,
    [params.projectId, params.userId],
  );
  const transcripts = await tx.all<any>(
    `SELECT t.*, a.original_name
     FROM em_transcripts t
     JOIN project_assets a ON a.id = t.asset_id
     WHERE t.project_id = ? AND t.user_id = ? AND t.status = 'ready'`,
    [params.projectId, params.userId],
  );

  const matches: Array<{
    mediaId: string;
    assetId: string;
    originalName: string;
    startSec: number;
    endSec: number;
    matchReason: string;
    score: number;
    isBestTake: boolean;
  }> = [];

  for (const seg of segments) {
    const hay = `${seg.visual_summary} ${seg.camera_framing} ${seg.media_role} ${seg.tags_json}`.toLowerCase();
    const hits = tokens.filter((t) => hay.includes(t));
    if (hits.length > 0 || (tokens.includes('best') && seg.is_best_take)) {
      matches.push({
        mediaId: seg.media_id,
        assetId: seg.asset_id,
        originalName: seg.original_name,
        startSec: Number(seg.start_sec),
        endSec: Number(seg.end_sec),
        matchReason: `Segment match (${hits.join(', ') || 'best take'}) · ${seg.visual_summary}`,
        score: Number((hits.length / tokens.length + (seg.is_best_take ? 0.2 : 0)).toFixed(3)),
        isBestTake: Boolean(seg.is_best_take),
      });
    }
  }

  for (const tr of transcripts) {
    const segs = typeof tr.segments_json === 'string' ? JSON.parse(tr.segments_json || '[]') : (tr.segments_json || []);
    for (const s of segs) {
      const txt = String(s.text || '').toLowerCase();
      const hits = tokens.filter((t) => txt.includes(t));
      if (hits.length > 0) {
        matches.push({
          mediaId: tr.media_id,
          assetId: tr.asset_id,
          originalName: tr.original_name,
          startSec: Number(s.startSec ?? 0),
          endSec: Number(s.endSec ?? 0),
          matchReason: `Transcript speech match (${hits.join(', ')}): "${String(s.text).slice(0, 80)}"`,
          score: Number((0.4 + hits.length / tokens.length).toFixed(3)),
          isBestTake: false,
        });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 20);
}
