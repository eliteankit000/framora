import { Link } from 'react-router-dom';
import { Logo } from '../logo';

export function LandingFooter({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <footer className="border-t border-line bg-sidebar/50">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand column */}
          <div className="min-w-0">
            <Link
              to="/"
              aria-label="FRAMORA home"
              className="landing-brand-link landing-brand-link--footer"
            >
              <Logo size={20} showWord={false} />
              <span className="landing-wordmark landing-wordmark--footer" aria-label="FRAMORA">
                <span className="landing-wordmark-fram" aria-hidden="true">FRAM</span>
                <span className="landing-wordmark-ora" aria-hidden="true">ORA</span>
              </span>
            </Link>
            <p className="mt-3 text-[13px] font-medium text-ink">
              Where Ideas Become Motion.
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Controlled beta · AI-assisted planning with deterministic media processing.
            </p>
          </div>

          {/* Product anchors */}
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-[13px] text-muted">
              <li>
                <a href="#create-mode" className="transition-colors hover:text-ink">
                  CREATE
                </a>
              </li>
              <li>
                <a href="#edit-mode" className="transition-colors hover:text-ink">
                  EDIT
                </a>
              </li>
              <li>
                <a href="#studios" className="transition-colors hover:text-ink">
                  Script Studio
                </a>
              </li>
              <li>
                <a href="#studios" className="transition-colors hover:text-ink">
                  Reference Studio
                </a>
              </li>
              <li>
                <a href="#studios" className="transition-colors hover:text-ink">
                  Video Studio
                </a>
              </li>
            </ul>
          </div>

          {/* Information */}
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">
              Information
            </p>
            <ul className="mt-3 space-y-2 text-[13px] text-muted">
              <li>
                <a href="#philosophy" className="transition-colors hover:text-ink">
                  Product philosophy
                </a>
              </li>
              <li>
                <a href="#how" className="transition-colors hover:text-ink">
                  How it works
                </a>
              </li>
              <li>
                <a href="#security" className="transition-colors hover:text-ink">
                  Security
                </a>
              </li>
              <li>
                <a href="#limits" className="transition-colors hover:text-ink">
                  Honest limits
                </a>
              </li>
            </ul>
          </div>

          {/* Account & Legal disclosure */}
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">
              Account & Legal
            </p>
            <ul className="mt-3 space-y-2 text-[13px] text-muted">
              {isAuthenticated ? (
                <li>
                  <Link to="/app" className="transition-colors hover:text-ink">
                    Open workspace
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link to="/signin" className="transition-colors hover:text-ink">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" className="transition-colors hover:text-ink">
                      Start free beta
                    </Link>
                  </li>
                </>
              )}
              <li className="pt-1 text-[12px] leading-5 text-muted">
                Terms of Service and Privacy Policy pages are pending public commercial launch.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-[12px] text-muted">
          <span>© 2026 FRAMORA · Controlled beta build</span>
          <span>Local reference renderer · Production release gated</span>
        </div>
      </div>
    </footer>
  );
}
