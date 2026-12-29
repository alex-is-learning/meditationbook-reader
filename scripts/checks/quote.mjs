// The link of a quote card: the page and the picture, drawn only from words of the built book. Node only: it reads dist/ and public/fonts/.
// The repo is public, so each passage here is picked by position or by rule, never by its words.
import { readFileSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { cardOf, DESCRIPTION, GENERAL_ALT, handleQuote, handleQuoteCard, siteLoader } from '../../lib/quote.js';
import { endsWord, quotePath, readQuote, startsWord } from '../../lib/quote-code.js';
import { BOOK, LOOKS } from '../../lib/quote-draw.js';
import { FONT_FILES, SERVER_FONTS } from '../../lib/quote-fonts.js';
import { locate, quoteAt, squash } from '../../src/scripts/hl-text.js';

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
// A card is made of whole words. Each passage here is made wider to whole words, by a rule that is written again here, in another way than the site's:
// the text is cut at each space and long dash, and a card can leave out the opening marks at the start of a piece and the closing marks at its end.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, edgesOf = new Map();
const edges = (t) => {
  if (edgesOf.has(t)) return edgesOf.get(t);
  // The characters with no width count as not there, and two or more hyphens in a row are a dash.
  const pos = new Int32Array(t.length + 1);
  let bare = '';
  for (let k = 0; k < t.length; k++) { pos[k] = bare.length; if (!/[\u200B-\u200D\u2060]/.test(t[k])) bare += t[k]; }
  pos[t.length] = bare.length;
  bare = bare.replace(/--+/g, (m) => ' '.repeat(m.length));
  const s = new Uint8Array(bare.length + 1).fill(1), e = new Uint8Array(bare.length + 1).fill(1);
  for (const m of bare.matchAll(/[^\s\u2012-\u2015]+/gu)) {
    const a = m.index, z = a + m[0].length;
    for (let k = a + 1; k < z; k++) {
      const cjk = CJK.test(bare[k - 1]) || CJK.test(bare[k]);
      s[k] = cjk || /^[([{"“‘'«]*$/.test(bare.slice(a, k)) ? 1 : 0;
      e[k] = cjk || /^[)\]}"”’'».,;:!?…]*$/.test(bare.slice(k, z)) ? 1 : 0;
    }
  }
  // A place outside the text cuts no word.
  const inText = (k) => k > 0 && k < t.length;
  const r = { start: (k) => !inText(k) || !!s[pos[k]], end: (k) => !inText(k) || !!e[pos[k]] };
  edgesOf.set(t, r);
  return r;
};
const badStart = (t, k) => !edges(t).start(k), badEnd = (t, k) => !edges(t).end(k);
const pick = (from, length, t = data.t) => {
  let a = from, z = from + length;
  while (badStart(t, a)) a--;
  while (badEnd(t, z)) z++;
  return { ...quoteAt({ text: t }, a, z), c: 2 };
};
// The two rules must agree at each place of each section: a fault of the site's rule shows here, with no passage picked by hand.
{
  let places = 0, differ = 0, where = '';
  for (const s of all) {
    const t = sectionOf(s.id).t, rule = edges(t);
    for (let k = 0; k <= t.length; k++) {
      places++;
      if (startsWord(t, k) !== rule.start(k) || endsWord(t, k) !== rule.end(k)) { differ++; where ||= `${s.id} at ${k}`; }
    }
    edgesOf.delete(t);
  }
  ok('at each place of each section, the site and this check agree where a card can start and end', differ === 0 && places > 1e6, `${places} places, ${differ} differ${where && `, first: ${where}`}`);
}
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
const firstBad = (bad, from) => { let k = from; while (!bad(data.t, k)) k++; return k; };
const whole = pick(300, 70);
await noCard('a passage that starts inside a word gives no card', quotePath('map', main.id, { ...quoteAt({ text: data.t }, firstBad(badStart, whole.start + 1), whole.end), c: 2 }));
await noCard('a passage that ends inside a word gives no card', quotePath('map', main.id, { ...quoteAt({ text: data.t }, whole.start, firstBad(badEnd, whole.end - 12)), c: 2 }));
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
{
  const P = 'alpha bravo charlie delta ', X = ' echo foxtrot golf hotel', now = 'the quick brown fox jumps over the lazy dog';
  const t = `Start. ${P}${now}${X}. End.`, at = t.indexOf(now);
  const entry = (q) => ({ q, p: P, x: X, o: at });
  const found = (r) => !!r && !r.exact && t.slice(r.start, r.end) === now;
  ok('a highlight finds its words again with one word changed, doubled or missed', [now.replace('brown', 'qzx'), now.replace('brown', 'brown brown'), now.replace('brown ', '')].every((q) => found(locate(t, entry(q)))));
  ok('a share link with the short form of p and x finds them too', found(locate(t, { q: now.replace('brown', 'qzx'), p: P.slice(-16), x: X.slice(0, 16) })));
  ok('a length far from the real one is not found', locate(t, entry('qzx '.repeat(30))) === null);
  ok('p or x shorter than 16 characters are not used', locate(t, { ...entry(now.replace('brown', 'qzx')), p: P.slice(-15) }) === null && locate(t, { ...entry(now.replace('brown', 'qzx')), x: X.slice(0, 15) }) === null);
  const moved = `${P}its${X}. Then it's here again, far from there.`, place = P.length;
  ok('the surroundings win over the stored word at another place', ((r) => !!r && !r.exact && r.start === place && r.end === place + 3)(locate(moved, { q: "it's", p: P, x: X, o: place })));
  const both = `Other red owl stands here. ${P}red owl${X}.`, mine = both.lastIndexOf('red owl');
  ok('an exact match with all of p and x around it wins', ((r) => !!r && r.exact && r.start === mine)(locate(both, { q: 'red owl', p: P, x: X, o: 0 })));
  ok('exact words with changed surroundings and no span stay found', locate(`Zulu. red owl. Zulu.`, { q: 'red owl', p: P, x: X, o: 0 })?.exact === true);
  ok('a span of only white space is not found', locate(`${P} ${X}`, entry('qzx')) === null);
  const two = `${P}red fox${X} and ${P}red cat${X}`, second = two.lastIndexOf('red');
  ok('of two places of the same length the old place chooses', locate(two, { q: 'red owl', p: P, x: X, o: second }).start === second);
  ok('a share link that fits two places of the same length is not found', locate(two, { q: 'red owl', p: P, x: X }) === null);
  const grown = `${P}red owl and${X}`;
  ok('exact words with all of p before them stay when a word after them is new', ((r) => !!r && r.exact && r.start === P.length && r.end === P.length + 7)(locate(grown, { q: 'red owl', p: P, x: X, o: P.length })));
  const near = `Zulu red owl yankee. x${P.slice(-16)}red cat${X.slice(0, 16)}y.`;
  ok('for a stored highlight the 16 characters next to a passage do not win over exact words', ((r) => !!r && r.exact && near.slice(r.start, r.end) === 'red owl')(locate(near, { q: 'red owl', p: P, x: X, o: 0 })));
  const far = `Start. omega${P.slice(5)}${now}${X}. End.`;
  ok('the 16 characters next to a passage find it when its words are nowhere and a far word of p is new', ((r) => !!r && !r.exact && far.slice(r.start, r.end) === now)(locate(far, { ...entry(now.replace('brown', 'qzx')), o: far.indexOf(now) })));
}
// The highlights find a passage of 80 characters or more by its two ends when its middle changed. That is right for a reader's own highlight, and it is not exact enough for a card.
const middle = pick(100, 120);
await noCard('a passage of 80 to 160 characters with its middle changed gives no card', quotePath('map', main.id, { ...middle, q: `${middle.q.slice(0, 60)}zzqzz${middle.q.slice(65)}` }));

// 3: the long form, which holds only the two ends and the length.
await noCard('a long link with a made-up first part gives no card', quotePath('map', main.id, { ...long, q: 'zzqzz '.repeat(10) + long.q.slice(60) }));
const hand = (v) => `/q/map/${main.id}/${Buffer.from(JSON.stringify(v)).toString('base64url')}/`;
await noCard('a long link with ends shorter than this site writes gives no card', hand({ a: data.t.slice(400, 405), z: data.t.slice(900, 905), l: 500 }));
const ends = { a: long.q.slice(0, 60), z: long.q.slice(-60), p: long.p.slice(-16), x: long.x.slice(0, 16), c: 2 };
const real = cardFor(hand({ ...ends, l: long.q.length }));
ok('a long link with real ends and the real length draws the words of the book between them', !!real && joined(real) === data.t.slice(long.start, long.end));
await noCard('a long link with real ends and a length that is not the length between them gives no card', hand({ ...ends, l: long.q.length + 120 }));
// A text that says one thing many times: two stretches with the same ends and the same length, and other words between them. Made-up words, not the book's.
const A = 'one two three four five six seven eight nine ten eleven yes '.slice(0, 60), Z = ' and so the last sixty characters of it are these words here'.slice(-60);
const say = (word) => `${A}${`${word} `.repeat(12)}${Z}`;
const twice = { t: `Before the first. ${say('resist')} Between the two. ${say('follow')} After the second.`, i: [] };
const stretchOf = (v) => joined(cardOf({ look: 'map', id: main.id, e: { ...v, c: 1 } }, twice, map));
const len = say('resist').length;
ok('the made-up text holds two stretches with the same ends and length', say('follow').length === len && A.length === 60 && Z.length === 60);
ok('a long link that fits two stretches with other words gives no card', cardOf({ look: 'map', id: main.id, e: { a: A, z: Z, l: len, p: '', x: '', c: 1 } }, twice, map) === null);
ok('the characters around the passage choose the stretch', stretchOf({ a: A, z: Z, l: len, p: 'efore the first. ', x: ' Between the two' }) === say('resist') && stretchOf({ a: A, z: Z, l: len, p: 'ween the two. ', x: ' After the secon' }) === say('follow'));
// The same over the whole book: passages spread over each section, picked by position. A card holds exactly the words of its link, or the link gets no card.
{
  const LENGTHS = [12, 45, 90, 170, 300, 520];
  const cardAt = (id, d, entry) => { const parsed = readQuote('map', id, quotePath('map', id, { ...entry, c: 2 }).split('/')[4]); return { long: parsed?.e.a !== undefined, card: parsed && cardOf(parsed, d, map) }; };
  let n = 0, same = 0, other = 0, none = 0, noneShort = 0, cut = 0, cutCard = 0;
  for (const s of all) {
    const d = sectionOf(s.id), t = d.t;
    for (let k = 0; k < 24 && t.length > 700; k++, n++) {
      const from = Math.floor(((k + 0.5) * (t.length - 600)) / 24), entry = pick(from, LENGTHS[n % LENGTHS.length], t);
      const { long, card } = cardAt(s.id, d, entry);
      if (!card) { none++; if (!long) noneShort++; } else if (joined(card) === t.slice(entry.start, entry.end)) same++; else other++;
      // The same passage with its start moved into a word.
      let inWord = entry.start + 1;
      while (inWord < entry.end - 3 && !badStart(t, inWord)) inWord++;
      if (inWord < entry.end - 3) { cut++; if (cardAt(s.id, d, quoteAt({ text: t }, inWord, entry.end)).card) cutCard++; }
    }
    edgesOf.delete(t);
  }
  ok('passages spread over each section: a card holds exactly the words of its link', other === 0 && same > 4000, `${n} passages, ${same} cards, ${other} with other words`);
  ok('a whole-word passage gets no card only as a long link in a text that says one thing many times', noneShort === 0 && none <= n / 100, `${none} with no card, ${noneShort} of them short`);
  ok('the same passages with a start inside a word get no card', cutCard === 0 && cut > 4000, `${cut} passages, ${cutCard} cards`);
}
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
