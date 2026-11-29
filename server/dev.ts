// Local development launcher. Production never receives an implicit development mode.
import fs from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'development';

// Load optional gitignored .env.development.local / .env.local variables for local dev server only
for (const filename of ['.env.local', '.env.development.local']) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) continue;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

await import('./index.ts');
const { startWorker } = await import('./lib/jobs.ts');
startWorker(900);
