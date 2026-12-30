// Paragraph mode in Chrome. Part A: on every section page, the steps together show each word of the normal page, in order. Part B: real key presses, clicks and reloads.
// The page of small practices has its own chunk rule and its own journey (Part C).
// An items page (html[data-items]) has one top-level list item on each step, and its own journeys (Parts E and F).
// PARA_ONLY=id,id limits Part A to those section ids.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';
import { ITEM_IDS, PARA_TEXT, RANDOM_TEXT } from './items.mjs';

const { base, browser, open, ok, finish, DIST } = await chrome();
const KEY = 'mfcstcm_para_v1';
const JOURNEY = '/v/5/taking-refuge-can-reshape-the-local-environment-and/';
const waitFn = (p, fn, ...args) => p.waitForFunction(fn, { timeout: 5000 }, ...args).then(() => true, () => false);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// Runs in the page. The text nodes that Chrome renders inside the book text of the section.
function COLLECT() {
  const article = document.querySelector('article.page');
  const shown = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cs.display === 'contents') return true;
    return el.getBoundingClientRect().height > 0;
  };
  const out = [], parents = new Set();
  let media = false;
  const walk = (el) => {
    if (!shown(el)) return;
    if (['table', 'img', 'svg', 'pre'].includes(el.localName)) media = true;
    for (const c of el.childNodes) {
      if (c.nodeType === 3) {
        if (/\S/.test(c.data)) { out.push(c); parents.add(el); }
      } else if (c.nodeType === 1) walk(c);
    }
  };
  if (article && shown(article)) for (const el of article.querySelectorAll('[data-book]')) walk(el);
  return { out, parents, media };
}

const WALK = (src) => {
  const collect = new Function(`return (${src})`)();
  const mf = window.mfPara;
  const baseNodes = [...new Set(collect().out)];
  const index = new Map(baseNodes.map((n, i) => [n, i]));
  const tops = document.documentElement.hasAttribute('data-items') ? [...document.querySelectorAll('article.page .prose[data-book] > :is(ul, ol) > li')] : null;
  const subs = document.querySelector('article.directory .sub[data-p]') ? [...document.querySelectorAll('article.page .sub')] : null;
  mf.go(0);
  const n = mf.n;
  const steps = [];
  for (let i = 0; i < n; i++) {
    mf.go(i);
    const { out, parents, media } = collect();
    const nodes = [...new Set(out)];
    let top = Infinity, bottom = -Infinity;
    for (const el of parents) {
      const r = el.getBoundingClientRect();
      if (r.height > 0) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); }
    }
    steps.push({
      idx: nodes.map((x) => index.get(x)).filter((x) => x !== undefined),
      words: nodes.reduce((sum, x) => sum + x.data.trim().split(/\s+/).length, 0),
      media,
      tall: bottom - top > innerHeight,
      height: bottom - top,
    });
  }
  mf.go(n);
  const end = document.querySelector('nav.end');
  const art = document.querySelector('article.page');
  const endOk = document.documentElement.classList.contains('pm-end') && !!end && getComputedStyle(end).display !== 'none' && end.getBoundingClientRect().height > 0 && (!art || getComputedStyle(art).display === 'none' || art.getBoundingClientRect().height === 0);
  mf.stop();
  sessionStorage.removeItem('mfcstcm_para_v1');

  const first = new Map(), seen = new Map();
  steps.forEach((s, k) => s.idx.forEach((x) => { if (!first.has(x)) first.set(x, k); seen.set(x, (seen.get(x) ?? 0) + 1); }));
  const snip = (x) => baseNodes[x].data.trim().split(/\s+/).slice(0, 4).join(' ');
  const missing = [];
  baseNodes.forEach((_, x) => { if (!first.has(x)) missing.push(x); });
  let orderBad = 0, prev = -1;
  const orderSample = [];
  for (let x = 0; x < baseNodes.length; x++) {
    if (!first.has(x)) continue;
    if (first.get(x) < prev) { orderBad++; if (orderSample.length < 3) orderSample.push(snip(x)); }
    prev = first.get(x);
  }
  const lead = (node) => {
    let el = node.parentElement;
    while (el && getComputedStyle(el).display.startsWith('inline')) el = el.parentElement;
    return !!el && el.localName === 'li';
  };
  const repeats = [];
  for (const [x, c] of seen) if (c > 1 && !lead(baseNodes[x])) repeats.push(x);
  // One practice on each step: step 0 holds the text before the first practice, and step k holds the whole text of practice k.
  let whole = null;
  if (subs) {
    const at = new Map(subs.map((el, k) => [el, k + 1]));
    const want = [...subs.map(() => []), []];
    baseNodes.forEach((x, i) => want[at.get(x.parentElement.closest('.sub')) ?? 0].push(i));
    const wrong = steps.flatMap((s, k) => (String([...s.idx].sort((a, b) => a - b)) === String(want[k]) ? [] : [k]));
    whole = { subs: subs.length, wrong: [wrong.length, wrong.slice(0, 5)] };
  }
  // One top-level list item on each step: the item is whole in one step, in no other step, and no other item is there.
  let items = null;
  if (tops) {
    const at = new Map(tops.map((el, k) => [el, k]));
    const itemOf = baseNodes.map((x) => { let el = x.parentElement; while (el && !at.has(el)) el = el.parentElement; return el ? at.get(el) : null; });
    const mine = tops.map(() => []), held = tops.map(() => new Set());
    itemOf.forEach((k, x) => { if (k !== null) mine[k].push(x); });
    steps.forEach((s, j) => s.idx.forEach((x) => { if (itemOf[x] !== null) held[itemOf[x]].add(j); }));
    const split = [], shared = [];
    mine.forEach((nodes, k) => {
      const [j, ...more] = held[k];
      if (j === undefined || more.length || nodes.some((x) => !steps[j].idx.includes(x))) split.push(k);
      else if (steps[j].idx.some((x) => itemOf[x] !== null && itemOf[x] !== k)) shared.push(k);
    });
    const lead = itemOf.findIndex((k) => k !== null);
    const head = lead > 0 && String([...steps[0].idx].sort((a, b) => a - b)) === String([...Array(lead).keys()]);
    items = { count: tops.length, textless: mine.filter((m) => !m.length).length, split: [split.length, split.slice(0, 5)], shared: [shared.length, shared.slice(0, 5)], head };
  }
  return {
    items,
    whole,
    base: baseNodes.length,
    n,
    endOk,
    steps: steps.map(({ words, media, tall, height }) => ({ words, media, tall, height })),
    missing: [missing.length, missing.slice(0, 3).map(snip)],
    orderBad: [orderBad, orderSample],
    repeats: [repeats.length, repeats.slice(0, 3).map(snip)],
  };
};

const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());
const only = process.env.PARA_ONLY ? new Set(process.env.PARA_ONLY.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const built = dirs(`${DIST}/v`).flatMap((v) => dirs(`${DIST}/v/${v}`).filter((id) => existsSync(`${DIST}/v/${v}/${id}/index.html`)).map((id) => ({ id, path: `/v/${v}/${id}/` })));
const pages = built.filter((pg) => !only || only.has(pg.id));
ok(`found section pages to walk${only ? ' (PARA_ONLY)' : ''}`, pages.length > 0, `${pages.length} pages`);
if (!pages.length) await finish();

const fail = { load: [], coverage: [], order: [], repeats: [], small: [], n: [] };
const empty = [];
const nOf = new Map(), tall = [], words = [];
const itemPages = new Map();
const itemsBad = (i) => !i || i.split[0] || i.shared[0] || i.textless || !i.head;
let practices = null;
let chunks = 0;
const p = await open('');
for (const [k, pg] of pages.entries()) {
  if (k > 0 && k % 40 === 0) console.log(`  ${k} of ${pages.length} pages`);
  let r = null;
  try {
    await p.goto(base + pg.path, { waitUntil: 'load' });
    if (!(await waitFn(p, () => window.mfPara))) { fail.load.push(`${pg.id}: no window.mfPara`); continue; }
    r = await p.evaluate(WALK, COLLECT.toString());
  } catch (e) {
    fail.load.push(`${pg.id}: ${String(e.message).slice(0, 80)}`);
    continue;
  }
  nOf.set(pg.path, r.n);
  if (r.items) itemPages.set(pg.id, r.items);
  if (r.whole) practices = { id: pg.id, path: pg.path, n: r.n, ...r.whole };
  if (!r.base) empty.push(pg.id);
  if (r.missing[0]) fail.coverage.push(`${pg.id}: ${r.missing[0]} of ${r.base} missed [${r.missing[1].join(' | ')}]`);
  if (r.orderBad[0]) fail.order.push(`${pg.id}: ${r.orderBad[0]} out of order [${r.orderBad[1].join(' | ')}]`);
  if (r.repeats[0]) fail.repeats.push(`${pg.id}: ${r.repeats[0]} repeated [${r.repeats[1].join(' | ')}]`);
  if (r.n < 1 || !r.endOk) fail.n.push(`${pg.id}: n ${r.n}, end panel ${r.endOk ? 'ok' : 'wrong'}`);
  r.steps.forEach((s, i) => {
    chunks++;
    words.push(s.words);
    if (s.tall) tall.push({ path: pg.path, id: pg.id, step: i });
    if (!r.whole && !r.items && r.n > 1 && s.words < 25 && !s.media && s.height < 150) fail.small.push({ id: pg.id, step: i, words: s.words });
  });
}
await p.close();

const list = (a) => `${a.length} pages; ${a.slice(0, 3).join(' | ')}`;
ok('every section page has window.mfPara and the walk ran', fail.load.length === 0, list(fail.load));
ok('every section page has text on the normal page, so no page passes with nothing to prove', empty.length === 0, list(empty));
ok('coverage: each rendered text node of the normal page shows in at least one step', fail.coverage.length === 0, list(fail.coverage));
ok('order: the first step of each text node never goes back', fail.order.length === 0, list(fail.order));
ok('repeats: only the lead text of a split list item shows in two steps', fail.repeats.length === 0, list(fail.repeats));
fail.small.sort((a, b) => a.words - b.words);
ok('no small chunk: each step has 25 words or more, unless it holds a table, picture or code, or is 150 px tall or more (a list of short items)', fail.small.length === 0, `${fail.small.length} steps; worst ${fail.small.slice(0, 3).map((s) => `${s.id} step ${s.step}: ${s.words}`).join(' | ')}`);
ok('n is at least 1, and the end step shows nav.end and not the article', fail.n.length === 0, list(fail.n));
const small = pages.find((pg) => readFileSync(`${DIST}${pg.path}index.html`, 'utf8').includes('data-p="aux:'));
if (!only) ok('the page of small practices is in the build', !!small);
if (small) ok('small practices: step 1 is the text before the first practice, each later step is the whole text of one practice, in page order', !!practices && practices.n === practices.subs + 1 && practices.wrong[0] === 0, JSON.stringify(practices));
// A listed section that a change of the book made short is a normal page (check:items asks for the attributes), so here it is a note.
const itemBuilt = built.filter((pg) => ITEM_IDS.includes(pg.id) && /<html[^>]*\sdata-items/.test(readFileSync(`${DIST}${pg.path}index.html`, 'utf8')));
for (const id of ITEM_IDS) if (!itemBuilt.some((pg) => pg.id === id)) console.log(`  note: the built site has no items page for ${id}, so no item check runs on it`);
for (const { id } of itemBuilt.filter((pg) => pages.includes(pg))) {
  const i = itemPages.get(id);
  ok(`items page ${id}: each top-level list item is whole in exactly one step, with no other item, and the first step is the text before the first item`, !itemsBad(i), JSON.stringify(i ?? 'no data-items on <html>'));
}
console.log(`pages ${pages.length}, chunks ${chunks}, median words per chunk ${median(words)}, chunks taller than the viewport ${tall.length}`);

let journey = existsSync(`${DIST}${JOURNEY}index.html`) ? JOURNEY : [...nOf].find(([, n]) => n >= 5)?.[0];
ok('found the page for the key journey', !!journey, journey ?? 'none with 5 chunks or more');
if (!journey) await finish();

const counted = (p) => p.evaluate(() => (document.querySelector('[data-para-count]')?.textContent ?? '').replace(/\s+/g, ' ').trim());
const modeOn = (p) => p.evaluate(() => document.documentElement.classList.contains('pm'));
const measure = (p) => p.evaluate((src) => ({ h: document.documentElement.scrollHeight, nodes: new Set(new Function(`return (${src})`)()().out).size }), COLLECT.toString());
const rendered = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }, sel);
const settle = (p) => p.evaluate(() => new Promise((res) => { let last = -1, same = 0; const f = () => { same = scrollY === last ? same + 1 : 0; last = scrollY; same >= 3 ? res() : requestAnimationFrame(f); }; f(); }));
const blur = (p) => p.evaluate(() => document.activeElement?.blur());
const ready = (p) => waitFn(p, () => window.mfPara);
const inMode = (p) => waitFn(p, () => document.documentElement.classList.contains('pm') && !!document.querySelector('[data-para-count]'));
// The running title: a small copy of the section title above the text, from the second chunk on.
const headOf = (p) => p.evaluate(() => {
  const h = document.querySelector('.pm-head');
  const a = document.querySelector('article.page');
  const r = h?.getBoundingClientRect();
  const ar = a.getBoundingClientRect(), cs = getComputedStyle(a);
  const flat = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
  return {
    shown: !!r && r.height > 0 && r.width > 0 && getComputedStyle(h).display !== 'none',
    text: flat(h?.textContent),
    title: flat(a.querySelector('h1')?.textContent),
    inWindow: !!r && r.top >= 0 && r.left >= 0 && r.right <= innerWidth,
    above: !!r && r.bottom <= ar.top + parseFloat(cs.paddingTop) + 1,
    aligned: !!r && Math.abs(r.left - (ar.left + parseFloat(cs.paddingLeft))) < 2,
  };
});
const off = (p) => waitFn(p, () => !document.documentElement.classList.contains('pm') && !document.documentElement.classList.contains('pm-end'));

