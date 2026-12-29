import { MAX_NOTE, hlAll, hlGet, hlRemove, hlSet, onHl } from './hl-store.js';
import { locate, textOf } from './hl-text.js';
import { KEY, findBlock, ownText } from './hl-blocks.js';
import { shareUrl } from './hl-share.js';

const WORDS = {
  none: 'Nothing highlighted yet. Select some words in a section and pick a colour.',
  noneColour: 'Nothing in this colour.',
  edit: 'Edit note',
  done: 'Done',
  open: 'Open in the book',
  link: 'Copy link',
  linked: 'Copied',
  quote: 'Quote card',
  nothingPopular: 'Nothing here yet.',
  times: (n) => `Highlighted ${n} times`,
  del: 'Delete',
  changed: 'Text changed',
  lost: 'Not in the book any more',
  copied: 'Copied.',
  copyFailed: 'Couldn’t copy. Try “Save as a file”.',
  file: 'meditationbook-highlights.md',
  notePlaceholder: 'Your note',
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) { if (k === 'text') e.textContent = attrs[k]; else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]); }
  e.append(...kids);
  return e;
};

const page = $('[data-hl-page]');
const list = $('[data-hl-list]');
const controls = $('[data-hl-controls]');
const noneLine = $('[data-hl-none]');
const said = $('[data-hl-said]');
const sections = JSON.parse($('[data-hl-sections]').textContent).map(([id, title, route, vn, vt]) => ({ id, title, route, vn, vt }));
const bySection = new Map(sections.map((s) => [s.id, s]));
const names = Object.fromEntries($$('[role=radio][data-c]', page).map((b) => [b.dataset.c, b.getAttribute('aria-label') ?? '']));

let filter = 0, on = null, mine = false, editing = null, stale = false, closed = null;
// A write that this page makes changes the page itself, so the repaint for it is skipped (mine).
const write = (fn) => { mine = true; try { return fn(); } finally { mine = false; } };

const visible = () => $$('[data-hl-item]', list).filter((li) => !li.hidden && !li.closest('[hidden]'));

function applyFilter() {
  const all = $$('[data-hl-item]', list);
  for (const li of all) li.hidden = filter !== 0 && +li.dataset.c !== filter;
  for (const g of $$('.hl-group', list)) g.hidden = !$$('[data-hl-item]', g).some((li) => !li.hidden);
  const shown = visible();
  noneLine.hidden = shown.length > 0;
  noneLine.textContent = all.length ? WORDS.noneColour : WORDS.none;
  controls.hidden = all.length === 0;
  if (on && !shown.some((li) => li.dataset.hlItem === on)) on = null;
  for (const li of all) li.classList.toggle('is-on', li.dataset.hlItem === on);
}

function colours(e) {
  const group = el('span', { class: 'hl-colours', role: 'group', 'aria-label': 'Colour' });
  for (const c of [1, 2, 3]) group.append(el('button', { type: 'button', class: 'hl-c', 'data-c': c, 'data-pick': c, 'aria-label': names[c], 'aria-pressed': String(e.c === c) }));
  return group;
}

function item(e, s) {
  const li = el('li', { 'data-hl-item': e.id, 'data-c': e.c, tabindex: -1 });
  li.append(el('blockquote', { text: e.q }));
  if (e.n) li.append(el('p', { class: 'hl-note', text: e.n }));
  li.append(el('span', { class: 'hl-tag', 'data-hl-tag': true, hidden: true, text: WORDS.changed }));
  const tools = el('div', { class: 'hl-tools' }, colours(e), el('button', { type: 'button', 'data-act': 'edit', text: WORDS.edit }));
  if (s) tools.append(el('a', { href: `${s.route}#hl=${e.id}`, 'data-act': 'open', text: WORDS.open }), el('button', { type: 'button', 'data-act': 'link', text: WORDS.link }), el('button', { type: 'button', 'data-act': 'quote', text: WORDS.quote }));
  tools.append(el('button', { type: 'button', 'data-act': 'del', text: WORDS.del }));
  li.append(tools);
  return li;
}

