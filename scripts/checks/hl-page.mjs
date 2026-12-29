// Highlights on a section page, in Chrome. The words to select are read from the built page, never from the repo.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';
import { shareHash } from '../../src/scripts/hl-share.js';

const { base, browser, open, ok, wait, finish, DIST } = await chrome();
const strip = (s) => s.replace(/\s+/g, '');
const dirs = readdirSync(`${DIST}/v/1`).filter((d) => statSync(`${DIST}/v/1/${d}`).isDirectory()).slice(0, 60);

// In the page: select characters [a, b) of the text of one paragraph, or from paragraph i to paragraph j.
const HELPERS = () => {
  const ps = () => [...document.querySelectorAll('article.page .prose p')];
  const at = (el, off) => {
    const w = document.createTreeWalker(el, 4);
    for (let n = w.nextNode(), seen = 0; n; n = w.nextNode()) {
      if (off <= seen + n.data.length) return [n, off - seen];
      seen += n.data.length;
    }
  };
  window.__select = (i, a, j, b) => {
    const [n1, o1] = at(ps()[i], a), [n2, o2] = at(ps()[j], b);
    getSelection().setBaseAndExtent(n1, o1, n2, o2);
    return getSelection().toString();
  };
  window.__rect = (i, a, b) => {
    const [n1, o1] = at(ps()[i], a), [n2, o2] = at(ps()[i], b), r = document.createRange();
    r.setStart(n1, o1); r.setEnd(n2, o2);
    ps()[i].scrollIntoView({ block: 'center' });
    const x = r.getClientRects()[0];
    return { x: x.left + x.width / 2, y: x.top + x.height / 2, bottom: r.getBoundingClientRect().bottom };
  };
};

// Find a section with enough plain paragraphs, a link in a paragraph, and so on.
const finder = () => {
  const ps = [...document.querySelectorAll('article.page .prose p')];
  const len = (p) => p.textContent.length;
  const plain = (p) => !p.querySelector('a, mark, code, img') && len(p) >= 100;
  const single = ps.findIndex(plain);
  const pair = ps.findIndex((p, i) => i !== single && i + 1 !== single && i + 1 < ps.length && plain(p) && plain(ps[i + 1]));
  const link = ps.findIndex((p) => len(p) >= 60 && [...p.querySelectorAll('a')].some((a) => a.textContent.trim().length >= 3 && p.textContent.indexOf(a.textContent) >= 12));
  const d = ps.findIndex((p, i) => plain(p) && ![single, pair, pair + 1, link].includes(i));
  return single >= 0 && pair >= 0 && link >= 0 && d >= 0 ? { single, pair, link, d } : null;
};

let route = null, spots = null;
for (const d of dirs) {
  const p = await open(`/v/1/${d}/`);
  spots = await p.evaluate(finder);
  await p.close();
  if (spots) { route = `/v/1/${d}/`; break; }
}
ok('found a real section page with the paragraphs the journeys need', !!route, route ?? 'none in the first 60 folders of volume 1');
if (!route) await finish();

const store = (p) => p.evaluate(() => JSON.parse(localStorage.mfcstcm_hl_v1 || '{}').hl ?? {});
const pageText = (p) => p.evaluate(() => document.querySelector('article.page').textContent);
const marksOf = (p, id) => p.evaluate((id) => [...document.querySelectorAll('mark.hl')].filter((m) => m.dataset.hl.split(' ').includes(id)).map((m) => m.textContent).join('').replace(/\s+/g, ''), id).catch(() => '');
const barUp = (p) => p.waitForSelector('#hl-bar:not([hidden])', { timeout: 3000 }).then(() => true, () => false);
const newest = async (p, before) => Object.keys(await store(p)).find((id) => !before.includes(id));

const p = await open(route);
await p.evaluate(HELPERS);
const section = await p.evaluate(() => document.querySelector('[data-mark]').dataset.mark);
const pre = await pageText(p);
const len = (i) => p.evaluate((i) => document.querySelectorAll('article.page .prose p')[i].textContent.length, i);
const linkAt = await p.evaluate((i) => { const el = document.querySelectorAll('article.page .prose p')[i]; const a = [...el.querySelectorAll('a')].find((a) => a.textContent.trim().length >= 3 && el.textContent.indexOf(a.textContent) >= 12); return [el.textContent.indexOf(a.textContent), a.textContent.length, a.getAttribute('href')]; }, spots.link);

