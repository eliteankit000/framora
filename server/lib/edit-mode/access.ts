import type { Request, Response, NextFunction } from 'express';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import type { SessionUser } from '../auth.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from '../render-capability.ts';
import { HAS_FFMPEG } from '../media.ts';

export interface EditModeAccessResult {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: 'admin_role' | 'user_flag' | 'entitlement_table' | 'env_allowlist' | 'public_flag' | 'denied';
}

function parseAllowlistEmails(): Set<string> {
  const raw = process.env.EDIT_MODE_ALLOWLIST_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Evaluates Edit Mode eligibility strictly on the server from DB state and trusted server config.
 * Frontend hiding is NEVER treated as an authorization boundary.
 */
export async function resolveEditModeAccessTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
): Promise<EditModeAccessResult> {
  if (!user) {
    return {
      authorized: false,
      internalOnly: true,
      publicEnabled: false,
      killSwitchActive: false,
      reason: 'Authentication required',
      userRole: 'anonymous',
      entitlementSource: 'denied',
    };
  }

  const settingRows = await tx.all<{ key: string; value: string }>(
    `SELECT key, value FROM settings WHERE key IN ('edit_mode_internal_only', 'edit_mode_public_enabled', 'edit_mode_kill_switch')`,
  );
  const settingsMap = new Map(settingRows.map((r) => [r.key, r.value]));

  const killSwitchActive = settingsMap.get('edit_mode_kill_switch') === 'true';
  const publicEnabled = settingsMap.get('edit_mode_public_enabled') === 'true';
  const internalOnly = settingsMap.get('edit_mode_internal_only') !== 'false';

  if (killSwitchActive) {
    return {
      authorized: false,
      internalOnly,
      publicEnabled: false,
      killSwitchActive: true,
      reason: 'Edit Mode is temporarily disabled by platform operations.',
      userRole: user.role,
      entitlementSource: 'denied',
    };
  }

  const userRow = await tx.get<{ edit_mode_enabled: boolean | number; role: string }>(
    `SELECT edit_mode_enabled, role FROM users WHERE id = ?`,
    [user.id],
  );
  const entitlementRow = await tx.get<{ enabled: boolean | number }>(
    `SELECT enabled FROM cm_feature_entitlements WHERE user_id = ? AND feature_key = 'edit_mode'`,
    [user.id],
  );

  const allowlisted = parseAllowlistEmails().has(String(user.email || '').toLowerCase());
  const isAdmin = (userRow?.role || user.role) === 'admin';
  const hasUserFlag = Boolean(userRow?.edit_mode_enabled);
  const hasEntitlement = Boolean(entitlementRow?.enabled);

  if (isAdmin) {
    return {
      authorized: true,
      internalOnly,
      publicEnabled,
      killSwitchActive: false,
      reason: 'Authorized internal admin account',
      userRole: userRow?.role || user.role,
      entitlementSource: 'admin_role',
    };
  }

  if (hasEntitlement) {
    return {
      authorized: true,
      internalOnly,
      publicEnabled,
      killSwitchActive: false,
      reason: 'Authorized internal testing entitlement',
      userRole: userRow?.role || user.role,
      entitlementSource: 'entitlement_table',
    };
  }

  if (hasUserFlag) {
    return {
      authorized: true,
      internalOnly,
      publicEnabled,
      killSwitchActive: false,
      reason: 'Authorized internal Edit Mode flag',
      userRole: userRow?.role || user.role,
      entitlementSource: 'user_flag',
    };
  }

  if (allowlisted) {
    return {
      authorized: true,
      internalOnly,
      publicEnabled,
      killSwitchActive: false,
      reason: 'Authorized via server internal allowlist',
      userRole: userRow?.role || user.role,
      entitlementSource: 'env_allowlist',
    };
  }

  if (!internalOnly && publicEnabled) {
    return {
      authorized: true,
      internalOnly: false,
      publicEnabled: true,
      killSwitchActive: false,
      reason: 'Public release gate enabled',
      userRole: userRow?.role || user.role,
      entitlementSource: 'public_flag',
    };
  }

  return {
    authorized: false,
    internalOnly,
    publicEnabled,
    killSwitchActive: false,
    reason: 'Edit Mode is restricted to authorized internal/testing users until release approval.',
    userRole: userRow?.role || user.role,
    entitlementSource: 'denied',
  };
}

export async function getEditModeCapabilitiesTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
) {
  const access = await resolveEditModeAccessTx(tx, user);
  return {
    ...access,
    providers: {
      openaiConfigured: Boolean(process.env.AI_WORKER_OPENAI_CONFIGURED === 'true' || process.env.OPENAI_API_KEY),
      transcriptionConfigured: Boolean(process.env.OPENAI_API_KEY || process.env.WHISPER_CLI_PATH),
      elevenlabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
      cloudRenderConfigured: CLOUD_RENDER_WORKER_CONFIGURED,
      ffmpegAvailable: HAS_FFMPEG,
    },
  };
}

/**
 * Express middleware enforcing Edit Mode authorization strictly on all /api/edit/* endpoints.
 */
export async function requireEditModeAccess(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const access = await withTransaction(
      { tenantId: req.user.id, userId: req.user.id, roleContext: 'api', purpose: 'require_edit_mode_access' },
      (tx) => resolveEditModeAccessTx(tx, req.user),
    );
    if (!access.authorized) {
      return res.status(403).json({
        error: access.reason,
        code: 'EDIT_MODE_INTERNAL_ONLY',
        internalOnly: access.internalOnly,
      });
    }
    (req as any).editModeAccess = access;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function setEditModeEntitlementTx(
  tx: TxClient,
  params: { actorId: string; actorEmail: string; targetUserId: string; enabled: boolean; note?: string },
) {
  const timestamp = now();
  await tx.run(
    `UPDATE users SET edit_mode_enabled = ? WHERE id = ?`,
    [params.enabled, params.targetUserId],
  );
  const existing = await tx.get<{ id: string }>(
    `SELECT id FROM cm_feature_entitlements WHERE user_id = ? AND feature_key = 'edit_mode'`,
    [params.targetUserId],
  );
  if (existing) {
    await tx.run(
      `UPDATE cm_feature_entitlements SET enabled = ?, granted_by = ?, note = ?, updated_at = ? WHERE id = ?`,
      [params.enabled, params.actorId, params.note ?? '', timestamp, existing.id],
    );
  } else {
    await tx.run(
      `INSERT INTO cm_feature_entitlements (id, user_id, feature_key, enabled, granted_by, note, created_at, updated_at)
       VALUES (?, ?, 'edit_mode', ?, ?, ?, ?, ?)`,
      [uid('ent'), params.targetUserId, params.enabled, params.actorId, params.note ?? '', timestamp, timestamp],
    );
  }
  await tx.run(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, ?, 'user', ?, ?, ?)`,
    [
      uid('aud'),
      params.actorId,
      params.actorEmail,
      params.enabled ? 'admin.edit_mode_granted' : 'admin.edit_mode_revoked',
      params.targetUserId,
      JSON.stringify({ enabled: params.enabled, note: params.note ?? '' }),
      timestamp,
    ],
  );
}
