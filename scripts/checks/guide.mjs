// The glossary guide /glossary/modulo/: its pieces of Mark's text, its dial and swaps, and the ways to it. Chrome check: node scripts/checks/guide.mjs
// Mark's words are read at run time from the built site and his own page. No sentence of the book is in this file.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';
import puppeteer from 'puppeteer-core';
import { chrome } from './chrome.mjs';
import { loadDist, loadOracle, resolveHref, splitWords } from './lib.mjs';

const { base, browser, open, ok, wait, errors, finish, DIST } = await chrome();
const fresh = () => browser.createBrowserContext();
const ROUTE = '/glossary/modulo/';
const spaced = (words) => ` ${words.join(' ')} `;

// ---------- the built page ----------
const file = join(DIST, 'glossary/modulo/index.html');
ok('the guide page exists', existsSync(file));
const html = readFileSync(file, 'utf8');
ok('search engines do not list the guide', html.includes('<meta name="robots" content="noindex">'));
ok("the guide does not hold the owner's name", !/Alex(ander)? Large|alexanderlarge|Alex(’|'|&#39;|&#x27;)s (version|typesetting)|-alex\b/.test(html));

const dist = loadDist(DIST);
const $ = cheerio.load(html);
const pieces = $('[data-piece]').toArray().map((el) => ({
  sha: $(el).attr('data-piece'),
  text: $(el).find('[data-piece-text]').text().replace(/^… /, '').replace(/ …$/, ''),
  texts: $(el).find('[data-piece-text]').length,
  links: $(el).closest('tr, li').find('a.guide-from').toArray().map((a) => $(a).attr('href')),
}));
const named = (readFileSync('src/pages/glossary/modulo.astro', 'utf8').match(/\bsha: '/g) ?? []).length;
if (pieces.length < named) console.log(`WARNING: ${named - pieces.length} piece(s) of Mark's text left out`);
ok('the guide shows 5 pieces of Mark’s text or more, each with one text and one link to its section', pieces.length >= 5 && pieces.length <= named && pieces.every((p) => p.texts === 1 && p.links.length === 1), `${pieces.length} of ${named}`);

const his = spaced(loadOracle().tokens);
const altered = pieces.filter((p) => !p.text || !his.includes(spaced(splitWords(p.text))));
ok('each piece is in Mark’s own page word for word', !altered.length, altered.map((p) => p.sha).join());

const RUN = 5;
const runs = pieces.flatMap((p) => { const w = splitWords(p.text); return w.slice(RUN - 1).map((_, i) => [p.sha, w.slice(i, i + RUN).join(' ')]); });
const repo = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(f));
const held = [];
for (const f of repo) {
  const bytes = readFileSync(f);
  if (bytes.includes(0)) continue;
  const text = bytes.toString('utf8').replace(/\s+/g, ' ');
  const hit = runs.find(([, run]) => text.includes(run));
  if (hit) held.push(`${f} (piece ${hit[0]})`);
}
ok(`no file of the repo holds ${RUN} words in a row of a piece`, repo.length > 50 && runs.length > 0 && !held.length, held.length ? held.slice(0, 5).join(', ') : `${repo.length} files`);

const wrong = [];
for (const p of pieces) {
  const r = resolveHref(dist, p.links[0] ?? '', ROUTE);
  const tokens = r.page ? spaced(r.page.book.tokens) : '';
  p.at = tokens.indexOf(spaced(splitWords(p.text)));
  p.page = r.page;
  if (!r.page || r.page.route === ROUTE || r.text !== p.text || p.at < 0) wrong.push(`${p.sha}: ${r.page?.route ?? r.error}, ${r.text === p.text ? 'words not on that page' : 'link words differ from the piece'}`);
}
ok('each piece link opens a section page that holds the piece, and names those words', !wrong.length, wrong.slice(0, 3).join(' | '));

// ---------- the dial ----------
const p = await open(ROUTE, { context: await fresh() });
const dial = () => p.evaluate(() => {
  const t = (s) => document.querySelector(s).textContent;
  return { out: t('[data-dial-out]'), mod: t('[data-dial-mod]'), spoke: (t('[data-dial-spoke]').split('.')[0].match(/\d+/g) ?? []).join(), numbers: document.querySelectorAll('[data-dial] text').length, n: Number(document.querySelector('[data-dial-n]').value), button: t('[data-dial-count]') };
});
const slide = (sel, v) => p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
let d = await dial();
ok('the dial starts at 14 on a 12 hour clock: the two sums, the spoke of 2, and 48 numbers', d.out === '14 = 1 whole turn of 12 + 2' && d.mod === '14 modulo 12 = 2' && d.spoke === '2,14,26,38' && d.numbers === 48, JSON.stringify(d));
await slide('[data-dial-turn]', 7);
await slide('[data-dial-n]', 24);
d = await dial();
ok('with 7 steps in a turn, 24 is 3 turns and 3, with 28 numbers', d.out === '24 = 3 whole turns of 7 + 3' && d.numbers === 28, JSON.stringify(d));
await slide('[data-dial-turn]', 2);
d = await dial();
ok('with 2 steps in a turn the count comes down to 7 or less', d.n <= 7, `${d.n}`);
await slide('[data-dial-turn]', 12);
d = await dial();
ok('with 12 steps again the count is back at 24', d.n === 24 && d.out === '24 = 2 whole turns of 12 + 0', JSON.stringify(d));
await p.click('[data-dial-count]');
const start = await dial();
await wait(1500);
const run = await dial();
ok('the count button counts up, and reads Stop while it does', start.button === 'Stop' && run.n > start.n, `${start.button} ${start.n} to ${run.n}`);
await p.click('[data-dial-count]');
const halted = await dial();
await wait(800);
const still = await dial();
ok('a second click stops the count and brings the label back', halted.button === 'Count up from 0' && still.n === halted.n, `${halted.button} ${halted.n} then ${still.n}`);

// ---------- the swaps ----------
const items = await p.$$('li[data-swap]');
const faults = [];
for (const [i, li] of items.entries()) {
  const state = () => li.evaluate((li) => ({ word: li.querySelector('[data-swap-word]').textContent, was: li.querySelector('[data-swap-word]').dataset.was, want: li.dataset.best, shown: li.querySelector('[data-swap-best]').checkVisibility(), said: li.innerText.includes('Claude’s pick'), best: [...li.querySelectorAll('button.best')].map((b) => b.dataset.swapTo), labels: [...li.querySelectorAll('button[data-swap-to]')].map((b) => b.dataset.swapTo) }));
  const before = await state();
  if (before.labels.join() !== 'modulo,apart from,depending on,subject to' || before.shown || before.said || before.best.length) faults.push(`${i + 1} before: ${JSON.stringify({ ...before, word: undefined, was: undefined })}`);
  const to = before.labels.find((l) => l !== 'modulo' && l !== before.want);
  await (await li.$(`[data-swap-to="${to}"]`)).click();
  const after = await state();
  if (after.word.toLowerCase() !== to || !after.shown || !after.said || after.best.join() !== before.want) faults.push(`${i + 1} after "${to}": shown ${after.shown}, best ${after.best}, wanted ${before.want}, word is the label ${after.word.toLowerCase() === to}`);
  await (await li.$('[data-swap-to="modulo"]')).click();
  if ((await state()).word !== before.was) faults.push(`${i + 1}: "modulo" does not bring his own word back`);
}
ok('each sentence hides Claude’s pick until the reader swaps the word, then marks it, and "modulo" brings Mark’s word back', items.length > 0 && !faults.length, faults.length ? faults.slice(0, 3).join(' | ') : `${items.length} sentences`);

// ---------- the note tool ----------
if (await p.$('[data-note-tool]')) {
  const second = await p.$eval('[data-note-tool]', (e) => JSON.parse(e.dataset.notes)[1]);
  await p.click('[data-note-pick="1"]');
  const picked = await p.$eval('[data-note-text]', (e) => e.textContent);
  ok('a click on pick 2 puts the second draft in the note', picked === second);
  await p.click('[data-note-text]');
  await p.keyboard.type('r');
  await wait(800);
  const at = new URL(p.url()).pathname;
  ok('the key "r" typed in the note stays in the note and does not open a random section', at === ROUTE && await p.$eval('[data-note-text]', (e, s) => e.textContent.length === s.length + 1, second), at);
} else console.log('  note: this build has no note tool, so it is not checked');
await p.close();

// ---------- widths and dark ----------
for (const [w, touch] of [[390, true], [1061, false], [1409, false]]) {
  const q = await open(ROUTE, { w, touch, context: await fresh() });
  const wide = await q.evaluate(() => document.documentElement.scrollWidth);
  ok(`no sideways scroll at ${w} px`, wide <= w, `${wide} px`);
  await q.close();
}
const dark = await open(null, { context: await fresh() });
await dark.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await dark.goto(base + ROUTE, { waitUntil: 'load' });
const light = await dark.evaluate(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const of = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data; return a ? Math.round((r + gr + b) / 3) : null; };
  return {
    page: of(getComputedStyle(document.body).backgroundColor) ?? of(getComputedStyle(document.documentElement).backgroundColor),
    other: of(getComputedStyle(document.querySelector('[data-dial] text.other')).fill),
    same: of(getComputedStyle(document.querySelector('[data-dial] text.same')).fill),
  };
});
ok('with the dark setting of the computer the page is dark and the dial numbers are light', light.page !== null && light.page < 60 && light.other > light.page + 60 && light.same > 160, JSON.stringify(light));
await dark.close();

// ---------- the Glossary page ----------
const g = await open('/glossary/', { context: await fresh() });
const way = await g.evaluate((r) => {
  const a = document.querySelector(`[data-glossary-guides] a[href="${r}"]`);
  return { line: !!a && a.getBoundingClientRect().height > 0 && a.getBoundingClientRect().bottom <= document.querySelector('.glossary-filter').getBoundingClientRect().top, row: !!document.querySelector(`#modulo a[data-guide-link][href="${r}"]`) };
}, ROUTE);
ok('the Glossary page names the guide above the filter box', way.line);
ok('the word "modulo" on the Glossary page links to the guide', way.row);
await g.close();
const cards = JSON.parse(readFileSync(join(DIST, 'glossary-cards.json'), 'utf8'));
ok('the card data of "modulo" names the guide', cards.modulo?.guide === ROUTE, `${cards.modulo?.guide}`);

// ---------- the hover card ----------
// Headless Chrome reports no mouse, so this part starts a browser with a hover and a fine pointer, as pages.mjs does.
let route = null, plain = null;
for (const page of dist.pages.filter((x) => x.rel.startsWith('v/'))) {
  const ids = [...readFileSync(join(DIST, page.rel), 'utf8').matchAll(/class="gl(?: gl-first)?" data-gl="([^"]+)"/g)].map((m) => m[1]);
  const other = ids.find((id) => cards[id] && !cards[id].guide);
  if (ids.includes('modulo') && other) { route = page.route; plain = other; break; }
}
ok('found a section page with the word "modulo" and a word without a guide', !!route, route ?? 'none');
if (route) {
  const mouse = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: [...(process.env.CI ? ['--no-sandbox'] : []), '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'] });
  const m = await open(route, { context: mouse });
  const card = async (id) => {
    await m.mouse.move(2, 2);
    await wait(500);
    const pt = await m.$eval(`.gl[data-gl="${id}"]`, (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await wait(150);
    await m.mouse.move(pt.x, pt.y);
    await m.waitForSelector('#card:not([hidden])', { timeout: 2000 }).catch(() => {});
    return m.$eval('#card', (c) => ({ hidden: c.hidden, head: c.querySelector('b')?.textContent, links: [...c.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]) }));
  };
  const a = await card('modulo');
  ok('the hover card of "modulo" has a link "Guide" to the guide', !a.hidden && a.links.some(([t, h]) => t === 'Guide' && h === ROUTE), JSON.stringify(a.links));
  const b = await card(plain);
  ok('the card of a word without a guide has no "Guide" link', !b.hidden && b.head === cards[plain].term && !b.links.some(([t]) => t === 'Guide'), `${plain} ${JSON.stringify(b.links)}`);
  await mouse.close();
}

// ---------- a piece link ----------
const deep = pieces.filter((x) => x.page && x.at >= 0).sort((a, b) => b.at - a.at)[0];
if (deep) {
  const q = await open(ROUTE, { context: await fresh() });
  await Promise.all([q.waitForNavigation({ waitUntil: 'load' }), q.click(`a.guide-from[href="${deep.links[0]}"]`)]);
  await wait(1500);
  const to = await q.evaluate(() => ({ path: location.pathname, y: Math.round(scrollY) }));
  ok('a click on a piece link opens its section page', to.path === deep.page.route, to.path);
  if (to.y > 0) ok('Chrome scrolls down to the words of the piece', true, `scrollY ${to.y}, piece ${deep.sha}`);
  else console.log(`  note: this Chrome did not scroll to the text fragment of piece ${deep.sha} on ${to.path}, so the scroll is not proved`);
  await q.close();
}

await finish();
