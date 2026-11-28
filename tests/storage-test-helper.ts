/**
 * Storage Test Helper: Embedded S3/MinIO-Compatible HTTP Server
 *
 * Implements S3 REST protocol for testing @aws-sdk/client-s3 in environments
 * where external Docker/MinIO may not be actively running.
 */

import http from 'node:http';
import express from 'express';
import crypto from 'node:crypto';

export interface S3TestServer {
  server: http.Server;
  port: number;
  endpoint: string;
  close: () => Promise<void>;
}

export async function startS3TestServer(port = 9015): Promise<S3TestServer> {
  const app = express();
  const storageData = new Map<string, { buffer: Buffer; contentType: string; metadata?: any }>();
  const multipartUploads = new Map<string, { key: string; contentType: string; parts: Map<number, Buffer> }>();

  app.use(express.raw({ type: '*/*', limit: '100mb' }));

  // Main S3 handler using standard Express middleware without route regex parsing
  app.use((req, res) => {
    res.setHeader('Server', 'MinIO/TEST-EMULATOR');
    res.setHeader('Accept-Ranges', 'bytes');

    const parsedUrl = new URL(req.url, `http://127.0.0.1:${port}`);
    const segments = parsedUrl.pathname.replace(/^\/+/, '').split('/');
    const bucket = segments[0] || '';
    const key = segments.slice(1).join('/');

    // 1. HEAD
    if (req.method === 'HEAD') {
      if (!key) return res.status(200).end();
      const item = storageData.get(key);
      if (!item) return res.status(404).end();

      const etag = crypto.createHash('md5').update(item.buffer).digest('hex');
      res.setHeader('Content-Type', item.contentType || 'application/octet-stream');
      res.setHeader('Content-Length', item.buffer.length);
      res.setHeader('ETag', `"${etag}"`);
      return res.status(200).end();
    }

    // 2. GET
    if (req.method === 'GET') {
      if (req.query.uploads !== undefined) {
        const uploadsXml = `<?xml version="1.0" encoding="UTF-8"?>
<ListMultipartUploadsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Bucket>${bucket}</Bucket>
  ${Array.from(multipartUploads.entries())
    .map(
      ([uploadId, u]) => `
  <Upload>
    <Key>${u.key}</Key>
    <UploadId>${uploadId}</UploadId>
    <Initiated>${new Date().toISOString()}</Initiated>
  </Upload>`
    )
    .join('')}
</ListMultipartUploadsResult>`;
        res.setHeader('Content-Type', 'application/xml');
        return res.send(uploadsXml);
      }

      if (!key) {
        return res.status(200).send('<ListBucketResult></ListBucketResult>');
      }

      const item = storageData.get(key);
      if (!item) {
        return res.status(404).send('<Error><Code>NoSuchKey</Code></Error>');
      }

      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d+)-(\d+)?/);
        if (match) {
          const start = parseInt(match[1], 10);
          const end = match[2] ? parseInt(match[2], 10) : item.buffer.length - 1;
          const slice = item.buffer.subarray(start, end + 1);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${item.buffer.length}`);
          res.setHeader('Content-Length', slice.length);
          res.setHeader('Content-Type', item.contentType || 'application/octet-stream');
          return res.status(206).send(slice);
        }
      }

      const etag = crypto.createHash('md5').update(item.buffer).digest('hex');
      res.setHeader('Content-Type', item.contentType || 'application/octet-stream');
      res.setHeader('Content-Length', item.buffer.length);
      res.setHeader('ETag', `"${etag}"`);
      return res.status(200).send(item.buffer);
    }

    // 3. PUT
    if (req.method === 'PUT') {
      if (!key) return res.status(200).end();

      const uploadId = req.query.uploadId as string;
      const partNumber = req.query.partNumber ? parseInt(req.query.partNumber as string, 10) : undefined;
      const data = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');

      if (uploadId && partNumber) {
        const mp = multipartUploads.get(uploadId);
        if (!mp) {
          return res.status(404).send('<Error><Code>NoSuchUpload</Code></Error>');
        }
        mp.parts.set(partNumber, data);
        const etag = crypto.createHash('md5').update(data).digest('hex');
        res.setHeader('ETag', `"${etag}"`);
        return res.status(200).end();
      }

      storageData.set(key, {
        buffer: data,
        contentType: (req.headers['content-type'] as string) || 'application/octet-stream',
      });

      const etag = crypto.createHash('md5').update(data).digest('hex');
      res.setHeader('ETag', `"${etag}"`);
      return res.status(200).end();
    }

    // 4. POST (Multipart)
    if (req.method === 'POST') {
      if (req.query.uploads !== undefined) {
        const uploadId = `mp_test_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        multipartUploads.set(uploadId, {
          key,
          contentType: (req.headers['content-type'] as string) || 'application/octet-stream',
          parts: new Map(),
        });

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<InitiateMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Bucket>${bucket}</Bucket>
  <Key>${key}</Key>
  <UploadId>${uploadId}</UploadId>
</InitiateMultipartUploadResult>`;
        res.setHeader('Content-Type', 'application/xml');
        return res.status(200).send(xml);
      }

      const uploadId = req.query.uploadId as string;
      if (uploadId) {
        const mp = multipartUploads.get(uploadId);
        if (!mp) {
          return res.status(404).send('<Error><Code>NoSuchUpload</Code></Error>');
        }

        const sortedKeys = Array.from(mp.parts.keys()).sort((a, b) => a - b);
        const combinedChunks: Buffer[] = sortedKeys.map((k) => mp.parts.get(k)!);
        const combinedBuffer = Buffer.concat(combinedChunks);

        storageData.set(key, {
          buffer: combinedBuffer,
          contentType: mp.contentType,
        });

        multipartUploads.delete(uploadId);
        const etag = crypto.createHash('md5').update(combinedBuffer).digest('hex');

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CompleteMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Location>http://127.0.0.1:${port}/${bucket}/${key}</Location>
  <Bucket>${bucket}</Bucket>
  <Key>${key}</Key>
  <ETag>"${etag}"</ETag>
</CompleteMultipartUploadResult>`;
        res.setHeader('Content-Type', 'application/xml');
        return res.status(200).send(xml);
      }

      return res.status(400).end();
    }

    // 5. DELETE
    if (req.method === 'DELETE') {
      const uploadId = req.query.uploadId as string;
      if (uploadId) {
        multipartUploads.delete(uploadId);
        return res.status(204).end();
      }
      storageData.delete(key);
      return res.status(204).end();
    }

    return res.status(405).end();
  });

  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve());
  });

  return {
    server,
    port,
    endpoint: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
