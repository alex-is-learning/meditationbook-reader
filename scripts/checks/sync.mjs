// The cases that a browser test cannot reach: input that the page never sends, and two devices at the same moment.
import { handle, keyOf } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';
import { merge, mergeHl } from '../../lib/merge.js';
import { seal, unseal } from '../../src/scripts/hl-crypto.js';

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
ok('the record is a hash of the code with the ticks, and nothing else', store.map.size === 1 && [...store.map.keys()][0] === keyOf(code) && !JSON.stringify([...store.map]).includes(code) && Object.keys(JSON.parse(store.map.get(keyOf(code)))).join() === 'read,unread,star,unstar');

// Stars are a second pair of lists with the same rule. They do not touch the ticks, and an older page that sends no star lists cannot change them.
const ticksBefore = JSON.stringify((await call({ code })).body.read);
const starred = await call({ code, star: { p1: t(1), p2: t(1) } });
ok('a device adds two stars, and the ticks do not change', starred.status === 200 && Object.keys(starred.body.star).join() === 'p1,p2' && JSON.stringify(starred.body.read) === ticksBefore);
const unstarred = await call({ code, unstar: { p1: t(3) } });
ok('a second device removes a star', !Object.hasOwn(unstarred.body.star, 'p1') && unstarred.body.unstar.p1 === t(3) && unstarred.body.star.p2 === t(1));
ok('an older star does not undo a newer un-star', !(await call({ code, star: { p1: t(2) } })).body.star.p1);
ok('a newer star does', (await call({ code, star: { p1: t(4) } })).body.star.p1 === t(4));
const older = await call({ code, read: { p7: t(5) }, unread: { p2: t(6) } });
ok('a page from before the stars sends no star lists, and the stars stay as they are', older.status === 200 && older.body.star.p1 === t(4) && older.body.star.p2 === t(1) && older.body.unstar.p1 === undefined && older.body.read.p7 === t(5));
ok('an un-tick of a section leaves its star', older.body.unread.p2 === t(6) && older.body.star.p2 === t(1));
ok('an un-star of a section leaves its tick', (await call({ code, unstar: { p7: t(7) } })).body.read.p7 === t(5));
const kept = JSON.parse(store.map.get(keyOf(code)));
ok('a record from before the stars has no star lists, and the endpoint reads it', await (async () => {
  store.map.set(keyOf(code), JSON.stringify({ read: kept.read, unread: kept.unread }));
  const r = await call({ code, star: { p5: t(1) } });
  store.map.set(keyOf(code), JSON.stringify(kept));
  return r.status === 200 && Object.keys(r.body.star).join() === 'p5' && JSON.stringify(r.body.read) === JSON.stringify(kept.read);
})());

