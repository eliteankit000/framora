import { Link } from 'react-router-dom';
import { Icon } from '../Icons';
import { Logo } from '../logo';
import { ButtonLink } from '../ui';
import { HEADER_NAV_ITEMS } from './landingData';

export interface LandingHeaderProps {
  isAuthenticated: boolean;
  navOpen: boolean;
  onToggleNav: () => void;
  onCloseNav: () => void;
}

export function LandingHeader({
  isAuthenticated,
  navOpen,
  onToggleNav,
  onCloseNav,
}: LandingHeaderProps) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-ink focus:shadow-md"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-8 lg:gap-10">
            <Link
              to="/"
              aria-label="FRAMORA home"
              className="landing-brand-link shrink-0 rounded-md py-1"
            >
              <Logo size={28} showWord={false} />
              <span className="landing-wordmark" aria-label="FRAMORA">
                <span className="landing-wordmark-fram" aria-hidden="true">FRAM</span>
                <span className="landing-wordmark-ora" aria-hidden="true">ORA</span>
              </span>
            </Link>

            <nav
              aria-label="Landing navigation"
              className="hidden items-center gap-6 text-[13.5px] font-medium text-muted md:flex"
            >
              {HEADER_NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="whitespace-nowrap rounded-sm py-1 transition-colors hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <ButtonLink to="/app" variant="primary" className="landing-cta-btn">
                Open workspace
              </ButtonLink>
            ) : (
              <>
                <ButtonLink
                  to="/signin"
                  variant="ghost"
                  className="hidden sm:inline-flex"
                >
                  Sign in
                </ButtonLink>
                <ButtonLink
                  to="/signup"
                  variant="primary"
                  className="landing-cta-btn"
                >
                  Start free beta
                </ButtonLink>
              </>
            )}

            <button
              type="button"
              className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:border-line hover:bg-hover hover:text-ink md:hidden"
              onClick={onToggleNav}
              aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={navOpen}
              aria-controls="landing-mobile-nav"
            >
              {navOpen ? <Icon.x size={18} /> : <Icon.menu size={19} />}
            </button>
          </div>
        </div>

        {navOpen && (
          <nav
            id="landing-mobile-nav"
            aria-label="Mobile navigation"
            className="border-t border-line bg-bg px-5 py-3.5 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {HEADER_NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={onCloseNav}
                  className="rounded-md px-2 py-2 text-[14px] font-medium text-muted transition-colors hover:bg-hover hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </div>

            {!isAuthenticated && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <ButtonLink
                  to="/signin"
                  variant="secondary"
                  size="sm"
                  onClick={onCloseNav}
                  className="flex-1"
                >
                  Sign in
                </ButtonLink>
                <ButtonLink
                  to="/signup"
                  variant="primary"
                  size="sm"
                  onClick={onCloseNav}
                  className="flex-1"
                >
                  Start free beta
                </ButtonLink>
              </div>
            )}
          </nav>
        )}
      </header>
    </>
  );
}
