import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { STORAGE_DIR } from '../../db.ts';
import { PYTHON, buildChildProcessEnv, ffmpeg, HAS_FFMPEG } from '../media.ts';
import { analyzeLoudness, runFfprobeJson } from '../qa-verifier.ts';
import { resolveContainedStoragePath } from '../media-probe-worker.ts';
import { getStorageProvider } from '../storage/index.ts';
import { sha256Hex } from '../canonical-hash.ts';

const execFileAsync = promisify(execFile);

const REVERSE_PY = path.resolve(process.cwd(), 'server', 'engine', 'py', 'reverse_analyze.py');

export interface ExtractedSourceReport {
  sourceId: string;
  assetId: string;
  filename: string;
  role: string;
  orderIndex: number;
  mediaKind: 'video' | 'image';
  sha256Checksum: string;
  probe: {
    durationSec: number;
    width: number;
    height: number;
    videoCodec: string | null;
    audioCodec: string | null;
    hasAudio: boolean;
    fpsNum: number | null;
    fpsDen: number | null;
    rFrameRate: string | null;
    avgFrameRate: string | null;
    hasVfr: boolean;
    rotationDeg: number;
    streamWarnings: string[];
  };
  pacing: {
    cutCount: number;
    cutsPerMin: number;
    avgShotSec: number;
    medianShotSec: number;
    p90ShotSec: number;
    hookDurationSec: number;
    label: 'fast_social' | 'balanced_modern' | 'cinematic_deliberate';
  };
  shots: Array<{
    shotIndex: number;
    startSec: number;
    endSec: number;
    durationSec: number;
    transitionIn: string;
    avgBrightness: number;
    avgMotionEnergy: number;
  }>;
  cuts: Array<{ timeSec: number; transitionType: string; detector: string }>;
  visual: {
    brightnessMean: number;
    contrastMean: number;
    saturationMean: number;
    warmthBias: number;
    sharpnessMean: number;
    vignetteStrength: number;
    motionEnergyMean: number;
    letterboxDetected: boolean;
    pillarboxDetected: boolean;
    splitScreenDetected: boolean;
    palette: Array<{ hex: string; share: number }>;
  };
  typographyHeuristic: {
    status: 'inferred' | 'unavailable';
    needsReview: boolean;
    ocrAvailable: boolean;
    likelyTextZone: 'lower_third' | 'center' | 'top';
    bandActivity: { top: number; center: number; lowerThird: number };
  };
  audio: {
    present: boolean;
    integratedLufs: number | null;
    truePeakDbtp: number | null;
    silenceIntervalsCount: number;
    silenceTotalSec: number;
    waveformEnvelope: number[];
    spectralBands: { subBassRatio: number; midSpeechRatio: number; presenceRatio: number } | null;
    rhythm: { status: 'inferred' | 'unavailable'; needsReview: boolean; bpmEstimate: number | null; bpmConfidence: number; onsetCount: number };
  };
  artifacts: {
    contactSheetStorageKey: string | null;
    contactSheetSha256: string | null;
    motionStripStorageKey: string | null;
    motionStripSha256: string | null;
  };
  limitations: string[];
}

export function resolveSafeAssetFilePath(storageKey: string): string | null {
  const fromWorker = resolveContainedStoragePath(storageKey);
  if (fromWorker && fs.existsSync(fromWorker)) return fromWorker;
  if (!storageKey || storageKey.includes('\0') || path.isAbsolute(storageKey) || /^[A-Za-z]:/.test(storageKey)) {
    return null;
  }
  const storageRoot = path.resolve(STORAGE_DIR);
  const candidate = path.resolve(storageRoot, storageKey);
  const rel = path.relative(storageRoot, candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  try {
    if (fs.existsSync(candidate) && !fs.lstatSync(candidate).isSymbolicLink()) {
      return candidate;
    }
  } catch {
    return null;
  }
  return null;
}

function parseRational(raw?: string): { num: number | null; den: number | null; floatVal: number | null } {
  if (!raw || !raw.includes('/')) return { num: null, den: null, floatVal: null };
  const [nStr, dStr] = raw.split('/');
  const num = Number(nStr);
  const den = Number(dStr);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) {
    return { num: null, den: null, floatVal: null };
  }
  return { num: Math.round(num), den: Math.round(den), floatVal: num / den };
}

