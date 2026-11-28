/**
 * Reference Studio analysis.
 *
 * Measurements come from the actual uploaded media: FFmpeg frame sampling + scene-change
 * detection, then Pillow pixel statistics. Anything that cannot be measured is marked
 * `needs_review` or `unavailable` — the analyzer never invents character design intent,
 * typography or rights.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, probeMedia, run, PYTHON, PY_DIR, HAS_FFMPEG } from './media.ts';

export const REFERENCE_DIMENSIONS = [
  { key: 'palette', label: 'Color palette & grading', measurable: true },
  { key: 'lighting', label: 'Lighting & contrast', measurable: true },
  { key: 'composition', label: 'Visual composition', measurable: true },
  { key: 'motion', label: 'Motion & camera energy', measurable: true },
  { key: 'pacing', label: 'Shot duration & cut rhythm', measurable: true },
  { key: 'transitions', label: 'Transitions & effects', measurable: true },
  { key: 'character', label: 'Character shapes & design', measurable: false },
  { key: 'environment', label: 'Backgrounds & environments', measurable: false },
  { key: 'typography', label: 'Typography & overlays', measurable: false },
  { key: 'audio', label: 'Audio / music timing', measurable: false },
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

export type ReferenceProfileJson = {
  analyzer: string;
  source: { assetId: string; kind: string; filename: string; duration: number; width: number; height: number; framesAnalyzed: number };
  palette: { hex: string; share: number }[];
  metrics: Record<string, unknown>;
  pacing: { cuts: number; cutsPerMinute: number; avgShotSeconds: number; label: string };
  dimensions: Record<string, { label: string; status: string; attributes: AnalyzedAttribute[] }>;
  confidence: number;
  limitations: string[];
  generatedAt: string;
};

async function extractFrames(video: string, outDir: string, count: number) {
  fs.mkdirSync(outDir, { recursive: true });
  const res = await ffmpeg(['-y', '-i', video, '-vf', `fps=${Math.max(0.05, count / 60)}`, '-frames:v', String(count), path.join(outDir, 'f_%03d.png')], { timeoutMs: 180_000 });
  if (res.code !== 0) throw new Error(`Frame sampling failed: ${res.stderr.slice(-500)}`);
  const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
  return files.map((f, i) => ({ file: path.join(outDir, f), timestamp: Number(((i * 60) / count).toFixed(2)) }));
}

async function detectCuts(video: string) {
  const res = await ffmpeg(['-i', video, '-vf', "select='gt(scene,0.28)',metadata=print", '-an', '-f', 'null', '-'], { timeoutMs: 240_000 });
  const times = [...res.stderr.matchAll(/pts_time:(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  return times;
}

export async function analyzeReferenceAsset(input: {
  absPath: string; assetId: string; kind: 'reference_video' | 'reference_image'; filename: string;
  dimensions: DimensionKey[]; workspace: string;
}): Promise<ReferenceProfileJson> {
  if (!HAS_FFMPEG) throw new Error('Engine dependency missing: FFmpeg is not available, analysis cannot be measured');
  const probe = await probeMedia(input.absPath);
  const framesDir = path.join(input.workspace, 'ref_frames');
  const frameCount = input.kind === 'reference_video' ? 12 : 1;
  let frames: { file: string; timestamp: number }[] = [];

  if (input.kind === 'reference_video') {
    frames = await extractFrames(input.absPath, framesDir, frameCount);
  } else {
    fs.mkdirSync(framesDir, { recursive: true });
    const single = path.join(framesDir, 'f_001.png');
    const res = await ffmpeg(['-y', '-i', input.absPath, '-frames:v', '1', single], { timeoutMs: 60_000 });
    if (res.code !== 0) throw new Error('Could not decode the reference image');
    frames = [{ file: single, timestamp: 0 }];
  }

  const metricsRes = await run(PYTHON, [path.join(PY_DIR, 'analyze_media.py'), 'metrics', framesDir, path.join(input.workspace, 'metrics.json')], { timeoutMs: 120_000 });
  if (metricsRes.code !== 0) throw new Error(`Frame metrics failed: ${metricsRes.stderr.slice(-500)}`);
  const metrics = JSON.parse(fs.readFileSync(path.join(input.workspace, 'metrics.json'), 'utf8'));

  const cuts = input.kind === 'reference_video' ? await detectCuts(input.absPath) : [];
  const shots = cuts.length + 1;
  const avgShotSeconds = probe.duration > 0 ? Number((probe.duration / shots).toFixed(2)) : 0;
  const cutsPerMinute = probe.duration > 0 ? Number(((cuts.length / probe.duration) * 60).toFixed(1)) : 0;
  const pacingLabel = cutsPerMinute >= 45 ? 'fast' : cutsPerMinute >= 18 ? 'moderate' : cutsPerMinute > 0 ? 'slow' : 'static / single take';
  const framesAnalyzed = frames.length;
  const baseConfidence = Number(Math.min(0.9, 0.45 + framesAnalyzed * 0.03).toFixed(2));

  const dim = (key: DimensionKey) => REFERENCE_DIMENSIONS.find((d) => d.key === key)!;
  const out: Record<string, { label: string; status: string; attributes: AnalyzedAttribute[] }> = {};
  const selected = input.dimensions.length ? input.dimensions : REFERENCE_DIMENSIONS.map((d) => d.key as DimensionKey);

  const push = (key: DimensionKey, attrs: AnalyzedAttribute[]) => {
    if (!selected.includes(key)) return;
    out[key] = { label: dim(key).label, status: attrs.some((a) => a.status === 'measured') ? 'measured' : 'needs_review', attributes: attrs };
  };

  push('palette', [
    { attribute: 'Dominant palette', value: metrics.palette.slice(0, 5).map((p: any) => p.hex).join(', '), evidence: `${framesAnalyzed} sampled frame(s), median-cut quantization`, confidence: baseConfidence, status: 'measured', enabled: true },
    { attribute: 'Tonal balance', value: `${metrics.tone} (mean luma ${(metrics.brightness.mean * 100).toFixed(0)}%)`, evidence: `Luma mean across frames`, confidence: baseConfidence, status: 'measured', enabled: true },
    { attribute: 'Saturation character', value: metrics.saturation.mean > 0.45 ? 'Vivid, high-chroma grade' : metrics.saturation.mean > 0.22 ? 'Balanced, natural grade' : 'Muted, desaturated grade', evidence: `Mean HSV saturation ${(metrics.saturation.mean * 100).toFixed(0)}%`, confidence: baseConfidence, status: 'measured', enabled: true },
  ]);

  push('lighting', [
    { attribute: 'Contrast ratio', value: metrics.contrast.mean > 0.28 ? 'High contrast, hard key light' : metrics.contrast.mean > 0.16 ? 'Medium contrast' : 'Low contrast, flat/soft light', evidence: `Luma std-dev ${(metrics.contrast.mean * 100).toFixed(0)}%`, confidence: baseConfidence, status: 'measured', enabled: true },
    { attribute: 'Directional lighting', value: 'Not measurable from pixel statistics alone', evidence: 'Requires human review of sampled frames', confidence: 0.2, status: 'needs_review', enabled: false },
  ]);

  push('composition', [
    { attribute: 'Visual density', value: metrics.complexity, evidence: `Edge density ${(metrics.edgeDensity.mean * 100).toFixed(1)}%`, confidence: baseConfidence, status: 'measured', enabled: true },
    { attribute: 'Frame shape', value: `${probe.width}x${probe.height} (${(probe.width / Math.max(1, probe.height)).toFixed(2)}:1)`, evidence: 'Probed container metadata', confidence: 0.95, status: 'measured', enabled: true },
    { attribute: 'Focal hierarchy / rule of thirds', value: 'Needs human review', evidence: 'Not inferable without subject detection', confidence: 0.2, status: 'needs_review', enabled: false },
  ]);

  push('motion', [
    { attribute: 'Frame-to-frame motion', value: metrics.frameDifference.mean > 0.08 ? 'High motion (fast camera or cuts)' : metrics.frameDifference.mean > 0.02 ? 'Moderate motion' : 'Low motion / near-static frames', evidence: `Mean frame delta ${(metrics.frameDifference.mean * 100).toFixed(1)}%`, confidence: input.kind === 'reference_video' ? baseConfidence : 0.3, status: input.kind === 'reference_video' ? 'measured' : 'unavailable', enabled: input.kind === 'reference_video' },
    { attribute: 'Camera movement type', value: 'Needs human review', evidence: 'Optical-flow analysis not enabled in this build', confidence: 0.2, status: 'needs_review', enabled: false },
  ]);

  push('pacing', [
    { attribute: 'Cut count', value: String(cuts.length), evidence: 'FFmpeg scene-change detection (threshold 0.28)', confidence: input.kind === 'reference_video' ? 0.85 : 0.3, status: input.kind === 'reference_video' ? 'measured' : 'unavailable', enabled: true },
    { attribute: 'Average shot length', value: `${avgShotSeconds}s (${shots} shot(s))`, evidence: 'Duration ÷ detected shots', confidence: input.kind === 'reference_video' ? 0.85 : 0.3, status: input.kind === 'reference_video' ? 'measured' : 'unavailable', enabled: true },
    { attribute: 'Editing rhythm', value: pacingLabel, evidence: `${cutsPerMinute} cuts/min`, confidence: input.kind === 'reference_video' ? 0.8 : 0.3, status: input.kind === 'reference_video' ? 'measured' : 'unavailable', enabled: true },
  ]);

  push('transitions', [
    { attribute: 'Transition character', value: cuts.length ? 'Hard cuts detected at scene boundaries' : 'No scene changes detected', evidence: `${cuts.length} boundary(ies)`, confidence: input.kind === 'reference_video' ? 0.75 : 0.3, status: input.kind === 'reference_video' ? 'measured' : 'unavailable', enabled: true },
    { attribute: 'Fades / wipes / effects', value: 'Not distinguished at this sampling rate', evidence: 'Frame-level effect classification not enabled', confidence: 0.25, status: 'needs_review', enabled: false },
  ]);

  for (const key of ['character', 'environment', 'typography', 'audio'] as DimensionKey[]) {
    if (!selected.includes(key)) continue;
    const label = dim(key).label;
    const attr: AnalyzedAttribute =
      key === 'audio'
        ? { attribute: 'Audio / music timing', value: probe.hasAudio ? 'Audio stream present — timing not transcribed in this pass' : 'No audio stream detected', evidence: `Audio codec: ${probe.audioCodec ?? 'none'}`, confidence: probe.hasAudio ? 0.5 : 0.9, status: probe.hasAudio ? 'needs_review' : 'unavailable', enabled: false }
        : { attribute: label, value: 'Not measurable from pixel statistics — describe it yourself below', evidence: 'Manual authoring required; the analyzer will not invent these attributes', confidence: 0.1, status: 'needs_review', enabled: false };
    out[key] = { label, status: attr.status, attributes: [attr] };
  }

  return {
    analyzer: 'vistoon-reference-analyzer@0.1.0',
    source: { assetId: input.assetId, kind: input.kind, filename: input.filename, duration: probe.duration, width: probe.width, height: probe.height, framesAnalyzed },
    palette: metrics.palette,
    metrics,
    pacing: { cuts: cuts.length, cutsPerMinute, avgShotSeconds, label: pacingLabel },
    dimensions: out,
    confidence: baseConfidence,
    limitations: [
      'Measurements are descriptive statistics of sampled frames, not a creative brief.',
      'Character design, typography and camera intent require your own review.',
      'Source footage is never inserted into output. Techniques are reused, not assets.',
      'This is not pixel-perfect duplication and no duplication is promised.',
    ],
    generatedAt: new Date().toISOString(),
  };
}
