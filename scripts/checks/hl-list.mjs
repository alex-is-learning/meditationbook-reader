// The list page of highlights, /highlights/, and the header link to it. Chrome check: node scripts/checks/hl-list.mjs
// The words of the highlights are read from two built section pages, so that they are real. No sentence of the book is in this file.
import { readFileSync } from 'node:fs';
import { chrome } from './chrome.mjs';
import { readShare, shareHash } from '../../src/scripts/hl-share.js';

let top = [], popularMode = 'ok';
const api = { '/api/popular/': () => (popularMode === '500' ? new Response('no', { status: 500 }) : new Response(JSON.stringify({ top }))) };
const { base, browser, open, ok, wait, errors, finish } = await chrome({ api });
const HL = 'mfcstcm_hl_v1', STAR = 'mfcstcm_star_v1';
const fresh = () => browser.createBrowserContext();
const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"hl":{},"gone":{}}'), HL);
const put = (p, v) => p.evaluate((k, v) => localStorage.setItem(k, JSON.stringify(v)), HL, v);
const seedOnce = (p, v) => p.evaluateOnNewDocument((k, v) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, HL, v);
const on = (p) => p.$$eval('[data-hl-item]', (a) => a.filter((x) => x.classList.contains('is-on')).map((x) => x.dataset.hlItem));
const shown = (p) => p.$$eval('[data-hl-item]', (a) => a.filter((x) => x.getClientRects().length).map((x) => x.dataset.hlItem));
const press = async (p, k) => { await p.keyboard.press(k); await wait(60); };

