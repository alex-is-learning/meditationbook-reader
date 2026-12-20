// Second opinion on the PDFs. It reads public/pdf, src/generated/pdf-slices and his own page, and imports nothing from the render script.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';
import { donateOf } from './lib.mjs';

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
const cut = raw.indexOf('<h1');
const known = new Set('a span br center em strong b i u s sub sup small p div blockquote ul ol li hr code pre table thead tbody tr th td h1 h2 h3 h4 h5 h6'.split(' '));
const shown = raw.slice(0, cut) + raw.slice(cut).replace(/<(\/?)([a-zA-Z][\w-]*)(?!\w*:)/g, (m, _s, tag) => (known.has(tag.toLowerCase()) ? m : '&lt;' + m.slice(1)));
const $ = cheerio.load(shown);
$('body script, body noscript, body #darkmode, body .paypal-button').remove();
const expected = compact($('body').text());
// The title page of each PDF asks for a donation to Mark. The two addresses are read here from his own page.
const donate = donateOf(raw);
if (donate.length !== 2) faults.push(`his page has ${donate.length} donation addresses, need his Patreon link and his PayPal button`);
const appendixIds = new Set($('[id]').toArray().map((e) => e.attribs.id).filter((id) => /^appendix-\d+-/.test(id)));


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
  s('.pdf-front').remove();
  s('head').remove();
  return compact(s('body').text());
};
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

}

if (pdftotext) {
  const restOf = new Map();
  for (const f of [...names, ...partFiles, ...(tourFile ? [tourFile] : [])]) {
    const first = run(pdftotext, ['-f', '1', '-l', '1', join(S.dir, f), '-']);
    if (!/unofficial, non-commercial copy of Mark.s book/.test(first.replace(/\s+/g, ' '))) faults.push(`${f}: the notice is not on page 1`);
    // A narrow page can break the line at any space or after the slash, so the spaces are left out.
    if (!first.replace(/\s+/g, '').includes('PleaseconsiderdonatingtoMark:patreon.com/meditationstufforPayPal.')) faults.push(`${f}: the donation line is not on page 1`);
    if (f === TOUR && !/Guided tour: Mark.s own picks, in his order/.test(first.replace(/\s+/g, ' '))) faults.push(`${f}: the cover line is not on page 1`);
    if (!/meditationbook\.page/.test(first)) faults.push(`${f}: the link text meditationbook.page is not on page 1`);
    if (!/\/URI\s*\(https:\/\/meditationbook\.page\/\)/.test(bytes.get(f).toString('latin1'))) faults.push(`${f}: no link to https://meditationbook.page/ in the file`);
    // The crop leaves out the footer, which holds the page numbers.
    const text = run(pdftotext, ['-y', '0', '-H', ...(S.wide ? ['568', '-W', '448'] : ['790', '-W', '595']), join(S.dir, f), '-']);
    const afterNotice = text.slice(text.search(/collaborators\.\s/) );
    const rest = afterNotice.slice(afterNotice.indexOf('collaborators.') + 'collaborators.'.length);
    restOf.set(f, compact(rest, false));
  }
  const all = names.map((f) => restOf.get(f)).join('');
  say(`notice, donation line, link text on page 1 and link to the original in each of the ${names.length + partFiles.length + (tourFile ? 1 : 0)} PDFs (pdftotext)`);
  // The numbers of an ordered list are drawn by the browser and show up in the PDF text.
  const $n = cheerio.load(shown);
  $n('body script, body noscript, body #darkmode, body .paypal-button').remove();
  $n('ol').each((_, ol) => { $n(ol).children('li').each((i, li) => { $n(li).prepend(`${Number($n(ol).attr('start') ?? 1) + i}.`); }); });
  const expectedPdf = compact($n('body').text(), false);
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
  say(`the text of the ten PDFs (pdftotext, footers cropped) has the same characters as his page plus list numbers: ${miscount} of ${expectedPdf.length} characters counted differently, limit 20${miscount ? ` (${named})` : ''}`);

  if (tourFile && existsSync('dist/tour/index.html')) {
    const t = tourExpected($n, (groups) => compact($n.text(groups.flat()), false));
    const g = tally(restOf.get(tourFile)), w = tally(t.text);
    const diff = [...new Set([...g.keys(), ...w.keys()])].filter((c) => g.get(c) !== w.get(c));
    const mis = diff.reduce((n, c) => n + Math.abs((g.get(c) ?? 0) - (w.get(c) ?? 0)), 0);
    const nm = diff.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (PDF ${g.get(c) ?? 0}, page ${w.get(c) ?? 0})`).join(', ');
    if (mis > 20) faults.push(`the text of the guided tour PDF and the tour sections of his page count these characters differently: ${nm}`);
    say(`the text of the guided tour PDF has the same characters as its sections of his page plus list numbers: ${mis} of ${t.text.length} characters counted differently, limit 20${mis ? ` (${nm})` : ''}`);
  }

  if (whole9 && partFiles.length) {
    const partsAll = partFiles.map((f) => restOf.get(f)).join('');
    const g = tally(partsAll), w = tally(restOf.get(whole9));
    const diff = [...new Set([...g.keys(), ...w.keys()])].filter((c) => g.get(c) !== w.get(c));
    const mis = diff.reduce((n, c) => n + Math.abs((g.get(c) ?? 0) - (w.get(c) ?? 0)), 0);
    const nm = diff.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (parts ${g.get(c) ?? 0}, volume ${w.get(c) ?? 0})`).join(', ');
    if (mis > 20) faults.push(`the text of the appendix PDFs and of the volume 9 PDF count these characters differently: ${nm}`);
    say(`the text of the ${partFiles.length} appendix PDFs together has the same characters as the volume 9 PDF after the covers: ${mis} of ${restOf.get(whole9).length} characters counted differently, limit 20${mis ? ` (${nm})` : ''}`);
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
const bookJson = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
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
    }
    ran.push(`notice, donation line and link text on page 1 in all ${secFiles.length} section PDFs (pdftotext)`);
  } else skipped.push('section PDFs page 1 notice (pdftotext is not installed)');
}

console.log(`check:pdf proofs that ran:\n  - ${ran.join('\n  - ')}`);
if (skipped.length) console.log(`check:pdf proofs that did not run:\n  - ${skipped.join('\n  - ')}`);
if (faults.length) {
  console.error(`\ncheck:pdf FAILED:\n  - ${faults.join('\n  - ')}`);
  process.exit(1);
}
console.log('check:pdf passed.');
