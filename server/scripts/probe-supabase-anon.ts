process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const testUrl = process.env.SUPABASE_TEST_URL;
const testAnonKey = process.env.SUPABASE_TEST_ANON_KEY;
const prodUrl = process.env.SUPABASE_PROD_URL;
const prodAnonKey = process.env.SUPABASE_PROD_ANON_KEY;

if (!testUrl || !testAnonKey || !prodUrl || !prodAnonKey) {
  console.error('Error: Missing required environment variables.');
  console.error('Please configure SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, SUPABASE_PROD_URL, and SUPABASE_PROD_ANON_KEY.');
  process.exit(1);
}

const TARGETS = [
  {
    name: 'framora-test',
    url: testUrl,
    anonKey: testAnonKey,
    isProd: false,
  },
  {
    name: 'vistoon (production)',
    url: prodUrl,
    anonKey: prodAnonKey,
    isProd: true,
  },
];

const READONLY_TABLES = [
  'users',
  'sessions',
  'audit_logs',
  'scene_plans',
  'scenes',
  'scene_planning_jobs',
  'ai_usage_counters',
];

const TEST_ONLY_RPCS = [
  { method: 'POST', path: '/rest/v1/rpc/verify_style', body: { p_style_id: 'fake', p_run_id: 'fake' } },
  { method: 'POST', path: '/rest/v1/rpc/claim_render_job', body: { p_worker_id: 'fake' } },
];

async function probeTarget(target: typeof TARGETS[0]) {
  console.log(`\n========================================================`);
  console.log(`PROBING: ${target.name} (read-only enforcement: ${target.isProd})`);
  console.log(`========================================================`);

  // 1. Probe tables with read-only limit=0 query
  for (const table of READONLY_TABLES) {
    const fullUrl = `${target.url}/rest/v1/${table}?limit=0`;
    const opts: RequestInit = {
      method: 'GET',
      headers: {
        apikey: target.anonKey,
        Authorization: `Bearer ${target.anonKey}`,
      },
    };

    try {
      const res = await fetch(fullUrl, opts);
      const statusIcon = (res.status === 401 || res.status === 403 || res.status === 404) ? '✓ BLOCKED' : '✗ LEAK';
      console.log(`  [GET /rest/v1/${table}?limit=0] HTTP ${res.status} -> ${statusIcon}`);
    } catch (err: any) {
      console.log(`  [GET /rest/v1/${table}?limit=0] Error: ${err.message}`);
    }
  }

  // 2. On test targets only: probe RPCs
  if (!target.isProd) {
    for (const rpc of TEST_ONLY_RPCS) {
      const fullUrl = `${target.url}${rpc.path}`;
      const opts: RequestInit = {
        method: rpc.method,
        headers: {
          apikey: target.anonKey,
          Authorization: `Bearer ${target.anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(rpc.body),
      };

      try {
        const res = await fetch(fullUrl, opts);
        const statusIcon = (res.status === 401 || res.status === 403 || res.status === 404) ? '✓ BLOCKED' : '✗ LEAK';
        console.log(`  [${rpc.method} ${rpc.path}] HTTP ${res.status} -> ${statusIcon}`);
      } catch (err: any) {
        console.log(`  [${rpc.method} ${rpc.path}] Error: ${err.message}`);
      }
    }
  }
}

async function main() {
  for (const target of TARGETS) {
    await probeTarget(target);
  }
}

main().catch(console.error);

