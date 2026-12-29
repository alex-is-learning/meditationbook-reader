// Highlights on a section page: the bar on a selection, the marks, and the box of one highlight.
import '../styles/hl-page.css';
import { textOf, locate, quoteAt, spanOf, pieces } from './hl-text.js';
import { shareUrl, readShare } from './hl-share.js';
import { hlAdd, hlSet, hlRemove, hlOf, hlGet, onHl } from './hl-store.js';

const WORDS = {
  bar: 'Highlight',
  colours: { 1: 'Blue', 2: 'Violet', 3: 'Pink' },
  box: 'Highlight',
  remove: 'Delete',
  note: 'Note',
  notePlaceholder: 'Add a note',
  all: 'All highlights',
  copy: 'Copy link',
  copied: 'Copied',
  quote: 'Quote card',
  shared: 'Someone sent you this passage.',
  add: 'Add to my highlights',
  close: 'Close',
  gone: 'Those words aren’t on this page any more.',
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
  bar.innerHTML = [1, 2, 3].map((c) => `<button type="button" data-c="${c}" aria-label="${WORDS.colours[c]} ${WORDS.bar.toLowerCase()}"></button>`).join('') + `<button type="button" data-note>${WORDS.note}</button><button type="button" data-quote>${WORDS.quote}</button>`;
  const pop = document.createElement('dialog');
  pop.id = 'hl-pop';
  pop.setAttribute('aria-label', WORDS.box);
  pop.innerHTML = `<div class="hl-colours">${[1, 2, 3].map((c) => `<button type="button" data-c="${c}" aria-pressed="false" aria-label="${WORDS.colours[c]}"></button>`).join('')}</div><textarea rows="3" placeholder="${WORDS.notePlaceholder}" aria-label="${WORDS.note}" data-note-text></textarea><div class="hl-actions"><button type="button" data-remove>${WORDS.remove}</button><button type="button" data-copy>${WORDS.copy}</button><button type="button" data-quote>${WORDS.quote}</button><a href="/highlights/">${WORDS.all}</a></div>`;
  const shared = document.createElement('div');
  shared.id = 'hl-shared';
  shared.hidden = true;
  shared.innerHTML = `<p></p><button type="button" data-add>${WORDS.add}</button><button type="button" data-close>${WORDS.close}</button>`;
  document.body.append(bar, pop, shared);
  const text = pop.querySelector('textarea');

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
    paintStored();
    paintShared();
  }
  function paintStored() {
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

  const lastColour = () => { try { return [1, 2, 3].includes(+localStorage.getItem(LAST)) ? +localStorage.getItem(LAST) : 1; } catch { return 1; } };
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
  // The maker of quote cards loads only when a reader asks for it. It makes no highlight.
  const makeCard = (start, end, c, focus) => import('./qc.js').then((m) => m.openMaker({ id: section, article, start, end, c, focus }));
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-quote') && span) {
      const { start, end } = span, was = document.activeElement;
      getSelection()?.removeAllRanges();
      hideBar();
      makeCard(start, end, lastColour(), () => was);
    } else if (b.dataset.c) add(+b.dataset.c);
    else if (b.hasAttribute('data-note')) {
      const id = add(lastColour());
      const m = id && article.querySelector(`mark.hl[data-hl~="${id}"]`);
      if (m) openPop(id, m, true);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'h' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
    const s = selected();
    if (!s) return;
    span = { start: s.start, end: s.end };
    add(lastColour());
  });

  // ---------- the box of one highlight ----------
  let saveTimer = 0;
  function flush() {
    clearTimeout(saveTimer);
    const e = current && hlGet(current);
    if (e && text.value !== e.n) hlSet(current, { n: text.value });
  }
  text.addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600); });
  addEventListener('pagehide', flush);
  function refresh() {
    const e = current && hlGet(current);
    if (!e) return closePop(false);
    for (const b of pop.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', String(+b.dataset.c === e.c));
  }
  function openPop(id, at, toNote = false) {
    if (current && current !== id) flush();
    current = id;
    text.value = hlGet(id)?.n ?? '';
    pop.querySelector('[data-copy]').textContent = WORDS.copy;
    refresh();
    if (!pop.open) pop.show();
    const r = at.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const below = r.bottom + h + 12 < innerHeight;
    pop.style.top = `${Math.max(48, below ? r.bottom + 8 : r.top - h - 8)}px`;
    pop.style.left = `${Math.min(Math.max(8, r.left), innerWidth - w - 8)}px`;
    (toNote ? text : pop.querySelector('[aria-pressed=true]'))?.focus({ preventScroll: true });
  }
  function closePop(save = true) { if (save) flush(); clearTimeout(saveTimer); current = null; if (pop.open) pop.close(); }
  function pick(mark) {
    const ids = mark.dataset.hl.split(' ').filter((id) => hlGet(id));
    if (!ids.length) return;
    ids.sort((a, b) => String(hlGet(b).at).localeCompare(String(hlGet(a).at)));
    const again = pop.open && ids.includes(current) && ids.length > 1;
    openPop(again ? ids[(ids.indexOf(current) + 1) % ids.length] : ids[0], mark);
  }
  article.addEventListener('click', (e) => {
    const m = e.target.closest?.('mark.hl:not(.shared)');
    if (!m || !getSelection()?.isCollapsed) return;
    pick(m);
  });
  article.addEventListener('keydown', (e) => {
    const m = e.target.closest?.('mark.hl:not(.shared)');
    if (m && e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); pick(m); }
  });
  let copyTimer = 0;
  pop.addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]');
    if (c && current) hlSet(current, { c: +c.dataset.c });
    if (e.target.closest('[data-quote]') && current) {
      const id = current;
      closePop();
      const entry = hlGet(id), at = entry && locate(textOf(article).text, entry);
      if (at) makeCard(at.start, at.end, entry.c, () => article.querySelector(`mark.hl[data-hl~="${id}"][tabindex="0"]`));
    }
    if (e.target.closest('[data-remove]') && current) { const id = current; closePop(false); hlRemove(id); }
    const copy = e.target.closest('[data-copy]');
    if (copy && current) {
      flush();
      const entry = hlGet(current);
      if (!entry) return;
      Promise.resolve(navigator.clipboard?.writeText(shareUrl(location.pathname, entry))).then(() => {
        copy.textContent = WORDS.copied;
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => { copy.textContent = WORDS.copy; }, 2000);
      }, () => {});
    }
  });
  document.addEventListener('click', (e) => {
    if (pop.open && !pop.contains(e.target) && !bar.contains(e.target) && !e.target.closest('mark.hl:not(.shared)')) closePop();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    hideBar();
    if (pop.open) closePop();
  });

  // ---------- a link to a highlight, and a passage that someone sent ----------
  let share = null, shareSpan = null;
  function paintShared() {
    shareSpan = null;
    if (!share) return;
    const index = textOf(article);
    const at = locate(index.text, share);
    if (!at) return;
    shareSpan = { start: at.start, end: at.end };
    const cut = pieces(index, [{ id: 'shared', start: at.start, end: at.end }]);
    for (let i = cut.length - 1; i >= 0; i--) {
      const m = document.createElement('mark');
      m.className = 'hl shared';
      m.dataset.c = share.c;
      const r = document.createRange();
      r.setStart(cut[i].node, cut[i].from);
      r.setEnd(cut[i].node, cut[i].to);
      r.surroundContents(m);
    }
  }
  function endShare() {
    share = null;
    shared.hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
    paint();
  }
  function startShare(repaint = true) {
    const had = !!share;
    share = readShare(location.hash);
    if (!share) { shared.hidden = true; if (had && repaint) paint(); return; }
    if (repaint) paint();
    shared.hidden = false;
    shared.querySelector('p').textContent = shareSpan ? WORDS.shared : WORDS.gone;
    shared.querySelector('[data-add]').hidden = !shareSpan;
    const at = article.querySelector('mark.shared');
    window.mfFold?.reveal(at);
    at?.scrollIntoView({ block: 'center' });
  }
  shared.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) endShare();
    if (e.target.closest('[data-add]') && shareSpan) {
      const q = quoteAt(textOf(article), shareSpan.start, shareSpan.end), c = share.c;
      endShare();
      if (q) hlAdd({ s: section, q: q.q, p: q.p, x: q.x, o: q.o, c });
    }
  });
  function toHighlight() {
    const id = /^#hl=([a-z0-9]+)$/.exec(location.hash)?.[1];
    const m = id && article.querySelector(`mark.hl[data-hl~="${id}"]`);
    if (!m) return;
    window.mfFold?.reveal(m);
    m.scrollIntoView({ block: 'center' });
    m.classList.add('flash');
    setTimeout(() => m.classList.remove('flash'), 2000);
  }
  addEventListener('hashchange', () => { startShare(); toHighlight(); });

  share = readShare(location.hash);
  paint();
  startShare(false);
  toHighlight();
  onHl(() => { paint(); refresh(); });
}
