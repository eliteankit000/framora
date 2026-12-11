import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { PostgresClientBridge } from './lib/pg-client.ts';
import {
  createPgTransactionDatabase,
  type TenantTxContext,
  type TransactionDatabase,
  type TxClient,
} from './lib/pg-pool.ts';
import { runApiStartupPrivilegeCheck } from './lib/startup-check.ts';

const nodeEnvironment = process.env.NODE_ENV;
if (nodeEnvironment === 'production') {
  const dbUrl = process.env.DATABASE_URL || process.env.DATABASE_URL_API;
  if (!dbUrl || dbUrl.includes('placeholder') || dbUrl.includes('framora_pg')) {
    throw new Error('[db] Production startup blocked: valid external PostgreSQL connection string (DATABASE_URL or DATABASE_URL_API) is required.');
  }
} else if (nodeEnvironment !== 'development' && nodeEnvironment !== 'test') {
  throw new Error('NODE_ENV must be explicitly set to development, test, or production.');
}

export const ROOT = path.resolve(process.cwd());
export const DATA_DIR = path.join(ROOT, 'data');
export const STORAGE_DIR = path.join(ROOT, 'storage');

for (const d of [
  DATA_DIR,
  STORAGE_DIR,
  path.join(STORAGE_DIR, 'assets'),
  path.join(STORAGE_DIR, 'outputs'),
  path.join(STORAGE_DIR, 'storyboards'),
  path.join(STORAGE_DIR, 'cache'),
]) {
  fs.mkdirSync(d, { recursive: true });
}

export const db = new PostgresClientBridge();

interface ActiveTxStore {
  ctx: TenantTxContext;
  tx: TxClient;
}

const activeTxStorage = new AsyncLocalStorage<ActiveTxStore>();

const originalDbTransaction = db.transaction.bind(db);
db.transaction = ((fn: () => any) => {
  if (activeTxStorage.getStore()) {
    throw new Error('Nested db.transaction() inside withTransaction() is prohibited. Pass TxClient to *Tx(tx, ...) helpers.');
  }
  return originalDbTransaction(fn);
}) as typeof db.transaction;

export function isInsideTransaction(): boolean {
  return Boolean(activeTxStorage.getStore());
}

const externalDbUrl =
  (process.env.ROLE === 'worker' || process.env.SERVICE_NAME === 'worker'
    ? process.env.DATABASE_URL_WORKER || process.env.DATABASE_URL
    : process.env.DATABASE_URL_API || process.env.DATABASE_URL);

// Supabase's pooler presents a certificate chain that Node's default trust
// store does not validate (surfaces as SELF_SIGNED_CERT_IN_CHAIN). The
// connection is still encrypted; we only relax certificate verification,
// matching the approach already used by the migration scripts.
const pgTxPool: TransactionDatabase | null =
  externalDbUrl && !externalDbUrl.includes('placeholder')
    ? createPgTransactionDatabase(externalDbUrl, { ssl: { rejectUnauthorized: false } })
    : null;

export function getPoolStats() {
  return pgTxPool ? pgTxPool.getPoolStats() : null;
}

let localTxQueue: Promise<unknown> = Promise.resolve();

export async function withTransaction<T>(
  ctx: TenantTxContext,
  fn: (tx: TxClient) => Promise<T>,
): Promise<T> {
  if (activeTxStorage.getStore()) {
    throw new Error(
      `Nested withTransaction() is prohibited (outer purpose=${activeTxStorage.getStore()!.ctx.purpose}, inner purpose=${ctx.purpose}). Pass TxClient into *Tx(tx, ...) helpers.`
    );
  }
  if (pgTxPool) {
    return pgTxPool.withTransaction(ctx, (tx) => activeTxStorage.run({ ctx, tx }, () => fn(tx)));
  }
  const run = async (): Promise<T> => {
    const state = { closed: false };
    const TX_CONTROL_RE = /^\s*(BEGIN|START\s+TRANSACTION|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE\s+SAVEPOINT)\b/i;
    const assertSafe = (sql: string) => {
      if (state.closed) throw new Error('Transaction client has already been closed and cannot be reused');
      if (TX_CONTROL_RE.test(sql)) throw new Error('Nested or manual transaction control statements are prohibited inside withTransaction()');
    };
    db.exec('BEGIN');
    try {
      db.prepare(
        `SELECT
           set_config('app.tenant_id', ?, true),
           set_config('app.user_id', ?, true),
           set_config('app.role_context', ?, true),
           set_config('app.purpose', ?, true)`,
      ).get(ctx.tenantId ?? '', ctx.userId ?? '', ctx.roleContext, ctx.purpose);

      const tx: TxClient = {
        async query<R = any>(sql: string, params: unknown[] = []) {
          assertSafe(sql);
          const res = await db.query<R>(sql, params);
          return { rows: (res.rows ?? []) as R[], rowCount: res.rowCount ?? (res.rows ? res.rows.length : 0) };
        },
        async get<R = any>(sql: string, params: unknown[] = []) {
          assertSafe(sql);
          return db.prepare<R>(sql).get(...params);
        },
        async all<R = any>(sql: string, params: unknown[] = []) {
          assertSafe(sql);
          return db.prepare<R>(sql).all(...params);
        },
        async run(sql: string, params: unknown[] = []) {
          assertSafe(sql);
          const res = db.prepare(sql).run(...params);
          return { changes: res.changes };
        },
      };
      const result = await activeTxStorage.run({ ctx, tx }, () => fn(tx));
      state.closed = true;
      db.exec('COMMIT');
      return result;
    } catch (err) {
      state.closed = true;
      try { db.exec('ROLLBACK'); } catch {}
      throw err;
    } finally {
      state.closed = true;
    }
  };
  const next = localTxQueue.then(run, run);
  localTxQueue = next.catch(() => undefined);
  return next;
}

