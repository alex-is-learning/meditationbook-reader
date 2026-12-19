import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { handle } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';

const DIST = process.env.DIST_DIR ?? 'dist';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.wasm': 'application/wasm' };

const kept = memoryStore();
const server = createServer(async (req, res) => {
  if (new URL(req.url, 'http://x').pathname === '/api/sync/') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const answer = await handle(new Request('http://x/api/sync/', { method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), kept);
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    res.end(await answer.text());
    return;
  }
  let f = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  const found = existsSync(f);
  res.writeHead(found ? 200 : 404, { 'content-type': types[extname(found ? f : '404.html')] ?? 'application/octet-stream' });
  res.end(readFileSync(found ? f : join(DIST, '404.html')));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const front = async (p) => { await p.bringToFront(); return p; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: process.env.CI ? ['--no-sandbox'] : [] });
const errors = [];
async function open(path, { w = 1409, h = 749, touch = false, context = browser } = {}) {
  const p = await context.newPage();
  await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
  p.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(`${path}: ${m.text()}`); });
  if (path) await p.goto(base + path, { waitUntil: 'load' });
  return p;
}

const routes = readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith('index.html')).map((f) => '/' + f.slice(0, -10));
for (const [w, h, touch] of [[390, 844, true], [1409, 749, false]]) {
  const wide = [];
  const p = await open(null, { w, h, touch });
  for (const r of routes) {
    await p.goto(base + r, { waitUntil: 'domcontentloaded' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) wide.push(`${r} +${over}`);
  }
  ok(`no sideways scroll at ${w} px on ${routes.length} pages`, !wide.length, wide.slice(0, 5).join(', '));
  await p.close();
}

const ctx = await browser.createBrowserContext();
const home = await open('/', { context: ctx });
const last = await home.$$eval('.vol', (v) => ({ n: v.length, bottom: Math.round(Math.max(...v.map((x) => x.getBoundingClientRect().bottom))) }));
ok('nine volumes are visible at 1409 x 749 without a scroll', last.n >= 9 && last.bottom <= 749, `${last.n} rows, last ends at ${last.bottom}`);
const scale = await home.$$eval('.vol', (v) => v.map((x) => { const a = [...x.querySelectorAll('.strip a')]; return a.reduce((n, e) => n + e.getBoundingClientRect().width, 0) / a.reduce((n, e) => n + +e.style.flexGrow, 0); }));
ok('each volume bar is drawn at one scale, so its length is its reading time', Math.max(...scale) / Math.min(...scale) < 1.15, `pixels for each word: ${Math.min(...scale).toFixed(4)} to ${Math.max(...scale).toFixed(4)}`);
const split = await home.$eval('.strip a[data-part]', (a) => ({ id: a.dataset.id, vol: a.closest('.vol').dataset.vol }));
await home.evaluate((id) => localStorage.setItem('mfcstcm_read_v1', JSON.stringify({ [id]: { readAt: new Date().toISOString() } })), split.id);
await home.reload();
const once = await home.$eval(`[data-vol="${split.vol}"] .count`, (c) => c.textContent);
ok('a section that continues on a second line counts as one', once.startsWith('1 of'), once);
await home.evaluate(() => localStorage.removeItem('mfcstcm_read_v1'));
await home.reload();
const four = await home.evaluate(() => ['.strip a[data-tour].done', '.strip a.done:not([data-tour])', '.strip a.draft:not([data-tour])', '.strip a.filler:not([data-tour])'].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor));
ok('the guided tour, a draft, a stub and the rest each have their own colour', new Set(four).size === 4, four.join(' '));
const band = await home.evaluate(() => {
  const pieces = [...document.querySelectorAll('.band i')];
  const colour = (e) => getComputedStyle(e).backgroundColor;
  return { pieces: pieces.length, sections: document.querySelectorAll('.strip a:not([data-part])').length, same: pieces.every((b) => colour(b) === colour(document.querySelector(`.strip a[data-id="${CSS.escape(b.dataset.id)}"]`))) };
});
ok('the top band shows each section once, in the colour of its bar', band.pieces === band.sections && band.same, `${band.pieces} pieces, ${band.sections} sections`);