function group(s, items) {
  const head = s
    ? el('h2', {}, el('a', { href: s.route, text: s.title }), el('small', { text: s.vn ? `${s.vn}. ${s.vt}` : s.vt }))
    : el('h2', { text: WORDS.lost });
  return el('li', { class: 'hl-group', 'data-hl-section': s?.id ?? '' }, head, el('ol', {}, ...items.map((e) => item(e, s))));
}

function render() {
  const bySec = new Map();
  for (const e of hlAll()) (bySec.get(e.s) ?? bySec.set(e.s, []).get(e.s)).push(e);
  for (const g of bySec.values()) g.sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || String(a.at).localeCompare(String(b.at)));
  const lost = [...bySec].filter(([id]) => !bySection.has(id)).flatMap(([, g]) => g);
  list.replaceChildren(
    ...sections.filter((s) => bySec.has(s.id)).map((s) => group(s, bySec.get(s.id))),
    ...(lost.length ? [group(null, lost)] : []),
  );
  applyFilter();
  tagChanged(bySec);
}

// The page of each section is fetched once, 4 at a time. A highlight whose words are not in it any more keeps its words and gets a tag.
const pages = new Map(), queue = [];
let running = 0;
function pump() {
  while (running < 4 && queue.length) { running++; queue.shift()().finally(() => { running--; pump(); }); }
}
// The built page of a route, as its <article>, or null. Each page is fetched once.
function pageFor(route) {
  if (!pages.has(route)) {
    pages.set(route, new Promise((resolve) => {
      queue.push(async () => {
        try {
          const r = await fetch(route);
          if (!r.ok) throw new Error(String(r.status));
          resolve(new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('article.page'));
        } catch { resolve(null); }
      });
      pump();
    }));
  }
  return pages.get(route);
}
const textFor = (route) => pageFor(route).then((a) => (a ? textOf(a).text : null));
function tagChanged(bySec) {
  for (const s of sections) {
    const items = bySec.get(s.id);
    if (!items) continue;
    textFor(s.route).then((text) => {
      if (text === null) return;
      for (const e of items) {
        const tag = $(`[data-hl-item="${CSS.escape(e.id)}"] [data-hl-tag]`, list);
        if (!tag) continue;
        tag.hidden = locate(text, e) !== null;
        // A card shows words of the book, so words that are gone from it have none.
        $('[data-act=quote]', tag.parentElement).hidden = !tag.hidden;
      }
    });
  }
}

// ---------- moving between items ----------

function go(li) {
  if (!li) return;
  on = li.dataset.hlItem;
  for (const x of $$('[data-hl-item]', list)) x.classList.toggle('is-on', x === li);
  li.focus({ preventScroll: true });
  li.scrollIntoView({ block: 'center' });
}
function step(d) {
  const v = visible();
  if (!v.length) return;
  const i = v.findIndex((li) => li.dataset.hlItem === on);
  go(v[i < 0 ? (d > 0 ? 0 : v.length - 1) : Math.min(v.length - 1, Math.max(0, i + d))]);
}
function random() {
  const v = visible();
  if (!v.length) return;
  const pool = v.length > 1 ? v.filter((li) => li.dataset.hlItem !== on) : v;
  go(pool[Math.floor(Math.random() * pool.length)]);
}
const addressOf = (id) => { const e = hlGet(id), s = e && bySection.get(e.s); return s ? `${s.route}#hl=${id}` : null; };

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  if (e.target.closest?.('input, textarea, select, [role=radiogroup]') || $('dialog[open]')) return;
  const d = { ArrowDown: 1, ArrowRight: 1, j: 1, ArrowUp: -1, ArrowLeft: -1, k: -1 }[e.key];
  if (d) { e.preventDefault(); step(d); }
  else if (e.key === 'r' && !e.shiftKey) { e.preventDefault(); random(); }
  else if (e.key === 'Enter' && on && (e.target === document.body || e.target.matches?.('[data-hl-item]'))) {
    const to = addressOf(on);
    if (to) { e.preventDefault(); location.href = to; }
  }
});

