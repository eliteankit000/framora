import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const OUT_DIR = path.resolve(process.cwd(), 'docs', 'screenshots', 'step5');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Minimal static file server for dist
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let reqPath = req.url?.split('?')[0] || '/';
  if (reqPath === '/' || !path.extname(reqPath)) {
    reqPath = '/index.html';
  }
  const filePath = path.join(DIST_DIR, reqPath);
  if (fs.existsSync(filePath)) {
    const ext = path.extname(filePath);
    res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    return fs.createReadStream(filePath).pipe(res);
  } else {
    // SPA fallback
    const fallback = path.join(DIST_DIR, 'index.html');
    res.setHeader('Content-Type', 'text/html');
    return fs.createReadStream(fallback).pipe(res);
  }
});

const PORT = 5174;
server.listen(PORT, async () => {
  console.log(`Preview server listening on port ${PORT}`);

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const targets = [
    { width: 1440, height: 900, name: '1440px' },
    { width: 1024, height: 768, name: '1024px' },
    { width: 390, height: 844, name: '390px' },
  ];

  for (const t of targets) {
    // 1. Dark Mode
    const pageDark = await browser.newPage({
      viewport: { width: t.width, height: t.height },
    });
    await pageDark.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    // Wait for Composer to render
    await pageDark.waitForSelector('.claude-shell-root', { timeout: 10000 });
    await pageDark.evaluate(() => {
      const root = document.querySelector('.claude-shell-root');
      if (root) {
        root.classList.remove('claude-theme-light');
        root.classList.add('claude-theme-dark');
      }
    });
    await new Promise((r) => setTimeout(r, 600));
    const darkPath = path.join(OUT_DIR, `composer-${t.name}-dark.png`);
    await pageDark.screenshot({ path: darkPath });
    console.log(`Saved screenshot: ${darkPath}`);
    await pageDark.close();

    // 2. Light Mode
    const pageLight = await browser.newPage({
      viewport: { width: t.width, height: t.height },
    });
    await pageLight.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await pageLight.waitForSelector('.claude-shell-root', { timeout: 10000 });
    await pageLight.evaluate(() => {
      const root = document.querySelector('.claude-shell-root');
      if (root) {
        root.classList.remove('claude-theme-dark');
        root.classList.add('claude-theme-light');
      }
    });
    await new Promise((r) => setTimeout(r, 600));
    const lightPath = path.join(OUT_DIR, `composer-${t.name}-light.png`);
    await pageLight.screenshot({ path: lightPath });
    console.log(`Saved screenshot: ${lightPath}`);
    await pageLight.close();
  }

  await browser.close();
  server.close(() => {
    console.log('Capture finished successfully.');
    process.exit(0);
  });
});
