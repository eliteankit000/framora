# VISTOON workspace storage audit

**Read-only inventory, 2026-11-13.** No files were deleted, moved or uploaded, and no Drive folders were created. This report and an empty archive manifest are the only planned writes. Figures below are a point-in-time snapshot taken before these two small reports were written.

## Scope, usage and thresholds

- Scope: all regular files under `/home/user`, including the active app and the three historical security copies. Symlinks are counted separately and not followed. SHA-256 was calculated for files in same-size candidate groups; zero-length duplicates were omitted.
- Logical file sizes: **85,599,756 bytes (81.63 MiB)**, **2,064 regular files**, zero symlinks. Allocated filesystem blocks from `du -B1`: **90,474,496 bytes (86.28 MiB)**, including directory and block overhead. Neither measurement is the platform's authoritative quota meter.
- At the stated 128 MiB reference, logical usage is approximately **63.8%**; at a 128 MB decimal reference it is **66.9%**. Both are below 70%; if the platform meter uses different accounting, its value takes precedence. The workspace snapshot is best effort and may cap around 128 MB/10,000 files. No listed snapshot-excluded dependency or build directories were present during this scan.
- Top-level logical totals: `vistoon-security-test` 29,399,220 bytes / 707 files; `vistoon` 27,734,976 / 686; `vistoon-security-backup` 27,723,935 / 609; `vistoon-security-original` 741,625 / 61. One zero-byte file exists at workspace root.

## Security and permissions

The backup and historical test copy contain authentication data, potentially compromised credentials/MFA material, or private media. They are **SENSITIVE**, not ordinary Drive archive candidates. On this workspace restoration the backup directory is mode **0755** and its database **0644**, despite prior owner-only restrictions. `/home/user` is mode **0700**, which limits traversal by other local users, but this is not equivalent to restoring defense-in-depth permissions on the backup itself. The historical test/original directories also show 0755. This read-only audit did not change permissions. **Urgent recommendation:** after approval, restore owner-only permissions and verify after every restore; do not upload these copies. SQLite backup integrity and media contents were not revalidated by this storage-only audit.

## Largest 10 directories (inclusive logical file bytes)

| Directory under `/home/user` | Bytes | MiB |
|---|---:|---:|
| `vistoon-security-test` | 29,399,220 | 28.04 |
| `vistoon` | 27,734,976 | 26.45 |
| `vistoon-security-backup` | 27,723,935 | 26.44 |
| `vistoon-security-test/storage` | 27,278,289 | 26.01 |
| `vistoon/storage` | 26,425,257 | 25.20 |
| `vistoon-security-backup/storage` | 26,425,257 | 25.20 |
| `vistoon-security-test/storage/cache` | 23,863,048 | 22.76 |
| `vistoon/storage/cache` | 22,020,340 | 21.00 |
| `vistoon-security-backup/storage/cache` | 22,020,340 | 21.00 |
| `vistoon-security-test/storage/cache/ws` | 16,507,183 | 15.74 |

Directories overlap; **do not sum this table**.

## Largest 20 files

Paths are relative to `/home/user`. Media, databases, archives and generated intermediates may contain private or security-sensitive data; this list is not upload approval.

| # | Path | Bytes |
|---:|---|---:|
| 1 | `vistoon/storage/assets/demo-voiceover-bed.wav` | 2,116,878 |
| 2 | `vistoon-security-test/storage/assets/demo-voiceover-bed.wav` | 2,116,878 |
| 3 | `vistoon-security-backup/storage/assets/demo-voiceover-bed.wav` | 2,116,878 |
| 4 | `vistoon-security-test/data/vistoon.db-wal` | 799,312 |
| 5 | `vistoon-security-backup/source.tar` | 798,720 |
| 6 | `vistoon/storage/cache/ws/job_371e40e2138807c5affaee67/mastered.mp4` | 686,606 |
| 7 | `vistoon-security-test/storage/cache/ws/job_371e40e2138807c5affaee67/mastered.mp4` | 686,606 |
| 8 | `vistoon-security-backup/storage/cache/ws/job_371e40e2138807c5affaee67/mastered.mp4` | 686,606 |
| 9 | `vistoon/storage/outputs/job_2fe2b64b0a2f88d2927c788d.mp4` | 682,711 |
| 10 | `vistoon/storage/cache/ws/job_a35f93dbe653b6fea0ab5776/mastered.mp4` | 682,711 |
| 11 | `vistoon/storage/cache/ws/job_a1bf30bbb19c3627cb802821/mastered.mp4` | 682,711 |
| 12 | `vistoon/storage/cache/ws/job_996cb01086c69d60df5ab7b4/mastered.mp4` | 682,711 |
| 13 | `vistoon/storage/cache/ws/job_2fe2b64b0a2f88d2927c788d/mastered.mp4` | 682,711 |
| 14 | `vistoon/storage/cache/ws/job_28d8104a7f7b1e93a62961f3/mastered.mp4` | 682,711 |
| 15 | `vistoon-security-test/storage/outputs/job_9eb3e54f83d691d7c84c6a5a.mp4` | 682,711 |
| 16 | `vistoon-security-test/storage/cache/ws/job_a35f93dbe653b6fea0ab5776/mastered.mp4` | 682,711 |
| 17 | `vistoon-security-test/storage/cache/ws/job_a1bf30bbb19c3627cb802821/mastered.mp4` | 682,711 |
| 18 | `vistoon-security-test/storage/cache/ws/job_9eb3e54f83d691d7c84c6a5a/mastered.mp4` | 682,711 |
| 19 | `vistoon-security-test/storage/cache/ws/job_996cb01086c69d60df5ab7b4/mastered.mp4` | 682,711 |
| 20 | `vistoon-security-test/storage/cache/ws/job_2fe2b64b0a2f88d2927c788d/mastered.mp4` | 682,711 |

