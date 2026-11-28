/**
 * S3-Compatible Storage Provider
 * Supports AWS S3, Cloudflare R2, MinIO, or any S3-compliant endpoint.
 */

import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  ListMultipartUploadsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import type {
  StorageProvider,
  StorageObjectMetadata,
  MultipartUploadInit,
  MultipartPartInput,
  PresignedUrlOptions,
} from './types.ts';

export interface S3ProviderConfig {
  bucket: string;
  endpoint?: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

async function streamToBuffer(stream: any): Promise<Buffer> {
  if (Buffer.isBuffer(stream)) return stream;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export class S3StorageProvider implements StorageProvider {
  public readonly name: string = 's3';
  public readonly bucket: string;
  protected client: S3Client;

  constructor(config: S3ProviderConfig) {
    if (!config.bucket) throw new Error('S3StorageProvider requires a bucket name');
    this.bucket = config.bucket;

    this.client = new S3Client({
      endpoint: config.endpoint || undefined,
      region: config.region || 'us-east-1',
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: config.forcePathStyle ?? true, // path-style is best for MinIO and R2
    });
  }

  async headObject(key: string): Promise<StorageObjectMetadata | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return {
        size: res.ContentLength || 0,
        contentType: res.ContentType,
        etag: res.ETag ? res.ETag.replace(/"/g, '') : undefined,
        lastModified: res.LastModified,
        customMetadata: res.Metadata,
      };
    } catch (err: any) {
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
        return null;
      }
      throw err;
    }
  }

  async getObjectRange(key: string, start: number, end: number): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: `bytes=${start}-${end}`,
      })
    );
    if (!res.Body) return Buffer.alloc(0);
    return streamToBuffer(res.Body);
  }

  async getObject(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) return Buffer.alloc(0);
    return streamToBuffer(res.Body);
  }

  async putObject(
    key: string,
    data: Buffer | Uint8Array,
    contentType = 'application/octet-stream',
    metadata?: Record<string, string>
  ): Promise<{ etag?: string }> {
    const res = await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        Metadata: metadata,
      })
    );
    return { etag: res.ETag ? res.ETag.replace(/"/g, '') : undefined };
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: {
          Objects: keys.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  }

  async listObjects(prefix = ''): Promise<Array<{ key: string; size: number; lastModified?: Date }>> {
    const res = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: prefix || undefined,
      })
    );
    return (
      res.Contents?.map((item) => ({
        key: item.Key || '',
        size: item.Size || 0,
        lastModified: item.LastModified,
      })) || []
    );
  }

  async createMultipartUpload(key: string, contentType = 'application/octet-stream'): Promise<MultipartUploadInit> {
    const res = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      })
    );
    if (!res.UploadId) {
      throw new Error(`Failed to initiate multipart upload for ${key}`);
    }
    return {
      uploadId: res.UploadId,
      key,
    };
  }

  async getPresignedUploadPartUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresInSec = 3600
  ): Promise<string> {
    const cmd = new UploadPartCommand({
      Bucket: this.bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    });
    return getSignedUrl(this.client, cmd, { expiresIn: expiresInSec });
  }

  async uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    data: Buffer | Uint8Array
  ): Promise<{ partNumber: number; etag: string }> {
    const res = await this.client.send(
      new UploadPartCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
        Body: data,
      })
    );
    const etag = res.ETag ? res.ETag.replace(/"/g, '') : '';
    return { partNumber, etag };
  }

  async completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: MultipartPartInput[]
  ): Promise<{ etag?: string; location?: string }> {
    const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    const res = await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: sortedParts.map((p) => ({
            PartNumber: p.partNumber,
            ETag: p.etag.startsWith('"') ? p.etag : `"${p.etag}"`,
          })),
        },
      })
    );
    return {
      etag: res.ETag ? res.ETag.replace(/"/g, '') : undefined,
      location: res.Location,
    };
  }

  async abortMultipartUpload(key: string, uploadId: string): Promise<void> {
    await this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
      })
    );
  }

  async getPresignedGetUrl(key: string, options?: PresignedUrlOptions): Promise<string> {
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: options?.responseContentDisposition,
      ResponseContentType: options?.responseContentType,
    });
    return getSignedUrl(this.client, cmd, { expiresIn: options?.expiresInSec || 900 });
  }

  async getPresignedPutUrl(
    key: string,
    contentType = 'application/octet-stream',
    expiresInSec = 3600
  ): Promise<string> {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, cmd, { expiresIn: expiresInSec });
  }

  async abortIncompleteMultipartUploads(olderThanHours = 24): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    let abortedCount = 0;

    try {
      const res = await this.client.send(
        new ListMultipartUploadsCommand({
          Bucket: this.bucket,
        })
      );

      for (const upload of res.Uploads || []) {
        if (upload.Initiated && upload.Initiated < cutoff && upload.Key && upload.UploadId) {
          try {
            await this.abortMultipartUpload(upload.Key, upload.UploadId);
            abortedCount++;
          } catch (err: any) {
            console.warn(`[s3-storage] Failed to abort multipart upload ${upload.UploadId}:`, err.message);
          }
        }
      }
    } catch (err: any) {
      console.warn('[s3-storage] ListMultipartUploads warning:', err.message);
    }

    return abortedCount;
  }

  async downloadToFile(key: string, localFilePath: string): Promise<void> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) throw new Error(`Empty body returned for key: ${key}`);
    fs.mkdirSync(path.dirname(localFilePath), { recursive: true });
    const writeStream = fs.createWriteStream(localFilePath);
    await pipeline(res.Body as Readable, writeStream);
  }

  async uploadFromFile(key: string, localFilePath: string, contentType = 'application/octet-stream'): Promise<void> {
    const fileStream = fs.createReadStream(localFilePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: fileStream,
        ContentType: contentType,
      })
    );
  }
}
