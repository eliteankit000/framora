import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PostgresClientOptions {
  workerPath?: string;
  migrationsDir?: string;
  dataDir?: string;
  startupTimeoutMs?: number;
  queryTimeoutMs?: number;
}

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface Statement<T = any> {
  get(...params: unknown[]): T | undefined;
  all(...params: unknown[]): T[];
  run(...params: unknown[]): RunResult;
}

export function translateSql(sql: string): string {
  let paramIndex = 1;
  let inString = false;
  let stringChar = '';
  let out = '';

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (inString) {
      out += char;
      if (char === stringChar) {
        if (sql[i + 1] === stringChar) {
          out += sql[i + 1];
          i++;
        } else {
          inString = false;
        }
      }
    } else {
      if (char === "'" || char === '"') {
        inString = true;
        stringChar = char;
        out += char;
      } else if (char === '?') {
        out += `$${paramIndex++}`;
      } else {
        out += char;
      }
    }
  }

  // SQLite -> Postgres syntax fixes
  out = out
    .replace(/INSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO')
    .replace(/strftime\s*\(\s*'%Y-%m-%dT%H:%M:%fZ'\s*,\s*'now'\s*\)/gi, "TO_CHAR(NOW(), 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')")
    .replace(/datetime\s*\(\s*'now'\s*\)/gi, 'NOW()');

  // If we converted INSERT OR IGNORE, append ON CONFLICT DO NOTHING
  if (/INSERT\s+INTO\b/i.test(out) && !/ON\s+CONFLICT\b/i.test(out) && /INSERT\s+OR\s+IGNORE/i.test(sql)) {
    out = out.replace(/;?\s*$/, ' ON CONFLICT DO NOTHING');
  }

  return out;
}

export class PostgresClientBridge {
  private worker: Worker;
  private sab: SharedArrayBuffer;
  private int32: Int32Array;
  private dataView: Uint8Array;
  private queryTimeoutMs: number;

  constructor(options: PostgresClientOptions = {}) {
    this.sab = new SharedArrayBuffer(16 * 1024 * 1024); // 16MB buffer
    this.int32 = new Int32Array(this.sab, 0, 4);
    this.dataView = new Uint8Array(this.sab, 16);
    this.queryTimeoutMs = options.queryTimeoutMs ?? 30_000;
    const startupTimeoutMs = options.startupTimeoutMs ?? 30_000;

    const defaultWorkerPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'pg-worker.mjs');
    const workerPath = options.workerPath ?? defaultWorkerPath;
    const migrationsDir = options.migrationsDir ?? path.resolve(process.cwd(), 'server', 'migrations');

    this.worker = new Worker(workerPath, {
      execArgv: [],
      workerData: {
        sab: this.sab,
        migrationsDir,
        dataDir: options.dataDir,
      },
    });

    // Synchronously wait for pg-worker to initialize & apply migrations (bounded)
    const waitResult = Atomics.wait(this.int32, 0, 0, startupTimeoutMs);
    if (waitResult === 'timed-out') {
      void this.worker.terminate();
      throw new Error(`[pg-client] Worker startup timed out after ${startupTimeoutMs}ms`);
    }

    const state = Atomics.load(this.int32, 0);
    if (state === -1) {
      const len = this.int32[1];
      const err = JSON.parse(Buffer.from(this.dataView.slice(0, len)).toString('utf8'));
      void this.worker.terminate();
      throw new Error(`[pg-client] Worker startup failed: ${err.error || JSON.stringify(err)}`);
    }
  }

  private dispatchSync(payloadObj: { sql?: string; params?: unknown[]; isExec?: boolean; txOp?: 'begin' | 'commit' | 'rollback' }): any {
    const payload = Buffer.from(JSON.stringify(payloadObj));
    this.dataView.set(payload);
    this.int32[1] = payload.length;
    Atomics.store(this.int32, 0, 1);
    this.worker.postMessage('run');

    // Wait for response from worker thread (bounded)
    const waitResult = Atomics.wait(this.int32, 0, 1, this.queryTimeoutMs);
    if (waitResult === 'timed-out') {
      throw new Error(`[pg-client] Query timed out after ${this.queryTimeoutMs}ms`);
    }
    const respLen = this.int32[1];
    const resp = JSON.parse(Buffer.from(this.dataView.slice(0, respLen)).toString('utf8'));
    Atomics.store(this.int32, 0, 99); // Reset to ready

    if (resp.error) {
      const err = new Error(resp.error);
      (err as any).code = resp.code;
      throw err;
    }
    return resp;
  }

  public prepare<T = any>(sql: string): Statement<T> {
    const translated = translateSql(sql);
    const self = this;

    return {
      get(...params: unknown[]): T | undefined {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = self.dispatchSync({ sql: translated, params: flatParams });
        return res.rows && res.rows.length > 0 ? (res.rows[0] as T) : undefined;
      },
      all(...params: unknown[]): T[] {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = self.dispatchSync({ sql: translated, params: flatParams });
        return (res.rows || []) as T[];
      },
      run(...params: unknown[]): RunResult {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        const res = self.dispatchSync({ sql: translated, params: flatParams });
        return {
          changes: res.rowCount ?? (res.rows ? res.rows.length : 0),
          lastInsertRowid: 0,
        };
      },
    };
  }

  public exec(sql: string): void {
    this.dispatchSync({ sql, isExec: true });
  }

  public pragma(_pragmaStr: string): any {
    // Pragmas are SQLite specific; safe no-op on PostgreSQL
    return [];
  }

  public transaction<F extends (...args: any[]) => any>(fn: F): F {
    const self = this;
    return ((...args: any[]) => {
      self.dispatchSync({ txOp: 'begin' });
      try {
        const res = fn(...args);
        self.dispatchSync({ txOp: 'commit' });
        return res;
      } catch (err) {
        try {
          self.dispatchSync({ txOp: 'rollback' });
        } catch {}
        throw err;
      }
    }) as F;
  }

  public async query<T = any>(sql: string, params: unknown[] = []): Promise<{ rows: T[]; rowCount: number }> {
    const translated = translateSql(sql);
    const res = this.dispatchSync({ sql: translated, params });
    return { rows: res.rows || [], rowCount: res.rowCount ?? 0 };
  }

  public close(): void {
    this.worker.terminate();
  }
}
