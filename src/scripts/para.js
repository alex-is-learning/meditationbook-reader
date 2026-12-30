// Paragraph mode: on a wide screen a reader sees one chunk of a section at a time and walks the chunks with the arrow keys.
// On the page of small practices and on a page of list items (data-items) the mode also runs on a phone, with a bar of buttons under the thumb and a swipe.
// The owner's hard rule: the mode never makes a reader miss a part of a section. Each element of Mark's text is a unit, each unit is in one chunk,
// and the mode only adds and removes classes. The one change to the tree is a span around a bare text node, which goes again when the mode ends.
const FLAG = 'mfcstcm_para_v1';
// The one-at-a-time view of a page that has the mode at each width is a switch of that page, for the tab: { path: 1 }.
// A random practice or item, a click on a small practice and each start on a phone set it, and FLAG stays as it was:
// Paragraph mode on each other section is the reader's own choice, by P or the button on a wide screen.
const ONE = 'mfcstcm_one_v1';
const BACK = 'mfcstcm_para_back_v1';
const PLACE = 'mfcstcm_place_v1';
// The page of small practices: one practice is one chunk, and a practice has a key, "aux:" and its address on the page.
const STAR = 'mfcstcm_star_v1';
const ONLY = 'mfcstcm_pstarred_v1';
const PPLACE = 'mfcstcm_pplace_v1';
const DIE = '<svg class="die" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" /><circle cx="5.2" cy="5.2" r="1.15" /><circle cx="10.8" cy="5.2" r="1.15" /><circle cx="8" cy="8" r="1.15" /><circle cx="5.2" cy="10.8" r="1.15" /><circle cx="10.8" cy="10.8" r="1.15" /></svg>';
// Words: a chunk grows to MIN, stops before MAX, and an atom under SHORT never stands alone. A list or quote above SPLIT is cut at its items.
const SHORT = 25, MIN = 60, MAX = 170, SPLIT = 220;
const MEDIA = 'img, svg, table, pre, video, audio, iframe, canvas, figure, object, embed, math';
const BLOCK = 'p, ul, ol, blockquote, pre, table, div, h1, h2, h3, h4, h5, h6, hr, dl, figure, details';
const MARKS = ['pm-off', 'pm-on', 'pm-ctx', 'pm-first'];
const broad = matchMedia('(min-width: 900px)');
const touch = matchMedia('(pointer: coarse)');
const wide = () => broad.matches && !touch.matches;
const root = document.documentElement;
const article = document.querySelector('article.page');
const button = document.querySelector('[data-para]');
const count = (text) => (text.match(/\S+/g) ?? []).length;
const session = (key, value) => { try { if (value === undefined) return sessionStorage.getItem(key); if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value); } catch {} return null; };