// Highlights and notes: { t, d } for each id, where d is scrambled by the browser. The same rule as for ticks, in lib/merge.js.
const h1 = 'abcdefghjkmn', h2 = 'pqrstuvwxy23';
const entry = (q, n) => ({ s: 'sec', q, p: '', x: '', o: 0, c: 1, n, at: t(1) });
const WORD = 'zephyrquartz', NOTEWORD = 'marmaladeglacier';
const idN = (i) => [...i.toString(23).padStart(12, '0')].map((c) => 'abcdefghjkmnpqrstuvwxyz'[parseInt(c, 23)]).join('');
const hlCall = (extra) => call({ code, ...extra });
const a1 = await hlCall({ hl: { [h1]: { t: t(1), d: await seal(code, entry(`some ${WORD} words`, `a ${NOTEWORD} note`)) } }, hlGone: {}, hlHave: { [h1]: t(1) } });
ok('a device adds a highlight, and its own answer does not send it back', a1.status === 200 && Object.keys(a1.body.hl).length === 0 && Object.keys(a1.body.hlGone).length === 0);
const rawRecord = store.map.get(keyOf(code));
ok('the stored record holds no word of the quote or the note, and the site keeps t and d only', !rawRecord.includes(WORD) && !rawRecord.includes(NOTEWORD) && Object.keys(JSON.parse(rawRecord).hl[h1]).sort().join() === 'd,t');
const b1 = await hlCall({ hl: {}, hlGone: {}, hlHave: {} });
const got = await unseal(code, b1.body.hl[h1]?.d);
ok('a second device with the code gets the highlight and the note', b1.body.hl[h1].t === t(1) && got?.q === `some ${WORD} words` && got?.n === `a ${NOTEWORD} note`);
ok('a wrong code cannot read it', (await unseal('A7QM2XPA9RTDHW4E', b1.body.hl[h1].d)) === null);
const edit = await hlCall({ hl: { [h1]: { t: t(3), d: await seal(code, entry(`some ${WORD} words`, 'edited')) } }, hlGone: {}, hlHave: { [h1]: t(3) } });
ok('an edit on the second device is stored', edit.status === 200 && !JSON.stringify(edit.body.hl).includes('"t"'));
const first1 = await hlCall({ hl: {}, hlGone: {}, hlHave: { [h1]: t(1) } });
ok('the first device, which has the old t, gets the edit', first1.body.hl[h1].t === t(3) && (await unseal(code, first1.body.hl[h1].d)).n === 'edited');
const oldEdit = await hlCall({ hl: { [h1]: { t: t(2), d: await seal(code, entry('older words', 'older')) } }, hlGone: {}, hlHave: { [h1]: t(2) } });
ok('an older edit does not win, and the device is told the newer one', oldEdit.body.hl[h1].t === t(3));
const delOld = await hlCall({ hl: {}, hlGone: { [h1]: t(2) }, hlHave: {} });
ok('a delete older than the entry does not win', delOld.body.hl[h1]?.t === t(3) && !Object.hasOwn(delOld.body.hlGone, h1));
const del = await hlCall({ hl: {}, hlGone: { [h1]: t(4) }, hlHave: {} });
ok('a delete newer than the entry wins, and the answer has no highlight', !Object.hasOwn(del.body.hl, h1) && del.body.hlGone[h1] === t(4));
const back = await hlCall({ hl: { [h1]: { t: t(5), d: await seal(code, entry('again', '')) } }, hlGone: {}, hlHave: { [h1]: t(5) } });
ok('a newer entry beats the delete, and the id is in one list only', !Object.hasOwn(back.body.hlGone, h1) && (await hlCall({ hlHave: { [h1]: t(5) } })).body.hlGone[h1] === undefined);
const lit = await hlCall({ hl: { [h2]: { t: '2999-01-01T00:00:00.000Z', d: await seal(code, entry('future', '')) } }, hlGone: {}, hlHave: { [h2]: '2999-01-01T00:00:00.000Z' } });
ok('a time in the future becomes now, and the device is told the corrected time', lit.body.hl[h2].t < '2999' && lit.body.hl[h2].t > '2026');
await new Promise((r) => setTimeout(r, 5));
ok('a future delete becomes now', (await hlCall({ hl: {}, hlGone: { [h2]: '2999-01-01T00:00:00.000Z' }, hlHave: {} })).body.hlGone[h2] < '2999');
const mergedTie = mergeHl({ hl: { [h1]: { t: t(1), v: 'a' } }, gone: {} }, { hl: { [h1]: { t: t(1), v: 'b' } }, gone: { [h2]: t(1) } });
ok('mergeHl: a tie goes to the first state', mergedTie.hl[h1].v === 'a' && mergedTie.gone[h2] === t(1));
const eachWay = (x, y) => JSON.stringify(Object.entries(mergeHl(x, y).hl).map(([id, e]) => [id, e.t]).sort()) === JSON.stringify(Object.entries(mergeHl(y, x).hl).map(([id, e]) => [id, e.t]).sort());
ok('mergeHl: two devices get the same result in either order', eachWay({ hl: { [h1]: { t: t(1) } }, gone: { [h2]: t(2) } }, { hl: { [h2]: { t: t(1) } }, gone: { [h1]: t(3) } }));

