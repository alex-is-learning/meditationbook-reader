import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse } from 'parse5';
import * as cheerio from 'cheerio';

export const upstreamDir = () => path.resolve(process.env.UPSTREAM_DIR || '.upstream');
export const distDir = () => path.resolve(process.env.DIST_DIR || 'dist');

const BLOCK = new Set('address article aside blockquote body br caption center dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li main nav ol option p pre section summary table tbody td tfoot th thead tr ul'.split(' '));
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'head', 'title']);

export const BOILERPLATE = [
  ['a', /^\[Go up to this (?:section['’]s|appendix['’]) line in the (?:Full|Appendix) Table of Contents\]\s*\[Go to the Partial Guided Tour \(in the Quick Start Guide\)\]$/],
  ['b', /^\[Click to go back to the corresponding entry in the ["“]auxiliary names["”] appendix\]$/],
  ['c', /^\[This \(super\)section intentionally left blank\. Scroll down for the contentful subsections!\]$/],
];
const BOILERPLATE_ANYWHERE = BOILERPLATE.map(([k, r]) => [k, new RegExp(r.source.slice(1, -1), 'g')]);

export const kids = (n) => (n.tagName === 'template' && n.content ? n.content.childNodes : n.childNodes) || [];
export const attr = (n, name) => n.attrs?.find((a) => a.name === name)?.value;
export const hasAttr = (n, name) => !!n.attrs?.some((a) => a.name === name);

export function splitWords(s) {
  return s.replace(/\u200b/g, '').split(/\s+/).filter(Boolean);
}

function collapsedText(n, lim = 600) {
  let out = '';
  (function rec(x) {
    if (out.length > lim) return;
    if (x.nodeName === '#text') out += x.value;
    else if (x.tagName && !SKIP.has(x.tagName)) kids(x).forEach(rec);
  })(n);
  return out.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
}

export function boilerplateKind(n) {
  if (!['p', 'li', 'div'].includes(n.tagName)) return null;
  const t = collapsedText(n);
  if (t.length > 400 || !t.startsWith('[')) return null;
  for (const [k, r] of BOILERPLATE) if (r.test(t)) return k;
  return null;
}

export function leftoverBoilerplate(tokens) {
  const s = tokens.join(' ');
  const out = {};
  for (const [k, r] of BOILERPLATE_ANYWHERE) {
    const loose = new RegExp(r.source.replace(/\\s\*/g, '\\s*'), 'g');
    out[k] = (s.match(loose) || []).length;
  }
  return out;
}

export function extract(doc, { bookOnly = false } = {}) {
  const tokens = [];
  let cur = '';
  const h1 = [];
  const idPos = new Map();
  const idSec = new Map();
  const anchors = [];
  const removed = { a: 0, b: 0, c: 0 };
  let nestedBook = 0;
  let bookCount = 0;
  const flush = () => {
    if (cur) { tokens.push(cur); cur = ''; }
  };
  const text = (v) => {
    const s = v.replace(/\u200b/g, '');
    if (!s) return;
    const lead = /^\s/.test(s), trail = /\s$/.test(s);
    const ws = s.split(/\s+/).filter(Boolean);
    if (!ws.length) { flush(); return; }
    if (lead) flush();
    ws.forEach((w, i) => {
      if (i > 0) flush();
      cur += w;
    });
    if (trail) flush();
  };
  function rec(n, inBook) {
    if (n.nodeName === '#text') { if (!bookOnly || inBook) text(n.value); return; }
    if (!n.tagName) { kids(n).forEach((c) => rec(c, inBook)); return; }
    if (SKIP.has(n.tagName)) return;
    let book = inBook;
    if (bookOnly && hasAttr(n, 'data-book')) {
      if (inBook) nestedBook++;
      else { book = true; bookCount++; flush(); }
    }
    const k = (!bookOnly || book) ? boilerplateKind(n) : null;
    if (k) { removed[k]++; return; }
    const counting = !bookOnly || book;
    const isBlock = BLOCK.has(n.tagName);
    if (isBlock && counting) flush();
    if (n.tagName === 'h1' && counting) h1.push(tokens.length);
    const id = attr(n, 'id');
    if (id !== undefined && counting) {
      if (!idPos.has(id)) { idPos.set(id, []); idSec.set(id, []); }
      idPos.get(id).push(tokens.length);
      idSec.get(id).push(h1.length - 1);
    }
    const name = n.tagName === 'a' ? attr(n, 'name') : undefined;
    if (name !== undefined && counting) {
      if (!idPos.has(name)) { idPos.set(name, []); idSec.set(name, []); }
      idPos.get(name).push(tokens.length);
      idSec.get(name).push(h1.length - 1);
    }
    const href = n.tagName === 'a' ? attr(n, 'href') : undefined;
    const start = tokens.length;
    kids(n).forEach((c) => rec(c, book));
    if (isBlock && counting) flush();
    if (bookOnly && hasAttr(n, 'data-book') && !inBook) flush();
    if (href !== undefined && counting) {
      const t = tokens.slice(start);
      if (cur) t.push(cur);
      anchors.push({ href, pos: start, end: tokens.length, text: t.join(' ') });
    }
  }
  rec(doc, false);
  flush();
  return { tokens, h1, idPos, idSec, anchors, removed, nestedBook, bookCount };
}

