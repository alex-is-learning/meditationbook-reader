// The address of a quote card: /q/<look>/<section id>/<the passage>/ , and the picture of it at .../card.png.
// The passage is the part of a share link after #hlq= (hl-share.js): the words, or the first and last words of a long passage, and the colour.
// Unlike a #hlq link, this address goes to the server, because X reads the picture of a link from the server.
import { shareHash, readShare } from '../src/scripts/hl-share.js';
import { LOOKS } from './quote-draw.js';
import { okId } from './merge.js';

// The elements that make their words italic on a card.
export const ITALIC = ['em', 'i', 'cite', 'dfn', 'var'];

// The characters [start, end) of a text as the runs of a card: [{ t, i }]. slant(k) says whether character k is italic.
// A space is italic only between two italic characters. The page and the server use this one rule.
export function runsOf(text, start, end, slant) {
  const out = [];
  for (let k = start; k < end; k++) {
    const i = text[k] === ' ' ? k > start && k + 1 < end && !!slant(k - 1) && !!slant(k + 1) : !!slant(k);
    if (out.length && out.at(-1).i === i) out.at(-1).t += text[k]; else out.push({ t: text[k], i });
  }
  return out;
}

// A card starts and ends at the edge of a word, because half a word can say the opposite of the whole one ("effort" out of "non-effort", "not" out of "is/not").
// A word here is all the characters between two gaps: "non-effort", "is/not", "10,000", "e.g.", "(re-)print", "-A".
// A gap is a space, a long dash, or two or more hyphens in a row ("this--that").
// A card can leave out the marks before a word (an opening bracket or quote mark) and the marks after it (a full stop, a comma, a closing bracket or quote mark).
// A character with no width counts as not there. Japanese and Chinese have no spaces between words, so a place next to one of their characters is an edge.
const GAP = /[\s\u2012-\u2015]/, OPEN = /[([{"“‘'«]/, CLOSE = /[)\]}"”’'».,;:!?…]/, UNSEEN = /[\u200B-\u200D\u2060]/;
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// The place of the nearest character with a width, from k in the direction of step.
const seen = (text, k, step) => { while (k >= 0 && k < text.length && UNSEEN.test(text[k])) k += step; return k; };
const gapAt = (text, i) => {
  const c = text[i];
  return c === undefined || GAP.test(c) || (c === '-' && (text[i - 1] === '-' || text[i + 1] === '-'));
};
const noSpaces = (text, k) => NO_SPACES.test(text[seen(text, k - 1, -1)] ?? '') || NO_SPACES.test(text[seen(text, k, 1)] ?? '');
// Can a card start at place k of the text? Yes at a gap, and yes when only marks that open are between k and the gap before it.
export function startsWord(text, k) {
  if (gapAt(text, seen(text, k, 1)) || noSpaces(text, k)) return true;
  for (let i = seen(text, k - 1, -1); ; i = seen(text, i - 1, -1)) {
    if (gapAt(text, i)) return true;
    if (!OPEN.test(text[i])) return false;
  }
}
// Can a card end at place k of the text? Yes at a gap, and yes when only marks that close are between k and the gap after it.
export function endsWord(text, k) {
  if (gapAt(text, seen(text, k - 1, -1)) || noSpaces(text, k)) return true;
  for (let i = seen(text, k, 1); ; i = seen(text, i + 1, 1)) {
    if (gapAt(text, i)) return true;
    if (!CLOSE.test(text[i])) return false;
  }
}
// The places [start, end) of a text, made wider to whole words. The maker uses it, and the server gives no card to a link that needs it.
export function wholeWords(text, start, end) {
  // A selection often has a space at one end (a double click takes the space after the word). The space is not a reason to take one more word.
  const blank = (c) => c === ' ' || UNSEEN.test(c);
  while (start < end && blank(text[start])) start++;
  while (end > start && blank(text[end - 1])) end--;
  while (start > 0 && !startsWord(text, start)) start--;
  while (end < text.length && !endsWord(text, end)) end++;
  // "(re-)print": a bracket that opens and closes inside the first word is a part of that word.
  const close = { '(': ')', '[': ']' }[text[start - 1]];
  if (close) {
    const space = text.slice(start, end).search(/\s/), at = text.indexOf(close, start);
    if (at >= 0 && at < (space < 0 ? end : start + space)) start--;
  }
  return [start, end];
}

// e has { q, p, x, c }, as a stored highlight has.
export const quotePath = (look, id, e) => `/q/${LOOKS.includes(look) ? look : LOOKS[0]}/${encodeURIComponent(id)}/${shareHash(e).slice(5)}/`;

// The three parts of an address: { look, id, e, hash } or null. e is in the form that locate() in hl-text.js takes, and hash is the #hlq part for the section page.
export function readQuote(look, id, passage) {
  const e = readShare(`#hlq=${passage ?? ''}`);
  if (!e || !LOOKS.includes(look) || !okId(id) || !/^[A-Za-z0-9-]{1,200}$/.test(id)) return null;
  return { look, id, e, hash: `#hlq=${passage}` };
}
