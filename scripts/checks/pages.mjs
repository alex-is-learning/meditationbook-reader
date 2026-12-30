import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { handle } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';
import { donateOf } from './lib.mjs';

const DIST = process.env.DIST_DIR ?? 'dist';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (process.platform === 'darwin' && process.env.LOCAL_CHROME_OK !== '1') {
  console.error('This script starts Chrome. Run it on a GitHub machine (gh workflow run checks.yml) or a Linux server, not on a Mac (AGENTS.md, "Commands"). LOCAL_CHROME_OK=1 runs it here.');
  process.exit(1);
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.wasm': 'application/wasm', '.epub': 'application/epub+zip', '.zip': 'application/zip' };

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
  for (const r of routes.filter((x) => x !== '/random/' && x !== '/practices/random/')) {
    await p.goto(base + r, { waitUntil: 'domcontentloaded' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) wide.push(`${r} +${over}`);
  }
  ok(`no sideways scroll at ${w} px on ${routes.length - 1} pages`, !wide.length, wide.slice(0, 5).join(', '));
  await p.close();
}

const ctx = await browser.createBrowserContext();
const home = await open('/', { context: ctx });
const last = await home.$$eval('.vol', (v) => ({ n: v.length, bottom: Math.round(Math.max(...v.map((x) => x.getBoundingClientRect().bottom))) }));
ok('the quick start guide is row 0, and it and the nine volumes are visible at 1409 x 749 without a scroll', last.n >= 10 && await home.$eval('.vol', (v) => v.querySelector('.num').textContent === '0' && v.querySelector('.name').getAttribute('href') === '/start/') && last.bottom <= 749, `${last.n} rows, last ends at ${last.bottom}`);
const scale = await home.$$eval('.vol[data-vol]', (v) => v.map((x) => { const a = [...x.querySelectorAll('.strip a')]; return a.reduce((n, e) => n + e.getBoundingClientRect().width, 0) / a.reduce((n, e) => n + +e.style.flexGrow, 0); }));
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
await (await front(v5)).click('[data-lens=done]');
const finished = await shown();
ok('volume 5 filters by length and by drafts', long > 0 && long < 30 && finished > long && finished < all, `${all} all, ${long} long, ${finished} finished`);

// lens on a volume page (begin)
// The volume with the most even mix of tour rows and other rows, and the short volume with the most drafts and stubs, by the bars of the home page.
const vols = await home.$$eval('.vol[data-vol]', (v) => v.map((x) => { const a = [...x.querySelectorAll('.strip a:not([data-part])')], tour = a.filter((y) => y.hasAttribute('data-tour')).length; return { n: x.dataset.vol, all: a.length, mix: Math.min(tour, a.length - tour), rough: a.filter((y) => !y.classList.contains('done')).length }; }));
const mixed = vols.filter((v) => v.all > 12).sort((a, b) => b.mix - a.mix)[0];
const little = vols.filter((v) => v.all > 1 && v.all <= 12).sort((a, b) => b.rough - a.rough)[0];
const lensWords = (p, s) => p.$$eval(`${s} [data-lens]`, (b) => b.map((x) => `${x.dataset.lens}:${x.textContent}`).join());
const lv = await open(`/v/${mixed.n}/`, { context: ctx });
const words = await lensWords(lv, '.filters');
ok('a volume page has the lenses of the home page, with the same words', words.split(',').length === 4 && words === await lensWords(home, '.lens'), words);
await lv.goto(`${base}/`, { waitUntil: 'load' });
await (await front(lv)).click('[data-lens=tour]');
await Promise.all([lv.waitForNavigation({ waitUntil: 'load' }), lv.click(`.vol[data-vol="${mixed.n}"] .name`)]);
const rowsNow = () => lv.evaluate(() => {
  const r = [...document.querySelectorAll('.row')], on = r.filter((x) => !x.hidden);
  return {
    all: r.length, shown: on.length, tour: r.filter((x) => x.hasAttribute('data-tour')).length, done: r.filter((x) => x.classList.contains('done')).length, read: r.filter((x) => x.classList.contains('is-read')).length,
    onlyTour: on.every((x) => x.hasAttribute('data-tour')), shortTour: r.filter((x) => x.hasAttribute('data-tour') && +x.dataset.min < 3).length,
    lens: document.querySelector('[data-lens][aria-checked=true]')?.dataset.lens, len: !!document.querySelector('[data-len]'), left: document.querySelector('.left').textContent,
    groups: [...document.querySelectorAll('.group')].every((g) => g.hidden === !g.querySelector('.row:not([hidden])')),
    jumps: [...document.querySelectorAll('.jumps a')].every((a) => a.hidden === !!document.getElementById(decodeURIComponent(a.hash.slice(1)))?.closest('.group')?.hidden),
    jumpsGone: [...document.querySelectorAll('.jumps a')].filter((a) => a.hidden).length,
  };
});
const tourOnly = await rowsNow();
ok('the guided tour lens of the home page goes with the reader into a volume, which then shows only its tour rows', tourOnly.lens === 'tour' && tourOnly.onlyTour && tourOnly.shown === tourOnly.tour && tourOnly.tour > 0 && tourOnly.tour < tourOnly.all && tourOnly.left === `${tourOnly.shown} of ${tourOnly.all}`, `volume ${mixed.n}: ${tourOnly.shown} of ${tourOnly.all}`);
ok('a group with no row left is hidden, and so is its link in the list of groups', tourOnly.groups && tourOnly.jumps, `${tourOnly.jumpsGone} links hidden`);
await lv.click('[data-len="0,3"]');
const shortOnly = await rowsNow();
ok('a lens and a length work together', shortOnly.shown === shortOnly.shortTour && shortOnly.shown <= tourOnly.shown, `${shortOnly.shown} short tour rows`);
await lv.click('[data-len="0,9999"]');
const mine = await lv.$eval('.row:not([hidden]):not(.is-read)', (r) => r.dataset.id);
await lv.click(`.row[data-id="${mine}"] .tick`);
await lv.click('[data-lens=unread]');
const unread = await rowsNow();
ok('the unread lens hides each row that has a tick', unread.read > 0 && unread.shown === unread.all - unread.read, `${unread.read} read, ${unread.shown} of ${unread.all} shown`);
await lv.click('[data-lens=all]');
const everything = await rowsNow();
ok('“All” shows each row again', everything.shown === everything.all && everything.left === '' && everything.jumpsGone === 0);
await lv.click(`.row[data-id="${mine}"] .tick`);
await lv.click('[data-lens=done]');
await lv.goto(`${base}/v/${little.n}/`, { waitUntil: 'load' });
const shortVol = await rowsNow();
ok('a short volume has the lenses and no length buttons, and it opens with the lens of the tab', shortVol.lens === 'done' && !shortVol.len && shortVol.shown === shortVol.done, `volume ${little.n}: ${shortVol.shown} of ${shortVol.all}`);
await lv.goto(`${base}/`, { waitUntil: 'load' });
ok('the home page opens with the lens of the tab', await lv.evaluate(() => document.querySelector('[data-lens][aria-checked=true]').dataset.lens === 'done' && document.querySelector('.front').dataset.lensNow === 'done'));
await lv.close();
const newTab = await open(`/v/${mixed.n}/`, { context: ctx });
ok('a new tab starts with all sections', await newTab.evaluate(() => document.querySelector('[data-lens][aria-checked=true]').dataset.lens === 'all' && !document.querySelector('.row[hidden]')));
await newTab.close();
// lens on a volume page (end)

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
const SUGGEST = 'https://github.com/alex-is-learning/meditationbook-reader/issues/new/choose';
ok('the credit is at the foot of the home page and on no other page', (await credit(home)).join() === `https://www.alexanderlarge.com/,https://github.com/alex-is-learning/meditationbook-reader,${SUGGEST}` && !(await credit(vol)).length && !(await credit(aux)).length);
// The foot is one block with one rule: the donation line (not on the home page), a row of links, then the notice in smaller type.
const footOf = (p) => p.$$eval('footer.notice > p', (ps) => ps.map((x) => { const a = [...x.querySelectorAll('.links a')]; return { k: x.className, rule: getComputedStyle(x).borderTopWidth, size: parseFloat(getComputedStyle(x).fontSize), top: Math.round(x.getBoundingClientRect().top), text: x.textContent.replace(/\s+/g, ' ').trim(), links: a.map((l) => `${l.getAttribute('href')} ${l.textContent}`).join(), lines: new Set(a.map((l) => Math.round(l.getBoundingClientRect().top))).size }; }));
const NOTICE = /^This is an unofficial, non-commercial copy of Mark’s book\. The original lives at meditationbook\.page and may be newer than this\. Copied from version [0-9a-f]{7}, \d{1,2} [A-Z][a-z]+ \d{4}\. All rights in the text belong to “meditationstuff” and collaborators\.$/;
const oneFoot = (f, first) => f.map((x) => x.k).join() === [...first, 'more', 'fine'].join() && f.every((x, k) => x.rule === (k ? '0px' : '1px')) && f.at(-2).links === '/about/ About this site,/features/ Features,/glossary/ Glossary' && f.at(-2).lines === 1 && NOTICE.test(f.at(-1).text) && f.at(-1).size < f.at(-2).size && f.at(-1).top > f.at(-2).top;
const [homeFoot, volFoot] = [await footOf(home), await footOf(vol)];
ok('the foot of the home page is one block with one rule: a row of links with the credit, then the notice in smaller type', oneFoot(homeFoot, []) && homeFoot[0].text.endsWith('Site built by Alex Large (but you know, by Claude really). GitHub code here. Suggest features here.'), JSON.stringify(homeFoot));
ok('the foot of each other page is the donation line, a row of links with "Suggest features here.", then the notice in smaller type', oneFoot(volFoot, ['give']) && volFoot[1].text.endsWith('Glossary Suggest features here.'), JSON.stringify(volFoot));
const DONATE = donateOf(readFileSync(join(process.env.UPSTREAM_DIR ?? '.upstream', 'index.html'), 'utf8'));
const give = (p) => p.$$eval('[data-donate]', (a) => a.map((x) => ({ href: x.href, shown: x.getClientRects().length > 0, line: x.closest('p').textContent.trim(), at: x.closest('.title') ? 'title' : x.closest('footer') ? 'foot' : 'other' })));
const gives = [await give(home), await give(vol), await give(aux)];
ok('each page asks for a donation to Mark with his own two addresses: the home page under the title, each other page in its foot',
  DONATE.length === 2 && gives.every((g) => g.map((x) => x.href).join() === DONATE.join() && g.every((x) => x.shown && x.line === 'Please consider donating to Mark: Patreon or PayPal.'))
  && gives[0].every((x) => x.at === 'title') && gives.slice(1).every((g) => g.every((x) => x.at === 'foot')), JSON.stringify(gives.map((g) => g.map((x) => [x.href, x.shown, x.at]))));
const clearOfTitle = async (w) => {
  const p = await open('/', { w, context: ctx });
  const free = await p.evaluate(() => { const t = document.querySelector('.tools').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('.title h1')); return [...r.getClientRects()].every((x) => x.right <= t.left || x.top >= t.bottom || x.bottom <= t.top); });
  await p.close();
  return free;
};
const pdfShown = (p) => p.$eval('.tools [data-pdfs]', (a) => a.getAttribute('href') === '/pdf/' && getComputedStyle(a).display !== 'none');
ok('the header has a PDFs link on the home page and on a volume page, and the tools do not cover the title at 1409, 1180, 1100 and 1061 px', await pdfShown(home) && await pdfShown(vol) && (await Promise.all([1409, 1180, 1100, 1061].map(clearOfTitle))).every(Boolean));

// ---------- the PDFs of the appendixes ----------
const pdfList = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : [];
const partList = pdfList.filter((e) => e.part);
const pdfPage = await open('/pdf/', { context: ctx });
const rows = await pdfPage.$$eval('tbody tr:not(.whole)', (trs) => trs.map((r) => { const [a, b] = r.querySelectorAll('a'); return { part: r.classList.contains('part'), href: a.getAttribute('href'), click: a.dataset.goatcounterClick, wideHref: b?.getAttribute('href'), wideClick: b?.dataset.goatcounterClick }; }));
const wideOf = (e) => `/pdf/${e?.wide?.file}`;
ok('every row of the /pdf/ page has a second link to its own -wide-margins file, with the same counter name plus -wide', pdfList.length > 0 && rows.length === pdfList.length && rows.every((r, i) => r.wideHref === wideOf(pdfList.find((e) => `/pdf/${e.file}` === r.href)) && /^\/pdf\/wide-margins\/.+-wide-margins\.pdf$/.test(r.wideHref) && r.wideClick === `${r.click}-wide`) && rows.some((r) => r.wideClick === 'pdf-5-wide') && rows.some((r) => r.wideClick === 'pdf-9-2-wide') && rows[0].wideClick === 'pdf-tour-wide', `${rows.length} rows`);
const at9 = rows.findIndex((r) => !r.part && /^\/pdf\/meditationbook-9-/.test(r.href));
const under9 = rows.slice(at9 + 1, at9 + 1 + partList.length);
ok('the /pdf/ page lists the parts of volume 9 under its row, each with its own file and counter name', partList.length === 14 && at9 >= 0 && under9.length === 14 && under9.every((r, i) => r.part && r.href === `/pdf/${partList[i].file}` && r.click === `pdf-9-${i + 1}`) && rows[at9].click === 'pdf-9' && rows.filter((r) => r.part).length === 14, `${rows.length} rows, ${under9.length} parts under volume 9`);
const allLink = await pdfPage.$eval('a[data-goatcounter-click="pdf-all"]', (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })).catch(() => null);
ok('the /pdf/ page has a "Download all" link to the zip, and the zip is in the build', allLink?.href === '/pdf/meditationbook-pdfs.zip' && /^Download all \(zip, \d+\.\d MB\)$/.test(allLink.text) && existsSync(join(DIST, 'pdf/meditationbook-pdfs.zip')), JSON.stringify(allLink));
const allWide = await pdfPage.$eval('a[data-goatcounter-click="pdf-all-wide"]', (a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })).catch(() => null);
ok('the /pdf/ page has a second "Download all" link to the zip with wider margins, and that zip is in the build', allWide?.href === '/pdf/wide-margins/meditationbook-pdfs-wide-margins.zip' && /^Download all \(zip, \d+\.\d MB\)$/.test(allWide.text) && existsSync(join(DIST, 'pdf/wide-margins/meditationbook-pdfs-wide-margins.zip')), JSON.stringify(allWide));
const headings = await pdfPage.$$eval('thead th', (ths) => ths.map((t) => t.firstChild.textContent.trim()));
ok('the /pdf/ page has the columns File, Original typesetting and Wider margins, and the "Download all" links sit under the last two headings', headings.join('|') === `File|Original typesetting|Wider margins${existsSync('src/generated/epubs.json') ? '|EPUB' : ''}` && await pdfPage.$eval('thead th:nth-child(2) a.all', (a) => a.dataset.goatcounterClick === 'pdf-all') && await pdfPage.$eval('thead th:nth-child(3) a.all', (a) => a.dataset.goatcounterClick === 'pdf-all-wide'), headings.join('|'));
const tipShown = (pg, id) => pg.$eval(`#${id}`, (b) => getComputedStyle(b).display !== 'none' && b.textContent.trim().length > 10);
const tipsAtRest = (await tipShown(pdfPage, 'tip-original')) || (await tipShown(pdfPage, 'tip-wide'));
await pdfPage.hover('thead th:nth-child(2) .tip'); const tipHoverA = await tipShown(pdfPage, 'tip-original');
await pdfPage.hover('thead th:nth-child(3) .tip'); const tipHoverB = await tipShown(pdfPage, 'tip-wide');
await pdfPage.mouse.move(0, 0);
await pdfPage.focus('thead th:nth-child(2) .tip'); const tipKeyA = await tipShown(pdfPage, 'tip-original');
await pdfPage.focus('thead th:nth-child(3) .tip'); const tipKeyB = await tipShown(pdfPage, 'tip-wide');
ok('each of the two layout headings on /pdf/ shows its tooltip on hover and on keyboard focus, and not before', !tipsAtRest && tipHoverA && tipHoverB && tipKeyA && tipKeyB, [tipsAtRest, tipHoverA, tipHoverB, tipKeyA, tipKeyB].join());
const narrowPdf = await open('/pdf/', { w: 390, h: 800, context: ctx });
const tipFits = [];
for (const n of [2, 3]) { await narrowPdf.focus(`thead th:nth-child(${n}) .tip`); tipFits.push(await narrowPdf.evaluate((n) => { const r = document.querySelector(`thead th:nth-child(${n}) .bubble`).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth + 1; }, n)); }
await narrowPdf.close();
ok('at 390 px each tooltip stays inside the screen', tipFits.every(Boolean), tipFits.join());
const widerHref = await pdfPage.$eval('thead th:nth-child(3) a.tip', (a) => a.getAttribute('href'));
const wider = await open('/pdf/wider-margins/', { w: 390, h: 800, context: ctx });
const shots = await wider.$$eval('[data-wider] img', (is) => Promise.all(is.map((i) => { i.loading = 'eager'; return i.decode().then(() => i.naturalWidth, () => 0); })));
const widerFits = await wider.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
await wider.close();
ok('the heading "Wider margins" goes to /pdf/wider-margins/, and that page shows three pictures with no sideways scroll at 390 px', widerHref === '/pdf/wider-margins/' && shots.length === 3 && shots.every((w) => w > 0) && widerFits, `${widerHref} ${shots.join()} ${widerFits}`);
const fitsAt = async (w, h) => { const q = await open('/pdf/', { w, h, context: ctx }); const r = await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); await q.close(); return r; };
ok('the /pdf/ page has no sideways scroll at 1409 and at 390 px', await fitsAt(1409, 749) && await fitsAt(390, 800));
await pdfPage.close();
const sample = partList[1];
const sectionPage = await open(`/v/9/${sample?.section}/`, { context: ctx });
const sectionLink = await sectionPage.$eval('.lede a[download]', (a) => ({ href: a.getAttribute('href'), text: a.textContent, click: a.dataset.goatcounterClick })).catch(() => null);
ok('an appendix section page has a link to its own PDF in the first line', !!sample && sectionLink?.href === `/pdf/${sample.file}` && sectionLink.text === `PDF, ${sample.pages} pages` && sectionLink.click === 'pdf-9-2', JSON.stringify(sectionLink));
await sectionPage.close();
const secPdfList = existsSync('src/generated/section-pdfs.json') ? JSON.parse(readFileSync('src/generated/section-pdfs.json', 'utf8')) : [];
const p3Entry = secPdfList.find((e) => e.section === 'p3');
const otherSection = await open('/v/4/p3/', { context: ctx });
const otherLink = await otherSection.$eval('.lede a[download]', (a) => ({ href: a.getAttribute('href'), text: a.textContent, click: a.dataset.goatcounterClick })).catch(() => null);
ok('a section page outside volume 9 has a link to its own A4 PDF in the first line', !!p3Entry && otherLink?.href === `/pdf/${p3Entry.file}` && otherLink.text === `PDF, ${p3Entry.pages} ${p3Entry.pages === 1 ? 'page' : 'pages'}` && otherLink.click === 'pdf-s-p3' && existsSync(join(DIST, 'pdf', p3Entry.file)), JSON.stringify(otherLink));
await otherSection.close();

// ---------- the PDF of the guided tour ----------
const tourEntry = pdfList.find((e) => e.tour);
const tourRow = await open('/pdf/', { context: ctx });
const firstRow = await tourRow.$eval('tbody tr:not(.whole)', (r) => ({ part: r.classList.contains('part'), href: r.querySelector('a').getAttribute('href'), text: r.children[0].textContent, pages: r.children[1].textContent, widePages: r.children[2].textContent, click: r.querySelector('a').dataset.goatcounterClick })).catch(() => null);
ok('the /pdf/ page has the guided tour as its first row, with its page counts', !!tourEntry && !firstRow?.part && firstRow?.href === `/pdf/${tourEntry.file}` && firstRow.text === 'Guided tour' && firstRow.pages.startsWith(`${tourEntry.pages} pages · `) && firstRow.widePages.startsWith(`${tourEntry.wide.pages} pages · `) && firstRow.click === 'pdf-tour', JSON.stringify(firstRow));
await tourRow.close();
const tourPage = await open('/tour/', { context: ctx });
const tourLink = await tourPage.$eval('.lede a[download]', (a) => ({ href: a.getAttribute('href'), text: a.textContent, click: a.dataset.goatcounterClick })).catch(() => null);
ok('the tour page has a link to its PDF in the first line', !!tourEntry && tourLink?.href === `/pdf/${tourEntry.file}` && tourLink.text === `PDF, ${tourEntry.pages} pages` && tourLink.click === 'pdf-tour', JSON.stringify(tourLink));
await tourPage.close();

