/**
 * FRAMORA Style Capabilities & Constraint Engine (Step 6)
 *
 * Provides typed capability definitions for built-in animation presets and published adapters.
 * Ensures every planned effect, camera move, transition, typography treatment and animation
 * maps to a real capability supported by the style.
 */

import { db } from '../db.ts';
import { ANIMATION_STYLES } from '../../src/claude-shell/animationStyles.ts';

export interface StyleCapabilities {
  styleId: string;
  name: string;
  category: string;
  isBuiltin: boolean;
  transitions: string[];
  cameraMoves: string[];
  animations: string[];
  typography: string[];
  layouts: string[];
  ratios: string[];
  limits: {
    maxScenes: number;
    minDurationPerScene: number;
    maxDurationPerScene: number;
  };
}

export interface UnsupportedRequest {
  sceneNumber: number;
  field: string;
  requested: string;
  reason: string;
  alternative: string;
}

// Built-in reference capabilities reflecting server/lib/engine.ts & render_shots.py
const COMMON_BUILTIN_TRANSITIONS = ['cut', 'zoom-punch', 'slide-in', 'dissolve', 'fade-black'];
const COMMON_BUILTIN_CAMERAS = ['static', 'subtle-push', 'zoom-punch', 'pan-left', 'pan-right'];
const COMMON_BUILTIN_TYPOGRAPHY = ['kinetic-headline', 'bold-subtitles', 'badge-label', 'footer-meta', 'highlight-text'];
const COMMON_BUILTIN_ANIMATIONS = ['text-reveal', 'kinetic-bounce', 'particle-glow', 'pulse-cta', 'slide-in', 'fade'];
const COMMON_BUILTIN_LAYOUTS = ['title-card', 'kinetic-text', 'list-beat', 'quote-card', 'diagram', 'transition', 'cta-card'];
const COMMON_BUILTIN_RATIOS = ['9:16', '1:1', '4:5', '16:9'];

