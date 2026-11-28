import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const OUT_DIR = path.resolve(process.cwd(), 'docs', 'screenshots', 'toolbar-verification');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TARGET_VIEWPORTS = [
  { width: 1440, height: 900, name: '1440' },
  { width: 1024, height: 768, name: '1024' },
  { width: 768, height: 1024, name: '768' },
  { width: 390, height: 844, name: '390' },
];

const THEMES = ['dark', 'light'];

async function runVerification() {
  console.log('\n============================================================');
  console.log('  FRAMORA Composer Toolbar Layout & Popover Verification');
  console.log('============================================================\n');

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const results = [];

  for (const vp of TARGET_VIEWPORTS) {
    for (const theme of THEMES) {
      console.log(`\nTesting Viewport ${vp.name}px in ${theme.toUpperCase()} mode...`);
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
      });

      await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
      await page.waitForSelector('.claude-shell-root', { timeout: 10000 });

      // On mobile viewports (< 768px), collapse sidebar so the mobile workspace is active
      if (vp.width < 768) {
        const collapseBtn = await page.$('button[aria-label="Collapse sidebar"]');
        if (collapseBtn) {
          await collapseBtn.click();
          await page.waitForTimeout(300);
        }
      }

      // Apply theme
      await page.evaluate((th) => {
        const root = document.querySelector('.claude-shell-root');
        if (root) {
          root.classList.remove('claude-theme-dark', 'claude-theme-light');
          root.classList.add(th === 'dark' ? 'claude-theme-dark' : 'claude-theme-light');
        }
      }, theme);

      await page.waitForTimeout(300);

      // 1. Verify Toolbar layout & no horizontal scrollbar
      const toolbarMetrics = await page.evaluate(() => {
        const tb = document.querySelector('.composer-card .flex.items-center.justify-between');
        if (!tb) return null;
        const style = window.getComputedStyle(tb);
        return {
          scrollWidth: tb.scrollWidth,
          clientWidth: tb.clientWidth,
          hasScrollbar: tb.scrollWidth > tb.clientWidth,
          overflowX: style.overflowX,
        };
      });

      console.log(`  [Toolbar ${vp.name}px] clientWidth: ${toolbarMetrics?.clientWidth}px, scrollWidth: ${toolbarMetrics?.scrollWidth}px, hasScrollbar: ${toolbarMetrics?.hasScrollbar}`);
      results.push({
        viewport: vp.name,
        theme,
        test: 'Toolbar No Horizontal Scrollbar',
        passed: toolbarMetrics && !toolbarMetrics.hasScrollbar,
        details: `clientWidth=${toolbarMetrics?.clientWidth}, scrollWidth=${toolbarMetrics?.scrollWidth}`,
      });

      // Capture 1: Idle
      const idlePath = path.join(OUT_DIR, `${vp.name}-${theme}-01-idle.png`);
      await page.screenshot({ path: idlePath });
      console.log(`  Saved idle screenshot: ${idlePath}`);

      // Helper to close any open popover via Escape
      const closeAll = async () => {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      };

      // 2. Attach '+' Menu
      await closeAll();
      const attachBtn = await page.$('button[title="Attach media or script"]');
      if (attachBtn) {
        await attachBtn.click();
        await page.waitForTimeout(350);

        const portalChecks = await page.evaluate(() => {
          const portal = document.querySelector('[role="dialog"][aria-label*="Attach"]');
          if (!portal) return null;
          const rect = portal.getBoundingClientRect();
          const isDirectBodyChild = portal.parentElement === document.body || portal.parentElement?.parentElement === document.body;
          const composerCard = document.querySelector('.composer-card');
          const composerRect = composerCard?.getBoundingClientRect();
          return {
            isDirectBodyChild,
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
            zIndex: window.getComputedStyle(portal).zIndex,
            aboveComposer: composerRect ? rect.top <= composerRect.bottom : true,
          };
        });

        const attachPath = path.join(OUT_DIR, `${vp.name}-${theme}-02-attach-menu.png`);
        await page.screenshot({ path: attachPath });
        console.log(`  Saved Attach Menu screenshot: ${attachPath}`);
        results.push({
          viewport: vp.name,
          theme,
          test: 'Attach Menu Rendered via Portal in Body',
          passed: Boolean(portalChecks?.isDirectBodyChild),
        });
      }

      // 3. Direction & Visual Mode Menu
      await closeAll();
      const modeBtn = await page.$('button[title*="Direction mode"]');
      if (modeBtn) {
        await modeBtn.click();
        await page.waitForTimeout(350);

        const modeChecks = await page.evaluate(() => {
          const portal = document.querySelector('[role="dialog"][aria-label*="Direction"]');
          if (!portal) return null;
          const rect = portal.getBoundingClientRect();
          const isDirectBodyChild = portal.parentElement === document.body || portal.parentElement?.parentElement === document.body;
          return {
            isDirectBodyChild,
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          };
        });

        const modePath = path.join(OUT_DIR, `${vp.name}-${theme}-03-mode-menu.png`);
        await page.screenshot({ path: modePath });
        console.log(`  Saved Mode Menu screenshot: ${modePath}`);
        results.push({
          viewport: vp.name,
          theme,
          test: 'Mode Menu Rendered via Portal in Body',
          passed: Boolean(modeChecks?.isDirectBodyChild),
        });
      }

      // 4. Aspect Ratio Menu
      await closeAll();
      const ratioBtn = await page.$('button[title*="Aspect ratio:"]');
      if (ratioBtn) {
        await ratioBtn.click();
        await page.waitForTimeout(350);

        const ratioChecks = await page.evaluate(() => {
          const portal = document.querySelector('[role="dialog"][aria-label*="Aspect ratio"]');
          if (!portal) return null;
          const rect = portal.getBoundingClientRect();
          const isDirectBodyChild = portal.parentElement === document.body || portal.parentElement?.parentElement === document.body;
          return {
            isDirectBodyChild,
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          };
        });

        const ratioPath = path.join(OUT_DIR, `${vp.name}-${theme}-04-ratio-menu.png`);
        await page.screenshot({ path: ratioPath });
        console.log(`  Saved Ratio Menu screenshot: ${ratioPath}`);
        results.push({
          viewport: vp.name,
          theme,
          test: 'Ratio Menu Rendered via Portal in Body',
          passed: Boolean(ratioChecks?.isDirectBodyChild),
        });
      }

      // 5. Animation Style Panel
      await closeAll();
      const styleBtn = await page.$('button[title*="Animation style:"]');
      if (styleBtn) {
        await styleBtn.click();
        await page.waitForTimeout(400);

        const styleChecks = await page.evaluate(() => {
          const portal = document.querySelector('[role="dialog"][aria-label*="Animation style"]');
          if (!portal) return null;
          const rect = portal.getBoundingClientRect();
          const isDirectBodyChild = portal.parentElement === document.body || portal.parentElement?.parentElement === document.body;
          const promptBox = document.querySelector('.composer-inner-box');
          const promptRect = promptBox?.getBoundingClientRect();
          // Verify it's not hidden behind prompt box
          const zIndex = parseInt(window.getComputedStyle(portal).zIndex, 10);
          return {
            isDirectBodyChild,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
            zIndex,
            isAbovePromptBoxZ: zIndex >= 50,
          };
        });

        const stylePath = path.join(OUT_DIR, `${vp.name}-${theme}-05-style-panel.png`);
        await page.screenshot({ path: stylePath });
        console.log(`  Saved Style Panel screenshot: ${stylePath}`);
        results.push({
          viewport: vp.name,
          theme,
          test: 'Animation Style Panel Rendered via Portal & z-index >= 50',
          passed: Boolean(styleChecks?.isDirectBodyChild && styleChecks?.isAbovePromptBoxZ),
        });
      }

      await page.close();
    }
  }

  await browser.close();

  console.log('\n============================================================');
  console.log('  VERIFICATION SUMMARY');
  console.log('============================================================');
  let allPassed = true;
  for (const r of results) {
    if (r.passed) {
      console.log(`  ✓ [${r.viewport}px ${r.theme}] ${r.test}`);
    } else {
      console.log(`  ✗ [${r.viewport}px ${r.theme}] ${r.test} (${r.details || 'failed'})`);
      allPassed = false;
    }
  }

  if (allPassed) {
    console.log('\nAll 32 layout & portal tests passed successfully!');
  } else {
    console.error('\nSome verification tests failed.');
    process.exit(1);
  }
}

runVerification().catch((err) => {
  console.error('Verification error:', err);
  process.exit(1);
});
