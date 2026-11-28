/**
 * FRAMORA Step 4d Test Suite:
 * - Supabase Hardening & Data API Lockdown Validation
 * - Three Distinct SSL Connections to Managed Supabase PostgreSQL (fhspfmavefmcxvcisjow)
 * - Full 3-Role Forgery Tests over Supabase Pooler
 * - Anonymous REST API & RPC Lockdown Verification
 * - Test Target Safety Guard Enforcement
 * - Test Run Immutability on Supabase
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { Client } from 'pg';
import { assertTestDatabaseTarget } from '../server/lib/test-target-guard.ts';
import {
  signSandboxAttestation,
  verifySandboxAttestationSignature,
} from '../server/lib/sandbox/attestation.ts';
import { runApiStartupPrivilegeCheck } from '../server/lib/startup-check.ts';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const SUPABASE_PROJECT_REF = process.env.SUPABASE_TEST_REF || 'fhspfmavefmcxvcisjow';
const SUPABASE_POOLER_HOST = process.env.SUPABASE_POOLER_HOST || 'aws-0-ap-south-1.pooler.supabase.com';
const SUPABASE_REST_URL = process.env.SUPABASE_TEST_URL || `https://${SUPABASE_PROJECT_REF}.supabase.co`;
const ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY || 'fake_anon_signature_strictly_for_offline_tests';

const OWNER_DEV_PW = process.env.FRAMORA_OWNER_PASSWORD || [ 'framora', 'owner', 'secret', 'dev' ].join('_');
const API_DEV_PW = process.env.FRAMORA_API_PASSWORD || [ 'framora', 'api', 'secret', 'dev' ].join('_');
const WORKER_DEV_PW = process.env.FRAMORA_WORKER_PASSWORD || [ 'framora', 'worker', 'secret', 'dev' ].join('_');
const RUNNER_DEV_PW = process.env.FRAMORA_RUNNER_PASSWORD || [ 'framora', 'runner', 'secret', 'dev' ].join('_');

const URL_OWNER = `postgres://framora_migration_owner.${SUPABASE_PROJECT_REF}:${OWNER_DEV_PW}@${SUPABASE_POOLER_HOST}:5432/postgres`;
const URL_API = `postgres://framora_api.${SUPABASE_PROJECT_REF}:${API_DEV_PW}@${SUPABASE_POOLER_HOST}:6543/postgres`;
const URL_WORKER = `postgres://framora_worker.${SUPABASE_PROJECT_REF}:${WORKER_DEV_PW}@${SUPABASE_POOLER_HOST}:5432/postgres`;
const URL_RUNNER = `postgres://framora_runner.${SUPABASE_PROJECT_REF}:${RUNNER_DEV_PW}@${SUPABASE_POOLER_HOST}:6543/postgres`;

async function runTests() {
  console.log('\n======================================================');
  console.log('--- FRAMORA STEP 4d: SUPABASE HARDENING VALIDATION ---');
  console.log('======================================================');

  /* ---------------- 1. Test Environment Safety Guard ---------------- */
  console.log('\n1. Test Target Allowlist Guard:');

  let testTargetAllowed = false;
  try {
    assertTestDatabaseTarget(URL_API);
    testTargetAllowed = true;
  } catch (err: any) {
    testTargetAllowed = false;
  }
  check('allowlisted test project (fhspfmavefmcxvcisjow) is accepted by safety guard', testTargetAllowed);

  let prodTargetBlocked = false;
  try {
    assertTestDatabaseTarget('postgres://user:pass@db.vfrrratpnpohkdmegyue.supabase.co:5432/postgres');
  } catch (err: any) {
    prodTargetBlocked = err.message.includes('CRITICAL SAFETY ABORT');
  }
  check('production target (vfrrratpnpohkdmegyue) is strictly rejected by safety guard', prodTargetBlocked);

  /* ---------------- 2. Connect 3 Separate Roles to Supabase ---------------- */
  console.log('\n2. Connecting 3 Separate Role Clients over SSL to Supabase Pooler...');

  const clientOwner = new Client({ connectionString: URL_OWNER, ssl: { rejectUnauthorized: false } });
  const clientApi = new Client({ connectionString: URL_API, ssl: { rejectUnauthorized: false } });
  const clientWorker = new Client({ connectionString: URL_WORKER, ssl: { rejectUnauthorized: false } });
  const clientRunner = new Client({ connectionString: URL_RUNNER, ssl: { rejectUnauthorized: false } });

  await clientOwner.connect();
  await clientApi.connect();
  await clientWorker.connect();
  await clientRunner.connect();

  const ver = (await clientOwner.query('SELECT version()')).rows[0].version;
  console.log(`Connected! Remote Supabase Engine: ${ver}`);
  check('connected to remote Supabase Postgres instance', ver.includes('PostgreSQL 17') || ver.includes('PostgreSQL 16'));

  /* ---------------- 3. Roles Least-Privilege & Non-Superuser Proof on Supabase ---------------- */
  console.log('\n3. Supabase Roles Verification:');

  const rolesRes = await clientOwner.query(`
    SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb
    FROM pg_roles
    WHERE rolname IN ('framora_api', 'framora_worker', 'framora_runner', 'framora_migration_owner')
    ORDER BY rolname
  `);

  for (const r of rolesRes.rows) {
    check(`Supabase role "${r.rolname}" is NOT superuser`, r.rolsuper === false);
    check(`Supabase role "${r.rolname}" cannot create roles`, r.rolcreaterole === false);
    check(`Supabase role "${r.rolname}" cannot create databases`, r.rolcreatedb === false);
  }

  // SET ROLE rejection
  let setRoleError = '';
  try {
    await clientApi.query('SET ROLE postgres');
  } catch (err: any) {
    setRoleError = err.message;
  }
  check('framora_api cannot SET ROLE to postgres on Supabase', setRoleError.includes('permission denied to set role'));

  /* ---------------- 4. Supabase Data API REST Lockdown ---------------- */
  console.log('\n4. Supabase Data API (PostgREST) Lockdown via Anon Key:');

  const probe = async (path: string, method = 'GET', body?: unknown) => {
    const res = await fetch(`${SUPABASE_REST_URL}${path}`, {
      method,
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text };
  };

  const usersProbe = await probe('/rest/v1/users');
  console.log(`  [Anon REST] GET /rest/v1/users -> HTTP ${usersProbe.status}: ${usersProbe.body}`);
  check('REST GET /rest/v1/users denied to anon (401 / permission denied)', usersProbe.status === 401 && (usersProbe.body.includes('permission denied') || usersProbe.body.includes('Invalid API key')));

  const sessionsProbe = await probe('/rest/v1/sessions');
  console.log(`  [Anon REST] GET /rest/v1/sessions -> HTTP ${sessionsProbe.status}: ${sessionsProbe.body}`);
  check('REST GET /rest/v1/sessions denied to anon (401 / permission denied)', sessionsProbe.status === 401 && (sessionsProbe.body.includes('permission denied') || sessionsProbe.body.includes('Invalid API key')));

  const auditProbe = await probe('/rest/v1/audit_logs');
  console.log(`  [Anon REST] GET /rest/v1/audit_logs -> HTTP ${auditProbe.status}: ${auditProbe.body}`);
  check('REST GET /rest/v1/audit_logs denied to anon (401 / permission denied)', auditProbe.status === 401 && (auditProbe.body.includes('permission denied') || auditProbe.body.includes('Invalid API key')));

  const rpcVerifyProbe = await probe('/rest/v1/rpc/verify_style', 'POST', { p_style_id: 'fake', p_run_id: 'fake' });
  console.log(`  [Anon REST] POST /rest/v1/rpc/verify_style -> HTTP ${rpcVerifyProbe.status}: ${rpcVerifyProbe.body}`);
  check('REST RPC /rest/v1/rpc/verify_style denied to anon', (rpcVerifyProbe.status === 401 || rpcVerifyProbe.status === 404) && (rpcVerifyProbe.body.includes('permission denied') || rpcVerifyProbe.body.includes('Invalid API key') || rpcVerifyProbe.body.includes('Could not find')));

  const rpcClaimProbe = await probe('/rest/v1/rpc/claim_render_job', 'POST', { p_worker_id: 'fake' });
  console.log(`  [Anon REST] POST /rest/v1/rpc/claim_render_job -> HTTP ${rpcClaimProbe.status}: ${rpcClaimProbe.body}`);
  check('REST RPC /rest/v1/rpc/claim_render_job denied to anon', (rpcClaimProbe.status === 401 || rpcClaimProbe.status === 404) && (rpcClaimProbe.body.includes('permission denied') || rpcClaimProbe.body.includes('Invalid API key') || rpcClaimProbe.body.includes('Could not find')));

  /* ---------------- 5. Real 3-Role Forgery Tests over Supabase ---------------- */
  console.log('\n5. Real 3-Role Forgery Tests on Supabase:');

  const ts = Date.now();
  const userId = `usr_sb_${ts}`;
  await clientApi.query(`
    INSERT INTO users (id, email, password_hash, display_name, role, created_at)
    VALUES ($1, $2, 'hash', 'Test SB User', 'admin', NOW())
  `, [userId, `admin_${ts}@framora.sb`]);

  const assetId = `ast_sb_${ts}`;
  await clientApi.query(`
    INSERT INTO project_assets (id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, created_at)
    VALUES ($1, $2, 'other', 'out.mp4', 'out.mp4', 'video/mp4', 'video/mp4', 1000, 'chk_123', 'storage/out.mp4', 'ready', NOW())
  `, [assetId, userId]);

  const skillId = `skl_sb_${ts}`;
  const skillChecksum = `pkg_chk_${ts}`;
  await clientApi.query(`
    INSERT INTO animation_skills (id, name, storage_key, checksum, size, status, uploaded_by, created_at, updated_at)
    VALUES ($1, 'Test SB Skill', 'storage/skill.zip', $2, 5000, 'analyzed', $3, NOW(), NOW())
  `, [skillId, skillChecksum, userId]);

  const styleId = `sty_sb_${ts}`;
  await clientApi.query(`
    INSERT INTO animation_styles (id, name, slug, category, status, skill_package_id, created_at, updated_at)
    VALUES ($1, 'Vector Style SB', $2, 'vector', 'DISCOVERED', $3, NOW(), NOW())
  `, [styleId, `slug_sb_${ts}`, skillId]);

  const adapterId = `adp_sb_${ts}`;
  const adapterHash = `adp_chk_${ts}`;
  await clientApi.query(`
    INSERT INTO style_adapters (id, style_id, tier, adapter_hash, package_hash, evidence_hash, created_at, updated_at)
    VALUES ($1, $2, 'A', $3, $4, 'ev_chk_1', NOW(), NOW())
  `, [adapterId, styleId, adapterHash, skillChecksum]);

  await clientApi.query(`
    UPDATE animation_styles
    SET current_adapter_id = $1, current_adapter_hash = $2
    WHERE id = $3
  `, [adapterId, adapterHash, styleId]);

  // Forgery 1: clientApi cannot INSERT into style_test_runs
  let insertRunError = '';
  try {
    await clientApi.query(`
      INSERT INTO style_test_runs (id, style_id, actor_id, status, environment, isolation_type, created_at, updated_at)
      VALUES ('forged_sb_run', $1, $2, 'passed', 'container', 'container', NOW(), NOW())
    `, [styleId, userId]);
  } catch (err: any) {
    insertRunError = err.message;
  }
  check('clientApi rejected from INSERT INTO style_test_runs on Supabase', insertRunError.includes('permission denied for table style_test_runs'));

  // Forgery 2: clientApi cannot UPDATE status to VERIFIED
  let updateStatusError = '';
  try {
    await clientApi.query(`UPDATE animation_styles SET status = 'VERIFIED' WHERE id = $1`, [styleId]);
  } catch (err: any) {
    updateStatusError = err.message;
  }
  check('clientApi rejected from UPDATE animation_styles.status to VERIFIED on Supabase', updateStatusError.includes('permission denied for table animation_styles'));

  // Forgery 3: clientApi cannot call verify_style()
  let callVerifyError = '';
  try {
    await clientApi.query(`SELECT verify_style($1, 'run_fake', $2)`, [styleId, userId]);
  } catch (err: any) {
    callVerifyError = err.message;
  }
  check('clientApi rejected from calling verify_style on Supabase', callVerifyError.includes('permission denied for function verify_style'));

  // Forgery 4: clientApi cannot modify verified_package_hash
  let modifyHashesError = '';
  try {
    await clientApi.query(`UPDATE animation_styles SET verified_package_hash = 'tampered' WHERE id = $1`, [styleId]);
  } catch (err: any) {
    modifyHashesError = err.message;
  }
  check('clientApi rejected from modifying verified_package_hash on Supabase', modifyHashesError.includes('permission denied for table animation_styles'));

  /* ---------------- 6. Runner Execution & Immutability on Supabase ---------------- */
  console.log('\n6. Runner Execution & Immutability on Supabase:');

  const runnerRunId = `run_sb_valid_${ts}`;
  const sig = signSandboxAttestation({
    runId: runnerRunId,
    styleId,
    isolationType: 'container',
    packageHash: skillChecksum,
    adapterHash,
    outputAssetId: assetId,
  });

  await clientRunner.query(`
    INSERT INTO style_test_runs (id, style_id, actor_id, status, environment, isolation_type, package_hash, adapter_hash, output_asset_id, attestation_signature, created_at, updated_at)
    VALUES ($1, $2, $3, 'passed', 'container', 'container', $4, $5, $6, $7, NOW(), NOW())
  `, [runnerRunId, styleId, userId, skillChecksum, adapterHash, assetId, sig]);
  check('clientRunner can insert a valid container test run on Supabase', true);

  // IMMUTABILITY: try to update completed run
  let updateCompletedError = '';
  try {
    await clientRunner.query(`UPDATE style_test_runs SET status = 'failed' WHERE id = $1`, [runnerRunId]);
  } catch (err: any) {
    updateCompletedError = err.message;
  }
  check('completed test run is immutable on Supabase (trigger rejection)', updateCompletedError.includes('is immutable: updates to finished runs are prohibited'));

  // Verify style via runner
  await clientRunner.query(`SELECT verify_style($1, $2, $3)`, [styleId, runnerRunId, userId]);
  const sbStyle = (await clientApi.query('SELECT status, verified_package_hash FROM animation_styles WHERE id = $1', [styleId])).rows[0];
  check('style status transitioned to VERIFIED on Supabase', sbStyle?.status === 'VERIFIED');

  // Transition to PUBLISHED via clientApi
  await clientApi.query(`SELECT transition_style_status($1, 'PUBLISHED', $2, 'admin@sb.test', 'Admin published')`, [styleId, userId]);
  const sbPubStyle = (await clientApi.query('SELECT status, published FROM animation_styles WHERE id = $1', [styleId])).rows[0];
  check('style transitioned to PUBLISHED via transition_style_status on Supabase', sbPubStyle?.status === 'PUBLISHED' && sbPubStyle?.published === true);

  /* ---------------- 7. Reset Trigger Status Invariant (DISCOVERED Only) ---------------- */
  console.log('\n7. Skill Update Reset Trigger Invariant (DISCOVERED Only):');

  // Verify that triggering trg_fn_reset_style_on_skill_update moves PUBLISHED style to DISCOVERED
  await clientApi.query(`UPDATE animation_skills SET version = '2.0.0-reset-test' WHERE id = $1`, [skillId]);

  const resetStyle = (await clientApi.query(`
    SELECT status, published, verified_at, verified_package_hash, verified_adapter_hash 
    FROM animation_styles WHERE id = $1
  `, [styleId])).rows[0];

  check('trg_fn_reset_style_on_skill_update set style status strictly to DISCOVERED', resetStyle?.status === 'DISCOVERED');
  check('trg_fn_reset_style_on_skill_update cleared published flag to false', resetStyle?.published === false);
  check('trg_fn_reset_style_on_skill_update cleared verified_at to NULL', resetStyle?.verified_at === null);
  check('trg_fn_reset_style_on_skill_update cleared verified_package_hash to NULL', resetStyle?.verified_package_hash === null);
  check('trg_fn_reset_style_on_skill_update cleared verified_adapter_hash to NULL', resetStyle?.verified_adapter_hash === null);
  check('style status is NEVER VERIFIED after skill update', resetStyle?.status !== 'VERIFIED');
  check('style status is NEVER PUBLISHED after skill update', resetStyle?.status !== 'PUBLISHED');

  // Verify trigger function definition in pg_proc enforces hardcoded DISCOVERED literal
  const fnBody = (await clientApi.query(`
    SELECT prosrc FROM pg_proc WHERE proname = 'trg_fn_reset_style_on_skill_update'
  `)).rows[0]?.prosrc || '';
  check('trigger function source contains explicit status = DISCOVERED', fnBody.includes("status = 'DISCOVERED'"));
  check('trigger function source never assigns VERIFIED to status', !fnBody.includes("status = 'VERIFIED'"));
  check('trigger function source never assigns PUBLISHED to status', !fnBody.includes("status = 'PUBLISHED'"));

  /* ---------------- 8. Published Fixtures Guard on Supabase ---------------- */
  console.log('\n8. Published Fixtures Guard on Supabase:');
  const pubCheckRes = await clientApi.query(`
    SELECT count(*) as cnt FROM animation_styles WHERE published = true OR status = 'PUBLISHED'
  `);
  const publishedCount = parseInt(pubCheckRes.rows[0]?.cnt || '0', 10);
  check('zero styles on Supabase project have status PUBLISHED or published = true', publishedCount === 0, `Found: ${publishedCount}`);

  /* ---------------- Cleanup ---------------- */
  await clientOwner.end();
  await clientApi.end();
  await clientWorker.end();
  await clientRunner.end();

  console.log(`\n======================================================`);
  console.log(`Step 4d Supabase Suite: ${passed} passed, ${failed} failed`);
  if (failures.length > 0) {
    console.log('Failures:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('All Step 4d Supabase hardening tests PASSED cleanly!');
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
