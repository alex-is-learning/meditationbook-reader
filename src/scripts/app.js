import { CODE, merge, okId, showCode, tidyCode } from '../../lib/merge.js';
import { onHl } from './hl-store.js';
import { hlChanged, hlIn, hlOut, hlSentClear } from './hl-sync.js';

const KEY = 'mfcstcm_read_v1';
// The sync code of this browser, and the time of each un-tick, so that an un-tick reaches the other devices.
const LINK = 'mfcstcm_sync_v1';
// Where the reader is, and how the reader likes the text. Both are for this device only and are not part of the sync record.
const PLACE = 'mfcstcm_place_v1';
const LOOK = 'mfcstcm_look_v1';
// Starred sections: { star: { id: time }, unstar: { id: time } }. It goes with the sync code like the ticks.
const STAR = 'mfcstcm_star_v1';
const RESUME = 'mfcstcm_resume';
// The lens (all, tour, done, unread) is one choice for this tab, in sessionStorage: the home page and each volume page open with it.
const LENS = 'mfcstcm_lens_v1';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// /practices/ keeps its filters and the row that the reader opened last, for this tab, so that a link back shows the same list at the same row.
// { show, len, tag, name, at, from }: `at` is the key of that row, and `from` is the page that asked for a random practice.
const PPAGE = 'mfcstcm_ppage_v1';
const ROW = 'row-';
const ppage = $('[data-practices]');
let ppReady = false;

const plainObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const decode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };

// ---------- read state ----------

