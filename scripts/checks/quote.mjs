// The link of a quote card: the page and the picture, drawn only from words of the built book. Node only: it reads dist/ and public/fonts/.
// The repo is public, so each passage here is picked by position or by rule, never by its words.
import { readFileSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { cardOf, DESCRIPTION, GENERAL_ALT, handleQuote, handleQuoteCard, siteLoader } from '../../lib/quote.js';
import { quotePath, readQuote } from '../../lib/quote-code.js';
import { BOOK, LOOKS } from '../../lib/quote-draw.js';
import { FONT_FILES, SERVER_FONTS } from '../../lib/quote-fonts.js';
import { quoteAt, squash } from '../../src/scripts/hl-text.js';

const DIST = process.env.DIST_DIR ?? 'dist';
let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };

for (const [f, name] of FONT_FILES) GlobalFonts.register(readFileSync(f), name);

const file = async (url) => {
  try { return new Response(readFileSync(`${DIST}${url.pathname}`)); } catch { return new Response(null, { status: 404 }); }
};
const loader = siteLoader(file);
const call = async (path, method = 'GET', load = null) => {
  const request = new Request(`http://x${path}`, { method });
  const card = /card\.png(\?|$)|^\/api\/quote-card\//.test(path);
  const r = await (card ? handleQuoteCard(request, load ?? loader(request), { createCanvas, fonts: SERVER_FONTS }) : handleQuote(request, load ?? loader(request)));
  const bytes = Buffer.from(await r.arrayBuffer());
  return { status: r.status, bytes, text: bytes.toString('utf8'), header: (n) => r.headers.get(n) };
};
const png = (r) => r.status === 200 && r.header('content-type') === 'image/png' && r.bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && r.bytes.readUInt32BE(16) === 1200 && r.bytes.readUInt32BE(20) === 630;
const general = (r) => r.status === 302 && r.header('location') === '/card.png' && r.header('cache-control') === 'public, max-age=300, s-maxage=3600';
const unescape = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const tag = (html, name) => { const m = new RegExp(`<meta (?:property|name)="${name}" content="([^"<>]*)">`).exec(html); return m && unescape(m[1]); };