// epubs (begin)
if (!existsSync('src/generated/epubs.json')) ok('this build has no src/generated/epubs.json, so the EPUB checks do not run', true);
else {
  const list = JSON.parse(readFileSync('src/generated/epubs.json', 'utf8'));
  const nameOf = (e) => (e.book ? 'epub-book' : e.tour ? 'epub-tour' : e.part ? `epub-${e.volume}-${e.part}` : `epub-${e.volume}`);
  const wanted = list.map((e) => `/epub/${e.file} ${nameOf(e)} true`);
  const ZIP = '/epub/meditationbook-epubs.zip';
  const page = await open('/pdf/', { context: ctx });
  const links = await page.$$eval('tbody a[href^="/epub/"]', (a) => a.map((x) => `${x.getAttribute('href')} ${x.dataset.goatcounterClick} ${x.hasAttribute('download')}`));
  ok('/pdf/ has one EPUB link for each entry of epubs.json, with its file, download and counter name', list.length > 0 && links.length === wanted.length && [...links].sort().join() === [...wanted].sort().join(), `${links.length} links, ${wanted.length} entries, missing: ${wanted.filter((w) => !links.includes(w)).slice(0, 3).join(', ')}`);
  const whole = await page.$eval('tbody tr', (r) => ({ cells: [...r.children].map((c) => c.textContent.trim()), links: [...r.querySelectorAll('a')].map((a) => a.dataset.goatcounterClick) }));
  ok('the first row of /pdf/ is the whole book, with an EPUB link and no PDF', whole.cells.length === 4 && whole.cells[0] === 'The whole book' && whole.cells[1] === '' && whole.cells[2] === '' && whole.cells[3].startsWith('EPUB') && whole.links.join() === 'epub-book', JSON.stringify(whole));
  const all = await page.$eval('thead th:nth-child(4)', (th) => { const a = th.querySelector('a[data-goatcounter-click="epub-all"]'); return { head: th.firstChild.textContent.trim(), href: a?.getAttribute('href'), download: a?.hasAttribute('download'), text: a?.textContent.trim() }; }).catch(() => null);
  ok('the EPUB column has a "Download all" button for the zip', all?.head === 'EPUB' && all.href === ZIP && all.download && /^Download all \(zip, \d+\.\d MB\)$/.test(all.text), JSON.stringify(all));
  const dead = [];
  for (const href of [...list.map((e) => `/epub/${e.file}`), ZIP]) if ((await fetch(base + href)).status !== 200) dead.push(href);
  ok('each EPUB file and the zip are in the build and answer 200', !dead.length, dead.slice(0, 3).join(', '));
  await page.close();
  const firstLine = async (route) => {
    const p = await open(route, { context: ctx });
    const found = await p.$$eval('.lede a[href^="/epub/"]', (a) => a.map((x) => `${x.getAttribute('href')} ${x.dataset.goatcounterClick} ${x.hasAttribute('download')} ${x.textContent} ${x.previousSibling?.textContent === ' · ' && !!x.previousElementSibling?.matches('a[href^="/pdf/"]')}`));
    await p.close();
    return found.join();
  };
  const line = (e) => (e ? `/epub/${e.file} ${nameOf(e)} true EPUB true` : '');
  const linked = [
    ['/tour/', list.find((e) => e.tour)],
    ...routes.filter((r) => /^\/v\/\d+\/$/.test(r)).map((r) => [r, list.find((e) => e.volume === Number(r.split('/')[2]) && !e.part)]),
    ...list.filter((e) => e.part).map((e) => [`/v/9/${e.section}/`, e]),
    ['/v/4/p3/', undefined],
  ];
  const wrong = [];
  for (const [route, e] of linked) { const got = await firstLine(route); if (got !== line(e)) wrong.push(`${route}: ${got || 'no link'}`); }
  ok('the tour page, each volume page and each appendix page of volume 9 link to their EPUB after the PDF, and a normal section page has no EPUB link', linked.filter(([, e]) => e).length >= 24 && !wrong.length, `${linked.length} pages, ${wrong.slice(0, 3).join(' | ')}`);
  const narrow = await open('/pdf/', { w: 390, h: 844, touch: true, context: ctx });
  const over = await narrow.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok('/pdf/ with the EPUB column has no sideways scroll at 390 px', over <= 0, `${over}`);
  await narrow.close();
}
// epubs (end)

// ---------- sync code: two browsers, one set of ticks ----------
const inStep = (p) => p.waitForFunction(() => document.querySelector('[data-sync-said]').textContent === 'Synced.', { timeout: 5000 }).then(() => true, () => false);
const pressed = (p, id) => p.$eval(`[data-id="${id}"] .tick`, (t) => t.getAttribute('aria-pressed') === 'true');
const one = await open('/v/4/', { context: await browser.createBrowserContext() });
await (await front(one)).click('[data-id="p3"] .tick');
const saveLabel = (p) => p.$eval('[data-sync-open]', (b) => b.textContent);
const labelBefore = await saveLabel(one);
const tickBefore = await one.evaluate(() => getComputedStyle(document.querySelector('[data-tick]')).display);
await one.click('[data-open=progress]');
await one.click('[data-sync-make]');
const made = await inStep(one);
const saveState = (p) => p.evaluate(() => { const shown = (s) => getComputedStyle(document.querySelector(s)).display !== 'none'; return { button: shown('.tools [data-sync-open]'), tick: shown('[data-tick]'), count: document.querySelector('.tools [data-open=progress]').textContent, label: document.querySelector('[data-sync-open]').textContent, tip: document.querySelector('[data-read-button]').getAttribute('data-tip'), title: !!document.querySelector('.tools [title]') }; });
const afterMake = await saveState(one);
ok('the header says "Save your progress" and has no tick. After the reader makes a code, the button is gone and the count has the tick', labelBefore === 'Save your progress' && tickBefore === 'none' && made && !afterMake.button && afterMake.tick && /^\d+ of \d+ read✓$/.test(afterMake.count) && afterMake.tip === 'Progress saved' && !afterMake.title, `${labelBefore} ${tickBefore} / ${JSON.stringify(afterMake)}`);
const syncCode = await one.$eval('[data-sync-shown]', (e) => e.textContent);
ok('a reader makes a sync code of 16 characters', made && /^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/.test(syncCode));
const [[syncFile, syncRecord]] = [...kept.map];
ok('the store holds a hash, the ticks and the stars, and not the code', kept.map.size === 1 && /^sync\/[0-9a-f]{64}\.json$/.test(syncFile) && !(syncFile + syncRecord).includes(syncCode.replaceAll('-', '')) && Object.keys(JSON.parse(syncRecord)).join() === 'read,unread,star,unstar', syncFile.slice(0, 18));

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
ok('a code that the site does not know finds nothing and says so', (await three.$eval('[data-sync-said]', (s) => s.textContent)).startsWith('Nothing’s stored under that code') && kept.map.size === 1 && await three.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1 ?? '{}').code));
const byLink = await open(`/#sync=${syncCode.replaceAll('-', '')}`, { context: await browser.createBrowserContext() });
await front(byLink);
const asked = await byLink.evaluate(() => ({ hash: location.hash, joined: !!JSON.parse(localStorage.mfcstcm_sync_v1 ?? '{}').code, filled: document.querySelector('[data-sync-code]').value, said: document.querySelector('[data-sync-said]').textContent }));
ok('a link with the code fills the box and waits for the reader, and leaves no code in the address', asked.hash === '' && !asked.joined && asked.filled === syncCode && asked.said.startsWith('This link has a sync code in it'), asked.said.slice(0, 30));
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
await one.waitForFunction(() => document.querySelector('[data-sync-said]').textContent.startsWith('The site’s copy is gone'), { timeout: 5000 }).catch(() => {});
await one.keyboard.press('Escape');
ok('"Delete the copy on the site" empties the store, and the ticks stay in the browser', kept.map.size === 0 && await pressed(one, 'p4') && await one.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code));
await (await front(two)).reload({ waitUntil: 'load' });
await two.waitForFunction(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code, { timeout: 5000 }).catch(() => {});
ok('the other browser then stops sync and keeps its ticks', kept.map.size === 0 && await pressed(two, 'p4') && await two.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code));
const afterStop = [await saveState(one), await saveState(two)];
ok('the header then says "Save your progress" again in both browsers, and the tick is gone', afterStop.every((s) => s.label === 'Save your progress' && s.button && !s.tick && s.tip === null), JSON.stringify(afterStop));
// A browser with a code shows the tick before the first sync answers. A sync that fails must not show it: the button comes back and says so.
// Not open(): this test stops a request on purpose, and that must not count as a script error of the site.
const failedSync = await (await browser.createBrowserContext()).newPage();
await failedSync.setViewport({ width: 1409, height: 749 });
await failedSync.evaluateOnNewDocument(() => { if (!localStorage.getItem('mfcstcm_sync_v1')) localStorage.setItem('mfcstcm_sync_v1', JSON.stringify({ code: 'ABCDEFGHJKMNPQRS', unread: {} })); });
await failedSync.setRequestInterception(true);
let heldSync = null;
failedSync.on('request', (r) => { if (r.url().includes('/api/sync')) heldSync ??= r; else r.continue(); });
await failedSync.goto(`${base}/v/4/`, { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 80 && !heldSync; i++) await wait(100);
const whileWaiting = await saveState(failedSync);
await heldSync?.abort();
await failedSync.waitForFunction(() => document.querySelector('[data-sync-open]').textContent === 'Not saved yet', { timeout: 8000 }).catch(() => {});
const afterFail = await saveState(failedSync);
ok('a browser with a code shows the tick while the first sync is on its way, and after a sync that fails it shows "Not saved yet" and no tick', !!heldSync && whileWaiting.tick && !whileWaiting.button && afterFail.label === 'Not saved yet' && afterFail.button && !afterFail.tick && afterFail.tip === null, `${JSON.stringify(whileWaiting)} ${JSON.stringify(afterFail)}`);
ok('the script in the head of each page sets the tick before the first paint', /mfcstcm_sync_v1'\)\)\.code\) document\.documentElement\.setAttribute\('data-saved'/.test(readFileSync(join(DIST, 'index.html'), 'utf8').split('</head>')[0]));
const narrow = await open('/', { w: 320, h: 640, touch: true, context: await browser.createBrowserContext() });
const fits = await narrow.evaluate(() => { const b = document.querySelector('[data-sync-open]').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, shown: b.width > 0 && b.left >= 0 && b.right <= innerWidth }; });
ok('"Save your progress" shows on the home page of a 320 px phone with no sideways scroll', fits.over <= 0 && fits.shown, `over ${fits.over}`);

for (const [from, to] of [['/#95', '/v/4/preliminary-auxiliary-practices/'], ['/#do-less', '/v/9/appendix-2-preliminary-auxiliary-practices-full/'], ['/v/3/p2/', '/v/4/p2/']]) {
  const p = await open(from, { context: ctx });
  await p.waitForFunction((t) => location.pathname === t, { timeout: 3000 }, to).catch(() => {});
  ok(`old address ${from} reaches its section`, new URL(p.url()).pathname === to);
  await p.close();
}

// ---------- reader settings: colours, size, font, width ----------
const RGB = { light: 'rgb(255, 255, 248)', dark: 'rgb(22, 22, 19)' };
const fresh = () => browser.createBrowserContext();
const pick = async (p, row, v) => { await p.click(`[data-look=${row}] [data-v=${v}]`); };
const openLook = async (p) => { await (await front(p)).click('[data-open=look]'); await p.waitForSelector('#look[open]'); };
const bgOf = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
const metas = (p) => p.$$eval('meta[name=theme-color]', (m) => m.map((x) => x.content).join());

const lk = await fresh();
const atBody = (p) => p.evaluateOnNewDocument(() => { new MutationObserver((_, o) => { if (document.body) { window.atBody = document.documentElement.dataset.theme ?? ''; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
const dev = await open(null, { context: lk });
await atBody(dev);
await dev.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await dev.goto(`${base}/v/4/p3/`, { waitUntil: 'load' });
ok('with no choice, Auto shows the light colours on a light device', await bgOf(dev) === RGB.light && await dev.evaluate(() => !document.documentElement.dataset.theme));
await openLook(dev);
await pick(dev, 'theme', 'dark');
ok('Dark sets the dark colours and the page colour scheme, and both theme-colour metas', await bgOf(dev) === RGB.dark && await dev.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.documentElement).colorScheme === 'dark') && await metas(dev) === '#161613,#161613', await metas(dev));
await dev.keyboard.press('Escape');
await dev.reload({ waitUntil: 'load' });
ok('a forced theme survives a reload, and is set before the body is drawn', await bgOf(dev) === RGB.dark && await dev.evaluate(() => JSON.parse(localStorage.mfcstcm_look_v1).theme === 'dark') && await dev.evaluate(() => window.atBody === 'dark'), await dev.evaluate(() => window.atBody));
await dev.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await openLook(dev);
await pick(dev, 'theme', 'light');
ok('Light overrides a dark device', await bgOf(dev) === RGB.light && await metas(dev) === '#fffff8,#fffff8');
await pick(dev, 'theme', 'auto');
ok('Auto follows the dark device again, and the metas go back to one for each scheme', await bgOf(dev) === RGB.dark && await dev.evaluate(() => !document.documentElement.dataset.theme) && await metas(dev) === '#fffff8,#161613', await metas(dev));
await dev.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
ok('Auto follows the device when it changes to light', await bgOf(dev) === RGB.light);
await dev.keyboard.press('Escape');
ok('the box closes with Escape, and with a click outside it', !(await dev.$('#look[open]')) && await (async () => { await openLook(dev); await dev.mouse.click(300, 600); return !(await dev.$('#look[open]')); })());
const radio = async (p) => { await openLook(p); await p.focus('[data-look=size] [aria-checked=true]'); await p.keyboard.press('ArrowRight'); const r = await p.evaluate(() => document.querySelector('[data-look=size] [aria-checked=true]').dataset.v); await p.keyboard.press('Escape'); return r; };
ok('arrow keys move through a row of the box and save the choice', await radio(dev) === 'l' && await dev.evaluate(() => JSON.parse(localStorage.mfcstcm_look_v1).size === 'l'));

const reading = (p) => p.evaluate(() => { const pr = document.querySelector('.prose'); const g = (e) => getComputedStyle(e); return { size: Math.round(parseFloat(g(pr).fontSize) * 100) / 100, sans: /Helvetica|apple-system/i.test(g(document.querySelector('.page')).fontFamily), width: Math.round(document.querySelector('.page').getBoundingClientRect().width), end: Math.round(document.querySelector('.end').getBoundingClientRect().width) }; });
const homeLook = (p) => p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)].join('x'); }; const g = (s) => getComputedStyle(document.querySelector(s)); return [g('body').fontSize, g('body').fontFamily, g('.name').fontSize, g('h1').fontSize, g('.begin li').fontSize, r('.front'), r('.strip'), r('.bar')].join('|'); });
const pageSet = await fresh();
const rd = await open('/v/4/p3/', { context: pageSet });
const hm = await open('/', { context: pageSet });
const [r0, h0] = [await reading(rd), await homeLook(hm)];
ok('Medium, 18 px, Serif is the reading text as it was', r0.size === 18.08 && !r0.sans && r0.width === 720, JSON.stringify(r0));
await openLook(rd);
const sizes = {};
for (const v of ['s', 'm', 'l', 'xl']) { await pick(rd, 'size', v); sizes[v] = (await reading(rd)).size; }
ok('Size S, M, L and XL set the reading text to 16, 18, 20 and 23 px', Math.round(sizes.s) === 16 && Math.round(sizes.m) === 18 && Math.round(sizes.l) === 20 && Math.round(sizes.xl) === 23, JSON.stringify(sizes));
await pick(rd, 'font', 'sans');
await pick(rd, 'width', 'wide');
const r1 = await reading(rd);
ok('Sans and Wide change the font and the width of the reading text', r1.sans && r1.width > r0.width + 150 && r1.end === r1.width, JSON.stringify(r1));
await pick(rd, 'width', 'narrow');
ok('Narrow makes the column narrower', (await reading(rd)).width < r0.width - 80);
await rd.keyboard.press('Escape');
const st = await open('/start/', { context: pageSet });
ok('the quick start guide takes the same size, font and width', await st.evaluate(() => Math.round(parseFloat(getComputedStyle(document.querySelector('.prose')).fontSize)) === 23 && /Helvetica|apple-system/i.test(getComputedStyle(document.querySelector('.page')).fontFamily)));
await hm.reload({ waitUntil: 'load' });
ok('the home page keeps its size, font, width and layout', await homeLook(hm) === h0, await homeLook(hm));
await openLook(hm);
await pick(hm, 'theme', 'dark');
const hv = await hm.evaluate(() => document.querySelector('.vol:last-child') && Math.round(Math.max(...[...document.querySelectorAll('.vol')].map((x) => x.getBoundingClientRect().bottom))));
ok('the home page changes colour and still shows nine volumes at 1409 x 749', await bgOf(hm) === RGB.dark && hv <= 749, `${hv}`);
const darkPanel = (p) => p.evaluate(() => { const rgb = (c) => (c.startsWith('rgb(') ? c.match(/\d+/g).map(Number) : [999, 999, 999]); const bg = rgb(getComputedStyle(document.querySelector('.begin')).backgroundColor), page = rgb(getComputedStyle(document.body).backgroundColor); return page[0] < 60 && bg.every((v, k) => v - page[k] >= 4 && v - page[k] <= 30); });
ok('the panel of the right column is a little lighter than the page in the dark colours', await darkPanel(hm));
const sysDark = await open('', { context: await fresh() });
await sysDark.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await sysDark.goto(base + '/', { waitUntil: 'load' });
ok('and the same when the dark colours come from the setting of the computer', await bgOf(sysDark) === RGB.dark && await darkPanel(sysDark));
await sysDark.close();
await hm.keyboard.press('Escape');
const nar = await open('/v/4/p3/', { w: 390, h: 844, touch: true, context: pageSet });
await openLook(nar);
ok('the Width row is hidden on a phone, and the box fits the screen', await nar.evaluate(() => { const r = document.querySelector('#look').getBoundingClientRect(); return getComputedStyle(document.querySelector('[data-look=width]')).display === 'none' && r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }));
ok('the header buttons, with Aa, fit a section page at 390 px', await nar.evaluate(() => [...document.querySelectorAll('.tools button')].filter((b) => b.getClientRects().length).every((b) => b.getBoundingClientRect().right <= innerWidth)));