## File counts and duplicates

Top extensions: PNG 1,368; JSON 327; MP4 95; TS 75; TSX 63; TXT 62; PY 12; MD 10; no extension 7; JS 6; SH 6; ZIP 6. Direct file counts: historical test shot cache 303; active shot cache 282; backup shot cache 282. Remaining directories contain fewer individual files.

SHA-256 found **199 nonempty duplicate-content groups**, with **73,139,591 bytes (69.75 MiB)** beyond one copy per group. This is a mathematical upper bound, **not safe reclaimable space**: duplicates cross active jobs, runtime files, security evidence and the protected backup. Examples: a 682,711-byte MP4 appears 19 times; a 236,307-byte MP4 appears 25 times; the 2,116,878-byte WAV appears three times. No deduplication or file removal was performed.

## Classification and candidate review

- **ACTIVE / IMPORTANT — retain:** `vistoon/src`, `server`, `scripts`, `tests`, `docs`, `package.json`, lockfile, configuration, renderer/Python integration, current database, `storage/assets`, `storage/outputs`, `storage/storyboards` and `storage/styles`. `node_modules` and `dist` are absent because the platform does not snapshot them; dependencies can be restored by the existing dependency script, but must not be removed casually while in use.
- **SENSITIVE — no ordinary Drive upload:** all SQLite databases/WAL/SHM files, historical backups/test copies, generated job material, user assets/outputs and logs that may contain authentication or private content. `.env.example` is a configuration template, but must still be reviewed before any sharing; source archives may contain legacy demo credential references. The protected compromised backup is not a deletion candidate.
- **REGENERATABLE / TEMPORARY — only after dependency review:** `vistoon/storage/cache/shots` is 6,777,303 bytes; `vistoon/storage/cache/ws` is 15,177,978 bytes. Cache frames can be used to resume jobs: the current database has **3 jobs awaiting review** and 4 completed. Of cache workspaces, 18 directories (13,106,841 bytes) have no matching current job record, 4 completed directories total 1,869,330 bytes, and 3 awaiting-review directories total 201,807 bytes. A directory without a current job is only a candidate for investigation, not proof it is safe or free of evidence. Do not delete the awaiting-review workspaces. `server/lib/jobs.ts` reads workspace episode/timeline/frames when continuing jobs and uses the shot cache.
- **ARCHIVE / review candidates:** the historical `vistoon-security-test` copy totals 29,399,220 bytes, including 23,863,048 bytes in its cache. It contains sensitive material and historical test evidence; determine evidence/restore requirements and isolate verified unique content before any deletion or encrypted archive. `vistoon-security-original` is 741,625 bytes of historical source/evidence; review before considering it for any archive. The actual security backup is preserved.
- **Old outputs / intermediate media:** completed outputs and previews are potentially private and may be referenced by the database. Do not assume completed MP4s or style examples can be removed. WAV and MP4 duplicates may be intentional and cross security boundaries.

## Recovery estimates and proposed plan

**Actually approved or verified safe to delete: 0 bytes.** Potential investigation scope—not additive and not guaranteed reclaimable—is 13,106,841 bytes (12.50 MiB) in unmatched active job workspaces, or 29,399,220 bytes (28.04 MiB) in the historical test copy. These overlap with the duplicate total; do not add them. The backup's 27,723,935 bytes and all live user data are explicitly excluded from cleanup. Recoverable space must be recalculated per individually approved file after reference/evidence checks.

1. Restore backup/test-copy owner-only permissions with approval; retain backup in place.
2. Review unmatched job workspaces and historical test copy against DB references and security-evidence requirements. Do not delete active/reviewable jobs or the only backup.
3. After separate approval of archive destinations and exact non-sensitive files, locate or create the requested `VISTOON` Drive structure, review Drive access controls, upload only approved content, check existing hashes/duplicates, verify upload and record manifest entries. Do not put user media, databases or compromised backup in ordinary Drive folders.
4. Request **specific deletion approval** only after dependency checks and, where needed, confirmed restorable archives; test builds and application behavior afterward.

## Drive integration

The authenticated Google Drive connector validates successfully. Tool schemas advertise listing/search, file metadata, folder creation, upload (workspace file up to 100 MB through `upload_file`), download, trash and permanent deletion. These are advertised capabilities, not proof that the connected account has permission on any particular destination. The connection did not provide account identity in credential validation, so the account name/email is **not established**. A search found no accessible non-trashed folder named exactly `VISTOON`; it may exist under another name or outside the connection's visibility. No folders were created and no uploads or deletions were attempted. Drive hash/download verification remains untested. See `GOOGLE_DRIVE_ARCHIVE_MANIFEST.md`.