const load = () => {
  try { return plainObj(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { return {}; }
};
const link = () => {
  try {
    const v = plainObj(JSON.parse(localStorage.getItem(LINK) ?? '{}'));
    return { ...v, unread: plainObj(v.unread) };
  } catch { return { unread: {} }; }
};
const setLink = (v) => localStorage.setItem(LINK, JSON.stringify(v));
const stars = () => {
  try {
    const v = plainObj(JSON.parse(localStorage.getItem(STAR) ?? '{}'));
    return { star: plainObj(v.star), unstar: plainObj(v.unstar) };
  } catch { return { star: {}, unstar: {} }; }
};
// The ids of a shared list, from the address. Only ids that match a row on the page count, and nothing from the link goes into the page.
function sharedIds(kept) {
  const m = /^#list=(.*)$/.exec(location.hash);
  if (!m) return null;
  const rows = new Set($$('.row', kept).map((r) => r.dataset.id));
  const ids = new Set();
  for (const part of m[1].split(',')) {
    let id;
    try { id = decodeURIComponent(part); } catch { continue; }
    if (okId(id) && rows.has(id)) ids.add(id);
  }
  return ids.size ? ids : null;
}
const toggleStar = (id) => {
  const v = stars(), now = new Date().toISOString();
  if (v.star[id]) { delete v.star[id]; v.unstar[id] = now; }
  else { v.star[id] = now; delete v.unstar[id]; }
  localStorage.setItem(STAR, JSON.stringify(v));
  paint();
  soon();
};
const save = (state) => { localStorage.setItem(KEY, JSON.stringify(state)); paint(); soon(); };
const toggle = (id) => {
  const state = load(), now = new Date().toISOString(), l = link();
  if (state[id]) { delete state[id]; l.unread[id] = now; }
  else { state[id] = { readAt: now }; delete l.unread[id]; }
  setLink(l);
  save(state);
};

function paint() {
  const state = load(), starred = stars().star;
  for (const el of $$('[data-id]')) {
    const on = !!state[el.dataset.id], marked = !!starred[el.dataset.id];
    el.classList.toggle('is-read', on);
    el.classList.toggle('is-starred', marked);
    $('.tick', el)?.setAttribute('aria-pressed', on);
    $('.star', el)?.setAttribute('aria-pressed', marked);
  }
  for (const b of $$('[data-star]')) {
    const on = !!starred[b.dataset.star];
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? '★ Starred' : '☆ Star';
  }
  const starCount = Object.keys(starred).length;
  document.documentElement.toggleAttribute('data-starred', starCount > 0);
  for (const el of $$('[data-star-total]')) el.textContent = starCount;
  const kept = $('[data-starred-list]');
  if (kept) {
    const ids = sharedIds(kept);
    kept.toggleAttribute('data-shared', !!ids);
    for (const r of $$('.row', kept)) r.classList.toggle('in-list', !!ids?.has(r.dataset.id));
    $('h1', kept).textContent = ids ? 'A list someone sent you' : 'Starred';
    $('[data-share-add]', kept).hidden = !ids;
    $('[data-share-copy]', kept).hidden = !!ids || starCount === 0;
    $('.none-yet', kept).hidden = !!ids || $$('.row.is-starred', kept).length > 0;
    if (ids) $('[data-share-said]', kept).textContent = '';
  }
  for (const b of $$('[data-mark]')) {
    const on = !!state[b.dataset.mark];
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? '✓ Read' : 'Mark as read';
  }
  // A tick on a small practice ("aux:…") is not a read section.
  for (const el of $$('[data-read-total]')) el.textContent = Object.keys(state).filter((id) => !id.startsWith('aux:')).length;
  for (const vol of $$('.vol[data-vol]')) {
    const n = $$('.strip .is-read:not([data-part])', vol).length;
    vol.classList.toggle('begun', n > 0);
    countInto($('.count', vol), n);
  }
  for (const el of $$('[data-count]')) countInto(el, el.dataset.count.split(' ').filter((id) => state[id]).length);
  filterRows();
  resume();
}
function countInto(el, n) {
  el.dataset.plain ??= el.textContent;
  el.textContent = n ? `${n} of ${el.dataset.total} read` : el.dataset.plain;
}

document.addEventListener('click', (e) => {
  const tick = e.target.closest?.('.tick');
  if (tick) { toggle(tick.closest('[data-id]').dataset.id); return; }
  const mark = e.target.closest?.('[data-mark]');
  if (mark) { toggle(mark.dataset.mark); return; }
  const star = e.target.closest?.('.star');
  if (star) { toggleStar(star.closest('[data-id]').dataset.id); return; }
  const starBtn = e.target.closest?.('[data-star]');
  if (starBtn) toggleStar(starBtn.dataset.star);
  const practice = e.target.closest?.('a[data-practice]');
  if (practice && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) onePerScreen();
  const opened = ppage && e.target.closest?.('.row > a');
  if (opened) ppKeep({ at: opened.closest('.row').dataset.id });
  if (e.target.closest?.('[data-random-practice]')) ppRoll(false);
  if (e.target.closest?.('a[data-roll]')) ppKeep({ from: location.pathname });
  // On the page of the small practices a link to /practices/ shows the row of the practice on the screen (in the one-at-a-time mode) or in the address.
  const toPp = e.target.closest?.('a[data-back], a[data-pp]');
  if (toPp && $('article.directory .sub[data-p]')) {
    const named = `aux:${decode(location.hash.slice(1))}`;
    const key = (window.mfPara?.on && window.mfPara.key) || ($(`.sub[data-p="${CSS.escape(named)}"]`) ? named : '');
    if (key) toPp.hash = ROW + key;
  }
});
function ppState() {
  try { return plainObj(JSON.parse(sessionStorage.getItem(PPAGE) ?? '{}')); } catch { return {}; }
}
function ppKeep(patch) {
  try { sessionStorage.setItem(PPAGE, JSON.stringify({ ...ppState(), ...patch })); } catch {}
}
// "Random practice": each row that the filters show has the same chance. A section row opens its section, and a small practice opens alone on the screen.
// With `replace` a section page asked, through /practices/#random: that page is never the pick, and it stays the page before the new one, so Back returns to it.
function ppRoll(replace) {
  let shown = $$('.row:not([hidden]) > a', ppage);
  if (replace) {
    let from = ppState().from;
    if (typeof from !== 'string') try { const u = new URL(document.referrer); from = u.origin === location.origin ? u.pathname : ''; } catch { from = ''; }
    ppKeep({ from: undefined });
    shown = shown.filter((a) => a.matches('[data-practice]') || a.pathname !== from);
  }
  if (!shown.length) return false;
  const pick = shown[Math.floor(Math.random() * shown.length)];
  ppKeep({ at: pick.closest('.row').dataset.id });
  if (pick.matches('[data-practice]')) onePerScreen();
  if (replace) location.replace(pick.href); else location.href = pick.href;
  return true;
}
// The page shows the filters of this tab, and then the row of the link (#row- and its key) or, with no row in the address, the row that the reader opened last.
function ppArrive() {
  const s = ppState(), bar = $('.filters', ppage);
  for (const b of [$$('[data-show]', bar).find((x) => x.dataset.show === s.show), $$('[data-len]', bar).find((x) => x.dataset.len === s.len)]) if (b) choose(b);
  const tag = $('select[data-tag]', bar);
  if (typeof s.tag === 'string' && $$('option', tag).some((o) => o.value === s.tag)) tag.value = s.tag;
  if (typeof s.name === 'string') $('[data-name]', bar).value = s.name.slice(0, 80);
  ppReady = true;
  filterRows();
  const hash = decode(location.hash.slice(1));
  if (hash === 'random') {
    if (ppRoll(true)) return;
    history.replaceState(history.state, '', location.pathname);
  }
  document.documentElement.classList.remove('pp-roll');
  ppShow(s.at);
  addEventListener('hashchange', () => ppShow());
}
// The row of the address (#row- and its key) or, with no row in the address, the row `last`: it gets the mark and goes to the middle of the window.
function ppShow(last) {
  const hash = decode(location.hash.slice(1));
  const id = hash.startsWith(ROW) ? hash.slice(ROW.length) : hash ? '' : last;
  const row = typeof id === 'string' && id ? document.getElementById(ROW + id) : null;
  $('.row.at', ppage)?.classList.remove('at');
  if (!row?.matches('.row')) return;
  // The filters win: a row that they hide stays hidden, and the page then shows the next row that they leave, with no mark.
  const rows = $$('.row', ppage), k = rows.indexOf(row);
  const to = row.hidden ? rows.slice(k).find((r) => !r.hidden) ?? rows.slice(0, k).reverse().find((r) => !r.hidden) : row;
  if (!to) return;
  if (to === row) row.classList.add('at');
  // A late font changes where a line breaks, so the row goes to the middle again, unless the reader moved the page first.
  const centre = () => to.scrollIntoView({ block: 'center' });
  let moved = false;
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  centre();
  document.fonts?.ready.then(() => { if (!moved) centre(); });
}
// The page of small practices then opens with one practice on the screen, at each width (para.js).
function onePerScreen() {
  try { sessionStorage.setItem('mfcstcm_para_v1', '1'); } catch {}
}
addEventListener('storage', (e) => { if (e.key === KEY || e.key === STAR) paint(); if (e.key === LINK) showSync(); if (e.key === PLACE) resume(); if (e.key === LOOK) mfLook(looks()); });
// A long section continues on the next line of a volume's bar: light every piece of it together.
const library = $('.library');
if (library) {
  let lit = null;
  const light = (id) => {
    if (id === lit) return;
    if (lit) for (const el of $$(`.strip a[data-id="${CSS.escape(lit)}"]`, library)) el.classList.remove('on');
    lit = id;
    if (lit) for (const el of $$(`.strip a[data-id="${CSS.escape(lit)}"]`, library)) el.classList.add('on');
  };
  library.addEventListener('mouseover', (e) => light(e.target.closest?.('.strip a')?.dataset.id ?? null));
  library.addEventListener('mouseleave', () => light(null));
}
addEventListener('pageshow', (e) => { if (e.persisted) { paint(); lensNow(); } });
addEventListener('hashchange', paint);
// A script that changes a `data-id` (the practice on screen in the one-at-a-time mode) asks for a new paint with this event.
document.addEventListener('mf:paint', paint);
$('[data-share-copy]')?.addEventListener('click', async () => {
  const ids = $$('.row.is-starred', $('[data-starred-list]')).map((r) => encodeURIComponent(r.dataset.id));
  try {
    await navigator.clipboard.writeText(`${location.origin}/starred/#list=${ids.join(',')}`);
    $('[data-share-said]').textContent = 'Copied.';
  } catch {}
});
$('[data-share-add]')?.addEventListener('click', () => {
  const v = stars(), now = new Date().toISOString();
  let changed = false;
  for (const r of $$('.row.in-list')) {
    const id = r.dataset.id;
    if (!v.star[id]) { v.star[id] = now; delete v.unstar[id]; changed = true; }
  }
  if (changed) localStorage.setItem(STAR, JSON.stringify(v));
  history.replaceState(null, '', location.pathname + location.search);
  paint();
  if (changed) soon();
});

// ---------- place: where to continue ----------

const place = () => {
  try { const v = JSON.parse(localStorage.getItem(PLACE)); return v && typeof v.id === 'string' ? v : null; } catch { return null; }
};
function resume() {
  const el = $('[data-resume]');
  if (!el) return;
  const secs = $$('.strip a[data-id]:not([data-part])'), state = load();
  const byId = new Map(secs.map((a, k) => [a.dataset.id, k]));
  const at = (id) => byId.get(id) ?? -1;
  let i = at(place()?.id);
  if (i < 0) {
    const newest = Object.entries(state).filter(([id]) => byId.has(id)).sort((a, b) => (b[1]?.readAt ?? '').localeCompare(a[1]?.readAt ?? ''))[0];
    i = newest ? at(newest[0]) : -1;
  }
  const j = i < 0 ? -1 : state[secs[i].dataset.id] ? secs.findIndex((a, k) => k > i && !state[a.dataset.id]) : i;
  el.hidden = j < 0;
  if (j < 0) return;
  const a = secs[j], card = JSON.parse(a.dataset.card);
  el.href = a.href;
  $('b', el).textContent = card.title;
  $$('span', el)[1].textContent = card.meta;
  el.dataset.to = ['draft', 'filler'].find((c) => a.classList.contains(c)) ?? 'done';
  el.toggleAttribute('data-tour', a.hasAttribute('data-tour'));
}
$('[data-resume]')?.addEventListener('click', () => { try { sessionStorage.setItem(RESUME, '1'); } catch {} });

const here = $('[data-mark]')?.dataset.mark;
if (here) {
  const stored = place();
  const frac = () => { if (window.mfPara?.on) return window.mfPara.at; const max = document.documentElement.scrollHeight - innerHeight; return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0; };
  const put = (at) => { try { localStorage.setItem(PLACE, JSON.stringify({ id: here, at, time: new Date().toISOString() })); } catch {} };
  let arrived = false;
  try { arrived = sessionStorage.getItem(RESUME) === '1'; sessionStorage.removeItem(RESUME); } catch {}
  put(stored?.id === here ? stored.at : 0);
  if (arrived && stored?.id === here && stored.at > 0 && !location.hash) {
    document.fonts.ready.then(() => { if (window.mfPara?.on) window.mfPara.seek(stored.at); else scrollTo(0, stored.at * (document.documentElement.scrollHeight - innerHeight)); });
  }
  let wait = null;
  addEventListener('scroll', () => { wait ??= setTimeout(() => { wait = null; put(frac()); }, 400); }, { passive: true });
  addEventListener('pagehide', () => put(frac()));
}

// ---------- radio groups, lens, filters ----------

function choose(button) {
  for (const b of $$('[role=radio]', button.closest('[role=radiogroup]'))) {
    b.setAttribute('aria-checked', b === button);
    b.tabIndex = b === button ? 0 : -1;
  }
  const lens = button.dataset.lens, front = $('.front');
  if (lens) try { sessionStorage.setItem(LENS, lens); } catch {}
  if (lens && front) {
    front.dataset.lensNow = lens;
    $('.lens-note').innerHTML = '';
    const note = lens === 'unread' ? `${$$('.strip a:not(.is-read):not([data-part])').length} sections` : button.dataset.note;
    if (note) $('.lens-note').append(note);
    if (lens === 'tour') $('.lens-note').insertAdjacentHTML('beforeend', '. <a href="/tour/">See the list</a>');
  }
  filterRows();
  filterGlossary();
}
// The page shows the lens of this tab: after a load, and after Back brings a kept page.
function lensNow() {
  let kept = null;
  try { kept = sessionStorage.getItem(LENS); } catch {}
  const b = $$('[data-lens]').find((x) => x.dataset.lens === (kept ?? 'all'));
  if (b && b.getAttribute('aria-checked') !== 'true') choose(b);
}
for (const group of $$('[role=radiogroup]')) {
  const radios = $$('[role=radio]', group);
  radios.forEach((b, i) => { b.tabIndex = i ? -1 : 0; });
  group.addEventListener('click', (e) => { const b = e.target.closest('[role=radio]'); if (b) choose(b); });
  group.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const i = radios.indexOf(document.activeElement);
    if (!step || i < 0) return;
    e.preventDefault();
    const b = radios[(i + step + radios.length) % radios.length];
    b.focus();
    choose(b);
  });
}
// A lens hides on a volume page the rows that it fades on the home page.
const LENS_OUT = { tour: (r) => !r.hasAttribute('data-tour'), done: (r) => !r.classList.contains('done'), unread: (r) => r.classList.contains('is-read') };
// The "Show" buttons of /practices/ are not a lens: they do not touch the lens of the home page and the volume pages. The page keeps them with its other filters (PPAGE).
Object.assign(LENS_OUT, { starred: (r) => !r.classList.contains('is-starred'), untried: LENS_OUT.unread });
function filterRows() {
  const bar = $('.filters');
  if (!bar) return;
  const [lo, hi] = ($('[data-len][aria-checked=true]', bar)?.dataset.len ?? '0,9999').split(',').map(Number);
  const on = $('[data-lens][aria-checked=true], [data-show][aria-checked=true]', bar)?.dataset;
  const out = LENS_OUT[on?.lens ?? on?.show];
  const tag = $('select[data-tag]', bar)?.value;
  const words = $('[data-name]', bar)?.value.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const list = $('.rows');
  const rows = $$('.row', list);
  let n = 0;
  for (const r of rows) {
    const m = +r.dataset.min;
    const name = words.length ? $('a', r).textContent.toLowerCase() : '';
    r.hidden = m < lo || m >= hi || !!out?.(r) || (!!tag && r.dataset.tag !== tag) || !words.every((w) => name.includes(w));
    n += !r.hidden;
  }
  $('.left').textContent = n < rows.length ? `${n} of ${rows.length}` : '';
  for (const g of $$('.group', list)) g.hidden = !$('.row:not([hidden])', g);
  for (const a of $$('.jumps a')) a.hidden = !!document.getElementById(decode(a.hash.slice(1)))?.closest('.group')?.hidden;
  $('.empty').hidden = n > 0;
  if (ppage && ppReady) ppKeep({ show: on?.show ?? 'all', len: $('[data-len][aria-checked=true]', bar)?.dataset.len ?? '', tag: tag ?? '', name: $('[data-name]', bar)?.value ?? '' });
}
// The tag list and the name field of /practices/.
$('.filters')?.addEventListener('input', filterRows);

