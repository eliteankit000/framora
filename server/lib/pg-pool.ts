import { Pool, type PoolClient } from 'pg';
import { translateSql } from './pg-client.ts';

export type TxRoleContext = 'api' | 'worker' | 'runner' | 'admin' | 'system';

export interface TenantTxContext {
  tenantId: string | null;
  userId: string | null;
  roleContext: TxRoleContext;
  purpose: string;
  isolationLevel?: 'READ COMMITTED' | 'REPEATABLE READ';
}

export interface TxClient {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }>;
  get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

export interface PoolStats {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  max: number;
}

export interface TransactionDatabase {
  withTransaction<T>(ctx: TenantTxContext, fn: (tx: TxClient) => Promise<T>): Promise<T>;
  getPoolStats(): PoolStats;
  close(): Promise<void>;
}

const TX_CONTROL_RE = /^\s*(BEGIN|START\s+TRANSACTION|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE\s+SAVEPOINT)\b/i;

function assertSafeTxSql(sql: string, closed: boolean): void {
  if (closed) {
    throw new Error('Transaction client has already been closed and cannot be reused');
  }
  if (TX_CONTROL_RE.test(sql)) {
    throw new Error('Nested or manual transaction control statements are prohibited inside withTransaction()');
  }
}

function wrapPoolClient(client: PoolClient, state: { closed: boolean }): TxClient {
  return {
    async query<T = any>(sql: string, params: unknown[] = []) {
      assertSafeTxSql(sql, state.closed);
      const translated = translateSql(sql);
      const res = await client.query(translated, params);
      return { rows: (res.rows ?? []) as T[], rowCount: res.rowCount ?? 0 };
    },
    async get<T = any>(sql: string, params: unknown[] = []) {
      const res = await this.query<T>(sql, params);
      return res.rows[0];
    },
    async all<T = any>(sql: string, params: unknown[] = []) {
      const res = await this.query<T>(sql, params);
      return res.rows;
    },
    async run(sql: string, params: unknown[] = []) {
      const res = await this.query(sql, params);
      return { changes: res.rowCount };
    },
  };
}

export function createPgTransactionDatabase(
  connectionString: string,
  options: {
    max?: number;
    connectionTimeoutMillis?: number;
    idleTimeoutMillis?: number;
    statementTimeoutMs?: number;
    ssl?: boolean | { rejectUnauthorized: boolean };
  } = {},
): TransactionDatabase {
  const isWorker = process.env.ROLE === 'worker' || process.env.SERVICE_NAME === 'worker';
  const max = options.max ?? Number(process.env.PG_POOL_MAX ?? (isWorker ? 10 : 20));
  const connectionTimeoutMillis = options.connectionTimeoutMillis ?? Number(process.env.PG_CONNECTION_TIMEOUT_MS ?? 5000);
  const idleTimeoutMillis = options.idleTimeoutMillis ?? Number(process.env.PG_IDLE_TIMEOUT_MS ?? 30000);
  const statementTimeoutMs = options.statementTimeoutMs ?? Number(process.env.PG_STATEMENT_TIMEOUT_MS ?? 30000);

  // node-postgres honors a `sslmode` query param on the connection string
  // over the `ssl` option, treating `require`/`prefer`/`verify-ca` as
  // `verify-full`. That overrides our explicit relaxed `ssl` option and
  // causes SELF_SIGNED_CERT_IN_CHAIN against Supabase's pooler. Strip
  // `sslmode` whenever an explicit ssl option is supplied so the option
  // object actually takes effect.
  let effectiveConnectionString = connectionString;
  if (options.ssl !== undefined) {
    try {
      const url = new URL(connectionString);
      url.searchParams.delete('sslmode');
      effectiveConnectionString = url.toString();
    } catch {
      // Not a parseable URL; leave as-is.
    }
  }

  const pool = new Pool({
    connectionString: effectiveConnectionString,
    max,
    connectionTimeoutMillis,
    idleTimeoutMillis,
    statement_timeout: statementTimeoutMs,
    ssl: options.ssl,
  });

  pool.on('error', (err) => {
    console.error('[pg-pool] Unexpected idle client error:', err.message);
  });

  return {
    async withTransaction<T>(ctx: TenantTxContext, fn: (tx: TxClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      const state = { closed: false };
      let rollbackFailed = false;
      const iso = ctx.isolationLevel === 'REPEATABLE READ' ? 'REPEATABLE READ' : 'READ COMMITTED';

      try {
        await client.query(`BEGIN ISOLATION LEVEL ${iso}`);
        await client.query(
          `SELECT
             set_config('app.tenant_id', $1, true),
             set_config('app.user_id', $2, true),
             set_config('app.role_context', $3, true),
             set_config('app.purpose', $4, true)`,
          [ctx.tenantId ?? '', ctx.userId ?? '', ctx.roleContext, ctx.purpose],
        );

        const tx = wrapPoolClient(client, state);
        const result = await fn(tx);
        state.closed = true;
        await client.query('COMMIT');
        return result;
      } catch (err) {
        state.closed = true;
        try {
          await client.query('ROLLBACK');
        } catch (rbErr: any) {
          rollbackFailed = true;
          console.error('[pg-pool] ROLLBACK failed:', rbErr?.message ?? String(rbErr));
        }
        throw err;
      } finally {
        state.closed = true;
        client.release(rollbackFailed);
      }
    },

    getPoolStats(): PoolStats {
      return {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount,
        max,
      };
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };
}
