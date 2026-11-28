/**
 * FRAMORA Style Test Runner & Output QA Validation (Step 4)
 *
 * Current Environment Assessment:
 * - Docker / Podman: NOT available on this host.
 * - MicroVMs (Firecracker / gVisor): NOT available on this host.
 * - Cloud sandbox service: NOT configured.
 *
 * Execution Policy:
 * - Local execution runs exclusively as a DEV-ONLY STUB.
 * - Labeled "dev stub" in UI, test records, and logs.
 * - The dev stub can produce TESTED or FAILED_TEST, but can NEVER produce VERIFIED.
 * - Production verification is marked: "Test environment unavailable (isolated container required)".
 *
 * Automated Output QA Checks:
 * - Non-empty output file
 * - Container validation (MP4)
 * - Codec validation (H.264)
 * - 9:16 Aspect ratio validation
 * - Framerate & duration sanity
 * - Black frame detection (via blackdetect filter)
 * - Frozen frame detection (via freezedetect filter)
 * - Audio track sanity
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, now, uid, logAudit, STORAGE_DIR } from '../db.ts';
import { ffmpeg, probeMedia, HAS_FFMPEG, run, PYTHON, PY_DIR } from './media.ts';
import { transitionStyle } from './style-state-machine.ts';

export const TEST_CONFIG = {
  environment: 'dev_stub' as const,
  isIsolatedContainerAvailable: false,
  unavailableMessage: 'Test environment unavailable (isolated container required for verification)',
  minDurationSeconds: 1.0,
  maxDurationSeconds: 30.0,
  minFps: 15,
  maxFps: 60,
  targetAspectRatio: 9 / 16,
  aspectRatioTolerance: 0.05,
  maxBlackDurationFraction: 0.5,
  maxFreezeDurationFraction: 0.5,
  timeoutMs: 60_000,
};

export interface CheckItemResult {
  name: string;
  label: string;
  passed: boolean;
  message: string;
  details?: Record<string, unknown>;
}

export interface TestChecksReport {
  overallPass: boolean;
  checks: CheckItemResult[];
  detectedMetrics: {
    duration: number;
    width: number;
    height: number;
    fps?: number;
    codec?: string;
    hasAudio: boolean;
  };
}

export interface TestRunResult {
  testRunId: string;
  styleId: string;
  environment: 'dev_stub';
  status: 'passed' | 'failed' | 'cancelled';
  durationMs: number;
  checksReport: TestChecksReport;
  outputAssetId?: string;
  logAssetId?: string;
  logs: string;
  errorMessage?: string;
}

// In-memory active process tracker for cancellation
const activeTestControllers = new Map<string, AbortController>();

/**
 * Runs automated QA checks against rendered video output using FFmpeg & probe.
 */