if (!article || !button) root.classList.remove('pm');
else {
  const lede = article.querySelector('.lede');
  const end = document.querySelector('nav.end');
  const here = document.querySelector('[data-mark]')?.dataset.mark;
  const small = article.matches('.directory') && !!article.querySelector('.sub[data-p]');
  // A page of list items: one step is one top-level item of a list of the section.
  const listed = root.hasAttribute('data-items');
  const items = new Set(listed ? article.querySelectorAll(':scope > .prose[data-book] > :is(ul, ol) > li') : []);
  const itemOf = (el) => { for (; el && el !== article; el = el.parentElement) if (items.has(el)) return el; return null; };
  // Both have the mode at each width, one thing to a step. On a narrow or touch screen the controls are a bar under the thumb.
  const solo = small || listed;
  const able = () => solo || wide();
  const thumb = () => solo && !wide();
  const one = (yes) => {
    let v = {};
    try { const kept = JSON.parse(session(ONE) ?? '{}'); if (kept && typeof kept === 'object' && !Array.isArray(kept)) v = kept; } catch {}
    if (yes) v[location.pathname] = 1; else delete v[location.pathname];
    session(ONE, Object.keys(v).length ? JSON.stringify(v) : null);
  };
  let on = false, units = [], toggles = new Set(), wraps = [], chunks = [], i = 0, at = 0, hud = null, head = null;
  // A page of list items: the step and the scroll position of the last stop.
  let left = null;

  const leaf = (el, ctx) => {
    const text = el.textContent.trim();
    const words = count(text);
    const media = el.matches(MEDIA) || !!el.querySelector(MEDIA);
    const rule = el.tagName === 'HR';
    const heading = /^H[1-6]$/.test(el.tagName);
    // glue: this unit stays with the one after it (a heading, an empty anchor, a short line that ends with a colon).
    units.push({ el, words, media, rule, ctx, glue: heading || (!rule && !media && (!words || (words <= 80 && /[:：]$/.test(text)))) });
    toggles.add(el);
  };

  const walk = (el, ctx) => {
    const big = count(el.textContent) > SPLIT;
    const kids = [...el.children];
    const bare = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    // A short list of a page of list items is cut too, or its items would share a step.
    const own = listed && el.matches('ul, ol') && el.parentElement.matches('.prose') && el.parentElement.parentElement === article;
    if ((own || (big && el.matches('ul, ol, blockquote, div'))) && kids.length && !bare) {
      toggles.add(el);
      for (const kid of kids) walk(kid, ctx);
      return;
    }
    const blocks = kids.filter((kid) => kid.matches(BLOCK));
    if (big && el.matches('li') && blocks.length) {
      toggles.add(el);
      // The item's own line cannot be hidden apart from the item, so it shows with each chunk of the item: first as text, then as grey context.
      const own = count([...el.childNodes].filter((n) => !blocks.includes(n)).map((n) => n.textContent).join(' '));
      let inner = ctx;
      if (own) { const self = { el, self: true, first: blocks[0], words: own, media: false, rule: false, glue: true, ctx }; units.push(self); inner = [...ctx, self]; }
      for (const block of blocks) walk(block, inner);
      return;
    }
    leaf(el, ctx);
  };

  function collect() {
    units = []; toggles = new Set(); wraps = [];
    if (lede) toggles.add(lede);
    for (const sub of article.querySelectorAll('.sub')) toggles.add(sub);
    for (const book of article.querySelectorAll('[data-book]')) {
      if (!book.matches('.prose')) { leaf(book, []); continue; }
      toggles.add(book);
      for (const node of [...book.childNodes]) {
        if (node.nodeType === 1) walk(node, []);
        else if (node.nodeType === 3 && node.data.trim()) {
          const wrap = document.createElement('span');
          wrap.className = 'pm-wrap';
          node.replaceWith(wrap);
          wrap.append(node);
          wraps.push(wrap);
          leaf(wrap, []);
        }
      }
    }
  }

  const strip = (el) => { el.classList.remove(...MARKS); if (!el.classList.length) el.removeAttribute('class'); };
  const named = (hash = location.hash) => { if (hash.length < 2) return null; try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; } };
  const bottomOf = (u, r) => (u.self && u.first.getClientRects().length ? u.first.getBoundingClientRect().top : r.bottom);

  // Measures every unit with all of them shown, in the layout of the mode, then cuts the section into chunks.
  function build() {
    for (const el of toggles) el.classList.remove(...MARKS);
    root.classList.remove('pm-end');
    const cs = getComputedStyle(article), box = article.getBoundingClientRect();
    const pad = parseFloat(cs.paddingTop) || 0;
    head.style.left = `${box.left + scrollX + parseFloat(cs.paddingLeft)}px`;
    head.style.width = `${box.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)}px`;
    const soft = Math.max(260, innerHeight - pad - 72) * 0.82;
    const y = scrollY;
    const shown = units.filter((u) => {
      const r = u.el.getBoundingClientRect();
      u.top = r.top + y;
      u.bottom = bottomOf(u, r) + y;
      return u.el.getClientRects().length > 0;
    });
    if (small) return buildSmall(shown);
    chunks = listed ? buildItems(shown, soft) : cut(shown, soft);
    if (listed) placeItems();
  }

  // A page of list items has hundreds of steps of a line or two, and "Continue reading" scrolls the normal page to the stored fraction.
  // So the place of each step is measured on the normal page, with the classes of the mode off for that moment (no paint comes between).
  // It is the scroll position that shows the top of the step between the header and the middle of the window, higher up for an earlier step.
  // So each step has its own value, and no value needs a limit at an end of the page. A tall step goes higher, so that its end is in view too.
  function placeItems() {
    const held = ['pm', 'pm-thumb', 'pm-ready'].filter((c) => root.classList.contains(c));
    root.classList.remove(...held);
    const high = (document.querySelector('.bar')?.offsetHeight ?? 0) + 16, low = innerHeight / 2;
    const height = root.scrollHeight, max = Math.max(1, height - innerHeight);
    chunks.forEach((c, k) => {
      const r = (c.item ?? c.units[0].el).getBoundingClientRect();
      const top = r.top + scrollY;
      const shownAt = Math.max(high, Math.min(high + (low - high) * (top / height), innerHeight - r.height - 8));
      // The value 1 means the end panel. In a tall window the last steps come to 1 or more, so each one gets a value of its own under 1.
      c.at = k ? Math.min(1 - (chunks.length - k) * 1e-7, Math.max(0, (top - shownAt) / max)) : 0;
    });
    root.classList.add(...held);
  }

  const group = (us) => ({ units: us, words: us.reduce((sum, u) => sum + u.words, 0), media: us.some((u) => u.media) });

  function cut(shown, soft) {
    const atoms = [];
    let glued = false;
    for (const u of shown) {
      if (glued || (u.rule && atoms.length)) atoms.at(-1).push(u); else atoms.push([u]);
      if (!u.rule) glued = u.glue;
    }
    const join = (a, b) => group([...a.units, ...b.units]);
    const fits = (a, b) => a.words + b.words <= MAX
      && b.units.at(-1).bottom - a.units[0].top + a.units[0].ctx.reduce((sum, c) => sum + c.bottom - c.top, 0) <= soft;
    // Few words and little height: a list of one-word items has few words and still fills the window.
    const tiny = (c) => c.words < SHORT && !c.media && c.units.at(-1).bottom - c.units[0].top < soft * 0.4;
    const out = [];
    const back = (c, force) => { const prev = out.at(-1); if (!prev || !(force || fits(prev, c))) return false; out[out.length - 1] = join(prev, c); return true; };
    let cur = null;
    for (const a of atoms.map(group)) {
      if (!cur) { cur = a; continue; }
      if (cur.words < MIN && fits(cur, a)) { cur = join(cur, a); continue; }
      if (tiny(cur)) { cur = back(cur, false) ? a : join(cur, a); continue; }
      if (!(cur.words < MIN && back(cur, false))) out.push(cur);
      cur = a;
    }
    if (cur && !(cur.words < MIN && back(cur, tiny(cur)))) out.push(cur);
    return out;
  }

  // A page of list items: the text before the first item by the rules above, then each top-level item whole, however short.
  // A later run of other text has those rules too. A heading, a line that ends with a colon or a very short run goes with the item after it,
  // or at the end of the section with the item before it.
  function buildItems(shown, soft) {
    const runs = [];
    for (const u of shown) {
      const li = itemOf(u.el);
      if (runs.length && runs.at(-1).li === li) runs.at(-1).units.push(u); else runs.push({ li, units: [u] });
    }
    const out = [];
    let carry = [];
    const short = (us) => { const g = group(us); return g.words < SHORT && !g.media; };
    runs.forEach(({ li, units: us }, n) => {
      if (li) { out.push({ ...group([...carry, ...us]), item: li }); carry = []; return; }
      if (!n) { out.push(...cut(us, soft)); return; }
      if (n === runs.length - 1) { if (short(us)) out.at(-1).units.push(...us); else out.push(...cut(us, soft)); return; }
      let k = us.length;
      while (k && us[k - 1].glue) k--;
      if (short(us.slice(0, k))) k = 0;
      carry = us.slice(k);
      out.push(...cut(us.slice(0, k), soft));
    });
    return out;
  }

  // The page of small practices: the text before the first practice, then each practice whole, however short.
  function buildSmall(shown) {
    const by = new Map();
    for (const u of shown) {
      const el = u.el.closest('.sub');
      if (!by.has(el)) by.set(el, []);
      by.get(el).push(u);
    }
    chunks = [...by].map(([el, us]) => ({ units: us, words: us.reduce((sum, u) => sum + u.words, 0), key: el?.dataset.p ?? null }));
  }

  const starred = () => { try { const v = JSON.parse(localStorage.getItem(STAR))?.star; return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const starredChunks = () => { const s = starred(); return chunks.flatMap((c, k) => (c.key && Object.hasOwn(s, c.key) ? [k] : [])); };
  // The starred chunks while "Starred only" is on, or null. With no star left the walk is the normal one.
  const walkOnly = () => { if (!small || !session(ONLY)) return null; const list = starredChunks(); return list.length ? list : null; };
  const stored = () => { let key = null; try { key = localStorage.getItem(PPLACE); } catch {} const k = key ? chunks.findIndex((c) => c.key === key) : -1; return k < 0 ? null : k; };

  function keepPlace() {
    const key = chunks[i]?.key;
    // A browser limits how often the address changes, and Safari throws.
    try { history.replaceState(history.state, '', `${location.pathname}${location.search}${key ? `#${key.slice(4)}` : ''}`); } catch {}
    try { if (key) localStorage.setItem(PPLACE, key); else if (i === 0) localStorage.removeItem(PPLACE); } catch {}
  }

  // lay() moves some controls between the corner bar and the title row, so a control is found in both.
  const ui = (sel) => hud.querySelector(sel) ?? head.querySelector(sel);

  function paintBar() {
    if (!hud) return;
    const list = walkOnly(), key = chunks[i]?.key;
    const group = ui('.pm-practice');
    if (group && listed) group.hidden = thumb();
    else if (group) {
      group.hidden = !key;
      if (key) {
        const tick = group.querySelector('[data-id]'), star = group.querySelector('[data-star]');
        if (tick.dataset.id !== key) { tick.dataset.id = key; star.dataset.star = key; document.dispatchEvent(new Event('mf:paint')); }
        const only = group.querySelector('[data-para-only]');
        only.hidden = !starredChunks().length;
        only.setAttribute('aria-pressed', !!list);
      }
    }
    const count = !chunks[i] ? '' : list ? `${list.filter((k) => k <= i).length} / ${list.length} ★` : `${i + 1} / ${chunks.length}`;
    ui('[data-para-count]').textContent = count;
    // Under the thumb an arrow never opens another section, so it is off at each end.
    ui('[data-para-prev]').disabled = thumb() && i === 0;
    ui('[data-para-next]').disabled = thumb() && i >= chunks.length;
  }

  // Under the thumb: "Tried" and "Star" are one row of the bar, and "Random" stands between the two arrows.
  // The counter and the close button go to the top corner, where a thumb does not hit them by accident.
  function lay() {
    if (!solo) return;
    const t = thumb(), group = ui('.pm-practice'), dice = ui('[data-para-random]'), count = ui('[data-para-count]'), off = ui('[data-para-off]');
    root.classList.toggle('pm-thumb', t);
    if (t) { if (small) hud.prepend(group); hud.querySelector('[data-para-next]').before(dice); head.append(count, off); off.setAttribute('aria-label', 'Close'); }
    else { head.append(group); group.insertBefore(dice, group.querySelector('[data-para-only]')); hud.querySelector('[data-para-next]').before(count); hud.append(off); off.removeAttribute('aria-label'); }
  }

  // A random practice or list item, never the one on the screen.
  function randomStep() {
    const pool = (walkOnly() ?? chunks.flatMap((c, k) => (c.key || c.item ? [k] : []))).filter((k) => k !== i);
    if (pool.length) show(pool[Math.floor(Math.random() * pool.length)]);
  }

  function toggleOnly() {
    session(ONLY, session(ONLY) ? null : '1');
    const list = walkOnly();
    if (list && !list.includes(i)) show(list.find((k) => k > i) ?? list[0]); else paintBar();
  }

  const after = () => { const list = walkOnly(); return list ? list.find((k) => k > i) ?? chunks.length : i + 1; };
  const before = () => { const list = walkOnly(); return list ? list.findLast((k) => k < i) ?? 0 : i - 1; };

  const chunkOf = (unit) => Math.max(0, chunks.findIndex((c) => c.units.includes(unit)));
  const chunkOfEl = (el) => { const u = el && units.find((x) => x.el === el || x.el.contains(el) || el.contains(x.el)); return u ? chunkOf(u) : null; };
  const span = () => (chunks.length ? Math.max(1, chunks.at(-1).units.at(-1).bottom - chunks[0].units[0].top) : 1);
  // A reload keeps the reader's chunk: app.js keeps the stored place of this section and sets 0 for a new one.
  const placed = () => { try { const p = JSON.parse(localStorage.getItem(PLACE)); return p?.id === here && p.at > 0 ? p.at : 0; } catch { return 0; } };
  // On a page of list items the steps are too close for a margin, so there the nearest value is the step, and 1 is the end.
  const nearest = (frac) => (frac >= 1 ? chunks.length : chunks.reduce((best, c, k) => (Math.abs(c.at - frac) < Math.abs(chunks[best].at - frac) ? k : best), 0));
  const byFrac = (frac) => (listed ? nearest(frac) : Math.max(0, chunks.findLastIndex((c, k) => fracOf(k) <= frac + 0.001)));
  const fracOf = (k) => (k >= chunks.length ? 1 : listed ? chunks[k].at : (chunks[k].units[0].top - chunks[0].units[0].top) / span());

  function show(k) {
    i = Math.max(0, Math.min(chunks.length, k));
    const chunk = chunks[i];
    const now = new Set(chunk?.units ?? []);
    const live = new Set();
    for (const u of now) for (let el = u.el; el && el !== article; el = el.parentElement) live.add(el);
    if (lede && chunk?.units.some((u) => u.el.tagName === 'H1')) live.add(lede);
    for (const el of toggles) { el.classList.remove('pm-on', 'pm-ctx', 'pm-first'); el.classList.toggle('pm-off', !live.has(el)); }
    for (const u of now) {
      const grey = u.ctx.filter((c) => !now.has(c));
      for (const c of grey) c.el.classList.add('pm-ctx');
      if (grey.length) u.el.classList.add('pm-on');
    }
    if (chunk) for (let el = chunk.units[0].el; el && el !== article; el = el.parentElement) el.classList.add('pm-first');
    root.classList.toggle('pm-end', i === chunks.length);
    if (small && !starredChunks().length) session(ONLY, null);
    paintBar();
    head.hidden = i === 0 && !thumb();
    scrollTo(0, 0);
    at = fracOf(i);
    if (here) try { localStorage.setItem(PLACE, JSON.stringify({ id: here, at, time: new Date().toISOString() })); } catch {}
    if (small) keepPlace();
  }

  function rebuild() {
    const keep = chunks[i]?.units[0];
    build();
    show(keep ? chunkOf(keep) : chunks.length);
  }

  // `own`: the start is the page's own view (a random practice or item), not the reader's choice of Paragraph mode for the tab.
  function start(auto = false, own = false) {
    if (on || !able()) { if (!on) root.classList.remove('pm'); return; }
    // With no scroll since the last stop, a new start is on the same step: the rule below can find the item above it.
    const again = !auto && left && Math.abs(scrollY - left.y) < 2 ? left.k : null;
    collect();
    // The reader's eyes are below the top edge: a paragraph with only its last lines under the header is behind them.
    const bar = document.querySelector('.bar')?.offsetHeight ?? 0;
    // A list item is a line or two, so there the first one below the header is the one to show.
    let top = bar + (scrollY > 0 && !listed ? innerHeight * 0.25 : 8), linked = null;
    if (small && !auto) {
      // A practice is a few lines, so a quarter of the window is two practices on. The first practice under the filter box is the one to show,
      // and the practice in the address wins while a part of it is on the screen: a link puts its name at the top edge, behind that box.
      const box = article.querySelector('.filter')?.getBoundingClientRect();
      if (box && box.top <= bar + 1) top = box.bottom + 12;
      const sub = named()?.closest('.sub[data-p]'), r = sub?.getBoundingClientRect();
      if (r && r.height > 0 && r.bottom > 0 && r.top < innerHeight) linked = sub;
    }
    // A folded part keeps a place in the layout for the browser's search, and its units report positions there. The reader does not see them.
    const seen = auto ? null : units.find((u) => { if (window.mfFold?.hides(u.el)) return false; const r = u.el.getBoundingClientRect(); return r.height + r.width > 0 && bottomOf(u, r) > top; });
    on = true;
    if (!auto) { if (solo && (own || !wide())) one(true); else session(FLAG, '1'); }
    root.classList.add('pm');
    // The mode shows each part, also one that the reader folded on the normal page.
    window.mfFold?.sync();
    hud = document.createElement('div');
    hud.className = 'pm-hud';
    hud.innerHTML = '<button type="button" data-para-prev aria-label="Previous">←</button><span data-para-count></span><button type="button" data-para-next aria-label="Next">→</button><button type="button" data-para-off>Esc</button>';
    hud.querySelector('[data-para-prev]').addEventListener('click', () => prev());
    hud.querySelector('[data-para-next]').addEventListener('click', () => next());
    // A mouse click leaves the focus where it was, so Space still goes on after a click on the left arrow.
    hud.addEventListener('mousedown', (e) => { if (e.target.closest('button:not([data-para-off])')) e.preventDefault(); });
    hud.querySelector('[data-para-off]').addEventListener('click', stop);
    // From the second chunk on the title is out of view, so a small copy of it stays above the text.
    head = document.createElement('div');
    head.className = 'pm-head';
    head.append(document.createElement('span'));
    head.firstChild.textContent = (article.querySelector('h1')?.textContent ?? '').replace(/\s+/g, ' ').trim();
    // The controls of one practice or list item stand beside the title, so they never cover text.
    if (solo) {
      const random = `<button type="button" data-para-random${small ? ' aria-label="Random practice"' : ''}>${DIE}Random</button>`;
      head.insertAdjacentHTML('beforeend', small
        ? `<span class="pm-practice" hidden><span data-id=""><button type="button" class="tick">Tried</button></span><button type="button" data-star="">☆ Star</button>${random}<button type="button" data-para-only aria-pressed="false">Starred only</button></span>`
        : `<span class="pm-practice">${random}</span>`);
      head.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
      head.querySelector('[data-para-random]').addEventListener('click', randomStep);
    }
    if (small) {
      head.querySelector('[data-para-only]').addEventListener('click', toggleOnly);
      // app.js toggles the star after this element has had the click.
      head.querySelector('[data-star]').addEventListener('click', () => setTimeout(paintBar));
    }
    document.body.append(head, hud);
    lay();
    build();
    let k = again ?? (linked && chunkOfEl(linked)) ?? (seen ? chunkOf(seen) : 0);
    const want = auto && listed && !session(BACK) && location.hash.length < 2 ? placed() : null;
    const kept = auto && small ? stored() : null;
    if (auto) {
      if (session(BACK)) k = chunks.length - 1;
      else if (location.hash.length > 1) k = chunkOfEl(named()) ?? 0;
      else k = kept ?? byFrac(placed());
    }
    session(BACK, null);
    show(k);
    root.classList.add('pm-ready');
    // A font that arrives late changes the heights, so the chunks are cut again around the same first unit.
    if (document.fonts.status !== 'loaded') document.fonts.ready.then(() => {
      if (!on) return;
      const still = i === k;
      rebuild();
      // The stored place was read with the heights of the other font.
      if (still && want !== null) show(byFrac(want));
    });
  }

  function stop() {
    if (!on) return;
    const was = i;
    const target = i >= chunks.length ? end : i > 0 ? chunks[i].units[0].el : null;
    on = false;
    session(FLAG, null);
    if (solo) one(false);
    for (const el of toggles) strip(el);
    root.classList.remove('pm', 'pm-end', 'pm-ready', 'pm-thumb');
    if (!root.classList.length) root.removeAttribute('class');
    window.mfFold?.sync(target);
    hud.remove();
    head.remove();
    hud = null;
    head = null;
    scrollTo(0, target ? Math.max(0, target.getBoundingClientRect().top + scrollY - (document.querySelector('.bar')?.offsetHeight ?? 0) - 16) : 0);
    for (const wrap of wraps) wrap.replaceWith(...wrap.childNodes);
    units = []; toggles = new Set(); wraps = []; chunks = []; i = 0;
    if (listed) left = { k: was, y: scrollY };
  }

  // The previous section opens at its last chunk only when it opens in the mode: with Paragraph mode on for the tab, not in the page's own view.
  const leave = (link, back) => { if (!link || thumb()) return; if (back && session(FLAG) === '1') session(BACK, '1'); location.href = link.href; };
  // Under the thumb the bar covers the foot of the window, and a phone can scroll a page that is as tall as the window.
  // So the test there is the text of the chunk: its last line against the top of the bar, and its first line against the top of the window.
  const edge = () => hud.getBoundingClientRect().top;
  const rects = () => chunks[i].units.map((u) => u.el.getBoundingClientRect()).filter((r) => r.height > 0);
  const more = () => (thumb()
    ? Math.max(0, ...rects().map((r) => r.bottom)) > edge() && root.scrollHeight - scrollY - innerHeight > 1
    : root.scrollHeight - scrollY - innerHeight > 12);
  const above = () => (thumb() ? Math.min(0, ...rects().map((r) => r.top)) < 0 : scrollY > 12);
  const step = () => (thumb() ? edge() : innerHeight) * 0.8;
  // A chunk that is taller than the window scrolls first, so its lower part is never skipped.
  const next = () => { if (i < chunks.length && more()) scrollBy(0, step()); else if (i < chunks.length) show(after()); else leave(document.querySelector('.end .next'), false); };
  const prev = () => { if (i < chunks.length && above()) scrollBy(0, -step()); else if (i > 0) show(before()); else leave(document.querySelector('.end .prev'), true); };

  // In the capture phase, so that this runs before the arrow keys of app.js, which leave a prevented key alone.
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('input, textarea, select, [contenteditable]')) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'p') { e.preventDefault(); if (on) stop(); else start(); return; }
    if (!on) return;
    if (solo && key === 'r') { e.preventDefault(); e.stopPropagation(); randomStep(); return; }
    if (small && (key === 's' || key === 't') && chunks[i]?.key) {
      e.preventDefault();
      if (!e.repeat) ui(key === 's' ? '[data-star]' : '.tick').click();
      return;
    }
    if (key === ' ' && t?.closest('button, a, summary')) return;
    const move = { ArrowRight: next, PageDown: next, ArrowLeft: prev, PageUp: prev, Escape: stop, ' ': e.shiftKey ? prev : next }[key];
    if (!move || (e.shiftKey && key !== ' ')) return;
    e.preventDefault();
    move();
  }, true);

  // Under the thumb a swipe does what an arrow does. It starts away from the two edges of the screen, which belong to the browser's own Back and Forward,
  // and it is not a swipe while text is selected or inside a block that scrolls sideways.
  let from = null;
  addEventListener('touchstart', (e) => {
    const t = e.touches.length === 1 ? e.touches[0] : null;
    const own = t && t.clientX > 24 && t.clientX < innerWidth - 24 && !(e.target instanceof Element && e.target.closest('pre, table, input, textarea, select'));
    from = own ? { x: t.clientX, y: t.clientY, time: e.timeStamp } : null;
  }, { passive: true });
  addEventListener('touchend', (e) => {
    const was = from, t = e.changedTouches[0];
    from = null;
    if (!was || !on || !thumb() || e.touches.length || String(getSelection() ?? '')) return;
    const dx = t.clientX - was.x, dy = t.clientY - was.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < 2 * Math.abs(dy) || e.timeStamp - was.time > 700) return;
    if (dx < 0) next(); else prev();
  }, { passive: true });

  // A click leaves the focus on the button, and Space on a focused button is a click, so the first Space would end the mode.
  button.addEventListener('click', () => { button.blur(); if (on) stop(); else start(); });
  // The random button in the first line of a page that has the mode at each width.
  const dice = article.querySelector('[data-practice-random], [data-item-random]');
  dice?.addEventListener('click', () => { dice.blur(); start(false, true); randomStep(); });
  const toTarget = (hash) => {
    if (!on || hash.length < 2) return;
    const target = named(hash);
    const k = chunkOfEl(target);
    if (k === null) return;
    show(k);
    if (target.getBoundingClientRect().bottom > innerHeight) target.scrollIntoView({ block: 'center' });
  };
  addEventListener('hashchange', () => toTarget(location.hash));
  // A second click on the same link changes no address, so no hashchange comes.
  article.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a && !e.defaultPrevented) toTarget(a.getAttribute('href')); });
  addEventListener('storage', (e) => { if (on && small && e.key === STAR) paintBar(); });
  let resized = null, width = innerWidth;
  addEventListener('resize', () => {
    // A phone changes the height of its window each time its address bar hides or shows, and a new cut puts the page at its top again.
    // A practice or list item is one chunk at each height, so on those pages only a new width needs a new cut.
    if (solo && innerWidth === width) return;
    width = innerWidth;
    clearTimeout(resized);
    resized = setTimeout(() => { if (on) rebuild(); }, 150);
  });
  const onMedia = () => { if (!on) return; if (!able()) stop(); else if (solo) { lay(); rebuild(); } };
  broad.addEventListener('change', onMedia);
  touch.addEventListener('change', onMedia);

  // at: the reader's place for "Continue reading", which app.js asks for while the mode is on. seek: app.js sends the stored place here.
  window.mfPara = {
    get on() { return on; }, get n() { return chunks.length; }, get i() { return i; }, get at() { return at; }, get key() { return on ? chunks[i]?.key ?? null : null; },
    go(k) { if (!on) start(false, solo); if (on) show(k); },
    seek(frac) { if (on) show((small ? stored() : null) ?? byFrac(frac)); },
    stop,
  };

  if (root.classList.contains('pm')) start(true);
  // A page that opens as a normal page uses no last chunk, and the next page that starts in the mode must not get it.
  if (!on) session(BACK, null);
}