// Two paragraphs from each of two section pages, as the page's own text, each with a run of white space as one space.
const words = async (path, nth) => {
  const p = await open(path, { context: await fresh() });
  const out = await p.evaluate((n) => [...document.querySelectorAll('article.page [data-book] :is(p, li)')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter((t) => t.length >= 120).slice(n, n + 2).map((t) => t.slice(0, 100).replace(/\s\S*$/, '')), nth);
  await p.close();
  return out;
};
const [a1, a2] = await words('/v/4/p3/', 0);
const [b1] = await words('/v/4/p4/', 0);
ok('two section pages gave three real quotes', !!a1 && !!a2 && !!b1, [a1, a2, b1].map((q) => q?.length).join());

const ID = { a1: 'aaaaaaaaaaa2', a2: 'aaaaaaaaaaa3', b1: 'aaaaaaaaaaa4', f: 'aaaaaaaaaaa5', o: 'aaaaaaaaaaa6' };
const T = '2026-12-01T10:00:00.000Z';
const entry = (s, q, o, c, n = '') => ({ s, q, p: '', x: '', o, c, n, at: T, t: T });
const seed = () => ({
  hl: {
    [ID.o]: entry('nosuchsection', 'orphan words that no section holds', 0, 2),
    [ID.b1]: entry('p4', b1, 400, 2),
    [ID.f]: entry('p4', 'a run of words that are not anywhere in the book at all', 10, 1),
    [ID.a2]: entry('p3', a2, 900, 3, 'A note that I wrote'),
    [ID.a1]: entry('p3', a1, 50, 1),
  },
  gone: {},
});

// ---------- an empty list ----------
const blank = await open('/highlights/', { context: await fresh() });
const none = await blank.evaluate(() => ({ line: document.querySelector('[data-hl-none]').textContent, shown: !document.querySelector('[data-hl-none]').hidden, items: document.querySelectorAll('[data-hl-item]').length, controls: !document.querySelector('[data-hl-controls]').hidden }));
ok('with no highlight the page shows one line, no item and no controls', none.shown && none.line.length > 10 && none.items === 0 && !none.controls, JSON.stringify(none));
ok('with no highlight the header has no highlights link', await blank.$eval('[data-hls]', (a) => getComputedStyle(a).display === 'none'));
await blank.close();

// ---------- the list ----------
const ctx = await fresh();
const p = await open(null, { context: ctx });
await seedOnce(p, seed());
await p.evaluateOnNewDocument(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } }, configurable: true });
  HTMLAnchorElement.prototype.click = function () { if (this.download) fetch(this.href).then((r) => r.text()).then((t) => { window.saved = { name: this.download, text: t }; }); };
  addEventListener('keydown', (e) => { window.lastKey = { key: e.key, prevented: e.defaultPrevented }; });
});
await p.goto(`${base}/highlights/`, { waitUntil: 'load' });
await wait(1500);
const sections = await p.$eval('[data-hl-sections]', (s) => JSON.parse(s.textContent));
const at = (id) => sections.findIndex((s) => s[0] === id);
ok('the sections row has [id, title, route, volume, volume title] for each section in book order', sections.length > 200 && sections.every((s) => s.length === 5 && /^\/v\/\d+\/[^/]+\/$/.test(s[2])) && at('p3') >= 0 && at('p4') > at('p3'), `${sections.length} rows`);
const groups = await p.$$eval('.hl-group', (g) => g.map((x) => ({ head: x.querySelector('h2').textContent, href: x.querySelector('h2 a')?.getAttribute('href') ?? null, ids: [...x.querySelectorAll('[data-hl-item]')].map((i) => i.dataset.hlItem) })));
ok('the groups are in book order with the items in the order of o, and a section that is not in the book goes last', JSON.stringify(groups.map((g) => g.ids)) === JSON.stringify([[ID.a1, ID.a2], [ID.f, ID.b1], [ID.o]]), JSON.stringify(groups.map((g) => g.ids)));
ok('a group heading is a link to its section', groups[0].href === sections[at('p3')][2] && groups[1].href === sections[at('p4')][2] && groups[2].href === null, JSON.stringify(groups.map((g) => g.href)));
const tags = await p.$$eval('[data-hl-item]', (a) => Object.fromEntries(a.map((x) => [x.dataset.hlItem, !x.querySelector('[data-hl-tag]').hidden])));
ok('only the highlight with words that are not in the book has the tag "Text changed"', tags[ID.f] && !tags[ID.a1] && !tags[ID.a2] && !tags[ID.b1] && !tags[ID.o], JSON.stringify(tags));
ok('the fake one keeps its words', await p.$eval(`[data-hl-item="${ID.f}"] blockquote`, (b) => b.textContent.startsWith('a run of words')));
const looks = await p.$eval(`[data-hl-item="${ID.a2}"]`, (li) => ({ note: li.querySelector('.hl-note')?.textContent, bar: getComputedStyle(li.querySelector('blockquote')).borderLeftWidth, colours: li.querySelectorAll('.hl-c').length, pressed: [...li.querySelectorAll('.hl-c')].map((b) => b.getAttribute('aria-pressed')).join(), acts: [...li.querySelectorAll('.hl-tools [data-act]')].map((x) => x.textContent), open: li.querySelector('[data-act=open]').getAttribute('href') }));
ok('an item has its words with a bar, its note, three colours with the right one pressed, Edit note, Open in the book, Copy link, Quote card and Delete', looks.note === 'A note that I wrote' && looks.bar === '6px' && looks.colours === 3 && looks.pressed === 'false,false,true' && looks.acts.join() === 'Edit note,Open in the book,Copy link,Quote card,Delete' && looks.open === `/v/4/p3/#hl=${ID.a2}`, JSON.stringify(looks));
ok('the highlight of a missing section has no Open link', await p.$eval(`[data-hl-item="${ID.o}"]`, (li) => !li.querySelector('[data-act=open]')));