// ---------- Continue reading ----------
const resumeOf = (p) => p.evaluate(() => { const r = document.querySelector('[data-resume]'); const b = r.getBoundingClientRect(); return { hidden: r.hidden, href: r.hidden ? '' : new URL(r.href).pathname, title: r.querySelector('b').textContent, meta: r.querySelector('span:last-child').textContent, top: Math.round(b.top), bottom: Math.round(b.bottom) }; });
const seed = async (p, { ticks = {}, place } = {}) => {
  await p.evaluate((t, pl) => { localStorage.setItem('mfcstcm_read_v1', JSON.stringify(t)); if (pl) localStorage.setItem('mfcstcm_place_v1', JSON.stringify(pl)); else localStorage.removeItem('mfcstcm_place_v1'); }, Object.fromEntries(Object.entries(ticks).map(([id, readAt]) => [id, { readAt }])), place);
  await p.reload({ waitUntil: 'load' });
};
const cx = await fresh();
const hc = await open('/', { context: cx });
const secs = await hc.$$eval('.strip a[data-id]:not([data-part])', (a) => a.map((x) => ({ id: x.dataset.id, href: new URL(x.href).pathname, title: JSON.parse(x.dataset.card).title, meta: JSON.parse(x.dataset.card).meta })));
const [s10, s11, s12, s20, s21, s22] = [10, 11, 12, 20, 21, 22].map((i) => secs[i]);
ok('Continue reading shows nothing with no place and no ticks', (await resumeOf(hc)).hidden);
await seed(hc, { ticks: { [s10.id]: '2026-12-02T10:00:00Z', [s11.id]: '2026-12-01T10:00:00Z' } });
const byTick = await resumeOf(hc);
ok('with ticks and no place, it is the next unread section after the newest tick', byTick.href === s12.href && byTick.title === s12.title && byTick.meta === s12.meta, `${byTick.href} wants ${s12.href}`);
await seed(hc, { place: { id: s20.id, at: 0.4, time: '2026-12-03T10:00:00Z' }, ticks: { [s10.id]: '2026-12-02T10:00:00Z' } });
const byPlace = await resumeOf(hc);
ok('the place is the last section that the reader opened, when it is not ticked', byPlace.href === s20.href && byPlace.title === s20.title && byPlace.meta === s20.meta, byPlace.href);
await seed(hc, { place: { id: s20.id, at: 0.4, time: '2026-12-03T10:00:00Z' }, ticks: { [s20.id]: '2026-12-03T11:00:00Z', [s21.id]: '2026-12-01T10:00:00Z' } });
ok('when that section is ticked, it is the next unread section after it', (await resumeOf(hc)).href === s22.href, (await resumeOf(hc)).href);
await seed(hc, { place: { id: 'no-such-section', at: 0.4, time: '2026-12-03T10:00:00Z' }, ticks: { [s10.id]: '2026-12-02T10:00:00Z' } });
ok('a place that is not on the page falls back to the tick rule', (await resumeOf(hc)).href === s11.href);
const colours = await hc.evaluate((id) => { const bar = document.querySelector(`.strip a[data-id="${id}"]`); const r = document.querySelector('[data-resume]'); return { bar: getComputedStyle(bar).backgroundColor, link: getComputedStyle(r.querySelector('span'), '::before').backgroundColor, to: r.dataset.to }; }, s11.id);
ok('the link carries the colour of the state of its section', colours.bar === colours.link && !!colours.to, JSON.stringify(colours));
await seed(hc, { place: { id: s20.id, at: 0.4, time: '2026-12-03T10:00:00Z' } });
const wideR = await resumeOf(hc);
ok('Continue reading is in view at 1409 x 749 with no scroll, and the nine volumes still are', !wideR.hidden && wideR.top >= 0 && wideR.bottom <= 749 && await hc.$$eval('.vol', (v) => Math.max(...v.map((x) => x.getBoundingClientRect().bottom)) <= 749), `${wideR.top}-${wideR.bottom}`);
const doorsEnd = await hc.$$eval('.begin .doors li', (a) => Math.max(...a.map((x) => Math.round(x.getBoundingClientRect().bottom))));
ok('with Continue reading, each row under the tour is still in view at 1409 x 749', doorsEnd > 0 && doorsEnd <= 749, `${doorsEnd}`);
// Under the tour the panel has three rows of doors and one line of news. Above 700 px the header has the links to the PDFs, the stars and the highlights, and the foot has the glossary, so the panel has none of the four.
const doors = await hc.evaluate(() => {
  const shown = (x) => x.getClientRects().length > 0;
  const css = (s, keys) => { const g = getComputedStyle(document.querySelector(s)); return keys.map((k) => g[k]).join(); };
  const row = ['fontSize', 'fontFamily', 'display', 'borderBottomWidth', 'paddingTop', 'paddingBottom', 'lineHeight'], side = ['fontSize', 'fontFamily', 'color', 'textDecorationLine'];
  const time = document.querySelector('.begin > ol li span').getBoundingClientRect().right, news = document.querySelector('.begin .changes');
  return {
    kids: [...document.querySelector('aside.begin').children].filter(shown).map((x) => (x.matches('[data-resume]') ? 'resume' : x.matches('h2') ? 'h2' : x.matches('ol') ? 'tour' : x.className)).join(),
    rows: [...document.querySelectorAll('.begin .doors li')].map((li) => [...li.querySelectorAll('a')].map((a) => `${a.getAttribute('href')} ${a.textContent}`)),
    row: css('.begin > ol li', row) === css('.begin .doors li', row),
    side: css('.begin > ol li span', side) === css('.begin .doors .roll', side) && css('.begin .doors .roll', side) === css('.begin .changes span', side),
    right: [...document.querySelectorAll('.begin .doors .roll')].map((r) => Math.round(r.getBoundingClientRect().right - time)),
    news: `${news.querySelector('a').getAttribute('href')} ${news.querySelector('a').textContent} | ${news.querySelector('span').textContent}`,
    // The touch area of a die link is padding with the same negative margin. So the text of the link must sit where the time of a tour row sits: the same distance under the top of the name of its row.
    dice: (() => { const top = (n) => { const g = document.createRange(); g.selectNodeContents(n); return g.getClientRects()[0].top; }; const tour = document.querySelector('.begin > ol li'), want = top(tour.querySelector('span')) - top(tour.querySelector('a')); return [...document.querySelectorAll('.begin .doors .roll')].map((r) => ({ h: Math.round(r.getBoundingClientRect().height), off: Math.round((top(r.lastChild) - top(r.closest('li').querySelector('a')) - want) * 10) / 10 })); })(),
    gone: [...document.querySelectorAll('aside.begin a')].filter(shown).map((a) => a.getAttribute('href')).filter((h) => /^\/(starred|highlights|pdf|glossary)\//.test(h)).join(),
    // The line under the title has the date of the version of the book, which is its newest change.
    asOf: (document.querySelector('.title').textContent.match(/as of (\d{1,2}) ([A-Z][a-z]+) \d{4}/) || []).slice(1),
  };
});
ok('at 1409 px the panel is Continue reading, the tour, three rows of doors and one line of news, in that order', doors.kids === 'resume,h2,tour,doors,changes' && doors.rows.length === 3 && /^\/practices\/ \S/.test(doors.rows[0][0]) && doors.rows[0][1] === '/practices/random/ Random practice' && doors.rows[0].length === 2 && doors.rows[1].join('|') === '/contents/ Full table of contents|/random/ Random section' && doors.rows[2].join('|') === '/start/#closely-related-external-resources Reviews and takes by other people', JSON.stringify(doors));
ok('a row of doors has the shape of a tour row, and each die is at the right end, where a tour row has its time', doors.row && doors.side && doors.right.length === 2 && doors.right.every((d) => d === 0), JSON.stringify(doors));
const newsDate = (doors.news.match(/ \| (\d{1,2}) ([A-Z][a-z]{2,3})$/) || []).slice(1);
ok('the line of news is the link "Mark’s latest changes" to his list of changes, with the date of the newest one: the day and the month of the line under the title', /^https:\/\/github\.com\/meditationstuff\/protocol_1\/commits Mark’s latest changes \| \d{1,2} [A-Z][a-z]{2,3}$/.test(doors.news) && doors.asOf.length === 2 && newsDate[0] === doors.asOf[0] && doors.asOf[1].startsWith(newsDate[1]), `${doors.news} / ${doors.asOf.join(' ')}`);
ok('at 1409 px the panel shows no link to the starred list, the highlights, the PDFs or the glossary', doors.gone === '', doors.gone);
ok('a die link under the tour has a touch area of 30 px or more in height, and its text is in line with its row', doors.dice.length === 2 && doors.dice.every((d) => d.h >= 30 && Math.abs(d.off) <= 1), JSON.stringify(doors.dice));
{
  // The reader with the tallest right column: the section with the longest title, and a star and a highlight in the header.
  const longest = secs.reduce((a, b) => (b.title.length > a.title.length ? b : a));
  const wc = await open('/', { context: await fresh() });
  await wc.evaluate(() => {
    localStorage.setItem('mfcstcm_star_v1', JSON.stringify({ star: { p3: '2026-12-01T10:00:00.000Z' }, unstar: {} }));
    localStorage.setItem('mfcstcm_hl_v1', JSON.stringify({ hl: { abcdefghjkmn: { s: 'p3', q: 'a', c: 1, n: '', at: '2026-12-01T10:00:00.000Z', t: '2026-12-01T10:00:00.000Z' } }, gone: {} }));
  });
  await seed(wc, { place: { id: longest.id, at: 0.4, time: '2026-12-03T10:00:00Z' } });
  const worst = await wc.evaluate(() => { const b = document.querySelector('[data-resume] b'); return { lines: Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight)), end: Math.round(Math.max(...[...document.querySelectorAll('.begin .doors li')].map((a) => a.getBoundingClientRect().bottom))), vols: Math.round(Math.max(...[...document.querySelectorAll('.vol')].map((v) => v.getBoundingClientRect().bottom))) }; });
  ok('with the longest title in Continue reading, a star and a highlight, the title is two lines at most and each row under the tour is in view at 1409 x 749', worst.lines >= 1 && worst.lines <= 2 && worst.end > 0 && worst.end <= 749 && worst.vols <= 749, JSON.stringify({ title: longest.title.length, ...worst }));
  await wc.close();
}
const panel = await hc.evaluate(() => { const b = document.querySelector('.begin'), r = b.getBoundingClientRect(), h = getComputedStyle(document.querySelector('[data-resume] span')), t = getComputedStyle(b.querySelector('h2')); const rgb = (c) => (c.startsWith('rgb(') ? c.match(/\d+/g).map(Number) : [-99, -99, -99]), bg = rgb(getComputedStyle(b).backgroundColor), page = rgb(getComputedStyle(document.body).backgroundColor); return { bg: getComputedStyle(b).backgroundColor, page: getComputedStyle(document.body).backgroundColor, near: bg.every((v, k) => page[k] - v >= 4 && page[k] - v <= 30), right: Math.round(r.right), band: Math.round(document.querySelector('.map').getBoundingClientRect().right), apart: Math.round(r.left - document.querySelector('.library').getBoundingClientRect().right), same: ['fontSize', 'fontStyle', 'fontFamily', 'color'].every((k) => h[k] === t[k]) }; });
ok('at 1409 px the right column is a panel in its own shade, apart from the list and in line with the top band, and Continue reading has the heading of the tour', panel.near && panel.right === panel.band && panel.apart >= 20 && panel.same, JSON.stringify(panel));
const hp = await open('/', { w: 390, h: 844, touch: true, context: cx });
const narrowR = await resumeOf(hp);
ok('at 390 px the right column has no shade of its own', await hp.$eval('.begin', (x) => getComputedStyle(x).backgroundColor === 'rgba(0, 0, 0, 0)'));
const phoneLine = await hp.evaluate(() => { const shown = (x) => !!x && x.getClientRects().length > 0; const a = [...document.querySelectorAll('.begin .also a')]; return { links: a.map((x) => `${x.getAttribute('href')} ${x.textContent}`).join(), shown: a.every(shown), lines: new Set(a.map((x) => Math.round(x.getBoundingClientRect().top))).size, header: ['[data-pdfs]', '[data-stars]', '[data-hls]'].filter((s) => shown(document.querySelector(`.tools ${s}`))).join(), news: shown(document.querySelector('.begin .changes')), under: !!(document.querySelector('.begin .doors').compareDocumentPosition(document.querySelector('.begin .also')) & Node.DOCUMENT_POSITION_FOLLOWING), rows: [...document.querySelectorAll('.begin .doors li')].filter(shown).length }; });
ok('at 390 px the header has no link to the PDFs, the stars or the highlights, so the home page has the three in one line under the three rows of doors, and no line of news', /^\/pdf\/ PDFs( and EPUBs)?,\/starred\/ Starred,\/highlights\/ Highlights$/.test(phoneLine.links) && phoneLine.shown && phoneLine.lines === 1 && phoneLine.header === '' && !phoneLine.news && phoneLine.under && phoneLine.rows === 3, JSON.stringify(phoneLine));
// The header and the line under the rows change at the same width, so at each width the home page has one link to the PDFs: never two and never none.
const edge = await open('/', { w: 701, h: 749, context: cx });
const onePdf = () => edge.evaluate(() => { const shown = (x) => !!x && x.getClientRects().length > 0; return [shown(document.querySelector('.tools [data-pdfs]')), shown(document.querySelector('.begin .also a[href="/pdf/"]'))].join(); });
const at701 = await onePdf();
await edge.setViewport({ width: 700, height: 749 });
const at700 = await onePdf();
ok('at 701 px the header has the link to the PDFs and the line under the rows does not show, and at 700 px it is the other way round', at701 === 'true,false' && at700 === 'false,true', `${at701} ${at700}`);
await edge.close();
ok('Continue reading is in view at 390 x 844 with no scroll or sideways scroll', !narrowR.hidden && narrowR.top >= 0 && narrowR.bottom <= 844 && await hp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${narrowR.top}-${narrowR.bottom}`);
await hp.close();

const away = await open('/v/4/p3/', { context: cx });
await seed(away, {});
const fraction = (p) => p.evaluate(() => Math.round(scrollY / (document.documentElement.scrollHeight - innerHeight) * 100) / 100);
await away.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.5));
await wait(700);
const stored = await away.evaluate(() => JSON.parse(localStorage.mfcstcm_place_v1));
ok('a section page stores its place as a fraction of the scroll, and the time', stored.id === 'p3' && Math.abs(stored.at - 0.5) < 0.02 && !Number.isNaN(Date.parse(stored.time)), JSON.stringify(stored));
await away.goto(`${base}/`, { waitUntil: 'load' });
await Promise.all([away.waitForNavigation(), away.click('[data-resume]')]);
await away.waitForFunction(() => scrollY > 100, { timeout: 3000 }).catch(() => {});
await wait(300);
ok('Continue reading opens the section at the stored place', away.url().endsWith('/v/4/p3/') && Math.abs(await fraction(away) - 0.5) < 0.03, `${await fraction(away)}`);
await away.evaluate(() => { localStorage.mfcstcm_look_v1 = JSON.stringify({ size: 'xl', font: 'sans', width: 'narrow' }); });
await away.goto(`${base}/`, { waitUntil: 'load' });
await Promise.all([away.waitForNavigation(), away.click('[data-resume]')]);
await away.waitForFunction(() => scrollY > 100, { timeout: 3000 }).catch(() => {});
await wait(300);
ok('the place survives a change of text size', Math.abs(await fraction(away) - 0.5) < 0.03, `${await fraction(away)}`);
await away.evaluate(() => localStorage.removeItem('mfcstcm_look_v1'));
await away.goto(`${base}/v/4/p3/`, { waitUntil: 'load' });
await wait(500);
ok('a plain visit to the section does not jump to the place', await away.evaluate(() => scrollY) < 5);
await away.evaluate(() => sessionStorage.setItem('mfcstcm_resume', '1'));
await away.goto(`${base}/v/4/p3/#nowhere`, { waitUntil: 'load' });
await wait(500);
ok('an address with a # part keeps its own place', await away.evaluate(() => scrollY) < 5);

// ---------- arrow keys: next and previous ----------
const keys = await open('/v/4/p3/', { context: await fresh() });
const nextTo = await keys.$eval('.end .next', (a) => new URL(a.href).pathname);
const prevTo = await keys.$eval('.end .prev', (a) => new URL(a.href).pathname);
const stays = async (p, press) => { const url = p.url(); await press(); await wait(400); return p.url() === url; };
ok('Next and Previous show the keys that work, and a phone does not show them', await keys.$eval('.next kbd', (k) => k.textContent) === '→' && await keys.$eval('.prev kbd', (k) => k.textContent) === '←' && await keys.$eval('.next kbd', (k) => getComputedStyle(k).display !== 'none'));
ok('a Shift or Alt arrow does nothing', await stays(keys, async () => { await keys.keyboard.down('Shift'); await keys.keyboard.press('ArrowRight'); await keys.keyboard.up('Shift'); await keys.keyboard.down('Alt'); await keys.keyboard.press('ArrowLeft'); await keys.keyboard.up('Alt'); }));
await openLook(keys);
ok('an arrow does nothing while the Aa box is open, even with the focus on the page behind', await stays(keys, async () => { await keys.keyboard.press('ArrowRight'); await keys.keyboard.press('ArrowLeft'); }));
await keys.keyboard.press('Escape');
await keys.keyboard.press('/');
await keys.waitForSelector('#search[open]');
ok('an arrow does nothing while search is open or the reader types in it', await stays(keys, async () => { await keys.keyboard.type('ab'); await keys.keyboard.press('ArrowLeft'); await keys.keyboard.press('ArrowRight'); }));
await keys.keyboard.press('Escape');
await Promise.all([keys.waitForNavigation(), keys.keyboard.press('ArrowRight')]);
ok('Right Arrow goes to Next', new URL(keys.url()).pathname === nextTo, keys.url().replace(base, ''));
await Promise.all([keys.waitForNavigation(), keys.keyboard.press('ArrowLeft')]);
ok('Left Arrow goes to Previous', new URL(keys.url()).pathname === '/v/4/p3/' && prevTo !== '/v/4/p3/', keys.url().replace(base, ''));
const filt = await open('/v/9/appendix-2-preliminary-auxiliary-practices-full/', { context: await fresh() });
await filt.focus('[data-filter]');
ok('an arrow does nothing while the reader types in the filter box', await stays(filt, async () => { await filt.keyboard.type('br'); await filt.keyboard.press('ArrowRight'); await filt.keyboard.press('ArrowLeft'); }));
const touchKeys = await open('/v/4/p3/', { w: 390, h: 844, touch: true, context: await fresh() });
ok('a phone hides the key hints', await touchKeys.$eval('.next kbd', (k) => getComputedStyle(k).display === 'none'));

// ---------- stars (begin) ----------
const STAR_KEY = 'mfcstcm_star_v1';
const starsOf = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"star":{},"unstar":{}}'), STAR_KEY);
const starOn = (p, id) => p.$eval(`[data-id="${id}"] .star`, (b) => b.getAttribute('aria-pressed') === 'true');
const headLink = (p) => p.$eval('[data-stars]', (a) => ({ shown: getComputedStyle(a).display !== 'none', text: a.textContent.trim() }));
const seedStars = async (p, ids) => {
  await p.evaluateOnNewDocument((k, list) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ star: Object.fromEntries(list.map((id, i) => [id, `2026-12-0${i + 1}T10:00:00.000Z`])), unstar: {} })); }, STAR_KEY, ids);
};
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const sx = await fresh();
const sp = await open('/v/4/p3/', { context: sx });
await sp.evaluateOnNewDocument(() => { new MutationObserver((_, o) => { if (document.body) { window.starAtBody = document.documentElement.hasAttribute('data-starred'); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
ok('with no stars the header has no Starred link, and the section page offers "☆ Star" beside "Mark as read"', !(await headLink(sp)).shown && await sp.$eval('.end [data-star]', (b) => b.textContent === '☆ Star' && b.getAttribute('aria-pressed') === 'false' && b.dataset.star === 'p3' && b.previousElementSibling.dataset.mark === 'p3'));
await (await front(sp)).click('.end [data-star]');
const afterStar = await starsOf(sp);
ok('a click on the star button on a section page stores the star under mfcstcm_star_v1, and the button says "★ Starred"', ISO.test(afterStar.star.p3) && Object.keys(afterStar.unstar).length === 0 && await sp.$eval('.end [data-star]', (b) => b.textContent === '★ Starred' && b.getAttribute('aria-pressed') === 'true'));
ok('the header then shows "★ 1"', (await headLink(sp)).shown && (await headLink(sp)).text === '★ 1', JSON.stringify(await headLink(sp)));
await sp.reload({ waitUntil: 'load' });
ok('after a reload the section is still starred, and the header link is there before the body is drawn', await sp.$eval('.end [data-star]', (b) => b.textContent === '★ Starred') && await sp.evaluate(() => window.starAtBody === true));
await (await front(sp)).click('.end [data-star]');
const afterUn = await starsOf(sp);
ok('a second click removes the star, notes the time of the un-star, and hides the header link again', !afterUn.star.p3 && ISO.test(afterUn.unstar.p3) && !(await headLink(sp)).shown);

const sv = await open('/v/4/', { context: sx });
const before = await sv.$eval('[data-id="p4"] .min', (m) => Math.round(m.getBoundingClientRect().left));
ok('a row has a star button with the label "Star: <title>", off at first', await sv.$eval('[data-id="p4"] .star', (b) => b.type === 'button' && /^Star: \S/.test(b.getAttribute('aria-label')) && b.getAttribute('aria-pressed') === 'false'));
await (await front(sv)).focus('[data-id="p4"] .star');
await sv.keyboard.press('Enter');
const rowStars = await starsOf(sv);
ok('the star of a row works with the keyboard, is saved, and the row says so', !!rowStars.star.p4 && await starOn(sv, 'p4') && await sv.$eval('[data-id="p4"]', (r) => r.classList.contains('is-starred')));
const rowGeo = await sv.evaluate(() => { const r = document.querySelector('[data-id="p4"]'); const b = r.querySelector('.star').getBoundingClientRect(); return { minLeft: Math.round(r.querySelector('.min').getBoundingClientRect().left), inside: b.right <= r.getBoundingClientRect().right + 0.5, op: getComputedStyle(r.querySelector('.star')).opacity }; });
ok('a star on a row does not move the other columns and stays in the row', rowGeo.minLeft === before && rowGeo.inside && rowGeo.op === '1', JSON.stringify(rowGeo));
await sv.reload({ waitUntil: 'load' });
ok('a starred row is still starred after a reload', await starOn(sv, 'p4'));
const vTouch = await open('/v/4/', { w: 390, h: 844, touch: true, context: sx });
ok('on a touch screen the star of an unstarred row is visible, and a starred row is solid', await vTouch.evaluate(() => { const o = (id) => +getComputedStyle(document.querySelector(`[data-id="${id}"] .star`)).opacity; return o('p5') > 0.3 && o('p4') === 1; }));
await vTouch.close();

const sh = await open('/', { context: sx });
await sh.evaluate((k, id) => localStorage.setItem(k, JSON.stringify({ star: { p4: '2026-12-01T10:00:00.000Z', [id]: '2026-12-01T10:00:00.000Z' }, unstar: {} })), STAR_KEY, split.id);
await sh.reload({ waitUntil: 'load' });
const marks = await sh.evaluate((id) => {
  const after = (e) => getComputedStyle(e, '::after').content;
  const pieces = [...document.querySelectorAll(`.strip a[data-id="${CSS.escape(id)}"]`)];
  return { first: after(pieces[0]), part: after(pieces.find((x) => x.hasAttribute('data-part'))), plain: after(document.querySelector('.strip a[data-id="p5"]')), p4: after(document.querySelector('.strip a[data-id="p4"]')) };
}, split.id);
ok('a starred section has a ★ on its first bar piece, and not on its second piece or on an unstarred piece', marks.first === '"★"' && marks.p4 === '"★"' && marks.part === 'none' && marks.plain === 'none', JSON.stringify(marks));
const seen = [];
for (const scheme of ['light', 'dark']) {
  await sh.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  for (const read of [false, true]) {
    await sh.evaluate((r) => { localStorage.setItem('mfcstcm_read_v1', JSON.stringify(r ? { p4: { readAt: new Date().toISOString() } } : {})); }, read);
    await sh.reload({ waitUntil: 'load' });
    const m = await sh.$eval('.strip a[data-id="p4"]', (e) => { const c = getComputedStyle(e, '::after'); return { colour: c.color, shadow: c.textShadow, bg: getComputedStyle(e).backgroundColor, bgpage: getComputedStyle(document.body).backgroundColor }; });
    seen.push(m.colour !== m.bg && m.shadow.includes(m.bgpage) && m.colour !== m.bgpage);
  }
}
ok('the ★ on a bar is ink with an outline in the page colour, in light and dark and on a pale and a full piece', seen.length === 4 && seen.every(Boolean), seen.join());
await sh.evaluate(() => localStorage.removeItem('mfcstcm_read_v1'));
await sh.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await sh.reload({ waitUntil: 'load' });
ok('at 1409 px the home page shows no line with Starred and Highlights under the tour: the header has both links for a reader with a star or a highlight', await sh.$eval('.begin .also', (p) => p.getClientRects().length === 0 && p.querySelector('a[href="/starred/"]')?.textContent === 'Starred' && p.querySelector('a[href="/highlights/"]')?.textContent === 'Highlights'));

const order = await sh.evaluate(() => {
  const vols = [...document.querySelectorAll('.vol[data-vol]')].sort((a, b) => +a.dataset.vol - +b.dataset.vol);
  const ids = (v) => [...v.querySelectorAll('.strip a:not([data-part])')].map((a) => a.dataset.id);
  return { lo: ids(vols[0])[0], hi: ids(vols.at(-1)).at(-1) };
});
const ox = await fresh();
const stp = await open(null, { context: ox });
await seedStars(stp, [order.hi, 'p3', order.lo]);
await stp.goto(`${base}/starred/`, { waitUntil: 'load' });
const listed = await stp.evaluate(() => ({ ids: [...document.querySelectorAll('.row.is-starred')].map((r) => r.dataset.id), shown: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length, groups: [...document.querySelectorAll('.group')].filter((g) => g.getClientRects().length).length, none: document.querySelector('.none-yet').hidden, title: document.title, h1: document.querySelector('h1').textContent }));
ok('/starred/ shows the stars in book order, under their volumes, and no other row', listed.ids.join() === [order.lo, 'p3', order.hi].join() && listed.shown === 3 && listed.groups === 3 && listed.none && listed.h1 === 'Starred' && /^Starred/.test(listed.title), JSON.stringify(listed));
ok('the header link shows "★ 3" on that page', (await headLink(stp)).text === '★ 3');
ok('the Starred page is not in the search index', !readFileSync(join(DIST, 'starred/index.html'), 'utf8').includes('data-pagefind-body'));
await (await front(stp)).click('[data-id="p3"] .star');
const left2 = await stp.evaluate(() => [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.dataset.id));
ok('un-starring a row on the Starred page removes it from view, and its volume if that was the last', left2.join() === [order.lo, order.hi].join() && (await stp.evaluate(() => [...document.querySelectorAll('.group')].filter((g) => g.getClientRects().length).length)) === 2 && (await starsOf(stp)).unstar.p3 !== undefined);
for (const id of [order.lo, order.hi]) await stp.click(`[data-id="${id}"] .star`);
const empty = await stp.evaluate(() => ({ text: document.querySelector('.none-yet').textContent, shown: !document.querySelector('.none-yet').hidden, rows: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length }));
ok('with no stars the page shows the one line "Nothing starred yet. Hit ☆ on a section and it’ll show up here." and no row', empty.shown && empty.rows === 0 && empty.text === 'Nothing starred yet. Hit ☆ on a section and it’ll show up here.' && !(await headLink(stp)).shown, JSON.stringify(empty));
const blank = await open('/starred/', { context: await fresh() });
ok('a browser with no stars sees that line at once', await blank.$eval('.none-yet', (p) => !p.hidden));

for (const w of [1409, 1180, 1100, 1061]) {
  const p = await open(null, { w, context: await fresh() });
  await seedStars(p, ['p3']);
  await p.goto(`${base}/`, { waitUntil: 'load' });
  const free = await p.evaluate(() => { const t = document.querySelector('.tools').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('.title h1')); return { link: getComputedStyle(document.querySelector('[data-stars]')).display !== 'none', free: [...r.getClientRects()].every((x) => x.right <= t.left || x.top >= t.bottom || x.bottom <= t.top) }; });
  ok(`with a star, the tools do not cover the home title at ${w} px`, free.link && free.free, JSON.stringify(free));
  await p.close();
}
for (const path of ['/starred/', '/v/4/p3/', '/v/4/']) {
  const p = await open(null, { w: 390, h: 844, touch: true, context: await fresh() });
  await seedStars(p, ['p3', 'p4', order.lo]);
  await p.goto(`${base}${path}`, { waitUntil: 'load' });
  const geo = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, tools: [...document.querySelectorAll('.tools button, .tools a')].filter((b) => b.getClientRects().length).every((b) => b.getBoundingClientRect().right <= innerWidth) }));
  ok(`no sideways scroll at 390 px on ${path} with stars`, geo.over <= 0 && geo.tools, JSON.stringify(geo));
  await p.close();
}

const mk = await open('/v/4/', { context: await fresh() });
await (await front(mk)).click('[data-id="p3"] .tick');
await mk.click('[data-open=progress]');
await mk.click('[data-sync-make]');
await inStep(mk);
const oldCode = await mk.evaluate(() => JSON.parse(localStorage.mfcstcm_sync_v1).code);
const oldRead = await mk.evaluate(() => localStorage.mfcstcm_read_v1);
const [oldFile] = [...kept.map.keys()].slice(-1);
const stored0 = JSON.parse(kept.map.get(oldFile));
kept.map.set(oldFile, JSON.stringify({ read: stored0.read, unread: stored0.unread }));
const was = await open(null, { context: await fresh() });
await was.evaluateOnNewDocument((r, c) => { if (!localStorage.getItem('mfcstcm_read_v1')) { localStorage.setItem('mfcstcm_read_v1', r); localStorage.setItem('mfcstcm_sync_v1', JSON.stringify({ code: c, unread: {} })); } }, oldRead, oldCode);
await was.goto(`${base}/v/4/`, { waitUntil: 'load' });
await was.waitForFunction(() => document.querySelector('[data-sync-open]').textContent === 'Progress saved', { timeout: 5000 }).catch(() => {});
ok('a browser with only the old keys keeps its ticks and its code, and the old record answers with empty star lists', await pressed(was, 'p3') && await was.evaluate((r, c) => localStorage.mfcstcm_read_v1 === r && JSON.parse(localStorage.mfcstcm_sync_v1).code === c, oldRead, oldCode) && Object.keys((await starsOf(was)).star).length === 0);

const dA = await open('/v/4/', { context: await fresh() });
await (await front(dA)).click('[data-open=progress]');
await dA.click('[data-sync-make]');
await inStep(dA);
const twinCode = await dA.$eval('[data-sync-shown]', (e) => e.textContent);
await dA.keyboard.press('Escape');
await dA.click('[data-id="p3"] .star');
await dA.click('[data-id="p6"] .tick');
await wait(1500);
const dB = await open('/v/4/', { context: await fresh() });
await (await front(dB)).click('[data-open=progress]');
await dB.type('[data-sync-code]', twinCode);
await dB.click('[data-sync-use]');
await inStep(dB);
await dB.keyboard.press('Escape');
ok('two devices with one code: a star on A reaches B, and a tick still does', await starOn(dB, 'p3') && await pressed(dB, 'p6'));
await dB.click('[data-id="p3"] .star');
await dB.click('[data-id="p5"] .star');
await wait(1500);
await (await front(dA)).reload({ waitUntil: 'load' });
await dA.waitForFunction(() => document.querySelector('[data-id="p5"] .star').getAttribute('aria-pressed') === 'true', { timeout: 5000 }).catch(() => {});
ok('an un-star on B reaches A, and so does a new star', !(await starOn(dA, 'p3')) && await starOn(dA, 'p5') && await pressed(dA, 'p6'));
await dA.click('[data-open=progress]');
await dA.click('[data-sync-stop]');
await dA.keyboard.press('Escape');
ok('"Stop sync in this browser" leaves the stars and the ticks in the browser', await starOn(dA, 'p5') && await pressed(dA, 'p6') && await dA.evaluate(() => !JSON.parse(localStorage.mfcstcm_sync_v1).code));
// A shared list: a link shows a list and never changes the stars of the reader. Only "Add these to my stars" does.
const stubClipboard = (p) => p.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } }, configurable: true }); });
const errorsBefore = errors.length;
const shareA = await open(null, { context: await fresh() });
await stubClipboard(shareA);
await seedStars(shareA, [order.hi, 'p3', order.lo]);
await shareA.goto(`${base}/starred/`, { waitUntil: 'load' });
const wantLink = `${base}/starred/#list=${[order.lo, 'p3', order.hi].map(encodeURIComponent).join(',')}`;
await (await front(shareA)).click('[data-share-copy]');
ok('"Copy a link to this list" copies the link with the starred ids in book order, and says "Copied."', await shareA.evaluate(() => window.copied) === wantLink && await shareA.$eval('[data-share-said]', (s) => s.textContent) === 'Copied.' && await shareA.$eval('[data-share-copy]', (b) => b.textContent) === 'Copy a link to this list', await shareA.evaluate(() => window.copied));
ok('a browser with no stars has no copy button', await blank.$eval('[data-share-copy]', (b) => b.hidden));