// A key that moves to the step with the count `want`. A press that only scrolls is repeated.
async function press(p, key, want) {
  for (let k = 0; k < 40; k++) {
    const y0 = await p.evaluate(() => scrollY);
    await p.keyboard.press(key);
    const moved = await waitFn(p, (want, y0) => (document.querySelector('[data-para-count]')?.textContent ?? '').replace(/\s+/g, ' ').trim() === want || scrollY !== y0, want, y0);
    if (!moved) return false;
    await settle(p);
    if ((await counted(p)) === want) return true;
  }
  return false;
}
async function navigates(p, key, path) {
  try {
    await Promise.all([p.waitForNavigation({ timeout: 5000, waitUntil: 'load' }), p.keyboard.press(key)]);
  } catch { return false; }
  return new URL(p.url()).pathname === path;
}

let n = nOf.get(journey);
if (!n) {
  const q = await open(journey);
  await ready(q);
  n = await q.evaluate(() => { window.mfPara.go(0); return window.mfPara.n; });
  await q.close();
}

const jp = await open(journey);
ok('the journey page has window.mfPara', await ready(jp));
const before = await measure(jp);

await jp.keyboard.press('p');
ok('p starts the mode', await inMode(jp));
ok('the key is in sessionStorage', await jp.evaluate((k) => sessionStorage.getItem(k) === '1', KEY));
ok('the header, the footer and the part list are not rendered', !(await rendered(jp, '.bar')) && !(await rendered(jp, '.notice')) && !(await rendered(jp, 'nav.parts')));
ok(`the count reads 1 / ${n}`, (await counted(jp)) === `1 / ${n}`, await counted(jp));
ok('at step 1 the running title is not rendered, because the title itself shows', !(await headOf(jp)).shown);
ok(`ArrowRight gives 2 / ${n}`, await press(jp, 'ArrowRight', `2 / ${n}`), await counted(jp));
{
  const h = await headOf(jp);
  ok('at step 2 the running title reads the title of the section, above the text, in line with it and inside the window', h.shown && h.title.length > 0 && h.text === h.title && h.inWindow && h.above && h.aligned, JSON.stringify(h));
}
ok(`Space gives 3 / ${n}`, await press(jp, 'Space', `3 / ${n}`), await counted(jp));
ok(`ArrowLeft gives 2 / ${n}`, await press(jp, 'ArrowLeft', `2 / ${n}`), await counted(jp));

await jp.evaluate((src) => { window.__first = new Function(`return (${src})`)()().out[0].parentElement; }, COLLECT.toString());
await jp.keyboard.press('Escape');
ok('Escape leaves the mode', await off(jp));
const gone = await jp.evaluate((k) => ({
  pm: document.documentElement.classList.contains('pm') || document.documentElement.classList.contains('pm-end'),
  prefixed: [...document.querySelectorAll('*')].filter((e) => [...e.classList].some((c) => c.startsWith('pm-'))).length,
  key: sessionStorage.getItem(k),
  inView: (() => { const r = window.__first.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })(),
}), KEY);
ok('after Escape: no pm class, no pm- class anywhere, no key, the first element of the chunk is in view', !gone.pm && gone.prefixed === 0 && gone.key === null && gone.inView, JSON.stringify(gone));
const same = await waitFn(jp, (h) => document.documentElement.scrollHeight === h, before.h);
const after = await measure(jp);
ok('after Escape the page height and the rendered text nodes are as before', same && after.nodes === before.nodes, `height ${before.h} / ${after.h}, nodes ${before.nodes} / ${after.nodes}`);
await blur(jp);
let clicked = true;
try { await jp.click('button[data-para]'); } catch { clicked = false; }
ok('a click on button[data-para] starts the mode', clicked && (await inMode(jp)));
try { await jp.click('[data-para-off]'); } catch { clicked = false; }
ok('a click on [data-para-off] leaves the mode', clicked && (await off(jp)) && (await jp.evaluate((k) => sessionStorage.getItem(k) === null, KEY)));
// The two arrows beside the counter do what the arrow keys do, for a reader who has only a mouse.
await jp.click('button[data-para]');
await inMode(jp);
const [n0, nAll] = (await counted(jp)).split(' / ').map(Number);
const clickTo = async (sel, want) => { for (let k = 0; k < 12 && Number((await counted(jp)).split(' / ')[0]) !== want; k++) { await jp.click(sel); await settle(jp); } return Number((await counted(jp)).split(' / ')[0]) === want; };
const fwd = n0 < nAll;
const there = await clickTo(fwd ? '[data-para-next]' : '[data-para-prev]', fwd ? n0 + 1 : n0 - 1);
const backAgain = await clickTo(fwd ? '[data-para-prev]' : '[data-para-next]', n0);
const arrows = await jp.evaluate(() => ({ focusOut: !document.activeElement?.closest('.pm-hud'), names: ['[data-para-prev]', '[data-para-next]'].map((s) => document.querySelector(s)?.getAttribute('aria-label')).join(' '), order: [...document.querySelector('.pm-hud').children].map((e) => e.textContent.replace(/\d+ \/ \d+/, 'N')).join(' ') }));
ok('a click on the right arrow goes on one chunk, a click on the left arrow goes back, and a mouse click leaves the focus out of the counter', there && backAgain && arrows.focusOut && arrows.names === 'Previous Next' && arrows.order === '← N → Esc', JSON.stringify([n0, nAll, there, backAgain, arrows]));
await jp.click('[data-para-off]');
await off(jp);

await jp.keyboard.press('p');
await inMode(jp);
const picked = await jp.evaluate((src) => {
  const node = new Set(new Function(`return (${src})`)()().out);
  const t = [...node].find((x) => x.data.length >= 60 && !x.parentElement.closest('a, code, mark, h1, h2'));
  if (!t) return null;
  t.parentElement.scrollIntoView({ block: 'center' });
  getSelection().setBaseAndExtent(t, 5, t, 45);
  return getSelection().toString();
}, COLLECT.toString());
ok('found words to highlight in the first chunk', !!picked);
if (picked) {
  const marks = () => jp.evaluate(() => [...document.querySelectorAll('mark.hl')].map((m) => ({ text: m.textContent, shown: m.getClientRects().length > 0 && getComputedStyle(m).visibility !== 'hidden' })));
  const words = picked.replace(/\s+/g, '');
  const holds = async () => { const m = await marks(); return m.length > 0 && m.every((x) => x.shown) && m.map((x) => x.text).join('').replace(/\s+/g, '') === words; };
  const bar = await jp.waitForSelector('#hl-bar:not([hidden])', { timeout: 3000 }).then(() => true, () => false);
  if (bar) await jp.click('#hl-bar [data-c="2"]');
  ok('a highlight made in the mode has its marks', bar && (await waitFn(jp, () => document.querySelectorAll('mark.hl').length > 0)) && (await holds()));
  await blur(jp);
  await press(jp, 'ArrowRight', `2 / ${n}`);
  ok('one step on, the mark is not rendered', !(await marks()).some((x) => x.shown));
  await press(jp, 'ArrowLeft', `1 / ${n}`);
  ok('one step back, the mark is there and rendered', await holds());
  await jp.keyboard.press('Escape');
  await off(jp);
  const m = await marks();
  ok('after leaving the mode the mark is still there', m.length > 0 && m.map((x) => x.text).join('').replace(/\s+/g, '') === words);
}