// A real mouse: a double click on a word shows the bar, and Escape hides it.
{
  const text = await p.evaluate((i) => document.querySelectorAll('article.page .prose p')[i].textContent, spots.single);
  const m = /\p{L}{6,}/u.exec(text);
  const r = await p.evaluate((i, a, b) => window.__rect(i, a, b), spots.single, m.index, m.index + m[0].length);
  await p.mouse.click(r.x, r.y, { count: 2 });
  ok('a double click with a real mouse shows the bar', await barUp(p));
  await p.keyboard.press('Escape');
  ok('Escape hides the bar', await p.evaluate(() => document.querySelector('#hl-bar').hidden));
  await p.evaluate(() => getSelection().removeAllRanges());
}

// Select, check the bar, press a colour. Returns { id, words }.
async function make(name, [i, a, j, b], c) {
  const before = Object.keys(await store(p));
  const words = await p.evaluate((i, a, j, b) => window.__select(i, a, j, b), i, a, j, b);
  const up = await barUp(p);
  const box = await p.evaluate(() => { const r = document.querySelector('#hl-bar').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
  ok(`${name}: the bar shows inside the screen`, up && box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h, JSON.stringify(box));
  await p.click(`#hl-bar [data-c="${c}"]`);
  await wait(150);
  const id = await newest(p, before);
  ok(`${name}: the store has it, in colour ${c}`, !!id && (await store(p))[id].c === c);
  const marked = id ? await marksOf(p, id) : '';
  ok(`${name}: the marks hold the same words`, marked === strip(words) && marked.length > 0, `${marked.slice(0, 40)} / ${strip(words).slice(0, 40)}`);
  ok(`${name}: the marks have colour ${c}`, await p.evaluate((id, c) => [...document.querySelectorAll('mark.hl')].filter((m) => m.dataset.hl.split(' ').includes(id)).every((m) => m.dataset.c === String(c)), id, c));
  ok(`${name}: the page text is the same string`, (await pageText(p)) === pre);
  ok(`${name}: the selection is cleared and the bar is hidden`, await p.evaluate(() => getSelection().isCollapsed && document.querySelector('#hl-bar').hidden));
  return { id, words: strip(words) };
}

const n1 = await len(spots.single), n2 = await len(spots.pair), n3 = await len(spots.pair + 1), n4 = await len(spots.d);
const one = await make('one paragraph', [spots.single, 10, spots.single, Math.min(60, n1 - 5)], 2);
const two = await make('two paragraphs', [spots.pair, n2 - 40, spots.pair + 1, Math.min(40, n3 - 3)], 3);
const link = await make('over a link', [spots.link, linkAt[0] - 10, spots.link, linkAt[0] + linkAt[1] + 8], 1);
ok('a link keeps its address and its words inside a mark', await p.evaluate(([, , href]) => !!document.querySelector(`article.page a[href="${href}"]`), linkAt) && (await p.evaluate(() => !!document.querySelector('article.page a mark.hl, article.page mark.hl a'))));
const A = await make('first of two overlapping', [spots.d, 5, spots.d, Math.min(60, n4 - 30)], 1);
const B = await make('second of two overlapping', [spots.d, Math.min(40, n4 - 40), spots.d, Math.min(95, n4 - 3)], 2);
ok('where they overlap, one mark holds both ids', await p.evaluate((a, b) => !!document.querySelector(`mark.hl[data-hl~="${a}"][data-hl~="${b}"]`), A.id, B.id));

// A highlight whose words are not on the page does not break the others.
await p.evaluate((s) => {
  const v = JSON.parse(localStorage.mfcstcm_hl_v1);
  const t = new Date().toISOString();
  v.hl.zzzzzzzzzzzz = { s, q: 'qzx words that the book does not hold vwk', p: '', x: '', o: 0, c: 1, n: '', at: t, t };
  localStorage.mfcstcm_hl_v1 = JSON.stringify(v);
}, section);
await p.reload({ waitUntil: 'load' });
await p.evaluate(HELPERS);
await wait(200);
const all = [one, two, link, A, B];
const same = async (list) => { for (const h of list) if ((await marksOf(p, h.id)) !== h.words) return false; return true; };
ok('after a reload each highlight has its marks again, and the page text is the same', (await same(all)) && (await pageText(p)) === pre);
ok('a stored highlight with words that are not on the page is not painted and stays in the store', (await marksOf(p, 'zzzzzzzzzzzz')) === '' && 'zzzzzzzzzzzz' in (await store(p)));

const clickMark = async (id) => {
  const pt = await p.evaluate((id) => {
    const m = [...document.querySelectorAll('mark.hl')].find((m) => m.dataset.hl.split(' ').includes(id) && !m.closest('a'));
    m.scrollIntoView({ block: 'center' });
    const r = m.getClientRects()[0];
    return { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 };
  }, id);
  await p.mouse.click(pt.x, pt.y);
  await wait(100);
};
const popOpen = () => p.evaluate(() => document.querySelector('#hl-pop').open);

await clickMark(one.id);
ok('a click on a mark opens the box, not as a modal', (await popOpen()) && (await p.evaluate(() => !document.querySelector('#hl-pop:modal'))));
ok('the box shows the current colour as pressed', await p.evaluate(() => document.querySelector('#hl-pop [aria-pressed=true]').dataset.c === '2'));
for (const c of [3, 1, 2]) {
  await p.click(`#hl-pop [data-c="${c}"]`);
  await wait(100);
  ok(`a change to colour ${c} reaches the store and the marks`, (await store(p))[one.id].c === c && (await p.evaluate((id, c) => [...document.querySelectorAll('mark.hl')].filter((m) => m.dataset.hl.split(' ').includes(id)).every((m) => m.dataset.c === String(c)), one.id, c)) && (await popOpen()) && (await marksOf(p, one.id)) === one.words);
}
await p.keyboard.press('Escape');
ok('Escape closes the box', !(await popOpen()));
await clickMark(one.id);
await p.mouse.click(5, 300);
ok('a click outside closes the box', !(await popOpen()));
await p.focus(`mark.hl[data-hl~="${link.id}"][tabindex="0"]`);
await p.keyboard.press('Enter');
ok('Enter on the first piece of a highlight opens the box', await popOpen());
await p.keyboard.press('Escape');

// Overlap: the box opens the newer one, Delete leaves the other.
await clickMark(B.id);
const both = await p.evaluate(() => document.querySelector('mark.hl[data-hl*=" "]').dataset.hl.split(' '));
const opened = await p.evaluate(() => document.querySelector('#hl-pop [aria-pressed=true]').dataset.c);
await p.keyboard.press('Escape');
const target = both.includes(B.id) ? B : A;
await p.evaluate((id) => { const m = [...document.querySelectorAll('mark.hl')].find((m) => m.dataset.hl.includes(' ') && m.dataset.hl.includes(id)); m.scrollIntoView({ block: 'center' }); }, B.id);
const pt = await p.evaluate(() => { const m = document.querySelector('mark.hl[data-hl*=" "]'); const r = m.getClientRects()[0]; return { x: r.left + Math.min(r.width / 2, 10), y: r.top + r.height / 2 }; });
await p.mouse.click(pt.x, pt.y);
await wait(100);
ok('a click on the overlap opens the newer highlight (colour 2)', (await popOpen()) && (await p.evaluate(() => document.querySelector('#hl-pop [aria-pressed=true]').dataset.c)) === '2', `opened ${opened}`);
await p.click('#hl-pop [data-remove]');
await wait(100);
ok('Delete in the box removes that highlight and its marks, and leaves the other', !(B.id in (await store(p))) && (await marksOf(p, B.id)) === '' && (await marksOf(p, A.id)) === A.words && !(await popOpen()));
await p.reload({ waitUntil: 'load' });
ok('after a reload the deleted one stays gone and the other stays marked', (await marksOf(p, B.id)) === '' && (await marksOf(p, A.id)) === A.words);
for (const h of [A, link, two, one]) {
  await clickMark(h.id);
  await p.click('#hl-pop [data-remove]');
  await wait(100);
}
ok('Delete removes the marks, and the page text is the string it was before', (await p.evaluate(() => document.querySelectorAll('mark.hl').length)) === 0 && (await pageText(p)) === pre);
ok('the store holds only the highlight that is not on the page, and the deletes are recorded', Object.keys(await store(p)).join() === 'zzzzzzzzzzzz' && (await p.evaluate(() => Object.keys(JSON.parse(localStorage.mfcstcm_hl_v1).gone).length)) === 5);
await p.evaluate(() => localStorage.clear());
await p.close();

// ---------- notes, keys, the address, links ----------
const n = await open(route);
await n.evaluate(HELPERS);
const popOf = (pg) => pg.evaluate(() => document.querySelector('#hl-pop').open);
const markPoint = (pg, id) => pg.evaluate((id) => {
  const m = [...document.querySelectorAll('mark.hl:not(.shared)')].find((m) => m.dataset.hl.split(' ').includes(id) && !m.closest('a'));
  m.scrollIntoView({ block: 'center' });
  const r = m.getClientRects()[0];
  return { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 };
}, id);
const clickOn = async (pg, id) => { const pt = await markPoint(pg, id); await pg.mouse.click(pt.x, pt.y); await wait(100); };
const noteOf = async (pg, id) => (await store(pg))[id]?.n;
const textValue = (pg) => pg.evaluate(() => document.querySelector('#hl-pop textarea').value);
const ids = async (pg) => Object.keys(await store(pg));

// The Note button: a highlight in the last colour used, and the cursor in the note.
await n.evaluate(() => { localStorage.mfcstcm_hlc_v1 = '3'; });
const nWords = await n.evaluate((i) => window.__select(i, 10, i, 60), spots.single);
await barUp(n);
await n.click('#hl-bar [data-note]');
await wait(150);
const noteId = (await ids(n))[0];
ok('Note button: a highlight in the last colour used, with the same words', !!noteId && (await store(n))[noteId].c === 3 && (await marksOf(n, noteId)) === strip(nWords));
ok('Note button: the box is open with the cursor in the note', (await popOf(n)) && (await n.evaluate(() => document.activeElement === document.querySelector('#hl-pop textarea'))));
await n.keyboard.type('the first note');
ok('typing "h" in the note does not make a highlight', (await ids(n)).length === 1);
await wait(900);
ok('a note is saved 600 ms after the last key', (await noteOf(n, noteId)) === 'the first note');
ok('the last piece of a highlight with a note has has-note', await n.evaluate((id) => { const ms = [...document.querySelectorAll('mark.hl')].filter((m) => m.dataset.hl.includes(id)); return ms.filter((m) => m.classList.contains('has-note')).length === 1 && ms[ms.length - 1].classList.contains('has-note'); }, noteId));
await n.reload({ waitUntil: 'load' });
await n.evaluate(HELPERS);
await clickOn(n, noteId);
ok('after a reload the note is in the box and has-note is there', (await textValue(n)) === 'the first note' && (await n.evaluate(() => !!document.querySelector('mark.hl.has-note'))));
await n.click('#hl-pop textarea');
await n.keyboard.press('End');
await n.keyboard.type(' and more');
await n.keyboard.press('Escape');
ok('a note is saved when the box closes, also before 600 ms', (await noteOf(n, noteId)) === 'the first note and more');
await clickOn(n, noteId);
await n.click('#hl-pop textarea');
await n.keyboard.down('Control'); await n.keyboard.press('a'); await n.keyboard.up('Control');
await n.keyboard.press('Backspace');
await wait(900);
ok('an emptied note is saved and the sign goes', (await noteOf(n, noteId)) === '' && (await n.evaluate(() => !document.querySelector('mark.hl.has-note'))));
await n.keyboard.press('Escape');

// The arrow keys stay on the page while the box is open.
await clickOn(n, noteId);
await n.focus('#hl-pop [aria-pressed=true]');
await n.keyboard.press('ArrowRight');
await n.keyboard.press('ArrowLeft');
await wait(400);
ok('with the box open the arrow keys do not leave the page', new URL(n.url()).pathname === route && (await popOf(n)));
await n.keyboard.press('Escape');

// The h key.
await n.evaluate(() => { localStorage.mfcstcm_hlc_v1 = '2'; getSelection().removeAllRanges(); });
await n.keyboard.press('h');
await wait(200);
ok('the h key with no selection does nothing', (await ids(n)).length === 1);
const hWords = await n.evaluate((i, a, b) => window.__select(i, a, i, b), spots.d, 5, Math.min(70, n4 - 5));
await n.keyboard.press('h');
await wait(200);
const hId = (await ids(n)).find((id) => id !== noteId);
ok('the h key with a selection makes a highlight in the last colour used', !!hId && (await store(n))[hId].c === 2 && (await marksOf(n, hId)) === strip(hWords));

// A long passage, over two paragraphs, for a link of the long kind.
const longWords = await n.evaluate((i, j) => window.__select(i, 0, j, 120), spots.pair, spots.pair + 1);
await n.keyboard.press('h');
await wait(200);
const longId = (await ids(n)).find((id) => ![noteId, hId].includes(id));
const longQ = (await store(n))[longId]?.q ?? '';
ok('a passage over 160 characters is made for the link test', longQ.length > 160, String(longQ.length));
await n.evaluate(() => { getSelection().removeAllRanges(); });

// #hl=<id> scrolls the mark into the screen, and the flash goes after 2 seconds.
{
  const g = await open(`${route}#hl=${hId}`);
  await wait(500);
  const seen = await g.evaluate((id) => { const m = document.querySelector(`mark.hl[data-hl~="${id}"]`); const r = m.getBoundingClientRect(); return { flash: m.classList.contains('flash'), top: r.top, bottom: r.bottom, h: innerHeight, y: scrollY }; }, hId);
  ok('#hl=<id> scrolls the mark into the screen and flashes it', seen.flash && seen.top >= 0 && seen.bottom <= seen.h && seen.y > 0, JSON.stringify(seen));
  await wait(2200);
  ok('the flash goes after 2 seconds', await g.evaluate(() => !document.querySelector('mark.hl.flash')));
  await g.close();
}

// Copy link, and a second reader who opens it.
await n.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } }, configurable: true }); });
async function copyOf(id) {
  await clickOn(n, id);
  await n.click('#hl-pop [data-copy]');
  await wait(100);
  const label = await n.evaluate(() => document.querySelector('#hl-pop [data-copy]').textContent);
  const url = await n.evaluate(() => window.__copied);
  await n.keyboard.press('Escape');
  return { label, url };
}
const shortCopy = await copyOf(hId);
ok('Copy link gives an address with #hlq= and the button says Copied', shortCopy.url?.startsWith(`${base}${route}#hlq=`) && shortCopy.label === 'Copied', shortCopy.url?.slice(0, 80));
await clickOn(n, hId);
await wait(2200);
ok('the button goes back to Copy link after 2 seconds', (await n.evaluate(() => document.querySelector('#hl-pop [data-copy]').textContent)) === 'Copy link');
await n.keyboard.press('Escape');
const longCopy = await copyOf(longId);

