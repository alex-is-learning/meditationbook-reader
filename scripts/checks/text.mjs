import { loadOracle, loadDist, locateSections, leftoverBoilerplate, report } from './lib.mjs';

const oracle = loadOracle();
const dist = loadDist();
const faults = [];
const notes = [];

const oLeft = leftoverBoilerplate(oracle.tokens);
if (oLeft.a || oLeft.b || oLeft.c) faults.push(`oracle still holds boilerplate after removal ${JSON.stringify(oLeft)} (checker pattern fault)`);

let nested = 0, bookless = 0, dLeft = { a: 0, b: 0, c: 0 }, dRemoved = { a: 0, b: 0, c: 0 };
const allDist = [];
const progressNote = oracle.tokens.slice(oracle.idPos.get('work-in-progress-note')?.[0] ?? oracle.first, oracle.first);
for (const p of dist.pages) {
  nested += p.book.nestedBook;
  if (!p.book.bookCount) bookless++;
  const l = leftoverBoilerplate(p.book.tokens);
  for (const k of 'abc') { dLeft[k] += l[k]; dRemoved[k] += p.book.removed[k]; }
  let tokens = p.book.tokens;
  if (progressNote.length && tokens.join(' ').includes(progressNote.join(' '))) {
    const at = tokens.findIndex((_, i) => progressNote.every((w, j) => tokens[i + j] === w));
    tokens = [...tokens.slice(0, at), ...tokens.slice(at + progressNote.length)];
    notes.push(`the work-in-progress note from Mark's page header is on ${p.route}`);
  }
  for (const t of tokens) allDist.push(t);
}
if (nested) faults.push(`${nested} data-book element(s) nested inside another data-book`);
if (!dist.pages.some((p) => p.book.bookCount)) faults.push('no data-book elements in dist at all');
if (dRemoved.a || dRemoved.b || dRemoved.c) notes.push(`boilerplate lines still present in dist data-book (ignored by this check): ${JSON.stringify(dRemoved)}`);
if (dLeft.a || dLeft.b || dLeft.c) faults.push(`boilerplate text inside a longer element in dist data-book: ${JSON.stringify(dLeft)}`);

const body = oracle.tokens.slice(oracle.first);
const secs = oracle.sections;
notes.push(`oracle: ${body.length} words, ${secs.length} H1 sections; ${oracle.first} words of page chrome before the first H1 are not required (header notes, jump links)`);
notes.push(`dist: ${allDist.length} words in data-book on ${dist.pages.length} pages (${bookless} pages without data-book)`);

const loc = locateSections(oracle, dist);
let ok = 0;
const dupes = [];
const missing = [];
const short = [];
for (const r of loc.result) {
  if (r.empty) continue;
  if (r.inDist === 0) missing.push(r.index);
  else if (r.inDist > r.inOracle) dupes.push(r);
  else if (r.inDist < r.inOracle) short.push(r);
  else ok++;
}

function longestPrefix(toks, bigD) {
  let lo = 0, hi = toks.length;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (bigD.includes(' ' + toks.slice(0, m).join(' ') + ' ')) lo = m; else hi = m - 1;
  }
  return lo;
}
function longestSuffix(toks, bigD) {
  let lo = 0, hi = toks.length;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (bigD.includes(' ' + toks.slice(toks.length - m).join(' ') + ' ')) lo = m; else hi = m - 1;
  }
  return lo;
}
const heading = (i) => oracle.tokens.slice(secs[i].start, secs[i].start + 10).join(' ');

for (const i of missing) {
  const toks = oracle.tokens.slice(secs[i].start, secs[i].end);
  const L = longestPrefix(toks, loc.bigD);
  let msg = `section #${i} "${heading(i)}" (${toks.length} words) not found as one run`;
  if (L >= 3) {
    const pat = ' ' + toks.slice(0, L).join(' ') + ' ';
    const at = loc.bigD.indexOf(pat) + pat.length;
    const dnext = loc.bigD.slice(at, at + 80).replace(/\u0001/g, '|');
    msg += `; first ${L} words match in ${loc.pageAt(at).rel}, then oracle "${toks.slice(L, L + 6).join(' ')}" vs dist "${dnext}"`;
  } else {
    const S = longestSuffix(toks, loc.bigD);
    msg += S >= 3 ? `; only the last ${S} words are found (start missing: "${toks.slice(0, 6).join(' ')}")` : '; not even its start or end is found';
  }
  faults.push(msg);
}
for (const r of dupes) faults.push(`section #${r.index} "${heading(r.index)}" shown ${r.inDist} times in dist but ${r.inOracle} in the oracle (pages: ${r.pages.join(', ')})`);
for (const r of short) faults.push(`section #${r.index} "${heading(r.index)}" found ${r.inDist} times in dist but ${r.inOracle} in the oracle`);

const mo = new Map(), md = new Map();
for (const t of body) mo.set(t, (mo.get(t) || 0) + 1);
for (const t of allDist) md.set(t, (md.get(t) || 0) + 1);
const lost = [], added = [];
let lostN = 0, addedN = 0;
for (const [w, c] of mo) { const d = c - (md.get(w) || 0); if (d > 0) { lost.push([w, d]); lostN += d; } }
for (const [w, c] of md) { const d = c - (mo.get(w) || 0); if (d > 0) { added.push([w, d]); addedN += d; } }
lost.sort((a, b) => b[1] - a[1]);
added.sort((a, b) => b[1] - a[1]);
if (lostN) faults.push(`${lostN} word(s) of Mark's text missing from dist (${lost.length} distinct); top 30: ${lost.slice(0, 30).map(([w, c]) => `${JSON.stringify(w)}x${c}`).join(' ')}`);
if (addedN) faults.push(`${addedN} word(s) in dist data-book not in Mark's text (${added.length} distinct); top 30: ${added.slice(0, 30).map(([w, c]) => `${JSON.stringify(w)}x${c}`).join(' ')}`);
if (body.length !== allDist.length) notes.push(`word totals differ: oracle ${body.length}, dist ${allDist.length}`);

notes.push(`sections found exactly as often as in the oracle: ${ok} of ${secs.length}; missing ${missing.length}; shown too often ${dupes.length}; short ${short.length}`);
report('text', faults, notes);