const stored = store.map.get(keyOf(code));
const quiet = await hlCall({ hl: { [h1]: { t: t(9), d: await seal(code, entry('x', 'x')) } }, hlGone: { [h2]: t(9) }, read: { p8: t(5) } });
ok('a request with no hlHave changes no highlight, and the answer has no hl and no hlGone', quiet.status === 200 && !('hl' in quiet.body) && !('hlGone' in quiet.body) && quiet.body.read.p8 === t(5));
const afterQuiet = JSON.parse(store.map.get(keyOf(code)));
ok('the stored highlights are as they were', JSON.stringify(afterQuiet.hl) === JSON.stringify(JSON.parse(stored).hl) && JSON.stringify(afterQuiet.hlGone) === JSON.stringify(JSON.parse(stored).hlGone));
const noList = JSON.parse(store.map.get(keyOf(code)));
delete noList.hl; delete noList.hlGone;
store.map.set(keyOf(code), JSON.stringify(noList));
const fromOld = await hlCall({ hl: {}, hlGone: {}, hlHave: {} });
ok('a record from before the highlights is read, and its answer has empty lists', fromOld.status === 200 && Object.keys(fromOld.body.hl).length === 0 && Object.keys(fromOld.body.hlGone).length === 0);
const fakeD = await seal(code, entry('x', 'x'));
// A fault in the highlights part never stops the ticks and stars of the same request: the answer is 200 with hlError, and the stored highlights stay.
const hlFaults = [
  ['a highlight id of the wrong shape', { hl: { 'BAD-ID': { t: t(1), d: fakeD } }, hlHave: {} }, 'shape'],
  ['a d that is not base64', { hl: { [h1]: { t: t(1), d: 'not base64!' } }, hlHave: {} }, 'shape'],
  ['a d of 24,001 characters', { hl: { [h1]: { t: t(1), d: 'A'.repeat(24_001) } }, hlHave: {} }, 'shape'],
  ['a highlight with no d', { hl: { [h1]: { t: t(1) } }, hlHave: {} }, 'shape'],
  ['a highlight time in another format', { hl: { [h1]: { t: 'now', d: fakeD } }, hlHave: {} }, 'shape'],
  ['a delete with a bad id', { hlGone: { 'x y': t(1) }, hlHave: {} }, 'shape'],
  ['a list in place of hl', { hl: [], hlHave: {} }, 'shape'],
  ['a bad hlHave time', { hlHave: { [h1]: 'soon' } }, 'shape'],
  ['1,001 highlights in one request', { hl: Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [idN(i), { t: t(1), d: 'AAAA' }])), hlHave: {} }, 'too many'],
];
const beforeBad = store.map.get(keyOf(code));
for (const [name, body, error] of hlFaults) {
  const r = await hlCall({ ...body, read: { pFault: t(2) } });
  ok(`highlights fault: ${name}`, r.status === 200 && r.body.hlError === error && !('hl' in r.body) && !('hlGone' in r.body) && r.body.read.pFault === t(2));
}
const afterBad = JSON.parse(store.map.get(keyOf(code)));
ok('a highlights fault stores the tick of the same request, and the highlights are as they were', afterBad.read.pFault === t(2) && JSON.stringify(afterBad.hl) === JSON.stringify(JSON.parse(beforeBad).hl) && JSON.stringify(afterBad.hlGone) === JSON.stringify(JSON.parse(beforeBad).hlGone));

// 40 entries of 24,000 characters do not fit in one request: the page sends them in batches, and the ticks sync on each.
const big = 'A'.repeat(24_000), code2 = 'B7QM2XPA9RTDHW4E';
const bigIds = Array.from({ length: 40 }, (_, i) => idN(i + 99999));
let requests = 0, biggest = 0;
for (let i = 0; i < 40; i += 6) {
  const hl = Object.fromEntries(bigIds.slice(i, i + 6).map((id) => [id, { t: t(1), d: big }]));
  const body = { code: code2, make: i === 0, hl, hlGone: {}, hlHave: Object.fromEntries(bigIds.slice(0, i + 6).map((id) => [id, t(1)])), read: { [`tick-${i}`]: t(1) } };
  biggest = Math.max(biggest, JSON.stringify(body).length);
  const r = await call(body);
  requests++;
  ok(`batch ${requests}: highlights go through, and the tick of the request is stored`, r.status === 200 && !r.body.hlError && r.body.read[`tick-${i}`] === t(1));
}
ok('40 entries of 24,000 characters take more than one request, each under 500,000 bytes', requests > 1 && biggest < 500_000 && Object.keys(JSON.parse(store.map.get(keyOf(code2))).hl).length === 40, `${requests} requests, largest ${biggest}`);

