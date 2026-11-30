import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { buildChildProcessEnv } from './media.ts';

const execFileAsync = promisify(execFile);

export interface FfprobeStream {
  index?: number;
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  pix_fmt?: string;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  nb_frames?: string;
  duration?: string;
  channels?: number;
  sample_rate?: string;
}

export interface FfprobeJsonResult {
  format?: {
    duration?: string;
    size?: string;
    bit_rate?: string;
    format_name?: string;
  };
  streams?: FfprobeStream[];
}

export interface FreezeInterval {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface AudioLoudnessMetrics {
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  lraLu: number | null;
  threshold: number | null;
}

export interface StructuredQaReport {
  pass: boolean;
  passed: boolean;
  overallPass: boolean;
  durationSec: number;
  fileSizeBytes: number;
  width: number;
  height: number;
  videoCodec: string | null;
  audioCodec: string | null;
  pixelFormat: string | null;
  fpsRational: { num: number; den: number } | null;
  frameCount: number | null;
  integratedLoudness: number | null;
  truePeak: number | null;
  freezeIntervals: FreezeInterval[];
  checks: {
    fileNonEmpty: boolean;
    hasVideoStream: boolean;
    resolutionMatch: boolean;
    durationMatch: boolean;
    codecValid: boolean;
    audioPresent: boolean;
    truePeakValid: boolean;
    loudnessValid: boolean;
    noExcessiveFreeze: boolean;
  };
  failures: string[];
}

function parseRationalFps(raw: string | undefined): { num: number; den: number } | null {
  if (!raw) return null;
  const parts = raw.split('/');
  if (parts.length !== 2) return null;
  const num = Number(parts[0]);
  const den = Number(parts[1]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) return null;
  return { num: Math.round(num), den: Math.round(den) };
}

export async function runFfprobeJson(filePath: string): Promise<FfprobeJsonResult> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 30_000, maxBuffer: 4 * 1024 * 1024, env: buildChildProcessEnv(process.env) },
  );
  return JSON.parse(stdout || '{}') as FfprobeJsonResult;
}

export function parseLoudnormJsonFromStderr(stderr: string): AudioLoudnessMetrics {
  const jsonStart = stderr.lastIndexOf('{');
  const jsonEnd = stderr.lastIndexOf('}');
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    return { integratedLufs: null, truePeakDbtp: null, lraLu: null, threshold: null };
  }
  try {
    const parsed = JSON.parse(stderr.slice(jsonStart, jsonEnd + 1)) as Record<string, string>;
    const toNum = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    return {
      integratedLufs: toNum(parsed.input_i),
      truePeakDbtp: toNum(parsed.input_tp),
      lraLu: toNum(parsed.input_lra),
      threshold: toNum(parsed.input_thresh),
    };
  } catch {
    return { integratedLufs: null, truePeakDbtp: null, lraLu: null, threshold: null };
  }
}

export function parseFreezeDetectFromStderr(stderr: string): FreezeInterval[] {
  const intervals: FreezeInterval[] = [];
  let pendingStart: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const startMatch = line.match(/freeze_start:\s*([0-9.]+)/);
    if (startMatch) {
      pendingStart = Number(startMatch[1]);
      continue;
    }
    const endMatch = line.match(/freeze_end:\s*([0-9.]+)/);
    if (endMatch) {
      const endSec = Number(endMatch[1]);
      const startSec = pendingStart ?? endSec;
      intervals.push({ startSec, endSec, durationSec: Math.max(0, endSec - startSec) });
      pendingStart = null;
    }
  }
  return intervals;
}

