// A deployed site (the live one, or a preview): highlights through the sync endpoint, and the counter for "most highlighted".
// It stores test data, reads it back, and removes it. No Chrome, so it is light.
// Run: node --env-file=.env.local scripts/checks/hl-live.mjs [address]     (default: the live site)
import { randomBytes } from 'node:crypto';
import { get } from '@vercel/blob';
import { keyOf } from '../../lib/sync.js';
import { seal, unseal } from '../../src/scripts/hl-crypto.js';

const base = (process.argv[2] ?? 'https://meditationbookdotpage.beauty').replace(/\/$/, '');
const token = process.env.BLOB_READ_WRITE_TOKEN;
let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const post = async (path, body) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const stored = async (key) => {
  const found = await get(key, { access: 'private', useCache: false, token });
  return found?.statusCode === 200 ? await new Response(found.stream).text() : null;
};

const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const code = [...randomBytes(16)].map((n) => letters[n % 32]).join('');
const at = new Date(Date.now() - 60_000).toISOString();
const id = 'zzzzzzzzzz' + [...randomBytes(2)].map((n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');
const QUOTE = 'livecheckquoteword', NOTE = 'livechecknoteword';

console.log(`site: ${base}`);
const page = await fetch(`${base}/highlights/`);
const html = await page.text();
ok('/highlights/ is there, with the part "Most highlighted"', page.status === 200 && html.includes('data-hl-popular') && html.includes('Most highlighted'), `status ${page.status}`);

// Highlights through the sync endpoint.
try {
  const d = await seal(code, { s: 'zz-live-check', q: QUOTE, p: '', x: '', o: 0, c: 2, n: NOTE, at });
  const first = await post('/api/sync/', { code, make: true, read: { 'zz-live-check-1': at }, hl: { [id]: { t: at, d } }, hlGone: {}, hlHave: {} });
  ok('the first device stores a tick and a highlight', first.status === 200 && first.body?.read?.['zz-live-check-1'] === at && !first.body.hlError, `status ${first.status} ${JSON.stringify(first.body).slice(0, 120)}`);
  const second = await post('/api/sync/', { code, read: {}, hl: {}, hlGone: {}, hlHave: {} });
  const back = second.body?.hl?.[id];
  const opened = back ? await unseal(code, back.d) : null;
  ok('a second device gets the highlight and can read it with the code', second.status === 200 && opened?.q === QUOTE && opened?.n === NOTE && back.t === at);
  ok('another code cannot read it', back ? (await unseal(letters.slice(0, 16), back.d)) === null : false);
  const old = await post('/api/sync/', { code, read: {} });
  ok('a page from before highlights gets its old answer, with no highlights in it', old.status === 200 && old.body.hl === undefined && old.body.hlGone === undefined && old.body.read?.['zz-live-check-1'] === at);
  if (token) {
    const text = (await stored(keyOf(code))) ?? '';
    const asText = Buffer.from(text.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64').toString('latin1');
    ok('the stored file holds the highlight, and no word of the quote, the note or the code', text.includes(id) && ![text, asText].some((t) => t.includes(QUOTE) || t.includes(NOTE) || t.includes(code)), `${text.length} characters`);
  } else console.log('skip the stored file (no BLOB_READ_WRITE_TOKEN)');
  const gone = await post('/api/sync/', { code, read: {}, hl: {}, hlGone: { [id]: new Date().toISOString() }, hlHave: { [id]: at } });
  const third = await post('/api/sync/', { code, read: {}, hl: {}, hlGone: {}, hlHave: { [id]: at } });
  ok('a delete on one device reaches the other', gone.status === 200 && third.status === 200 && third.body.hl?.[id] === undefined && typeof third.body.hlGone?.[id] === 'string');
} finally {
  const forgot = await post('/api/sync/', { code, forget: true });
  ok('"forget" deletes the test record', forgot.body?.forgotten === true);
  ok('the code then finds nothing', (await post('/api/sync/', { code, read: {} })).status === 404);
}

// The counter. The site accepts a count only for a real paragraph, so the test counts one real paragraph twice and then takes the two counts out again.
const real = await (await fetch(`${base}/hl-keys.json`)).json().catch(() => null);
const section = real ? Object.keys(real).find((s) => real[s].length > 0) : null;
const key = section ? real[section][0] : null;
ok('/hl-keys.json lists the real paragraphs of each section', !!key && Object.values(real).every((keys) => Array.isArray(keys) && keys.every((k) => /^[0-9a-z]{6,13}$/.test(k))), real ? `${Object.keys(real).length} sections` : 'no list');
const fileNow = async () => JSON.parse((await stored('popular/v1.json')) ?? '{}');
let counted = 0;
const before = token && key ? (await fileNow())[section]?.[key] ?? 0 : null;
try {
  const top = await fetch(`${base}/api/popular/?t=${Date.now()}`);
  const list = await top.json().catch(() => null);
  ok('GET /api/popular/ answers with a list', top.status === 200 && Array.isArray(list?.top), `status ${top.status}`);
  ok('a count of the wrong shape is refused', (await post('/api/popular/', { s: section, k: ['Not A Key'] })).status === 400 && (await post('/api/popular/', '{"s":')).status === 400);
  ok('a count for a paragraph that is not in the book is refused', (await post('/api/popular/', { s: section, k: ['zzlive0000'] })).status === 400 && (await post('/api/popular/', { s: 'zz-live-check', k: [key] })).status === 400);
  const one = await post('/api/popular/', { s: section, k: [key] });
  if (one.body?.ok === true) counted++;
  const two = await post('/api/popular/', { s: section, k: [key] });
  if (two.body?.ok === true) counted++;
  ok('two counts for one real paragraph are accepted', counted === 2, `status ${one.status} ${two.status}`);
  const after = await (await fetch(`${base}/api/popular/?t=${Date.now()}b`)).json().catch(() => null);
  const row = after?.top?.find((r) => r[0] === section && r[1] === key);
  ok('the list then holds the paragraph with a count of 2 or more', row?.[2] >= 2, JSON.stringify(row ?? null));
  if (token) {
    const all = await fileNow();
    ok('the stored file holds only section ids, keys and counts', Object.entries(all).every(([s, keys]) => /^[A-Za-z0-9_-]{1,80}$/.test(s) && keys && typeof keys === 'object' && Object.entries(keys).every(([k, n]) => /^[0-9a-z]{6,13}$/.test(k) && Number.isInteger(n) && n > 0)), `${Object.keys(all).length} sections`);
    ok('the stored count went up by two', all[section]?.[key] === before + 2, `${before} to ${all[section]?.[key]}`);
  }
} finally {
  if (token && counted) {
    // Take the test counts out again. A count that a reader sends at the same moment can be lost: accepted.
    const { blobStore } = await import('../../lib/store.js');
    const store = await blobStore();
    const all = await fileNow();
    const left = (all[section]?.[key] ?? 0) - counted;
    if (all[section]) { if (left > 0) all[section][key] = left; else delete all[section][key]; if (!Object.keys(all[section]).length) delete all[section]; }
    if (Object.keys(all).length) await store.put('popular/v1.json', JSON.stringify(all)); else await store.del('popular/v1.json');
    ok('the test counts are out of the stored file again', ((await fileNow())[section]?.[key] ?? 0) === before);
  } else if (counted) console.log(`${counted} test counts stay in the stored file for section "${section}", key "${key}" (no BLOB_READ_WRITE_TOKEN)`);
}
console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
