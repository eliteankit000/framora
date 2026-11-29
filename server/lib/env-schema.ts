import { z } from 'zod';
import { assertNoClientSecretExposure } from './supabase-auth.ts';

const BaseProdEnvSchema = z.object({
  NODE_ENV: z.literal('production'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required in production'),
  VISTOON_SIGNING_SECRET: z.string().min(32, 'VISTOON_SIGNING_SECRET must be at least 32 characters'),
});

const ApiProdEnvSchema = BaseProdEnvSchema.extend({
  DATABASE_URL_API: z.string().min(1, 'DATABASE_URL_API is required for API role'),
  EMAIL_PROVIDER: z.string().min(1, 'EMAIL_PROVIDER is required for verification/reset emails'),
  RUNNER_PUBLIC_KEY: z.string().min(1, 'RUNNER_PUBLIC_KEY is required to verify runner attestations'),
});

const WorkerProdEnvSchema = BaseProdEnvSchema.extend({
  DATABASE_URL_WORKER: z.string().min(1, 'DATABASE_URL_WORKER is required for Worker role'),
});

export interface EnvValidationResult {
  valid: boolean;
  missing: string[];
  errors: string[];
}

export function resolveCanonicalStorageEnv(env: NodeJS.ProcessEnv, role: 'api' | 'worker') {
  const provider = (env.STORAGE_PROVIDER || env.S3_PROVIDER || 's3').toLowerCase();
  const endpoint = env.S3_ENDPOINT || env.STORAGE_ENDPOINT || '';
  const bucket = env.S3_BUCKET || env.STORAGE_BUCKET || '';
  const accessKeyId =
    role === 'api'
      ? (env.S3_ACCESS_KEY_ID_API || env.STORAGE_ACCESS_KEY_ID_API || env.S3_ACCESS_KEY_ID || env.STORAGE_ACCESS_KEY_ID || '')
      : (env.S3_ACCESS_KEY_ID_WORKER || env.STORAGE_ACCESS_KEY_ID_WORKER || env.S3_ACCESS_KEY_ID || env.STORAGE_ACCESS_KEY_ID || '');
  const secretAccessKey =
    role === 'api'
      ? (env.S3_SECRET_ACCESS_KEY_API || env.STORAGE_SECRET_ACCESS_KEY_API || env.S3_SECRET_ACCESS_KEY || env.STORAGE_SECRET_ACCESS_KEY || '')
      : (env.S3_SECRET_ACCESS_KEY_WORKER || env.STORAGE_SECRET_ACCESS_KEY_WORKER || env.S3_SECRET_ACCESS_KEY || env.STORAGE_SECRET_ACCESS_KEY || '');
  return { provider, endpoint, bucket, accessKeyId, secretAccessKey };
}

export function validateProductionConfig(
  role: 'api' | 'worker',
  env: NodeJS.ProcessEnv = process.env,
): EnvValidationResult {
  const schema = role === 'api' ? ApiProdEnvSchema : WorkerProdEnvSchema;
  const parsed = schema.safeParse(env);
  const errors: string[] = [];
  const missing: string[] = [];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'env');
      if (issue.code === 'invalid_type') missing.push(key);
      errors.push(`${key}: ${issue.message}`);
    }
  }

  const storage = resolveCanonicalStorageEnv(env, role);
  if (storage.provider === 'local') {
    errors.push('STORAGE_PROVIDER: local filesystem storage is prohibited in production');
  }
  if (!storage.endpoint) {
    missing.push('S3_ENDPOINT');
    errors.push('S3_ENDPOINT: S3_ENDPOINT (or STORAGE_ENDPOINT) is required in production');
  } else {
    try {
      new URL(storage.endpoint);
    } catch {
      errors.push('S3_ENDPOINT: S3_ENDPOINT must be a valid URL');
    }
  }
  if (!storage.bucket) {
    missing.push('S3_BUCKET');
    errors.push('S3_BUCKET: S3_BUCKET (or STORAGE_BUCKET) is required in production');
  }
  if (!storage.accessKeyId) {
    missing.push('S3_ACCESS_KEY_ID');
    errors.push(`S3_ACCESS_KEY_ID: S3_ACCESS_KEY_ID_${role.toUpperCase()} or S3_ACCESS_KEY_ID is required in production`);
  }
  if (!storage.secretAccessKey) {
    missing.push('S3_SECRET_ACCESS_KEY');
    errors.push(`S3_SECRET_ACCESS_KEY: S3_SECRET_ACCESS_KEY_${role.toUpperCase()} or S3_SECRET_ACCESS_KEY is required in production`);
  }
  if (storage.accessKeyId.startsWith('minio_dev_') || storage.secretAccessKey.startsWith('minio_dev_')) {
    errors.push('S3_CREDENTIALS: development MinIO credentials are prohibited in production');
  }

  if (role === 'api') {
    if (env.RUNNER_PRIVATE_KEY) {
      errors.push('RUNNER_PRIVATE_KEY must NEVER be present in the API environment');
    }
    if (env.RUNNER_SECRET) {
      errors.push('RUNNER_SECRET must NEVER be present in the API environment');
    }
    for (const secretErr of assertNoClientSecretExposure(env)) {
      errors.push(secretErr);
    }
  }

  return {
    valid: errors.length === 0,
    missing: Array.from(new Set(missing)),
    errors,
  };
}