await jp.evaluate(() => { window.mfPara.go(0); window.mfPara.go(window.mfPara.n); });
ok('go(n) shows the end panel', await waitFn(jp, () => document.documentElement.classList.contains('pm-end') && !!document.querySelector('nav.end') && document.querySelector('nav.end').getBoundingClientRect().height > 0));
ok('the end panel keeps the running title', (await headOf(jp)).shown);
const nextHref = await jp.evaluate(() => document.querySelector('.end .next')?.getAttribute('href'));
ok('the end panel has a link to the next section', !!nextHref, String(nextHref));
if (nextHref) {
  const nextPath = new URL(nextHref, base).pathname;
  await blur(jp);
  ok('ArrowRight at the end opens the next section', await navigates(jp, 'ArrowRight', nextPath), jp.url());
  ok('the next section is in the mode at step 1', (await ready(jp)) && (await inMode(jp)) && (await jp.evaluate(() => window.mfPara.i === 0)));
  const n2 = await jp.evaluate(() => window.mfPara.n);
  ok(`its count reads 1 / ${n2}`, (await counted(jp)) === `1 / ${n2}`, await counted(jp));
  ok('ArrowLeft at step 0 opens the first page again', await navigates(jp, 'ArrowLeft', journey), jp.url());
  ok(`the first page is in the mode at its last chunk (${n} / ${n})`, (await ready(jp)) && (await inMode(jp)) && (await waitFn(jp, (w) => (document.querySelector('[data-para-count]')?.textContent ?? '').replace(/\s+/g, ' ').trim() === w, `${n} / ${n}`)), await counted(jp));
}
await jp.evaluate((k) => { window.mfPara?.stop(); sessionStorage.removeItem(k); }, KEY);
await jp.close();

if (!tall.length) ok('a tall chunk: ArrowRight scrolls first, then moves on', true, 'no tall chunk in the book');
else {
  const t = tall[0];
  const tp = await open(t.path);
  await ready(tp);
  await tp.evaluate((i) => { window.mfPara.go(0); window.mfPara.go(i); }, t.step);
  await settle(tp);
  await blur(tp);
  // Each line of the chunk must be whole inside the window at some moment between the first press and the next step.
  const lines = () => tp.evaluate((src, i) => {
    if (window.mfPara.i !== i) return;
    window.__lines ??= new Map();
    for (const node of new Set(new Function(`return (${src})`)()().out)) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()];
      const seen = window.__lines.get(node) ?? rects.map(() => false);
      rects.forEach((r, k) => { if (r.top >= -1 && r.bottom <= innerHeight + 1) seen[k] = true; });
      window.__lines.set(node, seen);
    }
  }, COLLECT.toString(), t.step);
  await lines();
  const y0 = await tp.evaluate(() => scrollY);
  await tp.keyboard.press('ArrowRight');
  const scrolled = await waitFn(tp, (y0) => scrollY > y0, y0);
  await settle(tp);
  await lines();
  const stayed = await tp.evaluate((i) => window.mfPara.i === i, t.step);
  ok(`tall chunk (${t.id}, step ${t.step}): the first ArrowRight raises scrollY and keeps the step`, scrolled && stayed);
  let moved = false;
  for (let k = 0; k < 40 && !moved; k++) {
    await tp.keyboard.press('ArrowRight');
    moved = await waitFn(tp, (i) => window.mfPara.i === i + 1, t.step);
    if (!moved) { await settle(tp); await lines(); }
  }
  ok('repeated presses reach the next step', moved);
  const unseen = await tp.evaluate(() => ({ lines: [...window.__lines.values()].flat().length, missed: [...window.__lines.values()].flat().filter((x) => !x).length }));
  ok('on the way, each line of the tall chunk was whole inside the window', unseen.lines > 0 && unseen.missed === 0, `${unseen.missed} of ${unseen.lines} lines never in the window`);
  await tp.close();
}

{
  const np = await open(journey, { w: 390, h: 800, touch: true });
  await ready(np);
  const frames = () => np.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  ok('narrow touch screen: the button is not rendered', !(await rendered(np, 'button[data-para]')));
  await np.keyboard.press('p');
  await frames();
  ok('narrow touch screen: p does nothing', !(await modeOn(np)));
  await np.evaluate((k) => sessionStorage.setItem(k, '1'), KEY);
  await np.reload({ waitUntil: 'load' });
  await ready(np);
  await frames();
  ok('narrow touch screen: a page that loads with the key set is the normal page', !(await modeOn(np)) && (await rendered(np, 'article.page')));
  await np.evaluate((k) => sessionStorage.removeItem(k), KEY);
  await np.close();
}

{
  const hp = await open(journey);
  await ready(hp);
  const id = await hp.evaluate(() => {
    const els = [...document.querySelectorAll('article.page [data-book][id], article.page [data-book] [id]')].filter((e) => e.id && e.textContent.trim() && e.getClientRects().length > 0);
    const deep = els.filter((e) => e.getBoundingClientRect().top + scrollY > 1.5 * innerHeight);
    return (deep.length ? deep : els).at(-1)?.id ?? null;
  });
  if (!id) ok('a hash starts the mode on the step with that element', true, 'no element with an id in the text of the journey page');
  else {
    await hp.evaluate((k) => sessionStorage.setItem(k, '1'), KEY);
    await hp.goto(`${base}/`, { waitUntil: 'load' });
    await hp.goto(`${base}${journey}#${encodeURIComponent(id)}`, { waitUntil: 'load' });
    await ready(hp);
    const started = await inMode(hp);
    const shows = await hp.evaluate((id) => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, id);
    ok(`a hash starts the mode on the step with that element (#${id.slice(0, 40)})`, started && shows, `mode ${started}, element rendered ${shows}`);
    await hp.evaluate((k) => { window.mfPara?.stop(); sessionStorage.removeItem(k); }, KEY);
  }
  await hp.close();
}

// Part C: real keys on the page of small practices. The ids come from the page, because Mark adds practices.
if (small) {
  const sp = await open(small.path);
  await ready(sp);
  const keys = await sp.evaluate(() => [...document.querySelectorAll('article.page .sub')].map((s) => s.dataset.p));
  const total = keys.length + 1;
  const key = () => sp.evaluate(() => window.mfPara?.key ?? null);
  const stored = (name) => sp.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? '{}'), name);
  // The practices whose heading is on the screen, by key.
  const shown = () => sp.evaluate(() => [...document.querySelectorAll('article.page .sub')].filter((s) => s.querySelector('h2').getClientRects().length > 0).map((s) => s.dataset.p));
  const pressed = (sel) => waitFn(sp, (sel) => document.querySelector(sel)?.getAttribute('aria-pressed') === 'true', sel);
  await sp.click('[data-practice-random]');
  ok('practices: "Random practice" on the normal page starts the mode on a practice', (await inMode(sp)) && keys.includes(await key()), await key());
  await sp.keyboard.press('Escape');
  await off(sp);
  await sp.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await sp.goto(base + small.path, { waitUntil: 'load' });
  await ready(sp);
  await sp.keyboard.press('p');
  ok('practices: p starts the mode', await inMode(sp));
  ok(`practices: ArrowRight gives the first practice, 2 / ${total}`, await press(sp, 'ArrowRight', `2 / ${total}`), await counted(sp));
  ok('practices: the first practice is on the screen, and the second is not', String(await shown()) === keys[0] && (await key()) === keys[0], String((await shown()).slice(0, 3)));
  const barH = await sp.evaluate(() => document.querySelector('.pm-practice').getBoundingClientRect().height);
  ok('practices: the controls are one line', barH > 0 && barH < 40, `${barH}px`);
  const wideLayout = await sp.evaluate(() => ({ thumb: document.documentElement.classList.contains('pm-thumb'), random: !!document.querySelector('.pm-head .pm-practice [data-para-random]'), count: !!document.querySelector('.pm-hud [data-para-count]'), off: !!document.querySelector('.pm-hud [data-para-off]') }));
  ok('practices: a wide screen keeps its layout, with "Random" beside the name and the counter and "Esc" in the corner', !wideLayout.thumb && wideLayout.random && wideLayout.count && wideLayout.off, JSON.stringify(wideLayout));
  // The controls that are on the screen, and those that lie on a line of the text.
  const controls = () => sp.evaluate((src) => {
    const rects = [];
    for (const node of new Set(new Function(`return (${src})`)()().out)) {
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...range.getClientRects());
    }
    const seen = [...document.querySelectorAll('.pm-practice button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
    const covers = seen.filter((b) => { const a = b.getBoundingClientRect(); return rects.some((r) => r.width > 0 && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top); });
    return { seen: seen.length, covers: covers.length, lines: rects.length };
  }, COLLECT.toString());
  await sp.keyboard.press('s');
  // "Starred only" comes a moment after the star.
  await waitFn(sp, () => document.querySelector('.pm-practice [data-para-only]')?.hidden === false);
  const at1 = await controls();
  ok('practices: the four controls show on a practice, and none covers its text', at1.seen === 4 && at1.covers === 0 && at1.lines > 0, JSON.stringify(at1));
  ok('practices: s stars the practice, and the star button shows pressed', (await pressed('.pm-practice [data-star]')) && !!(await stored('mfcstcm_star_v1')).star?.[keys[0]]);
  await sp.keyboard.press('t');
  ok('practices: t ticks the practice as tried', (await pressed('.pm-practice .tick')) && !!(await stored('mfcstcm_read_v1'))[keys[0]]);
  await sp.keyboard.press('r');
  const moved = await waitFn(sp, (was) => window.mfPara.key && window.mfPara.key !== was, keys[0]);
  ok('practices: r opens another practice on the same page', moved && new URL(sp.url()).pathname === small.path && (await modeOn(sp)), sp.url());
  const far = Math.max(1, Math.floor(keys.length / 2));
  await sp.evaluate((k) => window.mfPara.go(k), far + 1);
  await sp.keyboard.press('s');
  await pressed('.pm-practice [data-star]');
  await sp.evaluate(() => window.mfPara.go(1));
  await sp.click('.pm-practice [data-para-only]');
  ok('practices: with "Starred only" the counter reads 1 / 2 with a star', (await counted(sp)) === '1 / 2 ★', await counted(sp));
  ok('practices: ArrowRight goes from the first starred practice to the second', (await press(sp, 'ArrowRight', '2 / 2 ★')) && (await key()) === keys[far], await key());
  ok('practices: ArrowLeft goes back to the first', (await press(sp, 'ArrowLeft', '1 / 2 ★')) && (await key()) === keys[0]);
  await sp.keyboard.press('r');
  ok('practices: r with "Starred only" opens a starred practice', await waitFn(sp, (want) => window.mfPara.key === want, keys[far]));
  await sp.click('.pm-practice [data-para-only]');
  ok('practices: "Starred only" off gives the count of all practices', (await counted(sp)) === `${far + 2} / ${total}`, await counted(sp));
  for (const [where, step] of [['the text before the first practice', 0], ['the end panel', total]]) {
    await sp.evaluate((k) => window.mfPara.go(k), step);
    const c = await controls();
    ok(`practices: no control shows on ${where}`, c.seen === 0, JSON.stringify(c));
  }
  await sp.evaluate((k) => window.mfPara.go(k), far + 1);
  await sp.reload({ waitUntil: 'load' });
  ok('practices: a reload keeps the practice', (await ready(sp)) && (await waitFn(sp, (want) => window.mfPara.key === want, keys[far])), await key());
  await sp.goto(`${base}/`, { waitUntil: 'load' });
  await sp.goto(base + small.path, { waitUntil: 'load' });
  ok('practices: a load with no # part starts on the practice of last time', (await ready(sp)) && (await waitFn(sp, (want) => window.mfPara.key === want, keys[far])), await key());
  const twin = 'take-a-break~2';
  if (!keys.includes(`aux:${twin}`)) console.log(`  note: the book has no practice #${twin}, so that step is skipped`);
  else {
    await sp.goto(`${base}/`, { waitUntil: 'load' });
    await sp.goto(`${base}${small.path}#${twin}`, { waitUntil: 'load' });
    await ready(sp);
    const hit = await waitFn(sp, (id) => window.mfPara.key === `aux:${id}` && document.getElementById(id)?.getClientRects().length > 0, twin);
    ok(`practices: #${twin} starts the mode on that practice`, hit && String(await shown()) === `aux:${twin}`, await key());
  }
  const last = await key();
  await sp.keyboard.press('Escape');
  await off(sp);
  const left = await sp.evaluate((want) => {
    const r = document.querySelector(`.sub[data-p="${CSS.escape(want)}"] h2`).getBoundingClientRect();
    return { classes: [...document.querySelectorAll('*')].filter((e) => [...e.classList].some((c) => c === 'pm' || c.startsWith('pm-'))).length, inView: r.bottom > 0 && r.top < innerHeight };
  }, last);
  ok('practices: Esc leaves no pm class and no bar, with the practice in view', left.classes === 0 && left.inView, JSON.stringify(left));
  await sp.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  // With the mode off, p shows the practice that the reader looks at. A practice is a few lines, and a reviewer got the practice two further on.
  const settle = () => new Promise((r) => setTimeout(r, 400));
  const started = async () => { await sp.keyboard.press('p'); const got = (await inMode(sp)) ? await key() : null; await sp.keyboard.press('Escape'); await off(sp); await sp.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); return got; };
  const spots = [0, 1, 20, 100, 300, 480, 700, keys.length - 5, keys.length - 1].filter((n, k, all) => n >= 0 && n < keys.length && all.indexOf(n) === k);
  const wrongLink = [];
  for (const n of spots) {
    await sp.goto(`${base}/`, { waitUntil: 'load' });
    await sp.goto(`${base}${small.path}#${encodeURIComponent(keys[n].slice(4))}`, { waitUntil: 'load' });
    await ready(sp);
    await settle();
    const got = await started();
    if (got !== keys[n]) wrongLink.push(`${n}: ${got}`);
  }
  ok(`practices: with the mode off, p on a link to a practice shows that practice (${spots.length} links)`, wrongLink.length === 0, wrongLink.join(', '));
  const wrongScroll = [];
  for (const n of spots.slice(1, 6)) {
    await sp.goto(`${base}/`, { waitUntil: 'load' });
    await sp.goto(base + small.path, { waitUntil: 'load' });
    await ready(sp);
    // The name of the practice goes just under the filter box, twice, because the heights of the practices above it settle after the first jump.
    for (let k = 0; k < 2; k++) {
      await sp.evaluate((want) => { const h = document.querySelector(`.sub[data-p="${CSS.escape(want)}"] h2`); h.scrollIntoView(); scrollBy(0, h.getBoundingClientRect().top - document.querySelector('.filter').getBoundingClientRect().bottom - 4); }, keys[n]);
      await settle();
    }
    const got = await started();
    if (got !== keys[n]) wrongScroll.push(`${n}: ${got}`);
  }
  ok('practices: with the mode off and no # part, p shows the first practice under the filter box', wrongScroll.length === 0, wrongScroll.join(', '));
  await sp.close();
}

