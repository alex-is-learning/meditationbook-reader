// The maker of quote cards, in Chrome. Words are selected by their place on the built page, so no word of the book is in this file.
// QC_SHOTS=<folder> saves pictures of the maker.
import { mkdirSync, readFileSync } from 'node:fs';
import { chrome } from './chrome.mjs';
import { SHAPES, LOOKS } from '../../lib/quote-draw.js';
import { readQuote } from '../../lib/quote-code.js';
import { locate, squash } from '../../src/scripts/hl-text.js';

const { base, browser, open, ok, wait, finish, DIST } = await chrome();
const SHOTS = process.env.QC_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
const route = '/v/5/more-on-undo/', other = '/v/2/ok-ness-and-cosmology/';

// In the page: select characters [a, b) of paragraph i, or the first n characters from the start of paragraph i on.
const HELPERS = () => {
  const ps = () => [...document.querySelectorAll('article.page .prose p')];
  const at = (el, off) => {
    const w = document.createTreeWalker(el, 4);
    for (let n = w.nextNode(), seen = 0; n; n = w.nextNode()) {
      if (off <= seen + n.data.length) return [n, off - seen];
      seen += n.data.length;
    }
  };
  // A card is made of whole words. The rule is written again here, in another way than the site's: the text is cut at each space and long dash,
  // and a card can leave out the opening marks at the start of a piece and the closing marks at its end. start(k) and end(k) say that place k cuts a word.
  const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const rule = (t) => {
    // The characters with no width count as not there, and two or more hyphens in a row are a dash.
    const pos = new Int32Array(t.length + 1);
    let bare = '';
    for (let k = 0; k < t.length; k++) { pos[k] = bare.length; if (!/[\u200B-\u200D\u2060]/.test(t[k])) bare += t[k]; }
    pos[t.length] = bare.length;
    bare = bare.replace(/--+/g, (m) => ' '.repeat(m.length));
    const s = new Uint8Array(bare.length + 1).fill(1), e = new Uint8Array(bare.length + 1).fill(1);
    for (const m of bare.matchAll(/[^\s\u2012-\u2015]+/gu)) {
      const a = m.index, z = a + m[0].length;
      for (let k = a + 1; k < z; k++) {
        const cjk = CJK.test(bare[k - 1]) || CJK.test(bare[k]);
        s[k] = cjk || /^[([{"“‘'«]*$/.test(bare.slice(a, k)) ? 1 : 0;
        e[k] = cjk || /^[)\]}"”’'».,;:!?…]*$/.test(bare.slice(k, z)) ? 1 : 0;
      }
    }
    const inText = (k) => k > 0 && k < t.length;
    return { start: (k) => inText(k) && !s[pos[k]], end: (k) => inText(k) && !e[pos[k]] };
  };
  // The first place at or after n that is not inside a word, in paragraph i.
  window.__whole = (i, n) => { const t = ps()[i].textContent, bad = rule(t); while (n < t.length && bad.end(n)) n++; return n; };
  // Selects from inside one word to inside a later word of paragraph i. Returns those characters, and the same made wider to whole words.
  window.__mid = (i) => {
    const t = ps()[i].textContent, bad = rule(t);
    let a = 3; while (!bad.start(a)) a++;
    let b = a + 40; while (!bad.end(b)) b++;
    let A = a, B = b; while (A > 0 && bad.start(A)) A--; while (B < t.length && bad.end(B)) B++;
    window.__select(i, a, b);
    return { got: t.slice(a, b), whole: t.slice(A, B) };
  };
  // Selects from a space to a later space of paragraph i, with both spaces. Returns the words between them.
  window.__spaced = (i) => {
    const t = ps()[i].textContent;
    const a = t.indexOf(' ', 3), b = t.indexOf(' ', a + 40);
    window.__select(i, a, b + 1);
    return t.slice(a + 1, b);
  };
  window.__long = (i, len) => ps().findIndex((p, k) => k >= i && p.textContent.trim().length >= len);
  window.__select = (i, a, b) => {
    const [n1, o1] = at(ps()[i], a), [n2, o2] = at(ps()[i], b);
    ps()[i].scrollIntoView({ block: 'center' });
    getSelection().setBaseAndExtent(n1, o1, n2, o2);
    return getSelection().toString();
  };
  window.__span = (n) => {
    const all = ps();
    let sum = 0, j = 0;
    while (j < all.length - 1 && sum < n) sum += all[j++].textContent.length;
    getSelection().setBaseAndExtent(all[0], 0, all[j - 1], all[j - 1].childNodes.length);
    return getSelection().toString().length;
  };
  // Runs after the handler of the maker, so X is never opened and the address is kept.
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[target=_blank]'); if (a?.closest('#qc')) { window.__posted = a.href; e.preventDefault(); } });
};

const at = async (path, o) => { const p = await open(path, o); await p.evaluate(HELPERS); return p; };
const fresh = () => browser.createBrowserContext();
const stored = (p) => p.evaluate(() => Object.keys(JSON.parse(localStorage.mfcstcm_hl_v1 || '{}').hl ?? {}));
const barUp = (p) => p.waitForSelector('#hl-bar:not([hidden])', { timeout: 3000 }).then(() => true, () => false);
const select = async (p, len = 60, from = 0) => {
  const i = await p.evaluate((f, n) => window.__long(f, n), from, len + 60);
  // The selection ends at the end of a word, because a card shows whole words.
  const words = await p.evaluate((i, n) => window.__select(i, 0, window.__whole(i, n)), i, len);
  await barUp(p);
  return squash(words);
};
const isOpen = (p) => p.evaluate(() => !!document.querySelector('#qc')?.open);
// The card is ready when the last drawing is of the pressed look, shape and colour, and the PNG is made (or the words are too long).
const ready = (p) => p.waitForFunction(() => {
  const d = document.querySelector('#qc'), l = window.mfQuote?.last;
  if (!d?.open || !l) return false;
  const v = (g) => d.querySelector(`[data-group=${g}] [aria-checked=true]`).dataset.v;
  return l.card.look === v('look') && l.card.shape === v('shape') && String(l.card.c) === v('colour') && (!l.result.ok || !!d.querySelector('[data-save]').getAttribute('href'));
}, { timeout: 5000 }).then(() => true, () => false);
const openBar = async (p, len, from) => {
  const words = await select(p, len, from);
  await p.click('#hl-bar [data-quote]');
  await ready(p);
  return words;
};
const last = (p) => p.evaluate(() => window.mfQuote.last);
const pressed = (p, g) => p.evaluate((g) => document.querySelector(`#qc [data-group=${g}] [aria-checked=true]`).dataset.v, g);
const pick = async (p, g, v) => { await p.click(`#qc [data-group=${g}] [data-v="${v}"]`); await ready(p); };

// ---------- from a selection ----------
const p = await at(route);
const words = await openBar(p, 60);
ok('a selection shows the bar with "Quote card", and a click opens the maker', (await isOpen(p)) && (await p.evaluate(() => document.querySelector('#hl-bar [data-quote]').textContent === 'Quote card' && document.querySelector('#qc').matches(':modal') && document.querySelector('#hl-bar').hidden)));
ok('it stores no highlight', (await stored(p)).length === 0 && (await p.evaluate(() => !document.querySelector('mark.hl'))));
let now = await last(p);
ok('the card has the selected words', now.result.ok && squash(now.result.text) === words, `${now.result.text.length} / ${words.length}`);
ok('a new reader has the look map and the shape wide', (await pressed(p, 'look')) === 'map' && (await pressed(p, 'shape')) === 'wide' && (await pressed(p, 'colour')) === '1');
const names = await p.evaluate(() => Object.fromEntries(['look', 'shape', 'colour'].map((g) => [g, [...document.querySelectorAll(`#qc [data-group=${g}] [role=radio]`)].map((b) => b.getAttribute('aria-label') ?? b.textContent)])));
ok('four looks, three shapes, three colours, and no "Tint"', JSON.stringify(names) === JSON.stringify({ look: ['Map', 'Highlighter', 'Ink', 'In the book'], shape: ['Wide', 'Square', 'Tall'], colour: ['Blue', 'Violet', 'Pink'] }), JSON.stringify(names));
ok('the card knows its section: title, volume and its place in the map', now.card.title.length > 0 && now.card.vol === 5 && now.card.map.rows.length === 9 && now.card.map.at?.[0] === 4 && !!now.card.map.rows[4][now.card.map.at[1]] && now.card.before.length + now.card.after.length > 0, JSON.stringify([now.card.vol, now.card.map.at]));
ok('the styles of the maker are there', await p.evaluate(() => getComputedStyle(document.querySelector('.qc-body')).display === 'grid'));

for (const look of LOOKS) {
  await pick(p, 'look', look);
  for (const shape of ['square', 'tall', 'wide']) {
    await pick(p, 'shape', shape);
    now = await last(p);
    const size = await p.evaluate(() => { const c = document.querySelector('#qc canvas'), r = document.querySelector('#qc').getBoundingClientRect(), b = c.getBoundingClientRect(); return { w: c.width, h: c.height, in: b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom, bw: b.width, bh: b.height, fits: document.querySelector('#qc').scrollHeight <= document.querySelector('#qc').clientHeight + 1 }; });
    const [W, H] = SHAPES[shape];
    ok(`${look} ${shape}: the words, the size of the shape, each box inside, the preview inside the dialog in its proportions`, now.result.ok && squash(now.result.text) === words && now.card.look === look && now.card.shape === shape && size.w === W && size.h === H && now.result.boxes.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= W && y + h <= H) && size.in && size.fits && Math.abs(size.bw / size.bh - W / H) < 0.02, JSON.stringify(size));
  }
  await shot(p, `maker-${look}`);
}

// ---------- post, copy, download ----------
await pick(p, 'look', 'pen');
await pick(p, 'colour', 2);
await p.click('#qc [data-post]');
await p.waitForFunction(() => document.querySelector('.qc-said').textContent, { timeout: 4000 }).catch(() => {});
const posted = new URL(await p.evaluate(() => window.__posted));
const text = posted.searchParams.get('text') ?? '';
const m = new RegExp(`^${base}/q/pen/more-on-undo/([A-Za-z0-9_-]+)/ @meditationstuff$`).exec(text);
ok('"Post on X" goes to the post box of X with the link of the card, a space and the name', posted.origin + posted.pathname === 'https://x.com/intent/post' && !!m, text.slice(0, 90));
const clip = () => p.evaluate(async () => {
  const [item] = await navigator.clipboard.read();
  if (!item.types.includes('image/png')) return { types: item.types };
  const bm = await createImageBitmap(await item.getType('image/png'));
  return { types: item.types, w: bm.width, h: bm.height };
}).catch((e) => ({ error: e.message }));
let got = await clip();
ok('the clipboard then holds the picture in the size of the shape', got.w === 1200 && got.h === 675, JSON.stringify(got));
ok('the status line says the picture is copied', (await p.evaluate(() => document.querySelector('.qc-said').textContent)) === 'Picture copied. Paste it into your post.');
ok('the maker stays open', await isOpen(p));

await p.click('#qc [data-link]');
await wait(150);
const link = await p.evaluate(() => navigator.clipboard.readText());
ok('"Copy link" copies the link of the card and says Copied', !!m && link === `${base}/q/pen/more-on-undo/${m[1]}/` && (await p.evaluate(() => document.querySelector('#qc [data-link]').textContent)) === 'Copied', link.slice(0, 80));
const parts = new URL(link).pathname.split('/').filter(Boolean);
const q = readQuote(parts[1], parts[2], parts[3]);
const t = JSON.parse(readFileSync(`${DIST}/quote/s/more-on-undo.json`, 'utf8')).t;
const found = q && locate(t, q.e);
ok('the server side reads the link and finds the same words in the text of the section', !!found && squash(t.slice(found.start, found.end)) === words && q.e.c === 2);

await p.click('#qc [data-copy]');
await wait(200);
got = await clip();
ok('"Copy picture" copies the PNG and reads "Copied" for 2 seconds', got.w === 1200 && got.h === 675 && (await p.evaluate(() => document.querySelector('#qc [data-copy]').textContent)) === 'Copied', JSON.stringify(got));
await wait(2100);
ok('then the buttons have their words again', await p.evaluate(() => document.querySelector('#qc [data-copy]').textContent === 'Copy picture' && document.querySelector('#qc [data-link]').textContent === 'Copy link'));
const file = await p.evaluate(async () => { const a = document.querySelector('#qc [data-save]'), b = await (await fetch(a.href)).blob(), bm = await createImageBitmap(b); return { name: a.download, type: b.type, w: bm.width, h: bm.height }; });
ok('"Download" has its file name and a PNG behind it', file.name === 'meditationbook-quote.png' && file.type === 'image/png' && file.w === 1200 && file.h === 675, JSON.stringify(file));
ok('a wide screen with a mouse has no "Share"', await p.evaluate(() => document.querySelector('#qc [data-share]').hidden));

// ---------- the choice is kept ----------
await pick(p, 'look', 'ink');
await pick(p, 'shape', 'square');
await p.reload({ waitUntil: 'load' });
await p.evaluate(HELPERS);
await openBar(p, 60);
ok('after a reload the look and the shape are the ones used last', (await pressed(p, 'look')) === 'ink' && (await pressed(p, 'shape')) === 'square');
await p.focus('#qc [data-group=look] [aria-checked=true]');
await p.keyboard.press('ArrowRight');
await ready(p);
ok('an arrow key moves to the next look', (await pressed(p, 'look')) === 'page' && (await p.evaluate(() => document.activeElement.dataset.v === 'page')) && (await isOpen(p)));
await p.click('#qc [data-x]');
ok('the close button closes the maker', !(await isOpen(p)));
await p.evaluate(() => { localStorage.mfcstcm_qc_v1 = '{"look":"tint","shape":"link"}'; });
await openBar(p, 60);
ok('a stored value that is not a look or a shape gives the first ones', (await pressed(p, 'look')) === 'map' && (await pressed(p, 'shape')) === 'wide');

// ---------- keys ----------
const where = p.url();
for (const k of ['r', 'p', 'h', '/', 'ArrowRight', 'ArrowLeft', 'j', 'k', 's', 't']) {
  await p.focus('#qc [data-x]');
  await p.keyboard.press(k);
}
await wait(500);
ok('with the maker open the keys of the site do nothing', p.url() === where && (await isOpen(p)) && (await p.evaluate(() => !document.querySelector('#search').open && !document.documentElement.classList.contains('pm'))) && (await stored(p)).length === 0);
await p.keyboard.press('Escape');
await wait(100);
ok('Esc closes the maker', !(await isOpen(p)) && p.url() === where);
await p.keyboard.press('p');
await wait(300);
const inMode = await p.evaluate(() => document.documentElement.classList.contains('pm'));
const chunkWords = await p.evaluate(() => {
  const el = [...document.querySelectorAll('article.page .prose p')].find((e) => e.getClientRects().length && e.textContent.length > 40);
  if (!el) return false;
  const r = document.createRange();
  r.selectNodeContents(el);
  getSelection().removeAllRanges(); getSelection().addRange(r);
  return true;
});
if (inMode && chunkWords && (await barUp(p))) {
  await p.click('#hl-bar [data-quote]');
  await ready(p);
  await p.keyboard.press('Escape');
  await wait(100);
  ok('in Paragraph mode Esc closes only the maker', !(await isOpen(p)) && (await p.evaluate(() => document.documentElement.classList.contains('pm'))));
} else ok('in Paragraph mode Esc closes only the maker', false, `mode ${inMode}, words ${chunkWords}`);
await p.keyboard.press('Escape');

// ---------- italic words, too long ----------
await p.reload({ waitUntil: 'load' });
await p.evaluate(HELPERS);
const cut = await p.evaluate(() => window.__mid(window.__long(0, 120)));
await barUp(p);
await p.click('#hl-bar [data-quote]');
await ready(p);
now = await last(p);
ok('a selection that starts and ends inside a word gives a card of whole words', now.result.ok && squash(now.result.text) === squash(cut.whole) && cut.whole.length > cut.got.length, `${cut.got.length} characters selected, ${now.result.text.length} on the card`);
await p.keyboard.press('Escape');
// A double click in some browsers takes the space after the word. The card must not take the next word for it.
const spaced = await p.evaluate(() => window.__spaced(window.__long(0, 120)));
await barUp(p);
await p.click('#hl-bar [data-quote]');
await ready(p);
now = await last(p);
ok('a selection with a space at each end gives a card of the words between the spaces', now.result.ok && now.result.text === spaced, `${spaced.length} characters between the spaces, ${now.result.text.length} on the card`);
await p.keyboard.press('Escape');
const slanted = await p.evaluate(() => {
  const ps = [...document.querySelectorAll('article.page .prose p')];
  const i = ps.findIndex((e) => e.querySelector('em, i') && e.textContent.length < 600);
  if (i < 0) return false;
  window.__select(i, 0, ps[i].textContent.length);
  return true;
});
await barUp(p);
await p.click('#hl-bar [data-quote]');
await ready(p);
now = await last(p);
ok('italic words of the page are italic runs of the card', slanted && now.card.runs.some((r) => r.i) && now.card.runs.some((r) => !r.i), JSON.stringify(now.card.runs.map((r) => [r.i, r.t.length])));
await p.keyboard.press('Escape');
const chars = await p.evaluate(() => window.__span(3000));
await barUp(p);
await p.click('#hl-bar [data-quote]');
await ready(p);
now = await last(p);
const long = await p.evaluate(() => ({ canvas: document.querySelector('#qc canvas').getClientRects().length, line: document.querySelector('.qc-long').getClientRects().length && document.querySelector('.qc-long').textContent, post: document.querySelector('#qc [data-post]').hasAttribute('href'), save: document.querySelector('#qc [data-save]').hasAttribute('href'), buttons: [...document.querySelectorAll('#qc .qc-actions button')].every((b) => b.disabled) }));
ok('a selection of 3,000 characters or more: the line in place of the card, and each action off', chars >= 3000 && !now.result.ok && !long.canvas && long.line === 'That’s too long for a card. Pick fewer words.' && !long.post && !long.save && long.buttons, `${chars} ${JSON.stringify(long)}`);
await shot(p, 'maker-too-long');
await p.close();

// ---------- from the box of a highlight ----------
const h = await at(other, { context: await fresh() });
const hWords = await select(h, 70);
await h.click('#hl-bar [data-c="2"]');
await wait(150);
const [id] = await stored(h);
await h.evaluate(() => { localStorage.mfcstcm_hlc_v1 = '1'; });
await h.click(`mark.hl[data-hl~="${id}"]`);
await wait(150);
await shot(h, 'box');
await h.click('#hl-pop [data-quote]');
await ready(h);
now = await last(h);
ok('"Quote card" in the box of a violet highlight: violet is pressed, the words are the highlight\'s, the box is closed', (await pressed(h, 'colour')) === '2' && squash(now.result.text) === hWords && (await h.evaluate(() => !document.querySelector('#hl-pop').open)) && (await stored(h)).length === 1);
await h.keyboard.press('Escape');
await wait(150);
ok('after Esc the focus is back on the highlight', await h.evaluate((id) => document.activeElement?.dataset?.hl?.includes(id), id));

// ---------- from the list ----------
await select(h, 50, 2);
await h.click('#hl-bar [data-c="3"]');
await wait(150);
await h.evaluate(() => {
  const v = JSON.parse(localStorage.mfcstcm_hl_v1), t = new Date().toISOString();
  v.hl.zzzzzzzzzzzz = { s: 'ok-ness-and-cosmology', q: 'qzx words that the book does not hold vwk', p: '', x: '', o: 0, c: 1, n: '', at: t, t };
  localStorage.mfcstcm_hl_v1 = JSON.stringify(v);
});
await h.goto(`${base}/highlights/`, { waitUntil: 'load' });
await wait(1200);
ok('each row with its words in the book has "Quote card" after "Copy link", and the row with lost words shows none', await h.evaluate(() => [...document.querySelectorAll('[data-hl-item]')].every((li) => {
  const b = li.querySelector('[data-act=quote]');
  return b.previousElementSibling.dataset.act === 'link' && (li.dataset.hlItem === 'zzzzzzzzzzzz' ? !b.getClientRects().length : b.textContent === 'Quote card' && b.getClientRects().length > 0);
})));
await shot(h, 'list');
await h.click(`[data-hl-item="${id}"] [data-act=quote]`);
await ready(h);
now = await last(h);
ok('the row button opens the maker with the words of the row and its colour', (await isOpen(h)) && squash(now.result.text) === hWords && now.card.c === 2 && now.card.vol === 2);
const rowState = () => h.evaluate(() => JSON.stringify([location.href, [...document.querySelectorAll('[data-hl-item].is-on')].map((x) => x.dataset.hlItem)]));
const beforeKeys = await rowState();
for (const k of ['j', 'k', 'ArrowDown', 'r']) { await h.focus('#qc [data-x]'); await h.keyboard.press(k); }
ok('on the list page the keys do nothing under the maker', (await rowState()) === beforeKeys && (await isOpen(h)));
await h.keyboard.press('Escape');
await wait(150);
ok('after Esc the focus is back on the row button', await h.evaluate((id) => document.activeElement?.matches(`[data-hl-item="${id}"] [data-act=quote]`), id));
await h.close();

// ---------- dark ----------
const d = await at(route, { context: await fresh() });
await d.evaluate(() => { localStorage.mfcstcm_look_v1 = '{"theme":"dark"}'; });
await d.reload({ waitUntil: 'load' });
await d.evaluate(HELPERS);
await openBar(d, 60);
const bg = await d.evaluate(() => getComputedStyle(document.querySelector('#qc')).backgroundColor);
ok('with the Dark choice the dialog is dark', bg.match(/\d+/g).slice(0, 3).every((v) => +v < 60), bg);
await shot(d, 'maker-dark');
await d.close();

// ---------- phones ----------
for (const [w, hh] of [[390, 844], [320, 568]]) {
  const ctx = await fresh();
  const s = await open(null, { w, h: hh, touch: true, context: ctx });
  await s.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'canShare', { value: (d) => d.files?.length === 1, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async (d) => { window.__shared = { files: d.files.length, type: d.files[0].type, size: d.files[0].size, text: d.text }; }, configurable: true });
  });
  await s.goto(base + route, { waitUntil: 'load' });
  await s.evaluate(HELPERS);
  await select(s, 60);
  const bar = await s.evaluate(() => { const r = document.querySelector('#hl-bar').getBoundingClientRect(), b = document.querySelector('#hl-bar [data-quote]').getBoundingClientRect(); return { l: r.left, r: r.right, b: b.height, vw: innerWidth }; });
  ok(`${w}: the bar is inside the window and "Quote card" is 44 px high`, bar.l >= 0 && bar.r <= bar.vw && bar.b >= 44, JSON.stringify(bar));
  await shot(s, `bar-${w}`);
  await s.tap('#hl-bar [data-quote]');
  await ready(s);
  const geo = () => s.evaluate(() => {
    const d = document.querySelector('#qc'), r = d.getBoundingClientRect(), box = (e) => e.getBoundingClientRect();
    const shown = [...d.querySelectorAll('button, a')].filter((e) => e.getClientRects().length);
    return {
      inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 1,
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, own: d.scrollWidth - d.clientWidth,
      wide: shown.every((e) => box(e).left >= 0 && box(e).right <= innerWidth && e.scrollWidth <= e.clientWidth + 1),
      looks: [...d.querySelectorAll('[data-group=look] [role=radio]')].every((e) => box(e).left >= 0 && box(e).right <= innerWidth && box(e).top === box(d.querySelector('[data-group=look] [role=radio]')).top),
      low: shown.filter((e) => box(e).height < 43.9).map((e) => e.textContent || e.getAttribute('aria-label')),
      first: box(d.querySelector('canvas')).top < box(d.querySelector('[data-group=look]')).top,
      main: box(d.querySelector('[data-share]')).width / box(d.querySelector('.qc-actions')).width,
    };
  });
  const g = await geo();
  ok(`${w}: the maker is a sheet inside the window, the picture first, and nothing scrolls sideways`, g.inside && g.sideways <= 0 && g.own <= 0 && g.wide && g.first, JSON.stringify(g));
  ok(`${w}: the four looks are in one row inside the window`, g.looks);
  ok(`${w}: each button is 44 px high or more`, g.low.length === 0, g.low.join());
  ok(`${w}: "Share" shows as a full line`, g.main > 0.98, String(g.main));
  await s.tap('#qc [data-share]');
  await wait(150);
  const sent = await s.evaluate(() => window.__shared);
  ok(`${w}: "Share" passes one PNG file and the text with the link`, sent?.files === 1 && sent.type === 'image/png' && sent.size > 1000 && new RegExp(`^${base}/q/map/more-on-undo/[A-Za-z0-9_-]+/ @meditationstuff$`).test(sent.text), JSON.stringify(sent).slice(0, 120));
  await shot(s, `maker-${w}`);
  await s.evaluate(() => document.querySelector('#qc').scrollTo(0, 9999));
  await shot(s, `maker-${w}-foot`);
  await ctx.close();
}

await finish();
