// Folds: a reader folds the text below a heading of a section page. Each part is open until the reader folds it.
// The build marks each line that can fold (data-fold is its level, data-fk its key). This script adds the button and hides the range.
// Only a click on a button changes what is stored. A link, a search in the page or Paragraph mode opens a fold for this view only.
const STORE = 'mfcstcm_fold_v1';
// app.js leaves the words of a search here when a reader opens a hit: { at: the address of the page, q: the words }. It is read once.
const FOUND = 'mfcstcm_found_v1';
// hidden="until-found" lets the browser's own find-in-page look in folded text. A table or an inline element keeps its content on the screen with it.
const FINDABLE = new Set(['P', 'UL', 'OL', 'BLOCKQUOTE', 'DIV', 'PRE', 'DL', 'H2', 'H3', 'H4', 'H5', 'H6']);
const root = document.documentElement;
const article = document.querySelector('article.page');
const section = document.querySelector('[data-mark]')?.dataset.mark;
const lines = article && section ? [...article.querySelectorAll('.prose[data-book] > [data-fold][data-fk], .sub > h2[data-fold][data-fk]')] : [];
let sought = [];
try {
  const found = JSON.parse(sessionStorage.getItem(FOUND));
  sessionStorage.removeItem(FOUND);
  // The start of each word, as the search of app.js takes it.
  if (found?.at === location.pathname) sought = String(found.q).toLowerCase().split(/\s+/).filter((w) => w.length > 2).map((w) => w.slice(0, Math.max(4, Math.ceil(w.length * 0.7))));
} catch {}

if (lines.length) {
  const until = 'onbeforematch' in HTMLElement.prototype;
  const level = (el) => Number(el.dataset.fold);
  const folds = new Map();
  for (const line of lines) {
    const inText = line.parentElement.matches('.prose');
    const els = [];
    let end = '';
    for (let el = line.nextElementSibling; el; el = el.nextElementSibling) {
      if (inText && el.dataset.fk && level(el) <= level(line)) { end = el.dataset.fk; break; }
      els.push(el);
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fd';
    button.setAttribute('data-hl-ui', '');
    button.setAttribute('aria-label', line.textContent.replace(/\s+/g, ' ').trim());
    line.prepend(button);
    folds.set(line.dataset.fk, { line, els, end, button });
  }
  const ranged = new Set([...folds.values()].flatMap((f) => f.els));

  const read = () => { try { const v = JSON.parse(localStorage.getItem(STORE)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  const stored = () => { const all = read(), mine = Object.hasOwn(all, section) ? all[section] : null; return new Set(mine && typeof mine === 'object' ? Object.keys(mine).filter((k) => folds.has(k)) : []); };
  let shut = stored();
  // Opened for this view by a link, a search in the page or Paragraph mode. The stored fold stays.
  const peek = new Set();
  let printing = false;
  const paused = () => printing || root.classList.contains('pm');
  const folded = (key) => shut.has(key) && !peek.has(key);

  function save() {
    const all = read();
    if (shut.size) all[section] = Object.fromEntries([...shut].map((k) => [k, folds.get(k).end])); else delete all[section];
    try { if (Object.keys(all).length) localStorage.setItem(STORE, JSON.stringify(all)); else localStorage.removeItem(STORE); } catch {}
  }

  function paint() {
    const off = new Set();
    if (!paused()) for (const [key, f] of folds) if (folded(key)) for (const el of f.els) off.add(el);
    for (const el of ranged) {
      const on = off.has(el);
      if (on === el.classList.contains('fd-off')) continue;
      el.classList.toggle('fd-off', on);
      if (on && until && FINDABLE.has(el.tagName)) el.setAttribute('hidden', 'until-found');
      if (!on) { el.removeAttribute('hidden'); if (!el.classList.length) el.removeAttribute('class'); }
    }
    for (const [key, f] of folds) {
      f.line.classList.toggle('fd-shut', folded(key) && !paused());
      if (!f.line.classList.length) f.line.removeAttribute('class');
      f.button.setAttribute('aria-expanded', String(!folded(key)));
    }
  }

  function set(key, close) {
    if (!folds.has(key)) return;
    peek.delete(key);
    if (close) shut.add(key); else shut.delete(key);
    save();
    paint();
  }

  function reveal(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || !article.contains(el)) return false;
    let opened = false;
    for (const [key, f] of folds) if (folded(key) && f.els.some((x) => x.contains(el))) { peek.add(key); opened = true; }
    if (opened) paint();
    return opened;
  }

  for (const [key, f] of folds) {
    f.button.addEventListener('click', (e) => {
      // A revealed line is folded in the store, so the click folds it on the screen again.
      if (peek.has(key)) { peek.delete(key); paint(); } else set(key, !shut.has(key));
      // A mouse click leaves the focus on the button, and Space on a focused button is a click. Space must scroll the page.
      if (e.detail > 0) f.button.blur();
    });
  }

  const named = (hash) => { if (!hash || hash.length < 2) return null; try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; } };
  const toHash = () => { const el = named(location.hash); if (el && reveal(el) && !paused()) el.scrollIntoView(); };
  addEventListener('hashchange', toHash);
  // The last listener of a click, and still before the browser goes to the target. A click that another script cancelled goes nowhere
  // (a tap on a footnote mark only shows its card), so it opens no fold.
  addEventListener('click', (e) => { const a = !e.defaultPrevented && e.target instanceof Element ? e.target.closest('a[href^="#"]') : null; if (a) reveal(named(a.getAttribute('href'))); });
  article.addEventListener('beforematch', (e) => reveal(e.target));
  addEventListener('beforeprint', () => { printing = true; paint(); });
  addEventListener('afterprint', () => { printing = false; paint(); });
  addEventListener('storage', (e) => { if (e.key === STORE) { shut = stored(); paint(); } });

  // sync: para.js calls it when Paragraph mode starts and ends. `target` is the element that the reader was on when the mode ended.
  window.mfFold = {
    closed: () => [...folds.keys()].filter(folded),
    set: (key, close) => set(key, !!close),
    reveal,
    hides: (el) => !!el.closest('.fd-off'),
    sync(target) { if (target) reveal(target); paint(); },
  };

  // A reader who comes from the site's search finds a folded part open when it holds a word of the search.
  if (sought.length) for (const [key, f] of folds) if (folded(key) && f.els.some((el) => { const t = el.textContent.toLowerCase(); return sought.some((w) => t.includes(w)); })) peek.add(key);
  paint();
  document.getElementById('fd-pre')?.remove();
  toHash();
} else {
  document.getElementById('fd-pre')?.remove();
}