// ---------- controls ----------

new MutationObserver(() => {
  filter = +($('[role=radio][aria-checked=true]', controls)?.dataset.c ?? 0);
  applyFilter();
}).observe(controls, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] });
$('[role=radiogroup]', controls).addEventListener('click', (e) => { if (e.detail > 0) e.target.closest('button')?.blur(); });

$('[data-hl-random]').addEventListener('click', random);

const say = (t) => { said.textContent = t; };

function markdown() {
  const out = [`# Highlights: ${page.dataset.bookName}`];
  let vol = null, sec = null;
  for (const li of visible()) {
    const e = hlGet(li.dataset.hlItem);
    if (!e) continue;
    const s = bySection.get(e.s);
    const v = s ? (s.vn ? `${s.vn}. ${s.vt}` : s.vt) : WORDS.lost;
    if (v !== vol) { out.push('', `## ${v}`); vol = v; sec = null; }
    if (e.s !== sec) { out.push('', `### ${s ? s.title : e.s}`); sec = e.s; }
    out.push('', `> ${e.q}`);
    if (e.n) out.push('', e.n);
    if (s) out.push('', shareUrl(s.route, e));
  }
  return `${out.join('\n')}\n`;
}
$('[data-hl-copy]').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(markdown()); say(WORDS.copied); } catch { say(WORDS.copyFailed); }
});
$('[data-hl-save]').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown' }));
  const a = el('a', { href: url, download: WORDS.file });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ---------- one highlight ----------

function closeEdit() {
  if (!editing) return;
  const { li, ta, timer, id } = editing;
  editing = null;
  closed = { li, at: Date.now() };
  clearTimeout(timer);
  const value = ta.value;
  const e = hlGet(id);
  if (e && e.n !== value) write(() => hlSet(id, { n: value }));
  ta.replaceWith(...(value ? [el('p', { class: 'hl-note', text: value.slice(0, MAX_NOTE) })] : []));
  $('[data-act=edit]', li).textContent = WORDS.edit;
  if (stale) { stale = false; render(); }
}
function openEdit(li) {
  closeEdit();
  const id = li.dataset.hlItem, e = hlGet(id);
  if (!e) return;
  const ta = el('textarea', { class: 'hl-edit', rows: 3, maxlength: MAX_NOTE, 'aria-label': WORDS.edit, placeholder: WORDS.notePlaceholder });
  ta.value = e.n;
  const old = $('.hl-note', li);
  if (old) old.replaceWith(ta); else $('blockquote', li).after(ta);
  editing = { li, ta, id, timer: 0 };
  $('[data-act=edit]', li).textContent = WORDS.done;
  ta.addEventListener('input', () => {
    if (!editing) return;
    clearTimeout(editing.timer);
    editing.timer = setTimeout(() => write(() => hlSet(id, { n: ta.value })), 600);
  });
  ta.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closeEdit(); li.focus({ preventScroll: true }); } });
  ta.addEventListener('blur', () => { if (editing?.ta === ta) setTimeout(closeEdit, 0); });
  ta.focus();
}

function remove(li) {
  const v = visible(), i = v.indexOf(li), next = v[i + 1] ?? v[i - 1];
  const wasOn = li.dataset.hlItem === on;
  if (editing?.li === li) { clearTimeout(editing.timer); editing = null; }
  write(() => hlRemove(li.dataset.hlItem));
  const g = li.closest('.hl-group');
  li.remove();
  if (!$('[data-hl-item]', g)) g.remove();
  if (wasOn) on = null;
  applyFilter();
  if (wasOn && next) go(next);
}

