// Footnote card. A mark in the text (a.fn) is a link to its footnote line (a.fn-back is the mark of that line).
// A mouse over a mark, a tap on it, or keyboard focus shows the line on a card. A click with a mouse goes to the line.
// The card holds a copy of the line from this page, so the site adds no word.

const card = document.getElementById('fn-card');
if (card) {
  const BLOCK = 'p, li, dd, dt, td, th, blockquote, div';
  let owner = null, pinned = false, showTimer, hideTimer, lastPointer = 'mouse', focused = 0;

  // The line of a footnote: the nodes from the start of its line to the next <br>, or to the end of its block.
  const lineOf = (back) => {
    const block = back.closest(BLOCK);
    if (!block) return null;
    let top = back;
    while (top.parentNode !== block) top = top.parentNode;
    let first = top;
    while (first.previousSibling && first.previousSibling.nodeName !== 'BR') first = first.previousSibling;
    const copy = document.createDocumentFragment();
    let n = first;
    for (; n && n.nodeName !== 'BR'; n = n.nextSibling) copy.append(n.cloneNode(true));
    // "* Restatements:" goes with the list under it.
    const list = block.nextElementSibling;
    if (!n && list && /^(UL|OL)$/.test(list.nodeName) && /:\s*$/.test(copy.textContent)) copy.append(list.cloneNode(true));
    return copy;
  };

  const tidy = (copy, n) => {
    for (const el of copy.querySelectorAll('mark.hl')) el.replaceWith(...el.childNodes);
    for (const el of copy.querySelectorAll('[data-hl-ui]')) el.remove();
    for (const el of copy.querySelectorAll('*')) {
      el.removeAttribute('id');
      if (el.classList.contains('gl')) { el.removeAttribute('class'); el.removeAttribute('data-gl'); }
      for (const c of [...el.classList]) if (c.startsWith('pm-') || c === 'fn-at') el.classList.remove(c);
    }
    // On the card, the mark of the line goes to the line in the text.
    copy.querySelector(`a.fn-back[data-fn="${n}"]`)?.setAttribute('href', `#fn-${n}`);
  };

  const place = (a) => {
    const rects = [...a.getClientRects()];
    const last = rects.at(-1) ?? a.getBoundingClientRect(), first = rects[0] ?? last;
    // Under the thumb, the bar at the foot of the window is not room for the card.
    const hud = document.querySelector('html.pm-thumb .pm-hud');
    const floor = hud ? Math.min(innerHeight, hud.getBoundingClientRect().top) : innerHeight;
    card.style.maxHeight = '';
    const below = floor - last.bottom - 16, above = first.top - 16;
    const under = card.offsetHeight <= below || below >= above;
    card.style.maxHeight = `${Math.max(96, Math.min(under ? below : above, innerHeight * 0.62))}px`;
    card.style.left = `${Math.max(12, Math.min(last.left - 14, innerWidth - card.offsetWidth - 12))}px`;
    card.style.top = `${under ? last.bottom + 8 : Math.max(8, first.top - 8 - card.offsetHeight)}px`;
  };

  // `at` is the mark in the text that the card hangs on. A mark inside the card changes the words and not the place.
  const show = (a, at = a) => {
    const back = document.getElementById(`fn-${a.dataset.fn}`);
    const copy = back && lineOf(back);
    if (!copy) return;
    tidy(copy, a.dataset.fn);
    card.replaceChildren(copy);
    card.hidden = false;
    card.scrollTop = 0;
    place(at);
    at.setAttribute('aria-expanded', 'true');
  };
  const hide = () => {
    clearTimeout(showTimer); clearTimeout(hideTimer);
    owner?.removeAttribute('aria-expanded');
    owner = null; pinned = false; card.hidden = true;
  };

  const markOf = (t) => t.closest?.('a.fn');
  const inText = (a) => a && !card.contains(a);
  // For a finger, a mark has an area that is larger than its text (fn.css). Two marks side by side ("[1],[2]") share
  // a part of it. The mark whose text is nearer to the finger gets the tap.
  const hit = (e) => {
    const a = markOf(e.target);
    if (!inText(a)) return a;
    const all = document.elementsFromPoint(e.clientX, e.clientY).filter((x) => x.matches('a.fn') && inText(x));
    if (all.length < 2) return a;
    const far = (x) => { const r = x.getBoundingClientRect(); return Math.hypot((r.left + r.right) / 2 - e.clientX, (r.top + r.bottom) / 2 - e.clientY); };
    return all.reduce((best, x) => (far(x) < far(best) ? x : best));
  };

  // Safari on an iPhone sends no click for a tap on plain text. So a press outside the card closes it here.
  document.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType;
    if (owner && !card.contains(e.target) && hit(e) !== owner) hide();
  }, true);
  // A card on hover stays away while text is selected, so that the bar for a highlight stays usable.
  const quiet = () => getSelection().isCollapsed;
  document.addEventListener('selectionchange', () => {
    if (owner && !pinned && !quiet() && !card.contains(getSelection().anchorNode)) hide();
  });
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (card.contains(e.target)) { clearTimeout(hideTimer); return; }
    const a = markOf(e.target);
    if (!a) return;
    // Only the mark of the open card keeps the card. A mouse that goes across another mark does not.
    if (a === owner) { clearTimeout(hideTimer); return; }
    if (e.buttons !== 0 || !quiet()) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => { if (!quiet()) return; hide(); owner = a; show(a); }, 120);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = markOf(e.target);
    if (inText(a) && a !== owner) clearTimeout(showTimer);
    if (owner && !pinned && (a === owner || card.contains(e.target))) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 220); }
  });
  document.addEventListener('focusin', (e) => {
    const a = markOf(e.target);
    if (inText(a) && a.matches(':focus-visible')) { hide(); owner = a; show(a); focused = performance.now(); }
    else if (owner && !card.contains(e.target)) hide();
  });

  // The flash on the line (or on the mark) that a click went to.
  const flash = (hash = location.hash) => {
    let id;
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    if (!/^fnr?-\d+(-\d+)?$/.test(id)) return;
    const block = document.getElementById(id)?.closest(BLOCK);
    if (!block) return;
    block.classList.remove('fn-at');
    void block.offsetWidth;
    block.classList.add('fn-at');
    setTimeout(() => block.classList.remove('fn-at'), 2200);
  };

  // In the capture phase, so that a click that this script cancels reaches no other script as a move in the page.
  document.addEventListener('click', (e) => {
    const a = hit(e);
    if (a && card.contains(a)) { e.preventDefault(); show(a, owner ?? a); return; }
    const link = e.target.closest?.('a.fn, a.fn-back');
    // A finger has no hover: the first tap shows the card, and a tap on the same mark closes it. Keys and a mouse go to the line.
    if (inText(a) && e.detail > 0 && lastPointer !== 'mouse') {
      e.preventDefault();
      if (owner === a && !card.hidden) hide();
      else { hide(); owner = a; pinned = true; show(a); }
      return;
    }
    if (link) setTimeout(() => flash(link.getAttribute('href')), 0);
    if (!card.contains(e.target) || e.target.closest('a')) hide();
  }, true);

  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || card.hidden) return;
    e.stopImmediatePropagation();
    hide();
  }, true);
  // The Tab key can land on a mark that is outside the window. The browser then scrolls to it, and the card goes with it.
  addEventListener('scroll', () => {
    if (card.hidden) return;
    if (owner && performance.now() - focused < 500) place(owner); else hide();
  }, { passive: true });
  // A phone changes the height of its window when its address bar hides or shows. Only a new width closes the card.
  let width = innerWidth;
  addEventListener('resize', () => {
    if (card.hidden) return;
    if (innerWidth !== width || !owner) hide(); else place(owner);
    width = innerWidth;
  });
  addEventListener('hashchange', () => flash());
  flash();
}
