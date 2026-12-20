// The highlights and notes of this reader, in this browser. Every page reads and writes them here, so the shape has one home.
// localStorage `mfcstcm_hl_v1` = { hl: { id: entry }, gone: { id: time } }
// entry = { s, q, p, x, o, c, n, at, t, k }
//   s   the section id
//   q   the marked words, with each run of white space as one space
//   p   up to 32 characters before them, and x up to 32 after them. They choose the right place when the words occur twice
//   o   where the words started in the section's text when the reader marked them: a hint, and the order on the list
//   c   the colour: 1, 2 or 3
//   n   the reader's note, '' for none
//   at  when the reader made it
//   t   when it last changed. In a merge the newest t wins
//   k   1 after the site counted it for "most highlighted"
// gone holds the time of each delete, so that a delete reaches the reader's other devices.
import { HL_ID } from '../../lib/merge.js';

export const HL = 'mfcstcm_hl_v1';
export const MAX_QUOTE = 2000, MAX_NOTE = 2000, MAX_HL = 1000;
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const colour = (c) => ([1, 2, 3].includes(+c) ? +c : 1);
// A change must be newer than the mark that it changes, also on a device with a slow clock. Otherwise the change loses the merge.
const after = (t) => { const now = new Date().toISOString(); return !t || now > t ? now : new Date(Date.parse(t) + 1).toISOString(); };
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

export function hlState() {
  try { const v = JSON.parse(localStorage.getItem(HL) ?? '{}'); return { hl: obj(v?.hl), gone: obj(v?.gone) }; } catch { return { hl: {}, gone: {} }; }
}
// Each write tells the page (the event `mf:hl`). `quiet` is true for a write that the sync made, so that it does not start a sync again.
export function hlWrite(state, quiet = false) {
  localStorage.setItem(HL, JSON.stringify({ hl: state.hl, gone: state.gone }));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet } }));
}
// fn(quiet) runs after each change, in this tab or in another one. A change from another tab is quiet: that tab does the sync.
export function onHl(fn) {
  document.addEventListener('mf:hl', (e) => fn(e.detail?.quiet === true));
  addEventListener('storage', (e) => { if (e.key === HL) fn(true); });
}

const good = ([id, e]) => HL_ID.test(id) && e && typeof e.s === 'string' && typeof e.q === 'string' && e.q !== '';
export const hlAll = () => Object.entries(hlState().hl).filter(good).map(([id, e]) => ({ ...e, id, c: colour(e.c), n: typeof e.n === 'string' ? e.n : '' }));
export const hlOf = (s) => hlAll().filter((e) => e.s === s).sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || String(a.at).localeCompare(String(b.at)));
export const hlGet = (id) => hlAll().find((e) => e.id === id) ?? null;

// Returns the new id, or null when the words are too long or the reader has MAX_HL highlights.
export function hlAdd({ s, q, p = '', x = '', o = 0, c = 1, n = '' }) {
  const state = hlState();
  if (!s || !q || q.length > MAX_QUOTE || Object.keys(state.hl).length >= MAX_HL) return null;
  const id = newId(), t = after();
  state.hl[id] = { s, q, p: String(p).slice(-32), x: String(x).slice(0, 32), o: +o || 0, c: colour(c), n: String(n).slice(0, MAX_NOTE), at: t, t };
  hlWrite(state);
  return id;
}
// A change of the colour (c), the note (n) or the counted mark (k). Nothing else of a highlight changes.
export function hlSet(id, patch) {
  const state = hlState(), e = state.hl[id];
  if (!e) return false;
  if ('c' in patch) e.c = colour(patch.c);
  if ('n' in patch) e.n = String(patch.n).slice(0, MAX_NOTE);
  if ('k' in patch) { if (patch.k) e.k = 1; else delete e.k; }
  e.t = after(e.t);
  hlWrite(state);
  return true;
}
export function hlRemove(id) {
  const state = hlState(), e = state.hl[id];
  if (!e) return false;
  delete state.hl[id];
  state.gone[id] = after(e.t);
  hlWrite(state);
  return true;
}
