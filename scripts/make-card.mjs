// Draws public/card.png, the picture that X and chat apps show beside a link to the site.
// It is a picture of the built home page with the buttons and the side column hidden.
// Run it after `npm run build` when the look of the home page changes: node scripts/make-card.mjs
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';

const DIST = 'dist';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (process.platform === 'darwin' && process.env.LOCAL_CHROME_OK !== '1') {
  console.error('This script starts Chrome. Run it on a GitHub machine (gh workflow run checks.yml) or a Linux server, not on a Mac (AGENTS.md, "Commands"). LOCAL_CHROME_OK=1 runs it here.');
  process.exit(1);
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff': 'font/woff' };
const server = createServer((req, res) => {
  let f = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

// 1380 px is the widest page that still shows all nine volumes in a picture of 1200 by 630.
const W = Number(process.env.CARD_W ?? 1380);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await page.setViewport({ width: W, height: Math.round(W * 630 / 1200), deviceScaleFactor: 1200 / W });
await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' });
await page.addStyleTag({ content: `
  .bar, .begin, .lens, .notice, .skip, .give { display: none !important; }
  .front { display: block !important; padding: 44px 56px 0 !important; max-width: none !important; }
  .title h1 { padding-right: 0 !important; }
  html { overflow: hidden; }
` });
// The date in the first line goes out of date in a picture, so the picture leaves it out.
await page.$eval('.title p', (p) => { p.lastChild.textContent = '.'; });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: process.env.CARD_OUT ?? 'public/card.png', clip: { x: 0, y: 0, width: W, height: Math.round(W * 630 / 1200) } });
await browser.close();
server.close();
