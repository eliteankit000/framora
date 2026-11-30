import { z } from 'zod';
import { sha256Canonical } from '../canonical-hash.ts';

export const EDIT_AST_SCHEMA_VERSION = '1.0' as const;

export const PaletteSwatchSchema = z.object({
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  share: z.number().min(0).max(1),
});

export const TransitionKindSchema = z.enum([
  'hard_cut',
  'crossfade',
  'flash_cut',
  'fade_black',
  'slide_cut',
  'j_cut',
]);

export const CaptionPositionSchema = z.enum(['lower_third', 'center', 'top']);
export const PacingTempoSchema = z.enum(['fast_social', 'balanced_modern', 'cinematic_deliberate']);

export const EditAstSchema = z.object({
  schemaVersion: z.literal(EDIT_AST_SCHEMA_VERSION),
  pacing: z.object({
    tempo: PacingTempoSchema,
    cutsPerMin: z.number().min(1).max(120),
    avgShotSec: z.number().min(0.4).max(30),
    medianShotSec: z.number().min(0.4).max(30),
    hookMaxSec: z.number().min(0.5).max(8),
    minClipSec: z.number().min(0.35).max(10),
    maxClipSec: z.number().min(0.8).max(45),
    beatSnapEnabled: z.boolean(),
    allowJumpCuts: z.boolean(),
  }),
  transitions: z.object({
    primary: TransitionKindSchema,
    secondary: TransitionKindSchema.optional(),
    crossfadeDurationSec: z.number().min(0.05).max(1.5),
    allowed: z.array(TransitionKindSchema).min(1).max(6),
  }),
  color: z.object({
    palette: z.array(PaletteSwatchSchema).min(1).max(8),
    targetBrightness: z.number().min(0.08).max(0.95),
    targetContrast: z.number().min(0.05).max(0.6),
    contrastBoost: z.number().min(0.75).max(1.45),
    saturationScale: z.number().min(0.5).max(1.5),
    warmthShift: z.number().min(-0.35).max(0.35),
    vignetteStrength: z.number().min(0).max(0.65),
    letterboxPreferred: z.boolean(),
  }),
  captions: z.object({
    position: CaptionPositionSchema,
    fontStyle: z.enum(['clean_sans_bold', 'editorial_serif', 'condensed_impact', 'mono_technical']),
    fontScale: z.number().min(0.7).max(1.5),
    maxWordsPerLine: z.number().int().min(2).max(10),
    accentHighlight: z.boolean(),
    ocrVerified: z.boolean(),
  }),
  audio: z.object({
    targetLufs: z.number().min(-24).max(-9),
    maxTruePeakDbtp: z.number().min(-3).max(-1),
    musicDuckingDb: z.number().min(-28).max(-6),
    silenceTrimMaxGapSec: z.number().min(0.1).max(2.0),
    estimatedBpm: z.number().min(50).max(200).nullable(),
    bpmVerified: z.boolean(),
    voicePriority: z.boolean(),
  }),
  framing: z.object({
    preferredAspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']),
    splitScreenPattern: z.boolean(),
    motionIntensity: z.enum(['calm', 'moderate', 'high']),
  }),
});

export type FramoraEditAst = z.infer<typeof EditAstSchema>;

export const ALLOWLISTED_PATCH_PATHS = [
  'pacing.tempo',
  'pacing.cutsPerMin',
  'pacing.avgShotSec',
  'pacing.hookMaxSec',
  'pacing.beatSnapEnabled',
  'pacing.allowJumpCuts',
  'transitions.primary',
  'transitions.crossfadeDurationSec',
  'color.palette',
  'color.contrastBoost',
  'color.saturationScale',
  'color.warmthShift',
  'color.vignetteStrength',
  'color.letterboxPreferred',
  'captions.position',
  'captions.fontStyle',
  'captions.fontScale',
  'captions.maxWordsPerLine',
  'captions.accentHighlight',
  'audio.targetLufs',
  'audio.musicDuckingDb',
  'audio.silenceTrimMaxGapSec',
  'framing.motionIntensity',
] as const;

export type AllowlistedPatchPath = (typeof ALLOWLISTED_PATCH_PATHS)[number];

export const AstPatchOpSchema = z.object({
  path: z.enum(ALLOWLISTED_PATCH_PATHS),
  value: z.unknown(),
  rationale: z.string().min(1).max(280),
});

export type AstPatchOp = z.infer<typeof AstPatchOpSchema>;

export interface AstDiffEntry {
  path: string;
  before: unknown;
  after: unknown;
  rationale?: string;
}

export function validateEditAst(raw: unknown): FramoraEditAst {
  const parsed = EditAstSchema.parse(raw);
  if (parsed.pacing.minClipSec > parsed.pacing.maxClipSec) {
    throw new Error('Edit AST invariant failed: minClipSec cannot exceed maxClipSec');
  }
  return parsed;
}

export function computeEditAstHash(ast: FramoraEditAst): string {
  return sha256Canonical(ast);
}

/**
 * Compiles validated Edit AST into strictly bounded engine rules.
 * Never outputs raw shell commands, arbitrary filter strings, or filesystem paths.
 */