// ---------- small practices ----------

const box = $('[data-filter]');
if (box) {
  const subs = $$('.sub').map((el) => ({ el, text: el.textContent.toLowerCase() }));
  const apply = () => {
    const terms = box.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const s of subs) {
      const on = terms.every((t) => s.text.includes(t));
      s.el.hidden = !on;
      n += on;
    }
    box.parentElement.querySelector('[role=status]').textContent = terms.length ? `${n} of ${subs.length}` : '';
  };
  let timer;
  box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 80); });
  addEventListener('hashchange', () => { if (box.value) { box.value = ''; apply(); document.getElementById(decode(location.hash.slice(1)))?.scrollIntoView(); } });
}

// ---------- glossary ----------

const gPage = $('[data-glossary-page]');
let filterGlossary = () => {};
if (gPage) {
  const gBox = $('[data-glossary-filter]', gPage);
  const gCount = $('[data-glossary-count]', gPage);
  const gEmpty = $('.glossary-empty', gPage);
  const gItems = $$('.glossary-list .sub', gPage).map((el) => ({ el, cat: el.dataset.cat, text: el.dataset.search ?? el.textContent.toLowerCase() }));
  filterGlossary = () => {
    const terms = gBox.value.toLowerCase().split(/\s+/).filter(Boolean);
    const cat = $('[data-glossary-cat][aria-checked=true]', gPage)?.dataset.glossaryCat ?? 'all';
    let n = 0;
    for (const item of gItems) {
      const on = (cat === 'all' || item.cat === cat) && terms.every((t) => item.text.includes(t));
      item.el.hidden = !on;
      n += on;
    }
    const active = terms.length > 0 || cat !== 'all';
    gCount.textContent = active ? `${n} of ${gItems.length}` : '';
    gEmpty.hidden = n > 0;
  };
  let gTimer;
  gBox.addEventListener('input', () => { clearTimeout(gTimer); gTimer = setTimeout(filterGlossary, 60); });
  const reveal = () => {
    const id = location.hash ? decode(location.hash.slice(1)) : '';
    const target = id ? document.getElementById(id) : null;
    if (target?.hidden) {
      gBox.value = '';
      choose($('[data-glossary-cat="all"]', gPage));
      target.scrollIntoView();
    }
  };
  addEventListener('hashchange', reveal);
  reveal();
}