// ---------- Part D: the page of small practices under the thumb ----------
// A phone: one practice on the screen, a bar at the foot of the window, taps and swipes. The ids and counts come from the page.
if (small) {
  const PHONE = { w: 390, h: 844, touch: true };
  const phone = await browser.createBrowserContext();
  const tp = await open('/practices/', { ...PHONE, context: phone });
  const frames = () => tp.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = () => tp.evaluate(() => window.mfPara?.key ?? null);
  const becomes = (want) => waitFn(tp, (want) => window.mfPara.key === want, want);
  const go = async (i) => { await tp.evaluate((i) => window.mfPara.go(i), i); await settle(tp); await frames(); };
  const shownKeys = () => tp.evaluate(() => [...document.querySelectorAll('article.page .sub')].filter((s) => { const h = s.querySelector('h2'); return h.getClientRects().length > 0 && h.getBoundingClientRect().height > 0; }).map((s) => s.dataset.p));
  const centre = (sel) => tp.evaluate((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }, sel);
  // A finger on the middle of the control, so that whatever lies over it gets the tap.
  const tap = async (sel) => { const c = await centre(sel); if (!c) return false; await tp.touchscreen.tap(c.x, c.y); return true; };
  const PREV = '.pm-hud > [data-para-prev]', NEXT = '.pm-hud > [data-para-next]', RANDOM = '.pm-hud > [data-para-random]';
  const overflow = () => tp.evaluate(() => document.documentElement.scrollWidth);

  const link = await tp.evaluate(() => {
    const links = [...document.querySelectorAll('li.prow a[data-practice]')];
    const a = links[Math.floor(links.length / 2)];
    return a ? a.getAttribute('href') : null;
  });
  await Promise.all([tp.waitForNavigation({ waitUntil: 'load' }).catch(() => {}), tp.tap(`li.prow a[data-practice][href="${link}"]`)]);
  await ready(tp);
  await inMode(tp);
  await settle(tp);
  const keys = await tp.evaluate(() => [...document.querySelectorAll('article.page .sub')].map((s) => s.dataset.p));
  const total = keys.length + 1;
  const first = await tp.evaluate(() => ({ path: location.pathname, want: `aux:${decodeURIComponent(location.hash.slice(1))}`, pm: document.documentElement.classList.contains('pm'), thumb: document.documentElement.classList.contains('pm-thumb'), on: window.mfPara?.on === true, key: window.mfPara?.key ?? null }));
  const firstShown = await shownKeys();
  const chrome1 = { bar: await rendered(tp, '.bar'), filter: await rendered(tp, '.filter') };
  ok('phone: a tap on a small practice of /practices/ shows that practice alone, with no header and no filter box', first.path === small.path && first.pm && first.thumb && first.on && first.key === first.want && first.want === `aux:${link.split('#')[1] && decodeURIComponent(link.split('#')[1])}` && String(firstShown) === first.key && !chrome1.bar && !chrome1.filter, JSON.stringify({ ...first, link, shown: firstShown.slice(0, 3), ...chrome1 }));

  const layout = await tp.evaluate(() => {
    const box = (e) => { const r = e?.getBoundingClientRect(); return r && { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const hud = document.querySelector('.pm-hud');
    const q = (s) => document.querySelector(s);
    const nav = ['prev', 'random', 'next'].map((n) => hud?.querySelector(`:scope > [data-para-${n}]`));
    const own = ['.pm-hud .pm-practice .tick', '.pm-hud .pm-practice [data-star]'].map(q);
    const all = [...nav, ...own].filter(Boolean);
    // A button is free when the point at its middle and near each corner is its own.
    const free = all.map((b) => { const r = b.getBoundingClientRect(); return [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]].every(([x, y]) => b.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))); });
    const off = q('.pm-head [data-para-off]');
    return { fixed: !!hud && getComputedStyle(hud).position === 'fixed', hud: box(hud), nav: nav.map(box), own: own.map(box), free, count: box(q('.pm-head [data-para-count]')), off: box(off), label: off?.getAttribute('aria-label'), w: innerWidth, h: innerHeight };
  });
  const inside = (r) => !!r && r.l >= 0 && r.t >= 0 && r.r <= layout.w && r.b <= layout.h;
  const [bp, br, bn] = layout.nav;
  ok('phone: the bar is fixed at the foot, with the left arrow, "Random" and the right arrow in one row, each 44 px or more, none covering another', layout.fixed && !!layout.hud && layout.hud.b <= layout.h + 1 && layout.hud.b >= layout.h - 24 && layout.nav.every((r) => inside(r) && r.w >= 44 && r.h >= 44) && !!bp && !!br && !!bn && bp.r <= br.l && br.r <= bn.l && Math.max(bp.t, br.t, bn.t) < Math.min(bp.b, br.b, bn.b) && layout.free.length === 5 && layout.free.every(Boolean), JSON.stringify([layout.fixed, layout.hud, layout.nav, layout.free, layout.w, layout.h]));
  ok('phone: the bar holds "Tried" and the star, each 40 px high or more', layout.own.every((r) => inside(r) && r.h >= 40), JSON.stringify(layout.own));
  ok('phone: the counter and the close button are at the top of the window, and the close button is 40 px or more and named "Close"', inside(layout.count) && inside(layout.off) && layout.count.b <= layout.h / 4 && layout.off.b <= layout.h / 4 && layout.off.w >= 40 && layout.off.h >= 40 && layout.label === 'Close', JSON.stringify([layout.count, layout.off, layout.label]));

  // Five practices in a row that each fit above the bar, so that one tap or one swipe is one step.
  const run = await tp.evaluate(() => {
    const subs = [...document.querySelectorAll('article.page .sub')];
    let len = 0;
    for (let k = Math.floor(subs.length / 3); k < subs.length; k++) {
      window.mfPara.go(k + 1);
      scrollTo({ top: 0, behavior: 'instant' });
      len = subs[k].getBoundingClientRect().bottom <= document.querySelector('.pm-hud').getBoundingClientRect().top - 40 ? len + 1 : 0;
      if (len === 5) return k - 4;
    }
    return null;
  });
  ok('phone: found five short practices in a row for the taps and swipes', run !== null, String(run));
  const at = run ?? 0;
  // The counter and the key of the practice at index k of the page.
  const stands = async (k) => (await becomes(keys[k])) && (await counted(tp)) === `${k + 2} / ${total}`;

  await go(at + 1);
  const taps = [];
  for (const [sel, k] of [[NEXT, at + 1], [NEXT, at + 2], [NEXT, at + 3], [PREV, at + 2], [PREV, at + 1]]) {
    await tap(sel);
    if (!(await stands(k))) taps.push(`${sel.match(/para-(\w+)/)[1]} wanted ${k + 2}, got ${await counted(tp)}`);
    await settle(tp);
  }
  ok('phone: each tap on the right arrow shows the next practice in page order, and each tap on the left arrow the one before', taps.length === 0, taps.join(' | '));
  const rolls = [];
  for (let k = 0; k < 4; k++) {
    const was = await key();
    await tap(RANDOM);
    const moved = await waitFn(tp, (was) => window.mfPara.key && window.mfPara.key !== was, was);
    await settle(tp);
    const s = await shownKeys();
    if (!moved || s.length !== 1 || s[0] !== (await key())) rolls.push(`${was} -> ${await key()}, ${s.length} shown`);
  }
  ok('phone: each tap on "Random" shows another practice, alone', rolls.length === 0, rolls.join(' | '));

  // The protocol's own touch events, with an empty list at the end. The touch end of puppeteer leaves a finger down after
  // a drag that the browser takes for a scroll, and each later drag then has two fingers and proves nothing.
  const finger = await tp.createCDPSession();
  const touch = (type, touchPoints) => finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  const swipe = async (x, y, dx, dy) => {
    await touch('touchStart', [{ x, y }]);
    for (let k = 1; k <= 6; k++) await touch('touchMove', [{ x: x + (dx * k) / 6, y: y + (dy * k) / 6 }]);
    await touch('touchEnd', []);
  };
  // The height of the name of the practice on the screen: a drag there is over the text and not over the bar.
  const textY = () => tp.evaluate((want) => { const r = document.querySelector(`.sub[data-p="${CSS.escape(want)}"] h2`).getClientRects()[0]; return r.top + r.height / 2; }, keys[cur]);
  let cur = at + 1;
  await go(cur + 1);
  const swipes = [];
  for (const [name, x, dx, step] of [['left', 260, -120, 1], ['left', 260, -120, 1], ['right', 130, 120, -1]]) {
    await swipe(x, await textY(), dx, 4);
    cur += step;
    const got = await stands(cur);
    await pause(300);
    if (!got || (await key()) !== keys[cur]) swipes.push(`${name} wanted ${cur + 2}, got ${await counted(tp)}`);
    await go(cur + 1);
  }
  ok('phone: a swipe to the left shows the next practice, and a swipe to the right the one before', swipes.length === 0, swipes.join(' | '));
  const still = [];
  for (const [name, x, y, dx, dy] of [['30 px to the left', 260, null, -30, 2], ['30 px to the right', 130, null, 30, 2], ['120 px down', 200, null, 10, 120], ['120 px up', 200, 400, 10, -120], ['right from 10 px off the left edge', 10, null, 120, 4]]) {
    await go(cur + 1);
    await swipe(x, y ?? (await textY()), dx, dy);
    await pause(500);
    if ((await key()) !== keys[cur]) still.push(`${name}: ${await counted(tp)}`);
  }
  // One good swipe after them, so that a finger that no longer reaches the page cannot pass the line.
  await go(cur + 1);
  await swipe(260, await textY(), -120, 4);
  if (!(await becomes(keys[cur + 1]))) still.push('the swipe after these drags did nothing');
  ok('phone: a short drag, a drag up or down and a drag from the edge of the window keep the practice', still.length === 0, still.join(' | '));

  await go(cur + 1);
  const pressedBoth = () => waitFn(tp, () => ['.pm-hud .tick', '.pm-hud [data-star]'].every((s) => document.querySelector(s)?.getAttribute('aria-pressed') === 'true'));
  await tap('.pm-hud .tick');
  const ticked = await waitFn(tp, () => document.querySelector('.pm-hud .tick')?.getAttribute('aria-pressed') === 'true');
  await tap('.pm-hud [data-star]');
  const both = await pressedBoth();
  const stored = await tp.evaluate((k) => ({ read: !!JSON.parse(localStorage.getItem('mfcstcm_read_v1') ?? '{}')[k], star: !!JSON.parse(localStorage.getItem('mfcstcm_star_v1') ?? '{}').star?.[k] }), keys[cur]);
  ok('phone: a tap on "Tried" and on the star marks the practice and keeps the marks in the browser', ticked && both && stored.read && stored.star, JSON.stringify([ticked, both, stored]));
  await tp.reload({ waitUntil: 'load' });
  await ready(tp);
  const back = (await inMode(tp)) && (await becomes(keys[cur]));
  ok('phone: a reload keeps the practice in the mode, with "Tried" and the star pressed', back && (await pressedBoth()), `${back}, ${await key()}`);
  await waitFn(tp, () => document.querySelector('.pm-hud [data-para-only]')?.hidden === false);
  const only = await tp.evaluate(() => { const b = document.querySelector('.pm-hud [data-para-only]'); const r = b?.getBoundingClientRect(); return b && r.height > 0 ? { text: b.textContent.trim(), inside: r.left >= 0 && r.right <= 390 && r.bottom <= innerHeight } : null; });
  ok('phone: with a star, "Starred only" shows in the bar, and the page has no sideways scroll', !!only && only.inside && /Starred only/.test(only.text) && (await overflow()) <= 390, JSON.stringify([only, await overflow()]));

  const widths = [];
  for (const i of [0, cur + 1, total]) {
    await go(i);
    widths.push(await overflow());
  }
  ok('phone: no sideways scroll on the first step, on a practice and on the end step', widths.every((w) => w <= 390), widths.join(', '));

  await go(0);
  const isOff = (sel) => tp.evaluate((sel) => { const e = document.querySelector(sel); return !!e && (e.disabled || e.getAttribute('aria-disabled') === 'true'); }, sel);
  const prevOff = await isOff(PREV), rollThere = await rendered(tp, RANDOM);
  const firstLine = { para: await rendered(tp, 'button[data-para]'), random: await rendered(tp, '[data-practice-random]') };
  const backLink = await tp.evaluate(() => { const r = document.querySelector('article.page p.back a')?.getBoundingClientRect(); return r ? { t: Math.round(r.top), h: Math.round(r.height) } : null; });
  ok('phone: on the first step the two buttons of the first line do not show, and the link back has a touch area 44 px high or more, inside the window', !firstLine.para && !firstLine.random && !!backLink && backLink.h >= 44 && backLink.t >= 0, JSON.stringify([firstLine, backLink]));
  let url = await tp.evaluate(() => location.pathname);
  await tap(PREV);
  await pause(600);
  const stayed0 = (await tp.evaluate(() => location.pathname)) === url && (await tp.evaluate(() => window.mfPara?.i)) === 0;
  ok('phone: on the first step the left arrow is disabled, and a tap on it stays on the page', prevOff && stayed0, `disabled ${prevOff}, stayed ${stayed0}, ${tp.url()}`);
  await ready(tp);
  if (new URL(tp.url()).pathname !== small.path) await tp.goto(base + small.path, { waitUntil: 'load' });
  await go(0);
  await tap(RANDOM);
  const rolled = await waitFn(tp, () => window.mfPara.i > 0 && !!window.mfPara.key);
  ok('phone: on the first step "Random" shows, and a tap on it shows a practice', rollThere && rolled && keys.includes(await key()), `${rollThere}, ${await key()}`);
  await go(total);
  const nextOff = await isOff(NEXT);
  url = await tp.evaluate(() => location.pathname);
  await tap(NEXT);
  await pause(600);
  const stayedN = (await tp.evaluate(() => location.pathname)) === url && (await tp.evaluate((n) => window.mfPara?.i === n, total));
  ok('phone: on the end step the right arrow is disabled, and a tap on it stays on the page', nextOff && stayedN, `disabled ${nextOff}, stayed ${stayedN}, ${tp.url()}`);
  await ready(tp);
  if (new URL(tp.url()).pathname !== small.path) await tp.goto(base + small.path, { waitUntil: 'load' });
  await go(total);
  await tap(PREV);
  ok('phone: on the end step a tap on the left arrow shows the last practice', await becomes(keys.at(-1)), await key());

  const clash = await tp.evaluate(() => {
    const rects = (el) => {
      const out = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!/\S/.test(walker.currentNode.data)) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        out.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
      }
      return out;
    };
    const subs = [...document.querySelectorAll('article.page .sub')];
    const bad = [];
    let looked = 0;
    subs.forEach((s, k) => {
      window.mfPara.go(k + 1);
      scrollTo({ top: 0, behavior: 'instant' });
      const name = rects(s.querySelector('h2'));
      const prose = s.querySelector('.prose');
      const body = prose ? rects(prose) : [];
      const text = [...name, ...body.filter((r) => r.top < body[0].bottom - 1)];
      if (name.length) looked++;
      for (const sel of ['[data-para-off]', '[data-para-count]', 'article.page p.back']) {
        const b = document.querySelector(sel)?.getBoundingClientRect();
        if (b?.width && b.height && text.some((r) => r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5)) bad.push(`${s.dataset.p} under ${sel}`);
      }
    });
    return { looked, total: subs.length, bad: bad.length, sample: bad.slice(0, 3) };
  });
  ok('phone: at the top of each practice, the close button, the counter and the link back cover no part of its name or first line', clash.looked === keys.length && clash.bad === 0, JSON.stringify(clash));

  // The practice with the most text is taller than the room above the bar.
  const long = await tp.evaluate(() => [...document.querySelectorAll('article.page .sub')].reduce((best, s, k, all) => (s.textContent.length > all[best].textContent.length ? k : best), 0));
  const lines = () => tp.evaluate((src, i) => {
    if (window.mfPara.i !== i) return;
    window.__lines ??= new Map();
    const foot = document.querySelector('.pm-hud').getBoundingClientRect().top;
    for (const node of new Set(new Function(`return (${src})`)()().out)) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()];
      const seen = window.__lines.get(node) ?? rects.map(() => false);
      rects.forEach((r, k) => { if (r.top >= -1 && r.bottom <= foot + 1) seen[k] = true; });
      window.__lines.set(node, seen);
    }
  }, COLLECT.toString(), long + 1);
  await go(long + 1);
  const y0 = await tp.evaluate(() => scrollY);
  const tall = await tp.evaluate((want) => document.querySelector(`.sub[data-p="${CSS.escape(want)}"]`).getBoundingClientRect().bottom > document.querySelector('.pm-hud').getBoundingClientRect().top, keys[long]);
  await lines();
  await tap(NEXT);
  const scrolled = await waitFn(tp, (y0) => scrollY > y0, y0);
  await settle(tp);
  await lines();
  ok('phone: on the longest practice the first tap on the right arrow scrolls and keeps the practice', tall && y0 === 0 && scrolled && (await key()) === keys[long], JSON.stringify([keys[long], tall, y0, scrolled, await key()]));
  let onward = false;
  for (let k = 0; k < 60 && !onward; k++) {
    const y = await tp.evaluate(() => scrollY);
    await tap(NEXT);
    await waitFn(tp, (y, i) => window.mfPara.i !== i || scrollY !== y, y, long + 1);
    await settle(tp);
    onward = await tp.evaluate((i) => window.mfPara.i !== i, long + 1);
    if (!onward) await lines();
  }
  const unseen = await tp.evaluate(() => { const all = [...(window.__lines?.values() ?? [])].flat(); return { lines: all.length, missed: all.filter((x) => !x).length }; });
  const after = long + 1 < keys.length ? keys[long + 1] : null;
  ok('phone: more taps move on after each line of the longest practice was whole above the bar', onward && (await key()) === after && unseen.lines > 0 && unseen.missed === 0, `${unseen.missed} of ${unseen.lines} lines never above the bar, moved ${onward}`);

  await go(long + 1);
  await tap(NEXT);
  await waitFn(tp, () => scrollY > 0);
  await settle(tp);
  const before = await tp.evaluate(() => scrollY);
  await tp.setViewport({ width: 390, height: 760, isMobile: true, hasTouch: true });
  await pause(400);
  const resized = await tp.evaluate(() => ({ y: scrollY, key: window.mfPara?.key ?? null, h: innerHeight }));
  ok('phone: when only the height of the window changes, the page stays scrolled on the same practice', before > 0 && resized.y > 0 && resized.key === keys[long], JSON.stringify([before, resized, keys[long]]));
  await tp.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await frames();

  await go(cur + 1);
  await tap('.pm-head [data-para-off]');
  const left = await off(tp);
  await settle(tp);
  const closed = await tp.evaluate((want, k) => {
    const r = document.querySelector(`.sub[data-p="${CSS.escape(want)}"] h2`).getBoundingClientRect();
    return { thumb: document.documentElement.classList.contains('pm-thumb'), stored: sessionStorage.getItem(k), name: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight, top: Math.round(r.top) };
  }, keys[cur], KEY);
  ok('phone: a tap on the close button ends the mode and shows the normal page with the name of that practice in the window', left && !closed.thumb && closed.stored === null && closed.name && (await rendered(tp, '.bar')), JSON.stringify(closed));
  await tp.close();

  const fresh = async () => {
    const p = await open(small.path, { ...PHONE, context: phone });
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await p.reload({ waitUntil: 'load' });
    await ready(p);
    return p;
  };
  const rp = await fresh();
  const buttons = { para: await rendered(rp, 'button[data-para]'), random: await rendered(rp, '[data-practice-random]'), kbd: await rendered(rp, 'button[data-para] kbd'), on: await modeOn(rp) };
  ok('phone: the page of small practices has the buttons "One practice at a time" and "Random practice", with no key letter', buttons.para && buttons.random && !buttons.kbd && !buttons.on, JSON.stringify(buttons));
  await rp.tap('[data-practice-random]');
  ok('phone: a tap on "Random practice" starts the mode on a practice', (await inMode(rp)) && (await waitFn(rp, () => window.mfPara.key?.startsWith('aux:'))), await rp.evaluate(() => window.mfPara.key));
  await rp.close();
  const bp2 = await fresh();
  await bp2.tap('button[data-para]');
  ok('phone: a tap on "One practice at a time" starts the mode', await inMode(bp2), await bp2.evaluate(() => `${window.mfPara.i}`));
  await bp2.close();
  await phone.close();
}

