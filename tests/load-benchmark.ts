import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';

process.env.NODE_ENV = 'test';
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

const { app } = await import('../server/index.ts');
const { db, uid, now } = await import('../server/db.ts');

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo;
      srv.close(() => resolve(addr.port));
    });
  });
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runLoad() {
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

  // Seed 20 synthetic users + sessions + projects directly to bypass signup rate limit during load test
  const sessions: Array<{ cookie: string; projectId: string; convId: string }> = [];
  const ts = now();
  const exp = new Date(Date.now() + 3600_000).toISOString();
  for (let i = 0; i < 20; i++) {
    const userId = uid('usr_load');
    const tok = crypto.randomBytes(24).toString('hex');
    const tokHash = crypto.createHash('sha256').update(tok).digest('hex');
    const projectId = uid('prj_load');
    const convId = uid('cnv_load');
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, created_at)
       VALUES (?, ?, 'h', ?, 'user', 1, ?)`,
    ).run(userId, `load-${i}-${Date.now()}@example.test`, `Load ${i}`, ts);
    db.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, security_epoch, expires_at, created_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
    ).run(uid('ses_load'), userId, tokHash, exp, ts);
    db.prepare(
      `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, status, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'short', 'en', '16:9', 'active', 0, ?, ?)`,
    ).run(projectId, userId, `Load Project ${i}`, `Load Project ${i}`, ts, ts);
    db.prepare(
      `INSERT INTO conversations (id, project_id, user_id, title, aspect_ratio, created_at, updated_at)
       VALUES (?, ?, ?, ?, '16:9', ?, ?)`,
    ).run(convId, projectId, userId, `Load Conv ${i}`, ts, ts);
    sessions.push({ cookie: `vistoon_session=${tok}`, projectId, convId });
  }

  const totalRequests = 300;
  const concurrency = 25;
  const latencies: number[] = [];
  let errors = 0;
  let completed = 0;

  const t0 = performance.now();
  async function worker(workerId: number) {
    while (true) {
      const idx = completed++;
      if (idx >= totalRequests) break;
      const sess = sessions[idx % sessions.length];
      const op = idx % 4;
      const reqStart = performance.now();
      try {
        let res: Response;
        if (op === 0) {
          res = await fetch(`${base}/api/projects`, { headers: { cookie: sess.cookie } });
        } else if (op === 1) {
          res = await fetch(`${base}/api/projects/${sess.projectId}`, { headers: { cookie: sess.cookie } });
        } else if (op === 2) {
          res = await fetch(`${base}/api/render-jobs`, { headers: { cookie: sess.cookie } });
        } else {
          res = await fetch(`${base}/api/auth/me`, { headers: { cookie: sess.cookie } });
        }
        if (!res.ok) errors++;
      } catch {
        errors++;
      } finally {
        latencies.push(performance.now() - reqStart);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i)));
  const totalMs = performance.now() - t0;
  latencies.sort((a, b) => a - b);
  const rps = Number(((totalRequests / totalMs) * 1000).toFixed(2));
  const memMb = Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1));

  console.log(
    JSON.stringify({
      totalRequests,
      concurrency,
      durationMs: Number(totalMs.toFixed(2)),
      rps,
      errors,
      errorRatePct: Number(((errors / totalRequests) * 100).toFixed(2)),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      p99Ms: percentile(latencies, 99),
      rssMb: memMb,
    }),
  );

  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (typeof (db as any).close === 'function') (db as any).close();
  if (errors > 0) process.exit(1);
}

void runLoad();
