import { z } from 'zod';

const BaseProdEnvSchema = z.object({
  NODE_ENV: z.literal('production'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required in production'),
  VISTOON_SIGNING_SECRET: z.string().min(32, 'VISTOON_SIGNING_SECRET must be at least 32 characters'),
  S3_ENDPOINT: z.string().url('S3_ENDPOINT must be a valid URL'),
  S3_BUCKET: z.string().min(1, 'S3_BUCKET is required'),
  S3_ACCESS_KEY_ID: z.string().min(1, 'S3_ACCESS_KEY_ID is required'),
  S3_SECRET_ACCESS_KEY: z.string().min(1, 'S3_SECRET_ACCESS_KEY is required'),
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

  if (role === 'api') {
    if (env.RUNNER_PRIVATE_KEY) {
      errors.push('RUNNER_PRIVATE_KEY must NEVER be present in the API environment');
    }
    if (env.RUNNER_SECRET) {
      errors.push('RUNNER_SECRET must NEVER be present in the API environment');
    }
  }

  return {
    valid: errors.length === 0,
    missing: Array.from(new Set(missing)),
    errors,
  };
}
