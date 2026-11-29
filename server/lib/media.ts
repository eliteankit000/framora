import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export const FFMPEG = (process.env.VISTOON_FFMPEG ?? ffmpegStatic ?? '') as string;
function resolveDefaultPython(): string {
  if (process.env.VISTOON_PYTHON) return process.env.VISTOON_PYTHON;
  if (process.platform === 'win32') {
    for (const candidate of [
      'C:\\Program Files\\Python311\\python.exe',
      'C:\\Program Files\\Python312\\python.exe',
      'C:\\Program Files\\Python313\\python.exe',
    ]) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return 'python';
  }
  return 'python3';
}
export const PYTHON = resolveDefaultPython();
export const PY_DIR = path.resolve(process.cwd(), 'server/engine/py');
export const HAS_FFMPEG = Boolean(FFMPEG) && fs.existsSync(FFMPEG);

const CHILD_ENV_KEYS = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'SYSTEMDRIVE',
  'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA',
  'LANG', 'LC_ALL', 'TZ', 'PYTHONUTF8', 'PYTHONIOENCODING',
]);

/** Keep API credentials and unrelated application configuration out of media subprocesses. */
export function buildChildProcessEnv(
  parentEnv: NodeJS.ProcessEnv,
  overrides: Record<string, string | undefined> = {},
  platform: NodeJS.Platform = process.platform,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(parentEnv)) {
    const allowed = platform === 'win32' ? CHILD_ENV_KEYS.has(key.toUpperCase()) : CHILD_ENV_KEYS.has(key);
    if (allowed && value !== undefined) env[key] = value;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) env[key] = value;
  }
  return env;
}

export type RunResult = { code: number; stdout: string; stderr: string };

/** Always exec with argv arrays — never a shell string — to avoid injection. */
export function run(cmd: string, args: string[], opts: { cwd?: string; timeoutMs?: number; env?: Record<string, string> } = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: buildChildProcessEnv(process.env, opts.env),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), opts.timeoutMs ?? 240_000);
    child.stdout?.on('data', (d) => { stdout += d.toString(); if (stdout.length > 400_000) stdout = stdout.slice(-200_000); });
    child.stderr?.on('data', (d) => { stderr += d.toString(); if (stderr.length > 400_000) stderr = stderr.slice(-200_000); });
    child.on('error', (err) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: String(err) }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, stdout, stderr }); });
  });
}

export function ffmpeg(args: string[], opts?: { cwd?: string; timeoutMs?: number }) {
  if (!HAS_FFMPEG) throw new Error('FFmpeg binary not available in this environment');
  return run(FFMPEG, ['-hide_banner', '-nostdin', ...args], opts);
}

export type ProbeResult = {
  duration: number;
  width: number;
  height: number;
  videoCodec?: string;
  audioCodec?: string;
  fps?: number;
  bitrate?: number;
  hasAudio: boolean;
  hasVideo: boolean;
  raw: string;
};

export async function probeMedia(file: string): Promise<ProbeResult> {
  const res = await ffmpeg(['-i', file, '-f', 'null', '-'], { timeoutMs: 120_000 });
  const raw = res.stderr;
  const durMatch = raw.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const duration = durMatch ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]) : 0;
  const vMatch = raw.match(/Video:\s*([a-zA-Z0-9_]+)[^\n]*?(\d{2,5})x(\d{2,5})/);
  const fpsMatch = raw.match(/(\d+(?:\.\d+)?)\s*fps/);
  const aMatch = raw.match(/Audio:\s*([a-zA-Z0-9_]+)/);
  const bitrateMatch = raw.match(/bitrate:\s*(\d+)\s*kb\/s/);
  return {
    duration: Number(duration.toFixed(3)),
    width: vMatch ? Number(vMatch[2]) : 0,
    height: vMatch ? Number(vMatch[3]) : 0,
    videoCodec: vMatch?.[1],
    audioCodec: aMatch?.[1],
    fps: fpsMatch ? Number(fpsMatch[1]) : undefined,
    bitrate: bitrateMatch ? Number(bitrateMatch[1]) * 1000 : undefined,
    hasAudio: Boolean(aMatch),
    hasVideo: Boolean(vMatch),
    raw: raw.slice(0, 4000),
  };
}

/* --------------------------- upload signature checks --------------------------- */

const SIGS: { mime: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  { mime: 'audio/wav', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WAVE' },
  { mime: 'audio/mpeg', test: (b) => b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { mime: 'video/mp4', test: (b) => b.subarray(4, 8).toString() === 'ftyp' },
  { mime: 'video/webm', test: (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
  { mime: 'video/quicktime', test: (b) => b.subarray(4, 12).toString().includes('qt') },
];

export function sniffMime(buf: Buffer): string | null {
  for (const s of SIGS) if (s.test(buf)) return s.mime;
  return null;
}

export function assertMimeAllowed(detected: string | null, allowed: string[]): string {
  if (!detected || !allowed.includes(detected)) {
    throw Object.assign(new Error(`Unsupported file type. Detected: ${detected ?? 'unknown'}. Allowed: ${allowed.join(', ')}`), { status: 415 });
  }
  return detected;
}

export async function sha256File(file: string): Promise<string> {
  const buf = await fsp.readFile(file);
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(buf).digest('hex');
}

export async function ensureDir(dir: string) {
  await fsp.mkdir(dir, { recursive: true });
}