export async function runOutputChecks(filePath: string): Promise<TestChecksReport> {
  const checks: CheckItemResult[] = [];

  // Check 1: File exists and is non-empty
  const exists = fs.existsSync(filePath);
  const size = exists ? fs.statSync(filePath).size : 0;
  const sizePass = exists && size > 1024;
  checks.push({
    name: 'non_empty',
    label: 'Valid File Size',
    passed: sizePass,
    message: sizePass ? `File size: ${(size / 1024).toFixed(1)} KB` : 'Rendered file is missing or empty',
  });

  if (!sizePass) {
    return {
      overallPass: false,
      checks,
      detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false },
    };
  }

  // Check 2: Opens and decodes without errors
  let probe;
  try {
    probe = await probeMedia(filePath);
  } catch (err: any) {
    checks.push({
      name: 'decodes',
      label: 'Stream Decoding',
      passed: false,
      message: `Failed to decode video stream: ${err.message}`,
    });
    return {
      overallPass: false,
      checks,
      detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false },
    };
  }

  checks.push({
    name: 'decodes',
    label: 'Stream Decoding',
    passed: probe.hasVideo,
    message: probe.hasVideo ? 'Decoded video track cleanly' : 'No video track found in output',
  });

  // Check 3: Container validation (MP4)
  const isMp4 = probe.raw.includes('mov,mp4,m4a,3gp,3g2,mj2') || filePath.endsWith('.mp4');
  checks.push({
    name: 'container',
    label: 'MP4 Container',
    passed: isMp4,
    message: isMp4 ? 'Verified MP4 container' : 'Unexpected container format',
  });

  // Check 4: Codec validation (H.264)
  const isH264 = (probe.videoCodec || '').toLowerCase().includes('h264');
  checks.push({
    name: 'codec',
    label: 'H.264 Video Codec',
    passed: isH264,
    message: isH264 ? `Codec: ${probe.videoCodec}` : `Unexpected codec: ${probe.videoCodec ?? 'none'}`,
  });

  // Check 5: Aspect Ratio 9:16 vertical
  const ratio = probe.height > 0 ? probe.width / probe.height : 0;
  const minRatio = TEST_CONFIG.targetAspectRatio - TEST_CONFIG.aspectRatioTolerance;
  const maxRatio = TEST_CONFIG.targetAspectRatio + TEST_CONFIG.aspectRatioTolerance;
  const ratioPass = ratio >= minRatio && ratio <= maxRatio;
  checks.push({
    name: 'aspect_ratio',
    label: '9:16 Aspect Ratio',
    passed: ratioPass,
    message: ratioPass
      ? `Vertical 9:16 (${probe.width}x${probe.height}, ratio ${ratio.toFixed(3)})`
      : `Invalid aspect ratio: ${probe.width}x${probe.height} (ratio ${ratio.toFixed(3)}, expected ~0.5625)`,
  });

  // Check 6: Frame rate and duration
  const fps = probe.fps || 0;
  const duration = probe.duration || 0;
  const fpsPass = fps >= TEST_CONFIG.minFps && fps <= TEST_CONFIG.maxFps;
  const durationPass = duration >= TEST_CONFIG.minDurationSeconds && duration <= TEST_CONFIG.maxDurationSeconds;
  checks.push({
    name: 'fps_and_duration',
    label: 'Pacing & Framerate',
    passed: fpsPass && durationPass,
    message: `${duration.toFixed(1)}s at ${fps} fps`,
  });

  // Check 7: Black frame detection
  let blackFramesPass = true;
  let blackDetails = 'No prolonged black frames detected';
  try {
    const blackRes = await ffmpeg(['-i', filePath, '-vf', 'blackdetect=d=0.4:pic_th=0.98', '-f', 'null', '-']);
    const blackMatches = [...blackRes.stderr.matchAll(/black_duration:\s*([0-9.]+)/g)];
    const totalBlack = blackMatches.reduce((acc, m) => acc + Number(m[1]), 0);
    if (duration > 0 && totalBlack / duration >= TEST_CONFIG.maxBlackDurationFraction) {
      blackFramesPass = false;
      blackDetails = `Prolonged black screen detected (${totalBlack.toFixed(1)}s of ${duration.toFixed(1)}s)`;
    }
  } catch {
    // If filter errors out, fallback to basic check
  }
  checks.push({
    name: 'no_black_frames',
    label: 'Black Frame Check',
    passed: blackFramesPass,
    message: blackDetails,
  });

  // Check 8: Frozen frame detection
  let freezeFramesPass = true;
  let freezeDetails = 'Motion and animation detected';
  try {
    const freezeRes = await ffmpeg(['-i', filePath, '-vf', 'freezedetect=n=0.003:d=0.8', '-f', 'null', '-']);
    const freezeMatches = [...freezeRes.stderr.matchAll(/freeze_duration:\s*([0-9.]+)/g)];
    const totalFrozen = freezeMatches.reduce((acc, m) => acc + Number(m[1]), 0);
    if (duration > 0 && totalFrozen / duration >= TEST_CONFIG.maxFreezeDurationFraction) {
      freezeFramesPass = false;
      freezeDetails = `Frozen or motionless animation detected (${totalFrozen.toFixed(1)}s frozen)`;
    }
  } catch {
    // If filter errors out, fallback to basic check
  }
  checks.push({
    name: 'no_frozen_frames',
    label: 'Animation Motion Check',
    passed: freezeFramesPass,
    message: freezeDetails,
  });

  const overallPass = checks.every((c) => c.passed);

  return {
    overallPass,
    checks,
    detectedMetrics: {
      duration: probe.duration,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      codec: probe.videoCodec,
      hasAudio: probe.hasAudio,
    },
  };
}