// A record with more d than one answer holds comes to a new device in pages.
let have = {}, pages = 0, sawMore = false, sizeOk = true;
for (let more = true; more && pages < 10;) {
  const r = await call({ code: code2, hl: {}, hlGone: {}, hlHave: have });
  pages++;
  sizeOk &&= Object.values(r.body.hl).reduce((n, w) => n + w.d.length, 0) <= 1_000_000;
  sawMore ||= r.body.hlMore === true;
  for (const [id, w] of Object.entries(r.body.hl)) have[id] = w.t;
  more = r.body.hlMore === true;
}
ok('a new device gets a record of 960,000 characters in one answer, no hlMore', pages === 1 && !sawMore && Object.keys(have).length === 40 && sizeOk);
const code3 = 'C7QM2XPA9RTDHW4E', manyIds = Array.from({ length: 50 }, (_, i) => idN(i + 200000));
for (let i = 0; i < 50; i += 6) await call({ code: code3, make: i === 0, hl: Object.fromEntries(manyIds.slice(i, i + 6).map((id) => [id, { t: t(1), d: big }])), hlHave: {} });
have = {}; pages = 0; sawMore = false; sizeOk = true;
for (let more = true; more && pages < 10;) {
  const r = await call({ code: code3, hl: {}, hlGone: {}, hlHave: have });
  pages++;
  sizeOk &&= Object.values(r.body.hl).reduce((n, w) => n + w.d.length, 0) <= 1_000_000;
  sawMore ||= r.body.hlMore === true;
  for (const [id, w] of Object.entries(r.body.hl)) have[id] = w.t;
  more = r.body.hlMore === true;
}
ok('a record of 1,200,000 characters comes in pages with hlMore, each under 1,000,000, and the device then has each entry', pages === 2 && sawMore && sizeOk && Object.keys(have).length === 50 && manyIds.every((id) => have[id]));
await call({ code: code2, forget: true }); await call({ code: code3, forget: true });

// Two devices that pass 1,000 highlights together: the highlights are refused, the ticks are not.
const code4 = 'D7QM2XPA9RTDHW4E';
const sixHundred = (from) => Object.fromEntries(Array.from({ length: 600 }, (_, i) => [idN(i + from), { t: t(1), d: 'AAAA' }]));
const devA = await call({ code: code4, make: true, hl: sixHundred(300000), hlHave: {}, read: { a: t(1) } });
const devB = await call({ code: code4, hl: sixHundred(400000), hlHave: {}, read: { b: t(1) } });
ok('together over 1,000 highlights: hlError "too many", and the ticks of both devices sync', !devA.body.hlError && devB.status === 200 && devB.body.hlError === 'too many' && !('hl' in devB.body) && devB.body.read.a === t(1) && devB.body.read.b === t(1));
ok('and the record still holds the 600 of the first device', Object.keys(JSON.parse(store.map.get(keyOf(code4))).hl).length === 600);
await call({ code: code4, forget: true });

// More than 2,000 deletes in a record: the oldest go.
const code5 = 'E7QM2XPA9RTDHW4E';
const goneAt = (i) => new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
const manyGone = await call({ code: code5, make: true, hlGone: Object.fromEntries(Array.from({ length: 2100 }, (_, i) => [idN(i + 500000), goneAt(i)])), hlHave: {} });
ok('2,100 deletes: 2,000 stay, the oldest 100 go', manyGone.status === 200 && !manyGone.body.hlError && Object.keys(manyGone.body.hlGone).length === 2000 && !manyGone.body.hlGone[idN(500000)] && !!manyGone.body.hlGone[idN(500000 + 2099)]);
await call({ code: code5, forget: true });

