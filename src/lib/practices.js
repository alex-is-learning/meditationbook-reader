import { load } from 'cheerio';
import { bySection, inOrder, readable } from './book.js';

// The practices of the book. Mark's main practices are the sections under his heading "practices", and `top` holds each group of practices that he names.
// His small practices are the parts of the one section that holds more than 100 of them, and a small practice has no page of its own.
// So a star or a tick on a small practice uses a key: "aux:" and the slug of its name. A second practice with the same name gets "~2".
// The same text after "aux:" is the address of the practice on its page (`anchor`).
export const AUX = 'aux:';
// The name of /practices/, the same on each page of the site. The owner chose it on 24 Dec 2026: the word "practices" alone is Mark's own heading.
export const PAGE = 'The .beauty practice page';
// On /practices/ each row has an id, "row-" and its key, so that a link can show one row. The group of the small practices has the id SMALL.
export const ROW = 'row-';
export const SMALL = 'small-practices';
export const auxSection = inOrder.find((s) => s.subItems.length > 100) ?? null;

const seen = new Map();
export const aux = (auxSection?.subItems ?? []).map((x, n) => {
  const nth = (seen.get(x.id) ?? 0) + 1;
  seen.set(x.id, nth);
  const anchor = nth === 1 ? x.id : `${x.id}~${nth}`;
  return {
    n,
    key: AUX + anchor,
    anchor,
    // His heading carries the id of the first practice with a name. A later one with the same name has none, so its block gets the anchor.
    ownId: x.headingHtml.includes(` id="${x.id}"`),
    title: x.title,
    wordCount: x.wordCount,
    // The letters in square brackets at the end of a name, as he writes them: "[jd]".
    tag: /\[([a-z]{1,4})\]$/.exec(x.title)?.[1] ?? '',
    route: `${auxSection.route}#${anchor}`,
  };
});
export const auxOf = new Map(aux.map((p) => [p.n, p]));

// Each tag with the number of practices that carry it, the largest first.
export const tags = [...aux.reduce((m, p) => (p.tag ? m.set(p.tag, (m.get(p.tag) ?? 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

export const mainGroup = bySection.get('practices') ?? null;
export const main = readable(mainGroup?.children ?? []);

// Mark's heading for the practices in his table of contents. /practices/ lists each section under it, in his order and under his own headings.
// If he removes that heading, the page lists his main practices only.
export const top = bySection.get('top-level-practices-categories')?.children ?? (mainGroup ? [mainGroup] : []);

// Mark's own section about which practice to do at which time. /practices/ links to it with his title. If he removes it, the link is gone.
export const guide = bySection.get('what-to-do-when') ?? null;

// His split of practice time in that section: the second level of its first list holds his words and his number for each kind of practice.
// SHARE_AT gives the place of each of those lines on /practices/: the id of a heading of his under `top`, or '' for the small practices.
// Its order is the order of those places on the page, so each line of the column jumps further down than the line before it.
const SHARE_AT = [
  ['meta protocol', 'meta-practice-solo-and-otherwise'],
  ['meta meta protocol', 'meta-practice-solo-and-otherwise'],
  ['main practices', 'main-practice-s'],
  ['creativity/unsticking practice', 'creativity-unsticking-protocol-solo-and-otherwise'],
  ['interpersonal practices', 'interpersonal-practice'],
  ['preliminary/auxiliary practices', ''],
];
const under = (nodes) => nodes.flatMap((n) => [n.id, ...under(n.children)]);
// The link back to /practices/ from a page that it opens, or null for each other page. A section with a row there names its row, so the link shows that row.
const flat = (nodes) => nodes.flatMap((n) => [n, ...flat(n.children)]);
const rowIds = new Set(flat(top).filter((n) => !n.isContainer).map((n) => n.id));
export const backOf = (s) => (rowIds.has(s.id) ? `/practices/#${ROW}${s.id}` : s.id === auxSection?.id ? `/practices/#${SMALL}` : s.id === guide?.id ? '/practices/' : null);
function split() {
  if (!guide) return null;
  const $ = load(guide.html);
  const lines = $('ul').first().children('li').first().children('ul').children('li').toArray().map((li) => /^\s*(.+?)\s+(\d+)%/.exec($(li).clone().children('ul').remove().end().text()));
  const his = new Map(lines.filter(Boolean).map((m) => [m[1], Number(m[2])]));
  const here = new Set(under(top));
  const all = lines.length === SHARE_AT.length && his.size === SHARE_AT.length && SHARE_AT.every(([name, to]) => his.has(name) && (to ? here.has(to) : auxSection));
  if (!all || [...his.values()].reduce((a, b) => a + b, 0) !== 100) {
    // The page then shows the plain links to the groups, and the link to his section in the line under the title.
    console.warn('WARNING: the list of shares in "what to do when" changed, so /practices/ shows no shares. See SHARE_AT in src/lib/practices.js.');
    return null;
  }
  return SHARE_AT.map(([name, to]) => ({ name, share: his.get(name), to }));
}
export const shares = split();
