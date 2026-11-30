/**
 * FRAMORA reference / reverse-engineering analysis foundation.
 *
 * Connected stages in this build:
 * - bounded, uniform full-duration frame sampling
 * - FFmpeg scene-change candidates (not verified editorial cuts)
 * - Pillow pixel metrics and palette extraction
 * - deterministic shot intervals and pacing distributions
 *
 * Camera reconstruction, frame-level OCR, speech/audio models and animation
 * reconstruction are explicitly reported as not connected. Do not turn
 * sampled-frame differences into camera-motion claims.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, probeMedia, run, PYTHON, PY_DIR, HAS_FFMPEG } from './media.ts';

export const REFERENCE_DIMENSIONS = [
  { key: 'palette', label: 'Color palette & grading', measurable: true, availability: 'measured', detail: 'Palette, luminance and saturation statistics from sampled frames.' },
  { key: 'lighting', label: 'Lighting & tonal contrast', measurable: true, availability: 'partial', detail: 'Brightness and contrast only; lighting direction and intent are not inferred.' },
  { key: 'composition', label: 'Frame composition & density', measurable: true, availability: 'partial', detail: 'Frame geometry and edge density only; semantic subject placement needs review.' },
  { key: 'motion', label: 'Pixel motion activity', measurable: true, availability: 'partial', detail: 'Sampled-frame differences; this is not camera-motion reconstruction.' },
  { key: 'pacing', label: 'Shot duration & cut rhythm', measurable: true, availability: 'measured', detail: 'Scene-change candidate timestamps and shot-duration statistics.' },
  { key: 'transitions', label: 'Shot boundaries & transitions', measurable: true, availability: 'partial', detail: 'Scene-change candidates are measured; transition types are not classified.' },
  { key: 'shot_structure', label: 'Shot-by-shot breakdown', measurable: true, availability: 'measured', detail: 'Ordered shot intervals, candidate boundaries and duration distribution.' },
  { key: 'character', label: 'Character shapes & design', measurable: false, availability: 'manual', detail: 'Requires visual review; character identity or protected designs are not inferred.' },
  { key: 'environment', label: 'Backgrounds & environments', measurable: false, availability: 'manual', detail: 'Requires visual review of the sampled frames.' },
  { key: 'typography', label: 'Typography & overlays', measurable: false, availability: 'not_connected', detail: 'OCR, font matching and overlay tracking are not connected.' },
  { key: 'audio', label: 'Audio stream inspection', measurable: true, availability: 'partial', detail: 'Audio presence and codec metadata only; no transcript or beat grid.' },
  { key: 'camera_motion', label: 'Camera movement reconstruction', measurable: false, availability: 'not_connected', detail: 'Zoom, pan, rotation, shake and easing curves need an isolated vision worker.' },
  { key: 'time_effects', label: 'Speed ramps & freeze frames', measurable: false, availability: 'not_connected', detail: 'Temporal-flow analysis is not connected.' },
  { key: 'captions', label: 'Caption OCR & word timing', measurable: false, availability: 'not_connected', detail: 'Frame-level OCR and speech alignment are not connected.' },
  { key: 'motion_graphics', label: 'Motion graphics & animation timing', measurable: false, availability: 'not_connected', detail: 'Animated-element tracking, frame strips and easing reconstruction are not connected.' },
  { key: 'narrative', label: 'Narration & story structure', measurable: false, availability: 'not_connected', detail: 'Transcription and hook, setup, proof, re-hook, payoff and CTA analysis are not connected.' },
  { key: 'music_sync', label: 'Music beats, drops & synchronization', measurable: false, availability: 'not_connected', detail: 'BPM, downbeats, drops and cut-to-beat analysis are not connected.' },
  { key: 'sound_effects', label: 'Voice, music & sound effects', measurable: false, availability: 'not_connected', detail: 'Source separation, loudness, sound-event classification and SFX placement are not connected.' },
] as const;

export type DimensionKey = (typeof REFERENCE_DIMENSIONS)[number]['key'];

export type AnalyzedAttribute = {
  attribute: string;
  value: string;
  evidence: string;
  confidence: number;
  status: 'measured' | 'needs_review' | 'unavailable';
  enabled: boolean;
};

export type ShotSegment = {
  id: string;
  index: number;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
};

export type ShotStructure = {
  sceneChangeCandidates: number[];
  shots: ShotSegment[];
  stats: {
    shotCount: number;
    candidateCount: number;
    averageShotSeconds: number;
    medianShotSeconds: number;
    p10ShotSeconds: number;
    p90ShotSeconds: number;
    cutsPerMinute: number;
    firstCandidateSeconds: number | null;
    candidatesByQuarter: number[];
  };
};

export type AnalysisCapability = {
  key: string;
  label: string;
  status: 'measured' | 'partial' | 'manual' | 'not_connected';
  evidence: string;
  limitation: string;
};

export type ReferenceProfileJson = {
  analyzer: string;
  source: {
    assetId: string;
    kind: string;
    filename: string;
    duration: number;
    width: number;
    height: number;
    framesAnalyzed: number;
    sampleTimestamps: number[];
    samplingStrategy: 'uniform_across_full_duration' | 'single_image';
  };
  palette: { hex: string; share: number }[];
  metrics: Record<string, unknown>;
  pacing: {
    cuts: number;
    cutsPerMinute: number;
    avgShotSeconds: number;
    medianShotSeconds: number;
    p10ShotSeconds: number;
    p90ShotSeconds: number;
    firstCutSeconds: number | null;
    cutsByQuarter: number[];
    label: string;
  };
  shotStructure: ShotStructure;
  capabilities: AnalysisCapability[];
  dimensions: Record<string, { label: string; status: string; attributes: AnalyzedAttribute[] }>;
  /** Legacy field retained for previously stored profiles; this is a sampling-coverage heuristic, not calibrated confidence. */
  confidence: number;
  sampleCountScore: number;
  confidenceInterpretation: string;
  limitations: string[];
  generatedAt: string;
};

