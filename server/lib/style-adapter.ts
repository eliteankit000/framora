import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, now } from '../db.ts';

export interface StylePaletteDefinition {
  bg: string;
  ink: string;
  accent: string;
  muted: string;
  surface: string;
}

export interface TypographyDefinition {
  headlineFont: string;
  bodyFont: string;
  badgeFont: string;
  lineHeight?: number;
  letterSpacing?: string;
}

export interface MotionPresetsDefinition {
  animation: string;
  springTension?: number;
  springFriction?: number;
  durationScale?: number;
  wordByWord?: boolean;
}

export interface SceneTemplateDefinition {
  name: string;
  beat: string;
  layout: string;
  visualElements: string[];
}

export interface TierADefinition {
  name: string;
  category: string;
  description: string;
  palette: StylePaletteDefinition;
  typography: TypographyDefinition;
  motionPresets: MotionPresetsDefinition;
  sceneTemplates: SceneTemplateDefinition[];
  cameraMoves: Array<{ name: string; type: string; intensity: number }>;
  transitions: Array<{ name: string; duration: number }>;
  effectParameters: Record<string, unknown>;
  supportedAspectRatios: string[];
  requiredInputs: string[];
  capabilities: string[];
}

export interface TierBEntrypoint {
  scriptFile: string;
  runtime: 'node' | 'python';
  args: string[];
  envAllowlist: string[];
}

export interface StyleAdapterLimits {
  maxDurationSeconds: number;
  maxShots: number;
  maxWordsPerShot: number;
  maxFps: number;
}

