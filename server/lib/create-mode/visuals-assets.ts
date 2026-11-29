import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { now, uid, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { buildChildProcessEnv, probeMedia } from '../media.ts';
import { executeBoundedAgentTx } from './agents.ts';

const execFileAsync = promisify(execFile);

export type VisualApplicationMode = 'faithful' | 'enhanced_cinematic' | 'original_framora';

export type AssetCategory =
  | 'characters'
  | 'backgrounds'
  | 'images'
  | 'videos'
  | 'voiceovers'
  | 'music'
  | 'sound_effects'
  | 'fonts'
  | 'logos'
  | 'illustrations'
  | 'overlays'
  | 'other';

export async function analyzeVisualReferencesTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId?: string | null;
    name: string;
    description?: string;
    applicationMode?: VisualApplicationMode;
    sourceAssetIds?: string[];
    rightsConfirmed: boolean;
  },
) {
  if (!params.rightsConfirmed) {
    throw Object.assign(
      new Error('Confirm rights & authorization for all visual references before saving a Visual Style Profile.'),
      { status: 400 },
    );
  }

  const assets: any[] = [];
  for (const id of params.sourceAssetIds ?? []) {
    const a = await tx.get<any>(
      `SELECT * FROM project_assets WHERE id = ? AND user_id = ? AND scan_status = 'clean'`,
      [id, params.userId],
    );
    if (!a) {
      throw Object.assign(new Error(`Authorized clean reference asset ${id} not found`), { status: 404 });
    }
    assets.push(a);
  }

  const runId = uid('orun');
  const agentRes = await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: runId,
    agentName: 'VisualAnalyst',
    input: { assetCount: assets.length, mode: params.applicationMode || 'enhanced_cinematic' },
    executor: async () => {
      const extractedColors: string[] = [];
      const inspectedFrames: Array<Record<string, unknown>> = [];
      const qaIssues: string[] = [];
      let avgDuration = 0;
      let durCount = 0;

      const pyCmd = process.platform === 'win32' ? 'python' : 'python3';

      for (const a of assets) {
        const abs = path.resolve(process.cwd(), a.storage_key);
        if (!fs.existsSync(abs)) {
          qaIssues.push(`Asset binary missing on disk for ${a.original_name}`);
          continue;
        }
        if (String(a.mime).startsWith('video/')) {
          try {
            const p = await probeMedia(abs);
            avgDuration += p.duration;
            durCount++;
            if (p.duration <= 0 || p.width <= 0 || p.height <= 0) {
              qaIssues.push(`Reference video ${a.original_name} reported empty dimensions/duration.`);
            }
            inspectedFrames.push({
              assetId: a.id,
              kind: 'video',
              width: p.width,
              height: p.height,
              durationSec: p.duration,
              hasAudio: p.hasAudio,
            });
          } catch {
            qaIssues.push(`FFprobe extraction failed for ${a.original_name}`);
          }
        } else if (String(a.mime).startsWith('image/')) {
          try {
            const py = [
              'import json, sys',
              'from PIL import Image, ImageStat',
              'im = Image.open(sys.argv[1]).convert("RGB")',
              'st = ImageStat.Stat(im)',
              'small = im.resize((16, 16))',
              'cols = sorted(small.getcolors(256) or [], reverse=True)[:4]',
              'hexes = ["#{:02x}{:02x}{:02x}".format(*c[1]) for c in cols]',
              'print(json.dumps({"width": im.width, "height": im.height, "luma": round(sum(st.mean)/3, 1), "palette": hexes}))',
            ].join('; ');
            const { stdout } = await execFileAsync(pyCmd, ['-c', py, abs], {
              env: buildChildProcessEnv(process.env),
              timeout: 8000,
            });
            const meta = JSON.parse(stdout.trim());
            extractedColors.push(...(meta.palette || []));
            inspectedFrames.push({ assetId: a.id, kind: 'image', ...meta });
          } catch {
            inspectedFrames.push({ assetId: a.id, kind: 'image', note: 'Dimension metadata fallback' });
          }
        }
      }

      const palette = [...new Set(extractedColors)].slice(0, 6);
      const effectivePalette = palette.length > 0 ? palette : ['#FAF9F6', '#6244C5', '#1B1926', '#E9E4F5'];
      const mode = params.applicationMode || 'enhanced_cinematic';
      const cutCadenceSec = mode === 'faithful' ? 2.5 : mode === 'enhanced_cinematic' ? 3.2 : 4.0;
      const confidence = assets.length > 0 ? (qaIssues.length === 0 ? 0.88 : 0.62) : 0.72;

      return {
        output: {
          palette: effectivePalette,
          inspectedFrames,
          qaIssues,
          cutCadenceSec,
          avgDuration: durCount > 0 ? avgDuration / durCount : 0,
          confidence,
        },
        tokensUsed: 90,
        modelId: 'deterministic-visual-analyst-v1',
      };
    },
  });

  const out = agentRes.output as any;
  const profileId = uid('vsp');
  const timestamp = now();
  const mode = params.applicationMode || 'enhanced_cinematic';

  const colorRules = {
    palette: out.palette,
    contrastProfile: mode === 'enhanced_cinematic' ? 'high_clarity' : 'balanced',
    lightingDirection: 'soft_key_clean_fill',
  };
  const cameraRules = {
    allowedMoves: ['static', 'slow_push_in', 'subtle_pan', 'gentle_zoom_out'],
    framing: 'center_weighted_rule_of_thirds',
    shotDurationTargetSec: out.cutCadenceSec,
  };
  const animationVocabulary = {
    easing: 'cubic_ease_out',
    motionTempo: mode === 'faithful' ? 'crisp' : 'cinematic_smooth',
    copyrightSafeguard: 'Generates original compositions inspired by general structural rules; never copies third-party footage pixels.',
  };
  const characterTreatment = { style: 'clean_vector_2d', continuityStrict: true };
  const compositionRules = { titleSafeMarginPct: 10, maxOnScreenWords: 8 };
  const transitionRules = { primary: 'crossfade', transitionDurationSec: 0.35 };
  const typographyRules = { hierarchy: 'headline_plus_subcaption', animation: 'word_highlight_reveal' };
  const soundDirection = { ambienceLevelDb: -24, musicDuckingDb: -12, impactCues: true };
  const qaReport = {
    status: out.qaIssues.length === 0 ? 'PASS' : 'WARNING',
    checks: {
      rightsConfirmed: true,
      assetsInspected: assets.length,
      framesExtracted: out.inspectedFrames.length,
      issues: out.qaIssues,
    },
  };
  const unresolvedQuestions = assets.length === 0
    ? ['No reference media uploaded; confirm palette and camera pace before approving.']
    : [];

  await tx.run(
    `INSERT INTO cm_visual_style_profiles (
      id, user_id, project_id, name, application_mode, description,
      color_rules_json, camera_rules_json, animation_vocabulary_json, character_treatment_json,
      composition_rules_json, transition_rules_json, typography_rules_json, sound_direction_json,
      source_asset_ids_json, reference_frames_json, qa_report_json, analysis_confidence,
      unresolved_questions_json, rights_confirmed, version, is_approved, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true, 1, false, ?, ?)`,
    [
      profileId,
      params.userId,
      params.projectId ?? null,
      params.name,
      mode,
      params.description ?? `Visual style profile (${mode})`,
      JSON.stringify(colorRules),
      JSON.stringify(cameraRules),
      JSON.stringify(animationVocabulary),
      JSON.stringify(characterTreatment),
      JSON.stringify(compositionRules),
      JSON.stringify(transitionRules),
      JSON.stringify(typographyRules),
      JSON.stringify(soundDirection),
      JSON.stringify(params.sourceAssetIds ?? []),
      JSON.stringify(out.inspectedFrames),
      JSON.stringify(qaReport),
      out.confidence,
      JSON.stringify(unresolvedQuestions),
      timestamp,
      timestamp,
    ],
  );

  return {
    id: profileId,
    name: params.name,
    applicationMode: mode,
    colorRules,
    cameraRules,
    animationVocabulary,
    characterTreatment,
    compositionRules,
    transitionRules,
    typographyRules,
    soundDirection,
    qaReport,
    confidence: out.confidence,
    unresolvedQuestions,
  };
}

