// Second opinion on the PDFs. It reads public/pdf, src/generated/pdf-slices and his own page, and imports nothing from the render script.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';
import { TITLE_MAX, contentsRule, donateOf, lineOfId, linkRule, shownPage, wantedLink } from './lib.mjs';

const PDF = 'public/pdf';
const WIDE = 'public/pdf/wide-margins';
const SLICES = 'src/generated/pdf-slices';
const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const faults = [];
const ran = [];
const skipped = [];

const have = (cmd) => { for (const dir of [...(process.env.PATH ?? '').split(':'), '/opt/homebrew/bin']) if (existsSync(join(dir, cmd))) return join(dir, cmd); return null; };
const pdftotext = have('pdftotext');
const pdfinfo = have('pdfinfo');
const pdffonts = have('pdffonts');
const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28 });

if (!existsSync(PDF)) {
  console.log('check:pdf: no public/pdf folder. Run npm run pdf first. Nothing checked.');
  process.exit(1);
}
// pdftotext joins a word that a line break split at a hyphen and drops the hyphen, so hyphens are left out on both sides of the PDF comparison.
const compact = (s, hyphens = true) => s.normalize('NFKC').replace(/[\s\u200b\ufe0f\u00ad]+/g, '').replace(hyphens ? /$^/ : /[-‐]/g, '');


// His page, read the way a browser reads it, with the hidden words made visible by this check's own rule.
const raw = readFileSync(join(UP, 'index.html'), 'utf8');
const $ = shownPage(raw);
const expected = compact($('body').text());
// The title page of each PDF asks for a donation to Mark. The two addresses are read here from his own page.
const donate = donateOf(raw);
if (donate.length !== 2) faults.push(`his page has ${donate.length} donation addresses, need his Patreon link and his PayPal button`);
const appendixIds = new Set($('[id]').toArray().map((e) => e.attribs.id).filter((id) => /^appendix-\d+-/.test(id)));

const bookJson = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
// The contents page is worked out here from the headings of each slice and from book.json, not read from the render script.
const volumesJson = JSON.parse(readFileSync('src/config/volumes.json', 'utf8'));
const expectedLines = contentsRule(bookJson, volumesJson);
const rule = linkRule($, bookJson, volumesJson);
faults.push(...rule.faults);
const SITE = 'https://meditationbookdotpage.beauty/';
const RIGHTS = 'Allrightsinthetextbelongto“meditationstuff”andcollaborators.';
const SOURCE = 'Thiscopycomesfrommeditationbookdotpage.beauty.';
const noticeOrder = (t) => new RegExp(`Copiedfromversion[0-9a-f]{7,},[^.]{1,40}\\.${SOURCE.replaceAll('.', '\\.')}${RIGHTS.replaceAll('.', '\\.')}`).test(t);
const markOf = (el) => `→${el.attribs['data-out']}`;
// The words as the PDF prints them: each empty .pdf-out gets the text that the CSS draws.
const marked = (doc, el) => { const c = doc(el).clone(); c.find('.pdf-out').each((_, e) => { doc(e).text(`\u00a0→\u00a0${e.attribs['data-out']}`); }); return c.text(); };
const marksOf = (file) => cheerio.load(readFileSync(file, 'utf8'))('.pdf-out').toArray().map(markOf).join('');
const printedLineLinks = new Map();

// Skia writes each object as plain text with a classic xref table, so the page tree, the link annotations and /Dests are read from the bytes.
const pdfName = (n) => Buffer.from(n.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
const readPdf = (buf) => {
  const t = buf.toString('latin1');
  const xref = Number(t.slice(t.lastIndexOf('startxref') + 9).match(/\d+/)?.[0]);
  const head = t.slice(xref, xref + 64).match(/^xref\s+(\d+) (\d+)\s+/);
  if (!head) return null;
  const obj = (id) => { const from = xref + head[0].length + (id - Number(head[1])) * 20; const at = Number(t.slice(from, from + 10)); return t.slice(at, t.indexOf('endobj', at)); };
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
  const dests = new Map();
  const d = root.match(/\/Dests (\d+) 0 R/);
  if (d) for (const m of obj(Number(d[1])).matchAll(/\/([^\s/[\]<>()]+) \[(\d+) 0 R/g)) dests.set(pdfName(m[1]), pageOf.get(Number(m[2])));
  const links = (page) => {
    const o = obj(order[page - 1]);
    const list = o.match(/\/Annots\s*\[([^\]]*)\]/)?.[1] ?? (o.match(/\/Annots (\d+) 0 R/) ? obj(Number(o.match(/\/Annots (\d+) 0 R/)[1])).match(/\[([^\]]*)\]/)?.[1] : '') ?? '';
    return [...list.matchAll(/(\d+) 0 R/g)].map((m) => obj(Number(m[1]))).filter((a) => /\/Subtype\s*\/Link\b/.test(a)).map((a) => a.match(/\/Dest\s*\/([^\s/[\]<>()]+)/)?.[1]).filter(Boolean).map(pdfName);
  };
  return { pages: order.length, dests, links };
};


