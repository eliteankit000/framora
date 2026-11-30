import { Icon } from '../Icons';
import { ButtonLink } from '../ui';

export function FinalCTASection({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="border-t border-line bg-bg py-16 sm:py-20"
    >
      <div className="mx-auto max-w-4xl px-5 text-center">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <span className="h-1.5 w-1.5 rounded-full landing-orange-dot" aria-hidden="true" />
          Controlled beta
        </p>

        <h2
          id="final-cta-heading"
          className="mt-3 text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] text-ink sm:text-[40px]"
        >
          Your next video starts with{' '}
          <span className="landing-orange-accent">an idea.</span>
        </h2>

        <p className="mx-auto mt-4 max-w-2xl text-[15.5px] leading-7 text-muted">
          Bring your creative direction, scripts, references and footage into a workspace designed
          for thoughtful video production.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink
            to={isAuthenticated ? '/app' : '/signup'}
            size="lg"
            variant="primary"
            className="landing-cta-btn"
          >
            <span>{isAuthenticated ? 'Open workspace' : 'Start free beta'}</span>
            <Icon.arrowRight size={16} />
          </ButtonLink>

          <ButtonLink
            to={isAuthenticated ? '/app/studios/projects' : '/signin'}
            size="lg"
            variant="secondary"
            className="landing-cta-btn"
          >
            {isAuthenticated ? 'Browse studios' : 'Sign in'}
          </ButtonLink>
        </div>

        <p className="mt-5 text-[12px] text-muted">
          Development build · Local reference rendering only · Production cloud rendering pending
        </p>
      </div>
    </section>
  );
}
