// The words of a section as one string, and where each character sits in the page.
// A highlight is tied to its words and not to a position, because Mark edits the book each day.
// Each run of white space counts as one space, so a paragraph with new line breaks still matches.

const WS = /\s/;
export const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// root is a section's <article>, or one element with [data-book]. Only Mark's own text counts: the elements with [data-book].
// An element with [data-hl-ui] inside the text is the site's own (a button, a mark for a note) and is left out.
// Returns { text, node, off, virt }: character i of `text` is node[i].data[off[i]].
// virt holds the few spaces that no character in the page stands for (two blocks with no white space between them).
export function textOf(root) {
  const blocks = root.matches?.('[data-book]') ? [root] : [...root.querySelectorAll('[data-book]')].filter((el) => !el.parentElement.closest('[data-book]'));
  const chars = [], node = [], off = [], virt = new Set();
  let gap = true;
  for (const el of blocks) {
    let join = chars.length > 0;
    const walk = el.ownerDocument.createTreeWalker(el, 5, { acceptNode: (n) => (n.nodeType === 1 ? (n.hasAttribute('data-hl-ui') ? 2 : 3) : 1) });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const d = n.data;
      for (let j = 0; j < d.length; j++) {
        const space = WS.test(d[j]);
        if (space && gap) continue;
        if (!space && join && !gap) { virt.add(chars.length); chars.push(' '); node.push(n); off.push(j); }
        join = false;
        chars.push(space ? ' ' : d[j]); node.push(n); off.push(j);
        gap = space;
      }
    }
  }
  return { text: chars.join(''), node, off, virt };
}

// Where the words of a highlight are in a text: { start, end, exact } or null.
// e is a stored highlight ({ q, p, x, o }) or the short form of a share link ({ a, z, l, p, x }: the first words, the last words, the length).
// First the exact words. If Mark changed a word inside a long passage, its first and last 40 characters still find it (exact: false).
// When the words occur more than once, the characters around them (p before, x after) choose, then the old place (o).
// The characters around a passage also find it when a word in it was changed, doubled or missed (exact: false): all of p, then all of x, when each has 16 or more.
// If a second change sits in the far half of p or x, the 16 characters next to the passage on each side do the same, but only when the exact words are nowhere: in repetitive text those 16 can stand around other words.
// A share link stores only 16 characters on each side, so for a link those are all of p and x, and they can win over exact words by the rule below.
// The span between them must be within 12 characters or 15% of the old length. The one nearest to the old length wins, then the one nearest to o.
// A share link has no o: two spans that are equally near to its length give none.
// Such a span also wins over exact words that have neither all of p before them nor all of x after them, because a corrected slip can still stand elsewhere in the section.
// Exact words with all of p or all of x next to them stay: the change is then on their other side, and the span would lose or gain a word at that edge.
export function locate(text, e) {
  const q = squash(e.q), p = e.p ?? '', x = e.x ?? '', o = e.o ?? 0;
  const fit = (start, end) => {
    let sp = 0, sx = 0;
    while (sp < p.length && text[start - 1 - sp] === p[p.length - 1 - sp]) sp++;
    while (sx < x.length && text[end + sx] === x[sx]) sx++;
    return { s: sp + sx, held: sp === p.length || sx === x.length };
  };
  let best = null;
  const offer = (start, end, exact) => {
    const f = fit(start, end);
    if (!best || f.s > best.s || (f.s === best.s && Math.abs(start - o) < Math.abs(best.start - o))) best = { start, end, exact, ...f };
  };
  if (q) for (let i = text.indexOf(q), n = 0; i >= 0 && n < 5000; i = text.indexOf(q, i + 1), n++) offer(i, i + q.length, true);
  if (!best) {
    const a = e.a ?? (q.length >= 80 ? q.slice(0, 40) : ''), z = e.z ?? (q.length >= 80 ? q.slice(-40) : '');
    const len = e.l ?? q.length;
    // The last words can occur more than once after the first words: take the end that gives the length nearest to the old one.
    if (a && z) for (let i = text.indexOf(a), n = 0; i >= 0 && n < 5000; i = text.indexOf(a, i + 1), n++) {
      let end = -1;
      for (let j = text.indexOf(z, i + a.length), m = 0; j >= 0 && j + z.length - i <= len * 1.5 + 40 && m < 200; j = text.indexOf(z, j + 1), m++) {
        if (end < 0 || Math.abs(j + z.length - i - len) < Math.abs(end - i - len)) end = j + z.length;
      }
      if (end >= 0) offer(i, end, false);
    }
  }
  if (p.length >= 16 && x.length >= 16 && (!best || (best.exact && !best.held))) {
    const len = e.l ?? q.length, slack = Math.max(12, len * 0.15);
    const between = (before, after) => {
      let near = null, off = Infinity, tie = false;
      for (let i = text.indexOf(before), n = 0; i >= 0 && n < 5000; i = text.indexOf(before, i + 1), n++) {
        const start = i + before.length;
        for (let end = text.indexOf(after, start + Math.max(1, Math.ceil(len - slack))); end >= 0 && end - start <= len + slack; end = text.indexOf(after, end + 1)) {
          if (!text.slice(start, end).trim()) continue;
          const d = Math.abs(end - start - len);
          if (d === off) tie = true;
          if (d < off) tie = false;
          if (d < off || (d === off && Math.abs(start - o) < Math.abs(near.start - o))) { near = { start, end, exact: false }; off = d; }
        }
      }
      return near && !(tie && e.o === undefined) ? near : null;
    };
    best = between(p, x) ?? (!best && (p.length > 16 || x.length > 16) ? between(p.slice(-16), x.slice(0, 16)) : null) ?? best;
  }
  return best && { start: best.start, end: best.end, exact: best.exact };
}