const shareB = await open(null, { context: await fresh() });
await shareB.goto(wantLink, { waitUntil: 'load' });
const sharedView = () => shareB.evaluate(() => ({ h1: document.querySelector('h1').textContent, ids: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.dataset.id), stars: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).every((r) => r.querySelector('.star').getClientRects().length), none: document.querySelector('.none-yet').hidden, add: document.querySelector('[data-share-add]').textContent, addShown: !document.querySelector('[data-share-add]').hidden, copyShown: !document.querySelector('[data-share-copy]').hidden, stored: localStorage.getItem('mfcstcm_star_v1') }));
const view = await sharedView();
ok('a second browser that opens the link sees "A list someone sent you" with the same sections in book order, and its own storage does not change', view.h1 === 'A list someone sent you' && view.ids.join() === [order.lo, 'p3', order.hi].join() && view.stars && view.none && view.addShown && !view.copyShown && view.add === 'Add these to my stars' && view.stored === null, JSON.stringify(view));
const narrowShare = await open(null, { w: 390, h: 844, touch: true, context: await fresh() });
await narrowShare.goto(wantLink, { waitUntil: 'load' });
ok('the shared view has no sideways scroll at 390 px', await narrowShare.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length === 3 && [...document.querySelectorAll('.share button')].filter((b) => b.getClientRects().length).every((b) => b.getBoundingClientRect().right <= innerWidth)));
await narrowShare.close();
await (await front(shareB)).click('[data-id="p3"] .star');
const mid = await sharedView();
ok('a row star in the shared view changes the reader\'s own star and leaves the list as it is', mid.ids.join() === [order.lo, 'p3', order.hi].join() && Object.keys((await starsOf(shareB)).star).join() === 'p3' && mid.h1 === 'A list someone sent you');
await shareB.click('[data-share-add]');
const added = await sharedView();
ok('"Add these to my stars" stars each section of the list, takes #list out of the address and shows the own list as "Starred"', Object.keys((await starsOf(shareB)).star).sort().join() === [order.lo, 'p3', order.hi].sort().join() && added.h1 === 'Starred' && added.ids.join() === [order.lo, 'p3', order.hi].join() && !added.addShown && added.copyShown && await shareB.evaluate(() => location.hash === '' && location.pathname === '/starred/'), JSON.stringify(added));

const own = await open(null, { context: await fresh() });
await seedStars(own, [order.lo]);
await own.goto(`${base}/starred/#list=p3`, { waitUntil: 'load' });
const ownShared = await own.evaluate(() => [document.querySelector('h1').textContent, [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.dataset.id).join()]);
await own.evaluate(() => { location.hash = '#x'; });
await own.waitForFunction(() => document.querySelector('h1').textContent === 'Starred', { timeout: 3000 }).catch(() => {});
ok('a shared list does not use the own stars, and a change of the address brings the reader back to the own list', ownShared[0] === 'A list someone sent you' && ownShared[1] === 'p3' && await own.evaluate(() => document.querySelector('h1').textContent === 'Starred' && [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length === 1));
await own.goto(`${base}/starred/#list=p3`, { waitUntil: 'load' });
await own.waitForSelector('[data-stars]', { visible: true });
await own.click('[data-stars]');
await own.waitForFunction(() => document.querySelector('h1').textContent === 'Starred', { timeout: 3000 }).catch(() => {});
ok('the header star link brings the reader back to the own list', await own.evaluate(() => document.querySelector('h1').textContent === 'Starred' && !location.hash));

const junk = await open(null, { context: await fresh() });
await junk.goto(`${base}/starred/#list=__proto__,nosuchid,%3Cimg%20src%3Dx%20onerror%3Dwindow.hit%3D1%3E,<b>x</b>,%E0%A4%A,p3,p3`, { waitUntil: 'load' });
const j1 = await junk.evaluate(() => ({ h1: document.querySelector('h1').textContent, ids: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).map((r) => r.dataset.id).join(), img: document.querySelectorAll('[data-starred-list] img, [data-starred-list] b').length, hit: window.hit ?? null, stored: localStorage.getItem('mfcstcm_star_v1') }));
ok('a link with junk among a valid id shows only the valid id, adds no markup, and changes no storage', j1.h1 === 'A list someone sent you' && j1.ids === 'p3' && j1.img === 0 && j1.hit === null && j1.stored === null, JSON.stringify(j1));
await junk.goto(`${base}/starred/#list=__proto__,nosuchid,%3Cb%3Ex%3C%2Fb%3E,%E0%A4%A,%`, { waitUntil: 'load' });
await junk.reload({ waitUntil: 'load' });
const j2 = await junk.evaluate(() => ({ h1: document.querySelector('h1').textContent, rows: [...document.querySelectorAll('.row')].filter((r) => r.getClientRects().length).length, none: !document.querySelector('.none-yet').hidden, add: document.querySelector('[data-share-add]').hidden, shared: document.querySelector('[data-starred-list]').hasAttribute('data-shared') }));
ok('a link with no valid id shows the own list as usual', j2.h1 === 'Starred' && j2.rows === 0 && j2.none && j2.add && !j2.shared, JSON.stringify(j2));
ok('no page error came from a shared link', errors.length === errorsBefore, errors.slice(errorsBefore, errorsBefore + 3).join(' | '));
// ---------- stars (end) ----------

