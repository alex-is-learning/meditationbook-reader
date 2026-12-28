// Footnote marks. Mark writes a footnote by hand: a mark after a word ("involution*", "the better**", "[*]", "[7]")
// and, later in the same section, a line that starts with the same mark. The build puts a link around each mark of
// such a pair, and changes no character of his text. A mark with no footnote line after it stays plain text.

const TOKEN = /<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</g;
const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const VOID = new Set(['br', 'hr', 'img', 'wbr', 'input', 'col', 'source']);
// A mark inside one of these gets no link. A link cannot hold a link, and a heading is also a row and a title elsewhere.
const BAD = new Set(['a', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'script', 'style', 'button']);
// Each of these starts a new line of text. A footnote line is a line that starts with a mark.
const BREAK = new Set(['p', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'blockquote', 'div', 'section', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr', 'br', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'figcaption', 'details', 'summary']);

// The same length as the input, with each entity as its own character, so that the tests below see `"` and not `;`.
const mask = (text) => text.replace(ENTITY, (e) => {
  const name = e.slice(1, -1);
  let ch;
  if (name[0] === '#') {
    const cp = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    ch = cp > 31 && cp < 0xd800 ? String.fromCharCode(cp) : 'a';
  }
  else ch = NAMED[name.toLowerCase()] ?? 'a';
  if ('*[]()'.includes(ch)) ch = 'a';
  return ch.repeat(e.length);
});

const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;
const AFTER = /[\s.,;:!?)\]"'\u201d\u2019\u2014\u2026]/;
const OPEN = '([{\u201c\u2018';
const PAIR = { '[': ']', '(': ')' };

function linesOf(parts) {
  const lines = [];
  let line = null;
  // `under` counts the headings so far. Each part also starts under a heading of its own.
  let under = 0;
  const next = () => { line = null; };
  const tokens = parts.map((html, part) => {
    const toks = html.match(TOKEN) ?? [];
    const bad = {};
    let badDepth = 0, depth = 0;
    under++;
    next();
    toks.forEach((tok, at) => {
      if (tok[0] === '<' && tok.length > 1) {
        const m = tok.match(/^<(\/?)([a-zA-Z][\w-]*)/);
        if (!m) return;
        const n = m[2].toLowerCase();
        if (!VOID.has(n) && !tok.endsWith('/>')) depth = Math.max(0, depth + (m[1] ? -1 : 1));
        if (BAD.has(n)) {
          const was = bad[n] ?? 0, now = Math.max(0, was + (m[1] ? -1 : 1));
          bad[n] = now;
          badDepth += now - was;
        }
        if (BREAK.has(n)) next();
        if (/^h[1-6]$/.test(n) && !m[1]) under++;
        return;
      }
      if (!line) { line = { text: '', pieces: [], under }; lines.push(line); }
      // Bare text at the top of a block of prose gets no link: Paragraph mode takes each element there as one unit.
      line.pieces.push({ part, at, from: line.text.length, to: line.text.length + tok.length, ok: depth > 0 && badDepth === 0 });
      line.text += mask(tok);
    });
    return toks;
  });
  return { lines, tokens };
}

// The marks of one line: at most one footnote start, and each reference.
function marksOf(line) {
  const t = line.text;
  const lead = t.match(/^\s*/)[0].length;
  const whole = (from, to) => line.pieces.find((p) => p.ok && p.from <= from && to <= p.to);
  const out = { def: null, refs: [] };
  let ownEnd = -1;

  const star = t.slice(lead).match(/^([(\[]?)(\*{1,6})(?!\*)([)\]]?)/);
  const num = t.slice(lead).match(/^\[(\d{1,3})\]/);
  if (star) {
    const boxed = star[1] && star[3] === PAIR[star[1]];
    const from = lead + (boxed ? 0 : star[1].length);
    const to = lead + star[1].length + star[2].length + (boxed ? 1 : 0);
    const rest = t.slice(lead + star[0].length);
    if (WORD.test(rest) && whole(from, to)) { out.def = { key: star[2], from, to }; ownEnd = lead + star[0].length; }
  }
  else if (num) {
    const from = lead, to = lead + num[0].length;
    if (WORD.test(t.slice(to)) && whole(from, to)) { out.def = { key: num[1], from, to }; ownEnd = to; }
  }

  const open = {};
  for (const m of t.matchAll(/(?<!\*)\*{1,6}(?!\*)/g)) {
    const from = m.index, to = from + m[0].length, key = m[0];
    if (from < ownEnd) continue;
    const prev = from > 0 ? t[from - 1] : '', after = to < t.length ? t[to] : '';
    const free = prev === '' || SPACE.test(prev);
    const ends = after === '' || AFTER.test(after);
    // "[*]" and "(*)" after some text
    if (PAIR[prev] && after === PAIR[prev] && from - 1 > lead) {
      if (whole(from - 1, to + 1)) out.refs.push({ key, from: from - 1, to: to + 1 });
      continue;
    }
    // "*how* you think": the first mark opens, and the second one closes. Neither is a footnote mark.
    if ((free || OPEN.includes(prev)) && after !== '' && !ends) { open[key] = (open[key] ?? 0) + 1; continue; }
    if (!ends) continue;
    const attached = !free && !OPEN.includes(prev);
    if (attached && open[key]) { open[key]--; continue; }
    const closes = after === ']' || after === ')';
    if (!(attached || (closes && !OPEN.includes(prev)) || (free && prev !== '' && key.length > 1))) continue;
    if (whole(from, to)) out.refs.push({ key, from, to });
  }
  for (const m of t.matchAll(/\[(\d{1,3})\]/g)) {
    const from = m.index, to = from + m[0].length;
    if (from < ownEnd || from <= lead) continue;
    if (whole(from, to)) out.refs.push({ key: m[1], from, to });
  }
  // A footnote line that uses its own mark again ("* = empty* and impermanent*") does not point at itself.
  if (out.def) out.refs = out.refs.filter((r) => r.key !== out.def.key);
  return out;
}

const added = /<a class="fn(?:-back)?" (?:id="fnr?-\d+(?:-\d+)?" )?href="#fnr?-\d+" data-fn="\d+">([^<]*)<\/a>/g;
export const stripFootnotes = (html) => html.replace(added, '$1');

// One marker for one page, so that the numbers do not repeat on it. Call it once for each group of HTML strings
// that is one section: a mark finds its footnote line only inside its own group.
export const footnoteMarker = () => {
  let count = 0;
  return (parts) => {
    const start = count;
    const { lines, tokens } = linesOf(parts);
    const marks = lines.map(marksOf);
    const defs = [];
    marks.forEach((m, i) => { if (m.def) defs.push({ ...m.def, line: i, under: lines[i].under, refs: [] }); });
    if (!defs.length) return parts;
    const NEAR = 3;
    marks.forEach((m, i) => {
      for (const r of m.refs) {
        let d;
        if (/^\d/.test(r.key)) {
          const later = defs.filter((x) => x.line > i && x.key === r.key);
          // "[1]" can be a note right under its paragraph and also the first line of the list at the end of the section.
          // The note under the paragraph takes only a number that is near it.
          d = later.find((x, k) => k === later.length - 1 || x.line - i <= NEAR);
          // A numbered note can stand before its number in the text.
          d ??= defs.findLast((x) => x.line < i && x.key === r.key);
        }
        // An asterisk finds its line only under its own heading: a later line that starts with "*" is too often something else.
        else d = defs.find((x) => x.line > i && x.key === r.key && x.under === lines[i].under);
        if (d) d.refs.push({ ...r, line: i });
      }
    });
    const edits = [];
    for (const d of defs) {
      if (!d.refs.length) continue;
      const n = ++count;
      edits.push({ line: d.line, from: d.from, to: d.to, open: `<a class="fn-back" id="fn-${n}" href="#fnr-${n}" data-fn="${n}">` });
      d.refs.forEach((r, j) => edits.push({ line: r.line, from: r.from, to: r.to, open: `<a class="fn" id="fnr-${n}${j ? `-${j + 1}` : ''}" href="#fn-${n}" data-fn="${n}">` }));
    }
    if (!edits.length) return parts;
    // From the end of each line to its start, so that an edit does not move the place of the next one.
    edits.sort((a, b) => b.line - a.line || b.from - a.from);
    for (const e of edits) {
      const p = lines[e.line].pieces.find((x) => x.ok && x.from <= e.from && e.to <= x.to);
      const toks = tokens[p.part];
      const raw = toks[p.at];
      const a = e.from - p.from, b = e.to - p.from;
      toks[p.at] = `${raw.slice(0, a)}${e.open}${raw.slice(a, b)}</a>${raw.slice(b)}`;
      // The piece is longer now. A later edit in this piece is before this one, so its place is the same.
    }
    const out = tokens.map((toks) => toks.join(''));
    if (out.some((html, i) => stripFootnotes(html) !== parts[i])) {
      console.warn('WARNING: the footnote marker changed the text of a section, so that section has no footnote links');
      count = start;
      return parts;
    }
    return out;
  };
};