const HTML_TAGS = new Set([...BLOCK, ...SKIP, 'html', 'a', 'span', 'em', 'strong', 'b', 'i', 'u', 's', 'sub', 'sup', 'small', 'code', 'hr', 'img', 'input', 'button', 'iframe', 'meta', 'link', 'base', 'center', 'col', 'colgroup', 'label', 'q', 'cite', 'del', 'ins', 'mark', 'abbr']);

// Two places where the reader shows Mark's words better than his own page, on purpose:
// 1. Words such as <this other person>: browsers read them as tags and hide them.
// 2. The one pipe table, which his Markdown version prints as raw pipes ("maybe only renders correctly in github-flavored markdown").
export const readable = (html) =>
  html
    .replace(/<(\/?)([a-zA-Z][\w-]*)/g, (m, _s, t) => (HTML_TAGS.has(t.toLowerCase()) ? m : m.replace('<', '&lt;')))
    .replace(/<p>\|[\s\S]*?<\/p>/g, (m) => m.replace(/\|(?:\s*---\s*\|)+/g, ' ').replace(/(^|[\s>])\|(?=[\s<])/g, '$1 '));

// The two places where Mark's own page asks for money: his Patreon link and his PayPal donate button, as a link.
export function donateOf(html) {
  const patreon = [...new Set([...html.matchAll(/href="(https:\/\/www\.patreon\.com\/[^"]+)"/g)].map((m) => m[1]))];
  const button = [...new Set([...html.matchAll(/<form action="https:\/\/www\.paypal\.com\/donate"[^>]*>\s*<input type="hidden" name="hosted_button_id" value="(\w+)"/g)].map((m) => m[1]))];
  return [...patreon, ...button.map((id) => `https://www.paypal.com/donate/?hosted_button_id=${id}`)];
}

let oracleCache;
export function loadOracle() {
  if (oracleCache) return oracleCache;
  const file = path.join(upstreamDir(), 'index.html');
  if (!fs.existsSync(file)) throw new Error(`oracle missing: ${file}`);
  const doc = parse(readable(fs.readFileSync(file, 'utf8')));
  const x = extract(doc);
  const first = x.h1[0] ?? 0;
  const sections = x.h1.map((s, i) => ({ index: i, start: s, end: x.h1[i + 1] ?? x.tokens.length }));
  const idList = [...x.idPos.keys()];
  oracleCache = { ...x, first, sections, idList, headerIds: idList.filter((i) => x.idPos.get(i)[0] < first) };
  return oracleCache;
}

export function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

export const routeOf = (rel) => {
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel;
};

export function scanPage(html, rel) {
  const doc = parse(html);
  const book = extract(doc, { bookOnly: true });
  const ids = new Set();
  const dupIds = [];
  const links = [];
  const canonical = [];
  const notice = [];
  const commit = [];
  const donate = [];
  let metaRefresh = false;
  (function rec(n) {
    if (n.tagName) {
      const id = attr(n, 'id');
      for (const v of [id, n.tagName === 'a' ? attr(n, 'name') : undefined]) {
        if (v !== undefined) { if (ids.has(v)) dupIds.push(v); ids.add(v); }
      }
      const t = n.tagName;
      if (t === 'a' && hasAttr(n, 'href')) links.push({ tag: t, value: attr(n, 'href') });
      if (t === 'link' && hasAttr(n, 'href') && !['canonical'].includes(attr(n, 'rel'))) links.push({ tag: t, value: attr(n, 'href') });
      if ((t === 'script' || t === 'img' || t === 'source') && hasAttr(n, 'src')) links.push({ tag: t, value: attr(n, 'src') });
      if (t === 'a' && hasAttr(n, 'data-canonical')) canonical.push(attr(n, 'href'));
      if (t === 'a' && hasAttr(n, 'data-donate')) donate.push(attr(n, 'href'));
      if (hasAttr(n, 'data-notice')) notice.push(collapsedText(n, 5000));
      if (hasAttr(n, 'data-commit')) commit.push({ text: collapsedText(n, 5000), attrs: n.attrs.map((a) => a.value).join(' '), times: [] });
      if (t === 'meta' && /refresh/i.test(attr(n, 'http-equiv') || '')) metaRefresh = true;
    }
    kids(n).forEach(rec);
  })(doc);
  return { rel, route: routeOf(rel), book, ids, dupIds, links, canonical, notice, commit, donate, metaRefresh };
}

export function loadDist(dir = distDir()) {
  if (!fs.existsSync(dir)) throw new Error(`dist missing: ${dir}`);
  const files = listFiles(dir);
  const fileSet = new Set(files);
  const htmlRels = files.filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'));
  const pages = htmlRels.map((rel) => scanPage(fs.readFileSync(path.join(dir, rel), 'utf8'), rel));
  const byRel = new Map(pages.map((p) => [p.rel, p]));
  const idPages = new Map();
  for (const p of pages) for (const id of p.ids) { if (!idPages.has(id)) idPages.set(id, []); idPages.get(id).push(p); }
  let anchors = null;
  const ap = path.join(dir, 'anchors.json');
  if (fs.existsSync(ap)) anchors = JSON.parse(fs.readFileSync(ap, 'utf8'));
  return { dir, files, fileSet, pages, byRel, idPages, anchors };
}

export function resolveHref(dist, href, fromRoute) {
  if (/^(mailto:|tel:|javascript:|data:)/i.test(href)) return { skip: true };
  let u;
  try { u = new URL(href, 'http://dist.invalid' + fromRoute); } catch { return { error: 'unparseable' }; }
  if (u.host !== 'dist.invalid') return { external: true };
  let p;
  try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
  let frag = u.hash ? u.hash.slice(1) : '';
  // A text fragment (#:~:text=words) names no id: it names words that the target page must hold.
  let text;
  if (frag.startsWith(':~:')) {
    const words = frag.match(/[:&]text=([^&]*)/)?.[1];
    if (words !== undefined) try { text = decodeURIComponent(words); } catch { text = words; }
    frag = '';
  }
  try { frag = decodeURIComponent(frag); } catch {}
  const rel = p.replace(/^\//, '');
  const cands = p.endsWith('/') ? [rel + 'index.html'] : [rel, rel + '.html', rel + '/index.html'];
  const file = cands.find((c) => dist.fileSet.has(c));
  if (!file) return { frag, error: 'no file ' + p };
  return { file, frag, page: dist.byRel.get(file), ...(text === undefined ? {} : { text }) };
}

export function gitInfo(dir = upstreamDir()) {
  const g = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();
  const sha = g('log', '-1', '--format=%H');
  return {
    sha,
    short: sha.slice(0, 7),
    committerDate: g('log', '-1', '--format=%cs'),
    committerIso: g('log', '-1', '--format=%cI'),
    authorDate: g('log', '-1', '--format=%as'),
    authorIso: g('log', '-1', '--format=%aI'),
  };
}

export function report(title, faults, notes = []) {
  for (const n of notes) console.log('  note: ' + n);
  if (faults.length) {
    console.log(`FAIL ${title}: ${faults.length} fault(s)`);
    for (const f of faults.slice(0, 60)) console.log('  - ' + f);
    if (faults.length > 60) console.log(`  ... and ${faults.length - 60} more`);
    process.exitCode = 1;
  } else console.log(`PASS ${title}`);
}

export function locateSections(oracle, dist) {
  const pages = dist.pages.filter((p) => p.book.tokens.length);
  const SEP = '\u0001';
  const starts = [];
  let off = 1;
  const parts = [];
  for (const p of pages) { starts.push(off); const s = p.book.tokens.join(' '); parts.push(s); off += s.length + 3; }
  const bigD = ' ' + parts.join(` ${SEP} `) + ' ';
  const secStr = oracle.sections.map((s) => oracle.tokens.slice(s.start, s.end).join(' '));
  const oparts = oracle.sections.map((s, i) => secStr[i]);
  const bigO = ' ' + oparts.join(` ${SEP} `) + ' ';
  const pageAt = (o) => {
    let lo = 0, hi = starts.length - 1, ans = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (starts[m] <= o) { ans = m; lo = m + 1; } else hi = m - 1; }
    return pages[ans];
  };
  const countIn = (big, pat, want = Infinity) => {
    let c = 0, i = big.indexOf(pat);
    const at = [];
    while (i !== -1 && c < want) { c++; at.push(i); i = big.indexOf(pat, i + 1); }
    return { c, at };
  };
  const result = oracle.sections.map((s, i) => {
    const pat = ' ' + secStr[i] + ' ';
    if (!secStr[i]) return { index: i, empty: true, pages: [], inDist: 0, inOracle: 0 };
    const d = countIn(bigD, pat, 50);
    const o = countIn(bigO, pat, 50);
    return { index: i, pages: [...new Set(d.at.map((x) => pageAt(x + 1).rel))], inDist: d.c, inOracle: o.c };
  });
  return { result, bigD, secStr, pages, starts, pageAt, countIn };
}

// His page for the PDF and EPUB checks, read the way a browser reads it, with the hidden words made visible by the checks' own rule.
const BROWSER_TAGS = new Set('a span br center em strong b i u s sub sup small p div blockquote ul ol li hr code pre table thead tbody tr th td h1 h2 h3 h4 h5 h6'.split(' '));
export function shownPage(raw) {
  const cut = raw.indexOf('<h1');
  // His last </body> and </html> are real tags and not words of the book: a reviewer saw them as text at the end of the last file.
  const last = raw.lastIndexOf('</body>');
  const end = last > cut ? last : raw.length;
  const $ = cheerio.load(raw.slice(0, cut) + raw.slice(cut, end).replace(/<(\/?)([a-zA-Z][\w-]*)(?!\w*:)/g, (m, _s, tag) => (BROWSER_TAGS.has(tag.toLowerCase()) ? m : '&lt;' + m.slice(1))) + raw.slice(end));
  $('body script, body noscript, body #darkmode, body .paypal-button').remove();
  return $;
}

// The lines of a contents page, worked out from the headings of a file and from book.json.
export const TITLE_MAX = 90;
const DEPTH_MAX = 6;
export function contentsRule(bookJson, volumes) {
  const sectionDepth = new Map(bookJson.front.sections.filter((x) => x.id).flatMap((x) => [x.id, ...(x.aliasIds ?? [])].map((id) => [id, 1])));
  const markDepth = (it, d) => { for (const id of [it.id, ...(it.aliasIds ?? [])]) if (!sectionDepth.has(id)) sectionDepth.set(id, d); (it.children ?? []).forEach((c) => markDepth(c, d + 1)); };
  bookJson.volumes.forEach((v) => v.items.forEach((it) => markDepth(it, 1)));
  for (const v of volumes) if (v.anchorId && !v.anchorId.endsWith('*')) sectionDepth.set(v.anchorId, 0);
  const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
  return (doc, { flat, sectionsOnly }) => {
    const rows = [];
    let sec = null;
    doc('h1, h2, h3, h4, h5, h6').each((_, h) => {
      const $h = doc(h);
      if ($h.closest('.pdf-front, .pdf-contents').length) return;
      const text = squash($h.text());
      if (!/[\p{L}\p{N}]/u.test(text)) return;
      const known = [h, ...$h.find('[id]').toArray()].map((e) => e.attribs.id).filter(Boolean).find((id) => sectionDepth.has(id));
      const level = Number(h.name[1]);
      if (known !== undefined || sec === null) { sec = { depth: known === undefined || flat ? 0 : sectionDepth.get(known), stack: [level] }; rows.push({ h, text, level, section: true, depth: sec.depth }); }
      else if (!sectionsOnly) {
        while (sec.stack.length && sec.stack.at(-1) >= level) sec.stack.pop();
        rows.push({ h, text, level, section: false, depth: sec.depth + sec.stack.length });
        sec.stack.push(level);
      }
    });
    for (const r of rows) {
      r.id = r.h.attribs.id;
      r.title = r.text.replace(/\s*:$/, '');
    }
    const least = Math.min(...rows.map((r) => r.depth));
    for (const r of rows) r.d = Math.min(r.depth - least, DEPTH_MAX);
    return rows.length < 2 ? [] : rows;
  };
}

export const fragmentOf = (href) => {
  const f = href.slice(1);
  try { return decodeURIComponent(f); } catch { return f; }
};

// The rule for a link that leaves a file: which ids his page has, which are lines of a list, and which file holds each.
export function linkRule($, bookJson, volumes) {
  const nodes = $('body').children().toArray();
  const topOf = new Map();
  nodes.forEach((n, i) => $(n).find('[id]').addBack('[id]').each((_, e) => { if (!topOf.has(e.attribs.id)) topOf.set(e.attribs.id, i); }));
  const anchorOnly = (n) => n.name === 'p' && !$(n).text().replace(/[\s\u200b]/g, '') && $(n).find('span[id]').length > 0 && $(n).find('*').toArray().every((e) => e.name === 'span');
  const startAt = (i) => { while (i > 0 && anchorOnly(nodes[i - 1])) i--; return i; };
  const seen = new Set(), twice = new Set();
  $('body [id]').each((_, e) => (seen.has(e.attribs.id) ? twice : seen).add(e.attribs.id));
  const faults = [];
  const volumeStarts = volumes.map((v) => {
    const id = v.anchorId.endsWith('*') ? [...topOf.keys()].find((k) => k.startsWith(v.anchorId.slice(0, -1))) : v.anchorId;
    if (!topOf.has(id)) faults.push(`his page has no id for the start of volume ${v.number}`);
    return { number: v.number, at: startAt(topOf.get(id) ?? nodes.length) };
  });
  const parts = bookJson.volumes.find((v) => v.number === 9).items.map((it, i) => {
    const found = [it.id, ...(it.aliasIds ?? [])].map((id) => topOf.get(id)).filter((j) => j !== undefined);
    if (!found.length) faults.push(`his page has no heading id for appendix ${it.id}`);
    return { at: startAt(Math.min(...found, nodes.length)), label: it.title.match(/^appendix \d+/i)?.[0].toLowerCase() ?? `vol. 9, part ${i + 1}` };
  });
  const listLines = new Map();
  // An id that is on his page twice counts at its first place, so only the first element with an id can be a list line.
  const met = new Set();
  $('body [id]').each((_, a) => {
    if (met.has(a.attribs.id)) return;
    met.add(a.attribs.id);
    if (a.name !== 'a' || !(a.attribs.href ?? '').startsWith('#')) return;
    const to = fragmentOf(a.attribs.href);
    if (to !== a.attribs.id && topOf.has(to)) listLines.set(a.attribs.id, to);
  });
  const labelOf = (id) => {
    const i = topOf.get(id);
    if (i < volumeStarts[0].at) return 'front matter';
    const v = volumeStarts.filter((x) => x.at <= i).at(-1);
    return v.number === 9 ? (parts.filter((x) => x.at <= i).at(-1) ?? parts[0]).label : `vol. ${v.number}`;
  };
  const nodeText = nodes.map((n) => compact($(n).text()));
  return { nodes, nodeText, topOf, twice, ids: new Set(topOf.keys()), listLines, labelOf, startAt, faults };
}

// The row number (from 1) of each id that stands on or inside a heading with a contents line.
export const lineOfId = (doc, rows) => {
  const map = new Map();
  rows.forEach((r, i) => { for (const e of [r.h, ...doc(r.h).find('[id]').toArray()]) if (e.attribs.id && !map.has(e.attribs.id)) map.set(e.attribs.id, i + 1); });
  return map;
};

// What rule B wants for one of his links in one file.
export function wantedLink(rule, href, idsInFile, lines) {
  if (href === undefined) return { kind: 0, href };
  // He wrote some links to a place in his own page as a full address: rule B covers them as it covers a “#” link.
  if (href.startsWith('https://meditationbook.page/#')) href = href.slice('https://meditationbook.page/'.length);
  // A link of his with no “#” and no scheme (one now, “185h”) is an address on his site, and a file must not point it at the machine that made the file.
  if (!href.startsWith('#')) return { kind: 0, href: /^[a-z][a-z0-9+.-]*:/i.test(href) ? href : new URL(href, 'https://meditationbook.page/').href };
  const id = fragmentOf(href);
  if (idsInFile.has(id)) return { kind: 1, href, id };
  const line = lines.get(rule.listLines.get(id));
  if (line !== undefined) return { kind: 2, line, id };
  const out = `https://meditationbook.page/${href}`;
  return rule.ids.has(id) ? { kind: 3, href: out, label: rule.labelOf(id), id } : { kind: 4, href: out, id };
}

// pdftotext drops a hyphen at a line end, so the PDF check leaves hyphens out; white space never counts.
export const compact = (s, hyphens = true) => s.normalize('NFKC').replace(/[\s\u200b\ufe0f\u00ad]+/g, '').replace(hyphens ? /$^/ : /[-‐]/g, '');

// The guided tour: his own tour-list section, then each section of the built tour page once, in the order of that page. Sections are found from the heading ids in book.json and his page, not from the render script.
export const tourExpected = (doc, bookJson, faults, bodyText) => {
  const ns = doc('body').contents().toArray();
  const topOf = new Map();
  ns.forEach((n, i) => { if (n.type === 'tag') doc(n).find('[id]').addBack('[id]').each((_, e) => { if (!topOf.has(e.attribs.id)) topOf.set(e.attribs.id, i); }); });
  const secs = bookJson.front.sections.filter((x) => x.id).map((x) => ({ id: x.id, ids: [x.id] }));
  const walk = (it) => { secs.push({ id: it.id, ids: [it.id, ...(it.aliasIds ?? [])] }); it.children.forEach(walk); };
  bookJson.volumes.forEach((v) => v.items.forEach(walk));
  const at = new Map();
  for (const x of secs) { const i = x.ids.map((id) => topOf.get(id)).filter((j) => j !== undefined).sort((a, b) => a - b)[0]; if (i !== undefined) at.set(x.id, i); }
  const sorted = [...new Set(at.values())].sort((a, b) => a - b);
  const range = (i) => [i, sorted[sorted.indexOf(i) + 1] ?? ns.length];
  const front = sorted.filter((i) => i <= topOf.get('qq')).at(-1);
  const page = fs.existsSync('dist/tour/index.html') ? cheerio.load(fs.readFileSync('dist/tour/index.html', 'utf8')) : null;
  if (!page) return null;
  const ids = [...new Set(page('li.row[data-id]').toArray().map((e) => e.attribs['data-id']))];
  const missingIds = ids.filter((id) => !at.has(id));
  if (missingIds.length) faults.push(`the built tour page lists sections that his page does not have: ${missingIds.join(' ')}`);
  const starts = [front, ...ids.map((id) => at.get(id)).filter((i) => i !== undefined && i !== front)];
  return { ids, text: bodyText(starts.map((i) => ns.slice(...range(i)))) };
};

// The ids of his page that a slice holds.
export function idsOfSlice(doc, rule) {
  const ids = new Set(doc('body [id]').toArray().filter((e) => !doc(e).closest('.pdf-front, .pdf-contents').length).map((e) => e.attribs.id).filter((id) => rule.ids.has(id)));
  // His page has a few ids twice. A browser goes to the first one, so such an id counts as inside the file only if the file holds the first one.
  const texts = `\u0001${doc('body').children().toArray().map((e) => compact(doc(e).text())).join('\u0001')}\u0001`;
  for (const id of [...ids].filter((x) => rule.twice.has(x))) {
    const j = rule.topOf.get(id);
    if (![rule.nodeText.slice(j, j + 3), rule.nodeText.slice(Math.max(j - 2, 0), j + 1)].some((w) => texts.includes(`\u0001${w.join('\u0001')}\u0001`))) ids.delete(id);
  }
  return ids;
}
