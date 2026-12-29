// The words that the link card may draw (dist/quote/s/<id>.json) against the browser: for each section page, the same text and the same italic characters.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';
import { ITALIC } from '../../lib/quote-code.js';

const { base, open, ok, finish, DIST } = await chrome();
const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());
const pages = dirs(`${DIST}/v`).flatMap((n) => dirs(`${DIST}/v/${n}`).map((slug) => `/v/${n}/${slug}/`));
const code = readFileSync('src/scripts/hl-text.js', 'utf8').replace(/export /g, '');

const p = await open('');
await p.evaluateOnNewDocument(`window.__qt = (() => { ${code}\n return { textOf }; })();`);
const compute = (italic) => {
  const index = window.__qt.textOf(document.querySelector('article.page'));
  const slant = Array.from({ length: index.text.length }, (_, k) => index.text[k] !== ' ' && !!index.node[k].parentElement.closest(italic));
  const i = [];
  for (let k = 0; k < index.text.length; k++) if (slant[k]) { let e = k; while (slant[e + 1]) e++; i.push([k, e + 1]); k = e; }
  return { id: document.querySelector('[data-mark]').dataset.mark, t: index.text, i };
};
const texts = [], slants = [], ids = [];
let characters = 0, ranges = 0;
for (const path of pages) {
  await p.goto(base + path, { waitUntil: 'domcontentloaded' });
  const got = await p.evaluate(compute, ITALIC.join(', '));
  ids.push(got.id);
  let want = { t: null, i: [] };
  try { want = JSON.parse(readFileSync(`${DIST}/quote/s/${got.id}.json`, 'utf8')); } catch {}
  characters += got.t.length;
  ranges += got.i.length;
  if (want.t !== got.t) {
    let k = 0;
    while (want.t && want.t[k] === got.t[k]) k++;
    texts.push(`${path} at ${k} (page ${got.t.length}, file ${want.t?.length})`);
  }
  if (JSON.stringify(want.i) !== JSON.stringify(got.i)) slants.push(path);
}
ok(`for each of ${pages.length} section pages the browser's text is the text in the file (${characters} characters)`, pages.length > 0 && !texts.length, texts.slice(0, 5).join(' | '));
ok(`the italic characters agree (${ranges} italic parts)`, ranges > 0 && !slants.length, slants.slice(0, 5).join(' | '));
const files = readdirSync(`${DIST}/quote/s`).sort();
ok('the folder holds one file for each section page and no other', files.join() === ids.map((id) => `${id}.json`).sort().join() && new Set(ids).size === ids.length, `${files.length} files, ${ids.length} pages`);
await finish();