async function receive(label, url, words, colour, fullQ) {
  const ctx = await browser.createBrowserContext();
  const r = await open(url.slice(base.length), { context: ctx });
  await r.waitForSelector('mark.shared', { timeout: 3000 }).catch(() => {});
  const got = await r.evaluate(() => [...document.querySelectorAll('mark.hl.shared')].map((m) => m.textContent).join('').replace(/\s+/g, ''));
  ok(`${label}: a second reader sees the same words marked as shared`, got === words && got.length > 0, got.slice(0, 40));
  ok(`${label}: the shared marks have the colour of the link, and the page text is the same string`, (await r.evaluate((c) => [...document.querySelectorAll('mark.shared')].every((m) => m.dataset.c === String(c)), colour)) && (await pageText(r)) === pre);
  ok(`${label}: the store is empty and the bar offers the add button`, (await ids(r)).length === 0 && (await r.evaluate(() => { const b = document.querySelector('#hl-shared'); return !b.hidden && b.querySelector('p').textContent.length > 0 && !b.querySelector('[data-add]').hidden; })));
  await r.click('#hl-shared [data-add]');
  await wait(200);
  const mine = await store(r), [one] = Object.keys(mine);
  ok(`${label}: after Add the store has one highlight with the same words`, Object.keys(mine).length === 1 && (await marksOf(r, one)) === words && mine[one].c === colour && (!fullQ || mine[one].q === fullQ));
  ok(`${label}: the shared marks and the bar are gone and the #hlq part is out of the address`, await r.evaluate(() => !document.querySelector('mark.shared') && document.querySelector('#hl-shared').hidden && location.hash === ''));
  await ctx.close();
}
await receive('short link', shortCopy.url, strip(hWords), 2);
await receive('long link', longCopy.url, strip(longWords), 2, longQ);