// ---------- preview card ----------

const card = $('#card');
let showTimer, hideTimer, previews, owner, lit;
const previewData = () => (previews ??= fetch($('[data-previews]').dataset.previews).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch(() => { previews = null; return {}; }));
let glossCards;
const glossData = () => (glossCards ??= fetch('/glossary-cards.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch(() => { glossCards = null; return {}; }));
const glossOn = () => document.documentElement.dataset.gloss !== 'off';
const glossIn = (t) => (glossOn() ? t.closest?.('.gl') : null);
const quiet = () => getSelection().isCollapsed;

async function cardFor(a) {
  if (a.classList.contains('gl')) {
    const g = (await glossData())[a.dataset.gl];
    return g ? { title: g.term, text: g.def, gl: a.dataset.gl, see: g.see } : null;
  }
  if (a.dataset.card) return JSON.parse(a.dataset.card);
  const p = (await previewData())[a.dataset.preview];
  if (!p) return null;
  const time = p.minutes ? `${p.minutes} min` : '';
  return { title: p.title, meta: [p.place, time, p.status].filter(Boolean).join(', '), text: p.snippet };
}
async function show(a, touch) {
  const data = await cardFor(a);
  if (!data || owner !== a || (data.gl && !(glossOn() && quiet()))) return;
  const part = (tag, text) => { if (!text) return; const el = document.createElement(tag); el.textContent = text; card.append(el); };
  card.replaceChildren();
  part('b', data.title); part('i', data.gloss); part('small', data.meta); part('p', data.text);
  if (data.gl) {
    part('small', 'Unofficial definition');
    const link = (href, text) => { const el = document.createElement('a'); el.href = href; el.textContent = text; return el; };
    const more = document.createElement('p');
    more.className = 'gl-links';
    more.append(link(`/glossary/#${encodeURIComponent(data.gl)}`, 'Glossary'));
    card.append(more);
    if (data.see?.length) {
      const book = document.createElement('p');
      book.className = 'gl-links';
      book.append('In the book: ');
      data.see.forEach((s, i) => { if (i) book.append(', '); book.append(link(s.href, s.title)); });
      card.append(book);
    }
  }
  if (touch && !data.gl) { const go = document.createElement('a'); go.className = 'go'; go.href = a.href; go.textContent = 'Go there'; card.append(go); }
  // A tapped word has no hover, so it keeps the dotted line while its card is open.
  lit?.classList.remove('gl-on');
  lit = touch && data.gl ? a : null;
  lit?.classList.add('gl-on');
  card.style.maxHeight = '';
  card.hidden = false;
  const rects = [...a.getClientRects()];
  const r = rects.at(-1) ?? a.getBoundingClientRect();
  const left = Math.min(Math.max(12, r.left), innerWidth - card.offsetWidth - 12);
  // In the one-practice view of a phone a bar covers the foot of the window.
  const floor = $('html.pm-thumb .pm-hud')?.getBoundingClientRect().top ?? innerHeight;
  const under = floor - r.bottom - 8, over = (rects[0] ?? r).top - 16, h = card.offsetHeight;
  const below = h < under || (h > over && under >= over);
  // A short window has room for the card on neither side of the word. Then the card takes the larger side
  // and scrolls inside, so that it never covers the word.
  if (!(h < under) && h > over) card.style.maxHeight = `${Math.max((below ? under : over) - 8, 120)}px`;
  card.style.left = `${left}px`;
  card.style.top = `${below ? r.bottom + 8 : Math.max(8, (rects[0] ?? r).top - card.offsetHeight - 8)}px`;
}
const hideCard = () => { clearTimeout(showTimer); owner = null; card.hidden = true; lit?.classList.remove('gl-on'); lit = null; };

const linkOf = (t) => t.closest?.('a[data-preview], a[data-card]');
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (card.contains(e.target)) { clearTimeout(hideTimer); return; }
  const a = linkOf(e.target) ?? (e.buttons === 0 && quiet() ? glossIn(e.target) : null);
  if (!a || a === owner) { if (a) clearTimeout(hideTimer); return; }
  clearTimeout(showTimer); clearTimeout(hideTimer);
  owner = a;
  showTimer = setTimeout(() => show(a), a.dataset.card ? 40 : 220);
});
document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse' || !owner) return;
  if (linkOf(e.target) || glossIn(e.target) || card.contains(e.target)) { clearTimeout(hideTimer); hideTimer = setTimeout(hideCard, 160); }
});
document.addEventListener('focusin', (e) => {
  const a = linkOf(e.target);
  if (a?.dataset.preview && a.matches(':focus-visible')) { owner = a; show(a); } else if (owner && !card.contains(e.target)) hideCard();
});
// A finger or a pen has no hover: a tap on a glossary word opens its card, and a tap on the same word closes it.
// A tap is a short touch that stays in place. A scroll ends with pointercancel, and a long press selects text.
// It reads pointer events and not the click, because Safari on a phone sends no click for a tap on plain text.
// A highlight keeps its own box: a tap on one opens no card.
let lastPointer = 'mouse', tap = null;
document.addEventListener('pointerdown', (e) => {
  lastPointer = e.pointerType;
  const g = e.pointerType !== 'mouse' && e.isPrimary && quiet() && !e.target.closest?.('mark.hl:not(.shared)') ? glossIn(e.target) : null;
  tap = g ? { g, x: e.clientX, y: e.clientY, at: e.timeStamp, open: owner === g } : null;
  if (owner?.classList.contains('gl') && !card.contains(e.target)) hideCard();
}, true);
document.addEventListener('pointerup', (e) => {
  const t = tap;
  tap = null;
  if (!t || t.open || glossIn(e.target) !== t.g || e.timeStamp - t.at > 500 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10 || !quiet()) return;
  owner = t.g;
  show(t.g, true);
}, true);
document.addEventListener('pointercancel', () => { tap = null; }, true);
document.addEventListener('selectionchange', () => { if (owner?.classList.contains('gl') && !quiet()) hideCard(); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-preview]');
  if (a && lastPointer === 'touch' && owner !== a) { e.preventDefault(); owner = a; show(a, true); return; }
  if (!card.contains(e.target) && !(owner && glossIn(e.target) === owner)) hideCard();
});
addEventListener('scroll', () => { if (!card.hidden) hideCard(); }, { passive: true });

