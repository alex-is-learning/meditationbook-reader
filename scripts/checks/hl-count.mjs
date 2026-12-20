// The count for "most highlighted", in Chrome: a highlight that is old enough is sent once, with the keys of its paragraphs and no words.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { chrome, realKeys } from './chrome.mjs';
import { handlePopular } from '../../lib/popular.js';
import { memoryStore } from '../../lib/store.js';

const popular = memoryStore();
const real = realKeys();
let mode = 200;
let calls = 0;
const bodies = [];
const { open, ok, wait, errors, finish, DIST } = await chrome({
  api: { '/api/popular/': async (request) => { calls++; bodies.push(await request.clone().text()); return mode === 200 || mode === 503 ? handlePopular(request, popular, mode === 503 ? null : real) : new Response('{"error":"down"}', { status: mode }); } },
});
const dirs = readdirSync(`${DIST}/v/1`).filter((d) => statSync(`${DIST}/v/1/${d}`).isDirectory()).slice(0, 60);
const strip = (s) => s.replace(/export /g, '').replace(/^import .*$/gm, '');
const code = ['hl-text.js', 'hl-blocks.js'].map((f) => strip(readFileSync(`src/scripts/${f}`, 'utf8'))).join('\n');

// Two plain paragraphs in a row, with enough words to quote.
const finder = () => {
  const ps = [...document.querySelectorAll('article.page .prose p')];
  const plain = (p) => !p.querySelector('a, mark, code, img') && p.textContent.trim().length >= 120;
  const i = ps.findIndex((p, i) => i + 1 < ps.length && plain(p) && plain(ps[i + 1]) && p.nextElementSibling === ps[i + 1]);
  return i;
};
let route = null, at = -1;
for (const d of dirs) {
  const p = await open(`/v/1/${d}/`);
  at = await p.evaluate(finder);
  await p.close();
  if (at >= 0) { route = `/v/1/${d}/`; break; }
}
ok('found a section page with two plain paragraphs side by side', !!route, route ?? 'none');
if (!route) await finish();

const p = await open(route);
await p.addScriptTag({ content: `${code}\nwindow.__keys = { blockKey, ownText, textOf, keysOf };` });
const info = await p.evaluate((at) => {
  const ps = [...document.querySelectorAll('article.page .prose p')];
  const words = (el, a, b) => el.textContent.replace(/\s+/g, ' ').trim().slice(a, b);
  return {
    s: document.querySelector('[data-mark]').dataset.mark,
    one: words(ps[at], 10, 80),
    two: `${words(ps[at], -40)} ${words(ps[at + 1], 0, 40)}`,
    keyOne: window.__keys.blockKey(ps[at]),
    keyTwo: [window.__keys.blockKey(ps[at]), window.__keys.blockKey(ps[at + 1])],
  };
}, at);
const minutes = (m) => new Date(Date.now() - m * 60_000).toISOString();
const entry = (q, m, n = '') => ({ s: info.s, q, p: '', x: '', o: 0, c: 1, n, at: minutes(m), t: minutes(m) });
const put = (hl) => p.evaluate((hl) => { localStorage.mfcstcm_hl_v1 = JSON.stringify({ hl, gone: {} }); }, hl);
const hlNow = () => p.evaluate(() => JSON.parse(localStorage.mfcstcm_hl_v1).hl);
const counts = () => JSON.parse(popular.map.get('popular/v1.json') ?? '{}');
const reload = async () => { await p.reload({ waitUntil: 'load' }); await wait(2300); };

await put({ aaaaaaaaaaaa: entry(info.one, 11) });
await reload();
ok('a highlight of 11 minutes ago is counted once: the store has the section and one key with count 1', JSON.stringify(counts()) === JSON.stringify({ [info.s]: { [info.keyOne]: 1 } }), JSON.stringify(counts()));
ok('the highlight has k: 1', (await hlNow()).aaaaaaaaaaaa.k === 1);
await reload();
ok('a reload does not count it again', counts()[info.s][info.keyOne] === 1 && calls === 1, `calls ${calls}`);

popular.map.clear(); calls = 0;
await put({ bbbbbbbbbbbb: entry(info.one, 1) });
await reload();
ok('a highlight of 1 minute ago is not counted and is not marked', calls === 0 && popular.map.size === 0 && (await hlNow()).bbbbbbbbbbbb.k === undefined);

popular.map.clear();
await put({ cccccccccccc: entry(info.two, 11) });
await reload();
const two = counts()[info.s] ?? {};
ok('words over two paragraphs give two keys', Object.keys(two).sort().join() === [...info.keyTwo].sort().join() && Object.values(two).every((n) => n === 1), JSON.stringify(two));

popular.map.clear(); calls = 0;
await put({ dddddddddddd: entry('qzx words that the book does not hold vwk', 11) });
await reload();
ok('words that are not on the page are not counted', calls === 0 && popular.map.size === 0 && (await hlNow()).dddddddddddd.k === undefined);

popular.map.clear(); bodies.length = 0;
await put({ eeeeeeeeeeee: entry(info.one, 11, 'zebraquokka note') });
await reload();
const saved = popular.map.get('popular/v1.json');
ok('the stored file holds no word of the quote', !!saved && info.one.split(' ').filter((w) => w.length >= 5).every((w) => !saved.includes(w)) && !saved.includes(info.one));
const sent = bodies.map((b) => JSON.parse(b));
ok('the request is exactly { s, k }, with no word of the quote or the note', sent.length === 1 && Object.keys(sent[0]).sort().join() === 'k,s' && sent[0].s === info.s && sent[0].k.length === 1 && !bodies.join().includes('zebraquokka') && info.one.split(' ').filter((w) => w.length >= 5).every((w) => !bodies.join().includes(w)), bodies.join());

popular.map.clear(); calls = 0; mode = 500;
await put({ ffffffffffff: entry(info.one, 11) });
await reload();
ok('with the endpoint answering 500 nothing changes', calls >= 1 && popular.map.size === 0 && (await hlNow()).ffffffffffff.k === undefined);
const tried = calls;
mode = 200;
await reload();
ok('after a 500 a reload tries again and the count goes in', calls > tried && (await hlNow()).ffffffffffff.k === 1 && counts()[info.s][info.keyOne] === 1);

popular.map.clear(); calls = 0; mode = 503;
await put({ gggggggggggg: entry(info.one, 11) });
await reload();
ok('with no list of keys (503) nothing changes', calls === 1 && popular.map.size === 0 && (await hlNow()).gggggggggggg.k === undefined);
mode = 200;
await reload();
ok('after a 503 a reload tries again and the count goes in', calls === 2 && (await hlNow()).gggggggggggg.k === 1 && counts()[info.s][info.keyOne] === 1);
// The browser logs each 5xx itself; a script error would carry another text.
for (let i = errors.length - 1; i >= 0; i--) if (/status of 50\d/.test(errors[i])) errors.splice(i, 1);
mode = 200;

await p.evaluate(() => localStorage.clear());
await p.close();
await finish();
