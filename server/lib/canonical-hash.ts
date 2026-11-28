import crypto from 'node:crypto';

/**
 * Recursively normalizes JSON-compatible values with deterministically sorted object keys
 * so equivalent payloads always produce identical SHA-256 hashes across processes.
 */
export function canonicalizeJson(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeJson(item));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).sort();
    for (const k of keys) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = canonicalizeJson(v);
      }
    }
    return out;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(canonicalizeJson(value));
}

export function sha256Canonical(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalJsonStringify(value)).digest('hex');
}

export function sha256Hex(raw: string | Buffer): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