// ---------- Parts E and F: the items pages ----------
// Runs in the page. The top-level list items, the ones on the screen, and the number that the list shows for each of those.
const TOPS = 'article.page .prose[data-book] > :is(ul, ol) > li';
const onScreen = (p) => p.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((li, k) => {
  const cs = getComputedStyle(li);
  if (cs.display === 'none' || cs.visibility === 'hidden' || li.getBoundingClientRect().height === 0) return [];
  const list = li.parentElement;
  // A list counts each item that is displayed as a list item, shown or not, so this is the number of the marker.
  let number = null;
  if (list.localName === 'ol') {
    number = list.start - 1;
    for (const item of list.children) {
      if (getComputedStyle(item).display === 'list-item') number = item.hasAttribute('value') ? item.value : number + 1;
      if (item === li) break;
    }
  }
  return [{ k, number, marker: cs.display === 'list-item' && cs.listStyleType !== 'none' }];
}), TOPS);
const numbersOf = (p) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((li) => {
  const list = li.parentElement;
  if (list.localName !== 'ol') return null;
  let n = list.start - 1;
  for (const item of list.children) { n = item.hasAttribute('value') ? item.value : n + 1; if (item === li) return n; }
}), TOPS);
const stepNow = (p) => p.evaluate(() => window.mfPara.i);
const storageKeys = (p) => p.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
const wordsOf = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel)?.cloneNode(true); e?.querySelectorAll('kbd').forEach((k) => k.remove()); return e?.textContent.replace(/\s+/g, ' ').trim() ?? null; }, sel);
const firstLine = async (p) => ({
  para: (await rendered(p, '.lede button[data-para]')) ? await wordsOf(p, '.lede button[data-para]') : null,
  random: (await rendered(p, '.lede button[data-item-random]')) ? await wordsOf(p, '.lede button[data-item-random]') : null,
});
// The buttons of a practice that are on the screen.
const practiceControls = (p) => p.evaluate(() => [...document.querySelectorAll('button')]
  .filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && (b.matches('[data-para-only]') || /^(✓ ?)?Tried\b|^[☆★] ?Star|^Star(red only)?\b/.test(b.textContent.trim())))
  .map((b) => b.textContent.trim()));
