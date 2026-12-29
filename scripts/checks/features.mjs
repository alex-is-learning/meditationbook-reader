// The features page in the built site, against src/config/features.json: each sentence as the file has it, each "Try it" link
// to a page that holds the thing it promises, and nothing of the book on the page.
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { distDir, listFiles, routeOf, report } from './lib.mjs';

const DIST = distDir();
const file = JSON.parse(fs.readFileSync(process.env.FEATURES_FILE ?? 'src/config/features.json', 'utf8'));
const FIXED = ['/', '/tour/', '/random/', '/practices/', '/glossary/', '/starred/', '/highlights/', '/pdf/', '/pdf/wider-margins/', '/about/'];
const DO = ['search', 'progress', 'look', 'tour', 'para', 'select', 'quote', 'gloss', 'preview', 'fold'];
const RUN = 8;

const faults = [];
const routes = new Set(listFiles(DIST).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/')).map((f) => routeOf(f)));
const relOf = (route) => `${route.slice(1)}${route.endsWith('/') ? 'index.html' : ''}`;
const cache = new Map();
const page = (route) => {
  if (!cache.has(route)) cache.set(route, routes.has(route) ? cheerio.load(fs.readFileSync(path.join(DIST, relOf(route)), 'utf8')) : null);
  return cache.get(route);
};
const wordsOf = (s) => s.replace(/\u200b/g, '').split(/\s+/).filter(Boolean);

const has = (sel, n = 1) => ($) => $(sel).length >= n;
const all = (...tests) => ($) => tests.every((t) => t($));
const section = has('button[data-mark]');
const passage = all(section, ($) => $('.prose[data-book] p').toArray().some((p) => wordsOf($(p).text()).length >= 12));
const epubLinks = ($) => $('a[href]').toArray().filter((a) => a.attribs.href.endsWith('.epub')).length;
const longWords = ($) => $('article.page [data-book]').toArray()
  .filter((e) => !$(e).parents('[data-book]').length)
  .reduce((n, e) => n + wordsOf($(e).text()).length, 0);

const PROOF = {
  volumes: all(has('nav.map .segments a[data-card]'), ($) => $('ol.shelf li.vol[data-vol]').length === 9),
  colours: has('.key i.k', 3),
  tour: has('section.tour[id^="q"]'),
  lens: all(...['all', 'tour', 'done', 'unread'].map((l) => has(`button[data-lens="${l}"]`))),
  search: all(has('button[data-open="search"]'), has('dialog#search')),
  random: has('[data-random-page]'),
  practices: has('[data-practices]'),
  glossary: has('article[data-glossary-page]'),
  look: all(section, has('button[data-open="look"]'), has('dialog#look')),
  para: all(section, has('button[data-para]'), has('article.page:not(.directory)'), ($) => longWords($) >= 400),
  one: all(has('article.page.directory .sub[data-p]', 100), has('button[data-para]')),
  items: all(section, has('html[data-one][data-items]'), has('button[data-para]'), has('button[data-item-random]')),
  folds: has('article [data-fold][data-fk]', 3),
  footnotes: ($) => /^#fn-\d+$/.test($('a.fn#fnr-1[data-fn]').attr('href') ?? '') && $(`a.fn-back[id="${$('a.fn#fnr-1').attr('href').slice(1)}"]`).length === 1,
  gloss: has('.prose[data-book] span.gl[data-gl]', 3),
  previews: has('article[data-previews] .prose a[data-preview]', 2),
  keys: has('nav.end a.next, nav.end a.prev'),
  ticks: has('button.tick', 2),
  stars: has('[data-starred-list]'),
  highlights: passage,
  quote: passage,
  'hl-list': has('[data-hl-page]'),
  sync: all(has('button[data-open="progress"]'), has('[data-sync-make]')),
  pdfs: all(has('.pdfs table'), ($) => $('a[href$=".pdf"]').length >= 10),
  wide: has('a[data-goatcounter-click$="-wide"]'),
  epubs: ($) => epubLinks($) >= 20,
  original: all(section, ($) => $('.lede a').toArray().some((a) => $(a).text().trim() === 'Original')),
  official: has('[data-about]'),
};
const NO_LINK = new Set(['resume', 'share', 'words', 'accounts', 'money']);

const pdfPage = page('/pdf/');
// A build with no PDFs (SKIP_PDF, or a build on macOS) still has the page /pdf/, with no file on it.
const built = { pdfs: !!pdfPage && pdfPage('a[href$=".pdf"]').length > 0, epubs: !!pdfPage && epubLinks(pdfPage) > 0 };

// ---------- the file ----------
// The file names no section: not by address, and not by id. A name in braces in a sentence is a value that the build takes
// from the book of the day. This check works each value out again from the built pages.
const ids = new Set();
const itemPages = [];
for (const route of routes) {
  if (!/^\/v\/[^/]+\/[^/]+\/$/.test(route)) continue;
  const html = fs.readFileSync(path.join(DIST, relOf(route)), 'utf8');
  const id = /<button\b[^>]*\bdata-mark="([^"]+)"/.exec(html)?.[1];
  if (!id) continue;
  ids.add(id);
  if (/<html\b[^>]*\bdata-items\b/.test(html)) itemPages.push(id);
}
const FILLS = { items: itemPages };
const keysOf = (line) => [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
const filled = (f) => keysOf(f.line).every((k) => FILLS[k]?.length);
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
for (const s of strings(file)) {
  if (s.includes('/v/')) faults.push(`features.json names a section address: "${s}"`);
  // An id with no digit ("p", "practices") cannot be told from a word of a sentence, so the test is for ids with a digit. A word keeps its hyphens: "formulation-2" is one id.
  for (const w of s.split(/[^\p{L}\p{N}_-]+/u).map((x) => x.replace(/^[-_]+|[-_]+$/g, ''))) if (/\d/.test(w) && ids.has(w)) faults.push(`features.json names the section "${w}" in "${s}". Write a name in braces that the build fills`);
}
const features = file.groups.flatMap((g) => g.features);
for (const f of features) {
  for (const k of keysOf(f.line)) if (!Object.hasOwn(FILLS, k)) faults.push(`${f.id}: the sentence has "{${k}}", and this check has no value for that name`);
  if (f.href !== undefined && !FIXED.includes(f.href)) faults.push(`${f.id}: href "${f.href}" is not in the list of fixed pages of this check`);
  if (f.do !== undefined && !DO.includes(f.do)) faults.push(`${f.id}: do "${f.do}" is not a known name`);
  if (!Object.hasOwn(PROOF, f.id) && !NO_LINK.has(f.id)) faults.push(`${f.id}: this check has no proof for that feature. Give it a line in PROOF (or in NO_LINK) in scripts/checks/features.mjs`);
}
for (const id of new Set(features.map((f) => f.id))) if (features.filter((f) => f.id === id).length > 1) faults.push(`features.json has the id "${id}" more than once`);

// ---------- the page ----------
const $ = page('/features/');
if (!$) {
  report('features', ['dist/features/index.html is not there']);
  process.exit(1);
}
const same = (what, got, want) => { if (got !== want) faults.push(`${what} is ${JSON.stringify(got)}, the file has ${JSON.stringify(want)}`); };
// A sentence with a name in braces: the words around the name as the file has them, and in its place the names that this check found, in any order.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function sameLine(f, got) {
  const keys = keysOf(f.line);
  if (!keys.length) return same(`${f.id}: [data-line]`, got, f.line);
  const m = new RegExp(`^${f.line.split(/\{\w+\}/).map(esc).join('(.+)')}$`).exec(got);
  if (!m) return faults.push(`${f.id}: [data-line] is ${JSON.stringify(got)}, the file has ${JSON.stringify(f.line)}`);
  keys.forEach((k, i) => {
    const got1 = m[i + 1].split(/, | and /).sort().join();
    const want1 = [...(FILLS[k] ?? [])].sort().join();
    if (got1 !== want1) faults.push(`${f.id}: [data-line] names "${m[i + 1]}" for {${k}}, and the built pages give "${(FILLS[k] ?? []).join(', ')}"`);
  });
}
const root = $('[data-features]');
if (root.length !== 1) faults.push(`${root.length} [data-features] roots, want 1`);
if (root.find('h1').length !== 1) faults.push(`${root.find('h1').length} h1 in [data-features], want 1`);
same('the h1', root.find('h1').text(), file.title);
same('[data-intro]', root.find('[data-intro]').text(), file.intro);
same('the order of section[data-group]', root.find('section[data-group]').toArray().map((e) => e.attribs['data-group']).join(), file.groups.map((g) => g.id).join());
same('the order of the links of nav.feat-jump', $('nav.feat-jump a[href]').toArray().map((e) => e.attribs.href).join(), file.groups.map((g) => `#${g.id}`).join());
const onPage = $('li[data-feature]').toArray().map((e) => e.attribs['data-feature']);
for (const id of new Set(onPage)) if (onPage.filter((x) => x === id).length > 1) faults.push(`the feature "${id}" is on the page more than once`);

