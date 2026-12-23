// Makes PDFs from the author's own built page: the front matter, each of the nine volumes, one for each appendix of volume 9, the guided tour, and one A4 PDF for each other section.
// Each file but a section file gets its own contents page (see "Contents page" below).
// Run after `npm run compile`. SKIP_PDF=1 skips it. Output: public/pdf/*.pdf, public/pdf/s/*.pdf, src/generated/pdfs.json and src/generated/section-pdfs.json (all git-ignored).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import * as cheerio from 'cheerio';
import { keepAngleWords } from './lib/tags.mjs';
import { codePointsOf } from './lib/cmap.mjs';
import { NAME, BY, giveHtml, noticeHtml } from './lib/notice.mjs';
import { launch } from './lib/chrome.mjs';

const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const PDF_DIR = 'public/pdf';
const WIDE_DIR = join(PDF_DIR, 'wide-margins');
const SEC_DIR = join(PDF_DIR, 's');
const SLICE_DIR = 'src/generated/pdf-slices';
const SEC_SLICE_DIR = join(SLICE_DIR, 's');
const FONT_DIR = 'scripts/pdf-fonts';
const LIST = 'src/generated/pdfs.json';
const SEC_LIST = 'src/generated/section-pdfs.json';
const EPUB_PARTS = 'src/generated/epub-parts.json';

rmSync(LIST, { force: true });
rmSync(SEC_LIST, { force: true });
rmSync(EPUB_PARTS, { force: true });
rmSync(PDF_DIR, { recursive: true, force: true });
rmSync(SLICE_DIR, { recursive: true, force: true });
// The PDF step starts Chrome, and the owner does not want that load on a Mac. On macOS the step is skipped unless LOCAL_CHROME_OK=1.
const onMac = process.platform === 'darwin' && process.env.LOCAL_CHROME_OK !== '1';
if (onMac) console.log('macOS: no PDFs made. Run the full build on a GitHub machine or a Linux server (AGENTS.md, "Commands"). LOCAL_CHROME_OK=1 makes them here.');
else if (process.env.SKIP_PDF === '1') console.log('SKIP_PDF=1: no PDFs made.');
if (onMac || process.env.SKIP_PDF === '1') process.exit(0);

const t0 = Date.now();
const fail = (m) => { console.error(`PDF build failed: ${m}`); process.exit(1); };
const bookData = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
const { upstream } = bookData;
const volumes = JSON.parse(readFileSync('src/config/volumes.json', 'utf8'));
const donate = JSON.parse(readFileSync('src/config/donate.json', 'utf8'));

// ---------- Slice his page ----------

const raw = readFileSync(join(UP, 'index.html'), 'utf8');
const firstHeading = raw.indexOf('<h1');
if (firstHeading < 0) fail('his page has no h1 heading.');
// The notes above the first heading hold his own markup (script, button, form), so only the book itself gets the hidden-words rule.
// The rule stops at his last </body>: that tag and </html> are real tags, and the rule showed them as words at the end of the last file.
const bodyEnd = raw.lastIndexOf('</body>');
const bookEnd = bodyEnd > firstHeading ? bodyEnd : raw.length;
const $ = cheerio.load(raw.slice(0, firstHeading) + keepAngleWords(raw.slice(firstHeading, bookEnd), { markdown: false }) + raw.slice(bookEnd));
const authorCss = $('head style').toArray().map((e) => $(e).html()).join('\n');
$('body script, body noscript, body #darkmode, body .paypal-button').remove();
$('body').contents().filter((_, n) => n.type === 'comment').remove();
// He wrote about 30 links to a place in his own page as a full address. They get the rule of a “#” link, so that a file with the target does not send the reader to the web.
// A link of his with no “#” and no scheme (one now, “185h”) is an address on his site. In a file it otherwise points at the build machine.
$('body a[href]').each((_, e) => {
  const h = e.attribs.href;
  if (!h) return;
  if (h.startsWith(`${upstream.canonicalUrl}#`)) e.attribs.href = h.slice(upstream.canonicalUrl.length);
  else if (!h.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(h)) e.attribs.href = new URL(h, upstream.canonicalUrl).href;
});
const nodes = $('body').contents().toArray();

const pristine = nodes.map((n) => $.html(n));
const topOf = new Map();
nodes.forEach((n, i) => {
  if (n.type !== 'tag') return;
  $(n).find('[id]').addBack('[id]').each((_, e) => { if (!topOf.has(e.attribs.id)) topOf.set(e.attribs.id, i); });
});

