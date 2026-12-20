// What a Chrome check of the highlights needs: the built site on a local port, the server code with a store in memory, and a browser.
// `pages.mjs` has its own copy of this start, from before this file.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { handle } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.wasm': 'application/wasm', '.png': 'image/png' };

// The real keys of the build, as the counter reads them: a Map of section id -> Set of keys.
export const realKeys = (dist = process.env.DIST_DIR ?? 'dist') => new Map(Object.entries(JSON.parse(readFileSync(`${dist}/hl-keys.json`, 'utf8'))).map(([s, list]) => [s, new Set(list)]));

// api: more endpoints, { '/api/name/': (request) => Response }. The sync endpoint is always there, and `kept` is its store.
export async function chrome({ api = {} } = {}) {
  const DIST = process.env.DIST_DIR ?? 'dist';
  if (process.platform === 'darwin' && process.env.LOCAL_CHROME_OK !== '1') {
    console.error('This script starts Chrome. Run it on a GitHub machine (gh workflow run checks.yml) or a Linux server, not on a Mac (AGENTS.md, "Commands"). LOCAL_CHROME_OK=1 runs it here.');
    process.exit(1);
  }
  const kept = memoryStore();
  const routes = { '/api/sync/': (request) => handle(request, kept), ...api };
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (routes[pathname]) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const answer = await routes[pathname](new Request(`http://x${req.url}`, { method: req.method, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
      res.writeHead(answer.status, { 'content-type': 'application/json' });
      res.end(await answer.text());
      return;
    }
    let f = join(DIST, decodeURIComponent(pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    const found = existsSync(f);
    res.writeHead(found ? 200 : 404, { 'content-type': types[extname(found ? f : '404.html')] ?? 'application/octet-stream' });
    res.end(readFileSync(found ? f : join(DIST, '404.html')));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  let bad = 0;
  const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: process.env.CI ? ['--no-sandbox'] : [] });
  const errors = [];
  // context: a second reader is `await browser.createBrowserContext()`. Each context has its own localStorage.
  async function open(path, { w = 1409, h = 749, touch = false, context = browser } = {}) {
    const p = await context.newPage();
    await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
    p.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(`${path}: ${m.text()}`); });
    if (path) await p.goto(base + path, { waitUntil: 'load' });
    return p;
  }
  // The last line of a check: `await finish()`.
  async function finish() {
    ok('no script errors', !errors.length, errors.slice(0, 5).join(' | '));
    await browser.close();
    server.close();
    console.log(bad ? `${bad} failed` : 'ALL PASS');
    process.exit(bad ? 1 : 0);
  }
  return { base, browser, kept, open, ok, wait, errors, finish, DIST };
}
