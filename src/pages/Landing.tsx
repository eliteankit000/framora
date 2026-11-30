import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { LandingHeader } from '../components/landing/LandingHeader';
import { HeroSection } from '../components/landing/HeroSection';
import { ProductPhilosophySection } from '../components/landing/ProductPhilosophySection';
import { CreateModeSection } from '../components/landing/CreateModeSection';
import { EditModeSection } from '../components/landing/EditModeSection';
import { CreativeStudiosSection } from '../components/landing/CreativeStudiosSection';
import { ProductionWorkflowSection } from '../components/landing/ProductionWorkflowSection';
import { SecuritySection } from '../components/landing/SecuritySection';
import { HonestLimitsSection } from '../components/landing/HonestLimitsSection';
import { FinalCTASection } from '../components/landing/FinalCTASection';
import { LandingFooter } from '../components/landing/LandingFooter';
import './landing.css';

export default function Landing() {
  const { user } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const isAuthenticated = Boolean(user);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);

  return (
    <div className="landing-root min-h-screen bg-bg text-ink">
      <LandingHeader
        isAuthenticated={isAuthenticated}
        navOpen={navOpen}
        onToggleNav={() => setNavOpen((v) => !v)}
        onCloseNav={() => setNavOpen(false)}
      />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <HeroSection isAuthenticated={isAuthenticated} />
        <ProductPhilosophySection />
        <CreateModeSection />
        <EditModeSection />
        <CreativeStudiosSection />
        <ProductionWorkflowSection />
        <SecuritySection />
        <HonestLimitsSection />
        <FinalCTASection isAuthenticated={isAuthenticated} />
      </main>

      <LandingFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}