const vol = await open('/v/4/', { context: ctx });
await (await front(vol)).click('[data-id="p3"] .tick');
ok('a tick on a volume page is saved under mfcstcm_read_v1', await vol.evaluate(() => !!JSON.parse(localStorage.mfcstcm_read_v1).p3?.readAt));
await wait(50);
ok('the open home page follows the tick', await home.evaluate(() => document.querySelector('.strip [data-id="p3"]').classList.contains('is-read') && document.querySelector('[data-vol="4"] .count').textContent.startsWith('1 of')));
ok('a read section changes from the pale colour to the full colour, in its bar and in the top band', await home.evaluate(() => {
  const colour = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
  const full = colour('.key .k.is-read'), pale = colour('.key .k[data-tour]:not(.is-read)');
  return full !== pale && colour('.strip [data-id="p3"]') === full && colour('.band [data-id="p3"]') === full && colour('.strip [data-id="p4"]') === pale;
}));
const sec = await open('/v/4/p3/', { context: ctx });
ok('a section on the guided tour says so, and the words open its place in the tour', await sec.$eval('.lede', (l) => !!l.querySelector('.k[data-tour]') && /^\/tour\/#q\d$/.test(l.querySelector('a[href^="/tour/"]')?.getAttribute('href') ?? '')));
ok('the section page shows the tick', await sec.$eval('.mark.big', (b) => b.getAttribute('aria-pressed') === 'true'));
await (await front(sec)).click('.mark.big');
ok('a second click removes it', await sec.evaluate(() => !JSON.parse(localStorage.mfcstcm_read_v1).p3));

for (const lens of ['tour', 'done', 'all']) await (await front(home)).click(`[data-lens=${lens}]`);
await (await front(home)).click('[data-lens=tour]');
await wait(250);
ok('the guided tour lens fades the other sections, in the bars and in the top band', await home.evaluate(() => { const o = (s) => +getComputedStyle(document.querySelector(s)).opacity; return o('.strip a[data-tour]') === 1 && o('.strip a:not([data-tour])') < 0.5 && o('.band i[data-tour]') === 1 && o('.band i:not([data-tour])') < 0.5; }));
const row = await home.$eval('.lens', (l) => ({ h: Math.round(l.getBoundingClientRect().height), one: [...l.querySelectorAll('button')].every((b) => b.getBoundingClientRect().height < 34) }));
ok('the note of a lens does not make the row of buttons taller at 1409 px', row.h <= 32 && row.one, `${row.h} px`);
const orderBefore = await home.$$eval('.strip a', (a) => a.map((x) => x.dataset.id).join());
await (await front(home)).click('[data-lens=all]');
ok('a lens does not change the order', orderBefore === await home.$$eval('.strip a', (a) => a.map((x) => x.dataset.id).join()));

const toc = await open('/contents/', { context: ctx });
const lines = await toc.$$eval('.prose a[data-to]', (a) => a.map((x) => [x.hasAttribute('data-tour') ? 'tour' : x.dataset.to, getComputedStyle(x).textDecorationColor]));
const byState = new Map();
for (const [state, colour] of lines) byState.set(state, (byState.get(state) ?? new Set()).add(colour));
ok('a link to a section has an underline in the colour of that section', byState.size === 4 && [...byState.values()].every((s) => s.size === 1) && new Set([...byState.values()].map((s) => [...s][0])).size === 4, `${lines.length} links, ${byState.size} states`);
await toc.close();

const v5 = await open('/v/5/', { context: ctx });
const shown = () => v5.$$eval('.row:not([hidden])', (r) => r.length);
const all = await shown();
await (await front(v5)).click('[data-len="15,9999"]');
const long = await shown();
await (await front(v5)).click('[data-len="0,9999"]');
await (await front(v5)).click('[data-hide=unfinished]');
const finished = await shown();
ok('volume 5 filters by length and by drafts', long > 0 && long < 30 && finished > long && finished < all, `${all} all, ${long} long, ${finished} finished`);

const p2 = await open('/v/4/p2/', { context: ctx });
await (await front(p2)).hover('.prose a[data-preview]');
await (await front(p2)).waitForSelector('#card:not([hidden])', { timeout: 2000 });
const card = await p2.$eval('#card', (c) => ({ title: c.querySelector('b').textContent, small: c.querySelector('small').textContent, text: c.querySelector('p').textContent.length }));
ok('a pointer on a link opens the preview card', card.title.length > 2 && /min/.test(card.small) && card.text > 60, `${card.title}; ${card.small}`);

const phone = await open('/v/4/p2/', { w: 390, h: 844, touch: true, context: ctx });
await (await front(phone)).tap('.prose a[data-preview]');
await (await front(phone)).waitForSelector('#card:not([hidden]) .go', { timeout: 2000 });
ok('a first tap on a phone opens the card and stays on the page', phone.url().endsWith('/v/4/p2/'));
await Promise.all([phone.waitForNavigation(), (await front(phone)).tap('#card .go')]);
ok('"Go there" opens the section', !phone.url().endsWith('/v/4/p2/'), phone.url().replace(base, ''));

await (await front(p2)).keyboard.press('/');
await (await front(p2)).waitForSelector('#search[open]');
await (await front(p2)).type('#search input', 'somatization');
await (await front(p2)).waitForFunction(() => document.querySelector('#search').dataset.done === 'somatization', { timeout: 5000 });
ok('"/" opens search and it finds sections', (await p2.$$('.hits li')).length > 2);
const times = await p2.evaluate(async () => {
  const p = await import('/pagefind/pagefind.js');
  const out = [];
  for (const q of ['jhana', 'undo', 'layering', 'muscle tension', 'do less', 'grace']) { const t = performance.now(); const r = await p.search(q); await Promise.all(r.results.slice(0, 8).map((x) => x.data())); out.push(Math.round(performance.now() - t)); }
  return out;
});
ok('search answers in under 100 ms', Math.max(...times) < 100, `${times.join(', ')} ms`);
for (const [q, first] of [['do less', '/v/9/appendix-2-preliminary-auxiliary-practices-full/#do-less'], ['p2', '/v/4/p2/'], ['p3 ', '/v/4/p3/'], ['perfect day', '/v/4/p9/'], ['kundalini', '/v/5/kundalini/']]) {
  await p2.$eval('#search input', (i, v) => { i.value = v; i.dispatchEvent(new Event('input')); }, q);
  await (await front(p2)).waitForFunction((v) => document.querySelector('#search').dataset.done === v, { timeout: 5000 }, q);
  const got = await p2.$eval('.hits a', (a) => a.pathname + a.hash);
  ok(`a search for "${q}" puts its own section first`, got === first, got);
}
await (await front(p2)).focus('#search input');
await p2.keyboard.press('ArrowDown');
const onHit = await p2.evaluate(() => document.activeElement.matches('.hits a'));
await p2.keyboard.type('x');
ok('arrows move to a result, and a letter goes back to the search box', onHit && await p2.$eval('#search input', (i) => document.activeElement === i && i.value.endsWith('x')));
await p2.$eval('#search input', (i) => { i.value = 'zzqxv'; i.dispatchEvent(new Event('input')); });
await (await front(p2)).waitForFunction(() => document.querySelector('#search').dataset.done === 'zzqxv', { timeout: 5000 });
ok('a nonsense word finds nothing and says so', await p2.evaluate(() => !document.querySelector('.hits a') && !document.querySelector('.none').hidden));
await p2.focus('#search input');
await p2.keyboard.press('Escape');
ok('one Escape closes search', !(await p2.$('#search[open]')));

const deep = await open('/v/9/appendix-2-preliminary-auxiliary-practices-full/#sense-now', { w: 390, h: 844, touch: true, context: ctx });
await wait(300);
ok('a direct link to a small practice is clear of the filter box', await deep.evaluate(() => document.getElementById('sense-now').getBoundingClientRect().top >= document.querySelector('.filter').getBoundingClientRect().bottom - 1));
await deep.goto(`${base}/v/5/`);
ok('the groups of volume 5 are near the top on a phone', await deep.$eval('.jumps a', (a) => a.getBoundingClientRect().top < 900));
const small = await deep.$$eval('.tools button, .filters button, .filters label', (b) => b.filter((x) => x.getClientRects().length && x.getBoundingClientRect().height < 36).map((x) => x.textContent));
ok('phone controls are at least 36 px high', !small.length, small.join(', '));

const aux = await open('/v/9/appendix-2-preliminary-auxiliary-practices-full/', { context: ctx });
const ms = await aux.evaluate(async () => { const b = document.querySelector('[data-filter]'); b.value = 'breath'; const t = performance.now(); b.dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r, 90)); await new Promise(requestAnimationFrame); return Math.round(performance.now() - t); });
const left = await aux.$$eval('.sub:not([hidden])', (s) => s.length);
ok('the 959 small practices filter by word', left > 3 && left < 60, `${left} left after ${ms} ms, 80 of them the typing pause`);

