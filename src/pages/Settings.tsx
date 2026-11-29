import { useState } from 'react';
import { Icon } from '../components/Icons';
import { Alert, AnchorButton, Avatar, Badge, Button, Card, Field, Input, PageHeader, Skeleton, Table, Td, Tr, cx, useToast } from '../components/ui';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ensureSupabaseClient, formatSupabaseAuthError } from '../lib/supabase';
import { bytes, timeAgo } from '../lib/format';

export default function Settings() {
  const { user, refresh } = useAuth();
  const [tab, setTab] = useState<'profile' | 'security' | 'usage' | 'data'>('profile');
  const { push } = useToast();
  const sessions = useApi<{ sessions: any[]; currentSessionId: string }>('/api/auth/sessions');
  const usage = useApi<any>('/api/usage');
  const plans = useApi<{ plans: any[] }>('/api/plans');

  const [profile, setProfile] = useState({ displayName: user?.displayName ?? '', avatarColor: user?.avatarColor ?? '#6244C5' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);

  const saveProfile = async () => {
    setBusy(true);
    try {
      await api.patch('/api/auth/profile', profile);
      await refresh();
      push({ title: 'Profile updated', tone: 'success' });
    } catch (err: any) {
      push({ title: 'Could not update profile', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const changePassword = async () => {
    setBusy(true);
    try {
      if (user?.authProvider === 'supabase') {
        const { client } = await ensureSupabaseClient();
        if (!client) {
          push({ title: 'Could not change password', description: 'Supabase Auth client is not configured.', tone: 'error' });
          return;
        }
        const { data: reauthData, error: reauthErr } = await client.auth.signInWithPassword({
          email: user.email,
          password: pw.currentPassword,
        });
        if (reauthErr || !reauthData?.session) {
          push({ title: 'Could not change password', description: 'Current password is incorrect', tone: 'error' });
          return;
        }
        const { error: updErr } = await client.auth.updateUser({ password: pw.newPassword });
        if (updErr) {
          push({ title: 'Could not change password', description: formatSupabaseAuthError(updErr, 'password'), tone: 'error' });
          return;
        }
        const { data: latestSess } = await client.auth.getSession();
        if (latestSess?.session?.access_token) {
          await api.post('/api/auth/supabase/password-updated', {
            accessToken: latestSess.session.access_token,
            keepCurrentSession: true,
          });
        }
      } else {
        await api.post('/api/auth/password', pw);
      }
      push({ title: 'Password changed', description: 'Other sessions were revoked.', tone: 'success' });
      setPw({ currentPassword: '', newPassword: '' });
      await sessions.reload(true);
    } catch (err: any) {
      push({ title: 'Could not change password', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const colors = [
    { hex: '#6244C5', label: 'Violet' },
    { hex: '#39845A', label: 'Green' },
    { hex: '#4A6FA5', label: 'Blue' },
    { hex: '#7C5A47', label: 'Chestnut' },
    { hex: '#B07D2B', label: 'Amber' },
    { hex: '#77756F', label: 'Slate' },
  ];

  const requestVerificationEmail = async () => {
    setBusy(true);
    try {
      if (user?.authProvider === 'supabase' && user.email) {
        const { client } = await ensureSupabaseClient();
        if (client) {
          const { error: resendErr } = await client.auth.resend({
            type: 'signup',
            email: user.email,
            options: { emailRedirectTo: `${window.location.origin}/verify-email` },
          });
          if (resendErr) throw new Error(formatSupabaseAuthError(resendErr, 'resend'));
          push({ title: 'Verification email requested', description: 'Check your inbox for a confirmation link.', tone: 'success' });
          return;
        }
      }
      await api.post('/api/auth/verify-email/request', {});
      push({ title: 'Verification email requested', description: 'Check your inbox for a confirmation link.', tone: 'success' });
    } catch (err: any) {
      push({ title: 'Email verification unavailable', description: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Settings" description="Account, security, usage and data controls." />

      <div className="grid gap-5 lg:grid-cols-[190px_1fr]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
          {[
            { id: 'profile', label: 'Profile', icon: 'user' as const },
            { id: 'security', label: 'Security', icon: 'lock' as const },
            { id: 'usage', label: 'Usage & plan', icon: 'layers' as const },
            { id: 'data', label: 'Data controls', icon: 'shield' as const },
          ].map((t) => {
            const Ico = Icon[t.icon];
            return (
              <button
                key={t.id}
                type="button"
                aria-current={tab === t.id ? 'page' : undefined}
                onClick={() => setTab(t.id as any)}
                className={cx('flex shrink-0 items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors', tab === t.id ? 'bg-surface font-medium text-ink border border-line shadow-xs' : 'text-muted hover:bg-hover/60 hover:text-ink border border-transparent')}
              >
                <Ico size={15} /> {t.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-4">
          {tab === 'profile' && (
            <Card className="p-5">
              <div className="flex items-center gap-3">
                <Avatar name={profile.displayName || 'F'} color={profile.avatarColor} size={52} />
                <div>
                  <div className="text-[15px] font-semibold">{profile.displayName}</div>
                  <div className="text-[12.5px] text-muted">{user?.email}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={user?.role === 'admin' ? 'accent' : 'neutral'}>{user?.role === 'admin' ? 'Administrator' : 'Creator'}</Badge>
                    <Badge tone="success">Controlled beta</Badge>
                    {user?.mfaEnabled && <Badge tone="info">MFA on</Badge>}
                    {user?.emailVerified ? (
                      <Badge tone="success">Email verified</Badge>
                    ) : (
                      <Badge tone="warn">Email unverified</Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                {!user?.emailVerified && (
                  <Alert
                    tone="warn"
                    title="Email not yet verified"
                    action={
                      <Button size="sm" onClick={requestVerificationEmail} loading={busy}>
                        Send verification email
                      </Button>
                    }
                  >
                    Verify your email address so verified-only operations stay unlocked in production builds.
                  </Alert>
                )}
                <Field label="Display name"><Input value={profile.displayName} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} /></Field>
                <Field label="Avatar colour">
                  <div className="flex gap-2">
                    {colors.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        aria-pressed={profile.avatarColor === c.hex}
                        onClick={() => setProfile({ ...profile, avatarColor: c.hex })}
                        aria-label={`Select avatar colour ${c.label}`}
                        className={cx('h-7 w-7 rounded-full border-2 transition-all', profile.avatarColor === c.hex ? 'border-ink scale-110' : 'border-transparent')}
                        style={{ background: c.hex }}
                      />
                    ))}
                  </div>
                </Field>
                <Button variant="primary" loading={busy} onClick={saveProfile}>Save profile</Button>
              </div>
            </Card>
          )}

          {tab === 'security' && (
            <>
              <Card className="p-5">
                <h2 className="text-[14px] font-semibold">Password</h2>
                <p className="mt-0.5 text-[12px] text-muted">Changing your password revokes every other session.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Current password"><Input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
                  <Field label="New password" hint="At least 10 characters."><Input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
                </div>
                <Button className="mt-3" variant="primary" loading={busy} disabled={!pw.currentPassword || pw.newPassword.length < 10} onClick={changePassword}>Update password</Button>
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                  <h2 className="text-[14px] font-semibold">Active sessions</h2>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await api.post('/api/auth/sessions/revoke-all');
                      if (user?.authProvider === 'supabase') {
                        const { client } = await ensureSupabaseClient();
                        await client?.auth.signOut({ scope: 'global' }).catch(() => {});
                      }
                      push({ title: 'All sessions revoked', tone: 'success' });
                      window.location.href = '/signin';
                    }}
                  >
                    Revoke all
                  </Button>
                </div>
                {sessions.loading ? <div className="p-4"><Skeleton className="h-20" /></div> : (
                  <Table head={['Device', 'IP', 'Last seen', '']}>
                    {sessions.data!.sessions.map((s) => (
                      <Tr key={s.id}>
                        <Td className="max-w-[280px]">
                          <span className="block truncate">{s.user_agent?.slice(0, 60) || 'Unknown device'}</span>
                          {s.id === sessions.data!.currentSessionId && <Badge tone="success">this session</Badge>}
                          {s.revoked_at && <Badge tone="neutral">revoked</Badge>}
                        </Td>
                        <Td className="font-mono text-[11.5px] text-muted">{s.ip || '—'}</Td>
                        <Td className="whitespace-nowrap text-muted">{timeAgo(s.last_seen_at)}</Td>
                        <Td>
                          {!s.revoked_at && s.id !== sessions.data!.currentSessionId && (
                            <Button size="sm" variant="ghost" onClick={async () => { await api.post(`/api/auth/sessions/${s.id}/revoke`); push({ title: 'Session revoked', tone: 'success' }); await sessions.reload(true); }}>Revoke</Button>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </Table>
                )}
              </Card>

              <Card className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-[14px] font-semibold">Multi-factor authentication</h2>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {user?.role === 'admin' ? 'Mandatory for administrators — admin access is refused without it.' : 'Strongly recommended. Admin accounts cannot sign in without MFA.'}
                    </p>
                  </div>
                  <Badge tone={user?.mfaEnabled ? 'success' : 'warn'}>{user?.mfaEnabled ? 'enabled' : 'not enrolled'}</Badge>
                </div>
                {user && <MfaControl mfaEnabled={Boolean(user.mfaEnabled)} />}
              </Card>
            </>
          )}

          {tab === 'usage' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: 'Completed renders', value: usage.data?.completedRenders ?? 0 },
                  { label: 'Storage used', value: bytes(usage.data?.storage?.bytes ?? 0) },
                  { label: 'Metered cost', value: `$${(usage.data?.costUsd ?? 0).toFixed(4)}` },
                ].map((s) => (
                  <Card key={s.label} className="p-4">
                    <div className="text-[12px] text-muted">{s.label}</div>
                    <div className="mt-1 text-[20px] font-semibold">{s.value}</div>
                  </Card>
                ))}
              </div>
              <Card className="overflow-hidden">
                <div className="border-b border-line px-4 py-2.5 text-[14px] font-semibold">Usage breakdown</div>
                <Table head={['Kind', 'Quantity', 'Events', 'Cost (USD)']}>
                  {(usage.data?.usage ?? []).map((u: any) => (
                    <Tr key={u.kind}>
                      <Td className="font-medium">{u.kind.replace(/_/g, ' ')}</Td>
                      <Td className="font-mono">{Number(u.quantity).toFixed(2)}</Td>
                      <Td className="font-mono text-muted">{u.events}</Td>
                      <Td className="font-mono">${(u.cost ?? 0).toFixed(4)}</Td>
                    </Tr>
                  ))}
                  {!usage.data?.usage?.length && <Tr><Td className="text-muted" >No usage recorded yet</Td><Td>{''}</Td><Td>{''}</Td><Td>{''}</Td></Tr>}
                </Table>
              </Card>
              <Card className="p-4">
                <h2 className="text-[14px] font-semibold">Plans</h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(plans.data?.plans ?? []).map((p) => (
                    <div key={p.id} className={cx('rounded-lg border p-3', p.current ? 'border-accent/40 bg-accentsoft/40' : 'border-line bg-surface')}>
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-medium">{p.name}</span>
                        <Badge tone={p.current ? 'accent' : 'neutral'}>{p.price}</Badge>
                      </div>
                      <ul className="mt-2 space-y-1 text-[11.5px] text-muted">
                        {p.features.map((f: string) => <li key={f} className="flex gap-1.5"><Icon.check size={11} className="mt-0.5 text-success-ink" />{f}</li>)}
                      </ul>
                      {p.note && <p className="mt-2 text-[11px] leading-5 text-muted">{p.note}</p>}
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}

          {tab === 'data' && (
            <>
              <Card className="p-5">
                <h2 className="text-[14px] font-semibold">Export your data</h2>
                <p className="mt-1 text-[12.5px] leading-6 text-muted">
                  Download a JSON export of your projects, scripts, DNA collections, reference profiles and job history. Private media files are
                  listed with their checksums so you can verify what is held.
                </p>
                <AnchorButton href="/api/account/export" className="mt-3" icon={<Icon.download size={13} />}>Download export</AnchorButton>
              </Card>
              <Card className="p-5 space-y-3">
                <h2 className="text-[14px] font-semibold">Deletion</h2>
                <p className="text-[12.5px] leading-6 text-muted">
                  Account deletion permanently removes projects, scripts, transcripts, reference profiles, render outputs and uploaded media from private
                  storage. Backups age out according to the documented retention window.
                </p>
                <Alert tone="info" title="Self-service account deletion is not yet available in this build">
                  Download a complete JSON backup using the export button above. Self-service deletion requires a verified backend teardown endpoint (`DELETE /api/auth/account`).
                </Alert>
              </Card>
              <Alert tone="info" title="What is never stored">
                No card data is stored — payment flows are hosted by the provider. API keys live in the server secret manager and never reach the
                browser bundle.
              </Alert>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MfaControl({ mfaEnabled }: { mfaEnabled: boolean }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [currentMfaCode, setCurrentMfaCode] = useState('');
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const { push } = useToast();

  if (recoveryCodes) {
    return (
      <div className="mt-3 rounded-md border border-line bg-bg p-3">
        <p className="text-[12px] font-medium">Save these single-use recovery codes now. They will not be shown again.</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11.5px]">
          {recoveryCodes.map((rc) => (
            <code key={rc} className="rounded-sm border border-line bg-surface px-2 py-1">{rc}</code>
          ))}
        </div>
        <Button size="sm" className="mt-3" onClick={() => window.location.reload()}>Done</Button>
      </div>
    );
  }

  return (
    <div className="mt-3">
      {!enrollment ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              type="password"
              aria-label="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-[200px]"
            />
            {mfaEnabled && (
              <Input
                aria-label="Current 6-digit MFA code"
                value={currentMfaCode}
                onChange={(e) => setCurrentMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Current 6-digit code"
                className="w-[170px] font-mono tracking-[0.15em]"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" icon={<Icon.lock size={13} />} onClick={async () => {
              try {
                const res = await api.post<{ secret: string; otpauth: string }>('/api/auth/mfa/enroll', {
                  currentPassword,
                  mfaCode: mfaEnabled ? currentMfaCode : undefined,
                });
                setEnrollment(res);
                setCurrentPassword('');
                setCurrentMfaCode('');
              } catch (err: any) { push({ title: 'Enrolment failed', description: err.message, tone: 'error' }); }
            }}>{mfaEnabled ? 'Replace authenticator' : 'Enrol authenticator'}</Button>
            {mfaEnabled && (
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  try {
                    await api.post('/api/auth/mfa/disable', {
                      currentPassword,
                      mfaCode: currentMfaCode || undefined,
                    });
                    push({ title: 'MFA disabled', tone: 'success' });
                    window.location.reload();
                  } catch (err: any) {
                    push({ title: 'Could not disable MFA', description: err.message, tone: 'error' });
                  }
                }}
              >
                Disable MFA
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-line bg-bg p-3">
          <p className="text-[12px] text-muted">Add this secret to your authenticator, then confirm a code.</p>
          <code className="mt-1.5 block break-all rounded-sm border border-line bg-surface px-2 py-1.5 font-mono text-[11.5px]">{enrollment.secret}</code>
          <div className="mt-2 flex gap-2">
            <Input aria-label="Confirmation 6-digit MFA code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" className="w-[130px] font-mono tracking-[0.25em]" />
            <Button size="sm" onClick={async () => {
              try {
                const res = await api.post<{ ok: boolean; recoveryCodes: string[] }>('/api/auth/mfa/confirm', { code });
                push({ title: 'MFA enrolled', tone: 'success' });
                setEnrollment(null);
                setRecoveryCodes(res.recoveryCodes ?? null);
              } catch (err: any) { push({ title: 'Code rejected', description: err.message, tone: 'error' }); }
            }}>Confirm</Button>
          </div>
        </div>
      )}
    </div>
  );
}