const fixRandom = (p, x) => p.evaluate((x) => { window.__random ??= Math.random; Math.random = x === null ? window.__random : () => x; }, x);

// The names of the keys that the mode stores on a normal section page: an items page stores no other.
const plainKeys = new Set();
{
  const c = await browser.createBrowserContext();
  const q = await open(journey, { context: c });
  await ready(q);
  await q.keyboard.press('p');
  await inMode(q);
  await q.keyboard.press('ArrowRight');
  await q.reload({ waitUntil: 'load' });
  await ready(q);
  for (const k of await storageKeys(q)) plainKeys.add(k);
  await c.close();
}

for (const { id, path: itemPath } of itemBuilt) {
  const c = await browser.createBrowserContext();
  const q = await open(itemPath, { context: c });
  await ready(q);
  const want = await numbersOf(q);
  const numbered = want.some((n) => n !== null);
  const line = await firstLine(q);
  ok(`items, wide, ${id}: the first line has "${PARA_TEXT}" and "${RANDOM_TEXT}"`, line.para === PARA_TEXT && line.random === RANDOM_TEXT, JSON.stringify(line));
  // One item on the screen, with the number that it has on the normal page.
  const one = async () => { const s = await onScreen(q); return s.length === 1 && s[0].number === want[s[0].k] && (want[s[0].k] === null || s[0].marker) ? s[0].k : null; };
  await q.click('button[data-para]');
  const started = await inMode(q);
  const all = started ? await q.evaluate(() => window.mfPara.n) : 0;
  ok(`items, wide, ${id}: the button starts the mode on the first step, with the title and no item`, started && (await counted(q)) === `1 / ${all}` && (await onScreen(q)).length === 0 && (await rendered(q, 'article.page h1')), await counted(q));
  const walked = [];
  for (const [key, step, item] of [['ArrowRight', 2, 0], ['ArrowRight', 3, 1], ['ArrowRight', 4, 2], ['ArrowLeft', 3, 1]]) {
    const moved = await press(q, key, `${step} / ${all}`);
    const got = await one();
    if (!moved || got !== item) walked.push(`${key} wanted item ${item}, got ${got} at ${await counted(q)}`);
  }
  ok(`items, wide, ${id}: the arrows walk the items one by one${numbered ? ', each with its own number' : ''}`, walked.length === 0, walked.join(' | '));
  const controls = await practiceControls(q);
  ok(`items, wide, ${id}: "Random" shows, and no "Tried", "Star" or "Starred only"`, (await rendered(q, '[data-para-random]')) && controls.length === 0, JSON.stringify(controls));
  const rolls = [];
  const roll = async (how, press) => {
    const was = await stepNow(q);
    await press();
    await waitFn(q, (was) => window.mfPara.i !== was, was);
    await settle(q);
    const got = await one();
    if ((await stepNow(q)) === was || got === null) rolls.push(`${how} from step ${was}: step ${await stepNow(q)}, item ${got}`);
  };
  // With one fixed value of Math.random, a pick that can be the step on the screen is that step on the second press.
  for (const x of [0, 0.999999, 0.5, null]) {
    await fixRandom(q, x);
    for (let k = 0; k < 3; k++) await roll(`r (random ${x})`, () => q.keyboard.press('r'));
  }
  await roll('a click on [data-para-random]', () => q.click('[data-para-random]').catch(() => {}));
  await q.evaluate(() => window.mfPara.go(0));
  await roll('r from the first step', () => q.keyboard.press('r'));
  ok(`items, wide, ${id}: r and "Random" always go to another step that holds an item${numbered ? ', with its number' : ''}`, rolls.length === 0, rolls.join(' | '));
  const far = Math.floor(want.length * 0.8);
  await q.evaluate((i) => window.mfPara.go(i), far + 1);
  const at = { step: await stepNow(q), item: await one() };
  await q.reload({ waitUntil: 'load' });
  await ready(q);
  const kept = (await inMode(q)) && (await waitFn(q, (i) => window.mfPara.i === i, at.step));
  ok(`items, wide, ${id}: a reload keeps the step${numbered ? ', with its number' : ''}`, kept && at.item !== null && (await one()) === at.item, JSON.stringify([at, kept, await one()]));
  await q.keyboard.press('Escape');
  ok(`items, wide, ${id}: Escape leaves the mode`, await off(q));
  const starts = [];
  for (const x of [0, 0.999999, null]) {
    await q.reload({ waitUntil: 'load' });
    await ready(q);
    await fixRandom(q, x);
    await q.click('button[data-item-random]').catch(() => {});
    if (!(await inMode(q)) || (await one()) === null) starts.push(`random ${x}: ${JSON.stringify(await onScreen(q))}`);
    await q.keyboard.press('Escape');
    await off(q);
  }
  ok(`items, wide, ${id}: "${RANDOM_TEXT}" starts the mode on a step that holds an item`, starts.length === 0, starts.join(' | '));
  const extra = (await storageKeys(q)).filter((k) => !plainKeys.has(k));
  ok(`items, wide, ${id}: the page stores no key that a normal section page does not, so no star and no tick`, extra.length === 0, extra.join(', '));
  await c.close();
}