let links = 0;
for (const g of file.groups) {
  const box = root.find(`section[data-group="${g.id}"]`);
  same(`the id of the group "${g.id}"`, box.attr('id'), g.id);
  same(`the h2 of the group "${g.id}"`, box.find('h2').text(), g.title);
  const want = g.features.filter((f) => (!f.needs || built[f.needs]) && filled(f));
  for (const f of g.features) if (Object.keys(FILLS).some((k) => keysOf(f.line).includes(k)) && !filled(f)) console.log(`  note: ${f.id}: not on the page, because no page of the site gives a value for its sentence`);
  same(`the features of the group "${g.id}"`, box.find('li[data-feature]').toArray().map((e) => e.attribs['data-feature']).join(), want.map((f) => f.id).join());
  for (const f of want) {
    const li = box.find(`li[data-feature="${f.id}"]`);
    if (!li.length) continue;
    same(`${f.id}: [data-name]`, li.find('[data-name]').text(), f.name);
    sameLine(f, li.find('[data-line]').text());
    if ((li.attr('data-wide') !== undefined) !== (f.wide === true)) faults.push(`${f.id}: data-wide ${li.attr('data-wide') === undefined ? 'is missing' : 'is there, and the file does not say wide'}`);
    const a = li.find('a[data-try]');
    const query = f.do ? `?try=${f.do}` : '';
    const proof = PROOF[f.id];
    if (!f.href && !f.pick) {
      if (a.length) faults.push(`${f.id}: has a link, and the file gives it no href and no pick`);
      continue;
    }
    if (NO_LINK.has(f.id)) { faults.push(`${f.id}: the file gives it a link, and this check has no proof for it`); continue; }
    if (!a.length) {
      // The build picks a demo page from the book, so a link may be missing only when no page of the site can show the feature.
      const holder = f.pick && proof && [...routes].find((r) => (f.pick === 'volume' ? /^\/v\/[^/]+\/$/ : /^\/v\/[^/]+\/[^/]+\/$/).test(r) && proof(page(r)));
      if (f.href) faults.push(`${f.id}: no a[data-try]`);
      else if (holder) faults.push(`${f.id}: no a[data-try], and ${holder} holds its proof`);
      else console.log(`  note: ${f.id}: no link, and no page of the site holds its proof`);
      continue;
    }
    links++;
    if (a.length > 1) faults.push(`${f.id}: ${a.length} links, want 1`);
    const label = g.try ?? file.try;
    if (!a.first().text().startsWith(label)) faults.push(`${f.id}: the link text ${JSON.stringify(a.first().text())} does not start with "${label}"`);
    const href = a.attr('href') ?? '';
    const hash = f.pick === 'footnote' ? '#fnr-1' : '';
    const target = href.split(/[?#]/)[0];
    if (f.href) same(`${f.id}: the address`, href, `${f.href}${query}`);
    else {
      const shape = f.pick === 'volume' ? /^\/v\/[^/]+\/$/ : /^\/v\/[^/]+\/[^/]+\/$/;
      if (!shape.test(target)) faults.push(`${f.id}: the address ${href} is not a ${f.pick === 'volume' ? 'volume' : 'section'} page`);
      if (href !== `${target}${query}${hash}`) faults.push(`${f.id}: the address is ${href}, want ${target}${query}${hash}`);
    }
    if (!routes.has(target)) { faults.push(`${f.id}: the address ${href} has no page in dist`); continue; }
    if (proof && !proof(page(target))) faults.push(`${f.id}: ${target} does not hold the proof of the feature`);
  }
}

if (!/noindex/.test($('meta[name=robots]').attr('content') ?? '')) faults.push('/features/ has no noindex');
if ($('[data-pagefind-body]').length) faults.push('/features/ is in the search index (data-pagefind-body)');
for (const e of $('img, picture, video, canvas, iframe').toArray()) faults.push(`/features/ has a <${e.name}>`);
if ($('main').text().includes('Alex')) faults.push('the main part of /features/ holds the word "Alex"');

// ---------- no text of the book ----------
const plain = (s) => wordsOf(s.toLowerCase()).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
const textUnder = (el) => (el.type === 'text' ? el.data : ['script', 'style'].includes(el.name) ? '' : (el.children ?? []).map(textUnder).join(el.name === 'span' || el.name === 'a' ? '' : ' '));
const own = plain(root.toArray().map(textUnder).join(' '));
const runs = new Map();
for (let i = 0; i + RUN <= own.length; i++) runs.set(own.slice(i, i + RUN).join(' '), null);
let bookWords = 0;
for (const route of routes) {
  if (!route.startsWith('/v/') && route !== '/start/') continue;
  const doc = cache.get(route) ?? cheerio.load(fs.readFileSync(path.join(DIST, relOf(route)), 'utf8'));
  for (const e of doc('[data-book]').toArray()) {
    if (doc(e).parents('[data-book]').length) continue;
    const words = plain(textUnder(e));
    bookWords += words.length;
    for (let i = 0; i + RUN <= words.length; i++) {
      const run = words.slice(i, i + RUN).join(' ');
      if (runs.has(run)) runs.set(run, route);
    }
  }
}
if (!bookWords) faults.push('no text of the book was found, so the comparison proves nothing');
for (const [run, route] of runs) if (route) faults.push(`${RUN} words in a row are also in the book (${route}): "${run}"`);

// ---------- the links to the page ----------
let feet = 0;
for (const route of routes) {
  const html = fs.readFileSync(path.join(DIST, relOf(route)), 'utf8');
  if (!/<footer\b[^>]*\bdata-notice/.test(html)) continue;
  feet++;
  const foot = /<footer\b[^>]*\bdata-notice[\s\S]*?<\/footer>/.exec(html)?.[0] ?? '';
  if (!cheerio.load(foot)('a[data-feats][href="/features/"]').length) faults.push(`${route}: the foot has no a[data-feats] to /features/`);
}
if (!feet) faults.push('no page has footer[data-notice]');
if (!page('/about/')?.('[data-about-feats] a[href="/features/"]').length) faults.push('/about/ has no [data-about-feats] link to /features/');

report(`features (${onPage.length} features, ${links} links, ${feet} feet, ${bookWords} words of the book compared)`, faults);