// hlMissing: ids that the device has and the record lacks (a write that another request overwrote).
const code6 = 'F7QM2XPA9RTDHW4E', m1 = 'abcdefghjkmn', m2 = 'pqrstuvwxy23', m3 = 'cdefghjkmnpq';
await call({ code: code6, make: true, hl: { [m1]: { t: t(1), d: fakeD } }, hlGone: {}, hlHave: { [m1]: t(1) } });
const lost = await call({ code: code6, hl: {}, hlGone: {}, hlHave: { [m1]: t(1), [m2]: t(1) } });
ok('hlMissing holds an id of hlHave that the record lacks', JSON.stringify(lost.body.hlMissing) === JSON.stringify([m2]));
const goneKnown = await call({ code: code6, hl: {}, hlGone: { [m3]: t(2) }, hlHave: { [m1]: t(1), [m3]: t(1) } });
ok('an id that is in hlGone is not in hlMissing, and neither is one that the record holds', !('hlMissing' in goneKnown.body));
const sentBack = await call({ code: code6, hl: { [m2]: { t: t(1), d: fakeD } }, hlGone: {}, hlHave: { [m1]: t(1), [m2]: t(1) } });
ok('an id that the same request sends is not missing, and an answer with nothing missing has no hlMissing', sentBack.status === 200 && !('hlMissing' in sentBack.body));
ok('a request with no hlHave gets no hlMissing', !('hlMissing' in (await call({ code: code6, hl: {} })).body));
ok('an answer with hlError has no hlMissing', !('hlMissing' in (await call({ code: code6, hl: [], hlHave: { [m3]: t(1) } })).body));
await call({ code: code6, forget: true });
const all296 = Object.fromEntries(Array.from({ length: 296 }, (_, i) => [`section-${i}-`.padEnd(65, 'x'), t(1)]));
const other = 'A7QM2XPA9RTDHW4E';
ok('every section read and starred, with the longest names, fits in one request', (await call({ code: other, make: true, read: all296, star: all296 })).status === 200 && (await call({ code: other, forget: true })).body.forgotten === true);

const auxMarks = (from) => Object.fromEntries(Array.from({ length: 1300 }, (_, i) => [`aux:x${from + i}`, t(1)]));
const lots = await call({ code: other, make: true, read: auxMarks(1), star: auxMarks(1301) });
ok('a record with 2,600 marks on small practices is accepted', lots.status === 200 && Object.keys(lots.body.read).length === 1300 && Object.keys(lots.body.star).length === 1300 && (await call({ code: other, forget: true })).body.forgotten === true, `${lots.status}`);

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
  ['a list in place of stars', { code, star: [t(1)] }, 400],
  ['a star with a time in another format', { code, star: { p1: 'yesterday' } }, 400],
  ['an un-star for the section name __proto__', { code, unstar: JSON.parse('{"__proto__":"2026-01-01T01:00:00.000Z"}') }, 400],
  ['a body over 500 KB', { code, read: Object.fromEntries(Array.from({ length: 12000 }, (_, i) => [`s${i}`.padEnd(40, 'x'), t(1)])) }, 413],
  ['more than 4,000 marks', { code, read: Object.fromEntries(Array.from({ length: 4001 }, (_, i) => [`s${i}`, t(1)])) }, 413],
];
for (const [name, body, status] of refused) ok(`refused: ${name}`, (await call(body)).status === status);
ok('refused: a request that is not a POST', (await call(null, 'GET')).status === 405);
ok('a refused request changes nothing', store.map.get(keyOf(code)) === before);
ok('"forget" deletes the record', (await call({ code, forget: true })).body.forgotten === true && store.map.size === 0);
ok('a device with the old code then finds nothing', (await call({ code, read: { p1: t(1) } })).status === 404);

console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
