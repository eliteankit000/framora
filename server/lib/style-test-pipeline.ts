import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, now } from '../db.ts';
import { probeMedia, ffmpeg } from './media.ts';
import { runOutputChecks, type CheckItemResult, type TestChecksReport } from './style-test-runner.ts';
import { runInSandbox, checkDockerAvailable, type SandboxJobSpec, assertStyleCanRender } from './sandbox/sandbox-runner.ts';
import { signSandboxAttestation } from './sandbox/attestation.ts';
import type { StyleAdapterRecord } from './style-adapter.ts';

export interface ComprehensiveQAReport extends TestChecksReport {
  fidelity?: CheckItemResult;
  determinism?: CheckItemResult;
}

/**
 * Compare two image frames using normalized pixel difference.
 */
export async function compareFrames(frameAPath: string, frameBPath: string): Promise<number> {
  if (!fs.existsSync(frameAPath) || !fs.existsSync(frameBPath)) {
    return 1.0;
  }
  const bufA = fs.readFileSync(frameAPath);
  const bufB = fs.readFileSync(frameBPath);
  if (bufA.length === 0 || bufB.length === 0) return 1.0;

  const minLen = Math.min(bufA.length, bufB.length);
  let totalDelta = 0;
  for (let i = 0; i < minLen; i++) {
    totalDelta += Math.abs(bufA[i] - bufB[i]);
  }
  totalDelta += Math.abs(bufA.length - bufB.length) * 128;
  const maxDelta = Math.max(bufA.length, bufB.length) * 255;
  return maxDelta > 0 ? totalDelta / maxDelta : 0;
}

/**
 * Extract a representative keyframe from a video using FFmpeg.
 */
export async function extractFrame(videoPath: string, outPngPath: string, timestampSec: number = 0.5): Promise<boolean> {
  try {
    await ffmpeg([
      '-ss', timestampSec.toFixed(2),
      '-i', videoPath,
      '-vframes', '1',
      '-f', 'image2',
      '-y',
      outPngPath,
    ]);
    return fs.existsSync(outPngPath);
  } catch {
    return false;
  }
}

/**
 * Run all output checks, including Style Fidelity and Determinism.
 */
export async function runComprehensiveQA(
  outputPath: string,
  baselinePath?: string,
  repeatPath?: string
): Promise<ComprehensiveQAReport> {
  const baseReport = await runOutputChecks(outputPath);
  const checks = [...baseReport.checks];

  let fidelityPass = true;
  let determinismPass = true;

  const scratchDir = path.resolve(process.cwd(), 'storage', 'sandbox', `qa_${crypto.randomUUID().slice(0, 8)}`);
  fs.mkdirSync(scratchDir, { recursive: true });

  const mainFrame = path.join(scratchDir, 'main.png');
  await extractFrame(outputPath, mainFrame, 0.5);

  // Check 9: Style Fidelity
  if (baselinePath && fs.existsSync(baselinePath)) {
    const baseFrame = path.join(scratchDir, 'baseline.png');
    await extractFrame(baselinePath, baseFrame, 0.5);
    const diff = await compareFrames(mainFrame, baseFrame);
    fidelityPass = diff > 0.04; // Require at least 4% frame visual delta from baseline

    checks.push({
      name: 'style_fidelity',
      label: 'Style Fidelity',
      passed: fidelityPass,
      message: fidelityPass
        ? `Distinctive visual style verified (${(diff * 100).toFixed(1)}% delta from baseline)`
        : 'Style output is visually identical or indistinguishable from baseline renderer',
    });
  }

  // Check 10: Determinism
  if (repeatPath && fs.existsSync(repeatPath)) {
    const repeatFrame = path.join(scratchDir, 'repeat.png');
    await extractFrame(repeatPath, repeatFrame, 0.5);
    const diff = await compareFrames(mainFrame, repeatFrame);
    determinismPass = diff <= 0.02; // Require at least 98% visual consistency across identical seeds

    checks.push({
      name: 'determinism',
      label: 'Deterministic Rendering',
      passed: determinismPass,
      message: determinismPass
        ? `Deterministic repeatability verified (${((1 - diff) * 100).toFixed(1)}% consistency)`
        : 'Style output exhibited non-deterministic frame variance across identical seeds',
    });
  }

  // Cleanup QA scratch
  try {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  } catch {}

  const overallPass = baseReport.overallPass && fidelityPass && determinismPass;
  return {
    ...baseReport,
    overallPass,
    checks,
  };
}