export function buildShotStructure(candidateTimes: number[], durationSeconds: number): ShotStructure {
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  const candidates = [...new Set(candidateTimes
    .filter((time) => Number.isFinite(time) && time > 0 && time < duration)
    .map((time) => Number(time.toFixed(3))))].sort((a, b) => a - b);

  const boundaries = [0, ...candidates, duration];
  const shots: ShotSegment[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const startSeconds = boundaries[i];
    const endSeconds = boundaries[i + 1];
    if (endSeconds <= startSeconds) continue;
    shots.push({
      id: 'shot_' + String(shots.length + 1).padStart(3, '0'),
      index: shots.length + 1,
      startSeconds: Number(startSeconds.toFixed(3)),
      endSeconds: Number(endSeconds.toFixed(3)),
      durationSeconds: Number((endSeconds - startSeconds).toFixed(3)),
    });
  }

  const values = shots.map((shot) => shot.durationSeconds).sort((a, b) => a - b);
  const percentile = (p: number) => {
    if (!values.length) return 0;
    const position = (values.length - 1) * p;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    const weight = position - lower;
    return values[lower] * (1 - weight) + values[upper] * weight;
  };
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const candidatesByQuarter = [0, 1, 2, 3].map((quarter) =>
    candidates.filter((time) => time >= duration * quarter / 4 && time < duration * (quarter + 1) / 4).length,
  );

  return {
    sceneChangeCandidates: candidates,
    shots,
    stats: {
      shotCount: shots.length,
      candidateCount: candidates.length,
      averageShotSeconds: Number(average.toFixed(3)),
      medianShotSeconds: Number(percentile(0.5).toFixed(3)),
      p10ShotSeconds: Number(percentile(0.1).toFixed(3)),
      p90ShotSeconds: Number(percentile(0.9).toFixed(3)),
      cutsPerMinute: duration > 0 ? Number((candidates.length / duration * 60).toFixed(2)) : 0,
      firstCandidateSeconds: candidates[0] ?? null,
      candidatesByQuarter,
    },
  };
}

export function buildFrameSampleTimestamps(durationSeconds: number, sampleCount: number): number[] {
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  const count = Number.isFinite(sampleCount) ? Math.max(0, Math.floor(sampleCount)) : 0;
  if (!count) return [];
  return Array.from({ length: count }, (_, index) => Number((index * duration / count).toFixed(3)));
}

async function extractFrames(video: string, outDir: string, count: number, durationSeconds: number) {
  fs.mkdirSync(outDir, { recursive: true });
  const duration = Math.max(0.01, durationSeconds);
  const samplingRate = count / duration;
  const res = await ffmpeg([
    '-y', '-i', video, '-vf', 'fps=' + samplingRate.toFixed(8),
    '-frames:v', String(count), path.join(outDir, 'f_%03d.png'),
  ], { timeoutMs: 180_000 });
  if (res.code !== 0) throw new Error('Frame sampling failed: ' + res.stderr.slice(-500));
  const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
  const timestamps = buildFrameSampleTimestamps(duration, files.length);
  return files.map((file, index) => ({
    file: path.join(outDir, file),
    timestamp: timestamps[index] ?? 0,
  }));
}