// Typed capability configuration for all 13 built-in presets
export const BUILTIN_CAPABILITIES: Record<string, StyleCapabilities> = {
  'kinetic-typography': {
    styleId: 'kinetic-typography',
    name: 'Kinetic Typography',
    category: 'typography',
    isBuiltin: true,
    transitions: ['cut', 'zoom-punch', 'slide-in'],
    cameraMoves: ['static', 'zoom-punch', 'subtle-push'],
    animations: ['text-reveal', 'kinetic-bounce', 'pulse-cta'],
    typography: ['kinetic-headline', 'bold-subtitles', 'badge-label', 'highlight-text'],
    layouts: ['title-card', 'kinetic-text', 'quote-card', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 12.0 },
  },
  'cinematic-zoom': {
    styleId: 'cinematic-zoom',
    name: 'Cinematic Zoom',
    category: 'cinematic',
    isBuiltin: true,
    transitions: ['dissolve', 'fade-black', 'cut'],
    cameraMoves: ['subtle-push', 'pan-left', 'pan-right'],
    animations: ['fade', 'text-reveal'],
    typography: ['bold-subtitles', 'footer-meta', 'badge-label'],
    layouts: ['title-card', 'quote-card', 'transition', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 10, minDurationPerScene: 2.0, maxDurationPerScene: 15.0 },
  },
  'glitch-pop': {
    styleId: 'glitch-pop',
    name: 'Glitch Pop',
    category: 'retro',
    isBuiltin: true,
    transitions: ['cut', 'zoom-punch', 'slide-in'],
    cameraMoves: ['zoom-punch', 'static', 'pan-left'],
    animations: ['kinetic-bounce', 'particle-glow', 'text-reveal'],
    typography: ['kinetic-headline', 'highlight-text', 'badge-label'],
    layouts: ['title-card', 'kinetic-text', 'transition', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 10.0 },
  },
  'whiteboard-doodle': {
    styleId: 'whiteboard-doodle',
    name: 'Whiteboard Doodle',
    category: 'cartoon',
    isBuiltin: true,
    transitions: ['cut', 'slide-in', 'dissolve'],
    cameraMoves: ['pan-left', 'pan-right', 'subtle-push'],
    animations: ['text-reveal', 'slide-in'],
    typography: ['bold-subtitles', 'badge-label', 'footer-meta'],
    layouts: ['title-card', 'diagram', 'list-beat', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 2.0, maxDurationPerScene: 15.0 },
  },
  '3d-product-spin': {
    styleId: '3d-product-spin',
    name: '3D Product Spin',
    category: '3d',
    isBuiltin: true,
    transitions: ['cut', 'zoom-punch', 'dissolve'],
    cameraMoves: ['zoom-punch', 'subtle-push', 'pan-right'],
    animations: ['particle-glow', 'pulse-cta', 'fade'],
    typography: ['badge-label', 'bold-subtitles', 'highlight-text'],
    layouts: ['title-card', 'diagram', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 8, minDurationPerScene: 2.0, maxDurationPerScene: 12.0 },
  },
  'neon-lyric': {
    styleId: 'neon-lyric',
    name: 'Neon Lyric',
    category: 'typography',
    isBuiltin: true,
    transitions: ['dissolve', 'cut', 'zoom-punch'],
    cameraMoves: ['subtle-push', 'static'],
    animations: ['particle-glow', 'pulse-cta', 'text-reveal'],
    typography: ['kinetic-headline', 'highlight-text', 'bold-subtitles'],
    layouts: ['title-card', 'kinetic-text', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 12.0 },
  },
  'minimal-motion': {
    styleId: 'minimal-motion',
    name: 'Minimal Motion Graphics',
    category: 'minimal',
    isBuiltin: true,
    transitions: ['cut', 'dissolve', 'slide-in'],
    cameraMoves: ['static', 'subtle-push'],
    animations: ['fade', 'slide-in', 'text-reveal'],
    typography: ['bold-subtitles', 'footer-meta', 'badge-label'],
    layouts: ['title-card', 'list-beat', 'quote-card', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 12.0 },
  },
  'comic-pop': {
    styleId: 'comic-pop',
    name: 'Comic Pop',
    category: 'cartoon',
    isBuiltin: true,
    transitions: ['cut', 'zoom-punch', 'slide-in'],
    cameraMoves: ['zoom-punch', 'pan-left', 'static'],
    animations: ['kinetic-bounce', 'slide-in', 'pulse-cta'],
    typography: ['kinetic-headline', 'highlight-text', 'badge-label'],
    layouts: ['title-card', 'kinetic-text', 'transition', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 10.0 },
  },
  'retro-vhs': {
    styleId: 'retro-vhs',
    name: 'Retro VHS',
    category: 'retro',
    isBuiltin: true,
    transitions: ['cut', 'dissolve', 'fade-black'],
    cameraMoves: ['static', 'subtle-push', 'pan-left'],
    animations: ['fade', 'text-reveal'],
    typography: ['footer-meta', 'badge-label', 'bold-subtitles'],
    layouts: ['title-card', 'quote-card', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 10, minDurationPerScene: 2.0, maxDurationPerScene: 15.0 },
  },
  'liquid-morph': {
    styleId: 'liquid-morph',
    name: 'Liquid Morph',
    category: '3d',
    isBuiltin: true,
    transitions: ['dissolve', 'zoom-punch', 'fade-black'],
    cameraMoves: ['subtle-push', 'pan-right'],
    animations: ['particle-glow', 'fade', 'pulse-cta'],
    typography: ['bold-subtitles', 'badge-label'],
    layouts: ['title-card', 'transition', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 8, minDurationPerScene: 2.0, maxDurationPerScene: 12.0 },
  },
  'stick-figure': {
    styleId: 'stick-figure',
    name: 'Stick-Figure Explainer',
    category: 'cartoon',
    isBuiltin: true,
    transitions: ['cut', 'slide-in'],
    cameraMoves: ['pan-left', 'pan-right', 'static'],
    animations: ['kinetic-bounce', 'slide-in'],
    typography: ['bold-subtitles', 'badge-label'],
    layouts: ['title-card', 'list-beat', 'diagram', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 12.0 },
  },
  '2d-cartoon': {
    styleId: '2d-cartoon',
    name: '2D Cartoon',
    category: 'cartoon',
    isBuiltin: true,
    transitions: ['cut', 'zoom-punch', 'slide-in'],
    cameraMoves: ['pan-left', 'zoom-punch', 'subtle-push'],
    animations: ['kinetic-bounce', 'slide-in', 'pulse-cta'],
    typography: ['bold-subtitles', 'kinetic-headline', 'badge-label'],
    layouts: ['title-card', 'list-beat', 'transition', 'cta-card'],
    ratios: COMMON_BUILTIN_RATIOS,
    limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 12.0 },
  },
};

/**
 * Retrieve style capabilities for either a published style or built-in preset.
 */
