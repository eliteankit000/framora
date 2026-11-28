import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { db, now } from '../../db.ts';
import { signSandboxAttestation } from './attestation.ts';

const execFileAsync = promisify(execFile);
const SAFE_CONTAINER_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;

export interface SandboxConfig {
  image: string;
  imageDigest: string;
  runtime: 'runc' | 'runsc';
  pidsLimit: number;
  memory: string;
  cpus: string;
  timeoutMs: number;
  maxOutputBytes: number;
  maxLogBytes: number;
  globalConcurrency: number;
  perAdminConcurrency: number;
}

export const DEFAULT_SANDBOX_CONFIG: SandboxConfig = {
  image: process.env.SANDBOX_IMAGE || 'framora-sandbox:0.1.0',
  imageDigest: process.env.SANDBOX_IMAGE_DIGEST || 'sha256:d554a733daef4147040409a259fb9254334ceae089de936f33cfad5a62e0802c',
  runtime: (process.env.SANDBOX_RUNTIME as 'runc' | 'runsc') || 'runc',
  pidsLimit: 64,
  memory: '512m',
  cpus: '1.5',
  timeoutMs: 30000,
  maxOutputBytes: 50 * 1024 * 1024, // 50MB
  maxLogBytes: 2 * 1024 * 1024, // 2MB
  globalConcurrency: 4,
  perAdminConcurrency: 2,
};

export interface SandboxJobSpec {
  runId: string;
  styleId: string;
  tier: 'A' | 'B';
  adapterHash: string;
  packageHash: string;
  adapterDefinitionPath: string;
  packageFilesPath?: string;
  inputSpecPath: string;
  entrypoint?: {
    scriptFile: string;
    runtime: 'node' | 'python';
    args: string[];
  };
}

export interface SandboxAttestation {
  runId: string;
  styleId: string;
  isolationType: 'container' | 'microvm';
  runtime: string;
  image: string;
  imageDigest: string;
  flags: string[];
  limits: {
    memory: string;
    cpus: string;
    pidsLimit: number;
    timeoutMs: number;
  };
  packageHash: string;
  adapterHash: string;
  outputAssetId: string;
  runnerSignature: string;
  timestamp: string;
}

export interface SandboxRunResult {
  success: boolean;
  outputPath: string | null;
  logs: string;
  durationMs: number;
  attestation?: SandboxAttestation;
  error?: string;
  isolation: 'container' | 'microvm' | 'unavailable';
}

/**
 * Check if Docker daemon and CLI are functional in the runtime environment.
 */
export async function checkDockerAvailable(): Promise<{ available: boolean; runtime: string; error?: string }> {
  try {
    const { stdout } = await execFileAsync('docker', ['info', '--format', '{{.DefaultRuntime}}'], { timeout: 4000 });
    const detected = stdout.trim() || 'runc';
    return { available: true, runtime: detected };
  } catch (err: any) {
    return {
      available: false,
      runtime: 'none',
      error: 'Docker engine not detected or inaccessible on this host',
    };
  }
}

/**
 * Build hardened Docker invocation arguments.
 */
export function buildHardenedDockerArgs(
  containerName: string,
  spec: SandboxJobSpec,
  hostDirs: { scratchDir: string; outputDir: string; readOnlyMountDir: string },
  config: SandboxConfig
): string[] {
  const args: string[] = [
    'run',
    '--name', containerName,
    '--label', 'framora.sandbox=true',
    `--label=framora.run_id=${spec.runId}`,
    `--label=framora.style_id=${spec.styleId}`,
    `--label=framora.created_at=${now()}`,
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
    '--user', '10001:10001',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--pids-limit', String(config.pidsLimit),
    '--memory', config.memory,
    '--memory-swap', config.memory,
    '--cpus', config.cpus,
    '--ulimit', 'nofile=256:512',
    '--ulimit', 'nproc=64:64',
    // Mount read-only input definition / package
    '-v', `${path.resolve(hostDirs.readOnlyMountDir)}:/input:ro`,
    // Mount writable isolated output dir
    '-v', `${path.resolve(hostDirs.outputDir)}:/output:rw`,
  ];

  if (config.runtime === 'runsc') {
    args.push('--runtime', 'runsc');
  }

  args.push(config.image);

  // Command arguments inside container
  if (spec.tier === 'A') {
    args.push(
      'python3',
      '/opt/engine/render_shots.py',
      '--adapter', '/input/adapter.json',
      '--input', '/input/input_spec.json',
      '--output', '/output/rendered.mp4'
    );
  } else if (spec.tier === 'B' && spec.entrypoint) {
    const rawScript = String(spec.entrypoint.scriptFile || '').replace(/\\/g, '/');
    const normalizedScript = path.posix.normalize(rawScript);
    if (!normalizedScript || normalizedScript === '.' || normalizedScript.startsWith('/') || normalizedScript.startsWith('../') || normalizedScript.includes('/../') || normalizedScript.includes('\0')) {
      throw new Error('Invalid Tier-B sandbox entrypoint path');
    }
    const bin = spec.entrypoint.runtime === 'python' ? 'python3' : 'node';
    args.push(bin, path.posix.join('/input/package', normalizedScript), ...(spec.entrypoint.args || []));
  }

  return args;
}

