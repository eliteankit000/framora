import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { db, now, uid, logAudit } from '../db.ts';
import {
  hashPassword, verifyPassword, createSession, setSessionCookie, clearSessionCookie,
  requireAuth, revokeSession, generateTotpSecret, verifyTotpWithStep,
  generateRecoveryCodes, hashRecoveryCode,
} from '../lib/auth.ts';
import { MountedSecretKeyProvider } from '../lib/security/key-provider.ts';
import { MfaCryptoService, MfaCryptoError, type KeyUsageQuotaTracker } from '../lib/security/mfa-crypto.ts';
import {
  getSupabasePublicConfig,
  verifySupabaseAccessToken,
  verifySupabaseUserPassword,
  SupabaseAuthError,
} from '../lib/supabase-auth.ts';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email().max(200);
const passwordSchema = z.string().min(10, 'Use at least 10 characters').max(200);
const USER_PUBLIC_COLS = 'id, email, display_name, role, avatar_color, plan, mfa_enabled, email_verified, auth_provider, status, security_epoch, created_at';

const dbQuotaTracker: KeyUsageQuotaTracker = {
  async reserveEncryption(keyVersion: string, maxCount: number): Promise<number> {
    const row = db.prepare(
      `INSERT INTO mfa_key_usage (key_version, encryption_count, updated_at)
       VALUES (?, 1, NOW())
       ON CONFLICT (key_version) DO UPDATE
         SET encryption_count = mfa_key_usage.encryption_count + 1,
             updated_at = NOW()
       WHERE mfa_key_usage.encryption_count < ?
       RETURNING encryption_count`,
    ).get(keyVersion, maxCount) as { encryption_count: number | string } | undefined;
    if (!row) throw new MfaCryptoError();
    return Number(row.encryption_count);
  },
};

function getMfaCrypto(): MfaCryptoService {
  return new MfaCryptoService(new MountedSecretKeyProvider(), dbQuotaTracker);
}

function hashPurposeToken(purpose: 'email_verify' | 'password_reset' | 'admin_break_glass', rawToken: string): string {
  return crypto.createHash('sha256').update(`framora-token:${purpose}:${rawToken}`).digest('hex');
}

function parseEnvelope(raw: unknown): unknown {
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return raw;
}

function publicUser(u: any) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    role: u.role,
    avatarColor: u.avatar_color,
    plan: u.plan,
    mfaEnabled: Boolean(u.mfa_enabled),
    emailVerified: Boolean(u.email_verified),
    authProvider: u.auth_provider === 'supabase' ? 'supabase' : 'local',
    createdAt: u.created_at,
  };
}

async function verifyUserReauthPassword(
  user: { email: string; auth_provider?: string | null; password_hash: string } | undefined,
  password: string,
): Promise<boolean> {
  if (!user) return false;
  if (user.auth_provider === 'supabase') {
    return verifySupabaseUserPassword(user.email, password);
  }
  return verifyPassword(password, user.password_hash);
}

function fallbackDisplayName(email: string): string {
  const localPart = email.split('@')[0]?.replace(/[^a-zA-Z0-9._-\s]/g, ' ').trim() || 'Creator';
  const cleaned = localPart.slice(0, 60).trim();
  return cleaned.length >= 2 ? cleaned : 'Creator';
}