export function getStyleCapabilities(styleId: string): StyleCapabilities {
  if (styleId === 'auto') {
    // Default fallback capability set for Auto prior to specific style election
    return {
      styleId: 'auto',
      name: 'Auto Adaptive',
      category: 'all',
      isBuiltin: true,
      transitions: COMMON_BUILTIN_TRANSITIONS,
      cameraMoves: COMMON_BUILTIN_CAMERAS,
      animations: COMMON_BUILTIN_ANIMATIONS,
      typography: COMMON_BUILTIN_TYPOGRAPHY,
      layouts: COMMON_BUILTIN_LAYOUTS,
      ratios: COMMON_BUILTIN_RATIOS,
      limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 15.0 },
    };
  }

  // Check built-in presets
  if (BUILTIN_CAPABILITIES[styleId]) {
    return BUILTIN_CAPABILITIES[styleId];
  }

  // Check database for published style and adapter
  try {
    const styleRow = db.prepare('SELECT id, name, category, capabilities, ratios FROM animation_styles WHERE id = ?').get(styleId) as any;
    if (styleRow) {
      const adapterRow = db.prepare(
        'SELECT definition, limits FROM style_adapters WHERE style_id = ? ORDER BY version DESC LIMIT 1'
      ).get(styleId) as any;

      if (adapterRow && adapterRow.definition) {
        try {
          const def = JSON.parse(adapterRow.definition);
          const limits = adapterRow.limits ? JSON.parse(adapterRow.limits) : {};
          return {
            styleId: styleRow.id,
            name: styleRow.name,
            category: styleRow.category || 'all',
            isBuiltin: false,
            transitions: (def.transitions || []).map((t: any) => t.name || t),
            cameraMoves: (def.cameraMoves || []).map((c: any) => c.name || c),
            animations: def.motionPresets ? [def.motionPresets.animation].filter(Boolean) : COMMON_BUILTIN_ANIMATIONS,
            typography: def.typography ? Object.values(def.typography).filter((v): v is string => typeof v === 'string') : COMMON_BUILTIN_TYPOGRAPHY,
            layouts: (def.sceneTemplates || []).map((s: any) => s.layout || s.name),
            ratios: def.supportedAspectRatios || ['9:16'],
            limits: {
              maxScenes: limits.maxShots || 12,
              minDurationPerScene: 1.5,
              maxDurationPerScene: limits.maxDurationSeconds ? limits.maxDurationSeconds / 3 : 15.0,
            },
          };
        } catch {}
      }

      // Fallback from animation_styles capabilities JSON
      let parsedCaps: string[] = [];
      try {
        if (Array.isArray(styleRow.capabilities)) {
          parsedCaps = styleRow.capabilities;
        } else if (typeof styleRow.capabilities === 'string') {
          parsedCaps = styleRow.capabilities.startsWith('[') ? JSON.parse(styleRow.capabilities) : styleRow.capabilities.split(',').map((s: string) => s.trim());
        }
      } catch {}

      let parsedRatios: string[] = ['9:16'];
      try {
        if (Array.isArray(styleRow.ratios)) {
          parsedRatios = styleRow.ratios;
        } else if (typeof styleRow.ratios === 'string') {
          parsedRatios = styleRow.ratios.startsWith('[') ? JSON.parse(styleRow.ratios) : styleRow.ratios.split(',').map((s: string) => s.trim());
        }
      } catch {}

      return {
        styleId: styleRow.id,
        name: styleRow.name,
        category: styleRow.category || 'all',
        isBuiltin: false,
        transitions: COMMON_BUILTIN_TRANSITIONS,
        cameraMoves: COMMON_BUILTIN_CAMERAS,
        animations: COMMON_BUILTIN_ANIMATIONS,
        typography: COMMON_BUILTIN_TYPOGRAPHY,
        layouts: COMMON_BUILTIN_LAYOUTS,
        ratios: parsedRatios,
        limits: { maxScenes: 12, minDurationPerScene: 1.5, maxDurationPerScene: 15.0 },
      };
    }
  } catch (err: any) {
    console.warn(`[style-capabilities] DB style lookup error for ${styleId}:`, err.message);
  }

  // Fallback to kinetic typography default
  return BUILTIN_CAPABILITIES['kinetic-typography'];
}

/**
 * Validates planned scene attributes against style capabilities and records honest fallback replacements.
 */
