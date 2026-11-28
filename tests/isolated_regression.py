#!/usr/bin/env python3
"""Run regression tests with a short-lived local-only DB, storage and random admin.

Requires NODE_ENV=test; accepts no target path or credentials. Copies the supplied
workspace database and media into a private temporary directory and never writes
to the workspace database. Do not use on a publicly reachable development host.
"""
import base64
import datetime
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time

if os.environ.get('NODE_ENV') != 'test':
    print('Refusing fixture: NODE_ENV must be test.', file=sys.stderr)
    sys.exit(2)
root = Path(__file__).resolve().parents[1]
if not (root / 'node_modules' / '.bin' / 'tsx').exists():
    raise SystemExit('Dependencies missing; install before running tests.')

def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1, dklen=32, maxmem=128*1024*1024)
    return 'scrypt$16384$8$1$' + base64.b64encode(salt).decode() + '$' + base64.b64encode(digest).decode()

def request(port, method, url, body=None, cookie=None):
    headers = {}
    if body is not None: headers['Content-Type'] = 'application/json'
    if cookie: headers['Cookie'] = 'vistoon_session=' + cookie
    con = http.client.HTTPConnection('127.0.0.1',port,timeout=10)
    con.request(method,url, json.dumps(body) if body is not None else None, headers)
    resp = con.getresponse(); data = resp.read(); con.close()
    return resp.status, data