// ---------- dialogs ----------

const search = $('#search');
const progress = $('#progress');
const look = $('#look');
for (const b of $$('[data-open]')) b.addEventListener('click', () => open(b.dataset.open));
for (const d of [search, progress]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
look.addEventListener('click', (e) => {
  const r = look.getBoundingClientRect();
  if (e.target === look && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) look.close();
});

const LOOKS = { theme: 'auto', size: 'm', font: 'serif', width: 'medium', gloss: 'on' };
const looks = () => {
  try { return plainObj(JSON.parse(localStorage.getItem(LOOK))); } catch { return {}; }
};
const saveLook = (e) => {
  if (e.type === 'keydown' && !e.key.startsWith('Arrow')) return;
  if (!e.target.closest('[role=radio]')) return;
  const v = Object.fromEntries($$('.look-row', look).map((r) => [r.dataset.look, $('[aria-checked=true]', r).dataset.v]));
  try { localStorage.setItem(LOOK, JSON.stringify(v)); } catch {}
  mfLook(v);
};
look.addEventListener('click', saveLook);
look.addEventListener('keydown', saveLook);
function open(name) {
  hideCard();
  if (name === 'look') {
    const now = { ...LOOKS, ...looks() };
    for (const row of $$('.look-row', look)) choose($(`[data-v="${now[row.dataset.look]}"]`, row) ?? $('[role=radio]', row));
    look.showModal();
  } else if (name === 'search') { search.showModal(); $('input', search).select(); engine(); titleList(); } else { $('[data-said]').textContent = ''; showSync(link().code ? lastSyncState : ''); progress.showModal(); }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideCard();
  const typing = e.target.matches?.('input, textarea');
  if ((e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
    if ($('dialog[open]')) return;
    e.preventDefault();
    open('search');
  }
  // /highlights/ has its own r: a random highlight.
  if (e.key === 'r' && !e.defaultPrevented && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !$('dialog[open]') && location.pathname !== '/highlights/') location.href = '/random/';
  const step = { ArrowRight: '.end .next', ArrowLeft: '.end .prev' }[e.key];
  if (step && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.defaultPrevented && !$('dialog[open]') && !e.target.closest?.('[role=radiogroup]')) {
    const go = $(step);
    if (go) location.href = go.href;
  }
});

let pagefind;
const engine = () => (pagefind ??= import(/* @vite-ignore */ new URL('/pagefind/pagefind.js', location.origin).href).then(async (p) => { await p.options({ excerptLength: 18 }); await p.init(); return p; }).catch((e) => { pagefind = null; throw e; }));
let titles;
const titleList = () => (titles ??= fetch('/titles.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).catch((e) => { titles = null; throw e; }));
const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function byTitle(q) {
  const want = plain(q);
  if (!want) return [];
  const terms = want.split(' ');
  return (await titleList())
    .map(([title, place, url, gloss], i) => {
      const t = plain(title);
      const all = ` ${t} ${plain(gloss)}`;
      const rank = t === want || t.startsWith(`${want} `) ? 0 : t.startsWith(want) ? 1 : terms.every((w) => all.includes(` ${w}`)) ? 2 : 9;
      return { title, place, url, gloss, rank, i };
    })
    .filter((x) => x.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, 6);
}
async function byText(q) {
  const p = await engine();
  const found = await p.search(q);
  // Pagefind answers nonsense with its nearest guess, so a hit must hold the start of each word.
  const stems = plain(q).split(' ').map((t) => t.slice(0, Math.max(4, Math.ceil(t.length * 0.7))));
  const holds = (text) => { const t = plain(text.replace(/https?:\S+/g, ' ')); return stems.every((w) => t.includes(w)); };
  const data = (await Promise.all(found.results.slice(0, 10).map((r) => r.data()))).filter((d) => holds(`${d.meta.title} ${d.content}`));
  return data.flatMap((d) => d.url.includes('/appendix-2-')
    ? d.sub_results.filter((s) => s.url.includes('#')).slice(0, 3).map((s) => ({ title: s.title, place: 'Small practice', url: s.url, excerpt: s.excerpt }))
    : [{ title: d.meta.title, place: d.meta.place ?? 'Front matter', url: d.url, excerpt: d.excerpt }]);
}

function hit(x) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = x.url;
  a.append(x.title.replace(/:$/, ''));
  if (x.gloss) { const i = document.createElement('i'); i.className = 'gloss'; i.textContent = x.gloss; a.append(i); }
  const small = document.createElement('small');
  small.textContent = x.place;
  a.append(small);
  if (x.excerpt) { const e = document.createElement('p'); e.innerHTML = x.excerpt; a.append(e); }
  li.append(a);
  return li;
}

const hits = $('.hits');
let run = 0;
async function find(q) {
  const mine = ++run;
  if (!q.trim()) { hits.replaceChildren(); $('.none').hidden = true; return; }
  const named = await byTitle(q).catch(() => []);
  if (mine !== run) return;
  hits.replaceChildren(...named.map(hit));
  const seen = new Set(named.map((x) => x.url));
  const text = (await byText(q).catch(() => [])).filter((x) => !seen.has(x.url));
  if (mine !== run) return;
  hits.append(...text.map((x) => { const li = hit(x); li.firstChild.dataset.text = ''; return li; }));
  $('.none').hidden = hits.children.length > 0;
  search.dataset.done = q;
}
let typing;
$('input', search).addEventListener('input', (e) => { clearTimeout(typing); typing = setTimeout(() => find(e.target.value), 60); });
search.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); search.close(); return; }
  const stops = [$('input', search), ...$$('a', hits)];
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step) {
    e.preventDefault();
    stops[Math.min(Math.max(stops.indexOf(document.activeElement) + step, 0), stops.length - 1)].focus();
  }
  if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('button')) stops[0].focus();
  if (e.key === 'Enter' && document.activeElement === stops[0] && stops[1]) { e.preventDefault(); stops[1].click(); }
});
hits.addEventListener('click', (e) => {
  // fold.js opens a folded part of the page that holds a word of the search (see "Folds").
  const a = e.target.closest('a[data-text]');
  if (a) try { sessionStorage.setItem('mfcstcm_found_v1', JSON.stringify({ at: new URL(a.href).pathname, q: $('input', search).value })); } catch {}
  search.close();
});