// ---------- practices (begin) ----------
// Every count comes from the built pages, because Mark adds practices each week.
{
  const errorsBefore = errors.length;
  const NAME = 'The .beauty practice page';
  const READ_KEY = 'mfcstcm_read_v1';
  const readOf = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), READ_KEY);
  const total = (p, s) => p.$eval(s, (e) => Number(e.textContent.replace(/\D/g, '')));
  const row = (id) => `ol.rows li.row[data-id="${id}"]`;
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  const pr = await open('/practices/', { context: await fresh() });
  const rows = await pr.$$eval('ol.rows li.row', (r) => r.map((x) => {
    const a = x.querySelector(':scope > a');
    return { id: x.dataset.id, small: x.classList.contains('prow'), filler: x.classList.contains('filler'), aux: !!x.closest('li.group[data-group=aux]'), min: Number(x.dataset.min), tag: x.dataset.tag ?? '', text: a?.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim(), href: a?.getAttribute('href'), practice: !!a?.hasAttribute('data-practice'), words: x.querySelector('span.min')?.textContent.trim(), tick: !!x.querySelector('button.tick'), star: !!x.querySelector('button.star') };
  }));
  const ids = rows.map((r) => r.id), small = rows.filter((r) => r.small), main = rows.filter((r) => !r.small);
  const shape = await pr.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), root: !!document.querySelector('div.list[data-practices]'), groups: [...document.querySelectorAll('ol.rows > li.group')].map((g) => `${g.dataset.group ?? ''}:${!!g.querySelector(':scope > h2')}:${!!g.querySelector(':scope > ol')}`), show: [...document.querySelectorAll('.filters [role=radiogroup][aria-label="Show"] button[role=radio]')].map((b) => `${b.dataset.show}:${b.textContent.trim()}:${b.getAttribute('aria-checked')}`).join(), len: [...document.querySelectorAll('.filters [role=radiogroup][aria-label="Length"] button[role=radio]')].map((b) => `${b.dataset.len}:${b.textContent.trim()}:${b.getAttribute('aria-checked')}`).join(), placeholder: document.querySelector('.filters input[type=search][data-name]')?.placeholder, random: document.querySelector('.filters button[data-random-practice]')?.textContent.trim() }));
  ok('/practices/ has its heading, its groups (those of Mark, then the one of the small practices) and its filters, with All and Any length checked', shape.h1 === NAME && shape.root && shape.groups.length > 2 && shape.groups.slice(0, -1).every((g) => g === ':true:true') && shape.groups.at(-1) === 'aux:true:true' && shape.show === 'all:All:true,starred:Starred:false,untried:Not tried:false' && shape.len === '0,9999:Any length:true,0,0.08:Under 20 words:false,0.08,0.24:20 to 60:false,0.24,9999:Over 60:false' && shape.placeholder === 'Filter by name' && shape.random === 'Random practice', JSON.stringify(shape));
  const badRow = rows.find((r) => !r.tick || !r.star || !r.text || !r.href || r.aux !== r.small || (r.small && (!r.practice || !r.id.startsWith('aux:') || !/^[\d,]+ words?$/.test(r.words) || Math.abs(r.min * 250 - Number(r.words.replace(/\D/g, ''))) > 0.01)));
  ok('each practice row has a tick, a link and a star, and a small one has its key and its number of words', main.length > 0 && small.length > 100 && !badRow && new Set(ids).size === ids.length, badRow ? JSON.stringify(badRow) : `${main.length} main, ${small.length} small`);

  const appendix = small[0].href.split('#')[0];
  const ap = await open(appendix, { context: await fresh() });
  const subs = await ap.$$eval('section.sub[data-p]', (s) => s.map((x) => ({ id: x.dataset.p, title: x.querySelector('h2').textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim().replace(/:$/, '').trim(), anchor: !!document.getElementById(x.dataset.p.slice(4)) })));
  const off = small.findIndex((r, i) => !subs[i] || r.id !== subs[i].id || r.text !== subs[i].title || r.href !== `${appendix}#${r.id.slice(4)}` || !subs[i].anchor);
  ok('the small practice rows are the practices of the appendix page, in its order, each with its title and an address that exists there', subs.length === small.length && off < 0, off < 0 ? `${small.length} rows, ${subs.length} practices` : JSON.stringify([small[off], subs[off]]));
  await ap.goto(`${base}/v/4/`, { waitUntil: 'load' });
  const guideRow = await ap.$eval('li.row[data-id="what-to-do-when"] > a', (a) => [a.getAttribute('href'), a.querySelector('span').textContent.trim()].join(' ')).catch(() => null);
  // Mark's heading for his practices in the table of contents, found by its words. The page lists each section under it.
  const TOP = 'top-level practices/categories';
  const onVolume = await ap.evaluate((top) => {
    const words = (e) => e.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim().replace(/:$/, '').trim();
    const heads = (g) => [...g.querySelectorAll('li.group > :is(h2, h3, h4, h5, h6)')];
    const g = heads(document.querySelector('ol.rows')).find((h) => words(h) === top)?.closest('li.group');
    return g ? { rows: [...g.querySelectorAll('li.row[data-id]')].map((x) => x.dataset.id), heads: heads(g).slice(1).map(words) } : null;
  }, TOP);
  const pGroup = await ap.$eval('li.row[data-id="p1"]', (r) => [...r.closest('.group').querySelectorAll('li.row[data-id]')].map((x) => x.dataset.id));
  ok(`the section rows of /practices/ are the rows under the heading "${TOP}" on /v/4/, in the same order`, !!onVolume && same(main.map((r) => r.id), onVolume.rows), `${main.length} and ${onVolume?.rows.length}`);
  ok('those rows hold each main practice (the rows of the group of p1 on /v/4/) and more rows than those', pGroup.length > 0 && pGroup.every((id) => ids.includes(id)) && main.length > pGroup.length, `${pGroup.length} main practices, ${main.length} section rows`);
  const headsHere = await pr.$$eval('ol.rows > li.group:not([data-group=aux]) :is(h2, h3, h4, h5, h6)', (h) => h.map((e) => e.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim().replace(/:$/, '').trim()));
  ok('the headings of those rows are the headings under it on /v/4/, with the same words in the same order', !!onVolume && onVolume.heads.length > 0 && same(headsHere, onVolume.heads), JSON.stringify([headsHere.slice(0, 3), onVolume?.heads.slice(0, 3)]));
  // The column beside the list. With Mark's shares it is his own split of practice time, and without them it is one link for each group.
  const col = await pr.evaluate(() => {
    const words = (e) => e?.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim().replace(/:$/, '').trim();
    const tops = [...document.querySelectorAll('ol.rows > li.group')];
    const nav = document.querySelector('nav.jumps');
    const links = [...nav.querySelectorAll('a[href^="#"]')].map((a) => {
      const g = document.getElementById(decodeURIComponent(a.hash.slice(1)))?.closest('li.group');
      return { top: tops.findIndex((x) => x.contains(g)), same: words(a) === words(g?.querySelector(':scope > h2')), seen: a.getClientRects().length > 0, name: words(a.querySelector('span')), share: Number(a.querySelector('b')?.textContent.replace('%', '')), pct: /^\d+%$/.test(a.querySelector('b')?.textContent.trim() ?? ''), bar: a.querySelector('i')?.getBoundingClientRect().width ?? 0 };
    });
    return { split: nav.classList.contains('split'), first: nav.firstElementChild.hasAttribute('data-guide'), all: nav.querySelectorAll('a').length, inLede: !!document.querySelector('p.lede a[data-guide]'), groups: tops.length, links };
  });
  if (col.split) {
    // His lines are the second level of the first list of his section: a name, then a number with "%".
    await ap.goto(`${base}${guideRow.split(' ')[0]}`, { waitUntil: 'load' });
    const his = await ap.evaluate(() => [...(document.querySelector('.prose[data-book] ul > li > ul')?.children ?? [])].map((li) => [...li.childNodes].filter((n) => n.nodeName !== 'UL').map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim()));
    const line = (l) => his.filter((t) => t === `${l.name} ${l.share}%` || t.startsWith(`${l.name} ${l.share}% `)).length === 1;
    const most = Math.max(...col.links.map((l) => l.share)), widest = Math.max(...col.links.map((l) => l.bar));
    ok('the column starts with the link to "what to do when", and then holds each line of the split in that section once, with his words and his number', col.first && !col.inLede && col.all === his.length + 1 && col.links.length === his.length && his.length > 1 && col.links.every((l) => l.pct && line(l)) && new Set(col.links.map((l) => l.name)).size === his.length, JSON.stringify([his, col.links.map((l) => `${l.name} ${l.share}%`)]));
    ok('the numbers of the column add up to 100, each line opens a group of the page, and the bars have one scale', col.links.reduce((a, l) => a + l.share, 0) === 100 && col.links.every((l) => l.top >= 0 && l.seen && Math.abs(l.bar - Math.max(3, (widest * l.share) / most)) <= 1.5) && widest > 100, JSON.stringify(col.links));
  } else {
    console.log('  note: /practices/ shows no shares, so the column is one link for each group');
    ok('the column has one link for each group of the page, in the order of the page, with the words of its heading, and the line under the title has the link to "what to do when"', col.links.length === col.groups && col.all === col.groups && col.links.every((l, i) => l.top === i && l.same && l.seen) && col.inLede === (guideRow !== null), JSON.stringify(col));
  }
  await ap.close();

  const lede = await pr.$eval('[data-practices] p.lede', (p) => p.textContent.trim());
  ok('the line under the heading of /practices/ names the two row counts', lede.match(/^([\d,]+) main\D+?([\d,]+) /)?.slice(1).map((x) => Number(x.replaceAll(',', ''))).join() === `${pGroup.length},${small.length}`, lede);
  const guideLinks = await pr.$$eval('[data-practices] a[data-guide]', (as) => as.map((a) => [a.getAttribute('href'), a.textContent.trim()].join(' ')));
  ok('/practices/ links once to the section of Mark about what to do when, with the title of its row on /v/4/ (and has no such link when the book has no such section)', guideRow === null ? guideLinks.length === 0 : guideLinks.length === 1 && guideLinks[0] === guideRow, JSON.stringify([guideLinks, guideRow]));

  const withLink = [];
  for (const r of routes.filter((x) => /^\/v\/\d+\/$/.test(x))) {
    const h = await open(r, { context: await fresh() });
    const link = await h.evaluate(() => {
      const [a, b] = document.querySelectorAll('.head p.lede');
      const all = document.querySelectorAll('.head a[href="/practices/"]');
      return all.length ? { n: all.length, next: !!a && a.nextElementSibling === b, only: !!b && b.children.length === 1 && b.firstElementChild === all[0] && b.textContent.trim() === all[0].textContent.trim(), text: all[0].textContent.trim() } : null;
    });
    if (link) withLink.push([r, link]);
    await h.close();
  }
  const counts = (t) => t.match(/^The \.beauty practice page: ([\d,]+) main, ([\d,]+) preliminary\/auxiliary$/)?.slice(1).map((x) => Number(x.replaceAll(',', ''))).join();
  ok('/v/3/ and /v/4/ link to the practices in a second line under the first, with the two row counts, and no other volume page does', withLink.map(([r]) => r).sort().join() === '/v/3/,/v/4/' && withLink.every(([, l]) => l.n === 1 && l.next && l.only && counts(l.text) === `${pGroup.length},${small.length}`), JSON.stringify(withLink));
  const pHome = await open('/', { context: await fresh() });
  const block = await pHome.evaluate(() => {
    const [tour, pp, rest] = ['aside.begin > ol', 'aside.begin .doors li.pp', 'aside.begin .doors li:not(.pp)'].map((s) => document.querySelector(s));
    const after = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return after(tour, pp) && after(pp, rest) && pp === document.querySelector('aside.begin .doors li');
  });
  ok('on the home page the row of the practice page is the first row under the tour list', block);

  // What the reader sees after a choice. "bad" says what is wrong with the list itself, whatever the choice was.
  const view = async (p) => {
    await wait(150);
    const v = await p.evaluate(() => {
      const all = [...document.querySelectorAll('ol.rows li.row')];
      return { ids: all.map((r) => r.dataset.id), shown: all.filter((r) => r.getClientRects().length).map((r) => r.dataset.id), unhidden: all.filter((r) => !r.hidden).length, groups: [...document.querySelectorAll('ol.rows li.group')].every((g) => g.hidden === !g.querySelector('li.row:not([hidden])')), jumps: [...document.querySelectorAll('nav.jumps a[href^="#"]')].every((a) => { const g = document.getElementById(decodeURIComponent(a.hash.slice(1)))?.closest('li.group'); return !!g && a.hidden === g.hidden && (a.getClientRects().length > 0) === !g.hidden; }), empty: document.querySelector('p.empty').getClientRects().length > 0, left: document.querySelector('.filters span.left[role=status], span.left[role=status]').textContent.trim() };
    });
    v.bad = [!same(v.ids, ids) && 'rows or order changed', v.shown.length !== v.unhidden && 'a hidden row shows, or a row is not shown and not hidden', !v.groups && 'a group is wrong', !v.jumps && 'a group link is wrong', v.empty !== !v.shown.length && 'the empty line is wrong', v.left.replaceAll(',', '') !== (v.shown.length < ids.length ? `${v.shown.length} of ${ids.length}` : '') && `the count says "${v.left}"`].filter(Boolean).join();
    return v;
  };
  const leaves = async (name, p, want) => {
    const v = await view(p);
    const extra = v.shown.filter((x) => !want.includes(x)), lost = want.filter((x) => !v.shown.includes(x));
    ok(name, !v.bad && same(v.shown, want), `${v.shown.length} of ${want.length} wanted${v.bad ? `; ${v.bad}` : ''}${extra.length ? `; extra ${extra.slice(0, 3)}` : ''}${lost.length ? `; lost ${lost.slice(0, 3)}` : ''}`);
  };
  const byName = (p, words) => p.$eval('input[data-name]', (i, w) => { i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }, words);
  const where = (test) => rows.filter(test).map((r) => r.id);

  const target = small[Math.floor(small.length / 2)].id;
  // A section row that is not one of his main practices: the rows that the page did not have before 23 Dec 2026.
  const other = main.find((r) => !pGroup.includes(r.id)).id;
  const countsBefore = [await total(pr, '[data-read-total]'), await total(pr, '[data-star-total]')];
  await (await front(pr)).click(`${row('p1')} button.tick`);
  const afterMain = await total(pr, '[data-read-total]');
  await pr.click(`${row(target)} button.tick`);
  await pr.click(`${row(target)} button.star`);
  await pr.reload({ waitUntil: 'load' });
  const held = await pr.$eval(row(target), (r) => ({ read: r.classList.contains('is-read'), starred: r.classList.contains('is-starred') }));
  const [readNow, starNow] = [await readOf(pr), await starsOf(pr)];
  const countsAfter = [await total(pr, '[data-read-total]'), await total(pr, '[data-star-total]')];
  ok('a star and a tick on a small practice stay after a reload, in the row and in the store', held.read && held.starred && ISO.test(readNow[target]?.readAt) && ISO.test(starNow.star[target]), JSON.stringify([held, readNow[target], starNow.star[target]]));
  ok('a tick on a small practice does not count as a section read, and its star counts in the header', afterMain === countsBefore[0] + 1 && countsAfter[0] === afterMain && countsAfter[1] === countsBefore[1] + 1, `read ${countsBefore[0]} ${afterMain} ${countsAfter[0]}, stars ${countsBefore[1]} ${countsAfter[1]}`);
  await pr.goto(`${base}/starred/`, { waitUntil: 'load' });
  const onStarred = await pr.evaluate(() => { const all = [...document.querySelectorAll('li.group[data-group=aux] li.row.prow[data-id]')]; return { all: all.map((r) => r.dataset.id), shown: all.filter((r) => r.getClientRects().length).map((r) => r.dataset.id), none: document.querySelector('.none-yet').getClientRects().length }; });
  ok('/starred/ has a row for each small practice, shows the starred one only, and drops the "nothing starred" line', same(onStarred.all, small.map((r) => r.id)) && onStarred.shown.join() === target && onStarred.none === 0, `${onStarred.all.length} rows, shown ${onStarred.shown}, none-yet ${onStarred.none}`);

  await pr.goto(`${base}/practices/`, { waitUntil: 'load' });
  const reset = async () => {
    await pr.click('[data-show="all"]');
    await pr.click('[data-len="0,9999"]');
    await pr.select('select[data-tag]', '');
    await byName(pr, '');
  };
  await leaves('at first each row shows, with no count and no empty line', pr, ids);
  await pr.click(`${row('p2')} button.star`);
  await pr.click(`${row('p3')} button.tick`);
  await pr.click(`${row(other)} button.star`);
  await pr.click('[data-show="starred"]');
  await leaves('"Starred" leaves exactly the starred rows, and one of them is a row outside the main practices', pr, where((r) => r.id === 'p2' || r.id === target || r.id === other));
  const colNow = await pr.evaluate(() => [...document.querySelectorAll('nav.jumps a[href^="#"]')].map((a) => { const g = document.getElementById(decodeURIComponent(a.hash.slice(1)))?.closest('li.group'); return { seen: a.getClientRects().length > 0, rows: !!g?.querySelector('li.row:not([hidden])') }; }));
  ok('a filter that leaves a group with no row hides the link to that group, and keeps the links to the others', colNow.some((l) => !l.seen) && colNow.some((l) => l.seen) && colNow.every((l) => l.seen === l.rows), JSON.stringify(colNow));
  await pr.click('[data-show="all"]');
  await pr.click(`${row(other)} button.tick`);
  await pr.reload({ waitUntil: 'load' });
  const otherHeld = await pr.$eval(row(other), (r) => r.classList.contains('is-read') && r.classList.contains('is-starred'));
  ok('a star and a tick on such a row stay after a reload, and the tick counts as a section read', otherHeld && await total(pr, '[data-read-total]') === countsAfter[0] + 2, `${otherHeld}, ${await total(pr, '[data-read-total]')} after ${countsAfter[0]}`);
  await reset();
  await pr.click('[data-show="untried"]');
  await leaves('"Not tried" hides exactly the ticked rows', pr, where((r) => !['p1', 'p3', target, other].includes(r.id)));
  await reset();

  const options = await pr.$$eval('select[data-tag] option', (o) => o.map((x) => ({ v: x.value, t: x.textContent.trim() })));
  const tagged = [...new Set(rows.map((r) => r.tag).filter(Boolean))].sort();
  ok('the tag list starts with "Any tag" and has each tag of the rows once', options[0]?.v === '' && options[0].t === 'Any tag' && same(options.slice(1).map((o) => o.v).sort(), tagged), `${options.length - 1} options, ${tagged.length} tags`);
  const wrongTags = [];
  for (const o of options.slice(1)) {
    await pr.select('select[data-tag]', o.v);
    const want = where((r) => r.tag === o.v), v = await view(pr);
    if (v.bad || !same(v.shown, want) || o.t.replaceAll(',', '') !== `[${o.v}] · ${want.length}`) wrongTags.push(`${o.t}: ${v.shown.length} shown, ${want.length} rows ${v.bad}`);
  }
  ok('each tag leaves exactly its rows, and their number is the number in the option', options.length > 1 && !wrongTags.length, wrongTags.slice(0, 3).join(' | '));
  await reset();
  for (const len of ['0,0.08', '0.08,0.24', '0.24,9999']) {
    const [lo, hi] = len.split(',').map(Number);
    await pr.click(`[data-len="${len}"]`);
    await leaves(`the length ${len} leaves exactly the rows of that length`, pr, where((r) => r.min >= lo && r.min < hi));
  }
  await reset();
  const wordy = small.map((r) => r.text.match(/\p{L}{3,}/gu) ?? []).find((w) => w.length > 1);
  const two = [wordy[1].toUpperCase(), wordy[0]];
  await byName(pr, two.join(' '));
  await leaves(`a name of two words ("${two.join(' ')}") leaves the rows that hold both, whatever the case`, pr, where((r) => two.every((w) => r.text.toLowerCase().includes(w.toLowerCase()))));
  await byName(pr, 'zzqxv');
  await leaves('a name that no practice has leaves no row, and the empty line says so', pr, []);
  await reset();
  await leaves('"All", "Any length", "Any tag" and an empty field show each row again', pr, ids);

  // "Show" is not a lens.
  const ln = await open('/practices/', { context: await fresh() });
  const lensKey = () => ln.evaluate(() => sessionStorage.getItem('mfcstcm_lens_v1'));
  const checked = () => ln.$eval('[data-lens][aria-checked=true]', (b) => b.dataset.lens);
  await (await front(ln)).click('[data-show="starred"]');
  const k0 = await lensKey();
  // The page keeps "Show" for the tab, so the choice goes back to All before the reader leaves: this line is about the lens.
  await ln.click('[data-show="all"]');
  await ln.goto(`${base}/`, { waitUntil: 'load' });
  const home0 = await checked();
  await ln.click('[data-lens=tour]');
  await ln.goto(`${base}/practices/`, { waitUntil: 'load' });
  const underLens = await view(ln);
  await ln.click('[data-show="starred"]');
  await ln.click('[data-show="all"]');
  const k1 = await lensKey();
  await ln.goto(`${base}/v/4/`, { waitUntil: 'load' });
  const vol4 = await checked();
  ok('a choice in "Show" leaves the lens of the tab alone, and the lens of the tab hides no practice', k0 === null && home0 === 'all' && k1 === 'tour' && vol4 === 'tour' && !underLens.bad && same(underLens.shown, ids), JSON.stringify([k0, home0, k1, vol4, underLens.shown.length, underLens.bad]));
  await ln.close();

  const flag = (p) => p.evaluate(() => sessionStorage.getItem('mfcstcm_para_v1'));
  const arrive = async (p, go) => {
    await front(p);
    await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), go()]);
    await p.waitForFunction(() => window.mfPara?.on && window.mfPara.key, { timeout: 5000 }).catch(() => {});
    await wait(300);
    return p.evaluate(() => { const a = decodeURIComponent(location.hash.slice(1)); return { path: location.pathname, anchor: a, there: !!a && !!document.getElementById(a), flag: sessionStorage.getItem('mfcstcm_para_v1'), one: JSON.parse(sessionStorage.getItem('mfcstcm_one_v1') ?? '{}')[location.pathname] === 1, key: window.mfPara?.key ?? null, on: !!window.mfPara?.on }; });
  };
  // A small practice opens alone on the screen by the switch of its own page. Paragraph mode, the choice for the tab, stays off.
  const landedOn = (g, id) => g.path === appendix && g.there && g.flag === null && g.one && g.on && g.key === `aux:${g.anchor}` && (id ? g.key === id : small.some((r) => r.id === g.key));
  const rp = await open('/practices/', { context: await fresh() });
  const unset = await flag(rp);
  const any = await arrive(rp, () => rp.click('[data-random-practice]'));
  const mainPage = (g, id) => main.some((r) => r.href === g.path && (!id || r.id === id)) && g.flag === null && !g.one && !g.on;
  ok('"Random practice" at 1409 x 749 opens a practice of the page: a small one in the one-at-a-time mode, or the page of a main one', unset === null && (landedOn(any) || mainPage(any)), JSON.stringify([unset, any]));
  const hand = await open('/practices/', { context: await fresh(), w: 390, h: 844, touch: true });
  const touched = small[Math.floor(small.length / 2)].id;
  ok('at 390 x 844 with touch, a tap on a small practice of /practices/ lands on it in the one-at-a-time mode', landedOn(await arrive(hand, () => hand.tap(`${row(touched)} a[data-practice]`)), touched), touched);
  await hand.close();
  await rp.goto(`${base}/practices/`, { waitUntil: 'load' });
  const lone = small.at(-3).id;
  await rp.click(`${row(lone)} button.star`);
  await rp.click('[data-show="starred"]');
  const starredOne = await arrive(rp, () => rp.click('[data-random-practice]'));
  ok('with "Starred" on, "Random practice" opens the starred practice', landedOn(starredOne, lone), JSON.stringify([lone, starredOne]));
  await rp.close();
  // A reviewer found that the button did nothing while the filters showed only main practices.
  const mp = await open('/practices/', { context: await fresh() });
  const head = main[Math.min(2, main.length - 1)];
  await mp.click(`${row(head.id)} button.star`);
  await mp.click('[data-show="starred"]');
  const mainOne = await arrive(mp, () => mp.click('[data-random-practice]'));
  ok('with only a main practice in view, "Random practice" opens the page of that practice, with the mode off', mainPage(mainOne, head.id), JSON.stringify([head.id, mainOne]));
  await mp.close();
  // A second practice with one name has no id of its own on its heading, so it is the harder address.
  const linked = (small.find((r) => r.id.includes('~')) ?? small[Math.floor(small.length / 3)]).id;
  const lp2 = await open('/practices/', { context: await fresh() });
  const clicked = await arrive(lp2, () => lp2.click(`${row(linked)} a[data-practice]`));
  ok('a click on the name of a small practice opens it in the one-at-a-time mode', landedOn(clicked, linked), JSON.stringify([linked, clicked]));
  await lp2.close();

  const sA = await open('/practices/', { context: await fresh() });
  await (await front(sA)).click('[data-open=progress]');
  await sA.click('[data-sync-make]');
  await inStep(sA);
  const pCode = await sA.$eval('[data-sync-shown]', (e) => e.textContent);
  await sA.keyboard.press('Escape');
  await sA.click(`${row(target)} button.star`);
  await sA.click(`${row(target)} button.tick`);
  await wait(1500);
  const sB = await open('/practices/', { context: await fresh() });
  await (await front(sB)).click('[data-open=progress]');
  await sB.type('[data-sync-code]', pCode);
  await sB.click('[data-sync-use]');
  const joined = await inStep(sB);
  const there = await sB.$eval(row(target), (r) => r.classList.contains('is-read') && r.classList.contains('is-starred'));
  ok('a star and a tick on a small practice reach a second browser through a sync code', joined && there && !!(await readOf(sB))[target] && !!(await starsOf(sB)).star[target] && await total(sB, '[data-read-total]') === 0, JSON.stringify([joined, there]));
  await sA.close();
  await sB.close();

  for (const [w, h, touch] of [[390, 844, true], [1409, 749, false]]) {
    const p = await open('/practices/', { w, h, touch, context: await fresh() });
    const geo = await p.evaluate(() => {
      const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const bad = [...document.querySelectorAll('ol.rows li.row')].filter((r) => {
        const [t, s] = ['button.tick', 'button.star'].map((q) => r.querySelector(q).getBoundingClientRect()), name = [...r.querySelector(':scope > a').getClientRects()];
        return !t.width || !s.width || !name.length || hit(t, s) || name.some((n) => hit(n, t) || hit(n, s));
      });
      return { over: document.documentElement.scrollWidth - innerWidth, bad: bad.length, first: bad[0]?.dataset.id };
    });
    ok(`/practices/ at ${w} px has no sideways scroll${touch ? ', and no tick, name or star covers another' : ''}`, geo.over <= 0 && (!touch || !geo.bad), JSON.stringify(geo));
    await p.close();
  }
  // the name, the link back, the return and the random practice (run 15)
  const BACK = `← ${NAME}`;
  const plain = (t) => t.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim();
  const htmlOf = (r) => readFileSync(join(DIST, r, 'index.html'), 'utf8');
  const linksOf = (p, s) => p.$$eval(s, (a) => a.map((x) => [x.getAttribute('href'), x.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim()].join(' ')));

  const nm = await open('/practices/', { context: await fresh() });
  const named = await nm.evaluate(() => { const c = document.querySelector('.bar nav a:last-child'); return { title: document.title, h1: document.querySelector('h1').textContent.trim(), crumb: [c?.getAttribute('href'), c?.textContent.trim()].join(' ') }; });
  ok('/practices/ has the name of the page in its title, its heading and the last link of the header path', named.title.startsWith(NAME) && named.h1 === NAME && named.crumb === `/practices/ ${NAME}`, JSON.stringify(named));
  const rowIds = await nm.$$eval('ol.rows li.row', (r) => r.filter((x) => x.id !== `row-${x.dataset.id}`).map((x) => x.dataset.id));
  ok('each row of /practices/ has the id "row-" and its key', rowIds.length === 0, rowIds.slice(0, 3).join());
  await nm.close();

  const homeLinks = [await linksOf(pHome, 'aside.begin .pp a[href="/practices/"]'), await linksOf(pHome, 'aside.begin .pp a[data-roll][href="/practices/random/"]'), await linksOf(pHome, 'aside.begin li:not(.pp) a[href^="/practices/"], aside.begin p a[href^="/practices/"]')];
  ok('the home page has a row with the name of the practice page and "Random practice", and the other rows and lines under the tour have no link to that page', homeLinks[0].join() === `/practices/ ${NAME}` && homeLinks[1].join() === '/practices/random/ Random practice' && homeLinks[2].length === 0, JSON.stringify(homeLinks));
  // The header link has the name too, so the line is read from the first lines of the page (`p.lede`).
  const volLines = ['/v/3/', '/v/4/'].map((r) => [...htmlOf(r).matchAll(/<p class="lede"[^>]*>([\s\S]*?)<\/p>/g)].flatMap((p) => [...p[1].matchAll(/<a\b[^>]*href="\/practices\/"[^>]*>([\s\S]*?)<\/a>/g)]).map((m) => plain(m[1].replace(/<[^>]*>/g, ''))).filter((t) => t.startsWith(NAME)));
  ok('/v/3/ and /v/4/ each have a link with the name of the practice page and the two counts', volLines.every((l) => l.length === 1 && l[0].replaceAll(',', '') === `${NAME}: ${pGroup.length} main ${small.length} preliminary/auxiliary`), JSON.stringify(volLines));
  const oldName = ['/', '/practices/', '/v/3/', '/v/4/'].filter((r) => /<a\b[^>]*href="\/practices\/(#[^"]*)?"[^>]*>\s*Practices\s*<\/a>/.test(htmlOf(r)));
  ok('on the home page, the practice page and volumes 3 and 4 no link to the practice page reads "Practices"', oldName.length === 0, oldName.join());

  const guidePath = guideRow ? decodeURIComponent(guideRow.split(' ')[0]) : null;
  const appendixPath = decodeURIComponent(appendix);
  const bp = await open(null, { context: await fresh() });
  const backOf = async (r) => {
    await bp.goto(base + r, { waitUntil: 'load' });
    return bp.evaluate(() => {
      const words = (e) => e.textContent.replaceAll('\u200b', '').replace(/\s+/g, ' ').trim();
      const f = document.querySelector('article.page')?.firstElementChild;
      const link = (s) => { const a = f?.querySelector(s); return a ? [a.getAttribute('href'), words(a)].join(' ') : null; };
      const lede = document.querySelector('article.page p.lede:not(.back)');
      return { first: !!f?.matches('p.back'), one: document.querySelectorAll('p.back').length === 1, ignore: !!f?.hasAttribute('data-pagefind-ignore'), inBook: !!f?.closest('[data-book]'), back: link('a[data-back]'), roll: link('a[data-roll]'), pp: document.querySelector('.tools a[data-pp]')?.getAttribute('href') ?? null, ledeLink: !!lede?.querySelector('a[href^="/practices/"]') };
    });
  };
  const rightBack = (g, href, roll) => g.first && g.one && g.ignore && !g.inBook && g.back === `${href} ${BACK}` && g.roll === (roll ? '/practices/random/ Random practice' : null) && g.pp === href;
  const wrongBack = [];
  for (const r of main) {
    const g = await backOf(r.href);
    if (!rightBack(g, `/practices/#row-${r.id}`, true)) wrongBack.push(`${r.href} ${JSON.stringify(g)}`);
  }
  ok('each section page of a row starts with the link back to that row and "Random practice", outside the book text and the search index, and its header link goes to the same row', main.length > 0 && !wrongBack.length, wrongBack.slice(0, 2).join(' | '));
  if (guidePath) {
    const g = await backOf(guidePath);
    ok('the section about what to do when starts with the link back to /practices/ and "Random practice", and its header link goes there too', rightBack(g, '/practices/', true), JSON.stringify(g));
  }
  const sm = await backOf(appendixPath);
  ok('the page of small practices starts with the link back to its group and no second random link, and its first line has no link to the practice page', rightBack(sm, '/practices/#small-practices', false) && !sm.ledeLink, JSON.stringify(sm));
  await bp.close();

  const wantBack = new Set([...main.map((r) => decodeURIComponent(r.href)), guidePath, appendixPath].filter(Boolean));
  const sectionPages = routes.filter((r) => /^\/v\/[^/]+\/[^/]+\/$/.test(r));
  const haveBack = sectionPages.filter((r) => /<p\b[^>]*\sclass="(?:[^"]*\s)?back(?:\s[^"]*)?"/.test(htmlOf(r)));
  const tooMany = haveBack.filter((r) => !wantBack.has(r)), tooFew = [...wantBack].filter((r) => !haveBack.includes(r));
  ok('no other section page has a link back', sectionPages.length > 250 && !tooMany.length && !tooFew.length, `${haveBack.length} of ${sectionPages.length}; extra ${tooMany.slice(0, 3)}; lost ${tooFew.slice(0, 3)}`);

  const noLink = [];
  for (const f of readdirSync(DIST, { recursive: true }).filter((x) => x.endsWith('.html') && x !== 'index.html' && x !== 'practices/index.html')) {
    const h = readFileSync(join(DIST, f), 'utf8');
    if (/http-equiv="refresh"/i.test(h)) continue;
    const a = h.match(/<a\b([^>]*\sdata-pp\b[^>]*)>([\s\S]*?)<\/a>/);
    const inTools = !!a && a.index > h.indexOf('class="tools"') && a.index < h.indexOf('</header>');
    const hrefFits = !!a && (haveBack.includes(`/${f.slice(0, -10)}`) || /\shref="\/practices\/"/.test(a[1]));
    if (!inTools || !hrefFits || plain(a[2].replace(/<[^>]*>/g, '')) !== NAME) noLink.push(f);
  }
  ok('each page but the home page and the practice page has the name of the practice page in its header, as a link to /practices/ where the page has no link back', noLink.length === 0, `${noLink.length}: ${noLink.slice(0, 3).join(', ')}`);

  // "Random practice" on another page opens /practices/random/, a small page that holds only addresses and makes the pick in its head.
  const sectionRows = main.filter((r) => !r.filler), stubRows = main.filter((r) => r.filler);
  const hop = [...htmlOf('/practices/random/').split('</head>')[0].matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/\ssrc=/.test(m[1])).map((m) => m[2]).find((t) => t.includes('location.replace')) ?? '';
  const lost = [...sectionRows.filter((r) => !hop.includes(`"${r.href}"`)).map((r) => r.href), ...small.filter((r) => !hop.includes(`"${r.id.slice(4)}"`)).map((r) => r.id)];
  const stubsIn = stubRows.filter((r) => hop.includes(`"${r.href}"`)).map((r) => r.href);
  ok('/practices/random/ has an inline script in its head with each section row that is no stub and each small practice, and with no stub', sectionRows.length > 20 && !!hop && !lost.length && !stubsIn.length, `${sectionRows.length} sections, ${stubRows.length} stubs, ${small.length} small; lost ${lost.slice(0, 3)}; stubs ${stubsIn.slice(0, 3)}`);
  ok('/practices/ hides itself for no address, and no page links to /practices/#random', !htmlOf('/practices/').includes('pp-roll') && !routes.some((r) => htmlOf(r).includes('href="/practices/#random"')));
  const tips = ['/practices/', '/highlights/', main[0].href].map((r) => /<a\b[^>]*\sdata-random\b[^>]*>/.exec(htmlOf(decodeURIComponent(r)))?.[0].match(/data-tip="([^"]*)"/)?.[1]);
  ok('the label of the die names the r key, but not on the two pages where r is the key of the page\'s own random button', same(tips, ['Random section', 'Random section', 'Random section (r)']), JSON.stringify(tips));

  const goBy = async (p, sel) => {
    await front(p);
    await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.click(sel)]);
    await wait(300);
  };
  const stateOf = (p, id) => p.evaluate((id) => {
    const r = document.getElementById(`row-${id}`), b = r?.getBoundingClientRect();
    return {
      path: location.pathname, show: document.querySelector('[data-show][aria-checked=true]')?.dataset.show, len: document.querySelector('[data-len][aria-checked=true]')?.dataset.len,
      tag: document.querySelector('select[data-tag]')?.value, word: document.querySelector('input[data-name]')?.value, shown: [...document.querySelectorAll('ol.rows li.row')].filter((x) => x.getClientRects().length).length,
      at: !!r?.classList.contains('at'), marked: document.querySelectorAll('ol.rows li.row.at').length, seen: !!b && r.getClientRects().length > 0 && b.top >= 0 && b.bottom <= innerHeight, top: Math.round(b?.top ?? NaN),
    };
  }, id);
  const link = (id) => `ol.rows li.row[data-id="${id}"] > a`;
  const wordsOf = (t) => [...new Set(t.match(/\p{L}{3,}/gu) ?? [])];
  const picks = main.flatMap((r, i) => wordsOf(r.text).map((w) => ({ r, i, w, set: rows.filter((x) => x.text.toLowerCase().includes(w.toLowerCase())) })));

  const pick = picks.filter((x) => x.set.length < rows.length).sort((a, b) => b.set.length - a.set.length || b.i - a.i)[0];
  const ja = await open('/practices/', { context: await fresh() });
  await (await front(ja)).click('[data-show="untried"]');
  await ja.click('input[data-name]');
  await ja.keyboard.type(pick.w);
  await wait(150);
  const before = await stateOf(ja, pick.r.id);
  const returned = (s) => s.path === '/practices/' && s.show === 'untried' && s.word === pick.w && s.shown === before.shown && s.at && s.marked === 1 && s.seen;
  await goBy(ja, link(pick.r.id));
  await goBy(ja, 'p.back a[data-back]');
  const viaBack = await stateOf(ja, pick.r.id);
  ok('the link back on a section page returns to the same filters and to the row, which is marked and in the window', before.shown > 0 && before.shown < rows.length && returned(viaBack), JSON.stringify([pick.w, pick.r.id, before.shown, viaBack]));
  await goBy(ja, link(pick.r.id));
  await goBy(ja, '.tools a[data-pp]');
  const viaHead = await stateOf(ja, pick.r.id);
  ok('the header link on that section page returns to the same filters and row too', returned(viaHead), JSON.stringify(viaHead));
  await ja.close();

  const atDefault = (s) => s.show === 'all' && s.len === '0,9999' && s.tag === '' && s.word === '' && s.shown === rows.length;
  for (const [kind, deep] of [['section', main.at(-3)], ['small practice', small.at(-20)]]) {
    const jc = await open(`/practices/#row-${deep.id}`, { context: await fresh() });
    await wait(400);
    const s = await stateOf(jc, deep.id);
    ok(`a first load of /practices/ with the address of a ${kind} row marks it and shows it in the window, with each filter at its default`, atDefault(s) && s.at && s.marked === 1 && s.seen, JSON.stringify([deep.id, s]));
    await jc.close();
  }

  const jd = await open('/practices/', { context: await fresh() });
  await (await front(jd)).click('[data-show="starred"]');
  await jd.goto(`${base}/v/4/`, { waitUntil: 'load' });
  await jd.goto(`${base}/practices/#row-${main.at(-3).id}`, { waitUntil: 'load' });
  await wait(400);
  const hiddenRow = await stateOf(jd, main.at(-3).id);
  ok('when the kept filters hide the row of the address, the filters stay as they were and no row is marked', hiddenRow.show === 'starred' && hiddenRow.shown === 0 && hiddenRow.marked === 0, JSON.stringify(hiddenRow));
  await jd.close();

  const je = await open('/practices/', { context: await fresh() });
  const begun = small[5];
  const inOne = await arrive(je, () => je.click(link(begun.id)));
  const keyNow = () => je.evaluate(() => window.mfPara?.key ?? null);
  for (let i = 0; i < 2; i++) {
    const was = await keyNow();
    await je.keyboard.press('ArrowRight');
    await je.waitForFunction((was) => window.mfPara?.key !== was, { timeout: 3000 }, was).catch(() => {});
  }
  const onScreen = await keyNow();
  const backSeen = await je.evaluate(() => { const a = document.querySelector('p.back a[data-back]'); if (!a) return false; const b = a.getBoundingClientRect(); return a.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && b.width > 0 && b.top >= 0 && b.bottom <= innerHeight; });
  ok('in the one-at-a-time mode at 1409 x 749 the link back is visible', inOne.on && backSeen, JSON.stringify([inOne.on, onScreen, backSeen]));
  if (backSeen) {
    await goBy(je, 'p.back a[data-back]');
    const s = await stateOf(je, onScreen);
    ok('the link back from the one-at-a-time mode marks the row of the practice on the screen, not of the one that the reader opened', onScreen?.startsWith('aux:') && onScreen !== begun.id && s.path === '/practices/' && s.at && s.marked === 1 && s.seen, JSON.stringify([begun.id, onScreen, s]));
  }
  await je.close();

  const some = picks.filter((x) => x.set.length >= 2 && x.set.length <= 30).sort((a, b) => Number(b.set.some((y) => y.small)) - Number(a.set.some((y) => y.small)) || b.set.length - a.set.length)[0];
  const filtered = async (word) => {
    const p = await open('/practices/', { context: await fresh() });
    await (await front(p)).click('input[data-name]');
    await p.keyboard.type(word);
    await wait(150);
    return p;
  };
  // The random buttons keep the reader in the same kind of page (run 27). A press of "Random practice" on another page: where it lands,
  // the pages that load on the way, and the two switches. The filters of /practices/ steer only the button on that page.
  const sectionPaths = sectionRows.map((r) => decodeURIComponent(r.href));
  const rolled = async (p, sel) => {
    await front(p);
    const via = [];
    const seen = (req) => { if (req.isNavigationRequest() && req.frame() === p.mainFrame()) via.push(new URL(req.url()).pathname); };
    p.on('request', seen);
    await p.evaluate(() => { window.stale = true; });
    await p.click(sel);
    await p.waitForFunction(() => !window.stale && !location.pathname.startsWith('/practices/') && document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
    await p.waitForFunction(() => !!window.mfPara, { timeout: 5000 }).catch(() => {});
    await wait(300);
    p.off('request', seen);
    return { via, ...(await p.evaluate(() => ({ path: decodeURIComponent(location.pathname), anchor: decodeURIComponent(location.hash.slice(1)), flag: sessionStorage.getItem('mfcstcm_para_v1'), one: JSON.parse(sessionStorage.getItem('mfcstcm_one_v1') ?? '{}')[location.pathname] === 1, on: !!window.mfPara?.on, pm: document.documentElement.classList.contains('pm') }))) };
  };
  const direct = (g) => same(g.via, ['/practices/random/', encodeURI(g.path)]);
  const aSection = (g, from) => sectionPaths.includes(g.path) && g.path !== from && g.flag === null && !g.on && !g.pm && direct(g);
  const aSmall = (g) => g.path === appendixPath && small.some((r) => r.id === `aux:${g.anchor}`) && g.flag === null && g.one && g.on && direct(g);

  // The filters that this tab keeps show no row: before run 27 each of these presses ended on /practices/ with "Nothing matches".
  const jr = await filtered('zzzzqqqq');
  const askers = [sectionRows[0], sectionRows.at(-1), stubRows[0], guidePath && { href: guidePath }].filter(Boolean).map((r) => decodeURIComponent(r.href));
  const rolls = [];
  for (let i = 0; i < 30; i++) {
    const from = askers[i % askers.length];
    await jr.goto(base + from, { waitUntil: 'load' });
    const g = await rolled(jr, 'p.back a[data-roll]');
    rolls.push({ from, ...g, right: aSection(g, from) });
  }
  const wrong = rolls.filter((g) => !g.right);
  ok('30 presses of "Random practice" on section pages (a first row, a last row, a stub and the section about what to do when, where the book has them) each open a section row that is no stub and not that page, as a normal page, with /practices/ not on the way and its filters not in the pick', askers.length >= 2 && !wrong.length && new Set(rolls.map((g) => g.path)).size >= 8, `${new Set(rolls.map((g) => g.path)).size} pages; ${JSON.stringify(wrong.slice(0, 2))}`);
  const lastFrom = rolls.at(-1).from;
  await Promise.all([jr.waitForNavigation({ waitUntil: 'load' }), jr.goBack()]);
  ok('Back after "Random practice" goes to the section page that asked', decodeURIComponent(new URL(jr.url()).pathname) === lastFrom, jr.url());

  // The home page: a small practice has the chance of a row there, and it opens alone on the screen. Then each other page is as the reader left it.
  const fromHome = [];
  for (let i = 0; i < 10; i++) {
    await jr.goto(`${base}/`, { waitUntil: 'load' });
    const g = await rolled(jr, 'a[data-roll]');
    fromHome.push({ ...g, right: aSmall(g) || aSection(g, '/') });
  }
  const wrongHome = fromHome.filter((g) => !g.right), smallOnes = fromHome.filter((g) => g.one).length;
  ok('10 presses of "Random practice" on the home page each open a small practice alone on the screen or a section row that is no stub, and at least one is a small practice', !wrongHome.length && smallOnes > 0, `${smallOnes} small; ${JSON.stringify(wrongHome.slice(0, 2))}`);
  for (let i = 0; i < 8 && !(await jr.evaluate(() => !!window.mfPara?.key)); i++) { await jr.goto(`${base}/`, { waitUntil: 'load' }); await rolled(jr, 'a[data-roll]'); }
  const alone = await jr.evaluate(() => !!window.mfPara?.on && !!window.mfPara.key);
  await Promise.all([jr.waitForNavigation({ waitUntil: 'load' }), jr.goBack()]);
  const homeAgain = new URL(jr.url()).pathname;
  await jr.goto(base + sectionRows[0].href, { waitUntil: 'load' });
  await jr.waitForFunction(() => !!window.mfPara, { timeout: 5000 }).catch(() => {});
  const after = await jr.evaluate(() => ({ on: !!window.mfPara?.on, pm: document.documentElement.classList.contains('pm'), bar: (document.querySelector('.bar')?.getClientRects().length ?? 0) > 0, flag: sessionStorage.getItem('mfcstcm_para_v1') }));
  ok('after a random small practice and Back, a section opens as a normal page with its header: Paragraph mode is off', alone && homeAgain === '/' && !after.on && !after.pm && after.bar && after.flag === null, JSON.stringify([alone, homeAgain, after]));
  await jr.close();

  // On /practices/ the r key is the key of its own button: a row that the filters show.
  const jk = await filtered(some.w);
  const targets = (await jk.$$eval('ol.rows li.row', (r) => r.filter((x) => x.getClientRects().length).map((x) => x.querySelector(':scope > a').getAttribute('href')))).map((h) => decodeURIComponent(h));
  await jk.evaluate(() => document.activeElement?.blur());
  await Promise.all([jk.waitForNavigation({ waitUntil: 'load' }).catch(() => {}), jk.keyboard.press('r')]);
  await wait(300);
  const byKey = await jk.evaluate(() => decodeURIComponent(location.pathname + location.hash));
  ok('the r key on /practices/ opens a row that the filters show, not a random section', targets.length >= 2 && targets.length <= 30 && targets.includes(byKey), JSON.stringify([some.w, targets.length, byKey]));
  await jk.close();
  const jn = await filtered('zzzzqqqq');
  await jn.evaluate(() => document.activeElement?.blur());
  await jn.keyboard.press('r');
  await jn.click('[data-random-practice]');
  await wait(500);
  const none = await jn.evaluate(() => ({ path: location.pathname, empty: (document.querySelector('p.empty')?.getClientRects().length ?? 0) > 0 }));
  ok('when the filters show no row, the r key and the button of /practices/ leave the reader on the page, with the empty line in view', none.path === '/practices/' && none.empty, JSON.stringify(none));
  await jn.close();

  for (const [w, h, touch] of [[1409, 749, false], [1061, 749, false], [390, 844, true]]) {
    for (const path of ['/v/4/', main[0].href, ...(w < 1409 ? ['/', '/practices/'] : [])]) {
      const p = await open(null, { w, h, touch, context: await fresh() });
      await seedStars(p, ['p3']);
      await p.evaluateOnNewDocument(() => { localStorage.setItem('mfcstcm_hl_v1', JSON.stringify({ hl: { abcdefghjkmn: { s: 'p3', q: 'a', c: 1, n: '', at: '2026-12-01T10:00:00.000Z', t: '2026-12-01T10:00:00.000Z' } }, gone: {} })); });
      await p.goto(base + path, { waitUntil: 'load' });
      const g = await p.evaluate(() => {
        const a = document.querySelector('.tools a[data-pp]'), boxes = [...document.querySelectorAll('.tools > *')].filter((x) => x.getClientRects().length).map((x) => x.getBoundingClientRect());
        const hit = boxes.some((x, i) => boxes.slice(i + 1).some((y) => x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5));
        return { over: document.documentElement.scrollWidth - innerWidth, shown: !!a && a.getClientRects().length > 0 && getComputedStyle(a).visibility === 'visible' && a.getBoundingClientRect().right <= innerWidth, hit };
      });
      ok(w === 1409 ? `with a star and a highlight, the header of ${path} at 1409 px shows the link to the practice page, with no sideways scroll and no tool over another` : `with a star and a highlight, ${path} has no sideways scroll at ${w} px`, g.over <= 0 && (w !== 1409 || (g.shown && !g.hit)), JSON.stringify(g));
      await p.close();
    }
  }
  ok('no script error came from the practices', errors.length === errorsBefore, errors.slice(errorsBefore, errorsBefore + 3).join(' | '));
  await pr.close();
  await pHome.close();
}
// ---------- practices (end) ----------

