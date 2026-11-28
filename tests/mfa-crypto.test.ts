import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { MfaCryptoError, MfaCryptoService, type MfaEnvelope } from '../server/lib/security/mfa-crypto.ts';
import { MountedSecretKeyProvider } from '../server/lib/security/key-provider.ts';
import { TestKeyProvider } from './fixtures/mfa-test-provider.ts';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

if (process.env.NODE_ENV !== 'test' || process.env.VISTOON_TEST_ISOLATED !== '1') throw new Error('Requires isolated test mode');
const secret = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // synthetic TOTP value, not a key
const service = () => new MfaCryptoService(new TestKeyProvider());
const change = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
const reject = async (fn: () => Promise<unknown>) => assert.rejects(fn, (e: unknown) => e instanceof MfaCryptoError && e.message === 'MFA cryptographic operation failed');

test('round-trip authenticates with AES-256-GCM and preserves version', async () => {
  const s = service(); const e = await s.encrypt('user-a', secret);
  assert.equal(e.algorithm, 'AES-256-GCM'); assert.equal(e.keyVersion, 'test-v1');
  assert.equal(await s.decrypt('user-a', e), secret);
});
test('nonce samples are distinct under one key', async () => {
  const s = service(); const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) seen.add((await s.encrypt('user-a', secret)).nonce);
  assert.equal(seen.size, 1000);
});
test('wrong key, user AAD, ciphertext, nonce and tag all reject', async () => {
  const s = service(), wrong = service(), e = await s.encrypt('user-a', secret);
  await reject(() => wrong.decrypt('user-a', e));
  await reject(() => s.decrypt('user-b', e));
  for (const field of ['ciphertext','nonce','tag'] as const) await reject(() => s.decrypt('user-a', {...e,[field]:change(e[field])}));
});
test('key versions are selected and authenticated', async () => {
  const p = new TestKeyProvider(['v1','v2'],'v2'), s = new MfaCryptoService(p), e = await s.encrypt('user-a', secret);
  assert.equal(e.keyVersion, 'v2'); assert.equal(await s.decrypt('user-a', e), secret);
  await reject(() => s.decrypt('user-a', {...e,keyVersion:'v1'}));
  await reject(() => s.decrypt('user-a', {...e,keyVersion:'unknown'}));
});
test('unsupported, malformed, incomplete and noncanonical records fail closed', async () => {
  const s = service(), e = await s.encrypt('user-a', secret);
  const cases: unknown[] = [null, {}, [], 'legacy-plaintext', {...e,algorithm:'unsupported'}, {...e,formatVersion:2}, {...e,nonce:'AA'}, {...e,tag:'AA'}, {...e,ciphertext:e.ciphertext+'='}, {...e,keyVersion:''}, {...e,extra:'x'}];
  for (const record of cases) await reject(() => s.decrypt('user-a', record));
});
test('missing or unavailable provider always fails safely', async () => {
  const s = service(), e = await s.encrypt('user-a', secret);
  await reject(() => new MfaCryptoService().encrypt('user-a', secret));
  await reject(() => new MfaCryptoService().decrypt('user-a', e));
  const unavailable = new TestKeyProvider(); unavailable.isAvailable = async () => false;
  await reject(() => new MfaCryptoService(unavailable).decrypt('user-a', e));
});
test('corrupted record retrieved from disposable Postgres is rejected', async () => {
  const pg = new PGlite();
  try {
    await pg.exec('CREATE TABLE fixture (record TEXT NOT NULL)');
    const s = service(), e = await s.encrypt('user-a', secret);
    await pg.query('INSERT INTO fixture VALUES ($1)', [JSON.stringify({...e, tag: change(e.tag)})]);
    const res = await pg.query<{ record: string }>('SELECT record FROM fixture');
    const row = res.rows[0];
    await reject(() => s.decrypt('user-a', JSON.parse(row.record)));
  } finally { await pg.close(); }
});
test('provider error details are never surfaced', async () => {
  const p = new TestKeyProvider(); p.getActiveKeyVersion = async () => { throw new Error('SENSITIVE_DIAGNOSTIC'); };
  await reject(() => new MfaCryptoService(p).encrypt('user-a', secret));
});
test('test provider refuses production and non-isolated mode', () => {
  for (const env of [{ NODE_ENV: 'production', VISTOON_TEST_ISOLATED: '1' }, { NODE_ENV: 'test', VISTOON_TEST_ISOLATED: '0' }]) {
    const script = "import('./tests/fixtures/mfa-test-provider.ts').then(({TestKeyProvider})=>{new TestKeyProvider()}).catch(()=>process.exit(7))";
    const child = spawnSync(process.execPath, ['--import', 'tsx', '-e', script], { env: {...process.env,...env}, encoding:'utf8' });
    assert.equal(child.status, 7);
  }
});

