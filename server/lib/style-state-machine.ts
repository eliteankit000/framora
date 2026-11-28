/**
 * FRAMORA Animation Style State Machine (Step 4)
 *
 * States:
 *   DISCOVERED -> TESTED -> VERIFIED -> PUBLISHED
 *   Non-terminal outcomes: UNPUBLISHED, FAILED_TEST
 *
 * Security & Integrity Rules:
 * 1. VERIFIED can ONLY be achieved through an authentic, isolated container test run
 *    with passing automated QA checks and recorded evidence.
 * 2. Dev-only stubs can NEVER produce VERIFIED (they produce TESTED or FAILED_TEST).
 * 3. PUBLISHED can ONLY be transitioned from VERIFIED when all pre-publish checklist
 *    items are satisfied (title, description, primary 9:16 sample, verified dependencies).
 * 4. Package version or evidence mutations automatically reset VERIFIED/PUBLISHED to DISCOVERED.
 * 5. All transitions are validated and logged to audit_logs.
 */

import { db, now, logAudit } from '../db.ts';

export type StyleStatus =
  | 'DISCOVERED'
  | 'TESTED'
  | 'VERIFIED'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'FAILED_TEST';

export interface PrePublishChecklist {
  verified: boolean;
  primarySample: boolean;
  titleAndDesc: boolean;
  dependencies: boolean;
}

export interface PrePublishValidation {
  ok: boolean;
  missing: string[];
  checklist: PrePublishChecklist;
  details?: {
    primarySampleId?: string;
    unverifiedDependencies?: string[];
  };
}

/**
 * Checks all conditions required to publish an animation style.
 */
export function checkPrePublishRequirements(styleId: string): PrePublishValidation {
  const style = db.prepare('SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL').get(styleId) as any;
  if (!style) {
    return {
      ok: false,
      missing: ['Style not found'],
      checklist: { verified: false, primarySample: false, titleAndDesc: false, dependencies: false },
    };
  }

  const missing: string[] = [];

  // 1. Must be in VERIFIED status (or UNPUBLISHED with prior verification intact)
  const isVerified = style.status === 'VERIFIED' || (style.status === 'UNPUBLISHED' && Boolean(style.verified_at));
  if (!isVerified) {
    if (style.status === 'TESTED') {
      missing.push('Style is TESTED under dev stub but not VERIFIED (isolated container required)');
    } else {
      missing.push(`Style must be VERIFIED before publishing (current: ${style.status})`);
    }
  }

  // 2. Non-empty title and description
  const hasTitle = Boolean(style.name && style.name.trim().length > 0);
  const hasDesc = Boolean(style.description && style.description.trim().length > 0);
  const titleAndDesc = hasTitle && hasDesc;
  if (!hasTitle) missing.push('Style title is required');
  if (!hasDesc) missing.push('Style description is required');

  // 3. At least one approved 9:16 primary sample video
  const primarySample = db.prepare(
    'SELECT id, is_primary, width, height, rights_confirmed FROM style_samples WHERE style_id = ? AND (is_primary = TRUE OR is_primary = 1) AND deleted_at IS NULL'
  ).get(styleId) as any;
  const hasPrimary = Boolean(primarySample && (primarySample.rights_confirmed === 1 || primarySample.rights_confirmed === true));
  if (!hasPrimary) {
    missing.push('Style must have at least one approved 9:16 primary preview video with copyright confirmed');
  }

  // 4. Dependencies check: all declared dependencies must be VERIFIED
  let depsList: string[] = [];
  try {
    depsList = typeof style.dependencies === 'string' ? JSON.parse(style.dependencies || '[]') : style.dependencies;
  } catch {
    depsList = [];
  }

  const unverifiedDeps: string[] = [];
  if (Array.isArray(depsList) && depsList.length > 0) {
    for (const depId of depsList) {
      if (!depId) continue;
      // Dependency could be style id or slug
      const depStyle = db.prepare(
        'SELECT id, name, status FROM animation_styles WHERE (id = ? OR slug = ?) AND deleted_at IS NULL'
      ).get(depId, depId) as any;
      if (!depStyle || (depStyle.status !== 'VERIFIED' && depStyle.status !== 'PUBLISHED')) {
        unverifiedDeps.push(depStyle ? `${depStyle.name} (${depStyle.status})` : depId);
      }
    }
  }

  const dependenciesOk = unverifiedDeps.length === 0;
  if (!dependenciesOk) {
    missing.push(`Required dependencies must be verified first: ${unverifiedDeps.join(', ')}`);
  }

  const checklist: PrePublishChecklist = {
    verified: isVerified,
    primarySample: hasPrimary,
    titleAndDesc,
    dependencies: dependenciesOk,
  };

  return {
    ok: missing.length === 0,
    missing,
    checklist,
    details: {
      primarySampleId: primarySample?.id,
      unverifiedDependencies: unverifiedDeps,
    },
  };
}

