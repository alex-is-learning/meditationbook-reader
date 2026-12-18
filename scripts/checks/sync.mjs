// The cases that a browser test cannot reach: input that the page never sends, and two devices at the same moment.
import { handle, keyOf } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';
import { merge } from '../../lib/merge.js';

let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const store = memoryStore();
const call = async (body, method = 'POST') => {
  const r = await handle(new Request('http://x/api/sync/', { method, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }), store);
  return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') };
};
const code = 'K7QM2XPA9RTDHW4E';
const t = (h) => `2026-01-01T${String(h).padStart(2, '0')}:00:00.000Z`;

ok('a code that no device made finds nothing', (await call({ code, read: { p1: t(1) } })).status === 404 && store.map.size === 0);
const first = await call({ code, make: true, read: { p1: t(1), p2: t(1) } });
ok('the device that made the code starts the record, and the answer is not cached', first.status === 200 && Object.keys(first.body.read).join() === 'p1,p2' && first.cache === 'no-store');
const second = await call({ code, read: { p3: t(2) }, unread: { p1: t(3) } });
ok('a second device adds a tick and an un-tick', second.status === 200 && Object.keys(second.body.read).join() === 'p2,p3' && second.body.unread.p1 === t(3));
ok('an older tick does not undo a newer un-tick', !(await call({ code, read: { p1: t(2) } })).body.read.p1);
ok('a newer tick does', (await call({ code, read: { p1: t(4) } })).body.read.p1 === t(4));
ok('a section name with other letters and signs is kept', (await call({ code, read: { 'ünï/cödé: 見る': t(1) } })).body.read['ünï/cödé: 見る'] === t(1));
const odd = await call({ code, read: { constructor: t(1), toString: t(1) }, unread: { valueOf: t(1) } });
ok('a section named like a built-in word acts like each other section', odd.body.read.constructor === t(1) && odd.body.read.toString === t(1) && odd.body.unread.valueOf === t(1) && !Object.hasOwn((await call({ code, unread: { constructor: t(2), toString: t(2) }, read: { valueOf: t(2) } })).body.read, 'constructor'));
const [a, b] = [{ read: { x: t(1) }, unread: { y: t(5) } }, { read: { y: t(5), z: t(2) }, unread: { x: t(3) } }];
ok('two devices get the same result in either order, and a tick wins a tie', JSON.stringify(merge(a, b).read) === JSON.stringify({ y: t(5), z: t(2) }) && JSON.stringify(Object.entries(merge(b, a).read).sort()) === JSON.stringify(Object.entries(merge(a, b).read).sort()) && merge(a, b).unread.x === t(3));
const future = await call({ code, read: { p9: '2999-01-01T00:00:00.000Z' } });
ok('a time in the future becomes now', future.body.read.p9 < '2999' && future.body.read.p9 > '2026');
ok('the record is a hash of the code with the ticks, and nothing else', store.map.size === 1 && [...store.map.keys()][0] === keyOf(code) && !JSON.stringify([...store.map]).includes(code) && Object.keys(JSON.parse(store.map.get(keyOf(code)))).join() === 'read,unread');

const before = store.map.get(keyOf(code));
const refused = [
  ['a code with a wrong shape', { code: 'short', read: {} }, 400],
  ['a code with a letter that codes do not use', { code: 'K7QM2XPA9RTDHW4U', read: {} }, 400],
  ['no code', { read: { p1: t(1) } }, 400],
  ['text that is not JSON', '{nope', 400],
  ['a section name with a line break', { code, read: { 'a\nb': t(1) } }, 400],
  ['a section name of 201 characters', { code, read: { ['x'.repeat(201)]: t(1) } }, 400],
  ['the section name __proto__', { code, read: { ['__proto__']: t(1) } }, 400],
  ['a time in another format', { code, read: { p1: '2026-01-01' } }, 400],
  ['a list in place of ticks', { code, read: [t(1)] }, 400],
  ['a body over 60 KB', { code, read: Object.fromEntries(Array.from({ length: 1500 }, (_, i) => [`s${i}`.padEnd(40, 'x'), t(1)])) }, 413],
  ['more than 2,000 marks', { code, read: Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`s${i}`, t(1)])) }, 413],
];
for (const [name, body, status] of refused) ok(`refused: ${name}`, (await call(body)).status === status);
ok('refused: a request that is not a POST', (await call(null, 'GET')).status === 405);
ok('a refused request changes nothing', store.map.get(keyOf(code)) === before);
ok('"forget" deletes the record', (await call({ code, forget: true })).body.forgotten === true && store.map.size === 0);
ok('a device with the old code then finds nothing', (await call({ code, read: { p1: t(1) } })).status === 404);

console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
