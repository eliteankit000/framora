import type { Request, Response, NextFunction } from 'express';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import type { SessionUser } from '../auth.ts';
import { buildAnalyzerCapabilityRegistry, probeReverseEngineeringEnvironment } from './capabilities.ts';

export interface ReverseEngineeringAccessResult {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: 'admin_role' | 'user_flag' | 'entitlement_table' | 'env_allowlist' | 'public_flag' | 'denied';
}

function parseAllowlistEmails(): Set<string> {
  const raw = process.env.RE_MODE_ALLOWLIST_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Authoritative server-side evaluation for Reverse Engineering Mode access.
 * Frontend visibility is never treated as a security boundary.
 */
export async function resolveReverseEngineeringAccessTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
): Promise<ReverseEngineeringAccessResult> {
  if (!user) {
    return {
      authorized: false,
      internalOnly: false,
      publicEnabled: false,
      killSwitchActive: false,
      reason: 'Authentication required',
      userRole: 'anonymous',
      entitlementSource: 'denied',
    };
  }

  const settingRows = await tx.all<{ key: string; value: string }>(
    `SELECT key, value FROM settings WHERE key IN ('re_mode_internal_only', 're_mode_public_enabled', 're_mode_kill_switch')`,
  );
  const settingsMap = new Map(settingRows.map((r) => [r.key, r.value]));

  const killSwitchActive = settingsMap.get('re_mode_kill_switch') === 'true';
  const publicEnabled = settingsMap.get('re_mode_public_enabled') !== 'false';
  const internalOnly = settingsMap.get('re_mode_internal_only') === 'true';

  if (killSwitchActive) {
    return {
      authorized: false,
      internalOnly,
      publicEnabled: false,
      killSwitchActive: true,
      reason: 'Reverse Engineering Mode is temporarily disabled by platform operations.',
      userRole: user.role,
      entitlementSource: 'denied',
    };
  }

  const userRow = await tx.get<{ reverse_engineering_mode_enabled: boolean | number; internal_tester: boolean | number; role: string }>(
    `SELECT reverse_engineering_mode_enabled, internal_tester, role FROM users WHERE id = ?`,
    [user.id],
  );
  const entitlementRow = await tx.get<{ enabled: boolean | number }>(
    `SELECT enabled FROM cm_feature_entitlements WHERE user_id = ? AND feature_key = 'reverse_engineering_mode'`,
    [user.id],
  );

  const isAdmin = (userRow?.role || user.role) === 'admin';
  const allowlisted = parseAllowlistEmails().has(String(user.email || '').toLowerCase());
  const hasUserFlag = Boolean(userRow?.reverse_engineering_mode_enabled);
  const hasEntitlement = Boolean(entitlementRow?.enabled);

  if (isAdmin) {
    return {
      authorized: true,
      internalOnly,
      publicEnabled,
      killSwitchActive: false,
      reason: 'Authorized admin account',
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
      reason: 'Authorized Reverse Engineering testing entitlement',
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
      reason: 'Authorized Reverse Engineering user access flag',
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
      reason: 'Authorized via environment allowlist',
      userRole: userRow?.role || user.role,
      entitlementSource: 'env_allowlist',
    };
  }

  if (publicEnabled && !internalOnly) {
    return {
      authorized: true,
      internalOnly: false,
      publicEnabled: true,
      killSwitchActive: false,
      reason: 'Reverse Engineering private style lab enabled',
      userRole: userRow?.role || user.role,
      entitlementSource: 'public_flag',
    };
  }

  return {
    authorized: false,
    internalOnly,
    publicEnabled,
    killSwitchActive: false,
    reason: 'Reverse Engineering Mode is currently restricted to internal beta reviewers.',
    userRole: userRow?.role || user.role,
    entitlementSource: 'denied',
  };
}

export async function getReverseEngineeringCapabilitiesTx(
  tx: TxClient,
  user: Pick<SessionUser, 'id' | 'email' | 'role'> | null | undefined,
) {
  const access = await resolveReverseEngineeringAccessTx(tx, user);
  const env = await probeReverseEngineeringEnvironment();
  const registry = buildAnalyzerCapabilityRegistry(env);
  return {
    ...access,
    environment: {
      ffmpegAvailable: env.ffmpegAvailable,
      pythonAvailable: env.pythonAvailable,
      dockerAvailable: env.dockerAvailable,
      cloudRenderConfigured: env.cloudRenderConfigured,
      openaiConfigured: env.openaiConfigured,
      anthropicConfigured: env.anthropicConfigured,
      installedModules: env.pythonModules,
    },
    analyzers: registry,
  };
}

export async function requireReverseEngineeringAccess(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id ?? null;
    const access = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 're_mode_gate' },
      (tx) => resolveReverseEngineeringAccessTx(tx, req.user),
    );
    if (!access.authorized) {
      return res.status(403).json({
        error: access.reason,
        code: access.killSwitchActive ? 'RE_MODE_DISABLED' : 'RE_MODE_INTERNAL_ONLY',
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function setReverseEngineeringReleaseGateTx(
  tx: TxClient,
  params: {
    actorId: string;
    actorEmail: string;
    killSwitch?: boolean;
    internalOnly?: boolean;
    publicEnabled?: boolean;
    publicCatalogEnabled?: boolean;
  },
) {
  const ts = now();
  const upsertSetting = async (key: string, val: boolean) => {
    await tx.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, val ? 'true' : 'false'],
    );
  };
  if (params.killSwitch !== undefined) await upsertSetting('re_mode_kill_switch', params.killSwitch);
  if (params.internalOnly !== undefined) await upsertSetting('re_mode_internal_only', params.internalOnly);
  if (params.publicEnabled !== undefined) await upsertSetting('re_mode_public_enabled', params.publicEnabled);
  if (params.publicCatalogEnabled !== undefined) await upsertSetting('re_public_catalog_enabled', params.publicCatalogEnabled);

  await tx.run(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
     VALUES (?, ?, ?, 're.release_gate_updated', 'settings', 're_mode', ?, ?)`,
    [uid('aud'), params.actorId, params.actorEmail, JSON.stringify(params), ts],
  );
}
