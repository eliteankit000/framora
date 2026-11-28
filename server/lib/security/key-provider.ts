import fs from 'node:fs';
import { createCipheriv, createDecipheriv } from 'node:crypto';

/** Server-only cryptographic boundary. Providers never return raw key material.
 * Implementations must authenticate AAD and reject unknown/unavailable versions.
 * Provider operations are deliberately asynchronous for remote KMS compatibility.
 */
export interface KeyProvider {
  isAvailable(): Promise<boolean>;
  getActiveKeyVersion(): Promise<string>;
  encrypt(version: string, nonce: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Promise<{ ciphertext: Uint8Array; tag: Uint8Array }>;
  decrypt(version: string, nonce: Uint8Array, ciphertext: Uint8Array, tag: Uint8Array, aad: Uint8Array): Promise<Uint8Array>;
}

export interface KeyFileStructure {
  activeVersion: string;
  keys: Record<string, string>; // version -> 64-character hex key (256-bit)
}

/**
 * Production KeyProvider: MountedSecretKeyProvider
 * Reads versioned 256-bit AES-GCM keys from a secure mounted secret file
 * (default path: /run/secrets/mfa_keys.json or env MFA_KEY_PATH).
 * Mounted strictly into the API container with permissions 0400.
 */
export class MountedSecretKeyProvider implements KeyProvider {
  private keyFilePath: string;

  constructor(filePath?: string) {
    this.keyFilePath = filePath || process.env.MFA_KEY_PATH || '/run/secrets/mfa_keys.json';
  }

  private loadKeys(): KeyFileStructure | null {
    try {
      if (!fs.existsSync(this.keyFilePath)) return null;
      const content = fs.readFileSync(this.keyFilePath, 'utf8');
      const parsed = JSON.parse(content);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.activeVersion !== 'string' ||
        !parsed.keys ||
        typeof parsed.keys !== 'object'
      ) {
        return null;
      }
      return parsed as KeyFileStructure;
    } catch {
      return null;
    }
  }

  async isAvailable(): Promise<boolean> {
    const data = this.loadKeys();
    if (!data) return false;
    const activeKey = data.keys[data.activeVersion];
    return typeof activeKey === 'string' && /^[0-9a-fA-F]{64}$/.test(activeKey);
  }

  async getActiveKeyVersion(): Promise<string> {
    const data = this.loadKeys();
    if (!data || !data.activeVersion) {
      throw new Error('MFA key provider unavailable: active version missing');
    }
    return data.activeVersion;
  }

  async encrypt(
    version: string,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    aad: Uint8Array
  ): Promise<{ ciphertext: Uint8Array; tag: Uint8Array }> {
    const data = this.loadKeys();
    const hexKey = data?.keys[version];
    if (!hexKey || !/^[0-9a-fA-F]{64}$/.test(hexKey)) {
      throw new Error(`MFA encryption failed: key version '${version}' unavailable`);
    }
    const keyBuf = Buffer.from(hexKey, 'hex');
    const cipher = createCipheriv('aes-256-gcm', keyBuf, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return { ciphertext, tag };
  }

  async decrypt(
    version: string,
    nonce: Uint8Array,
    ciphertext: Uint8Array,
    tag: Uint8Array,
    aad: Uint8Array
  ): Promise<Uint8Array> {
    const data = this.loadKeys();
    const hexKey = data?.keys[version];
    if (!hexKey || !/^[0-9a-fA-F]{64}$/.test(hexKey)) {
      throw new Error(`MFA decryption failed: key version '${version}' unavailable`);
    }
    const keyBuf = Buffer.from(hexKey, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', keyBuf, nonce, { authTagLength: 16 });
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext;
  }
}
