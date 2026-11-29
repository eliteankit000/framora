import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Logo } from '../components/logo';
import { Icon } from '../components/Icons';
import { Badge, ButtonLink, Card } from '../components/ui';
import { useAuth } from '../lib/auth';

const FEATURES = [
  { icon: 'pen' as const, title: 'Script Studio', body: 'Generate in English, Hinglish or Hindi, then verify length with a deterministic counter — not a model’s guess.' },
  { icon: 'dna' as const, title: 'DNA Analyzer', body: 'Collect transcripts and get an evidence ledger with labels, counterexamples and confidence. Patterns, not promises.' },
  { icon: 'image' as const, title: 'Reference Studio', body: 'Upload references you own, measure palette, contrast and pacing, then edit every attribute yourself.' },
  { icon: 'video' as const, title: 'Video Studio', body: 'A local development renderer can build a storyboard and MP4 with measured QA. Production cloud rendering is not configured.' },
];

const STEPS = [
  { n: '01', t: 'Write and verify', d: 'Draft the script, count it exactly, score it, revise up to three rounds.' },
  { n: '02', t: 'Collect evidence', d: 'Add transcripts one at a time; findings accumulate with sources and limits.' },
  { n: '03', t: 'Style it', d: 'Style publication waits for isolated verification evidence; the current local reference renderer does not satisfy that gate.' },
  { n: '04', t: 'Render and audit', d: 'The current development build uses a local API-process worker. Cloud job execution remains pending.' },
];

