// Second opinion on the PDFs. It reads public/pdf, src/generated/pdf-slices and his own page, and imports nothing from the render script.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';

const PDF = 'public/pdf';
const SLICES = 'src/generated/pdf-slices';
const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const faults = [];
const ran = [];
const skipped = [];

const have = (cmd) => { for (const dir of [...(process.env.PATH ?? '').split(':'), '/opt/homebrew/bin']) if (existsSync(join(dir, cmd))) return join(dir, cmd); return null; };
const pdftotext = have('pdftotext');
const pdfinfo = have('pdfinfo');
const run = (bin, args) => execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28 });

if (!existsSync(PDF)) {
  console.log('check:pdf: no public/pdf folder. Run npm run pdf first. Nothing checked.');
  process.exit(1);
}
const files = readdirSync(PDF).filter((f) => f.endsWith('.pdf')).sort();
// A part of volume 9 is named meditationbook-9-NN-<slug>.pdf, with NN two digits. The ten others have one number.
const isPart = (f) => /^meditationbook-9-\d\d-/.test(f);
const tenFiles = files.filter((f) => !isPart(f));
const partFiles = files.filter(isPart);
if (tenFiles.length !== 10) faults.push(`${tenFiles.length} PDF files for the front matter and the volumes, need 10`);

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
const appendixIds = new Set($('[id]').toArray().map((e) => e.attribs.id).filter((id) => /^appendix-\d+-/.test(id)));
if (partFiles.length !== appendixIds.size) faults.push(`${partFiles.length} appendix PDFs, but his page has ${appendixIds.size} appendix headings`);
else if (partFiles.length !== 14) faults.push(`${partFiles.length} appendix PDFs, need 14`);
partFiles.forEach((f, i) => { if (Number(f.split('-')[2]) !== i + 1) faults.push(`${f}: part numbers must run 1, 2, 3 in order`); });
ran.push(`ten files, and ${partFiles.length} appendix files (his page has ${appendixIds.size} appendix headings)`);

const sliceOf = (f) => join(SLICES, f.replace(/\.pdf$/, '.html'));
const hasHeadings = (f) => (existsSync(sliceOf(f)) ? cheerio.load(readFileSync(sliceOf(f), 'utf8'))('body h1, body h2, body h3, body h4, body h5, body h6').length > 0 : true);
const bytes = new Map(files.map((f) => [f, readFileSync(join(PDF, f))]));

for (const [f, buf] of bytes) {
  if (buf.subarray(0, 4).toString('latin1') !== '%PDF') faults.push(`${f}: does not start with %PDF`);
  const text = buf.toString('latin1');
  if (/paypal/i.test(text)) faults.push(`${f}: contains "paypal"`);
  if (/googletagmanager/i.test(text)) faults.push(`${f}: contains "googletagmanager"`);
  if (!/\/Type\s*\/Outlines\b/.test(text) && (!isPart(f) || hasHeadings(f))) faults.push(`${f}: no outline`);
  const counts = [...text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2]));
  if (!counts.length || Math.max(...counts) < 1) faults.push(`${f}: no pages`);
}
ran.push('%PDF header, no paypal or googletagmanager, outline, at least one page (read from the bytes)');

const names = tenFiles.sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
const sliceText = (f) => {
  const s = cheerio.load(readFileSync(sliceOf(f), 'utf8'));
  s('.pdf-front').remove();
  s('head').remove();
  return compact(s('body').text());
};
const sliceFiles = existsSync(SLICES) ? names.map(sliceOf) : [];
if (sliceFiles.length === names.length && sliceFiles.every(existsSync)) {
  const all = names.map(sliceText).join('');
  if (all !== expected) {
    let i = 0;
    while (all[i] === expected[i]) i++;
    faults.push(`the ten slices do not hold the same words as his page, first difference at character ${i}: slices “${all.slice(i, i + 50)}” page “${expected.slice(i, i + 50)}”`);
  }
  ran.push(`words of the ten slices equal the words of his page (${expected.length} characters without spaces)`);
} else skipped.push('words of the slices (src/generated/pdf-slices is missing)');

const whole9 = names.find((f) => f.split('-')[1] === '9');
if (whole9 && partFiles.length && existsSync(SLICES) && [whole9, ...partFiles].every((f) => existsSync(sliceOf(f)))) {
  const together = partFiles.map(sliceText).join('');
  const volume = sliceText(whole9);
  if (together !== volume) {
    let i = 0;
    while (together[i] === volume[i]) i++;
    faults.push(`the appendix slices, in order, do not hold the same words as the volume 9 slice, first difference at character ${i}: parts “${together.slice(i, i + 50)}” volume “${volume.slice(i, i + 50)}”`);
  }
  ran.push(`words of the ${partFiles.length} appendix slices, in order, equal the words of the volume 9 slice (${volume.length} characters without spaces)`);
} else skipped.push('words of the appendix slices against the volume 9 slice (slices or files are missing)');