// The guided tour: his own tour-list section, then each section of the built tour page once, in the order of that page. Sections are found from the heading ids in book.json and his page, not from the render script.
const tourExpected = (doc, bodyText) => {
  const ns = doc('body').contents().toArray();
  const topOf = new Map();
  ns.forEach((n, i) => { if (n.type === 'tag') doc(n).find('[id]').addBack('[id]').each((_, e) => { if (!topOf.has(e.attribs.id)) topOf.set(e.attribs.id, i); }); });
  const book = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
  const secs = book.front.sections.filter((x) => x.id).map((x) => ({ id: x.id, ids: [x.id] }));
  const walk = (it) => { secs.push({ id: it.id, ids: [it.id, ...(it.aliasIds ?? [])] }); it.children.forEach(walk); };
  book.volumes.forEach((v) => v.items.forEach(walk));
  const at = new Map();
  for (const x of secs) { const i = x.ids.map((id) => topOf.get(id)).filter((j) => j !== undefined).sort((a, b) => a - b)[0]; if (i !== undefined) at.set(x.id, i); }
  const sorted = [...new Set(at.values())].sort((a, b) => a - b);
  const range = (i) => [i, sorted[sorted.indexOf(i) + 1] ?? ns.length];
  const front = sorted.filter((i) => i <= topOf.get('qq')).at(-1);
  const page = existsSync('dist/tour/index.html') ? cheerio.load(readFileSync('dist/tour/index.html', 'utf8')) : null;
  if (!page) return null;
  const ids = [...new Set(page('li.row[data-id]').toArray().map((e) => e.attribs['data-id']))];
  const missingIds = ids.filter((id) => !at.has(id));
  if (missingIds.length) faults.push(`the built tour page lists sections that his page does not have: ${missingIds.join(' ')}`);
  const starts = [front, ...ids.map((id) => at.get(id)).filter((i) => i !== undefined && i !== front)];
  return { ids, text: bodyText(starts.map((i) => ns.slice(...range(i)))) };
};

const nodeText = rule.nodes.map((n) => compact($(n).text()));
// Rule B on the slices: his links and the links of a slice are matched by their order.
const proveLinks = (name, doc, pageLinks, rows, tally) => {
  const all = doc('a').toArray().filter((a) => !doc(a).closest('.pdf-front, .pdf-contents').length);
  if (all.length !== pageLinks.length) { faults.push(`${name}: ${all.length} links in the slice, his page has ${pageLinks.length} there`); return []; }
  const idsInFile = new Set(doc('body [id]').toArray().filter((e) => !doc(e).closest('.pdf-front, .pdf-contents').length).map((e) => e.attribs.id).filter((id) => rule.ids.has(id)));
  // His page has a few ids twice. A browser goes to the first one, so such an id counts as inside the file only if the file holds the first one.
  const texts = `\u0001${doc('body').children().toArray().map((e) => compact(doc(e).text())).join('\u0001')}\u0001`;
  for (const id of [...idsInFile].filter((x) => rule.twice.has(x))) {
    const j = rule.topOf.get(id);
    if (![nodeText.slice(j, j + 3), nodeText.slice(Math.max(j - 2, 0), j + 1)].some((w) => texts.includes(`\u0001${w.join('\u0001')}\u0001`))) idsInFile.delete(id);
  }
  const lines = lineOfId(doc, rows);
  doc('.pdf-contents > a').each((i, a) => { if (a.attribs.id !== `pdf-c-${i + 1}`) faults.push(`${name}: contents line ${i + 1} has id “${a.attribs.id}”, need pdf-c-${i + 1}`); });
  const marks = new Set(), bad = [], toLines = [];
  all.forEach((a, i) => {
    const want = wantedLink(rule, pageLinks[i].attribs.href, idsInFile, lines);
    const href = a.attribs.href;
    const next = a.next?.type === 'tag' && (a.next.attribs.class ?? '').split(' ').includes('pdf-out') ? a.next : null;
    const wantHref = want.kind === 2 ? `#pdf-c-${want.line}` : want.href;
    if (href !== wantHref) bad.push(`link ${i + 1} (kind ${want.kind}) is “${href}”, need “${wantHref}”`);
    if (want.kind === 3) {
      if (!next) bad.push(`link ${i + 1} to ${want.id} has no span.pdf-out directly after it (need ${want.label})`);
      else {
        marks.add(next);
        if (next.attribs['data-out'] !== want.label) bad.push(`link ${i + 1} to ${want.id} is marked “${next.attribs['data-out']}”, need “${want.label}”`);
      }
    }
    if (want.kind === 2) toLines.push(`pdf-c-${want.line}`);
    tally[want.kind]++;
  });
  doc('.pdf-out').each((_, e) => {
    if (!marks.has(e)) bad.push(`a .pdf-out (“${e.attribs['data-out']}”) stands where no mark belongs${doc(e).closest('.pdf-front, .pdf-contents').length ? ', inside the front or the contents page' : ''}`);
    if (e.children.length) bad.push('a .pdf-out is not empty');
  });
  for (const b of bad.slice(0, 5)) faults.push(`${name}: ${b}`);
  if (bad.length > 5) faults.push(`${name}: ${bad.length - 5} more link faults`);
  return toLines;
};
const linksIn = (ns) => ns.flatMap((n) => $(n).find('a').addBack('a').toArray());
const proveNotice = (name, doc) => {
  const n = doc('.pdf-front .notice');
  const t = compact(n.text());
  if (!noticeOrder(t) || !t.endsWith(RIGHTS)) faults.push(`${name}: the notice of the slice does not end with the version, then “This copy comes from meditationbookdotpage.beauty.”, then the rights line`);
  if (!n.find(`a[href="${SITE}"]`).toArray().some((a) => doc(a).text() === 'meditationbookdotpage.beauty')) faults.push(`${name}: the slice notice has no link to ${SITE}`);
};

