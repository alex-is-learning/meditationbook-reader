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

const fold = (s) => s.toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, ' ');
const phrases = glossary.terms.filter((t) => t.hover !== false).flatMap((t) => (t.hoverNot ?? []).map((p) => ({ id: t.id, p: fold(p) })));
const phraseSeen = new Set();
const faults = [];
let marks = 0, pages = 0;
const used = new Set();
const fault = (route, msg) => faults.push(`${route}: ${msg}`);

for (const rel of listFiles(dir).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'))) {
  const route = rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, '');
  const spans = [];
  const doc = parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
  (function rec(n, bad) {
    if (!n.tagName) { kids(n).forEach((c) => rec(c, bad)); return; }
    if (n.tagName === 'span' && /(^|\s)gl(\s|$)/.test(attr(n, 'class') ?? '')) spans.push({ n, bad });
    const next = BAD.has(n.tagName) ? [...bad, n.tagName] : bad;
    kids(n).forEach((c) => rec(c, next));
  })(doc, []);
  if (route.startsWith('/v/')) { const all = fold(textOf(doc)); for (const { p } of phrases) if (all.includes(p)) phraseSeen.add(p); }
  if (!spans.length) continue;
  pages++;
  const firstSeen = new Set();
  for (const { n, bad } of spans) {
    marks++;
    const id = attr(n, 'data-gl');
    const classes = (attr(n, 'class') ?? '').split(/\s+/);
    const text = textOf(n);
    used.add(id);
    if (n.parentNode.tagName && attr(n.parentNode, 'data-book') !== undefined && /(^|\s)prose(\s|$)/.test(attr(n.parentNode, 'class') ?? '')) fault(route, `mark "${text}" is a direct child of a prose block`);
    if (bad.length) fault(route, `mark "${text}" sits inside <${bad.join('> <')}>`);
    if (!(id in cards)) fault(route, `data-gl "${id}" is not in glossary-cards.json`);
    const t = termOf.get(id);
    if (!t) fault(route, `data-gl "${id}" is not a glossary term`);
    else {
      if (t.hover === false) fault(route, `term "${id}" has hover:false but a mark "${text}"`);
      const ok = formsOf(t).some((f) => (isUpper(f) ? f === text : f.toLowerCase() === text.toLowerCase()));
      if (!ok) fault(route, `mark "${text}" is not a form of "${id}"`);
    }
    const parent = n.parentNode;
    let before = '', hit = false;
    (function walk(x) {
      for (const c of kids(x)) {
        if (hit) return;
        if (c === n) { hit = true; return; }
        if (c.nodeName === '#text') before += c.value; else walk(c);
      }
    })(parent);
    const hay = fold(textOf(parent));
    const start = fold(before).length;
    const end = start + fold(text).length;
    for (const { id: pid, p } of phrases) {
      if (pid !== id) continue;
      for (let i = hay.indexOf(p); i !== -1; i = hay.indexOf(p, i + 1)) {
        if (start < i + p.length && end > i) fault(route, `mark "${text}" sits inside the phrase "${p}"`);
      }
    }
    const first = classes.includes('gl-first');
    if (first && firstSeen.has(id)) fault(route, `two gl-first for "${id}"`);
    if (!first && !firstSeen.has(id)) fault(route, `first mark of "${id}" ("${text}") is not gl-first`);
    firstSeen.add(id);
  }
}
for (const p of new Set(phrases.map((x) => x.p))) if (!phraseSeen.has(p)) console.log(`WARNING: hoverNot phrase "${p}" is in no built section page`);
if (pages < 100) faults.push(`only ${pages} pages hold a mark, need at least 100`);

report(`glossary (${marks} marks, ${pages} pages, ${used.size} terms, ${phrases.length} hoverNot phrases)`, faults);
