// The page /features/: each feature of the site, with a "Try it" link that opens it on a real page.
// A feature in src/config/features.json names a fixed page (`href`) or a rule (`pick`). The build finds the section for a rule
// in today's book, so a change of Mark's cannot leave a link with nothing to show. `do` is a name that src/scripts/try.js knows.
import config from '../config/features.json';
import { book, bySection, inOrder } from './book.js';
import { glossaryMarker } from './glossary.js';
import { footnoteMarker } from './footnotes.js';
import { markFolds } from './folds.js';
import { auxSection } from './practices.js';
import { ITEM_SECTIONS, hasItems } from './items.js';
import { pdfs } from './pdfs.js';
import { epubs } from './epubs.js';

export const DO = ['search', 'progress', 'look', 'tour', 'para', 'select', 'quote', 'gloss', 'preview', 'fold'];
// The same number as in try.js: the "select" and "quote" demos use the first paragraph with this many words.
const OPENING = 12;

const words = (html) => (html.replace(/<[^>]+>/g, ' ').match(/\S+/g) ?? []).length;
const htmls = (s) => [s.html, ...s.subItems.map((x) => x.html)];
const normal = (s) => s.subItems.length <= 100 && !hasItems(s);
const count = (s, re) => htmls(s).join('').match(re)?.length ?? 0;
const opening = (s) => htmls(s).some((h) => (h.match(/<p[\s>][\s\S]*?<\/p>/g) ?? []).some((p) => words(p) >= OPENING));

// Each rule gives the address of a section that has the thing to show, or nothing.
const rules = {
  long: (s) => normal(s) && s.wordCount >= 400 && opening(s) && s.route,
  folds: (s) => {
    if (!normal(s)) return null;
    const done = markFolds({ id: s.id, title: s.title, body: s.html, parts: s.subItems.map((x) => ({ heading: x.headingHtml, html: x.html })) });
    const lines = [done.body, ...done.parts.map((p) => p.html)].join('').match(/ data-fold="/g)?.length ?? 0;
    return lines + done.parts.filter((p) => p.fold).length >= 3 && s.route;
  },
  footnote: (s) => normal(s) && footnoteMarker()(htmls(s)).some((h) => h.includes('class="fn" id="fnr-1"')) && `${s.route}#fnr-1`,
  glossary: (s) => { const mark = glossaryMarker(); return normal(s) && htmls(s).map(mark).join('').split('class="gl').length > 3 && s.route; },
  preview: (s) => normal(s) && count(s, /<a [^>]*data-preview/g) >= 2 && s.route,
  items: (s) => hasItems(s) && s.route,
};
const fixed = {
  small: () => auxSection?.route ?? null,
  volume: () => { const v = book.volumes.find((x) => x.number >= 1); return v ? `/v/${v.number}/` : null; },
};

// The guided tour first, in Mark's order: a reader who follows a link lands on a section that Mark sends people to.
const tour = book.guidedTour.flatMap((g) => g.sectionIds).map((id) => bySection.get(id)).filter((s) => s && !s.isContainer && s.route);
const candidates = [...new Set([...tour, ...inOrder])];
const found = new Map();
function pick(rule) {
  if (!found.has(rule)) {
    if (fixed[rule]) found.set(rule, fixed[rule]());
    else if (rules[rule]) found.set(rule, candidates.map(rules[rule]).find(Boolean) ?? null);
    else throw new Error(`features.json: no rule "${rule}"`);
  }
  return found.get(rule);
}

const has = { pdfs: pdfs.length > 0, epubs: epubs.length > 0 };
// A name in braces in a sentence is a value from today's book, so features.json holds no id of a section and the sentence cannot go stale.
// A feature whose value is empty is not on the page.
const listOf = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const fills = { items: listOf(ITEM_SECTIONS.filter((id) => hasItems({ id }))) };
function lineOf(f) {
  let whole = true;
  const line = f.line.replace(/\{(\w+)\}/g, (m, k) => {
    if (!Object.hasOwn(fills, k)) throw new Error(`features.json: no value for "{${k}}"`);
    if (!fills[k]) whole = false;
    return fills[k];
  });
  return whole ? line : null;
}
function hrefOf(f) {
  if (f.do && !DO.includes(f.do)) throw new Error(`features.json: try.js has no "${f.do}"`);
  const base = f.pick ? pick(f.pick) : f.href ?? null;
  if (!base || !f.do) return base;
  const [path, hash] = base.split('#');
  return `${path}?try=${f.do}${hash ? `#${hash}` : ''}`;
}

export const { title, intro } = config;
export const label = config.try;
export const groups = config.groups.map((g) => ({
  ...g,
  features: g.features.filter((f) => !f.needs || has[f.needs]).map((f) => ({ ...f, line: lineOf(f), href: hrefOf(f) })).filter((f) => f.line !== null),
}));