// ---------- keys ----------
await press(p, 'j');
ok('j goes to the first item: it has is-on and the focus', (await on(p)).join() === ID.a1 && await p.evaluate((id) => document.activeElement.dataset.hlItem === id, ID.a1));
await press(p, 'ArrowDown');
ok('ArrowDown goes to the next item and does not scroll the page by itself (the key is stopped)', (await on(p)).join() === ID.a2 && await p.evaluate(() => window.lastKey.prevented));
await press(p, 'ArrowRight'); await press(p, 'ArrowRight');
ok('ArrowRight goes on, in book order, into the next group', (await on(p)).join() === ID.b1, (await on(p)).join());
await press(p, 'ArrowUp');
ok('ArrowUp goes back, and the key is stopped', (await on(p)).join() === ID.f && await p.evaluate(() => window.lastKey.prevented));
await press(p, 'k'); await press(p, 'ArrowLeft');
ok('k and ArrowLeft go back and stop at the first item', (await on(p)).join() === ID.a1);
const centre = await p.$eval(`[data-hl-item="${ID.a1}"]`, (li) => { const r = li.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - innerHeight / 2); });
ok('the item that the keys are on is scrolled to the middle of the screen', centre < 120, `${Math.round(centre)} px from the middle`);
await Promise.all([p.waitForNavigation(), press(p, 'Enter')]);
ok('Enter opens the item in the book at its address', new URL(p.url()).pathname === '/v/4/p3/' && new URL(p.url()).hash === `#hl=${ID.a1}`, p.url());
await p.goBack({ waitUntil: 'load' });
await wait(300);
await p.keyboard.press('j');
const seen = new Set();
let same = 0, prev = (await on(p))[0];
for (let i = 0; i < 12; i++) { await press(p, 'r'); const now = (await on(p))[0]; if (now === prev) same++; seen.add(now); prev = now; }
ok('r is Random: it moves each time, never stays on the same item, and reaches more than two items', same === 0 && seen.size > 2, `${seen.size} items, ${same} repeats`);
await p.click('[data-hl-random]');
ok('the Random button moves too', (await on(p)).length === 1 && (await on(p))[0] !== prev);
await p.evaluate(() => document.activeElement.blur());

// ---------- the colour filter ----------
const radio = (c) => `[role=radiogroup] [data-c="${c}"][role=radio]`;
await p.click(radio(3));
ok('the filter for colour 3 shows that colour only, and hides a group with no item left', (await shown(p)).join() === ID.a2 && await p.$$eval('.hl-group', (g) => g.filter((x) => x.getClientRects().length).length) === 1);
await press(p, 'j'); await press(p, 'j');
ok('the keys stay on the visible item', (await on(p)).join() === ID.a2);
await p.click(radio(2));
await press(p, 'j');
const first2 = (await on(p))[0];
await press(p, 'j');
ok('with colour 2 the keys skip the hidden items', first2 === ID.b1 && (await on(p))[0] === ID.o, `${first2} ${(await on(p))[0]}`);
await p.click(radio(1));
ok('colour 1 shows the two items of colour 1', (await shown(p)).join() === `${ID.a1},${ID.f}`);
await p.click(radio(0));
ok('All shows everything again, and the radio is checked', (await shown(p)).length === 5 && await p.$eval(radio(0), (b) => b.getAttribute('aria-checked') === 'true'));

// ---------- export ----------
const wantMd = (ids) => ids.map((id) => seed().hl[id].q);
await p.click(radio(0));
await p.click('[data-hl-copy]');
const all = await p.evaluate(() => window.copied);
const origin = new URL(base).origin;
ok('Copy as Markdown: a title, a heading for the volume and the section, each quote with ">", the note and the address', all.startsWith('# Highlights: Meditation from Cold Start to Complete Mastery\n')
  && all.includes(`## ${sections[at('p3')][3]}. ${sections[at('p3')][4]}`) && all.includes(`### ${sections[at('p3')][1]}`) && wantMd(Object.keys(ID).map((k) => ID[k])).every((q) => all.includes(`> ${q}`))
  && all.includes('\nA note that I wrote\n') && all.includes(`${origin}/v/4/p3/`) && all.includes(`${origin}/v/4/p4/`), all.slice(0, 200));
