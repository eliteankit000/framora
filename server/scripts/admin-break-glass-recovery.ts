/**
 * FRAMORA Dual-Custody Break-Glass Admin Recovery Utility (D-11 / OPERATIONS.md §13.4)
 *
 * Usage:
 *   npx tsx server/scripts/admin-break-glass-recovery.ts --user <target_user_id> --approver1 <admin1_id> --approver2 <admin2_id>
 */
import crypto from 'node:crypto';
import { db, uid, now, logAudit } from '../db.ts';

function parseArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

const targetUserId = parseArg('--user');
const approver1Id = parseArg('--approver1');
const approver2Id = parseArg('--approver2');

if (!targetUserId || !approver1Id || !approver2Id) {
  console.error('Usage: npx tsx server/scripts/admin-break-glass-recovery.ts --user <id> --approver1 <admin1_id> --approver2 <admin2_id>');
  process.exit(1);
}

if (approver1Id === approver2Id || approver1Id === targetUserId || approver2Id === targetUserId) {
  console.error('Dual-custody violation: approver1, approver2, and target user must be three distinct identities.');
  process.exit(1);
}

const target = db.prepare('SELECT id, email, role, status FROM users WHERE id = ?').get(targetUserId) as any;
if (!target || target.role !== 'admin') {
  console.error('Target user not found or is not an administrator.');
  process.exit(1);
}

const a1 = db.prepare("SELECT id, email, role, status, mfa_enabled FROM users WHERE id = ? AND role = 'admin' AND status = 'active' AND mfa_enabled = TRUE").get(approver1Id) as any;
const a2 = db.prepare("SELECT id, email, role, status, mfa_enabled FROM users WHERE id = ? AND role = 'admin' AND status = 'active' AND mfa_enabled = TRUE").get(approver2Id) as any;
if (!a1 || !a2) {
  console.error('Both approvers must be active, MFA-enrolled administrators.');
  process.exit(1);
}

const rawToken = crypto.randomBytes(32).toString('base64url');
const tokenHash = crypto.createHash('sha256').update(`framora-token:admin_break_glass:${rawToken}`).digest('hex');
const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
const tokenId = uid('tok');

db.transaction(() => {
  db.prepare(`UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'admin_break_glass' AND used_at IS NULL`)
    .run(now(), target.id);
  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_by, created_at)
     VALUES (?, ?, 'admin_break_glass', ?, ?, ?, ?)`,
  ).run(tokenId, target.id, tokenHash, expiresAt, `${a1.id},${a2.id}`, now());
  logAudit(a1.id, a1.email, 'admin.mfa_break_glass_recovery', 'user', target.id, {
    approver1: a1.id,
    approver2: a2.id,
    tokenId,
    expiresAt,
  });
})();

console.log('Break-glass recovery token issued (valid 15 minutes, single-use, requires fresh password + MFA re-enrollment).');
console.log(`Target: ${target.id} | Expires: ${expiresAt}`);
console.log(`Recovery Token (deliver out-of-band, do not log): ${rawToken}`);
db.close();
