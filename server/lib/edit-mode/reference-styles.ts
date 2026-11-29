import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { analyzeReferenceAsset } from '../refs.ts';
import { analyzeLoudness } from '../qa-verifier.ts';
import { detectSceneCutTimestamps, resolveAssetToLocalPath } from './footage-intelligence.ts';
import { executeBoundedEditAgentTx } from './agents.ts';

export type ReferenceRole = 'overall' | 'rhythm' | 'color' | 'sound' | 'typography' | 'transitions';
export type StyleApplicationMode = 'close_style_match' | 'enhanced_style' | 'original_interpretation' | 'custom_hybrid';

export interface ReferenceInputItem {
  assetId: string;
  role: ReferenceRole;
}

export async function analyzeReferenceStyleOutsideTx(params: {
  userId: string;
  projectId?: string | null;
  name: string;
  description?: string;
  applicationMode?: StyleApplicationMode;
  references: ReferenceInputItem[];
  rightsConfirmed: boolean;
}) {
  if (!params.rightsConfirmed) {
    throw Object.assign(
      new Error('Confirm usage rights and style-only analysis (no copyrighted asset reproduction) before saving a style recipe.'),
      { status: 400 },
    );
  }
  if (!params.references || params.references.length === 0) {
    throw Object.assign(new Error('Provide at least one reference video or image asset.'), { status: 400 });
  }

  const assets = await withTransaction(
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'em_fetch_ref_assets' },
    async (tx) => {
      const loaded: Array<any> = [];
      for (const ref of params.references) {
        const a = await tx.get<any>(
          `SELECT * FROM project_assets WHERE id = ? AND user_id = ? AND scan_status = 'clean'`,
          [ref.assetId, params.userId],
        );
        if (!a) throw Object.assign(new Error(`Authorized reference asset ${ref.assetId} not found`), { status: 404 });
        loaded.push({ ...a, role: ref.role });
      }
      return loaded;
    },
  );

  const evidence: Array<Record<string, unknown>> = [];
  const conflicts: Array<string> = [];
  let pacingRef: any = null;
  let colorRef: any = null;
  let soundRef: any = null;
  const cutRates: number[] = [];
  const brightnessMeans: number[] = [];

  for (const a of assets) {
    let local: { absPath: string; isTemp: boolean } | null = null;
    try {
      local = await resolveAssetToLocalPath({ id: a.id, storage_key: a.storage_key, original_name: a.original_name });
      const workDir = path.resolve(process.cwd(), 'data', 'edit-scratch', 'refs', params.userId, a.id);
      await fsp.mkdir(workDir, { recursive: true });
      const kind = String(a.mime || '').startsWith('image/') ? 'reference_image' : 'reference_video';

      const profile = await analyzeReferenceAsset({
        absPath: local.absPath,
        assetId: a.id,
        kind,
        filename: a.original_name || a.id,
        dimensions: ['palette', 'pacing', 'transitions', 'typography'],
        workspace: workDir,
      });

      const cuts = kind === 'reference_video' ? await detectSceneCutTimestamps(local.absPath, 0.25).catch(() => []) : [];
      const loudness = kind === 'reference_video' ? await analyzeLoudness(local.absPath).catch(() => null) : null;
      const duration = Math.max(1, Number((profile as any)?.probe?.duration ?? 5));
      const cutCount = Math.max(cuts.length, Number((profile as any)?.cuts?.count ?? 0));
      const avgShotSec = Number((duration / Math.max(1, cutCount + 1)).toFixed(2));
      const cutsPerMin = Number(((cutCount / duration) * 60).toFixed(1));
      const metrics = (profile as any)?.metrics ?? null;

      if (Number.isFinite(cutsPerMin)) cutRates.push(cutsPerMin);
      if (metrics?.brightness?.mean !== undefined) brightnessMeans.push(Number(metrics.brightness.mean));

      const rec = {
        assetId: a.id,
        filename: a.original_name,
        role: a.role,
        durationSec: duration,
        cutCount,
        avgShotSec,
        cutsPerMin,
        metrics,
        loudness,
      };
      evidence.push(rec);

      if (a.role === 'rhythm' || a.role === 'overall' || !pacingRef) pacingRef = rec;
      if (a.role === 'color' || a.role === 'overall' || !colorRef) colorRef = rec;
      if (a.role === 'sound' || a.role === 'overall' || !soundRef) soundRef = rec;
    } finally {
      if (local?.isTemp && fs.existsSync(local.absPath)) {
        try { fs.unlinkSync(local.absPath); } catch {}
      }
    }
  }

  if (cutRates.length >= 2 && Math.max(...cutRates) - Math.min(...cutRates) > 15) {
    conflicts.push(
      `Pacing conflict across references: cut density varies from ${Math.min(...cutRates)} to ${Math.max(...cutRates)} cuts/min. Role assignment '${pacingRef?.role}' takes priority.`,
    );
  }
  if (brightnessMeans.length >= 2 && Math.max(...brightnessMeans) - Math.min(...brightnessMeans) > 0.35) {
    conflicts.push(
      `Color exposure conflict across references: luminance ranges from ${Math.min(...brightnessMeans).toFixed(2)} to ${Math.max(...brightnessMeans).toFixed(2)}. Color role takes priority.`,
    );
  }

  const avgShotSec = Number(pacingRef?.avgShotSec ?? 2.2);
  const tempo = avgShotSec <= 1.8 ? 'fast_social' : avgShotSec <= 3.5 ? 'balanced_modern' : 'cinematic_deliberate';

  const pacingRules = {
    avgShotSec,
    cutsPerMin: Number(pacingRef?.cutsPerMin ?? 24),
    tempo,
    silenceGapMaxSec: tempo === 'fast_social' ? 0.25 : 0.45,
    hookMaxSec: tempo === 'fast_social' ? 2.5 : 4.0,
  };
  const cutRhythm = {
    beatSnapEnabled: true,
    allowJumpCuts: true,
    minClipDurationSec: 0.75,
    maxClipDurationSec: avgShotSec * 2.2,
  };
  const transitionRules = {
    primary: tempo === 'fast_social' ? 'hard_cut' : 'crossfade',
    crossfadeDurationSec: tempo === 'fast_social' ? 0.15 : 0.35,
    allowed: ['cut', 'crossfade', 'slide', 'wipe'],
  };
  const colorGrade = {
    palette: colorRef?.metrics?.palette ?? [{ hex: '#141413', share: 0.4 }, { hex: '#FAF9F6', share: 0.4 }, { hex: '#6244C5', share: 0.2 }],
    targetBrightness: Number(colorRef?.metrics?.brightness?.mean ?? 0.5),
    targetContrast: Number(colorRef?.metrics?.contrast?.mean ?? 0.18),
    saturationBoost: Number(colorRef?.metrics?.saturation?.mean ?? 0.3) > 0.4 ? 1.1 : 1.0,
  };
  const typographyCaption = {
    placement: 'lower_third_safe',
    fontStyle: 'clean_sans_bold',
    maxWordsPerLine: 5,
    highlightAccent: true,
  };
  const audioMixRules = {
    targetLufs: Number(soundRef?.loudness?.integratedLufs ?? -14),
    maxTruePeakDbtp: -1.0,
    duckingDb: -16,
    voicePriority: true,
  };
  const brollFrequency = {
    intervalSec: tempo === 'fast_social' ? 3.0 : 5.0,
    minCoverageRatio: 0.35,
  };
  const hookStructure = {
    openWithActionOrStatement: true,
    captionLeadInSec: 0.2,
  };

  return withTransaction(
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'em_save_style_recipe' },
    async (tx) => {
      const ts = now();
      const recipeId = uid('emsty');
      const revId = uid('emstrev');
      const contentHash = sha256Canonical({
        applicationMode: params.applicationMode || 'close_style_match',
        references: params.references,
        pacingRules,
        cutRhythm,
        transitionRules,
        colorGrade,
        typographyCaption,
        audioMixRules,
        brollFrequency,
        hookStructure,
      });

      const confidence = Number((evidence.length > 0 ? Math.max(0.55, 0.9 - conflicts.length * 0.12) : 0.5).toFixed(2));

      await tx.run(
        `INSERT INTO em_style_recipes
         (id, user_id, project_id, name, description, application_mode, source_type, current_revision_id, approved_revision_id, rights_confirmed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'reference_video', ?, ?, true, ?, ?)`,
        [
          recipeId,
          params.userId,
          params.projectId ?? null,
          params.name,
          params.description ?? '',
          params.applicationMode || 'close_style_match',
          revId,
          revId,
          ts,
          ts,
        ],
      );

      await tx.run(
        `INSERT INTO em_style_recipe_revisions
         (id, style_recipe_id, user_id, revision_number, reference_roles_json, pacing_rules_json, cut_rhythm_json, transition_rules_json, color_grade_json, typography_caption_json, audio_mix_rules_json, broll_frequency_json, hook_structure_json, source_evidence_json, conflicts_json, confidence_score, content_hash, change_summary, created_at)
         VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          revId,
          recipeId,
          params.userId,
          JSON.stringify(params.references),
          JSON.stringify(pacingRules),
          JSON.stringify(cutRhythm),
          JSON.stringify(transitionRules),
          JSON.stringify(colorGrade),
          JSON.stringify(typographyCaption),
          JSON.stringify(audioMixRules),
          JSON.stringify(brollFrequency),
          JSON.stringify(hookStructure),
          JSON.stringify(evidence),
          JSON.stringify(conflicts),
          confidence,
          contentHash,
          'Initial style extraction from authorized reference asset(s)',
          ts,
        ],
      );

      await executeBoundedEditAgentTx({
        tx,
        userId: params.userId,
        projectId: params.projectId ?? null,
        orchestratorRunId: uid('eor'),
        agentName: 'ReferenceStyleAnalyst',
        input: { referenceCount: params.references.length, mode: params.applicationMode || 'close_style_match' },
        executor: async () => ({
          output: { recipeId, revId, confidence, conflictsCount: conflicts.length, avgShotSec },
          tokensUsed: 120,
        }),
      });

      return {
        style: await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ?`, [recipeId]),
        revision: await tx.get<any>(`SELECT * FROM em_style_recipe_revisions WHERE id = ?`, [revId]),
      };
    },
  );
}