list.addEventListener('click', (ev) => {
  const li = ev.target.closest('[data-hl-item]');
  if (!li) return;
  const id = li.dataset.hlItem;
  on = id;
  for (const x of $$('[data-hl-item]', list)) x.classList.toggle('is-on', x === li);
  const pick = ev.target.closest('[data-pick]');
  const act = ev.target.closest('[data-act]')?.dataset.act;
  if (pick) {
    const c = +pick.dataset.pick;
    write(() => hlSet(id, { c }));
    li.dataset.c = c;
    for (const b of $$('[data-pick]', li)) b.setAttribute('aria-pressed', +b.dataset.pick === c);
    applyFilter();
  } else if (act === 'edit') {
    if (editing?.li === li) closeEdit();
    else if (!(closed?.li === li && Date.now() - closed.at < 300)) openEdit(li);
  } else if (act === 'link') copyLink(li, ev.target.closest('button'));
  else if (act === 'quote') quoteCard(li, ev.target.closest('button'));
  else if (act === 'del') remove(li);
});

async function copyLink(li, button) {
  const e = hlGet(li.dataset.hlItem), s = e && bySection.get(e.s);
  if (!s) return;
  try { await navigator.clipboard.writeText(shareUrl(s.route, e)); } catch { say(WORDS.copyFailed); return; }
  button.textContent = WORDS.linked;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = WORDS.link; }, 2000);
}

// The maker of quote cards loads only when a reader asks for it. It works on the built page of the section.
async function quoteCard(li, button) {
  const e = hlGet(li.dataset.hlItem), s = e && bySection.get(e.s);
  const article = s && await pageFor(s.route);
  const at = article && locate(textOf(article).text, e);
  if (!at) return;
  const { openMaker } = await import('./qc.js');
  openMaker({ id: s.id, article, start: at.start, end: at.end, c: e.c, focus: () => button });
}

// ---------- most highlighted ----------
// The words come from the site's own pages. The answer of the counter gives a section and a key, and nothing of it is written into the page.
async function popular() {
  const box = $('[data-hl-popular]'), top = $('[data-hl-top]'), none = $('[data-hl-top-none]');
  let rows = [];
  try {
    const r = await fetch('/api/popular/');
    const data = r.ok ? await r.json() : null;
    if (Array.isArray(data?.top)) rows = data.top;
  } catch {}
  rows = rows.slice(0, 60).filter((r) => Array.isArray(r) && bySection.has(r[0]) && typeof r[1] === 'string' && KEY.test(r[1]) && Number.isInteger(r[2]) && r[2] >= 2);
  // At most 24 pages are fetched for this part, so that a long answer cannot make a visitor load the book. The rows go in order, 4 at a time, and the work stops at 20 rows.
  const good = [], fetched = new Set();
  for (let i = 0; i < rows.length && good.length < 20; i += 4) {
    const found = await Promise.all(rows.slice(i, i + 4).map(async ([id, key, count]) => {
      const s = bySection.get(id);
      if (!pages.has(s.route)) { if (fetched.size >= 24) return null; fetched.add(s.route); }
      const article = await pageFor(s.route);
      const block = article && findBlock(article, key);
      const words = block && ownText(block);
      return words ? { s, words, count } : null;
    }));
    good.push(...found.filter(Boolean));
  }
  good.length = Math.min(good.length, 20);
  none.textContent = WORDS.nothingPopular;
  none.hidden = good.length > 0;
  top.replaceChildren(...good.map(({ s, words, count }) => el('li', {},
    el('a', { href: shareUrl(s.route, { q: words.slice(0, 2000), p: '', x: '', c: 1 }), text: words.length > 400 ? `${words.slice(0, 400)}…` : words }),
    el('span', { class: 'hl-meta', text: `${WORDS.times(count)} · ${s.title}` }))));
  box.hidden = false;
}
popular();

addEventListener('pagehide', closeEdit);
onHl(() => { if (mine) return; if (editing) { stale = true; return; } render(); });
render();