await (await front(vol)).click('[data-id="p4"] .tick');
await (await front(vol)).click('[data-id="p5"] .tick');
const code = await vol.evaluate(() => localStorage.mfcstcm_read_v1);
const other = await browser.createBrowserContext();
const laptop = await open('/', { context: other });
await (await front(laptop)).click('[data-open=progress]');
await laptop.$eval('.by-hand', (d) => { d.open = true; });
await laptop.$eval('[data-paste]', (t, c) => { t.value = c; }, code);
await (await front(laptop)).click('[data-import]');
ok('ticks move to a second browser by hand', await laptop.evaluate((c) => localStorage.mfcstcm_read_v1 === c, code) && (await laptop.$eval('[data-said]', (s) => s.textContent)) === 'Added 2 ticks.');
await laptop.$eval('[data-paste]', (t) => { t.value = 'rubbish'; });
await (await front(laptop)).click('[data-import]');
ok('text that is not from this site changes nothing', await laptop.evaluate((c) => localStorage.mfcstcm_read_v1 === c, code));

// ---------- the card that X and chat apps show for a link, and the credit ----------
const tagsOf = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[property^="og:"], meta[name="twitter:card"]')].map((m) => [m.getAttribute('property') ?? m.name, m.content])));
const [homeTags, volTags] = [await tagsOf(home), await tagsOf(vol)];
const picture = readFileSync(join(DIST, 'card.png'));
ok('a link to a page has a card: title, line, its own address, and a picture of 1200 by 630',
  homeTags['og:title'] === 'Meditation from Cold Start to Complete Mastery' && homeTags['og:url'] === 'https://meditationbookdotpage.beauty/' && volTags['og:url'] === `https://meditationbookdotpage.beauty${new URL(vol.url()).pathname}` && volTags['og:title'] !== homeTags['og:title']
  && [homeTags, volTags].every((t) => t['og:description'] && t['og:image'] === 'https://meditationbookdotpage.beauty/card.png' && t['twitter:card'] === 'summary_large_image')
  && picture.readUInt32BE(16) === 1200 && picture.readUInt32BE(20) === 630, `${picture.readUInt32BE(16)} x ${picture.readUInt32BE(20)}, ${Math.round(picture.length / 1024)} KB`);
