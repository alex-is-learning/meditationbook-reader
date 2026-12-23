// Paragraph mode in Chrome. Part A: on every section page, the steps together show each word of the normal page, in order. Part B: real key presses, clicks and reloads.
// The page of small practices has its own chunk rule and its own journey (Part C).
// PARA_ONLY=id,id limits Part A to those section ids.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';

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
  return {
    whole,
    base: baseNodes.length,
    n,
    endOk,
    steps: steps.map(({ words, media, tall }) => ({ words, media, tall })),
    missing: [missing.length, missing.slice(0, 3).map(snip)],
    orderBad: [orderBad, orderSample],
    repeats: [repeats.length, repeats.slice(0, 3).map(snip)],
  };
};

const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());
const only = process.env.PARA_ONLY ? new Set(process.env.PARA_ONLY.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const pages = dirs(`${DIST}/v`).flatMap((v) => dirs(`${DIST}/v/${v}`).filter((id) => existsSync(`${DIST}/v/${v}/${id}/index.html`) && (!only || only.has(id))).map((id) => ({ id, path: `/v/${v}/${id}/` })));
ok(`found section pages to walk${only ? ' (PARA_ONLY)' : ''}`, pages.length > 0, `${pages.length} pages`);
if (!pages.length) await finish();

const fail = { load: [], coverage: [], order: [], repeats: [], small: [], n: [] };
const empty = [];
const nOf = new Map(), tall = [], words = [];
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
    if (!r.whole && r.n > 1 && s.words < 25 && !s.media && s.height < 150) fail.small.push({ id: pg.id, step: i, words: s.words });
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
  {
    const np = await open(small.path, { w: 390, h: 800, touch: true });
    await ready(np);
    const was = await np.evaluate(() => location.hash);
    await np.click('[data-practice-random]');
    const jumped = await waitFn(np, (was) => {
      const el = location.hash !== was && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!el) return false;
      const top = el.getBoundingClientRect().top;
      return top >= document.querySelector('.filter').getBoundingClientRect().bottom && top < innerHeight;
    }, was);
    ok('practices: on a narrow touch screen "Random practice" scrolls to a practice, below the filter, and the mode stays off', jumped && !(await modeOn(np)), await np.evaluate(() => location.hash));
    await np.evaluate(() => localStorage.clear());
    await np.close();
  }
  await sp.goto(base + small.path, { waitUntil: 'load' });
  await ready(sp);
  await sp.keyboard.press('p');
  ok('practices: p starts the mode', await inMode(sp));
  ok(`practices: ArrowRight gives the first practice, 2 / ${total}`, await press(sp, 'ArrowRight', `2 / ${total}`), await counted(sp));
  ok('practices: the first practice is on the screen, and the second is not', String(await shown()) === keys[0] && (await key()) === keys[0], String((await shown()).slice(0, 3)));
  const barH = await sp.evaluate(() => document.querySelector('.pm-practice').getBoundingClientRect().height);
  ok('practices: the controls are one line', barH > 0 && barH < 40, `${barH}px`);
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

await finish();