const say = (t) => { $('[data-said]').textContent = t; };
$('[data-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(JSON.stringify(load())); say('Copied.'); } catch {} });
$('[data-download]').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(load(), null, 1)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'meditationbook-ticks.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('[data-import]').addEventListener('click', () => {
  let given;
  try { given = JSON.parse($('[data-paste]').value); } catch { given = null; }
  const good = Object.entries(plainObj(given)).filter(([, v]) => v && typeof v.readAt === 'string');
  if (!good?.length) { say('That isn’t a code from this site.'); return; }
  const l = link();
  for (const [id] of good) delete l.unread[id];
  setLink(l);
  save({ ...load(), ...Object.fromEntries(good.map(([id, v]) => [id, { readAt: v.readAt }])) });
  $('[data-paste]').value = '';
  say(`Added ${good.length} ${good.length === 1 ? 'tick' : 'ticks'}.`);
});

// ---------- sync code: the same ticks on each device, with no name and no email ----------

// A tick with no readable time (from text pasted by hand) gets an old time, so that it is the same in each snapshot.
const time = (v) => { const d = new Date(v); return Number.isNaN(+d) ? '2000-01-01T00:00:00.000Z' : d.toISOString(); };
const marksOf = (o, at) => Object.fromEntries(Object.entries(o).filter(([id]) => okId(id)).map(([id, v]) => [id, time(at(v))]));
const snapshot = () => ({ read: marksOf(load(), (v) => v?.readAt), unread: marksOf(link().unread, (v) => v), star: marksOf(stars().star, (v) => v), unstar: marksOf(stars().unstar, (v) => v) });
const canon = (s) => JSON.stringify([s.read, s.unread, s.star, s.unstar].map((o) => Object.entries(o).sort()));
const SYNC_WORDS = {
  ok: 'Synced.',
  offline: 'No connection. Your ticks are still in this browser, and the site will try again later.',
  failed: 'The site couldn’t save your ticks. It’ll try again later.',
  shape: 'A sync code is 16 letters and numbers.',
  unknown: 'Nothing’s stored under that code. Check it character by character.',
  gone: 'The site’s copy was deleted from another device. Your ticks are still in this browser.',
  stopped: 'Sync is off in this browser. Your ticks are still here.',
  forgotten: 'The site’s copy is gone. Your ticks are still in this browser.',
  tooMany: 'That’s more highlights than the site can sync. The limit is 1,000.',
  copied: 'Copied.',
  link: 'Copied. Open the link on your other device.',
  carried: 'This link has a sync code in it. Click “Use this code” to share ticks with the device that made the link.',
  taken: 'This browser already has a sync code. To use the one from the link, click “Stop sync in this browser” first.',
};
let lastSyncState = '';
function showSync(state = '') {
  const { code } = link();
  if (['ok', 'offline', 'failed'].includes(state)) lastSyncState = state;
  else if (state === 'tooMany') lastSyncState = 'ok';
  $('[data-sync-off]').hidden = !!code;
  $('[data-sync-on]').hidden = !code;
  $('[data-sync-shown]').textContent = code ? showCode(code) : '';
  $('[data-sync-said]').textContent = SYNC_WORDS[state] ?? '';
  // With a code and no failed sync, the tick in the count says it, and CSS takes this button away (data-saved).
  const saved = !!code && (lastSyncState === 'ok' || !lastSyncState);
  document.documentElement.toggleAttribute('data-saved', saved);
  // The site's own label, not a title: see [data-tip] in site.css.
  if (saved) $('[data-read-button]').setAttribute('data-tip', 'Progress saved'); else $('[data-read-button]').removeAttribute('data-tip');
  $('[data-sync-open]').textContent = !code ? 'Save your progress' : saved ? 'Progress saved' : 'Not saved yet';
  return state;
}

