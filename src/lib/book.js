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
