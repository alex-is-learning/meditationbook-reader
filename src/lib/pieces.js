import { createHash } from 'node:crypto';
import { bySection } from './book.js';

// A guide shows short pieces of Mark's text. The repo must hold none of his words, so a guide names a piece by its section,
// by the number of words on each side of one word, and by a hash of the piece. If Mark changes the sentence, no piece has
// that hash, the guide gets null and leaves the example out.
const BLOCK_END = /<\/(?:p|li|h[1-6]|blockquote|td|th|dt|dd|pre|div)>|<br\s*\/?>/gi;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, n) => {
  if (n[0] !== '#') return NAMED[n.toLowerCase()] ?? m;
  return String.fromCodePoint(/^#x/i.test(n) ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10));
});
const linesOf = (s) => [s.html, ...(s.subItems ?? []).map((x) => x.html)].filter(Boolean).join('\n')
  .replace(BLOCK_END, '\n').replace(/<[^>]+>/g, '').split('\n')
  .map((l) => decode(l).replace(/\s+/g, ' ').trim()).filter(Boolean);

export const hashOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

// Each piece around `word` in a section, `before` whole words to its left and `after` to its right, inside one block of text.
export function piecesIn(section, word, before, after) {
  const s = bySection.get(section);
  if (!s) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
  const out = [];
  for (const line of linesOf(s)) {
    for (const m of line.matchAll(re)) {
      const pre = line.slice(0, m.index).split(' ').slice(-before - 1).join(' ');
      const post = line.slice(m.index + m[0].length).split(' ').slice(0, after + 1).join(' ');
      out.push({ pre, word: m[0], post, text: pre + m[0] + post, from: s });
    }
  }
  return out;
}

export const pieceOf = ({ section, word, before, after, sha }) =>
  piecesIn(section, word, before, after).find((p) => hashOf(p.text) === sha) ?? null;