let timer = null, lastSync = 0, syncGen = 0;
function soon() { if (!link().code) return; clearTimeout(timer); timer = setTimeout(syncNow, 800); }
const send = (body) => fetch('/api/sync/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// Sends the ticks of this browser, and takes back the ticks of all devices. `make` is true only for a new code.
async function syncNow({ code = link().code, make = false } = {}) {
  if (!code) return '';
  clearTimeout(timer); timer = null;
  const gen = ++syncGen;
  const sent = snapshot();
  // Highlights are on top of the ticks: if they fail, the ticks still sync.
  const lit = await hlOut(code).catch(() => ({}));
  if (gen !== syncGen) return '';
  let res;
  try { res = await send({ code, make, ...sent, ...lit }); } catch { return gen === syncGen ? showSync('offline') : ''; }
  if (gen !== syncGen) return '';
  if (res.status === 404) {
    if (link().code !== code) return showSync('unknown');
    setLink({ unread: link().unread });
    hlSentClear();
    return showSync('gone');
  }
  const answer = res.ok ? await res.json().catch(() => null) : null;
  if (gen !== syncGen) return '';
  if (!answer?.read || !answer.unread) return showSync('failed');
  // If nothing changed in this browser while the answer was on its way, the answer replaces the ticks here.
  // The server corrects a time from a clock that runs fast, and this browser must take that time, or it wins each later conflict.
  // If a tick did change (in this tab or in another), keep it and sync again.
  const here = snapshot();
  const same = canon(here) === canon(sent);
  const got = { ...answer, star: answer.star ?? {}, unstar: answer.unstar ?? {} };
  const all = same ? got : merge(got, here);
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all.read).map(([id, readAt]) => [id, { readAt }]))));
  localStorage.setItem(STAR, JSON.stringify({ star: all.star, unstar: all.unstar }));
  setLink({ code, unread: all.unread });
  const hl = await hlIn(code, answer, !hlChanged(lit), lit).catch(() => ({}));
  if (gen !== syncGen) return '';
  lastSync = Date.now();
  paint();
  if (!same || hl.more) soon();
  $('[data-sync-code]').value = '';
  return showSync(hl.error === 'too many' ? 'tooMany' : 'ok');
}

