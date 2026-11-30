import { sha256Canonical } from '../canonical-hash.ts';
import {
  applyAllowlistedPatchOps,
  type AstDiffEntry,
  type AstPatchOp,
  type FramoraEditAst,
} from './edit-ast.ts';

export interface ProposedAstPlan {
  ops: AstPatchOp[];
  nextAst: FramoraEditAst;
  diffs: AstDiffEntry[];
  beforeSummary: Record<string, unknown>;
  afterSummary: Record<string, unknown>;
  proposalSource: 'deterministic_planner';
  modelId: string;
}

function summarizeAst(ast: FramoraEditAst): Record<string, unknown> {
  return {
    tempo: ast.pacing.tempo,
    cutsPerMin: ast.pacing.cutsPerMin,
    avgShotSec: ast.pacing.avgShotSec,
    hookMaxSec: ast.pacing.hookMaxSec,
    transitionPrimary: ast.transitions.primary,
    contrastBoost: ast.color.contrastBoost,
    saturationScale: ast.color.saturationScale,
    warmthShift: ast.color.warmthShift,
    vignetteStrength: ast.color.vignetteStrength,
    letterboxPreferred: ast.color.letterboxPreferred,
    captionPosition: ast.captions.position,
    captionMaxWords: ast.captions.maxWordsPerLine,
    targetLufs: ast.audio.targetLufs,
    musicDuckingDb: ast.audio.musicDuckingDb,
    contentHash: sha256Canonical(ast),
  };
}

/**
 * Deterministic natural-language -> allowlisted Edit AST diff planner.
 * Never produces shell commands, raw FFmpeg filter strings, or arbitrary code.
 */