export function compileEditAstForPreview(ast: FramoraEditAst): {
  astHash: string;
  previewDurationSec: 10;
  aspectRatio: '9:16';
  width: 720;
  height: 1280;
  fps: 30;
  shotCount: number;
  shotDurationsSec: number[];
  palette: { bg: string; surface: string; accent: string; ink: string; muted: string };
  ffmpegColorEq: { brightness: number; contrast: number; saturation: number; vignetteAngleRad: number };
  audioMasterTarget: { lufs: number; truePeakDbtp: number; duckingDb: number };
  transitionStyle: FramoraEditAst['transitions']['primary'];
  captionZone: FramoraEditAst['captions']['position'];
} {
  const valid = validateEditAst(ast);
  const totalSec = 10;
  const rawBeats = Math.round(totalSec / Math.max(0.8, Math.min(3.5, valid.pacing.avgShotSec)));
  const shotCount = Math.max(3, Math.min(7, rawBeats));

  // Deterministic integer-frame durations summing strictly to 300 frames (10.00s @ 30fps)
  const totalFrames = 300;
  const baseFrames = Math.floor(totalFrames / shotCount);
  const remFrames = totalFrames - baseFrames * shotCount;
  const shotDurationsSec = Array.from({ length: shotCount }, (_, idx) => {
    const frames = idx === 0 && remFrames > 0
      ? baseFrames + remFrames
      : baseFrames;
    return Number((frames / 30).toFixed(4));
  });

  // Normalize exact sum on last beat so totalFrames === 300
  const sumExceptLast = shotDurationsSec.slice(0, -1).reduce((a, b) => a + Math.round(b * 30), 0);
  shotDurationsSec[shotCount - 1] = Number(((totalFrames - sumExceptLast) / 30).toFixed(4));

  const sortedPalette = [...valid.color.palette].sort((a, b) => b.share - a.share);
  const bg = sortedPalette[0]?.hex || '#141418';
  const surface = sortedPalette[1]?.hex || '#22222A';
  const accent = sortedPalette[2]?.hex || '#D97757';

  // Ensure crisp readable foreground ink relative to background luminance
  const hexLuma = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const isLightBg = hexLuma(bg) > 0.62;
  const ink = isLightBg ? '#18181B' : '#FAF9F6';
  const muted = isLightBg ? '#52525B' : '#C8C6BE';

  // Bounded filter values clamped strictly inside safe FFmpeg eq ranges
  const brightness = Math.max(-0.18, Math.min(0.18, Number(((valid.color.targetBrightness - 0.5) * 0.28).toFixed(3))));
  const contrast = Math.max(0.85, Math.min(1.35, Number(valid.color.contrastBoost.toFixed(3))));
  const saturation = Math.max(0.6, Math.min(1.4, Number(valid.color.saturationScale.toFixed(3))));
  const vignetteAngleRad = Math.max(0, Math.min(0.45, Number((valid.color.vignetteStrength * 0.65).toFixed(3))));

  return {
    astHash: computeEditAstHash(valid),
    previewDurationSec: 10,
    aspectRatio: '9:16',
    width: 720,
    height: 1280,
    fps: 30,
    shotCount,
    shotDurationsSec,
    palette: { bg, surface, accent, ink, muted },
    ffmpegColorEq: { brightness, contrast, saturation, vignetteAngleRad },
    audioMasterTarget: {
      lufs: Math.max(-20, Math.min(-10, valid.audio.targetLufs)),
      truePeakDbtp: Math.min(-1.0, valid.audio.maxTruePeakDbtp),
      duckingDb: valid.audio.musicDuckingDb,
    },
    transitionStyle: valid.transitions.primary,
    captionZone: valid.captions.position,
  };
}

function getByPath(obj: Record<string, any>, dotted: string): unknown {
  return dotted.split('.').reduce<any>((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), obj);
}

function setByPath(obj: Record<string, any>, dotted: string, value: unknown): void {
  const parts = dotted.split('.');
  let cur: Record<string, any> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

export function applyAllowlistedPatchOps(
  baseAst: FramoraEditAst,
  ops: AstPatchOp[],
): { nextAst: FramoraEditAst; diffs: AstDiffEntry[] } {
  const clone = JSON.parse(JSON.stringify(baseAst)) as Record<string, any>;
  const diffs: AstDiffEntry[] = [];

  for (const op of ops) {
    const validatedOp = AstPatchOpSchema.parse(op);
    const before = getByPath(clone, validatedOp.path);
    setByPath(clone, validatedOp.path, validatedOp.value);

    // Keep dependent pacing bounds synchronized when avgShotSec changes
    if (validatedOp.path === 'pacing.avgShotSec' && typeof validatedOp.value === 'number') {
      clone.pacing.cutsPerMin = Number((60 / Math.max(0.5, validatedOp.value)).toFixed(1));
      clone.pacing.minClipSec = Number(Math.max(0.4, Math.min(validatedOp.value * 0.55, clone.pacing.maxClipSec)).toFixed(2));
      clone.pacing.maxClipSec = Number(Math.max(clone.pacing.minClipSec + 0.4, validatedOp.value * 2.1).toFixed(2));
    } else if (validatedOp.path === 'pacing.cutsPerMin' && typeof validatedOp.value === 'number') {
      const avg = Number(Math.max(0.5, Math.min(20, 60 / Math.max(1, validatedOp.value))).toFixed(2));
      clone.pacing.avgShotSec = avg;
      clone.pacing.medianShotSec = avg;
    }

    diffs.push({
      path: validatedOp.path,
      before,
      after: getByPath(clone, validatedOp.path),
      rationale: validatedOp.rationale,
    });
  }

  const nextAst = validateEditAst(clone);
  return { nextAst, diffs };
}

export function computeAstDiff(prevAst: FramoraEditAst | null, nextAst: FramoraEditAst): AstDiffEntry[] {
  if (!prevAst) return [];
  const diffs: AstDiffEntry[] = [];
  for (const p of ALLOWLISTED_PATCH_PATHS) {
    const before = getByPath(prevAst as any, p);
    const after = getByPath(nextAst as any, p);
    if (sha256Canonical(before ?? null) !== sha256Canonical(after ?? null)) {
      diffs.push({ path: p, before, after });
    }
  }
  return diffs;
}
