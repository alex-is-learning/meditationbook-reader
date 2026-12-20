// "Most highlighted": the site counts highlights for each paragraph, with no link to a reader.
// A paragraph is known by a short key made from its own words, so the count holds no text of the book and no text of a reader.
// When Mark changes a paragraph, its key changes and its count starts again.
import { squash } from './hl-text.js';

export const BLOCKS = 'p, li, blockquote, h1, h2, h3, h4, h5, h6, dd, dt, pre, td, th';
export const KEY = /^[0-9a-z]{6,13}$/;

// cyrb53: a small hash that is not a secret. The same words give the same key in each browser.
function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

// The words of one block without the lists inside it, so that a new sub-item does not change the key of its parent item.
export function ownText(el) {
  const copy = el.cloneNode(true);
  for (const x of copy.querySelectorAll('ul, ol, [data-hl-ui]')) x.remove();
  return squash(copy.textContent);
}
export const keyOfText = (text) => hash(text).toString(36).padStart(8, '0');
export const blockKey = (el) => keyOfText(ownText(el));

// The block of a text node: the nearest block element inside Mark's text, or the [data-book] element itself.
export function blockOf(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  const block = el?.closest(BLOCKS);
  return block?.closest('[data-book]') ? block : el?.closest('[data-book]') ?? null;
}

// The keys of the blocks that the characters [start, end) of an index (textOf) touch, at most `max`, in page order.
export function keysOf(index, start, end, max = 6) {
  const seen = new Set();
  for (let i = start; i < end && seen.size < max; i++) { if (index.text[i] === ' ') continue; const b = blockOf(index.node[i]); if (b && ownText(b)) seen.add(b); }
  return [...seen].map(blockKey);
}

// A block of a page by its key, or null. The list page reads the words of a counted paragraph from the site's own page with this.
export function findBlock(root, key) {
  for (const el of root.querySelectorAll(`[data-book], [data-book] :is(${BLOCKS})`)) if (blockKey(el) === key) return el;
  return null;
}