// A line of one of his lists: an anchor with an id of its own that links to another id (a line of his table of contents, a name in the list of the small practices).
// An id that his page has twice counts at its first place, as in a browser.
const lineTo = new Map();
const idSeen = new Set();
$('body [id]').each((_, e) => {
  if (idSeen.has(e.attribs.id)) return;
  idSeen.add(e.attribs.id);
  if (e.name !== 'a' || !(e.attribs.href ?? '').startsWith('#')) return;
  let to = e.attribs.href.slice(1);
  try { to = decodeURIComponent(to); } catch { /* an address that is not valid percent-encoding keeps its own text */ }
  if (to && to !== e.attribs.id && topOf.has(to)) lineTo.set(e.attribs.id, to);
});

const emptyBeacon = (n) => (n.type === 'text' ? !n.data.trim() : n.type === 'tag' && n.name === 'p' && !$(n).text().trim() && !$(n).find(':not(span)').length);
const beaconBack = (at, floor) => { while (at - 1 > floor && emptyBeacon(nodes[at - 1])) at--; return at; };
const starts = [0];
for (const v of volumes) {
  const prefix = v.anchorId.endsWith('*') ? v.anchorId.slice(0, -1) : null;
  const hit = [...topOf].find(([id, i]) => i > starts.at(-1) && (prefix === null ? id === v.anchorId : id.startsWith(prefix)));
  if (!hit) fail(`volume ${v.number}: his page has no element with the id “${v.anchorId}” after the start of the previous volume. Update src/config/volumes.json.`);
  starts.push(beaconBack(hit[1], starts.at(-1)));
}
starts.push(nodes.length);

// Volume 9 is also cut at the start of each appendix: the top-level sections of volume 9 in book.json, found by their heading ids in his page.
const lastVolume = volumes.length;
const vol9 = bookData.volumes.find((v) => v.number === lastVolume);
if (!vol9 || !vol9.items.length) fail(`book.json has no sections for volume ${lastVolume}.`);
const [from9, to9] = [starts[lastVolume], starts[lastVolume + 1]];
const appendixStarts = vol9.items.map((it, j) => {
  const at = [it.id, ...(it.aliasIds ?? [])].map((id) => topOf.get(id)).filter((i) => i !== undefined).sort((a, b) => a - b)[0];
  if (at === undefined) fail(`appendix ${j + 1} of volume ${lastVolume} (#${it.id}): his page has no element with that id.`);
  return beaconBack(at, from9);
});
const firstAt = appendixStarts[0];
appendixStarts[0] = from9;
for (let j = 1; j < appendixStarts.length; j++) if (appendixStarts[j] <= appendixStarts[j - 1] || appendixStarts[j] >= to9) fail(`the appendixes of volume ${lastVolume} are not in the order of his page, or one starts outside the volume (appendix ${j + 1}, #${vol9.items[j].id}).`);
if (firstAt > from9) console.log(`Volume ${lastVolume} has ${firstAt - from9} nodes before its first appendix heading. They go in part 1.`);
appendixStarts.push(to9);

// The name of the file that holds a node of his page: “front matter”, “vol. 4”, “appendix 2”. A link that leaves a file shows it.
const appendixLabel = (j) => vol9.items[j].title.match(/^appendix \d+/i)?.[0].toLowerCase() ?? `vol. ${lastVolume}, part ${j + 1}`;
const places = [
  ...starts.slice(0, lastVolume).map((from, k) => ({ from, label: k === 0 ? 'front matter' : `vol. ${volumes[k - 1].number}` })),
  ...appendixStarts.slice(0, -1).map((from, j) => ({ from, label: appendixLabel(j) })),
];
const placeOf = (at) => places.findLast((p) => p.from <= at).label;

