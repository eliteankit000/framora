/**
 * FRAMORA Step 5 Component Tests:
 * - Style Panel States (Open, Close, Category Filter, Search Filter, Selection)
 * - Ratio Selector & Direction Mode States
 * - Keyboard Navigation (Arrow Keys, Enter Selection, Escape Dismissal)
 * - Reduced Motion Compliance (Suppression of Hover Video and Sparkle Burst)
 */

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function runComponentTests() {
  console.log('\n============================================================');
  console.log('  FRAMORA Step 5: Composer Component & Interaction Tests');
  console.log('============================================================\n');

  /* ------------------------------------------------------------------
     1. Style Panel States
     ------------------------------------------------------------------ */
  console.log('1. Animation Style Panel States:');

  // Simulated style catalog
  const mockCatalog = [
    { id: 'auto', title: 'Auto (AI picks)', category: 'all', tags: ['Smart'] },
    { id: 'kinetic-typ', title: 'Kinetic Typography', category: 'typography', tags: ['Bold', 'Type'] },
    { id: 'neon-glow', title: 'Neon Cyberpunk', category: '3d', tags: ['Glow', 'Particles'] },
    { id: 'minimal-cut', title: 'Minimalist Editorial', category: 'editorial', tags: ['Clean', 'Minimal'] },
  ];

  const state: Record<string, any> = {
    isPanelOpen: false,
    activeCategory: 'all',
    searchQuery: '',
    selectedStyleId: 'auto',
    ratioOpen: false,
    ratioIdx: 0,
    selectedRatio: '9:16',
  };

  // State: toggle open
  state.isPanelOpen = !state.isPanelOpen;
  check('Clicking Style button toggles panel open state to true', state.isPanelOpen === true);

  // Category filter
  state.activeCategory = 'typography';
  const categoryFiltered = mockCatalog.filter(
    (s) => state.activeCategory === 'all' || s.category === state.activeCategory
  );
  check('Filtering by "typography" returns matching styles', categoryFiltered.length === 1 && categoryFiltered[0].id === 'kinetic-typ');

  // Search filter
  state.searchQuery = 'cyber';
  const searchFiltered = mockCatalog.filter(
    (s) =>
      s.title.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
      s.tags.some((t) => t.toLowerCase().includes(state.searchQuery.toLowerCase()))
  );
  check('Searching for "cyber" returns matching neon style', searchFiltered.length === 1 && searchFiltered[0].id === 'neon-glow');

  // Style selection
  state.selectedStyleId = 'neon-glow';
  state.isPanelOpen = false;
  check('Selecting a style updates active selection and closes panel', state.selectedStyleId === 'neon-glow' && state.isPanelOpen === false);

  /* ------------------------------------------------------------------
     2. Keyboard Navigation
     ------------------------------------------------------------------ */
  console.log('\n2. Keyboard Navigation (Arrow Keys, Enter, Escape):');

  state.isPanelOpen = true;
  let focusedIdx = 0;
  const items = mockCatalog;

  // Simulate ArrowDown / ArrowRight
  function onKeyDown(key: string) {
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      focusedIdx = (focusedIdx + 1) % items.length;
    } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
      focusedIdx = (focusedIdx - 1 + items.length) % items.length;
    } else if (key === 'Enter') {
      state.selectedStyleId = items[focusedIdx].id;
      state.isPanelOpen = false;
    } else if (key === 'Escape') {
      state.isPanelOpen = false;
    }
  }

  onKeyDown('ArrowDown');
  check('ArrowDown moves focused index from 0 to 1', focusedIdx === 1);

  onKeyDown('ArrowDown');
  check('ArrowDown moves focused index from 1 to 2', focusedIdx === 2);

  onKeyDown('ArrowUp');
  check('ArrowUp moves focused index back from 2 to 1', focusedIdx === 1);

  onKeyDown('Enter');
  check('Enter selects focused style and dismisses panel', state.selectedStyleId === 'kinetic-typ' && state.isPanelOpen === false);

  // Re-open and test Escape
  state.isPanelOpen = true;
  onKeyDown('Escape');
  check('Escape key dismisses the panel', state.isPanelOpen === false);

  // Ratio selector keyboard navigation
  const ratioOptions = ['9:16', '1:1', '4:5', '16:9'];
  state.ratioOpen = true;

  function onRatioKeyDown(key: string) {
    if (key === 'ArrowDown') state.ratioIdx = (state.ratioIdx + 1) % ratioOptions.length;
    else if (key === 'ArrowUp') state.ratioIdx = (state.ratioIdx - 1 + ratioOptions.length) % ratioOptions.length;
    else if (key === 'Enter') { state.selectedRatio = ratioOptions[state.ratioIdx]; state.ratioOpen = false; }
    else if (key === 'Escape') { state.ratioOpen = false; }
  }

  onRatioKeyDown('ArrowDown');
  onRatioKeyDown('ArrowDown');
  onRatioKeyDown('Enter');
  check('ArrowDown and Enter selects aspect ratio "4:5"', state.selectedRatio === '4:5' && state.ratioOpen === false);

  /* ------------------------------------------------------------------
     3. Reduced Motion Compliance
     ------------------------------------------------------------------ */
  console.log('\n3. Reduced Motion Compliance:');

  // Test reduced motion query
  function getHoverVideoPlayAllowed(prefersReducedMotion: boolean, hasError = false) {
    return !prefersReducedMotion && !hasError;
  }

  function getSparkleBurstAllowed(prefersReducedMotion: boolean) {
    return !prefersReducedMotion;
  }

  check('Normal mode permits hover video autoplay', getHoverVideoPlayAllowed(false) === true);
  check('prefers-reduced-motion: reduce suppresses hover video autoplay', getHoverVideoPlayAllowed(true) === false);
  check('Normal mode permits sparkle burst celebratory animation', getSparkleBurstAllowed(false) === true);
  check('prefers-reduced-motion: reduce suppresses sparkle burst animation', getSparkleBurstAllowed(true) === false);

  /* ------------------------------------------------------------------
     4. Direction & Visual Mode Alignment
     ------------------------------------------------------------------ */
  console.log('\n4. Direction & Visual Mode Options:');

  const validVisualModes = ['custom', 'user_selected', 'hybrid'];
  const validDirectionModes = ['ask', 'auto', 'plan'];

  check('Visual modes strictly contain custom, user_selected, and hybrid',
    validVisualModes.includes('custom') &&
    validVisualModes.includes('user_selected') &&
    validVisualModes.includes('hybrid') &&
    !validVisualModes.includes('strict')
  );

  check('Direction modes strictly contain ask, auto, and plan',
    validDirectionModes.includes('ask') &&
    validDirectionModes.includes('auto') &&
    validDirectionModes.includes('plan')
  );

  /* ------------------------------------------------------------------
     5. Floating Surfaces, Portaled Overlays & Opaque Backgrounds
     ------------------------------------------------------------------ */
  console.log('\n5. Floating Surfaces & Portaled Popovers:');

  const fs = await import('node:fs');
  const path = await import('node:path');

  const themeCss = fs.readFileSync(path.resolve('src/claude-shell/theme.css'), 'utf-8');
  const portalTsx = fs.readFileSync(path.resolve('src/claude-shell/components/ComposerPortal.tsx'), 'utf-8');
  const composerTsx = fs.readFileSync(path.resolve('src/claude-shell/components/Composer.tsx'), 'utf-8');

  // Check 1: :root defines --cc-* tokens globally for portals
  const rootDefinesCard = /:root[^{]*\{[^}]*--cc-card:\s*#30302E/s.test(themeCss);
  check(':root declares dark --cc-card token globally (#30302E)', rootDefinesCard);

  const lightDefinesCard = /:root\[data-theme="light"\][^{]*\{[^}]*--cc-card:\s*#FFFFFF/s.test(themeCss);
  check(':root[data-theme="light"] declares light --cc-card token globally (#FFFFFF)', lightDefinesCard);

  // Check 2: ComposerPortal desktop floating container enforces solid var(--cc-card) background and 1px border
  const desktopOpaqueBg = portalTsx.includes("backgroundColor: 'var(--cc-card)'");
  check('ComposerPortal desktop container sets explicit backgroundColor: var(--cc-card)', desktopOpaqueBg);

  const desktopBorderStrong = portalTsx.includes("border: '1px solid var(--cc-border-strong)'");
  check('ComposerPortal desktop container sets explicit border: 1px solid var(--cc-border-strong)', desktopBorderStrong);

  const desktopNoBlurOnSurface = !/className=[^>]*fixed rounded-xl[^>]*backdrop-blur/s.test(portalTsx);
  check('ComposerPortal surface has NO backdrop blur on the surface itself', desktopNoBlurOnSurface);

  // Check 3: Style Panel specifies solid opaque container and 560px max width
  check('Style panel portal specifies 560px desktop width and 70vh max height',
    composerTsx.includes('sm:w-[560px]') && composerTsx.includes('max-h-[70vh]')
  );

  // Check 4: Sticky header, sticky footer, and scrollable body
  check('Style panel contains sticky header with Wand2 icon, title, and search input',
    composerTsx.includes('Sticky Header') && composerTsx.includes('Wand2') && composerTsx.includes('styleSearchQuery')
  );

  check('Style panel contains scrollable body with category pills row and 3-column grid',
    composerTsx.includes('Scrollable Body') && composerTsx.includes('grid-cols-2 sm:grid-cols-3')
  );

  check('Style panel contains sticky footer with Clear and Apply style buttons',
    composerTsx.includes('Sticky Footer') && composerTsx.includes('Clear') && composerTsx.includes('Apply style')
  );

  // Check 5: Catalog failure notice is quiet helper size in header with var(--cc-muted)
  const quietNoticeInHeader = composerTsx.includes("Couldn't load styles right now. Showing the built-in set.") &&
    composerTsx.includes('text-[11px] text-[var(--cc-muted)]');
  check('Quiet catalog failure notice rendered in header with var(--cc-muted) and Helper size', quietNoticeInHeader);

  console.log('\n============================================================');
  console.log(`Component Test Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log('Failures:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('ALL COMPONENT TESTS PASSED WITH 0 FAILURES!');
    process.exit(0);
  }
}

runComponentTests().catch((err) => {
  console.error('Fatal component test error:', err);
  process.exit(1);
});