async function issueAuthenticatedSessionForUser(
  user: any,
  req: Request,
  res: Response,
  opts: { email: string; mfaCode?: string; recoveryCode?: string; statusCode?: number; auditExtra?: Record<string, unknown> },
) {
  if (user.status !== 'active') return res.status(403).json({ error: 'This account is suspended' });

  if (user.role === 'admin' && !user.mfa_enabled) {
    return res.status(403).json({
      error: 'Admin MFA is not enrolled. Enroll an authenticator before signing in.',
      mfaRequired: true,
      mfaEnrollmentRequired: true,
    });
  }

  let sessionToken = '';

  if (user.mfa_enabled) {
    if (opts.mfaCode && /^\d{6}$/.test(opts.mfaCode)) {
      const cred = db.prepare(
        `SELECT id, encrypted_secret FROM mfa_credentials WHERE user_id = ? AND state = 'active'`,
      ).get(user.id) as { id: string; encrypted_secret: unknown } | undefined;

      if (!cred) {
        logAudit(user.id, opts.email, 'auth.mfa_failed', 'user', user.id, { reason: 'no_active_credential' });
        return res.status(401).json({ error: 'That code is not valid. Codes rotate every 30 seconds.', mfaRequired: true });
      }

      let secret: string;
      try {
        secret = await getMfaCrypto().decrypt(user.id, parseEnvelope(cred.encrypted_secret));
      } catch (err) {
        logAudit(user.id, opts.email, 'auth.mfa_decrypt_failed', 'user', user.id, {
          errorType: err instanceof MfaCryptoError ? 'MfaCryptoError' : 'Unknown',
        });
        return res.status(401).json({ error: 'That code is not valid. Codes rotate every 30 seconds.', mfaRequired: true });
      }

      const matchedStep = verifyTotpWithStep(secret, opts.mfaCode);
      if (matchedStep === null) {
        logAudit(user.id, opts.email, 'auth.mfa_failed');
        return res.status(401).json({ error: 'That code is not valid. Codes rotate every 30 seconds.', mfaRequired: true });
      }

      try {
        sessionToken = db.transaction(() => {
          const freshUser = db.prepare(
            `SELECT status, mfa_enabled, security_epoch FROM users WHERE id = ?`,
          ).get(user.id) as { status: string; mfa_enabled: boolean | number; security_epoch: number } | undefined;
          if (!freshUser || freshUser.status !== 'active' || !freshUser.mfa_enabled) {
            throw new Error('ACCOUNT_STATE_CHANGED');
          }

          const cas = db.prepare(
            `UPDATE mfa_credentials
             SET last_accepted_step = ?
             WHERE id = ? AND user_id = ? AND state = 'active'
               AND (last_accepted_step IS NULL OR last_accepted_step < ?)`,
          ).run(matchedStep, cred.id, user.id, matchedStep);

          if (cas.changes !== 1) {
            throw new Error('TOTP_REPLAY_OR_CONFLICT');
          }

          db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now(), user.id);
          const tok = createSession(user.id, req, true, freshUser.security_epoch);
          logAudit(user.id, opts.email, 'auth.signin', 'user', user.id, { mfaMethod: 'totp', ...opts.auditExtra });
          return tok;
        })();
      } catch (err: any) {
        if (err?.message === 'TOTP_REPLAY_OR_CONFLICT') {
          logAudit(user.id, opts.email, 'auth.mfa_replay_blocked', 'user', user.id);
          return res.status(401).json({ error: 'That code has already been used. Wait for the next code.', mfaRequired: true });
        }
        return res.status(401).json({ error: 'Authentication failed', mfaRequired: true });
      }
    } else if (opts.recoveryCode && opts.recoveryCode.length >= 8 && opts.recoveryCode.length <= 64) {
      const codeHash = hashRecoveryCode(opts.recoveryCode);
      try {
        sessionToken = db.transaction(() => {
          const freshUser = db.prepare(
            `SELECT status, mfa_enabled, security_epoch FROM users WHERE id = ?`,
          ).get(user.id) as { status: string; mfa_enabled: boolean | number; security_epoch: number } | undefined;
          if (!freshUser || freshUser.status !== 'active' || !freshUser.mfa_enabled) {
            throw new Error('ACCOUNT_STATE_CHANGED');
          }

          const rec = db.prepare(
            `SELECT id FROM mfa_recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL LIMIT 1`,
          ).get(user.id, codeHash) as { id: string } | undefined;
          if (!rec) throw new Error('INVALID_RECOVERY_CODE');

          const cas = db.prepare(
            `UPDATE mfa_recovery_codes SET used_at = ? WHERE id = ? AND user_id = ? AND used_at IS NULL`,
          ).run(now(), rec.id, user.id);
          if (cas.changes !== 1) throw new Error('INVALID_RECOVERY_CODE');

          db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now(), user.id);
          const tok = createSession(user.id, req, true, freshUser.security_epoch);
          logAudit(user.id, opts.email, 'auth.mfa_recovery_code_used', 'user', user.id);
          logAudit(user.id, opts.email, 'auth.signin', 'user', user.id, { mfaMethod: 'recovery_code', ...opts.auditExtra });
          return tok;
        })();
      } catch {
        logAudit(user.id, opts.email, 'auth.mfa_recovery_failed', 'user', user.id);
        return res.status(401).json({ error: 'Invalid recovery code', mfaRequired: true });
      }
    } else {
      return res.status(401).json({ error: 'Enter the 6-digit code from your authenticator', mfaRequired: true });
    }
  } else {
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now(), user.id);
    sessionToken = createSession(user.id, req, true, user.security_epoch ?? 1);
    logAudit(user.id, opts.email, 'auth.signin', 'user', user.id, opts.auditExtra);
  }

  setSessionCookie(res, sessionToken);
  return res.status(opts.statusCode ?? 200).json({ user: publicUser(user) });
}

authRouter.get('/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = getSupabasePublicConfig();
  return res.json({
    supabase: {
      enabled: cfg.enabled,
      url: cfg.url,
      anonKey: cfg.anonKey,
    },
    requireEmailVerificationOnSignup: process.env.REQUIRE_EMAIL_VERIFICATION_ON_SIGNUP === 'true',
  });
});

