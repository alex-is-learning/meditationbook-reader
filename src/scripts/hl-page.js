// Highlights on a section page: the bar on a selection, the marks, and the box of one highlight.
import '../styles/hl-page.css';
import { textOf, locate, quoteAt, spanOf, pieces } from './hl-text.js';
import { hlAdd, hlSet, hlRemove, hlOf, hlGet, onHl } from './hl-store.js';

const WORDS = {
  bar: 'Highlight',
  colours: { 1: 'Blue', 2: 'Violet', 3: 'Pink' },
  box: 'Highlight',
  remove: 'Delete',
};
const LAST = 'mfcstcm_hlc_v1';

const article = document.querySelector('article.page');
const section = document.querySelector('[data-mark]')?.dataset.mark;
if (article && section) start();

function start() {
  const bar = document.createElement('div');
  bar.id = 'hl-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', WORDS.bar);
  bar.hidden = true;
  bar.innerHTML = [1, 2, 3].map((c) => `<button type="button" data-c="${c}" aria-label="${WORDS.colours[c]} ${WORDS.bar.toLowerCase()}"></button>`).join('');
  const pop = document.createElement('dialog');
  pop.id = 'hl-pop';
  pop.setAttribute('aria-label', WORDS.box);
  pop.innerHTML = `<div class="hl-colours">${[1, 2, 3].map((c) => `<button type="button" data-c="${c}" aria-pressed="false" aria-label="${WORDS.colours[c]}"></button>`).join('')}</div><div class="hl-actions"><button type="button" data-remove>${WORDS.remove}</button></div>`;
  document.body.append(bar, pop);

  let span = null, shownAt = 0, down = false, timer = 0, current = null;
  const coarse = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const inBook = (n) => !!(n?.nodeType === 1 ? n : n?.parentElement)?.closest('[data-book]') && article.contains(n);

  // ---------- the marks ----------
  function unpaint() {
    for (const m of [...article.querySelectorAll('mark.hl')]) {
      const parent = m.parentNode;
      m.replaceWith(...m.childNodes);
      parent.normalize();
    }
  }
  function paint() {
    unpaint();
    const list = hlOf(section);
    if (!list.length) return;
    const index = textOf(article);
    const spans = [], by = new Map();
    for (const e of list) {
      const at = locate(index.text, e);
      if (at) { spans.push({ id: e.id, start: at.start, end: at.end }); by.set(e.id, e); }
    }
    const cut = pieces(index, spans);
    const first = new Set(), lastPiece = new Map();
    cut.forEach((p, i) => { for (const id of p.ids) { if (!first.has(id)) first.add(id), (p.first = [...(p.first ?? []), id]); lastPiece.set(id, i); } });
    const newest = (ids) => ids.map((id) => by.get(id)).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    for (let i = cut.length - 1; i >= 0; i--) {
      const p = cut[i];
      const m = document.createElement('mark');
      m.className = 'hl';
      m.dataset.hl = p.ids.join(' ');
      m.dataset.c = newest(p.ids).c;
      if (p.first) m.tabIndex = 0;
      if (p.ids.some((id) => by.get(id).n && lastPiece.get(id) === i)) m.classList.add('has-note');
      const r = document.createRange();
      r.setStart(p.node, p.from);
      r.setEnd(p.node, p.to);
      r.surroundContents(m);
    }
  }

  // ---------- the bar ----------
  const hideBar = () => { bar.hidden = true; span = null; };
  function selected() {
    const sel = getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!inBook(r.startContainer) || !inBook(r.endContainer)) return null;
    const index = textOf(article);
    const { start, end } = spanOf(index, r);
    const q = quoteAt(index, start, end);
    return q && { range: r, start: q.start, end: q.end };
  }
  function showBar() {
    const s = selected();
    if (!s) return hideBar();
    span = { start: s.start, end: s.end };
    const rects = [...s.range.getClientRects()].filter((x) => x.width > 0);
    if (!rects.length) return hideBar();
    bar.hidden = false;
    const w = bar.offsetWidth, h = bar.offsetHeight;
    const lastRect = rects[rects.length - 1], firstRect = rects[0];
    const room = firstRect.top - h - 8 >= 48;
    const top = coarse() || !room ? lastRect.bottom + 10 : firstRect.top - h - 8;
    const left = Math.min(Math.max(8, firstRect.left), innerWidth - w - 8);
    bar.style.top = `${Math.min(Math.max(4, top), innerHeight - h - 4)}px`;
    bar.style.left = `${left}px`;
    shownAt = scrollY;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (!down) showBar(); }, 200); };
  document.addEventListener('selectionchange', () => { if (getSelection()?.isCollapsed) hideBar(); else later(); });
  addEventListener('mousedown', (e) => { if (!bar.contains(e.target)) down = true; });
  addEventListener('mouseup', () => { down = false; later(); });
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  addEventListener('scroll', () => { if (!bar.hidden && Math.abs(scrollY - shownAt) > 2) hideBar(); }, { passive: true });
  addEventListener('resize', hideBar);

  function add(c) {
    if (!span) return;
    const q = quoteAt(textOf(article), span.start, span.end);
    if (!q) return hideBar();
    try { localStorage.setItem(LAST, String(c)); } catch {}
    const id = hlAdd({ s: section, q: q.q, p: q.p, x: q.x, o: q.o, c });
    getSelection()?.removeAllRanges();
    hideBar();
    return id;
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (b) add(+b.dataset.c);
  });

  // ---------- the box of one highlight ----------
  function refresh() {
    const e = current && hlGet(current);
    if (!e) return closePop();
    for (const b of pop.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', String(+b.dataset.c === e.c));
  }
  function openPop(id, at) {
    current = id;
    refresh();
    if (!pop.open) pop.show();
    const r = at.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const below = r.bottom + h + 12 < innerHeight;
    pop.style.top = `${Math.max(48, below ? r.bottom + 8 : r.top - h - 8)}px`;
    pop.style.left = `${Math.min(Math.max(8, r.left), innerWidth - w - 8)}px`;
    pop.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }
  function closePop() { current = null; if (pop.open) pop.close(); }
  function pick(mark) {
    const ids = mark.dataset.hl.split(' ').filter((id) => hlGet(id));
    if (!ids.length) return;
    ids.sort((a, b) => String(hlGet(b).at).localeCompare(String(hlGet(a).at)));
    const again = pop.open && ids.includes(current) && ids.length > 1;
    openPop(again ? ids[(ids.indexOf(current) + 1) % ids.length] : ids[0], mark);
  }
  article.addEventListener('click', (e) => {
    const m = e.target.closest?.('mark.hl');
    if (!m || !getSelection()?.isCollapsed) return;
    pick(m);
  });
  article.addEventListener('keydown', (e) => {
    const m = e.target.closest?.('mark.hl');
    if (m && e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); pick(m); }
  });
  pop.addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]');
    if (c && current) hlSet(current, { c: +c.dataset.c });
    if (e.target.closest('[data-remove]') && current) { const id = current; closePop(); hlRemove(id); }
  });
  document.addEventListener('click', (e) => {
    if (pop.open && !pop.contains(e.target) && !e.target.closest('mark.hl')) closePop();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    hideBar();
    if (pop.open) closePop();
  });

  paint();
  onHl(() => { paint(); refresh(); });
}