// ---------- glossary (begin) ----------
const gl = await open('/glossary/');
const glStats = await gl.evaluate(() => ({
  total: document.querySelectorAll('.glossary-list .sub').length,
  markLinks: document.querySelectorAll('.glossary-mark a').length,
  cats: document.querySelectorAll('[data-glossary-cat]').length,
  fitsWide: document.documentElement.scrollWidth <= innerWidth,
}));
ok('the glossary page lists terms, topic filters and Mark’s own definition links, with no sideways scroll at 1409 px', glStats.total >= 100 && glStats.markLinks >= 5 && glStats.cats === 7 && glStats.fitsWide, JSON.stringify(glStats));
const glOrder = await gl.evaluate(() => {
  const [first, rest] = [...document.querySelectorAll('.glossary-group')].map((g) => [...g.querySelectorAll('.sub')].map((x) => ({ id: x.id, term: x.querySelector('h2').textContent.trim(), sections: Number(x.dataset.sections), uses: Number(x.dataset.uses), shown: x.querySelector('.glossary-uses')?.textContent ?? '' })));
  const names = rest.map((x) => x.term);
  const ids = [...document.querySelectorAll('.glossary-list .sub')].map((x) => x.id);
  return {
    first: first.length,
    falls: first.every((x, i) => i === 0 || x.sections <= first[i - 1].sections),
    counts: first.every((x) => x.sections > 0 && x.uses >= x.sections && x.shown.includes(`${x.sections} section`) && x.shown.includes(`${x.uses} use`)),
    cut: Math.max(...rest.filter((x) => !['eg', 'ie'].includes(x.id)).map((x) => x.sections)) <= first.at(-1).sections,
    everyday: ['eg', 'ie'].every((id) => rest.some((x) => x.id === id)),
    restSorted: names.join('|') === [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).join('|'),
    unique: new Set(ids).size === ids.length,
  };
});
ok('the glossary shows the 25 terms in the most sections first (without e.g. and i.e.), each with its counts, then the rest from A to Z, each term once', glOrder.first === 25 && glOrder.falls && glOrder.counts && glOrder.cut && glOrder.everyday && glOrder.restSorted && glOrder.unique, JSON.stringify(glOrder));
await gl.click('[data-glossary-cat="math"]');
const mathCount = await gl.$$eval('.glossary-list .sub', (xs) => xs.filter((x) => !x.hidden).length);
ok('the glossary topic filter narrows to that topic', mathCount > 10 && mathCount < glStats.total, `${mathCount} of ${glStats.total}`);
await gl.click('[data-glossary-cat="all"]');
await gl.type('[data-glossary-filter]', 'nonmonotonic');
await new Promise((r) => setTimeout(r, 90));
const searchCount = await gl.$$eval('.glossary-list .sub', (xs) => xs.filter((x) => !x.hidden).length);
ok('the glossary search box filters terms as you type', searchCount >= 1 && searchCount <= 5, `${searchCount} left`);
const glHeads = await gl.$$eval('.glossary-group', (gs) => gs.map((g) => ({ shown: getComputedStyle(g).display !== 'none', match: [...g.querySelectorAll('.sub')].some((x) => !x.hidden) })));
ok('a glossary group with no match hides its heading', glHeads.every((g) => g.shown === g.match) && glHeads.some((g) => !g.shown), JSON.stringify(glHeads));
const glNar = await open('/glossary/', { w: 390, h: 844, touch: true });
ok('the glossary page has no sideways scroll at 390 px', await glNar.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
// ---------- glossary (end) ----------

// ---------- header: Home, one word for each volume, the random section (begin) ----------
const isSection = (r) => /^\/v\/\d+\/[^/]+\/$/.test(r);
const volTitles = (await home.$$eval('.map a[aria-label]', (a) => a.map((x) => x.getAttribute('aria-label').match(/^Volume (\d+): (.*)$/s).slice(1)))).filter(([n]) => n !== '0');
const crumbPage = await open(null, { context: await fresh() });
const crumbFaults = [];
for (const [n, title] of volTitles) {
  await crumbPage.goto(base + routes.find((r) => r.startsWith(`/v/${n}/`) && isSection(r)), { waitUntil: 'domcontentloaded' });
  const c = await crumbPage.$$eval('.bar nav a', (a) => a.map((x) => ({ text: x.textContent, href: x.getAttribute('href'), full: x.getAttribute('data-tip'), title: x.hasAttribute('title') })));
  const word = c[1]?.text.match(/^\d+ (\p{L}+)$/u)?.[1];
  if (c[0]?.text !== 'Home' || c[0].href !== '/' || !word || !title.split(/[^\p{L}]+/u).includes(word) || c[1].full !== (c[1].text === `${n} ${title}` ? null : `${n} ${title}`) || c.some((x) => x.title) || c[1].href !== `/v/${n}/`) crumbFaults.push(`${n}: ${JSON.stringify(c.slice(0, 2))}`);
}
ok('the header starts with Home, and each volume has one word of its own title there, with the whole title as its label (no label when the word is the whole title, and no title attribute)', volTitles.length === 9 && !crumbFaults.length, crumbFaults.slice(0, 3).join(' | '));
const longest = volTitles.reduce((a, b) => (b[1].length > a[1].length ? b : a))[0];
const withParent = [];
for (const r of routes.filter((x) => x.startsWith(`/v/${longest}/`) && isSection(x))) {
  await crumbPage.goto(base + r, { waitUntil: 'domcontentloaded' });
  if (await crumbPage.$$eval('.bar nav a', (a) => a.length) === 3) { withParent.push(r); break; }
}
const cut = await crumbPage.$$eval('.bar nav a > span', (a) => a.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent));
ok('at 1409 px no part of the header path is cut short in the volume with the longest title', withParent.length === 1 && !cut.length, `${withParent[0]} ${cut.join(' | ')}`);

