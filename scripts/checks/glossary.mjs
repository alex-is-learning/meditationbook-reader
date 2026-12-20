import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';
import { distDir, listFiles, kids, attr, report } from './lib.mjs';

const dir = distDir();
const cards = JSON.parse(fs.readFileSync(path.join(dir, 'glossary-cards.json'), 'utf8'));
const glossary = JSON.parse(fs.readFileSync('src/config/glossary.json', 'utf8'));
const termOf = new Map(glossary.terms.map((t) => [t.id, t]));
const formsOf = (t) => [...t.term.split(' / '), ...(t.also ?? [])].map((f) => f.trim());
const isUpper = (f) => f === f.toUpperCase() && f !== f.toLowerCase();
const BAD = new Set(['a', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'script', 'style', 'button']);
const textOf = (n) => (n.nodeName === '#text' ? n.value : kids(n).map(textOf).join(''));

const faults = [];
let marks = 0, pages = 0;
const used = new Set();
const fault = (route, msg) => faults.push(`${route}: ${msg}`);

for (const rel of listFiles(dir).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'))) {
  const route = rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, '');
  const spans = [];
  (function rec(n, bad) {
    if (!n.tagName) { kids(n).forEach((c) => rec(c, bad)); return; }
    if (n.tagName === 'span' && /(^|\s)gl(\s|$)/.test(attr(n, 'class') ?? '')) spans.push({ n, bad });
    const next = BAD.has(n.tagName) ? [...bad, n.tagName] : bad;
    kids(n).forEach((c) => rec(c, next));
  })(parse(fs.readFileSync(path.join(dir, rel), 'utf8')), []);
  if (!spans.length) continue;
  pages++;
  const firstSeen = new Set();
  for (const { n, bad } of spans) {
    marks++;
    const id = attr(n, 'data-gl');
    const classes = (attr(n, 'class') ?? '').split(/\s+/);
    const text = textOf(n);
    used.add(id);
    if (bad.length) fault(route, `mark "${text}" sits inside <${bad.join('> <')}>`);
    if (!(id in cards)) fault(route, `data-gl "${id}" is not in glossary-cards.json`);
    const t = termOf.get(id);
    if (!t) fault(route, `data-gl "${id}" is not a glossary term`);
    else {
      if (t.hover === false) fault(route, `term "${id}" has hover:false but a mark "${text}"`);
      const ok = formsOf(t).some((f) => (isUpper(f) ? f === text : f.toLowerCase() === text.toLowerCase()));
      if (!ok) fault(route, `mark "${text}" is not a form of "${id}"`);
    }
    const first = classes.includes('gl-first');
    if (first && firstSeen.has(id)) fault(route, `two gl-first for "${id}"`);
    if (!first && !firstSeen.has(id)) fault(route, `first mark of "${id}" ("${text}") is not gl-first`);
    firstSeen.add(id);
  }
}
if (pages < 100) faults.push(`only ${pages} pages hold a mark, need at least 100`);

report(`glossary (${marks} marks, ${pages} pages, ${used.size} terms)`, faults);