async function detectSceneChangeCandidates(video: string, durationSeconds: number) {
  const res = await ffmpeg([
    '-i', video, '-vf', "select='gt(scene,0.28)',metadata=print", '-an', '-f', 'null', '-',
  ], { timeoutMs: 240_000 });
  if (res.code !== 0) throw new Error('Scene-change detection failed');
  const candidates = [...res.stderr.matchAll(/pts_time:(\d+(?:\.\d+)?)/g)]
    .map((match) => Number(match[1]))
    .filter((time) => Number.isFinite(time) && time > 0 && time < durationSeconds);
  return [...new Set(candidates.map((time) => Number(time.toFixed(3))))].sort((a, b) => a - b);
}

function buildCapabilities(
  shotStructure: ShotStructure,
  frameCount: number,
  motionMean: number,
): AnalysisCapability[] {
  return [
    {
      key: 'shots', label: 'Shot intervals and scene-change candidates', status: 'measured',
      evidence: shotStructure.stats.shotCount + ' ordered interval(s) from ' + shotStructure.stats.candidateCount + ' FFmpeg scene-change candidate(s).',
      limitation: 'Candidates may miss subtle edits or mistake fast visual changes for cuts; inspect the shot sheet before reuse.',
    },
    {
      key: 'visual_look', label: 'Palette, brightness, contrast and density', status: 'measured',
      evidence: frameCount + ' uniformly sampled frame(s) analyzed with pixel statistics.',
      limitation: 'Descriptive image statistics do not recover an exact LUT, lighting rig or artistic intent.',
    },
    {
      key: 'pacing', label: 'Shot-duration distribution and cut rate', status: 'measured',
      evidence: shotStructure.stats.cutsPerMinute + ' candidates/min; mean shot ' + shotStructure.stats.averageShotSeconds + 's; median ' + shotStructure.stats.medianShotSeconds + 's.',
      limitation: 'Pacing accuracy depends on the scene detector and does not establish narrative purpose.',
    },
    {
      key: 'composition', label: 'Frame geometry and visual density', status: 'partial',
      evidence: 'Container dimensions and sampled-frame edge density.',
      limitation: 'No semantic subject, face, gaze or rule-of-thirds detector is connected.',
    },
    {
      key: 'motion', label: 'Sampled pixel-difference activity', status: 'partial',
      evidence: 'Mean sampled-frame difference ' + (motionMean * 100).toFixed(1) + '%.',
      limitation: 'This does not separate camera movement, subject motion, animation or scene changes.',
    },
    {
      key: 'transitions', label: 'Transition classification and effect curves', status: 'not_connected',
      evidence: shotStructure.stats.candidateCount + ' scene-change candidate(s) only.',
      limitation: 'Dissolve, whip, zoom, flash, dip, wipe and glitch classification are not connected.',
    },
    {
      key: 'camera_motion', label: 'Zoom, pan, rotation and shake curves', status: 'not_connected',
      evidence: 'No feature-tracking or optical-flow analyzer is connected.',
      limitation: 'Do not interpret frame-difference values as camera movement.',
    },
    {
      key: 'time_effects', label: 'Speed ramps and freeze frames', status: 'not_connected',
      evidence: 'No temporal-flow analyzer is connected.',
      limitation: 'Slow motion and freeze-frame operations are not reconstructed.',
    },
    {
      key: 'typography', label: 'OCR, captions and font estimation', status: 'not_connected',
      evidence: 'No OCR or caption-tracking engine is connected.',
      limitation: 'Burned-in text and editorial overlays are not distinguished in this build.',
    },
    {
      key: 'motion_graphics', label: 'Animation timing and easing', status: 'not_connected',
      evidence: 'No frame-strip or animated-element tracker is connected.',
      limitation: 'Entrance, hold, exit, stagger and easing curves are not reconstructed.',
    },
    {
      key: 'narrative', label: 'Transcript and narrative beats', status: 'not_connected',
      evidence: 'No speech transcription or narrative classifier is connected.',
      limitation: 'Hook, setup, proof, re-hook, payoff and CTA are not inferred.',
    },
    {
      key: 'music_sync', label: 'BPM, beats, drops and cut synchronization', status: 'not_connected',
      evidence: 'No beat-tracking analyzer is connected.',
      limitation: 'Audio stream presence is not evidence of BPM or beat alignment.',
    },
    {
      key: 'sound_effects', label: 'Voice, music and sound-effect analysis', status: 'not_connected',
      evidence: 'No source-separation or sound-event model is connected.',
      limitation: 'No SFX identity, placement, ducking or loudness profile is generated.',
    },
  ];
}

