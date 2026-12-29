// Folds in Chrome: the buttons, the stored state, the first paint, the ways into a fold, Paragraph mode, print and a phone.
// The test pages are picked from the built site, because the book changes each day.
import { chrome } from './chrome.mjs';
import { attr, kids } from './lib.mjs';
import { readPage, sectionPages, squash } from './folds.mjs';

const { base, browser, open, ok, wait, finish, DIST } = await chrome();
const STORE = 'mfcstcm_fold_v1';

const inside = (els, pick, out = []) => {
  for (const el of els) {
    if (pick(el)) out.push(el);
    inside(kids(el).filter((c) => c.tagName), pick, out);
  }
  return out;
};

const pages = [], lines = [];
for (const { route, section, html } of sectionPages(DIST)) {
  if (!section) continue;
  const page = readPage(html);
  pages.push({ route, ...page });
  const marks = [];
  for (const m of html.matchAll(/<a [^>]*class="fn"[^>]*href="#([^"]+)"/g)) marks.push(m[1]);
  for (const l of page.lines) {
    const key = attr(l.el, 'data-fk');
    if (!key) continue;
    const backs = inside(l.range, (e) => e.tagName === 'a' && attr(e, 'class') === 'fn-back').map((e) => attr(e, 'id'));
    lines.push({
      route, key, level: l.level, len: l.range.length, part: l.part, words: l.words, rangeWords: l.rangeWords, el: l.el, range: l.range,
      enderKey: l.ender ? attr(l.ender, 'data-fk') ?? '' : '',
      id: inside(l.range, (e) => attr(e, 'id') !== undefined && !/^fnr?-/.test(attr(e, 'id'))).map((e) => attr(e, 'id'))[0] ?? null,
      note: backs.find((id) => marks.includes(id) && !inside(l.range, (e) => e.tagName === 'a' && attr(e, 'href') === `#${id}`).length) ?? null,
    });
  }
}
const of = (route) => lines.filter((l) => l.route === route);
const need = (label, value) => {
  if (value) console.log(`     ${label}: ${value.route}`);
  ok(`the book has a page for ${label}`, !!value);
  return value;
};

const metaRoute = '/v/4/meta-protocol/';
const meta = need('the bold lines of the meta protocol', of(metaRoute).filter((l) => l.level === 7).length >= 3 ? of(metaRoute)[0] : null);
let pair = null;
for (const outer of lines) {
  const inner = lines.find((l) => l.route === outer.route && l !== outer && outer.range.includes(l.el) && l.level > outer.level);
  if (inner && (!pair || (outer.level === 3 && inner.level === 4 && !(pair.outer.level === 3 && pair.inner.level === 4)))) pair = { outer, inner, route: outer.route };
}
need('headings at two levels', pair);
const part = need('a page with parts', lines.find((l) => l.part));
const dialogue = need('a dialogue page', pages.find((p) => p.dialogue));
const small = need('the page of the small practices', pages.find((p) => p.small));
if (!meta || !pair || !part) await finish();

