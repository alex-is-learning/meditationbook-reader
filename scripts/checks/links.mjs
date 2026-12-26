import { loadOracle, loadDist, resolveHref, splitWords, report } from './lib.mjs';

const oracle = loadOracle();
const dist = loadDist();
const faults = [];
const notes = [];
const anchors = dist.anchors || {};
const CHROME_IDS_OK = new Set(['darkmode']);

// (a) internal links in dist
let checked = 0, external = 0;
for (const p of dist.pages) {
  for (const l of p.links) {
    const r = resolveHref(dist, l.value, p.route);
    if (r.skip) continue;
    if (r.external) { external++; continue; }
    checked++;
    if (r.error) { faults.push(`(a) ${p.route} ${l.tag} ${JSON.stringify(l.value)}: ${r.error}`); continue; }
    if (r.frag && r.frag !== 'top' && r.page && !r.page.ids.has(r.frag)) faults.push(`(a) ${p.route} link ${JSON.stringify(l.value)}: no id "${r.frag}" in ${r.file}`);
    if (r.text !== undefined && !` ${r.page?.book.tokens.join(' ')} `.includes(` ${splitWords(r.text).join(' ')} `)) faults.push(`(a) ${p.route} link ${JSON.stringify(l.value)}: ${r.file} does not hold the words "${r.text}"`);
  }
}
notes.push(`(a) ${checked} internal references checked, ${external} external skipped`);

