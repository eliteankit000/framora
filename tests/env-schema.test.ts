import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProductionConfig } from '../server/lib/env-schema.ts';

test('validateProductionConfig fails closed on missing API production variables', () => {
  const res = validateProductionConfig('api', { NODE_ENV: 'production' } as any);
  assert.equal(res.valid, false);
  assert.ok(res.missing.includes('REDIS_URL'));
  assert.ok(res.missing.includes('DATABASE_URL_API'));
  assert.ok(res.missing.includes('EMAIL_PROVIDER'));
});

test('validateProductionConfig rejects RUNNER_PRIVATE_KEY on API role', () => {
  const res = validateProductionConfig('api', {
    NODE_ENV: 'production',
    REDIS_URL: 'redis://localhost:6379',
    VISTOON_SIGNING_SECRET: 'a'.repeat(32),
    S3_ENDPOINT: 'https://r2.example.com',
    S3_BUCKET: 'framora-private',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    DATABASE_URL_API: 'postgres://framora_api:pass@host:5432/db',
    EMAIL_PROVIDER: 'ses',
    RUNNER_PUBLIC_KEY: 'pub',
    RUNNER_PRIVATE_KEY: 'forbidden',
  } as any);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('RUNNER_PRIVATE_KEY')));
});

test('validateProductionConfig passes when all required worker variables are present', () => {
  const res = validateProductionConfig('worker', {
    NODE_ENV: 'production',
    REDIS_URL: 'redis://localhost:6379',
    VISTOON_SIGNING_SECRET: 'a'.repeat(32),
    S3_ENDPOINT: 'https://r2.example.com',
    S3_BUCKET: 'framora-private',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    DATABASE_URL_WORKER: 'postgres://framora_worker:pass@host:5432/db',
  } as any);
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
});
