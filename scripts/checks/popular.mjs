// The counter behind "most highlighted": it accepts only a section and a key that the built book has, and input that the page never sends.
import { handlePopular } from '../../lib/popular.js';
import { memoryStore } from '../../lib/store.js';

let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const store = memoryStore();
const FILE = 'popular/v1.json';
const many = Array.from({ length: 70 }, (_, i) => `k${String(i).padStart(5, '0')}`);
const valid = new Map([
  ['sec-a', new Set(['abcdef12', 'abcdef', 'aaaaaa', 'bbbbbb', 'cccccc', 'dddddd', 'eeeeee', 'ffffff', 'gggggg', 'zz9999'])],
  ['sec-b', new Set(['key111', 'key222'])],
  ['s0', new Set(many)], ['s1', new Set(many)], ['s2', new Set(many)], ['one', new Set(['single1', 'single2'])],
]);
const call = async (body, method = 'POST', map = valid, headers = {}) => {
  const r = await handlePopular(new Request('http://x/api/popular/', { method, headers, body: ['GET', 'HEAD'].includes(method) ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }), store, map);
  return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') };
};
const stored = () => JSON.parse(store.map.get(FILE) ?? '{}');

const first = await call({ s: 'sec-a', k: ['abcdef12'] });
ok('a real section with a real key counts, and the answer is not cached', first.status === 200 && first.body.ok === true && first.cache === 'no-store' && stored()['sec-a'].abcdef12 === 1);
ok('a second POST adds again', (await call({ s: 'sec-a', k: ['abcdef12'] })).status === 200 && stored()['sec-a'].abcdef12 === 2);
await call({ s: 'sec-b', k: ['key111', 'key222'] });
ok('two keys in one request each get one', stored()['sec-b'].key111 === 1 && stored()['sec-b'].key222 === 1);

const before = store.map.get(FILE);
const refused = [
  ['a real section with a made-up key', { s: 'sec-a', k: ['madeup1'] }, 400],
  ['a section that is not in the map', { s: 'sec-z', k: ['abcdef12'] }, 400],
  ['a real key under another real section', { s: 'sec-b', k: ['abcdef12'] }, 400],
  ['one bad key in a request of three', { s: 'sec-a', k: ['abcdef12', 'abcdef', 'madeup1'] }, 400],
  ['text that is not JSON', '{nope', 400],
  ['no s', { k: ['abcdef'] }, 400],
  ['a bad s (a line break)', { s: 'a\nb', k: ['abcdef'] }, 400],
  ['the s __proto__', { s: '__proto__', k: ['abcdef'] }, 400],
  ['the s constructor', { s: 'constructor', k: ['abcdef'] }, 400],
  ['an s with a lone surrogate', { s: '\ud800', k: ['abcdef'] }, 400],
  ['an s that is not text', { s: 5, k: ['abcdef'] }, 400],
  ['k that is not a list', { s: 'sec-a', k: 'abcdef' }, 400],
  ['an empty k', { s: 'sec-a', k: [] }, 400],
  ['7 keys', { s: 'sec-a', k: ['aaaaaa', 'bbbbbb', 'cccccc', 'dddddd', 'eeeeee', 'ffffff', 'gggggg'] }, 400],
  ['a key with a capital letter', { s: 'sec-a', k: ['Abcdef'] }, 400],
  ['a key with a space', { s: 'sec-a', k: ['abc def'] }, 400],
  ['a key that is a number', { s: 'sec-a', k: [123456] }, 400],
  ['a key named __proto__', { s: 'sec-a', k: ['__proto__'] }, 400],
  ['a repeated key', { s: 'sec-a', k: ['abcdef', 'abcdef'] }, 400],
  ['a body over 2,000 bytes', { s: 'sec-a', k: ['abcdef'], pad: 'x'.repeat(2000) }, 413],
];
for (const [name, body, status] of refused) ok(`refused: ${name}`, (await call(body)).status === status);
ok('refused: method PUT', (await call({ s: 'sec-a', k: ['abcdef'] }, 'PUT')).status === 405);
ok('a content-length above 2,000 is refused before the body is read', (await call('{}', 'POST', valid, { 'content-length': '5000' })).status === 413);
ok('a refused request changes nothing', store.map.get(FILE) === before);

// A file with a section and keys that the book does not have (an old count of a paragraph that Mark changed)
store.map.set(FILE, JSON.stringify({ 'sec-a': { abcdef12: 3, gone0001: 9 }, 'sec-old': { oldkey1: 9 }, 'sec-b': { key111: 2 } }));
const listed = (await call(null, 'GET')).body.top;
ok('GET does not show a section or key that is not in the map', JSON.stringify(listed) === JSON.stringify([['sec-a', 'abcdef12', 3], ['sec-b', 'key111', 2]]), JSON.stringify(listed));
ok('GET alone does not rewrite the file', 'sec-old' in stored());
await call({ s: 'sec-b', k: ['key222'] });
ok('a POST keeps the rows that its list does not have (another build of the site can have another list), and adds its count', JSON.stringify(stored()) === JSON.stringify({ 'sec-a': { abcdef12: 3, gone0001: 9 }, 'sec-old': { oldkey1: 9 }, 'sec-b': { key111: 2, key222: 1 } }), JSON.stringify(stored()));

// GET
const big = {};
for (let i = 0; i < 70; i++) big[`s${i % 3}`] = { ...big[`s${i % 3}`], [many[i]]: 2 + (i % 5) };
big.one = { single1: 1, single2: 1 };
store.map.set(FILE, JSON.stringify(big));
const top = await call(null, 'GET');
const rows = top.body.top;
ok('GET has the cache header', top.status === 200 && top.cache === 'public, max-age=60, s-maxage=300');
ok('GET has at most 60 rows', rows.length === 60);
ok('GET holds only counts of 2 or more', rows.every((r) => r[2] >= 2) && !rows.some((r) => r[0] === 'one'));
ok('GET is sorted by count, then section, then key', rows.every((r, i) => i === 0 || rows[i - 1][2] > r[2] || (rows[i - 1][2] === r[2] && (rows[i - 1][0] < r[0] || (rows[i - 1][0] === r[0] && rows[i - 1][1] < r[1])))));
store.map.set(FILE, JSON.stringify({ 'sec-a': { abcdef12: 1 } }));
ok('GET with no count of 2 gives an empty list', (await call(null, 'GET')).body.top.length === 0);
store.map.delete(FILE);
ok('GET with no file gives an empty list', (await call(null, 'GET')).body.top.length === 0);

store.map.set(FILE, JSON.stringify({ 's1': { [many[0]]: 1_000_000 } }));
await call({ s: 's1', k: [many[0]] });
ok('a count stops at 1,000,000', stored().s1[many[0]] === 1_000_000);

// No map: the loader failed
store.map.clear();
for (const map of [null, {}]) {
  const post = await call({ s: 'sec-a', k: ['abcdef12'] }, 'POST', map);
  const get = await call(null, 'GET', map);
  ok('no map gives 503 for a POST and a GET, and stores nothing', post.status === 503 && post.body.error === 'keys' && get.status === 503 && store.map.size === 0);
}

store.map.clear();
await call({ s: 'sec-a', k: ['abcdef12', 'zz9999'] });
const shape = stored();
ok('the stored text is JSON of { section: { key: count } } and nothing else', [...store.map.keys()].join() === FILE && Object.entries(shape).every(([s, keys]) => typeof s === 'string' && Object.entries(keys).every(([k, n]) => /^[0-9a-z]{6,13}$/.test(k) && Number.isInteger(n))));

console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