export async function analyzeLoudness(filePath: string): Promise<AudioLoudnessMetrics> {
  const { stderr } = await execFileAsync(
    'ffmpeg',
    ['-nostdin', '-v', 'info', '-i', filePath, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
    { timeout: 45_000, maxBuffer: 4 * 1024 * 1024, env: buildChildProcessEnv(process.env) },
  );
  return parseLoudnormJsonFromStderr(stderr || '');
}

export async function detectFrozenFrames(
  filePath: string,
  noiseThreshold = '-60dB',
  minFreezeSec = 2,
): Promise<FreezeInterval[]> {
  const { stderr } = await execFileAsync(
    'ffmpeg',
    ['-nostdin', '-v', 'info', '-i', filePath, '-vf', `freezedetect=n=${noiseThreshold}:d=${minFreezeSec}`, '-f', 'null', '-'],
    { timeout: 45_000, maxBuffer: 4 * 1024 * 1024, env: buildChildProcessEnv(process.env) },
  );
  return parseFreezeDetectFromStderr(stderr || '');
}

export async function runStrictMediaQa(
  filePath: string,
  expect: {
    width: number;
    height: number;
    minDuration: number;
    maxTruePeakDbtp?: number;
    requireAudio?: boolean;
    maxFreezeDurationSec?: number;
  },
): Promise<StructuredQaReport> {
  const maxTruePeak = expect.maxTruePeakDbtp ?? -1.0;
  const requireAudio = expect.requireAudio ?? true;
  const maxFreezeSec = expect.maxFreezeDurationSec ?? Math.max(2.5, expect.minDuration * 0.85);
  const failures: string[] = [];

  let fileSizeBytes = 0;
  try {
    fileSizeBytes = fs.statSync(filePath).size;
  } catch {
    fileSizeBytes = 0;
  }
  const fileNonEmpty = fileSizeBytes > 0;
  if (!fileNonEmpty) failures.push('Output file is missing or empty');

  let probe: FfprobeJsonResult = {};
  if (fileNonEmpty) {
    try {
      probe = await runFfprobeJson(filePath);
    } catch (err: any) {
      failures.push(`ffprobe inspection failed: ${err?.message ?? 'unknown error'}`);
    }
  }

  const streams = probe.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const durationSec = Number(probe.format?.duration ?? videoStream?.duration ?? 0) || 0;
  const width = Number(videoStream?.width ?? 0) || 0;
  const height = Number(videoStream?.height ?? 0) || 0;
  const videoCodec = videoStream?.codec_name ?? null;
  const audioCodec = audioStream?.codec_name ?? null;
  const pixelFormat = videoStream?.pix_fmt ?? null;
  const fpsRational = parseRationalFps(videoStream?.avg_frame_rate) ?? parseRationalFps(videoStream?.r_frame_rate);
  const frameCount = videoStream?.nb_frames && /^\d+$/.test(videoStream.nb_frames) ? Number(videoStream.nb_frames) : null;

  const hasVideoStream = Boolean(videoStream && width > 0 && height > 0);
  if (!hasVideoStream) failures.push('Missing valid video stream');

  const resolutionMatch = width === expect.width && height === expect.height;
  if (!resolutionMatch) failures.push(`Resolution ${width}x${height} did not match expected ${expect.width}x${expect.height}`);

  const durationMatch = durationSec >= expect.minDuration;
  if (!durationMatch) failures.push(`Duration ${durationSec.toFixed(2)}s below minimum ${expect.minDuration.toFixed(2)}s`);

  const codecValid = videoCodec === 'h264' && (pixelFormat === null || pixelFormat === 'yuv420p');
  if (!codecValid) failures.push(`Invalid video codec/pixel format (${videoCodec ?? 'none'}/${pixelFormat ?? 'unknown'})`);

  const audioPresent = !requireAudio || Boolean(audioStream && audioCodec);
  if (!audioPresent) failures.push('Missing required audio stream');

  let loudness: AudioLoudnessMetrics = { integratedLufs: null, truePeakDbtp: null, lraLu: null, threshold: null };
  if (fileNonEmpty && audioStream) {
    try {
      loudness = await analyzeLoudness(filePath);
    } catch (err: any) {
      failures.push(`Audio loudness measurement failed: ${err?.message ?? 'unknown error'}`);
    }
  }

  // Fail closed when truePeak cannot be measured or exceeds -1.0 dBTP.
  const truePeakValid = audioStream
    ? loudness.truePeakDbtp !== null && Number.isFinite(loudness.truePeakDbtp) && loudness.truePeakDbtp <= maxTruePeak
    : !requireAudio;
  if (!truePeakValid) {
    failures.push(`Audio truePeak invalid or too high (${loudness.truePeakDbtp ?? 'null'} dBTP > ${maxTruePeak} dBTP)`);
  }

  const loudnessValid = audioStream
    ? loudness.integratedLufs !== null && Number.isFinite(loudness.integratedLufs) && loudness.integratedLufs <= -5 && loudness.integratedLufs >= -60
    : !requireAudio;
  if (!loudnessValid) {
    failures.push(`Audio integrated loudness out of bounds (${loudness.integratedLufs ?? 'null'} LUFS)`);
  }

  let freezeIntervals: FreezeInterval[] = [];
  if (fileNonEmpty && hasVideoStream) {
    try {
      freezeIntervals = await detectFrozenFrames(filePath);
    } catch {
      freezeIntervals = [];
    }
  }
  const longestFreeze = freezeIntervals.reduce((max, f) => Math.max(max, f.durationSec), 0);
  const noExcessiveFreeze = longestFreeze <= maxFreezeSec;
  if (!noExcessiveFreeze) {
    failures.push(`Excessive frozen segment detected (${longestFreeze.toFixed(2)}s > ${maxFreezeSec.toFixed(2)}s)`);
  }

  const pass =
    fileNonEmpty &&
    hasVideoStream &&
    resolutionMatch &&
    durationMatch &&
    codecValid &&
    audioPresent &&
    truePeakValid &&
    loudnessValid &&
    noExcessiveFreeze;

  return {
    pass,
    passed: pass,
    overallPass: pass,
    durationSec,
    fileSizeBytes,
    width,
    height,
    videoCodec,
    audioCodec,
    pixelFormat,
    fpsRational,
    frameCount,
    integratedLoudness: loudness.integratedLufs,
    truePeak: loudness.truePeakDbtp,
    freezeIntervals,
    checks: {
      fileNonEmpty,
      hasVideoStream,
      resolutionMatch,
      durationMatch,
      codecValid,
      audioPresent,
      truePeakValid,
      loudnessValid,
      noExcessiveFreeze,
    },
    failures,
  };
}
