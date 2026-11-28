/**
 * Storage Provider Factory & Singleton Registry
 * FRAMORA Storage System
 */

import type { StorageProvider, StorageRole } from './types.ts';
import { S3StorageProvider } from './s3-provider.ts';
import { MinIOStorageProvider } from './minio-provider.ts';
import { LocalStorageProvider } from './local-provider.ts';
import { assertSafeTestBucket, ALLOWED_TEST_BUCKETS } from './guard.ts';

export * from './types.ts';
export * from './guard.ts';
export { S3StorageProvider } from './s3-provider.ts';
export { MinIOStorageProvider } from './minio-provider.ts';
export { LocalStorageProvider } from './local-provider.ts';

let apiProviderInstance: StorageProvider | null = null;
let workerProviderInstance: StorageProvider | null = null;

export function getStorageProvider(role: StorageRole = 'api'): StorageProvider {
  // 1. Strict runner security guard
  if ((role as string) === 'runner') {
    throw new Error(
      'Security violation: Runner process is strictly prohibited from holding storage credentials or instantiating a StorageProvider. Assets are staged into scratch storage by the worker.'
    );
  }

  if (role === 'api' && apiProviderInstance) return apiProviderInstance;
  if (role === 'worker' && workerProviderInstance) return workerProviderInstance;

  const providerType = (process.env.STORAGE_PROVIDER || (process.env.NODE_ENV === 'test' ? 'local' : 'minio')).toLowerCase();
  const bucket = process.env.STORAGE_BUCKET || (process.env.NODE_ENV === 'test' ? 'framora-test-assets' : 'framora-assets');
  const endpoint = process.env.STORAGE_ENDPOINT || process.env.MINIO_ENDPOINT || (providerType === 'minio' ? 'http://127.0.0.1:9000' : undefined);
  const region = process.env.STORAGE_REGION || process.env.AWS_REGION || 'us-east-1';

  let accessKeyId = '';
  let secretAccessKey = '';

  if (role === 'api') {
    accessKeyId =
      process.env.STORAGE_ACCESS_KEY_ID_API ||
      process.env.STORAGE_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID ||
      'minio_dev_api_key';
    secretAccessKey =
      process.env.STORAGE_SECRET_ACCESS_KEY_API ||
      process.env.STORAGE_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      'minio_dev_api_secret_32chars_long!';
  } else if (role === 'worker') {
    accessKeyId =
      process.env.STORAGE_ACCESS_KEY_ID_WORKER ||
      process.env.STORAGE_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID ||
      'minio_dev_worker_key';
    secretAccessKey =
      process.env.STORAGE_SECRET_ACCESS_KEY_WORKER ||
      process.env.STORAGE_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      'minio_dev_worker_secret_32chars_long!';
  }

  let provider: StorageProvider;

  if (providerType === 'local') {
    provider = new LocalStorageProvider({
      bucket,
      signingSecret: process.env.STORAGE_SIGNING_SECRET || 'framora_local_storage_secret',
    });
  } else if (providerType === 'minio') {
    provider = new MinIOStorageProvider({
      bucket,
      endpoint,
      region,
      accessKeyId,
      secretAccessKey,
      autoCreateBucket: process.env.NODE_ENV !== 'production',
    });
  } else {
    // S3 or Cloudflare R2
    provider = new S3StorageProvider({
      bucket,
      endpoint,
      region,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: providerType === 'r2' || endpoint?.includes('cloudflarestorage.com'),
    });
  }

  if (role === 'api') apiProviderInstance = provider;
  if (role === 'worker') workerProviderInstance = provider;

  return provider;
}

/** Reset instances (useful for testing different configurations) */
export function resetStorageProviders(): void {
  apiProviderInstance = null;
  workerProviderInstance = null;
}

/** Override singleton instance (for testing) */
export function setStorageProvider(role: StorageRole, provider: StorageProvider | null): void {
  if (role === 'api') apiProviderInstance = provider;
  if (role === 'worker') workerProviderInstance = provider;
}

/** Default API storage provider */
export const storageProvider = {
  get instance(): StorageProvider {
    return getStorageProvider('api');
  },
};
