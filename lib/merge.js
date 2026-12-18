// The page and the server use this one rule, so two devices cannot disagree.
// A state is { read: { id: time }, unread: { id: time } }. Each time is an ISO string in UTC with milliseconds, so text order is time order.
// For each section the newest mark wins. If a tick and an un-tick have the same time, the tick wins.
const later = (x, y) => (!x ? y : !y ? x : x >= y ? x : y);
const own = (o, id) => (o && Object.hasOwn(o, id) ? o[id] : undefined);

export function merge(a, b) {
  const out = { read: {}, unread: {} };
  for (const id of new Set([a.read, a.unread, b.read, b.unread].flatMap((o) => Object.keys(o ?? {})))) {
    const r = later(own(a.read, id), own(b.read, id));
    const u = later(own(a.unread, id), own(b.unread, id));
    if (r && (!u || r >= u)) out.read[id] = r;
    else if (u) out.unread[id] = u;
  }
  return out;
}

// A section id is a key in a list and never part of a file name, so most text is safe. "__proto__" is not: an object cannot hold it as a plain key.
export const okId = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 200 && id !== '__proto__' && !/[\u0000-\u001f\u007f]/.test(id);

// A code is 16 characters with no I, L, O or U. A reader can type it in lower case, with or without the hyphens.
export const CODE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
export const tidyCode = (text) => String(text ?? '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const showCode = (code) => code.match(/.{4}/g).join('-');
