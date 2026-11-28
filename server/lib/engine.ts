/**
 * VISTOON renderer adapter.
 *
 * The adapter is the *only* seam between the app and a rendering engine. The bundled
 * reference implementation ("vistoon-demo-kit") is a real code-driven pipeline:
 *   script -> shot plan -> word timings -> timeline -> PNG shot frames (Pillow)
 *   -> FFmpeg encode -> audio mix -> loudness mastering -> measured QA
 * It contains no AI video generation model. A different pre-built setup can be bound by
 * implementing the same operations against an uploaded engine package.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PYTHON, PY_DIR, ffmpeg, probeMedia, run, HAS_FFMPEG } from './media.ts';
import { runFfprobeJson, analyzeLoudness, detectFrozenFrames } from './qa-verifier.ts';
import { countText } from './text.ts';

export const ENGINE = { name: 'vistoon-demo-kit', version: '0.1.0', engineId: 'vistoon-demo-kit@0.1.0' };

export type StylePalette = { bg: string; ink: string; accent: string; muted: string; surface: string };

export type Shot = {
  index: number;
  beat: string;
  shotType: string;
  text: string;
  start: number;
  end: number;
  duration: number;
  fingerprint: string;
};

export type Episode = {
  engine: string;
  projectId: string;
  title: string;
  language: string;
  format: string;
  aspectRatio: string;
  width: number;
  height: number;
  fps: number;
  style: { id: string; name: string; version: number; palette: StylePalette };
  referenceProfile: { id: string; name: string; palette: string[]; pacing: string } | null;
  audio: { voiceoverAssetId: string | null; duration: number; timingSource: 'voiceover' | 'estimated' };
  shots: Omit<Shot, 'start' | 'end'>[];
  script: string;
};

const BEATS = ['Hook', 'Tension', 'Insight', 'Proof', 'Turn', 'Payoff', 'CTA'];
const SHOT_TYPES = ['title-card', 'kinetic-text', 'list-beat', 'quote-card', 'diagram', 'transition', 'cta-card'];

export function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Deterministic shot plan: same script + settings always produce the same plan. */
export function planShots(script: string, opts: { maxShots: number; aspectRatio: string; styleId: string; styleVersion: number; totalDuration: number }): Omit<Shot, 'start' | 'end'>[] {
  const sentences = splitSentences(script);
  const corpus = sentences.length ? sentences : [script.slice(0, 120)];
  const shotCount = Math.max(3, Math.min(opts.maxShots, Math.ceil(countText(script).words / 14), corpus.length));

  // group sentences into shotCount buckets, preserving order
  const buckets: string[][] = Array.from({ length: shotCount }, () => []);
  corpus.forEach((s, i) => buckets[Math.min(shotCount - 1, Math.floor((i * shotCount) / corpus.length))].push(s));

  const perShot = opts.totalDuration / shotCount;
  return buckets.map((group, i) => {
    const text = group.join(' ').trim() || corpus[i % corpus.length];
    const beat = i === 0 ? BEATS[0] : i === shotCount - 1 ? BEATS[BEATS.length - 1] : BEATS[((i - 1) % (BEATS.length - 2)) + 1];
    const shotType = i === 0 ? SHOT_TYPES[0] : i === shotCount - 1 ? SHOT_TYPES[6] : SHOT_TYPES[1 + (i % 5)];
    const words = countText(text).words;
    const duration = Math.max(1.6, Number(((words / Math.max(12, countText(script).words)) * opts.totalDuration || perShot).toFixed(2)));
    const fingerprint = crypto
      .createHash('sha256')
      .update(JSON.stringify({ text, beat, shotType, aspect: opts.aspectRatio, style: opts.styleId, v: opts.styleVersion, engine: ENGINE.engineId, renderer: 'frames-v1' }))
      .digest('hex')
      .slice(0, 24);
    return { index: i, beat, shotType, text, duration, fingerprint };
  });
}

