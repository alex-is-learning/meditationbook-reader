// Folds. A reader can fold the text below a heading of a section page, and the build marks each line that can fold:
// a real heading, or a paragraph that is bold or italic from its first word to its last, which is the other way Mark writes a heading.
// The build adds two attributes to such a line and changes no character of his text.
// The name of a speaker in a dialogue is also such a paragraph, and it is not a fold line.
import { keyOfText } from '../scripts/hl-blocks.js';
import { squash } from '../scripts/hl-text.js';

const TOKEN = /<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</g;
const VOID = new Set(['br', 'hr', 'img', 'wbr', 'input', 'col', 'source']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const WORD = /[\p{L}\p{N}]/u;
const MAX_WORDS = 20;
const BOLD = 7, ITALIC = 8;
const STRONG = new Set(['strong', 'b']), EM = new Set(['em', 'i']);

const char = (n) => (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ');
const plain = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]*));/gi, (e, dec, hex, name) => (dec ? char(+dec) : hex ? char(parseInt(hex, 16)) : NAMED[name.toLowerCase()] ?? e));
const wordsOf = (html) => plain((html.match(TOKEN) ?? []).filter((t) => t[0] !== '<' || t.length === 1).join(''));

// The elements at the top level of one block of his text, and whether the block has bare text there.
function topOf(html) {
  const toks = html.match(TOKEN) ?? [];
  const els = [];
  let depth = 0, strong = 0, em = 0, cur = null, bare = false;
  toks.forEach((tok, at) => {
    if (tok.startsWith('<!--')) return;
    const m = tok[0] === '<' && tok.length > 1 ? tok.match(/^<(\/?)([a-zA-Z][\w-]*)/) : null;
    if (!m) {
      if (!cur) { if (tok.trim()) bare = true; return; }
      const text = plain(tok);
      const n = text.replace(/[\s:]/g, '').length;
      cur.text += text;
      cur.chars += n;
      if (strong) cur.inBold += n;
      if (em) cur.inItalic += n;
      return;
    }
    const name = m[2].toLowerCase(), single = VOID.has(name) || tok.endsWith('/>');
    if (m[1]) {
      depth = Math.max(0, depth - 1);
      if (STRONG.has(name)) strong = Math.max(0, strong - 1);
      if (EM.has(name)) em = Math.max(0, em - 1);
      if (depth === 0) cur = null;
      return;
    }
    if (depth === 0) { cur = { at, tag: name, text: '', chars: 0, inBold: 0, inItalic: 0 }; els.push(cur); if (single) cur = null; }
    if (!single) { depth++; if (STRONG.has(name)) strong++; if (EM.has(name)) em++; }
  });
  return { toks, els, bare };
}

// A lead line: 7 for an all-bold paragraph, 8 for an all-italic one, 0 for each other element.
const leadLine = (el) => (el.tag !== 'p' || !el.chars || squash(el.text).split(' ').length > MAX_WORDS ? 0 : el.inBold === el.chars ? BOLD : el.inItalic === el.chars ? ITALIC : 0);
// "S", "PK", "(L)", "[A]", "Mark", "Mark 11:55 AM": who speaks, not what comes next.
const speaker = (text) => { const t = squash(text).replace(/\s*:$/, ''); return /^[([]?[A-Z]{1,3}[)\]]?$/.test(t) || t === 'Mark' || /(?:^|\D)\d{1,2}:\d{2}(?!\d)/.test(t); };

// One call is for one page: `body` is the text of the section and `parts` are its parts ({ heading, html }), each already with its other marks.
// Returns { body, parts: [{ html, fold }] }, where `fold` is { level, key } for the heading of a part that can fold, or null.
export function markFolds({ id, title, off = false, body = '', parts = [] }) {
  if (off) return { body, parts: parts.map((p) => ({ html: p.html, fold: null })) };
  const blocks = [body, ...parts.map((p) => p.html)].map(topOf);
  const texts = blocks.flatMap((b) => b.els.filter(leadLine)).map((el) => squash(el.text));
  const repeats = texts.filter((t, i) => texts.some((u, j) => j !== i && u === t)).length;
  const talk = /dialogue/i.test(title) || (texts.length > 0 && repeats / texts.length >= 0.4);
  const seen = new Map();
  const keyOf = (text) => { const k = keyOfText(squash(text)); const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return n > 1 ? `${k}-${n}` : k; };
  // A line of dashes is a rule and not a heading, so a fold line has a letter or a digit.
  const levelOf = (el) => (!WORD.test(el.text) ? 0 : /^h[2-6]$/.test(el.tag) ? Number(el.tag[1]) : talk || speaker(el.text) ? 0 : leadLine(el));

  const mark = ({ toks, els, bare }, html) => {
    if (bare || !els.length || html.includes('data-fold=')) return html;
    // From the last line to the first: a line with nothing below it is not a fold line, and then it ends no range.
    const lines = new Map();
    for (let i = els.length - 1; i >= 0; i--) {
      const level = levelOf(els[i]);
      if (!level) continue;
      let end = i + 1;
      while (end < els.length && !(lines.get(end) <= level)) end++;
      if (els.slice(i + 1, end).some((x) => WORD.test(x.text))) lines.set(i, level);
    }
    if (!lines.size) return html;
    const out = [...toks];
    for (const i of [...lines.keys()].sort((a, b) => a - b)) out[els[i].at] = out[els[i].at].replace(/^<[a-zA-Z][\w-]*/, (t) => `${t} data-fold="${lines.get(i)}" data-fk="${keyOf(els[i].text)}"`);
    const done = out.join('');
    if (done.replace(/ data-fold="\d" data-fk="[0-9a-z-]+"/g, '') !== html) { console.warn(`WARNING: folds: the marked text of "${id}" is not its text, so it has no fold lines`); return html; }
    return done;
  };

  const out = { body: mark(blocks[0], body), parts: [] };
  parts.forEach((p, n) => {
    const fold = WORD.test(wordsOf(p.heading)) && WORD.test(wordsOf(p.html)) ? { level: 2, key: keyOf(wordsOf(p.heading)) } : null;
    out.parts.push({ fold, html: mark(blocks[n + 1], p.html) });
  });
  return out;
}