authRouter.post('/signup', (req, res) => {
  const parsed = z.object({ email: emailSchema, password: passwordSchema, displayName: z.string().trim().min(2).max(60) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
  const { email, password, displayName } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    return res.status(400).json({ error: 'Unable to complete registration. If you already have an account, sign in or reset your password.' });
  }

  const id = uid('usr');
  const ts = now();
  const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION_ON_SIGNUP === 'true';

  db.prepare(
    `INSERT INTO users (id,email,password_hash,display_name,role,avatar_color,email_verified,auth_provider,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, email, hashPassword(password), displayName, 'user', '#6244C5', 0, 'local', ts, ts);
  logAudit(id, email, requireVerification ? 'auth.signup_pending_verification' : 'auth.signup', 'user', id);

  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(id) as any;

  if (requireVerification) {
    if (process.env.EMAIL_PROVIDER) {
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = hashPurposeToken('email_verify', rawToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
      db.prepare(
        `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
         VALUES (?, ?, 'email_verify', ?, ?, ?)`,
      ).run(uid('tok'), id, tokenHash, expiresAt, ts);
    }
    return res.status(201).json({ user: publicUser(user), emailVerificationRequired: true });
  }

  const token = createSession(id, req, true, 1);
  setSessionCookie(res, token);
  return res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/signin', async (req, res) => {
  const parsed = z.object({
    email: emailSchema,
    password: z.string().min(1).max(200),
    mfaCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter your email and password' });
  const { email, password, mfaCode, recoveryCode } = parsed.data;
  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS}, password_hash FROM users WHERE LOWER(email) = ?`).get(email) as any;

  // Constant-ish response: never reveal whether the account exists.
  if (!user || !verifyPassword(password, user.password_hash)) {
    logAudit(user?.id ?? null, email, 'auth.signin_failed');
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  return issueAuthenticatedSessionForUser(user, req, res, { email, mfaCode, recoveryCode });
});

authRouter.post('/supabase/exchange', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    accessToken: z.string().min(20).max(8192),
    displayName: z.string().trim().min(2).max(60).optional(),
    flow: z.enum(['signup', 'signin', 'verify']).optional(),
    mfaCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid Supabase access token is required' });
  }

  let identity;
  try {
    identity = await verifySupabaseAccessToken(parsed.data.accessToken);
  } catch (err: any) {
    if (err instanceof SupabaseAuthError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return res.status(401).json({ error: 'Invalid or expired authentication session' });
  }

  let isNewUser = false;
  let justVerifiedEmail = false;
  let userRow: any;
  const ts = now();

  try {
    userRow = db.transaction(() => {
      let existing = db.prepare(`SELECT ${USER_PUBLIC_COLS}, supabase_uid FROM users WHERE supabase_uid = ?`).get(identity.sub) as any;

      if (existing) {
        if (identity.emailConfirmed && existing.email !== identity.email) {
          const emailOwner = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(identity.email, existing.id);
          if (!emailOwner) {
            db.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?').run(identity.email, ts, existing.id);
          }
        }
        if (identity.emailConfirmed && !existing.email_verified) {
          db.prepare('UPDATE users SET email_verified = TRUE, updated_at = ? WHERE id = ?').run(ts, existing.id);
          justVerifiedEmail = true;
        }
        return db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(existing.id) as any;
      }

      const byEmail = db.prepare(`SELECT ${USER_PUBLIC_COLS}, supabase_uid FROM users WHERE LOWER(email) = ?`).get(identity.email) as any;
      if (byEmail) {
        if (byEmail.supabase_uid && byEmail.supabase_uid !== identity.sub) {
          throw new SupabaseAuthError('Account identity conflict. Contact support.', 409, 'IDENTITY_CONFLICT');
        }
        // Prevent pre-hijacking: never link a verified local account with an unconfirmed Supabase identity.
        if (!identity.emailConfirmed) {
          throw new SupabaseAuthError(
            'Verify your email address before signing in.',
            403,
            'EMAIL_VERIFICATION_REQUIRED',
          );
        }
        const wasVerified = Boolean(byEmail.email_verified);
        db.prepare(
          `UPDATE users
           SET supabase_uid = ?, auth_provider = 'supabase', email_verified = TRUE, updated_at = ?
           WHERE id = ?`,
        ).run(identity.sub, ts, byEmail.id);
        justVerifiedEmail = !wasVerified;
        return db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(byEmail.id) as any;
      }

      isNewUser = true;
      const id = uid('usr');
      const displayName = parsed.data.displayName || identity.displayName || fallbackDisplayName(identity.email);
      const unusableLocalHash = hashPassword(`supabase-managed:${crypto.randomBytes(32).toString('hex')}`);
      db.prepare(
        `INSERT INTO users (id, email, password_hash, display_name, role, avatar_color, email_verified, supabase_uid, auth_provider, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'user', '#6244C5', ?, ?, 'supabase', ?, ?)`,
      ).run(id, identity.email, unusableLocalHash, displayName, identity.emailConfirmed ? 1 : 0, identity.sub, ts, ts);

      logAudit(
        id,
        identity.email,
        identity.emailConfirmed ? 'auth.signup' : 'auth.signup_pending_verification',
        'user',
        id,
        { provider: identity.provider ?? 'supabase' },
      );
      return db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(id) as any;
    })();
  } catch (err: any) {
    if (err instanceof SupabaseAuthError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
        ...(err.code === 'EMAIL_VERIFICATION_REQUIRED' ? { emailVerificationRequired: true, email: identity.email } : {}),
      });
    }
    throw err;
  }

  if (justVerifiedEmail || (parsed.data.flow === 'verify' && identity.emailConfirmed)) {
    logAudit(userRow.id, userRow.email, 'auth.email_verified', 'user', userRow.id, { provider: 'supabase' });
  }

  if (!identity.emailConfirmed && process.env.ALLOW_UNCONFIRMED_SUPABASE_SESSION !== 'true') {
    return res.status(403).json({
      error: 'Verify your email address before accessing your workspace.',
      code: 'EMAIL_VERIFICATION_REQUIRED',
      emailVerificationRequired: true,
      email: userRow.email,
    });
  }

  return issueAuthenticatedSessionForUser(userRow, req, res, {
    email: userRow.email,
    mfaCode: parsed.data.mfaCode,
    recoveryCode: parsed.data.recoveryCode,
    statusCode: isNewUser ? 201 : 200,
    auditExtra: { provider: identity.provider ?? 'supabase' },
  });
});

