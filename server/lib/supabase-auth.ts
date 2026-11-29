import { createClient, type User as SupabaseAuthUser } from '@supabase/supabase-js';

export interface SupabasePublicConfig {
  enabled: boolean;
  url: string | null;
  anonKey: string | null;
}

export interface VerifiedSupabaseIdentity {
  sub: string;
  email: string;
  emailConfirmed: boolean;
  displayName: string | null;
  provider: string | null;
}

export type SupabaseTokenVerifier = (accessToken: string) => Promise<VerifiedSupabaseIdentity>;

export class SupabaseAuthError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 401, code = 'SUPABASE_AUTH_FAILED') {
    super(message);
    this.name = 'SupabaseAuthError';
    this.status = status;
    this.code = code;
  }
}

let testTokenVerifier: SupabaseTokenVerifier | null = null;

/** Test-only hook for offline verification of Supabase exchange flows without external network calls. */
export function setSupabaseTokenVerifierForTest(verifier: SupabaseTokenVerifier | null): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setSupabaseTokenVerifierForTest may only be called when NODE_ENV=test');
  }
  testTokenVerifier = verifier;
}

function decodeJwtRoleUnsafe(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

/** Rejects secret or service-role credentials anywhere near client-exposed VITE_* or public config paths. */
export function isSecretSupabaseKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  return decodeJwtRoleUnsafe(trimmed) === 'service_role';
}

export function assertNoClientSecretExposure(env: NodeJS.ProcessEnv = process.env): string[] {
  const errors: string[] = [];
  const forbiddenVars = [
    'VITE_SUPABASE_SERVICE_ROLE_KEY',
    'VITE_SUPABASE_SECRET_KEY',
    'VITE_SUPABASE_JWT_SECRET',
  ];
  for (const name of forbiddenVars) {
    if (env[name] && env[name]!.trim() !== '') {
      errors.push(`${name}: Supabase secret/service-role keys must NEVER use a VITE_ client prefix`);
    }
  }
  const publicCandidate = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '';
  if (publicCandidate && isSecretSupabaseKey(publicCandidate)) {
    errors.push('VITE_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY must NOT contain a secret or service_role key');
  }
  return errors;
}

export function getSupabasePublicConfig(env: NodeJS.ProcessEnv = process.env): SupabasePublicConfig {
  const rawUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const rawAnonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

  if (!rawUrl || !rawAnonKey) {
    return { enabled: false, url: null, anonKey: null };
  }
  if (isSecretSupabaseKey(rawAnonKey)) {
    return { enabled: false, url: null, anonKey: null };
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { enabled: false, url: null, anonKey: null };
    }
    return {
      enabled: true,
      url: `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`,
      anonKey: rawAnonKey,
    };
  } catch {
    return { enabled: false, url: null, anonKey: null };
  }
}

function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
  return cleaned.length >= 2 ? cleaned : null;
}

function normalizeVerifiedUser(user: SupabaseAuthUser): VerifiedSupabaseIdentity {
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (!user.id || !email) {
    throw new SupabaseAuthError('Verified Supabase account is missing email identity', 401, 'SUPABASE_INVALID_USER');
  }
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const emailConfirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  return {
    sub: user.id,
    email,
    emailConfirmed,
    displayName: sanitizeDisplayName(metadata.display_name ?? metadata.full_name ?? metadata.name),
    provider: typeof appMeta.provider === 'string' ? appMeta.provider : null,
  };
}

/**
 * Verifies a Supabase Auth access token server-side against Supabase Auth (`getUser`).
 * Never trusts unsigned JWT payload claims or client-supplied user metadata for privileges.
 */
export async function verifySupabaseAccessToken(accessToken: string): Promise<VerifiedSupabaseIdentity> {
  const token = accessToken.trim();
  if (!token || token.length < 20) {
    throw new SupabaseAuthError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }

  if (testTokenVerifier && process.env.NODE_ENV === 'test') {
    return testTokenVerifier(token);
  }

  const cfg = getSupabasePublicConfig();
  if (!cfg.enabled || !cfg.url || !cfg.anonKey) {
    throw new SupabaseAuthError('Supabase authentication is not configured on this server', 503, 'SUPABASE_NOT_CONFIGURED');
  }

  // Per-request stateless client (no cross-request session sharing)
  const supabase = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw new SupabaseAuthError('Invalid or expired authentication session', 401, 'INVALID_SUPABASE_SESSION');
  }
  return normalizeVerifiedUser(data.user);
}

/** Verifies current password for a Supabase-managed account during sensitive re-authentication (e.g. MFA enrollment). */
export async function verifySupabaseUserPassword(email: string, password: string): Promise<boolean> {
  const cfg = getSupabasePublicConfig();
  if (!cfg.enabled || !cfg.url || !cfg.anonKey) return false;
  const supabase = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return !error && Boolean(data?.user) && data.user?.email?.toLowerCase() === email.trim().toLowerCase();
}