// The guided tour: the section that holds his own tour list, then each tour section once, at its first place in the order of guidedTour.
const everySection = bookData.front.sections.filter((s) => s.id).map((s) => ({ id: s.id, aliasIds: [] }));
const addSection = (it) => { everySection.push(it); it.children.forEach(addSection); };
bookData.volumes.forEach((v) => v.items.forEach(addSection));
const startOf = new Map();
for (const s of everySection) {
  const at = [s.id, ...(s.aliasIds ?? [])].map((id) => topOf.get(id)).filter((i) => i !== undefined).sort((a, b) => a - b)[0];
  if (at !== undefined) startOf.set(s.id, at);
}
const sortedStarts = [...new Set(startOf.values())].sort((a, b) => a - b);
const sectionRange = (at) => {
  const i = sortedStarts.indexOf(at);
  return [beaconBack(at, sortedStarts[i - 1] ?? -1), i + 1 < sortedStarts.length ? beaconBack(sortedStarts[i + 1], at) : nodes.length];
};
const qqAt = topOf.get('qq');
if (qqAt === undefined) fail('his page has no element with the id “qq”, the start of his own tour list.');
const frontAt = sortedStarts.filter((i) => i <= qqAt).at(-1);
if (frontAt === undefined) fail('no section holds the id “qq”.');
const frontId = [...startOf].find(([, i]) => i === frontAt)?.[0];
const tourIds = [...new Set(bookData.guidedTour.flatMap((g) => g.sectionIds))].filter((id) => id !== frontId);
const tourRanges = [sectionRange(frontAt)];
const seenAt = new Set([frontAt]);
for (const id of tourIds) {
  const at = startOf.get(id);
  if (at === undefined) fail(`guided tour section #${id}: his page has no element with that id.`);
  if (seenAt.has(at)) fail(`guided tour section #${id} starts at the same node as another tour section.`);
  seenAt.add(at);
  tourRanges.push(sectionRange(at));
}

// ---------- Fonts ----------

const FACES = [
  ['Tinos', 400, 'normal', 'Tinos-Regular.ttf'], ['Tinos', 700, 'normal', 'Tinos-Bold.ttf'],
  ['Tinos', 400, 'italic', 'Tinos-Italic.ttf'], ['Tinos', 700, 'italic', 'Tinos-BoldItalic.ttf'],
  ['Noto Serif JP', 400, 'normal', 'NotoSerifJP-Regular-subset.ttf'], ['Noto Serif JP', 700, 'normal', 'NotoSerifJP-Bold-subset.ttf'],
  ['Noto Emoji', '100 900', 'normal', 'NotoEmoji-Regular-subset.ttf'], ['Noto Music', '100 900', 'normal', 'NotoMusic-Regular-subset.ttf'],
];
const fontCss = FACES.map(([f, w, s, file]) => `@font-face{font-family:'${f}';font-weight:${w};font-style:${s};src:url(/fonts/${file})}`).join('\n');
const covered = new Set(readdirSync(FONT_DIR).filter((f) => f.endsWith('.ttf') && !f.startsWith('EBGaramond')).flatMap((f) => [...codePointsOf(join(FONT_DIR, f))]));
const IGNORED = /[\p{White_Space}\p{Cc}\p{Cf}\u00ad\u034f\ufe00-\ufe0f]/u;

const OUR_CSS = `
${fontCss}
:root, :root[data-theme] { --bg: #fff; --text: #121212; --opacity: 1; --link: #3a4fd3; --link-visited: #3a4fd3; color-scheme: light; }
html { font-family: 'Tinos', 'Noto Serif JP', 'Noto Emoji', 'Noto Music', serif; }
body { margin: 0; max-width: none; background: #fff; color: #121212; opacity: 1; }
#darkmode, .paypal-button { display: none; }
h1, h2, h3, h4 { break-after: avoid; }
.pdf-front { break-after: page; padding-top: 40mm; }
.pdf-front p { line-height: 1.3; margin: 0 0 .6em; }
.pdf-front .name { font-size: 2em; font-weight: bold; line-height: 1.15; }
.pdf-front .part { font-size: 1.3em; margin-bottom: 1.6em; }
.pdf-front .give a { text-decoration: underline; }
.pdf-front .notice { margin-top: 2em; padding: .8em 1em; border: 1.5pt solid #121212; font-size: .9em; }
.pdf-front .notice a { font-weight: bold; text-decoration: underline; }
.pdf-contents { break-after: page; }
.pdf-contents .head { font-size: 1.5em; font-weight: bold; line-height: 1.2; margin: 0 0 .7em; }
.pdf-contents a, .pdf-contents a:visited { display: flex; align-items: flex-end; padding: .13em 0 .13em calc(var(--d, 0) * 1.25em); color: inherit; text-decoration: none; line-height: 1.22; break-inside: avoid; }
.pdf-contents .dots { flex: 1 1 1em; min-width: 1em; margin: 0 .35em .28em; border-bottom: 1px dotted #777; }
.pdf-contents .n { flex: none; width: 2.3em; text-align: right; font-variant-numeric: lining-nums tabular-nums; }
.pdf-out::before { content: "\\a0→\\a0" attr(data-out); font-size: .82em; font-style: normal; font-weight: normal; color: #333; white-space: nowrap; }
`;

