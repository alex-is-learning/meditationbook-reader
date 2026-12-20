import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse } from 'parse5';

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
  try { frag = decodeURIComponent(frag); } catch {}
  const rel = p.replace(/^\//, '');
  const cands = p.endsWith('/') ? [rel + 'index.html'] : [rel, rel + '.html', rel + '/index.html'];
  const file = cands.find((c) => dist.fileSet.has(c));
  if (!file) return { frag, error: 'no file ' + p };
  return { file, frag, page: dist.byRel.get(file) };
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
