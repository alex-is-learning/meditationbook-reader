// The list of real paragraph keys of the built book: dist/hl-keys.json = { <section id>: [key, ...] }.
// The counter (api/popular.js) accepts only a section and a key that are in this list, so its file can never be larger than the book.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { BLOCKS, keyOfText } from '../src/scripts/hl-blocks.js';
import { squash } from '../src/scripts/hl-text.js';

const DIST = process.env.DIST_DIR ?? 'dist';
const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());

// The same rule as ownText in hl-blocks.js, on a cheerio element.
function ownText($, el) {
  const copy = $(el).clone();
  copy.find('ul, ol, [data-hl-ui]').remove();
  return squash(copy.text());
}

const out = {};
for (const n of dirs(`${DIST}/v`)) for (const slug of dirs(`${DIST}/v/${n}`)) {
  const $ = cheerio.load(readFileSync(`${DIST}/v/${n}/${slug}/index.html`, 'utf8'));
  const id = $('[data-mark]').first().attr('data-mark');
  const article = $('article.page').first();
  if (!id || !article.length) continue;
  const keys = new Set();
  article.find(`[data-book], [data-book] :is(${BLOCKS})`).each((_, el) => { const t = ownText($, el); if (t) keys.add(keyOfText(t)); });
  out[id] = [...keys];
}
const text = JSON.stringify(out);
writeFileSync(`${DIST}/hl-keys.json`, text);
console.log(`hl-keys: ${Object.keys(out).length} sections, ${Object.values(out).reduce((n, k) => n + k.length, 0)} keys, ${text.length} bytes`);