export function planAstRefinementFromPrompt(baseAst: FramoraEditAst, promptText: string): ProposedAstPlan {
  const lower = promptText.toLowerCase();
  const ops: AstPatchOp[] = [];

  if (/\b(faster|quicker|snappier|rapid|high[- ]energy|punchier pacing)\b/.test(lower)) {
    const nextAvg = Number(Math.max(0.65, baseAst.pacing.avgShotSec * 0.72).toFixed(2));
    ops.push({
      path: 'pacing.avgShotSec',
      value: nextAvg,
      rationale: 'Shorten average shot duration for faster pacing cadence',
    });
    if (nextAvg <= 1.8) {
      ops.push({
        path: 'pacing.tempo',
        value: 'fast_social',
        rationale: 'Align tempo classification with accelerated shot density',
      });
    }
  } else if (/\b(slower|calmer|cinematic|deliberate|breathe|longer shots)\b/.test(lower)) {
    const nextAvg = Number(Math.min(8.0, baseAst.pacing.avgShotSec * 1.35).toFixed(2));
    ops.push({
      path: 'pacing.avgShotSec',
      value: nextAvg,
      rationale: 'Extend average shot duration for calmer cinematic cadence',
    });
    ops.push({
      path: 'pacing.tempo',
      value: nextAvg >= 3.5 ? 'cinematic_deliberate' : 'balanced_modern',
      rationale: 'Update pacing tempo tier to match longer shot intervals',
    });
  }

  if (/\b(shorter hook|stronger hook|faster hook|punchy intro)\b/.test(lower)) {
    ops.push({
      path: 'pacing.hookMaxSec',
      value: Number(Math.max(0.8, Math.min(2.2, baseAst.pacing.hookMaxSec * 0.7)).toFixed(2)),
      rationale: 'Tighten opening hook duration threshold',
    });
  }

  if (/\b(crossfade|dissolve|smooth transition)\b/.test(lower)) {
    ops.push({
      path: 'transitions.primary',
      value: 'crossfade',
      rationale: 'Switch primary cut transition rule to smooth crossfade',
    });
  } else if (/\b(flash cut|flash|strobe|impact cut)\b/.test(lower)) {
    ops.push({
      path: 'transitions.primary',
      value: 'flash_cut',
      rationale: 'Adopt flash cut as primary transition rule',
    });
  } else if (/\b(hard cut|clean cut|jump cut)\b/.test(lower)) {
    ops.push({
      path: 'transitions.primary',
      value: 'hard_cut',
      rationale: 'Enforce direct hard cuts between beats',
    });
  }

  if (/\b(more contrast|punchy contrast|high contrast|moody|crisp)\b/.test(lower)) {
    ops.push({
      path: 'color.contrastBoost',
      value: Number(Math.min(1.38, baseAst.color.contrastBoost + 0.14).toFixed(3)),
      rationale: 'Increase contrast boost within safe color bounds',
    });
  } else if (/\b(softer|lower contrast|flat|pastel)\b/.test(lower)) {
    ops.push({
      path: 'color.contrastBoost',
      value: Number(Math.max(0.8, baseAst.color.contrastBoost - 0.12).toFixed(3)),
      rationale: 'Reduce contrast boost for softer tonal curve',
    });
  }

  if (/\b(warmer|warm tone|amber|golden)\b/.test(lower)) {
    ops.push({
      path: 'color.warmthShift',
      value: Number(Math.min(0.3, baseAst.color.warmthShift + 0.1).toFixed(3)),
      rationale: 'Shift color balance warmer',
    });
  } else if (/\b(cooler|cool tone|teal|blue|cold)\b/.test(lower)) {
    ops.push({
      path: 'color.warmthShift',
      value: Number(Math.max(-0.3, baseAst.color.warmthShift - 0.1).toFixed(3)),
      rationale: 'Shift color balance cooler',
    });
  }

  if (/\b(vibrant|saturat|pop color|vivid)\b/.test(lower)) {
    ops.push({
      path: 'color.saturationScale',
      value: Number(Math.min(1.4, baseAst.color.saturationScale + 0.15).toFixed(3)),
      rationale: 'Boost color saturation within safe gamut bounds',
    });
  } else if (/\b(desaturat|muted color|minimal color)\b/.test(lower)) {
    ops.push({
      path: 'color.saturationScale',
      value: Number(Math.max(0.6, baseAst.color.saturationScale - 0.15).toFixed(3)),
      rationale: 'Reduce saturation toward muted neutral aesthetic',
    });
  }

  if (/\b(vignette|darker edges)\b/.test(lower)) {
    ops.push({
      path: 'color.vignetteStrength',
      value: Number(Math.min(0.6, Math.max(0.28, baseAst.color.vignetteStrength + 0.18)).toFixed(3)),
      rationale: 'Add radial edge vignette weighting',
    });
  } else if (/\b(no vignette|remove vignette)\b/.test(lower)) {
    ops.push({
      path: 'color.vignetteStrength',
      value: 0,
      rationale: 'Disable radial edge vignette',
    });
  }

  if (/\b(letterbox|cinema bars|widescreen bars)\b/.test(lower)) {
    ops.push({
      path: 'color.letterboxPreferred',
      value: true,
      rationale: 'Prefer cinematic letterbox framing bars',
    });
  }

  if (/\b(caption.*center|center caption|middle text|center subtitle)\b/.test(lower)) {
    ops.push({
      path: 'captions.position',
      value: 'center',
      rationale: 'Reposition captions to center focal zone',
    });
  } else if (/\b(caption.*top|top caption|top subtitle)\b/.test(lower)) {
    ops.push({
      path: 'captions.position',
      value: 'top',
      rationale: 'Reposition captions to upper safe zone',
    });
  } else if (/\b(caption.*bottom|lower third|bottom caption)\b/.test(lower)) {
    ops.push({
      path: 'captions.position',
      value: 'lower_third',
      rationale: 'Reposition captions to lower-third safe zone',
    });
  }

  if (/\b(bigger caption|larger text|larger subtitle|bold caption)\b/.test(lower)) {
    ops.push({
      path: 'captions.fontScale',
      value: Number(Math.min(1.4, baseAst.captions.fontScale + 0.15).toFixed(2)),
      rationale: 'Increase caption typography scale factor',
    });
  }

  if (/\b(duck music|quieter music|clearer voice)\b/.test(lower)) {
    ops.push({
      path: 'audio.musicDuckingDb',
      value: Number(Math.max(-26, baseAst.audio.musicDuckingDb - 4).toFixed(1)),
      rationale: 'Increase music sidechain attenuation beneath narration',
    });
  }

  // Fallback safe measurable tweak if user enters a generic polish prompt
  if (ops.length === 0) {
    ops.push({
      path: 'pacing.beatSnapEnabled',
      value: !baseAst.pacing.beatSnapEnabled ? true : true,
      rationale: 'Confirm beat-snapped cut alignment and accent caption emphasis',
    });
    ops.push({
      path: 'color.contrastBoost',
      value: Number(Math.min(1.25, Math.max(1.02, baseAst.color.contrastBoost + 0.05)).toFixed(3)),
      rationale: 'Apply subtle contrast lift per general style refinement request',
    });
  }

  const { nextAst, diffs } = applyAllowlistedPatchOps(baseAst, ops);
  return {
    ops,
    nextAst,
    diffs,
    beforeSummary: summarizeAst(baseAst),
    afterSummary: summarizeAst(nextAst),
    proposalSource: 'deterministic_planner',
    modelId: 'framora-deterministic-ast-planner-v1',
  };
}
