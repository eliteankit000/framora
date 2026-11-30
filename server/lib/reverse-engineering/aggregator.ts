import type { ExtractedSourceReport } from './analyzer-worker.ts';
import {
  EDIT_AST_SCHEMA_VERSION,
  validateEditAst,
  type FramoraEditAst,
} from './edit-ast.ts';

export interface EvidenceLedgerEntry {
  dimension: string;
  claim: string;
  state: 'measured' | 'inferred' | 'unavailable';
  confidence: number;
  recurrence: 'consensus' | 'role_priority' | 'single_source' | 'conflicting' | 'not_measurable';
  citations: Array<{
    sourceId: string;
    assetId: string;
    filename: string;
    role: string;
    valueSummary: string;
  }>;
  needsReview: boolean;
}

export interface ConflictReportItem {
  dimension: string;
  severity: 'info' | 'warning';
  message: string;
  sourceValues: Array<{ sourceId: string; filename: string; role: string; value: string }>;
  resolution: string;
}

export interface RecurrenceSummary {
  sourceCount: number;
  recurringTraits: string[];
  oneOffAnomalies: Array<{ sourceId: string; filename: string; note: string }>;
  rolePriorities: Record<string, string>;
}

export interface AggregatedStyleSynthesis {
  editAst: FramoraEditAst;
  evidenceLedger: EvidenceLedgerEntry[];
  recurrenceReport: RecurrenceSummary;
  conflicts: ConflictReportItem[];
  limitations: string[];
  overallConfidence: number;
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function pickByRole(
  sources: ExtractedSourceReport[],
  preferredRoles: string[],
): ExtractedSourceReport {
  for (const r of preferredRoles) {
    const match = sources.find((s) => s.role === r);
    if (match) return match;
  }
  return sources.find((s) => s.role === 'overall') ?? sources[0];
}

function hexLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function aggregateMultiVideoAnalysis(
  sources: ExtractedSourceReport[],
  targetAspectRatio: '9:16' | '16:9' | '1:1' | '4:5' = '9:16',
): AggregatedStyleSynthesis {
  if (sources.length === 0) {
    throw new Error('Cannot aggregate empty reference source set');
  }

  const videoSources = sources.filter((s) => s.mediaKind === 'video');
  const pacingSources = videoSources.length > 0 ? videoSources : sources;

  const pacingLead = pickByRole(pacingSources, ['pacing', 'overall']);
  const colorLead = pickByRole(sources, ['color', 'overall']);
  const transitionLead = pickByRole(pacingSources, ['transitions', 'pacing', 'overall']);
  const audioSources = sources.filter((s) => s.audio.present);
  const audioLead = audioSources.length > 0 ? pickByRole(audioSources, ['audio', 'overall']) : null;
  const typoLead = pickByRole(sources, ['typography', 'overall']);

  const conflicts: ConflictReportItem[] = [];
  const recurringTraits: string[] = [];
  const oneOffAnomalies: RecurrenceSummary['oneOffAnomalies'] = [];

  // 1. Pacing aggregation & conflict detection
  const cutRates = pacingSources.map((s) => s.pacing.cutsPerMin);
  const avgShots = pacingSources.map((s) => s.pacing.avgShotSec);
  const minCutRate = Math.min(...cutRates);
  const maxCutRate = Math.max(...cutRates);

  let effectiveCutsPerMin = median(cutRates, pacingLead.pacing.cutsPerMin);
  let effectiveAvgShot = median(avgShots, pacingLead.pacing.avgShotSec);

  if (pacingSources.length >= 2 && maxCutRate - minCutRate > 15) {
    effectiveCutsPerMin = pacingLead.pacing.cutsPerMin;
    effectiveAvgShot = pacingLead.pacing.avgShotSec;
    conflicts.push({
      dimension: 'pacing',
      severity: 'warning',
      message: `Cut density diverges across reference videos (${minCutRate.toFixed(1)} to ${maxCutRate.toFixed(1)} cuts/min).`,
      sourceValues: pacingSources.map((s) => ({
        sourceId: s.sourceId,
        filename: s.filename,
        role: s.role,
        value: `${s.pacing.cutsPerMin} cuts/min (${s.pacing.avgShotSec}s avg shot)`,
      })),
      resolution: `Prioritized ${pacingLead.filename} (${pacingLead.role} role): ${effectiveCutsPerMin} cuts/min.`,
    });
  } else if (pacingSources.length >= 2) {
    recurringTraits.push(`Consistent cut cadence across all ${pacingSources.length} videos (~${effectiveCutsPerMin.toFixed(1)} cuts/min, median shot ${effectiveAvgShot.toFixed(2)}s).`);
  }

  effectiveAvgShot = Math.max(0.45, Math.min(25, Number(effectiveAvgShot.toFixed(2))));
  effectiveCutsPerMin = Math.max(1, Math.min(115, Number(effectiveCutsPerMin.toFixed(1))));
  const tempo =
    effectiveAvgShot <= 1.8 ? 'fast_social' : effectiveAvgShot <= 3.5 ? 'balanced_modern' : 'cinematic_deliberate';

  // 2. Color & lighting aggregation
  const brightVals = sources.map((s) => s.visual.brightnessMean);
  const minBright = Math.min(...brightVals);
  const maxBright = Math.max(...brightVals);

  let targetBrightness = median(brightVals, colorLead.visual.brightnessMean);
  let targetContrast = median(sources.map((s) => s.visual.contrastMean), colorLead.visual.contrastMean);
  let meanSat = median(sources.map((s) => s.visual.saturationMean), colorLead.visual.saturationMean);
  let warmthBias = median(sources.map((s) => s.visual.warmthBias), colorLead.visual.warmthBias);
  let vignetteMean = median(sources.map((s) => s.visual.vignetteStrength), colorLead.visual.vignetteStrength);

  if (sources.length >= 2 && maxBright - minBright > 0.25) {
    targetBrightness = colorLead.visual.brightnessMean;
    targetContrast = colorLead.visual.contrastMean;
    meanSat = colorLead.visual.saturationMean;
    warmthBias = colorLead.visual.warmthBias;
    conflicts.push({
      dimension: 'color_exposure',
      severity: 'warning',
      message: `Exposure/luminance varies across references (${minBright.toFixed(2)} to ${maxBright.toFixed(2)}).`,
      sourceValues: sources.map((s) => ({
        sourceId: s.sourceId,
        filename: s.filename,
        role: s.role,
        value: `luma=${s.visual.brightnessMean.toFixed(2)}, sat=${s.visual.saturationMean.toFixed(2)}`,
      })),
      resolution: `Followed color lead ${colorLead.filename} (${colorLead.role} role).`,
    });
  } else if (sources.length >= 2) {
    recurringTraits.push(`Consistent luminance (${targetBrightness.toFixed(2)}) and contrast envelope across references.`);
  }

  // Palette voting weighted across sources (role lead weighted 1.5x)
  const paletteScores = new Map<string, number>();
  for (const s of sources) {
    const w = s.sourceId === colorLead.sourceId ? 1.5 : 1.0;
    for (const sw of s.visual.palette) {
      paletteScores.set(sw.hex, (paletteScores.get(sw.hex) ?? 0) + sw.share * w);
    }
  }
  const palTotal = [...paletteScores.values()].reduce((a, b) => a + b, 0) || 1;
  let mergedPalette = [...paletteScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([hex, sc]) => ({ hex, share: Number((sc / palTotal).toFixed(4)) }));
  if (mergedPalette.length === 0) {
    mergedPalette = [{ hex: '#141418', share: 0.6 }, { hex: '#D97757', share: 0.4 }];
  }

  // Pick a vibrant accent swatch if top 2 swatches are near monochrome
  if (mergedPalette.length >= 2) {
    const firstLuma = hexLuminance(mergedPalette[0].hex);
    if (firstLuma > 0.85 && mergedPalette.some((p) => hexLuminance(p.hex) < 0.35)) {
      recurringTraits.push('High-key light editorial palette detected.');
    } else if (firstLuma < 0.25) {
      recurringTraits.push('Low-key dark studio mood palette detected.');
    }
  }

  // Outlier flags for letterbox / split screen
  const letterboxCount = sources.filter((s) => s.visual.letterboxDetected).length;
  const letterboxPreferred = letterboxCount > sources.length / 2;
  if (letterboxCount > 0 && letterboxCount < sources.length) {
    for (const s of sources) {
      if (s.visual.letterboxDetected !== letterboxPreferred) {
        oneOffAnomalies.push({
          sourceId: s.sourceId,
          filename: s.filename,
          note: s.visual.letterboxDetected ? 'Contains letterbox bars unlike other references' : 'Full-bleed frame unlike letterboxed references',
        });
      }
    }
  }

  // Transition classification across cuts
  const transCounts = new Map<string, number>();
  for (const s of pacingSources) {
    for (const c of s.cuts) {
      transCounts.set(c.transitionType, (transCounts.get(c.transitionType) ?? 0) + 1);
    }
  }
  const topTransition = [...transCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const primaryTransition: FramoraEditAst['transitions']['primary'] =
    topTransition === 'fade_black'
      ? 'fade_black'
      : topTransition === 'flash_cut'
        ? 'flash_cut'
        : tempo === 'cinematic_deliberate'
          ? 'crossfade'
          : 'hard_cut';

  // Audio normalization & BPM check
  const lufsVals = audioSources.map((s) => s.audio.integratedLufs).filter((v): v is number => v !== null && Number.isFinite(v));
  const bpmVals = audioSources
    .map((s) => s.audio.rhythm.bpmEstimate)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (bpmVals.length >= 2 && Math.max(...bpmVals) - Math.min(...bpmVals) > 25) {
    conflicts.push({
      dimension: 'audio_tempo',
      severity: 'info',
      message: `Estimated BPM varies across tracks (${Math.min(...bpmVals)} to ${Math.max(...bpmVals)} BPM).`,
      sourceValues: audioSources.map((s) => ({
        sourceId: s.sourceId,
        filename: s.filename,
        role: s.role,
        value: s.audio.rhythm.bpmEstimate ? `~${s.audio.rhythm.bpmEstimate} BPM` : 'unmeasured',
      })),
      resolution: audioLead?.audio.rhythm.bpmEstimate
        ? `Adopted ${audioLead.filename} tempo (~${audioLead.audio.rhythm.bpmEstimate} BPM) for beat-snap guidance.`
        : 'Marked tempo estimation for manual confirmation.',
    });
  }

  const silenceMaxGap =
    audioSources.some((s) => s.audio.silenceTotalSec > 1.5) ? 0.45 : tempo === 'fast_social' ? 0.25 : 0.4;

  const avgMotion = median(sources.map((s) => s.visual.motionEnergyMean), 0.06);
  const motionIntensity: 'calm' | 'moderate' | 'high' =
    avgMotion > 0.12 ? 'high' : avgMotion > 0.05 ? 'moderate' : 'calm';

  const editAst = validateEditAst({
    schemaVersion: EDIT_AST_SCHEMA_VERSION,
    pacing: {
      tempo,
      cutsPerMin: effectiveCutsPerMin,
      avgShotSec: effectiveAvgShot,
      medianShotSec: Number(Math.max(0.45, Math.min(25, median(pacingSources.map((s) => s.pacing.medianShotSec), effectiveAvgShot))).toFixed(2)),
      hookMaxSec: Number(Math.max(0.8, Math.min(6, pacingLead.pacing.hookDurationSec)).toFixed(2)),
      minClipSec: Number(Math.max(0.45, effectiveAvgShot * 0.45).toFixed(2)),
      maxClipSec: Number(Math.max(1.2, Math.min(35, effectiveAvgShot * 2.2)).toFixed(2)),
      beatSnapEnabled: Boolean(audioLead?.audio.rhythm.bpmEstimate) || tempo === 'fast_social',
      allowJumpCuts: tempo !== 'cinematic_deliberate',
    },
    transitions: {
      primary: primaryTransition,
      secondary: primaryTransition === 'hard_cut' ? 'flash_cut' : 'hard_cut',
      crossfadeDurationSec: tempo === 'fast_social' ? 0.15 : 0.35,
      allowed: ['hard_cut', 'crossfade', 'flash_cut', 'fade_black'],
    },
    color: {
      palette: mergedPalette,
      targetBrightness: Number(Math.max(0.12, Math.min(0.9, targetBrightness)).toFixed(3)),
      targetContrast: Number(Math.max(0.06, Math.min(0.55, targetContrast)).toFixed(3)),
      contrastBoost: Number(Math.max(0.85, Math.min(1.3, 1.0 + (targetContrast - 0.18) * 0.65)).toFixed(3)),
      saturationScale: Number(Math.max(0.7, Math.min(1.35, 0.85 + meanSat * 0.55)).toFixed(3)),
      warmthShift: Number(Math.max(-0.25, Math.min(0.25, warmthBias)).toFixed(3)),
      vignetteStrength: Number(Math.max(0, Math.min(0.6, vignetteMean * 1.4)).toFixed(3)),
      letterboxPreferred,
    },
    captions: {
      position: typoLead.typographyHeuristic.likelyTextZone,
      fontStyle: tempo === 'fast_social' ? 'condensed_impact' : 'clean_sans_bold',
      fontScale: 1.0,
      maxWordsPerLine: tempo === 'fast_social' ? 4 : 6,
      accentHighlight: true,
      ocrVerified: false,
    },
    audio: {
      targetLufs: Number(Math.max(-20, Math.min(-10, median(lufsVals, -14))).toFixed(1)),
      maxTruePeakDbtp: -1.0,
      musicDuckingDb: -16,
      silenceTrimMaxGapSec: silenceMaxGap,
      estimatedBpm: audioLead?.audio.rhythm.bpmEstimate ?? null,
      bpmVerified: false,
      voicePriority: true,
    },
    framing: {
      preferredAspectRatio: targetAspectRatio,
      splitScreenPattern: sources.filter((s) => s.visual.splitScreenDetected).length > sources.length / 2,
      motionIntensity,
    },
  });

  const evidenceLedger: EvidenceLedgerEntry[] = [
    {
      dimension: 'pacing',
      claim: `${editAst.pacing.tempo} cadence (~${editAst.pacing.cutsPerMin} cuts/min, avg shot ${editAst.pacing.avgShotSec}s)`,
      state: 'measured',
      confidence: conflicts.some((c) => c.dimension === 'pacing') ? 0.72 : 0.92,
      recurrence: conflicts.some((c) => c.dimension === 'pacing')
        ? 'conflicting'
        : sources.length > 1
          ? 'consensus'
          : 'single_source',
      citations: sources.map((s) => ({
        sourceId: s.sourceId,
        assetId: s.assetId,
        filename: s.filename,
        role: s.role,
        valueSummary: `${s.pacing.cutCount} cuts · ${s.pacing.cutsPerMin} cuts/min`,
      })),
      needsReview: conflicts.some((c) => c.dimension === 'pacing'),
    },
    {
      dimension: 'color_and_lighting',
      claim: `Luma=${editAst.color.targetBrightness}, contrast=${editAst.color.targetContrast}, ${mergedPalette.length} dominant hex swatches`,
      state: 'measured',
      confidence: conflicts.some((c) => c.dimension === 'color_exposure') ? 0.74 : 0.9,
      recurrence: conflicts.some((c) => c.dimension === 'color_exposure')
        ? 'conflicting'
        : sources.length > 1
          ? 'consensus'
          : 'single_source',
      citations: sources.map((s) => ({
        sourceId: s.sourceId,
        assetId: s.assetId,
        filename: s.filename,
        role: s.role,
        valueSummary: `luma=${s.visual.brightnessMean.toFixed(2)}, vignette=${s.visual.vignetteStrength.toFixed(2)}`,
      })),
      needsReview: false,
    },
    {
      dimension: 'audio_rhythm',
      claim: audioLead
        ? `Integrated loudness ~${editAst.audio.targetLufs} LUFS${editAst.audio.estimatedBpm ? `, estimated ~${editAst.audio.estimatedBpm} BPM (unverified)` : ''}`
        : 'No audio track detected across reference files',
      state: audioLead ? 'inferred' : 'unavailable',
      confidence: audioLead ? 0.68 : 0,
      recurrence: audioLead ? (sources.length > 1 ? 'role_priority' : 'single_source') : 'not_measurable',
      citations: sources.map((s) => ({
        sourceId: s.sourceId,
        assetId: s.assetId,
        filename: s.filename,
        role: s.role,
        valueSummary: s.audio.present
          ? `${s.audio.integratedLufs ?? 'n/a'} LUFS${s.audio.rhythm.bpmEstimate ? ` · ~${s.audio.rhythm.bpmEstimate} BPM` : ''}`
          : 'no audio track',
      })),
      needsReview: true,
    },
    {
      dimension: 'typography_and_captions',
      claim: `Likely text zone heuristic: ${editAst.captions.position} (OCR unavailable — font family unverified)`,
      state: 'inferred',
      confidence: 0.42,
      recurrence: 'single_source',
      citations: sources.map((s) => ({
        sourceId: s.sourceId,
        assetId: s.assetId,
        filename: s.filename,
        role: s.role,
        valueSummary: `edge band=${s.typographyHeuristic.likelyTextZone}`,
      })),
      needsReview: true,
    },
  ];

  const mergedLimitations = [...new Set(sources.flatMap((s) => s.limitations))];
  const overallConfidence = Number(
    Math.max(0.55, Math.min(0.95, 0.88 - conflicts.length * 0.08 - (sources.length === 1 ? 0.05 : 0))).toFixed(2),
  );

  return {
    editAst,
    evidenceLedger,
    recurrenceReport: {
      sourceCount: sources.length,
      recurringTraits,
      oneOffAnomalies,
      rolePriorities: {
        pacing: `${pacingLead.filename} (${pacingLead.role})`,
        color: `${colorLead.filename} (${colorLead.role})`,
        transitions: `${transitionLead.filename} (${transitionLead.role})`,
        audio: audioLead ? `${audioLead.filename} (${audioLead.role})` : 'none',
      },
    },
    conflicts,
    limitations: mergedLimitations,
    overallConfidence,
  };
}
