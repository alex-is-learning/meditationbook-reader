// Highlights and notes with the sync code. app.js calls hlOut before a request and hlIn with the answer.
import { mergeHl, HL_ID } from '../../lib/merge.js';
import { HL, hlState, hlWrite } from './hl-store.js';
import { canSeal, seal, sealedSize, unseal } from './hl-crypto.js';

const SENT = 'mfcstcm_hlsent_v1';
const BATCH = 40, MAX_D = 16_000, MAX_GONE = 5_000;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const raw = () => localStorage.getItem(HL) ?? '';
const goodEntry = ([id, e]) => HL_ID.test(id) && e && typeof e === 'object' && typeof e.s === 'string' && typeof e.q === 'string' && e.q !== '' && TIME.test(e.t);

// { id: t } of what the site holds, for the code that it belongs to.
function sentOf(code) {
  try { const v = JSON.parse(localStorage.getItem(SENT) ?? '{}'); return v?.code === code && v.ids && typeof v.ids === 'object' ? v.ids : {}; } catch { return {}; }
}
const setSent = (code, ids) => localStorage.setItem(SENT, JSON.stringify({ code, ids }));
export const hlSentClear = () => localStorage.removeItem(SENT);

// The fields of the request. An empty object (no hlHave) tells the site that this page does not know highlights.
// The result has a hidden `ctx` that hlIn needs, and JSON leaves it out.
export async function hlOut(code) {
  if (!canSeal()) return {};
  const { hl, gone } = hlState();
  const was = raw();
  const sent = sentOf(code);
  const entries = Object.entries(hl).filter(goodEntry);
  const body = ({ t, ...rest }) => rest;
  const waiting = entries.filter(([id, e]) => sent[id] !== e.t && sealedSize(body(e)) <= MAX_D).sort((a, b) => (a[1].t < b[1].t ? -1 : 1));
  const batch = waiting.slice(0, BATCH);
  const out = {
    hl: Object.fromEntries(await Promise.all(batch.map(async ([id, e]) => [id, { t: e.t, d: await seal(code, body(e)) }]))),
    hlGone: Object.fromEntries(Object.entries(gone).filter(([id, at]) => HL_ID.test(id) && TIME.test(at)).sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, MAX_GONE)),
    hlHave: Object.fromEntries(entries.map(([id, e]) => [id, e.t])),
  };
  Object.defineProperty(out, 'ctx', { value: { was, sentT: Object.fromEntries(batch.map(([id, e]) => [id, e.t])), more: waiting.length > BATCH } });
  return out;
}

// True when the highlights of this browser changed since hlOut.
export const hlChanged = (out) => !out?.ctx || raw() !== out.ctx.was;

// Takes the answer. `same` is true when nothing changed here during the request: the answer then replaces what it covers
// (the site's t wins for a highlight that was just sent, because the site corrects a fast clock). Otherwise the two are merged.
// Returns true when more highlights wait to be sent.
export async function hlIn(code, answer, same, out) {
  const ctx = out?.ctx;
  if (!ctx || !answer || typeof answer.hlGone !== 'object' || !answer.hlGone) return false;
  const remote = { hl: {}, gone: {} };
  const known = {};
  for (const [id, w] of Object.entries(answer.hl ?? {})) {
    if (!HL_ID.test(id) || !w || typeof w.d !== 'string' || !TIME.test(w.t)) continue;
    known[id] = w.t;
    const o = await unseal(code, w.d);
    if (o && typeof o.s === 'string' && typeof o.q === 'string' && o.q !== '') remote.hl[id] = { ...o, t: w.t };
  }
  for (const [id, at] of Object.entries(answer.hlGone)) if (HL_ID.test(id) && TIME.test(at)) remote.gone[id] = at;

  const local = hlState();
  const calm = same && raw() === ctx.was;
  const mine = calm ? { hl: { ...local.hl }, gone: local.gone } : local;
  if (calm) for (const id of Object.keys(ctx.sentT)) if (remote.hl[id]) delete mine.hl[id];
  const merged = mergeHl(remote, mine);
  if (JSON.stringify(merged) !== JSON.stringify({ hl: local.hl, gone: local.gone })) hlWrite(merged, true);

  const ids = { ...ctx.sentT, ...known };
  const kept = {};
  for (const id of Object.keys(merged.hl)) if (ids[id]) kept[id] = ids[id];
  setSent(code, kept);
  return ctx.more;
}