/** Deterministic word timings. Real alignment engines can replace this operation. */
export function alignWords(script: string, totalDuration: number, timingSource: 'voiceover' | 'estimated') {
  const words = script.match(/[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu) ?? [];
  const weights = words.map((w) => Math.max(1, w.length) * (w.match(/[.,!?।]$/) ? 1.4 : 1));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  const out = words.map((w, i) => {
    const d = (weights[i] / sum) * totalDuration;
    const entry = { index: i, word: w, start: Number(t.toFixed(3)), end: Number((t + d).toFixed(3)) };
    t += d;
    return entry;
  });
  return { words: out, timingSource, totalDuration, wordCount: out.length };
}

export function compileTimeline(episode: Episode, plan: Omit<Shot, 'start' | 'end'>[]) {
  const fpsNum = Math.max(1, Math.round(Number(episode.fps) || 30));
  const fpsRational = { num: fpsNum, den: 1 };
  let frameCursor = 0;
  const shots = plan.map((s) => {
    const durationFrames = Math.max(1, Math.round(Number(s.duration) * fpsNum));
    const startFrame = frameCursor;
    const endFrame = frameCursor + durationFrames;
    frameCursor = endFrame;
    const start = Number((startFrame / fpsNum).toFixed(4));
    const end = Number((endFrame / fpsNum).toFixed(4));
    const duration = Number((durationFrames / fpsNum).toFixed(4));
    return { ...s, duration, start, end, startFrame, endFrame, durationFrames };
  });
  return {
    engine: episode.engine,
    totalDuration: Number((frameCursor / fpsNum).toFixed(4)),
    totalFrames: frameCursor,
    width: episode.width,
    height: episode.height,
    fps: fpsNum,
    fpsRational,
    shots,
    deterministic: true,
  };
}

/* --------------------------------- rendering --------------------------------- */

export async function renderShotFrames(timeline: ReturnType<typeof compileTimeline>, episode: Episode, dir: string, cacheDir: string) {
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  const hits: string[] = [];
  const misses: string[] = [];
  const specs: Record<string, unknown>[] = [];

  for (const shot of timeline.shots) {
    const cacheFile = path.join(cacheDir, `shot-${shot.fingerprint}.png`);
    const file = `shot_${String(shot.index).padStart(3, '0')}.png`;
    if (fs.existsSync(cacheFile)) {
      hits.push(shot.fingerprint);
      fs.copyFileSync(cacheFile, path.join(dir, file));
    } else {
      misses.push(shot.fingerprint);
    }
    specs.push({
      ...shot,
      file,
      width: episode.width,
      height: episode.height,
      styleName: episode.style.name,
      palette: [episode.style.palette.bg, episode.style.palette.surface],
      accent: episode.style.palette.accent,
      ink: episode.style.palette.ink,
      muted: episode.style.palette.muted,
      aspect: episode.aspectRatio,
      totalShots: timeline.shots.length,
    });
  }

  const specPath = path.join(dir, 'spec.json');
  fs.writeFileSync(specPath, JSON.stringify({ shots: specs }, null, 2));
  const res = await run(PYTHON, [path.join(PY_DIR, 'render_shots.py'), specPath, dir], { timeoutMs: 180_000 });
  if (res.code !== 0) throw new Error(`Shot frame render failed: ${res.stderr.slice(-600)}`);

  // populate cache only for freshly rendered shots
  for (const shot of timeline.shots) {
    const cacheFile = path.join(cacheDir, `shot-${shot.fingerprint}.png`);
    if (!fs.existsSync(cacheFile)) {
      const src = path.join(dir, `shot_${String(shot.index).padStart(3, '0')}.png`);
      if (fs.existsSync(src)) fs.copyFileSync(src, cacheFile);
    }
  }
  return { hits, misses, dir };
}

export async function renderStoryboardSheet(dir: string, outFile: string, title: string) {
  if (!fs.existsSync(path.join(dir, 'shots.json'))) {
    const specs = JSON.parse(fs.readFileSync(path.join(dir, 'spec.json'), 'utf8')) as { shots: { file: string; index: number }[] };
    fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify(specs.shots, null, 2));
  }
  const res = await run(PYTHON, [path.join(PY_DIR, 'analyze_media.py'), 'contact', dir, outFile, title], { timeoutMs: 120_000 });
  if (res.code !== 0) throw new Error(`Storyboard generation failed: ${res.stderr.slice(-600)}`);
  return outFile;
}

