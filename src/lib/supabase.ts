import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ClientSupabaseConfig {
  enabled: boolean;
  url: string | null;
  anonKey: string | null;
}

let cachedClient: SupabaseClient | null = null;
let cachedConfig: ClientSupabaseConfig | null = null;
let bootstrapPromise: Promise<ClientSupabaseConfig> | null = null;

function decodeJwtRoleUnsafe(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof parsed.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

function isForbiddenClientSecret(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  return decodeJwtRoleUnsafe(trimmed) === 'service_role';
}

function buildValidatedConfig(urlRaw?: unknown, keyRaw?: unknown): ClientSupabaseConfig {
  const url = typeof urlRaw === 'string' ? urlRaw.trim() : '';
  const anonKey = typeof keyRaw === 'string' ? keyRaw.trim() : '';
  if (!url || !anonKey) return { enabled: false, url: null, anonKey: null };
  if (isForbiddenClientSecret(anonKey)) {
    console.error('[supabase] Refusing to initialize browser client with a non-public key.');
    return { enabled: false, url: null, anonKey: null };
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { enabled: false, url: null, anonKey: null };
    }
    return { enabled: true, url: `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`, anonKey };
  } catch {
    return { enabled: false, url: null, anonKey: null };
  }
}

function resolveBuildEnvConfig(): ClientSupabaseConfig {
  const env = (import.meta as any).env ?? {};
  return buildValidatedConfig(
    env.VITE_SUPABASE_URL,
    env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
}

function createBrowserSupabaseClient(cfg: ClientSupabaseConfig): SupabaseClient | null {
  if (!cfg.enabled || !cfg.url || !cfg.anonKey) return null;
  if (cachedClient && cachedConfig?.url === cfg.url && cachedConfig?.anonKey === cfg.anonKey) {
    return cachedClient;
  }
  cachedConfig = cfg;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'framora.supabase.auth.token',
    },
  });
  return cachedClient;
}

/** Synchronous check using build-time VITE_SUPABASE_* or previously bootstrapped runtime config. */
export function getSupabaseClientSync(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const envCfg = resolveBuildEnvConfig();
  if (!envCfg.enabled) return null;
  return createBrowserSupabaseClient(envCfg);
}

export function isSupabaseConfiguredSync(): boolean {
  return Boolean(getSupabaseClientSync());
}

/**
 * Resolves Supabase client from VITE_SUPABASE_* env vars first, or falls back once to `/api/auth/config`
 * so runtime-configured deployments also initialize without rebuilding static assets.
 */
export async function ensureSupabaseClient(): Promise<{ client: SupabaseClient | null; config: ClientSupabaseConfig }> {
  const existing = getSupabaseClientSync();
  if (existing && cachedConfig) {
    return { client: existing, config: cachedConfig };
  }
  const envCfg = resolveBuildEnvConfig();
  if (envCfg.enabled) {
    const client = createBrowserSupabaseClient(envCfg);
    return { client, config: envCfg };
  }

  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const res = await fetch('/api/auth/config', { credentials: 'same-origin' });
        if (!res.ok) return { enabled: false, url: null, anonKey: null };
        const json = (await res.json()) as { supabase?: { enabled?: boolean; url?: string | null; anonKey?: string | null } };
        if (!json?.supabase?.enabled) return { enabled: false, url: null, anonKey: null };
        return buildValidatedConfig(json.supabase.url, json.supabase.anonKey);
      } catch {
        return { enabled: false, url: null, anonKey: null };
      }
    })();
  }

  const runtimeCfg = await bootstrapPromise;
  const client = createBrowserSupabaseClient(runtimeCfg);
  return { client, config: runtimeCfg };
}

export function formatSupabaseAuthError(
  err: unknown,
  context: 'signup' | 'signin' | 'resend' | 'reset' | 'verify' | 'password',
): string {
  const rawCode = typeof (err as any)?.code === 'string' ? (err as any).code.toLowerCase() : '';
  const rawMsg = typeof (err as any)?.message === 'string' ? (err as any).message : '';
  const msg = rawMsg.toLowerCase();
  const status = typeof (err as any)?.status === 'number' ? (err as any).status : 0;

  if (
    status === 429 ||
    rawCode.includes('rate_limit') ||
    msg.includes('rate limit') ||
    msg.includes('security purposes, you can only request this after')
  ) {
    return 'Too many requests in a short window. Wait a minute and try again.';
  }
  if (rawCode === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Verify your email address before signing in. Use the confirmation link sent to your inbox or request a new email below.';
  }
  if (rawCode === 'user_already_exists' || msg.includes('already registered') || msg.includes('already exists')) {
    return 'Unable to complete registration. If you already have an account, sign in or reset your password.';
  }
  if (rawCode === 'weak_password' || msg.includes('password should be') || msg.includes('known to be weak') || msg.includes('pwned')) {
    return 'Choose a stronger password (at least 10 characters, avoid common or previously exposed passwords).';
  }
  if (rawCode === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'Invalid email or password';
  }
  if (
    rawCode === 'otp_expired' ||
    rawCode === 'flow_state_expired' ||
    rawCode === 'bad_code_verifier' ||
    msg.includes('expired') ||
    msg.includes('invalid')
  ) {
    if (context === 'verify') {
      return 'Verification link is invalid or expired. Request a new verification email below.';
    }
    if (context === 'reset') {
      return 'Reset link is invalid or expired. Request a fresh password reset link.';
    }
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Unable to reach the authentication service. Check your connection and try again.';
  }
  if (context === 'signin') return 'Invalid email or password';
  return rawMsg || 'Authentication request failed. Please try again.';
}

export function isEmailNotConfirmedError(err: unknown): boolean {
  const code = typeof (err as any)?.code === 'string' ? (err as any).code.toLowerCase() : '';
  const msg = typeof (err as any)?.message === 'string' ? (err as any).message.toLowerCase() : '';
  return code === 'email_not_confirmed' || msg.includes('email not confirmed');
}
