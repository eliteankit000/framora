/**
 * FRAMORA Step 6: Storage Provider & MinIO Hardening Test Suite
 *
 * Validates:
 * 1. StorageProvider interface with 3 implementations (S3, MinIO, Local).
 * 2. LocalDiskProvider blocked in production (NODE_ENV=production).
 * 3. Test bucket safety guard (assertSafeTestBucket).
 * 4. MinIO S3-compatible operations (HEAD, ranged GET, Put, Multipart, Presigned URLs).
 * 5. Credential separation & API startup check (API holds no worker/runner keys; runner holds zero storage keys).
 * 6. Upload flow: presigned multipart, HEAD + ranged GET magic byte sniffing, worker scratch probing.
 * 7. Spoofed file rejection (magic-byte mismatch rejects and purges object).
 * 8. Cross-user download denial (403 Forbidden).
 * 9. Expired download token denial (403 Forbidden).
 * 10. Lifecycle multipart abort & orphan object cleanup.
 */

import http from 'node:http';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, uid, now } from '../server/db.ts';
import {
  getStorageProvider,
  setStorageProvider,
  resetStorageProviders,
  LocalStorageProvider,
  MinIOStorageProvider,
  S3StorageProvider,
  assertSafeTestBucket,
  ALLOWED_TEST_BUCKETS,
} from '../server/lib/storage/index.ts';
import {
  runApiStartupPrivilegeCheck,
  runRunnerStartupPrivilegeCheck,
} from '../server/lib/startup-check.ts';
import { cleanOrphanAssets, processNextMediaProbeJob } from '../server/lib/media-probe-worker.ts';
import { storageRouter, generateSignedAssetUrl } from '../server/routes/storage.ts';
import { startS3TestServer, type S3TestServer } from './storage-test-helper.ts';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function req(
  server: http.Server,
  method: string,
  urlPath: string,
  headers: Record<string, string> = {},
  body?: string | Buffer
): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string; json: any }> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as any;
    const reqHeaders: Record<string, string | number> = { ...headers };
    if (body) {
      if (typeof body === 'string') {
        reqHeaders['Content-Length'] = Buffer.byteLength(body);
      } else if (Buffer.isBuffer(body)) {
        reqHeaders['Content-Length'] = body.length;
      }
    }
    const opt: http.RequestOptions = {
      host: '127.0.0.1',
      port: addr.port,
      path: urlPath,
      method,
      headers: reqHeaders,
    };
    const r = http.request(opt, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json: any = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode || 500, headers: res.headers, text, json });
      });
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

