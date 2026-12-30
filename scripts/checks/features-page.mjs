// The features page in Chrome, at a desktop size and on a phone: its layout and contrast, and each "Try it" link by a real click,
// with a proof of what the page it opens then does.
import { chrome } from './chrome.mjs';

const { base, browser, ok, wait, errors, finish, open } = await chrome();
const DESK = { w: 1409, h: 749 }, PHONE = { w: 390, h: 844, touch: true };
const PARA = 'mfcstcm_para_v1', HL = 'mfcstcm_hl_v1', LOOK = 'mfcstcm_look_v1';

const step = async (name, fn) => {
  try { await fn(); } catch (e) { ok(`${name}: the step ran to its end`, false, e.message.split('\n')[0]); }
};
// A fresh reader for each case, with a record of the requests that did not work.
async function fresh(size) {
  const context = await browser.createBrowserContext();
  const p = await open(null, { ...size, context });
  p.broken = [];
  p.on('requestfailed', (r) => p.broken.push(`${r.url()} ${r.failure()?.errorText}`));
  p.on('response', (r) => { if (r.status() >= 400) p.broken.push(`${r.url()} ${r.status()}`); });
  return { context, p };
}
const go = (p, path) => p.goto(base + path, { waitUntil: 'load' });
const press = async (p, sel, size) => {
  await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  if (size.touch) await p.tap(sel);
  else await p.click(sel);
};
const until = (p, fn, ms, ...args) => p.waitForFunction(fn, { timeout: ms }, ...args).then(() => true, () => false);
const highlights = (p) => p.evaluate((HL) => Object.keys(JSON.parse(localStorage.getItem(HL) ?? 'null')?.hl ?? {}).length, HL);
const still = (p) => p.evaluate(() => ({
  dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id),
  para: !!window.mfPara?.on,
  selected: getSelection().toString().length,
  marks: document.querySelectorAll('mark.hl').length,
  search: location.search,
}));

// Contrast of each text on the features page against what is behind it. A canvas reads any colour syntax and mixes the layers.
const contrast = (p) => p.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  const paint = (colour) => { g.fillStyle = colour; g.fillRect(0, 0, 1, 1); };
  const read = () => [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
  const light = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  return [...document.querySelectorAll('[data-features] :is([data-line], [data-name], a[data-try])')].filter((e) => e.getClientRects().length).map((e) => {
    const chain = [];
    for (let x = e; x; x = x.parentElement) chain.unshift(x);
    paint('#fff');
    for (const x of chain) paint(getComputedStyle(x).backgroundColor);
    const back = read();
    g.globalAlpha = chain.reduce((n, x) => n * Number(getComputedStyle(x).opacity), 1);
    paint(getComputedStyle(e).color);
    g.globalAlpha = 1;
    const [hi, lo] = [light(read()), light(back)].sort((a, b) => b - a);
    return { what: `${e.closest('li').dataset.feature} ${e.matches('a') ? 'link' : e.matches('[data-name]') ? 'name' : 'line'}`, ratio: (hi + 0.05) / (lo + 0.05), back: back.join() };
  });
});

let links = [];
await step('1 the page', async () => {
  for (const [size, name] of [[DESK, '1409'], [PHONE, '390']]) {
    for (const theme of ['light', 'dark']) {
      const before = errors.length;
      const { context, p } = await fresh(size);
      await go(p, '/features/');
      await p.evaluate((LOOK, theme) => localStorage.setItem(LOOK, JSON.stringify({ theme })), LOOK, theme);
      await p.reload({ waitUntil: 'load' });
      await p.evaluate(() => document.fonts.ready);
      const got = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth, theme: document.documentElement.dataset.theme }));
      ok(`1 /features/ at ${name} px, ${theme}: no sideways scroll`, got.wide <= size.w && got.theme === theme, JSON.stringify(got));
      ok(`1 /features/ at ${name} px, ${theme}: no console error and no failed request`, errors.length === before && !p.broken.length, [...errors.slice(before), ...p.broken].slice(0, 4).join(' | '));
      if (size === DESK) {
        const all = await contrast(p);
        const low = all.filter((x) => x.ratio < 4.5);
        const least = all.reduce((a, b) => (b.ratio < a.ratio ? b : a), { ratio: 99 });
        ok(`3 ${theme}: each name, line and link is 4.5 to 1 or more against what is behind it`, all.length > 40 && !low.length,
          `${all.length} texts, least ${least.ratio.toFixed(2)} (${least.what}); low: ${low.slice(0, 6).map((x) => `${x.what} ${x.ratio.toFixed(2)}`).join(', ')}`);
      }
      if (theme === 'light') {
        const found = await p.$$eval('li[data-feature]', (lis) => lis.flatMap((li) => {
          const a = li.querySelector('a[data-try]');
          if (!a) return [];
          const r = a.getBoundingClientRect();
          return [{ id: li.dataset.feature, wide: li.hasAttribute('data-wide'), href: a.getAttribute('href'), shown: a.getClientRects().length > 0 && getComputedStyle(a).visibility === 'visible', h: r.height }];
        }));
        if (size === DESK) {
          links = found;
          ok('2 at 1409 px each "Try it" link shows', found.length > 20 && found.every((l) => l.shown), `${found.length} links, hidden: ${found.filter((l) => !l.shown).map((l) => l.id)}`);
        } else {
          const bad = found.filter((l) => (l.wide ? l.shown : !l.shown || l.h < 30));
          ok('2 at 390 px with touch the wide links are hidden, and each other link shows and is 30 px high or more', found.some((l) => l.wide) && !bad.length,
            bad.slice(0, 6).map((l) => `${l.id} shown ${l.shown} ${l.h}px`).join(', '));
        }
      }
      await context.close();
    }
  }
});

