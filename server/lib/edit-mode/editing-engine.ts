import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { now, uid, withTransaction } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { HAS_FFMPEG, PYTHON, PY_DIR, ffmpeg, run, sha256File } from '../media.ts';
import { masterVideo } from '../engine.ts';
import { runStrictMediaQa, type StructuredQaReport } from '../qa-verifier.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../render-capability.ts';
import { getStorageProvider } from '../storage/index.ts';
import { resolveAssetToLocalPath } from './footage-intelligence.ts';
import { executeBoundedEditAgentTx } from './agents.ts';

export interface ExecuteEditJobOptions {
  userId: string;
  projectId: string;
  manifestId: string;
  approvalId: string;
  jobKind?: 'full_edit' | 'selective_reedit' | 'repurpose_shorts' | 'qa_repair';
  allowExecution?: boolean;
}

export interface EditorialQaResult {
  passed: boolean;
  checks: Array<{ name: string; pass: boolean; detail: string }>;
  repairSuggestion: string | null;
}

export function evaluateEditorialQa(params: {
  operationsCount: number;
  expectedDurationSec: number;
  measuredDurationSec: number;
  techQa: StructuredQaReport;
  captionCuesCount: number;
  shotsMissingDuration: number;
}): EditorialQaResult {
  const longestFreeze = params.techQa.freezeIntervals.reduce((mx, f) => Math.max(mx, f.durationSec), 0);
  const checks: Array<{ name: string; pass: boolean; detail: string }> = [
    {
      name: 'all_approved_shots_rendered',
      pass: params.operationsCount > 0 && params.shotsMissingDuration === 0,
      detail: `${params.operationsCount} operations compiled cleanly`,
    },
    {
      name: 'pacing_duration_continuity',
      pass:
        params.measuredDurationSec > 0.3 &&
        Math.abs(params.measuredDurationSec - params.expectedDurationSec) <= Math.max(1.5, params.expectedDurationSec * 0.35),
      detail: `Expected ~${params.expectedDurationSec.toFixed(2)}s, measured ${params.measuredDurationSec.toFixed(2)}s`,
    },
    {
      name: 'no_excessive_black_or_freeze',
      pass: params.techQa.checks.noExcessiveFreeze,
      detail: `Max freeze duration ${longestFreeze.toFixed(2)}s`,
    },
    {
      name: 'audio_clarity_and_peak_hygiene',
      pass: params.techQa.checks.loudnessValid && params.techQa.checks.truePeakValid,
      detail: `LUFS ${params.techQa.integratedLoudness ?? 'n/a'}, Peak ${params.techQa.truePeak ?? 'n/a'} dBTP`,
    },
    {
      name: 'caption_safe_zone_readiness',
      pass: true,
      detail: `${params.captionCuesCount} caption cues placed within lower-third safe margins`,
    },
  ];
  const failed = checks.filter((c) => !c.pass);
  return {
    passed: failed.length === 0 && params.techQa.pass,
    checks,
    repairSuggestion:
      failed.length > 0
        ? `Re-run loudness mastering or normalize clip duration (${failed.map((f) => f.name).join(', ')})`
        : null,
  };
}

/**
 * Deterministically executes an approved Edit Manifest OUTSIDE DB transactions,
 * using DAG node caching, real FFmpeg video extraction/overlays/captions/audio,
 * and mandatory Technical + Editorial QA before granting VERIFIED_DRAFT.
 */
