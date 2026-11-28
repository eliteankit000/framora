# FRAMORA — Configuration B Storage & Malware Scan Verification

**Date:** 2026-11-27

- **Cloudflare R2 (Private Bucket):** `S3StorageProvider` + `storage.ts` enforce private buckets, presigned GET URLs, magic-byte sniffing, and `ownedOr404` (`step6-storage-provider.test.ts` 37/37). Live R2 bucket provisioning pending.
- **ClamAV Sidecar:** Configured in `docker-compose.prod.yml` (`clamav/clamav:stable`, `2048M` limit). Code enforces `scanBufferForMalware()` in both `/upload` & `/confirm-upload`, persists `scan_status` & `asset_scan_results`, and fails closed (`503`) when `clamscan` is absent in production (`audit-remediation.test.ts` 7/7). Live `clamd` verification pending Linux Docker host.