const map = JSON.parse(readFileSync(`${DIST}/quote/map.json`, 'utf8'));
const sectionOf = (id) => JSON.parse(readFileSync(`${DIST}/quote/s/${id}.json`, 'utf8'));
const all = map.v.flatMap((v) => v.s.map(([id, , , title]) => ({ id, title, n: v.n })));
const main = all.find((s) => sectionOf(s.id).t.length >= 3000 && sectionOf(s.id).i.length);
const data = sectionOf(main.id);
// A card is made of whole words. Each passage here is made wider to whole words, by a rule that is written again here.
// A word here: letters and digits, with single joiners between them. Found as whole tokens, which is not how the site finds them.
const TOKEN = /[\p{L}\p{N}\p{M}]+(?:[-\u2011/.,_'’][\p{L}\p{N}\p{M}]+)*/gu, CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const tokens = new Map();
const cuts = (t, k) => {
  if (!tokens.has(t)) tokens.set(t, [...t.matchAll(TOKEN)].map((m) => [m.index, m.index + m[0].length]));
  return tokens.get(t).some(([a, z]) => a < k && k < z) && !CJK.test(t[k - 1]) && !CJK.test(t[k]);
};
const pick = (from, length, t = data.t) => {
  let a = from, z = from + length;
  while (cuts(t, a)) a--;
  while (cuts(t, z)) z++;
  return { ...quoteAt({ text: t }, a, z), c: 2 };
};
const joined = (card) => card?.runs.map((r) => r.t).join('');
const cardFor = (path) => {
  const [, , look, id, passage] = path.split('/');
  const parsed = readQuote(look, id, passage);
  return parsed && cardOf(parsed, sectionOf(id), map);
};

// 1 and 2: a short passage and a long one.
// The link picture in the look "map" holds about 650 characters, so the long one is below that. A longer passage gets the general picture (see below).
const short = pick(100, 70), long = pick(400, 500);
for (const [name, e] of [['short', short], ['long', long]]) {
  const path = quotePath('map', main.id, e);
  const page = await call(path);
  const h = page.text;
  const image = `http://x${path}card.png`;
  const want = {
    'og:type': 'website', 'og:site_name': BOOK, 'og:title': main.title, 'og:description': DESCRIPTION, 'og:url': `http://x${path}`, 'og:image': image,
    'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': e.q.slice(0, 400), 'twitter:card': 'summary_large_image', robots: 'noindex', referrer: 'no-referrer',
  };
  const wrong = Object.entries(want).filter(([k, v]) => tag(h, k) !== v).map(([k]) => k);
  const there = `/v/${main.n}/${main.id}/#hlq=${path.split('/')[4]}`;
  ok(`${name} passage (${e.q.length} characters): the page answers 200 with each tag`, page.status === 200 && !wrong.length && h.includes('<title>') && page.header('cache-control') === 'public, max-age=300, s-maxage=3600', wrong.join(', '));
  ok(`${name} passage: the page goes on to the section page with the #hlq part, by script and by link`, h.includes(`location.replace(${JSON.stringify(there)})`) && h.includes(`<a href="${there}">`) && h.includes(`<link rel="canonical" href="http://x/v/${main.n}/${main.id}/">`));
  const picture = await call(`${path}card.png`);
  ok(`${name} passage: the og:image address answers a PNG of 1200 by 630`, png(picture) && picture.header('cache-control') === 'public, max-age=3600, s-maxage=86400', `${picture.status}, ${picture.bytes.length} bytes`);
  const card = cardFor(path);
  ok(`${name} passage: the words of the card are the characters of the book`, joined(card) === data.t.slice(e.start, e.end) && card.before === data.t.slice(Math.max(0, e.start - 600), e.start) && card.after === data.t.slice(e.end, e.end + 600));
}
const [from, end] = data.i[0];
const slanted = cardFor(quotePath('map', main.id, pick(Math.max(0, from - 30), end - from + 60)));
ok('an italic part of the section is italic on the card', slanted?.runs.some((r) => r.i) && slanted.runs.some((r) => !r.i));
const first = cardFor(quotePath('pen', main.id, short));
ok('the card holds the shape, the look, the colour, the title, the volume and its place on the map', first.shape === 'link' && first.look === 'pen' && first.c === 2 && first.title === main.title && first.vol === main.n && first.map.rows.length === 9 && first.map.rows[first.map.at[0]][first.map.at[1]].join() === map.v.find((v) => v.n === main.n).s.find((s) => s[0] === main.id).slice(1, 3).join());

const noCard = async (name, path) => {
  const page = await call(path), picture = await call(`${path}card.png`);
  ok(name, page.status === 200 && tag(page.text, 'og:image') === 'http://x/card.png' && tag(page.text, 'og:image:alt') === GENERAL_ALT && general(picture) && !cardFor(path), `page ${page.status}, picture ${picture.status}`);
};
const word = short.q.split(' ').find((w) => w.length >= 4);
await noCard('a short passage with one word changed gives no card', quotePath('map', main.id, { ...short, q: short.q.replace(word, 'zzqzz') }));
// A word that is cut can say the opposite of the whole word, so such a link gets no card.
const inside = (from) => { let k = from; while (!cuts(data.t, k)) k++; return k; };
const whole = pick(300, 70);
await noCard('a passage that starts inside a word gives no card', quotePath('map', main.id, { ...quoteAt({ text: data.t }, inside(whole.start + 1), whole.end), c: 2 }));
await noCard('a passage that ends inside a word gives no card', quotePath('map', main.id, { ...quoteAt({ text: data.t }, whole.start, inside(whole.end - 12)), c: 2 }));
// The second part of a word with a hyphen is not a whole word.
const joined2 = all.map((s) => ({ id: s.id, t: sectionOf(s.id).t })).map((s) => ({ ...s, m: /\p{L}{3}-\p{L}{4}/u.exec(s.t) })).find((s) => s.m && s.t.length > s.m.index + 200);
if (joined2) {
  const from = joined2.m.index + 4, to = pick(from + 40, 20, joined2.t).end;
  await noCard(`a passage that starts after the hyphen of a word gives no card (section ${joined2.id})`, quotePath('map', joined2.id, { ...quoteAt({ text: joined2.t }, from, to), c: 2 }));
  const before = pick(Math.max(0, joined2.m.index - 60), 20, joined2.t).start;
  await noCard('a passage that ends before the hyphen of a word gives no card', quotePath('map', joined2.id, { ...quoteAt({ text: joined2.t }, before, joined2.m.index + 3), c: 2 }));
  const grown = pick(from, to - from, joined2.t);
  ok('the same passage with the whole word gives a card', grown.start < from && grown.end === to && joined(cardFor(quotePath('map', joined2.id, grown))) === joined2.t.slice(grown.start, to));
} else ok('the book holds a word with a hyphen', false);
// locate() finds a passage of 80 characters or more by its two ends. The card then shows the book's words, not the link's.
const middle = pick(100, 120);
const changed = quotePath('map', main.id, { ...middle, q: `${middle.q.slice(0, 60)}zzqzz${middle.q.slice(65)}` });
ok('a passage of 80 to 160 characters with its middle changed draws the words of the book', joined(cardFor(changed)) === data.t.slice(middle.start, middle.end) && !(await call(changed)).text.includes('zzqzz'));

// 3: the long form, which holds only the two ends and the length.
await noCard('a long link with a made-up first part gives no card', quotePath('map', main.id, { ...long, q: 'zzqzz '.repeat(10) + long.q.slice(60) }));
const hand = (v) => `/q/map/${main.id}/${Buffer.from(JSON.stringify(v)).toString('base64url')}/`;
await noCard('a long link with ends shorter than this site writes gives no card', hand({ a: data.t.slice(400, 405), z: data.t.slice(900, 905), l: 500 }));
const ends = { a: long.q.slice(0, 60), z: long.q.slice(-60), p: long.p.slice(-16), x: long.x.slice(0, 16), c: 2 };
const real = cardFor(hand({ ...ends, l: long.q.length }));
ok('a long link with real ends and the real length draws the words of the book between them', !!real && joined(real) === data.t.slice(long.start, long.end));
await noCard('a long link with real ends and a length that is not the length between them gives no card', hand({ ...ends, l: long.q.length + 120 }));
const huge = all.map((s) => ({ ...s, t: sectionOf(s.id).t })).find((s) => s.t.length >= 3000);
await noCard('a passage of more than 2,000 characters gives no card', quotePath('map', huge.id, pick(100, 2500, huge.t)));

// 4: bad input.
const good = quotePath('map', main.id, short);
const [, , , , hash] = good.split('/');
const bads = [
  ['an unknown look', `/q/neon/${main.id}/${hash}/`], ['an unknown section id', `/q/map/no-such-section-zz9/${hash}/`], ['the id constructor', `/q/map/constructor/${hash}/`],
  ['an id with ..', `/api/quote/?k=map&s=..&h=${hash}`], ['an id with ../', `/api/quote/?k=map&s=..%2F..%2Fpackage&h=${hash}`], ['an id with /', `/api/quote/?k=map&s=a/b&h=${hash}`],
  ['an id with %', `/q/map/a%25b/${hash}/`], ['a broken % escape', `/q/map/%E0%A4%A/${hash}/`], ['a passage that is not base64url', `/q/map/${main.id}/@@@/`],
  ['a passage that is not JSON', `/q/map/${main.id}/aGVsbG8/`], ['a passage of 5,000 characters', `/q/map/${main.id}/${'A'.repeat(5000)}/`],
  ['an empty look', `/q//${main.id}/${hash}/`], ['an empty id', `/q/map//${hash}/`], ['an empty passage', `/q/map/${main.id}//`],
  ['no parts at all', '/api/quote/'], ['an empty query', '/api/quote/?k=&s=&h='],
];
for (const [name, path] of bads) {
  const paths = [path, path.startsWith('/api/') ? path.replace('/api/quote/', '/api/quote-card/') : `${path}card.png`];
  try {
    const got = [];
    for (const p of paths) for (const method of ['GET', 'HEAD']) got.push(await call(p, method));
    ok(`${name}: 302 to the home page, for the page and the picture`, got.every((r) => r.status === 302 && r.header('location') === '/'), got.map((r) => r.status).join(' '));
  } catch (error) { ok(`${name}: no throw`, false, error.message); }
}
const head = await call(good, 'HEAD'), headCard = await call(`${good}card.png`, 'HEAD');
ok('a HEAD request answers 200 with no body', head.status === 200 && headCard.status === 200 && !head.bytes.length && !headCard.bytes.length);
const broken = { map: async () => null, section: async () => null };
const half = { map: async () => map, section: async () => null };
const fails = [];
for (const load of [broken, half]) for (const p of [good, `${good}card.png`]) fails.push(await call(p, 'GET', load));
ok('a file that cannot be loaded gives 503, not cached', fails.every((r) => r.status === 503 && r.header('cache-control') === 'no-store'), fails.map((r) => r.status).join(' '));
let gets = 0, failing = true;
const flaky = siteLoader(async (url) => { gets++; return failing ? new Response(null, { status: 500 }) : file(url); });
const req = new Request('http://x/');
const none = await flaky(req).map();
failing = false;
const again = await flaky(req).map();
await flaky(req).map();
await flaky(req).section(main.id);
await flaky(req).section(main.id);
ok('the loader tries a failed load again and keeps a good one', none === null && !!again && gets === 3, `${gets} loads`);

// 5: no text of the link is in an answer.
const M = '<script>zz9';
const E = encodeURIComponent(M);
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const marked = [
  `/q/${E}/${main.id}/${hash}/`, `/q/map/${E}/${hash}/`, `/q/map/${main.id}/${E}/`, `${good}?x=${E}`,
  `/q/map/${main.id}/${b64({ q: M })}/`, `/q/map/${main.id}/${b64({ q: short.q, p: M, x: M, c: M, extra: M })}/`,
  `/q/map/${main.id}/${b64({ a: M, z: M, l: 500 })}/`, `/q/map/${main.id}/${b64({ q: M.repeat(10) })}/`,
  `/api/quote/?k=map&s=${main.id}&h=${hash}&x=${E}`, `/api/quote/?k=${E}&s=${E}&h=${E}`,
];
const leaks = [];
for (const path of marked) {
  const r = await call(path);
  const whole = `${r.text}${r.header('location') ?? ''}`;
  if (whole.includes('zz9') || r.status >= 500) leaks.push(`${r.status} ${path.slice(0, 40)}`);
}
ok(`a marker in ${marked.length} places of a link is in no answer`, !leaks.length, leaks.join(' | '));

// 6: a title with a double quote.
const quoted = all.find((s) => s.title.includes('"'));
if (quoted) {
  const t = sectionOf(quoted.id).t;
  const page = await call(quotePath('map', quoted.id, pick(0, Math.min(60, t.length), t)));
  const h = page.text;
  ok(`a title with a double quote is escaped in each place (section ${quoted.id})`, page.status === 200 && tag(h, 'og:title') === quoted.title && !h.includes(quoted.title) && h.split('&#34;').length >= 4 && (h.match(/<meta /g) ?? []).length === (h.match(/<meta (?:charset="utf-8"|(?:name|property)="[^"<>]*" content="[^"<>]*")>/g) ?? []).length);
} else ok('the map holds a title with a double quote', false);

// 7: 40 sections spread over the book, each with a passage from its middle.
const forty = Array.from({ length: 40 }, (_, k) => all[Math.floor((k * all.length) / 40)]);
const odd = [];
let slowest = 0, drawn = 0;
for (const s of forty) {
  const t = sectionOf(s.id).t;
  const path = quotePath(LOOKS[drawn % LOOKS.length], s.id, pick(Math.floor(t.length / 2), 120, t));
  try {
    const started = performance.now();
    const page = await call(path), picture = await call(`${path}card.png`);
    slowest = Math.max(slowest, performance.now() - started);
    if (png(picture)) drawn++;
    if (page.status !== 200 || !(png(picture) || general(picture))) odd.push(`${s.id}: page ${page.status}, picture ${picture.status}`);
  } catch (error) { odd.push(`${s.id}: ${error.message}`); }
}
ok(`a passage in each of 40 sections: the page answers 200 and the picture is a PNG or a 302 (${drawn} drawn, slowest ${Math.round(slowest)} ms for both)`, !odd.length && drawn > 0, odd.slice(0, 4).join(' | '));

// 8: the two forms of request.url, and the rules of vercel.json that make the second one.
const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
const rewrite = (path) => {
  for (const r of config.rewrites) {
    const m = new RegExp(`^${r.source.replace(/\./g, '\\.').replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`).exec(path);
    if (m) return r.destination.replace(/:(\w+)/g, (_, k) => m.groups[k]);
  }
  return null;
};
for (const [name, path] of [['the page', good], ['the picture', `${good}card.png`]]) {
  const query = rewrite(path);
  const a = await call(path), b = query && await call(query);
  ok(`${name}: the path form and the query form of vercel.json give the same answer`, !!b && a.status === 200 && b.status === 200 && a.bytes.equals(b.bytes), query?.slice(0, 40));
}
const noindex = config.headers.filter((h) => h.headers.some((x) => x.key === 'X-Robots-Tag' && x.value === 'noindex')).map((h) => h.source);
ok('vercel.json keeps /quote/ and /q/ out of search engines', noindex.includes('/quote/(.*)') && noindex.includes('/q/(.*)'));
const base = readFileSync('src/layouts/Base.astro', 'utf8');
ok('the description and the general alt text are those of Base.astro', base.includes(DESCRIPTION) && base.includes(GENERAL_ALT) && squash(base).includes(BOOK));

console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
