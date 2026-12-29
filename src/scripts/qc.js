// The maker of quote cards: a dialog with a picture of the reader's words, and the ways to take it away. It loads at the first click on "Quote card".
import '../styles/qc.css';
import { HANDLE, LOOKS, SHAPES, drawCard } from '../../lib/quote-draw.js';
import { ITALIC, quotePath, runsOf, wholeWords } from '../../lib/quote-code.js';
import { textOf, quoteAt } from './hl-text.js';

const WORDS = {
  title: 'Quote card',
  look: 'Look',
  shape: 'Shape',
  colour: 'Colour',
  looks: { map: 'Map', pen: 'Highlighter', ink: 'Ink', page: 'In the book' },
  shapes: { wide: 'Wide', square: 'Square', tall: 'Tall' },
  colours: { 1: 'Blue', 2: 'Violet', 3: 'Pink' },
  post: 'Post on X',
  copy: 'Copy picture',
  save: 'Download',
  link: 'Copy link',
  share: 'Share',
  close: 'Close',
  copied: 'Copied',
  pasted: 'Picture copied. Paste it into your post.',
  noCopy: 'Couldn’t copy the picture. Download it instead.',
  long: 'That’s too long for a card. Pick fewer words.',
};
const LAST = 'mfcstcm_qc_v1';
const FILE = 'meditationbook-quote.png';
const AROUND = 600;
const canCopy = !!(window.ClipboardItem && navigator.clipboard?.write);

const radios = (name, words) => `<div class="qc-field"><span class="qc-h" aria-hidden="true">${WORDS[name]}</span><div class="qc-${name}s" role="radiogroup" aria-label="${WORDS[name]}" data-group="${name}">${Object.entries(words).map(([v, w]) =>
  `<button type="button" role="radio" data-v="${v}"${name === 'colour' ? ` aria-label="${w}"` : ''}><i aria-hidden="true"></i>${name === 'colour' ? '' : `<span>${w}</span>`}</button>`).join('')}</div></div>`;

const dlg = document.createElement('dialog');
dlg.id = 'qc';
dlg.setAttribute('aria-labelledby', 'qc-title');
dlg.innerHTML = `<div class="qc-head"><h2 id="qc-title">${WORDS.title}</h2><button type="button" data-x aria-label="${WORDS.close}">×</button></div>
<div class="qc-body"><div class="qc-preview"><canvas></canvas><p class="qc-long" hidden>${WORDS.long}</p></div>
<div class="qc-side">${radios('look', Object.fromEntries(LOOKS.map((l) => [l, WORDS.looks[l]])))}<div class="qc-pair">${radios('shape', WORDS.shapes)}${radios('colour', WORDS.colours)}</div>
<div class="qc-actions"><button type="button" class="qc-main" data-share hidden>${WORDS.share}</button><a class="qc-main" data-post target="_blank" rel="noopener">${WORDS.post}</a>${canCopy ? `<button type="button" data-copy>${WORDS.copy}</button>` : ''}<a data-save download="${FILE}">${WORDS.save}</a><button type="button" data-link>${WORDS.link}</button></div>
<p class="qc-said" role="status"></p></div></div>`;
document.body.append(dlg);

const $ = (s) => dlg.querySelector(s);
const canvas = $('canvas'), said = $('.qc-said'), post = $('[data-post]'), save = $('[data-save]'), share = $('[data-share]');
const say = (t) => { said.textContent = t; };

let quote = null, pick = null, link = '', png = null, file = null, back = null, turn = 0;

