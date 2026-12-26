import glossary from '../config/glossary.json';
import { inOrder } from './book.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isUpper = (f) => f === f.toUpperCase() && f !== f.toLowerCase();
const BAD = new Set(['a', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'script', 'style', 'button']);
const TOKEN = /<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</g;
const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;
const VOID = new Set(['br', 'hr', 'img', 'wbr', 'input', 'col', 'source']);
const ASCII_ENTITY = new Set(['amp', 'lt', 'gt', 'quot', 'apos', 'nbsp']);

const forms = [];
for (const t of glossary.terms) {
  if (t.hover === false) continue;
  const not = (t.hoverNot ?? []).map((p) => p.toLowerCase().replace(/\u2019/g, "'"));
  for (const f of [...t.term.split(' / '), ...(t.also ?? [])]) forms.push({ form: f.trim(), id: t.id, not });
}
forms.sort((a, b) => b.form.length - a.form.length);
const caseless = forms.filter((f) => !isUpper(f.form));
const exact = forms.filter((f) => isUpper(f.form));
const pattern = (list, flags) =>
  list.length ? new RegExp('(?<![\\p{L}\\p{N}-])(' + list.map((f) => esc(f.form)).join('|') + ')(?![\\p{L}\\p{N}-])', flags) : null;
const reCaseless = pattern(caseless, 'giu');
const reExact = pattern(exact, 'gu');
const byLower = new Map();
for (const f of caseless) if (!byLower.has(f.form.toLowerCase())) byLower.set(f.form.toLowerCase(), f);
const byExact = new Map(exact.map((f) => [f.form, f]));

const mask = (text) =>
  text.replace(ENTITY, (e) => {
    const name = e.slice(1, -1);
    let letter;
    if (name[0] === '#') {
      const cp = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      letter = cp >= 0 && cp <= 0x10ffff && /[\p{L}\p{N}]/u.test(String.fromCodePoint(cp));
    }
    else letter = !ASCII_ENTITY.has(name.toLowerCase());
    return (letter ? 'a' : '\u0001').repeat(e.length);
  });

function matchesOf(text) {
  const masked = mask(text);
  const all = [];
  for (const [re, lookup, fold] of [[reCaseless, byLower, true], [reExact, byExact, false]]) {
    if (!re) continue;
    for (const m of masked.matchAll(re)) {
      const f = lookup.get(fold ? m[1].toLowerCase() : m[1]);
      all.push({ start: m.index, end: m.index + m[1].length, f });
    }
  }
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const lower = masked.toLowerCase().replace(/\u2019/g, "'");
  const out = [];
  let at = 0;
  for (const m of all) {
    if (m.start < at) continue;
    if (m.f.not.some((p) => {
      for (let i = lower.indexOf(p); i !== -1; i = lower.indexOf(p, i + 1)) if (i <= m.start && m.end <= i + p.length) return true;
      return false;
    })) continue;
    out.push(m);
    at = m.end;
  }
  return out;
}

const added = /<span class="gl(?: gl-first)?" data-gl="[^"]*">([^<]*)<\/span>/g;

export const glossaryMarker = () => {
  const seen = new Set();
  return (html) => {
    const bad = {};
    let badDepth = 0;
    let depth = 0;
    let out = '';
    for (const tok of html.match(TOKEN) ?? []) {
      if (tok[0] === '<') {
        const m = tok.match(/^<(\/?)([a-zA-Z][\w-]*)/);
        if (m) {
          const n = m[2].toLowerCase();
          if (!VOID.has(n) && !tok.endsWith('/>')) depth = Math.max(0, depth + (m[1] ? -1 : 1));
          if (BAD.has(n)) {
            const was = bad[n] ?? 0;
            const next = Math.max(0, was + (m[1] ? -1 : 1));
            bad[n] = next;
            badDepth += next - was;
          }
        }
        out += tok;
        continue;
      }
      if (depth === 0 || badDepth > 0) { out += tok; continue; }
      let last = 0;
      for (const m of matchesOf(tok)) {
        const first = !seen.has(m.f.id);
        seen.add(m.f.id);
        out += `${tok.slice(last, m.start)}<span class="${first ? 'gl gl-first' : 'gl'}" data-gl="${m.f.id}">${tok.slice(m.start, m.end)}</span>`;
        last = m.end;
      }
      out += tok.slice(last);
    }
    if (out.replace(added, '$1') !== html) throw new Error('glossary marker changed the text');
    return out;
  };
};

// How often the book has a term: the term and its `also` forms, a plain word match in the text of each section.
const texts = inOrder.map((s) => [s.html, ...(s.subItems ?? []).map((x) => x.html)].filter(Boolean).join(' ').replace(/<[^>]+>/g, ' '));
export function countsOf(t) {
  // Longest form first: "over-reify" counts once, and not a second time as "reify".
  const list = [...t.term.split(' / '), ...(t.also ?? [])].sort((a, b) => b.length - a.length).map(esc);
  const word = new RegExp(`(?<![A-Za-z])(?:${list.join('|')})(?![A-Za-z])`, 'gi');
  const hits = texts.map((x) => x.match(word)?.length ?? 0).filter(Boolean);
  return { sections: hits.length, uses: hits.reduce((a, b) => a + b, 0) };
}

// A term with `"guide": true` has a longer page of its own, src/pages/glossary/<id>.astro.
export const guideOf = (t) => (t.guide ? `/glossary/${t.id}/` : undefined);
export const guides = glossary.terms.filter((t) => t.guide).map((t) => ({ term: t.term, href: guideOf(t) }));
