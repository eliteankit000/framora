import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/logo';
import { Icon } from '../components/Icons';
import { Alert, Button, ButtonLink, Card, Field, Input, cx } from '../components/ui';
import { useAuth } from '../lib/auth';
import { api, type User } from '../lib/api';
import {
  ensureSupabaseClient,
  formatSupabaseAuthError,
  isEmailNotConfirmedError,
} from '../lib/supabase';
import { AuthBrandPanel } from '../components/auth/AuthBrandPanel';
import './auth.css';

const POST_AUTH_NEXT_STORAGE_KEY = 'framora.post_auth_next';
const AUTH_LOOP_PATHS = new Set(['/signin', '/signup', '/forgot-password', '/reset-password', '/verify-email']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const inflightCallbacks = new Map<string, Promise<unknown>>();

function runCallbackOnce<T>(key: string, executor: () => Promise<T>): Promise<T> {
  const existing = inflightCallbacks.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const created = executor();
  inflightCallbacks.set(key, created);
  return created;
}

export function sanitizeInternalRedirectPath(candidate: unknown): string | null {
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  const pathOnly = trimmed.split(/[?#]/)[0] || '/';
  if (AUTH_LOOP_PATHS.has(pathOnly)) return null;
  return trimmed;
}

/** Reject open redirects across both location state and URL query parameters. */
export function resolvePostAuthTarget(state: unknown, search = ''): string {
  const stateCandidate = (state as { from?: unknown; redirect?: unknown } | null);
  const fromState = sanitizeInternalRedirectPath(stateCandidate?.from ?? stateCandidate?.redirect);
  if (fromState) return fromState;

  if (search) {
    const params = new URLSearchParams(search);
    const fromQuery = sanitizeInternalRedirectPath(params.get('redirect') ?? params.get('next') ?? params.get('from'));
    if (fromQuery) return fromQuery;
  }

  return '/legacy-ui';
}

function savePendingPostAuthTarget(target: string): void {
  try {
    if (target && target !== '/legacy-ui') {
      sessionStorage.setItem(POST_AUTH_NEXT_STORAGE_KEY, target);
    } else {
      sessionStorage.removeItem(POST_AUTH_NEXT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability cleanly.
  }
}

function consumePendingPostAuthTarget(fallback = '/legacy-ui'): string {
  try {
    const saved = sessionStorage.getItem(POST_AUTH_NEXT_STORAGE_KEY);
    sessionStorage.removeItem(POST_AUTH_NEXT_STORAGE_KEY);
    return sanitizeInternalRedirectPath(saved) ?? fallback;
  } catch {
    return fallback;
  }
}

function scorePasswordStrength(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: 'Password strength: Enter at least 10 characters' };
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const diversity = (hasUpper ? 1 : 0) + (hasLower ? 1 : 0) + (hasDigit ? 1 : 0) + (hasSymbol ? 1 : 0);

  if (password.length < 10) {
    return { score: 1, label: 'Password strength: Weak — minimum 10 characters required' };
  }
  const raw = Math.min(4, Math.floor(password.length / 4) + (diversity >= 3 ? 2 : diversity >= 2 ? 1 : 0));
  if (raw <= 1) return { score: 1, label: 'Password strength: Weak — add uppercase letters, numbers, or symbols' };
  if (raw === 2) return { score: 2, label: 'Password strength: Fair — add more character variety or length' };
  if (raw === 3) return { score: 3, label: 'Password strength: Good — stronger against guessing' };
  return { score: 4, label: 'Password strength: Strong — avoid reusing across other sites' };
}

function PasswordInputWithToggle({
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  minLength,
  maxLength,
  required,
  visible,
  onToggleVisible,
  toggleLabel,
  inputClassName,
  splitTheme = false,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  placeholder: string;
  autoComplete: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  visible: boolean;
  onToggleVisible: () => void;
  toggleLabel: string;
  inputClassName?: string;
  splitTheme?: boolean;
}) {
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        autoComplete={autoComplete}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
        className={cx('pr-9', inputClassName)}
      />
      <button
        type="button"
        onClick={onToggleVisible}
        aria-label={toggleLabel}
        aria-pressed={visible}
        className={cx(
          'absolute right-2 top-1/2 -translate-y-1/2 rounded p-1',
          splitTheme
            ? 'auth-password-toggle'
            : 'text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        )}
      >
        {visible ? <Icon.eyeOff size={15} /> : <Icon.eye size={15} />}
      </button>
    </div>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg flex flex-col">
      <header className="flex h-16 items-center justify-between px-6 border-b border-line/70">
        <Link to="/" aria-label="FRAMORA home"><Logo size={26} /></Link>
        <Link to="/" className="text-[12.5px] text-muted hover:text-ink transition-colors">Back to overview</Link>
      </header>
      <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center p-5 focus:outline-none">
        <Card className="w-full max-w-[400px] p-6 sm:p-7">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="mt-1 text-[13px] text-muted">{subtitle}</p>
          <div className="mt-5">{children}</div>
        </Card>
      </main>
    </div>
  );
}

type AuthMode = 'signin' | 'signup';

function SignInCard({
  active,
  headingRef,
}: {
  active: boolean;
  headingRef: React.Ref<HTMLHeadingElement>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [mfaNeeded, setMfaNeeded] = useState(false);
  const [mfaEnrollmentRequired, setMfaEnrollmentRequired] = useState(false);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submittingRef = useRef(false);
  const pendingSupabaseTokenRef = useRef<string | null>(null);
  const { setUser, exchangeSupabaseSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const target = resolvePostAuthTarget(location.state, location.search);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleResendConfirmation = async () => {
    if (!needsEmailConfirm || resendCooldown > 0) return;
    setResendNotice(null);
    setError(null);
    const { client } = await ensureSupabaseClient();
    if (!client) return;
    const { error: resendErr } = await client.auth.resend({
      type: 'signup',
      email: needsEmailConfirm,
      options: { emailRedirectTo: `${window.location.origin}/verify-email` },
    });
    if (resendErr) {
      setError(formatSupabaseAuthError(resendErr, 'resend'));
      return;
    }
    setResendCooldown(60);
    setResendNotice(`Confirmation email sent to ${needsEmailConfirm}.`);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !EMAIL_RE.test(normalizedEmail)) {
      setError('Enter a valid email address');
      return;
    }
    if (!password) {
      setError('Enter your password');
      return;
    }
    if (mfaNeeded) {
      if (useRecovery && recoveryCode.trim().length < 8) {
        setError('Enter a valid single-use recovery code');
        return;
      }
      if (!useRecovery && !/^\d{6}$/.test(mfaCode.trim())) {
        setError('Enter the 6-digit code from your authenticator');
        return;
      }
    }

    submittingRef.current = true;
    setBusy(true);
    setError(null);
    setResendNotice(null);
    setMfaEnrollmentRequired(false);

    try {
      const mfaPayload = mfaNeeded
        ? (useRecovery ? { recoveryCode: recoveryCode.trim() } : { mfaCode: mfaCode.trim() })
        : {};

      // Complete Supabase MFA step cleanly if Supabase password auth already succeeded in step 1.
      if (mfaNeeded && pendingSupabaseTokenRef.current) {
        await exchangeSupabaseSession(pendingSupabaseTokenRef.current, {
          flow: 'signin',
          ...mfaPayload,
        });
        pendingSupabaseTokenRef.current = null;
        navigate(target, { replace: true });
        return;
      }

      const { client } = await ensureSupabaseClient();
      if (client) {
        savePendingPostAuthTarget(target);
        const { data, error: sbErr } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (!sbErr && data?.session?.access_token) {
          setNeedsEmailConfirm(null);
          try {
            await exchangeSupabaseSession(data.session.access_token, {
              flow: 'signin',
              ...mfaPayload,
            });
            pendingSupabaseTokenRef.current = null;
            navigate(target, { replace: true });
            return;
          } catch (exErr: any) {
            if (exErr?.payload?.mfaRequired) {
              pendingSupabaseTokenRef.current = data.session.access_token;
              setMfaNeeded(true);
              setMfaEnrollmentRequired(Boolean(exErr?.payload?.mfaEnrollmentRequired));
            }
            if (exErr?.payload?.emailVerificationRequired) {
              setNeedsEmailConfirm(normalizedEmail);
            }
            setError(exErr?.message ?? 'Unable to complete sign in');
            return;
          }
        }

        if (sbErr) {
          if (isEmailNotConfirmedError(sbErr)) {
            setNeedsEmailConfirm(normalizedEmail);
            setError(formatSupabaseAuthError(sbErr, 'signin'));
            return;
          }
          if ((sbErr as any)?.status === 429 || String((sbErr as any)?.code ?? '').includes('rate_limit')) {
            setError(formatSupabaseAuthError(sbErr, 'signin'));
            return;
          }
          // Fall through once to /api/auth/signin so pre-existing local accounts keep working cleanly
          // while non-existent credentials still return an identical generic 401 Invalid email or password.
        }
      }

      const res = await api.post<{ user: User }>('/api/auth/signin', {
        email: normalizedEmail,
        password,
        ...mfaPayload,
      });
      setUser(res.user);
      navigate(target, { replace: true });
    } catch (err: any) {
      if (err?.payload?.mfaRequired) {
        setMfaNeeded(true);
        setMfaEnrollmentRequired(Boolean(err?.payload?.mfaEnrollmentRequired));
      }
      if (err?.payload?.emailVerificationRequired) {
        setNeedsEmailConfirm(normalizedEmail);
      }
      setError(err?.message ?? 'Invalid email or password');
    } finally {
      setBusy(false);
      submittingRef.current = false;
    }
  };

  const HeadingTag = active ? 'h1' : 'h2';

  return (
    <>
      <div className="auth-card-header">
        <HeadingTag ref={headingRef} tabIndex={-1} className="auth-card-title focus:outline-none">
          Welcome back
        </HeadingTag>
        <p className="auth-card-subtitle">Sign in to continue with FRAMORA.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone={mfaEnrollmentRequired ? 'warn' : 'danger'}>{error}</Alert>}
        {resendNotice && <Alert tone="success">{resendNotice}</Alert>}
        {needsEmailConfirm && (
          <Alert
            tone="warn"
            title="Verification needed"
            action={
              <Button size="sm" onClick={handleResendConfirmation} disabled={resendCooldown > 0}>
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend link'}
              </Button>
            }
          >
            Confirm <strong>{needsEmailConfirm}</strong> from your inbox before signing in.
          </Alert>
        )}
        <Field label="Email">
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              pendingSupabaseTokenRef.current = null;
              setMfaNeeded(false);
            }}
            placeholder="you@company.com"
            className="auth-input"
          />
        </Field>
        <Field label="Password">
          <PasswordInputWithToggle
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              pendingSupabaseTokenRef.current = null;
            }}
            placeholder="Your password"
            autoComplete="current-password"
            required
            visible={showPassword}
            onToggleVisible={() => setShowPassword((v) => !v)}
            toggleLabel={showPassword ? 'Hide characters' : 'Reveal characters'}
            inputClassName="auth-input"
            splitTheme
          />
        </Field>
        {mfaNeeded && (
          !useRecovery ? (
            <Field label="Authenticator code" hint="6-digit code from your authenticator app.">
              <Input
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="auth-input font-mono tracking-[0.25em]"
                autoFocus
              />
            </Field>
          ) : (
            <Field label="Recovery code" hint="One of the 8 single-use codes issued during MFA enrollment.">
              <Input
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="ABCD-EFGH-IJKL"
                className="auth-input font-mono tracking-[0.12em]"
                autoFocus
              />
            </Field>
          )
        )}
        <Button type="submit" variant="primary" size="lg" className="w-full auth-primary-btn" loading={busy} disabled={busy}>
          {mfaNeeded ? 'Verify and continue' : 'Sign in'}
        </Button>
        {mfaNeeded && !mfaEnrollmentRequired && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => { setUseRecovery(!useRecovery); setError(null); }}
              className="auth-inline-link text-[12px]"
            >
              {useRecovery ? 'Use 6-digit authenticator code instead' : 'Lost your authenticator? Use a single-use recovery code'}
            </button>
          </div>
        )}
        <div className="auth-card-footer">
          <Link to="/forgot-password" className="auth-inline-link">
            Forgot password?
          </Link>
          <span>
            No account?{' '}
            <Link to={{ pathname: '/signup', search: location.search }} state={location.state} className="auth-inline-link">
              Create one
            </Link>
          </span>
        </div>
      </form>
    </>
  );
}