export async function addStyleRecipeRevisionTx(
  tx: TxClient,
  params: {
    userId: string;
    styleId: string;
    pacingRules?: Record<string, unknown>;
    cutRhythm?: Record<string, unknown>;
    transitionRules?: Record<string, unknown>;
    colorGrade?: Record<string, unknown>;
    typographyCaption?: Record<string, unknown>;
    audioMixRules?: Record<string, unknown>;
    brollFrequency?: Record<string, unknown>;
    hookStructure?: Record<string, unknown>;
    changeSummary?: string;
    approve?: boolean;
  },
) {
  const style = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [params.styleId, params.userId]);
  if (!style) throw Object.assign(new Error('Style recipe not found'), { status: 404 });
  const latest = await tx.get<any>(
    `SELECT * FROM em_style_recipe_revisions WHERE style_recipe_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [style.id, params.userId],
  );
  const parseJ = (v: any) => (typeof v === 'string' ? JSON.parse(v || '{}') : v || {});

  const nextNum = Number(latest?.revision_number ?? 0) + 1;
  const pacingRules = { ...parseJ(latest?.pacing_rules_json), ...(params.pacingRules ?? {}) };
  const cutRhythm = { ...parseJ(latest?.cut_rhythm_json), ...(params.cutRhythm ?? {}) };
  const transitionRules = { ...parseJ(latest?.transition_rules_json), ...(params.transitionRules ?? {}) };
  const colorGrade = { ...parseJ(latest?.color_grade_json), ...(params.colorGrade ?? {}) };
  const typographyCaption = { ...parseJ(latest?.typography_caption_json), ...(params.typographyCaption ?? {}) };
  const audioMixRules = { ...parseJ(latest?.audio_mix_rules_json), ...(params.audioMixRules ?? {}) };
  const brollFrequency = { ...parseJ(latest?.broll_frequency_json), ...(params.brollFrequency ?? {}) };
  const hookStructure = { ...parseJ(latest?.hook_structure_json), ...(params.hookStructure ?? {}) };
  const contentHash = sha256Canonical({
    pacingRules, cutRhythm, transitionRules, colorGrade, typographyCaption, audioMixRules, brollFrequency, hookStructure,
  });

  const revId = uid('emstrev');
  const ts = now();
  await tx.run(
    `INSERT INTO em_style_recipe_revisions
     (id, style_recipe_id, user_id, revision_number, reference_roles_json, pacing_rules_json, cut_rhythm_json, transition_rules_json, color_grade_json, typography_caption_json, audio_mix_rules_json, broll_frequency_json, hook_structure_json, source_evidence_json, conflicts_json, confidence_score, content_hash, change_summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      revId,
      style.id,
      params.userId,
      nextNum,
      typeof latest?.reference_roles_json === 'string' ? latest.reference_roles_json : JSON.stringify(latest?.reference_roles_json ?? []),
      JSON.stringify(pacingRules),
      JSON.stringify(cutRhythm),
      JSON.stringify(transitionRules),
      JSON.stringify(colorGrade),
      JSON.stringify(typographyCaption),
      JSON.stringify(audioMixRules),
      JSON.stringify(brollFrequency),
      JSON.stringify(hookStructure),
      typeof latest?.source_evidence_json === 'string' ? latest.source_evidence_json : JSON.stringify(latest?.source_evidence_json ?? []),
      typeof latest?.conflicts_json === 'string' ? latest.conflicts_json : JSON.stringify(latest?.conflicts_json ?? []),
      Number(latest?.confidence_score ?? 0.8),
      contentHash,
      params.changeSummary || `Revision v${nextNum}`,
      ts,
    ],
  );
  await tx.run(
    `UPDATE em_style_recipes SET current_revision_id = ?, approved_revision_id = COALESCE(?, approved_revision_id), updated_at = ? WHERE id = ?`,
    [revId, params.approve ? revId : null, ts, style.id],
  );
  return tx.get<any>(`SELECT * FROM em_style_recipe_revisions WHERE id = ?`, [revId]);
}

