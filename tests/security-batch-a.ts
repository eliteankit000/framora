// Run against a disposable, local-only test server; never against production data.
import { randomBytes } from 'node:crypto';
import { generateTotpSecret, totpCode, verifyTotp } from '../server/lib/auth.ts';
const base = process.env.VISTOON_TEST_BASE ?? 'http://127.0.0.1:3100';
let failed = 0;
function check(name: string, ok: boolean) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed++; }
async function call(method: string, path: string, body?: unknown, cookie?: string) {
  const headers: Record<string,string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json() as any;
  return { status: res.status, json, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const suffix = randomBytes(8).toString('hex');
const password = randomBytes(18).toString('base64url');
const signup = await call('POST','/api/auth/signup',{email:`security-${suffix}@example.test`,password,displayName:'Security Test'});
check('new signup remains unverified', signup.status === 201 && signup.json.user.emailVerified === false);
check('anonymous project access rejected', (await call('GET','/api/projects')).status === 401);
check('public demo OTP helper removed', (await call('GET','/api/auth/demo-admin-code')).status === 404);
check('anonymous destructive reseed removed', (await call('POST','/api/dev/reseed', {})).status === 404);
check('ordinary user destructive reseed removed', (await call('POST','/api/dev/reseed', {}, signup.cookie)).status === 404);
check('wrong reseed method rejected', (await call('GET','/api/dev/reseed')).status === 404);
for (const field of ['role','is_admin','permissions']) {
  const response = await call('PATCH','/api/auth/profile',{[field]: field === 'role' ? 'admin' : true}, signup.cookie);
  check(`profile rejects ${field}`, response.status === 400);
}
const login = await call('POST','/api/auth/signin',{email:`security-${suffix}@example.test`,password});
check('ordinary login continues to work', login.status === 200 && !!login.cookie);
const secret = generateTotpSecret();
const current = totpCode(secret);
const bad = current === '000000' ? '000001' : '000000';
check('valid TOTP verifies', verifyTotp(secret,current));
check('invalid TOTP rejected', !verifyTotp(secret,bad));
const expired = totpCode(secret,Math.floor(Date.now()/30000)-10);
check('expired TOTP rejected', expired !== current && !verifyTotp(secret,expired));
console.log(`Batch A checks: ${failed ? `${failed} failed` : 'all passed'}`);
if (failed) process.exitCode = 1;