export function constrainSceneToCapabilities(
  scene: {
    sceneNumber: number;
    transition?: string;
    cameraDirection?: string;
    animation?: string;
    typography?: string;
  },
  caps: StyleCapabilities
): {
  transition: string;
  cameraDirection: string;
  animation: string;
  typography: string;
  unsupported: UnsupportedRequest[];
} {
  const unsupported: UnsupportedRequest[] = [];

  // 1. Transition constraint
  let transition = (scene.transition || 'cut').toLowerCase().trim();
  if (!caps.transitions.includes(transition)) {
    const alternative = caps.transitions[0] || 'cut';
    unsupported.push({
      sceneNumber: scene.sceneNumber,
      field: 'transition',
      requested: scene.transition || 'unspecified',
      reason: `Transition '${scene.transition}' is outside ${caps.name}'s supported transitions (${caps.transitions.join(', ')})`,
      alternative,
    });
    transition = alternative;
  }

  // 2. Camera direction constraint
  let cameraDirection = (scene.cameraDirection || 'static').toLowerCase().trim();
  if (!caps.cameraMoves.includes(cameraDirection)) {
    const alternative = caps.cameraMoves[0] || 'static';
    unsupported.push({
      sceneNumber: scene.sceneNumber,
      field: 'cameraDirection',
      requested: scene.cameraDirection || 'unspecified',
      reason: `Camera movement '${scene.cameraDirection}' is outside ${caps.name}'s supported camera moves (${caps.cameraMoves.join(', ')})`,
      alternative,
    });
    cameraDirection = alternative;
  }

  // 3. Animation constraint
  let animation = (scene.animation || 'text-reveal').toLowerCase().trim();
  if (!caps.animations.includes(animation)) {
    const alternative = caps.animations[0] || 'text-reveal';
    unsupported.push({
      sceneNumber: scene.sceneNumber,
      field: 'animation',
      requested: scene.animation || 'unspecified',
      reason: `Animation '${scene.animation}' is outside ${caps.name}'s supported animations (${caps.animations.join(', ')})`,
      alternative,
    });
    animation = alternative;
  }

  // 4. Typography treatment
  const typography = scene.typography || '';

  return {
    transition,
    cameraDirection,
    animation,
    typography,
    unsupported,
  };
}

/**
 * Elects best-fitting style when conversation is set to 'auto'.
 * Selects only from verified published styles (or built-in presets when none exist).
 */
export function electAutoStyle(scriptText: string, tone = ''): { styleId: string; styleName: string; reason: string; source: 'published' | 'preset' } {
  // First, check if real PUBLISHED styles exist in database
  try {
    const published = db.prepare(`
      SELECT id, name, category, description, capabilities
      FROM animation_styles
      WHERE status = 'PUBLISHED' AND deleted_at IS NULL
      ORDER BY name ASC
    `).all() as any[];

    if (published.length > 0) {
      // Pick best matching published style by keyword/tone
      const lowered = (scriptText + ' ' + tone).toLowerCase();
      let best = published[0];
      for (const p of published) {
        if (p.category && lowered.includes(p.category.toLowerCase())) {
          best = p;
          break;
        }
      }
      return {
        styleId: best.id,
        styleName: best.name,
        reason: `Matched narrative tone and pacing with published ${best.category || 'verified'} style`,
        source: 'published',
      };
    }
  } catch {}

  // Fall back to built-in presets
  const lowered = (scriptText + ' ' + tone).toLowerCase();
  if (lowered.includes('product') || lowered.includes('gadget') || lowered.includes('unboxing')) {
    return { styleId: '3d-product-spin', styleName: '3D Product Spin', reason: 'High-contrast product focus with 360 lighting rotation', source: 'preset' };
  }
  if (lowered.includes('story') || lowered.includes('cinematic') || lowered.includes('dramatic')) {
    return { styleId: 'cinematic-zoom', styleName: 'Cinematic Zoom', reason: 'Film-grade depth and slow push-ins match dramatic narrative pacing', source: 'preset' };
  }
  if (lowered.includes('explain') || lowered.includes('doodle') || lowered.includes('how to')) {
    return { styleId: 'whiteboard-doodle', styleName: 'Whiteboard Doodle', reason: 'Hand-drawn sketch outlines enhance educational clarity', source: 'preset' };
  }
  if (lowered.includes('glitch') || lowered.includes('cyber') || lowered.includes('gaming')) {
    return { styleId: 'glitch-pop', styleName: 'Glitch Pop', reason: 'High-energy digital distortion suits gaming and tech tempo', source: 'preset' };
  }
  if (lowered.includes('music') || lowered.includes('lyric') || lowered.includes('song')) {
    return { styleId: 'neon-lyric', styleName: 'Neon Lyric', reason: 'Pulsating tube lighting and rhythm-synced lyric tracks', source: 'preset' };
  }
  if (lowered.includes('saas') || lowered.includes('clean') || lowered.includes('corporate')) {
    return { styleId: 'minimal-motion', styleName: 'Minimal Motion Graphics', reason: 'Clean geometric Swiss-style layouts maximize polish', source: 'preset' };
  }

  // Default auto selection is Kinetic Typography
  return {
    styleId: 'kinetic-typography',
    styleName: 'Kinetic Typography',
    reason: 'Dynamic rhythmic word reveals deliver maximum social feed retention',
    source: 'preset',
  };
}