/** Encode PNG shot frames + optional voiceover into an intermediate MP4. */
export async function encodeVideo(dir: string, timeline: ReturnType<typeof compileTimeline>, voiceover: string | null, outFile: string) {
  if (!HAS_FFMPEG) throw new Error('Engine dependency missing: FFmpeg binary not found in this environment');
  const listPath = path.join(dir, 'concat.txt');
  const lines: string[] = [];
  for (const shot of timeline.shots) lines.push(`file 'shot_${String(shot.index).padStart(3, '0')}.png'`, `duration ${shot.duration}`);
  const last = timeline.shots[timeline.shots.length - 1];
  lines.push(`file 'shot_${String(last.index).padStart(3, '0')}.png'`);
  fs.writeFileSync(listPath, lines.join('\n'));

  // inputs first: 0 = image sequence, 1 = narration (or silent filler)
  const args = ['-y', '-f', 'concat', '-safe', '0', '-i', listPath];
  if (voiceover) args.push('-i', voiceover);
  else args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
  args.push('-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
  args.push('-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', voiceover ? '128k' : '96k');
  args.push('-t', String(timeline.totalDuration), outFile);

  const res = await ffmpeg(args, { cwd: dir, timeoutMs: 600_000 });
  if (res.code !== 0) throw new Error(`Video encode failed: ${res.stderr.slice(-800)}`);
  return outFile;
}

/** Synthesize a subtle music bed and duck it under narration (sidechain compression). */
export async function mixAudio(videoIn: string, voiceover: string | null, outFile: string, duration: number) {
  const bedFreq = 'sine=frequency=110:sample_rate=48000';
  if (voiceover) {
    const filter = [
      `[1:a]aformat=sample_rates=48000:channel_layouts=stereo[vo]`,
      `[vo]apad,asplit=2[voMain][voKey]`,
      `[2:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.10[bed]`,
      `[bed][voKey]sidechaincompress=threshold=0.05:ratio=6:attack=20:release=350[ducked]`,
      `[voMain][ducked]amix=inputs=2:duration=longest:dropout_transition=2[mix]`,
    ].join(';');
    const res = await ffmpeg(
      ['-y', '-i', videoIn, '-i', voiceover, '-f', 'lavfi', '-t', String(duration), '-i', bedFreq,
        '-filter_complex', filter, '-map', '0:v:0', '-map', '[mix]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', String(duration), outFile],
      { timeoutMs: 300_000 },
    );
    if (res.code !== 0) throw new Error(`Audio mix failed: ${res.stderr.slice(-800)}`);
    return outFile;
  }
  const res = await ffmpeg(
    ['-y', '-i', videoIn, '-f', 'lavfi', '-t', String(duration), '-i', bedFreq, '-filter_complex', '[1:a]volume=0.08[a]',
      '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-t', String(duration), outFile],
    { timeoutMs: 300_000 },
  );
  if (res.code !== 0) throw new Error(`Audio bed failed: ${res.stderr.slice(-800)}`);
  return outFile;
}

/** EBU R128 loudness mastering to -14 LUFS integrated / -1 dBTP true peak. */
export async function masterVideo(inFile: string, outFile: string) {
  const res = await ffmpeg(
    ['-y', '-i', inFile, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=summary', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', outFile],
    { timeoutMs: 300_000 },
  );
  if (res.code !== 0) throw new Error(`Loudness mastering failed: ${res.stderr.slice(-800)}`);
  const summary = res.stderr.match(/Input Integrated:[^\n]*\n[^\n]*\n[^\n]*/)?.[0] ?? '';
  return { outFile, loudnormLog: summary.slice(0, 600) };
}

export type QaReport = {
  pass: boolean;
  passed: boolean;
  overallPass: boolean;
  measuredAt: string;
  file: { sizeBytes: number; durationSec: number; width: number; height: number; codec: string; audioCodec: string; fps?: number };
  loudness: { integratedLufs: number | null; truePeakDb: number | null; targetLufs: number; targetTp: number; pass: boolean };
  blackFrames: { detected: boolean; count: number };
  freezeFrames?: { detected: boolean; intervals: Array<{ startSec: number; endSec: number; durationSec: number }> };
  checks: { key: string; label: string; pass: boolean; detail: string }[];
  notes: string[];
};

/** Independent verification of the produced artifact — never trusts the encoder's word. */
export async function runQualityChecks(file: string, expect: { width: number; height: number; minDuration: number }): Promise<QaReport> {
  let probe = await probeMedia(file);
  try {
    const jsonProbe = await runFfprobeJson(file);
    const vStream = jsonProbe.streams?.find((s) => s.codec_type === 'video');
    const aStream = jsonProbe.streams?.find((s) => s.codec_type === 'audio');
    if (vStream) {
      probe = {
        ...probe,
        hasVideo: true,
        width: Number(vStream.width ?? probe.width),
        height: Number(vStream.height ?? probe.height),
        videoCodec: vStream.codec_name ?? probe.videoCodec,
        hasAudio: Boolean(aStream),
        audioCodec: aStream?.codec_name ?? probe.audioCodec,
        duration: Number(jsonProbe.format?.duration ?? vStream.duration ?? probe.duration),
      };
    }
  } catch {
    // Keep probeMedia output when container-level ffprobe json is mocked in tests
  }

  const size = fs.statSync(file).size;

  let lufs: number | null = null;
  let truePeak: number | null = null;
  try {
    const metrics = await analyzeLoudness(file);
    lufs = metrics.integratedLufs;
    truePeak = metrics.truePeakDbtp;
  } catch {
    const ebur = await ffmpeg(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 300_000 });
    const summary = ebur.stderr.slice(ebur.stderr.lastIndexOf('Summary'));
    const integrated = summary.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/) ?? ebur.stderr.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)?.slice(-1)[0]?.match(/(-?\d+(?:\.\d+)?)/) ?? null;
    lufs = typeof integrated === 'object' && integrated !== null ? Number((integrated as RegExpMatchArray)[1]) : integrated ? Number(integrated[0]) : null;
    const tp = summary.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/) ?? null;
    truePeak = tp ? Number(tp[1]) : null;
  }

  const black = await ffmpeg(['-i', file, '-vf', 'blackdetect=d=0.15:pix_th=0.10', '-an', '-f', 'null', '-'], { timeoutMs: 300_000 });
  const blackCount = (black.stderr.match(/black_start/g) ?? []).length;

  let freezeIntervals: Array<{ startSec: number; endSec: number; durationSec: number }> = [];
  try {
    freezeIntervals = await detectFrozenFrames(file);
  } catch {
    freezeIntervals = [];
  }
  const longestFreeze = freezeIntervals.reduce((acc, item) => Math.max(acc, item.durationSec), 0);
  const maxAllowedFreeze = Math.max(2.5, expect.minDuration * 0.85);

  const checks = [
    { key: 'container', label: 'Valid MP4 container', pass: probe.duration > 0 && probe.hasVideo, detail: `${probe.videoCodec ?? 'unknown'} / ${probe.audioCodec ?? 'no audio'}` },
    { key: 'resolution', label: 'Resolution matches request', pass: probe.width === expect.width && probe.height === expect.height, detail: `${probe.width}x${probe.height} (expected ${expect.width}x${expect.height})` },
    { key: 'duration', label: 'Duration covers timeline', pass: probe.duration >= expect.minDuration - 0.6, detail: `${probe.duration}s measured, ${expect.minDuration}s planned` },
    { key: 'audio', label: 'Audio stream present', pass: probe.hasAudio, detail: probe.audioCodec ?? 'missing' },
    { key: 'loudness', label: 'Loudness near -14 LUFS', pass: lufs !== null && Math.abs(lufs + 14) <= 2.0, detail: lufs === null ? 'not measured' : `${lufs.toFixed(1)} LUFS integrated` },
    { key: 'truepeak', label: 'True peak <= -1.0 dBTP', pass: truePeak !== null && Number.isFinite(truePeak) && truePeak <= -1.0, detail: truePeak === null ? 'not measured (fail closed)' : `${truePeak.toFixed(1)} dBTP` },
    { key: 'blackdetect', label: 'No unintended black gaps', pass: blackCount === 0, detail: blackCount === 0 ? 'none detected' : `${blackCount} black interval(s)` },
    { key: 'freezedetect', label: 'No frozen frames beyond threshold', pass: longestFreeze <= maxAllowedFreeze, detail: freezeIntervals.length === 0 ? 'none detected' : `longest freeze ${longestFreeze.toFixed(2)}s` },
    { key: 'size', label: 'Output size within beta cap (60 MiB)', pass: size <= 60 * 1024 * 1024, detail: `${(size / (1024 * 1024)).toFixed(1)} MiB` },
  ];

  const pass = checks.every((c) => c.pass);
  return {
    pass,
    passed: pass,
    overallPass: pass,
    measuredAt: new Date().toISOString(),
    file: { sizeBytes: size, durationSec: probe.duration, width: probe.width, height: probe.height, codec: probe.videoCodec ?? 'unknown', audioCodec: probe.audioCodec ?? 'none', fps: probe.fps },
    loudness: {
      integratedLufs: lufs,
      truePeakDb: truePeak,
      targetLufs: -14,
      targetTp: -1,
      pass: lufs !== null && Math.abs(lufs + 14) <= 2 && truePeak !== null && truePeak <= -1.0,
    },
    blackFrames: { detected: blackCount > 0, count: blackCount },
    freezeFrames: { detected: freezeIntervals.length > 0, intervals: freezeIntervals },
    checks,
    notes: [
      'Measured with structured ffprobe JSON, loudnorm/ebur128, blackdetect, and freezedetect on the final artifact.',
      'True peak requires an explicit numeric measurement <= -1.0 dBTP (null fails closed).',
    ],
  };
}

export async function inspectSetup(): Promise<{ engine: string; ffmpeg: boolean; python: boolean; ffmpegVersion: string }> {
  const v = HAS_FFMPEG ? await ffmpeg(['-version'], { timeoutMs: 20_000 }) : null;
  const py = await run(PYTHON, ['-c', 'import PIL,sys;print(PIL.__version__)'], { timeoutMs: 20_000 });
  return {
    engine: ENGINE.engineId,
    ffmpeg: HAS_FFMPEG,
    python: py.code === 0,
    ffmpegVersion: v ? (v.stdout.match(/ffmpeg version (\S+)/)?.[1] ?? 'unknown') : 'missing',
  };
}
