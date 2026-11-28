/**
 * Storage Provider Types and Interfaces
 * FRAMORA Storage Provider System
 */

export interface StorageObjectMetadata {
  size: number;
  contentType?: string;
  etag?: string;
  lastModified?: Date;
  customMetadata?: Record<string, string>;
}

export interface MultipartUploadInit {
  uploadId: string;
  key: string;
}

export interface MultipartPartInput {
  partNumber: number;
  etag: string;
}

export interface PresignedUrlOptions {
  expiresInSec?: number;
  responseContentDisposition?: string;
  responseContentType?: string;
}

export interface StorageProvider {
  readonly name: string;
  readonly bucket: string;

  /** Check if an object exists and retrieve its metadata */
  headObject(key: string): Promise<StorageObjectMetadata | null>;

  /** Fetch a specific byte range of an object (for magic-byte sniffing) */
  getObjectRange(key: string, start: number, end: number): Promise<Buffer>;

  /** Fetch full object as Buffer */
  getObject(key: string): Promise<Buffer>;

  /** Write or replace an object */
  putObject(
    key: string,
    data: Buffer | Uint8Array,
    contentType?: string,
    metadata?: Record<string, string>
  ): Promise<{ etag?: string }>;

  /** Delete a single object */
  deleteObject(key: string): Promise<void>;

  /** Delete multiple objects in batch */
  deleteObjects(keys: string[]): Promise<void>;

  /** List objects under a prefix */
  listObjects(prefix?: string): Promise<Array<{ key: string; size: number; lastModified?: Date }>>;

  /** Initiate a multipart upload */
  createMultipartUpload(key: string, contentType?: string): Promise<MultipartUploadInit>;

  /** Generate presigned upload URL for a specific part */
  getPresignedUploadPartUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresInSec?: number
  ): Promise<string>;

  /** Upload a part directly through provider (for chunk proxying / local emulation) */
  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    data: Buffer | Uint8Array
  ): Promise<{ partNumber: number; etag: string }>;

  /** Complete multipart upload after all parts are received */
  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: MultipartPartInput[]
  ): Promise<{ etag?: string; location?: string }>;

  /** Abort a multipart upload */
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;

  /** Generate short-lived presigned GET URL for downloads */
  getPresignedGetUrl(key: string, options?: PresignedUrlOptions): Promise<string>;

  /** Generate presigned single-PUT URL */
  getPresignedPutUrl(key: string, contentType?: string, expiresInSec?: number): Promise<string>;

  /** Abort incomplete multipart uploads older than specified hours */
  abortIncompleteMultipartUploads(olderThanHours: number): Promise<number>;

  /** Download object to local file (used by worker scratch staging) */
  downloadToFile(key: string, localFilePath: string): Promise<void>;

  /** Upload local file to storage */
  uploadFromFile(key: string, localFilePath: string, contentType?: string): Promise<void>;
}

export type StorageRole = 'api' | 'worker';
