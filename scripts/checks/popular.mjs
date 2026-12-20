// The counter behind "most highlighted": input that the page never sends, and the limits.
import { handlePopular } from '../../lib/popular.js';
import { memoryStore } from '../../lib/store.js';

let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const store = memoryStore();
const FILE = 'popular/v1.json';
const call = async (body, method = 'POST') => {
  const r = await handlePopular(new Request('http://x/api/popular/', { method, body: ['GET', 'HEAD'].includes(method) ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }), store);
  return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') };
};
const stored = () => JSON.parse(store.map.get(FILE) ?? '{}');

const first = await call({ s: 'sec-a', k: ['abcdef12'] });
ok('one POST adds, and the answer is not cached', first.status === 200 && first.body.ok === true && first.cache === 'no-store' && stored()['sec-a'].abcdef12 === 1);
ok('a second POST adds again', (await call({ s: 'sec-a', k: ['abcdef12'] })).status === 200 && stored()['sec-a'].abcdef12 === 2);
await call({ s: 'sec-b', k: ['key111', 'key222'] });
ok('two keys in one request each get one', stored()['sec-b'].key111 === 1 && stored()['sec-b'].key222 === 1);

const before = store.map.get(FILE);
const refused = [
  ['text that is not JSON', '{nope', 400],
  ['no s', { k: ['abcdef'] }, 400],
  ['a bad s (a line break)', { s: 'a\nb', k: ['abcdef'] }, 400],
  ['the s __proto__', { s: '__proto__', k: ['abcdef'] }, 400],
  ['an s with a space', { s: 'a b', k: ['abcdef'] }, 400],
  ['an s with a dot', { s: 'a.b', k: ['abcdef'] }, 400],
  ['an s of 81 characters', { s: 'x'.repeat(81), k: ['abcdef'] }, 400],
  ['an s with a lone surrogate', { s: '\ud800', k: ['abcdef'] }, 400],
  ['k that is not a list', { s: 'sec-a', k: 'abcdef' }, 400],
  ['an empty k', { s: 'sec-a', k: [] }, 400],
  ['7 keys', { s: 'sec-a', k: ['aaaaaa', 'bbbbbb', 'cccccc', 'dddddd', 'eeeeee', 'ffffff', 'gggggg'] }, 400],
  ['a key with a capital letter', { s: 'sec-a', k: ['Abcdef'] }, 400],
  ['a key with a space', { s: 'sec-a', k: ['abc def'] }, 400],
  ['a key that is too short', { s: 'sec-a', k: ['abcde'] }, 400],
  ['a key that is too long', { s: 'sec-a', k: ['abcdefghijklmn'] }, 400],
  ['a key that is a number', { s: 'sec-a', k: [123456] }, 400],
  ['a repeated key', { s: 'sec-a', k: ['abcdef', 'abcdef'] }, 400],
  ['a body over 2,000 bytes', { s: 'sec-a', k: ['abcdef'], pad: 'x'.repeat(2000) }, 413],
];
for (const [name, body, status] of refused) ok(`refused: ${name}`, (await call(body)).status === status);
ok('refused: method PUT', (await call({ s: 'sec-a', k: ['abcdef'] }, 'PUT')).status === 405);
ok('a refused request changes nothing', store.map.get(FILE) === before);

// GET
const big = {};
for (let i = 0; i < 70; i++) big[`s${i % 3}`] = { ...big[`s${i % 3}`], [`k${String(i).padStart(5, '0')}`]: 2 + (i % 5) };
big.one = { single1: 1, single2: 1 };
store.map.set(FILE, JSON.stringify(big));
const top = await call(null, 'GET');
const rows = top.body.top;
ok('GET has the cache header', top.status === 200 && top.cache === 'public, max-age=60, s-maxage=300');
ok('GET has at most 60 rows', rows.length === 60);
ok('GET holds only counts of 2 or more', rows.every((r) => r[2] >= 2) && !rows.some((r) => r[0] === 'one'));
ok('GET is sorted by count, then section, then key', rows.every((r, i) => i === 0 || rows[i - 1][2] > r[2] || (rows[i - 1][2] === r[2] && (rows[i - 1][0] < r[0] || (rows[i - 1][0] === r[0] && rows[i - 1][1] < r[1])))));
store.map.set(FILE, JSON.stringify({ a: { aaaaaa: 1 } }));
ok('GET with no count of 2 gives an empty list', (await call(null, 'GET')).body.top.length === 0);
store.map.delete(FILE);
ok('GET with no file gives an empty list', (await call(null, 'GET')).body.top.length === 0);

