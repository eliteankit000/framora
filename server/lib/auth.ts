import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, now, uid, logAudit } from '../db.ts';

const SESSION_COOKIE = 'vistoon_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

export type SessionUser = {
  id: string;
  email: string;
  display_name: string;
  role: 'user' | 'admin';
  avatar_color: string;
  plan: string;
  mfa_enabled: 0 | 1;
  email_verified: 0 | 1;
  created_at: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
      sessionId?: string;
    }
  }
}

/** scrypt password hashing (never hand-rolled crypto primitives: node's vetted KDF) */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const hash = crypto.scryptSync(password, salt, 32, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, N, r, p, saltB64, hashB64] = stored.split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(password, salt, expected.length, { N: Number(N), r: Number(r), p: Number(p) });
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

const sha = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export function createSession(userId: string, req: Request, mfaPassed: boolean, securityEpoch?: number): string {
  const token = crypto.randomBytes(32).toString('base64url');
  const id = uid('sess');
  const ts = now();
  const epoch = securityEpoch ?? ((db.prepare('SELECT security_epoch FROM users WHERE id = ?').get(userId) as { security_epoch?: number } | undefined)?.security_epoch ?? 1);
  db.prepare(
    `INSERT INTO sessions (id,user_id,token_hash,user_agent,ip,mfa_passed,security_epoch,created_at,last_seen_at,expires_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, userId, sha(token), (req.headers['user-agent'] ?? '').slice(0, 250), req.ip ?? '', mfaPassed ? 1 : 0, epoch, ts, ts,
    new Date(Date.now() + SESSION_TTL_MS).toISOString());
  return token;
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function revokeSession(sessionId: string) {
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').run(now(), sessionId);
}

/** Attaches req.user when a valid session cookie is present. */
export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.mfa_passed, s.expires_at, s.revoked_at, s.security_epoch AS session_security_epoch,
              u.id, u.email, u.display_name, u.role, u.avatar_color, u.plan, u.mfa_enabled, u.email_verified,
              u.status AS user_status, u.security_epoch AS user_security_epoch, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    )
    .get(sha(token)) as (SessionUser & {
      session_id: string;
      mfa_passed: number;
      expires_at: string;
      revoked_at: string | null;
      user_status: string;
      session_security_epoch: number;
      user_security_epoch: number;
    }) | undefined;
  if (!row) return next();
  if (row.revoked_at || new Date(row.expires_at) < new Date()) return next();
  if (row.user_status !== 'active') return next();
  if (row.session_security_epoch !== row.user_security_epoch) return next();
  // Admin accounts must have passed MFA in this session.
  if (row.role === 'admin' && (!row.mfa_passed || !row.mfa_enabled)) return next();
  req.user = {
    id: row.id, email: row.email, display_name: row.display_name, role: row.role,
    avatar_color: row.avatar_color, plan: row.plan, mfa_enabled: row.mfa_enabled,
    email_verified: row.email_verified, created_at: row.created_at,
  };
  req.sessionId = row.session_id;
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(now(), row.session_id);
  return next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  return next();
}

export function requireVerifiedEmail(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const enforce = process.env.NODE_ENV === 'production' || process.env.ENFORCE_EMAIL_VERIFICATION === 'true';
  if (enforce && !req.user.email_verified) {
    return res.status(403).json({
      error: 'Verify your email address before performing this action',
      code: 'EMAIL_VERIFICATION_REQUIRED',
    });
  }
  return next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  if (req.user.role !== 'admin') {
    logAudit(req.user.id, req.user.email, 'authorization.denied', 'admin', req.path, { role: req.user.role });
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  return next();
}

/**
 * Tenant guard. Every resource lookup goes through here so that a guessed ID from
 * another account returns 404 (never 403) and never leaks existence.
 */
export function ownedOr404<T extends { user_id: string }>(row: T | undefined, userId: string): T | null {
  if (!row || row.user_id !== userId) return null;
  return row;
}

/* ------------------------------- TOTP (RFC 6238) ------------------------------- */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

export function totpCode(secret: string, timeStep = Math.floor(Date.now() / 30000)): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(timeStep / 2 ** 32), 0);
  buf.writeUInt32BE(timeStep % 2 ** 32, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpWithStep(secret: string, code: string): number | null {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) return null;
  const codeBuf = Buffer.from(clean, 'utf8');
  const step = Math.floor(Date.now() / 30000);
  let matchedStep: number | null = null;
  for (const drift of [-1, 0, 1]) {
    const candidate = Buffer.from(totpCode(secret, step + drift), 'utf8');
    if (candidate.length === codeBuf.length && crypto.timingSafeEqual(candidate, codeBuf)) {
      matchedStep = step + drift;
    }
  }
  return matchedStep;
}

export function verifyTotp(secret: string, code: string): boolean {
  return verifyTotpWithStep(secret, code) !== null;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(10).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return crypto.createHash('sha256').update(`framora-recovery:${normalized}`).digest('hex');
}