// The first one of a thing is whole inside the window after the page opens.
const inWindow = (sel) => async (p) => {
  const good = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; };
  const seen = await until(p, good, 3000, sel);
  return [seen, await p.evaluate((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? `${sel} at ${Math.round(r.top)} to ${Math.round(r.bottom)} of ${innerHeight}` : `no ${sel}`; }, sel)];
};

// What a name in ?try= must do on the page it opens. Each gives [passed, what was found].
const DOES = {
  gloss: inWindow('.prose[data-book] span.gl[data-gl]'),
  preview: inWindow('article[data-previews] .prose a[data-preview]'),
  fold: inWindow('article.page button.fd'),
  async tour(p) {
    const good = () => document.querySelector('button[data-lens="tour"]')?.getAttribute('aria-checked') === 'true'
      && document.querySelector('.front')?.dataset.lensNow === 'tour' && sessionStorage.getItem('mfcstcm_lens_v1') === 'tour';
    return [await until(p, good, 3000), await p.evaluate(() => `${document.querySelector('.front')?.dataset.lensNow} ${sessionStorage.getItem('mfcstcm_lens_v1')}`)];
  },
  async search(p) {
    const good = () => !!document.querySelector('dialog#search[open]') && document.activeElement === document.querySelector('dialog#search input');
    return [await until(p, good, 3000), await p.evaluate(() => `open ${!!document.querySelector('dialog#search[open]')}, focus on ${document.activeElement?.localName}`)];
  },
  async progress(p) {
    return [await until(p, () => !!document.querySelector('dialog#progress[open]'), 3000), ''];
  },
  async look(p) {
    const open = await until(p, () => !!document.querySelector('dialog#look[open]'), 3000);
    const section = await p.evaluate(() => !!document.querySelector('[data-mark]') && /^\/v\/[^/]+\/[^/]+\/$/.test(location.pathname));
    return [open && section, `open ${open}, on a section page ${section}`];
  },
  async para(p, size, id) {
    const on = await until(p, () => !!window.mfPara?.on, 5000);
    await wait(500);
    const got = await p.evaluate((PARA) => ({ on: !!window.mfPara?.on, pm: document.documentElement.classList.contains('pm'), tab: sessionStorage.getItem(PARA),
      solo: document.documentElement.hasAttribute('data-one'), own: JSON.parse(sessionStorage.getItem('mfcstcm_one_v1') ?? '{}')[location.pathname] === 1 }), PARA);
    // On a phone, a page with a view of its own keeps the switch of that page, and Paragraph mode stays off for the tab.
    const pass = on && got.on && (id === 'one' || (got.pm && (got.solo && size.touch ? got.own && got.tab === null : got.tab === '1')));
    return [pass, JSON.stringify(got)];
  },
  async select(p, size) {
    const good = () => {
      const s = getSelection();
      if (!s.rangeCount || s.isCollapsed) return false;
      const r = s.getRangeAt(0);
      const at = (n) => (n.nodeType === 1 ? n : n.parentElement).closest('.prose[data-book]');
      const bar = document.querySelector('#hl-bar');
      return !!at(r.startContainer) && !!at(r.endContainer) && s.toString().trim().split(/\s+/).length >= 3 && !!bar && bar.getClientRects().length > 0 && getComputedStyle(bar).visibility !== 'hidden';
    };
    const chosen = await until(p, good, 2000);
    const got = await p.evaluate(() => `selected ${JSON.stringify(getSelection().toString().slice(0, 40))}, bar ${document.querySelector('#hl-bar')?.getClientRects().length ?? 'missing'}`);
    if (!chosen) return [false, got];
    const first = '#hl-bar [data-c]';
    if (size.touch) await p.tap(first);
    else await p.click(first);
    await wait(300);
    const marks = await p.$$eval('mark.hl', (m) => m.map((x) => x.dataset.hl));
    const stored = await highlights(p);
    await p.evaluate((HL) => localStorage.removeItem(HL), HL);
    // One highlight that crosses a link is drawn as more than one mark, so the count is of highlights.
    return [stored === 1 && marks.length >= 1 && new Set(marks).size === 1, `${got}, ${marks.length} mark.hl, ${stored} stored`];
  },
  async quote(p) {
    const good = () => {
      const canvas = document.querySelector('dialog#qc[open] canvas');
      const long = document.querySelector('dialog#qc .qc-long');
      return !!canvas && !canvas.hidden && canvas.getClientRects().length > 0 && !!long && long.getClientRects().length === 0;
    };
    const card = await until(p, good, 8000);
    const stored = await highlights(p);
    return [card && stored === 0, `card ${card}, ${stored} highlights stored`];
  },
};