export async function createOrUpdateCharacterTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId?: string | null;
    characterId?: string;
    name: string;
    appearance: Record<string, unknown>;
    proportions?: Record<string, unknown>;
    colors?: Record<string, unknown>;
    clothing?: Record<string, unknown>;
    expressions?: string[];
    referenceAssetIds?: string[];
    animationConstraints?: Record<string, unknown>;
    approve?: boolean;
  },
) {
  for (const aid of params.referenceAssetIds ?? []) {
    const asset = await tx.get<any>(`SELECT id FROM project_assets WHERE id = ? AND user_id = ? AND scan_status = 'clean'`, [aid, params.userId]);
    if (!asset) throw Object.assign(new Error(`Reference asset ${aid} not found or not clean`), { status: 404 });
  }

  const timestamp = now();
  let charId = params.characterId;
  let nextNum = 1;

  if (charId) {
    const existing = await tx.get<any>(`SELECT * FROM cm_characters WHERE id = ? AND user_id = ?`, [charId, params.userId]);
    if (!existing) throw Object.assign(new Error('Character not found'), { status: 404 });
    const latest = await tx.get<{ revision_number: number }>(
      `SELECT revision_number FROM cm_character_revisions WHERE character_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
      [charId, params.userId],
    );
    nextNum = (latest?.revision_number ?? 0) + 1;
  } else {
    charId = uid('chr');
    await tx.run(
      `INSERT INTO cm_characters (id, user_id, project_id, name, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'draft', ?, ?)`,
      [charId, params.userId, params.projectId ?? null, params.name, timestamp, timestamp],
    );
  }

  const revId = uid('chrev');
  const contentHash = sha256Canonical({
    name: params.name,
    appearance: params.appearance,
    proportions: params.proportions ?? {},
    colors: params.colors ?? {},
    clothing: params.clothing ?? {},
    expressions: params.expressions ?? ['neutral', 'explaining', 'excited'],
    referenceAssetIds: params.referenceAssetIds ?? [],
    animationConstraints: params.animationConstraints ?? { maxRotationDeg: 15, preserveSilhouette: true },
  });

  await tx.run(
    `INSERT INTO cm_character_revisions
     (id, character_id, user_id, revision_number, appearance_json, proportions_json, colors_json, clothing_json, expressions_json, reference_asset_ids_json, animation_constraints_json, content_hash, approved_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      revId,
      charId,
      params.userId,
      nextNum,
      JSON.stringify(params.appearance),
      JSON.stringify(params.proportions ?? {}),
      JSON.stringify(params.colors ?? {}),
      JSON.stringify(params.clothing ?? {}),
      JSON.stringify(params.expressions ?? ['neutral', 'explaining', 'excited']),
      JSON.stringify(params.referenceAssetIds ?? []),
      JSON.stringify(params.animationConstraints ?? { maxRotationDeg: 15, preserveSilhouette: true }),
      contentHash,
      params.approve ? timestamp : null,
      timestamp,
    ],
  );

  await tx.run(
    `UPDATE cm_characters
     SET name = ?, current_revision_id = ?, approved_revision_id = CASE WHEN ? THEN ? ELSE approved_revision_id END,
         status = CASE WHEN ? THEN 'approved' ELSE status END, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [params.name, revId, Boolean(params.approve), revId, Boolean(params.approve), timestamp, charId, params.userId],
  );

  return { characterId: charId, revisionId: revId, revisionNumber: nextNum, contentHash, approved: Boolean(params.approve) };
}

export async function upsertAssetMetadataTx(
  tx: TxClient,
  params: {
    userId: string;
    assetId: string;
    category: AssetCategory;
    displayName?: string;
    licenseType?: string;
    rightsHolder?: string;
    rightsConfirmed?: boolean;
    archived?: boolean;
  },
) {
  const asset = await tx.get<any>(`SELECT * FROM project_assets WHERE id = ? AND user_id = ?`, [params.assetId, params.userId]);
  if (!asset) throw Object.assign(new Error('Asset not found'), { status: 404 });

  const timestamp = now();
  const existing = await tx.get<any>(`SELECT id FROM cm_project_asset_metadata WHERE asset_id = ? AND user_id = ?`, [params.assetId, params.userId]);

  if (existing) {
    await tx.run(
      `UPDATE cm_project_asset_metadata
       SET category = ?, display_name = ?, license_type = ?, rights_holder = ?, rights_confirmed = ?, archived = ?, checksum_sha256 = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        params.category,
        params.displayName || asset.original_name,
        params.licenseType || 'user_owned',
        params.rightsHolder || '',
        Boolean(params.rightsConfirmed ?? true),
        Boolean(params.archived ?? false),
        asset.checksum || '',
        timestamp,
        existing.id,
        params.userId,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO cm_project_asset_metadata
       (id, asset_id, user_id, project_id, category, display_name, license_type, rights_holder, rights_confirmed, archived, checksum_sha256, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uid('amet'),
        asset.id,
        params.userId,
        asset.project_id ?? null,
        params.category,
        params.displayName || asset.original_name,
        params.licenseType || 'user_owned',
        params.rightsHolder || '',
        Boolean(params.rightsConfirmed ?? true),
        Boolean(params.archived ?? false),
        asset.checksum || '',
        timestamp,
      ],
    );
  }

  return { assetId: asset.id, category: params.category, checksum: asset.checksum };
}