test('MountedSecretKeyProvider: production enroll-then-login and key rotation flow', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mfa-key-'));
  const keyFilePath = path.join(tempDir, 'mfa_keys.json');

  const key1 = crypto.randomBytes(32).toString('hex');
  const key2 = crypto.randomBytes(32).toString('hex');

  try {
    // 1. Initial key configuration with 2026-v1
    fs.writeFileSync(keyFilePath, JSON.stringify({
      activeVersion: '2026-v1',
      keys: { '2026-v1': key1 }
    }), 'utf8');

    const provider = new MountedSecretKeyProvider(keyFilePath);
    assert.equal(await provider.isAvailable(), true);
    assert.equal(await provider.getActiveKeyVersion(), '2026-v1');

    const mfaService = new MfaCryptoService(provider);

    // 2. Enroll admin MFA: encrypt TOTP secret with user AAD
    const adminUserId = 'usr_admin_prod_01';
    const totpSecret = 'JBSWY3DPEHPK3PXP'; // Standard Base32 TOTP secret
    const envelope = await mfaService.encrypt(adminUserId, totpSecret);

    assert.equal(envelope.keyVersion, '2026-v1');
    assert.equal(envelope.algorithm, 'AES-256-GCM');

    // 3. Admin login: decrypt TOTP secret for authentication
    const decrypted = await mfaService.decrypt(adminUserId, envelope);
    assert.equal(decrypted, totpSecret);

    // 4. Key rotation: rotate to 2026-v2 without invalidating 2026-v1
    fs.writeFileSync(keyFilePath, JSON.stringify({
      activeVersion: '2026-v2',
      keys: {
        '2026-v1': key1,
        '2026-v2': key2,
      }
    }), 'utf8');

    assert.equal(await provider.getActiveKeyVersion(), '2026-v2');

    // Prior 2026-v1 envelope still decrypts successfully on login
    const decryptedAfterRotation = await mfaService.decrypt(adminUserId, envelope);
    assert.equal(decryptedAfterRotation, totpSecret);

    // Newly enrolled user automatically uses 2026-v2
    const adminUser2 = 'usr_admin_prod_02';
    const envelope2 = await mfaService.encrypt(adminUser2, totpSecret);
    assert.equal(envelope2.keyVersion, '2026-v2');
    assert.equal(await mfaService.decrypt(adminUser2, envelope2), totpSecret);

    // 5. Fail closed: missing key file makes provider unavailable
    const missingProvider = new MountedSecretKeyProvider(path.join(tempDir, 'nonexistent.json'));
    assert.equal(await missingProvider.isAvailable(), false);
    await reject(() => new MfaCryptoService(missingProvider).decrypt(adminUserId, envelope));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('MfaCryptoService enforces per-key nonce usage hard limit (MFA-R02)', async () => {
  const s = new MfaCryptoService(new TestKeyProvider(), undefined, 3);
  await s.encrypt('user-a', secret);
  await s.encrypt('user-a', secret);
  await s.encrypt('user-a', secret);
  await reject(() => s.encrypt('user-a', secret));
});
