import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/logo';
import { Alert, Button, ButtonLink, Field, Input, cx } from '../components/ui';
import { api, type User } from '../lib/api';
import { useAuth } from '../lib/auth';

function resolvePostAuthTarget(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from !== 'string') return '/legacy-ui';
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\') || from.includes('\\')) return '/legacy-ui';
  if (from === '/signin' || from === '/signup' || from === '/forgot-password' || from === '/reset-password') return '/legacy-ui';
  return from;
}

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [mfaNeeded, setMfaNeeded] = useState(false);
  const [mfaEnrollmentRequired, setMfaEnrollmentRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        email,
        password,
        mfaCode: !useRecovery && mfaCode ? mfaCode : undefined,
        recoveryCode: useRecovery && recoveryCode ? recoveryCode.trim() : undefined,
      };
      const res = await api.post<{ user: User }>('/api/auth/signin', payload);
      setUser(res.user);
      navigate(resolvePostAuthTarget(location.state), { replace: true });
    } catch (err: any) {
      setError(err.message);
      if (err.payload?.mfaRequired) {
        setMfaNeeded(true);
        setMfaEnrollmentRequired(Boolean(err.payload?.mfaEnrollmentRequired));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="hidden flex-col justify-between border-r border-line bg-sidebar p-10 lg:flex">
        <Link to="/" aria-label="FRAMORA landing page"><Logo size={28} /></Link>
        <div>
          <h2 className="max-w-sm text-[27px] font-semibold leading-tight tracking-[-0.02em]">
            Script to video, with every measurement visible.
          </h2>
          <ul className="mt-6 space-y-2.5 text-[13px] text-muted">
            {['Exact length verified by code', 'Evidence ledger for every finding', 'Measured QA on every render', 'Private by default, tenant-isolated'].map((t) => (
              <li key={t} className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-accent" aria-hidden="true" />{t}</li>
            ))}
          </ul>
        </div>
        <p className="text-[11.5px] text-muted">Controlled beta · light theme only</p>
      </div>

      <main id="main-content" className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-6 lg:hidden"><Logo size={26} /></div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Sign in to FRAMORA</h1>
          <p className="mt-1 text-[13.5px] text-muted">Sign in with your account.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Email">
              <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" required />
            </Field>
            <div>
              <Field label="Password">
                <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••" required />
              </Field>
              <div className="mt-1.5 text-right">
                <Link to="/forgot-password" className="text-[12px] text-muted underline decoration-line underline-offset-2 hover:text-ink hover:decoration-accent">
                  Forgot password?
                </Link>
              </div>
            </div>
            {mfaNeeded && !mfaEnrollmentRequired && (
              <div className="space-y-2">
                {!useRecovery ? (
                  <Field label="Authenticator code" hint="Enter the 6-digit code from your authenticator app.">
                    <Input
                      inputMode="numeric"
                      maxLength={6}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="font-mono tracking-[0.3em]"
                      autoFocus
                    />
                  </Field>
                ) : (
                  <Field label="MFA recovery code" hint="Each recovery code can only be used once.">
                    <Input
                      value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                      placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
                      className="font-mono"
                      autoFocus
                    />
                  </Field>
                )}
                <button
                  type="button"
                  onClick={() => { setUseRecovery((v) => !v); setError(null); }}
                  className="text-[12px] text-accent hover:underline"
                >
                  {useRecovery ? 'Use authenticator app code instead' : 'Use a single-use recovery code instead'}
                </button>
              </div>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            {mfaEnrollmentRequired && (
              <Alert tone="warn" title="MFA enrolment required">
                This administrator has not enrolled an authenticator. MFA is mandatory before admin access is granted.
              </Alert>
            )}
            <Button type="submit" variant="primary" className="w-full" size="lg" loading={busy}>Sign in</Button>
          </form>

          <p className="mt-6 text-center text-[13px] text-muted">
            No account? <Link to="/signup" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Create one</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export function SignUp() {
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { setUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const strength = Math.min(4, Math.floor(form.password.length / 4) + (/[A-Z]/.test(form.password) ? 1 : 0) + (/\d/.test(form.password) ? 1 : 0));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ user: User }>('/api/auth/signup', { email: form.email, password: form.password, displayName: form.displayName });
      setUser(res.user);
      navigate(resolvePostAuthTarget(location.state), { replace: true });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-[400px]">
        <Link to="/" className="mb-7 inline-flex" aria-label="FRAMORA landing page"><Logo size={26} /></Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Create your workspace</h1>
        <p className="mt-1 text-[13.5px] text-muted">Controlled beta. Free quotas, no card required.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Display name">
            <Input autoComplete="name" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="Maya Iyer" required minLength={2} />
          </Field>
          <Field label="Work email">
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@studio.com" required />
          </Field>
          <Field label="Password" hint="At least 10 characters. Breached-password screening is enabled where the auth provider supports it.">
            <Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••••" required minLength={10} />
          </Field>
          <div>
            <div className="flex gap-1" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <span key={i} className={cx('h-1 flex-1 rounded-full', i < strength ? (strength >= 3 ? 'bg-success' : 'bg-accent') : 'bg-line')} />
              ))}
            </div>
            <p className="mt-1 text-[11.5px] text-muted" aria-live="polite">
              {form.password ? `Password strength: ${['Very weak', 'Weak', 'Fair', 'Good', 'Strong'][strength]}` : 'Minimum 10 characters'}
            </p>
          </div>
          <Field label="Confirm password">
            <Input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} placeholder="••••••••••" required />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>Create workspace</Button>
        </form>
        <p className="mt-4 text-[11.5px] leading-5 text-muted">
          By continuing you agree that uploaded references must be material you have the rights to use. FRAMORA does not republish or reuse
          your private media.
        </p>
        <p className="mt-5 text-center text-[13px] text-muted">
          Already have an account? <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Sign in</Link>
        </p>
      </div>
    </main>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSubmitted(false);
    try {
      await api.post('/api/auth/password-reset/request', { email });
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-[400px]">
        <Link to="/" className="mb-7 inline-flex" aria-label="FRAMORA landing page"><Logo size={26} /></Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Reset your password</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Enter your email address. If outbound email is configured and the account exists, a reset link will be sent.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email">
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" required />
          </Field>
          {error && <Alert tone="warn" title="Password reset email unavailable">{error}</Alert>}
          {submitted && (
            <Alert tone="info" title="Check your inbox">
              If this address is registered, reset instructions have been queued. Already have a reset token? Proceed to enter it on the next page.
            </Alert>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
            Send reset instructions
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between text-[13px] text-muted">
          <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Back to sign in</Link>
          <Link to="/reset-password" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Enter reset token</Link>
        </div>
      </div>
    </main>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(() => params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/auth/password-reset/confirm', { token: token.trim(), newPassword: password });
      setDone(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-[400px]">
        <Link to="/" className="mb-7 inline-flex" aria-label="FRAMORA landing page"><Logo size={26} /></Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Choose a new password</h1>
        <p className="mt-1 text-[13.5px] text-muted">Minimum 10 characters. All active sessions will be signed out.</p>

        {done ? (
          <div className="mt-6 space-y-4">
            <Alert tone="success" title="Password updated">
              Your password has been changed and previous sessions revoked. Sign in with your new password.
            </Alert>
            <ButtonLink to="/signin" variant="primary" size="lg" className="w-full">Go to sign in</ButtonLink>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Reset token">
              <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste reset token" className="font-mono" required />
            </Field>
            <Field label="New password" hint="Minimum 10 characters">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••" minLength={10} required />
            </Field>
            <Field label="Confirm new password">
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••••" required />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>Update password</Button>
          </form>
        )}

        <p className="mt-5 text-center text-[13px] text-muted">
          <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const urlToken = params.get('token') ?? '';
  const [token, setToken] = useState(urlToken);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const { user, refresh } = useAuth();

  const verifyToken = async (candidate: string) => {
    if (!candidate.trim()) return;
    setStatus('verifying');
    setError(null);
    try {
      await api.post('/api/auth/verify-email/confirm', { token: candidate.trim() });
      setStatus('verified');
      await refresh().catch(() => {});
    } catch (err: any) {
      setStatus('error');
      setError(err.message);
    }
  };

  useEffect(() => {
    if (urlToken) void verifyToken(urlToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlToken]);

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-[400px]">
        <Link to="/" className="mb-7 inline-flex" aria-label="FRAMORA landing page"><Logo size={26} /></Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Verify your email</h1>
        <p className="mt-1 text-[13.5px] text-muted">Confirm ownership of your email address before protected production operations.</p>

        <div className="mt-6 space-y-4">
          {status === 'verified' ? (
            <>
              <Alert tone="success" title="Email verified">Your email address is confirmed.</Alert>
              <ButtonLink to={user ? '/legacy-ui' : '/signin'} variant="primary" size="lg" className="w-full">
                {user ? 'Open workspace' : 'Sign in'}
              </ButtonLink>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifyToken(token);
              }}
              className="space-y-4"
            >
              <Field label="Verification token">
                <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste verification token" className="font-mono" required />
              </Field>
              {error && <Alert tone="danger">{error}</Alert>}
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={status === 'verifying'}>
                Confirm email address
              </Button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
