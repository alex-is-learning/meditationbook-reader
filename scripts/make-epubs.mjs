// Makes the EPUB 3 files from the nodes and cuts that the PDF step writes to src/generated/epub-parts.json.
// Run after scripts/make-pdfs.mjs. Output: public/epub/*.epub and src/generated/epubs.json (both git-ignored).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';
import { launch } from './lib/chrome.mjs';
import { NAME, BY, SITE_NAME, giveHtml, noticeHtml } from './lib/notice.mjs';
import { zipBytes } from './lib/zip.mjs';

const PARTS = 'src/generated/epub-parts.json';
const LIST = 'src/generated/epubs.json';
const DIR = 'public/epub';
const FONT_DIR = 'scripts/pdf-fonts';
const CHAPTER_MAX = 250_000;

rmSync(LIST, { force: true });
rmSync(DIR, { recursive: true, force: true });
if (!existsSync(PARTS)) {
  console.log(`no EPUBs made: ${PARTS} is missing (the PDF step made no PDFs).`);
  process.exit(0);
}

const t0 = Date.now();
const { nodes, idAt, bounds, places, lineTo, files } = JSON.parse(readFileSync(PARTS, 'utf8'));
const { upstream } = JSON.parse(readFileSync('src/generated/book.json', 'utf8'));
const donate = JSON.parse(readFileSync('src/config/donate.json', 'utf8'));
const idMap = new Map(Object.entries(idAt));
const lineMap = new Map(Object.entries(lineTo));

// ---------- XHTML ----------

const xmlSafe = (s) => s.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '');
const esc = (s) => xmlSafe(String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');
const VOID = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'source', 'track', 'wbr']);

// after(element) is what follows an element, for the mark of a link that leaves the file.
function xhtml(node, after) {
  if (node.type === 'text') return esc(node.data);
  if (!node.attribs) return '';
  let { name } = node;
  const attribs = { ...node.attribs };
  // EPUB 3 has no <center> and no name on a link.
  if (name === 'center') { name = 'div'; attribs.class = attribs.class ? `${attribs.class} center` : 'center'; }
  if (name === 'a' && attribs.name !== undefined) { attribs.id ??= attribs.name; delete attribs.name; }
  const at = Object.entries(attribs).filter(([k]) => /^[A-Za-z_][\w.-]*$/.test(k)).map(([k, v]) => ` ${k}="${esc(v).replace(/\n/g, '&#10;').replace(/\t/g, '&#9;')}"`).join('');
  const out = VOID.has(name) ? `<${name}${at}/>` : `<${name}${at}>${node.children.map((c) => xhtml(c, after)).join('')}</${name}>`;
  return out + after(node);
}

