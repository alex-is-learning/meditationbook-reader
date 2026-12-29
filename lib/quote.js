// The server side of a quote card's link: the small page that X reads, and the picture that the page names.
// The one rule: a picture or a page of this site shows only words that are in the book. The text of a link is used to find a passage, never to write one.
import { endsWord, readQuote, runsOf, startsWord } from './quote-code.js';
import { BOOK, drawCard, SHAPES } from './quote-draw.js';
import { squash } from '../src/scripts/hl-text.js';

// The same words as in src/layouts/Base.astro, which a function cannot import.
export const DESCRIPTION = 'An unofficial, non-commercial way to read Mark’s meditationbook.page, with nine volumes, search and ticks for what you’ve read.';
export const GENERAL_ALT = 'The nine volumes of the book as coloured bars, drawn to scale';
const MAX_PASSAGE = 2000;
const AROUND = 600;
const ALT_MAX = 400;
// shareHash() gives exactly this much of each end of a long passage. Shorter ends are not from this site, and they make the search slow.
const END = 60;
const KEEP = 8;

// `load` for one request: { map(), section(id) }, each null when the file cannot be loaded. get(url) answers as fetch does.
// The files are kept for the life of the running copy of the function, and a failed load is tried again.
export function siteLoader(get) {
  let map = null;
  const sections = new Map();
  const json = async (url) => { const r = await get(url); if (!r.ok) throw new Error(url.pathname); return r.json(); };
  return (request) => ({
    map: () => (map ??= json(new URL('/quote/map.json', request.url)).catch(() => { map = null; return null; })),
    section(id) {
      let found = sections.get(id);
      if (!found) {
        found = json(new URL(`/quote/s/${id}.json`, request.url)).catch(() => { sections.delete(id); return null; });
        sections.set(id, found);
        if (sections.size > KEEP) sections.delete(sections.keys().next().value);
      }
      return found;
    },
  });
}

function entryOf(map, id) {
  for (const v of map.v) {
    const s = v.s.find((x) => x[0] === id);
    if (s) return { n: v.n, title: s[3] };
  }
  return null;
}

// Where the passage of a link is in the text of its section: { start, end } or null. A card is exact or it is not there.
// A short link holds its words. A long link holds the first and the last characters of its words, and their length.
// The characters around the passage (p, x) choose between two places. If places with different words are left, the link gets no card:
// in a section that says one thing many times, a wrong passage under the author's name is worse than none.
// locate() is not used here: it also finds a passage whose middle changed, which is right for a reader's own highlight and not for a card.
function placeOf(text, e) {
  const long = e.a !== undefined, first = long ? e.a : squash(e.q), length = long ? e.l : first.length;
  if (!first || (long && (e.a.length !== END || e.z.length !== END || e.l < 2 * END))) return null;
  const p = e.p ?? '', x = e.x ?? '';
  const fit = (start, end) => {
    let n = 0;
    for (let k = 1; k <= p.length && text[start - k] === p[p.length - k]; k++) n++;
    for (let k = 0; k < x.length && text[end + k] === x[k]; k++) n++;
    return n;
  };
  let best = -1, starts = [];
  for (let i = text.indexOf(first); i >= 0; i = text.indexOf(first, i + 1)) {
    if (long && !text.startsWith(e.z, i + length - END)) continue;
    const n = fit(i, i + length);
    if (n > best) { best = n; starts = [i]; } else if (n === best) starts.push(i);
  }
  if (!starts.length) return null;
  const words = text.slice(starts[0], starts[0] + length);
  return starts.every((i) => text.startsWith(words, i)) ? { start: starts[0], end: starts[0] + length } : null;
}

