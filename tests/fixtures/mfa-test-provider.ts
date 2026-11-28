// Disposable test provider only. Never imported by server application code.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { KeyProvider } from '../../server/lib/security/key-provider.ts';

export class TestKeyProvider implements KeyProvider {
  #keys = new Map<string, Buffer>();
  #active: string;
  constructor(versions: string[] = ['test-v1'], active = versions[0]) {
    if (process.env.NODE_ENV !== 'test' || process.env.VISTOON_TEST_ISOLATED !== '1') throw new Error('Test provider requires isolated test mode');
    for (const v of versions) this.#keys.set(v, randomBytes(32));
    this.#active = active;
  }
  async isAvailable() { return true; }
  async getActiveKeyVersion() { return this.#active; }
  async encrypt(version: string, nonce: Uint8Array, plaintext: Uint8Array, aad: Uint8Array) {
    const key = this.#keys.get(version); if (!key) throw new Error('Key unavailable');
    const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    return { ciphertext, tag: cipher.getAuthTag() };
  }
  async decrypt(version: string, nonce: Uint8Array, ciphertext: Uint8Array, tag: Uint8Array, aad: Uint8Array) {
    const key = this.#keys.get(version); if (!key) throw new Error('Key unavailable');
    const cipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
    cipher.setAAD(aad); cipher.setAuthTag(tag);
    // Never return unauthenticated bytes from update: final() must succeed first.
    return Buffer.concat([cipher.update(ciphertext), cipher.final()]);
  }
}
