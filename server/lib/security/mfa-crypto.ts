import { randomBytes } from 'node:crypto';
import { TextDecoder } from 'node:util';
import type { KeyProvider } from './key-provider.ts';

/** Persistable envelope; legacy plaintext is never parsed as this format. */
export type MfaEnvelope = {
  formatVersion: 1;
  algorithm: 'AES-256-GCM';
  keyVersion: string;
  nonce: string;       // canonical unpadded base64url, 12 bytes
  ciphertext: string;  // canonical unpadded base64url
  tag: string;         // canonical unpadded base64url, 16 bytes
};

/** Deliberately identical outward error for malformed data, missing keys and bad tags. */
export class MfaCryptoError extends Error {
  constructor() { super('MFA cryptographic operation failed'); this.name = 'MfaCryptoError'; }
}

const algorithm = 'AES-256-GCM' as const;
const keyVersionPattern = /^[A-Za-z0-9._-]{1,128}$/;
const secretPattern = /^[A-Z2-7]{16,128}$/;
function aad(userId: string, version: string): Buffer {
  if (typeof userId !== 'string' || userId.length < 1 || Buffer.byteLength(userId, 'utf8') > 256) throw new MfaCryptoError();
  return Buffer.from(JSON.stringify(['vistoon', 'mfa-totp-secret', 1, algorithm, version, userId]), 'utf8');
}
function versionValid(value: unknown): value is string {
  return typeof value === 'string' && keyVersionPattern.test(value);
}
function decode(value: unknown, min: number, max: number): Buffer {
  if (typeof value !== 'string' || value.length > Math.ceil(max * 4 / 3) || !/^[A-Za-z0-9_-]+$/.test(value)) throw new MfaCryptoError();
  const b = Buffer.from(value, 'base64url');
  if (b.length < min || b.length > max || b.toString('base64url') !== value) throw new MfaCryptoError();
  return b;
}

export interface KeyUsageQuotaTracker {
  reserveEncryption(keyVersion: string, maxCount: number): Promise<number>;
}

export const MFA_NONCE_WARN_LIMIT = 2 ** 18; // 262,144
export const MFA_NONCE_HARD_LIMIT = 2 ** 20; // 1,048,576

/** No default provider and no environment-based selection. */
export class MfaCryptoService {
  private readonly usageMap = new Map<string, number>();

  constructor(
    private readonly provider?: KeyProvider,
    private readonly quotaTracker?: KeyUsageQuotaTracker,
    private readonly maxEncryptionsPerKey = MFA_NONCE_HARD_LIMIT,
  ) {}

  private async available(): Promise<KeyProvider> {
    if (!this.provider || !(await this.provider.isAvailable())) throw new MfaCryptoError();
    return this.provider;
  }

  private async reserveNonceQuota(version: string): Promise<void> {
    if (this.quotaTracker) {
      const count = await this.quotaTracker.reserveEncryption(version, this.maxEncryptionsPerKey);
      if (count > this.maxEncryptionsPerKey) throw new MfaCryptoError();
      if (count >= MFA_NONCE_WARN_LIMIT && count % 10000 === 0) {
        console.warn(`[mfa-crypto] Key version '${version}' reached ${count}/${this.maxEncryptionsPerKey} encryptions; rotate key soon.`);
      }
      return;
    }
    const next = (this.usageMap.get(version) ?? 0) + 1;
    if (next > this.maxEncryptionsPerKey) throw new MfaCryptoError();
    this.usageMap.set(version, next);
  }

  async encrypt(userId: string, secret: string): Promise<MfaEnvelope> {
    try {
      if (typeof secret !== 'string' || !secretPattern.test(secret)) throw new MfaCryptoError();
      const provider = await this.available();
      const version = await provider.getActiveKeyVersion();
      if (!versionValid(version)) throw new MfaCryptoError();
      await this.reserveNonceQuota(version);
      const additional = aad(userId, version);
      // Random 96-bit nonces require a per-key usage cap and rotation policy in production.
      const nonce = randomBytes(12);
      const result = await provider.encrypt(version, nonce, Buffer.from(secret, 'utf8'), additional);
      if (!(result.ciphertext instanceof Uint8Array) || result.ciphertext.byteLength < 1 || result.ciphertext.byteLength > 128 || !(result.tag instanceof Uint8Array) || result.tag.byteLength !== 16) throw new MfaCryptoError();
      return { formatVersion: 1, algorithm, keyVersion: version, nonce: nonce.toString('base64url'), ciphertext: Buffer.from(result.ciphertext).toString('base64url'), tag: Buffer.from(result.tag).toString('base64url') };
    } catch { throw new MfaCryptoError(); }
  }
  async decrypt(userId: string, record: unknown): Promise<string> {
    try {
      if (!record || typeof record !== 'object' || Array.isArray(record)) throw new MfaCryptoError();
      const r = record as Record<string, unknown>;
      if (Object.keys(r).sort().join(',') !== 'algorithm,ciphertext,formatVersion,keyVersion,nonce,tag' || r.formatVersion !== 1 || r.algorithm !== algorithm || !versionValid(r.keyVersion)) throw new MfaCryptoError();
      const nonce = decode(r.nonce, 12, 12), ciphertext = decode(r.ciphertext, 16, 128), tag = decode(r.tag, 16, 16);
      const additional = aad(userId, r.keyVersion);
      const provider = await this.available();
      const bytes = await provider.decrypt(r.keyVersion, nonce, ciphertext, tag, additional);
      if (!(bytes instanceof Uint8Array) || bytes.byteLength < 16 || bytes.byteLength > 128) throw new MfaCryptoError();
      const secret = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (!secretPattern.test(secret)) throw new MfaCryptoError();
      return secret;
    } catch { throw new MfaCryptoError(); }
  }
}
