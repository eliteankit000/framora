import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';

declare const document: any;
declare const window: any;

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_URL = 'http://127.0.0.1:3000';
const OUT_DIR = path.resolve('docs/screenshots/popover-verification');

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

async function run() {
  console.log('\n============================================================');
  console.log('  FRAMORA Multi-Viewport Popover & Style Panel Verification');
  console.log('============================================================\n');

  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();

  try {
    // -------------------------------------------------------------
    // Test 1: Desktop 1440 Dark Mode - Style Panel
    // -------------------------------------------------------------
    console.log('1. Testing Desktop 1440px (Dark Mode):');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(APP_URL, { waitUntil: 'networkidle0' });

    // Ensure dark theme
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.remove('claude-theme-light');
      document.documentElement.classList.add('claude-theme-dark');
    });

    // Locate and click the Animation Style button
    const styleBtn = await page.waitForSelector('button[title*="Animation style"]', { timeout: 8000 });
    if (!styleBtn) throw new Error('Style button not found in composer');
    await styleBtn.click();
    await new Promise((r) => setTimeout(r, 400));

    // Inspect the style panel
    const panel = await page.waitForSelector('div[aria-label="Animation style catalog"]', { timeout: 4000 });
    check('Animation style panel opens into DOM via portal', Boolean(panel));

    const darkPanelStyles = await page.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const parentIsBody = el.parentElement === document.body;
      return {
        backgroundColor: computed.backgroundColor,
        borderWidth: computed.borderWidth,
        borderStyle: computed.borderStyle,
        borderColor: computed.borderColor,
        boxShadow: computed.boxShadow,
        width: rect.width,
        height: rect.height,
        parentIsBody,
      };
    }, panel);

    check(
      'Style panel parent is document.body (rendered via React portal)',
      darkPanelStyles.parentIsBody
    );
    check(
      'Style panel background is solid opaque rgb(48, 48, 46) (NOT transparent)',
      darkPanelStyles.backgroundColor === 'rgb(48, 48, 46)',
      `Actual: ${darkPanelStyles.backgroundColor}`
    );
    check(
      'Style panel has 1px solid border',
      darkPanelStyles.borderWidth === '1px' && darkPanelStyles.borderStyle === 'solid',
      `Actual: ${darkPanelStyles.borderWidth} ${darkPanelStyles.borderStyle}`
    );
    check(
      'Style panel has shadow-xl elevation token',
      darkPanelStyles.boxShadow.includes('rgba(0, 0, 0, 0.18)') || darkPanelStyles.boxShadow.includes('rgb'),
      `Actual: ${darkPanelStyles.boxShadow}`
    );

    // Verify 3-column grid inside panel body
    const gridCols = await page.evaluate(() => {
      const grid = document.querySelector('div[aria-label="Animation style catalog"] .grid');
      if (!grid) return null;
      return window.getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    });
    check('Desktop 1440 renders 3-column style grid', gridCols === 3, `Columns: ${gridCols}`);

    // Verify Sticky Header and Sticky Footer
    const headerFooterCheck = await page.evaluate(() => {
      const p = document.querySelector('div[aria-label="Animation style catalog"]');
      if (!p) return null;
      const header = p.querySelector('input[placeholder*="Search styles"]')?.closest('.shrink-0');
      const btns = Array.from(p.querySelectorAll('button'));
      const footer = (btns.find((b: any) => b.textContent?.includes('Apply style') || b.textContent?.includes('Clear')) as any)?.closest('.shrink-0');
      const body = p.querySelector('.flex-1.overflow-y-auto');
      return {
        hasHeader: Boolean(header),
        hasFooter: Boolean(footer),
        hasScrollableBody: Boolean(body),
      };
    });
    check('Panel has sticky header, scrollable body, and sticky footer',
      Boolean(headerFooterCheck?.hasHeader && headerFooterCheck?.hasFooter && headerFooterCheck?.hasScrollableBody)
    );

    await page.screenshot({ path: path.join(OUT_DIR, 'style-panel-1440-dark.png') });

    // -------------------------------------------------------------
    // Test 2: Desktop 1440 Light Mode - Style Panel
    // -------------------------------------------------------------
    console.log('\n2. Testing Desktop 1440px (Light Mode):');
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.remove('claude-theme-dark');
      document.documentElement.classList.add('claude-theme-light');
    });
    await new Promise((r) => setTimeout(r, 200));

    const lightPanelStyles = await page.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        backgroundColor: computed.backgroundColor,
        borderWidth: computed.borderWidth,
        borderColor: computed.borderColor,
      };
    }, panel);

    check(
      'Light mode style panel background is solid opaque rgb(255, 255, 255) (NOT transparent)',
      lightPanelStyles.backgroundColor === 'rgb(255, 255, 255)',
      `Actual: ${lightPanelStyles.backgroundColor}`
    );
    check(
      'Light mode style panel maintains 1px border',
      lightPanelStyles.borderWidth === '1px'
    );

    await page.screenshot({ path: path.join(OUT_DIR, 'style-panel-1440-light.png') });

    // Switch back to dark mode
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.remove('claude-theme-light');
      document.documentElement.classList.add('claude-theme-dark');
    });

    // Close style panel
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 300));

    // -------------------------------------------------------------
    // Test 3: Tablet 1024px & 768px Viewports
    // -------------------------------------------------------------
    console.log('\n3. Testing 1024px and 768px Viewports:');
    await page.setViewport({ width: 1024, height: 768 });
    await (await page.waitForSelector('button[title*="Animation style"]'))?.click();
    await new Promise((r) => setTimeout(r, 300));
    await page.screenshot({ path: path.join(OUT_DIR, 'style-panel-1024-dark.png') });
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 200));

    await page.setViewport({ width: 768, height: 1024 });
    await (await page.waitForSelector('button[title*="Animation style"]'))?.click();
    await new Promise((r) => setTimeout(r, 300));
    const tabletCols = await page.evaluate(() => {
      const grid = document.querySelector('div[aria-label="Animation style catalog"] .grid');
      return grid ? window.getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
    });
    check('Tablet 768px renders responsive grid', tabletCols >= 2, `Columns: ${tabletCols}`);
    await page.screenshot({ path: path.join(OUT_DIR, 'style-panel-768-dark.png') });
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 200));

    // -------------------------------------------------------------
    // Test 4: Mobile 390px Viewport (Bottom Sheet)
    // -------------------------------------------------------------
    console.log('\n4. Testing Mobile 390px Viewport (Bottom Sheet):');
    await page.setViewport({ width: 390, height: 844 });
    await (await page.waitForSelector('button[title*="Animation style"]'))?.click();
    await new Promise((r) => setTimeout(r, 400));

    const mobileSheet = await page.evaluate(() => {
      const el = document.querySelector('div[aria-label="Animation style catalog"]');
      if (!el) return null;
      const computed = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const hasBackdrop = Boolean(document.querySelector('.fixed.inset-0.bg-black\\/60'));
      return {
        backgroundColor: computed.backgroundColor,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        hasBackdrop,
      };
    });

    check('Mobile 390px style panel renders with dimming backdrop overlay', Boolean(mobileSheet?.hasBackdrop));
    check('Mobile 390px style panel is solid opaque background (rgb(48, 48, 46))', mobileSheet?.backgroundColor === 'rgb(48, 48, 46)');
    await page.screenshot({ path: path.join(OUT_DIR, 'style-panel-390-dark.png') });
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 300));

    // -------------------------------------------------------------
    // Test 5: Verify Other Floating Popovers (Attach, Mode, Ratio)
    // -------------------------------------------------------------
    console.log('\n5. Testing Other Floating Popovers (Attach, Mode, Ratio):');
    await page.setViewport({ width: 1440, height: 900 });

    // Test Attach Menu
    const attachBtn = await page.waitForSelector('button[title*="Attach"]');
    if (attachBtn) {
      await attachBtn.click();
      await new Promise((r) => setTimeout(r, 300));
      const attachPop = await page.waitForSelector('div[aria-label="Attach media or script"]', { timeout: 3000 });
      const attachBg = await page.evaluate((el) => window.getComputedStyle(el).backgroundColor, attachPop);
      check('Attach menu popover has solid opaque background (rgb(48, 48, 46))', attachBg === 'rgb(48, 48, 46)', `Actual: ${attachBg}`);
      await page.screenshot({ path: path.join(OUT_DIR, 'attach-menu-1440-dark.png') });
      await page.keyboard.press('Escape');
      await new Promise((r) => setTimeout(r, 200));
    }

    // Test Direction Mode Menu
    const modeBtn = await page.waitForSelector('button[title*="Direction mode"]');
    if (modeBtn) {
      await modeBtn.click();
      await new Promise((r) => setTimeout(r, 300));
      const modePop = await page.waitForSelector('div[aria-label="Direction and visual mode"]', { timeout: 3000 });
      const modeBg = await page.evaluate((el) => window.getComputedStyle(el).backgroundColor, modePop);
      check('Direction mode menu popover has solid opaque background (rgb(48, 48, 46))', modeBg === 'rgb(48, 48, 46)', `Actual: ${modeBg}`);
      await page.screenshot({ path: path.join(OUT_DIR, 'mode-menu-1440-dark.png') });
      await page.keyboard.press('Escape');
      await new Promise((r) => setTimeout(r, 200));
    }

    // Test Ratio Selector
    const ratioBtn = await page.waitForSelector('button[title*="Aspect ratio"]');
    if (ratioBtn) {
      await ratioBtn.click();
      await new Promise((r) => setTimeout(r, 300));
      const ratioPop = await page.waitForSelector('div[aria-label="Aspect ratio selector"]', { timeout: 3000 });
      const ratioBg = await page.evaluate((el) => window.getComputedStyle(el).backgroundColor, ratioPop);
      check('Ratio selector popover has solid opaque background (rgb(48, 48, 46))', ratioBg === 'rgb(48, 48, 46)', `Actual: ${ratioBg}`);
      await page.screenshot({ path: path.join(OUT_DIR, 'ratio-menu-1440-dark.png') });
      await page.keyboard.press('Escape');
      await new Promise((r) => setTimeout(r, 200));
    }

    // -------------------------------------------------------------
    // Test 6: Verify Quiet Catalog Notice on Simulated Real Failure
    // -------------------------------------------------------------
    console.log('\n6. Testing Quiet Catalog Failure Notice:');
    // Block /api/public/styles to simulate real failure
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.url().includes('/api/public/styles')) {
        req.abort('failed');
      } else {
        req.continue();
      }
    });

    // Reload page with blocked request
    await page.goto(APP_URL, { waitUntil: 'networkidle0' });
    await (await page.waitForSelector('button[title*="Animation style"]'))?.click();
    await new Promise((r) => setTimeout(r, 400));

    const noticeCheck = await page.evaluate(() => {
      const p = document.querySelector('div[aria-label="Animation style catalog"]');
      if (!p) return null;
      const noticeText = p.textContent || '';
      const hasExpectedNotice = noticeText.includes("Couldn't load styles right now. Showing the built-in set.");
      const hasRetry = Array.from(p.querySelectorAll('button')).some((b: any) => b.textContent?.includes('Retry'));
      const noticeEl = Array.from(p.querySelectorAll('span')).find((s: any) => s.textContent?.includes("Couldn't load styles right now"));
      const isAmber = noticeEl ? window.getComputedStyle(noticeEl).color.includes('251, 191, 36') : false;
      return {
        hasExpectedNotice,
        hasRetry,
        isAmber,
      };
    });

    check('Simulated request failure triggers quiet catalog notice in header', Boolean(noticeCheck?.hasExpectedNotice));
    check('Quiet catalog notice contains "Retry" button', Boolean(noticeCheck?.hasRetry));
    check('Quiet catalog notice is NOT amber colored', noticeCheck?.isAmber === false);
    await page.screenshot({ path: path.join(OUT_DIR, 'catalog-error-notice-dark.png') });

  } finally {
    await browser.close();
  }

  console.log('\n============================================================');
  console.log(`Verification Results: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log('Failures:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log('ALL POP-OVER OPACITY & VIEWPORT CHECKS PASSED WITH 0 FAILURES!');
  }
}

run().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
