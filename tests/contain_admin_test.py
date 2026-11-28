#!/usr/bin/env python3
"""Tests containment using a synthetic temporary database only."""
import hashlib
import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
script = root / 'scripts' / 'contain-admin.py'
with tempfile.TemporaryDirectory(prefix='vistoon-containment-test-') as temp:
    dbfile = Path(temp) / 'isolated.db'
    db = sqlite3.connect(dbfile)
    db.executescript('''CREATE TABLE users(id TEXT PRIMARY KEY,role TEXT,status TEXT,password_hash TEXT,mfa_secret TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,revoked_at TEXT);
    CREATE TABLE audit_logs(id TEXT,actor_id TEXT,actor_email TEXT,action TEXT,entity_type TEXT,entity_id TEXT,details TEXT,created_at TEXT);
    CREATE TABLE projects(id TEXT,user_id TEXT);''')
    db.executemany('INSERT INTO users VALUES (?,?,?,?,?)', [('admin-fixture','admin','active','old-test-hash','fixture-only'), ('user-fixture','user','active','user-test-hash',None)])
    db.executemany('INSERT INTO sessions VALUES (?,?,?)', [('a','admin-fixture',None),('b','admin-fixture','already-revoked'),('c','user-fixture',None)])
    db.execute('INSERT INTO projects VALUES (?,?)', ('project-fixture','user-fixture'))
    db.commit()
    def run(*args):
        return subprocess.run([sys.executable, str(script), '--database', str(dbfile), '--admin-id', 'admin-fixture', *args], text=True, capture_output=True)
    no_confirmation = run()
    assert no_confirmation.returncode != 0
    assert db.execute("SELECT status FROM users WHERE id='admin-fixture'").fetchone()[0] == 'active'
    result = run('--confirm-offline-backup')
    assert result.returncode == 0
    admin = db.execute("SELECT role,status,password_hash,mfa_secret FROM users WHERE id='admin-fixture'").fetchone()
    assert admin[0:2] == ('admin','suspended') and admin[2] != 'old-test-hash' and admin[2].startswith('scrypt$') and admin[3] == 'fixture-only'
    assert db.execute("SELECT revoked_at FROM sessions WHERE id='a'").fetchone()[0] is not None
    assert db.execute("SELECT revoked_at FROM sessions WHERE id='b'").fetchone()[0] == 'already-revoked'
    assert db.execute("SELECT revoked_at FROM sessions WHERE id='c'").fetchone()[0] is None
    assert db.execute("SELECT status,password_hash FROM users WHERE id='user-fixture'").fetchone() == ('active','user-test-hash')
    assert db.execute('SELECT count(*) FROM projects').fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM audit_logs WHERE action='security.admin_contained'").fetchone()[0] == 1
    assert 'scrypt$' not in result.stdout + result.stderr and 'fixture-only' not in result.stdout + result.stderr
    assert run('--confirm-offline-backup').returncode != 0
    print('PASS: isolated containment, rollback/confirmation, scoped session revocation, preserved user/project, audit and repeat refusal')
    db.close()
