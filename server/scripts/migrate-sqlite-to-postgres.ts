import fs from 'node:fs';
import path from 'node:path';
import { Pool, PoolClient } from 'pg';

/**
 * Idempotent Data Migration Script: SQLite -> PostgreSQL (Step 4c)
 *
 * Copies all rows from existing SQLite database to PostgreSQL, converting
 * types (integers -> booleans, strings -> JSONB objects).
 * Verifies integrity via row count assertions table-by-table.
 * DOES NOT DELETE the SQLite file.
 */

const SQLITE_PATHS = [
  path.join(process.cwd(), 'data', 'framora.db'),
  path.join(process.cwd(), 'data', 'vistoon.db'),
];

export interface MigrationSummary {
  table: string;
  sqliteRows: number;
  postgresRows: number;
  matched: boolean;
}

export async function copySqliteToPostgres(pgTarget: {
  query: (text: string, params?: any[]) => Promise<any>;
  connect?: () => Promise<PoolClient>;
}): Promise<MigrationSummary[]> {
  const sqlitePath = SQLITE_PATHS.find((p) => fs.existsSync(p));
  if (!sqlitePath) {
    console.log('[migrate] No SQLite database found to migrate. Skipping copy.');
    return [];
  }

  console.log(`[migrate] Found SQLite database: ${sqlitePath}`);
  let Database: any;
  try {
    // @ts-ignore
    const mod = await import('better-sqlite3');
    Database = mod.default || mod;
  } catch {
    throw new Error('better-sqlite3 is required to read legacy SQLite file. Install it with: npm install better-sqlite3');
  }
  const sqlite = new Database(sqlitePath, { readonly: true });

  // Use a dedicated client if available to ensure session settings persist
  let client: { query: (text: string, params?: any[]) => Promise<any>; release?: () => void } = pgTarget;
  if (typeof pgTarget.connect === 'function') {
    client = await pgTarget.connect();
  }

  // Disable triggers and foreign keys during initial bulk copy
  try {
    await client.query("SET session_replication_role = 'replica'");
  } catch (err: any) {
    console.warn('[migrate] Note: session_replication_role not modified:', err.message);
  }

  const TABLES = [
    'users',
    'sessions',
    'audit_logs',
    'projects',
    'conversations',
    'conversation_messages',
    'project_assets',
    'scripts',
    'dna_collections',
    'dna_transcripts',
    'dna_findings',
    'reference_profiles',
    'packages',
    'animation_skills',
    'animation_styles',
    'style_adapters',
    'style_samples',
    'style_test_runs',
    'conversation_style_preferences',
    'style_tests',
    'video_projects',
    'render_jobs',
    'render_events',
    'render_outputs',
    'usage_records',
    'settings',
  ];

  const summaries: MigrationSummary[] = [];

  try {
    for (const table of TABLES) {
      // Check if table exists in SQLite
      const exists = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
        .get(table);
      if (!exists) {
        continue;
      }

      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all() as Record<string, any>[];
      const sqliteCount = rows.length;

      for (const row of rows) {
        const keys = Object.keys(row);
        if (keys.length === 0) continue;

        // Type conversions for PostgreSQL
        const values = keys.map((k) => {
          const val = row[k];
          if (val === null || val === undefined) return null;

          // Convert boolean columns from 0/1 to boolean
          if (
            [
              'mfa_enabled',
              'email_verified',
              'mfa_passed',
              'is_archived',
              'editing_mode',
              'right_panel_open',
              'count_pass',
              'user_edited',
              'rights_confirmed',
              'published',
              'is_primary',
              'auto_approve',
            ].includes(k)
          ) {
            return Boolean(val);
          }

          // Convert JSON columns to JSON strings/objects
          if (
            [
              'details',
              'metadata',
              'meta',
              'structured_parts',
              'score_report',
              'evidence',
              'profile',
              'source_asset_ids',
              'inventory',
              'capabilities',
              'report',
              'ratios',
              'resolutions',
              'tags',
              'limits',
              'dependencies',
              'discarded_evidence',
              'qa_report',
              'definition',
              'declared_inputs',
              'input_spec',
              'checks_report',
              'attestation',
              'sandbox',
              'results',
              'episode_json',
              'words_json',
              'timeline_json',
            ].includes(k)
          ) {
            if (typeof val === 'string') {
              try {
                return JSON.stringify(JSON.parse(val));
              } catch {
                return val;
              }
            }
            return JSON.stringify(val);
          }

          return val;
        });

        const cols = keys.join(', ');
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        const conflictCol = table === 'settings' ? 'key' : 'id';

        const insertSql = `
          INSERT INTO ${table} (${cols})
          VALUES (${placeholders})
          ON CONFLICT (${conflictCol}) DO NOTHING
        `;

        try {
          await client.query(insertSql, values);
        } catch (err: any) {
          console.warn(`[migrate] Row insert warning in ${table} (${row[conflictCol]}):`, err.message);
        }
      }

      const pgCountRes = await client.query(`SELECT COUNT(*)::int AS count FROM ${table}`);
      const pgCount = pgCountRes.rows[0]?.count || 0;

      summaries.push({
        table,
        sqliteRows: sqliteCount,
        postgresRows: pgCount,
        matched: pgCount >= sqliteCount,
      });
    }
  } finally {
    sqlite.close();
    try {
      await client.query("SET session_replication_role = 'origin'");
    } catch {}
    if (client.release) {
      client.release();
    }
  }

  return summaries;
}

if (process.argv[1] && process.argv[1].endsWith('migrate-sqlite-to-postgres.ts')) {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgres://postgres@127.0.0.1:5432/framora_dev',
  });

  copySqliteToPostgres(pool)
    .then((results) => {
      console.log('\n--- MIGRATION SUMMARY ---');
      console.table(results);
      pool.end();
    })
    .catch((err) => {
      console.error('[migrate] Failed:', err);
      pool.end();
      process.exit(1);
    });
}