// Words that are not on the page, and values that are broken.
{
  const ctx = await browser.createBrowserContext();
  const hash = `#hlq=${Buffer.from(JSON.stringify({ q: 'qzx words that the book does not hold vwk', c: 1 })).toString('base64url')}`;
  const r = await open(route + hash, { context: ctx });
  await wait(400);
  const state = await r.evaluate(() => ({ shown: !document.querySelector('#hl-shared').hidden, said: document.querySelector('#hl-shared p').textContent, add: !document.querySelector('#hl-shared [data-add]').hidden, marks: document.querySelectorAll('mark.hl').length }));
  ok('words that are not on the page: one sentence, no add button, no mark, the store untouched', state.shown && /aren.t on this page/.test(state.said) && !state.add && state.marks === 0 && (await ids(r)).length === 0, JSON.stringify(state));
  await r.click('#hl-shared [data-close]');
  ok('Close removes the bar and the #hlq part', await r.evaluate(() => document.querySelector('#hl-shared').hidden && location.hash === ''));
  for (const bad of ['#hlq=!!!bad', '#hlq=AAAA', `#hlq=${Buffer.from('{"q":5}').toString('base64url')}`, '#hlq=']) {
    const b = await open(route + bad, { context: ctx });
    await wait(300);
    ok(`a broken ${bad.slice(0, 12)} does nothing`, await b.evaluate(() => document.querySelector('#hl-shared').hidden && !document.querySelector('mark.hl')));
    await b.close();
  }
  await ctx.close();
}
await n.evaluate(() => localStorage.clear());
await n.close();