const checkSet = (S) => {
const files = readdirSync(S.dir).filter((f) => f.endsWith('.pdf')).sort();
// A part of volume 9 is named meditationbook-9-NN-<slug>.pdf, with NN two digits. The ten others have one number.
const isPart = (f) => /^meditationbook-9-\d\d-/.test(f);
const TOUR = S.wide ? 'meditationbook-guided-tour-wide-margins.pdf' : 'meditationbook-guided-tour.pdf';
const baseName = (f) => (S.wide ? f.replace(/-wide-margins\.pdf$/, '.pdf') : f);
const say = (m) => ran.push(S.wide ? `Wider margins: ${m}` : m);
const a4Files = S.wide ? readdirSync(PDF).filter((f) => f.endsWith('.pdf')).sort() : null;
if (a4Files && files.join('\n') !== a4Files.map((f) => f.replace(/\.pdf$/, '-wide-margins.pdf')).join('\n')) faults.push(`${S.dir} does not hold one -wide-margins file for each of the ${a4Files.length} files of ${PDF}`);
const tourFile = files.includes(TOUR) ? TOUR : null;
if (!tourFile) faults.push(`no ${TOUR}`);
const tenFiles = files.filter((f) => !isPart(f) && f !== TOUR);
const partFiles = files.filter(isPart);
if (partFiles.length !== appendixIds.size) faults.push(`${partFiles.length} appendix PDFs, but his page has ${appendixIds.size} appendix headings`);
else if (partFiles.length !== 14) faults.push(`${partFiles.length} appendix PDFs, need 14`);
partFiles.forEach((f, i) => { if (Number(f.split('-')[2]) !== i + 1) faults.push(`${f}: part numbers must run 1, 2, 3 in order`); });
say(`ten files, ${partFiles.length} appendix files (his page has ${appendixIds.size} appendix headings) and the guided tour file`);
if (tenFiles.length !== 10) faults.push(`${tenFiles.length} PDF files for the front matter and the volumes, need 10`);


const sliceOf = (f) => join(SLICES, baseName(f).replace(/\.pdf$/, '.html'));
const hasHeadings = (f) => (existsSync(sliceOf(f)) ? cheerio.load(readFileSync(sliceOf(f), 'utf8'))('body h1, body h2, body h3, body h4, body h5, body h6').length > 0 : true);
const bytes = new Map(files.map((f) => [f, readFileSync(join(S.dir, f))]));

for (const [f, buf] of bytes) {
  if (buf.subarray(0, 4).toString('latin1') !== '%PDF') faults.push(`${f}: does not start with %PDF`);
  const text = buf.toString('latin1');
  if (/paypal/i.test(donate.reduce((t, h) => t.replaceAll(`/URI (${h})`, ''), text))) faults.push(`${f}: contains "paypal" outside the donation link of the title page`);
  for (const h of donate) if (!text.includes(`/URI (${h})`)) faults.push(`${f}: no link to ${h} in the file`);
  if (/googletagmanager/i.test(text)) faults.push(`${f}: contains "googletagmanager"`);
  if (!/\/Type\s*\/Outlines\b/.test(text) && (!isPart(f) || hasHeadings(f))) faults.push(`${f}: no outline`);
  const counts = [...text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2]));
  if (!counts.length || Math.max(...counts) < 1) faults.push(`${f}: no pages`);
}
say('%PDF header, no paypal but the donation link, no googletagmanager, the two donation links, outline, at least one page (read from the bytes)');

const names = tenFiles.sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
const sliceText = (f) => {
  const s = cheerio.load(readFileSync(sliceOf(f), 'utf8'));
  s('.pdf-front, .pdf-contents').remove();
  s('head').remove();
  return compact(s('body').text());
};
const contentsOf = new Map();
const expectOf = (f) => {
  const key = baseName(f);
  if (!contentsOf.has(key)) {
    const doc = existsSync(sliceOf(f)) ? cheerio.load(readFileSync(sliceOf(f), 'utf8')) : null;
    contentsOf.set(key, doc && { doc, rows: expectedLines(doc, { flat: baseName(f) === 'meditationbook-guided-tour.pdf', sectionsOnly: key.startsWith('meditationbook-9-appendixes') }) });
  }
  return contentsOf.get(key);
};
if (!S.wide) {
  const all25 = [...names, ...partFiles, ...(tourFile ? [tourFile] : [])];
  let lines = 0, withPage = 0;
  for (const f of all25) {
    const e = expectOf(f);
    if (!e) { faults.push(`${f}: no slice, so the contents page cannot be checked`); continue; }
    const { doc, rows } = e;
    const kids = doc('body').children().toArray();
    if (!doc(kids[0]).is('div.pdf-front')) faults.push(`${f}: the slice does not start with div.pdf-front`);
    const boxes = doc('.pdf-contents');
    if (!rows.length) {
      if (boxes.length) faults.push(`${f}: the slice has a contents page, but the file has fewer than 2 headings`);
      continue;
    }
    withPage++;
    lines += rows.length;
    if (boxes.length !== 1 || !doc(kids[1]).is('div.pdf-contents')) { faults.push(`${f}: the slice must have one div.pdf-contents right after div.pdf-front (it has ${boxes.length})`); continue; }
    const box = doc(boxes[0]);
    const head = box.children().first();
    if (!head.is('p.head') || head.text() !== 'Contents') faults.push(`${f}: the contents page does not start with p.head “Contents”`);
    const as = box.children('a').toArray();
    if (box.children().length !== as.length + 1) faults.push(`${f}: the contents page holds something besides p.head and its lines`);
    if (as.length !== rows.length) faults.push(`${f}: the contents page has ${as.length} lines, the headings give ${rows.length}`);
    const idCount = new Map();
    doc('[id]').each((_, el) => idCount.set(el.attribs.id, (idCount.get(el.attribs.id) ?? 0) + 1));
    rows.forEach((r, i) => {
      const where = `${f}, line ${i + 1} (“${r.title.slice(0, 40)}”)`;
      if (!r.id) { faults.push(`${where}: the heading has no id`); return; }
      if (idCount.get(r.id) !== 1) faults.push(`${where}: id ${r.id} is on ${idCount.get(r.id)} elements, need exactly the heading`);
      const a = as[i];
      if (!a) return;
      const $a = doc(a);
      if (!$a.children().toArray().map((c) => `${c.name}.${c.attribs.class}`).every((c, j) => c === ['span.t', 'span.dots', 'span.n'][j]) || $a.children().length !== 3) faults.push(`${where}: the line is not span.t, span.dots, span.n`);
      const href = a.attribs.href ?? '';
      let target = href.slice(1);
      try { target = decodeURIComponent(target); } catch {}
      if (!href.startsWith('#') || target !== r.id) faults.push(`${where}: points to “${href}”, the heading has id ${r.id}`);
      if ($a.find('.n').text() !== '') faults.push(`${where}: the number cell of the slice is not empty`);
      if (a.attribs.style !== `--d:${r.d}`) faults.push(`${where}: indent is “${a.attribs.style}”, the headings give --d:${r.d}`);
      const t = $a.find('.t').text();
      if (!r.section && r.title.length > TITLE_MAX) {
        const pre = t.slice(0, -1);
        if (!t.endsWith('…') || !r.title.startsWith(pre) || pre.length > TITLE_MAX || !pre) faults.push(`${where}: a heading of ${r.title.length} characters needs a title cut at a word end with “…” (at most ${TITLE_MAX} before it), found “${t}”`);
      } else if (t !== r.title) faults.push(`${where}: title is “${t}”, the heading gives “${r.title}”`);
    });
  }
  const secSlices = existsSync(join(SLICES, 's')) ? readdirSync(join(SLICES, 's')).filter((x) => x.endsWith('.html')) : [];
  for (const x of secSlices) if (cheerio.load(readFileSync(join(SLICES, 's', x), 'utf8'))('.pdf-contents').length) { faults.push(`s/${x}: a section slice has a contents page`); }
  say(`contents page of the slices: ${withPage} of ${all25.length} slices have one (${lines} lines in all), the rest have fewer than 2 headings and none; each line equals the rules for count, order, title, target id, indent (worked out from the headings and book.json); each target id is on one element, the heading; ${secSlices.length} section slices have none`);
}

