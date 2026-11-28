#!/usr/bin/env python3
"""Offline account containment; run only after an independent verified backup.

This disables the selected administrator, replaces its password with an unknown
random credential and revokes that account's sessions in one transaction. It
preserves the existing MFA field for a separately approved migration/recovery.
It is deliberately NOT a bootstrap or account recovery mechanism.
"""
import argparse
import base64
import datetime
import hashlib
import json
import secrets
import sqlite3
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--database', required=True)
    parser.add_argument('--admin-id', required=True)
    parser.add_argument('--confirm-offline-backup', action='store_true')
    args = parser.parse_args()
    if not args.confirm_offline_backup:
        parser.error('A verified backup and an offline application are required.')
    db = sqlite3.connect('file:' + args.database + '?mode=rw', uri=True, timeout=5, isolation_level=None)
    db.execute('PRAGMA foreign_keys = ON')
    try:
        db.execute('BEGIN IMMEDIATE')
        row = db.execute('SELECT role, status FROM users WHERE id = ?', (args.admin_id,)).fetchone()
        if row is None or row[0] != 'admin' or row[1] != 'active':
            raise ValueError('Target must be an existing active administrator.')
        password = secrets.token_urlsafe(48)
        salt = secrets.token_bytes(16)
        digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1, dklen=32, maxmem=128*1024*1024)
        stored = 'scrypt$16384$8$1$' + base64.b64encode(salt).decode() + '$' + base64.b64encode(digest).decode()
        ts = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
        db.execute("UPDATE users SET password_hash=?, status='suspended' WHERE id=?", (stored, args.admin_id))
        cur = db.execute('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', (ts, args.admin_id))
        revoked = cur.rowcount
        db.execute('INSERT INTO audit_logs (id,actor_id,actor_email,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?,?)',
                   ('aud_' + secrets.token_hex(16), None, None, 'security.admin_contained', 'user', args.admin_id,
                    json.dumps({'actor': 'offline operator', 'sessions_revoked': revoked, 'mfa_reenrollment_required': True}), ts))
        db.execute('COMMIT')
        print(f'Administrator contained; {revoked} unrevoked sessions revoked. Account is suspended pending secure recovery and MFA re-enrollment.')
    except Exception:
        if db.in_transaction: db.execute('ROLLBACK')
        print('Containment failed; no changes committed.', file=sys.stderr)
        raise
    finally:
        db.close()


if __name__ == '__main__':
    main()