/**
 * Collect and inspect untrusted output files from sandbox.
 */
export function collectUntrustedOutput(outputDir: string, maxBytes: number): { valid: boolean; outputPath: string | null; error?: string } {
  if (!fs.existsSync(outputDir)) {
    return { valid: false, outputPath: null, error: 'Output directory was not generated' };
  }

  const entries = fs.readdirSync(outputDir);
  const mediaFiles = entries.filter((f) => f.endsWith('.mp4') || f.endsWith('.png'));

  if (mediaFiles.length === 0) {
    return { valid: false, outputPath: null, error: 'No render output file found in sandbox output directory' };
  }

  const primaryFile = path.join(outputDir, mediaFiles[0]);
  const lstat = fs.lstatSync(primaryFile);

  // Reject symlinks
  if (lstat.isSymbolicLink()) {
    return { valid: false, outputPath: null, error: 'Sandbox output produced an illegal symbolic link' };
  }

  // Reject oversize
  if (lstat.size > maxBytes) {
    return { valid: false, outputPath: null, error: `Sandbox output exceeded maximum allowed size (${lstat.size} > ${maxBytes})` };
  }

  if (lstat.size < 100) {
    return { valid: false, outputPath: null, error: 'Sandbox output file is too small or empty' };
  }

  return { valid: true, outputPath: primaryFile };
}

/**
 * Clean up orphan containers and volumes labeled framora.sandbox=true.
 */
export async function cleanOrphanContainers(): Promise<number> {
  const docker = await checkDockerAvailable();
  if (!docker.available) return 0;

  try {
    const { stdout } = await execFileAsync(
      'docker',
      ['ps', '-a', '--filter', 'label=framora.sandbox=true', '--format', '{{.ID}}'],
      { timeout: 5000 }
    );
    const ids = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((id) => SAFE_CONTAINER_ID_RE.test(id));
    for (const id of ids) {
      await execFileAsync('docker', ['rm', '-f', id], { timeout: 5000 }).catch(() => {});
    }
    return ids.length;
  } catch {
    return 0;
  }
}

/**
 * Shared Sandbox Runner Interface.
 * Used for Step 4b Verification and Step 10 User Video Renders.
 */
export async function runInSandbox(
  spec: SandboxJobSpec,
  customConfig: Partial<SandboxConfig> = {}
): Promise<SandboxRunResult> {
  const config = { ...DEFAULT_SANDBOX_CONFIG, ...customConfig };
  const dockerCheck = await checkDockerAvailable();

  if (!dockerCheck.available) {
    return {
      success: false,
      outputPath: null,
      logs: `Test environment unavailable: ${dockerCheck.error || 'Docker engine is not available on this host'}`,
      durationMs: 0,
      error: 'Test environment unavailable: isolated container runtime required',
      isolation: 'unavailable',
    };
  }

  const containerName = `framora-sandbox-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const startTime = Date.now();

  const hostBase = path.resolve(process.cwd(), 'storage', 'sandbox', spec.runId);
  const hostScratch = path.join(hostBase, 'scratch');
  const hostOutput = path.join(hostBase, 'output');
  const hostMount = path.join(hostBase, 'mount');

  fs.mkdirSync(hostScratch, { recursive: true });
  fs.mkdirSync(hostOutput, { recursive: true });
  fs.mkdirSync(hostMount, { recursive: true });

  // Stage read-only files
  if (fs.existsSync(spec.adapterDefinitionPath)) {
    fs.copyFileSync(spec.adapterDefinitionPath, path.join(hostMount, 'adapter.json'));
  }
  if (fs.existsSync(spec.inputSpecPath)) {
    fs.copyFileSync(spec.inputSpecPath, path.join(hostMount, 'input_spec.json'));
  }
  if (spec.packageFilesPath && fs.existsSync(spec.packageFilesPath)) {
    fs.cpSync(spec.packageFilesPath, path.join(hostMount, 'package'), { recursive: true });
  }

  const dockerArgs = buildHardenedDockerArgs(containerName, spec, {
    scratchDir: hostScratch,
    outputDir: hostOutput,
    readOnlyMountDir: hostMount,
  }, config);

  let logs = '';
  let executionSuccess = false;
  let executionError: string | undefined;

  try {
    const child = spawn('docker', dockerArgs, { shell: false });

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      execFileAsync('docker', ['kill', containerName], { timeout: 5000 }).catch(() => {});
      execFileAsync('docker', ['rm', '-f', containerName], { timeout: 5000 }).catch(() => {});
    }, config.timeoutMs);

    child.stdout.on('data', (d) => {
      if (logs.length < config.maxLogBytes) logs += d.toString();
    });
    child.stderr.on('data', (d) => {
      if (logs.length < config.maxLogBytes) logs += d.toString();
    });

    const exitCode = await new Promise<number>((resolve) => {
      child.on('close', resolve);
      child.on('error', (err) => {
        logs += `\nSpawn error: ${err.message}`;
        resolve(1);
      });
    });

    clearTimeout(timer);

    if (timedOut) {
      executionError = `Execution timed out after ${config.timeoutMs}ms and was killed.`;
    } else if (exitCode !== 0) {
      executionError = `Container exited with non-zero status code: ${exitCode}`;
    } else {
      executionSuccess = true;
    }
  } catch (err: any) {
    executionError = err.message || 'Sandbox execution error';
  } finally {
    // Ensure container is destroyed
    await execFileAsync('docker', ['rm', '-f', containerName], { timeout: 5000 }).catch(() => {});
  }

  const durationMs = Date.now() - startTime;
  const outputResult = collectUntrustedOutput(hostOutput, config.maxOutputBytes);

  if (!outputResult.valid || !outputResult.outputPath) {
    executionSuccess = false;
    executionError = executionError || outputResult.error || 'Render output collection failed';
  }

  // Create signed attestation if passed
  let attestation: SandboxAttestation | undefined;
  if (executionSuccess && outputResult.outputPath) {
    const dummyAssetId = `ast_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    const runnerSig = signSandboxAttestation({
      runId: spec.runId,
      styleId: spec.styleId,
      isolationType: 'container',
      packageHash: spec.packageHash,
      adapterHash: spec.adapterHash,
      outputAssetId: dummyAssetId,
    });

    attestation = {
      runId: spec.runId,
      styleId: spec.styleId,
      isolationType: 'container',
      runtime: config.runtime === 'runsc' ? 'docker-runsc' : 'docker-runc',
      image: config.image,
      imageDigest: config.imageDigest,
      flags: [
        '--network none',
        '--read-only',
        '--user 10001:10001',
        '--cap-drop ALL',
        '--security-opt no-new-privileges',
        `--pids-limit ${config.pidsLimit}`,
        `--memory ${config.memory}`,
      ],
      limits: {
        memory: config.memory,
        cpus: config.cpus,
        pidsLimit: config.pidsLimit,
        timeoutMs: config.timeoutMs,
      },
      packageHash: spec.packageHash,
      adapterHash: spec.adapterHash,
      outputAssetId: dummyAssetId,
      runnerSignature: runnerSig,
      timestamp: now(),
    };
  }

  return {
    success: executionSuccess,
    outputPath: outputResult.outputPath,
    logs: logs.trim(),
    durationMs,
    attestation,
    error: executionError,
    isolation: 'container',
  };
}