const whole9 = names.find((f) => f.split('-')[1] === '9');
if (!S.wide) {
const sliceFiles = existsSync(SLICES) ? names.map(sliceOf) : [];
if (sliceFiles.length === names.length && sliceFiles.every(existsSync)) {
  const all = names.map(sliceText).join('');
  if (all !== expected) {
    let i = 0;
    while (all[i] === expected[i]) i++;
    faults.push(`the ten slices do not hold the same words as his page, first difference at character ${i}: slices “${all.slice(i, i + 50)}” page “${expected.slice(i, i + 50)}”`);
  }
  say(`words of the ten slices equal the words of his page (${expected.length} characters without spaces)`);
} else skipped.push('words of the slices (src/generated/pdf-slices is missing)');

const sliceOfTour = tourFile && existsSync(sliceOf(tourFile));
if (sliceOfTour) {
  const t = tourExpected($, (groups) => compact($.text(groups.flat())));
  if (!t) skipped.push('words of the guided tour (dist/tour/index.html is missing: run npm run build)');
  else {
    const got = sliceText(tourFile);
    if (got !== t.text) {
      let i = 0;
      while (got[i] === t.text[i]) i++;
      faults.push(`the guided tour slice does not hold the words of the tour sections in his page, in the order of the tour page, first difference at character ${i}: slice “${got.slice(i, i + 50)}” page “${t.text.slice(i, i + 50)}”`);
    }
    say(`words of the guided tour slice equal his tour-list section plus the ${t.ids.length} sections of the built tour page, each once, in that order (${got.length} characters without spaces)`);
  }
} else skipped.push('words of the guided tour (slice is missing)');

if (whole9 && partFiles.length && existsSync(SLICES) && [whole9, ...partFiles].every((f) => existsSync(sliceOf(f)))) {
  const together = partFiles.map(sliceText).join('');
  const volume = sliceText(whole9);
  if (together !== volume) {
    let i = 0;
    while (together[i] === volume[i]) i++;
    faults.push(`the appendix slices, in order, do not hold the same words as the volume 9 slice, first difference at character ${i}: parts “${together.slice(i, i + 50)}” volume “${volume.slice(i, i + 50)}”`);
  }
  say(`words of the ${partFiles.length} appendix slices, in order, equal the words of the volume 9 slice (${volume.length} characters without spaces)`);
} else skipped.push('words of the appendix slices against the volume 9 slice (slices or files are missing)');

const linkTally = [0, 0, 0, 0, 0];
const load = (file) => cheerio.load(readFileSync(file, 'utf8'));
const prove = (f, pageLinks) => {
  if (!existsSync(sliceOf(f))) return;
  const e = expectOf(f);
  proveNotice(f.replace(/pdf$/, 'html'), e.doc);
  printedLineLinks.set(f, proveLinks(f.replace(/pdf$/, 'html'), e.doc, pageLinks, e.rows, linkTally));
};
const ownLinks = (f) => { const d = load(sliceOf(f)); return d('a').toArray().filter((a) => !d(a).closest('.pdf-front, .pdf-contents').length).length; };
const pageLinks = $('body a').toArray();
// The ten slices are his page in order, and the parts are volume 9 in order, so each takes the next run of his links.
const runs = (list, links, what) => {
  let at = 0;
  for (const f of list) { const n = existsSync(sliceOf(f)) ? ownLinks(f) : 0; prove(f, links.slice(at, at + n)); at += n; }
  if (at !== links.length) faults.push(`${what} hold ${at} links, his page has ${links.length} there`);
};
runs(names, pageLinks, 'the ten slices');
const from9 = whole9 && existsSync(sliceOf(whole9)) ? pageLinks.length - ownLinks(whole9) : pageLinks.length;
runs(partFiles, pageLinks.slice(from9), 'the appendix slices');
if (tourFile && existsSync(sliceOf(tourFile))) {
  const t = tourExpected($, (groups) => groups.flat());
  if (t) prove(tourFile, linksIn(t.text));
}
const secDir = join(SLICES, 's');
const secFiles = existsSync(secDir) ? readdirSync(secDir).filter((x) => x.endsWith('.html')).sort() : [];
if (!secFiles.length) faults.push(`${secDir} holds no section slices`);
for (const x of secFiles) {
  const doc = load(join(secDir, x));
  const body = doc('body').children().toArray().filter((e) => !doc(e).is('.pdf-front, .pdf-contents, script, style'));
  const want = body.map((e) => compact(doc(e).text())).join('');
  const at = rule.topOf.get(x.slice(0, -5));
  const from = at === undefined ? undefined : [0, 1, 2, 3, 4].map((back) => at - back).find((i) => i >= 0 && nodeText.slice(i, i + body.length).join('') === want);
  if (from === undefined) { faults.push(`s/${x}: its words are not found in his page at its heading`); continue; }
  proveNotice(`s/${x}`, doc);
  proveLinks(`s/${x}`, doc, linksIn(rule.nodes.slice(from, from + body.length)), [], linkTally);
}
say(`links of the slices by rule B, matched to his page by order (ten files, ${partFiles.length} parts, guided tour, ${secFiles.length} section slices): ${linkTally[1]} stay in their file, ${linkTally[2]} go to a contents line, ${linkTally[3]} go to meditationbook.page with a mark, ${linkTally[4]} go there without a mark (not an id of his page), ${linkTally[0]} were never a # link; no other .pdf-out; ${rule.twice.size} ids are on his page twice or more, and a link to one goes to the first, as in a browser`);
say('notice of each slice: version sentence, then the source sentence with its link, then the rights line last');

}