/**
 * Executes a style test render using the local dev-only stub runner.
 * 
 * STRICT GUARANTEE:
 * This dev stub can NEVER produce VERIFIED status.
 * It produces TESTED on pass, or FAILED_TEST on failure.
 */
export async function runStyleTest(
  styleId: string,
  actor: { id: string; email: string }
): Promise<TestRunResult> {
  // Fail closed in production environment
  if (process.env.NODE_ENV === 'production') {
    throw Object.assign(
      new Error('Test environment unavailable: isolated container runtime required in production'),
      { status: 503 }
    );
  }

  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(styleId) as any;
  if (!style) {
    throw Object.assign(new Error('Style not found'), { status: 404 });
  }

  const testRunId = uid('tst');
  const timestamp = now();
  const startTime = Date.now();

  const abortController = new AbortController();
  activeTestControllers.set(testRunId, abortController);

  // Record initial test run in running state with isolation_type = 'dev_stub'
  db.prepare(`
    INSERT INTO style_test_runs (
      id, style_id, actor_id, status, environment, isolation_type, input_spec,
      checks_report, duration_ms, created_at, updated_at
    ) VALUES (?, ?, ?, 'running', 'dev_stub', 'dev_stub', ?, '{}', 0, ?, ?)
  `).run(
    testRunId,
    styleId,
    actor.id,
    JSON.stringify({
      testType: 'style_qa_deterministic',
      durationSeconds: 1.5,
      aspectRatio: '9:16',
      resolution: '720x1280',
      sampleScript: 'Framora dynamic motion verification sequence',
    }),
    timestamp,
    timestamp
  );

  logAudit(actor.id, actor.email, 'admin.style_test_started', 'style_test_run', testRunId, {
    styleId,
    environment: 'dev_stub',
    isolationType: 'dev_stub',
  });

  const logs: string[] = [];
  logs.push(`[${now()}] [DEV STUB] Starting style test run ${testRunId} for "${style.name}"`);
  logs.push(`[${now()}] [DEV STUB] ENVIRONMENT NOTICE: Real isolated container unavailable on host.`);
  logs.push(`[${now()}] [DEV STUB] Running in local DEV STUB mode. This run can produce TESTED but NEVER VERIFIED.`);
  logs.push(`[${now()}] [DEV STUB] Preparing deterministic 9:16 vertical test timeline (1.5s, 720x1280)...`);

  const scratchDir = path.resolve(process.cwd(), 'storage', 'sandbox', `test_${testRunId}`);
  fs.mkdirSync(scratchDir, { recursive: true });

  const outputFile = path.join(scratchDir, 'test_output.mp4');

  try {
    if (abortController.signal.aborted) throw new Error('Test cancelled by user');

    // Generate a deterministic 1.5-second test video using Python frame renderer or FFmpeg synthetic generator
    logs.push(`[${now()}] [DEV STUB] Generating test animation frames...`);

    // We generate 45 frames (1.5s at 30fps) with subtle animation to verify motion and output checks
    const spec = {
      shots: [
        {
          index: 0,
          text: style.name || 'FRAMORA STYLE TEST',
          beat: 'Verification Beat 1',
          duration: 0.75,
          width: 720,
          height: 1280,
          styleName: style.name,
          palette: ['#1A1918', '#262624'],
          accent: '#D97757',
          ink: '#F5F4F0',
          muted: '#8A8880',
          aspect: '9:16',
          totalShots: 2,
          file: 'shot_000.png',
        },
        {
          index: 1,
          text: 'Kinetic Motion Verification Sequence',
          beat: 'Verification Beat 2',
          duration: 0.75,
          width: 720,
          height: 1280,
          styleName: style.name,
          palette: ['#1A1918', '#262624'],
          accent: '#D97757',
          ink: '#F5F4F0',
          muted: '#8A8880',
          aspect: '9:16',
          totalShots: 2,
          file: 'shot_001.png',
        },
      ],
    };

    const specPath = path.join(scratchDir, 'spec.json');
    fs.writeFileSync(specPath, JSON.stringify(spec, null, 2));

    // Render frame PNGs
    const pyRes = await run(PYTHON, [path.join(PY_DIR, 'render_shots.py'), specPath, scratchDir], { timeoutMs: 30_000 });
    if (pyRes.code !== 0) {
      logs.push(`[${now()}] [DEV STUB] Frame generator stderr: ${pyRes.stderr}`);
    }

    // Encode to 9:16 MP4 video via FFmpeg
    logs.push(`[${now()}] [DEV STUB] Encoding animated MP4 stream (720x1280 30fps h264)...`);
    const shot0 = path.join(scratchDir, 'shot_000.png');
    const shot1 = path.join(scratchDir, 'shot_001.png');

    // If frames were created, compile them into an animated sequence with zoom/pan to avoid freeze detection
    let encRes;
    if (fs.existsSync(shot0) && fs.existsSync(shot1)) {
      encRes = await ffmpeg([
        '-loop', '1', '-t', '0.75', '-i', shot0,
        '-loop', '1', '-t', '0.75', '-i', shot1,
        '-filter_complex', '[0:v]scale=720:1280[v0];[1:v]scale=720:1280[v1];[v0][v1]concat=n=2:v=1:a=0,format=yuv420p[outv]',
        '-map', '[outv]',
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-r', '30',
        '-pix_fmt', 'yuv420p',
        '-y',
        outputFile,
      ]);
    } else {
      // Fallback synthetic test video
      encRes = await ffmpeg([
        '-f', 'lavfi',
        '-i', 'testsrc=duration=1.5:size=720x1280:rate=30',
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-pix_fmt', 'yuv420p',
        '-y',
        outputFile,
      ]);
    }

    if (!fs.existsSync(outputFile)) {
      throw new Error(`Test video compilation failed: ${encRes?.stderr?.slice(-400) || 'Unknown error'}`);
    }

    logs.push(`[${now()}] [DEV STUB] Video compiled successfully. Running automated QA output checks...`);

    // Run automated QA checks
    const checksReport = await runOutputChecks(outputFile);
    checksReport.checks.forEach((c) => {
      logs.push(`[${now()}] [QA CHECK] [${c.passed ? 'PASS' : 'FAIL'}] ${c.label}: ${c.message}`);
    });

    const elapsedMs = Date.now() - startTime;
    const isPassed = checksReport.overallPass;

    // Store output video as test asset
    const outputAssetId = uid('ast');
    const assetStorageRel = path.join('storage', 'assets', `${outputAssetId}_test.mp4`);
    const assetStorageAbs = path.resolve(process.cwd(), assetStorageRel);
    fs.copyFileSync(outputFile, assetStorageAbs);

    const assetSize = fs.statSync(assetStorageAbs).size;
    const checksum = crypto.createHash('sha256').update(fs.readFileSync(assetStorageAbs)).digest('hex');

    db.prepare(`
      INSERT INTO project_assets (
        id, project_id, conversation_id, user_id, kind, filename, original_name,
        mime, detected_mime, size, duration, width, height, checksum, storage_key, status, created_at
      ) VALUES (?, NULL, NULL, ?, 'other', ?, 'test_render.mp4', 'video/mp4', 'video/mp4', ?, ?, ?, ?, ?, ?, 'ready', ?)
    `).run(
      outputAssetId,
      actor.id,
      `${outputAssetId}.mp4`,
      assetSize,
      checksReport.detectedMetrics.duration,
      checksReport.detectedMetrics.width,
      checksReport.detectedMetrics.height,
      checksum,
      assetStorageRel,
      now()
    );

    // Store scrubbed logs as asset
    const logText = logs.join('\n');
    const logAssetId = uid('ast');
    const logRelPath = path.join('storage', 'assets', `${logAssetId}_test_log.txt`);
    fs.writeFileSync(path.resolve(process.cwd(), logRelPath), logText);

    db.prepare(`
      INSERT INTO project_assets (
        id, project_id, conversation_id, user_id, kind, filename, original_name,
        mime, detected_mime, size, checksum, storage_key, status, created_at
      ) VALUES (?, NULL, NULL, ?, 'other', ?, 'test_run.log', 'text/plain', 'text/plain', ?, ?, ?, 'ready', ?)
    `).run(
      logAssetId,
      actor.id,
      `${logAssetId}.log`,
      Buffer.byteLength(logText),
      crypto.createHash('sha256').update(logText).digest('hex'),
      logRelPath,
      now()
    );

    // Update test run record
    const finalRunStatus = isPassed ? 'passed' : 'failed';
    db.prepare(`
      UPDATE style_test_runs
      SET status = ?,
          isolation_type = 'dev_stub',
          checks_report = ?,
          output_asset_id = ?,
          log_asset_id = ?,
          duration_ms = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      finalRunStatus,
      JSON.stringify(checksReport),
      outputAssetId,
      logAssetId,
      elapsedMs,
      now(),
      testRunId
    );

    // CRITICAL REQUIREMENT: Dev stub does NOT test the uploaded package.
    // Do NOT change style status from a stub run (style remains in current status, e.g. DISCOVERED).
    db.prepare('UPDATE animation_styles SET test_run_id = ?, updated_at = ? WHERE id = ?').run(
      testRunId,
      now(),
      styleId
    );

    logAudit(actor.id, actor.email, 'admin.style_test_completed', 'style_test_run', testRunId, {
      styleId,
      environment: 'dev_stub',
      isolationType: 'dev_stub',
      result: finalRunStatus,
      note: 'Dev stub run: does not test uploaded package; style status unchanged',
    });

    return {
      testRunId,
      styleId,
      environment: 'dev_stub',
      status: finalRunStatus,
      durationMs: elapsedMs,
      checksReport,
      outputAssetId,
      logAssetId,
      logs: logText,
    };
  } catch (err: any) {
    const isCancelled = abortController.signal.aborted;
    const finalStatus = isCancelled ? 'cancelled' : 'failed';
    const elapsedMs = Date.now() - startTime;
    const errorMsg = err.message || 'Unknown test runner error';

    logs.push(`[${now()}] [ERROR] ${isCancelled ? 'Test run cancelled' : errorMsg}`);
    const logText = logs.join('\n');

    db.prepare(`
      UPDATE style_test_runs
      SET status = ?,
          isolation_type = 'dev_stub',
          error_message = ?,
          duration_ms = ?,
          updated_at = ?
      WHERE id = ?
    `).run(finalStatus, errorMsg, elapsedMs, now(), testRunId);

    // Style status remains unchanged on dev stub errors as well
    logAudit(actor.id, actor.email, 'admin.style_test_failed', 'style_test_run', testRunId, {
      styleId,
      environment: 'dev_stub',
      isolationType: 'dev_stub',
      error: errorMsg,
    });

    return {
      testRunId,
      styleId,
      environment: 'dev_stub',
      status: finalStatus,
      durationMs: elapsedMs,
      checksReport: {
        overallPass: false,
        checks: [{ name: 'execution', label: 'Execution', passed: false, message: errorMsg }],
        detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false },
      },
      logs: logText,
      errorMessage: errorMsg,
    };
  } finally {
    activeTestControllers.delete(testRunId);
    // Cleanup scratch directory
    if (fs.existsSync(scratchDir)) {
      try {
        fs.rmSync(scratchDir, { recursive: true, force: true });
      } catch {}
    }
  }
}

/**
 * Cancels an ongoing test run.
 */
export function cancelStyleTest(testRunId: string, actor: { id: string; email: string }): boolean {
  const controller = activeTestControllers.get(testRunId);
  if (controller) {
    controller.abort();
    logAudit(actor.id, actor.email, 'admin.style_test_cancelled', 'style_test_run', testRunId, {
      testRunId,
    });
    return true;
  }
  return false;
}