authRouter.post('/supabase/password-updated', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    accessToken: z.string().min(20).max(8192),
    keepCurrentSession: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid Supabase access token is required' });

  let identity;
  try {
    identity = await verifySupabaseAccessToken(parsed.data.accessToken);
  } catch (err: any) {
    if (err instanceof SupabaseAuthError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return res.status(401).json({ error: 'Invalid or expired authentication session' });
  }

  const user = identity.emailConfirmed
    ? (db.prepare(`SELECT id, email FROM users WHERE supabase_uid = ? OR LOWER(email) = ?`).get(identity.sub, identity.email) as { id: string; email: string } | undefined)
    : (db.prepare(`SELECT id, email FROM users WHERE supabase_uid = ?`).get(identity.sub) as { id: string; email: string } | undefined);

  const canKeepCurrent = Boolean(parsed.data.keepCurrentSession && req.user && req.sessionId && user && req.user.id === user.id);

  if (user) {
    const ts = now();
    db.transaction(() => {
      const updatedUser = db.prepare(
        'UPDATE users SET security_epoch = security_epoch + 1, updated_at = ? WHERE id = ? RETURNING security_epoch',
      ).get(ts, user.id) as { security_epoch: number };
      if (canKeepCurrent && req.sessionId) {
        db.prepare('UPDATE sessions SET security_epoch = ? WHERE id = ?').run(updatedUser.security_epoch, req.sessionId);
        db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL').run(ts, user.id, req.sessionId);
      } else {
        db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(ts, user.id);
      }
      logAudit(user.id, user.email, canKeepCurrent ? 'auth.password_changed' : 'auth.password_reset_completed', 'user', user.id, { provider: 'supabase' });
    })();
  }
  if (!canKeepCurrent) clearSessionCookie(res);
  return res.json({ ok: true });
});

authRouter.post('/signout', (req, res) => {
  if (req.sessionId) revokeSession(req.sessionId);
  clearSessionCookie(res);
  return res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(req.user.id) as any;
  return res.json({ user: publicUser(user) });
});

authRouter.get('/sessions', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT id, user_agent, ip, created_at, last_seen_at, expires_at, revoked_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id);
  return res.json({ sessions: rows, currentSessionId: req.sessionId });
});

authRouter.post('/sessions/:id/revoke', requireAuth, (req, res) => {
  const row = db.prepare('SELECT id FROM sessions WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Session not found' });
  revokeSession(row.id);
  logAudit(req.user!.id, req.user!.email, 'auth.session_revoked', 'session', row.id);
  return res.json({ ok: true });
});

authRouter.post('/sessions/revoke-all', requireAuth, (req, res) => {
  db.transaction(() => {
    db.prepare('UPDATE users SET security_epoch = security_epoch + 1 WHERE id = ?').run(req.user!.id);
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(now(), req.user!.id);
    logAudit(req.user!.id, req.user!.email, 'auth.sessions_revoked_all');
  })();
  clearSessionCookie(res);
  return res.json({ ok: true });
});

/** Encrypted MFA enrollment/replacement (requires fresh password reauth, plus current MFA if replacing). */
authRouter.post('/mfa/enroll', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    mfaCode: z.string().trim().regex(/^\d{6}$/).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Current password is required to enroll MFA' });
  }

  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS}, password_hash FROM users WHERE id = ?`).get(req.user!.id) as any;
  if (!(await verifyUserReauthPassword(user, parsed.data.currentPassword))) {
    logAudit(req.user!.id, req.user!.email, 'auth.mfa_enroll_reauth_failed', 'user', req.user!.id);
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  if (user.mfa_enabled) {
    if (!parsed.data.mfaCode) {
      return res.status(400).json({ error: 'Current 6-digit MFA code is required to replace authenticator' });
    }
    const activeCred = db.prepare(
      `SELECT id, encrypted_secret FROM mfa_credentials WHERE user_id = ? AND state = 'active'`,
    ).get(user.id) as { id: string; encrypted_secret: unknown } | undefined;
    if (!activeCred) {
      return res.status(503).json({ error: 'MFA service is currently unavailable' });
    }
    let activeSecret: string;
    try {
      activeSecret = await getMfaCrypto().decrypt(user.id, parseEnvelope(activeCred.encrypted_secret));
    } catch {
      return res.status(503).json({ error: 'MFA service is currently unavailable' });
    }
    const matchedStep = verifyTotpWithStep(activeSecret, parsed.data.mfaCode);
    if (matchedStep === null) {
      logAudit(user.id, user.email, 'auth.mfa_replace_failed', 'user', user.id);
      return res.status(401).json({ error: 'Current MFA code is invalid' });
    }
    const cas = db.prepare(
      `UPDATE mfa_credentials
       SET last_accepted_step = ?
       WHERE id = ? AND user_id = ? AND state = 'active'
         AND (last_accepted_step IS NULL OR last_accepted_step < ?)`,
    ).run(matchedStep, activeCred.id, user.id, matchedStep);
    if (cas.changes !== 1) {
      return res.status(401).json({ error: 'Current MFA code has already been used. Wait for the next code.' });
    }
  }

  const secret = generateTotpSecret();
  let envelope: unknown;
  try {
    envelope = await getMfaCrypto().encrypt(user.id, secret);
  } catch {
    return res.status(503).json({ error: 'MFA encryption service is unavailable' });
  }

  const credId = uid('mfa');
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  db.transaction(() => {
    db.prepare(`UPDATE mfa_credentials SET state = 'revoked', revoked_at = ? WHERE user_id = ? AND state = 'pending'`)
      .run(now(), user.id);
    db.prepare(
      `INSERT INTO mfa_credentials (id, user_id, state, encrypted_secret, expires_at, created_at)
       VALUES (?, ?, 'pending', ?, ?, ?)`,
    ).run(credId, user.id, JSON.stringify(envelope), expiresAt, now());
    logAudit(user.id, user.email, 'auth.mfa_enroll_started', 'mfa_credential', credId);
  })();

  const label = encodeURIComponent(`FRAMORA:${user.email}`);
  return res.json({
    secret,
    otpauth: `otpauth://totp/${label}?secret=${secret}&issuer=FRAMORA&digits=6&period=30`,
    expiresAt,
  });
});