if (pdftotext) {
  const restOf = new Map();
  const crop = ['-y', '0', '-H', ...(S.wide ? ['568', '-W', '448'] : ['790', '-W', '595'])];
  const pdfOf = new Map();
  const readOf = (f) => { if (!pdfOf.has(f)) pdfOf.set(f, readPdf(bytes.get(f))); return pdfOf.get(f); };
  let proved = 0, linesProved = 0, lineLinks = 0, lineAnnots = 0;
  // Returns the number of the last page before the book text: 1 when the file has no contents page.
  const contentsProof = (f, pg) => {
    const e = expectOf(f);
    if (!e) return 1;
    const e2 = e.doc.root().clone();
    e2.find('.pdf-front, .pdf-contents, head').remove();
    const start = compact(marked(e.doc, e2.find('body')), false).slice(0, 12);
    const p1 = pg[0];
    const afterNotice = compact(p1.slice(Math.max(p1.indexOf('collaborators.'), 0) + 'collaborators.'.length), false);
    if (!e.rows.length) {
      if (pg[1] !== undefined && compact(pg[1], false).startsWith('Contents') && !start.startsWith('Contents')) faults.push(`${f}: page 2 starts with “Contents”, but the file has fewer than 2 headings and no contents page`);
      if (afterNotice) faults.push(`${f}: page 1 holds text after the notice (“${afterNotice.slice(0, 30)}”)`);
      if (!compact(pg[1] ?? '', false).startsWith(start)) faults.push(`${f}: page 2 should start the book text with “${start}”, it starts with “${compact(pg[1] ?? '', false).slice(0, 12)}”`);
      return 1;
    }
    const pdf = readOf(f);
    if (!pdf) { faults.push(`${f}: no plain xref table, so the links and page numbers cannot be read`); return 1; }
    if (pdf.pages !== pg.length) faults.push(`${f}: the page tree has ${pdf.pages} pages, pdftotext gives ${pg.length}`);
    proved++;
    linesProved += e.rows.length;
    if (afterNotice) faults.push(`${f}: page 1 holds text after the notice (“${afterNotice.slice(0, 30)}”), the contents page must come after page 1`);
    const lineTitles = e.doc('.pdf-contents > a').toArray().map((a) => e.doc(a).find('.t').text());
    const want = e.rows.map((r, i) => {
      const shown = lineTitles[i] ? lineTitles[i] : (r.title.length > TITLE_MAX && !r.section ? r.title.slice(0, TITLE_MAX) : r.title);
      return { r, shown, page: pdf.dests.get(r.id) };
    });
    for (const w of want) if (w.page === undefined) faults.push(`${f}: /Dests has no entry for ${w.r.id} (“${w.r.title.slice(0, 40)}”)`);
    // The contents pages are read as rows of text. Each line must be its title and the page of its destination, so a wrong number, a missing line or book text on the page is a different row.
    const top = Math.min(pg.length, 3 + Math.ceil(e.rows.length / 8));
    const laid = run(pdftotext, ['-layout', '-f', '2', '-l', String(top), ...crop, join(S.dir, f), '-']).split('\f');
    const rows = laid.flatMap((t, i) => t.split('\n').filter((l) => l.trim()).map((l) => ({ page: i + 2, text: compact(l, false) })));
    const expectRows = [{ text: 'Contents' }, ...want.map((w) => ({ text: compact(w.shown + (w.page ?? '?'), false), w }))];
    let at = 0, lastPage = 1, bad = null;
    for (const x of expectRows) {
      let got = '';
      while (at < rows.length && got.length < x.text.length) { got += rows[at].text; lastPage = rows[at].page; at++; }
      if (got !== x.text) { bad = x; faults.push(`${f}: ${x.w ? `contents line “${x.w.shown.slice(0, 40)}” reads “${got.slice(0, 80)}”, expected title and page ${x.w.page}` : `page 2 starts with “${got.slice(0, 40)}”, expected “Contents”`}`); break; }
    }
    const k = lastPage;
    if (!bad && rows.slice(at).some((r) => r.page === k)) faults.push(`${f}: page ${k}, the last contents page, holds text after the last line (book text on the contents page)`);
    if (rows[0]?.page !== 2) faults.push(`${f}: the contents do not start on page 2`);
    const need = new Map(e.rows.map((r) => [r.id, 0]));
    let onPages = 0;
    for (let q = 2; q <= k; q++) for (const d of pdf.links(q)) if (need.has(d)) { need.set(d, need.get(d) + 1); onPages++; }
    if (onPages !== e.rows.length || [...need.values()].some((n) => n !== 1)) faults.push(`${f}: pages 2 to ${k} hold ${onPages} link annotations to lines of the contents, there are ${e.rows.length} lines; ${[...need].filter(([, n]) => n !== 1).slice(0, 5).map(([id, n]) => `${id}: ${n}`).join(', ')}`);
    const bookPage = compact(pg[k] ?? '', false);
    if (!bookPage.startsWith(start)) faults.push(`${f}: page ${k + 1} should start the book text with “${start}”, it starts with “${bookPage.slice(0, 12)}”`);
    for (const w of want) {
      if (w.page === undefined) continue;
      if (w.page <= k) faults.push(`${f}: “${w.r.title.slice(0, 40)}” points to page ${w.page}, a contents page`);
      else if (!compact(pg[w.page - 1] ?? '', false).includes(compact(marked(e.doc, w.r.h), false).slice(0, 24))) faults.push(`${f}: “${w.r.title.slice(0, 40)}” points to page ${w.page}, which does not hold that heading`);
    }
    return k;
  };
  for (const f of [...names, ...partFiles, ...(tourFile ? [tourFile] : [])]) {
    const first = run(pdftotext, ['-f', '1', '-l', '1', join(S.dir, f), '-']);
    if (!/unofficial, non-commercial copy of Mark.s book/.test(first.replace(/\s+/g, ' '))) faults.push(`${f}: the notice is not on page 1`);
    // A narrow page can break the line at any space or after the slash, so the spaces are left out.
    if (!first.replace(/\s+/g, '').includes('PleaseconsiderdonatingtoMark:patreon.com/meditationstufforPayPal.')) faults.push(`${f}: the donation line is not on page 1`);
    if (!noticeOrder(compact(first))) faults.push(`${f}: page 1 does not hold the version, then “This copy comes from meditationbookdotpage.beauty.”, then the rights line`);
    if (!bytes.get(f).toString('latin1').includes(`/URI (${SITE})`)) faults.push(`${f}: no link to ${SITE} in the file`);
    if (f === TOUR && !/Guided tour: Mark.s own picks, in his order/.test(first.replace(/\s+/g, ' '))) faults.push(`${f}: the cover line is not on page 1`);
    if (!/meditationbook\.page/.test(first)) faults.push(`${f}: the link text meditationbook.page is not on page 1`);
    if (!/\/URI\s*\(https:\/\/meditationbook\.page\/\)/.test(bytes.get(f).toString('latin1'))) faults.push(`${f}: no link to https://meditationbook.page/ in the file`);
    // The crop leaves out the footer, which holds the page numbers.
    const text = run(pdftotext, [...crop, join(S.dir, f), '-']);
    const pg = text.split('\f');
    if (pg.at(-1).trim() === '') pg.pop();
    const k = contentsProof(f, pg);
    if (printedLineLinks.has(baseName(f))) {
      const pdf = readOf(f);
      const want = printedLineLinks.get(baseName(f));
      const found = [];
      for (let q = 1; pdf && q <= pdf.pages; q++) found.push(...pdf.links(q).filter((d) => d.startsWith('pdf-c-')));
      const n = (list, d) => list.filter((x) => x === d).length;
      // A link that breaks over two lines has one annotation on each, so there can be more annotations than links.
      const wrong = [...new Set([...want, ...found])].filter((d) => n(found, d) < n(want, d) || !n(want, d));
      if (wrong.length) faults.push(`${f}: link annotations to contents lines differ from the slice: ${wrong.slice(0, 5).map((d) => `${d} (PDF ${n(found, d)}, slice ${n(want, d)})`).join(', ')}`);
      for (const d of new Set(want)) if (!(pdf.dests.get(d) >= 2 && pdf.dests.get(d) <= k)) faults.push(`${f}: /Dests ${d} is on page ${pdf.dests.get(d)}, not on a contents page (2 to ${k})`);
      lineLinks += want.length;
      lineAnnots += found.length;
    }
    const p1 = pg[0];
    const at = p1.search(/collaborators\.\s/);
    const rest = (at < 0 ? '' : p1.slice(p1.indexOf('collaborators.', at) + 'collaborators.'.length)) + pg.slice(k).join('');
    restOf.set(f, compact(rest, false));
  }
  say(`${lineLinks} links to a list line are annotations (${lineAnnots} with the ones that break over lines) to /Dests pdf-c-<i> on a contents page`);
  const all = names.map((f) => restOf.get(f)).join('');
  say(`contents page of each of the ${proved} PDFs that have one (${linesProved} lines): the contents start on page 2 and page 1 holds nothing after the notice; the rows of pages 2 to k read “Contents” then each title with the page of its /Dests entry, in order, with no book text on them; pages 2 to k hold one link annotation to each line id, and each destination is a book page that holds the start of its heading; page k+1 starts the book text; a file with no contents page has none on page 2 and its book text follows the notice`);
  say(`notice (with the source sentence before the rights line, and its link), donation line, link text on page 1 and link to the original in each of the ${names.length + partFiles.length + (tourFile ? 1 : 0)} PDFs (pdftotext)`);
  // The numbers of an ordered list are drawn by the browser and show up in the PDF text.
  const $n = shownPage(raw);
  $n('ol').each((_, ol) => { $n(ol).children('li').each((i, li) => { $n(li).prepend(`${Number($n(ol).attr('start') ?? 1) + i}.`); }); });
  const markText = (f) => compact(marksOf(sliceOf(f)), false);
  const expectedPdf = compact($n('body').text(), false) + names.map(markText).join('');
  const have2 = new Set(all);
  const shortOf = [...new Set(expectedPdf)].filter((c) => !have2.has(c));
  if (shortOf.length) faults.push(`characters on his page that no PDF text holds: ${shortOf.map((c) => 'U+' + c.codePointAt(0).toString(16)).join(' ')}`);
  // pdftotext reads a glyph with an overline in a different order, so the PDFs are compared as counted characters. The order is proved on the slices.
  const tally = (t) => { const m = new Map(); for (const ch of t) m.set(ch, (m.get(ch) ?? 0) + 1); return m; };
  const got = tally(all), want = tally(expectedPdf);
  const off = [...new Set([...got.keys(), ...want.keys()])].filter((c) => got.get(c) !== want.get(c));
  const miscount = off.reduce((n, c) => n + Math.abs((got.get(c) ?? 0) - (want.get(c) ?? 0)), 0);
  const named = off.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (PDFs ${got.get(c) ?? 0}, page ${want.get(c) ?? 0})`).join(', ');
  // An older pdftotext drops one glyph beside an overline. A lost font or a cut page loses thousands of characters, so 20 is the limit.
  if (miscount > 20) faults.push(`the PDF text and his page count these characters differently: ${named}`);
  say(`the text of the ten PDFs (pdftotext, footers cropped) has the same characters as his page plus list numbers and the marks of the slices: ${miscount} of ${expectedPdf.length} characters counted differently, limit 20${miscount ? ` (${named})` : ''}`);

  if (tourFile && existsSync('dist/tour/index.html')) {
    const t = tourExpected($n, (groups) => compact($n.text(groups.flat()), false));
    const g = tally(restOf.get(tourFile)), w = tally(t.text + markText(tourFile));
    const diff = [...new Set([...g.keys(), ...w.keys()])].filter((c) => g.get(c) !== w.get(c));
    const mis = diff.reduce((n, c) => n + Math.abs((g.get(c) ?? 0) - (w.get(c) ?? 0)), 0);
    const nm = diff.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (PDF ${g.get(c) ?? 0}, page ${w.get(c) ?? 0})`).join(', ');
    if (mis > 20) faults.push(`the text of the guided tour PDF and the tour sections of his page count these characters differently: ${nm}`);
    say(`the text of the guided tour PDF has the same characters as its sections of his page plus list numbers and marks: ${mis} of ${t.text.length} characters counted differently, limit 20${mis ? ` (${nm})` : ''}`);
  }

  if (whole9 && partFiles.length) {
    const partsAll = partFiles.map((f) => restOf.get(f)).join('');
    // The parts have marks that the whole volume does not have, so each side gets the marks of the other.
    const g = tally(partsAll + markText(whole9)), w = tally(restOf.get(whole9) + partFiles.map(markText).join(''));
    const diff = [...new Set([...g.keys(), ...w.keys()])].filter((c) => g.get(c) !== w.get(c));
    const mis = diff.reduce((n, c) => n + Math.abs((g.get(c) ?? 0) - (w.get(c) ?? 0)), 0);
    const nm = diff.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (parts ${g.get(c) ?? 0}, volume ${w.get(c) ?? 0})`).join(', ');
    if (mis > 20) faults.push(`the text of the appendix PDFs and of the volume 9 PDF count these characters differently: ${nm}`);
    say(`the text of the ${partFiles.length} appendix PDFs together has the same characters as the volume 9 PDF after the covers (marks counted on both sides): ${mis} of ${restOf.get(whole9).length} characters counted differently, limit 20${mis ? ` (${nm})` : ''}`);
  }
} else skipped.push('notice on page 1 and PDF text against his page (pdftotext is not installed)');

if (pdfinfo) {
  for (const f of [...names, ...partFiles, ...(tourFile ? [tourFile] : [])]) {
    const out = run(pdfinfo, [join(S.dir, f)]);
    const pages = Number(out.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0);
    if (pages < 1) faults.push(`${f}: pdfinfo shows ${pages} pages`);
    if (!/^Title:\s+Meditation from Cold Start/m.test(out)) faults.push(`${f}: no title in the file`);
    if (f === TOUR && !/^Title:.*, guided tour(, wider margins)?$/m.test(out)) faults.push(`${f}: the title does not end with “, guided tour”`);
    if (S.wide) {
      if (!/^Title:.*, wider margins$/m.test(out)) faults.push(`${f}: the title does not end with “, wider margins”`);
      const size = out.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
      if (!size || Math.abs(Number(size[1]) - 447.3) > 1 || Math.abs(Number(size[2]) - 596.4) > 1) faults.push(`${f}: page size is ${size ? `${size[1]} x ${size[2]}` : 'not shown'} pt, need 447.3 x 596.4`);
    }
  }
  say(S.wide ? 'pdfinfo: pages, title and page size 447.3 x 596.4 pt' : 'pdfinfo: pages and title');
} else skipped.push('pdfinfo (not installed)');

if (S.wide) {
  if (pdffonts && tourFile) {
    if (!/EBGaramond/.test(run(pdffonts, [join(S.dir, tourFile)]))) faults.push(`${tourFile}: no font with EBGaramond in its name`);
    say('pdffonts: a font named EBGaramond in the guided tour file');
  } else skipped.push('pdffonts (not installed)');
}

const list = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : null;
const entryOf = (e) => (S.wide ? { file: e.wide?.file.replace(/^wide-margins\//, ''), bytes: e.wide?.bytes } : e);
if (!list || list.length !== 11 + partFiles.length || list.filter((e) => !e.part && !e.tour).length !== 10 || list.filter((e) => e.tour).length !== 1 || list.find((e) => e.tour)?.file !== baseName(TOUR) || list.find((e) => e.tour)?.volume !== undefined) faults.push(`src/generated/pdfs.json does not list ten files, the guided tour and ${partFiles.length} parts`);
else for (const e of list) {
  const { file, bytes: size } = entryOf(e);
  if (!file || !bytes.has(file) || bytes.get(file).length !== size) faults.push(`pdfs.json: ${S.wide ? 'the wide entry of ' : ''}${e.file} does not match the file`);
}
if (list && !S.wide) {
  const ps = list.filter((e) => e.part).sort((a, b) => a.part - b.part);
  if (ps.some((e, i) => e.part !== i + 1 || e.of !== partFiles.length || e.volume !== 9 || !e.section)) faults.push('pdfs.json: the parts are not numbered 1 to N with of, volume 9 and section');
}
say('pdfs.json matches the files, lists the guided tour, and its parts are numbered');

// The zip for "Download all" holds every PDF once, with the same bytes. unzip reads it, not the script that wrote it.
const ZIP = S.wide ? 'meditationbook-pdfs-wide-margins' : 'meditationbook-pdfs';
const unzip = have('unzip');
if (!existsSync(join(S.dir, `${ZIP}.zip`))) faults.push(`${ZIP}.zip is missing. npm run pdf makes it after the last PDF`);
else if (unzip) {
  const z = join(S.dir, `${ZIP}.zip`);
  const nameIn = (f) => `${ZIP}/${isPart(f) ? 'volume-9-by-appendix/' : ''}${f}`;
  const inZip = run(unzip, ['-Z1', z]).trim().split('\n').sort();
  if (inZip.join('\n') !== files.map(nameIn).sort().join('\n')) faults.push(`${ZIP}.zip does not hold exactly the ${files.length} PDFs of ${S.dir}: it has ${inZip.length} files. Make the zip after the last PDF (scripts/make-zip.mjs)`);
  else for (const f of files) if (!execFileSync(unzip, ['-p', z, nameIn(f)], { maxBuffer: 1 << 28 }).equals(bytes.get(f))) faults.push(`${ZIP}.zip: ${f} does not have the bytes of the file`);
  say(`${ZIP}.zip holds the ${files.length} PDFs, each with the bytes of its file (unzip)`);
} else skipped.push('the zip against the files (unzip is not installed)');

};

checkSet({ dir: PDF, wide: false });
if (existsSync(WIDE)) checkSet({ dir: WIDE, wide: true });
else faults.push(`${WIDE} is missing: the second set was not made`);

// Per-section A4 PDFs for every readable section outside volume 9 (volume 9's appendixes are checked as partFiles above).
const SEC = join(PDF, 's');
const SEC_LIST = 'src/generated/section-pdfs.json';
const readableOf = (ns) => ns.flatMap((n) => [...(n.isContainer ? [] : [n]), ...readableOf(n.children)]);
const expectedSecFiles = bookJson.volumes.filter((v) => v.number !== 9).flatMap((v) => readableOf(v.items).map((s) => `${s.id}.pdf`)).sort();
if (!existsSync(SEC)) faults.push(`${SEC} is missing: per-section PDFs were not made`);
else {
  const secFiles = readdirSync(SEC).filter((f) => f.endsWith('.pdf')).sort();
  if (secFiles.join('\n') !== expectedSecFiles.join('\n')) faults.push(`${SEC} has ${secFiles.length} PDFs, expected ${expectedSecFiles.length} (one for each readable section outside volume 9)`);
  const secList = existsSync(SEC_LIST) ? JSON.parse(readFileSync(SEC_LIST, 'utf8')) : null;
  if (!secList || secList.length !== expectedSecFiles.length) faults.push(`${SEC_LIST} does not list ${expectedSecFiles.length} section PDFs`);
  const byFile = new Map((secList ?? []).map((e) => [e.file, e]));
  for (const f of secFiles) {
    const buf = readFileSync(join(SEC, f));
    if (buf.subarray(0, 4).toString('latin1') !== '%PDF') faults.push(`s/${f}: does not start with %PDF`);
    const text = buf.toString('latin1');
    if (/paypal/i.test(donate.reduce((t, h) => t.replaceAll(`/URI (${h})`, ''), text))) faults.push(`s/${f}: contains "paypal" outside the donation link of the title page`);
    for (const h of donate) if (!text.includes(`/URI (${h})`)) faults.push(`s/${f}: no link to ${h} in the file`);
    if (/googletagmanager/i.test(text)) faults.push(`s/${f}: contains "googletagmanager"`);
    if (!/\/Type\s*\/Outlines\b/.test(text)) faults.push(`s/${f}: no outline`);
    if (!/\/URI\s*\(https:\/\/meditationbook\.page\/\)/.test(text)) faults.push(`s/${f}: no link to https://meditationbook.page/ in the file`);
    const counts = [...text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2]));
    const pages = counts.length ? Math.max(...counts) : 0;
    if (pages < 1) faults.push(`s/${f}: no pages`);
    const entry = byFile.get(`s/${f}`);
    if (!entry || entry.bytes !== buf.length || entry.pages !== pages || entry.section !== f.slice(0, -4)) faults.push(`${SEC_LIST}: entry for s/${f} does not match the file`);
  }
  ran.push(`${secFiles.length} section PDFs in ${SEC}: %PDF header, no paypal or googletagmanager, outline, link to original, matches ${SEC_LIST}`);
  if (pdftotext) {
    for (const f of secFiles) {
      const first = run(pdftotext, ['-f', '1', '-l', '1', join(SEC, f), '-']);
      if (!/unofficial, non-commercial copy of Mark.s book/.test(first.replace(/\s+/g, ' '))) faults.push(`s/${f}: the notice is not on page 1`);
      if (!first.replace(/\s+/g, '').includes('PleaseconsiderdonatingtoMark:patreon.com/meditationstufforPayPal.')) faults.push(`s/${f}: the donation line is not on page 1`);
      if (!/meditationbook\.page/.test(first)) faults.push(`s/${f}: the link text meditationbook.page is not on page 1`);
      if (!noticeOrder(compact(first))) faults.push(`s/${f}: page 1 does not hold the version, then “This copy comes from meditationbookdotpage.beauty.”, then the rights line`);
      if (!readFileSync(join(SEC, f)).includes(`/URI (${SITE})`)) faults.push(`s/${f}: no link to ${SITE} in the file`);
      if (/^\s*Contents\s*$/m.test(run(pdftotext, ['-f', '2', '-l', '2', join(SEC, f), '-']).split('\n').find((l) => l.trim()) ?? '')) faults.push(`s/${f}: page 2 starts with “Contents”, a section PDF has no contents page`);
    }
    ran.push(`notice (with the source sentence before the rights line, and its link), donation line and link text on page 1 in all ${secFiles.length} section PDFs (pdftotext)`);
  } else skipped.push('section PDFs page 1 notice (pdftotext is not installed)');
}

console.log(`check:pdf proofs that ran:\n  - ${ran.join('\n  - ')}`);
if (skipped.length) console.log(`check:pdf proofs that did not run:\n  - ${skipped.join('\n  - ')}`);
if (faults.length) {
  console.error(`\ncheck:pdf FAILED:\n  - ${faults.join('\n  - ')}`);
  process.exit(1);
}
console.log('check:pdf passed.');