const page = (title, body, { bodyAttr = '', ns = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"${ns} xml:lang="en" lang="en">
<head>
<meta charset="UTF-8"/>
<title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body${bodyAttr}>
${body}
</body>
</html>
`;

const STYLE = `body { line-height: 1.4; overflow-wrap: break-word; word-wrap: break-word; }
h1, h2, h3, h4, h5, h6 { line-height: 1.2; margin: 1.2em 0 .6em; page-break-after: avoid; break-after: avoid; }
h1 { font-size: 1.4em; }
h2 { font-size: 1.25em; }
h3 { font-size: 1.12em; }
h4, h5, h6 { font-size: 1em; }
p { margin: .6em 0; }
ul, ol { margin: .6em 0; padding-left: 1.4em; }
li { margin: .2em 0; }
blockquote { margin: .8em 0 .8em .4em; padding-left: .8em; border-left: .15em solid; }
.center { text-align: center; }
.titlepage p { margin: 0 0 .6em; }
.titlepage .name { font-size: 1.7em; font-weight: bold; line-height: 1.15; }
.titlepage .part { font-size: 1.2em; margin-bottom: 1.4em; }
.titlepage .notice { margin-top: 1.6em; padding: .7em .9em; border: .1em solid; font-size: .9em; }
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { max-width: 100%; max-height: 100%; }
nav ol { list-style: none; padding-left: 0; }
nav ol ol { margin: 0; padding-left: 1.2em; }
nav li { margin: .3em 0; }
.out { font-size: .82em; font-style: normal; font-weight: normal; color: #333; text-decoration: none; white-space: nowrap; }
`;

// ---------- Links ----------

// Characters that an address cannot hold, a % that starts no escape, and a second #. His own escapes stay.
const cleanUrl = (u) => u.replace(/%(?![0-9A-Fa-f]{2})/g, '%25').replace(/[\s"<>\\^`{|}[\]]/g, (c) => encodeURIComponent(c)).replace(/(?<=#[^#]*)#/g, '%23');
const inFile = (id) => encodeURI(id).replace(/#/g, '%23');
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const original = (frag) => cleanUrl(`${upstream.canonicalUrl}#${frag}`);
const placeOf = (at) => places.findLast((p) => p.from <= at).label;

// ---------- One file ----------

const chapterName = (k) => `c${String(k + 1).padStart(4, '0')}.xhtml`;

// The node indexes of each chapter: a cut at each range start and each bound, and before a heading in a chapter that is too large.
function chapterIndexes(ranges) {
  const boundSet = new Set(bounds);
  const segments = [];
  for (const [a, b] of ranges) {
    for (let i = a; i < b; i++) {
      if (i === a || boundSet.has(i)) segments.push([]);
      segments.at(-1).push(i);
    }
  }
  const sized = segments.flatMap((seg) => {
    const out = [[]];
    let size = 0;
    let lastHeading = 0;
    for (const i of seg) {
      const chapter = out.at(-1);
      if (/^<h[1-6][\s>]/.test(nodes[i])) lastHeading = chapter.length;
      chapter.push(i);
      size += Buffer.byteLength(nodes[i]);
      if (size > CHAPTER_MAX && lastHeading > 0) {
        out.push(chapter.splice(lastHeading));
        size = out.at(-1).reduce((n, j) => n + Buffer.byteLength(nodes[j]), 0);
        lastHeading = 0;
      }
    }
    return out;
  });
  // A piece of white space only is no chapter of its own.
  const chapters = [];
  let spare = [];
  for (const seg of sized) {
    if (seg.every((i) => !nodes[i].trim())) (chapters.at(-1) ?? spare).push(...seg);
    else { chapters.push([...spare, ...seg]); spare = []; }
  }
  return chapters;
}

const elements = (roots) => {
  const out = [];
  const walk = (n) => { if (n.attribs) { out.push(n); n.children.forEach(walk); } };
  roots.forEach(walk);
  return out;
};

function build(file) {
  const chapters = chapterIndexes(file.ranges).map((indexes, k) => {
    const doms = indexes.map((i) => ({ i, roots: cheerio.load(nodes[i], null, false).root().contents().toArray() }));
    return { name: chapterName(k), doms };
  });
  const chapterOf = new Map();
  const all = [];
  for (const c of chapters) {
    for (const d of c.doms) {
      chapterOf.set(d.i, c.name);
      for (const el of elements(d.roots)) all.push({ el, i: d.i, chapter: c.name });
    }
  }

  // One element for each id: the first one in the node that idAt names, else the first one in the file.
  const keeper = new Map();
  for (const x of all) {
    const { id } = x.el.attribs;
    if (id === undefined) continue;
    const held = keeper.get(id);
    if (!held || (held.i !== idMap.get(id) && x.i === idMap.get(id))) keeper.set(id, x);
  }

  const headings = all.filter((x) => /^h[1-6]$/.test(x.el.name));
  const lineOf = new Map();
  const rows = file.rows.map((r, k) => {
    const h = headings[r.n];
    if (!h) throw new Error(`${file.file}: no heading number ${r.n} for “${r.title}”.`);
    for (const e of elements([h.el])) if (e.attribs.id !== undefined && !lineOf.has(e.attribs.id)) lineOf.set(e.attribs.id, k + 1);
    return { ...r, h };
  });
  for (const x of all) {
    const { id } = x.el.attribs;
    if (id !== undefined && keeper.get(id).el !== x.el) delete x.el.attribs.id;
  }
  for (const r of rows) {
    r.h.el.attribs.id ??= `h-${r.n}`;
    r.href = `${r.h.chapter}#${inFile(r.h.el.attribs.id)}`;
  }

  const kinds = [0, 0, 0, 0];
  const marks = new Map();
  for (const { el, chapter } of all) {
    const href = el.name === 'a' ? el.attribs.href : undefined;
    if (href === undefined) continue;
    if (!href.startsWith('#')) {
      // A relative address has no target inside an EPUB, so it goes to the same address on his site.
      el.attribs.href = cleanUrl(/^[a-z][a-z0-9+.-]*:/i.test(href) ? href : new URL(href, upstream.canonicalUrl).href);
      continue;
    }
    const frag = href.slice(1);
    const id = decode(frag);
    const at = idMap.get(id);
    const target = chapterOf.get(at);
    const line = lineOf.get(lineMap.get(id));
    if (target) {
      el.attribs.href = `${target === chapter ? '' : target}#${inFile(id)}`;
      kinds[0]++;
    } else if (line) {
      el.attribs.href = `nav.xhtml#toc-${line}`;
      kinds[1]++;
    } else {
      el.attribs.href = original(frag);
      if (at === undefined) kinds[3]++;
      else { marks.set(el, placeOf(at)); kinds[2]++; }
    }
  }

  const after = (el) => (marks.has(el) ? `<span class="out" data-site="">&#160;→&#160;${esc(marks.get(el))}</span>` : '');
  return {
    chapters: chapters.map((c) => ({ name: c.name, text: page(file.fullTitle, c.doms.flatMap((d) => d.roots).map((n) => xhtml(n, after)).join('')) })),
    rows,
    kinds,
  };
}

// ---------- Contents, package ----------

// Nested by depth, at most one level deeper at each step.
function tree(lines) {
  const top = [];
  const stack = [];
  for (const line of lines) {
    const level = Math.min(line.depth, stack.length);
    const item = { ...line, children: [] };
    stack.length = level;
    (level ? stack[level - 1].children : top).push(item);
    stack.push(item);
  }
  return top;
}
const navList = (items) => `<ol>\n${items.map((it) => `<li><a id="toc-${it.i}" href="${esc(it.href)}">${esc(it.title)}</a>${it.children.length ? `\n${navList(it.children)}` : ''}</li>`).join('\n')}\n</ol>`;
const ncxPoints = (items) => items.map((it) => `<navPoint id="np-${it.i}" playOrder="${it.i}"><navLabel><text>${esc(it.title)}</text></navLabel><content src="${esc(it.href)}"/>${ncxPoints(it.children)}</navPoint>`).join('\n');
const depthOf = (items) => (items.length ? 1 + Math.max(...items.map((it) => depthOf(it.children))) : 0);

const uuid = (seed) => {
  const h = createHash('sha256').update(seed).digest('hex');
  return `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const RIGHTS = 'All rights in the text belong to “meditationstuff” and collaborators.';
const modified = new Date(upstream.commitDate).toISOString().replace(/\.\d{3}Z$/, 'Z');

function opf(file, uid, chapters) {
  const position = file.volume === undefined ? null : file.part ? `${file.volume}.${String(file.part).padStart(2, '0')}` : String(file.volume);
  const docs = [['cover-page', 'cover.xhtml'], ['title-page', 'title.xhtml'], ['nav', 'nav.xhtml'], ...chapters.map((c) => [c.name.replace('.xhtml', ''), c.name])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${uid}</dc:identifier>
<dc:title>${esc(file.fullTitle)}</dc:title>
<dc:creator>“meditationstuff” and collaborators</dc:creator>
<dc:language>en</dc:language>
<dc:source>${esc(upstream.canonicalUrl)}</dc:source>
<dc:publisher>${SITE_NAME}</dc:publisher>
<dc:rights>${esc(RIGHTS)}</dc:rights>
<dc:date>${modified}</dc:date>
<meta property="dcterms:modified">${modified}</meta>
<meta name="cover" content="cover-image"/>
${position === null ? '' : `<meta property="belongs-to-collection" id="series">${esc(NAME)}</meta>
<meta refines="#series" property="collection-type">series</meta>
<meta refines="#series" property="group-position">${position}</meta>
`}</metadata>
<manifest>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="style" href="style.css" media-type="text/css"/>
<item id="cover-image" href="cover.png" media-type="image/png" properties="cover-image"/>
${docs.map(([id, href]) => `<item id="${id}" href="${href}" media-type="application/xhtml+xml"${id === 'nav' ? ' properties="nav"' : ''}/>`).join('\n')}
</manifest>
<spine toc="ncx">
${docs.map(([id]) => `<itemref idref="${id}"/>`).join('\n')}
</spine>
</package>
`;
}

// ---------- Cover ----------

const face = (weight, f) => `@font-face{font-family:'Cover';font-weight:${weight};src:url(data:font/ttf;base64,${readFileSync(join(FONT_DIR, f)).toString('base64')})}`;
const faces = face(400, 'Tinos-Regular.ttf') + face(700, 'Tinos-Bold.ttf');
const coverHtml = (file) => `<!doctype html><meta charset="utf-8"><style>${faces}
body { margin: 0; width: 1200px; height: 1920px; box-sizing: border-box; padding: 200px 110px 110px; display: flex; flex-direction: column; background: #fff; color: #000; font-family: 'Cover', serif; }
p { margin: 0; }
.name { font-size: 128px; font-weight: 700; line-height: 1.1; }
.by { font-size: 46px; margin-top: 60px; }
.line { font-size: 62px; line-height: 1.25; margin-top: 150px; border-top: 4px solid #000; padding-top: 60px; }
.what { font-size: 50px; line-height: 1.25; margin-top: 28px; }
.foot { margin-top: auto; font-size: 36px; line-height: 1.5; }
</style><p class="name">${esc(NAME)}</p><p class="by">${esc(BY)}</p><p class="line">${esc(file.line)}</p>${file.volume ? `<p class="what">${esc(file.title)}</p>` : ''}<p class="foot">Unofficial copy<br>${SITE_NAME}</p>`;

// ---------- All files ----------

mkdirSync(DIR, { recursive: true });
const list = [];
const browser = await launch();
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1200, height: 1920 });
  for (const file of files) {
    await tab.setContent(coverHtml(file), { waitUntil: 'load' });
    await tab.evaluate(() => document.fonts.ready);
    const cover = Buffer.from(await tab.screenshot({ type: 'png' }));

    const { chapters, rows, kinds } = build(file);
    const lines = rows.length ? rows.map((r, k) => ({ i: k + 1, title: r.title, depth: r.depth, href: r.href })) : [{ i: 1, title: file.title, depth: 0, href: chapters[0].name }];
    const toc = tree(lines);
    const uid = uuid(`${file.file}\n${upstream.commitSha}`);
    const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="en">
<head>
<meta name="dtb:uid" content="${uid}"/>
<meta name="dtb:depth" content="${depthOf(toc)}"/>
<meta name="dtb:totalPageCount" content="0"/>
<meta name="dtb:maxPageNumber" content="0"/>
</head>
<docTitle><text>${esc(file.fullTitle)}</text></docTitle>
<navMap>
${ncxPoints(toc)}
</navMap>
</ncx>
`;
    const title = page(file.fullTitle, `<p class="name">${esc(NAME)}</p>
<p class="by">${esc(BY)}</p>
<p class="part">${esc(file.line)}</p>
<p class="give">${giveHtml(donate)}</p>
<p class="notice">${noticeHtml(upstream, 'EPUB')}</p>`, { bodyAttr: ' class="titlepage"' });
    const nav = page(file.fullTitle, `<h1>Contents</h1>\n<nav epub:type="toc" id="toc">\n${navList(toc)}\n</nav>`, { ns: ' xmlns:epub="http://www.idpf.org/2007/ops"' });

    const text = (name, s, store = false) => ({ name, data: Buffer.from(s), store });
    const epub = zipBytes([
      text('mimetype', 'application/epub+zip', true),
      text('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`),
      text('OEBPS/content.opf', opf(file, uid, chapters)),
      text('OEBPS/nav.xhtml', nav),
      text('OEBPS/toc.ncx', ncx),
      text('OEBPS/style.css', STYLE),
      { name: 'OEBPS/cover.png', data: cover, store: true },
      text('OEBPS/cover.xhtml', page(file.fullTitle, `<img src="cover.png" alt="${esc(NAME)}"/>`, { bodyAttr: ' class="cover"' })),
      text('OEBPS/title.xhtml', title),
      ...chapters.map((c) => text(`OEBPS/${c.name}`, c.text)),
    ]);
    writeFileSync(join(DIR, file.file), epub);
    const { title: short, book, tour, volume, part, of, section } = file;
    list.push({ file: file.file, title: short, bytes: epub.length, ...(book ? { book } : tour ? { tour } : { volume }), ...(part ? { part, of, section } : {}) });
    console.log(`${file.file}: ${chapters.length} chapters, ${(epub.length / 1024).toFixed(0)} KB; links in file ${kinds[0]}, to contents ${kinds[1]}, out with mark ${kinds[2]}, out with no target ${kinds[3]}`);
  }
} finally {
  await browser.close();
}
writeFileSync(LIST, `${JSON.stringify(list, null, 1)}\n`);
console.log(`${list.length} EPUBs in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
