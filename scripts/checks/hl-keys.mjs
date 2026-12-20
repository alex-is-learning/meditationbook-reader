// The list of real keys (dist/hl-keys.json) against the browser: for each section page, the keys that the page computes are the keys in the list.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { chrome } from './chrome.mjs';

const { base, open, ok, finish, DIST } = await chrome();
const list = JSON.parse(readFileSync(`${DIST}/hl-keys.json`, 'utf8'));
const dirs = (p) => readdirSync(p).filter((d) => statSync(`${p}/${d}`).isDirectory());
const pages = dirs(`${DIST}/v`).flatMap((n) => dirs(`${DIST}/v/${n}`).map((slug) => `/v/${n}/${slug}/`));
const code = ['hl-text.js', 'hl-blocks.js'].map((f) => readFileSync(`src/scripts/${f}`, 'utf8').replace(/export /g, '').replace(/^import .*$/gm, '')).join('\n');

const p = await open('');
await p.evaluateOnNewDocument(`window.__hk = (() => { ${code}\n return { BLOCKS, ownText, blockKey }; })();`);
const compute = () => {
  const { BLOCKS, ownText, blockKey } = window.__hk;
  const article = document.querySelector('article.page');
  const out = new Set();
  for (const el of article.querySelectorAll(`[data-book], [data-book] :is(${BLOCKS})`)) if (ownText(el)) out.add(blockKey(el));
  return { id: document.querySelector('[data-mark]').dataset.mark, keys: [...out] };
};
const differ = [], ids = [];
let keys = 0;
for (const path of pages) {
  await p.goto(base + path, { waitUntil: 'domcontentloaded' });
  const got = await p.evaluate(compute);
  ids.push(got.id);
  const want = new Set(list[got.id] ?? []);
  keys += got.keys.length;
  if (want.size !== got.keys.length || !got.keys.every((k) => want.has(k))) differ.push(`${path} (page ${got.keys.length}, list ${want.size})`);
}
ok(`for each of ${pages.length} section pages the browser's keys are the keys in the list (${keys} keys)`, differ.length === 0, differ.slice(0, 5).join(' | '));
ok('the list holds each section id of the build and nothing else', Object.keys(list).sort().join() === [...new Set(ids)].sort().join() && ids.length === new Set(ids).size && Object.values(list).every((l) => new Set(l).size === l.length), `${Object.keys(list).length} in the list, ${ids.length} pages`);
await finish();