for (const { id, path: itemPath } of itemBuilt) {
  const c = await browser.createBrowserContext();
  const PHONE = { w: 390, h: 844, touch: true, context: c };
  {
    const w = await open(itemPath, PHONE);
    await ready(w);
    const r = await w.evaluate(WALK, COLLECT.toString());
    ok(`items, phone, ${id}: the text is whole and in order, one item on each step`, !itemsBad(r.items) && !r.missing[0] && !r.orderBad[0] && !r.repeats[0] && r.endOk, JSON.stringify([r.items, r.missing, r.orderBad, r.repeats, r.endOk]));
    await w.close();
  }
  const q = await open(itemPath, PHONE);
  await ready(q);
  const line = await firstLine(q);
  ok(`items, phone, ${id}: the first line has "${PARA_TEXT}" and "${RANDOM_TEXT}", with no key letter`, line.para === PARA_TEXT && line.random === RANDOM_TEXT && !(await rendered(q, '.lede button[data-para] kbd')), JSON.stringify(line));
  const centre = (sel) => q.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length); const r = e?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }, sel);
  const tap = async (sel) => { const at = await centre(sel); if (!at) return false; await q.touchscreen.tap(at.x, at.y); return true; };
  const PREV = '[data-para-prev]', NEXT = '[data-para-next]', RANDOM = '[data-para-random]';
  const one = async () => { const s = await onScreen(q); return s.length === 1 ? s[0].k : null; };
  const go = async (i) => { await q.evaluate((i) => window.mfPara.go(i), i); await settle(q); };
  const pause = () => new Promise((r) => setTimeout(r, 400));
  await q.tap('button[data-para]');
  ok(`items, phone, ${id}: a tap on the button starts the mode on the first step`, (await inMode(q)) && (await stepNow(q)) === 0 && (await onScreen(q)).length === 0);
  const all = await q.evaluate(() => window.mfPara.n);
  const bar = await q.evaluate(() => {
    const box = (sel) => { const e = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length); const r = e?.getBoundingClientRect(); return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height } : null; };
    return { nav: ['prev', 'random', 'next'].map((n) => box(`[data-para-${n}]`)), top: ['count', 'off'].map((n) => box(`[data-para-${n}]`)), w: innerWidth, h: innerHeight };
  });
  const [bp, br, bn] = bar.nav;
  ok(`items, phone, ${id}: the bar at the foot has previous, "Random" and next in one row, each 52 px high or more`, bar.nav.every((r) => r && r.h >= 52 && r.t > bar.h / 2 && r.b <= bar.h + 1 && r.l >= 0 && r.r <= bar.w) && bp.r <= br.l && br.r <= bn.l, JSON.stringify(bar.nav));
  ok(`items, phone, ${id}: the counter and the close button are in the top corner`, bar.top.every((r) => r && r.b <= bar.h / 4 && r.l >= bar.w / 2 && r.r <= bar.w), JSON.stringify(bar.top));
  const disabled = (sel) => q.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length); return !!e && (e.disabled || e.getAttribute('aria-disabled') === 'true'); }, sel);
  const path = new URL(q.url()).pathname;
  const holds = async (sel, step) => { const off = await disabled(sel); await tap(sel); await pause(); return off && new URL(q.url()).pathname === path && (await stepNow(q)) === step; };
  ok(`items, phone, ${id}: previous is off on the first step, and a tap on it stays`, await holds(PREV, 0));
  // Five items in a row that each fit above the bar, so that one tap or one swipe is one step.
  const run = await q.evaluate((sel) => {
    const items = [...document.querySelectorAll(sel)];
    let len = 0;
    for (let k = Math.floor(items.length / 3); k < items.length; k++) {
      window.mfPara.go(k + 1);
      scrollTo({ top: 0, behavior: 'instant' });
      const foot = document.querySelector('[data-para-next]').getBoundingClientRect().top;
      len = items[k].getBoundingClientRect().bottom <= foot - 40 ? len + 1 : 0;
      if (len === 5) return k - 4;
    }
    return null;
  }, TOPS);
  ok(`items, phone, ${id}: found five short items in a row for the taps and swipes`, run !== null, String(run));
  let item = run ?? 0;
  const stands = async (k) => (await waitFn(q, (i) => window.mfPara.i === i, k + 1)) && (await one()) === k;
  await go(item + 1);
  const taps = [];
  for (const [sel, move] of [[NEXT, 1], [NEXT, 1], [NEXT, 1], [PREV, -1], [PREV, -1]]) {
    await tap(sel);
    item += move;
    if (!(await stands(item))) taps.push(`${sel} wanted item ${item}, got ${await one()}`);
    await settle(q);
  }
  ok(`items, phone, ${id}: a tap on next shows the next item, and a tap on previous the one before`, taps.length === 0, taps.join(' | '));
  const finger = await q.createCDPSession();
  const touch = (type, touchPoints) => finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  const swipes = [];
  for (const [name, x, dx, move] of [['left', 260, -120, 1], ['left', 260, -120, 1], ['right', 130, 120, -1]]) {
    const y = await q.evaluate((sel, k) => { const r = document.querySelectorAll(sel)[k].getClientRects()[0]; return r.top + Math.min(r.height / 2, 20); }, TOPS, item);
    await touch('touchStart', [{ x, y }]);
    for (let k = 1; k <= 6; k++) await touch('touchMove', [{ x: x + (dx * k) / 6, y }]);
    await touch('touchEnd', []);
    item += move;
    const got = await stands(item);
    await pause();
    if (!got || (await one()) !== item) swipes.push(`${name} wanted item ${item}, got ${await one()}`);
    await go(item + 1);
  }
  ok(`items, phone, ${id}: a swipe to the left is next, and a swipe to the right is previous`, swipes.length === 0, swipes.join(' | '));
  const controls = await practiceControls(q);
  ok(`items, phone, ${id}: no "Tried", "Star" or "Starred only" on an item`, controls.length === 0, JSON.stringify(controls));
  const rolls = [];
  for (const x of [0, 0.999999, null]) {
    await fixRandom(q, x);
    for (let k = 0; k < 2; k++) {
      const was = await stepNow(q);
      await tap(RANDOM);
      await waitFn(q, (was) => window.mfPara.i !== was, was);
      await settle(q);
      if ((await stepNow(q)) === was || (await one()) === null) rolls.push(`random ${x} from step ${was}: step ${await stepNow(q)}, item ${await one()}`);
    }
  }
  ok(`items, phone, ${id}: each tap on "Random" goes to another step that holds an item`, rolls.length === 0, rolls.join(' | '));
  item = run ?? 0;
  await go(item + 1);
  await q.reload({ waitUntil: 'load' });
  await ready(q);
  ok(`items, phone, ${id}: a reload keeps the step`, (await inMode(q)) && (await stands(item)), `${await stepNow(q)} wants ${item + 1}`);
  await go(all);
  ok(`items, phone, ${id}: next is off on the end step, and a tap on it stays`, await holds(NEXT, all));
  // Each item scrolled to its foot: the last line of its text is above the bar.
  const covered = await q.evaluate((sel) => {
    const items = [...document.querySelectorAll(sel)];
    const bad = [];
    items.forEach((li, k) => {
      window.mfPara.go(k + 1);
      scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      const range = document.createRange();
      range.selectNodeContents(li);
      const last = Math.max(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => r.bottom));
      const foot = Math.min(...[...document.querySelectorAll('[data-para-prev], [data-para-next], [data-para-random]')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().top));
      if (!(last <= foot + 1)) bad.push(k);
    });
    return { looked: items.length, bad: bad.length, sample: bad.slice(0, 5) };
  }, TOPS);
  ok(`items, phone, ${id}: the bar never covers the last line of an item`, covered.looked > 0 && covered.bad === 0, JSON.stringify(covered));
  await go(item + 1);
  await tap('[data-para-off]');
  ok(`items, phone, ${id}: the close button ends the mode, and the two buttons show again`, (await off(q)) && (await rendered(q, 'button[data-para]')) && (await rendered(q, 'button[data-item-random]')));
  await q.tap('button[data-item-random]').catch(() => {});
  ok(`items, phone, ${id}: a tap on "${RANDOM_TEXT}" starts the mode on a step that holds an item`, (await inMode(q)) && (await one()) !== null, JSON.stringify(await onScreen(q)));
  await q.close();

  // A window low enough that the longest item does not fit: next scrolls first, and each line is above the bar before the step changes.
  const low = await open(itemPath, { ...PHONE, h: 420 });
  await ready(low);
  const long = await low.evaluate((sel) => [...document.querySelectorAll(sel)].reduce((best, li, k, items) => (li.textContent.length > items[best].textContent.length ? k : best), 0), TOPS);
  await low.evaluate((i) => window.mfPara.go(i), long + 1);
  await settle(low);
  const see = () => low.evaluate((sel, k) => {
    if (window.mfPara.i !== k + 1) return;
    const range = document.createRange();
    range.selectNodeContents(document.querySelectorAll(sel)[k]);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    const foot = document.querySelector('[data-para-next]').getBoundingClientRect().top;
    window.__seen ??= rects.map(() => false);
    rects.forEach((r, j) => { if (r.top >= -1 && r.bottom <= foot + 1) window.__seen[j] = true; });
  }, TOPS, long);
  await see();
  // A change of the book can leave no item that is taller than this window, and then one tap is right.
  const tall = await low.evaluate((sel, k) => document.querySelectorAll(sel)[k].getBoundingClientRect().bottom > document.querySelector('[data-para-next]').getBoundingClientRect().top, TOPS, long);
  if (!tall) console.log(`  note: no item of ${id} is taller than a window of 420 px, so nothing has to scroll there`);
  const next = () => low.evaluate(() => { const r = document.querySelector('[data-para-next]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  let taken = 0, onward = false;
  while (taken < 40 && !onward) {
    const y = await low.evaluate(() => scrollY);
    const at = await next();
    await low.touchscreen.tap(at.x, at.y);
    taken++;
    await waitFn(low, (y, i) => window.mfPara.i !== i || scrollY !== y, y, long + 1);
    await settle(low);
    onward = (await stepNow(low)) !== long + 1;
    if (!onward) await see();
  }
  const seen = await low.evaluate(() => window.__seen ?? []);
  ok(`items, low phone window, ${id}: on the longest item next scrolls first, and each line was above the bar before the next step`, (!tall || taken > 1) && onward && (await stepNow(low)) === long + 2 && seen.length > 0 && seen.every(Boolean), `taps ${taken}, ${seen.filter((x) => !x).length} of ${seen.length} lines never above the bar, step ${await stepNow(low)} wants ${long + 2}`);
  await c.close();
}

// Lines 11 and 12 of the contract, at both widths.
for (const { id, path: itemPath } of itemBuilt) {
  for (const [where, size] of [['wide', {}], ['phone', { w: 390, h: 844, touch: true }]]) {
    const c = await browser.createBrowserContext();
    const q = await open(itemPath, { ...size, context: c });
    await ready(q);
    const count = await q.evaluate((sel) => document.querySelectorAll(sel).length, TOPS);
    const spots = (fractions) => fractions.map((f) => Math.floor(count * f));
    await q.click('button[data-para]');
    await inMode(q);
    const moved = [];
    let at = 0;
    for (const [round, k] of spots([0.15, 0.5, 0.85]).flatMap((k) => [0, 1, 2, 3, 4].map((r) => [r, k]))) {
      if (round === 0) await q.evaluate((i) => window.mfPara.go(i), k + 1);
      await settle(q);
      at = await stepNow(q);
      if (round % 2) await q.click('[data-para-off]');
      else await q.keyboard.press('Escape');
      await off(q);
      await settle(q);
      // A click of puppeteer scrolls to the button first, so the button is pressed in the page: nothing scrolls between.
      if (round % 2) await q.keyboard.press('p');
      else await q.evaluate(() => document.querySelector('button[data-para]').click());
      await inMode(q);
      await settle(q);
      const now = await stepNow(q);
      if (now !== at) moved.push(`item ${k} round ${round}: step ${at} came back as ${now}`);
    }
    ok(`items, ${where}, ${id}: leaving the mode and starting it again with no scroll gives the same step`, moved.length === 0, `${moved.length} of 15; ${moved.slice(0, 4).join(' | ')}`);

    const lost = [];
    // Six places spread over the page, and the three items with the most text: a tall item is the one that ends under the window.
    const longest = await q.evaluate((sel) => [...document.querySelectorAll(sel)].map((li, k) => [li.textContent.length, k]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, k]) => k), TOPS);
    const places = [...new Set([...spots([0.05, 0.22, 0.4, 0.58, 0.76, 0.94]), ...longest])];
    for (const k of places) {
      // A new page in the same context has the stored place, and no mode: that choice belongs to a tab.
      if (!(await q.evaluate(() => document.documentElement.classList.contains('pm')))) await q.keyboard.press('p');
      await q.evaluate((i) => window.mfPara.go(i), k + 1);
      await settle(q);
      const home = await open('/', { ...size, context: c });
      const followed = await Promise.all([home.waitForNavigation({ timeout: 5000, waitUntil: 'load' }), home.click('[data-resume]')]).then(() => true, () => false);
      if (!followed || new URL(home.url()).pathname !== itemPath) lost.push(`item ${k}: "Continue reading" opened ${home.url()}`);
      else {
        await ready(home);
        await home.evaluate(() => document.fonts.ready);
        await settle(home);
        const seen = await home.evaluate((sel, k) => {
          const r = document.querySelectorAll(sel)[k].getBoundingClientRect();
          const bar = Math.max(0, document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0);
          // An item that fits under the header is wholly in the window, and a taller one starts in it. 2 px is for rounding.
          const fits = r.height <= innerHeight - bar;
          return { in: r.top >= bar - 2 && (fits ? r.bottom <= innerHeight + 2 : r.top < innerHeight), top: Math.round(r.top), bottom: Math.round(r.bottom), bar: Math.round(bar), h: innerHeight, mode: document.documentElement.classList.contains('pm') };
        }, TOPS, k);
        if (!seen.in || seen.mode) lost.push(`item ${k}: from ${seen.top} to ${seen.bottom}, header ${seen.bar}, in a window of ${seen.h}${seen.mode ? ', in the mode' : ''}`);
      }
      await home.close();
      await q.bringToFront();
    }
    ok(`items, ${where}, ${id}: "Continue reading" from the home page shows the item that the reader was on`, lost.length === 0, `${lost.length} of ${places.length}; ${lost.slice(0, 4).join(' | ')}`);
    await c.close();
  }
}