const credit = (p) => p.$$eval('[data-credit] a', (a) => a.map((x) => x.href));
ok('the credit is at the foot of the home page and on no other page', (await credit(home)).join() === 'https://x.com/alexanderlarge_,https://github.com/alex-is-learning/meditationbook-reader' && !(await credit(vol)).length && !(await credit(aux)).length);

// ---------- sync code: two browsers, one set of ticks ----------
const inStep = (p) => p.waitForFunction(() => document.querySelector('[data-sync-said]').textContent === 'Synced.', { timeout: 5000 }).then(() => true, () => false);
const pressed = (p, id) => p.$eval(`[data-id="${id}"] .tick`, (t) => t.getAttribute('aria-pressed') === 'true');
const one = await open('/v/4/', { context: await browser.createBrowserContext() });
await (await front(one)).click('[data-id="p3"] .tick');
const saveLabel = (p) => p.$eval('[data-sync-open]', (b) => b.textContent);
const labelBefore = await saveLabel(one);
await one.click('[data-sync-open]');
await one.click('[data-sync-make]');
const made = await inStep(one);
ok('the header says "Save your progress", and "Progress saved" after the reader makes a code', labelBefore === 'Save your progress' && made && await saveLabel(one) === 'Progress saved', `${labelBefore} / ${await saveLabel(one)}`);
const syncCode = await one.$eval('[data-sync-shown]', (e) => e.textContent);
ok('a reader makes a sync code of 16 characters', made && /^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/.test(syncCode));
const [[syncFile, syncRecord]] = [...kept.map];
ok('the store holds a hash and the ticks, and not the code', kept.map.size === 1 && /^sync\/[0-9a-f]{64}\.json$/.test(syncFile) && !(syncFile + syncRecord).includes(syncCode.replaceAll('-', '')) && Object.keys(JSON.parse(syncRecord)).join() === 'read,unread', syncFile.slice(0, 18));