type SignUpTouched = { displayName?: boolean; email?: boolean; password?: boolean; confirm?: boolean };

function SignUpCard({
  active,
  headingRef,
}: {
  active: boolean;
  headingRef: React.Ref<HTMLHeadingElement>;
}) {
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [touched, setTouched] = useState<SignUpTouched>({});
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [resending, setResending] = useState(false);

  const submittingRef = useRef(false);
  const { setUser, exchangeSupabaseSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const postAuthTarget = resolvePostAuthTarget(location.state, location.search);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const strength = useMemo(() => scorePasswordStrength(form.password), [form.password]);

  const rawFieldErrors = useMemo(() => {
    const trimmedName = form.displayName.trim();
    const trimmedEmail = form.email.trim().toLowerCase();
    return {
      displayName:
        !trimmedName
          ? 'Enter your name'
          : trimmedName.length < 2
            ? 'Display name must be at least 2 characters'
            : trimmedName.length > 60
              ? 'Display name must be 60 characters or fewer'
              : undefined,
      email:
        !trimmedEmail
          ? 'Enter your email address'
          : !EMAIL_RE.test(trimmedEmail)
            ? 'Enter a valid email address'
            : undefined,
      password:
        !form.password
          ? 'Create a password'
          : form.password.length < 10
            ? 'Use at least 10 characters'
            : form.password.length > 200
              ? 'Password must be 200 characters or fewer'
              : undefined,
      confirm:
        !form.confirm
          ? 'Confirm your password'
          : form.password !== form.confirm
            ? 'Passwords do not match'
            : undefined,
    };
  }, [form]);

  const visibleErrors = {
    displayName: (submittedOnce || touched.displayName) ? rawFieldErrors.displayName : undefined,
    email: (submittedOnce || touched.email) ? rawFieldErrors.email : undefined,
    password: (submittedOnce || touched.password) ? rawFieldErrors.password : undefined,
    confirm: (submittedOnce || touched.confirm) ? rawFieldErrors.confirm : undefined,
  };

  const resendConfirmation = async () => {
    if (!pendingVerificationEmail || resendCooldown > 0 || resending) return;
    setResending(true);
    setResendFeedback(null);
    try {
      const { client } = await ensureSupabaseClient();
      if (client) {
        const { error: resendErr } = await client.auth.resend({
          type: 'signup',
          email: pendingVerificationEmail,
          options: { emailRedirectTo: `${window.location.origin}/verify-email` },
        });
        if (resendErr) {
          setResendFeedback({ tone: 'danger', message: formatSupabaseAuthError(resendErr, 'resend') });
          return;
        }
        setResendCooldown(60);
        setResendFeedback({ tone: 'success', message: `Confirmation email sent to ${pendingVerificationEmail}.` });
      } else {
        setResendFeedback({ tone: 'danger', message: 'Check your inbox for the verification link or sign in to request another.' });
      }
    } finally {
      setResending(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    setSubmittedOnce(true);
    setError(null);
    if (rawFieldErrors.displayName || rawFieldErrors.email || rawFieldErrors.password || rawFieldErrors.confirm) {
      return;
    }

    const normalizedEmail = form.email.trim().toLowerCase();
    const trimmedName = form.displayName.trim();

    submittingRef.current = true;
    setBusy(true);

    try {
      savePendingPostAuthTarget(postAuthTarget);
      const { client } = await ensureSupabaseClient();

      if (client) {
        const { data, error: sbErr } = await client.auth.signUp({
          email: normalizedEmail,
          password: form.password,
          options: {
            data: { display_name: trimmedName },
            emailRedirectTo: `${window.location.origin}/verify-email`,
          },
        });

        if (sbErr) {
          setError(formatSupabaseAuthError(sbErr, 'signup'));
          return;
        }

        if (data?.session?.access_token) {
          try {
            await exchangeSupabaseSession(data.session.access_token, {
              displayName: trimmedName,
              flow: 'signup',
            });
            navigate(consumePendingPostAuthTarget(postAuthTarget), { replace: true });
            return;
          } catch (exErr: any) {
            if (exErr?.payload?.emailVerificationRequired) {
              setPendingVerificationEmail(normalizedEmail);
              setResendCooldown(60);
              return;
            }
            setError(exErr?.message ?? 'Account was created, but session initialization failed. Try signing in.');
            return;
          }
        }

        // Session is null: Supabase requires email verification before session activation
        // (also preserves anti-enumeration when identities is empty on existing accounts).
        setPendingVerificationEmail(normalizedEmail);
        setResendCooldown(60);
        return;
      }

      const res = await api.post<{ user: User; emailVerificationRequired?: boolean }>('/api/auth/signup', {
        email: normalizedEmail,
        password: form.password,
        displayName: trimmedName,
      });

      if (res.emailVerificationRequired) {
        setPendingVerificationEmail(normalizedEmail);
        setResendCooldown(60);
        return;
      }

      setUser(res.user);
      navigate(consumePendingPostAuthTarget(postAuthTarget), { replace: true });
    } catch (err: any) {
      setError(err?.message ?? 'Unable to create account right now.');
    } finally {
      setBusy(false);
      submittingRef.current = false;
    }
  };

  const HeadingTag = active ? 'h1' : 'h2';

  if (pendingVerificationEmail) {
    return (
      <>
        <div className="auth-card-header">
          <HeadingTag ref={headingRef} tabIndex={-1} className="auth-card-title focus:outline-none">
            Verify your email
          </HeadingTag>
          <p className="auth-card-subtitle">Confirm your email address before entering FRAMORA.</p>
        </div>
        <div className="space-y-4">
          <Alert tone="info" title="Confirmation required">
            If <strong>{pendingVerificationEmail}</strong> is eligible for registration, we have sent a confirmation link. Open that link to verify your address and activate your workspace.
          </Alert>
          {resendFeedback && <Alert tone={resendFeedback.tone}>{resendFeedback.message}</Alert>}
          <div className="space-y-2.5 text-[12.5px] text-muted">
            <p>Check your spam or promotions folder if the message does not arrive within a minute.</p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full auth-primary-btn"
            onClick={resendConfirmation}
            loading={resending}
            disabled={resendCooldown > 0 || resending}
          >
            {resendCooldown > 0 ? `Resend confirmation email (${resendCooldown}s)` : 'Resend confirmation email'}
          </Button>
          <div className="auth-card-footer">
            <button
              type="button"
              onClick={() => {
                setPendingVerificationEmail(null);
                setResendFeedback(null);
                setError(null);
              }}
              className="auth-inline-link"
            >
              Use a different email
            </button>
            <Link to={{ pathname: '/signin', search: location.search }} state={location.state} className="auth-inline-link">
              Back to sign in
            </Link>
          </div>
        </div>
      </>
    );
  }

  const strengthLevel = Math.max(1, Math.min(4, strength.score));
  const strengthToneClass =
    strength.score <= 1
      ? 'is-weak'
      : strength.score === 2
        ? 'is-fair'
        : strength.score === 3
          ? 'is-good'
          : 'is-strong';

  return (
    <>
      <div className="auth-card-header">
        <HeadingTag ref={headingRef} tabIndex={-1} className="auth-card-title focus:outline-none">
          Create your account
        </HeadingTag>
        <p className="auth-card-subtitle">Start creating with FRAMORA.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Display name" error={visibleErrors.displayName}>
          <Input
            required
            minLength={2}
            maxLength={60}
            autoComplete="name"
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, displayName: true }))}
            placeholder="Your name"
            className="auth-input"
          />
        </Field>
        <Field label="Email address" error={visibleErrors.email}>
          <Input
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            placeholder="you@company.com"
            className="auth-input"
          />
        </Field>
        <Field
          label="Password"
          error={visibleErrors.password}
          hint={!visibleErrors.password ? 'Minimum 10 characters. Avoid reused or commonly breached passwords.' : undefined}
        >
          <PasswordInputWithToggle
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            placeholder="At least 10 characters"
            autoComplete="new-password"
            minLength={10}
            maxLength={200}
            required
            visible={showPassword}
            onToggleVisible={() => setShowPassword((v) => !v)}
            toggleLabel={showPassword ? 'Hide characters' : 'Reveal characters'}
            inputClassName="auth-input"
            splitTheme
          />
          {form.password.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <div className="auth-strength-track" aria-hidden="true">
                <div className={cx('auth-strength-bar', `is-score-${strengthLevel}`, strengthToneClass)} />
              </div>
              <p className="auth-strength-label" aria-live="polite">
                {strength.label}
              </p>
            </div>
          )}
        </Field>
        <Field label="Confirm password" error={visibleErrors.confirm}>
          <PasswordInputWithToggle
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
            placeholder="Repeat password"
            autoComplete="new-password"
            required
            visible={showConfirm}
            onToggleVisible={() => setShowConfirm((v) => !v)}
            toggleLabel={showConfirm ? 'Hide confirmation characters' : 'Reveal confirmation characters'}
            inputClassName="auth-input"
            splitTheme
          />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full auth-primary-btn" loading={busy} disabled={busy}>
          Create workspace
        </Button>
        <div className="auth-card-footer is-centered">
          <span>
            Already have an account?{' '}
            <Link to={{ pathname: '/signin', search: location.search }} state={location.state} className="auth-inline-link">
              Sign in
            </Link>
          </span>
        </div>
      </form>
    </>
  );
}

