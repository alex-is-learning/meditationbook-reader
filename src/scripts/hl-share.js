// A link to one passage: <address of the section>#hlq=<the passage, as base64url>.
// The link holds the passage and its colour, never the note. A short passage goes whole.
// A long one goes as its first 60 and last 60 characters and its length, and locate() in hl-text.js finds it by those.
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

// e has { q, p, x, c }, as a stored highlight has.
export function shareHash(e) {
  const words = e.q.length <= 160 ? { q: e.q } : { a: e.q.slice(0, 60), z: e.q.slice(-60), l: e.q.length };
  return `#hlq=${b64(JSON.stringify({ ...words, p: String(e.p ?? '').slice(-16), x: String(e.x ?? '').slice(0, 16), c: [1, 2, 3].includes(e.c) ? e.c : 1 }))}`;
}
export const shareUrl = (route, e) => `${location.origin}${route}${shareHash(e)}`;

// What a link asks for, in the form that locate() takes, or null when the part after #hlq= is not from this site.
// The page marks words that it already has. It never writes text from a link into the page.
export function readShare(hash) {
  const m = /^#hlq=([A-Za-z0-9_-]{1,1500})$/.exec(hash ?? '');
  if (!m) return null;
  try {
    const v = JSON.parse(unb64(m[1]));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const str = (s, max) => typeof s === 'string' && s.length <= max;
    const p = v.p ?? '', x = v.x ?? '', c = [1, 2, 3].includes(v.c) ? v.c : 1;
    if (!str(p, 16) || !str(x, 16)) return null;
    if (str(v.q, 160) && v.q.trim()) return { q: v.q, p, x, c };
    if (str(v.a, 60) && v.a && str(v.z, 60) && v.z && Number.isInteger(v.l) && v.l > 0 && v.l <= 4000) return { a: v.a, z: v.z, l: v.l, p, x, c };
  } catch {}
  return null;
}