// Line 14: in a tall window the page cannot scroll the last items to their place, and a reload still keeps the step.
for (const { id, path: itemPath } of itemBuilt) {
  for (const size of [{ w: 1024, h: 1366 }, { w: 2560, h: 1440 }]) {
    const c = await browser.createBrowserContext();
    const q = await open(itemPath, { ...size, context: c });
    await ready(q);
    await q.click('button[data-para]');
    await inMode(q);
    const end = await q.evaluate(() => window.mfPara.n);
    const last = [];
    for (let i = end - 1; i > 0 && last.length < 3; i--) {
      await q.evaluate((i) => window.mfPara.go(i), i);
      if ((await onScreen(q)).length) last.push(i);
    }
    const lost = [];
    for (const step of [...last, end]) {
      await q.evaluate((i) => window.mfPara.go(i), step);
      const was = (await onScreen(q)).map((x) => x.k).join();
      await q.reload({ waitUntil: 'load' });
      await ready(q);
      const same = (await inMode(q)) && (await stepNow(q)) === step && (await onScreen(q)).map((x) => x.k).join() === was;
      if (!same) lost.push(`step ${step} of ${end} came back as ${await stepNow(q)}`);
    }
    ok(`items, ${size.w} by ${size.h}, ${id}: a reload keeps each of the last three items and the end panel`, last.length === 3 && lost.length === 0, lost.join(' | '));
    await c.close();
  }
}

// Part G: the one-at-a-time view of a page has a switch of its own, and one screen has one random control.
// An audit found that a random practice turned Paragraph mode on for each later section, and that two screens had two random buttons with two results.
{
  const ONE = 'mfcstcm_one_v1';
  const PHONE = { w: 390, h: 844, touch: true };
  const switches = (p) => p.evaluate((KEY, ONE) => ({ mode: sessionStorage.getItem(KEY), one: JSON.parse(sessionStorage.getItem(ONE) ?? '{}')[location.pathname] === 1 }), KEY, ONE);
  const normal = async (p) => !(await modeOn(p)) && !(await p.evaluate(() => !!window.mfPara?.on));
  // The random controls that the reader sees. page: the "Random" of the view. start: the button in the first line. practice: "Random practice". section: the die or "Random section".
  const randoms = (p) => p.evaluate(() => [...document.querySelectorAll('a[data-roll], a.roll, a[data-random], button[data-para-random], button[data-practice-random], button[data-item-random]')]
    .filter((e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
    .map((e) => (e.matches('[data-para-random]') ? 'page' : e.matches('button') ? 'start' : e.matches('[data-roll]') ? 'practice' : 'section')));

  // The pages with a view of their own. A run with PARA_ONLY can leave the page of small practices out, and a full run wants it (see above).
  const ownPages = [...(small ? [{ id: 'the small practices', path: small.path, dice: '[data-practice-random]' }] : []), ...itemBuilt.map((x) => ({ ...x, dice: 'button[data-item-random]' }))];

  if (small) {
  const c = await browser.createBrowserContext();
  const q = await open(small.path, { context: c });
  await ready(q);
  await q.click('[data-practice-random]');
  const started = (await inMode(q)) && (await switches(q));
  await q.goto(base + JOURNEY, { waitUntil: 'load' });
  await ready(q);
  const next = await normal(q);
  ok('switch, wide: "Random practice" on the page of small practices sets the switch of that page and not Paragraph mode, and the next section is a normal page', !!started && started.mode === null && started.one && next, JSON.stringify([started, next]));
  await q.goto(base + small.path, { waitUntil: 'load' });
  await ready(q);
  const again = await inMode(q);
  await q.keyboard.press('Escape');
  const ended = (await off(q)) && (await switches(q));
  ok('switch, wide: in the same tab that page opens one practice at a time again, and Escape clears its switch', again && !!ended && ended.mode === null && !ended.one, JSON.stringify([again, ended]));
  await q.keyboard.press('p');
  const byKey = (await inMode(q)) && (await switches(q));
  await q.goto(base + JOURNEY, { waitUntil: 'load' });
  await ready(q);
  ok('switch, wide: the P key on that page is Paragraph mode for the tab, as on each section', !!byKey && byKey.mode === '1' && !byKey.one && (await inMode(q)), JSON.stringify(byKey));
  await c.close();
  }

  // A reviewer found this: the left arrow on the first step of a page's own view stored the key "open at the last chunk",
  // the previous section opened as a normal page and did not use the key, and the next page with a view opened at its last step.
  for (const { id, path, dice } of ownPages) {
    const cb = await browser.createBrowserContext();
    const b = await open(path, { context: cb });
    await ready(b);
    await b.click(dice);
    await inMode(b);
    await b.evaluate(() => window.mfPara.go(0));
    await Promise.all([b.waitForNavigation({ waitUntil: 'load' }).catch(() => null), b.keyboard.press('ArrowLeft')]);
    await ready(b);
    const prev = { left: decodeURIComponent(new URL(b.url()).pathname) !== path, normal: await normal(b), top: await b.evaluate(() => scrollY < 2), key: await b.evaluate(() => sessionStorage.getItem('mfcstcm_para_back_v1')) };
    await b.goto(base + path, { waitUntil: 'load' });
    await ready(b);
    const again = (await inMode(b)) && (await b.evaluate(() => ({ i: window.mfPara.i, n: window.mfPara.n })));
    ok(`switch, wide, ${id}: the left arrow on the first step opens the previous section as a normal page at its top, and the page then does not open at its last step`,
      prev.left && prev.normal && prev.top && prev.key === null && !!again && again.n > 2 && again.i < again.n - 1, JSON.stringify([prev, again]));
    await cb.close();
  }

  for (const { id, path } of itemBuilt) {
    const cw = await browser.createBrowserContext();
    const w = await open(path, { context: cw });
    await ready(w);
    const before = await randoms(w);
    await w.click('button[data-item-random]');
    const on = (await inMode(w)) && (await switches(w));
    const seen = await randoms(w);
    ok(`one random control, wide, ${id}: the normal page has "Random practice" above its title, and with one item on the screen only the "Random" of the page shows`, before.includes('practice') && !!on && on.mode === null && on.one && seen.join() === 'page', JSON.stringify([before, on, seen]));
    await w.goto(base + JOURNEY, { waitUntil: 'load' });
    await ready(w);
    ok(`switch, wide, ${id}: after "${RANDOM_TEXT}" the next section is a normal page`, await normal(w));
    await cw.close();
  }

  for (const pg of ownPages) {
    const cp = await browser.createBrowserContext();
    const p = await open(pg.path, { ...PHONE, context: cp });
    await ready(p);
    await p.tap(pg.dice);
    const on = (await inMode(p)) && (await switches(p));
    const step = await randoms(p);
    await p.evaluate(() => window.mfPara.go(window.mfPara.n));
    await waitFn(p, () => document.documentElement.classList.contains('pm-end'));
    await settle(p);
    const panel = await rendered(p, '.end .acts');
    const end = await randoms(p);
    ok(`one random control, phone, ${pg.id}: on a step and on the end panel only the "Random" of the bar shows`, !!on && on.mode === null && on.one && step.join() === 'page' && panel && end.join() === 'page', JSON.stringify([on, step, panel, end]));
    const other = ownPages.map((x) => x.path).find((x) => x !== pg.path);
    if (other) {
      await p.goto(base + other, { waitUntil: 'load' });
      await ready(p);
      ok(`switch, phone, ${pg.id}: another page that has the view opens as a normal page`, await normal(p), other);
    }
    await cp.close();
  }
}

await finish();