// anchors.json
const anchorTarget = new Map();
if (dist.anchors) {
  if (typeof dist.anchors !== 'object' || Array.isArray(dist.anchors)) faults.push('anchors.json is not an object');
  else for (const [k, v] of Object.entries(dist.anchors)) {
    const m = typeof v === 'string' && v.match(/^(\/[^#]*)#(.+)$/);
    if (!m) { faults.push(`anchors.json "${k}": value ${JSON.stringify(v)} is not "/route/#id"`); continue; }
    const r = resolveHref(dist, v, '/');
    if (r.error || !r.page) faults.push(`anchors.json "${k}": route does not exist (${v})`);
    else if (!r.page.ids.has(r.frag)) faults.push(`anchors.json "${k}": id missing in ${r.file} (${v})`);
    else anchorTarget.set(k, r.page);
  }
} else notes.push('no anchors.json in dist (treated as empty)');

// (b) every oracle id
const missingIds = [];
for (const id of oracle.idList) {
  if (dist.idPages.has(id) || anchorTarget.has(id)) continue;
  if (CHROME_IDS_OK.has(id)) { notes.push(`(b) page-chrome id "${id}" not required`); continue; }
  missingIds.push(id);
}
if (missingIds.length) faults.push(`(b) ${missingIds.length} oracle id(s) missing from dist and anchors.json: ${missingIds.slice(0, 30).map((i) => JSON.stringify(i)).join(' ')}`);
notes.push(`(b) ${oracle.idList.length} distinct oracle ids, ${oracle.idList.length - missingIds.length} resolved (${oracle.headerIds.length} sit in the page chrome before the first H1: ${oracle.headerIds.join(', ')})`);

// (c) targets of oracle hrefs sit on the page that holds their words
const pageOfId = (id) => {
  const ps = (dist.idPages.get(id) || []).slice();
  if (anchorTarget.has(id)) ps.push(anchorTarget.get(id));
  return ps;
};
const probeOf = (id) => {
  const pos = oracle.idPos.get(id)[0];
  const sec = oracle.sections[oracle.idSec.get(id)[0]];
  const end = Math.min(pos + 8, sec ? sec.end : oracle.tokens.length);
  return oracle.tokens.slice(pos, end);
};
const dead = [];
const targets = new Set();
for (const a of oracle.anchors) {
  if (a.pos < oracle.first) continue;
  if (a.href.startsWith('#')) {
    const id = a.href.slice(1);
    if (oracle.idPos.has(id)) targets.add(id); else dead.push(a);
  } else if (!/^(https?:|mailto:)/.test(a.href)) dead.push(a);
}
const special = ['-ball-of-string-analogy-and-more-on-posture-and-fee', '95', '194', '1auxiliary', 'do-less'];
let probed = 0, noProbe = 0;
const pageTokens = new Map(dist.pages.map((p) => [p, ' ' + p.book.tokens.join(' ') + ' ']));
let chromeTargets = 0;
const checkTarget = (id, why) => {
  if (!oracle.idPos.has(id)) return;
  if (oracle.idPos.get(id)[0] < oracle.first) { chromeTargets++; return; }
  const probe = probeOf(id);
  if (!probe.length) { noProbe++; return; }
  const pat = ' ' + probe.join(' ') + ' ';
  const pages = pageOfId(id);
  probed++;
  if (!pages.length) return;
  const good = pages.some((p) => pageTokens.get(p).includes(pat));
  if (!good) faults.push(`(c) ${why} "#${id}": resolves to ${[...new Set(pages.map((p) => p.route))].join(', ')}, but those pages do not hold its words "${probe.join(' ')}"`);
};
for (const id of targets) checkTarget(id, 'linked id');
for (const id of special) {
  if (!oracle.idPos.has(id)) { notes.push(`(c) special id "${id}" is not an id in the oracle (dead href only)`); continue; }
  checkTarget(id, 'special id');
}
notes.push(`(c) ${targets.size} distinct live link targets, ${probed} probed, ${noProbe} without words after them, ${chromeTargets} in the page chrome (id must exist, words not checked)`);
for (const id of special) {
  const pgs = pageOfId(id);
  notes.push(`(c) special "${id}" -> ${pgs.length ? [...new Set(pgs.map((p) => p.route))].join(', ') : oracle.idPos.has(id) ? 'NOT RESOLVED' : 'dead in oracle'}`);
}

// (d) dead hrefs in the oracle
notes.push(`(d) ${dead.length} dead href(s) in the oracle itself: ${dead.map((a) => `${a.href} [${a.text.slice(0, 40)}]`).join(' | ')}`);
const deadRaw = new Set(dead.map((a) => a.href));
const deadFrags = new Set(dead.filter((a) => a.href.startsWith('#')).map((a) => a.href.slice(1)));
let broken = 0;
for (const p of dist.pages) {
  for (const l of p.links) {
    if (l.tag !== 'a') continue;
    const r = resolveHref(dist, l.value, p.route);
    if (r.external || r.skip) continue;
    const ok = !r.error && (!r.frag || r.frag === 'top' || r.page?.ids.has(r.frag));
    if (!ok && (deadRaw.has(l.value) || deadFrags.has(r.frag))) { broken++; faults.push(`(d) ${p.route} renders dead oracle href ${JSON.stringify(l.value)} as a broken link`); }
  }
}

// (e) duplicate ids in one page
for (const p of dist.pages) {
  if (p.dupIds.length) faults.push(`(e) ${p.route}: duplicate id(s) ${[...new Set(p.dupIds)].slice(0, 8).join(', ')}`);
}
const oracleDupIds = oracle.idList.filter((i) => oracle.idPos.get(i).length > 1);
notes.push(`(e) ${oracleDupIds.length} ids are duplicated inside the oracle itself: ${oracleDupIds.join(', ')}`);

// (f) external links inside Mark's text keep their href
const ext = (list) => {
  const m = new Map();
  for (const a of list) {
    if (!/^https?:/i.test(a.href)) continue;
    const h = a.href.replace(/[;"]+$/, ''); // pandoc takes a closing ; or " into the address, and that link is broken on his page
    m.set(h, (m.get(h) || 0) + 1);
  }
  return m;
};
const eo = ext(oracle.anchors.filter((a) => a.pos >= oracle.first));
const ed = ext(dist.pages.flatMap((p) => p.book.anchors));
const diffs = [];
for (const [h, c] of eo) if ((ed.get(h) || 0) !== c) diffs.push(`oracle x${c} dist x${ed.get(h) || 0}: ${h}`);
for (const [h, c] of ed) if (!eo.has(h)) diffs.push(`oracle x0 dist x${c}: ${h}`);
if (diffs.length) faults.push(`(f) ${diffs.length} external href(s) differ: ${diffs.slice(0, 15).join(' | ')}`);
notes.push(`(f) ${[...eo.values()].reduce((a, b) => a + b, 0)} external links in Mark's text (${eo.size} distinct)`);

report('links', faults, notes);