// ---------- in the page ----------
const state = (p) => p.evaluate((STORE) => ({ raw: localStorage.getItem(STORE) }), STORE).then((s) => s.raw);
const stored = async (p) => JSON.parse((await state(p)) ?? 'null');
const sid = (p) => p.evaluate(() => document.querySelector('[data-mark]').dataset.mark);
const closed = (p) => p.evaluate(() => [...(window.mfFold?.closed() ?? [])]);
const look = (p, l) => p.evaluate(({ key, len }) => {
  const line = document.querySelector(`[data-fk="${key}"]`);
  const range = [];
  for (let e = line.nextElementSibling; e && range.length < len; e = e.nextElementSibling) range.push(e);
  const off = [...document.querySelectorAll('.fd-off')];
  return {
    off: off.length,
    exact: off.length === range.length && range.every((e) => off.includes(e)),
    all: range.every((e) => e.classList.contains('fd-off')),
    flat: range.every((e) => e.getBoundingClientRect().height === 0),
    tall: range.some((e) => e.getBoundingClientRect().height > 0),
    shut: line.classList.contains('fd-shut'),
    expanded: line.querySelector(':scope > button.fd')?.getAttribute('aria-expanded') ?? null,
  };
}, { key: l.key, len: l.len });
const isShut = async (p, l) => { const s = await look(p, l); return s.all && s.flat && s.shut && s.expanded === 'false'; };
const isOpen = async (p, l) => { const s = await look(p, l); return !s.all && s.tall && !s.shut && s.expanded === 'true'; };
const press = async (p, l) => {
  const sel = `[data-fk="${l.key}"] > button.fd`;
  if (!(await p.$(sel))) return false;
  await p.$eval(sel, (b) => b.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await p.click(sel);
  await wait(100);
  return true;
};
const fresh = () => browser.createBrowserContext();
const visit = async (route, o = {}) => open(route, { context: await fresh(), ...o });
// A context with these lines folded by a real click.
async function folded(...ls) {
  const context = await fresh();
  const p = await open(ls[0].route, { context });
  for (const l of ls) await press(p, l);
  return { context, p };
}
// The page without the site's module scripts: only the inline script of the head runs.
async function still(context, path) {
  const p = await context.newPage();
  await p.setViewport({ width: 1409, height: 749 });
  await p.setRequestInterception(true);
  p.on('request', async (r) => {
    if (/\/_astro\/[^?]*\.js(\?|$)/.test(r.url())) return r.abort();
    if (r.resourceType() !== 'document') return r.continue();
    const answer = await fetch(r.url().split('#')[0]);
    const body = (await answer.text()).replace(/<script type="module"[^>]*>[\s\S]*?<\/script>/g, '');
    r.respond({ status: answer.status, contentType: 'text/html; charset=utf-8', body });
  });
  await p.goto(base + path, { waitUntil: 'load' });
  return p;
}
const step = async (name, fn) => {
  try { await fn(); } catch (e) { ok(`${name}: the step ran to its end`, false, e.message.split('\n')[0]); }
};

await step('1 fresh reader', async () => {
  for (const route of new Set([metaRoute, pair.route, part.route])) {
    const p = await visit(route);
    const bad = await p.evaluate(() => {
      const squash = (s) => (s ?? '').replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
      return [...document.querySelectorAll('[data-fk]')].flatMap((line) => {
        const b = line.firstChild;
        const good = b?.localName === 'button' && b.classList.contains('fd') && b.type === 'button' && b.getAttribute('type') === 'button' && b.hasAttribute('data-hl-ui')
          && b.getAttribute('aria-expanded') === 'true' && squash(b.getAttribute('aria-label')) === squash(line.textContent) && b.textContent === '' && !b.children.length
          && line.querySelectorAll('button.fd').length === 1;
        return good ? [] : [line.dataset.fk];
      });
    });
    const counts = await p.evaluate(() => ({ lines: document.querySelectorAll('[data-fk]').length, buttons: document.querySelectorAll('button.fd').length, off: document.querySelectorAll('.fd-off').length }));
    ok(`1 ${route}: each fold line starts with its button, and no other element has one`, counts.lines > 0 && !bad.length && counts.buttons === counts.lines, `${counts.lines} lines, ${counts.buttons} buttons, wrong: ${bad.slice(0, 5)}`);
    ok(`1 ${route}: nothing is folded and nothing is stored`, counts.off === 0 && (await state(p)) === null, `${counts.off} hidden, ${await state(p)}`);
    await p.close();
  }
});

await step('1b an italic lead line', async () => {
  const l = lines.find((x) => x.level === 8 && lines.some((y) => y.route === x.route && y.key === x.enderKey && y.level === 8));
  ok('the book has an italic lead line whose range ends at the next one', !!l);
  if (!l) return;
  console.log(`     ${l.route}`);
  const p = await visit(l.route);
  await press(p, l);
  const s = await look(p, l);
  const next = await p.$eval(`[data-fk="${l.enderKey}"]`, (e) => ({ level: e.dataset.fold, tall: e.getBoundingClientRect().height > 0 }));
  ok('1b a click on an italic lead line folds its range', s.exact && s.flat && s.shut, JSON.stringify(s));
  ok('1b and the range ends at the next italic line, which stays', next.level === '8' && next.tall, JSON.stringify(next));
});

await step('2 and 3: fold, reload, open', async () => {
  const context = await fresh();
  const p = await open(metaRoute, { context });
  const before = await p.$eval('article', (a) => a.textContent);
  await press(p, meta);
  const s = await look(p, meta);
  ok('2 a click folds: the range has fd-off and no height, and nothing else has it', s.exact && s.flat, JSON.stringify(s));
  ok('2 the line has fd-shut and its button says it is closed', s.shut && s.expanded === 'false', JSON.stringify(s));
  ok('2 the text of the article is the same string', (await p.$eval('article', (a) => a.textContent)) === before);
  const want = { [await sid(p)]: { [meta.key]: meta.enderKey } };
  ok('2 the stored item has the shape of the contract', JSON.stringify(await stored(p)) === JSON.stringify(want), `${await state(p)}, want ${JSON.stringify(want)}`);
  ok('2 mfFold.closed() holds the key', (await closed(p)).includes(meta.key), (await closed(p)).join());
  const button = `[data-fk="${meta.key}"] > button.fd`;
  const focused = () => p.$eval(button, (b) => document.activeElement === b);
  ok('2 a click with a mouse takes the focus off the button', !(await focused()));
  await p.focus(button);
  await p.keyboard.press('Enter');
  await wait(100);
  ok('2 Enter on the button opens the fold and keeps the focus', (await isOpen(p, meta)) && (await focused()));
  await p.keyboard.press('Enter');
  await wait(100);
  ok('2 Enter again folds it and keeps the focus', (await isShut(p, meta)) && (await focused()));
  await p.reload({ waitUntil: 'load' });
  ok('3 a reload keeps the fold', (await isShut(p, meta)) && (await look(p, meta)).exact);
  const other = await open(part.route === metaRoute ? pair.route : part.route, { context });
  ok('3 another section page has no fold', await other.evaluate(() => !document.querySelector('.fd-off, .fd-shut, button.fd[aria-expanded="false"]')));
  await other.close();
  await p.bringToFront();
  await press(p, meta);
  ok('3 a second click opens the fold', (await isOpen(p, meta)) && (await look(p, meta)).off === 0);
  ok('3 and the stored item is gone', (await state(p)) === null, await state(p));
});

await step('4 nesting', async () => {
  const { outer, inner } = pair;
  console.log(`     levels ${outer.level} and ${inner.level}`);
  const p = await visit(pair.route);
  await press(p, inner);
  await press(p, outer);
  ok('4 with both folded, the outer range is hidden', await isShut(p, outer));
  await press(p, outer);
  const s = await look(p, inner);
  ok('4 the outer one opens and the inner range stays hidden', s.exact && s.flat && s.shut, JSON.stringify(s));
  ok('4 the inner key is still stored, and the outer one is not', (await closed(p)).join() === inner.key && Object.keys((await stored(p))?.[await sid(p)] ?? {}).join() === inner.key, await state(p));
});

await step('5 a part of a page', async () => {
  const p = await visit(part.route);
  await press(p, part);
  const s = await look(p, part);
  const only = await p.evaluate((key) => {
    const sub = document.querySelector(`[data-fk="${key}"]`).closest('section.sub');
    const off = [...document.querySelectorAll('.fd-off')];
    return off.length > 0 && off.every((e) => e.parentElement === sub) && off.some((e) => e.matches('div.prose'));
  }, part.key);
  ok('5 the button of a part hides the text of that part only', s.exact && s.flat && s.shut && only, JSON.stringify(s));
});

const look4 = (p, l) => p.evaluate(({ key }) => ({ pre: !!document.querySelector('#fd-pre'), tall: document.querySelector(`[data-fk="${key}"]`).nextElementSibling.getBoundingClientRect().height > 0 }), { key: l.key });

await step('6 before the first paint', async () => {
  const { context, p: done } = await folded(meta);
  await done.close();
  const p = await still(context, metaRoute);
  const got = await p.evaluate(({ key, len }) => {
    const line = document.querySelector(`[data-fk="${key}"]`);
    const range = [];
    for (let e = line.nextElementSibling; e && range.length < len; e = e.nextElementSibling) range.push(e);
    const rest = [...line.parentElement.children].filter((e) => !range.includes(e) && e.textContent.trim());
    return { pre: !!document.querySelector('style#fd-pre'), flat: range.every((e) => e.getBoundingClientRect().height === 0), rest: rest.every((e) => e.getBoundingClientRect().height > 0), buttons: document.querySelectorAll('button.fd').length };
  }, { key: meta.key, len: meta.len });
  ok('6 with the scripts blocked, #fd-pre hides the stored range and nothing beside it', got.pre && got.flat && got.rest && got.buttons === 0, JSON.stringify(got));
  await wait(4500);
  const late = await look4(p, meta);
  ok('6 with no window.mfFold after 4 seconds, #fd-pre goes and the range shows', !late.pre && late.tall, JSON.stringify(late));
  await p.close();
  const on = await open(metaRoute, { context });
  ok('6 with the scripts on, #fd-pre is gone after load', await on.evaluate(() => !document.querySelector('#fd-pre')));
});

await step('7 no move', async () => {
  const places = (p) => p.evaluate(async (keys) => {
    await document.fonts.ready;
    scrollTo(0, 0);
    return keys.map((k) => {
      const walk = document.createTreeWalker(document.querySelector(`[data-fk="${k}"]`), 4);
      let n = walk.nextNode();
      while (n && !n.data.trim()) n = walk.nextNode();
      const r = document.createRange(), at = n.data.search(/\S/);
      r.setStart(n, at);
      r.setEnd(n, at + 1);
      const box = r.getBoundingClientRect();
      return [box.left, box.top];
    });
  }, of(metaRoute).map((l) => l.key));
  const context = await fresh();
  const without = await places(await still(context, metaRoute));
  const withOn = await places(await open(metaRoute, { context }));
  const moved = without.map((a, i) => [withOn[i][0] - a[0], withOn[i][1] - a[1]]).filter(([x, y]) => Math.abs(x) > 0.5 || Math.abs(y) > 0.5);
  ok('7 the first letter of each fold line is at the same place with and without the scripts', without.length >= 3 && !moved.length, `${without.length} lines, moved by ${JSON.stringify(moved.slice(0, 3))}`);
});

const opens = async (p, l, sel, name) => {
  await wait(300);
  const tall = await p.$eval(sel, (e) => e.getBoundingClientRect().height > 0);
  const left = (await closed(p)).includes(l.key);
  // The stored value is an empty string when the range goes to the end.
  const kept = (await stored(p))?.[await sid(p)]?.[l.key] !== undefined;
  // A reveal is for this view: the stored item stays.
  ok(name, tall && !left && kept && (await isOpen(p, l)), `height ${tall ? 'above 0' : '0'}, closed() ${left ? 'still holds' : 'does not hold'} the key, stored ${kept}`);
};
// An element in the range to aim at. With no id of its own in the book, the test gives one.
const giveId = (p, l) => p.evaluate(({ key }) => {
  const e = document.querySelector(`[data-fk="${key}"]`).nextElementSibling;
  if (!e.id) e.id = 'fd-test';
  return e.id;
}, { key: l.key });
const byId = (id) => `[id="${id}"]`;

await step('8a an address at load', async () => {
  const l = lines.find((x) => x.id);
  if (l) {
    console.log(`     an id in a range: ${l.route}`);
    const { context } = await folded(l);
    const p = await open(`${l.route}#${encodeURIComponent(l.id)}`, { context });
    await opens(p, l, byId(l.id), '8a a load with the address of an element in a fold opens it');
  } else console.log('note: the book has no id inside a range, so the load case is skipped');
  const p = await visit(metaRoute);
  const id = await giveId(p, meta);
  await press(p, meta);
  await p.evaluate((id) => { location.hash = id; }, id);
  await opens(p, meta, byId(id), '8a a new address on the page opens the fold');
});

await step('8b a footnote mark', async () => {
  const l = lines.find((x) => x.note);
  if (!l) { console.log('note: no such pair (a footnote mark whose line is in a range), skipped'); return; }
  console.log(`     a footnote line in a range: ${l.route} ${l.note}`);
  const p = await visit(l.route);
  await press(p, l);
  await p.$eval(`a.fn[href="#${l.note}"]`, (a) => a.click());
  await opens(p, l, byId(l.note), '8b a click on a footnote mark opens the fold of its line');
});

await step('8f a tap on a footnote mark', async () => {
  const l = lines.find((x) => x.note);
  if (!l) { console.log('note: no such pair, skipped'); return; }
  const p = await visit(l.route, { w: 390, h: 844, touch: true });
  await press(p, l);
  const at = await p.$eval(`a.fn[href="#${l.note}"]`, (a) => { a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await wait(300);
  await p.touchscreen.tap(at.x, at.y);
  await wait(400);
  const got = await p.evaluate((key) => ({ card: !document.getElementById('fn-card').hidden, shut: window.mfFold.closed().includes(key) }), l.key);
  // A tap only shows the card, so the reader goes nowhere and the fold stays.
  ok('8f a tap on a footnote mark shows its card and opens no fold', got.card && got.shut, JSON.stringify(got));
});

await step('8c beforematch', async () => {
  const p = await visit(metaRoute);
  await press(p, meta);
  await p.$eval(`[data-fk="${meta.key}"]`, (line) => line.nextElementSibling.dispatchEvent(new Event('beforematch', { bubbles: true })));
  await opens(p, meta, `[data-fk="${meta.key}"] + *`, '8c beforematch opens the fold');
});

await step('8d a highlight and a shared passage', async () => {
  const context = await fresh();
  const p = await open(metaRoute, { context });
  const q = await p.evaluate(({ key, len }) => {
    const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
    const all = squash(document.querySelector('article.page').textContent);
    let e = document.querySelector(`[data-fk="${key}"]`).nextElementSibling;
    for (let i = 0; e && i < len; e = e.nextElementSibling, i++) {
      for (const x of [e, ...e.querySelectorAll('p, li')]) {
        const words = squash(x.firstChild?.nodeType === 3 ? x.firstChild.data : '').slice(0, 60).trim();
        if (words.length > 20 && all.indexOf(words) === all.lastIndexOf(words)) return words;
      }
    }
    return null;
  }, { key: meta.key, len: meta.len });
  if (!q) throw new Error('no words in the range that are on the page once');
  const s = await sid(p);
  await press(p, meta);
  await p.evaluate(({ s, q }) => {
    const t = new Date().toISOString();
    localStorage.mfcstcm_hl_v1 = JSON.stringify({ hl: { abcdefghjkmn: { s, q, p: '', x: '', o: 0, c: 1, n: '', at: t, t } }, gone: {} });
  }, { s, q });
  const h = await open(`${metaRoute}#hl=abcdefghjkmn`, { context });
  await opens(h, meta, 'mark.hl[data-hl~="abcdefghjkmn"]', '8d the address of a highlight in a fold opens it');
  ok('8d and the highlight is on the screen', await h.$eval('mark.hl', (m) => { const r = m.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }));
  await h.close();

  const two = await folded(meta);
  const g = await open(`${metaRoute}#hlq=${Buffer.from(JSON.stringify({ q, c: 1 })).toString('base64url')}`, { context: two.context });
  await opens(g, meta, 'mark.shared', '8d a shared passage in a fold opens it');
});

await step('8e reveal', async () => {
  const p = await visit(metaRoute);
  await press(p, meta);
  const got = await p.$eval(`[data-fk="${meta.key}"]`, (line) => {
    const outside = window.mfFold.reveal(line);
    const stays = line.classList.contains('fd-shut');
    const target = line.nextElementSibling.querySelector('*') ?? line.nextElementSibling;
    return { outside, stays, hidden: window.mfFold.reveal(target), again: window.mfFold.reveal(target) };
  });
  ok('8e reveal() says false for a node that is not hidden, and leaves the fold', got.outside === false && got.stays, JSON.stringify(got));
  ok('8e reveal() says true for a hidden node, then false', got.hidden === true && got.again === false, JSON.stringify(got));
  await opens(p, meta, `[data-fk="${meta.key}"] + *`, '8e and the fold is open');
});

await step('8f after a reveal', async () => {
  const p = await visit(metaRoute);
  await press(p, meta);
  const item = await state(p);
  const reveal = () => p.$eval(`[data-fk="${meta.key}"]`, (line) => window.mfFold.reveal(line.nextElementSibling));
  await reveal();
  await p.reload({ waitUntil: 'load' });
  ok('8f a reload folds the part again', (await isShut(p, meta)) && (await closed(p)).includes(meta.key) && (await state(p)) === item);
  await reveal();
  await press(p, meta);
  ok('8f a click on the button of a revealed line folds it, and the stored item is the same', (await isShut(p, meta)) && (await closed(p)).includes(meta.key) && (await state(p)) === item, await state(p));
  await press(p, meta);
  ok('8f the next click opens it and takes it out of the stored item', (await isOpen(p, meta)) && (await state(p)) === null, await state(p));
});

await step('9 find in page', async () => {
  const hidden = (p) => p.evaluate(() => [...document.querySelectorAll('.fd-off')].map((e) => ({ tag: e.localName, hidden: e.getAttribute('hidden'), display: getComputedStyle(e).display })));
  const l = of(metaRoute).find((x) => x.range.some((e) => ['p', 'ul'].includes(e.tagName)));
  const p = await visit(metaRoute);
  await press(p, l);
  const got = (await hidden(p)).filter((e) => e.tag === 'p' || e.tag === 'ul');
  ok('9 a hidden p or ul has hidden="until-found"', got.length > 0 && got.every((e) => e.hidden === 'until-found'), JSON.stringify(got.slice(0, 3)));
  const flat = await p.evaluate(() => [...document.querySelectorAll('.fd-off')].every((e) => e.getBoundingClientRect().height === 0));
  ok('9 and it is not display none, with no height', got.every((e) => e.display !== 'none') && flat, JSON.stringify(got.slice(0, 3)));
  const context = await fresh();
  const old = await context.newPage();
  await old.setViewport({ width: 1409, height: 749 });
  await old.evaluateOnNewDocument(() => { delete HTMLElement.prototype.onbeforematch; });
  await old.goto(base + metaRoute, { waitUntil: 'load' });
  await press(old, l);
  const plain = await hidden(old);
  ok('9 a browser without beforematch: no hidden attribute, and display none', plain.length > 0 && plain.every((e) => e.hidden === null && e.display === 'none'), JSON.stringify(plain.slice(0, 3)));
});

const paraOn = async (p) => {
  await p.keyboard.press('p');
  await p.waitForSelector('html.pm-ready', { timeout: 5000 });
  return p.evaluate(() => window.mfPara.n);
};
// The first chunk after the start that shows a part of the range and not its line, or a chunk that shows no part of it.
const chunkAt = (p, l, within) => p.evaluate(({ key, len, within }) => {
  const line = document.querySelector(`[data-fk="${key}"]`);
  const range = [];
  for (let e = line.nextElementSibling; e && range.length < len; e = e.nextElementSibling) range.push(e);
  const seen = (e) => !e.closest('.pm-off') && e.getClientRects().length > 0;
  for (let i = 1; i < window.mfPara.n; i++) {
    window.mfPara.go(i);
    const part = range.findIndex(seen);
    if (within ? part >= 0 && !seen(line) : part < 0) return { i, part };
  }
  return null;
}, { key: l.key, len: l.len, within });

await step('10 Paragraph mode', async () => {
  const candidates = [...lines].filter((l) => !l.part && !pages.find((x) => x.route === l.route).small).sort((a, b) => b.rangeWords - a.rangeWords);
  let l = null, p = null, n = 0, spot = null;
  for (const c of [...of(metaRoute), ...candidates].slice(0, 12)) {
    const clean = await visit(c.route);
    n = await paraOn(clean);
    await clean.close();
    p = await visit(c.route);
    await press(p, c);
    await paraOn(p);
    spot = await chunkAt(p, c, true);
    if (spot) { l = c; break; }
    await p.close();
  }
  if (!l) throw new Error('no fold line has a chunk inside its range');
  console.log(`     ${l.route}, chunk ${spot.i}`);
  const got = await p.evaluate(() => ({
    n: window.mfPara.n, off: document.querySelectorAll('.fd-off').length, hidden: document.querySelectorAll('article.page [hidden="until-found"]').length,
    buttons: [...document.querySelectorAll('button.fd')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').length,
  }));
  ok('10 with a fold stored, the mode has the same number of chunks', got.n === n, `${got.n} and ${n}`);
  ok('10 in the mode no element is folded and no button shows', got.off === 0 && got.hidden === 0 && got.buttons === 0, JSON.stringify(got));
  ok('10 the fold is still stored', (await closed(p)).includes(l.key));
  await p.keyboard.press('Escape');
  await wait(300);
  const height = await p.evaluate(({ key, part }) => {
    let e = document.querySelector(`[data-fk="${key}"]`).nextElementSibling;
    for (let i = 0; i < part; i++) e = e.nextElementSibling;
    return e.getBoundingClientRect().height;
  }, { key: l.key, part: spot.part });
  ok('10 Escape on a chunk in the fold opens it', !(await closed(p)).includes(l.key) && height > 0, `height ${height}, closed ${await closed(p)}`);
  ok('10 and the fold stays stored', (await stored(p))?.[await sid(p)]?.[l.key] !== undefined, await state(p));
  await p.reload({ waitUntil: 'load' });
  ok('10 a reload folds it again', await isShut(p, l), JSON.stringify(await look(p, l)));
  await p.close();

  const q = await visit(l.route);
  await press(q, l);
  await paraOn(q);
  const away = await chunkAt(q, l, false);
  if (!away) { console.log('note: each chunk of that page holds a part of the range, so the case outside is skipped'); return; }
  await q.keyboard.press('Escape');
  await wait(300);
  ok('10 Escape on a chunk outside the range leaves the fold closed', (await closed(q)).includes(l.key) && (await isShut(q, l)) && (await look(q, l)).exact, JSON.stringify(await look(q, l)));
});

await step('11 print', async () => {
  const p = await visit(metaRoute);
  await press(p, meta);
  await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const s = await look(p, meta);
  ok('11 before a print no element is folded', s.off === 0 && s.tall && (await p.evaluate(() => !document.querySelector('article.page [hidden="until-found"]'))), JSON.stringify(s));
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  ok('11 after the print the fold is back', (await isShut(p, meta)) && (await look(p, meta)).exact);
});

await step('12 pages with no bold fold line', async () => {
  if (dialogue) {
    const p = await visit(dialogue.route);
    ok('12 a dialogue page has no bold fold line', await p.evaluate(() => !document.querySelector('p[data-fold], p > button.fd')));
  }
  if (small) {
    const p = await visit(small.route);
    ok('12 the page of the small practices has no fold line and no button', await p.evaluate(() => !document.querySelector('[data-fold], button.fd')));
  }
});

await step('13 a phone', async () => {
  for (const l of [meta, pair.outer]) {
    const p = await visit(l.route, { w: 390, h: 844, touch: true });
    const got = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, left: Math.min(...[...document.querySelectorAll('button.fd')].map((b) => b.getBoundingClientRect().left)) }));
    ok(`13 ${l.route} at 390 px: no sideways scroll, and each button is on the screen`, got.wide <= 0 && got.left >= 0, JSON.stringify(got));
    const at = await p.$eval(`[data-fk="${l.key}"] > button.fd`, (b) => {
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { x, y, above: document.elementFromPoint(x, y - 14) === b, below: document.elementFromPoint(x, y + 14) === b };
    });
    ok(`13 ${l.route}: 14 px above and below the middle of a button still hit it`, at.above && at.below, JSON.stringify(at));
    await p.touchscreen.tap(at.x, at.y);
    await wait(400);
    ok(`13 ${l.route}: a tap folds`, await isShut(p, l), JSON.stringify(await look(p, l)));
  }
});

await step('14 a highlight over a fold line', async () => {
  const p = await visit(metaRoute);
  await p.$eval(`[data-fk="${meta.key}"]`, (line) => {
    line.scrollIntoView({ block: 'center' });
    const r = document.createRange();
    r.selectNodeContents(line);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });
  await p.waitForSelector('#hl-bar:not([hidden])', { timeout: 3000 });
  await p.click('#hl-bar [data-c="1"]');
  await wait(200);
  const q = await p.evaluate(() => Object.values(JSON.parse(localStorage.mfcstcm_hl_v1 ?? '{}').hl ?? {})[0]?.q ?? null);
  ok('14 a highlight over a fold line stores only the words of the line', q !== null && squash(q) === meta.words, `${q?.length} letters, the line has ${meta.words.length}`);
});

// The words come from the built page: ones that only the range holds, and one that only the rest holds.
const wordsOf = (p, l) => p.evaluate(({ key, len }) => {
  const range = [];
  for (let e = document.querySelector(`[data-fk="${key}"]`).nextElementSibling; e && range.length < len; e = e.nextElementSibling) range.push(e);
  const held = range.map((e) => e.textContent).join(' ').toLowerCase();
  const copy = document.querySelector('article.page').cloneNode(true);
  const all = [...document.querySelectorAll('article.page *')];
  const copies = [...copy.querySelectorAll('*')];
  for (const e of range) copies[all.indexOf(e)].remove();
  const rest = [...copy.querySelectorAll('[data-book]')].map((e) => e.textContent).join(' ').toLowerCase();
  const words = (t) => [...new Set(t.match(/(?<![\p{L}\p{N}])\p{L}{6,}(?![\p{L}\p{N}])/gu) ?? [])].sort((a, b) => b.length - a.length);
  return {
    inside: words(held).filter((w) => !rest.includes(w)),
    outside: words(rest).find((w) => !held.includes(w.slice(0, Math.max(4, Math.ceil(w.length * 0.7))))) ?? null,
  };
}, { key: l.key, len: l.len });
const FOUND = 'mfcstcm_found_v1';
const arrive = async (p, at, q) => {
  await p.evaluate((FOUND, at, q) => sessionStorage.setItem(FOUND, JSON.stringify({ at, q })), FOUND, at, q);
  await p.reload({ waitUntil: 'load' });
  return p.evaluate((FOUND) => sessionStorage.getItem(FOUND), FOUND);
};

await step('15 a word of the site search', async () => {
  const { context, p } = await folded(meta);
  const item = await state(p);
  const { inside: ins, outside } = await wordsOf(p, meta);
  if (!ins.length || !outside) throw new Error(`no word to search for: ${ins.length} inside, outside ${!!outside}`);

  let left = await arrive(p, metaRoute, ins[0]);
  ok('15a a word of the folded range opens the fold', (await isOpen(p, meta)) && !(await closed(p)).includes(meta.key), JSON.stringify(await look(p, meta)));
  ok('15a the stored fold is the same, and the search item is gone', (await state(p)) === item && left === null, `${await state(p)}, ${left}`);
  await p.reload({ waitUntil: 'load' });
  ok('15a a reload folds it again', await isShut(p, meta));

  left = await arrive(p, metaRoute, outside);
  ok('15b a word from outside the range leaves the fold closed, and the item is gone', (await isShut(p, meta)) && left === null, `${left}`);

  left = await arrive(p, pair.route === metaRoute ? part.route : pair.route, ins[0]);
  ok('15c the item of another page leaves the fold closed', (await isShut(p, meta)) && left === null, `${left}`);

  const q = await open('/about/', { context });
  await q.keyboard.press('/');
  await q.waitForSelector('#search[open]');
  let word = null;
  for (const w of ins.slice(0, 10)) {
    await q.$eval('#search input', (i, v) => { i.value = v; i.dispatchEvent(new Event('input')); }, w);
    await q.waitForFunction((v) => document.querySelector('#search').dataset.done === v, { timeout: 5000 }, w);
    const there = await q.evaluate((route) => {
      const hit = [...document.querySelectorAll('.hits a[data-text]')].find((a) => a.pathname === route && !a.hash);
      if (hit) hit.id = 'fd-hit';
      return !!hit;
    }, metaRoute);
    if (there) { word = w; break; }
  }
  if (!word) { console.log(`skip 15d: the search gives no text hit for the page with ${Math.min(10, ins.length)} words of the range`); return; }
  await Promise.all([q.waitForNavigation({ waitUntil: 'load' }), q.click('#fd-hit')]);
  await wait(300);
  ok('15d a text hit of the search loads the page with the fold open', new URL(q.url()).pathname === metaRoute && (await isOpen(q, meta)) && (await state(q)) === item, JSON.stringify(await look(q, meta)));
  ok('15d and the search item is gone', await q.evaluate((FOUND) => sessionStorage.getItem(FOUND) === null, FOUND));
});

// The mode started with the second fold line of the meta protocol at the top of the window, with and without the first one folded.
const fromSecondLine = async (fold) => {
  const [first, second] = of(metaRoute);
  const p = await visit(metaRoute);
  if (fold) await press(p, first);
  const item = await state(p);
  await p.$eval(`[data-fk="${second.key}"]`, (line) => scrollTo({ top: line.getBoundingClientRect().top + scrollY - document.querySelector('.bar').offsetHeight, behavior: 'instant' }));
  await wait(200);
  await paraOn(p);
  const got = await p.$eval(`[data-fk="${second.key}"]`, (line) => ({ i: window.mfPara.i, holds: !line.closest('.pm-off') && line.getClientRects().length > 0 }));
  return { p, item, first, second, ...got };
};

await step('16 Paragraph mode starts at the text on the screen', async () => {
  const control = await fromSecondLine(false);
  await control.p.keyboard.press('Escape');
  await control.p.close();
  console.log(`     with no fold: chunk ${control.i}, ${control.holds ? 'holds' : 'does not hold'} the second line`);
  const got = await fromSecondLine(true);
  const { p, first, second } = got;
  console.log(`     with the first part folded: chunk ${got.i}, ${got.holds ? 'holds' : 'does not hold'} the second line`);
  ok('16 the mode starts after the start of the page', got.i > 0, `chunk ${got.i}`);
  // The mode cuts the same chunks with and without a fold, so the same text on the screen gives the same chunk.
  ok('16 it starts at the same chunk as with no fold', got.i === control.i && got.holds === control.holds, `chunk ${got.i}, with no fold ${control.i}`);
  ok('16 that chunk holds the line at the top of the window', got.holds, `chunk ${got.i}`);
  await p.keyboard.press('Escape');
  await wait(300);
  ok('16 after Escape the first part is still folded, and the stored item is the same', (await closed(p)).includes(first.key) && (await isShut(p, first)) && (await state(p)) === got.item, `${await closed(p)}`);
  const hides = await p.evaluate(({ line, next }) => {
    const l = document.querySelector(`[data-fk="${line}"]`);
    return { inside: window.mfFold.hides(l.nextElementSibling), deep: window.mfFold.hides(l.nextElementSibling.querySelector('*') ?? l.nextElementSibling), line: window.mfFold.hides(l), after: window.mfFold.hides(document.querySelector(`[data-fk="${next}"]`)) };
  }, { line: first.key, next: first.enderKey });
  ok('16 hides() is true in the folded part and false for its line and for what comes after', first.enderKey === second.key && hides.inside && hides.deep && !hides.line && !hides.after, JSON.stringify(hides));

  const phone = await visit(metaRoute, { w: 390, h: 844, touch: true });
  await press(phone, first);
  await phone.keyboard.press('p');
  await wait(500);
  if (await phone.evaluate(() => window.mfPara.on)) ok('16 at 390 px the mode does not start at the first chunk', await phone.evaluate(() => window.mfPara.i > 0));
  else console.log('note: the mode is not able at 390 px on that page, so that case is skipped');
});

await finish();