// The second layout, for the owner's reMarkable 2: 157.8 by 210.4 mm, margins 65 pt at the sides and 30 pt at the top and bottom, body text 10 pt.
const WIDE_CSS = `
@font-face{font-family:'EB Garamond';font-weight:400 800;font-style:normal;src:url(/fonts/EBGaramond-VF.ttf)}
@font-face{font-family:'EB Garamond';font-weight:400 800;font-style:italic;src:url(/fonts/EBGaramond-Italic-VF.ttf)}
html { font-family: 'EB Garamond', 'Tinos', 'Noto Serif JP', 'Noto Emoji', 'Noto Music', serif; }
body { font-size: 10pt; }
`;
const WIDE_PAGE = { width: '157.8mm', height: '210.4mm', margin: { top: '10.6mm', bottom: '10.6mm', left: '22.9mm', right: '22.9mm' } };

// ---------- Build the ten files ----------

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const slug = (t) => {
  let s = '';
  for (const w of t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')) {
    if ((s + ' ' + w).trim().length > 40) break;
    s = (s + ' ' + w).trim();
  }
  return s.replace(/( (and|of|the|to))+$/, '').replace(/ /g, '-');
};
// A link to an id that is not in the file goes to the original. markOut() then reads data-to, the id that the link wants, and removes it.
function rewriteLinks($links, idsIn) {
  let n = 0;
  $links.each((_, e) => {
    const frag = e.attribs.href.slice(1);
    let id = frag;
    try { id = decodeURIComponent(frag); } catch { /* an address that is not valid percent-encoding keeps its own text */ }
    if (frag && !idsIn.has(id)) {
      e.attribs.href = `${upstream.canonicalUrl}#${frag}`;
      n++;
      if (topOf.has(id)) e.attribs['data-to'] = id;
    }
  });
  return n;
}
// A link that leaves the file gets one of two things. If it wants a line of one of his lists, and that line is for a heading of this file, it opens the line for that heading on the contents page of the file (lineOf: an id in a heading → the id of its line).
// Each other one gets a small mark after it with the name of the file that holds its target. The mark is an empty span, and CSS writes its words, so the text of a slice stays his text.
function markOut($x, lineOf = new Map()) {
  $x('a[data-to]').each((_, e) => {
    const to = e.attribs['data-to'];
    delete e.attribs['data-to'];
    const line = lineOf.get(lineTo.get(to));
    if (line) e.attribs.href = `#${line}`;
    else $x(e).after(`<span class="pdf-out" data-out="${esc(placeOf(topOf.get(to)))}"></span>`);
  });
}
// He has a few ids twice. A browser goes to the first one, so an id is in a file only when its first place is.
const idsFirstIn = (ranges) => new Set([...topOf].filter(([, i]) => ranges.some(([a, b]) => i >= a && i < b)).map(([id]) => id));
const cut = (a, b) => {
  const range = nodes.slice(a, b);
  const ids = idsFirstIn([[a, b]]);
  let rewritten = 0;
  for (const n of range) {
    if (n.type !== 'tag') continue;
    rewritten += rewriteLinks($(n).find('a[href^="#"]').addBack('a[href^="#"]'), ids);
  }
  return { range, rewritten, html: range.map((n) => $.html(n)).join('') };
};
const parts = starts.slice(0, -1).map((a, k) => ({ k, v: k === 0 ? null : volumes[k - 1], ...cut(a, starts[k + 1]) }));
// A volume's own title is the text of its heading (his capitals), unless volumes.json gives one.
for (const p of parts) {
  if (!p.v) { p.title = 'Front matter and contents'; p.pdfTitle = `${NAME}, front matter and contents`; p.line = 'Front matter and contents'; p.short = 'front matter'; p.file = 'meditationbook-0-front-matter.pdf'; p.number = 0; continue; }
  const h = p.range.find((n) => n.type === 'tag' && n.name === 'h1');
  p.number = p.v.number;
  p.title = p.v.title ?? squash($(h).text()).replace(/\s*:$/, '');
  p.pdfTitle = `${NAME}, volume ${p.number}: ${p.title}`;
  p.line = `Volume ${p.number} of ${volumes.length}`;
  p.short = `volume ${p.number}`;
  p.file = `meditationbook-${p.number}-${slug(p.title)}.pdf`;
}

