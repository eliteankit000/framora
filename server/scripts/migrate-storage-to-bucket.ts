/**
 * Storage Migration Script: Local Disk -> S3 / MinIO Bucket
 *
 * Copies existing local files to the configured storage bucket,
 * verifies SHA-256 checksums, updates storage_key references in the database,
 * and preserves all original local files on disk.
 *
 * Run with: npx tsx server/scripts/migrate-storage-to-bucket.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from '../db.ts';
import { getStorageProvider } from '../lib/storage/index.ts';

interface AssetRow {
  id: string;
  storage_key: string;
  filename: string;
  original_name: string;
  checksum: string;
  size: number;
  mime: string;
}

export async function runStorageMigration(): Promise<{
  inspected: number;
  migrated: number;
  skipped: number;
  errors: number;
}> {
  console.log('======================================================');
  console.log('--- FRAMORA STORAGE MIGRATION: LOCAL -> BUCKET ---');
  console.log('======================================================\n');

  const provider = getStorageProvider('api');
  console.log(`Target Storage Provider: ${provider.name.toUpperCase()} (Bucket: ${provider.bucket})`);

  let assets: AssetRow[] = [];
  try {
    assets = db.prepare(`
      SELECT id, storage_key, filename, original_name, checksum, size, mime
      FROM project_assets
      ORDER BY created_at ASC
    `).all() as AssetRow[];
  } catch (err: any) {
    console.error('Failed to query project_assets:', err.message);
    throw err;
  }

  console.log(`Found ${assets.length} total assets in project_assets table.\n`);

  let inspected = 0;
  let migrated = 0;
  let skipped = 0;
  let errors = 0;

  for (const asset of assets) {
    inspected++;
    const currentKey = asset.storage_key || '';

    // Check if asset is pointing to a local file
    const absLocalPath = path.isAbsolute(currentKey)
      ? currentKey
      : path.resolve(process.cwd(), currentKey);

    const existsLocally = fs.existsSync(absLocalPath) && fs.statSync(absLocalPath).isFile();

    // Target key in bucket
    const targetKey = currentKey.startsWith('assets/')
      ? currentKey
      : `assets/${asset.filename || path.basename(currentKey)}`;

    if (!existsLocally) {
      // Check if it already exists in the bucket
      const inBucket = await provider.headObject(targetKey);
      if (inBucket) {
        if (currentKey !== targetKey) {
          db.prepare('UPDATE project_assets SET storage_key = ? WHERE id = ?').run(targetKey, asset.id);
          console.log(`  [UPDATED KEY] Asset ${asset.id}: Updated key from "${currentKey}" to "${targetKey}"`);
        }
        skipped++;
      } else {
        console.warn(`  [MISSING] Asset ${asset.id}: Neither local file nor bucket object found (${currentKey})`);
        errors++;
      }
      continue;
    }

    try {
      // 1. Read local file & compute SHA-256
      const fileBytes = fs.readFileSync(absLocalPath);
      const computedSha256 = crypto.createHash('sha256').update(fileBytes).digest('hex');

      // 2. Verify checksum against database if recorded
      if (asset.checksum && asset.checksum.length === 64 && asset.checksum !== computedSha256) {
        console.warn(
          `  [CHECKSUM MISMATCH] Asset ${asset.id}: recorded ${asset.checksum} vs computed ${computedSha256}. Using computed checksum.`
        );
      }

      // 3. Upload file to target bucket
      await provider.putObject(targetKey, fileBytes, asset.mime || 'application/octet-stream', {
        assetId: asset.id,
        originalName: asset.original_name || '',
      });

      // 4. Verify upload via HEAD request
      const head = await provider.headObject(targetKey);
      if (!head || head.size !== fileBytes.length) {
        throw new Error(`Upload verification failed: expected size ${fileBytes.length}, got ${head?.size}`);
      }

      // 5. Update database storage_key and checksum
      db.prepare(`
        UPDATE project_assets
        SET storage_key = ?, checksum = ?, size = ?
        WHERE id = ?
      `).run(targetKey, computedSha256, fileBytes.length, asset.id);

      migrated++;
      console.log(
        `  ✓ [MIGRATED] Asset ${asset.id} (${(fileBytes.length / 1024).toFixed(1)} KB) -> "${targetKey}" (SHA-256: ${computedSha256.slice(0, 12)}...)`
      );
      console.log(`     [PRESERVED] Local file preserved on disk at: ${absLocalPath}`);
    } catch (err: any) {
      console.error(`  ✗ [ERROR] Failed to migrate asset ${asset.id}: ${err.message}`);
      errors++;
    }
  }

  console.log('\n======================================================');
  console.log('MIGRATION SUMMARY:');
  console.log(`  Total Inspected:       ${inspected}`);
  console.log(`  Successfully Migrated: ${migrated}`);
  console.log(`  Already in Bucket:     ${skipped}`);
  console.log(`  Errors / Missing:      ${errors}`);
  console.log('  Local Files Status:    PRESERVED ON DISK (NOT DELETED)');
  console.log('======================================================\n');

  return { inspected, migrated, skipped, errors };
}

// Run standalone if directly invoked
if (process.argv[1]?.includes('migrate-storage-to-bucket')) {
  runStorageMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal migration error:', err);
      process.exit(1);
    });
}