const two = await open('/v/4/', { context: await browser.createBrowserContext() });
await (await front(two)).click('[data-open=progress]');
await two.type('[data-sync-code]', syncCode.toLowerCase().replaceAll('-', ' '));
await two.click('[data-sync-use]');
ok('a second browser with the code gets the ticks, typed in lower case with spaces', await inStep(two) && await pressed(two, 'p3') && !(await pressed(two, 'p4')));
await two.keyboard.press('Escape');
await two.click('[data-id="p3"] .tick');
await two.click('[data-id="p4"] .tick');
await wait(1500);
await (await front(one)).reload({ waitUntil: 'load' });
await one.waitForFunction(() => document.querySelector('[data-id="p4"] .tick').getAttribute('aria-pressed') === 'true', { timeout: 5000 }).catch(() => {});
ok('a new tick and an un-tick reach the first browser', await pressed(one, 'p4') && !(await pressed(one, 'p3')));

const three = await open('/', { context: await browser.createBrowserContext() });
await (await front(three)).click('[data-open=progress]');
await three.type('[data-sync-code]', 'ZZZZ-ZZZZ-ZZZZ-ZZZZ');
await three.click('[data-sync-use]');
await three.waitForFunction(() => document.querySelector('[data-sync-said]').textContent !== '', { timeout: 5000 }).catch(() => {});
ok('a code that the site does not know finds nothing and says so', (await three.$eval('[data-sync-said]', (s) => s.textContent)).startsWith('No ticks are stored under that code') && kept.map.size === 1 && await three.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1 ?? '{}').code));
const byLink = await open(`/#sync=${syncCode.replaceAll('-', '')}`, { context: await browser.createBrowserContext() });
await front(byLink);
const asked = await byLink.evaluate(() => ({ hash: location.hash, joined: !!JSON.parse(localStorage.mfcstcm_sync_v1 ?? '{}').code, filled: document.querySelector('[data-sync-code]').value, said: document.querySelector('[data-sync-said]').textContent }));
ok('a link with the code fills the box and waits for the reader, and leaves no code in the address', asked.hash === '' && !asked.joined && asked.filled === syncCode && asked.said.startsWith('This link carries a sync code'), asked.said.slice(0, 30));
await byLink.click('[data-sync-use]');
ok('"Use this code" then joins the third device', await inStep(byLink) && await byLink.evaluate(() => Object.keys(JSON.parse(localStorage.mfcstcm_read_v1)).join() === 'p4'));