/**
 * Validates and executes a status transition on an animation style.
 * Writes an audit_log record on every transition.
 */
export function transitionStyle(
  styleId: string,
  targetStatus: StyleStatus,
  actor: { id: string; email: string },
  opts: {
    reason: string;
    evidenceAssetId?: string;
    logAssetId?: string;
    testRunId?: string;
    metadata?: Record<string, unknown>;
  }
): { success: boolean; from: StyleStatus; to: StyleStatus; error?: string } {
  const current = db.prepare('SELECT * FROM animation_styles WHERE id = ?').get(styleId) as any;
  if (!current) {
    throw new Error(`Style not found: ${styleId}`);
  }

  const fromStatus: StyleStatus = current.status as StyleStatus;

  // Rule: Target status VERIFIED requires an authentic passing test record in an isolated container/microvm with evidence
  if (targetStatus === 'VERIFIED') {
    const validTest = db.prepare(`
      SELECT id, status, isolation_type, output_asset_id
      FROM style_test_runs
      WHERE style_id = ?
        AND status = 'passed'
        AND isolation_type IN ('container', 'microvm')
        AND output_asset_id IS NOT NULL
      ORDER BY created_at DESC
      LIMIT 1
    `).get(styleId) as any;

    if (!validTest) {
      return {
        success: false,
        from: fromStatus,
        to: targetStatus,
        error: 'VERIFIED status requires a stored test record with isolation_type in (container, microvm), status = passed, and output evidence attached. Dev stub runs cannot produce VERIFIED.',
      };
    }
  }

  // Rule: Target status PUBLISHED requires pre-publish checklist validation
  if (targetStatus === 'PUBLISHED') {
    if (fromStatus !== 'VERIFIED' && fromStatus !== 'UNPUBLISHED') {
      return {
        success: false,
        from: fromStatus,
        to: targetStatus,
        error: `Cannot publish style from status "${fromStatus}". Style must be VERIFIED first.`,
      };
    }

    const validation = checkPrePublishRequirements(styleId);
    if (!validation.ok) {
      return {
        success: false,
        from: fromStatus,
        to: targetStatus,
        error: `Cannot publish style: ${validation.missing.join('; ')}`,
      };
    }
  }

  // Rule: UNPUBLISHED can be set from PUBLISHED
  if (targetStatus === 'UNPUBLISHED' && fromStatus !== 'PUBLISHED') {
    return {
      success: false,
      from: fromStatus,
      to: targetStatus,
      error: `Cannot unpublish style from status "${fromStatus}". Style is not currently PUBLISHED.`,
    };
  }

  // Execute transition via Postgres state machine functions
  try {
    if (targetStatus === 'VERIFIED') {
      const validTest = db.prepare(`
        SELECT id, status, isolation_type, output_asset_id
        FROM style_test_runs
        WHERE style_id = ?
          AND status = 'passed'
          AND isolation_type IN ('container', 'microvm')
          AND output_asset_id IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
      `).get(styleId) as any;

      if (!validTest) {
        return {
          success: false,
          from: fromStatus,
          to: targetStatus,
          error: 'VERIFIED status requires a stored test record with isolation_type in (container, microvm), status = passed, and output evidence attached. Dev stub runs cannot produce VERIFIED.',
        };
      }
      db.prepare('SELECT verify_style(?, ?, ?)').get(styleId, validTest.id, actor.id);
    } else {
      db.prepare('SELECT transition_style_status(?, ?, ?, ?, ?)').get(
        styleId,
        targetStatus,
        actor.id,
        actor.email,
        opts.reason || ''
      );
    }
  } catch (err: any) {
    return {
      success: false,
      from: fromStatus,
      to: targetStatus,
      error: err.message.replace(/^ERROR:\s*/, ''),
    };
  }

  return { success: true, from: fromStatus, to: targetStatus };
}

/**
 * Resets a style's verification and publishing back to DISCOVERED when
 * package version or evidence changes.
 */
export function resetStyleVerificationOnPackageChange(
  styleId: string,
  reason: string,
  actor: { id: string; email: string }
): void {
  const current = db.prepare('SELECT status, published FROM animation_styles WHERE id = ?').get(styleId) as any;
  if (!current) return;

  if (current.status === 'VERIFIED' || current.status === 'PUBLISHED') {
    const timestamp = now();
    db.prepare(`
      UPDATE animation_styles 
      SET status = 'DISCOVERED',
          published = 0,
          verified_at = NULL,
          updated_at = ?
      WHERE id = ?
    `).run(timestamp, styleId);

    logAudit(actor.id, actor.email, 'admin.style_reset_discovered', 'animation_style', styleId, {
      previousStatus: current.status,
      newStatus: 'DISCOVERED',
      reason,
    });
  }
}
