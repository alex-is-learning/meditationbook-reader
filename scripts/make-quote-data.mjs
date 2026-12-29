// The words of each section, as the browser's textOf() in hl-text.js gives them: dist/quote/s/<section id>.json = { t, i }.
// t is the text of the section, and i lists its italic parts as [start, end) pairs.
// The link card of a quote (api/quote-card.js) draws only characters of t, so a link to this site cannot show words that are not in the book.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { ITALIC } from '../lib/quote-code.js';

const DIST = process.env.DIST_DIR ?? 'dist';
const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());
const WS = /\s/;

// The same rule as textOf in hl-text.js, on a cheerio document: only the [data-book] elements, each run of white space as one space,
// one space between two blocks that have none, and nothing of an element with [data-hl-ui].
export function textOf($, article) {
  const blocks = article.find('[data-book]').toArray().filter((el) => !$(el).parent().closest('[data-book]').length);
  const chars = [], slant = [];
  let gap = true;
  for (const el of blocks) {
    let join = chars.length > 0;
    const walk = (n, it) => {
      if (n.type === 'text') {
        const d = n.data;
        for (let j = 0; j < d.length; j++) {
          const space = WS.test(d[j]);
          if (space && gap) continue;
          if (!space && join && !gap) { chars.push(' '); slant.push(false); }
          join = false;
          chars.push(space ? ' ' : d[j]); slant.push(it && !space);
          gap = space;
        }
      } else if (n.children && !(n.attribs && 'data-hl-ui' in n.attribs)) for (const c of n.children) walk(c, it || ITALIC.includes(n.name));
    };
    walk(el, false);
  }
  // A range holds no space at its ends. runsOf() in lib/quote-code.js decides about the spaces.
  const i = [];
  for (let k = 0; k < slant.length; k++) if (slant[k]) { let e = k; while (slant[e + 1]) e++; i.push([k, e + 1]); k = e; }
  return { t: chars.join(''), i };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  mkdirSync(`${DIST}/quote/s`, { recursive: true });
  let n = 0, bytes = 0;
  for (const v of dirs(`${DIST}/v`)) for (const slug of dirs(`${DIST}/v/${v}`)) {
    const $ = cheerio.load(readFileSync(`${DIST}/v/${v}/${slug}/index.html`, 'utf8'));
    const id = $('[data-mark]').first().attr('data-mark');
    const article = $('article.page').first();
    if (!id || !article.length) continue;
    const text = JSON.stringify(textOf($, article));
    writeFileSync(`${DIST}/quote/s/${id}.json`, text);
    n++; bytes += text.length;
  }
  console.log(`quote data: ${n} sections, ${bytes} bytes`);
}