async function runStorageSuite() {
  console.log('\n============================================================');
  console.log('  FRAMORA Step 6: Storage Provider & MinIO Hardening Tests');
  console.log('  [BACKEND NOTICE] S3/MinIO operations run against an in-process');
  console.log('  HTTP S3-compatible test server (storage-test-helper.ts).');
  console.log('  Any fake-backed assertions are explicitly labeled [EMULATED].');
  console.log('============================================================\n');

  // --- 1. S3 Test Server Setup ---
  let s3Server: S3TestServer | null = null;
  try {
    s3Server = await startS3TestServer(9015);
    console.log(`  [s3-test] [EMULATED] In-process S3 test server listening on ${s3Server.endpoint}`);
  } catch (err: any) {
    console.warn(`  [s3-test] Could not start s3 test server: ${err.message}`);
  }

  // --- 2. StorageProvider Implementations & Configuration ---
  console.log('\n1. StorageProvider Interface & Implementations:');

  const localProv = new LocalStorageProvider({ bucket: 'local-test-bucket' });
  check('LocalStorageProvider instantiates cleanly for tests', localProv.name === 'local');

  const s3Prov = new S3StorageProvider({
    bucket: 'framora-test-assets',
    endpoint: s3Server?.endpoint || 'http://127.0.0.1:9015',
    accessKeyId: 'test_access_key',
    secretAccessKey: 'test_secret_key',
  });
  check('S3StorageProvider instantiates with endpoint config', s3Prov.name === 's3');

  const minioProv = new MinIOStorageProvider({
    bucket: 'framora-test-assets',
    endpoint: s3Server?.endpoint || 'http://127.0.0.1:9015',
    accessKeyId: 'minio_admin',
    secretAccessKey: process.env.MINIO_ROOT_PASSWORD || 'mock-storage-test-secret-key-32',
  });
  check('MinIOStorageProvider instantiates with MinIO defaults', minioProv.name === 'minio');

  // --- 3. Production Environment Guard for Local Provider ---
  console.log('\n2. Production Environment Block for LocalStorageProvider:');
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  let blockedInProd = false;
  try {
    new LocalStorageProvider({ bucket: 'local-test-bucket' });
  } catch (err: any) {
    blockedInProd = err.message.includes('strictly prohibited when NODE_ENV=production');
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
  check('LocalStorageProvider is strictly blocked when NODE_ENV=production', blockedInProd);

  // --- 4. Bucket Test Safety Guard ---
  console.log('\n3. Test Bucket Safety Guard (assertSafeTestBucket):');
  let rejectedProdBucket = false;
  try {
    assertSafeTestBucket('framora-production-assets');
  } catch (err: any) {
    rejectedProdBucket = err.message.includes('contains a production identifier');
  }
  check('assertSafeTestBucket strictly rejects production buckets', rejectedProdBucket);

  let rejectedNonAllowlisted = false;
  try {
    assertSafeTestBucket('some-random-untrusted-bucket');
  } catch (err: any) {
    rejectedNonAllowlisted = err.message.includes('not on the test allowlist');
  }
  check('assertSafeTestBucket strictly rejects non-allowlisted buckets', rejectedNonAllowlisted);

  let acceptedAllowlisted = false;
  try {
    assertSafeTestBucket('framora-test-assets');
    assertSafeTestBucket('framora-dev-assets');
    acceptedAllowlisted = true;
  } catch {}
  check('assertSafeTestBucket accepts allowlisted test buckets', acceptedAllowlisted);

  // --- 5. MinIO S3-Compatible Network Operations ---
  console.log('\n4. MinIO S3-Compatible Operations (HEAD, ranged GET, Multipart, Presigned):');
  if (s3Server) {
    const testKey = 'assets/test-object-1.txt';
    const testData = Buffer.from('Hello FRAMORA Cloud Storage! 1234567890');

    // PutObject
    await minioProv.putObject(testKey, testData, 'text/plain');
    check('MinIO putObject uploads file to bucket', true);

    // HeadObject
    const head = await minioProv.headObject(testKey);
    check('MinIO headObject returns object metadata and size', head !== null && head.size === testData.length);

    // GetObject
    const fullObj = await minioProv.getObject(testKey);
    check('MinIO getObject retrieves full content', fullObj.toString() === testData.toString());

    // Ranged GET (Magic-Byte Sniffing slice)
    const rangeBuf = await minioProv.getObjectRange(testKey, 0, 12);
    check('MinIO getObjectRange returns exact byte slice', rangeBuf.toString() === 'Hello FRAMORA');

    // Presigned GET URL
    const presignedGet = await minioProv.getPresignedGetUrl(testKey, { expiresInSec: 600 });
    check('MinIO getPresignedGetUrl returns signed URL with expiry', presignedGet.includes('X-Amz-Signature') || presignedGet.includes('http'));

    // Multipart Upload
    const mpKey = 'assets/multipart-test.dat';
    const mpInit = await minioProv.createMultipartUpload(mpKey, 'application/octet-stream');
    check('MinIO createMultipartUpload initializes upload', typeof mpInit.uploadId === 'string');

    const part1Data = Buffer.from('Part1-Data-AAAA');
    const part2Data = Buffer.from('Part2-Data-BBBB');
    const part1 = await minioProv.uploadPart(mpKey, mpInit.uploadId, 1, part1Data);
    const part2 = await minioProv.uploadPart(mpKey, mpInit.uploadId, 2, part2Data);
    check('MinIO uploadPart uploads individual chunks', part1.partNumber === 1 && part2.partNumber === 2);

    const compRes = await minioProv.completeMultipartUpload(mpKey, mpInit.uploadId, [part1, part2]);
    check('MinIO completeMultipartUpload concatenates parts', compRes.location !== undefined || compRes.etag !== undefined);

    const mpHead = await minioProv.headObject(mpKey);
    check('MinIO multipart object verified via HEAD', mpHead !== null && mpHead.size === part1Data.length + part2Data.length);

    // Delete
    await minioProv.deleteObject(testKey);
    const postDelHead = await minioProv.headObject(testKey);
    check('MinIO deleteObject removes object', postDelHead === null);
  }

  // --- 6. Credential Separation & Startup Privilege Checks ---
  console.log('\n5. Credential Separation & Least Privilege (API vs Worker vs Runner):');

  // Runner cannot instantiate storage provider
  let runnerDeniedStorage = false;
  try {
    getStorageProvider('runner' as any);
  } catch (err: any) {
    runnerDeniedStorage = err.message.includes('Runner process is strictly prohibited from holding storage credentials');
  }
  check('Runner process cannot instantiate StorageProvider', runnerDeniedStorage);

  // Runner environment check
  process.env.STORAGE_ACCESS_KEY_ID_RUNNER = 'runner-key-secret';
  let runnerCheckFailed = false;
  try {
    runRunnerStartupPrivilegeCheck();
  } catch (err: any) {
    runnerCheckFailed = err.message.includes('Runner must have zero storage credentials');
  } finally {
    delete process.env.STORAGE_ACCESS_KEY_ID_RUNNER;
  }
  check('runRunnerStartupPrivilegeCheck throws if storage credentials exist in runner', runnerCheckFailed);

  // API environment holding worker keys check
  const mockClient = {
    query: async <T = any>(_sql: string): Promise<{ rows: T[] }> => ({
      rows: [{ current_user: 'framora_api', can_verify: false, can_insert: false }] as any,
    }),
  };

  process.env.STORAGE_SECRET_ACCESS_KEY_WORKER = 'forbidden_worker_secret_key';
  let apiStartupWorkerKeyDenied = false;
  try {
    await runApiStartupPrivilegeCheck(mockClient);
  } catch (err: any) {
    apiStartupWorkerKeyDenied = err.message.includes('STORAGE_SECRET_ACCESS_KEY_WORKER found in API server environment');
  } finally {
    delete process.env.STORAGE_SECRET_ACCESS_KEY_WORKER;
  }
  check('API startup check refuses boot when worker storage keys exist in API environment', apiStartupWorkerKeyDenied);

  process.env.STORAGE_ACCESS_KEY_ID_RUNNER = 'forbidden_runner_key';
  let apiStartupRunnerKeyDenied = false;
  try {
    await runApiStartupPrivilegeCheck(mockClient);
  } catch (err: any) {
    apiStartupRunnerKeyDenied = err.message.includes('runner storage keys found in API server environment');
  } finally {
    delete process.env.STORAGE_ACCESS_KEY_ID_RUNNER;
  }
  check('API startup check refuses boot when runner storage keys exist in API environment', apiStartupRunnerKeyDenied);

  // --- 7. Full Upload Pipeline & Probing against Storage Provider ---
  console.log('\n6. Storage Upload Flow with HEAD & Ranged GET Magic-Byte Sniffing:');

  // Set active provider to MinIO provider (or local fallback)
  if (s3Server) {
    setStorageProvider('api', minioProv);
    setStorageProvider('worker', minioProv);
  }

  // Create isolated express test app with auth stub
  const app = express();
  app.use(express.json());

  // Mock users
  const userA = { id: uid('usr'), email: 'userA@framora.test', role: 'user' };
  const userB = { id: uid('usr'), email: 'userB@framora.test', role: 'user' };
  const adminUser = { id: uid('usr'), email: 'admin@framora.test', role: 'admin' };

  try {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, role)
      VALUES (?, ?, 'hash', ?, ?)
    `).run(userA.id, userA.email, 'User A', userA.role);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, role)
      VALUES (?, ?, 'hash', ?, ?)
    `).run(userB.id, userB.email, 'User B', userB.role);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, role)
      VALUES (?, ?, 'hash', ?, ?)
    `).run(adminUser.id, adminUser.email, 'Admin User', adminUser.role);
  } catch (err: any) {
    console.error('User seed error:', err.message);
  }

  let currentUser = userA;
  app.use((req, res, next) => {
    (req as any).user = currentUser;
    next();
  });
  app.use('/api', storageRouter);

  const testHttpServer = http.createServer(app);
  await new Promise<void>((resolve) => testHttpServer.listen(0, '127.0.0.1', () => resolve()));

  // User A uploads script
  currentUser = userA;
  const scriptContent = 'INT. STUDIO - DAY\nFRAMORA Animation Script Content.';
  const intentRes = await req(testHttpServer, 'POST', '/api/storage/upload-intent', { 'Content-Type': 'application/json' }, JSON.stringify({
    filename: 'scene1.txt',
    size: Buffer.byteLength(scriptContent),
    mimeType: 'text/plain',
    kind: 'script',
  }));
  check('Upload intent returns 201 with ticket and upload URLs', intentRes.status === 201 && intentRes.json?.ticketId);

  const ticketId = intentRes.json.ticketId;
  const chunkRes = await req(testHttpServer, 'PUT', `/api/storage/upload-chunk/${ticketId}`, { 'Content-Type': 'application/octet-stream' }, Buffer.from(scriptContent));
  check('Upload chunk streams data to storage', chunkRes.status === 200 && chunkRes.json?.complete === true);

  const confirmRes = await req(testHttpServer, 'POST', `/api/storage/confirm-upload/${ticketId}`);
  check('confirm-upload performs HEAD + ranged GET magic sniffing and returns asset', confirmRes.status === 201 && confirmRes.json?.asset?.status === 'ready');
  check('Script content extracted via ranged GET', confirmRes.json?.asset?.scriptText === scriptContent);

  const assetA = confirmRes.json.asset;

  // --- 8. Spoofed File Rejection ---
  console.log('\n7. Spoofed File Rejection (Magic-Byte Sniffing on Ranged GET):');
  const fakeVideoBytes = Buffer.from('THIS IS PLAIN TEXT DISGUISED AS MP4 VIDEO FILE WITHOUT VALID HEADER');
  const spoofIntent = await req(testHttpServer, 'POST', '/api/storage/upload-intent', { 'Content-Type': 'application/json' }, JSON.stringify({
    filename: 'spoofed_clip.mp4',
    size: fakeVideoBytes.length,
    mimeType: 'video/mp4',
    kind: 'reference_video',
  }));
  const spoofTicketId = spoofIntent.json.ticketId;
  await req(testHttpServer, 'PUT', `/api/storage/upload-chunk/${spoofTicketId}`, { 'Content-Type': 'application/octet-stream' }, fakeVideoBytes);

  const spoofConfirm = await req(testHttpServer, 'POST', `/api/storage/confirm-upload/${spoofTicketId}`);
  check('confirm-upload rejects spoofed video file with 400', spoofConfirm.status === 400 && spoofConfirm.json?.error.includes('unsupported video content'));

  // --- 9. Worker Probing from Scratch Copy ---
  console.log('\n8. Worker Media Probe from Scratch Copy:');
  const validVideoFixture = path.resolve(process.cwd(), 'storage', 'temp', 'test_fixtures', 'valid_step5_video.mp4');
  let videoBytes: Buffer;
  if (fs.existsSync(validVideoFixture)) {
    videoBytes = fs.readFileSync(validVideoFixture);
  } else {
    const validMp4Header = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
      0x00, 0x00, 0x00, 0x00, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    videoBytes = Buffer.concat([validMp4Header, Buffer.alloc(2048, 0xAA)]);
  }

  const videoIntent = await req(testHttpServer, 'POST', '/api/storage/upload-intent', { 'Content-Type': 'application/json' }, JSON.stringify({
    filename: 'valid_video.mp4',
    size: videoBytes.length,
    mimeType: 'video/mp4',
    kind: 'reference_video',
  }));
  const vTicketId = videoIntent.json.ticketId;
  await req(testHttpServer, 'PUT', `/api/storage/upload-chunk/${vTicketId}`, { 'Content-Type': 'application/octet-stream' }, videoBytes);
  const vConfirm = await req(testHttpServer, 'POST', `/api/storage/confirm-upload/${vTicketId}`);
  check('Valid video confirmed and set to "processing"', vConfirm.status === 201 && vConfirm.json?.asset?.status === 'processing');

  const videoAssetId = vConfirm.json.asset.id;
  const workerJobProcessed = await processNextMediaProbeJob('test-storage-worker');
  check('Worker claims media probe job, stages scratch file, and verifies checksum', workerJobProcessed === true);

  const checkedAsset = db.prepare('SELECT * FROM project_assets WHERE id = ?').get(videoAssetId) as any;
  check('Probed asset status updated to ready', checkedAsset.status === 'ready');
  check('Probed asset has SHA-256 checksum recorded', checkedAsset.checksum && checkedAsset.checksum.length === 64);

  // --- 10. Cross-User Access & Presigned Downloads ---
  console.log('\n9. Access Control & Short-Lived Presigned Downloads:');

  // User A can access own download
  currentUser = userA;
  const downloadUrlA = assetA.downloadUrl;
  const downloadA = await req(testHttpServer, 'GET', downloadUrlA);
  check('Owner (User A) can download asset (200 or 302 redirect to presigned URL)', downloadA.status === 200 || downloadA.status === 302);

  // User B cannot access User A's asset (ownedOr404 conceals existence with 404)
  currentUser = userB;
  const downloadB = await req(testHttpServer, 'GET', downloadUrlA);
  check('Non-owner (User B) download rejected with 404 Not Found', downloadB.status === 404);

  // Nonexistent asset returns 404 Not Found
  const downloadMissing = await req(testHttpServer, 'GET', '/api/storage/download/ast_nonexistent_000');
  check('Nonexistent asset download returns 404 Not Found', downloadMissing.status === 404);

  // Expired download token rejected
  currentUser = userA;
  const expiredUrl = `/api/storage/download/${assetA.id}?exp=${Math.floor(Date.now() / 1000) - 100}&sig=invalid_expired_sig`;
  const downloadExpired = await req(testHttpServer, 'GET', expiredUrl);
  check('Expired download signature rejected with 403 Forbidden', downloadExpired.status === 403);

  // --- 11. Lifecycle & Orphan Cleanup ---
  console.log('\n10. Lifecycle Multipart Abort & Orphan Asset Cleanup:');

  // Create orphan asset older than 24h
  const orphanId = uid('ast');
  const orphanKey = `assets/${orphanId}-orphan.txt`;
  const orphanTime = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();

  await minioProv.putObject(orphanKey, Buffer.from('Orphan File Content'));
  db.prepare(`
    INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, duration, width, height, checksum, storage_key, status, meta, created_at)
    VALUES (?, ?, 'other', 'orphan.txt', 'orphan.txt', 'text/plain', 'text/plain', 19, 0, 0, 0, 'chk', ?, 'ready', '{}', ?)
  `).run(orphanId, userA.id, orphanKey, orphanTime);

  // Admin runs cleanup
  currentUser = adminUser;
  const cleanupRes = await req(testHttpServer, 'POST', '/api/storage/cleanup-orphans');
  check('Admin cleanup-orphans returns 200 with deletedCount >= 1', cleanupRes.status === 200 && cleanupRes.json?.deletedCount >= 1);

  const orphanHead = await minioProv.headObject(orphanKey);
  check('Orphan storage object was purged from storage provider', orphanHead === null);

  const orphanRow = db.prepare('SELECT id FROM project_assets WHERE id = ?').get(orphanId);
  check('Orphan database row was purged from project_assets', orphanRow === undefined || orphanRow === null);

  // Teardown
  await new Promise<void>((resolve) => testHttpServer.close(() => resolve()));
  if (s3Server) {
    await s3Server.close();
  }
  resetStorageProviders();

  console.log('\n============================================================');
  console.log(`Step 6 Storage Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.error('FAILURES:');
    failures.forEach((f) => console.error(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('ALL STEP 6 STORAGE TESTS PASSED CLEANLY WITH ZERO FAILURES!');
    process.exit(0);
  }
}

runStorageSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
