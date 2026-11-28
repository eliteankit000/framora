import { execSync } from 'child_process';
import crypto from 'node:crypto';
import path from 'path';
import fs from 'fs';

const pgDir = path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin');
const initdbBin = path.join(pgDir, 'initdb.exe');
const clusterDir = path.resolve('data/pg16_cluster');

console.log('Initializing clean UTF-8 PostgreSQL 16 cluster...');

if (fs.existsSync(clusterDir)) {
  fs.rmSync(clusterDir, { recursive: true, force: true });
}

// Write password file for postgres superuser
const pwFile = path.resolve('data/pg_pw.tmp');
const clusterPw = process.env.POSTGRES_PASSWORD || crypto.randomBytes(16).toString('hex');
fs.writeFileSync(pwFile, `${clusterPw}\n`, 'utf8');

try {
  execSync(`"${initdbBin}" -E UTF8 --locale=C -U postgres --pwfile="${pwFile}" -A password -D "${clusterDir}"`, {
    stdio: 'inherit',
  });
} finally {
  if (fs.existsSync(pwFile)) {
    fs.unlinkSync(pwFile);
  }
}

// Ensure pg_hba.conf allows password connections from localhost
const hbaPath = path.join(clusterDir, 'pg_hba.conf');
const hbaContent = `
# Local connections
host    all             all             127.0.0.1/32            password
host    all             all             ::1/128                 password
host    all             all             localhost               password
`;
fs.appendFileSync(hbaPath, hbaContent, 'utf8');

console.log('PostgreSQL 16 UTF-8 cluster initialized successfully at:', clusterDir);