// A highlight whose stored words differ from the page by one word, as after a correction of the book: the characters around it find it.
{
  const ctx = await browser.createBrowserContext();
  const c = await open(route, { context: ctx });
  await c.evaluate(HELPERS);
  const [a, b] = await c.evaluate((i) => {
    const t = document.querySelectorAll('article.page .prose p')[i].textContent;
    const a = t.indexOf(' ', 17) + 1;
    return [a, t.lastIndexOf(' ', a + 55)];
  }, spots.single);
  const words = await c.evaluate((i, a, b) => window.__select(i, a, i, b), spots.single, a, b);
  await barUp(c);
  await c.keyboard.press('h');
  await wait(200);
  const [id] = Object.keys(await store(c));
  const real = (await store(c))[id];
  const parts = real.q.split(' '), at = parts.length >> 1;
  ok('a real passage of under 80 characters with its p and x is stored', parts.length >= 3 && real.q.length < 80 && real.p.length >= 16 && real.x.length >= 16, `${real.q.length} characters`);
  const cases = [
    ['one changed word', parts.with(at, 'qzxv').join(' ')],
    ['a doubled word', parts.toSpliced(at, 0, parts[at]).join(' ')],
    ['a missed word', parts.toSpliced(at, 1).join(' ')],
  ];
  const putQ = (q) => c.evaluate((id, q) => { const v = JSON.parse(localStorage.mfcstcm_hl_v1); v.hl[id].q = q; localStorage.mfcstcm_hl_v1 = JSON.stringify(v); }, id, q);
  for (const [name, q] of cases) {
    await putQ(q);
    await c.reload({ waitUntil: 'load' });
    await wait(200);
    ok(`${name}: the highlight is drawn at the words of the page, and the store is not written`, (await marksOf(c, id)) === strip(words) && (await store(c))[id].q === q);
    const link = await open(route + shareHash({ ...real, q }), { context: await browser.createBrowserContext() });
    await wait(300);
    ok(`${name}: a shared link marks the same words`, (await link.evaluate(() => [...document.querySelectorAll('mark.shared')].map((m) => m.textContent).join('').replace(/\s+/g, ''))) === strip(words));
    await link.browserContext().close();
  }
  await putQ('qzxv '.repeat(40).trim());
  await c.reload({ waitUntil: 'load' });
  await wait(200);
  ok('the right p and x with a length far from the real one: nothing is drawn', (await marksOf(c, id)) === '' && id in (await store(c)));
  await ctx.close();
}