const pool = JSON.parse(readFileSync(join(DIST, 'random/index.html'), 'utf8').match(/const routes = (\[.*\]);/)[1]);
const sections = routes.filter(isSection);
const fillers = new Set(sections.filter((r) => readFileSync(join(DIST, r, 'index.html'), 'utf8').includes('class="k filler"')));
ok('the random page holds each section that is not a stub, and no other address', fillers.size > 0 && pool.length === sections.length - fillers.size && pool.every((r) => sections.includes(r) && !fillers.has(r)), `${pool.length} of ${sections.length}, ${fillers.size} stubs`);
const dice = (p) => p.$eval('.tools [data-random]', (a) => ({ shown: a.getClientRects().length > 0, href: a.getAttribute('href'), name: a.getAttribute('aria-label') }));
const rnd = await open('/v/4/p3/', { context: await fresh() });
const d = await dice(rnd);
const roll = (p) => p.$eval('.doors a[href="/random/"]', (a) => ({ shown: a.getClientRects().length > 0, text: a.textContent, die: !!a.querySelector('svg'), row: !!a.closest('li').querySelector('a[href="/contents/"]') }));
const homeRoll = await roll(home);
ok('each page but the home page has the die in the header, and the home page has it under the tour, at the end of the row of the table of contents', d.shown && d.href === '/random/' && d.name === 'Random section' && !(await home.$('.tools [data-random]')) && homeRoll.shown && homeRoll.die && homeRoll.row && homeRoll.text === 'Random section', JSON.stringify([d, homeRoll]));
// Below 700 px the header has no die, so the end panel of each section page has the link in the row with "Mark as read" and "Star", at each width.
const endRoll = (p) => p.$eval('.end a.roll[href="/random/"]', (a) => { const r = a.getBoundingClientRect(); return { shown: a.getClientRects().length > 0, text: a.textContent, words: a.innerText.trim(), name: a.getAttribute('aria-label'), die: !!a.querySelector('svg'), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), row: a.parentElement.matches('.acts') && !!a.previousElementSibling?.matches('[data-star]') && !a.nextElementSibling, tops: [...a.parentElement.children].map((x) => Math.round(x.getBoundingClientRect().top)) }; });
const oneLine = (g) => g.tops.length === 3 && new Set(g.tops).size === 1;
const noEndRoll = sections.filter((r) => !/<nav class="end"[^>]*>\s*<div class="acts"[^>]*>(?:(?!<\/div>)[\s\S])*<a class="roll" href="\/random\/"/.test(readFileSync(join(DIST, r, 'index.html'), 'utf8')));
const wideRoll = await endRoll(rnd);
ok('the end panel of each section page has the link "Random section" with the die, in one row with "Mark as read" and "Star"', !noEndRoll.length && wideRoll.shown && wideRoll.die && wideRoll.text === 'Random section' && wideRoll.words === 'Random section' && wideRoll.row && oneLine(wideRoll), `${noEndRoll.slice(0, 3).join(' ')} ${JSON.stringify(wideRoll)}`);
const rollPhone = await open('/v/4/p3/', { w: 390, h: 844, touch: true, context: await fresh() });
const phoneDie = await dice(rollPhone);
const phoneRoll = await endRoll(rollPhone);
ok('at 390 x 844 with touch the header has no die, and the link is in that row as "Random", 44 px high or more and inside the window', !phoneDie.shown && phoneRoll.shown && phoneRoll.text === 'Random section' && phoneRoll.name === 'Random section' && phoneRoll.words === 'Random' && oneLine(phoneRoll) && phoneRoll.h >= 44 && phoneRoll.left >= 0 && phoneRoll.right <= 390, JSON.stringify([phoneDie, phoneRoll]));
// "★ Starred" is the widest label of the row, and the section is not read: the three must still be one row.
await rollPhone.$eval('.acts [data-star]', (b) => b.click());
const starredRow = await rollPhone.evaluate(() => ({ labels: [...document.querySelector('.acts').children].map((x) => x.innerText.trim()), tops: [...document.querySelector('.acts').children].map((x) => Math.round(x.getBoundingClientRect().top)), over: document.documentElement.scrollWidth - innerWidth }));
ok('at 390 px the row is still one row with the star on, with no sideways scroll', starredRow.labels.join('|') === 'Mark as read|★ Starred|Random' && oneLine(starredRow) && starredRow.over <= 0, JSON.stringify(starredRow));
const tapped = [];
for (let i = 0; i < 3; i++) {
  await rollPhone.goto(`${base}/v/4/p3/`, { waitUntil: 'load' });
  await Promise.all([rollPhone.waitForNavigation({ waitUntil: 'load' }), (await front(rollPhone)).tap('.end a.roll')]);
  if (!isSection(new URL(rollPhone.url()).pathname)) await rollPhone.waitForNavigation({ waitUntil: 'load' });
  tapped.push(new URL(rollPhone.url()).pathname);
}
ok('on a phone a tap on that link opens a section that is not a stub, and not the section the reader was on', tapped.every((r) => pool.includes(r) && r !== '/v/4/p3/'), tapped.join(' '));
await rollPhone.close();
const landed = [];
for (let i = 0; i < 6; i++) {
  await rnd.goto(`${base}/v/4/p3/`, { waitUntil: 'load' });
  await Promise.all([rnd.waitForNavigation({ waitUntil: 'load' }), i % 2 ? rnd.keyboard.press('r') : rnd.click('.tools [data-random]')]);
  if (!isSection(new URL(rnd.url()).pathname)) await rnd.waitForNavigation({ waitUntil: 'load' });
  landed.push(new URL(rnd.url()).pathname);
}
ok('the die and the r key open a section that is not a stub', landed.every((r) => pool.includes(r)) && new Set(landed).size > 1, landed.join(' '));
// With this value of Math.random the page picks /v/4/p3/ itself, unless it takes the reader's samePage page out of the list first.
const samePage = await open(null, { context: await fresh() });
await samePage.evaluateOnNewDocument((x) => { Math.random = () => x; }, (pool.indexOf('/v/4/p3/') + 0.5) / pool.length);
await samePage.goto(`${base}/v/4/p3/`, { waitUntil: 'load' });
await Promise.all([samePage.waitForNavigation({ waitUntil: 'load' }), samePage.click('.tools [data-random]')]);
if (!isSection(new URL(samePage.url()).pathname)) await samePage.waitForNavigation({ waitUntil: 'load' });
const ownTo = new URL(samePage.url()).pathname;
ok('the random section is never the page the reader was on', pool.includes('/v/4/p3/') && pool.includes(ownTo) && ownTo !== '/v/4/p3/', ownTo);
await Promise.all([rnd.waitForNavigation({ waitUntil: 'load' }), rnd.goBack()]);
ok('Back after a random section goes to the page before it', new URL(rnd.url()).pathname === '/v/4/p3/', rnd.url().replace(base, ''));
ok('r with Alt, Control or Command does not open a random section', await stays(rnd, async () => { for (const k of ['Alt', 'Control', 'Meta']) { await rnd.keyboard.down(k); await rnd.keyboard.press('r'); await rnd.keyboard.up(k); } }));
await rnd.keyboard.press('/');
await rnd.waitForSelector('#search[open]');
ok('r does nothing while search is open', await stays(rnd, async () => { await rnd.keyboard.type('rr'); }));
await rnd.keyboard.press('Escape');
await filt.focus('[data-filter]');
ok('r does nothing while the reader types in the filter box of a page', await stays(filt, async () => { await filt.keyboard.type('rr'); }) && await filt.$eval('[data-filter]', (i) => i.value.endsWith('rr')));
const rndNar = await open('/v/4/p3/', { w: 390, h: 844, touch: true, context: await fresh() });
const rndHome = await open('/', { w: 390, h: 844, touch: true, context: await fresh() });
const oneRow = await rndHome.$$eval('.tools > *', (t) => new Set(t.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().top))).size);
ok('at 390 px the header of a section page has no die, the home page has the link in its list, and the home header is one row', !(await dice(rndNar)).shown && (await roll(rndHome)).shown && oneRow === 1, `${oneRow} rows`);
// A reader with stars and highlights has the widest header.
for (const w of [1409, 1180, 1100, 1061]) {
  const p = await open(null, { w, context: await fresh() });
  await seedStars(p, ['p3']);
  await p.evaluateOnNewDocument(() => { localStorage.setItem('mfcstcm_hl_v1', JSON.stringify({ hl: { abcdefghjkmn: { s: 'p3', q: 'a', c: 1, n: '', at: '2026-12-01T10:00:00.000Z', t: '2026-12-01T10:00:00.000Z' } }, gone: {} })); });
  await p.goto(`${base}/`, { waitUntil: 'load' });
  const full = await p.evaluate(() => { const t = document.querySelector('.tools').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('.title h1')); const shown = (s) => getComputedStyle(document.querySelector(s)).display !== 'none'; return { links: shown('[data-stars]') && shown('[data-hls]'), free: [...r.getClientRects()].every((x) => x.right <= t.left || x.top >= t.bottom || x.bottom <= t.top), last: Math.max(...[...document.querySelectorAll('.vol')].map((v) => v.getBoundingClientRect().bottom)) }; });
  ok(`with a star and a highlight, the tools do not cover the home title at ${w} px${w === 1409 ? ', and the nine volumes are in view at 1409 x 749' : ''}`, full.links && full.free && (w !== 1409 || full.last <= 749), JSON.stringify(full));
  await p.close();
}
for (const w of [720, 901]) {
  const p = await open(null, { w, context: await fresh() });
  await seedStars(p, ['p3']);
  await p.evaluateOnNewDocument(() => { localStorage.setItem('mfcstcm_hl_v1', JSON.stringify({ hl: { abcdefghjkmn: { s: 'p3', q: 'a', c: 1, n: '', at: '2026-12-01T10:00:00.000Z', t: '2026-12-01T10:00:00.000Z' } }, gone: {} })); });
  await p.goto(`${base}/`, { waitUntil: 'load' });
  const side = await p.evaluate(() => ({ page: document.documentElement.scrollWidth, win: innerWidth, links: ['[data-stars]', '[data-hls]'].every((s) => getComputedStyle(document.querySelector(s)).display !== 'none') }));
  ok(`with a star and a highlight, the labels of the home header make no sideways scroll at ${w} px`, side.links && side.page <= side.win, JSON.stringify(side));
  await p.close();
}
// On a phone the search box covers most of the screen, so it has its own close button there.
const sc = await open('/v/4/p3/', { w: 390, h: 844, touch: true, context: await fresh() });
await sc.click('[data-open=search]');
await sc.waitForSelector('#search[open]');
const closeAt = await sc.$eval('#search .close', (b) => { const r = b.getBoundingClientRect(), i = document.querySelector('#search input'), f = i.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), apart: r.left >= f.right, inBox: r.right <= document.querySelector('#search').getBoundingClientRect().right, focus: document.activeElement === i, name: b.getAttribute('aria-label') }; });
await sc.click('#search .close');
const scClosed = await sc.$eval('#search', (d) => !d.open);
await sc.click('[data-open=search]');
await sc.waitForSelector('#search[open]');
await sc.focus('#search .close');
await sc.keyboard.press('Space');
const scKey = await sc.evaluate(() => ({ closed: !document.querySelector('#search').open, typed: document.querySelector('#search input').value }));
const scWide = await home.$eval('#search form', (f) => getComputedStyle(f).display);
ok('at 390 px the search box has a close button beside the field, the field keeps the focus, and a tap or the Space key on the button closes the box; at 1409 px the box has no such button', closeAt.w >= 40 && closeAt.h >= 40 && closeAt.apart && closeAt.inBox && closeAt.focus && closeAt.name === 'Close' && scClosed && scKey.closed && scKey.typed === '' && scWide === 'none', JSON.stringify([closeAt, scClosed, scKey, scWide]));
await sc.close();
const dotFaults = [];
let dots = 0;
for (const r of ['/tour/', '/v/4/', '/v/4/p3/']) {
  await crumbPage.goto(base + r, { waitUntil: 'domcontentloaded' });
  const d = await crumbPage.evaluate(() => { const a = [...document.querySelectorAll('main a')].find((x) => x.textContent === 'Original'), n = a?.nextSibling, pdf = a?.nextElementSibling; return { original: !!a, pdf: !!pdf && pdf.matches('a[download]'), between: n?.nodeType === 3 ? n.textContent : null }; });
  if (d.pdf) dots++;
  if (!d.original || (d.pdf && d.between !== ' · ')) dotFaults.push(`${r}: ${JSON.stringify(d)}`);
}
ok(`a dot stands between the Original link and the PDF link in the first line (${dots} of 3 pages have a PDF link in this build)`, !dotFaults.length, dotFaults.join(' | '));
// ---------- header: Home, one word for each volume, the random section (end) ----------