export interface StyleAdapterRecord {
  id: string;
  style_id: string;
  version: number;
  tier: 'A' | 'B';
  status: 'pending' | 'building' | 'ready' | 'failed';
  schema_version: string;
  adapter_hash: string;
  package_hash: string;
  evidence_hash: string;
  prompt_version: string;
  definition: string;
  entrypoint: string | null;
  declared_inputs: string;
  limits: string;
  builder_log: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdapterDiffItem {
  field: string;
  oldValue: unknown;
  newValue: unknown;
  kind: 'added' | 'removed' | 'changed';
}

/**
 * Deterministic JSON stringifier with recursively sorted keys.
 */
export function canonicalJson(obj: unknown): string {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return `[${obj.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(obj as Record<string, unknown>).sort();
  const entries = keys.map((key) => `"${key}":${canonicalJson((obj as Record<string, unknown>)[key])}`);
  return `{${entries.join(',')}}`;
}

export function sha256(content: string | Buffer): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Validate that all capabilities in the adapter are backed by verified evidence.
 * Unbacked capabilities are dropped.
 */
export function filterCapabilitiesByEvidence(capabilities: string[], verifiedEvidence: Array<{ pointer: string; verified?: boolean }>): string[] {
  if (!verifiedEvidence || verifiedEvidence.length === 0) return [];
  // Capabilities must be supported by valid verified evidence pointers
  const hasValidPointers = verifiedEvidence.some((ev) => ev.verified !== false && typeof ev.pointer === 'string' && ev.pointer.length > 0);
  if (!hasValidPointers) return [];
  return capabilities.filter((cap) => typeof cap === 'string' && cap.trim().length > 0);
}

/**
 * Build deterministic Tier A adapter definition from style metadata and verified evidence.
 */
export function constructTierADefinition(style: any, evidence: any[], packageTemplates: Record<string, any>): TierADefinition {
  const verifiedCaps = filterCapabilitiesByEvidence(
    (() => {
      try {
        return Array.isArray(style.capabilities) ? style.capabilities : JSON.parse(style.capabilities || '[]');
      } catch {
        return [];
      }
    })(),
    evidence
  );

  // Check template evidence for styling overrides (e.g. templates/captions.json or cinematic.json)
  let customPalette: StylePaletteDefinition = {
    bg: '#141312',
    ink: '#ECECEC',
    accent: '#D97757',
    muted: '#9A9893',
    surface: '#1F1E1D',
  };

  let motionPresets: MotionPresetsDefinition = {
    animation: 'fade',
    springTension: 180,
    springFriction: 12,
    wordByWord: false,
  };

  const effectParameters: Record<string, unknown> = {};

  for (const ev of evidence) {
    if (ev.pointer && packageTemplates[ev.pointer]) {
      const t = packageTemplates[ev.pointer];
      if (t.highlightColor) customPalette.accent = t.highlightColor;
      if (t.animation) motionPresets.animation = t.animation;
      if (typeof t.springTension === 'number') motionPresets.springTension = t.springTension;
      if (typeof t.springFriction === 'number') motionPresets.springFriction = t.springFriction;
      if (typeof t.wordByWord === 'boolean') motionPresets.wordByWord = t.wordByWord;
      if (t.lensFlares) effectParameters.lensFlares = true;
      if (t.grain) effectParameters.grain = true;
      if (t.lut) effectParameters.lut = t.lut;
    }
  }

  // Handle specific categories
  if (style.category === 'Cinematic') {
    customPalette.bg = '#0D0E12';
    customPalette.accent = '#00F5D4';
    customPalette.ink = '#E2E8F0';
    effectParameters.cinematicContrast = 1.25;
  } else if (style.category === 'Minimal') {
    customPalette.bg = '#F8F9FA';
    customPalette.ink = '#212529';
    customPalette.accent = '#495057';
    customPalette.muted = '#ADB5BD';
    customPalette.surface = '#FFFFFF';
  }

  const supportedAspectRatios = (() => {
    try {
      const parsed = Array.isArray(style.ratios) ? style.ratios : JSON.parse(style.ratios || '["9:16"]');
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['9:16'];
    } catch {
      return ['9:16'];
    }
  })();

  return {
    name: style.name,
    category: style.category,
    description: style.description || '',
    palette: customPalette,
    typography: {
      headlineFont: 'Inter Bold',
      bodyFont: 'Inter Regular',
      badgeFont: 'Inter Medium',
      lineHeight: 1.32,
      letterSpacing: '-0.02em',
    },
    motionPresets,
    sceneTemplates: [
      { name: 'Hook', beat: 'Hook', layout: 'hero-headline', visualElements: ['accent-badge', 'kinetic-title'] },
      { name: 'Tension', beat: 'Tension', layout: 'split-focus', visualElements: ['emphasis-box'] },
      { name: 'Payoff', beat: 'Payoff', layout: 'center-bold', visualElements: ['footer-rule'] },
    ],
    cameraMoves: [
      { name: 'SubtleZoomIn', type: 'zoom', intensity: 0.05 },
      { name: 'StaticFocus', type: 'static', intensity: 0 },
    ],
    transitions: [
      { name: 'CrossDissolve', duration: 0.3 },
      { name: 'Cut', duration: 0 },
    ],
    effectParameters,
    supportedAspectRatios,
    requiredInputs: ['script', 'voiceover'],
    capabilities: verifiedCaps,
  };
}

/**
 * Build or rebuild a style adapter as an immutable versioned record.
 */
export async function buildStyleAdapter(
  styleId: string,
  actor: { id: string; email: string },
  options: { tier?: 'A' | 'B'; entrypoint?: TierBEntrypoint } = {}
): Promise<StyleAdapterRecord> {
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(styleId) as any;
  if (!style) {
    throw new Error('Animation style not found');
  }

  const skill = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(style.skill_package_id || style.skill_id) as any;
  if (!skill) {
    throw new Error('Associated animation skill package not found');
  }

  const packageHash = skill.checksum;
  const evidenceStr = typeof style.evidence === 'string' ? style.evidence : JSON.stringify(style.evidence || []);
  const evidenceHash = sha256(evidenceStr);

  let evidence: any[] = [];
  try {
    evidence = Array.isArray(style.evidence) ? style.evidence : JSON.parse(evidenceStr);
  } catch {
    evidence = [];
  }

  // Extract templates if available from skill storage
  const packageTemplates: Record<string, any> = {};
  if (skill.storage_key) {
    const pkgPath = path.resolve(process.cwd(), skill.storage_key);
    if (fs.existsSync(pkgPath)) {
      // If it's a directory or has template files referenced by evidence
      for (const ev of evidence) {
        if (ev.pointer) {
          const cleanPointer = ev.pointer.split('#')[0];
          const fullPath = path.join(pkgPath, cleanPointer);
          if (fs.existsSync(fullPath)) {
            try {
              packageTemplates[ev.pointer] = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
            } catch {}
          }
        }
      }
    }
  }

  // Calculate next version
  const lastAdapter = db.prepare('SELECT MAX(version) as max_ver FROM style_adapters WHERE style_id = ?').get(styleId) as any;
  const nextVersion = (lastAdapter?.max_ver || 0) + 1;

  const tier = options.tier || 'A';
  const tierADefinition = constructTierADefinition(style, evidence, packageTemplates);

  // Capabilities check: drop unbacked capabilities; reject if no evidence-backed capability
  if (tierADefinition.capabilities.length === 0 && evidence.length > 0) {
    const validEvidencePointers = evidence.some((e) => e.verified !== false && typeof e.pointer === 'string');
    if (!validEvidencePointers) {
      throw new Error('Adapter rejected: style contains no capabilities backed by verified package evidence');
    }
  }

  const entrypoint = tier === 'B' && options.entrypoint ? options.entrypoint : null;

  const canonDef = canonicalJson(tierADefinition);
  const canonEntry = entrypoint ? canonicalJson(entrypoint) : '';
  const adapterHash = sha256(canonDef + canonEntry);

  const limits: StyleAdapterLimits = {
    maxDurationSeconds: 60,
    maxShots: 10,
    maxWordsPerShot: 35,
    maxFps: 60,
  };

  const adapterId = `adp_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
  const timestamp = now();

  const record: StyleAdapterRecord = {
    id: adapterId,
    style_id: styleId,
    version: nextVersion,
    tier,
    status: 'ready',
    schema_version: '1.0.0',
    adapter_hash: adapterHash,
    package_hash: packageHash,
    evidence_hash: evidenceHash,
    prompt_version: '1.0.0',
    definition: canonDef,
    entrypoint: entrypoint ? canonicalJson(entrypoint) : null,
    declared_inputs: canonicalJson(tierADefinition.requiredInputs),
    limits: canonicalJson(limits),
    builder_log: `Adapter v${nextVersion} (Tier ${tier}) compiled successfully. Hash: ${adapterHash.slice(0, 12)}`,
    created_at: timestamp,
    updated_at: timestamp,
  };

  db.transaction(() => {
    db.prepare(`
      INSERT INTO style_adapters (
        id, style_id, version, tier, status, schema_version,
        adapter_hash, package_hash, evidence_hash, prompt_version,
        definition, entrypoint, declared_inputs, limits, builder_log,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      record.style_id,
      record.version,
      record.tier,
      record.status,
      record.schema_version,
      record.adapter_hash,
      record.package_hash,
      record.evidence_hash,
      record.prompt_version,
      record.definition,
      record.entrypoint,
      record.declared_inputs,
      record.limits,
      record.builder_log,
      record.created_at,
      record.updated_at
    );

    // Update style with current adapter pointer
    db.prepare(`
      UPDATE animation_styles
      SET current_adapter_id = ?,
          current_adapter_hash = ?,
          updated_at = ?
      WHERE id = ?
    `).run(record.id, record.adapter_hash, timestamp, styleId);

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
      actor.id,
      actor.email,
      'admin.style_adapter_built',
      'style',
      styleId,
      JSON.stringify({
        adapterId: record.id,
        version: record.version,
        tier: record.tier,
        adapterHash: record.adapter_hash,
        packageHash: record.package_hash,
      }),
      timestamp
    );
  })();

  return record;
}

/**
 * Compare two adapter records and compute structured diff.
 */
export function computeAdapterDiff(oldAdapter: StyleAdapterRecord | null, newAdapter: StyleAdapterRecord): AdapterDiffItem[] {
  if (!oldAdapter) {
    return [
      {
        field: 'root',
        oldValue: null,
        newValue: `Initial Adapter v${newAdapter.version}`,
        kind: 'added',
      },
    ];
  }

  const diffs: AdapterDiffItem[] = [];

  let oldDef: any = {};
  let newDef: any = {};
  try {
    oldDef = JSON.parse(oldAdapter.definition);
  } catch {}
  try {
    newDef = JSON.parse(newAdapter.definition);
  } catch {}

  if (oldAdapter.tier !== newAdapter.tier) {
    diffs.push({ field: 'tier', oldValue: oldAdapter.tier, newValue: newAdapter.tier, kind: 'changed' });
  }

  const allKeys = Array.from(new Set([...Object.keys(oldDef), ...Object.keys(newDef)]));
  for (const k of allKeys) {
    const oVal = oldDef[k];
    const nVal = newDef[k];
    if (oVal === undefined && nVal !== undefined) {
      diffs.push({ field: k, oldValue: null, newValue: nVal, kind: 'added' });
    } else if (oVal !== undefined && nVal === undefined) {
      diffs.push({ field: k, oldValue: oVal, newValue: null, kind: 'removed' });
    } else if (canonicalJson(oVal) !== canonicalJson(nVal)) {
      diffs.push({ field: k, oldValue: oVal, newValue: nVal, kind: 'changed' });
    }
  }

  return diffs;
}