onHl((quiet) => { if (!quiet) soon(); });

$('[data-sync-make]').addEventListener('click', () => {
  const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  syncNow({ code: [...crypto.getRandomValues(new Uint8Array(16))].map((n) => letters[n % 32]).join(''), make: true });
});
const useCode = () => { const code = tidyCode($('[data-sync-code]').value); if (CODE.test(code)) syncNow({ code }); else showSync('shape'); };
$('[data-sync-use]').addEventListener('click', useCode);
$('[data-sync-code]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useCode(); } });
$('[data-sync-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(showCode(link().code)); showSync('copied'); } catch {} });
$('[data-sync-link]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${location.origin}/#sync=${link().code}`); showSync('link'); } catch {} });
$('[data-sync-stop]').addEventListener('click', () => { syncGen++; clearTimeout(timer); timer = null; setLink({ unread: link().unread }); hlSentClear(); showSync('stopped'); });
$('[data-sync-forget]').addEventListener('click', async () => {
  const code = link().code;
  if (!code) return;
  syncGen++;
  clearTimeout(timer); timer = null;
  let res;
  try { res = await send({ code, forget: true }); } catch { res = null; }
  if (!res?.ok) { showSync(res ? 'failed' : 'offline'); return; }
  setLink({ unread: link().unread });
  hlSentClear();
  showSync('forgotten');
});

// A link from another device carries the code after the # sign, which a browser does not send to a server.
// The link only fills the box. The reader clicks "Use this code", so a link from a stranger cannot take the ticks of this browser.
const carried = /^#sync=(.+)$/.exec(location.hash)?.[1];
if (carried) {
  history.replaceState(null, '', location.pathname + location.search);
  const code = tidyCode(decode(carried));
  if (code === link().code) { showSync(); syncNow(); }
  else {
    if (CODE.test(code)) $('[data-sync-code]').value = showCode(code);
    $('#progress').showModal();
    showSync(!CODE.test(code) ? 'shape' : link().code ? 'taken' : 'carried');
    if (link().code) syncNow().then((s) => { if (s) showSync('taken'); });
  }
} else { showSync(); syncNow(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastSync > 20_000) syncNow(); });
// A tick just before the reader leaves the page: send it on the way out.
addEventListener('pagehide', () => { if (timer && link().code) navigator.sendBeacon('/api/sync/', new Blob([JSON.stringify({ code: link().code, ...snapshot() })], { type: 'application/json' })); });

// ---------- old links: /#slug from meditationbook.page, or a section that moved ----------

const wanted = $('[data-lost]') ? location.pathname.split('/').filter(Boolean).at(-1) : location.pathname === '/' ? decode(location.hash.slice(1)) : '';
if (wanted && !document.getElementById(wanted)) {
  fetch('/anchors.json').then((r) => r.json()).then((map) => { if (Object.hasOwn(map, wanted)) location.replace(map[wanted]); });
}

paint();
lensNow();
if (ppage) ppArrive();
