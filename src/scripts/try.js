// A "Try it" link of /features/ ends in ?try=<name>. Each name starts one control of the page, the way a reader's own click does.
// The name leaves the address at once, so a reload or a copied address does not start it again.
import { textOf, spanOf, rangeOf } from './hl-text.js';

const name = new URLSearchParams(location.search).get('try');
const $ = (sel) => document.querySelector(sel);
const click = (sel) => () => $(sel)?.click();
// The first one of a thing comes to the middle of the window, so a reader sees it with no search down the page.
const see = (sel) => () => $(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' });
// The same number as in src/lib/features.js.
const OPENING = 12;

// The first sentence of the first paragraph on the screen with 12 words or more, as places in textOf(article).text.
// A paragraph that the page hides (a fold, Paragraph mode, a line that Mark's page hides too) has no box and is passed over.
function opening() {
  const article = $('article.page');
  const p = article && [...article.querySelectorAll('.prose[data-book] p')].find((x) => (x.textContent.match(/\S+/g) ?? []).length >= OPENING && x.getClientRects().length);
  if (!p) return null;
  const index = textOf(article), all = document.createRange();
  all.selectNodeContents(p);
  const { start, end } = spanOf(index, all);
  const text = index.text.slice(start, end);
  const stop = /[.!?]["”’)\]]*(?= |$)/.exec(text.slice(40));
  let length = stop ? 40 + stop.index + stop[0].length : text.length;
  if (length > 400) length = text.lastIndexOf(' ', 400);
  return length > 0 ? { article, index, start, end: start + length } : null;
}

const ways = {
  search: click('[data-open="search"]'),
  progress: click('[data-open="progress"]'),
  look: click('[data-open="look"]'),
  // On a phone the lens buttons are below the first screen of the home page.
  tour: () => {
    const b = $('[data-lens="tour"]');
    if (!b) return;
    b.click();
    const r = b.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) b.scrollIntoView({ block: 'center', behavior: 'instant' });
  },
  gloss: see('.prose[data-book] .gl'),
  preview: see('article[data-previews] .prose a[data-preview]'),
  fold: see('article.page button.fd'),
  para: () => { if (window.mfPara && !window.mfPara.on) $('[data-para]')?.click(); },
  // The bar of hl-page.js shows by itself on a selection.
  select: () => {
    const o = opening();
    if (!o) return;
    getSelection().removeAllRanges();
    getSelection().addRange(rangeOf(o.index, o.start, o.end));
  },
  quote: () => {
    const o = opening(), id = $('[data-mark]')?.dataset.mark;
    if (o && id) import('./qc.js').then((m) => m.openMaker({ id, article: o.article, start: o.start, end: o.end, c: 1, focus: () => $('[data-para]') }));
  },
};

if (name !== null) {
  history.replaceState(history.state, '', location.pathname + location.hash);
  if (Object.hasOwn(ways, name)) ways[name]();
}
