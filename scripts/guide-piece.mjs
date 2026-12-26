// Prints each piece of Mark's text around a word in one section, with the hash that a guide stores for it.
// node scripts/guide-piece.mjs <section id> <word> <words before> <words after>     (after `npm run fetch && npm run compile`)
// The piece goes to the terminal only: a guide keeps the section, the two numbers and the hash, and none of his words.
import { piecesIn, hashOf } from '../src/lib/pieces.js';

const [section, word, before = '6', after = '6'] = process.argv.slice(2);
if (!section || !word) { console.error('use: node scripts/guide-piece.mjs <section id> <word> <words before> <words after>'); process.exit(1); }
const found = piecesIn(section, word, Number(before), Number(after));
if (!found.length) console.log(`no "${word}" in section "${section}"`);
for (const p of found) console.log(`${hashOf(p.text)}  ${p.text}`);
