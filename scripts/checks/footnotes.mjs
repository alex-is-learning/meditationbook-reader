// Footnote marks in the built pages: each mark in the text is a link to its footnote line, and the mark of the line links back.
// `--pairs` prints each mark with its line, for a person who looks for wrong pairs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { distDir, listFiles, kids, attr, hasAttr, routeOf, report } from './lib.mjs';

const BLOCKS = new Set('address article aside blockquote body caption dd details dialog div dl dt figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table tbody td tfoot th thead tr ul'.split(' '));
const COUNTED = new Set('blockquote dd div dt h1 h2 h3 h4 h5 h6 li p pre td th'.split(' '));
const LINE_BLOCK = new Set('blockquote dd div dt li p td th'.split(' '));
const BAD = new Set(['a', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const MARK = /^(\*{1,6}|\[\*{1,6}\]|\(\*{1,6}\)|\[\d+\])$/;
const FAR = 150;

const classes = (n) => (attr(n, 'class') ?? '').split(/\s+/);
export const textOf = (n) => (n.nodeName === '#text' ? n.value : kids(n).map(textOf).join(''));
export const norm = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const keyOf = (s) => s.replace(/[[\]()]/g, '');

export function readPage(html) {
  const doc = parse(html);
  const stream = [];
  const links = [];
  const ids = new Map();
  const cards = [];
  let blockNo = 0, refresh = false, directory = false;
  (function rec(n, ctx) {
    if (n.nodeName === '#text') { stream.push({ t: 'txt', v: n.value, prose: !!ctx.prose }); return; }
    const tag = n.tagName;
    if (!tag) { kids(n).forEach((c) => rec(c, ctx)); return; }
    if (tag === 'script' || tag === 'style' || tag === 'template') return;
    const id = attr(n, 'id');
    if (id !== undefined) ids.set(id, (ids.get(id) ?? 0) + 1);
    if (id === 'fn-card') cards.push(n);
    if (tag === 'meta' && /refresh/i.test(attr(n, 'http-equiv') ?? '')) refresh = true;
    if (tag === 'article' && classes(n).includes('directory')) directory = true;
    if (tag === 'br') { stream.push({ t: 'brk', kind: 'br' }); return; }
    const isProse = classes(n).includes('prose') && hasAttr(n, 'data-book');
    const next = {
      prose: ctx.prose || (isProse ? n : null),
      bad: BAD.has(tag) ? [...ctx.bad, tag] : ctx.bad,
      sub: tag === 'section' && classes(n).includes('sub') ? n : ctx.sub,
      block: LINE_BLOCK.has(tag) ? n : ctx.block,
    };
    const block = BLOCKS.has(tag);
    if (COUNTED.has(tag)) blockNo++;
    if (block) stream.push({ t: 'brk', kind: 'open', node: n });
    const cls = classes(n);
    const link = tag === 'a' && (cls.includes('fn') || cls.includes('fn-back'))
      ? { node: n, back: cls.includes('fn-back'), both: cls.includes('fn') && cls.includes('fn-back'), id, href: attr(n, 'href'), n: attr(n, 'data-fn'), text: textOf(n), key: keyOf(textOf(n)), bad: ctx.bad, prose: ctx.prose, direct: ctx.prose === n.parentNode, sub: ctx.sub, block: ctx.block, blockNo, start: stream.length }
      : null;
    kids(n).forEach((c) => rec(c, next));
    if (link) { link.end = stream.length; links.push(link); }
    if (block) stream.push({ t: 'brk', kind: 'close', node: n });
  })(doc, { prose: null, bad: [], sub: null, block: null });

  const join = (a, b) => stream.slice(a, b).filter((x) => x.t === 'txt').map((x) => x.v).join('');
  const lineAround = (l) => {
    let a = l.start, b = l.end;
    while (a > 0 && stream[a - 1].t !== 'brk') a--;
    while (b < stream.length && stream[b].t !== 'brk') b++;
    return { a, b, lead: join(a, l.start), rest: join(l.end, b), text: norm(join(a, b)), closer: stream[b] };
  };
  const around = (l) => {
    let a = l.start, got = '';
    while (a > 0 && norm(got).length < 70) { a--; const x = stream[a]; got = (x.t === 'brk' ? ' ' : x.prose ? x.v : '') + got; }
    let b = l.end, after = '';
    while (b < stream.length && after.length < 40 && stream[b].t !== 'brk') { if (stream[b].t === 'txt') after += stream[b].v; b++; }
    return { before: norm(got).slice(-60), after: after.replace(/\s+/g, ' ').slice(0, 15) };
  };
  for (const l of links) {
    if (l.back) {
      l.line = lineAround(l);
      const blk = l.block;
      const sibs = blk ? kids(blk.parentNode) : [];
      const list = sibs.slice(sibs.indexOf(blk) + 1).find((x) => x.tagName);
      const last = l.line.closer?.kind === 'close' && l.line.closer.node === blk;
      l.list = last && /:\s*$/.test(l.line.text) && list && /^(ul|ol)$/.test(list.tagName) ? list : null;
      l.lines = blk ? kids(blk).filter((x) => x.tagName === 'br').length + 1 : 1;
    } else Object.assign(l, around(l));
  }
  return { links, ids, cards, refresh, directory };
}

export function* htmlPages(dir) {
  for (const rel of listFiles(dir).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'))) {
    yield { route: routeOf(rel), html: fs.readFileSync(path.join(dir, rel), 'utf8') };
  }
}

function main() {
  const dir = distDir();
  const pairs = process.argv.includes('--pairs');
  const faults = [], warnings = [], out = [];
  let pages = 0, lines = 0, marks = 0;

  for (const { route, html } of htmlPages(dir)) {
    const fault = (msg) => faults.push(`${route}: ${msg}`);
    const { links, ids, cards, refresh, directory } = readPage(html);
    if (!refresh) {
      if (cards.length !== 1) fault(`${cards.length} elements with id "fn-card", need one`);
      else if (cards[0].tagName !== 'aside' || !hasAttr(cards[0], 'hidden')) fault('#fn-card is not an <aside hidden>');
    }
    for (const [id, count] of ids) {
      if (!/^fnr?-\d/.test(id)) continue;
      if (count > 1) fault(`id "${id}" is on the page ${count} times`);
      if (!links.some((l) => l.id === id)) fault(`id "${id}" is on an element that is not a footnote link`);
    }
    if (!links.length) continue;
    pages++;
    const backs = links.filter((l) => l.back), fns = links.filter((l) => !l.back);
    lines += backs.length;
    marks += fns.length;

    for (const l of links) {
      const name = `link ${l.id ?? '(no id)'} "${l.text}"`;
      if (l.both) fault(`${name} has both classes, fn and fn-back`);
      if (!MARK.test(l.text)) fault(`${name}: the text is not a mark`);
      if (!/^[1-9]\d*$/.test(l.n ?? '')) fault(`${name}: data-fn is "${l.n}"`);
      if (!l.prose) fault(`${name} is outside .prose[data-book]`);
      if (l.direct) fault(`${name} is a direct child of the .prose element`);
      if (l.bad.length) fault(`${name} sits inside <${l.bad.join('> <')}>`);
      if (!l.href?.startsWith('#') || !ids.has(l.href.slice(1))) fault(`${name}: href "${l.href}" points at no id on the page`);
    }

    backs.forEach((b, i) => {
      const name = `footnote line ${i + 1} (${b.id} "${b.text}")`;
      if (b.n !== String(i + 1)) fault(`${name}: data-fn is ${b.n}, but it is line ${i + 1} on the page`);
      if (b.id !== `fn-${b.n}`) fault(`${name}: id should be fn-${b.n}`);
      if (b.href !== `#fnr-${b.n}`) fault(`${name}: href is "${b.href}", should be #fnr-${b.n}`);
      // "(*as long as…)": one opening bracket can come before the mark.
      if (!/^[(\[]?$/.test(norm(b.line.lead))) fault(`${name}: the mark is not at the start of its line, "${norm(b.line.lead).slice(-40)}" comes before it`);
      if (!/[\p{L}\p{N}]/u.test(b.line.rest)) fault(`${name}: no words follow the mark on its line`);
      if (!fns.some((m) => m.n === b.n)) fault(`${name}: no mark in the text has data-fn ${b.n}`);
    });

    const seen = new Map();
    for (const m of fns) {
      const k = (seen.get(m.n) ?? 0) + 1;
      seen.set(m.n, k);
      const name = `mark ${m.id ?? '(no id)'} "${m.text}"`;
      const want = k === 1 ? `fnr-${m.n}` : `fnr-${m.n}-${k}`;
      if (m.id !== want) fault(`${name}: id should be ${want}`);
      if (m.href !== `#fn-${m.n}`) fault(`${name}: href is "${m.href}", should be #fn-${m.n}`);
      const b = backs.find((x) => x.n === m.n);
      if (!b) { fault(`${name}: no footnote line has data-fn ${m.n}`); continue; }
      if (b.key !== m.key) fault(`${name}: its line has another mark, "${b.text}"`);
      if (m.key.startsWith('*') && b.start < m.start) fault(`${name}: an asterisk note whose line is before the mark`);
      if (directory && m.sub !== b.sub) fault(`${name}: the mark and its line are not in the same practice`);
      if (b.blockNo - m.blockNo > FAR) warnings.push(`WARNING: ${route}: ${name} is ${b.blockNo - m.blockNo} blocks before its footnote line`);
    }

    if (pairs) {
      out.push(`\n=== ${route}`);
      for (const m of fns) {
        const b = backs.find((x) => x.n === m.n);
        out.push(`  …${m.before} [${m.text}] ${m.after}`, `      -> ${b ? b.line.text.slice(0, 90) : '(no line)'}`);
      }
    }
  }

  if (pages < 20) faults.push(`only ${pages} pages have a footnote link, need at least 20`);
  if (out.length) console.log(out.join('\n') + '\n');
  for (const w of warnings) console.log(w);
  report(`footnotes (${pages} pages, ${lines} footnote lines, ${marks} marks)`, faults);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
