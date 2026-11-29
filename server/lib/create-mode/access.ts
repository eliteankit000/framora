import type { Request, Response, NextFunction } from 'express';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import type { SessionUser } from '../auth.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from '../render-capability.ts';
import { HAS_FFMPEG } from '../media.ts';

export interface CreateModeAccessResult {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: 'admin_role' | 'user_flag' | 'entitlement_table' | 'env_allowlist' | 'public_flag' | 'denied';
}

function parseAllowlistEmails(): Set<string> {
  const raw = process.env.CREATE_MODE_ALLOWLIST_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Evaluates Create Mode eligibility strictly on the server from DB state and trusted server configuration.
 * Frontend visibility must NEVER be treated as an authorization boundary.
 */
export async function resolveCreateModeAccessTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
): Promise<CreateModeAccessResult> {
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
    `SELECT key, value FROM settings WHERE key IN ('create_mode_internal_only', 'create_mode_public_enabled', 'create_mode_kill_switch')`,
  );
  const settingsMap = new Map(settingRows.map((r) => [r.key, r.value]));

  const killSwitchActive = settingsMap.get('create_mode_kill_switch') === 'true';
  const publicEnabled = settingsMap.get('create_mode_public_enabled') === 'true';
  const internalOnly = settingsMap.get('create_mode_internal_only') !== 'false';

  if (killSwitchActive) {
    return {
      authorized: false,
      internalOnly,
      publicEnabled: false,
      killSwitchActive: true,
      reason: 'Create Mode is temporarily disabled by platform operations.',
      userRole: user.role,
      entitlementSource: 'denied',
    };
  }

  const userRow = await tx.get<{ create_mode_enabled: boolean | number; internal_tester: boolean | number; role: string }>(
    `SELECT create_mode_enabled, internal_tester, role FROM users WHERE id = ?`,
    [user.id],
  );
  const entitlementRow = await tx.get<{ enabled: boolean | number }>(
    `SELECT enabled FROM cm_feature_entitlements WHERE user_id = ? AND feature_key = 'create_mode'`,
    [user.id],
  );

  const allowlisted = parseAllowlistEmails().has(String(user.email || '').toLowerCase());
  const isAdmin = (userRow?.role || user.role) === 'admin';
  const hasUserFlag = Boolean(userRow?.create_mode_enabled) || Boolean(userRow?.internal_tester);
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
      reason: 'Authorized internal testing flag',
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
    reason: 'Create Mode is restricted to authorized internal/testing users until release approval.',
    userRole: userRow?.role || user.role,
    entitlementSource: 'denied',
  };
}

export async function getCreateModeCapabilitiesTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
) {
  const access = await resolveCreateModeAccessTx(tx, user);
  return {
    ...access,
    providers: {
      openaiConfigured: Boolean(process.env.AI_WORKER_OPENAI_CONFIGURED === 'true' || process.env.OPENAI_API_KEY),
      elevenlabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
      cloudRenderConfigured: CLOUD_RENDER_WORKER_CONFIGURED,
      ffmpegAvailable: HAS_FFMPEG,
    },
  };
}

/**
 * Express middleware enforcing Create Mode authorization cleanly on all /api/create/* endpoints.
 */
export async function requireCreateModeAccess(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const access = await withTransaction(
      { tenantId: req.user.id, userId: req.user.id, roleContext: 'api', purpose: 'require_create_mode_access' },
      (tx) => resolveCreateModeAccessTx(tx, req.user),
    );
    if (!access.authorized) {
      return res.status(403).json({
        error: access.reason,
        code: 'CREATE_MODE_INTERNAL_ONLY',
        internalOnly: access.internalOnly,
      });
    }
    (req as any).createModeAccess = access;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function setCreateModeEntitlementTx(
  tx: TxClient,
  params: { actorId: string; actorEmail: string; targetUserId: string; enabled: boolean; note?: string },
) {
  const timestamp = now();
  await tx.run(
    `UPDATE users SET create_mode_enabled = ?, internal_tester = ? WHERE id = ?`,
    [params.enabled, params.enabled, params.targetUserId],
  );
  const existing = await tx.get<{ id: string }>(
    `SELECT id FROM cm_feature_entitlements WHERE user_id = ? AND feature_key = 'create_mode'`,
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
       VALUES (?, ?, 'create_mode', ?, ?, ?, ?, ?)`,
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
      params.enabled ? 'admin.create_mode_granted' : 'admin.create_mode_revoked',
      params.targetUserId,
      JSON.stringify({ enabled: params.enabled, note: params.note ?? '' }),
      timestamp,
    ],
  );
}
