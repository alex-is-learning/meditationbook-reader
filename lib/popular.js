// What the store holds: one file with a count for each paragraph key of each section. It holds no text of the book and nothing about a reader.
// `valid` is a Map of section id -> Set of keys, made from the built book (dist/hl-keys.json). A section or key that is not in it is refused, so a made-up row cannot get in.
const FILE = 'popular/v1.json';
const MAX_BYTES = 2_000;
const MAX_COUNT = 1_000_000;
const TOP = 60;
const KEY = /^[0-9a-z]{6,13}$/;

const reply = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

async function read(store) {
  const kept = await store.get(FILE);
  return kept === null ? {} : JSON.parse(kept);
}

// The rows of this build's book. A paragraph that Mark changed has a new key, and its old count is not shown.
// The file itself keeps each row: an older build or a preview has another list and writes to the same file, so a row that this build does not know is not this build's to delete.
function trim(all, valid) {
  const out = {};
  for (const [s, keys] of Object.entries(all)) {
    const real = valid.get(s);
    if (!real) continue;
    for (const [k, n] of Object.entries(keys)) if (real.has(k)) (out[s] ??= {})[k] = n;
  }
  return out;
}

export async function handlePopular(request, store, valid) {
  if (!(valid instanceof Map)) return reply(503, { error: 'keys' });
  if (request.method === 'GET') {
    const rows = [];
    for (const [s, keys] of Object.entries(trim(await read(store), valid))) for (const [k, n] of Object.entries(keys)) if (n >= 2) rows.push([s, k, n]);
    rows.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    return reply(200, { top: rows.slice(0, TOP) }, 'public, max-age=60, s-maxage=300');
  }
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return reply(413, { error: 'too large' });
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BYTES) return reply(413, { error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'not json' }); }
  if (!body || typeof body !== 'object' || typeof body.s !== 'string') return reply(400, { error: 's' });
  const real = valid.get(body.s);
  if (!real) return reply(400, { error: 's' });
  const k = body.k;
  if (!Array.isArray(k) || k.length < 1 || k.length > 6 || new Set(k).size !== k.length || !k.every((x) => typeof x === 'string' && KEY.test(x) && real.has(x))) return reply(400, { error: 'k' });

  const all = await read(store);
  const section = Object.hasOwn(all, body.s) ? all[body.s] : {};
  for (const x of k) section[x] = Math.min((Object.hasOwn(section, x) ? section[x] : 0) + 1, MAX_COUNT);
  all[body.s] = section;
  // Two requests at the same moment can read the same file, and one count is then lost. That is accepted.
  await store.put(FILE, JSON.stringify(all));
  return reply(200, { ok: true });
}