// glossary hover (begin)
{
  const errorsBefore = errors.length;
  const cards = JSON.parse(readFileSync(join(DIST, 'glossary-cards.json'), 'utf8'));
  let route = null, id = null;
  for (const f of readdirSync(DIST, { recursive: true }).filter((f) => /^v[\\/][^\\/]+[\\/][^\\/]+[\\/]index\.html$/.test(f))) {
    const h = readFileSync(join(DIST, f), 'utf8');
    if (!h.includes('data-preview=')) continue;
    const n = {};
    for (const m of h.matchAll(/class="gl( gl-first)?" data-gl="([^"]+)"/g)) { n[m[2]] = (n[m[2]] ?? 0) + 1; if (m[1]) n[`first:${m[2]}`] = 1; }
    const found = Object.keys(cards).filter((k) => n[k] >= 2 && n[`first:${k}`]);
    const best = found.find((k) => cards[k].see?.length) ?? (route ? null : found[0]);
    if (best) { route = '/' + f.slice(0, -10); id = best; if (cards[best].see?.length) break; }
  }
  ok('found a section page with a glossary word that has two marks, and a link with a preview', !!route, route ?? 'none');
  const first = `.gl-first[data-gl="${id}"]`, later = `.gl[data-gl="${id}"]:not(.gl-first)`;
  const point = async (p, sel, nth = 0) => {
    const pt = await p.evaluate((sel, nth) => {
      const el = document.querySelectorAll(sel)[nth];
      el.scrollIntoView({ block: 'center' });
      const r = el.getClientRects()[0];
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel, nth);
    await wait(150);
    return pt;
  };
  const hoverOn = async (p, sel, nth = 0) => { const pt = await point(p, sel, nth); await p.mouse.move(pt.x, pt.y); return pt; };
  const away = async (p) => { await p.mouse.move(2, 2); await wait(500); };
  const line = (p, sel) => p.$eval(sel, (e) => { const s = getComputedStyle(e); return { line: s.textDecorationLine, style: s.textDecorationStyle, cursor: s.cursor }; });
  const cardNow = (p) => p.evaluate(() => {
    const c = document.querySelector('#card');
    return { hidden: c.hidden, b: c.querySelector('b')?.textContent, p: c.querySelector('p')?.textContent, small: [...c.querySelectorAll('small')].map((s) => s.textContent), hrefs: [...c.querySelectorAll('a')].map((a) => a.getAttribute('href')), texts: [...c.querySelectorAll('a')].map((a) => a.textContent), gl: !!c.querySelector('.gl-links'), book: c.querySelectorAll('.gl-links')[1]?.firstChild?.textContent };
  });
  const cardUp = (p) => p.waitForSelector('#card:not([hidden])', { timeout: 2000 }).then(() => true, () => false);
  const noCard = async (p) => { await wait(600); return p.$eval('#card', (c) => c.hidden); };

  if (route) {
    const mouse = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: [...(process.env.CI ? ['--no-sandbox'] : []), '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'] });
    const hx = await mouse.createBrowserContext();
    const g = await open(route, { context: hx });
    await front(g);
    const have = await g.evaluate((first, later) => ({ first: document.querySelectorAll(first).length, later: document.querySelectorAll(later).length, inLink: document.querySelectorAll('a .gl, .gl a, h1 .gl, h2 .gl, h3 .gl, h4 .gl, code .gl, pre .gl').length, tabindex: document.querySelectorAll('.gl[tabindex]').length }), first, later);
    ok('the page has one first mark and a later mark of the word, no mark inside a link, heading or code, and none can take focus', have.first === 1 && have.later >= 1 && have.inLink === 0 && have.tabindex === 0, JSON.stringify(have));
    const bad = [];
    for (const f of readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith('.html'))) {
      const h = readFileSync(join(DIST, f), 'utf8');
      if (h.includes('class="gl') && /<(a|h[1-6]|code|pre)\b[^>]*>(?:(?!<\/\1>)[\s\S])*?class="gl[ "]/.test(h)) bad.push(f);
    }
    ok('in the built pages no glossary mark is inside a link, a heading, code or pre', !bad.length, bad.slice(0, 3).join(', '));

    const before = { first: await line(g, first), later: await line(g, later) };
    ok('the first mark has a dotted underline, and a later mark of the word has none', before.first.line.includes('underline') && before.first.style === 'dotted' && before.later.line === 'none', JSON.stringify(before));
    const linkUnder = await g.$eval('.prose a[data-preview]', (a) => getComputedStyle(a).textDecorationStyle);
    ok('a link keeps its solid underline, so the dotted mark is clearly weaker', linkUnder === 'solid', linkUnder);

    await hoverOn(g, first);
    ok('a mouse on the first mark shows the card', await cardUp(g));
    const c1 = await cardNow(g);
    ok('the card holds the headword, the definition of that word, "Unofficial definition", and a link "Glossary" to /glossary/#id', c1.b === cards[id].term && c1.p === cards[id].def && c1.small.includes('Unofficial definition') && c1.hrefs.some((h, i) => h.endsWith(`/glossary/#${id}`) && c1.texts[i] === 'Glossary'), JSON.stringify(c1).slice(0, 300));
    const sees = cards[id].see ?? [];
    ok('the card has "In the book:" and one link for each "see" entry of the word', sees.length > 0 && sees.every((s, i) => c1.hrefs.includes(s.href) && c1.texts.includes(s.title)) && c1.book === 'In the book: ', `${sees.length} entries`);
    const hov = await line(g, first);
    ok('a hovered mark has a dotted line and the help cursor', hov.style === 'dotted' && hov.cursor === 'help', JSON.stringify(hov));
    const link = await g.evaluate(() => { const r = document.querySelector('#card a').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await g.mouse.move(link.x, link.y, { steps: 6 });
    await wait(400);
    ok('the card stays open while the mouse is on it, so its links can be clicked', !(await cardNow(g)).hidden);
    await away(g);
    ok('the card closes when the mouse leaves', await g.$eval('#card', (c) => c.hidden));

    await hoverOn(g, later);
    ok('a mouse on a later mark shows the card too, and the mark has the dotted line', (await cardUp(g)) && (await line(g, later)).style === 'dotted' && (await cardNow(g)).b === cards[id].term);
    await away(g);
    ok('a later mark has no line again once the mouse leaves', (await line(g, later)).line === 'none');

    const pt = await point(g, first);
    await g.mouse.move(2, 2);
    await g.mouse.down();
    await g.mouse.move(pt.x, pt.y, { steps: 4 });
    ok('no card while a mouse button is down', await noCard(g));
    await g.mouse.up();
    await away(g);
    const pt2 = await point(g, later);
    await g.evaluate(() => getSelection().selectAllChildren(document.querySelector('.prose p')));
    await g.mouse.move(2, 2);
    await g.mouse.move(pt2.x, pt2.y, { steps: 4 });
    ok('no card while the page has a text selection', await noCard(g));
    await g.evaluate(() => getSelection().removeAllRanges());
    await away(g);

    await hoverOn(g, '.prose a[data-preview]');
    ok('a link with a preview shows its own card, with no glossary line or link', await cardUp(g) && await g.evaluate(() => { const c = document.querySelector('#card'); return !c.querySelector('.gl-links') && ![...c.querySelectorAll('small')].some((s) => s.textContent === 'Unofficial definition') && c.querySelector('b').textContent.length > 2; }));
    await away(g);

    await g.click('[data-open="look"]');
    ok('the Aa box has a row "Glossary hints" with On and Off, and On is set', await g.evaluate(() => { const r = document.querySelector('.look-row[data-look=gloss]'); return getComputedStyle(r).display !== 'none' && r.querySelector('span').textContent === 'Glossary hints' && [...r.querySelectorAll('[role=radio]')].map((b) => b.textContent).join() === 'On,Off' && r.querySelector('[aria-checked=true]').textContent === 'On'; }));
    await g.click('.look-row[data-look=gloss] [data-v=off]');
    await g.keyboard.press('Escape');
    const off = { attr: await g.evaluate(() => document.documentElement.dataset.gloss), first: await line(g, first), stored: await g.evaluate(() => JSON.parse(localStorage.mfcstcm_look_v1)) };
    ok('Off sets data-gloss="off", removes the line, and is stored with the other look choices', off.attr === 'off' && off.first.line === 'none' && off.stored.gloss === 'off' && off.stored.theme === 'auto', JSON.stringify(off));
    await hoverOn(g, first);
    ok('with the switch off a mouse on a mark shows no card and no help cursor', (await noCard(g)) && (await line(g, first)).cursor !== 'help');
    await away(g);
    await g.reload({ waitUntil: 'load' });
    ok('after a reload the switch is still off', await g.evaluate(() => document.documentElement.dataset.gloss === 'off') && (await line(g, first)).line === 'none');
    await g.click('[data-open="look"]');
    ok('the box shows Off as set', await g.$eval('.look-row[data-look=gloss] [aria-checked=true]', (b) => b.textContent === 'Off'));
    await g.click('.look-row[data-look=gloss] [data-v=on]');
    await g.keyboard.press('Escape');
    await hoverOn(g, first);
    ok('On brings the line and the card back', (await cardUp(g)) && (await line(g, first)).style === 'dotted' && await g.evaluate(() => !document.documentElement.hasAttribute('data-gloss')));
    await away(g);
    await g.evaluate(() => localStorage.setItem('mfcstcm_look_v1', JSON.stringify({ theme: 'light', size: 'm', font: 'serif', width: 'medium' })));
    await g.reload({ waitUntil: 'load' });
    ok('a look choice stored before this switch existed means On', (await line(g, first)).style === 'dotted' && await g.evaluate(() => document.documentElement.dataset.theme === 'light' && !document.documentElement.dataset.gloss));
    // A browser shows a title attribute after 1 to 2 seconds, so the die has its own label.
    const tp = await front(await open(route, { context: hx }));
    const tipNow = () => tp.$eval('.tools [data-random]', (a) => { const s = getComputedStyle(a, '::after'); return { title: a.hasAttribute('title'), text: s.content, shown: s.visibility === 'visible' && s.opacity === '1' }; });
    await away(tp);
    const tipBefore = await tipNow();
    const dieAt = await tp.$eval('.tools [data-random]', (a) => { const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await tp.mouse.move(dieAt.x, dieAt.y);
    await wait(500);
    const tipOn = await tipNow();
    await away(tp);
    const tipAfter = await tipNow();
    ok('the die shows its label half a second after the mouse arrives, has no title attribute, and hides the label when the mouse leaves', !tipBefore.title && !tipBefore.shown && tipOn.shown && tipOn.text.includes('Random section (r)') && !tipAfter.shown, JSON.stringify([tipBefore, tipOn, tipAfter]));
    await tp.close();
    // The words of the header path and three more tools have the same label as the die.
    const longVol = volTitles.find(([, t]) => /\s/.test(t.trim()));
    for (const w of [1409, 1024]) {
      const lp = await open(null, { w, context: await mouse.createBrowserContext() });
      await seedStars(lp, ['p3']);
      await lp.evaluateOnNewDocument(() => { localStorage.setItem('mfcstcm_hl_v1', JSON.stringify({ hl: { abcdefghjkmn: { s: 'p3', q: 'a', c: 1, n: '', at: '2026-12-01T10:00:00.000Z', t: '2026-12-01T10:00:00.000Z' } }, gone: {} })); });
      await lp.goto(base + routes.find((r) => r.startsWith(`/v/${longVol[0]}/`) && isSection(r)), { waitUntil: 'load' });
      await front(lp);
      const faults = [];
      for (const [sel, want] of [['.bar nav a:first-child', ''], ['.bar nav a:nth-of-type(2)', `${longVol[0]} ${longVol[1]}`], ['.tools [data-stars]', 'Starred'], ['.tools [data-hls]', 'Highlights'], ['.tools [data-open=look]', 'Text and colours']]) {
        const at = await lp.$eval(sel, (a) => { const r = a.getBoundingClientRect(); return { x: r.left + Math.min(r.width, 40) / 2, y: r.top + r.height / 2 }; });
        await away(lp);
        await lp.mouse.move(at.x, at.y);
        await wait(500);
        const t = await lp.$eval(sel, (a) => { const s = getComputedStyle(a, '::after'), r = a.getBoundingClientRect(); const wide = parseFloat(s.width) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + 2, left = r.left + parseFloat(s.left); return { title: a.hasAttribute('title'), tip: a.getAttribute('data-tip') ?? '', own: a.textContent.trim(), text: s.content, shown: s.visibility === 'visible' && s.opacity === '1', left: Math.round(left), right: Math.round(left + wide), top: Math.round(r.bottom + parseFloat(s.top) - r.height), bar: Math.round(document.querySelector('.bar').getBoundingClientRect().bottom), page: document.documentElement.scrollWidth, win: innerWidth }; });
        if (t.title || !t.shown || !t.tip || t.tip === t.own || !t.text.includes(want || t.tip) || !(t.left >= 0) || !(t.right <= t.win) || t.page > t.win) faults.push(`${sel}: ${JSON.stringify(t)}`);
      }
      await away(lp);
      ok(`at ${w} px the path words, the Starred link, the Highlights link and Aa each show a label after half a second, inside the window, with no title attribute and no sideways scroll`, !faults.length, faults.slice(0, 2).join(' | '));
      await lp.close();
    }
    await g.close();
    await mouse.close();

    {
      const toMiddle = async (p, sel, nth = 0) => { const pt = await point(p, sel, nth); await wait(100); return pt; };
      const tapAt = async (p, pt) => { await p.touchscreen.tap(pt.x, pt.y); await wait(400); };
      const tapOn = async (p, sel, nth = 0) => tapAt(p, await toMiddle(p, sel, nth));
      const shut = (p) => p.$eval('#card', (c) => c.hidden);
      // A point on plain text of the page: not on the card, a glossary word or a link.
      const plain = (p) => p.evaluate(() => {
        for (const el of document.querySelectorAll('.prose p, .prose li')) {
          for (const r of el.getClientRects()) {
            for (let y = Math.max(r.top + 8, 70); y < Math.min(r.bottom, innerHeight - 90); y += 20) {
              const x = r.left + 40, hit = document.elementFromPoint(x, y);
              if (hit && hit.closest('.prose') && !hit.closest('#card, .gl, a, mark, button')) return { x, y };
            }
          }
        }
        return null;
      });
      const drag = async (p, from, to, moves = 8) => {
        const cdp = await p.createCDPSession();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        for (let i = 1; i <= moves; i++) {
          await wait(16);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / moves, y: from.y + ((to.y - from.y) * i) / moves }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
      };
      const sees = cards[id].see ?? [];
      for (const [w, h] of [[390, 844], [320, 640]]) {
        const at = `at ${w} x ${h} with touch`;
        const t = await front(await open(route, { w, h, touch: true, context: await fresh() }));
        const u = { first: await line(t, first), later: await line(t, later) };
        ok(`${at}, the first use of a glossary word has a dotted underline and a later use has none`, u.first.line.includes('underline') && u.first.style === 'dotted' && u.later.line === 'none', JSON.stringify(u));

        const pt = await toMiddle(t, first);
        await t.touchscreen.tap(pt.x, pt.y);
        const came = await cardUp(t);
        await wait(400);
        const c = await cardNow(t);
        ok(`${at}, a tap on the first use shows the card within 2 seconds, with the headword, the definition, "Unofficial definition", a link "Glossary", "In the book:" and no "Go there"`, came && !c.hidden && c.b === cards[id].term && c.p === cards[id].def && c.small.includes('Unofficial definition') && c.hrefs.some((x, i) => x.endsWith(`/glossary/#${id}`) && c.texts[i] === 'Glossary') && (!sees.length || (c.book === 'In the book: ' && sees.every((s) => c.hrefs.some((x, i) => x === s.href && c.texts[i] === s.title)))) && !c.texts.includes('Go there'), JSON.stringify(c).slice(0, 300));
        const box = await t.$eval('#card', (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: innerWidth, h: innerHeight, page: document.documentElement.scrollWidth }; });
        ok(`${at}, the card is inside the window and the page has no sideways scroll`, box.left >= 0 && box.right <= box.w && box.top >= 0 && box.bottom <= box.h && box.page <= box.w, JSON.stringify(box));

        const out = await plain(t);
        if (out) await tapAt(t, out);
        ok(`${at}, a tap on the text of the page closes the card`, !!out && await shut(t), JSON.stringify(out));
        await tapOn(t, later);
        const open1 = { card: !(await shut(t)), ...(await line(t, later)) };
        ok(`${at}, a tap on a later use shows the card, and the word has a dotted underline while the card is open`, open1.card && open1.line.includes('underline') && open1.style === 'dotted', JSON.stringify(open1));
        const again = await t.$eval(later, (e) => { const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await tapAt(t, again);
        const gone = await noCard(t);
        const after = await line(t, later);
        ok(`${at}, a second tap on the same word closes the card and does not open it again, and the later use has no underline again`, gone && after.line === 'none', JSON.stringify([gone, after]));
        await tapAt(t, again);
        ok(`${at}, a tap on that word while its card is closed opens it`, !(await shut(t)));
        await t.close();

        const two = await front(await open(route, { w, h, touch: true, context: await fresh() }));
        let pair = null;
        const pages = [route, ...routes.filter((r) => /^\/v\/[^/]+\/[^/]+\/$/.test(r) && r !== route)];
        for (const r of pages.slice(0, 60)) {
          if (r !== route) await two.goto(base + r, { waitUntil: 'load' });
          const n = await two.$$eval('.gl', (x) => x.length);
          for (let i = 0; i < Math.min(n, 12) && !pair; i++) {
            await tapOn(two, '.gl', i);
            const next = await two.evaluate((i) => {
              const all = [...document.querySelectorAll('.gl')];
              const j = all.findIndex((e) => {
                if (e.dataset.gl === all[i].dataset.gl) return false;
                const r = e.getClientRects()[0];
                if (!r) return false;
                const x = r.left + r.width / 2, y = r.top + r.height / 2;
                return y > 0 && y < innerHeight && document.elementFromPoint(x, y) === e;
              });
              if (j < 0 || document.querySelector('#card').hidden) return null;
              const r = all[j].getClientRects()[0];
              return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: all[j].dataset.gl, from: all[i].dataset.gl };
            }, i);
            if (next) { await tapAt(two, next); pair = { ...next, page: r, card: await cardNow(two) }; }
          }
          if (pair) break;
        }
        if (pair) ok(`${at}, a tap on a second glossary word while a card is open shows the card of the second word`, !pair.card.hidden && pair.card.b === cards[pair.id].term, JSON.stringify([pair.page, pair.from, pair.id, pair.card.hidden, pair.card.b]));
        else console.log(`skip ${at}, no built page has two different glossary words in view of each other`);
        await two.close();
      }

      const n = await front(await open(route, { w: 390, h: 844, touch: true, context: await fresh() }));
      const s0 = await toMiddle(n, first);
      const y0 = await n.evaluate(() => scrollY);
      await drag(n, s0, { x: s0.x, y: s0.y - 200 });
      const quiet = await noCard(n);
      const y1 = await n.evaluate(() => scrollY);
      ok('with touch, a drag that starts on a glossary word and moves 200 px up scrolls the page and shows no card', quiet && y1 > y0 + 50, JSON.stringify([quiet, y0, y1]));
      await wait(800);
      const s1 = await toMiddle(n, first);
      const cdp = await n.createCDPSession();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [s1] });
      await wait(800);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      ok('with touch, a finger that stays 800 ms on a glossary word shows no card', await noCard(n));
      await n.reload({ waitUntil: 'load' });
      const s2 = await toMiddle(n, first);
      const chosen = await n.evaluate((first) => {
        const word = document.querySelector(first);
        const p = [...document.querySelectorAll('.prose p')].find((e) => !e.contains(word) && e.textContent.trim().length > 20);
        getSelection().selectAllChildren(p);
        return getSelection().toString().length;
      }, first);
      await wait(400);
      const clear = await n.evaluate((pt, first) => document.elementFromPoint(pt.x, pt.y) === document.querySelector(first), s2, first);
      await tapAt(n, s2);
      ok('with touch, a tap on a glossary word while the page has a text selection shows no card', chosen > 0 && clear && await noCard(n), JSON.stringify([chosen, clear]));
      await n.close();

      const m = await front(await open(route, { w: 390, h: 844, touch: true, context: await fresh() }));
      await toMiddle(m, first);
      await m.evaluate((first) => getSelection().selectAllChildren(document.querySelector(first)), first);
      await m.waitForSelector('#hl-bar button[data-c]', { visible: true, timeout: 3000 }).catch(() => {});
      await wait(300);
      const colour = await m.$eval('#hl-bar button[data-c]', (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => null);
      if (colour) await tapAt(m, colour);
      await m.keyboard.press('Escape');
      await m.evaluate(() => getSelection().removeAllRanges());
      await wait(400);
      const marked = await m.$eval(first, (e) => !!(e.closest('mark.hl') || e.querySelector('mark.hl')));
      await tapOn(m, `${first} mark.hl, mark.hl ${first}`).catch(() => {});
      const inHl = { marked, card: await noCard(m), pop: await m.evaluate(() => !!document.querySelector('dialog#hl-pop')?.open) };
      ok('with touch, a tap on a glossary word inside a highlight of the reader opens the box of the highlight and no card', inHl.marked && inHl.card && inHl.pop, JSON.stringify(inHl));
      await m.close();

      const l = await front(await open(route, { w: 390, h: 844, touch: true, context: await fresh() }));
      await tapOn(l, '.prose a[data-preview]');
      const lc = await cardNow(l);
      ok('with touch, a tap on a link with a preview shows the card of that link, with "Go there" and no "Unofficial definition"', !lc.hidden && lc.texts.some((x) => x.includes('Go there')) && !lc.small.includes('Unofficial definition'), JSON.stringify(lc).slice(0, 250));
      await l.close();

      for (const w of [390, 320]) {
        const h = w === 390 ? 844 : 640;
        const a = await front(await open(route, { w, h, touch: true, context: await fresh() }));
        await a.tap('[data-open="look"]');
        await wait(500);
        const row = await a.evaluate(() => { const r = document.querySelector('.look-row[data-look=gloss]'), b = document.querySelector('#look').getBoundingClientRect(); return { shown: getComputedStyle(r).display !== 'none' && r.getClientRects().length > 0, label: r.querySelector('span').textContent, options: [...r.querySelectorAll('[role=radio]')].map((x) => x.textContent).join(), set: r.querySelector('[aria-checked=true]')?.textContent, box: [b.left, b.top, b.right, b.bottom].map(Math.round), win: [innerWidth, innerHeight] }; });
        ok(`at ${w} px with touch, the Aa box is inside the window and has the row "Glossary hints" with On and Off, and On is set`, row.shown && row.label === 'Glossary hints' && row.options === 'On,Off' && row.set === 'On' && row.box[0] >= 0 && row.box[1] >= 0 && row.box[2] <= row.win[0] && row.box[3] <= row.win[1], JSON.stringify(row));
        await a.tap('.look-row[data-look=gloss] [data-v=off]');
        await a.keyboard.press('Escape');
        await wait(300);
        const off = { attr: await a.evaluate(() => document.documentElement.dataset.gloss), line: (await line(a, first)).line, stored: await a.evaluate(() => JSON.parse(localStorage.mfcstcm_look_v1 ?? '{}').gloss) };
        ok(`at ${w} px with touch, Off sets data-gloss="off", removes the underline of the first use and is stored`, off.attr === 'off' && off.line === 'none' && off.stored === 'off', JSON.stringify(off));
        const taps = [];
        for (const sel of [first, later]) { await tapOn(a, sel); taps.push(await noCard(a)); }
        ok(`at ${w} px with touch and "Glossary hints" Off, a tap on a first use or a later use shows no card`, taps.every(Boolean), JSON.stringify(taps));
        await a.reload({ waitUntil: 'load' });
        const kept1 = { attr: await a.evaluate(() => document.documentElement.dataset.gloss), line: (await line(a, first)).line };
        ok(`at ${w} px with touch, the switch is still Off after a reload`, kept1.attr === 'off' && kept1.line === 'none', JSON.stringify(kept1));
        await a.tap('[data-open="look"]');
        await wait(500);
        await a.tap('.look-row[data-look=gloss] [data-v=on]');
        await a.keyboard.press('Escape');
        await wait(300);
        const onLine = await line(a, first);
        await tapOn(a, first);
        ok(`at ${w} px with touch, On brings back the underline and the card`, onLine.style === 'dotted' && onLine.line.includes('underline') && !(await shut(a)), JSON.stringify(onLine));
        await a.close();
      }

      const k = await front(await open(route, { w: 390, h: 844, touch: true, context: await fresh() }));
      await tapOn(k, first);
      const heights = await k.$$eval('#card a', (x) => x.map((e) => `${e.textContent}: ${Math.round(e.getBoundingClientRect().height * 10) / 10}`));
      ok('with touch, each link in the card is 32 px high or more', heights.length > 0 && heights.every((x) => Number(x.split(': ').at(-1)) >= 32), heights.join(', '));
      const gAt = await k.$$eval('#card a', (x) => { const r = x.find((e) => e.textContent === 'Glossary').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await Promise.all([k.waitForNavigation({ waitUntil: 'load' }), k.touchscreen.tap(gAt.x, gAt.y)]);
      await wait(500);
      const there = await k.evaluate((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return { path: location.pathname, hash: location.hash, top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), h: innerHeight }; }, id);
      ok('with touch, a tap on "Glossary" in the card opens /glossary/#id with that term in the window', there.path.endsWith('/glossary/') && there.hash === `#${id}` && there.top >= 0 && there.top < there.h, JSON.stringify(there));
      await k.close();

      // A small phone, and a phone on its side: the window has room for a tall card on neither side of a word in its middle.
      for (const [w, h] of [[320, 568], [844, 390]]) {
        const s = await front(await open(route, { w, h, touch: true, context: await fresh() }));
        const count = Math.min(await s.$$eval('.gl', (x) => x.length), 8);
        const faults = [];
        let inside = 0;
        for (let i = 0; i < count; i++) {
          await tapAt(s, await toMiddle(s, '.gl', i));
          const g = await s.evaluate((i) => {
            const c = document.querySelector('#card'), r = c.getBoundingClientRect(), word = document.querySelectorAll('.gl')[i], rs = [...word.getClientRects()];
            return { id: word.dataset.gl, hidden: c.hidden, card: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], word: [Math.round(rs[0].top), Math.round(rs.at(-1).bottom)], scrolls: c.scrollHeight > c.clientHeight + 1, win: [innerWidth, innerHeight] };
          }, i);
          if (g.scrolls) inside++;
          if (g.hidden || !(g.card[1] >= g.word[1] || g.card[3] <= g.word[0]) || g.card[0] < 0 || g.card[1] < 0 || g.card[2] > g.win[0] || g.card[3] > g.win[1]) faults.push(JSON.stringify(g));
          await s.keyboard.press('Escape');
          await wait(150);
        }
        ok(`at ${w} x ${h} with touch, the card of each of the first ${count} glossary words is inside the window and does not cover the tapped word, and a card with no room scrolls inside (${inside} of them)`, count > 0 && (h > 400 || inside > 0) && !faults.length, faults.slice(0, 2).join(' | '));
        await s.close();
      }

      const pp = await front(await open('/practices/', { w: 390, h: 844, touch: true, context: await fresh() }));
      const appendix = (await pp.$eval('ol.rows li.row.prow a[data-practice]', (a) => a.getAttribute('href'))).split('#')[0];
      const ap = await open(appendix, { context: await fresh() });
      const withWord = await ap.$$eval('.sub[data-p]', (x) => x.filter((e) => e.querySelector('.gl') && e.textContent.length < 700).map((e) => e.dataset.p));
      await ap.close();
      await front(pp);
      const key = withWord[0];
      await Promise.all([pp.waitForNavigation({ waitUntil: 'load' }), pp.tap(`ol.rows li.row[data-id="${key}"] a[data-practice]`)]);
      await pp.waitForFunction(() => window.mfPara?.on && window.mfPara.key, { timeout: 5000 }).catch(() => {});
      await wait(500);
      const word = `.sub[data-p="${key}"] .gl`;
      const start = await pp.evaluate(() => ({ thumb: document.documentElement.classList.contains('pm-thumb'), i: window.mfPara?.i, key: window.mfPara?.key, shown: [...document.querySelectorAll('.sub[data-p]')].filter((e) => e.getClientRects().length).length }));
      const inView = await pp.$eval(word, (e) => { const r = e.getClientRects()[0]; return r && r.top > 60 && r.bottom < document.querySelector('.pm-hud').getBoundingClientRect().top ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
      await tapAt(pp, inView ?? await toMiddle(pp, word));
      const onCard = await pp.evaluate(() => ({ hidden: document.querySelector('#card').hidden, bottom: Math.round(document.querySelector('#card').getBoundingClientRect().bottom), bar: Math.round(document.querySelector('.pm-hud').getBoundingClientRect().top), i: window.mfPara.i }));
      ok('on a phone in the one-practice view, a tap on a glossary word shows the card above the bar and keeps the practice', start.thumb && start.key === key && start.shown === 1 && !onCard.hidden && onCard.bottom <= onCard.bar && onCard.i === start.i, JSON.stringify([key, start, onCard]));
      const from = await pp.evaluate((key) => {
        const bar = document.querySelector('.pm-hud').getBoundingClientRect().top;
        for (let y = 80; y < bar - 10; y += 10) {
          const x = 300, hit = document.elementFromPoint(x, y);
          if (hit?.closest(`.sub[data-p="${key}"]`) && !hit.closest('#card, a, button, .gl')) return { x, y };
        }
        return null;
      }, key);
      if (from) await drag(pp, from, { x: from.x - 200, y: from.y });
      await wait(800);
      const swiped = await pp.evaluate(() => ({ i: window.mfPara.i, hidden: document.querySelector('#card').hidden }));
      ok('on a phone with a card open, a swipe to the left on the text goes to the next practice and no card is open', !!from && swiped.i === start.i + 1 && swiped.hidden, JSON.stringify([from, start.i, swiped]));
      await pp.close();
    }
  }

  const gp = await open('/glossary/');
  const ids = await gp.$$eval('.glossary-list .sub', (xs) => xs.map((x) => ({ id: x.id, cat: x.dataset.cat })));
  const far = ids.at(-1);
  await gp.goto(`${base}/glossary/#${far.id}`, { waitUntil: 'load' });
  await wait(300);
  const arrived = await gp.evaluate((id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { hidden: el.hidden, inView: r.top >= 0 && r.bottom <= innerHeight, target: el.matches(':target'), bg: getComputedStyle(el).backgroundColor }; }, far.id);
  ok('an arrival at /glossary/#id shows that term in the window, with the :target style', !arrived.hidden && arrived.inView && arrived.target && arrived.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(arrived));
  const other = ids.find((x) => x.cat !== ids[0].cat);
  await gp.goto(`${base}/glossary/`, { waitUntil: 'load' });
  await gp.click(`[data-glossary-cat="${ids[0].cat}"]`);
  await gp.evaluate((id) => { location.hash = `#${id}`; }, other.id);
  await wait(300);
  ok('a hash that names a term the topic filter hides clears the filter and shows the term', await gp.evaluate((id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return !el.hidden && r.top >= 0 && r.bottom <= innerHeight; }, other.id));
  await gp.close();
  ok('no script error came from the glossary hover', errors.length === errorsBefore, errors.slice(errorsBefore, errorsBefore + 3).join(' | '));
}
// glossary hover (end)

// ---------- the Suggest link, the owner's name, the counter ----------
const htmls = readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(join(DIST, f), 'utf8')]).filter(([, h]) => !/http-equiv="refresh"/i.test(h));
const lacking = htmls.filter(([, h]) => !h.includes(`href="${SUGGEST}"`) || !/Suggest features <a [^>]*>here</.test(h)).map(([f]) => f);
ok('every page has the Suggest features link', htmls.length > 300 && !lacking.length, `${htmls.length} pages, lacking: ${lacking.slice(0, 3).join(', ')}`);
const named = htmls.filter(([, h]) => /Alex(ander)? Large|alexanderlarge|Alex(’|'|&#39;|&#x27;)s (version|typesetting)|-alex\b/.test(h)).map(([f]) => f);
ok("the owner's name is on the home page and the About page, and nowhere else (the /pdf/ page and its files have no name)", named.sort().join() === 'about/index.html,index.html', named.slice(0, 4).join(', '));
const findable = htmls.filter(([, h]) => !h.includes('<meta name="robots" content="noindex">')).map(([f]) => f);
const ownAddress = htmls.filter(([, h]) => h.includes('<link rel="canonical" href="https://meditationbookdotpage.beauty/')).map(([f]) => f);
ok('search engines can list the home page and the About page, and no other page', findable.sort().join() === 'about/index.html,index.html' && ownAddress.sort().join() === findable.join(), `${findable.slice(0, 4).join(', ')} | ${ownAddress.slice(0, 4).join(', ')}`);
const aboutless = htmls.filter(([, h]) => !/<a data-about href="\/about\/">About this site<\/a>/.test(h)).map(([f]) => f);
ok('every page links to the About page, and the page starts with the owner\'s own words', !aboutless.length && /<h1>About this site<\/h1>.*<p>Hello! <a href="https:\/\/www\.alexanderlarge\.com\/">Alex<\/a> here\.<\/p>/s.test(readFileSync(join(DIST, 'about/index.html'), 'utf8')), aboutless.slice(0, 3).join(', '));
ok("the line under the title links the author's name to his X account", /<a data-author href="https:\/\/x\.com\/meditationstuff">meditationstuff<\/a>/.test(readFileSync(join(DIST, 'index.html'), 'utf8')));
ok('the built pages hold no counter script', !htmls.some(([, h]) => /data-goatcounter=|gc\.zgo\.at/i.test(h)) && /process\.env\.GOATCOUNTER/.test(readFileSync('src/layouts/Base.astro', 'utf8')));

ok('no script errors', !errors.length, errors.slice(0, 5).join(' | '));
await browser.close();
server.close();
console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
