// Highlights on a section page, in Chrome. The words to select are read from the built page, never from the repo.
import { readdirSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';

const { open, ok, wait, finish, DIST } = await chrome();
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
  await p.mouse.click(r.x, r.y, { clickCount: 2 });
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
  await m.evaluate(() => localStorage.clear());
  await m.close();
}

await finish();