/**
 * Shared production render guard function for Step 10.
 * Enforces that a style can only be rendered when:
 * 1. Style is PUBLISHED and VERIFIED
 * 2. Current package hash equals verified package hash
 * 3. The requested adapter hash equals verified adapter hash
 */
export function assertStyleCanRender(
  styleId: string,
  adapterHash: string
): { ok: boolean; reason?: string } {
  const style = db.prepare(`
    SELECT s.*, sk.checksum as package_checksum, ad.adapter_hash
    FROM animation_styles s
    LEFT JOIN animation_skills sk ON s.skill_package_id = sk.id
    LEFT JOIN style_adapters ad ON s.current_adapter_id = ad.id
    WHERE s.id = ? AND s.deleted_at IS NULL
  `).get(styleId) as any;

  return evaluateStyleRenderEligibility(style, adapterHash);
}

export async function assertStyleCanRenderTx(
  tx: { get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined> },
  styleId: string,
  adapterHash: string,
): Promise<{ ok: boolean; reason?: string }> {
  const style = await tx.get<any>(
    `SELECT s.*, sk.checksum as package_checksum, ad.adapter_hash
     FROM animation_styles s
     LEFT JOIN animation_skills sk ON s.skill_package_id = sk.id
     LEFT JOIN style_adapters ad ON s.current_adapter_id = ad.id
     WHERE s.id = ? AND s.deleted_at IS NULL`,
    [styleId],
  );
  return evaluateStyleRenderEligibility(style, adapterHash);
}

function evaluateStyleRenderEligibility(style: any, adapterHash: string): { ok: boolean; reason?: string } {
  if (!style) {
    return { ok: false, reason: 'Style not found or deleted' };
  }

  if (style.status !== 'PUBLISHED') {
    return { ok: false, reason: `Style is not PUBLISHED (current status: ${style.status})` };
  }

  if (!style.verified_at) {
    return { ok: false, reason: 'Style has not been verified' };
  }

  if (!style.verified_adapter_hash || style.verified_adapter_hash !== adapterHash) {
    return {
      ok: false,
      reason: `Adapter hash mismatch: verified hash is ${style.verified_adapter_hash?.slice(0, 10)}, requested hash is ${adapterHash.slice(0, 10)}`,
    };
  }

  if (style.package_checksum && style.verified_package_hash && style.package_checksum !== style.verified_package_hash) {
    return {
      ok: false,
      reason: 'Package hash changed since verification; style must be re-verified before rendering',
    };
  }

  return { ok: true };
}
