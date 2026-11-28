# FRAMORA remaining filename migration plan

Status: **BLOCKED — planning and synthetic rehearsal only**, 2026-11-13. The owner authorized renaming the project, database and security-copy folders subject to safeguards. This plan does not assert production readiness or authorize unrelated security, account, MFA or infrastructure changes.

## Scope and evidence

- Project directory moved to `/home/user/framora`; the two uploaded MFA design files have been renamed. Their contents and historical records were retained.
- The live project database is `data/vistoon.db` with WAL/SHM sidecars. `server/db.ts` opens that name directly and enables WAL. It may create a new database if the expected path is absent, so an uncoordinated rename risks apparent data loss. `scripts/boot.sh` checks the old path and may start with an empty database; it also has independently documented unsafe process-management behavior. Do not use it as the migration supervisor.
- `tests/isolated_regression.py` contains old database names and an absolute reference to `/home/user/vistoon-security-backup`; its existing integration procedure copies sensitive data and is not authorized for this rehearsal. Historical audit reports also contain old paths; do not rewrite history.
- Security-copy roots `/home/user/vistoon-security-backup`, `/home/user/vistoon-security-test` and `/home/user/vistoon-security-original` were observed at mode 0755; `/home/user` was 0700. Prior observations found the backup database at 0644. Snapshot restoration has reverted owner-only modes previously. Names and contents inside security copies have not been fully inventoried.
- Potential targets `/home/user/framora-security-backup`, `/home/user/framora-security-test`, `/home/user/framora-security-original`, and `data/framora.db` were absent at the initial preflight. Recheck immediately before any operation.

## Prerequisites and stop conditions

1. Establish a maintenance window and prevent application, supervisor, tests and other writers from reopening the database. Inspect process working directories and open file handles; inability to establish exclusive access is a stop. Do not use `scripts/boot.sh` to kill processes.
2. Resolve and repeatedly verify owner-only protection for the three sensitive copies, their contents, and any new backup location, including after workspace restoration. Use only the previously approved permission scope; obtain additional approval if a broader fix or different storage is needed. No ordinary Drive or external service without separately approved protection. Stop if permissions cannot be reliably maintained or integrity cannot be established.
3. Recheck source and destination existence, filesystem boundaries, available capacity, and rollback feasibility. Do not overwrite a target. Recalculate storage and apply the existing 70/85/95 percent warnings.
4. Preserve a verified, access-controlled SQLite-consistent backup made with the SQLite backup API or another approved consistent method, not a naive copy of an active database. Verify the backup independently with `integrity_check`; record only non-sensitive evidence. Do not expose private records or secrets. Do not proceed if backup creation or verification is not approved or fails.
5. Prepare and review a fail-closed application change: existing installations must refuse startup if the expected database is missing or both old and new paths exist; no silent creation or fallback to the old path. Define separate, explicitly authorized provisioning for a genuinely new installation. Update `server/db.ts`, relevant safe boot checks and tests together, preserving the production guard. Do not modify unrelated authentication or schema. Verify changes with disposable synthetic databases before touching live data. Resolve unsafe startup behavior separately rather than invoking it.

## Offline database migration proposal

- With writers stopped and exclusive access established, take and verify the consistent backup, then perform and verify a successful SQLite WAL checkpoint while the database is safely open. Close every connection and confirm no old WAL/SHM remain and no process has the database open. If sidecars persist, contain uncheckpointed changes, or their status is uncertain, **stop**; never discard or independently rename them. Checkpointing and opening the real database can modify its files and require the approved maintenance procedure.
- Recheck that `framora.db` and its sidecar target names do not exist. Rename the checkpointed main database within the same filesystem without overwriting. The code and data switch is not atomic as a whole: keep services stopped throughout, maintain an explicit operation log, and verify the selected path before restart.
- With controlled tooling, run an integrity check and non-sensitive aggregate consistency checks against the renamed database; verify that no new empty old database or unintended target was created. Record results without private contents. Run isolated tests with synthetic data, not the existing production-copying harness.
- Start only the approved non-production service using a safe startup method; verify it uses the intended path and preserves key user-facing functionality without changing accounts or MFA. Production remains blocked. If any verification fails, stop all processes and follow rollback; do not claim completion.

## Security-copy directories

Each copy is sensitive evidence. First inventory names and reference dependencies without exposing contents, verify owner-only protections and integrity under an approved method, and confirm destination names are absent. Rename each directory on the same filesystem only after these safeguards are verified. Preserve permissions and contents, update active operational references such as the isolated regression test only as appropriate, and add old-to-new mappings to the ledger; retain historical audit text as historical evidence. Verify permissions and integrity again after each move and after workspace restoration. Stop on any mismatch. Renames within the copies require a separate detailed inventory and assessment; do not assume this plan authorizes changes to their evidence contents.

## Rollback

Stop all access first. Before any new writes, reverse the individual same-filesystem directory/database renames only after confirming old destinations are absent, and revert the coordinated path changes. If the renamed database has received writes or WAL state is uncertain, do not rename or restore blindly: preserve current files and consult the verified backup and operation log to plan recovery, with explicit restore approval. Never overwrite a database or backup. Preserve audit history.

## Rehearsal and remaining acceptance

A disposable, owner-only synthetic SQLite fixture was created under the workspace. Its WAL database was backed up with SQLite's backup API, integrity-checked, checkpointed, closed, renamed, reopened and checked, then renamed back and checked. The fixture was deleted by its temporary-directory cleanup. **PASS for that limited synthetic scenario only**; it did not exercise project code, live data, concurrent writers, interruptions, production deployment, permissions restoration, or security-copy renames.

**BLOCKED:** verified protected live backup, durable backup permissions, fail-closed path switching, actual migration, safe startup and post-migration integration checks. No live database or security-copy changes were made in this planning task.