const pad = (n) => String(n).padStart(2, '0');
const appendixParts = vol9.items.map((it, j) => {
  const p = { ...cut(appendixStarts[j], appendixStarts[j + 1]), part: j + 1, of: vol9.items.length, section: it.id, number: lastVolume, title: it.title };
  p.pdfTitle = `${NAME}, volume ${lastVolume}, part ${p.part}: ${p.title}`;
  p.line = `Volume ${lastVolume} of ${volumes.length}, part ${p.part} of ${p.of}`;
  p.short = `volume ${lastVolume}, part ${p.part}`;
  p.file = `meditationbook-${lastVolume}-${pad(p.part)}-${slug(p.title)}.pdf`;
  return p;
});
// A link to another appendix is rewritten in a part and stays in the whole volume, so the addresses are left out of the comparison.
const noLinks = (h) => h.replace(/ (href|data-to)="[^"]*"/g, '');
if (noLinks(parts[lastVolume].html) !== noLinks(appendixParts.map((p) => p.html).join(''))) fail(`the ${appendixParts.length} appendix parts are not exactly the nodes of volume ${lastVolume}.`);
// His links to an id that is in the file stay links. The nodes are re-read from before any other file rewrote them.
const tourHtml = tourRanges.map(([a, b]) => pristine.slice(a, b).join('')).join('');
const $t = cheerio.load(tourHtml, null, false);
const tourRewritten = rewriteLinks($t('a[href^="#"]'), idsFirstIn(tourRanges));
const tour = { html: $t.html(), rewritten: tourRewritten, title: 'Guided tour', pdfTitle: `${NAME}, guided tour`, line: 'Guided tour: Mark’s own picks, in his order', short: 'guided tour', file: 'meditationbook-guided-tour.pdf', tour: true };
const everyPart = [tour, ...parts, ...appendixParts];

// ---------- Contents page ----------

// A file with two headings or more gets a contents page after its title page: one line for each heading, as a link to it, with its page number.
// The indent of a section is its depth in his own table of contents, and a volume heading is at the left edge. A heading inside a section nests under the heading of its section by its heading level, as an outline does: the same level is the same indent.
// A section title is whole. A heading inside a section that is longer than TITLE_MAX characters is cut at a word end, because some of his headings are whole paragraphs.
const depthOfId = new Map([...volumes.filter((v) => !v.anchorId.endsWith('*')).map((v) => [v.anchorId, 0]), ...bookData.front.sections.filter((s) => s.id).map((s) => [s.id, 1])]);
const markDepth = (it, d) => {
  for (const id of [it.id, ...(it.aliasIds ?? [])]) if (!depthOfId.has(id)) depthOfId.set(id, d);
  it.children.forEach((c) => markDepth(c, d + 1));
};
bookData.volumes.forEach((v) => v.items.forEach((it) => markDepth(it, 1)));
const TITLE_MAX = 90;
const DEPTH_MAX = 6;
const cutTitle = (t) => {
  if (t.length <= TITLE_MAX) return t;
  const head = t.slice(0, TITLE_MAX + 1);
  return `${head.slice(0, Math.max(head.lastIndexOf(' '), TITLE_MAX / 2)).replace(/[\s,;:.(]+$/, '')}…`;
};
// flat: the sections are not in the order of the book, so each one starts at the left edge. sectionsOnly: no line for a heading inside a section.
function addContents(p, { flat = false, sectionsOnly = false } = {}) {
  const $c = cheerio.load(p.html, null, false);
  const rows = [];
  let section = null;
  $c('h1, h2, h3, h4, h5, h6').each((n, h) => {
    const known = $c(h).find('[id]').addBack('[id]').toArray().map((e) => e.attribs.id).find((id) => depthOfId.has(id));
    const level = Number(h.name[1]);
    const title = squash($c(h).text()).replace(/\s*:$/, '');
    // A heading with no letter and no digit is one of his dividers ("-", "---"), not a title.
    if (!/[\p{L}\p{N}]/u.test(title)) return;
    const inner = known === undefined && section !== null;
    if (!inner) section = { depth: known === undefined || flat ? 0 : depthOfId.get(known), levels: [level] };
    else if (sectionsOnly) return;
    let depth = section.depth;
    if (inner) {
      while (section.levels.length && section.levels.at(-1) >= level) section.levels.pop();
      depth += section.levels.length;
      section.levels.push(level);
    }
    rows.push({ h, n, title: inner ? cutTitle(title) : title, depth });
  });
  const lineOf = new Map();
  if (rows.length >= 2) {
    const least = Math.min(...rows.map((r) => r.depth));
    rows.forEach((r, i) => {
      if (!r.h.attribs.id) r.h.attribs.id = `pdf-h-${r.n + 1}`;
      r.id = r.h.attribs.id;
      r.d = Math.min(r.depth - least, DEPTH_MAX);
      r.line = `pdf-c-${i + 1}`;
      for (const e of $c(r.h).find('[id]').addBack('[id]').toArray()) if (!lineOf.has(e.attribs.id)) lineOf.set(e.attribs.id, r.line);
    });
    p.entries = rows.map((r) => r.id);
    // n is the place of the heading among the headings of the file, for the EPUB step.
    p.rows = rows.map((r) => ({ n: r.n, title: r.title, depth: r.d }));
    p.contents = `<div class="pdf-contents">
<p class="head">Contents</p>
${rows.map((r) => `<a id="${r.line}" href="#${encodeURIComponent(r.id)}" style="--d:${r.d}"><span class="t">${esc(r.title)}</span><span class="dots"></span><span class="n"></span></a>`).join('\n')}
</div>
`;
  }
  markOut($c, lineOf);
  p.html = $c.html();
}
// The whole file of the last volume lists only its appendixes: the list of every heading there has more than a thousand lines, and each appendix file has its own.
for (const p of everyPart) addContents(p, { flat: p === tour, sectionsOnly: p === parts[lastVolume] });

