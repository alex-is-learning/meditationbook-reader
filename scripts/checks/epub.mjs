// Second opinion on the EPUBs. It reads public/epub, src/generated and his own page, and imports nothing from the build.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import * as cheerio from 'cheerio';
import { compact, contentsRule, donateOf, fragmentOf, idsOfSlice, lineOfId, linkRule, shownPage, tourExpected, wantedLink } from './lib.mjs';

const EPUB = 'public/epub';
const PDF = 'public/pdf';
const SLICES = 'src/generated/pdf-slices';
const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const BOOK = 'Meditation from Cold Start to Complete Mastery';
const SITE = 'https://meditationbookdotpage.beauty/';
const WHOLE = 'meditationbook-whole-book.epub';
const TOUR = 'meditationbook-guided-tour.epub';
const ZIP = 'meditationbook-epubs';
const faults = [];
const ran = [];
const skipped = [];

if (!existsSync(EPUB)) {
  console.log('check:epub: no public/epub folder. Run npm run pdf first. Nothing checked.');
  process.exit(1);
}

const raw = readFileSync(join(UP, 'index.html'), 'utf8');
const $ = shownPage(raw);
const donate = donateOf(raw);
if (donate.length !== 2) faults.push(`his page has ${donate.length} donation addresses, need his Patreon link and his PayPal button`);
const bookJson = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
const fixedCount = existsSync('src/generated/corrections.json') ? JSON.parse(readFileSync('src/generated/corrections.json', 'utf8')).typos ?? 0 : 0;
const volumesJson = JSON.parse(readFileSync('src/config/volumes.json', 'utf8'));
const expectedLines = contentsRule(bookJson, volumesJson);
const rule = linkRule($, bookJson, volumesJson);
faults.push(...rule.faults);
const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const loadSlice = (name) => cheerio.load(readFileSync(join(SLICES, name), 'utf8'));
const bodyLinks = (doc) => doc('a').toArray().filter((a) => !doc(a).closest('.pdf-front, .pdf-contents').length);

// The 25 files that have a PDF, then the whole book.
const isPart = (f) => /^meditationbook-9-\d\d-/.test(f);
const pdfNames = readdirSync(PDF).filter((f) => f.endsWith('.pdf')).map((f) => f.replace(/pdf$/, 'epub'));
const ten = pdfNames.filter((f) => !isPart(f) && f !== TOUR).sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
const parts = pdfNames.filter(isPart).sort();
const order = [WHOLE, TOUR, ...ten, ...parts];
if (ten.length !== 10 || parts.length !== 14 || !pdfNames.includes(TOUR)) faults.push(`${PDF} gives ${ten.length} volume files and ${parts.length} parts, need 10, 14 and the guided tour`);
const onDisk = readdirSync(EPUB).sort();
const wantDisk = [...order, `${ZIP}.zip`].sort();
if (onDisk.join('\n') !== wantDisk.join('\n')) faults.push(`${EPUB} holds ${onDisk.length} files, need the ${order.length} EPUBs and ${ZIP}.zip; missing: ${wantDisk.filter((f) => !onDisk.includes(f)).join(' ') || 'none'}; extra: ${onDisk.filter((f) => !wantDisk.includes(f)).join(' ') || 'none'}`);

// His links for each file: the ten files are his page in order, and the parts are volume 9 in order.
const pageLinks = $('body a').toArray();
const linksOf = new Map([[WHOLE, pageLinks]]);
const runs = (list, links, what) => {
  let at = 0;
  for (const f of list) { const n = bodyLinks(loadSlice(f.replace(/epub$/, 'html'))).length; linksOf.set(f, links.slice(at, at + n)); at += n; }
  if (at !== links.length) faults.push(`the slices of ${what} hold ${at} links, his page has ${links.length} there`);
};
runs(ten, pageLinks, 'the ten files');
const vol9 = ten.find((f) => f.split('-')[1] === '9');
if (vol9) runs(parts, pageLinks.slice(pageLinks.length - linksOf.get(vol9).length), 'the appendix parts');
const tour = tourExpected($, bookJson, faults, (groups) => groups.flat());
if (tour) linksOf.set(TOUR, tour.text.flatMap((n) => $(n).find('a').addBack('a').toArray()));
else skipped.push('links of the guided tour (dist/tour/index.html is missing: run npm run build)');