function AuthSplitExperience({ fallbackMode = 'signin' }: { fallbackMode?: AuthMode }) {
  const location = useLocation();
  const mode: AuthMode =
    location.pathname === '/signup'
      ? 'signup'
      : location.pathname === '/signin'
        ? 'signin'
        : fallbackMode;
  const isSignup = mode === 'signup';

  const [prevMode, setPrevMode] = useState<AuthMode>(mode);
  const [outgoingMode, setOutgoingMode] = useState<AuthMode | null>(null);
  const [mobileTransition, setMobileTransition] = useState<'none' | 'to-signup' | 'to-signin'>('none');
  const cardRef = useRef<HTMLDivElement>(null);
  const signInFaceRef = useRef<HTMLDivElement>(null);
  const signUpFaceRef = useRef<HTMLDivElement>(null);
  const signInHeadingRef = useRef<HTMLHeadingElement>(null);
  const signUpHeadingRef = useRef<HTMLHeadingElement>(null);

  if (prevMode !== mode) {
    const previousMode = prevMode;
    setPrevMode(mode);

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches;

    if (!reducedMotion && isDesktop) {
      // Keep the departing face mounted while the 3D card rotates so both sides stay visible.
      setOutgoingMode(previousMode);
      setMobileTransition('none');
    } else {
      setOutgoingMode(null);
      setMobileTransition(reducedMotion ? 'none' : mode === 'signup' ? 'to-signup' : 'to-signin');
    }
  }

  const transitionHandledInitialRef = useRef(mode);

  useEffect(() => {
    if (transitionHandledInitialRef.current === mode) return;
    transitionHandledInitialRef.current = mode;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches;

    const settleTimer = window.setTimeout(() => {
      setOutgoingMode(null);
      setMobileTransition('none');
    }, reducedMotion ? 0 : isDesktop ? 640 : 280);

    const focusDelay = reducedMotion ? 0 : isDesktop ? 590 : 270;
    const focusTimer = window.setTimeout(() => {
      const activeFace = mode === 'signup' ? signUpFaceRef.current : signInFaceRef.current;
      const targetHeading = mode === 'signup' ? signUpHeadingRef.current : signInHeadingRef.current;
      if (activeFace && document.activeElement && activeFace.contains(document.activeElement)) {
        return;
      }
      targetHeading?.focus({ preventScroll: true });
    }, focusDelay);

    return () => {
      window.clearTimeout(settleTimer);
      window.clearTimeout(focusTimer);
    };
  }, [mode]);

  const showSignInFace = !isSignup || outgoingMode === 'signin';
  const showSignUpFace = isSignup || outgoingMode === 'signup';

  return (
    <div className="auth-split-root">
      <div className="auth-split-grid">
        <AuthBrandPanel />
        <main id="main-content" tabIndex={-1} className="auth-right-panel focus:outline-none" aria-label="Authentication">
          <div className="auth-right-topbar">
            <Link to="/" className="auth-back-link">
              <Icon.arrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to overview</span>
            </Link>
          </div>
          <div className="auth-card-stage">
            <div className="auth-card-scene">
              <div
                ref={cardRef}
                onTransitionEnd={(e) => {
                  if (e.target === cardRef.current && e.propertyName === 'transform') {
                    setOutgoingMode(null);
                  }
                }}
                className={cx(
                  'auth-card',
                  isSignup && 'is-signup',
                  mobileTransition === 'to-signup' && 'is-mobile-to-signup',
                  mobileTransition === 'to-signin' && 'is-mobile-to-signin',
                )}
              >
                {showSignInFace && (
                  <div
                    ref={signInFaceRef}
                    className="auth-card-face auth-card-front"
                    aria-hidden={isSignup}
                    inert={isSignup || undefined}
                    data-auth-face="signin"
                  >
                    <SignInCard active={!isSignup} headingRef={signInHeadingRef} />
                  </div>
                )}
                {showSignUpFace && (
                  <div
                    ref={signUpFaceRef}
                    className="auth-card-face auth-card-back"
                    aria-hidden={!isSignup}
                    inert={!isSignup || undefined}
                    data-auth-face="signup"
                  >
                    <SignUpCard active={isSignup} headingRef={signUpHeadingRef} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

/** Keeps the split-screen flip card mounted across /signin and /signup route transitions. */
export function AuthSplitRoute() {
  return <AuthSplitExperience />;
}

export function SignIn() {
  return <AuthSplitExperience fallbackMode="signin" />;
}

export function SignUp() {
  return <AuthSplitExperience fallbackMode="signup" />;
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError('Enter a valid email address');
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError(null);

    try {
      const { client } = await ensureSupabaseClient();
      if (client) {
        const { error: sbErr } = await client.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (sbErr && ((sbErr as any)?.status === 429 || String((sbErr as any)?.code ?? '').includes('rate_limit'))) {
          setError(formatSupabaseAuthError(sbErr, 'reset'));
          return;
        }
        // Anti-enumeration: display identical confirmation regardless of account existence.
        setSent(true);
        return;
      }

      await api.post('/api/auth/password-reset/request', { email: normalizedEmail });
      setSent(true);
    } catch (err: any) {
      setError(err?.message ?? 'Could not request password reset right now.');
    } finally {
      setBusy(false);
      submittingRef.current = false;
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we will send password reset instructions if it is registered.">
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Reset request recorded">
            If an active account exists for <strong>{email.trim().toLowerCase()}</strong>, password reset instructions have been sent. Reset links expire automatically and invalidate existing sessions.
          </Alert>
          <ButtonLink to="/signin" variant="primary" size="lg" className="w-full">Back to sign in</ButtonLink>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Account email">
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={busy}>Send reset instructions</Button>
          <div className="flex items-center justify-between text-[12.5px] text-muted pt-1">
            <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Back to sign in</Link>
            <Link to="/reset-password" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Enter reset token</Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const initialToken = params.get('token') ?? '';
  const initialCode = params.get('code') ?? '';
  const initialTokenHash = params.get('token_hash') ?? '';
  const initialType = params.get('type') ?? hashParams.get('type') ?? '';
  const urlError = params.get('error_description') ?? hashParams.get('error_description');

  const [token, setToken] = useState(initialToken);
  const [supabaseRecoveryReady, setSupabaseRecoveryReady] = useState(false);
  const [checkingLink, setCheckingLink] = useState(Boolean(initialCode || initialTokenHash || hashParams.get('access_token')));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(urlError || null);
  const [busy, setBusy] = useState(false);

  const submittingRef = useRef(false);
  const strength = useMemo(() => scorePasswordStrength(password), [password]);

  useEffect(() => {
    let active = true;
    if (urlError) {
      setCheckingLink(false);
      return;
    }

    const hashAccessToken = hashParams.get('access_token') ?? '';
    const hasSupabaseRecoverySignal = Boolean(initialCode || initialTokenHash || hashAccessToken);
    if (!hasSupabaseRecoverySignal) {
      setCheckingLink(false);
      return;
    }

    const dedupeKey = `recovery:${initialCode || initialTokenHash || hashAccessToken.slice(0, 24)}`;

    void runCallbackOnce(dedupeKey, async () => {
      const { client } = await ensureSupabaseClient();
      if (!client) {
        return { ready: false, error: 'Authentication client unavailable.' };
      }

      if (initialCode) {
        const { error: exErr } = await client.auth.exchangeCodeForSession(initialCode);
        if (exErr) {
          return { ready: false, error: formatSupabaseAuthError(exErr, 'reset') };
        }
      } else if (initialTokenHash && (initialType === 'recovery' || initialType === 'email')) {
        const { error: otpErr } = await client.auth.verifyOtp({
          token_hash: initialTokenHash,
          type: 'recovery',
        });
        if (otpErr) {
          return { ready: false, error: formatSupabaseAuthError(otpErr, 'reset') };
        }
      } else {
        await client.auth.getSession();
      }

      const { data } = await client.auth.getSession();
      if (data?.session?.access_token) {
        window.history.replaceState({}, document.title, window.location.pathname);
        return { ready: true, error: null as string | null };
      }
      return { ready: false, error: 'Password reset link is invalid or expired. Request a new one.' };
    })
      .then((result) => {
        if (!active) return;
        if (result.ready) {
          setSupabaseRecoveryReady(true);
        } else if (result.error) {
          setError(result.error);
        }
      })
      .catch((err) => {
        if (active) setError(formatSupabaseAuthError(err, 'reset'));
      })
      .finally(() => {
        if (active) setCheckingLink(false);
      });

    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    if (password.length < 10) {
      setError('Use at least 10 characters');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError(null);

    try {
      if (supabaseRecoveryReady) {
        const { client } = await ensureSupabaseClient();
        if (!client) {
          setError('Authentication client unavailable.');
          return;
        }
        const { data, error: updErr } = await client.auth.updateUser({ password });
        if (updErr || !data?.user) {
          setError(formatSupabaseAuthError(updErr, 'password'));
          return;
        }
        const { data: sessData } = await client.auth.getSession();
        if (sessData?.session?.access_token) {
          await api.post('/api/auth/supabase/password-updated', { accessToken: sessData.session.access_token }).catch(() => {});
        }
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        setDone(true);
        return;
      }

      if (!token.trim()) {
        setError('Reset token is required');
        return;
      }

      await api.post('/api/auth/password-reset/confirm', { token: token.trim(), newPassword: password });
      setDone(true);
    } catch (err: any) {
      setError(err?.message ?? 'Unable to update password.');
    } finally {
      setBusy(false);
      submittingRef.current = false;
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Minimum 10 characters. Updating revokes all existing sessions.">
      {done ? (
        <div className="space-y-4">
          <Alert tone="success" title="Password updated">
            Your password has been rotated and all prior sessions were revoked. Sign in with your new credentials.
          </Alert>
          <ButtonLink to="/signin" variant="primary" size="lg" className="w-full">Go to sign in</ButtonLink>
        </div>
      ) : checkingLink ? (
        <Alert tone="info">Validating recovery link…</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          {!supabaseRecoveryReady && (
            <Field label="Reset token">
              <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste reset token" required className="font-mono text-[12px]" />
            </Field>
          )}
          <Field label="New password" hint="Minimum 10 characters. Avoid reused or commonly breached passwords.">
            <PasswordInputWithToggle
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 10 characters"
              autoComplete="new-password"
              minLength={10}
              required
              visible={showPassword}
              onToggleVisible={() => setShowPassword((v) => !v)}
              toggleLabel={showPassword ? 'Hide characters' : 'Reveal characters'}
            />
            {password.length > 0 && (
              <p className="mt-1.5 text-[11.5px] text-muted">{strength.label}</p>
            )}
          </Field>
          <Field label="Confirm new password">
            <Input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat password"
              autoComplete="new-password"
              required
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={busy}>Update password</Button>
          <div className="text-center text-[12.5px] text-muted pt-1">
            <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Back to sign in</Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const legacyToken = params.get('token') ?? '';
  const code = params.get('code') ?? '';
  const tokenHash = params.get('token_hash') ?? '';
  const otpType = params.get('type') ?? hashParams.get('type') ?? 'signup';
  const urlError = params.get('error_description') ?? hashParams.get('error_description');

  const [token, setToken] = useState(legacyToken);
  const [resendEmail, setResendEmail] = useState('');
  const [done, setDone] = useState(false);
  const [verifiedNeedSignIn, setVerifiedNeedSignIn] = useState(false);
  const [supabaseEnabled, setSupabaseEnabled] = useState(false);
  const [error, setError] = useState<string | null>(urlError || null);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nextPath, setNextPath] = useState(() => resolvePostAuthTarget(location.state, location.search));

  const { user, refresh, exchangeSupabaseSession } = useAuth();

  const confirmLegacy = async (candidate: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/auth/verify-email/confirm', { token: candidate.trim() });
      setDone(true);
      await refresh();
    } catch (err: any) {
      setError(err?.message ?? 'Verification link is invalid or expired');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (otpType === 'recovery' && (tokenHash || code || hashParams.get('access_token'))) {
      navigate(`/reset-password${location.search}${location.hash}`, { replace: true });
      return;
    }

    let active = true;
    const hashAccessToken = hashParams.get('access_token') ?? '';
    const hasSupabaseCallback = Boolean(code || tokenHash || hashAccessToken);

    if (urlError) return;

    if (legacyToken && !code && !tokenHash) {
      void runCallbackOnce(`verify-legacy:${legacyToken}`, () => confirmLegacy(legacyToken));
      return;
    }

    if (!hasSupabaseCallback) {
      void ensureSupabaseClient().then(({ config }) => {
        if (active) setSupabaseEnabled(config.enabled);
      });
      return;
    }

    setBusy(true);
    setError(null);

    const dedupeKey = `verify:${code || tokenHash || hashAccessToken.slice(0, 24)}:${otpType}`;

    void runCallbackOnce(dedupeKey, async () => {
      const { client, config } = await ensureSupabaseClient();
      if (!client) {
        return { enabled: config.enabled, done: false, needSignIn: false, error: 'Authentication client unavailable.' };
      }

      let accessToken: string | undefined;

      if (code) {
        const { data, error: exErr } = await client.auth.exchangeCodeForSession(code);
        if (exErr) {
          return { enabled: config.enabled, done: false, needSignIn: false, error: formatSupabaseAuthError(exErr, 'verify') };
        }
        accessToken = data?.session?.access_token;
      } else if (tokenHash) {
        const allowedType = otpType === 'email_change' ? 'email_change' : otpType === 'email' ? 'email' : 'signup';
        const { data, error: otpErr } = await client.auth.verifyOtp({
          token_hash: tokenHash,
          type: allowedType,
        });
        if (otpErr) {
          return { enabled: config.enabled, done: false, needSignIn: false, error: formatSupabaseAuthError(otpErr, 'verify') };
        }
        accessToken = data?.session?.access_token;
      } else {
        const { data } = await client.auth.getSession();
        accessToken = data?.session?.access_token;
      }

      window.history.replaceState({}, document.title, window.location.pathname);

      if (accessToken) {
        try {
          await exchangeSupabaseSession(accessToken, { flow: 'verify' });
          return { enabled: config.enabled, done: true, needSignIn: false, error: null as string | null };
        } catch (exErr: any) {
          if (exErr?.payload?.mfaRequired) {
            return { enabled: config.enabled, done: true, needSignIn: true, error: null as string | null };
          }
          return { enabled: config.enabled, done: false, needSignIn: false, error: exErr?.message ?? 'Verification link could not establish a session.' };
        }
      }

      return { enabled: config.enabled, done: true, needSignIn: true, error: null as string | null };
    })
      .then((result) => {
        if (!active) return;
        setSupabaseEnabled(result.enabled);
        const restoredTarget = consumePendingPostAuthTarget(nextPath);
        setNextPath(restoredTarget);
        if (result.done) {
          setVerifiedNeedSignIn(result.needSignIn);
          setDone(true);
        } else if (result.error) {
          setError(result.error);
        }
      })
      .catch((err) => {
        if (active) setError(formatSupabaseAuthError(err, 'verify'));
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resendFromVerifyPage = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = resendEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(normalized)) {
      setError('Enter a valid email address');
      return;
    }
    setBusy(true);
    setError(null);
    setResendSuccess(null);
    try {
      const { client } = await ensureSupabaseClient();
      if (!client) {
        setError('Email resend requires Supabase Auth configuration.');
        return;
      }
      const { error: resendErr } = await client.auth.resend({
        type: 'signup',
        email: normalized,
        options: { emailRedirectTo: `${window.location.origin}/verify-email` },
      });
      if (resendErr) {
        setError(formatSupabaseAuthError(resendErr, 'resend'));
        return;
      }
      setResendSuccess(`Confirmation email sent to ${normalized}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Verify your email" subtitle="Confirm your email address before activating your FRAMORA account.">
      {done ? (
        <div className="space-y-4">
          <Alert tone="success" title="Email verified">
            {verifiedNeedSignIn
              ? 'Your email address is verified. Sign in with your password and MFA code to continue.'
              : 'Your email address has been verified and your workspace is ready.'}
          </Alert>
          <ButtonLink to={!verifiedNeedSignIn && user ? nextPath : '/signin'} variant="primary" size="lg" className="w-full">
            {!verifiedNeedSignIn && user ? 'Open workspace' : 'Go to sign in'}
          </ButtonLink>
        </div>
      ) : (
        <div className="space-y-4">
          {busy && !error && <Alert tone="info">Confirming verification link…</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          {resendSuccess && <Alert tone="success">{resendSuccess}</Alert>}

          {supabaseEnabled && (
            <form onSubmit={resendFromVerifyPage} className="space-y-3" noValidate>
              <Field label="Request a fresh confirmation email">
                <Input
                  type="email"
                  autoComplete="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </Field>
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={busy || !resendEmail.trim()}>
                Resend confirmation email
              </Button>
            </form>
          )}

          {(!supabaseEnabled || Boolean(legacyToken)) && (
            <form onSubmit={(e) => { e.preventDefault(); void confirmLegacy(token); }} className="space-y-4">
              <Field label="Verification token">
                <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste verification token" required className="font-mono text-[12px]" />
              </Field>
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={busy}>Confirm email</Button>
            </form>
          )}

          <div className="text-center text-[12.5px] text-muted pt-1">
            <Link to="/signin" className="text-ink underline decoration-line underline-offset-2 hover:decoration-accent">Back to sign in</Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