function check(group, v) {
  for (const b of $(`[data-group="${group}"]`).children) {
    const on = b.dataset.v === String(v);
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  if (group === 'colour') dlg.dataset.c = v;
}
function choose(b) {
  const group = b.parentElement.dataset.group, v = b.dataset.v;
  if (group === 'colour') pick.c = +v; else pick[group] = v;
  check(group, v);
  if (group !== 'colour') try { localStorage.setItem(LAST, JSON.stringify({ look: pick.look, shape: pick.shape })); } catch {}
  draw();
}

function off() {
  link = ''; png = file = null;
  post.removeAttribute('href');
  if (save.href) URL.revokeObjectURL(save.href);
  save.removeAttribute('href');
  for (const a of [post, save]) a.setAttribute('aria-disabled', 'true');
  for (const b of dlg.querySelectorAll('.qc-actions button')) b.disabled = true;
}

async function draw() {
  const mine = ++turn;
  off();
  say('');
  await Promise.allSettled(['', 'italic '].map((s) => document.fonts.load(`${s}400 40px "ET Book"`)));
  if (mine !== turn) return;
  const card = { ...quote.card, ...pick };
  [canvas.width, canvas.height] = SHAPES[card.shape];
  const result = drawCard(canvas.getContext('2d'), card);
  window.mfQuote = { last: { card, result } };
  canvas.hidden = !result.ok;
  $('.qc-long').hidden = result.ok;
  if (!result.ok) return;
  link = location.origin + quotePath(card.look, quote.id, { ...quote.entry, c: card.c });
  post.href = `https://x.com/intent/post?text=${encodeURIComponent(`${link} ${HANDLE}`)}`;
  post.removeAttribute('aria-disabled');
  $('[data-link]').disabled = false;
  // The PNG is made now, so that a click can use it at once: a browser lets a page share or copy only straight after a click.
  const made = new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  png = made;
  if (canCopy) $('[data-copy]').disabled = false;
  const blob = await made;
  if (mine !== turn) return;
  save.href = URL.createObjectURL(blob);
  save.removeAttribute('aria-disabled');
  file = new File([blob], FILE, { type: 'image/png' });
  share.disabled = false;
  share.hidden = !(matchMedia('(max-width: 699px), (pointer: coarse)').matches && navigator.canShare?.({ files: [file] }));
  dlg.classList.toggle('can-share', !share.hidden);
}

const copyPng = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
const timers = new WeakMap();
function copied(button, word) {
  button.textContent = WORDS.copied;
  clearTimeout(timers.get(button));
  timers.set(button, setTimeout(() => { button.textContent = word; }, 2000));
}

dlg.addEventListener('click', (e) => {
  const b = e.target.closest('button, a');
  if (!b) {
    const r = dlg.getBoundingClientRect();
    if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
    return;
  }
  if (b.matches('[role=radio]')) choose(b);
  else if (b.matches('[data-x]')) dlg.close();
  // The link is not cancelled: the browser opens X, and the picture goes to the clipboard so that the reader can paste it there.
  else if (b === post) { if (link && canCopy) copyPng().then(() => say(WORDS.pasted), () => say(WORDS.noCopy)); }
  else if (b === share) navigator.share({ files: [file], text: `${link} ${HANDLE}` }).catch(() => {});
  else if (b.matches('[data-copy]')) copyPng().then(() => copied(b, WORDS.copy), () => say(WORDS.noCopy));
  else if (b.matches('[data-link]')) navigator.clipboard?.writeText(link).then(() => copied(b, WORDS.link), () => {});
});
dlg.addEventListener('keydown', (e) => {
  const b = e.target.closest('[role=radio]');
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!b || !step) return;
  e.preventDefault();
  const all = [...b.parentElement.children];
  const next = all[(all.indexOf(b) + step + all.length) % all.length];
  next.focus();
  choose(next);
});
// The swipe of Paragraph mode listens on the window, and a finger on the maker must not turn the page under it.
dlg.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
dlg.addEventListener('close', () => { turn++; off(); back?.()?.focus({ preventScroll: true }); });

let mapData = null;
const loadMap = () => (mapData ??= fetch('/quote/map.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { mapData = null; throw e; }));

function firstPick() {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(LAST)); } catch {}
  return { look: LOOKS.includes(kept?.look) ? kept.look : LOOKS[0], shape: Object.hasOwn(WORDS.shapes, kept?.shape) ? kept.shape : 'wide' };
}

// article is the <article> of the section, start and end are places in textOf(article).text, and focus() gives the element that had the reader before.
export async function openMaker({ id, article, start, end, c, focus }) {
  const index = textOf(article);
  // A selection can start in the middle of a word. A card shows whole words.
  const entry = quoteAt(index, ...wholeWords(index.text, start, end));
  if (!entry) return;
  const runs = runsOf(index.text, entry.start, entry.end, (k) => !!index.node[k].parentElement?.closest(ITALIC.join(',')));
  const before = index.text.slice(Math.max(0, entry.start - AROUND), entry.start);
  const after = index.text.slice(entry.end, entry.end + AROUND);
  const volumes = (await loadMap()).v;
  const nine = volumes.filter((v) => v.n >= 1 && v.n <= 9).sort((a, b) => a.n - b.n);
  const row = nine.findIndex((v) => v.s.some((s) => s[0] === id));
  const at = row < 0 ? null : [row, nine[row].s.findIndex((s) => s[0] === id)];
  const title = volumes.flatMap((v) => v.s).find((s) => s[0] === id)?.[3] ?? article.querySelector('h1')?.textContent.trim() ?? '';
  quote = { id, entry, card: { runs, before, after, title, vol: at ? nine[row].n : 0, map: { rows: nine.map((v) => v.s.map((s) => [s[1], s[2]])), at } } };
  pick = { ...firstPick(), c };
  back = focus;
  for (const [group, v] of [['look', pick.look], ['shape', pick.shape], ['colour', c]]) check(group, v);
  canvas.hidden = true;
  $('.qc-long').hidden = true;
  if (!dlg.open) dlg.showModal();
  $('[data-group=look] [aria-checked=true]').focus({ preventScroll: true });
  await draw();
}