// A link of his that is not a # link may be written in full and percent-encoded, as XHTML needs; it must go to the same address.
const address = (href) => {
  if (href === undefined) return href;
  try { return decodeURIComponent(new URL(href, 'https://meditationbook.page/').href); } catch { return href; }
};
const tally = [0, 0, 0, 0, 0];
let lineCount = 0;
const titleOfSlice = new Map();

const checkEpub = (f, dir, names) => {
  const bad = [];
  const fail = (m) => bad.push(m);
  const whole = f === WHOLE;
  const slice = whole ? null : loadSlice(f.replace(/epub$/, 'html'));
  const front = slice ?? loadSlice(ten[0].replace(/epub$/, 'html'));
  const have = new Set(names);
  const read = (n) => (have.has(n) ? readFileSync(join(dir, n), 'utf8') : '');
  const xml = (n) => cheerio.load(read(n), { xml: true });

  const head = readFileSync(join(EPUB, f)).subarray(0, 80);
  const nameLength = head.readUInt16LE(26), extra = head.readUInt16LE(28);
  if (head.toString('latin1', 30, 30 + nameLength) !== 'mimetype' || head.readUInt16LE(8) !== 0 || extra !== 0) fail('the first entry is not a stored mimetype with no extra field');
  if (read('mimetype') !== 'application/epub+zip') fail('mimetype does not hold exactly application/epub+zip');
  for (const n of ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/toc.ncx', 'OEBPS/style.css', 'OEBPS/cover.png', 'OEBPS/cover.xhtml', 'OEBPS/title.xhtml', 'OEBPS/c0001.xhtml']) if (!have.has(n)) fail(`no ${n}`);
  if (xml('META-INF/container.xml')('rootfile').attr('full-path') !== 'OEBPS/content.opf') fail('container.xml does not point to OEBPS/content.opf');
  if (have.has('OEBPS/cover.png')) {
    const png = readFileSync(join(dir, 'OEBPS/cover.png'));
    if (png.toString('latin1', 1, 4) !== 'PNG' || png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 1920) fail('cover.png is not a 1200 by 1920 PNG');
  }

  const opf = xml('OEBPS/content.opf');
  const items = new Map(opf('manifest > item').toArray().map((e) => [e.attribs.id, posix.join('OEBPS', e.attribs.href)]));
  const listed = [...items.values()].sort();
  const inZip = names.filter((n) => !['mimetype', 'META-INF/container.xml', 'OEBPS/content.opf'].includes(n) && !n.endsWith('/')).sort();
  for (const n of inZip.filter((x) => !listed.includes(x))) fail(`${n} is in the zip and not in the manifest`);
  for (const n of listed.filter((x) => !inZip.includes(x))) fail(`${n} is in the manifest and not in the zip`);
  const chapters = names.filter((n) => /^OEBPS\/c\d{4}\.xhtml$/.test(n)).sort();
  chapters.forEach((n, i) => { if (n !== `OEBPS/c${String(i + 1).padStart(4, '0')}.xhtml`) fail(`chapter ${i + 1} is named ${n}`); });
  const spine = opf('spine > itemref').toArray().map((e) => items.get(e.attribs.idref));
  const wantSpine = ['OEBPS/cover.xhtml', 'OEBPS/title.xhtml', 'OEBPS/nav.xhtml', ...chapters];
  const off = wantSpine.findIndex((n, i) => spine[i] !== n);
  if (off >= 0 || spine.length !== wantSpine.length) fail(`the spine is not cover, title, nav, then the ${chapters.length} chapters in order (first difference at ${off}: ${spine[off]})`);

  const meta = (n) => opf('metadata').children().toArray().filter((e) => e.name === n).map((e) => opf(e).text());
  const title = whole ? BOOK : slice('title').text();
  titleOfSlice.set(f, title);
  if (meta('dc:title')[0] !== title) fail(`dc:title is “${meta('dc:title')[0]}”, need “${title}”`);
  if (meta('dc:creator')[0] !== '“meditationstuff” and collaborators') fail('dc:creator is wrong');
  if (meta('dc:language')[0] !== 'en') fail('dc:language is not en');
  if (!meta('dc:identifier')[0]) fail('no dc:identifier');
  if (meta('dc:source')[0] !== 'https://meditationbook.page/') fail('dc:source is not https://meditationbook.page/');
  if (!opf('meta[property="dcterms:modified"]').text()) fail('no dcterms:modified');

  const tp = xml('OEBPS/title.xhtml');
  const kids = tp('body').children().toArray();
  if (kids.map((e) => `${e.name}.${e.attribs.class}`).join(' ') !== 'p.name p.by p.part p.give p.notice' || compact(tp('body').text()) !== compact(kids.map((e) => tp(e).text()).join(''))) fail('the title page does not hold exactly p.name, p.by, p.part, p.give and p.notice');
  const sameText = (cls, want) => { if (squash(tp(`p.${cls}`).text()) !== squash(want)) fail(`title page p.${cls} reads “${squash(tp(`p.${cls}`).text()).slice(0, 200)}”, need “${squash(want).slice(0, 200)}”`); };
  sameText('name', BOOK);
  sameText('by', 'by “meditationstuff” and collaborators');
  sameText('part', whole ? 'The whole book' : slice('.pdf-front .part').text());
  sameText('give', 'Please consider donating to Mark: patreon.com/meditationstuff or PayPal.');
  const hrefs = (doc, sel) => doc(`${sel} a`).toArray().map((a) => a.attribs.href);
  if (hrefs(tp, 'p.give').join(' ') !== donate.join(' ')) fail('the donation links are not the two addresses of his page');
  sameText('notice', front('.pdf-front .notice').text().replace('this PDF', 'this EPUB'));
  const links = hrefs(tp, 'p.notice');
  if (links.join(' ') !== hrefs(front, '.pdf-front .notice').join(' ') || links[0] !== 'https://meditationbook.page/' || !/\/commit\/[0-9a-f]{40}$/.test(links[1] ?? '') || links[2] !== SITE) fail(`the notice links are ${links.join(' ')}`);
  if (!/This is an unofficial.*this EPUB\. Copied from version [0-9a-f]{7,}, [^.]+\. (?:Across the whole book, this edition fixes [\d,]+ typos? that (?:is|are) still in the original \(misspellings, doubled words, missed or wrong words\)\. Mark hasn’t checked the fixes\. )?This copy comes from meditationbookdotpage\.beauty\. All rights in the text belong to “meditationstuff” and collaborators\.$/.test(squash(tp('p.notice').text()))) fail('the notice does not have the version, the source sentence and the rights line in that order');
  const fixedSaid = squash(tp('p.notice').text()).match(/this edition fixes ([\d,]+) typo/)?.[1] ?? '0';
  if (fixedSaid !== fixedCount.toLocaleString('en-GB')) fail(`the notice says ${fixedSaid} typos, the build corrected ${fixedCount}`);

  for (const n of names.filter((x) => !x.endsWith('.png') && !x.endsWith('/'))) {
    let t = read(n);
    if (n === 'OEBPS/title.xhtml') t = t.replace(/<a href="https:\/\/www\.paypal\.com\/donate[^"]*">PayPal<\/a>/, '');
    for (const re of [/paypal/i, /googletagmanager/i, /<script/i, /<form/i]) if (re.test(t)) fail(`${n} holds ${re.source}`);
  }

  // Chapters, in the order of the spine.
  const docs = spine.filter((n) => /\/c\d{4}\.xhtml$/.test(n ?? '')).map((n) => ({ name: posix.basename(n), doc: xml(n) }));
  const where = new Map();
  const seen = new Map();
  for (const n of names.filter((x) => x.endsWith('.xhtml'))) {
    const d = xml(n);
    d('[id]').each((_, e) => {
      seen.set(e.attribs.id, (seen.get(e.attribs.id) ?? 0) + 1);
      if (!where.has(e.attribs.id)) where.set(e.attribs.id, posix.basename(n));
    });
    if (!/\/c\d{4}\.xhtml$/.test(n) && d('[data-site]').length) fail(`${n} has a data-site element`);
  }
  const twice = [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  if (twice.length) fail(`${twice.length} ids are in the EPUB twice or more: ${twice.slice(0, 5).join(' ')}`);

  const got = docs.map(({ doc }) => { const body = doc('body').clone(); body.find('[data-site]').remove(); return compact(body.text()); }).join('');
  let want;
  if (whole) want = compact($('body').text());
  else { const c = slice.root().clone(); c.find('.pdf-front, .pdf-contents, head').remove(); want = compact(c.find('body').text()); }
  if (got !== want) {
    let i = 0;
    while (got[i] === want[i]) i++;
    fail(`the words of the chapters differ from his page at character ${i} of ${want.length}: EPUB “${got.slice(i, i + 60)}” page “${want.slice(i, i + 60)}”`);
  }

  // The contents.
  const rows = whole ? expectedLines($, { flat: false, sectionsOnly: true }) : expectedLines(slice, { flat: f === TOUR, sectionsOnly: f.startsWith('meditationbook-9-appendixes') });
  const titles = whole ? null : slice('.pdf-contents > a').toArray().map((a) => slice(a).find('.t').text());
  const nav = xml('OEBPS/nav.xhtml');
  const toc = nav('nav').filter((_, e) => e.attribs['epub:type'] === 'toc');
  if (!nav('h1, h2').toArray().some((e) => squash(nav(e).text()) === 'Contents')) fail('nav.xhtml has no heading “Contents”');
  const as = toc.find('a').toArray();
  const count = rows.length || 1;
  if (toc.length !== 1 || as.length !== count) fail(`nav.xhtml has ${as.length} lines, need ${count}`);
  lineCount += as.length;
  const byName = new Map(docs.map((d, i) => [d.name, { ...d, i }]));
  let last = -1;
  const headings = docs.flatMap(({ name, doc }) => doc('h1, h2, h3, h4, h5, h6').toArray().map((h) => `${name}#${h.attribs.id}`));
  as.forEach((a, i) => {
    const line = `contents line ${i + 1} (“${squash(nav(a).text()).slice(0, 40)}”)`;
    if (a.attribs.id !== `toc-${i + 1}`) fail(`${line} has id “${a.attribs.id}”`);
    const [file, id] = (a.attribs.href ?? '').split('#');
    if (!rows.length) {
      if (file !== 'c0001.xhtml' || (id && where.get(id) !== 'c0001.xhtml')) fail(`${line} points to “${a.attribs.href}”, not to the start of the first chapter`);
      const short = title.replace(/^.*?, (?:volume 9, part \d+: |volume \d+: |(?=guided tour))/, '');
      if (![title, short].map((x) => x.toLowerCase()).includes(squash(nav(a).text()).toLowerCase())) fail(`${line} is not the title of the file (“${short}”)`);
      return;
    }
    const r = rows[i];
    if (!r) return;
    const d = byName.get(file)?.doc;
    const h = d?.(`[id="${id}"]`);
    if (!h || h.length !== 1 || !/^h[1-6]$/.test(h[0].name)) { fail(`${line} points to “${a.attribs.href}”, which is not one heading`); return; }
    const c = h.clone();
    c.find('[data-site]').remove();
    const headingTitle = squash(c.text()).replace(/\s*:$/, '');
    if (compact(headingTitle) !== compact(r.title)) fail(`${line} points to the heading “${headingTitle.slice(0, 50)}”, need “${r.title.slice(0, 50)}”`);
    const wantTitle = titles ? titles[i] : r.title;
    if (squash(nav(a).text()) !== squash(wantTitle ?? '')) fail(`${line}: need the title “${wantTitle}”`);
    const pos = headings.indexOf(`${file}#${id}`);
    if (pos <= last) fail(`${line} is not after the line before it in the book`);
    last = pos;
  });
  const ncx = xml('OEBPS/toc.ncx');
  const targets = ncx('navPoint > content').toArray().map((e) => e.attribs.src);
  if (targets.length !== count) fail(`toc.ncx has ${targets.length} lines, need ${count}`);
  for (const t of targets) {
    const [file, id] = t.split('#');
    if (!have.has(`OEBPS/${file}`) || (id && !xml(`OEBPS/${file}`)(`[id="${id}"]`).length)) { fail(`toc.ncx target “${t}” does not exist`); break; }
  }

  // Links, by rule B.
  const his = linksOf.get(f);
  const marks = new Set();
  const linkBad = [];
  if (his) {
    const all = docs.flatMap(({ name, doc }) => doc('a').toArray().map((a) => ({ name, a })));
    if (all.length !== his.length) linkBad.push(`${all.length} links in the chapters, his page has ${his.length} there`);
    const idsInFile = whole ? rule.ids : idsOfSlice(slice, rule);
    const lines = whole ? new Map() : lineOfId(slice, rows);
    // No link leaves the file for an id that the file holds, however he wrote the address (he wrote about 30 as full addresses).
    for (const { name, a } of all) {
      const h = a.attribs.href ?? '';
      if (h.startsWith('https://meditationbook.page/#') && idsInFile.has(fragmentOf(h.slice('https://meditationbook.page/'.length)))) linkBad.push(`a link in ${name} opens “${h}”, and this file holds that id`);
    }
    all.slice(0, his.length).forEach(({ name, a }, i) => {
      if (all.length !== his.length) return;
      const w = wantedLink(rule, his[i].attribs.href, idsInFile, lines);
      const href = a.attribs.href;
      const at = `link ${i + 1} in ${name}`;
      tally[w.kind]++;
      if (w.kind === 1) {
        const [file, frag] = (href ?? '').split('#');
        const target = file || name;
        if (frag === undefined || fragmentOf(`#${frag}`) !== w.id || !byName.has(target) || seen.get(w.id) !== 1 || where.get(w.id) !== target) linkBad.push(`${at} is “${href}”, need the one element with id ${w.id} (it is in ${where.get(w.id)})`);
      } else if (w.kind === 2) {
        if (href !== `nav.xhtml#toc-${w.line}`) linkBad.push(`${at} is “${href}”, need nav.xhtml#toc-${w.line}`);
      // A wrong address of his (kind 4) can hold a second “#”, which XHTML needs percent-encoded: the same address passes.
      } else if (w.kind === 0 || w.kind === 4 ? address(href) !== address(w.href) : href !== w.href) linkBad.push(`${at} (kind ${w.kind}) is “${href}”, need “${w.href}”`);
      if (w.kind === 3) {
        const next = a.next?.type === 'tag' && a.next.name === 'span' && a.next.attribs.class === 'out' && a.next.attribs['data-site'] === '' ? a.next : null;
        const text = next && next.children.map((c) => c.data ?? '').join('');
        if (!next) linkBad.push(`${at} to ${w.id} has no span.out directly after it (need ${w.label})`);
        else {
          marks.add(next);
          if (text !== `\u00a0→\u00a0${w.label}`) linkBad.push(`${at} to ${w.id} is marked “${text}”, need “\u00a0→\u00a0${w.label}”`);
        }
      }
    });
    // Without matched links the marks cannot be told apart, and the fault above already stands.
    if (all.length === his.length) {
      let stray = 0;
      for (const { doc } of docs) doc('[data-site]').each((_, e) => { if (!marks.has(e)) stray++; });
      if (stray) linkBad.push(`${stray} data-site elements stand where no mark belongs`);
    }
  }
  bad.push(...linkBad.slice(0, 5));
  if (linkBad.length > 5) bad.push(`${linkBad.length - 5} more link faults`);
  for (const b of bad) faults.push(`${f}: ${b}`);
};

const unzip = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'epubcheck-'));
  execFileSync('unzip', ['-q', file, '-d', dir]);
  return { dir, names: execFileSync('unzip', ['-Z1', file], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n') };
};
const present = order.filter((f) => onDisk.includes(f));
for (const f of present) {
  let z;
  try {
    z = unzip(join(EPUB, f));
    checkEpub(f, z.dir, z.names);
  } catch (e) {
    faults.push(`${f}: cannot be read (${e.message.split('\n')[0]})`);
  } finally {
    if (z) rmSync(z.dir, { recursive: true, force: true });
  }
}
ran.push(`${present.length} EPUBs: stored mimetype first, container, cover 1200 by 1920, manifest equals the zip, spine order, metadata and titles, the title page, no paypal but the donation link, no googletagmanager, script or form, no id twice`);
ran.push('the words of the chapters, without data-site elements, equal the words of the file’s part of his page, character for character');
ran.push(`${lineCount} contents lines in nav.xhtml: count, order, titles and target headings; toc.ncx has as many and its targets exist`);
ran.push(`links by rule B, matched to his page by order: ${tally[1]} stay in their EPUB, ${tally[2]} go to a contents line, ${tally[3]} go to meditationbook.page with a mark, ${tally[4]} go there without a mark, ${tally[0]} were never a # link; no other data-site element`);

const list = existsSync('src/generated/epubs.json') ? JSON.parse(readFileSync('src/generated/epubs.json', 'utf8')) : [];
const pdfList = JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8'));
if (list.map((e) => e.file).join('\n') !== order.join('\n')) faults.push(`src/generated/epubs.json does not list the whole book, the tour, the front matter, volumes 1 to 9 and parts 1 to 14 in that order (${list.length} entries)`);
for (const e of list) {
  if (!e.title || !onDisk.includes(e.file) || readFileSync(join(EPUB, e.file)).length !== e.bytes) faults.push(`epubs.json: the entry for ${e.file} has no title or does not match the file`);
  const p = pdfList.find((x) => x.file === e.file.replace(/epub$/, 'pdf'));
  const fields = ['book', 'tour', 'volume', 'part', 'of', 'section'];
  const want = e.file === WHOLE ? { book: true } : p;
  if (want && fields.some((k) => e[k] !== want[k])) faults.push(`epubs.json: ${e.file} has ${JSON.stringify(Object.fromEntries(fields.filter((k) => k in e).map((k) => [k, e[k]])))}, need ${JSON.stringify(Object.fromEntries(fields.filter((k) => k in want).map((k) => [k, want[k]])))}`);
}
ran.push('epubs.json: order, sizes and fields');

const zip = join(EPUB, `${ZIP}.zip`);
if (existsSync(zip)) {
  const nameIn = (f) => `${ZIP}/${isPart(f) ? 'volume-9-by-appendix/' : ''}${f}`;
  const inZip = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();
  if (inZip.join('\n') !== present.map(nameIn).sort().join('\n')) faults.push(`${ZIP}.zip does not hold exactly the ${present.length} EPUBs in their folders (it has ${inZip.length} entries)`);
  else for (const f of present) if (!execFileSync('unzip', ['-p', zip, nameIn(f)], { maxBuffer: 1 << 28 }).equals(readFileSync(join(EPUB, f)))) faults.push(`${ZIP}.zip: ${f} does not have the bytes of the file`);
  ran.push(`${ZIP}.zip holds the ${present.length} EPUBs, each with the bytes of its file`);
}

const validator = process.env.EPUBCHECK ?? (process.env.PATH ?? '').split(':').map((d) => join(d, 'epubcheck')).find(existsSync);
if (validator) {
  const warnings = new Map();
  for (const f of present) {
    const r = spawnSync(validator, [join(EPUB, f)], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const out = `${r.stdout}\n${r.stderr}`;
    const errors = out.split('\n').filter((l) => /^(FATAL|ERROR)\b/.test(l));
    if (errors.length) faults.push(`${f}: EPUBCheck gives ${errors.length} errors, first: ${errors[0].slice(0, 300)}`);
    else if (r.status !== 0) faults.push(`${f}: EPUBCheck did not pass: ${(r.error?.message ?? out).slice(0, 300)}`);
    for (const m of out.matchAll(/^WARNING\(([\w-]+)\)/gm)) warnings.set(m[1], (warnings.get(m[1]) ?? 0) + 1);
  }
  ran.push(`EPUBCheck on ${present.length} files: no fatal or error faults beyond the ones named; warnings by kind: ${[...warnings].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
} else skipped.push('EPUBCheck (no epubcheck command on the PATH and no EPUBCHECK)');

console.log(`check:epub proofs that ran:\n  - ${ran.join('\n  - ')}`);
if (skipped.length) console.log(`check:epub proofs that did not run:\n  - ${skipped.join('\n  - ')}`);
if (faults.length) {
  console.error(`\ncheck:epub FAILED:\n  - ${faults.join('\n  - ')}`);
  process.exit(1);
}
console.log('check:epub passed.');