if (pdftotext) {
  const restOf = new Map();
  for (const f of [...names, ...partFiles]) {
    const first = run(pdftotext, ['-f', '1', '-l', '1', join(PDF, f), '-']);
    if (!/unofficial, non-commercial copy of Mark.s book/.test(first.replace(/\s+/g, ' '))) faults.push(`${f}: the notice is not on page 1`);
    if (!/meditationbook\.page/.test(first)) faults.push(`${f}: the link text meditationbook.page is not on page 1`);
    if (!/\/URI\s*\(https:\/\/meditationbook\.page\/\)/.test(bytes.get(f).toString('latin1'))) faults.push(`${f}: no link to https://meditationbook.page/ in the file`);
    // The crop leaves out the footer, which holds the page numbers.
    const text = run(pdftotext, ['-y', '0', '-H', '790', '-W', '595', join(PDF, f), '-']);
    const afterNotice = text.slice(text.search(/collaborators\.\s/) );
    const rest = afterNotice.slice(afterNotice.indexOf('collaborators.') + 'collaborators.'.length);
    restOf.set(f, compact(rest, false));
  }
  const all = names.map((f) => restOf.get(f)).join('');
  ran.push(`notice, link text on page 1 and link to the original in each of the ${names.length + partFiles.length} PDFs (pdftotext)`);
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
  ran.push(`the text of the ten PDFs (pdftotext, footers cropped) has the same characters as his page plus list numbers: ${miscount} of ${expectedPdf.length} characters counted differently, limit 20${miscount ? ` (${named})` : ''}`);

  if (whole9 && partFiles.length) {
    const partsAll = partFiles.map((f) => restOf.get(f)).join('');
    const g = tally(partsAll), w = tally(restOf.get(whole9));
    const diff = [...new Set([...g.keys(), ...w.keys()])].filter((c) => g.get(c) !== w.get(c));
    const mis = diff.reduce((n, c) => n + Math.abs((g.get(c) ?? 0) - (w.get(c) ?? 0)), 0);
    const nm = diff.slice(0, 10).map((c) => `U+${c.codePointAt(0).toString(16)} (parts ${g.get(c) ?? 0}, volume ${w.get(c) ?? 0})`).join(', ');
    if (mis > 20) faults.push(`the text of the appendix PDFs and of the volume 9 PDF count these characters differently: ${nm}`);
    ran.push(`the text of the ${partFiles.length} appendix PDFs together has the same characters as the volume 9 PDF after the covers: ${mis} of ${restOf.get(whole9).length} characters counted differently, limit 20${mis ? ` (${nm})` : ''}`);
  }
} else skipped.push('notice on page 1 and PDF text against his page (pdftotext is not installed)');

if (pdfinfo) {
  for (const f of [...names, ...partFiles]) {
    const out = run(pdfinfo, [join(PDF, f)]);
    const pages = Number(out.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0);
    if (pages < 1) faults.push(`${f}: pdfinfo shows ${pages} pages`);
    if (!/^Title:\s+Meditation from Cold Start/m.test(out)) faults.push(`${f}: no title in the file`);
  }
  ran.push('pdfinfo: pages and title');
} else skipped.push('pdfinfo (not installed)');

const list = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : null;
if (!list || list.length !== 10 + partFiles.length || list.filter((e) => !e.part).length !== 10) faults.push(`src/generated/pdfs.json does not list ten files and ${partFiles.length} parts`);
else for (const e of list) if (!bytes.has(e.file) || bytes.get(e.file).length !== e.bytes) faults.push(`pdfs.json: ${e.file} does not match the file`);
if (list) {
  const ps = list.filter((e) => e.part).sort((a, b) => a.part - b.part);
  if (ps.some((e, i) => e.part !== i + 1 || e.of !== partFiles.length || e.volume !== 9 || !e.section)) faults.push('pdfs.json: the parts are not numbered 1 to N with of, volume 9 and section');
}
ran.push('pdfs.json matches the files, and its parts are numbered');

// The zip for "Download all" holds every PDF once, with the same bytes. unzip reads it, not the script that wrote it.
const ZIP = 'meditationbook-pdfs';
const unzip = have('unzip');
if (!existsSync(join(PDF, `${ZIP}.zip`))) faults.push(`${ZIP}.zip is missing. npm run pdf makes it after the last PDF`);
else if (unzip) {
  const z = join(PDF, `${ZIP}.zip`);
  const nameIn = (f) => `${ZIP}/${isPart(f) ? 'volume-9-by-appendix/' : ''}${f}`;
  const inZip = run(unzip, ['-Z1', z]).trim().split('\n').sort();
  if (inZip.join('\n') !== files.map(nameIn).sort().join('\n')) faults.push(`${ZIP}.zip does not hold exactly the ${files.length} PDFs of ${PDF}: it has ${inZip.length} files. Make the zip after the last PDF (scripts/make-zip.mjs)`);
  else for (const f of files) if (!execFileSync(unzip, ['-p', z, nameIn(f)], { maxBuffer: 1 << 28 }).equals(bytes.get(f))) faults.push(`${ZIP}.zip: ${f} does not have the bytes of the file`);
  ran.push(`${ZIP}.zip holds the ${files.length} PDFs, each with the bytes of its file (unzip)`);
} else skipped.push('the zip against the files (unzip is not installed)');

console.log(`check:pdf proofs that ran:\n  - ${ran.join('\n  - ')}`);
if (skipped.length) console.log(`check:pdf proofs that did not run:\n  - ${skipped.join('\n  - ')}`);
if (faults.length) {
  console.error(`\ncheck:pdf FAILED:\n  - ${faults.join('\n  - ')}`);
  process.exit(1);
}
console.log('check:pdf passed.');
