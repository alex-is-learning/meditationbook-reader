// Fold lines in the built pages. The rule of .claude/rules/folds.md is worked out again from the HTML and compared
// with the attributes that the build wrote. `--list` prints each fold line with the words in its range.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { distDir, listFiles, kids, attr, hasAttr, routeOf, report } from './lib.mjs';

const KEY = /^[0-9a-z]{8,13}(-\d+)?$/;
// Well under the real numbers: the daily sync runs this check, and one changed heading must not stop it.
const MIN_PAGES = 15, MIN_LINES = 100;
const SMALL_PARTS = 100, MAX_WORDS = 20, REPEATED = 0.4;

const classes = (n) => (attr(n, 'class') ?? '').split(/\s+/);
const elements = (n) => kids(n).filter((c) => c.tagName);
const textOf = (n) => (n.nodeName === '#text' ? n.value : ['script', 'style', 'template'].includes(n.tagName) ? '' : kids(n).map(textOf).join(''));
export const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const wordsIn = (s) => squash(s).split(' ').filter(Boolean).length;
const hasWords = (els) => /[\p{L}\p{N}]/u.test(els.map(textOf).join(''));

// The level of a lead paragraph: 7 when all of it is bold, 8 when all of it is italic, else null.
const leadOf = (p) => {
  let chars = false, plain = false, upright = false;
  (function rec(n, bold, italic) {
    if (n.nodeName === '#text') {
      if (!/[^\s:\u200b]/.test(n.value)) return;
      chars = true;
      if (!bold) plain = true;
      if (!italic) upright = true;
      return;
    }
    kids(n).forEach((c) => rec(c, bold || n.tagName === 'strong' || n.tagName === 'b', italic || n.tagName === 'em' || n.tagName === 'i'));
  })(p, false, false);
  if (!chars || wordsIn(textOf(p)) > MAX_WORDS) return null;
  return !plain ? 7 : !upright ? 8 : null;
};

const speaker = (text) => {
  const s = text.replace(/[\s:]+$/, '');
  return /^(\p{Lu}{1,3}|\(\p{Lu}{1,3}\)|\[\p{Lu}{1,3}\])$/u.test(s) || s === 'Mark' || /\d{1,2}:\d{2}/.test(s);
};

const walkAll = (n, fn, parent = null) => {
  if (n.tagName) fn(n, parent);
  kids(n).forEach((c) => walkAll(c, fn, n));
};

export function readPage(html) {
  const all = [];
  walkAll(parse(html), (el, parent) => all.push({ el, parent }));
  const isProse = (n) => n?.tagName === 'div' && classes(n).includes('prose') && hasAttr(n, 'data-book');
  const isSub = (n) => n?.tagName === 'section' && classes(n).includes('sub');
  const title = squash(textOf(all.find((x) => x.el.tagName === 'h1' && hasAttr(x.el, 'data-book'))?.el ?? { nodeName: '#text', value: '' }));
  const small = all.filter((x) => isSub(x.el)).length > SMALL_PARTS;
  const dialogue = /dialogue/i.test(title);
  const proses = all.filter((x) => isProse(x.el)).map((x) => x.el);
  const leads = proses.flatMap((b) => elements(b).filter((c) => c.tagName === 'p' && leadOf(c))).map((p) => squash(textOf(p)));
  const seen = new Map();
  for (const t of leads) seen.set(t, (seen.get(t) ?? 0) + 1);
  const repeated = leads.length > 0 && leads.filter((t) => seen.get(t) > 1).length / leads.length >= REPEATED;
  const leadsOff = dialogue || repeated;
  const bareBlock = (b) => kids(b).some((c) => c.nodeName === '#text' && squash(c.value));
  const levelOf = (el) => {
    // A line with no letter or digit (a rule of dashes) is not a fold line and ends no range.
    if (!hasWords([el])) return null;
    if (/^h[2-6]$/.test(el.tagName)) return Number(el.tagName[1]);
    return el.tagName === 'p' && !leadsOff && !speaker(squash(textOf(el))) ? leadOf(el) : null;
  };

  const lines = [], empty = new Set();
  const add = (el, level, range, ender, part = false) => {
    if (!hasWords(range)) { empty.add(el); return; }
    lines.push({ el, level, range, ender, part, words: squash(textOf(el)), rangeWords: wordsIn(range.map(textOf).join(' ')) });
  };
  if (!small) {
    for (const block of proses) {
      if (bareBlock(block)) continue;
      const row = elements(block);
      // From the last to the first: only a candidate that is itself a fold line ends a range.
      const valid = [];
      for (let i = row.length - 1; i >= 0; i--) {
        const level = levelOf(row[i]);
        if (level === null) continue;
        let j = i + 1;
        while (j < row.length && !(valid[j] !== undefined && valid[j] <= level)) j++;
        const range = row.slice(i + 1, j);
        if (hasWords(range)) valid[i] = level;
        add(row[i], level, range, row[j] ?? null);
      }
    }
    for (const { el, parent } of all) {
      if (el.tagName !== 'h2' || !hasAttr(el, 'data-book') || !isSub(parent) || !hasWords([el])) continue;
      const row = elements(parent);
      add(el, 2, row.slice(row.indexOf(el) + 1), null, true);
    }
  }

  const order = new Map(all.map((x, i) => [x.el, i]));
  lines.sort((a, b) => order.get(a.el) - order.get(b.el));

  const why = (el) => {
    const parent = all.find((x) => x.el === el)?.parent;
    const part = el.tagName === 'h2' && hasAttr(el, 'data-book') && isSub(parent);
    if (small) return 'the page of the small practices has no fold lines';
    if (empty.has(el)) return 'its range has no letter or digit';
    if (!hasWords([el])) return 'the line has no letter or digit';
    if (part) return 'unexpected';
    if (!isProse(parent)) return `<${el.tagName}> is not a direct child of div.prose[data-book]`;
    if (bareBlock(parent)) return 'its prose block has bare text at its top level';
    if (/^h[2-6]$/.test(el.tagName)) return 'unexpected';
    if (el.tagName !== 'p') return `<${el.tagName}> is not a heading or a paragraph`;
    if (!leadOf(el)) return `not an all-bold or all-italic paragraph of ${MAX_WORDS} words at most`;
    if (dialogue) return 'a lead line on a page with "dialogue" in its title';
    if (repeated) return 'a lead line on a page where 40% or more of the lead paragraphs repeat';
    return 'a speaker name';
  };

  const marked = all.map((x) => x.el).filter((el) => hasAttr(el, 'data-fold') || hasAttr(el, 'data-fk'));
  const parts = all.filter((x) => isSub(x.el)).length;
  return { title, small, dialogue, repeated, parts, lines, marked, why };
}

