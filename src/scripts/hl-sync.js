// Highlights and notes with the sync code. app.js calls hlOut before a request and hlIn with the answer.
import { mergeHl, HL_ID } from '../../lib/merge.js';
import { HL, hlState, hlWrite } from './hl-store.js';
import { canSeal, seal, sealedSize, unseal } from './hl-crypto.js';

const SENT = 'mfcstcm_hlsent_v1';
// A request holds about BATCH_D characters of sealed text (always at least one entry), so that it stays under the size that the site takes.
const BATCH_D = 150_000, MAX_D = 24_000, MAX_GONE = 2_000;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const raw = () => localStorage.getItem(HL) ?? '';
const real = (at) => TIME.test(at) && !Number.isNaN(Date.parse(at));
const goodEntry = ([id, e]) => HL_ID.test(id) && e && typeof e === 'object' && typeof e.s === 'string' && typeof e.q === 'string' && e.q !== '' && TIME.test(e.t);

// After the site said that it cannot take the highlights, they stay home until one changes or the page loads again.
let blocked = '';
document.addEventListener('mf:hl', (e) => { if (!e.detail?.quiet) blocked = ''; });

// { id: t } of what the site holds, for the code that it belongs to.
function sentOf(code) {
  try { const v = JSON.parse(localStorage.getItem(SENT) ?? '{}'); return v?.code === code && v.ids && typeof v.ids === 'object' ? v.ids : {}; } catch { return {}; }
}
const setSent = (code, ids) => localStorage.setItem(SENT, JSON.stringify({ code, ids }));
export const hlSentClear = () => localStorage.removeItem(SENT);

// The fields of the request. An empty object (no hlHave) tells the site that this page does not know highlights.
// The result has a hidden `ctx` that hlIn needs, and JSON leaves it out.
export async function hlOut(code) {
  if (!canSeal() || blocked) return {};
  const state = hlState();
  // A time with the right form that is not a real date (month 13) becomes now, so that the site never sees it.
  const now = new Date().toISOString();
  let fixed = false;
  for (const e of Object.values(state.hl)) if (e && typeof e.t === 'string' && TIME.test(e.t) && !real(e.t)) { e.t = now; fixed = true; }
  for (const [id, at] of Object.entries(state.gone)) if (TIME.test(at) && !real(at)) { state.gone[id] = now; fixed = true; }
  if (fixed) hlWrite(state, true);
  const { hl, gone } = state;
  const was = raw();
  const sent = sentOf(code);
  const entries = Object.entries(hl).filter(goodEntry);
  const body = ({ t, ...rest }) => rest;
  // An entry whose sealed text is over MAX_D cannot be a real highlight (2,000 characters of quote and 2,000 of note fit). It stays home.
  const waiting = entries
    .filter(([id, e]) => sent[id] !== e.t)
    .map(([id, e]) => ({ id, e, payload: body(e), bytes: sealedSize(body(e)) }))
    .filter((x) => x.bytes <= MAX_D)
    .sort((a, b) => (a.e.t < b.e.t ? -1 : a.e.t > b.e.t ? 1 : 0));
  let size = 0, n = 0;
  while (n < waiting.length && (n === 0 || size + waiting[n].bytes <= BATCH_D)) size += waiting[n++].bytes;
  const batch = waiting.slice(0, n);
  const out = {
    hl: Object.fromEntries(await Promise.all(batch.map(async ({ id, e, payload }) => [id, { t: e.t, d: await seal(code, payload) }]))),
    hlGone: Object.fromEntries(Object.entries(gone).filter(([id, at]) => HL_ID.test(id) && TIME.test(at)).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)).slice(0, MAX_GONE)),
    hlHave: { ...Object.fromEntries(Object.entries(sent).filter(([id]) => !hl[id] && !gone[id])), ...Object.fromEntries(entries.map(([id, e]) => [id, e.t])) },
  };
  Object.defineProperty(out, 'ctx', { value: { was, sentT: Object.fromEntries(batch.map(({ id, e }) => [id, e.t])), more: n < waiting.length } });
  return out;
}

// True when the highlights of this browser changed since hlOut.
export const hlChanged = (out) => !out?.ctx || raw() !== out.ctx.was;

// Takes the answer. `same` is true when nothing changed here during the request: the answer then replaces what it covers
// (the site's t wins for a highlight that was just sent, because the site corrects a fast clock). Otherwise the two are merged.
// Returns { more, error }: more is true when highlights wait to be sent or to be received, and error is the text 'shape' or 'too many' when the site refused the highlights.
export async function hlIn(code, answer, same, out) {
  const ctx = out?.ctx;
  if (!ctx || !answer) return { more: false, error: blocked || undefined };
  if (answer.hlError) { blocked = answer.hlError; return { more: false, error: answer.hlError }; }
  if (typeof answer.hlGone !== 'object' || !answer.hlGone) return { more: false };
  const remote = { hl: {}, gone: {} };
  const known = {};
  for (const [id, w] of Object.entries(answer.hl ?? {})) {
    if (!HL_ID.test(id) || !w || typeof w.d !== 'string' || !real(w.t)) continue;
    known[id] = w.t;
    const o = await unseal(code, w.d);
    if (o && typeof o.s === 'string' && typeof o.q === 'string' && o.q !== '') remote.hl[id] = { ...o, t: w.t };
  }
  for (const [id, at] of Object.entries(answer.hlGone)) if (HL_ID.test(id) && real(at)) remote.gone[id] = at;

  const local = hlState();
  const calm = same && raw() === ctx.was;
  const mine = calm ? { hl: { ...local.hl }, gone: local.gone } : local;
  if (calm) for (const id of Object.keys(ctx.sentT)) if (remote.hl[id]) delete mine.hl[id];
  const merged = mergeHl(remote, mine);
  if (JSON.stringify(merged) !== JSON.stringify({ hl: local.hl, gone: local.gone })) hlWrite(merged, true);

  // What the site holds from earlier requests stays in the list. An id leaves it when its highlight is gone.
  // An entry that does not unseal stays on the site, and the next hlHave names it, so that the site does not send it again.
  const ids = { ...sentOf(code), ...ctx.sentT, ...known };
  const kept = {};
  for (const id of Object.keys(ids)) if (ids[id] && (merged.hl[id] || (!merged.gone[id] && !local.gone[id]))) kept[id] = ids[id];
  // The site lacks a highlight that this browser counted as sent (two devices wrote at the same moment, and the last write won). It goes again.
  // Only an id that was in the list counts: an entry that was never sent (still waiting, or too large) is missing on purpose and asks for nothing.
  let again = false;
  if (Array.isArray(answer.hlMissing)) for (const id of answer.hlMissing) if (HL_ID.test(id) && merged.hl[id] && Object.hasOwn(kept, id)) { delete kept[id]; again = true; }
  setSent(code, kept);
  return { more: ctx.more || answer.hlMore === true || again };
}