// One A4 PDF for each readable section outside volume 9 (volume 9's appendixes already have appendixParts above).
// Volume intro starts are included as boundaries so the last section of a volume does not swallow the next volume's heading.
const readable = (ns) => ns.flatMap((n) => [...(n.isContainer ? [] : [n]), ...readable(n.children)]);
const sectionBounds = [...new Set([...startOf.values(), ...starts.slice(1, -1)])].sort((a, b) => a - b);
const ownRange = (at) => {
  const i = sectionBounds.indexOf(at);
  return [beaconBack(at, sectionBounds[i - 1] ?? -1), i + 1 < sectionBounds.length ? beaconBack(sectionBounds[i + 1], at) : nodes.length];
};
const appendixIds = new Set(appendixParts.map((p) => p.section));
const sectionParts = bookData.volumes.flatMap((v) => readable(v.items)).filter((s) => !appendixIds.has(s.id)).map((s) => {
  const at = startOf.get(s.id);
  if (at === undefined) fail(`section #${s.id}: his page has no element with that id.`);
  const [a, b] = ownRange(at);
  const $s = cheerio.load(pristine.slice(a, b).join(''), null, false);
  rewriteLinks($s('a[href^="#"]'), idsFirstIn([[a, b]]));
  markOut($s);
  return {
    html: $s.html(),
    section: s.id,
    number: s.volume,
    title: s.title,
    pdfTitle: `${NAME}, volume ${s.volume}: ${s.title}`,
    line: `Volume ${s.volume} of ${volumes.length}: ${esc(s.title)}`,
    short: `volume ${s.volume}`,
    file: `s/${s.id}.pdf`,
  };
});

const doc = (p) => `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<title>${esc(p.pdfTitle)}</title>
<style>${authorCss}</style>
<style>${OUR_CSS}</style>
</head>
<body>
<div class="pdf-front">
<p class="name">${NAME}</p>
<p>${BY}</p>
<p class="part">${p.line}</p>
<p class="give">${giveHtml(donate)}</p>
<p class="notice">${noticeHtml(upstream, 'PDF')}</p>
</div>
${p.contents ?? ''}${p.html}
</body>
</html>
`;

// The EPUB step (scripts/make-epubs.mjs) builds its files from the same nodes and the same cuts. This file is its only input from here.
// nodes: each top-level node of his page as HTML, with his own links. idAt: an id → the index of its node. bounds: the node indexes where a section or a volume starts. places: the label of the file that holds a node (the last entry with from <= index). lineTo: the id of a line of one of his lists → the id that the line links to.
// A file: ranges of node indexes ([from, to), in reading order) and rows, the lines of its contents page (n: the place of the heading among the h1 to h6 of the file, title, depth).
const book = { html: pristine.join(''), file: 'meditationbook-whole-book.pdf', title: 'The whole book', pdfTitle: NAME, line: 'The whole book', short: 'the whole book' };
addContents(book, { sectionsOnly: true });
const epubFile = (p, ranges) => ({ file: p.file.replace(/\.pdf$/, '.epub'), title: p.title, fullTitle: p.pdfTitle, line: p.line, short: p.short, ...(p === book ? { book: true } : p.tour ? { tour: true } : { volume: p.number }), ...(p.part ? { part: p.part, of: p.of, section: p.section } : {}), ranges, rows: p.rows ?? [] });
writeFileSync(EPUB_PARTS, JSON.stringify({
  nodes: pristine,
  idAt: Object.fromEntries(topOf),
  bounds: sectionBounds.map((at, i) => beaconBack(at, sectionBounds[i - 1] ?? -1)),
  places,
  lineTo: Object.fromEntries(lineTo),
  files: [epubFile(book, [[0, nodes.length]]), epubFile(tour, tourRanges), ...parts.map((p, k) => epubFile(p, [[starts[k], starts[k + 1]]])), ...appendixParts.map((p, j) => epubFile(p, [[appendixStarts[j], appendixStarts[j + 1]]]))],
}));