export async function cloneStyleRecipeTx(
  tx: TxClient,
  params: { userId: string; sourceStyleId: string; name?: string },
) {
  const src = await tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ? AND user_id = ?`, [params.sourceStyleId, params.userId]);
  if (!src) throw Object.assign(new Error('Source style recipe not found'), { status: 404 });
  const srcRev = await tx.get<any>(
    `SELECT * FROM em_style_recipe_revisions WHERE style_recipe_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [src.id, params.userId],
  );
  const ts = now();
  const cloneId = uid('emsty');
  const revId = uid('emstrev');
  await tx.run(
    `INSERT INTO em_style_recipes
     (id, user_id, project_id, name, description, application_mode, source_type, current_revision_id, approved_revision_id, rights_confirmed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'cloned', ?, ?, ?, ?, ?)`,
    [
      cloneId,
      params.userId,
      src.project_id,
      params.name || `${src.name} (Copy)`,
      src.description,
      src.application_mode,
      revId,
      revId,
      Boolean(src.rights_confirmed),
      ts,
      ts,
    ],
  );
  if (srcRev) {
    const str = (v: any, fb: string) => (typeof v === 'string' ? v : JSON.stringify(v ?? JSON.parse(fb)));
    await tx.run(
      `INSERT INTO em_style_recipe_revisions
       (id, style_recipe_id, user_id, revision_number, reference_roles_json, pacing_rules_json, cut_rhythm_json, transition_rules_json, color_grade_json, typography_caption_json, audio_mix_rules_json, broll_frequency_json, hook_structure_json, source_evidence_json, conflicts_json, confidence_score, content_hash, change_summary, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        revId, cloneId, params.userId,
        str(srcRev.reference_roles_json, '[]'),
        str(srcRev.pacing_rules_json, '{}'),
        str(srcRev.cut_rhythm_json, '{}'),
        str(srcRev.transition_rules_json, '{}'),
        str(srcRev.color_grade_json, '{}'),
        str(srcRev.typography_caption_json, '{}'),
        str(srcRev.audio_mix_rules_json, '{}'),
        str(srcRev.broll_frequency_json, '{}'),
        str(srcRev.hook_structure_json, '{}'),
        str(srcRev.source_evidence_json, '[]'),
        str(srcRev.conflicts_json, '[]'),
        Number(srcRev.confidence_score ?? 0.8),
        srcRev.content_hash,
        `Cloned from ${src.name}`,
        ts,
      ],
    );
  }
  return tx.get<any>(`SELECT * FROM em_style_recipes WHERE id = ?`, [cloneId]);
}