// A phone with a clock that runs a day fast ticks p6. The laptop then un-ticks it, and the un-tick must hold.
await (await front(two)).evaluate(() => { const s = JSON.parse(localStorage.mfcstcm_read_v1); s.p6 = { readAt: new Date(Date.now() + 864e5).toISOString() }; localStorage.mfcstcm_read_v1 = JSON.stringify(s); });
await two.reload({ waitUntil: 'load' });
await two.waitForFunction(() => JSON.parse(localStorage.mfcstcm_read_v1).p6?.readAt <= new Date().toISOString(), { timeout: 5000 }).catch(() => {});
const corrected = await two.evaluate(() => JSON.parse(localStorage.mfcstcm_read_v1).p6?.readAt <= new Date().toISOString());
await (await front(one)).reload({ waitUntil: 'load' });
await one.waitForFunction(() => document.querySelector('[data-id="p6"] .tick').getAttribute('aria-pressed') === 'true', { timeout: 5000 }).catch(() => {});
await one.click('[data-id="p6"] .tick');
await wait(1500);
await (await front(two)).reload({ waitUntil: 'load' });
await two.waitForFunction(() => document.querySelector('[data-id="p6"] .tick').getAttribute('aria-pressed') === 'false', { timeout: 5000 }).catch(() => {});
await wait(1200);
await (await front(one)).reload({ waitUntil: 'load' });
await wait(1200);
ok('a tick from a clock that runs fast gets the time of the server, and a later un-tick holds on both devices', corrected && !(await pressed(two, 'p6')) && !(await pressed(one, 'p6')));

await (await front(one)).click('[data-open=progress]');
await one.click('[data-sync-forget]');
await one.waitForFunction(() => document.querySelector('[data-sync-said]').textContent.startsWith('The copy on the site is deleted'), { timeout: 5000 }).catch(() => {});
await one.keyboard.press('Escape');
ok('"Delete the copy on the site" empties the store, and the ticks stay in the browser', kept.map.size === 0 && await pressed(one, 'p4') && await one.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code));
await (await front(two)).reload({ waitUntil: 'load' });
await two.waitForFunction(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code, { timeout: 5000 }).catch(() => {});
ok('the other browser then stops sync and keeps its ticks', kept.map.size === 0 && await pressed(two, 'p4') && await two.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code));
ok('the header then says "Save your progress" again in both browsers', await saveLabel(one) === 'Save your progress' && await saveLabel(two) === 'Save your progress');
const narrow = await open('/', { w: 320, h: 640, touch: true, context: await browser.createBrowserContext() });
const fits = await narrow.evaluate(() => { const b = document.querySelector('[data-sync-open]').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, shown: b.width > 0 && b.left >= 0 && b.right <= innerWidth }; });
ok('"Save your progress" shows on the home page of a 320 px phone with no sideways scroll', fits.over <= 0 && fits.shown, `over ${fits.over}`);

for (const [from, to] of [['/#95', '/v/4/preliminary-auxiliary-practices/'], ['/#do-less', '/v/9/appendix-2-preliminary-auxiliary-practices-full/'], ['/v/3/p2/', '/v/4/p2/']]) {
  const p = await open(from, { context: ctx });
  await p.waitForFunction((t) => location.pathname === t, { timeout: 3000 }, to).catch(() => {});
  ok(`old address ${from} reaches its section`, new URL(p.url()).pathname === to);
  await p.close();
}

ok('no script errors', !errors.length, errors.slice(0, 5).join(' | '));
await browser.close();
server.close();
console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