// A highlight of one word that was itself the slip: the old word still stands elsewhere in the section, and the characters around the place win.
{
  const ctx = await browser.createBrowserContext();
  const c = await open(route, { context: ctx });
  await c.evaluate(HELPERS);
  const found = await c.evaluate((i) => {
    const ps = [...document.querySelectorAll('article.page .prose p')];
    const words = [...document.querySelector('article.page .prose').textContent.matchAll(/\p{L}{3,}/gu)].map((m) => m[0]);
    const inside = (j) => [...ps[j].textContent.matchAll(/(?<=\s)\p{L}{4,}(?=\s)/gu)].filter((m) => m.index >= 17 && m.index + m[0].length + 17 <= ps[j].textContent.length).map((m) => ({ i: j, a: m.index, w: m[0] }));
    const slip = inside(i)[0];
    const other = slip && words.find((v) => v !== slip.w && !slip.w.includes(v) && Math.abs(v.length - slip.w.length) <= 12);
    const twice = ps.flatMap((_, j) => inside(j)).find((s) => words.indexOf(s.w) !== words.lastIndexOf(s.w) && ps[s.i].textContent.indexOf(s.w) === s.a && document.querySelector('article.page .prose').textContent.indexOf(s.w) < document.querySelector('article.page .prose').textContent.indexOf(ps[s.i].textContent) && !(slip && s.i === slip.i && s.a === slip.a));
    return { slip, other, twice };
  }, spots.single);
  ok('found a real word to stand for a slip, another word of the section, and a word that occurs twice', !!found.slip && !!found.other && !!found.twice);
  const markAt = (id) => c.evaluate((id) => {
    const ms = [...document.querySelectorAll('mark.hl')].filter((m) => m.dataset.hl.split(' ').includes(id));
    if (!ms.length) return null;
    const ps = [...document.querySelectorAll('article.page .prose p')], i = ps.findIndex((p) => p.contains(ms[0])), r = document.createRange();
    r.setStart(ps[i], 0);
    r.setEndBefore(ms[0]);
    return { i, a: r.toString().length, w: ms.map((m) => m.textContent).join('') };
  }, id);
  for (const [name, spot, q] of [['the stored word stands elsewhere and no longer at its place', found.slip, found.other], ['exact words with the same characters around them, when they also stand earlier', found.twice, found.twice?.w]]) {
    if (!spot || !q) continue;
    await c.evaluate(() => localStorage.removeItem('mfcstcm_hl_v1'));
    await c.reload({ waitUntil: 'load' });
    await c.evaluate(HELPERS);
    await c.evaluate((i, a, b) => window.__select(i, a, i, b), spot.i, spot.a, spot.a + spot.w.length);
    await barUp(c);
    await c.keyboard.press('h');
    await wait(200);
    const [id] = Object.keys(await store(c));
    await c.evaluate((id, q) => { const v = JSON.parse(localStorage.mfcstcm_hl_v1); v.hl[id].q = q; v.hl[id].o = 0; localStorage.mfcstcm_hl_v1 = JSON.stringify(v); }, id, q);
    await c.reload({ waitUntil: 'load' });
    await wait(200);
    const at = await markAt(id);
    ok(`${name}: the highlight is drawn at the right place`, JSON.stringify(at) === JSON.stringify({ i: spot.i, a: spot.a, w: spot.w }), JSON.stringify({ at, spot }).replace(/"w":"[^"]*"/g, '"w":…'));
  }
  await ctx.close();
}

// A highlight over a glossary word: it is drawn, it is there after a reload, the card of the word still shows, and a click on the word opens the box.
{
  const withGl = readdirSync(DIST, { recursive: true }).filter((f) => /^v[\\/][^\\/]+[\\/][^\\/]+[\\/]index\.html$/.test(f)).filter((f) => readFileSync(`${DIST}/${f}`, 'utf8').includes('class="gl')).map((f) => '/' + f.slice(0, -10));
  let spot = null, g = null;
  for (const r of withGl.slice(0, 40)) {
    g = await open(r, { context: await browser.createBrowserContext() });
    await g.evaluate(HELPERS);
    spot = await g.evaluate(() => {
      const ps = [...document.querySelectorAll('article.page .prose p')];
      for (let i = 0; i < ps.length; i++) {
        const s = [...ps[i].querySelectorAll('.gl')].find((e) => !e.closest('a, mark') && e.textContent.length >= 3);
        if (!s) continue;
        const rg = document.createRange();
        rg.setStart(ps[i], 0); rg.setEnd(s, 0);
        const a = rg.toString().length, len = s.textContent.length;
        if (a >= 10 && ps[i].textContent.length >= a + len + 8) return { i, a: a - 8, b: a + len + 6, id: s.dataset.gl };
      }
      return null;
    });
    if (spot) break;
    await g.close();
  }
  ok('found a paragraph with a glossary word that has words before and after it', !!spot, spot ? JSON.stringify(spot) : 'none');
  if (spot) {
    const words = await g.evaluate((i, a, j, b) => window.__select(i, a, j, b), spot.i, spot.a, spot.i, spot.b);
    await barUp(g);
    await g.click('#hl-bar [data-c="2"]');
    await wait(200);
    const id = Object.keys(await store(g))[0];
    ok('a highlight that starts before a glossary word and ends after it is drawn with the same words', !!id && (await marksOf(g, id)) === strip(words), `${words.length} characters`);
    await g.reload({ waitUntil: 'load' });
    await wait(200);
    ok('after a reload the highlight over the glossary word is drawn again', !!id && (await marksOf(g, id)) === strip(words));
    const centre = async () => {
      const pt = await g.evaluate((id) => {
        const s = [...document.querySelectorAll('.gl')].find((e) => e.closest('mark.hl') || e.querySelector('mark.hl'));
        s.scrollIntoView({ block: 'center' });
        const r = s.getClientRects()[0];
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, id);
      await wait(150);
      return pt;
    };
    const pt = await centre();
    await g.mouse.move(2, 2);
    await g.mouse.move(pt.x, pt.y);
    const up = await g.waitForSelector('#card:not([hidden])', { timeout: 2000 }).then(() => true, () => false);
    ok('the card of the word still shows over the highlight', up && await g.evaluate(() => !!document.querySelector('#card .gl-links') && document.querySelector('#card b').textContent.length > 0));
    await g.mouse.click(pt.x, pt.y);
    await wait(200);
    ok('a click on the highlighted word still opens the highlight box', await g.evaluate(() => document.querySelector('#hl-pop').open));
    await g.evaluate(() => localStorage.clear());
    await g.close();
  }
}

// A phone: the bar sits below the words, and the page does not scroll sideways.
{
  const m = await open(route, { w: 390, h: 844, touch: true });
  await m.evaluate(HELPERS);
  const words = await m.evaluate((i) => window.__select(i, 10, i, 70), spots.single);
  const up = await barUp(m);
  const geo = await m.evaluate(() => {
    const r = document.querySelector('#hl-bar').getBoundingClientRect(), s = getSelection().getRangeAt(0).getBoundingClientRect();
    return { l: r.left, r: r.right, top: r.top, selBottom: s.bottom, vw: innerWidth, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
  });
  ok('phone: the bar shows below the selection and inside the screen', up && geo.top >= geo.selBottom && geo.l >= 0 && geo.r <= geo.vw, JSON.stringify(geo));
  ok('phone: no sideways scroll with the bar open', geo.sw <= geo.cw, JSON.stringify(geo));
  await m.tap('#hl-bar [data-c="3"]');
  await wait(150);
  const id = Object.keys(await store(m))[0];
  ok('phone: a tap on a colour makes the highlight with the same words', !!id && (await marksOf(m, id)) === strip(words));
  ok('phone: the page text is the same string', (await pageText(m)) === pre);
  const pt = await markPoint(m, id);
  await m.touchscreen.tap(pt.x, pt.y);
  await wait(200);
  const box = await m.evaluate(() => { const r = document.querySelector('#hl-pop').getBoundingClientRect(); return { open: document.querySelector('#hl-pop').open, l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  ok('phone: a tap on the mark opens the box inside the screen with no sideways scroll', box.open && box.l >= 0 && box.r <= box.vw && box.t >= 0 && box.b <= box.vh && box.sw <= box.cw, JSON.stringify(box));
  const longHash = longCopy.url.slice(longCopy.url.indexOf('#'));
  const sh = await open(route + longHash, { w: 390, h: 844, touch: true, context: await browser.createBrowserContext() });
  await sh.waitForSelector('#hl-shared:not([hidden])', { timeout: 3000 }).catch(() => {});
  const bar = await sh.evaluate(() => { const r = document.querySelector('#hl-shared').getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  ok('phone: the shared bar is inside the screen with no sideways scroll', bar.l >= 0 && bar.r <= bar.vw && bar.b <= bar.vh && bar.sw <= bar.cw, JSON.stringify(bar));
  await m.evaluate(() => localStorage.clear());
  await m.close();
}

await finish();