// One real click on a link of /features/, to the page it opens.
async function follow(p, id, size) {
  await go(p, '/features/');
  const nav = p.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
  await press(p, `li[data-feature="${id}"] a[data-try]`, size);
  await nav;
}

await step('4 each link with ?try=', async () => {
  const tried = links.filter((l) => l.href.includes('?try='));
  ok('4 the page has links with ?try=', tried.length >= 6, tried.map((l) => l.id).join());
  for (const [size, name] of [[DESK, '1409'], [PHONE, '390']]) {
    for (const l of tried) {
      if (size.touch && l.wide) continue;
      const what = new URL(l.href, base).searchParams.get('try');
      await step(`4 ${l.id} at ${name}`, async () => {
        const before = errors.length;
        const { context, p } = await fresh(size);
        await follow(p, l.id, size);
        const [pass, detail] = DOES[what] ? await DOES[what](p, size, l.id) : [false, 'no proof for this name'];
        ok(`4 ${name} px: the link of "${l.id}" does "${what}"`, pass, `${new URL(p.url()).pathname} ${detail}`);
        const search = await p.evaluate(() => location.search);
        ok(`4 ${name} px: "${l.id}" leaves no query in the address, with no console error`, search === '' && errors.length === before, `${search} ${errors.slice(before).join(' | ')}`);
        if (what === 'para' && !size.touch && l.id === 'para') {
          await p.keyboard.press('Escape');
          await wait(400);
          ok('4 then Esc ends Paragraph mode', await p.evaluate(() => !window.mfPara.on && !document.documentElement.classList.contains('pm')));
        }
        await context.close();
      });
    }
  }
});

await step('4 Paragraph mode already on in the tab', async () => {
  const { context, p } = await fresh(DESK);
  await go(p, '/features/');
  await p.evaluate((PARA) => sessionStorage.setItem(PARA, '1'), PARA);
  await follow(p, 'para', DESK);
  await until(p, () => !!window.mfPara?.on, 5000);
  await wait(1000);
  const got = await p.evaluate(() => ({ on: !!window.mfPara?.on, pm: document.documentElement.classList.contains('pm'), search: location.search }));
  ok('4 with the mode already on in the tab, the same link leaves it on', got.on && got.pm && got.search === '', JSON.stringify(got));
  await context.close();
});

const nothing = async (path) => {
  const before = errors.length;
  const { context, p } = await fresh(DESK);
  await go(p, path);
  await wait(1500);
  const got = await still(p);
  const stored = await highlights(p);
  const quiet = !got.dialogs.length && !got.para && !got.selected && !got.marks && !stored && errors.length === before;
  const out = { quiet, got, detail: `${JSON.stringify(got)} ${errors.slice(before).join(' | ')}` };
  await context.close();
  return out;
};

await step('5 unknown names', async () => {
  for (const name of ['nope', '__proto__', 'constructor', 'toString']) {
    const r = await nothing(`/?try=${name}`);
    ok(`5 /?try=${name} opens nothing, gives no error and loses the query`, r.quiet && r.got.search === '', r.detail);
  }
});

await step('6 a name on a page without its control', async () => {
  for (const path of ['/about/?try=para', '/?try=quote', '/?try=select', '/features/?try=tour']) {
    const r = await nothing(path);
    ok(`6 ${path} does nothing and gives no error`, r.quiet, r.detail);
  }
});

await step('7 the footnote link', async () => {
  for (const [size, name] of [[DESK, '1409'], [PHONE, '390']]) {
    const { context, p } = await fresh(size);
    await follow(p, 'footnotes', size);
    await wait(1000);
    const got = await p.evaluate(() => { const r = document.getElementById('fnr-1')?.getBoundingClientRect(); return { hash: location.hash, top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), h: innerHeight }; });
    ok(`7 ${name} px: the footnotes link keeps #fnr-1, and the mark is inside the window`, got.hash === '#fnr-1' && got.top >= 0 && got.bottom <= got.h, `${new URL(p.url()).pathname} ${JSON.stringify(got)}`);
    // The browser puts the focus on the mark of the address, so the card of that footnote is open with no action of the reader.
    ok(`7 ${name} px: the card of that footnote is open on arrival`, await p.evaluate(() => { const c = document.getElementById('fn-card'); return !!c && !c.hidden && c.getClientRects().length > 0; }));
    await context.close();
  }
});

await step('8 the folds link', async () => {
  for (const [size, name] of [[DESK, '1409'], [PHONE, '390']]) {
    const { context, p } = await fresh(size);
    await follow(p, 'folds', size);
    const n = await p.$$eval('button.fd', (b) => b.length);
    ok(`8 ${name} px: the folds link opens a page with 3 fold buttons or more`, n >= 3, `${new URL(p.url()).pathname}, ${n}`);
    await context.close();
  }
});

await finish();