function detectRotationDegrees(stream: any): number {
  const tagRot = Number(stream?.tags?.rotate ?? NaN);
  if (Number.isFinite(tagRot)) return Math.round(tagRot);
  const sides = Array.isArray(stream?.side_data_list) ? stream.side_data_list : [];
  for (const s of sides) {
    if (Number.isFinite(Number(s?.rotation))) {
      return Math.round(Number(s.rotation));
    }
  }
  return 0;
}

async function detectSilenceIntervals(absPath: string): Promise<{ count: number; totalSec: number }> {
  try {
    const res = await execFileAsync(
      'ffmpeg',
      ['-nostdin', '-i', absPath, '-af', 'silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-'],
      { timeout: 35_000, maxBuffer: 2 * 1024 * 1024, env: buildChildProcessEnv(process.env) },
    );
    const matches = [...(res.stderr || '').matchAll(/silence_duration:\s*([0-9.]+)/g)];
    const totalSec = matches.reduce((sum, m) => sum + (Number(m[1]) || 0), 0);
    return { count: matches.length, totalSec: Number(totalSec.toFixed(2)) };
  } catch {
    return { count: 0, totalSec: 0 };
  }
}

/**
 * Executes isolated, deterministic forensic media analysis on a single clean asset.
 * Runs exclusively outside the API process/HTTP request cycle.
 */