mkdirSync(SLICE_DIR, { recursive: true });
mkdirSync(SEC_SLICE_DIR, { recursive: true });
mkdirSync(WIDE_DIR, { recursive: true });
mkdirSync(SEC_DIR, { recursive: true });
for (const p of [...everyPart, ...sectionParts]) writeFileSync(join(SLICE_DIR, p.file.replace(/\.pdf$/, '.html')), doc(p));

// ---------- Characters with no glyph ----------

const missing = new Map();
for (const p of [tour, ...parts]) {
  const text = cheerio.load(p.html).root().text();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (!covered.has(cp) && !IGNORED.test(ch)) missing.set(cp, (missing.get(cp) ?? 0) + 1);
  }
}
for (const [cp, n] of missing) console.warn(`WARNING: no glyph in the bundled PDF fonts for U+${cp.toString(16).toUpperCase().padStart(4, '0')} “${String.fromCodePoint(cp)}” (${n} times). It shows as an empty box. Add it to a subset in scripts/pdf-fonts/.`);

// ---------- Chrome ----------

const types = { '.html': 'text/html; charset=utf-8', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname.includes('..')) { res.writeHead(404); res.end(); return; }
  const f = pathname.startsWith('/fonts/') ? join(FONT_DIR, decodeURIComponent(pathname.slice(7))) : join(SLICE_DIR, decodeURIComponent(pathname.slice(1)));
  if (!/^[\w.-]+\.(html|ttf)$/.test(f.split('/').at(-1)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(f)] });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const browser = await launch();
