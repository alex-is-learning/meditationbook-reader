import fs from 'node:fs';
import path from 'node:path';
import { loadOracle, loadDist, locateSections, gitInfo, report, donateOf, upstreamDir } from './lib.mjs';

const oracle = loadOracle();
const dist = loadDist();
const git = gitInfo();
const faults = [];
const notes = [];
const loc = locateSections(oracle, dist);
const sectionsOfPage = new Map();
for (const r of loc.result) for (const rel of r.pages) {
  if (!sectionsOfPage.has(rel)) sectionsOfPage.set(rel, new Set());
  sectionsOfPage.get(rel).add(r.index);
}

const idSections = new Set();
for (const ss of oracle.idSec.values()) for (const i of ss) if (i >= 0) idSections.add(i);
const prevWithIds = (i) => { while (i >= 0 && !idSections.has(i)) i--; return i; };
let noHeld = 0;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateForms = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const mon = MONTHS[m - 1];
  return [iso, `${d} ${mon} ${y}`, `${d} ${mon.slice(0, 3)} ${y}`, `${mon} ${d}, ${y}`, `${mon.slice(0, 3)} ${d}, ${y}`, `${mon} ${d} ${y}`, `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`];
};
const okDates = [...new Set([git.committerDate, git.authorDate, git.committerIso.slice(0, 10), git.authorIso.slice(0, 10)])].flatMap(dateForms);

const donate = donateOf(fs.readFileSync(path.join(upstreamDir(), 'index.html'), 'utf8'));
if (donate.length !== 2) faults.push(`Mark's page has ${donate.length} donation addresses (${donate.join(' ') || 'none'}), need his Patreon link and his PayPal button. Update src/config/donate.json and the line that shows them.`);

const skip = (p) => p.rel === '404.html' || p.metaRefresh;
const checked = [];
let skipped = 0;
for (const p of dist.pages) {
  if (skip(p)) { skipped++; continue; }
  checked.push(p);
  const w = p.route;
  if (p.canonical.length !== 1) faults.push(`${w}: ${p.canonical.length} a[data-canonical] elements, need exactly 1`);
  if (!p.notice.length) faults.push(`${w}: no [data-notice]`);
  else if (!p.notice.some((t) => /unofficial/i.test(t) && /non-?\s?commercial/i.test(t))) faults.push(`${w}: [data-notice] does not say unofficial and non-commercial: ${JSON.stringify(p.notice[0].slice(0, 80))}`);
  if (p.donate.join(' ') !== donate.join(' ')) faults.push(`${w}: the a[data-donate] links are ${JSON.stringify(p.donate)}, but Mark's own page asks for money at ${JSON.stringify(donate)}`);
  if (!p.commit.length) faults.push(`${w}: no [data-commit]`);
  else {
    const c = p.commit[0];
    const hay = c.text + ' ' + c.attrs;
    if (!hay.includes(git.short)) faults.push(`${w}: [data-commit] lacks upstream short SHA ${git.short}: ${JSON.stringify(c.text.slice(0, 60))}`);
    else if (!/(^|[^0-9a-f])[0-9a-f]{7}([^0-9a-f]|$)/i.test(c.text) ) faults.push(`${w}: [data-commit] text has no 7-character SHA`);
    if (!okDates.some((d) => hay.includes(d))) faults.push(`${w}: [data-commit] lacks the commit date ${git.committerDate}: ${JSON.stringify(c.text.slice(0, 60))}`);
  }
  for (const href of p.canonical.slice(0, 1)) {
    const m = href.match(/^https:\/\/meditationbook\.page\/(?:#(.+))?$/);
    if (!m) { faults.push(`${w}: canonical href ${JSON.stringify(href)} is not https://meditationbook.page/ or .../#<id>`); continue; }
    let frag = m[1];
    const sm = p.rel.match(/^v\/\d+\/([^/]+)\/index\.html$/);
    const held = sectionsOfPage.get(p.rel);
    if (frag === undefined) {
      if (sm && held && [...held].some((i) => idSections.has(i) && oracle.sections[i].end - oracle.sections[i].start >= 8)) faults.push(`${w}: section page canonical has no #fragment, but its section has ids`);
      continue;
    }
    try { frag = decodeURIComponent(frag); } catch {}
    if (!oracle.idPos.has(frag)) { faults.push(`${w}: canonical fragment "${frag}" is not an id in Mark's index.html`); continue; }
    if (sm) {
      const target = oracle.idSec.get(frag)[0];
      let accepted;
      if (held && held.size) accepted = new Set([...held].map((i) => (idSections.has(i) ? i : prevWithIds(i))));
      else {
        if (!oracle.idPos.has(sm[1])) { faults.push(`${w}: page holds no whole oracle section and its slug is not an oracle id`); continue; }
        accepted = new Set([oracle.idSec.get(sm[1])[0]]);
        noHeld++;
      }
      if (!accepted.has(target)) faults.push(`${w}: canonical "#${frag}" belongs to oracle section #${target}, but the page holds ${held && held.size ? [...held].slice(0, 5).map((i) => '#' + i).join(',') : 'no whole section (slug used)'}`);
    }
  }
}
notes.push(`${checked.length} pages checked, ${skipped} skipped (404 or meta-refresh redirects); upstream ${git.short} ${git.committerDate}`);
notes.push(`${oracle.sections.length - idSections.size} oracle H1 sections carry no id at all; ${noHeld} section pages hold no whole oracle section`);
const sectionPages = checked.filter((p) => /^v\/\d+\/[^/]+\/index\.html$/.test(p.rel)).length;
notes.push(`${sectionPages} section pages`);
notes.push(`each page links to Mark's donation addresses, read from his own page: ${donate.join(' ')}`);
if (!checked.length) faults.push('no HTML pages in dist');
report('notice', faults, notes);