export async function analyzeReferenceAsset(input: {
  absPath: string; assetId: string; kind: 'reference_video' | 'reference_image'; filename: string;
  dimensions: DimensionKey[]; workspace: string;
}): Promise<ReferenceProfileJson> {
  if (!HAS_FFMPEG) throw new Error('Engine dependency missing: FFmpeg is not available, analysis cannot be measured');
  const probe = await probeMedia(input.absPath);
  if (!probe.hasVideo || probe.width <= 0 || probe.height <= 0) {
    throw new Error('Reference media has no decodable video stream');
  }
  if (input.kind === 'reference_video' && (!Number.isFinite(probe.duration) || probe.duration <= 0)) {
    throw new Error('Reference video duration could not be determined');
  }

  const framesDir = path.join(input.workspace, 'ref_frames');
  const frameCount = input.kind === 'reference_video'
    ? Math.max(12, Math.min(48, Math.ceil(probe.duration / 10)))
    : 1;
  let frames: { file: string; timestamp: number }[] = [];

  if (input.kind === 'reference_video') {
    frames = await extractFrames(input.absPath, framesDir, frameCount, probe.duration);
  } else {
    fs.mkdirSync(framesDir, { recursive: true });
    const single = path.join(framesDir, 'f_001.png');
    const res = await ffmpeg(['-y', '-i', input.absPath, '-frames:v', '1', single], { timeoutMs: 60_000 });
    if (res.code !== 0) throw new Error('Could not decode the reference image');
    frames = [{ file: single, timestamp: 0 }];
  }

  const metricsPath = path.join(input.workspace, 'metrics.json');
  const metricsRes = await run(PYTHON, [path.join(PY_DIR, 'analyze_media.py'), 'metrics', framesDir, metricsPath], { timeoutMs: 120_000 });
  if (metricsRes.code !== 0) throw new Error('Frame metrics could not be calculated');
  const metrics = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));

  const candidates = input.kind === 'reference_video'
    ? await detectSceneChangeCandidates(input.absPath, probe.duration)
    : [];
  const shotStructure = buildShotStructure(candidates, probe.duration);
  const cutsPerMinute = shotStructure.stats.cutsPerMinute;
  const avgShotSeconds = shotStructure.stats.averageShotSeconds;
  const pacingLabel = cutsPerMinute >= 45 ? 'fast' : cutsPerMinute >= 18 ? 'moderate' : cutsPerMinute > 0 ? 'slow' : 'static / single take';
  const framesAnalyzed = frames.length;

  // Legacy "confidence" is retained for stored-profile compatibility. It is a coverage heuristic, not calibrated accuracy.
  const sampleCountScore = Number(Math.min(0.9, 0.45 + framesAnalyzed * 0.03).toFixed(2));
  const selected = input.dimensions.length
    ? input.dimensions
    : REFERENCE_DIMENSIONS.map((dimension) => dimension.key as DimensionKey);
  const dimension = (key: DimensionKey) => REFERENCE_DIMENSIONS.find((item) => item.key === key)!;
  const out: Record<string, { label: string; status: string; attributes: AnalyzedAttribute[] }> = {};

  const push = (key: DimensionKey, attributes: AnalyzedAttribute[]) => {
    if (!selected.includes(key)) return;
    const measured = attributes.some((item) => item.status === 'measured');
    const incomplete = attributes.some((item) => item.status !== 'measured');
    const status = measured && incomplete ? 'partial' : measured ? 'measured' : 'needs_review';
    out[key] = { label: dimension(key).label, status, attributes };
  };

  const measuredStatus = input.kind === 'reference_video' ? 'measured' : 'unavailable';

  push('palette', [
    { attribute: 'Dominant palette', value: metrics.palette.slice(0, 5).map((item: any) => item.hex).join(', '), evidence: framesAnalyzed + ' sampled frame(s), median-cut quantization.', confidence: sampleCountScore, status: 'measured', enabled: true },
    { attribute: 'Tonal balance', value: metrics.tone + ' (mean luma ' + (metrics.brightness.mean * 100).toFixed(0) + '%)', evidence: 'Luma mean across sampled frames.', confidence: sampleCountScore, status: 'measured', enabled: true },
    { attribute: 'Saturation', value: metrics.saturation.mean > 0.45 ? 'Vivid, high-chroma' : metrics.saturation.mean > 0.22 ? 'Balanced, natural' : 'Muted, desaturated', evidence: 'Mean sampled HSV saturation ' + (metrics.saturation.mean * 100).toFixed(0) + '%.', confidence: sampleCountScore, status: 'measured', enabled: true },
  ]);

  push('lighting', [
    { attribute: 'Tonal contrast', value: metrics.contrast.mean > 0.28 ? 'High' : metrics.contrast.mean > 0.16 ? 'Medium' : 'Low', evidence: 'Luma standard deviation ' + (metrics.contrast.mean * 100).toFixed(0) + '%. Directional lighting is not inferred.', confidence: sampleCountScore, status: 'measured', enabled: true },
    { attribute: 'Lighting direction', value: 'Needs visual review', evidence: 'Pixel statistics do not establish key-light direction or softness.', confidence: 0, status: 'needs_review', enabled: false },
  ]);

  push('composition', [
    { attribute: 'Visual density', value: metrics.complexity, evidence: 'Edge density ' + (metrics.edgeDensity.mean * 100).toFixed(1) + '%.', confidence: sampleCountScore, status: 'measured', enabled: true },
    { attribute: 'Frame shape', value: probe.width + 'x' + probe.height + ' (' + (probe.width / Math.max(1, probe.height)).toFixed(2) + ':1)', evidence: 'Decoded video stream metadata.', confidence: 0.95, status: 'measured', enabled: true },
    { attribute: 'Focal hierarchy', value: 'Needs visual review', evidence: 'No semantic subject or face detector is connected.', confidence: 0, status: 'needs_review', enabled: false },
  ]);

  push('motion', [
    { attribute: 'Pixel motion activity', value: metrics.frameDifference.mean > 0.08 ? 'High sampled-frame difference' : metrics.frameDifference.mean > 0.02 ? 'Moderate sampled-frame difference' : 'Low sampled-frame difference', evidence: 'Mean delta across ' + framesAnalyzed + ' uniformly sampled frame(s): ' + (metrics.frameDifference.mean * 100).toFixed(1) + '%. This signal does not distinguish camera movement from cuts or subject motion.', confidence: sampleCountScore, status: measuredStatus, enabled: input.kind === 'reference_video' },
    { attribute: 'Camera movement type', value: 'Not reconstructed', evidence: 'Zoom, pan, rotation, shake and easing analysis require a dedicated isolated vision worker.', confidence: 0, status: 'unavailable', enabled: false },
  ]);

  push('shot_structure', [
    { attribute: 'Detected shot intervals', value: String(shotStructure.stats.shotCount), evidence: shotStructure.stats.candidateCount + ' FFmpeg scene-change candidate(s) split the ' + probe.duration.toFixed(2) + 's source into ordered intervals.', confidence: sampleCountScore, status: measuredStatus, enabled: true },
    { attribute: 'Shot-duration distribution', value: 'mean ' + shotStructure.stats.averageShotSeconds + 's · median ' + shotStructure.stats.medianShotSeconds + 's · p10 ' + shotStructure.stats.p10ShotSeconds + 's · p90 ' + shotStructure.stats.p90ShotSeconds + 's', evidence: 'Calculated from ordered candidate timestamps and probed duration.', confidence: sampleCountScore, status: measuredStatus, enabled: true },
  ]);

  push('pacing', [
    { attribute: 'Candidate boundaries', value: String(shotStructure.stats.candidateCount), evidence: 'FFmpeg scene-change score threshold 0.28; candidates require visual review.', confidence: sampleCountScore, status: measuredStatus, enabled: true },
    { attribute: 'Average / median shot length', value: avgShotSeconds + 's / ' + shotStructure.stats.medianShotSeconds + 's', evidence: 'Computed from each ordered shot interval.', confidence: sampleCountScore, status: measuredStatus, enabled: true },
    { attribute: 'Editing rhythm', value: pacingLabel, evidence: cutsPerMinute + ' candidates/min; per-quarter distribution ' + shotStructure.stats.candidatesByQuarter.join(' / '), confidence: sampleCountScore, status: measuredStatus, enabled: true },
  ]);

  push('transitions', [
    { attribute: 'Scene-change candidates', value: shotStructure.stats.candidateCount + ' candidate boundary(ies)', evidence: 'FFmpeg scene-change score threshold 0.28. These are not verified edit cuts or classified transition types.', confidence: sampleCountScore, status: measuredStatus, enabled: true },
    { attribute: 'Transition classification', value: 'Not connected', evidence: 'Dissolve, whip, zoom, flash, dip, wipe and glitch classification are not connected.', confidence: 0, status: 'unavailable', enabled: false },
  ]);

  const unsupportedDimensions: Partial<Record<DimensionKey, string>> = {
    character: 'Character shape and design require visual review; no identity inference is performed.',
    environment: 'Environment description requires visual review of the sampled frames.',
    typography: 'OCR, exact font matching and overlay tracking are not connected.',
    audio: probe.hasAudio
      ? 'Audio stream detected (' + (probe.audioCodec ?? 'codec unknown') + '); transcription and audio-content analysis are not connected.'
      : 'No audio stream detected.',
    camera_motion: 'Zoom, pan, rotation, shake and easing curves require an isolated vision worker.',
    time_effects: 'Speed ramps and freeze frames require temporal-flow analysis.',
    captions: 'OCR caption tracking and word-level audio alignment are not connected.',
    motion_graphics: 'Animated element tracking, frame strips, entrance/exit and easing analysis are not connected.',
    narrative: 'Speech transcription and narrative-beat classification are not connected.',
    music_sync: 'BPM, beats, downbeats, drops and cut-to-beat analysis are not connected.',
    sound_effects: 'Voice/music separation, loudness and sound-event classification are not connected.',
  };

  for (const key of selected) {
    if (out[key]) continue;
    const status = key === 'character' || key === 'environment' ? 'needs_review' : 'unavailable';
    const value = key === 'audio' && !probe.hasAudio ? 'No audio stream detected.' : key === 'audio' ? 'Audio stream present; content analysis is not connected.' : 'Not available in this analyzer version.';
    out[key] = {
      label: dimension(key).label,
      status,
      attributes: [{
        attribute: dimension(key).label,
        value,
        evidence: unsupportedDimensions[key] ?? 'This analysis stage is not connected.',
        confidence: 0,
        status,
        enabled: false,
      }],
    };
  }

  const capabilities = buildCapabilities(shotStructure, framesAnalyzed, Number(metrics.frameDifference.mean ?? 0));
  return {
    analyzer: 'framora-reference-analyzer@0.2.0',
    source: {
      assetId: input.assetId, kind: input.kind, filename: input.filename,
      duration: probe.duration, width: probe.width, height: probe.height,
      framesAnalyzed,
      sampleTimestamps: frames.map((frame) => frame.timestamp),
      samplingStrategy: input.kind === 'reference_video' ? 'uniform_across_full_duration' : 'single_image',
    },
    palette: metrics.palette,
    metrics,
    pacing: {
      cuts: shotStructure.stats.candidateCount,
      cutsPerMinute,
      avgShotSeconds,
      medianShotSeconds: shotStructure.stats.medianShotSeconds,
      p10ShotSeconds: shotStructure.stats.p10ShotSeconds,
      p90ShotSeconds: shotStructure.stats.p90ShotSeconds,
      firstCutSeconds: shotStructure.stats.firstCandidateSeconds,
      cutsByQuarter: shotStructure.stats.candidatesByQuarter,
      label: pacingLabel,
    },
    shotStructure,
    capabilities,
    dimensions: out,
    confidence: sampleCountScore,
    sampleCountScore,
    confidenceInterpretation: 'Legacy confidence numeric fields are a sample-count heuristic; they are not calibrated detection probabilities or a measure of full-source coverage.',
    limitations: [
      'Frames are sampled uniformly across the full source duration; this is not frame-by-frame reconstruction.',
      'Scene-change timestamps are candidates and must be visually reviewed before use in an edit plan.',
      'Pixel frame difference does not distinguish camera movement, subject movement, animation or cuts.',
      'Transition classification, camera curves, speed effects, OCR, animation timing, narrative analysis, BPM and sound-effect analysis are not connected.',
      'Character intent, environment semantics, typography identity and directional lighting require review.',
      'Source footage is not inserted into output. Broad techniques may be reused, not source assets.',
      'This is not pixel-perfect duplication and no duplication is promised.',
    ],
    generatedAt: new Date().toISOString(),
  };
}
