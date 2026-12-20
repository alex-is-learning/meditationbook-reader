import { okId } from './merge.js';

// What the store holds: one file with a count for each paragraph key of each section. It holds no text of the book and nothing about a reader.
const FILE = 'popular/v1.json';
const MAX_BYTES = 2_000;
const MAX_KEYS = 20_000;
const MAX_COUNT = 1_000_000;
const TOP = 60;
const KEY = /^[0-9a-z]{6,13}$/;

const reply = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

async function read(store) {
  const kept = await store.get(FILE);
  return kept === null ? {} : JSON.parse(kept);
}

export async function handlePopular(request, store) {
  if (request.method === 'GET') {
    const rows = [];
    for (const [s, keys] of Object.entries(await read(store))) for (const [k, n] of Object.entries(keys)) if (n >= 2) rows.push([s, k, n]);
    rows.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    return reply(200, { top: rows.slice(0, TOP) }, 'public, max-age=60, s-maxage=300');
  }
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BYTES) return reply(413, { error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'not json' }); }
  if (!body || typeof body !== 'object' || !okId(body.s)) return reply(400, { error: 's' });
  const k = body.k;
  if (!Array.isArray(k) || k.length < 1 || k.length > 6 || new Set(k).size !== k.length || !k.every((x) => typeof x === 'string' && KEY.test(x))) return reply(400, { error: 'k' });

  const all = await read(store);
  const section = Object.hasOwn(all, body.s) ? all[body.s] : {};
  const total = Object.values(all).reduce((n, keys) => n + Object.keys(keys).length, 0);
  if (total + k.filter((x) => !Object.hasOwn(section, x)).length > MAX_KEYS) return reply(507, { error: 'full' });
  for (const x of k) section[x] = Math.min((Object.hasOwn(section, x) ? section[x] : 0) + 1, MAX_COUNT);
  all[body.s] = section;
  // Two requests at the same moment can read the same file, and one count is then lost. That is accepted.
  await store.put(FILE, JSON.stringify(all));
  return reply(200, { ok: true });
}