ok('the Markdown holds the share address of each section page, with the quote in it', all.includes(`${origin}/v/4/p3/${shareHash({ q: a1, p: '', x: '', c: 1 })}`) && all.includes(`${origin}/v/4/p4/${shareHash({ q: b1, p: '', x: '', c: 2 })}`));
await p.click(radio(3));
await p.click('[data-hl-copy]');
const one = await p.evaluate(() => window.copied);
ok('the export takes what is visible: with colour 3 only that quote is in it', one.includes(`> ${a2}`) && !one.includes(a1) && !one.includes(b1) && one.includes('A note that I wrote'));
await p.click('[data-hl-save]');
await wait(500);
const saved = await p.evaluate(() => window.saved);
ok('Save as a file gives meditationbook-highlights.md with the same text', saved?.name === 'meditationbook-highlights.md' && saved.text === one);
await p.click(radio(0));

// ---------- copy link ----------
await p.click(`[data-hl-item="${ID.a2}"] [data-act=link]`);
await wait(100);
const link = await p.evaluate(() => window.copied);
const got = link && new URL(link);
ok('Copy link copies the address of the section with a share part that readShare accepts', !!got && got.pathname === '/v/4/p3/' && readShare(got.hash)?.q === a2 && readShare(got.hash)?.c === 3, link);
ok('the link holds no word of the note', !/wrote|note that/i.test(link) && !/wrote|note that/i.test(JSON.stringify(readShare(got.hash))) && !/wrote|note that/i.test(Buffer.from(got.hash.slice(6), 'base64url').toString()));
ok('the button says Copied, then Copy link after 2 seconds', await p.$eval(`[data-hl-item="${ID.a2}"] [data-act=link]`, (b) => b.textContent === 'Copied'));
await wait(2300);
ok('the button is back to Copy link', await p.$eval(`[data-hl-item="${ID.a2}"] [data-act=link]`, (b) => b.textContent === 'Copy link'));

// ---------- edit and delete ----------
await p.click(`[data-hl-item="${ID.a1}"] [data-act=edit]`);
const typed = 'hello jkr note';
await p.keyboard.type(typed);
ok('keys typed in the note box do not move the list', (await on(p)).join() === ID.a1 && await p.evaluate(() => document.activeElement.value === 'hello jkr note'));
await wait(900);
const e1 = (await store(p)).hl[ID.a1];
ok('the note is saved to localStorage after a pause, and the change is newer', e1.n === typed && e1.t > T && e1.q === a1 && e1.c === 1, JSON.stringify(e1).slice(0, 120));
await p.click(`[data-hl-item="${ID.a1}"] [data-act=edit]`);
await wait(200);
ok('Done puts the note back as text', await p.$eval(`[data-hl-item="${ID.a1}"]`, (li) => !li.querySelector('textarea') && li.querySelector('.hl-note').textContent === 'hello jkr note' && li.querySelector('[data-act=edit]').textContent === 'Edit note'));
await wait(500);
await p.click(`[data-hl-item="${ID.a1}"] [data-act=edit]`);
await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control');
await p.keyboard.press('Backspace');
await p.evaluate(() => document.activeElement.blur());
await wait(300);
const e2 = (await store(p)).hl[ID.a1];
ok('an emptied note is saved when the box loses the focus (no wait), and the note line is gone', e2.n === '' && await p.$eval(`[data-hl-item="${ID.a1}"]`, (li) => !li.querySelector('.hl-note') && !li.querySelector('textarea')));
await p.click(`[data-hl-item="${ID.f}"] [data-pick="3"]`);
const e3 = (await store(p)).hl[ID.f];
ok('a colour button changes the colour in the store and on the item', e3.c === 3 && await p.$eval(`[data-hl-item="${ID.f}"]`, (li) => li.dataset.c === '3' && li.querySelector('[data-pick="3"]').getAttribute('aria-pressed') === 'true' && li.querySelector('[data-pick="1"]').getAttribute('aria-pressed') === 'false'));
await p.click(`[data-hl-item="${ID.b1}"] [data-act=del]`);
const after = await store(p);
ok('Delete removes the highlight from the page and the store, and notes the delete', !after.hl[ID.b1] && !!after.gone[ID.b1] && !(await shown(p)).includes(ID.b1) && Object.keys(after.hl).length === 4);