authRouter.post('/mfa/confirm', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const code = z.string().trim().regex(/^\d{6}$/).safeParse(req.body?.code);
  if (!code.success) return res.status(400).json({ error: 'Enter the 6-digit code' });

  const pending = db.prepare(
    `SELECT id, encrypted_secret, expires_at
     FROM mfa_credentials
     WHERE user_id = ? AND state = 'pending'
     ORDER BY created_at DESC LIMIT 1`,
  ).get(req.user!.id) as { id: string; encrypted_secret: unknown; expires_at: string } | undefined;

  if (!pending || new Date(pending.expires_at) < new Date()) {
    return res.status(400).json({ error: 'Enrollment expired or not started. Start enrollment again.' });
  }

  let secret: string;
  try {
    secret = await getMfaCrypto().decrypt(req.user!.id, parseEnvelope(pending.encrypted_secret));
  } catch {
    return res.status(503).json({ error: 'MFA encryption service is unavailable' });
  }

  const matchedStep = verifyTotpWithStep(secret, code.data);
  if (matchedStep === null) {
    logAudit(req.user!.id, req.user!.email, 'auth.mfa_confirm_failed', 'mfa_credential', pending.id);
    return res.status(400).json({ error: 'Code did not match. Try the next one.' });
  }

  const recoveryCodes = generateRecoveryCodes(8);
  const ts = now();

  try {
    db.transaction(() => {
      const wasEnabled = Boolean(
        (db.prepare('SELECT mfa_enabled FROM users WHERE id = ?').get(req.user!.id) as any)?.mfa_enabled,
      );
      db.prepare(`UPDATE mfa_credentials SET state = 'revoked', revoked_at = ? WHERE user_id = ? AND state = 'active'`)
        .run(ts, req.user!.id);

      const activate = db.prepare(
        `UPDATE mfa_credentials
         SET state = 'active', last_accepted_step = ?, activated_at = ?
         WHERE id = ? AND user_id = ? AND state = 'pending'`,
      ).run(matchedStep, ts, pending.id, req.user!.id);
      if (activate.changes !== 1) throw new Error('ENROLLMENT_STATE_CONFLICT');

      const updatedUser = db.prepare(
        `UPDATE users
         SET mfa_enabled = TRUE, security_epoch = security_epoch + 1
         WHERE id = ?
         RETURNING security_epoch`,
      ).get(req.user!.id) as { security_epoch: number };

      if (req.sessionId) {
        db.prepare(`UPDATE sessions SET security_epoch = ?, mfa_passed = TRUE WHERE id = ?`)
          .run(updatedUser.security_epoch, req.sessionId);
        db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL`)
          .run(ts, req.user!.id, req.sessionId);
      }

      db.prepare(`DELETE FROM mfa_recovery_codes WHERE user_id = ?`).run(req.user!.id);
      for (const rc of recoveryCodes) {
        db.prepare(`INSERT INTO mfa_recovery_codes (id, user_id, code_hash, created_at) VALUES (?, ?, ?, ?)`)
          .run(uid('mrec'), req.user!.id, hashRecoveryCode(rc), ts);
      }

      logAudit(req.user!.id, req.user!.email, wasEnabled ? 'auth.mfa_replaced' : 'auth.mfa_enrolled', 'user', req.user!.id);
    })();
  } catch {
    return res.status(409).json({ error: 'Enrollment state changed. Please start enrollment again.' });
  }

  return res.json({ ok: true, recoveryCodes });
});

authRouter.post('/mfa/disable', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.user!.role === 'admin') {
    return res.status(403).json({ error: 'Administrators cannot disable MFA' });
  }

  const parsed = z.object({
    currentPassword: z.string().min(1),
    mfaCode: z.string().trim().regex(/^\d{6}$/).optional(),
    recoveryCode: z.string().trim().min(8).max(64).optional(),
  }).safeParse(req.body);
  if (!parsed.success || (!parsed.data.mfaCode && !parsed.data.recoveryCode)) {
    return res.status(400).json({ error: 'Current password and MFA or recovery code are required' });
  }

  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS}, password_hash FROM users WHERE id = ?`).get(req.user!.id) as any;
  if (!(await verifyUserReauthPassword(user, parsed.data.currentPassword))) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  if (!user.mfa_enabled) {
    return res.status(400).json({ error: 'MFA is not enabled' });
  }

  let matchedStep: number | null = null;
  let activeCredId: string | null = null;
  let matchedRecoveryId: string | null = null;

  if (parsed.data.mfaCode) {
    const activeCred = db.prepare(
      `SELECT id, encrypted_secret FROM mfa_credentials WHERE user_id = ? AND state = 'active'`,
    ).get(user.id) as { id: string; encrypted_secret: unknown } | undefined;
    if (!activeCred) return res.status(401).json({ error: 'Invalid MFA code' });
    let secret: string;
    try {
      secret = await getMfaCrypto().decrypt(user.id, parseEnvelope(activeCred.encrypted_secret));
    } catch {
      return res.status(503).json({ error: 'MFA encryption service is unavailable' });
    }
    matchedStep = verifyTotpWithStep(secret, parsed.data.mfaCode);
    if (matchedStep === null) return res.status(401).json({ error: 'Invalid MFA code' });
    activeCredId = activeCred.id;
  } else if (parsed.data.recoveryCode) {
    const codeHash = hashRecoveryCode(parsed.data.recoveryCode);
    const rec = db.prepare(
      `SELECT id FROM mfa_recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL LIMIT 1`,
    ).get(user.id, codeHash) as { id: string } | undefined;
    if (!rec) return res.status(401).json({ error: 'Invalid recovery code' });
    matchedRecoveryId = rec.id;
  }

  const ts = now();
  try {
    db.transaction(() => {
      if (activeCredId && matchedStep !== null) {
        const cas = db.prepare(
          `UPDATE mfa_credentials
           SET last_accepted_step = ?
           WHERE id = ? AND user_id = ? AND state = 'active'
             AND (last_accepted_step IS NULL OR last_accepted_step < ?)`,
        ).run(matchedStep, activeCredId, user.id, matchedStep);
        if (cas.changes !== 1) throw new Error('REPLAY');
      } else if (matchedRecoveryId) {
        const cas = db.prepare(
          `UPDATE mfa_recovery_codes SET used_at = ? WHERE id = ? AND user_id = ? AND used_at IS NULL`,
        ).run(ts, matchedRecoveryId, user.id);
        if (cas.changes !== 1) throw new Error('REPLAY');
      }

      db.prepare(`UPDATE mfa_credentials SET state = 'revoked', revoked_at = ? WHERE user_id = ? AND state IN ('active', 'pending')`)
        .run(ts, user.id);
      db.prepare(`DELETE FROM mfa_recovery_codes WHERE user_id = ?`).run(user.id);

      const updatedUser = db.prepare(
        `UPDATE users SET mfa_enabled = FALSE, security_epoch = security_epoch + 1 WHERE id = ? RETURNING security_epoch`,
      ).get(user.id) as { security_epoch: number };

      if (req.sessionId) {
        db.prepare(`UPDATE sessions SET security_epoch = ? WHERE id = ?`).run(updatedUser.security_epoch, req.sessionId);
        db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL`)
          .run(ts, user.id, req.sessionId);
      }

      logAudit(user.id, user.email, 'auth.mfa_disabled', 'user', user.id);
    })();
  } catch {
    return res.status(401).json({ error: 'Verification code already used or invalid' });
  }

  return res.json({ ok: true });
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const parsed = z.object({ displayName: z.string().trim().min(2).max(60).optional(), avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid profile values' });
  if (parsed.data.displayName) db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(parsed.data.displayName, req.user!.id);
  if (parsed.data.avatarColor) db.prepare('UPDATE users SET avatar_color = ? WHERE id = ?').run(parsed.data.avatarColor, req.user!.id);
  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS} FROM users WHERE id = ?`).get(req.user!.id) as any;
  return res.json({ user: publicUser(user) });
});

authRouter.post('/password', requireAuth, async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password' });
  const user = db.prepare(`SELECT ${USER_PUBLIC_COLS}, password_hash FROM users WHERE id = ?`).get(req.user!.id) as any;
  if (!user) return res.status(401).json({ error: 'Not authenticated' });
  if (user.auth_provider === 'supabase') {
    return res.status(400).json({ error: 'Password changes for Supabase-authenticated accounts must be submitted via Supabase Auth.' });
  }
  if (!verifyPassword(parsed.data.currentPassword, user.password_hash)) return res.status(401).json({ error: 'Current password is incorrect' });

  db.transaction(() => {
    const updatedUser = db.prepare(
      'UPDATE users SET password_hash = ?, security_epoch = security_epoch + 1 WHERE id = ? RETURNING security_epoch',
    ).get(hashPassword(parsed.data.newPassword), user.id) as { security_epoch: number };
    if (req.sessionId) {
      db.prepare('UPDATE sessions SET security_epoch = ? WHERE id = ?').run(updatedUser.security_epoch, req.sessionId);
    }
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ?').run(now(), user.id, req.sessionId ?? '');
    logAudit(user.id, user.email, 'auth.password_changed', 'user', user.id);
  })();
  return res.json({ ok: true });
});

/* ---------------- Email verification, password reset & break-glass admin recovery ---------------- */

authRouter.post('/verify-email/request', requireAuth, (req, res) => {
  if (!process.env.EMAIL_PROVIDER) {
    return res.status(503).json({ error: 'Email delivery is not configured in this environment' });
  }
  const user = db.prepare('SELECT id, email, email_verified FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!user || user.email_verified) {
    return res.json({ ok: true });
  }
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashPurposeToken('email_verify', rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  db.transaction(() => {
    db.prepare(`UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'email_verify' AND used_at IS NULL`)
      .run(now(), user.id);
    db.prepare(
      `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
       VALUES (?, ?, 'email_verify', ?, ?, ?)`,
    ).run(uid('tok'), user.id, tokenHash, expiresAt, now());
    logAudit(user.id, user.email, 'auth.email_verification_requested', 'user', user.id);
  })();
  return res.json({ ok: true });
});

authRouter.post('/verify-email/confirm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({ token: z.string().min(16).max(256) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid verification token' });
  const tokenHash = hashPurposeToken('email_verify', parsed.data.token);
  const ts = now();

  try {
    db.transaction(() => {
      const row = db.prepare(
        `SELECT id, user_id, expires_at FROM auth_tokens
         WHERE token_hash = ? AND purpose = 'email_verify' AND used_at IS NULL`,
      ).get(tokenHash) as { id: string; user_id: string; expires_at: string } | undefined;
      if (!row || new Date(row.expires_at) < new Date()) throw new Error('INVALID_TOKEN');

      const cas = db.prepare(
        `UPDATE auth_tokens SET used_at = ? WHERE id = ? AND purpose = 'email_verify' AND used_at IS NULL`,
      ).run(ts, row.id);
      if (cas.changes !== 1) throw new Error('INVALID_TOKEN');

      db.prepare(`UPDATE users SET email_verified = TRUE WHERE id = ?`).run(row.user_id);
      logAudit(row.user_id, null, 'auth.email_verified', 'user', row.user_id);
    })();
  } catch {
    return res.status(400).json({ error: 'Verification link is invalid or expired' });
  }
  return res.json({ ok: true });
});

authRouter.post('/password-reset/request', (req, res) => {
  if (!process.env.EMAIL_PROVIDER) {
    return res.status(503).json({ error: 'Email delivery is not configured in this environment' });
  }
  const parsed = z.object({ email: emailSchema }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid email is required' });

  const user = db.prepare("SELECT id, email, status FROM users WHERE email = ? AND status = 'active'").get(parsed.data.email) as any;
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashPurposeToken('password_reset', rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    db.transaction(() => {
      db.prepare(`UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'password_reset' AND used_at IS NULL`)
        .run(now(), user.id);
      db.prepare(
        `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
         VALUES (?, ?, 'password_reset', ?, ?, ?)`,
      ).run(uid('tok'), user.id, tokenHash, expiresAt, now());
      logAudit(user.id, user.email, 'auth.password_reset_requested', 'user', user.id);
    })();
  }
  // Anti-enumeration: always return generic 200
  return res.json({ ok: true });
});

authRouter.post('/password-reset/confirm', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    token: z.string().min(16).max(256),
    newPassword: passwordSchema,
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
  const tokenHash = hashPurposeToken('password_reset', parsed.data.token);
  const ts = now();

  try {
    db.transaction(() => {
      const row = db.prepare(
        `SELECT id, user_id, expires_at FROM auth_tokens
         WHERE token_hash = ? AND purpose = 'password_reset' AND used_at IS NULL`,
      ).get(tokenHash) as { id: string; user_id: string; expires_at: string } | undefined;
      if (!row || new Date(row.expires_at) < new Date()) throw new Error('INVALID_TOKEN');

      const cas = db.prepare(
        `UPDATE auth_tokens SET used_at = ? WHERE id = ? AND purpose = 'password_reset' AND used_at IS NULL`,
      ).run(ts, row.id);
      if (cas.changes !== 1) throw new Error('INVALID_TOKEN');

      db.prepare(
        `UPDATE users SET password_hash = ?, security_epoch = security_epoch + 1 WHERE id = ?`,
      ).run(hashPassword(parsed.data.newPassword), row.user_id);
      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(ts, row.user_id);
      logAudit(row.user_id, null, 'auth.password_reset_completed', 'user', row.user_id);
    })();
  } catch {
    return res.status(400).json({ error: 'Password reset token is invalid or expired' });
  }
  return res.json({ ok: true });
});

authRouter.post('/admin-recovery/start', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    email: emailSchema,
    recoveryToken: z.string().min(16).max(256),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid recovery request' });

  const user = db.prepare(`SELECT id, email, role FROM users WHERE email = ? AND role = 'admin'`).get(parsed.data.email) as any;
  if (!user) return res.status(401).json({ error: 'Invalid recovery credentials' });

  const tokenHash = hashPurposeToken('admin_break_glass', parsed.data.recoveryToken);
  const tok = db.prepare(
    `SELECT id, expires_at FROM auth_tokens
     WHERE user_id = ? AND purpose = 'admin_break_glass' AND token_hash = ? AND used_at IS NULL`,
  ).get(user.id, tokenHash) as { id: string; expires_at: string } | undefined;
  if (!tok || new Date(tok.expires_at) < new Date()) {
    return res.status(401).json({ error: 'Invalid or expired recovery token' });
  }

  const secret = generateTotpSecret();
  let envelope: unknown;
  try {
    envelope = await getMfaCrypto().encrypt(user.id, secret);
  } catch {
    return res.status(503).json({ error: 'MFA encryption service is unavailable' });
  }

  const credId = uid('mfa');
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  db.transaction(() => {
    db.prepare(`UPDATE mfa_credentials SET state = 'revoked', revoked_at = ? WHERE user_id = ? AND state = 'pending'`)
      .run(now(), user.id);
    db.prepare(
      `INSERT INTO mfa_credentials (id, user_id, state, encrypted_secret, expires_at, created_at)
       VALUES (?, ?, 'pending', ?, ?, ?)`,
    ).run(credId, user.id, JSON.stringify(envelope), expiresAt, now());
    logAudit(user.id, user.email, 'admin.mfa_break_glass_enroll_started', 'mfa_credential', credId);
  })();

  const label = encodeURIComponent(`FRAMORA:${user.email}`);
  return res.json({
    secret,
    otpauth: `otpauth://totp/${label}?secret=${secret}&issuer=FRAMORA&digits=6&period=30`,
    expiresAt,
  });
});

authRouter.post('/admin-recovery/complete', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = z.object({
    email: emailSchema,
    recoveryToken: z.string().min(16).max(256),
    newPassword: passwordSchema,
    mfaCode: z.string().trim().regex(/^\d{6}$/),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid recovery input' });

  const user = db.prepare(`SELECT id, email, role FROM users WHERE email = ? AND role = 'admin'`).get(parsed.data.email) as any;
  if (!user) return res.status(401).json({ error: 'Invalid recovery credentials' });

  const tokenHash = hashPurposeToken('admin_break_glass', parsed.data.recoveryToken);
  const tok = db.prepare(
    `SELECT id, expires_at FROM auth_tokens
     WHERE user_id = ? AND purpose = 'admin_break_glass' AND token_hash = ? AND used_at IS NULL`,
  ).get(user.id, tokenHash) as { id: string; expires_at: string } | undefined;
  if (!tok || new Date(tok.expires_at) < new Date()) {
    return res.status(401).json({ error: 'Invalid or expired recovery token' });
  }

  const pending = db.prepare(
    `SELECT id, encrypted_secret, expires_at FROM mfa_credentials
     WHERE user_id = ? AND state = 'pending' ORDER BY created_at DESC LIMIT 1`,
  ).get(user.id) as { id: string; encrypted_secret: unknown; expires_at: string } | undefined;
  if (!pending || new Date(pending.expires_at) < new Date()) {
    return res.status(400).json({ error: 'Start recovery MFA enrollment first' });
  }

  let secret: string;
  try {
    secret = await getMfaCrypto().decrypt(user.id, parseEnvelope(pending.encrypted_secret));
  } catch {
    return res.status(503).json({ error: 'MFA encryption service is unavailable' });
  }

  const matchedStep = verifyTotpWithStep(secret, parsed.data.mfaCode);
  if (matchedStep === null) {
    return res.status(400).json({ error: 'MFA code did not match' });
  }

  const recoveryCodes = generateRecoveryCodes(8);
  const ts = now();

  try {
    db.transaction(() => {
      const tokCas = db.prepare(
        `UPDATE auth_tokens SET used_at = ? WHERE id = ? AND user_id = ? AND purpose = 'admin_break_glass' AND used_at IS NULL`,
      ).run(ts, tok.id, user.id);
      if (tokCas.changes !== 1) throw new Error('TOKEN_REPLAY');

      db.prepare(`UPDATE mfa_credentials SET state = 'revoked', revoked_at = ? WHERE user_id = ? AND state = 'active'`)
        .run(ts, user.id);
      const credCas = db.prepare(
        `UPDATE mfa_credentials SET state = 'active', last_accepted_step = ?, activated_at = ?
         WHERE id = ? AND user_id = ? AND state = 'pending'`,
      ).run(matchedStep, ts, pending.id, user.id);
      if (credCas.changes !== 1) throw new Error('CRED_CONFLICT');

      db.prepare(
        `UPDATE users
         SET password_hash = ?, status = 'active', mfa_enabled = TRUE, security_epoch = security_epoch + 1
         WHERE id = ?`,
      ).run(hashPassword(parsed.data.newPassword), user.id);

      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`).run(ts, user.id);
      db.prepare(`DELETE FROM mfa_recovery_codes WHERE user_id = ?`).run(user.id);
      for (const rc of recoveryCodes) {
        db.prepare(`INSERT INTO mfa_recovery_codes (id, user_id, code_hash, created_at) VALUES (?, ?, ?, ?)`)
          .run(uid('mrec'), user.id, hashRecoveryCode(rc), ts);
      }

      logAudit(user.id, user.email, 'admin.mfa_break_glass_completed', 'user', user.id);
    })();
  } catch {
    return res.status(409).json({ error: 'Recovery token already used or state conflict' });
  }

  return res.json({ ok: true, recoveryCodes });
});
