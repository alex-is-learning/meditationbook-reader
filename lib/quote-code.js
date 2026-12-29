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

// A card never starts or ends inside a word: half a word can say the opposite of the whole one ("effort" out of "non-effort").
// A word is letters and digits, and also one hyphen, slash, full stop, comma, underscore or apostrophe between two of them ("not-self", "10,000", "e.g", "don’t").
// Japanese and Chinese have no spaces between words, so a place between two of their characters is not inside a word.
const WORD = /[\p{L}\p{N}\p{M}]/u, JOIN = /[-\u2011/.,_'’]/, NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const inWord = (c) => c !== undefined && WORD.test(c) && !NO_SPACES.test(c);
export function insideWord(text, k) {
  if (k <= 0 || k >= text.length) return false;
  const before = text[k - 1], after = text[k];
  if (inWord(before)) return inWord(after) || (JOIN.test(after) && inWord(text[k + 1]));
  return JOIN.test(before) && inWord(after) && inWord(text[k - 2]);
}
// The places [start, end) of a text, made wider to whole words. The maker uses it, and the server gives no card to a link that needs it.
export function wholeWords(text, start, end) {
  while (insideWord(text, start)) start--;
  while (insideWord(text, end)) end++;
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