// ---------- a change from another tab ----------
const other = await ctx.newPage();
await other.goto(`${base}/`, { waitUntil: 'load' });
await other.evaluate((k, id) => { const v = JSON.parse(localStorage.getItem(k)); delete v.hl[id]; localStorage.setItem(k, JSON.stringify(v)); }, HL, ID.a2);
await wait(400);
ok('a change made in another tab repaints the list', !(await shown(p)).includes(ID.a2) && (await shown(p)).length === 3, (await shown(p)).join());
await other.close();
await p.close();

// ---------- most highlighted ----------
// The keys of two real paragraphs come from the code of the site itself: hl-text.js and hl-blocks.js with their import and export words taken out.
const code = ['hl-text.js', 'hl-blocks.js'].map((f) => readFileSync(new URL(`../../src/scripts/${f}`, import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace(/\bexport /g, '')).join('\n');
const real = async (path) => {
  const q = await open(path, { context: await fresh() });
  await q.addScriptTag({ content: `window.bk = (() => { ${code}\n return { blockKey, ownText }; })();` });
  const r = await q.evaluate(() => { const el = [...document.querySelectorAll('article.page [data-book] li')].find((x) => window.bk.ownText(x).length >= 120); return { key: window.bk.blockKey(el), words: window.bk.ownText(el) }; });
  await q.close();
  return r;
};
const r3 = await real('/v/4/p3/'), r4 = await real('/v/4/p4/');
const cut = (w) => (w.length > 400 ? `${w.slice(0, 400)}…` : w);
top = [['p3', 'zzzzzzzz', 9, 'MARKERWORD'], ['p3', r3.key, 5, 'MARKERWORD'], ['nosuchsection', r3.key, 4], ['p4', r4.key, 3]];
const pop = await open('/highlights/', { context: await fresh() });
await wait(1500);
const rows = await pop.$$eval('[data-hl-top] li', (a) => a.map((li) => ({ words: li.querySelector('a').textContent, href: li.querySelector('a').href, meta: li.querySelector('.hl-meta').textContent })));
ok('Most highlighted shows the two real rows with the words of their paragraphs, largest count first, and leaves the two false rows out', rows.length === 2 && rows[0].words === cut(r3.words) && rows[1].words === cut(r4.words), JSON.stringify(rows.map((r) => r.words.slice(0, 30))));
ok('a row says how many times, and names the section', /^Highlighted 5 times · /.test(rows[0].meta) && /^Highlighted 3 times · /.test(rows[1].meta), rows.map((r) => r.meta).join(' | '));
const want = (r) => readShare(new URL(r.href).hash);
ok('a row links to its section with an address that readShare accepts, with the words of the paragraph', new URL(rows[0].href).pathname === '/v/4/p3/' && new URL(rows[1].href).pathname === '/v/4/p4/' && (want(rows[0])?.q ?? want(rows[0])?.a) !== undefined && want(rows[0]).c === 1);
ok('no text from the endpoint is in the page', !(await pop.evaluate(() => document.documentElement.outerHTML.includes('MARKERWORD'))));
ok('the heading and the sentence of how the count works are there', await pop.$eval('[data-hl-popular]', (s) => s.querySelector('h2').textContent === 'Most highlighted' && s.querySelector('.hl-how').textContent.length > 60) && await pop.$eval('[data-hl-top-none]', (n) => n.hidden));
await pop.keyboard.press('j');
ok('the keys do not go to the most highlighted part', (await on(pop)).length === 0);
await pop.close();
popularMode = '500';
const bad = await open('/highlights/', { context: await fresh() });
await wait(1000);
ok('an endpoint that answers 500 gives one quiet line and no rows', await bad.evaluate(() => !document.querySelector('[data-hl-top-none]').hidden && document.querySelector('[data-hl-top-none]').textContent === 'Nothing here yet.' && document.querySelectorAll('[data-hl-top] li').length === 0));
errors.splice(0, errors.length, ...errors.filter((e) => !/status of 500/.test(e)));
await bad.close();
popularMode = 'ok';

// A long or wrong answer: at most 60 rows are read, at most 24 section pages are loaded, and a row of the wrong shape is left out.
const allIds = (await (async () => { const q = await open('/highlights/', { context: await fresh() }); const s = await q.$eval('[data-hl-sections]', (e) => JSON.parse(e.textContent)); await q.close(); return s.map((x) => x[0]); })());
const others = allIds.filter((id) => id !== 'p3' && id !== 'p4');
const loads = async (answer) => {
  top = answer;
  const q = await open(null, { context: await fresh() });
  let n = 0;
  q.on('request', (r) => { if (/^\/v\/\d+\/[^/]+\/$/.test(new URL(r.url()).pathname)) n++; });
  await q.goto(`${base}/highlights/`, { waitUntil: 'load' });
  await wait(2500);
  const shownRows = await q.$$eval('[data-hl-top] li', (a) => a.length);
  const quiet = await q.$eval('[data-hl-top-none]', (e) => !e.hidden);
  await q.close();
  return { n, shownRows, quiet };
};
const long1 = await loads([...others.slice(0, 70).map((id, i) => [id, 'zzzzzzzz', 90 - i]), ['p3', r3.key, 8], ['p4', r4.key, 7], ...others.slice(70, 200).map((id) => [id, 'zzzzzzzz', 2])]);
ok('200 rows with 70 false rows first: the real rows after row 60 are not read, the quiet line shows, and at most 24 section pages load', long1.shownRows === 0 && long1.quiet && long1.n <= 24, JSON.stringify(long1));
const long2 = await loads([['p3', r3.key, 30], ['p4', r4.key, 20], ...others.slice(0, 58).map((id) => [id, 'zzzzzzzz', 5])]);
ok('two real rows first, then 58 false rows in 58 sections: the two rows show and at most 24 section pages load', long2.shownRows === 2 && !long2.quiet && long2.n <= 24, JSON.stringify(long2));
const shape = await loads([['p3', r3.key, 1], ['p3', r3.key, '5'], ['p3', r3.key.toUpperCase().padEnd(8, 'A'), 6], ['p4', r4.key, 4]]);
ok('rows with a count of 1, a count that is text, or a key with a capital letter are left out', shape.shownRows === 1, JSON.stringify(shape));

// ---------- words that a correction changed ----------
{
  const q = await open('/v/4/p3/', { context: await fresh() });
  await q.addScriptTag({ content: `window.bk = (() => { ${code}\n return { textOf, quoteAt }; })();` });
  const real = await q.evaluate((words) => { const index = window.bk.textOf(document.querySelector('article.page')), at = index.text.indexOf(words) + 17, a = index.text.indexOf(' ', at) + 1; const { q, p, x, o } = window.bk.quoteAt(index, a, index.text.lastIndexOf(' ', a + 55)); return { q, p, x, o }; }, a1);
  await q.close();
  const parts = real.q.split(' '), mid = parts.length >> 1;
  const qs = [parts.with(mid, 'qzxv'), parts.toSpliced(mid, 0, parts[mid]), parts.toSpliced(mid, 1), Array(40).fill('qzxv')].map((w) => w.join(' '));
  const c = await open(null, { context: await fresh() });
  await seedOnce(c, { hl: Object.fromEntries(Object.values(ID).slice(0, 4).map((id, i) => [id, { ...entry('p3', qs[i], real.o, 1), ...real, q: qs[i] }])), gone: {} });
  await c.goto(`${base}/highlights/`, { waitUntil: 'load' });
  await wait(1500);
  const got = await c.$$eval('[data-hl-item]', (a) => Object.fromEntries(a.map((x) => [x.dataset.hlItem, [!x.querySelector('[data-hl-tag]').hidden, !x.querySelector('[data-act=quote]').hidden]])));
  ok('a changed, a doubled and a missed word give no tag "Text changed" and keep Quote card, and a length far from the real one has the tag', Object.values(ID).slice(0, 4).every((id, i) => JSON.stringify(got[id]) === JSON.stringify(i < 3 ? [false, true] : [true, false])), JSON.stringify(got));
  await c.close();
}

// ---------- the header link ----------
const withBoth = async (path, w, h = 749, touch = false) => {
  const q = await open(null, { w, h, touch, context: await fresh() });
  await seedOnce(q, seed());
  await q.evaluateOnNewDocument((k, time) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ star: { p3: time }, unstar: {} })); new MutationObserver((_, o) => { if (document.body) { window.hlAtBody = document.documentElement.hasAttribute('data-highlighted'); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); }, STAR, T);
  await q.goto(`${base}${path}`, { waitUntil: 'load' });
  return q;
};
for (const w of [1409, 1180, 1100, 1061]) {
  const q = await withBoth('/', w);
  const g = await q.evaluate(() => {
    const t = document.querySelector('.tools').getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(document.querySelector('.title h1'));
    const link = document.querySelector('[data-hls]'), stars = document.querySelector('[data-stars]');
    return { hl: getComputedStyle(link).display !== 'none', text: link.textContent.trim(), stars: getComputedStyle(stars).display !== 'none', free: [...r.getClientRects()].every((x) => x.right <= t.left || x.top >= t.bottom || x.bottom <= t.top), toolsInside: t.right <= innerWidth, early: window.hlAtBody };
  });
  ok(`with a highlight and a star, the home page shows both links and the tools do not cover the title at ${w} px`, g.hl && g.stars && g.text === '5' && g.free && g.toolsInside && g.early, JSON.stringify(g));
  if (w === 1409) {
    const vols = await q.$$eval('.vol', (v) => ({ n: v.length, bottom: Math.round(Math.max(...v.map((x) => x.getBoundingClientRect().bottom))) }));
    ok('nine volumes are still visible at 1409 x 749 with both links', vols.n >= 9 && vols.bottom <= 749, JSON.stringify(vols));
    ok('the link goes to /highlights/', await q.$eval('[data-hls]', (a) => new URL(a.href).pathname === '/highlights/'));
  }
  await q.close();
}
const onlyHl = await open(null, { context: await fresh() });
await seedOnce(onlyHl, seed());
await onlyHl.goto(`${base}/`, { waitUntil: 'load' });
ok('with a highlight and no star the title is clear of the tools too', await onlyHl.evaluate(() => { const t = document.querySelector('.tools').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('.title h1')); return [...r.getClientRects()].every((x) => x.right <= t.left || x.top >= t.bottom || x.bottom <= t.top) && getComputedStyle(document.querySelector('[data-stars]')).display === 'none'; }));
await onlyHl.evaluate((k) => localStorage.setItem(k, '{"hl":{},"gone":{}}'), HL);
await onlyHl.reload({ waitUntil: 'load' });
ok('when the last highlight is gone the link is hidden', await onlyHl.$eval('[data-hls]', (a) => getComputedStyle(a).display === 'none'));
await onlyHl.close();

// ---------- a narrow screen ----------
for (const path of ['/highlights/', '/', '/v/4/p3/']) {
  const q = await withBoth(path, 390, 844, true);
  await wait(path === '/highlights/' ? 1500 : 100);
  const g = await q.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, tools: [...document.querySelectorAll('.tools button, .tools a')].filter((b) => b.getClientRects().length).every((b) => b.getBoundingClientRect().right <= innerWidth) }));
  ok(`no sideways scroll at 390 px on ${path} with highlights`, g.over <= 0 && g.tools, JSON.stringify(g));
  await q.close();
}

await finish();
