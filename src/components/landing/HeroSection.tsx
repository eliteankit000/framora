import { Icon } from '../Icons';
import { AnchorButton, Badge, ButtonLink } from '../ui';
import { HERO_MODE_HIGHLIGHTS } from './landingData';
import { HeroProductPreview } from './HeroProductPreview';

export function HeroSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pt-12 pb-16 sm:pt-16 lg:pt-20 lg:pb-20">
      <div className="grid items-center gap-10 lg:grid-cols-[1.03fr_0.97fr] lg:gap-12">
        {/* Left: Brand story and conversion actions */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full landing-orange-dot" aria-hidden="true" />
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink">
                Controlled Beta · Development Build
              </span>
            </span>
            <span className="text-[12px] text-muted">
              Local reference renderer · Cloud rendering pending
            </span>
          </div>

          <h1 className="mt-6 max-w-xl text-[38px] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[52px] lg:text-[56px]">
            Where ideas
            <br />
            become <span className="landing-orange-accent">motion.</span>
          </h1>

          <p className="mt-5 max-w-xl text-[16px] leading-7 text-ink/90 sm:text-[17px]">
            Meet FRAMORA — an AI-assisted video production workspace designed to bring creative planning,
            visual direction, storytelling and video editing into one connected workflow.
          </p>

          <p className="mt-3 max-w-xl text-[14.5px] leading-6 text-muted">
            Develop ideas and scripts, analyze visual references, organize storyboards and guide video
            production through a structured creative process. You stay in control of every important decision.
          </p>

          {/* Two mode identifiers: CREATE and EDIT */}
          <div className="mt-6 grid max-w-xl gap-3 sm:grid-cols-2">
            {HERO_MODE_HIGHLIGHTS.map((mode) => {
              const ModeIcon = Icon[mode.icon];
              return (
                <a
                  key={mode.id}
                  href={mode.href}
                  className="landing-card-hover group rounded-lg border border-line bg-surface p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-accentsoft/60 text-accent">
                        <ModeIcon size={14} />
                      </span>
                      <span className="font-mono text-[11.5px] font-semibold tracking-[0.08em] text-ink">
                        {mode.badge}
                      </span>
                    </span>
                    <Badge tone="neutral" className="text-[10.5px]">
                      Mode
                    </Badge>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-5 text-muted">
                    {mode.description}
                  </p>
                </a>
              );
            })}
          </div>

          {/* Hero CTAs */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <ButtonLink
              to={isAuthenticated ? '/app' : '/signup'}
              size="lg"
              variant="primary"
              className="landing-cta-btn"
            >
              <span>{isAuthenticated ? 'Open workspace' : 'Start free beta'}</span>
              <Icon.arrowRight size={16} />
            </ButtonLink>

            <AnchorButton
              href="#how"
              size="lg"
              variant="secondary"
              className="landing-cta-btn"
            >
              Explore the workflow
            </AnchorButton>
          </div>

          {/* Truthful supporting trust indicators */}
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Icon.check size={13} className="text-success-ink" />
              A measured creative workflow
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon.check size={13} className="text-success-ink" />
              Admin MFA enforced
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon.check size={13} className="text-success-ink" />
              No AI video models
            </span>
          </div>
        </div>

        {/* Right: Layered illustrative product composition */}
        <HeroProductPreview />
      </div>
    </section>
  );
}
