import { book, readable, kindOf, onTour } from '../../lib/book.js';

// For a quote card: the sections of each volume with their length, their state and their title.
// [id, words, state, title]: the state is t (on the guided tour), d (draft), s (stub or placeholder) or p (the rest), as the colours of the home page.
const state = (s) => (onTour(s) ? 't' : { draft: 'd', filler: 's' }[kindOf(s)] ?? 'p');
export const GET = () => Response.json({ v: book.volumes.map((v) => ({ n: v.number, s: readable(v.items).map((s) => [s.id, Math.max(s.wordCount, 20), state(s), s.title]) })) });
