// The page and the server use this one rule, so two devices cannot disagree.
// A state is { read, unread, star, unstar }, and each one is { id: time }. Each time is an ISO string in UTC with milliseconds, so text order is time order.
// Ticks and stars are two separate pairs of lists. In each pair, the newest mark of a section wins. If "on" and "off" have the same time, "on" wins.
// A state from an older page has no star lists. An absent list is an empty list, so such a state changes no star.
const later = (x, y) => (!x ? y : !y ? x : x >= y ? x : y);
const own = (o, id) => (o && Object.hasOwn(o, id) ? o[id] : undefined);

function pair(aOn, aOff, bOn, bOff) {
  const on = {}, off = {};
  for (const id of new Set([aOn, aOff, bOn, bOff].flatMap((o) => Object.keys(o ?? {})))) {
    const r = later(own(aOn, id), own(bOn, id));
    const u = later(own(aOff, id), own(bOff, id));
    if (r && (!u || r >= u)) on[id] = r;
    else if (u) off[id] = u;
  }
  return [on, off];
}

export function merge(a, b) {
  const [read, unread] = pair(a.read, a.unread, b.read, b.unread);
  const [star, unstar] = pair(a.star, a.unstar, b.star, b.unstar);
  return { read, unread, star, unstar };
}

// A section id is a key in a list and never part of a file name, so most text is safe. "__proto__" is not: an object cannot hold it as a plain key.
export const okId = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 200 && id !== '__proto__' && !/[\u0000-\u001f\u007f]/.test(id);

// A code is 16 characters with no I, L, O or U. A reader can type it in lower case, with or without the hyphens.
export const CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
export const tidyCode = (text) => String(text ?? '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const showCode = (code) => code.match(/.{4}/g).join('-');

// A highlight id: 12 characters that the reader's browser makes.
export const HL_ID = /^[a-z2-9]{12}$/;

// Highlights follow one rule, for the page (full entries) and the server ({ t, d } only): a state is { hl: { id: { t, … } }, gone: { id: time } }.
// For each id the entry with the newest t wins, and the entry of `a` wins a tie. A delete wins only if its time is later than the entry's t.
// An id is in `hl` or in `gone`, never in both.
// Known and accepted: an edit on one device and a delete on another is "the newest wins", so a device with a slow clock can bring back a deleted highlight. Ticks have the same limit.
export function mergeHl(a, b) {
  const hl = {}, gone = {};
  const ids = new Set([a?.hl, a?.gone, b?.hl, b?.gone].flatMap((o) => Object.keys(o ?? {}))).values();
  for (const id of ids) {
    if (!HL_ID.test(id)) continue;
    const x = own(a?.hl, id), y = own(b?.hl, id);
    const e = !x ? y : !y ? x : String(y.t ?? '') > String(x.t ?? '') ? y : x;
    const g = later(own(a?.gone, id), own(b?.gone, id));
    if (e && (!g || String(e.t ?? '') >= g)) hl[id] = e;
    else if (g) gone[id] = g;
  }
  return { hl, gone };
}
