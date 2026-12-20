import { createHash } from 'node:crypto';
import { CODE, merge, okId } from './merge.js';

// What the store holds for one reader: a file named by a hash of the code, with the ticks and the stars in it.
// It does not hold the code, a name, an email address or a network address.
const MAX_BYTES = 60_000;
const MAX_MARKS = 2_000;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const keyOf = (code) => `sync/${createHash('sha256').update(`mfcstcm-sync-v1:${code}`).digest('hex')}.json`;

// One list of marks from a device. A time in the future becomes now, so that a wrong clock cannot lock a tick.
function marks(given, now) {
  if (given === undefined) return {};
  if (!given || typeof given !== 'object' || Array.isArray(given)) return null;
  const out = {};
  for (const [id, at] of Object.entries(given)) {
    if (!okId(id) || typeof at !== 'string' || !TIME.test(at) || Number.isNaN(Date.parse(at))) return null;
    out[id] = at > now ? now : at;
  }
  return out;
}

export async function handle(request, store) {
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BYTES) return reply(413, { error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'not json' }); }
  if (!body || typeof body !== 'object' || typeof body.code !== 'string' || !CODE.test(body.code)) return reply(400, { error: 'code' });

  const key = keyOf(body.code);
  if (body.forget === true) { await store.del(key); return reply(200, { forgotten: true }); }

  const now = new Date().toISOString();
  const read = marks(body.read, now);
  const unread = marks(body.unread, now);
  // A page from before the stars sends no star lists. Its request then changes no star.
  const star = marks(body.star, now);
  const unstar = marks(body.unstar, now);
  if (!read || !unread || !star || !unstar) return reply(400, { error: 'marks' });

  const kept = await store.get(key);
  // Only the device that made the code can start a record. A code with a typing error then finds nothing, and the reader sees that.
  if (kept === null && body.make !== true) return reply(404, { error: 'unknown code' });

  const all = merge(kept === null ? {} : JSON.parse(kept), { read, unread, star, unstar });
  if (Object.values(all).reduce((n, list) => n + Object.keys(list).length, 0) > MAX_MARKS) return reply(413, { error: 'too many' });
  const next = JSON.stringify(all);
  if (next !== kept) await store.put(key, next);
  return reply(200, all);
}
