import { createHash } from 'node:crypto';
import { CODE, HL_ID, merge, mergeHl, okId } from './merge.js';

// What the store holds for one reader: a file named by a hash of the code, with the ticks and the stars in it, and the highlights as { t, d }: d is text that the reader's browser scrambled, and the server cannot read it.
// It does not hold the code, a name, an email address or a network address.
const MAX_BYTES = 500_000;
// Ticks and stars on 959 small practices and 296 sections: the worst case is 2,510.
const MAX_MARKS = 4_000;
const MAX_HL = 1_000;
const MAX_GONE = 2_000;
const MAX_D = 24_000;
// One answer holds at most this many characters of d, because the host cuts an answer at 4.5 MB. The rest comes on the next request (hlMore).
const MAX_ANSWER_D = 1_000_000;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const keyOf = (code) => `sync/${createHash('sha256').update(`mfcstcm-sync-v1:${code}`).digest('hex')}.json`;

const clamp = (at, now) => (at > now ? now : at);
const timeOk = (at) => typeof at === 'string' && TIME.test(at) && !Number.isNaN(Date.parse(at));
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// One list of marks from a device. A time in the future becomes now, so that a wrong clock cannot lock a tick.
function marks(given, now) {
  if (given === undefined) return {};
  if (!plain(given)) return null;
  const out = {};
  for (const [id, at] of Object.entries(given)) {
    if (!okId(id) || !timeOk(at)) return null;
    out[id] = clamp(at, now);
  }
  return out;
}

// Highlights from a device that knows them: { id: { t, d } }, deletes { id: time } and the t that the device has for each id.
// A fault gives the text 'shape' or 'too many' and never stops the ticks and stars of the same request.
function highlights(body, now) {
  const hl = {}, gone = {}, have = {};
  for (const given of [body.hl, body.hlGone, body.hlHave]) if (given !== undefined && !plain(given)) return 'shape';
  if (Object.keys(body.hl ?? {}).length > MAX_HL) return 'too many';
  for (const [id, w] of Object.entries(body.hl ?? {})) {
    if (!HL_ID.test(id) || !plain(w) || !timeOk(w.t) || typeof w.d !== 'string' || w.d.length < 1 || w.d.length > MAX_D || !/^[A-Za-z0-9+/]+={0,2}$/.test(w.d)) return 'shape';
    hl[id] = { t: clamp(w.t, now), d: w.d };
  }
  for (const [id, at] of Object.entries(body.hlGone ?? {})) {
    if (!HL_ID.test(id) || !timeOk(at)) return 'shape';
    gone[id] = clamp(at, now);
  }
  for (const [id, at] of Object.entries(body.hlHave ?? {})) {
    if (!HL_ID.test(id) || !timeOk(at)) return 'shape';
    have[id] = at;
  }
  return { hl, gone, have };
}

export async function handle(request, store) {
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return reply(413, { error: 'too large' });
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BYTES) return reply(413, { error: 'too large' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'not json' }); }
  if (!plain(body) || typeof body.code !== 'string' || !CODE.test(body.code)) return reply(400, { error: 'code' });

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

  const was = kept === null ? {} : JSON.parse(kept);
  const all = merge(was, { read, unread, star, unstar });
  if (Object.values(all).reduce((n, list) => n + Object.keys(list).length, 0) > MAX_MARKS) return reply(413, { error: 'too many' });
  // The highlights come after the ticks and stars, and a fault in them never stops those. The stored highlights then stay as they are.
  // A page from before the highlights sends no hlHave. Its request changes no highlight, and its answer has none.
  const hlKnown = body.hlHave !== undefined;
  const record = { ...all };
  if (was.hl) record.hl = was.hl;
  if (was.hlGone) record.hlGone = was.hlGone;
  let hlError = null, marked = null;
  if (hlKnown) {
    const given = highlights(body, now);
    if (typeof given === 'string') hlError = given;
    else {
      const lit = mergeHl({ hl: was.hl, gone: was.hlGone }, { hl: given.hl, gone: given.gone });
      if (Object.keys(lit.hl).length > MAX_HL) hlError = 'too many';
      else {
        marked = given;
        // The oldest deletes go first when a record holds more than MAX_GONE.
        const goneIds = Object.keys(lit.gone).sort((x, y) => (lit.gone[x] < lit.gone[y] ? 1 : lit.gone[x] > lit.gone[y] ? -1 : 0)).slice(0, MAX_GONE);
        delete record.hl; delete record.hlGone;
        if (Object.keys(lit.hl).length) record.hl = lit.hl;
        if (goneIds.length) record.hlGone = Object.fromEntries(goneIds.map((id) => [id, lit.gone[id]]));
      }
    }
  }
  const next = JSON.stringify(record);
  if (next !== kept) await store.put(key, next);
  if (!hlKnown) return reply(200, all);
  if (hlError) return reply(200, { ...all, hlError });
  const news = Object.entries(record.hl ?? {}).filter(([id, w]) => marked.have[id] !== w.t).sort((x, y) => (x[1].t < y[1].t ? -1 : x[1].t > y[1].t ? 1 : x[0] < y[0] ? -1 : 1));
  let size = 0, n = 0;
  while (n < news.length && (n === 0 || size + news[n][1].d.length <= MAX_ANSWER_D)) size += news[n++][1].d.length;
  // An id that the device has and the record has neither as a highlight nor as a delete: a write that another request overwrote.
  const missing = Object.keys(marked.have).filter((id) => !(record.hl && Object.hasOwn(record.hl, id)) && !(record.hlGone && Object.hasOwn(record.hlGone, id)));
  return reply(200, { ...all, hl: Object.fromEntries(news.slice(0, n)), hlGone: record.hlGone ?? {}, ...(n < news.length ? { hlMore: true } : {}), ...(missing.length ? { hlMissing: missing } : {}) });
}