export async function withOptionalTransaction<T>(
  tx: TxClient | undefined,
  ctx: TenantTxContext,
  fn: (activeTx: TxClient) => Promise<T>,
): Promise<T> {
  if (tx) {
    return fn(tx);
  }
  return withTransaction(ctx, fn);
}

export async function closeDatabase(): Promise<void> {
  if (pgTxPool) await pgTxPool.close();
  db.close();
}

export type { TenantTxContext, TxClient };

// Run API startup security check
if (process.env.ROLE === 'api' || process.env.SERVICE_NAME === 'api') {
  runApiStartupPrivilegeCheck(db).catch((err) => {
    console.error('[db] API startup security verification failed:', err.message);
    process.exit(1);
  });
}

export function applyStep2Migrations() {
  // Schema migrations are managed by versioned SQL scripts in server/migrations/
}

export function applyStep3Migrations() {
  // Schema migrations are managed by versioned SQL scripts in server/migrations/
}

export function applyStep4Migrations() {
  // Schema migrations are managed by versioned SQL scripts in server/migrations/
}

export function applyStep4bMigrations() {
  // Schema migrations are managed by versioned SQL scripts in server/migrations/
}

export const now = () => new Date().toISOString();

export function computeTimeGroup(isoDate: string): 'today' | 'yesterday' | 'previous_7_days' | 'older' {
  const d = new Date(isoDate);
  const nowD = new Date();

  const startOfToday = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOf7Days = startOfToday - 7 * 86400000;

  const time = d.getTime();
  if (time >= startOfToday) return 'today';
  if (time >= startOfYesterday) return 'yesterday';
  if (time >= startOf7Days) return 'previous_7_days';
  return 'older';
}

export function uid(prefix = ''): string {
  const hex = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return (prefix ? prefix + '_' : '') + hex;
}

export function logAudit(
  actorId: string | null,
  actorEmail: string | null,
  action: string,
  entityType?: string,
  entityId?: string,
  details?: unknown
) {
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    uid('aud'),
    actorId,
    actorEmail,
    action,
    entityType ?? null,
    entityId ?? null,
    JSON.stringify(details ?? {}),
    now()
  );
}

export async function logAuditTx(
  tx: TxClient,
  actorId: string | null,
  actorEmail: string | null,
  action: string,
  entityType?: string,
  entityId?: string,
  details?: unknown,
): Promise<void> {
  await tx.run(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [
      uid('aud'),
      actorId,
      actorEmail,
      action,
      entityType ?? null,
      entityId ?? null,
      JSON.stringify(details ?? {}),
      now(),
    ],
  );
}

export async function trackUsageTx(
  tx: TxClient,
  userId: string,
  kind: string,
  quantity: number,
  unit: string,
  costUsd = 0,
  meta: Record<string, unknown> = {},
): Promise<void> {
  await tx.run(
    `INSERT INTO usage_records (id,user_id,kind,quantity,unit,cost_usd,meta,created_at) VALUES (?,?,?,?,?,?,?,?)`,
    [uid('use'), userId, kind, quantity, unit, costUsd, JSON.stringify(meta), now()],
  );
}

export function trackUsage(
  userId: string,
  kind: string,
  quantity: number,
  unit: string,
  costUsd = 0,
  meta: Record<string, unknown> = {}
) {
  db.prepare(
    `INSERT INTO usage_records (id,user_id,kind,quantity,unit,cost_usd,meta,created_at) VALUES (?,?,?,?,?,?,?,?)`
  ).run(uid('use'), userId, kind, quantity, unit, costUsd, JSON.stringify(meta), now());
}

export function getSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string) {
  db.prepare(
    'INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value'
  ).run(key, value);
}
