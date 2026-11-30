import { Link } from 'react-router-dom';
import { Icon } from '../Icons';
import { Logo } from '../logo';

const WORKFLOW_STAGES = ['IDEA', 'SCRIPT', 'SCENES', 'VIDEO'] as const;

const STORYBOARD_SHOTS = [
  { id: '01', label: 'HOOK', duration: '04s', selected: false },
  { id: '02', label: 'SCENE A', duration: '06s', selected: true },
  { id: '03', label: 'CUTAWAY', duration: '03s', selected: false },
  { id: '04', label: 'OUTRO', duration: '05s', selected: false },
] as const;

function ShotSketch({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg viewBox="0 0 64 32" className="w-full h-full auth-storyboard-svg" aria-hidden="true">
        <rect x="8" y="8" width="22" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.65" />
        <line x1="35" y1="12" x2="54" y2="12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
        <line x1="35" y1="18" x2="49" y2="18" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.35" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 64 32" className="w-full h-full auth-storyboard-svg" aria-hidden="true">
        <circle cx="24" cy="14" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M13 26c2.6-4.5 6.4-6.5 11-6.5s8.4 2 11 6.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="41" y1="11" x2="54" y2="11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        <line x1="41" y1="17" x2="51" y2="17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 64 32" className="w-full h-full auth-storyboard-svg" aria-hidden="true">
        <path d="M10 23 24 12l10 8 8-5 12 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.6" />
        <circle cx="44" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.55" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 32" className="w-full h-full auth-storyboard-svg" aria-hidden="true">
      <rect x="14" y="7" width="36" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      <polygon points="29,12 29,20 37,16" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

/**
 * Stationary left-side branding panel for the /signin and /signup split-screen layout.
 * Compacts gracefully above the form card below desktop breakpoints.
 */
export function AuthBrandPanel() {
  return (
    <aside className="auth-left-panel" aria-label="FRAMORA product overview">
      <div>
        <Link to="/" className="auth-brand-link" aria-label="FRAMORA home">
          <Logo size={30} showWord={false} />
          <span className="auth-wordmark">
            <span className="auth-wordmark-fram">FRAM</span>
            <span className="auth-wordmark-ora">ORA</span>
          </span>
        </Link>
      </div>

      <div className="auth-left-body">
        <p className="auth-eyebrow">YOUR CREATIVE WORKSPACE</p>
        <p className="auth-hero-headline">
          Turn ideas into <span className="auth-hero-accent">motion.</span>
        </p>
        <p className="auth-hero-description">
          From the first idea to the final frame, FRAMORA gives you a focused workspace to create, edit, and bring your video stories to life.
        </p>
        <p className="auth-hero-statement">AI assists your process. You stay in control.</p>
      </div>

      <div className="auth-left-desktop-details">
        <ul className="auth-capabilities" aria-label="Core workspace modes">
          <li className="auth-capability-row">
            <span className="auth-capability-icon" aria-hidden="true">
              <Icon.sparkles className="w-4 h-4" />
            </span>
            <div>
              <p className="auth-capability-title">Create</p>
              <p className="auth-capability-desc">
                Explore ideas, develop scripts, and shape structured video plans.
              </p>
            </div>
          </li>
          <li className="auth-capability-row">
            <span className="auth-capability-icon" aria-hidden="true">
              <Icon.film className="w-4 h-4" />
            </span>
            <div>
              <p className="auth-capability-title">Edit</p>
              <p className="auth-capability-desc">
                Analyze footage, refine scenes, and guide video edits through conversation.
              </p>
            </div>
          </li>
        </ul>

        <div className="auth-storyboard" aria-hidden="true">
          <div className="auth-storyboard-header">
            <span className="auth-storyboard-label">STORYBOARD</span>
            <span className="auth-storyboard-timecode">
              <span className="auth-storyboard-dot" />
              00:18 / 00:40
            </span>
          </div>
          <div className="auth-storyboard-frames">
            {STORYBOARD_SHOTS.map((shot, idx) => (
              <div
                key={shot.id}
                className={`auth-storyboard-card${shot.selected ? ' is-selected' : ''}`}
              >
                <div className="auth-storyboard-preview">
                  <ShotSketch index={idx} />
                </div>
                <div className="auth-storyboard-meta">
                  <span>{shot.label}</span>
                  <span>{shot.duration}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="auth-storyboard-timeline">
            <span className="auth-storyboard-label">TIMELINE</span>
            <div className="auth-storyboard-track">
              <div className="auth-storyboard-progress" />
              <div className="auth-storyboard-playhead" />
            </div>
            <span className="auth-storyboard-timecode">4 SHOTS</span>
          </div>
        </div>
      </div>

      <p className="auth-workflow-strip">
        {WORKFLOW_STAGES.map((stage, idx) => (
          <span key={stage} className="inline-flex items-center gap-2">
            {idx > 0 && (
              <span className="auth-workflow-arrow" aria-hidden="true">
                →
              </span>
            )}
            <span>{stage}</span>
          </span>
        ))}
      </p>
    </aside>
  );
}