export function* sectionPages(dir) {
  for (const rel of listFiles(dir).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'))) {
    const section = /^v\/[^/]+\/([^/]+)\/index\.html$/.exec(rel)?.[1];
    yield { route: routeOf(rel), section: section ?? null, html: fs.readFileSync(path.join(dir, rel), 'utf8') };
  }
}

export const label = (el) => `<${el.tagName}> "${squash(textOf(el)).slice(0, 50)}"`;

function main() {
  const dir = distDir();
  const list = process.argv.includes('--list');
  const faults = [], out = [];
  let pages = 0, total = 0, italic = 0;
  const italicPages = new Set();

  for (const { route, section, html } of sectionPages(dir)) {
    const fault = (msg) => faults.push(`${route}: ${msg}`);
    if (!section) {
      if (/\sdata-f(old|k)=/.test(html)) {
        walkAll(parse(html), (el) => { if (hasAttr(el, 'data-fold') || hasAttr(el, 'data-fk')) fault(`${label(el)} has fold attributes, and this is not a section page`); });
      }
      continue;
    }
    const page = readPage(html);
    const expected = new Map(page.lines.map((l) => [l.el, l]));
    const keys = new Set();
    for (const el of page.marked) {
      if (!expected.has(el)) fault(`${label(el)} has fold attributes and is not a fold line: ${page.why(el)}`);
      const key = attr(el, 'data-fk');
      if (key === undefined) fault(`${label(el)} has data-fold and no data-fk`);
      else {
        if (!KEY.test(key)) fault(`${label(el)}: the key "${key}" has the wrong form`);
        if (keys.has(key)) fault(`${label(el)}: the key "${key}" is on the page more than once`);
        keys.add(key);
      }
      if (!hasAttr(el, 'data-fold')) fault(`${label(el)} has data-fk and no data-fold`);
    }
    for (const l of page.lines) {
      const got = attr(l.el, 'data-fold');
      if (got === undefined) fault(`${label(l.el)} is a fold line (level ${l.level}) and has no data-fold`);
      else if (got !== String(l.level)) fault(`${label(l.el)}: data-fold is "${got}", should be ${l.level}`);
    }
    const n = page.marked.filter((el) => hasAttr(el, 'data-fold')).length;
    if (n) pages++;
    total += n;
    for (const el of page.marked) if (attr(el, 'data-fold') === '8') { italic++; italicPages.add(section); }
    if (list) for (const l of page.lines) out.push(`${section}  ${l.level}  ${attr(l.el, 'data-fk') ?? '-'}  ${l.words.slice(0, 60)}  (${l.rangeWords} words)`);
  }

  if (pages < MIN_PAGES) faults.push(`only ${pages} pages have a fold line, need at least ${MIN_PAGES}`);
  if (total < MIN_LINES) faults.push(`only ${total} fold lines in the book, need at least ${MIN_LINES}`);
  if (out.length) console.log(out.join('\n') + '\n');
  report(`folds (${total} fold lines on ${pages} pages, ${italic} of level 8 in ${italicPages.size} sections)`, faults);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
