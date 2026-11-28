/**
 * Local Disk Storage Provider
 * STRICTLY FOR UNIT TESTS ONLY. Blocked when NODE_ENV === 'production'.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  StorageProvider,
  StorageObjectMetadata,
  MultipartUploadInit,
  MultipartPartInput,
  PresignedUrlOptions,
} from './types.ts';

export interface LocalStorageProviderConfig {
  bucket: string;
  storageDir?: string;
  signingSecret?: string;
}

export class LocalStorageProvider implements StorageProvider {
  public readonly name = 'local';
  public readonly bucket: string;
  private rootDir: string;
  private tempUploadsDir: string;
  private signingSecret: string;

  constructor(config: LocalStorageProviderConfig) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Startup Aborted: Security violation - LocalStorageProvider is strictly prohibited when NODE_ENV=production. Production environments must configure S3 or Cloudflare R2 storage credentials.'
      );
    }

    this.bucket = config.bucket || 'local-test-bucket';
    this.rootDir = path.resolve(process.cwd(), config.storageDir || 'storage', this.bucket);
    this.tempUploadsDir = path.resolve(process.cwd(), 'storage', 'temp', 'multipart');
    this.signingSecret = config.signingSecret || 'local_storage_secret_key_v1';

    fs.mkdirSync(this.rootDir, { recursive: true });
    fs.mkdirSync(this.tempUploadsDir, { recursive: true });
  }

  private resolveKeyPath(key: string): string {
    const safeKey = key.replace(/\.\./g, '').replace(/^[/\\]+/, '');
    return path.join(this.rootDir, safeKey);
  }

  async headObject(key: string): Promise<StorageObjectMetadata | null> {
    const filePath = this.resolveKeyPath(key);
    if (!fs.existsSync(filePath)) return null;

    const stat = fs.statSync(filePath);
    return {
      size: stat.size,
      lastModified: stat.mtime,
      etag: crypto.createHash('md5').update(fs.readFileSync(filePath)).digest('hex'),
    };
  }

  async getObjectRange(key: string, start: number, end: number): Promise<Buffer> {
    const filePath = this.resolveKeyPath(key);
    if (!fs.existsSync(filePath)) throw new Error(`Object not found: ${key}`);

    const stat = fs.statSync(filePath);
    const readEnd = Math.min(end, stat.size - 1);
    if (start > readEnd || start >= stat.size) return Buffer.alloc(0);

    const length = readEnd - start + 1;
    const buf = Buffer.alloc(length);
    const fd = fs.openSync(filePath, 'r');
    try {
      fs.readSync(fd, buf, 0, length, start);
    } finally {
      fs.closeSync(fd);
    }
    return buf;
  }

  async getObject(key: string): Promise<Buffer> {
    const filePath = this.resolveKeyPath(key);
    if (!fs.existsSync(filePath)) throw new Error(`Object not found: ${key}`);
    return fs.readFileSync(filePath);
  }

  async putObject(
    key: string,
    data: Buffer | Uint8Array,
    _contentType = 'application/octet-stream',
    _metadata?: Record<string, string>
  ): Promise<{ etag?: string }> {
    const filePath = this.resolveKeyPath(key);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, data);
    const etag = crypto.createHash('md5').update(data).digest('hex');
    return { etag };
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveKeyPath(key);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {}
    }
  }

  async deleteObjects(keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.deleteObject(key);
    }
  }

  async listObjects(prefix = ''): Promise<Array<{ key: string; size: number; lastModified?: Date }>> {
    const results: Array<{ key: string; size: number; lastModified?: Date }> = [];
    if (!fs.existsSync(this.rootDir)) return results;

    const walk = (dir: string) => {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const f of files) {
        const full = path.join(dir, f.name);
        if (f.isDirectory()) {
          walk(full);
        } else if (f.isFile()) {
          const relKey = path.relative(this.rootDir, full).replace(/\\/g, '/');
          if (!prefix || relKey.startsWith(prefix)) {
            const stat = fs.statSync(full);
            results.push({ key: relKey, size: stat.size, lastModified: stat.mtime });
          }
        }
      }
    };

    walk(this.rootDir);
    return results;
  }

  async createMultipartUpload(key: string, _contentType = 'application/octet-stream'): Promise<MultipartUploadInit> {
    const uploadId = `mp_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    const uploadDir = path.join(this.tempUploadsDir, uploadId);
    fs.mkdirSync(uploadDir, { recursive: true });

    const meta = { key, createdAt: Date.now() };
    fs.writeFileSync(path.join(uploadDir, 'manifest.json'), JSON.stringify(meta));

    return { uploadId, key };
  }

  async getPresignedUploadPartUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresInSec = 3600
  ): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + expiresInSec;
    const payload = `part:${uploadId}:${partNumber}:${exp}`;
    const sig = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('hex');
    return `/api/storage/upload-part/${uploadId}?partNumber=${partNumber}&key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }

  async uploadPart(
    _key: string,
    uploadId: string,
    partNumber: number,
    data: Buffer | Uint8Array
  ): Promise<{ partNumber: number; etag: string }> {
    const uploadDir = path.join(this.tempUploadsDir, uploadId);
    if (!fs.existsSync(uploadDir)) {
      throw new Error(`Multipart upload ${uploadId} not found`);
    }

    const partPath = path.join(uploadDir, `part_${partNumber}.dat`);
    fs.writeFileSync(partPath, data);
    const etag = crypto.createHash('md5').update(data).digest('hex');
    return { partNumber, etag };
  }

  async completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: MultipartPartInput[]
  ): Promise<{ etag?: string; location?: string }> {
    const uploadDir = path.join(this.tempUploadsDir, uploadId);
    if (!fs.existsSync(uploadDir)) {
      throw new Error(`Multipart upload ${uploadId} not found`);
    }

    const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    const destPath = this.resolveKeyPath(key);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });

    const writeStream = fs.createWriteStream(destPath);
    for (const part of sortedParts) {
      const partPath = path.join(uploadDir, `part_${part.partNumber}.dat`);
      if (!fs.existsSync(partPath)) {
        throw new Error(`Missing part ${part.partNumber} for upload ${uploadId}`);
      }
      writeStream.write(fs.readFileSync(partPath));
    }
    await new Promise((res) => writeStream.end(res));

    // Cleanup temp upload directory
    fs.rmSync(uploadDir, { recursive: true, force: true });

    const finalBuf = fs.readFileSync(destPath);
    const finalEtag = crypto.createHash('md5').update(finalBuf).digest('hex');

    return {
      etag: finalEtag,
      location: destPath,
    };
  }

  async abortMultipartUpload(_key: string, uploadId: string): Promise<void> {
    const uploadDir = path.join(this.tempUploadsDir, uploadId);
    if (fs.existsSync(uploadDir)) {
      fs.rmSync(uploadDir, { recursive: true, force: true });
    }
  }

  async getPresignedGetUrl(key: string, options?: PresignedUrlOptions): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + (options?.expiresInSec || 900);
    const payload = `get:${key}:${exp}`;
    const sig = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('hex');
    return `/api/storage/local-get?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }

  async getPresignedPutUrl(
    key: string,
    _contentType = 'application/octet-stream',
    expiresInSec = 3600
  ): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + expiresInSec;
    const payload = `put:${key}:${exp}`;
    const sig = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('hex');
    return `/api/storage/local-put?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }

  async abortIncompleteMultipartUploads(olderThanHours = 24): Promise<number> {
    if (!fs.existsSync(this.tempUploadsDir)) return 0;
    const cutoff = Date.now() - olderThanHours * 60 * 60 * 1000;
    let count = 0;

    const entries = fs.readdirSync(this.tempUploadsDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isDirectory()) {
        const manifestPath = path.join(this.tempUploadsDir, ent.name, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            if (manifest.createdAt < cutoff) {
              fs.rmSync(path.join(this.tempUploadsDir, ent.name), { recursive: true, force: true });
              count++;
            }
          } catch {}
        }
      }
    }
    return count;
  }

  async downloadToFile(key: string, localFilePath: string): Promise<void> {
    const srcPath = this.resolveKeyPath(key);
    if (!fs.existsSync(srcPath)) throw new Error(`Object not found: ${key}`);
    fs.mkdirSync(path.dirname(localFilePath), { recursive: true });
    fs.copyFileSync(srcPath, localFilePath);
  }

  async uploadFromFile(key: string, localFilePath: string): Promise<void> {
    const destPath = this.resolveKeyPath(key);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(localFilePath, destPath);
  }
}
