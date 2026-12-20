import { readFileSync } from 'node:fs';

const load = (f) => JSON.parse(readFileSync(`src/generated/${f}`, 'utf8'));
export const book = load('book.json');
export const anchors = load('anchors.json');

export const isFiller = (s) => s.status === 'stub' || s.status === 'placeholder';

export function readable(nodes) {
  return nodes.flatMap((n) => [...(n.isContainer ? [] : [n]), ...readable(n.children)]);
}
export const bySection = new Map(book.volumes.flatMap((v) => {
  const all = (nodes) => nodes.flatMap((n) => [n, ...all(n.children)]);
  return all(v.items).map((n) => [n.id, n]);
}));
export const inOrder = book.volumes.flatMap((v) => readable(v.items));
export const volumeOf = (n) => book.volumes.find((v) => v.number === n);

const shorts = new Map(JSON.parse(readFileSync('src/config/volumes.json', 'utf8')).map((v) => [v.number, v.short]));
// The header shows one word of a volume's title. If Mark changes the title and the word is gone from it, the whole title shows again.
export function crumbOf(v) {
  const full = `${v.number || ''} ${v.title}`.trim();
  const short = shorts.get(v.number);
  const own = short && v.title.split(/[^\p{L}]+/u).includes(short);
  return { href: `/v/${v.number}/`, title: own ? `${v.number} ${short}` : full, full: own ? full : undefined };
}

// The state of a section is its colour on every page: on the author's tour, a draft, a stub, or the rest.
export const kindOf = (s) => (isFiller(s) ? 'filler' : s.status === 'draft' ? 'draft' : 'done');
export const onTour = (s) => s.guidedTourGroups.length > 0;
export const to = (s) => ({ 'data-to': kindOf(s), 'data-id': s.id, 'data-tour': onTour(s) ? '' : undefined });
const byRoute = new Map(inOrder.map((s) => [s.route, s]));
// A link in the text gets the state of the section that it opens. The link's own words and address do not change.
export const withStates = (html) => html.replace(/<a (?=[^>]*?href="(\/v\/\d+\/[^"#/]+\/)(?:#[^"]*)?")/g, (m, route) => {
  const s = byRoute.get(route);
  return s ? `<a data-to="${kindOf(s)}"${onTour(s) ? ' data-tour' : ''} ` : m;
});

export function duration(minutes) {
  if (minutes < 56) return `${minutes} min`;
  const half = Math.round(minutes / 30) / 2;
  return half === 1 ? '1 hour' : `${half} hours`;
}
export const longDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Chicago' });
export const shortDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'America/Chicago' });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const STATE = /[[(][^\])]*\b(?:draft|stub|scratch|placeholder|incomplete|messy|editing|work in progress|not yet written|barely edited|experimental)\b[^\])]*[\])]/gi;
export const titleHtml = (t) => esc(t).replace(STATE, (m) => `<span class="state">${m}</span>`);

export const question = (q) => q.match(/^[^?]*\?/)?.[0] ?? q;

export const timeOf = (s) => (s.wordCount < 125 ? 'under 1 min' : duration(s.readMinutes));