export async function analyzeSingleReferenceSource(params: {
  sourceId: string;
  assetId: string;
  analysisSetId: string;
  filename: string;
  role: string;
  orderIndex: number;
  mime: string;
  storageKey: string;
  sha256Checksum?: string;
}): Promise<ExtractedSourceReport> {
  if (!HAS_FFMPEG) {
    throw new Error('FFmpeg binary is unavailable in worker environment');
  }
  const workDir = path.resolve(STORAGE_DIR, 'cache', 're-worker', `${params.analysisSetId}-${params.sourceId}-${Date.now()}`);
  const framesDir = path.join(workDir, 'frames');
  await fsp.mkdir(framesDir, { recursive: true });

  const artifactDirRel = path.join('re-artifacts', params.analysisSetId);
  const artifactDirAbs = path.join(STORAGE_DIR, artifactDirRel);
  await fsp.mkdir(artifactDirAbs, { recursive: true });

  let absPath = resolveSafeAssetFilePath(params.storageKey);
  if (!absPath) {
    if (!params.storageKey || params.storageKey.includes('\0') || params.storageKey.includes('..')) {
      throw new Error(`Invalid storage key for asset ${params.assetId}`);
    }
    const safeExt = path.extname(params.filename || '').replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
    const stagedPath = path.join(workDir, `source-${params.assetId}${safeExt}`);
    try {
      const provider = getStorageProvider('worker');
      await provider.downloadToFile(params.storageKey, stagedPath);
      absPath = stagedPath;
    } catch {
      const apiProvider = getStorageProvider('api');
      await apiProvider.downloadToFile(params.storageKey, stagedPath).catch(() => {});
      if (fs.existsSync(stagedPath)) absPath = stagedPath;
    }
  }
  if (!absPath || !fs.existsSync(absPath)) {
    throw new Error(`Source file unavailable or failed path containment for asset ${params.assetId}`);
  }

  const fileBuf = await fsp.readFile(absPath);
  const actualSha = sha256Hex(fileBuf);

  try {
    const isImage = params.mime.startsWith('image/');
    const probeJson = await runFfprobeJson(absPath);
    const vStream = probeJson.streams?.find((s) => s.codec_type === 'video') as any;
    const aStream = probeJson.streams?.find((s) => s.codec_type === 'audio') as any;

    const rFps = parseRational(vStream?.r_frame_rate);
    const avgFps = parseRational(vStream?.avg_frame_rate);
    const hasVfr = Boolean(
      rFps.floatVal &&
      avgFps.floatVal &&
      Math.abs(rFps.floatVal - avgFps.floatVal) / Math.max(1, rFps.floatVal) > 0.03,
    );
    const rotationDeg = detectRotationDegrees(vStream);
    const durationSec = isImage ? 4.0 : Math.max(0.5, Number(probeJson.format?.duration ?? vStream?.duration ?? 5));
    const width = Number(vStream?.width ?? 0);
    const height = Number(vStream?.height ?? 0);

    const streamWarnings: string[] = [];
    if (hasVfr) streamWarnings.push('Variable frame rate detected; shot boundaries normalized on wall-clock timestamps.');
    if (rotationDeg !== 0) streamWarnings.push(`Source container rotation metadata (${rotationDeg} deg) noted.`);
    if (!aStream && !isImage) streamWarnings.push('Source video contains no audio stream.');

    let ffmpegCuts: number[] = [];
    let fpsSample = 2.0;

    if (isImage) {
      await fsp.copyFile(absPath, path.join(framesDir, 'frame_0001.png'));
    } else {
      // Adaptive sample FPS so short clips get high resolution and longer videos remain bounded (< 72 frames)
      fpsSample = durationSec <= 12 ? 3.0 : durationSec <= 35 ? 2.0 : Math.max(0.5, 64 / durationSec);
      const extractRes = await ffmpeg(
        ['-y', '-i', absPath, '-vf', `fps=${fpsSample.toFixed(3)},scale=320:-2`, path.join(framesDir, 'frame_%04d.png')],
        { timeoutMs: 90_000 },
      );
      if (extractRes.code !== 0) {
        throw new Error(`Frame extraction failed: ${extractRes.stderr.slice(-300)}`);
      }
      const sceneRes = await ffmpeg(
        ['-i', absPath, '-vf', "select='gt(scene,0.26)',showinfo", '-f', 'null', '-'],
        { timeoutMs: 90_000 },
      );
      ffmpegCuts = [...sceneRes.stderr.matchAll(/pts_time:([0-9.]+)/g)]
        .map((m) => Number(m[1]))
        .filter((n) => Number.isFinite(n));
    }

    const outVisualJson = path.join(workDir, 'visual.json');
    const contactFilename = `${params.sourceId}-contact.png`;
    const motionFilename = `${params.sourceId}-motion.png`;
    const contactOut = path.join(artifactDirAbs, contactFilename);
    const motionOut = path.join(artifactDirAbs, motionFilename);

    const pyArgs = JSON.stringify({
      framesDir,
      outJson: outVisualJson,
      contactOut,
      motionOut,
      fpsSample,
      durationSec,
      ffmpegCuts,
      title: `${params.filename} (${params.role})`,
    });

    const pyVisualRes = await execFileAsync(PYTHON, [REVERSE_PY, 'frames', pyArgs], {
      timeout: 90_000,
      maxBuffer: 2 * 1024 * 1024,
      env: buildChildProcessEnv(process.env),
    });
    if (!fs.existsSync(outVisualJson)) {
      throw new Error(`Visual analyzer produced no output: ${pyVisualRes.stderr}`);
    }
    const visualReport = JSON.parse(await fsp.readFile(outVisualJson, 'utf8'));

    // Audio forensics when stream present
    let audioSection: ExtractedSourceReport['audio'] = {
      present: Boolean(aStream),
      integratedLufs: null,
      truePeakDbtp: null,
      silenceIntervalsCount: 0,
      silenceTotalSec: 0,
      waveformEnvelope: [],
      spectralBands: null,
      rhythm: { status: 'unavailable', needsReview: false, bpmEstimate: null, bpmConfidence: 0, onsetCount: 0 },
    };

    if (aStream && !isImage) {
      const [loudness, silences] = await Promise.all([
        analyzeLoudness(absPath).catch(() => null),
        detectSilenceIntervals(absPath),
      ]);
      const wavPath = path.join(workDir, 'audio.wav');
      const outAudioJson = path.join(workDir, 'audio.json');
      const wavRes = await ffmpeg(
        ['-y', '-i', absPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', wavPath],
        { timeoutMs: 60_000 },
      );
      let dsp: any = null;
      if (wavRes.code === 0 && fs.existsSync(wavPath)) {
        try {
          await execFileAsync(
            PYTHON,
            [REVERSE_PY, 'audio', JSON.stringify({ wavPath, outJson: outAudioJson })],
            { timeout: 45_000, maxBuffer: 2 * 1024 * 1024, env: buildChildProcessEnv(process.env) },
          );
          if (fs.existsSync(outAudioJson)) {
            dsp = JSON.parse(await fsp.readFile(outAudioJson, 'utf8'));
          }
        } catch {
          dsp = null;
        }
      }

      audioSection = {
        present: true,
        integratedLufs: loudness?.integratedLufs ?? null,
        truePeakDbtp: loudness?.truePeakDbtp ?? null,
        silenceIntervalsCount: silences.count,
        silenceTotalSec: silences.totalSec,
        waveformEnvelope: Array.isArray(dsp?.waveformEnvelope) ? dsp.waveformEnvelope : [],
        spectralBands: dsp?.spectralBands ?? null,
        rhythm: dsp?.rhythm ?? { status: 'unavailable', needsReview: true, bpmEstimate: null, bpmConfidence: 0, onsetCount: 0 },
      };
    }

    const contactKey = fs.existsSync(contactOut) ? `${artifactDirRel.replace(/\\/g, '/')}/${contactFilename}` : null;
    const motionKey = fs.existsSync(motionOut) ? `${artifactDirRel.replace(/\\/g, '/')}/${motionFilename}` : null;
    const contactSha = contactKey ? sha256Hex(await fsp.readFile(contactOut)) : null;
    const motionSha = motionKey ? sha256Hex(await fsp.readFile(motionOut)) : null;

    const limitations: string[] = [
      'On-screen typography font family and exact animated text keyframes are unavailable without OCR (rapidocr_onnxruntime/easyocr not installed).',
      'Dense camera trajectory optical flow is unavailable (cv2 not installed).',
      'Speech transcript word timings and music stem separation are unavailable (faster_whisper and demucs not installed).',
    ];
    if (!audioSection.present) {
      limitations.push('No audio track detected in source media.');
    }

    return {
      sourceId: params.sourceId,
      assetId: params.assetId,
      filename: params.filename,
      role: params.role,
      orderIndex: params.orderIndex,
      mediaKind: isImage ? 'image' : 'video',
      sha256Checksum: params.sha256Checksum || actualSha,
      probe: {
        durationSec,
        width,
        height,
        videoCodec: vStream?.codec_name ?? null,
        audioCodec: aStream?.codec_name ?? null,
        hasAudio: Boolean(aStream),
        fpsNum: avgFps.num ?? rFps.num,
        fpsDen: avgFps.den ?? rFps.den,
        rFrameRate: vStream?.r_frame_rate ?? null,
        avgFrameRate: vStream?.avg_frame_rate ?? null,
        hasVfr,
        rotationDeg,
        streamWarnings,
      },
      pacing: visualReport.pacing,
      shots: visualReport.shots || [],
      cuts: visualReport.cuts || [],
      visual: visualReport.visual,
      typographyHeuristic: visualReport.typographyHeuristic,
      audio: audioSection,
      artifacts: {
        contactSheetStorageKey: contactKey,
        contactSheetSha256: contactSha,
        motionStripStorageKey: motionKey,
        motionStripSha256: motionSha,
      },
      limitations,
    };
  } finally {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