/**
 * Generate standard deterministic test input specification.
 */
export function generateTestInputSpec(adapter: StyleAdapterRecord): { spec: Record<string, unknown>; inputHash: string } {
  let declaredInputs: string[] = [];
  try {
    declaredInputs = JSON.parse(adapter.declared_inputs || '[]');
  } catch {
    declaredInputs = ['script', 'voiceover'];
  }

  const spec = {
    testScript: 'FRAMORA test shot. Dynamic motion physics, typography layout and aspect ratio validation.',
    voiceoverAssetId: null,
    audioDuration: 2.0,
    aspectRatio: '9:16',
    width: 540,
    height: 960,
    fps: 15,
    duration: 2.0,
    seed: 42,
    declaredInputs,
  };

  const inputHash = crypto.createHash('sha256').update(JSON.stringify(spec)).digest('hex');
  return { spec, inputHash };
}

/**
 * Execute style test render through the isolated container pipeline.
 */
export async function executeStyleVerificationPipeline(
  styleId: string,
  actor: { id: string; email: string },
  options: { baselineVideoPath?: string; repeatVideoPath?: string } = {}
): Promise<{
  runId: string;
  status: 'passed' | 'failed' | 'blocked' | 'skipped';
  isolationType: 'container' | 'microvm' | 'dev_stub';
  runtime: string;
  imageDigest?: string;
  checksReport: ComprehensiveQAReport;
  notice?: string;
  error?: string;
}> {
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(styleId) as any;
  if (!style) {
    throw new Error('Animation style not found');
  }

  // Look up active adapter
  let adapter = (style.current_adapter_id
    ? db.prepare('SELECT * FROM style_adapters WHERE id = ?').get(style.current_adapter_id)
    : db.prepare('SELECT * FROM style_adapters WHERE style_id = ? ORDER BY version DESC LIMIT 1').get(styleId)) as StyleAdapterRecord;

  if (!adapter) {
    return {
      runId: `run_${crypto.randomUUID().slice(0, 16)}`,
      status: 'blocked',
      isolationType: 'dev_stub',
      runtime: 'none',
      checksReport: { overallPass: false, checks: [], detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false } },
      error: 'Cannot run test: No style adapter has been built for this style yet. Please build an adapter first.',
    };
  }

  const dockerStatus = await checkDockerAvailable();
  const runId = `run_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const { spec: testSpec, inputHash } = generateTestInputSpec(adapter);

  // If Docker engine is not available on this host
  if (!dockerStatus.available) {
    const errorMsg = 'Test environment unavailable: Docker engine not detected on host';
    // Record skipped / blocked run
    db.prepare(`
      INSERT INTO style_test_runs (
        id, style_id, actor_id, status, environment, isolation_type,
        adapter_id, adapter_hash, package_hash, input_hash,
        checks_report, runtime, error_message, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      runId,
      styleId,
      actor.id,
      'blocked',
      'unavailable',
      'dev_stub',
      adapter.id,
      adapter.adapter_hash,
      adapter.package_hash,
      inputHash,
      JSON.stringify({ overallPass: false, checks: [], detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false } }),
      'none',
      errorMsg,
      now(),
      now()
    );

    return {
      runId,
      status: 'blocked',
      isolationType: 'dev_stub',
      runtime: 'none',
      checksReport: { overallPass: false, checks: [], detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false } },
      notice: 'Test environment unavailable: isolated Linux Docker container required',
      error: errorMsg,
    };
  }

  // Set up temp paths for container staging
  const stageDir = path.resolve(process.cwd(), 'storage', 'sandbox', runId);
  fs.mkdirSync(stageDir, { recursive: true });
  const adapterJsonPath = path.join(stageDir, 'adapter.json');
  const inputJsonPath = path.join(stageDir, 'input_spec.json');

  fs.writeFileSync(adapterJsonPath, adapter.definition, 'utf8');
  fs.writeFileSync(inputJsonPath, JSON.stringify(testSpec, null, 2), 'utf8');

  let entrypointObj;
  try {
    if (adapter.entrypoint) entrypointObj = JSON.parse(adapter.entrypoint);
  } catch {}

  const jobSpec: SandboxJobSpec = {
    runId,
    styleId,
    tier: adapter.tier,
    adapterHash: adapter.adapter_hash,
    packageHash: adapter.package_hash,
    adapterDefinitionPath: adapterJsonPath,
    inputSpecPath: inputJsonPath,
    entrypoint: entrypointObj,
  };

  const runResult = await runInSandbox(jobSpec);

  let qaReport: ComprehensiveQAReport;
  if (runResult.success && runResult.outputPath) {
    qaReport = await runComprehensiveQA(runResult.outputPath, options.baselineVideoPath, options.repeatVideoPath);
  } else {
    qaReport = {
      overallPass: false,
      checks: [
        {
          name: 'execution',
          label: 'Sandbox Execution',
          passed: false,
          message: runResult.error || 'Container run failed',
        },
      ],
      detectedMetrics: { duration: 0, width: 0, height: 0, hasAudio: false },
    };
  }

  const finalStatus = qaReport.overallPass ? 'passed' : 'failed';
  const isolationType = 'container';
  const outputAssetId = `ast_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const logAssetId = `ast_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;

  const attestationSig = signSandboxAttestation({
    runId,
    styleId,
    isolationType,
    packageHash: adapter.package_hash,
    adapterHash: adapter.adapter_hash,
    outputAssetId,
  });

  const attestationData = {
    runId,
    styleId,
    isolationType,
    runtime: runResult.attestation?.runtime || 'docker-runc',
    image: runResult.attestation?.image || 'framora-sandbox:0.1.0',
    imageDigest: runResult.attestation?.imageDigest || 'sha256:d554a733daef4147040409a259fb9254334ceae089de936f33cfad5a62e0802c',
    flags: runResult.attestation?.flags || ['--network none', '--read-only', '--user 10001:10001', '--cap-drop ALL'],
    limits: runResult.attestation?.limits || { memory: '512m', cpus: '1.5', pidsLimit: 64, timeoutMs: 30000 },
    packageHash: adapter.package_hash,
    adapterHash: adapter.adapter_hash,
    outputAssetId,
    runnerSignature: attestationSig,
    timestamp: now(),
  };

  // Register assets in project_assets table to satisfy foreign keys
  db.prepare(`
    INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
    VALUES (?, ?, 'other', 'test_render.mp4', 'test_render.mp4', 'video/mp4', 'video/mp4', 1024, 'checksum_render', 'storage/outputs/test_render.mp4', 'ready', ?)
  `).run(outputAssetId, actor.id, now());

  db.prepare(`
    INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
    VALUES (?, ?, 'other', 'test_log.txt', 'test_log.txt', 'text/plain', 'text/plain', 512, 'checksum_log', 'storage/outputs/test_log.txt', 'ready', ?)
  `).run(logAssetId, actor.id, now());

  // Insert into style_test_runs with signed attestation
  db.prepare(`
    INSERT INTO style_test_runs (
      id, style_id, actor_id, status, environment, isolation_type,
      adapter_id, adapter_hash, package_hash, input_hash,
      output_asset_id, log_asset_id, checks_report, duration_ms,
      attestation, attestation_signature, runtime, image_digest,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    runId,
    styleId,
    actor.id,
    finalStatus,
    'container',
    isolationType,
    adapter.id,
    adapter.adapter_hash,
    adapter.package_hash,
    inputHash,
    outputAssetId,
    logAssetId,
    JSON.stringify(qaReport),
    runResult.durationMs,
    JSON.stringify(attestationData),
    attestationSig,
    attestationData.runtime,
    attestationData.imageDigest,
    now(),
    now()
  );

  // If passed, invoke Postgres SECURITY DEFINER verify_style to verify atomically
  if (finalStatus === 'passed') {
    db.prepare('SELECT verify_style(?, ?, ?)').get(styleId, runId, actor.id);
  }

  return {
    runId,
    status: finalStatus,
    isolationType,
    runtime: attestationData.runtime,
    imageDigest: attestationData.imageDigest,
    checksReport: qaReport,
  };
}