const list = [];
const secOut = new Array(sectionParts.length);
try {
  const page = await browser.newPage();
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  for (const p of everyPart) {
    const t = Date.now();
    await page.goto(`http://127.0.0.1:${server.address().port}/${p.file.replace(/\.pdf$/, '.html')}`, { waitUntil: 'load', timeout: 0 });
    await page.evaluate(() => document.fonts.ready);
    const printOnce = (path, layout, side) => page.pdf({
      path, ...layout, outline: true, tagged: true, timeout: 0,
      displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;padding:0 ${side};font:8px serif;color:#555;display:flex;justify-content:space-between"><span>Meditation from Cold Start · ${p.short}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
    // The page numbers of the contents page come from a first print: the file itself says on which page each heading is. The numbers go into a column of a fixed width, so the second print has the same pages. The script makes sure of that.
    const print = async (path, layout, side) => {
      await printOnce(path, layout, side);
      if (!p.entries) return;
      const first = destPages(readFileSync(path));
      const lost = p.entries.filter((id) => !first.get(id));
      if (lost.length) fail(`${path}: the first print has no page for ${lost.length} of the ${p.entries.length} lines of the contents page (${lost.slice(0, 5).join(', ')}).`);
      await page.evaluate((pages) => {
        for (const a of document.querySelectorAll('.pdf-contents a')) a.querySelector('.n').textContent = pages[decodeURIComponent(a.getAttribute('href').slice(1))];
      }, Object.fromEntries(first));
      await printOnce(path, layout, side);
      const second = destPages(readFileSync(path));
      const moved = p.entries.filter((id) => second.get(id) !== first.get(id));
      if (moved.length) fail(`${path}: ${moved.length} headings changed page between the two prints, so the contents page has wrong numbers (${moved.slice(0, 5).join(', ')}).`);
    };
    const out = join(PDF_DIR, p.file);
    await print(out, { format: 'A4', margin: { top: '15mm', bottom: '17mm', left: '15mm', right: '15mm' } }, '15mm');
    const bytes = statSync(out).size;
    const pages = pageCount(readFileSync(out));
    await page.addStyleTag({ content: WIDE_CSS });
    await page.evaluate((t) => { document.title = t; }, `${p.pdfTitle}, wider margins`);
    await page.evaluate(async () => { await Promise.all(["400 10pt 'EB Garamond'", "italic 400 10pt 'EB Garamond'", "700 10pt 'EB Garamond'"].map((f) => document.fonts.load(f))); await document.fonts.ready; });
    const wideFile = `wide-margins/${p.file.replace(/\.pdf$/, '-wide-margins.pdf')}`;
    const wideOut = join(PDF_DIR, wideFile);
    await print(wideOut, WIDE_PAGE, '22.9mm');
    const wide = { file: wideFile, pages: pageCount(readFileSync(wideOut)), bytes: statSync(wideOut).size };
    list.push({ file: p.file, volume: p.number, title: p.title, pages, bytes, wide, ...(p.tour ? { tour: true } : {}), ...(p.part ? { part: p.part, of: p.of, section: p.section } : {}) });
    console.log(`${p.file}: ${pages} pages, ${(bytes / 1048576).toFixed(1)} MB, wider margins ${wide.pages} pages, ${(wide.bytes / 1048576).toFixed(1)} MB, ${((Date.now() - t) / 1000).toFixed(1)} s, ${p.rewritten} links to the original, ${p.entries ? `${p.entries.length} lines on the contents page` : 'no contents page'}`);
  }
  await page.close();

  const secStart = Date.now();
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(4, sectionParts.length) }, async () => {
    const sp = await browser.newPage();
    await sp.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    try {
      while (nextIdx < sectionParts.length) {
        const idx = nextIdx++;
        const p = sectionParts[idx];
        await sp.goto(`http://127.0.0.1:${server.address().port}/${p.file.replace(/\.pdf$/, '.html')}`, { waitUntil: 'load', timeout: 0 });
        await sp.evaluate(() => document.fonts.ready);
        const out = join(PDF_DIR, p.file);
        await sp.pdf({
          path: out, format: 'A4', margin: { top: '15mm', bottom: '17mm', left: '15mm', right: '15mm' },
          outline: true, tagged: true, timeout: 0,
          displayHeaderFooter: true, headerTemplate: '<span></span>',
          footerTemplate: `<div style="width:100%;padding:0 15mm;font:8px serif;color:#555;display:flex;justify-content:space-between"><span>Meditation from Cold Start · ${p.short}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
        });
        const bytes = statSync(out).size;
        const pages = pageCount(readFileSync(out));
        secOut[idx] = { file: p.file, volume: p.number, section: p.section, title: p.title, pages, bytes };
      }
    } finally {
      await sp.close();
    }
  });
  await Promise.all(workers);
  console.log(`${sectionParts.length} section PDFs: ${secOut.reduce((n, e) => n + e.pages, 0)} pages, ${(secOut.reduce((n, e) => n + e.bytes, 0) / 1048576).toFixed(1)} MB, ${((Date.now() - secStart) / 1000).toFixed(1)} s`);
} finally {
  await browser.close();
  server.close();
}
writeFileSync(LIST, JSON.stringify(list, null, 2) + '\n');
writeFileSync(SEC_LIST, JSON.stringify(secOut, null, 2) + '\n');
console.log(`PDFs done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);

// Skia writes a page tree of nodes with up to 8 children. The root is the node with the largest /Count.
function pageCount(buf) {
  const counts = [...buf.toString('latin1').matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2]));
  return counts.length ? Math.max(...counts) : 0;
}

// The page of each named destination (the target of a link inside the file). Skia writes each object as plain text with a classic xref table, so this needs no PDF library.
function destPages(buf) {
  const t = buf.toString('latin1');
  const xref = Number(t.slice(t.lastIndexOf('startxref') + 9).match(/\d+/)?.[0]);
  const head = t.slice(xref, xref + 64).match(/^xref\s+(\d+) (\d+)\s+/);
  if (!head) fail('a PDF has no plain xref table, so the page numbers of its contents page cannot be read.');
  const obj = (id) => {
    const from = xref + head[0].length + (id - Number(head[1])) * 20;
    const at = Number(t.slice(from, from + 10));
    return t.slice(at, t.indexOf('endobj', at));
  };
  const root = obj(Number(t.slice(xref).match(/\/Root (\d+) 0 R/)[1]));
  const order = [];
  const walk = (id) => {
    const o = obj(id);
    const kids = /\/Type\s*\/Pages\b/.test(o) && o.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kids) for (const m of kids[1].matchAll(/(\d+) 0 R/g)) walk(Number(m[1]));
    else order.push(id);
  };
  walk(Number(root.match(/\/Pages (\d+) 0 R/)[1]));
  const pageOf = new Map(order.map((id, i) => [id, i + 1]));
  const out = new Map();
  const dests = root.match(/\/Dests (\d+) 0 R/);
  if (dests) for (const m of obj(Number(dests[1])).matchAll(/\/(\S+) \[(\d+) 0 R/g)) out.set(Buffer.from(m[1].replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8'), pageOf.get(Number(m[2])));
  return out;
}