// What to store for the characters [start, end) of an index: the words, and the 32 characters on each side. White space at the ends is cut. null when nothing is left.
export function quoteAt(index, start, end) {
  const t = index.text;
  while (start < end && t[start] === ' ') start++;
  while (end > start && t[end - 1] === ' ') end--;
  if (end <= start) return null;
  return { q: t.slice(start, end), p: t.slice(Math.max(0, start - 32), start), x: t.slice(end, end + 32), o: start, start, end };
}

// The characters of the index that a DOM range holds (a reader's selection): [start, end). Characters are in page order, so a binary search finds each end.
export function spanOf(index, range) {
  const side = (i, add) => { try { return range.comparePoint(index.node[i], index.off[i] + add); } catch { return -1; } };
  const first = (test) => { let lo = 0, hi = index.text.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (test(mid)) hi = mid; else lo = mid + 1; } return lo; };
  let start = first((i) => side(i, 0) >= 0);
  const end = first((i) => side(i, 1) > 0);
  while (start < end && index.virt.has(start)) start++;
  return { start, end };
}

// A DOM range for the characters [start, end), for a scroll or for the place of a box.
export function rangeOf(index, start, end) {
  const r = index.node[start].ownerDocument.createRange();
  r.setStart(index.node[start], index.off[start]);
  r.setEnd(index.node[end - 1], index.off[end - 1] + 1);
  return r;
}

// Cuts the spans of several highlights ([{ id, start, end }]) into pieces that each sit in one text node and do not overlap: [{ node, from, to, ids }], in page order.
// Wrap them from the last piece to the first, so that the offsets of the earlier pieces stay true.
export function pieces(index, spans) {
  const cuts = [...new Set(spans.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  const out = [];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const a = cuts[c], b = cuts[c + 1];
    const ids = spans.filter((s) => s.start <= a && s.end >= b).map((s) => s.id);
    if (!ids.length) continue;
    for (let i = a; i < b;) {
      if (index.virt.has(i)) { i++; continue; }
      let j = i;
      while (j + 1 < b && index.node[j + 1] === index.node[i] && !index.virt.has(j + 1)) j++;
      out.push({ node: index.node[i], from: index.off[i], to: index.off[j] + 1, ids });
      i = j + 1;
    }
  }
  return out;
}
