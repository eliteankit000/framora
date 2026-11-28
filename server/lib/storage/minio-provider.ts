/**
 * MinIO Storage Provider (Dev and CI)
 * Extends S3StorageProvider with MinIO-specific configurations, path-style addressing,
 * and bucket initialization for dev / CI environments.
 */

import { HeadBucketCommand, CreateBucketCommand } from '@aws-sdk/client-s3';
import { S3StorageProvider, type S3ProviderConfig } from './s3-provider.ts';

export interface MinIOProviderConfig extends Omit<S3ProviderConfig, 'forcePathStyle'> {
  autoCreateBucket?: boolean;
}

export class MinIOStorageProvider extends S3StorageProvider {
  public override readonly name = 'minio';

  constructor(config: MinIOProviderConfig) {
    super({
      ...config,
      forcePathStyle: true, // MinIO strictly requires path-style URLs
      region: config.region || 'us-east-1',
    });

    if (config.autoCreateBucket) {
      this.ensureBucketExists().catch((err) => {
        // Non-fatal if bucket cannot be auto-checked at construction
        console.warn(`[minio-storage] Bucket check warning: ${err.message}`);
      });
    }
  }

  async ensureBucketExists(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (err: any) {
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
        try {
          await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
          console.log(`[minio-storage] Created bucket: ${this.bucket}`);
        } catch (createErr: any) {
          console.warn(`[minio-storage] Failed to create bucket ${this.bucket}:`, createErr.message);
        }
      }
    }
  }
}