// The card of a link, or null. A card shows the words of the link only when those exact words are in the book, as whole words.
export function cardOf(parsed, data, map) {
  const entry = entryOf(map, parsed.id), e = parsed.e;
  if (!entry) return null;
  const found = placeOf(data.t, e);
  if (!found || found.end - found.start > MAX_PASSAGE) return null;
  const { start, end } = found;
  // The maker makes each card of whole words. A link that cuts a word is not from the maker.
  if (!startsWord(data.t, start) || !endsWord(data.t, end)) return null;
  const slant = new Set(data.i.flatMap(([a, z]) => Array.from({ length: z - a }, (_, k) => a + k)));
  const rows = [], vols = map.v.filter((v) => v.n >= 1 && v.n <= 9).sort((a, b) => a.n - b.n);
  let at = null;
  for (const [row, v] of vols.entries()) {
    rows.push(v.s.map(([, words, state]) => [words, state]));
    const index = v.s.findIndex((x) => x[0] === parsed.id);
    if (index >= 0) at = [row, index];
  }
  return {
    look: parsed.look, shape: 'link', c: e.c,
    runs: runsOf(data.t, start, end, (k) => slant.has(k)),
    before: data.t.slice(Math.max(0, start - AROUND), start), after: data.t.slice(end, end + AROUND),
    title: entry.title, vol: at ? entry.n : 0, map: { rows, at },
  };
}

// The three parts of an address, from the path that the visitor asked for or from the query of the rewrite in vercel.json.
function parsedOf(url) {
  const path = /^\/q\/([^/]*)\/([^/]*)\/([^/]*)\/(?:card\.png)?$/.exec(url.pathname);
  const [look, id, passage] = path ? path.slice(1) : ['k', 's', 'h'].map((k) => url.searchParams.get(k));
  const parsed = readQuote(look, id, passage);
  return parsed && { ...parsed, passage };
}

const answer = (request, status, body, headers) => new Response(request.method === 'HEAD' ? null : body, { status, headers });
const to = (request, location, headers = {}) => answer(request, 302, null, { location, ...headers });
// A link with no card gets the general picture of the site. The host keeps this answer, so one such address costs one run of the function.
const general = (request) => to(request, '/card.png', { 'cache-control': 'public, max-age=300, s-maxage=3600' });
const down = (request) => answer(request, 503, null, { 'cache-control': 'no-store' });

// { parsed, entry, card } for a good address, or { response } for one that gets no page or picture.
async function lookUp(request, load) {
  const parsed = parsedOf(new URL(request.url));
  if (!parsed) return { response: to(request, '/') };
  const map = await load.map();
  if (!map) return { response: down(request) };
  const entry = entryOf(map, parsed.id);
  if (!entry) return { response: to(request, '/') };
  const data = await load.section(parsed.id);
  if (!data) return { response: down(request) };
  return { parsed, entry, card: cardOf(parsed, data, map) };
}

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function handleQuote(request, load) {
  const { response, parsed, entry, card } = await lookUp(request, load);
  if (response) return response;
  const { origin } = new URL(request.url);
  const address = `${origin}/q/${parsed.look}/${parsed.id}/${parsed.passage}/`;
  const section = `/v/${entry.n}/${parsed.id}/`;
  const there = `${section}${parsed.hash}`;
  const alt = card ? [...card.runs.map((r) => r.t).join('')].slice(0, ALT_MAX).join('') : GENERAL_ALT;
  const meta = (key, value, attribute = 'property') => `<meta ${attribute}="${key}" content="${escape(value)}">`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(`${entry.title} · ${BOOK}`)}</title>
${meta('og:type', 'website')}
${meta('og:site_name', BOOK)}
${meta('og:title', entry.title)}
${meta('og:description', DESCRIPTION)}
${meta('og:url', address)}
${meta('og:image', card ? `${address}card.png` : `${origin}/card.png`)}
${meta('og:image:width', 1200)}
${meta('og:image:height', 630)}
${meta('og:image:alt', alt)}
${meta('twitter:card', 'summary_large_image', 'name')}
${meta('robots', 'noindex', 'name')}
${meta('referrer', 'no-referrer', 'name')}
<link rel="canonical" href="${escape(origin + section)}">
</head>
<body>
<script>location.replace(${JSON.stringify(there)})</script>
<a href="${escape(there)}">${escape(entry.title)}</a>
</body>
</html>
`;
  return answer(request, 200, html, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=3600' });
}

// The caller has the fonts ready, and `fonts` names them for drawCard (lib/quote-fonts.js).
export async function handleQuoteCard(request, load, { createCanvas, fonts }) {
  const { response, card } = await lookUp(request, load);
  if (response) return response;
  if (!card) return general(request);
  const canvas = createCanvas(...SHAPES[card.shape]);
  if (!drawCard(canvas.getContext('2d'), { ...card, fonts }).ok) return general(request);
  return answer(request, 200, await canvas.encode('png'), { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600, s-maxage=86400' });
}