// The caps
const fill = (sections, per, count, longest = false) => {
  const out = {};
  for (let i = 0; i < sections; i++) {
    const name = longest ? `s${i}`.padEnd(80, 'x') : `sec-${i}`;
    out[name] = {};
    for (let j = 0; j < per; j++) out[name][longest ? `${i}z${j}`.padStart(13, 'k') : `k${i}x${j.toString(36)}`.padEnd(6, '0')] = count;
  }
  return out;
};
const keysIn = (all) => Object.values(all).reduce((n, list) => n + Object.keys(list).length, 0);

store.map.set(FILE, JSON.stringify(fill(1000, 20, 1_000_000, true)));
ok('the file at both limits, with the largest names and counts, is under 1 MB', keysIn(stored()) === 20_000 && Object.keys(stored()).length === 1000 && store.map.get(FILE).length < 1_000_000, `${store.map.get(FILE).length} bytes`);

store.map.set(FILE, JSON.stringify(fill(1000, 20, 2)));
const filled = store.map.get(FILE);
const over = await call({ s: 'sec-0', k: ['newkey1'] });
ok('a new key above 20,000 gets 507 and changes nothing when no count-1 key can leave', over.status === 507 && store.map.get(FILE) === filled);
ok('a key that exists still counts when the file is full', (await call({ s: 'sec-0', k: [Object.keys(stored()['sec-0'])[0]] })).status === 200);
store.map.set(FILE, JSON.stringify(fill(1000, 20, 2)));
const section1001 = await call({ s: 'newsection', k: ['abcdef'] });
ok('a 1,001st section gets 507 when no count-1 key can leave', section1001.status === 507 && store.map.get(FILE) === filled);

const mixed = fill(1000, 20, 1);
delete mixed['sec-0'];
mixed['sec-1'] = Object.fromEntries(Object.keys(mixed['sec-1']).map((x, i) => [x, i === 0 ? 5 : 1]));
mixed.keep = { keeper: 2 };
delete mixed['sec-2'];
store.map.set(FILE, JSON.stringify(mixed));
const wasFull = keysIn(mixed);
const room = await call({ s: 'fresh', k: ['newkey1', 'newkey2'] });
const after = stored();
ok('a full file drops the count-1 keys and the new counts go in', wasFull > 18_000 && room.status === 200 && after.fresh.newkey1 === 1 && after.fresh.newkey2 === 1);
ok('a count of 2 or more stays, and a section that is then empty leaves', after.keep.keeper === 2 && Object.values(after['sec-1']).join() === '5' && !('sec-3' in after) && Object.keys(after).length === 3);
{
  const full20k = fill(1000, 20, 1);
  store.map.set(FILE, JSON.stringify(full20k));
  const r = await call({ s: 'sec-0', k: ['newkey1'] });
  ok('a file of 20,000 count-1 keys makes room and takes the new key', r.status === 200 && stored()['sec-0'].newkey1 === 1 && keysIn(stored()) === 1);
}
const capped = { s1: { cap001: 1_000_000 } };
store.map.set(FILE, JSON.stringify(capped));
await call({ s: 's1', k: ['cap001'] });
ok('a count stops at 1,000,000', stored().s1.cap001 === 1_000_000);

// content-length is refused before the body is read
{
  const r = await handlePopular(new Request('http://x/api/popular/', { method: 'POST', body: '{}', headers: { 'content-length': '5000' } }), { get: async () => { throw new Error('read'); }, put: async () => { throw new Error('write'); } });
  ok('a content-length above 2,000 is refused with 413', r.status === 413);
}

store.map.clear();
await call({ s: 'sec-a', k: ['abcdef12', 'zz9999'] });
const text = store.map.get(FILE);
const shape = JSON.parse(text);
ok('the stored text is JSON of { section: { key: count } } and nothing else', [...store.map.keys()].join() === FILE && Object.entries(shape).every(([s, keys]) => typeof s === 'string' && Object.entries(keys).every(([k, n]) => /^[0-9a-z]{6,13}$/.test(k) && Number.isInteger(n))));

console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
