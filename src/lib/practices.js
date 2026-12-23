import { bySection, inOrder, readable } from './book.js';

// The practices of the book. Mark's main practices are the sections under his heading "practices".
// His small practices are the parts of the one section that holds more than 100 of them, and a small practice has no page of its own.
// So a star or a tick on a small practice uses a key: "aux:" and the slug of its name. A second practice with the same name gets "~2".
// The same text after "aux:" is the address of the practice on its page (`anchor`).
export const AUX = 'aux:';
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

export const main = readable(bySection.get('practices')?.children ?? []);

// Mark's own section about which practice to do at which time. The first line of /practices/ links to it, with his title. If he removes it, the link is gone.
export const guide = bySection.get('what-to-do-when') ?? null;