with tempfile.TemporaryDirectory(prefix='vistoon-isolated-test-') as tmp:
    test = Path(tmp)
    os.chmod(test,0o700)
    for name in ('server','src','tests','public'):
        shutil.copytree(root / name,test / name,ignore=shutil.ignore_patterns('__pycache__'))
    for name in ('package.json','vite.config.ts','tsconfig.json','tsconfig.server.json','index.html','postcss.config.js','tailwind.config.js'):
        shutil.copy2(root / name,test / name)
    shutil.copytree(root / 'storage',test / 'storage')
    (test / 'data').mkdir(mode=0o700)
    os.symlink(root / 'node_modules',test / 'node_modules',target_is_directory=True)
    original = sqlite3.connect('file:' + str(root / 'data' / 'vistoon.db') + '?mode=ro',uri=True)
    db = sqlite3.connect(test / 'data' / 'vistoon.db'); original.backup(db); original.close()
    admin_email = 'fixture-' + secrets.token_hex(12) + '@example.test'
    admin_password = secrets.token_urlsafe(32)
    admin_secret = base64.b32encode(secrets.token_bytes(20)).decode().rstrip('=')
    admin_id = 'usr_fixture_' + secrets.token_hex(12)
    ts = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    db.execute("INSERT INTO users (id,email,password_hash,display_name,role,mfa_enabled,mfa_secret,email_verified,created_at) VALUES (?,?,?,?, 'admin',1,?,1,?)", (admin_id,admin_email,password_hash(admin_password),'Isolated test admin',admin_secret,ts))
    # Create a synthetic prior session for the already-contained original admin.
    target = db.execute("SELECT id FROM users WHERE role='admin' AND status='suspended' LIMIT 1").fetchone()
    if not target: raise SystemExit('Expected contained administrator missing from isolated copy.')
    target = target[0]
    # Reconstruct the pre-containment state only inside this temporary DB from backup.
    before = sqlite3.connect('file:/home/user/vistoon-security-backup/vistoon.db?mode=ro',uri=True)
    prior = before.execute('SELECT password_hash,status FROM users WHERE id=?',(target,)).fetchone(); before.close()
    if not prior or prior[1] != 'active': raise SystemExit('Pre-containment test record unavailable.')
    db.execute('UPDATE users SET password_hash=?, status=? WHERE id=?',(prior[0],prior[1],target))
    db.execute("DELETE FROM audit_logs WHERE action='security.admin_contained' AND entity_id=?",(target,))
    token = secrets.token_urlsafe(32)
    future = (datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1)).isoformat(timespec='milliseconds').replace('+00:00','Z')
    db.execute('INSERT INTO sessions (id,user_id,token_hash,mfa_passed,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?,?,?)', ('sess_fixture_'+secrets.token_hex(12),target,hashlib.sha256(token.encode()).hexdigest(),1,ts,ts,future))
    db.commit(); db.close()
    index = test / 'server' / 'index.ts'
    text = index.read_text().replace("app.listen(PORT, '0.0.0.0'", "app.listen(PORT, '127.0.0.1'")
    text = text.replace("hmr: { clientPort: 443, protocol: 'wss' }", 'hmr: false')
    index.write_text(text)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0)); port = sock.getsockname()[1]
    env = os.environ.copy(); env.update({'NODE_ENV':'test','PORT':str(port),'VISTOON_TEST_ISOLATED':'1','VISTOON_TEST_BASE':f'http://127.0.0.1:{port}', 'VISTOON_TEST_ADMIN_EMAIL':admin_email,'VISTOON_TEST_ADMIN_PASSWORD':admin_password,'VISTOON_TEST_ADMIN_TOTP':admin_secret})
    # Server itself does not need fixture credentials in its environment.
    server_env = {k:v for k,v in env.items() if not k.startswith('VISTOON_TEST_ADMIN_')}
    log = test / 'server.log'
    with log.open('w+') as f:
        proc = subprocess.Popen([str(test/'node_modules/.bin/tsx'),'server/index.ts'],cwd=test,env=server_env,stdout=f,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            for _ in range(100):
                if proc.poll() is not None: raise RuntimeError('Isolated server exited before startup')
                try:
                    if request(port,'GET','/api/health')[0] == 200: break
                except OSError: pass
                time.sleep(0.1)
            else: raise RuntimeError('Isolated server did not start')
            assert request(port,'GET','/api/admin/overview',cookie=token)[0] == 200
            result = subprocess.run([sys.executable,str(root/'scripts/contain-admin.py'),'--database',str(test/'data/vistoon.db'),'--admin-id',target,'--confirm-offline-backup'],capture_output=True,text=True)
            assert result.returncode == 0
            assert request(port,'GET','/api/admin/overview',cookie=token)[0] == 401
            match = re.search(r"\.run\(adminId,\s*'([^']+)',\s*hashPassword\('([^']+)'\)",(root/'server/seed.ts').read_text())
            if not match: raise RuntimeError('Seed signature not found')
            old_login = request(port,'POST','/api/auth/signin',{'email':match.group(1),'password':match.group(2)})
            assert old_login[0] == 401
            retired = request(port,'GET','/api/auth/demo-admin-code')
            assert retired[0] == 404
            r = request(port,'POST','/api/auth/signup',{'email':'ordinary-'+secrets.token_hex(8)+'@example.test','password':secrets.token_urlsafe(20),'displayName':'Ordinary user','role':'admin'})
            assert r[0] == 201 and json.loads(r[1])['user']['role'] == 'user'
            for response in (old_login[1], retired[1], r[1]):
                assert not any(s.encode() in response for s in (admin_password, admin_secret, token, match.group(2)))
            repeat = subprocess.run([sys.executable,str(root/'scripts/contain-admin.py'),'--database',str(test/'data/vistoon.db'),'--admin-id',target,'--confirm-offline-backup'],capture_output=True,text=True)
            assert repeat.returncode != 0
            print('PASS: HTTP old credentials/session rejected after containment; retired demo route; ordinary signup not admin; repeat containment refused',flush=True)
            test_run = subprocess.run([str(test/'node_modules/.bin/tsx'),'tests/run.ts'],cwd=test,env=env,text=True,capture_output=True,timeout=300)
            f.flush(); server_log = log.read_text()
            combined = test_run.stdout + test_run.stderr + server_log + result.stdout + result.stderr
            if any(s in combined for s in (admin_password,admin_secret,token,match.group(2))): raise RuntimeError('Sensitive fixture material detected in logs')
            print('PASS: fixture secrets absent from captured logs',flush=True)
            print('\n'.join(test_run.stdout.splitlines()[-5:]),flush=True)
            if test_run.returncode:
                print('Regression suite failed; details withheld to avoid unintended sensitive output.',file=sys.stderr)
                sys.exit(test_run.returncode)
        finally:
            try: os.killpg(proc.pid,signal.SIGTERM)
            except ProcessLookupError: pass
            try: proc.wait(timeout=10)
            except subprocess.TimeoutExpired: os.killpg(proc.pid,signal.SIGKILL); proc.wait()