export default function Landing() {
  const { user } = useAuth();
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-ink focus:shadow-md"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-5">
          <Link to="/" className="flex items-center"><Logo size={28} /></Link>
          <nav aria-label="Landing navigation" className="ml-10 hidden items-center gap-6 text-[13.5px] text-muted md:flex">
            <a href="#how" className="hover:text-ink transition-colors">How it works</a>
            <a href="#security" className="hover:text-ink transition-colors">Security</a>
            <a href="#limits" className="hover:text-ink transition-colors">Honest limits</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <ButtonLink to="/app" variant="primary">Open workspace</ButtonLink>
            ) : (
              <>
                <ButtonLink to="/signin" variant="ghost" className="hidden sm:inline-flex">Sign in</ButtonLink>
                <ButtonLink to="/signup" variant="primary">Start free beta</ButtonLink>
              </>
            )}
          </div>
          <button
            type="button"
            className="ml-2 rounded-md p-1 text-muted hover:bg-hover hover:text-ink md:hidden"
            onClick={() => setNavOpen((v) => !v)}
            aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={navOpen}
            aria-controls="landing-mobile-nav"
          >
            <Icon.menu size={19} />
          </button>
        </div>
        {navOpen && (
          <nav id="landing-mobile-nav" aria-label="Mobile navigation" className="border-t border-line px-5 py-3 md:hidden">
            <a href="#how" onClick={() => setNavOpen(false)} className="block py-1.5 text-[13.5px] text-muted hover:text-ink">How it works</a>
            <a href="#security" onClick={() => setNavOpen(false)} className="block py-1.5 text-[13.5px] text-muted hover:text-ink">Security</a>
            <a href="#limits" onClick={() => setNavOpen(false)} className="block py-1.5 text-[13.5px] text-muted hover:text-ink">Honest limits</a>
            {!user && (
              <Link to="/signin" onClick={() => setNavOpen(false)} className="mt-1 block border-t border-line/70 pt-2 text-[13.5px] font-medium text-ink hover:text-accent">
                Sign in
              </Link>
            )}
          </nav>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
      {/* hero */}
      <section className="mx-auto max-w-6xl px-5 pt-16 pb-12 sm:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="inline-flex items-center gap-2 text-[12px] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              Development build · local reference renderer · cloud rendering pending
            </p>
            <h1 className="mt-5 text-[38px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[52px]">
              Where ideas
              <br />
              become motion.
            </h1>
            <p className="mt-5 max-w-xl text-[15.5px] leading-7 text-muted">
              FRAMORA is developing a chat-first video production workflow. This build supports measured script drafts and a local reference renderer;
              cloud production, worker isolation and the complete conversational workflow are still pending.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ButtonLink to={user ? '/app' : '/signup'} size="lg" variant="primary" icon={<Icon.arrowRight size={16} />}>
                Open the workspace
              </ButtonLink>
              <ButtonLink to="/signin" size="lg">
                Sign in
              </ButtonLink>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-muted">
              <span className="inline-flex items-center gap-1.5"><Icon.check size={13} className="text-success-ink" /> A measured creative workflow</span>
              <span className="inline-flex items-center gap-1.5"><Icon.check size={13} className="text-success-ink" /> Admin MFA enforced</span>
              <span className="inline-flex items-center gap-1.5"><Icon.check size={13} className="text-success-ink" /> No AI video models</span>
            </div>
          </div>

          {/* hero visual */}
          <div className="relative">
            <Card className="overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-line bg-sidebar px-3.5 py-2">
                <span className="text-[11.5px] font-medium text-muted">Illustrative storyboard · not a live render</span>
                <Badge tone="success"><span className="h-1.5 w-1.5 rounded-full bg-current" /> example</Badge>
              </div>
              <div className="grid-lines bg-bg p-5">
                <div className="flex h-[360px] flex-col rounded-md border border-line bg-surface p-4 shadow-xs">
                  <div className="text-[10.5px] font-semibold tracking-[0.18em] text-accent">EDITORIAL TYPE · SHOT 01</div>
                  <div className="mt-6 text-[21px] font-semibold leading-[1.2] tracking-[-0.02em]">
                    Most people do not have an attention problem. They have a first-two-seconds problem.
                  </div>
                  <div className="mt-auto space-y-1.5">
                    <div className="h-px w-10 bg-accent" />
                    <div className="text-[10px] text-muted">Hook · 9:16 · 2.5s</div>
                    <div className="flex gap-1" aria-hidden="true">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <span key={i} className={`h-1 w-1 rounded-full ${i === 0 ? 'bg-accent' : 'bg-line-strong'}`} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-2 border-t border-line p-3.5">
                {[
                  ['Exact length', '214 / 214 words', true],
                  ['Loudness', '-14.0 LUFS integrated', true],
                  ['Black gaps', 'none detected', true],
                ].map(([k, v, ok]) => (
                  <div key={k as string} className="flex items-center justify-between text-[12px]">
                    <span className="text-muted">{k}</span>
                    <span className="flex items-center gap-1.5 font-mono text-[11.5px]">
                      {v}
                      {ok && <Icon.check size={12} className="text-success-ink" />}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* features */}
      <section aria-labelledby="landing-features-heading" className="mx-auto max-w-6xl px-5 pb-14">
        <h2 id="landing-features-heading" className="sr-only">Core studio capabilities</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Ico = Icon[f.icon];
            return (
              <Card key={f.title} className="p-4">
                <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-md border border-line bg-bg text-accent"><Ico size={16} /></span>
                <h3 className="text-[13.5px] font-semibold">{f.title}</h3>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{f.body}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* how */}
      <section id="how" className="border-y border-line bg-sidebar/60 py-14">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Four steps, each one auditable</h2>
          <p className="mt-2 max-w-2xl text-[14px] text-muted">Nothing in the pipeline reports success it cannot prove.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-lg border border-line bg-surface p-4">
                <span className="font-mono text-[11px] text-accent">{s.n}</span>
                <h3 className="mt-2 text-[14px] font-semibold">{s.t}</h3>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* security */}
      <section id="security" className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Security is a release gate, not a feature</h2>
            <p className="mt-3 text-[14px] leading-7 text-muted">
              FRAMORA remains blocked from production while critical security work is completed. Imported packages are inspected statically and never executed
              on the web server. Every tenant-owned record is authorised server-side on every request.
            </p>
            <p className="mt-3 text-[13.5px] leading-7 text-muted">
              No responsible engineering plan claims an application can never be compromised. The controls below describe current design goals and selected existing safeguards; they do not establish production readiness.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {[
              'Server-side authorisation on every route',
              'Admin MFA (TOTP) required before admin access',
              'Uploads validated by file signature, not extension',
              'ZIP archives inspected without extraction',
              'Per-job workspaces exist; worker isolation is pending',
              'Measured QA on the actual output file',
            ].map((t) => (
              <div key={t} className="flex items-start gap-2 rounded-md border border-line bg-surface p-3 text-[12.5px]">
                <Icon.shield size={14} className="mt-0.5 shrink-0 text-success-ink" />
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* limits */}
      <section id="limits" className="border-t border-line bg-sidebar/60 py-14">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-[26px] font-semibold tracking-[-0.02em]">What this build does not pretend</h2>
          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              ['No virality promises', 'DNA findings are labelled as patterns, associations or unverified hypotheses — never causation.'],
              ['No pixel-perfect duplication', 'Reference profiles reuse broad technique. Source footage is never inserted into output.'],
              ['No “unhackable” claim', 'Public launch remains blocked pending security remediation and independent verification.'],
            ].map(([t, d]) => (
              <Card key={t} className="p-4">
                <h3 className="text-[13.5px] font-semibold">{t}</h3>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{d}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-[12px] text-muted sm:flex-row">
          <div className="flex items-center gap-3">
            <Logo size={20} />
            <span>Where Ideas Become Motion. · Controlled beta</span>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5">
            <a href="#how" className="hover:text-ink transition-colors">How it works</a>
            <a href="#security" className="hover:text-ink transition-colors">Security</a>
            <a href="#limits" className="hover:text-ink transition-colors">Honest limits</a>
            <Link to={user ? '/app' : '/signin'} className="hover:text-ink transition-colors">{user ? 'Workspace' : 'Sign in'}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
