import { db } from '../db.ts';

export const BUILTIN_STYLE_PRESET_IDS = new Set([
  'auto',
  'kinetic-typography',
  'cinematic-zoom',
  'glitch-pop',
  'whiteboard-doodle',
  '3d-product-spin',
  'neon-lyric',
  'minimal-motion',
  'comic-pop',
  'retro-vhs',
  'liquid-morph',
  'stick-figure',
  '2d-cartoon',
  'claymation-craft',
  'paper-cutout',
  'liquid-flow',
]);

/**
 * Validates whether a given styleId can be selected by users.
 * Allowed styles:
 * 1. 'auto' or empty/null
 * 2. Any built-in preset ID
 * 3. Any database style where status = 'PUBLISHED' and published = true and deleted_at IS NULL
 * Any other style (DISCOVERED, VERIFIED, TESTED, or deleted) returns false.
 */
export function isAllowedPublicStyle(styleId: string | null | undefined): boolean {
  if (!styleId || styleId === 'auto') return true;
  if (BUILTIN_STYLE_PRESET_IDS.has(styleId)) return true;

  try {
    const row = db.prepare(`
      SELECT id, status, published 
      FROM animation_styles 
      WHERE id = ? AND deleted_at IS NULL
    `).get(styleId) as { id: string; status: string; published: boolean | number } | undefined;

    if (!row) return false;
    const isPub = (row.status === 'PUBLISHED' || row.status === 'published') && (row.published === true || row.published === 1);
    return Boolean(isPub);
  } catch {
    return false;
  }
}

/**
 * A style is eligible for user availability only when an isolated runner has
 * recorded both its boundary and passing QA. Reference-engine checks are not
 * accepted as isolation evidence.
 */
export function hasIsolatedStyleVerification(styleId: string): boolean {
  const row = db.prepare(
    `SELECT status, results FROM style_tests WHERE style_id = ? AND status = 'isolated_verified' ORDER BY created_at DESC LIMIT 1`,
  ).get(styleId) as { status: string; results: any } | undefined;
  return parseIsolatedVerificationRow(row);
}

export async function hasIsolatedStyleVerificationTx(
  tx: { get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined> },
  styleId: string,
): Promise<boolean> {
  const row = await tx.get<{ status: string; results: any }>(
    `SELECT status, results FROM style_tests WHERE style_id = ? AND status = 'isolated_verified' ORDER BY created_at DESC LIMIT 1`,
    [styleId],
  );
  return parseIsolatedVerificationRow(row);
}

function parseIsolatedVerificationRow(row: { status: string; results: any } | undefined): boolean {
  if (!row) return false;
  try {
    const result = typeof row.results === 'string' ? JSON.parse(row.results) : row.results;
    return result?.verified === true
      && result?.verificationBoundary === 'os_network_sandbox'
      && result?.qa?.pass === true;
  } catch {
    return false;
  }
}