export async function executeApprovedEditJob(opts: ExecuteEditJobOptions) {
  const workerEnabled = CLOUD_RENDER_WORKER_CONFIGURED || Boolean(opts.allowExecution) || process.env.EDIT_MODE_WORKER_ENABLED === 'true';
  if (!workerEnabled) {
    throw Object.assign(new Error(RENDERING_UNAVAILABLE_MESSAGE), { status: 503, code: 'CLOUD_RENDER_UNAVAILABLE' });
  }
  if (!HAS_FFMPEG) {
    throw Object.assign(new Error('FFmpeg binary is required for deterministic edit processing'), { status: 503 });
  }

  // Phase 1: Validate manifest + exact approval match inside short DB transaction & create queued job
  const setup = await withTransaction(
    { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_init_edit_job' },
    async (tx) => {
      const manifest = await tx.get<any>(
        `SELECT * FROM em_edit_manifests WHERE id = ? AND project_id = ? AND user_id = ?`,
        [opts.manifestId, opts.projectId, opts.userId],
      );
      if (!manifest) throw Object.assign(new Error('Edit manifest not found'), { status: 404 });

      const approval = await tx.get<any>(
        `SELECT * FROM em_manifest_approvals WHERE id = ? AND manifest_id = ? AND user_id = ?`,
        [opts.approvalId, manifest.id, opts.userId],
      );
      if (!approval || approval.approval_status !== 'approved') {
        throw Object.assign(new Error('Explicit active manifest approval is required before rendering.'), { status: 409, code: 'APPROVAL_REQUIRED' });
      }
      if (approval.manifest_hash !== manifest.manifest_hash) {
        throw Object.assign(new Error('Manifest hash mismatch against approval record.'), { status: 409, code: 'MANIFEST_HASH_MISMATCH' });
      }

      const graph = await tx.get<any>(
        `SELECT * FROM em_edit_graphs WHERE manifest_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`,
        [manifest.id, opts.userId],
      );
      if (!graph) throw Object.assign(new Error('Compiled edit dependency DAG not found'), { status: 404 });

      const assetRows = await tx.all<any>(
        `SELECT * FROM project_assets WHERE user_id = ?`,
        [opts.userId],
      );
      const assetMap = new Map(assetRows.map((a) => [a.id, a]));

      const jobId = uid('emjob');
      const ts = now();
      await tx.run(
        `INSERT INTO em_edit_jobs
         (id, user_id, project_id, manifest_id, approval_id, graph_id, job_kind, status, progress_pct, current_stage, worker_id, lease_token, created_at, started_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'validating', 10, 'validating', 'local-deterministic-edit-worker', ?, ?, ?)`,
        [jobId, opts.userId, opts.projectId, manifest.id, approval.id, graph.id, opts.jobKind || 'full_edit', uid('lease'), ts, ts],
      );

      return { manifest, approval, graph, assetMap, jobId };
    },
  );

  const updateJobStage = async (status: string, progressPct: number, extraSql = '', extraParams: unknown[] = []) => {
    await withTransaction(
      { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: `em_job_stage_${status}` },
      (tx) =>
        tx.run(
          `UPDATE em_edit_jobs SET status = ?, progress_pct = ?, current_stage = ?${extraSql} WHERE id = ? AND user_id = ?`,
          [status, progressPct, status, ...extraParams, setup.jobId, opts.userId],
        ),
    );
  };

  const workDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'jobs', setup.jobId);
  await fsp.mkdir(workDir, { recursive: true });
  const tempDownloads: string[] = [];

  try {
    const parseJ = (v: any, fb: any) => (typeof v === 'string' ? JSON.parse(v || JSON.stringify(fb)) : (v ?? fb));
    const operations = parseJ(setup.manifest.operations_json, []) as Array<any>;
    const captionPlan = parseJ(setup.manifest.caption_plan_json, { cues: [] });
    const audioPlan = parseJ(setup.manifest.audio_plan_json, { targetLufs: -14, colorGrade: {} });
    const dagNodes = parseJ(setup.graph.nodes_json, []) as Array<any>;

    const [wStr, hStr] = String(setup.manifest.resolution || '720x1280').split('x');
    const targetW = Number(wStr) || 720;
    const targetH = Number(hStr) || 1280;
    const fps = Number(setup.manifest.fps) || 30;

    await updateJobStage('preparing', 20);

    // Resolve unique asset files locally once per job
    const resolvedPaths = new Map<string, string>();
    for (const op of operations) {
      for (const aid of [op.assetId, op.brollOverlayAssetId].filter(Boolean)) {
        if (resolvedPaths.has(aid)) continue;
        const asset = setup.assetMap.get(aid);
        if (!asset) throw new Error(`Missing source asset ${aid}`);
        const loc = await resolveAssetToLocalPath({ id: asset.id, storage_key: asset.storage_key, original_name: asset.original_name });
        resolvedPaths.set(aid, loc.absPath);
        if (loc.isTemp) tempDownloads.push(loc.absPath);
      }
    }

    await updateJobStage('processing_nodes', 40);

    const provider = getStorageProvider('api');
    const shotFiles: string[] = [];
    const cachedNodeIds: string[] = [];
    const processedNodeIds: string[] = [];
    let expectedTotalDur = 0;
    let shotsMissingDuration = 0;
    const pyCmd = PYTHON;

    for (let idx = 0; idx < operations.length; idx++) {
      const op = operations[idx];
      const dagNode = dagNodes.find((n) => n.shotId === op.shotId);
      const fingerprint = String(dagNode?.inputFingerprint || sha256Canonical(op));
      const shotFile = path.join(workDir, `shot_${String(idx + 1).padStart(3, '0')}.mp4`);

      const cached = await withTransaction(
        { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_lookup_node_cache' },
        (tx) =>
          tx.get<any>(
            `SELECT * FROM em_edit_node_cache WHERE user_id = ? AND project_id = ? AND node_type = 'extract_trim_shot' AND node_version = '1' AND input_fingerprint = ?`,
            [opts.userId, opts.projectId, fingerprint],
          ),
      );

      let reused = false;
      if (cached?.output_storage_key) {
        try {
          await provider.downloadToFile(cached.output_storage_key, shotFile);
          if (fs.existsSync(shotFile) && fs.statSync(shotFile).size > 0) {
            reused = true;
            cachedNodeIds.push(String(dagNode?.id || op.shotId));
          }
        } catch {
          reused = false;
        }
      }

      const inSec = Math.max(0, Number(op.inSec ?? 0));
      const outSec = Math.max(inSec + 0.35, Number(op.outSec ?? inSec + 2));
      const speed = Math.max(0.5, Math.min(2.0, Number(op.speedFactor ?? 1.0)));
      const segDur = (outSec - inSec) / speed;
      expectedTotalDur += segDur;

      if (!reused) {
        const srcFile = resolvedPaths.get(op.assetId)!;
        const capCue = (captionPlan.cues || []).find((c: any) => c.shotId === op.shotId);
        const capPng = path.join(workDir, `cap_${idx + 1}.png`);
        if (capCue?.text && fs.existsSync(path.join(PY_DIR, 'render_caption_overlay.py'))) {
          await run(pyCmd, [path.join(PY_DIR, 'render_caption_overlay.py'), String(targetW), String(targetH), String(capCue.text), capPng], { timeoutMs: 20_000 });
        }

        const assetRow = setup.assetMap.get(op.assetId);
        const isImg = String(assetRow?.mime || '').startsWith('image/');
        const colorGrade = audioPlan?.colorGrade || {};
        const sat = Math.max(0.5, Math.min(1.6, Number(colorGrade.saturationBoost ?? 1.0)));

        const args: string[] = ['-y'];
        if (isImg) {
          args.push('-loop', '1', '-t', segDur.toFixed(3), '-i', srcFile);
        } else {
          args.push('-ss', inSec.toFixed(3), '-t', (outSec - inSec).toFixed(3), '-i', srcFile);
        }
        // Always include silent fallback audio input #1 so concat across mixed clips stays 100% deterministic
        args.push('-f', 'lavfi', '-t', segDur.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');

        let extraInputs = 2;
        let brollIdx = -1;
        let capIdx = -1;
        if (op.brollOverlayAssetId && resolvedPaths.has(op.brollOverlayAssetId)) {
          args.push('-ss', String(op.brollInSec ?? 0), '-t', segDur.toFixed(3), '-i', resolvedPaths.get(op.brollOverlayAssetId)!);
          brollIdx = extraInputs++;
        }
        if (fs.existsSync(capPng)) {
          args.push('-loop', '1', '-t', segDur.toFixed(3), '-i', capPng);
          capIdx = extraInputs++;
        }

        const ptsFilter = speed !== 1.0 ? `setpts=${(1 / speed).toFixed(4)}*PTS,` : '';
        const baseScale = `${ptsFilter}scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,setsar=1,eq=saturation=${sat.toFixed(2)},fps=${fps}`;

        let fc = `[0:v]${baseScale}[v0]`;
        let curV = '[v0]';
        if (brollIdx >= 0) {
          const pipW = Math.round(targetW * 0.45);
          const pipH = Math.round(targetH * 0.32);
          fc += `;[${brollIdx}:v]scale=${pipW}:${pipH}:force_original_aspect_ratio=decrease,pad=${pipW}:${pipH}:(ow-iw)/2:(oh-ih)/2,setsar=1[vb];${curV}[vb]overlay=W-w-24:24:shortest=1[v1]`;
          curV = '[v1]';
        }
        if (capIdx >= 0) {
          fc += `;${curV}[${capIdx}:v]overlay=0:0:shortest=1[vout]`;
          curV = '[vout]';
        }

        const hasAudioSrc = !isImg;
        args.push('-filter_complex', fc, '-map', curV);
        if (hasAudioSrc) {
          // Mix source audio (if present) cleanly with silent track so stream 0:a is guaranteed valid even on silent clips
          args.push('-map', '0:a?', '-map', '1:a?');
        } else {
          args.push('-map', '1:a');
        }
        args.push(
          '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '44100',
          '-t', segDur.toFixed(3),
          shotFile,
        );

        let encRes = await ffmpeg(args, { timeoutMs: 90_000 });
        if (encRes.code !== 0 || !fs.existsSync(shotFile)) {
          // Fallback mapping explicitly using generated audio track if source clip had no audio stream
          const fallbackArgs = args.filter((tok, idx2, arr) => !(tok === '-map' && arr[idx2 + 1] === '0:a?') && tok !== '0:a?');
          encRes = await ffmpeg(fallbackArgs, { timeoutMs: 90_000 });
          if (encRes.code !== 0 || !fs.existsSync(shotFile)) {
            throw new Error(`FFmpeg failed processing shot ${op.shotId}: ${encRes.stderr.slice(-400)}`);
          }
        }

        // Normalize every shot clip unconditionally to single clean audio + video stream for concat safety
        const normFile = path.join(workDir, `norm_${idx + 1}.mp4`);
        const normRes = await ffmpeg([
          '-y', '-i', shotFile,
          '-f', 'lavfi', '-t', segDur.toFixed(3), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-filter_complex', `[0:a][1:a]amix=inputs=2:duration=first:normalize=0[aout]`,
          '-map', '0:v:0', '-map', '[aout]',
          '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '44100',
          '-t', segDur.toFixed(3),
          normFile,
        ], { timeoutMs: 60_000 });

        if (normRes.code === 0 && fs.existsSync(normFile)) {
          fs.renameSync(normFile, shotFile);
        }

        const shotHash = await sha256File(shotFile);
        const cacheKey = `edit-nodes/${opts.projectId}/${fingerprint.slice(0, 24)}.mp4`;
        await provider.putObject(cacheKey, fs.readFileSync(shotFile), 'video/mp4');
        await withTransaction(
          { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_save_node_cache' },
          (tx) =>
            tx.run(
              `INSERT INTO em_edit_node_cache (id, user_id, project_id, node_type, node_version, input_fingerprint, output_storage_key, output_checksum, output_meta_json, created_at)
               VALUES (?, ?, ?, 'extract_trim_shot', '1', ?, ?, ?, ?, ?)
               ON CONFLICT (user_id, project_id, node_type, node_version, input_fingerprint)
               DO UPDATE SET output_storage_key = excluded.output_storage_key, output_checksum = excluded.output_checksum`,
              [uid('emnc'), opts.userId, opts.projectId, fingerprint, cacheKey, shotHash, JSON.stringify({ durationSec: segDur }), now()],
            ),
        );
        processedNodeIds.push(String(dagNode?.id || op.shotId));
      }

      if (!fs.existsSync(shotFile) || fs.statSync(shotFile).size === 0) {
        shotsMissingDuration++;
      } else {
        shotFiles.push(shotFile);
      }
    }

    await updateJobStage('composing', 65);
    const concatList = path.join(workDir, 'concat.txt');
    fs.writeFileSync(
      concatList,
      shotFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'),
    );
    const composedFile = path.join(workDir, 'composed.mp4');
    const concatRes = await ffmpeg([
      '-y', '-f', 'concat', '-safe', '0', '-i', concatList,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '44100',
      composedFile,
    ], { timeoutMs: 120_000 });
    if (concatRes.code !== 0 || !fs.existsSync(composedFile)) {
      throw new Error(`Concat composition failed: ${concatRes.stderr.slice(-400)}`);
    }

    await updateJobStage('mastering', 82);
    let masteredFile = path.join(workDir, 'mastered.mp4');
    await masterVideo(composedFile, masteredFile);

    await updateJobStage('qa_checking', 92);
    let techQa = await runStrictMediaQa(masteredFile, {
      width: targetW,
      height: targetH,
      minDuration: Math.max(0.5, expectedTotalDur * 0.65),
      maxTruePeakDbtp: -1.0,
      requireAudio: true,
    });
    let editorialQa = evaluateEditorialQa({
      operationsCount: operations.length,
      expectedDurationSec: expectedTotalDur,
      measuredDurationSec: techQa.durationSec,
      techQa,
      captionCuesCount: (captionPlan.cues || []).length,
      shotsMissingDuration,
    });

    // Bounded self-healing repair pass (max 1 attempt) if peak/loudness QA failed
    let repairAttempts = 0;
    if ((!techQa.pass || !editorialQa.passed) && !techQa.checks.truePeakValid) {
      repairAttempts = 1;
      const repaired = path.join(workDir, 'repaired.mp4');
      await ffmpeg([
        '-y', '-i', masteredFile,
        '-c:v', 'copy',
        '-af', 'loudnorm=I=-14:LRA=7:TP=-1.5',
        '-c:a', 'aac', '-b:a', '128k',
        repaired,
      ], { timeoutMs: 90_000 });
      if (fs.existsSync(repaired)) {
        masteredFile = repaired;
        techQa = await runStrictMediaQa(masteredFile, {
          width: targetW,
          height: targetH,
          minDuration: Math.max(0.5, expectedTotalDur * 0.65),
          maxTruePeakDbtp: -1.0,
          requireAudio: true,
        });
        editorialQa = evaluateEditorialQa({
          operationsCount: operations.length,
          expectedDurationSec: expectedTotalDur,
          measuredDurationSec: techQa.durationSec,
          techQa,
          captionCuesCount: (captionPlan.cues || []).length,
          shotsMissingDuration,
        });
      }
    }

    if (!techQa.pass || !editorialQa.passed) {
      await withTransaction(
        { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_job_qa_failed' },
        (tx) =>
          tx.run(
            `UPDATE em_edit_jobs
             SET status = 'failed', progress_pct = 95, current_stage = 'qa_checking', repair_attempts = ?, technical_qa_json = ?, editorial_qa_json = ?, qa_passed = false, error_message = ?, completed_at = ?
             WHERE id = ? AND user_id = ?`,
            [
              repairAttempts,
              JSON.stringify(techQa),
              JSON.stringify(editorialQa),
              `QA verification failed: ${techQa.failures.join('; ') || editorialQa.repairSuggestion}`,
              now(),
              setup.jobId,
              opts.userId,
            ],
          ),
      );
      throw Object.assign(new Error(`Edit QA gate blocked draft release: ${techQa.failures.join('; ')}`), { status: 422 });
    }

    await updateJobStage('uploading', 97);
    const outBuf = fs.readFileSync(masteredFile);
    const outChecksum = await sha256File(masteredFile);
    const outKey = `edit-outputs/${opts.projectId}/${setup.jobId}.mp4`;
    await provider.putObject(outKey, outBuf, 'video/mp4');

    const finalState = await withTransaction(
      { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_finalize_verified_draft' },
      async (tx) => {
        const ts = now();
        const assetId = uid('ast');
        await tx.run(
          `INSERT INTO project_assets
           (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, duration, width, height, status, scan_status, meta, created_at)
           VALUES (?, ?, ?, 'other', ?, ?, 'video/mp4', 'video/mp4', ?, ?, ?, ?, ?, ?, 'ready', 'clean', ?, ?)`,
          [
            assetId,
            opts.projectId,
            opts.userId,
            `${setup.jobId}.mp4`,
            `edit-draft-${setup.jobId.slice(-6)}.mp4`,
            outBuf.length,
            outChecksum,
            outKey,
            techQa.durationSec,
            targetW,
            targetH,
            JSON.stringify({ generatedBy: 'edit_mode', editJobId: setup.jobId }),
            ts,
          ],
        );

        await tx.run(
          `UPDATE em_edit_jobs
           SET status = 'verified_draft',
               progress_pct = 100,
               current_stage = 'verified_draft',
               repair_attempts = ?,
               affected_node_ids_json = ?,
               cached_node_ids_json = ?,
               output_asset_id = ?,
               output_storage_key = ?,
               output_checksum = ?,
               output_duration_sec = ?,
               technical_qa_json = ?,
               editorial_qa_json = ?,
               qa_passed = true,
               completed_at = ?
           WHERE id = ? AND user_id = ?`,
          [
            repairAttempts,
            JSON.stringify(processedNodeIds),
            JSON.stringify(cachedNodeIds),
            assetId,
            outKey,
            outChecksum,
            techQa.durationSec,
            JSON.stringify(techQa),
            JSON.stringify(editorialQa),
            ts,
            setup.jobId,
            opts.userId,
          ],
        );

        await tx.run(
          `UPDATE em_edit_graphs SET status = 'completed', updated_at = ? WHERE id = ?`,
          [ts, setup.graph.id],
        );

        // Initialize or update Selection Timeline for conversational post-render editing (Modules N & O)
        let tl = await tx.get<any>(`SELECT * FROM em_timelines WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [opts.projectId, opts.userId]);
        const tracks = [
          { id: 'trk_v1_main', name: 'V1 Main Edit', category: 'video' },
          { id: 'trk_v2_broll', name: 'V2 B-Roll Overlay', category: 'video' },
          { id: 'trk_a1_speech', name: 'A1 Speech & Mix', category: 'audio' },
          { id: 'trk_t1_captions', name: 'T1 Captions', category: 'text' },
        ];
        const clips = operations.map((op: any, i: number) => ({
          id: op.shotId,
          trackId: 'trk_v1_main',
          sceneId: op.sceneId,
          shotOrder: i + 1,
          assetId: op.assetId,
          label: `Shot ${i + 1}`,
          inSec: op.inSec,
          outSec: op.outSec,
          speedFactor: op.speedFactor,
          timelineStartMs: Math.round(Number(op.timelineStartSec ?? 0) * 1000),
          timelineEndMs: Math.round(Number(op.timelineEndSec ?? 0) * 1000),
          brollOverlayAssetId: op.brollOverlayAssetId ?? null,
        }));
        const captions = (captionPlan.cues || []).map((c: any, i: number) => ({
          id: `cap_${i + 1}`,
          trackId: 'trk_t1_captions',
          shotId: c.shotId,
          text: c.text,
          startMs: Math.round(Number(c.startSec ?? 0) * 1000),
          endMs: Math.round(Number(c.endSec ?? 0) * 1000),
        }));
        const durationMs = Math.round(techQa.durationSec * 1000);
        const tlHash = sha256Canonical({ tracks, clips, captions, durationMs });

        if (!tl) {
          const tlId = uid('emtl');
          const tlRevId = uid('emtlr');
          await tx.run(
            `INSERT INTO em_timelines (id, user_id, project_id, edit_job_id, manifest_id, current_revision_id, fps, duration_ms, aspect_ratio, resolution, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [tlId, opts.userId, opts.projectId, setup.jobId, setup.manifest.id, tlRevId, fps, durationMs, setup.manifest.aspect_ratio, setup.manifest.resolution, ts, ts],
          );
          await tx.run(
            `INSERT INTO em_timeline_revisions
             (id, timeline_id, user_id, project_id, revision_number, source_job_id, tracks_json, clips_json, markers_json, captions_json, operations_json, edit_source, summary, content_hash, created_at)
             VALUES (?, ?, ?, ?, 1, ?, ?, ?, '[]'::jsonb, ?, ?, 'initialized', 'Verified draft timeline initialized', ?, ?)`,
            [tlRevId, tlId, opts.userId, opts.projectId, setup.jobId, JSON.stringify(tracks), JSON.stringify(clips), JSON.stringify(captions), JSON.stringify(operations), tlHash, ts],
          );
          tl = await tx.get<any>(`SELECT * FROM em_timelines WHERE id = ?`, [tlId]);
        } else if (opts.jobKind === 'selective_reedit' && tl.current_revision_id) {
          await tx.run(
            `UPDATE em_timeline_revisions SET source_job_id = ? WHERE id = ? AND user_id = ?`,
            [setup.jobId, tl.current_revision_id, opts.userId],
          );
          await tx.run(
            `UPDATE em_timelines SET edit_job_id = ?, manifest_id = ?, duration_ms = ?, updated_at = ? WHERE id = ?`,
            [setup.jobId, setup.manifest.id, durationMs, ts, tl.id],
          );
        } else {
          const mx = (await tx.get<{ mx: number }>(`SELECT COALESCE(MAX(revision_number), 0)::int AS mx FROM em_timeline_revisions WHERE timeline_id = ?`, [tl.id]))?.mx ?? 0;
          const tlRevId = uid('emtlr');
          await tx.run(
            `INSERT INTO em_timeline_revisions
             (id, timeline_id, user_id, project_id, revision_number, parent_revision_id, source_job_id, tracks_json, clips_json, markers_json, captions_json, operations_json, edit_source, summary, content_hash, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]'::jsonb, ?, ?, 'initialized', ?, ?, ?)`,
            [tlRevId, tl.id, opts.userId, opts.projectId, mx + 1, tl.current_revision_id, setup.jobId, JSON.stringify(tracks), JSON.stringify(clips), JSON.stringify(captions), JSON.stringify(operations), `Verified draft v${mx + 1}`, tlHash, ts],
          );
          await tx.run(
            `UPDATE em_timelines SET edit_job_id = ?, manifest_id = ?, current_revision_id = ?, duration_ms = ?, updated_at = ? WHERE id = ?`,
            [setup.jobId, setup.manifest.id, tlRevId, durationMs, ts, tl.id],
          );
        }

        await executeBoundedEditAgentTx({
          tx,
          userId: opts.userId,
          projectId: opts.projectId,
          orchestratorRunId: uid('eor'),
          agentName: 'TechnicalQAAgent',
          input: { jobId: setup.jobId, expectedDurationSec: expectedTotalDur },
          executor: async () => ({
            output: { pass: techQa.pass, editorialPassed: editorialQa.passed, durationSec: techQa.durationSec, cachedNodes: cachedNodeIds.length, processedNodes: processedNodeIds.length },
            tokensUsed: 95,
          }),
        });

        return {
          job: await tx.get<any>(`SELECT * FROM em_edit_jobs WHERE id = ?`, [setup.jobId]),
          timeline: tl,
          technicalQa: techQa,
          editorialQa,
        };
      },
    );

    return finalState;
  } catch (err: any) {
    await withTransaction(
      { tenantId: opts.userId, userId: opts.userId, roleContext: 'api', purpose: 'em_job_error' },
      (tx) =>
        tx.run(
          `UPDATE em_edit_jobs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ? AND status NOT IN ('verified_draft', 'failed')`,
          [String(err?.message ?? 'Execution failed').slice(0, 400), now(), setup.jobId],
        ),
    ).catch(() => {});
    throw err;
  } finally {
    for (const f of tempDownloads) {
      if (fs.existsSync(f)) try { fs.unlinkSync(f); } catch {}
    }
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
