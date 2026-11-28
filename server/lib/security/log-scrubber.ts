/**
 * FRAMORA Secrets Hygiene & Log Scrubber
 *
 * Scans log messages, error traces, and request payloads for API keys, bearer tokens,
 * and sensitive credential fragments, replacing them with safe redaction notices.
 */

// Matches OpenAI/general secret keys (e.g. sk-..., sk-proj-...)
const SK_DASH_PATTERN = /\bsk-(?:proj-)?[a-zA-Z0-9_\-\.]{6,}\b/g;

// Matches ElevenLabs and other underscore secret keys (e.g. sk_...)
const SK_UNDERSCORE_PATTERN = /\bsk_[a-zA-Z0-9_\-\.]{8,}\b/g;

// Matches Supabase API keys (e.g. sb_..., sbp_...)
const SUPABASE_KEY_PATTERN = /\bsb[p_][a-zA-Z0-9_\-\.]{8,}\b/g;

// Matches JWT-style tokens (e.g. eyJhbGciOi... . eyJ... . ...)
const JWT_PATTERN = /\beyJ[a-zA-Z0-9_-]{4,}\.[a-zA-Z0-9_-]{4,}\.[a-zA-Z0-9_-]{4,}\b/g;

// Matches Authorization Bearer tokens
const BEARER_PATTERN = /\bBearer\s+[a-zA-Z0-9_\-\.]{4,}\b/gi;

// Matches passwords inside postgres:// and postgresql:// connection strings
const POSTGRES_URL_PATTERN = /(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/gi;

/**
 * Redacts known secret patterns from log messages or error text:
 * - OpenAI sk- and sk-proj- keys
 * - ElevenLabs sk_ keys
 * - Supabase sb_ / sbp_ keys
 * - JWT tokens
 * - Authorization Bearer tokens
 * - Passwords in postgres:// and postgresql:// URLs
 */
export function scrubSecrets(input: string): string {
  if (!input || typeof input !== 'string') return input;

  return input
    .replace(POSTGRES_URL_PATTERN, '$1[REDACTED_PASSWORD]$3')
    .replace(SK_DASH_PATTERN, '[REDACTED_API_KEY]')
    .replace(SK_UNDERSCORE_PATTERN, '[REDACTED_API_KEY]')
    .replace(SUPABASE_KEY_PATTERN, '[REDACTED_SUPABASE_KEY]')
    .replace(JWT_PATTERN, '[REDACTED_JWT_TOKEN]')
    .replace(BEARER_PATTERN, 'Bearer [REDACTED_TOKEN]');
}

/**
 * Creates a safe log wrapper that ensures console output is always scrubbed.
 */
export function createSafeLogger(prefix = '') {
  return {
    log: (...args: any[]) => {
      console.log(...args.map((a) => (typeof a === 'string' ? scrubSecrets(a) : a)));
    },
    warn: (...args: any[]) => {
      console.warn(...args.map((a) => (typeof a === 'string' ? scrubSecrets(a) : a)));
    },
    error: (...args: any[]) => {
      console.error(...args.map((a) => (typeof a === 'string' ? scrubSecrets(a) : a)));
    },
  };
}
