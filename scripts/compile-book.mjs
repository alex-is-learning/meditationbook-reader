import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import MarkdownIt from 'markdown-it';
import * as cheerio from 'cheerio';

const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const OUT = process.env.OUT_DIR ?? 'src/generated';
const CANON = 'https://meditationbook.page/';
const WPM = 250;
const INLINE_INTRO_WORDS = 150;

const warnings = [];
const warn = (kind, message) => warnings.push({ kind, message });
const read = (f) => readFileSync(join(UP, f), 'utf8').replace(/\r\n?/g, '\n');
const git = (...a) => execFileSync('git', ['-C', UP, ...a], { encoding: 'utf8' }).trim();

// ---------- Markdown to clean HTML ----------

const TAGS = new Set('a span br center em strong b i u s sub sup small p div blockquote ul ol li hr code pre table thead tbody tr th td h1 h2 h3 h4 h5 h6'.split(' '));

// The commonmark preset stops at 20 levels and drops deeper text without a warning. The bibliographies nest deeper.
const md = new MarkdownIt('commonmark', { html: true, linkify: true, maxNesting: 10000 }).enable(['linkify', 'table']);
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
md.linkify.add('www.', { validate: (text, pos) => text.slice(pos).match(/^[\w-]+(?:\.[\w-]+)+(?:\/[^\s<>()]*)?/)?.[0].length ?? 0, normalize: (m) => { m.url = `http://${m.url}`; } });
md.validateLink = () => true;
md.normalizeLinkText = (t) => t;

// Mark writes phrases such as <this other person>. A browser reads them as unknown tags and hides the words.
const keepAngleWords = (s) =>
  s.replace(/(\\*)<(\/?)([a-zA-Z][\w-]*)(?!\w*:)/g, (m, slashes, _s, tag) => (slashes.length % 2 || TAGS.has(tag.toLowerCase()) ? m : m.replace('<', '&lt;')));

const BOILERPLATE = [
  /^\s*\[<a href="#[^"]*">Go up to this (?:section's|appendix') line in the (?:Full|Appendix) Table of Contents<\/a>\]\[<a href="#qq">Go to the Partial Guided Tour \(in the Quick Start Guide\)<\/a>\]\s*$/,
  /^\s*\[<a href="#[^"]*">Click to go back to the corresponding entry in the "auxiliary names" appendix<\/a>\]\s*$/,
  /^\s*\[This \(super\)section intentionally left blank\. Scroll down for the contentful subsections!\]\s*$/,
];
const stripBoilerplate = (lines) => lines.map((l) => (BOILERPLATE.some((r) => r.test(l)) ? '' : l));

const words = (text) => text.replace(/\u200b/g, '').split(/\s+/).filter(Boolean).length;
const minutes = (w) => Math.max(1, Math.round(w / WPM));
const squash = (s) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const cleanTitle = (html) => squash(cheerio.load(md.renderInline(keepAngleWords(html)), null, false).text()).replace(/\s*:$/, '');

function render(lines) {
  const $ = cheerio.load(md.render(keepAngleWords(stripBoilerplate(lines).join('\n'))), null, false);
  $('img').each((_, el) => { $(el).replaceWith($('<a>').attr('href', el.attribs.src ?? '').text(el.attribs.alt || 'image')); });
  // Nothing outside the list reaches a page as markup. The reader sees its source as text.
  for (let el; (el = $('*').toArray().find((e) => !TAGS.has(e.name)));) $(el).replaceWith($('<span>').text($.html(el)));
  $('*').each((_, el) => {
    for (const name of Object.keys(el.attribs)) {
      if (!['id', 'href', 'start', 'class'].includes(name)) $(el).removeAttr(name);
    }
    if (/^[\w-]+$/.test(el.attribs.href ?? '')) { el.attribs.href = `#${el.attribs.href}`; el.attribs['data-bare'] = ''; }
    const href = el.attribs.href;
    if (href && !/^(https?:|mailto:|#)/i.test(href)) $(el).removeAttr('href');
  });
  $('center').each((_, el) => { el.tagName = el.name = 'div'; $(el).attr('class', 'centre'); });
  return $;
}

// ---------- Read and slice the files ----------

const FALLBACK_FILES = 'index.md auxiliary_names.md auxiliary.md appendix_p1_en-US.md w_culture.md subtle_interaction.md larp_death.md long_covid_jhana.md larp_health.md grice.md feelings.md language_causal.md language_perspective.md narrative_writing_bib.md temp_notes.md footer.md'.split(' ');
let files = read('m.sh').match(/pandoc\b.*?((?:\s[\w.-]+\.md)+)\s+-o/)?.[1].trim().split(/\s+/);
if (!files) {
  warn('manifest', 'm.sh no longer lists the files in the known form. The known 16-file list was used.');
  files = FALLBACK_FILES;
}

const idsIn = (s) => [...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const isH1 = (l) => /^# /.test(l);

function slice(file) {
  const lines = read(file).split('\n');
  const starts = lines.flatMap((l, i) => (isH1(l) ? [i] : []));
  const lead = lines.slice(0, starts[0] ?? lines.length);
  return {
    file,
    lead,
    chunks: starts.map((s, i) => ({
      file,
      line: s + 1,
      ids: idsIn(lines[s]),
      primaryId: lines[s].match(/<a\s+id="([^"]+)"/)?.[1] ?? idsIn(lines[s])[0] ?? null,
      heading: lines[s],
      body: lines.slice(s + 1, starts[i + 1] ?? lines.length),
    })),
  };
}

const [index, ...others] = files.map(slice);
const chunkById = new Map();
for (const c of index.chunks) for (const id of c.ids) if (!chunkById.has(id)) chunkById.set(id, c);

const appendices = others.filter((f) => f.file !== 'footer.md');
for (const f of appendices) {
  const name = f.file.replace(/\.md$/, '').replace(/[^\w-]+/g, '-');
  if (!f.chunks.length) {
    warn('file', `${f.file} has no heading. Its page has the name of the file.`);
    f.chunks.push({ file: f.file, line: 1, ids: [name], primaryId: name, heading: `# ${name}`, body: f.lead });
    f.lead = [];
  } else if (!f.chunks[0].primaryId) {
    warn('file', `The first heading of ${f.file} has no id. The name of the file is its address.`);
    f.chunks[0].ids = [name];
    f.chunks[0].primaryId = name;
  }
}
const appendixById = new Map();
for (const f of appendices) for (const id of f.chunks[0].ids) appendixById.set(id, f);

// ---------- Table of contents ----------

const tocChunk = chunkById.get('full-table-of-contents');
if (!tocChunk) throw new Error('index.md has no full-table-of-contents heading');
const tocRows = tocChunk.body.flatMap((l) => {
  const m = l.match(/^(\t*)\*\s+<a\s+id="([^"]+)"\s+href="#([^"]+)">(.*?)<\/a>/);
  return m ? [{ depth: m[1].length, rowId: m[2], target: m[3], title: cleanTitle(m[4]) }] : [];
});

const volumesConfig = JSON.parse(readFileSync(new URL('../src/config/volumes.json', import.meta.url), 'utf8'));
const frontEnd = index.chunks.indexOf(tocChunk);
const frontChunks = index.chunks.slice(0, frontEnd);
const usedChunks = new Set([...frontChunks, tocChunk]);
const usedFiles = new Set();

const roots = [];
{
  const stack = [];
  for (const row of tocRows) {
    const node = { ...row, children: [] };
    stack.length = row.depth;
    (stack.at(-1)?.children ?? roots).push(node);
    stack.push(node);
  }
}

// A link whose slug is wrong still carries the number of its target in its own id: 158dbh, 96q, 233auxiliary_names.
const numberFromLink = (id) => id?.replace(/_names$/, '').replace(/(?<=\w)[hq]+$/, '');

function locate(row) {
  for (const id of [row.target, numberFromLink(row.rowId)]) {
    if (appendixById.has(id)) return { file: appendixById.get(id) };
    if (chunkById.has(id)) return { chunk: chunkById.get(id) };
  }
  return null;
}

const matched = (cfg, row) => (cfg.anchorId.endsWith('*') ? row.target.startsWith(cfg.anchorId.slice(0, -1)) : cfg.anchorId === row.target);

// ---------- Sections ----------

const PLACEHOLDER = /placeholder|not yet written/i;
const STUB = /\bstub|scratch/i;
const DRAFT = /\bdraft|work in progress|\bwip\b|incomplete|messy|needs (?:an? )?(?:\w+ )*editing|barely edited/i;

function statusOf(title, count, text) {
  if (PLACEHOLDER.test(title)) return 'placeholder';
  if (STUB.test(title)) return 'stub';
  if (count < 40 && /\b(todo|tbd|placeholder|stub)\b/i.test(text)) return 'placeholder';
  if (DRAFT.test(title)) return 'draft';
  return 'standard';
}

function makeSection(row, found, volume, parentId) {
  const chunk = found.file ? found.file.chunks[0] : found.chunk;
  const $h = render([chunk.heading]);
  const $ = render(chunk.body);
  const inner = found.file ? found.file.chunks.slice(1) : [];
  const subItems = inner.map((c) => {
    const $sh = render([c.heading]);
    const $sb = render(c.body);
    return { id: c.primaryId, title: cleanTitle(c.heading.replace(/^# /, '')), wordCount: words($sb.root().text()), $h: $sh, $: $sb };
  });
  const lead = found.file ? render(found.file.lead) : null;
  const ownWords = words($.root().text());
  const wordCount = ownWords + (lead ? words(lead.root().text()) : 0) + subItems.reduce((n, s) => n + s.wordCount + words(s.title), 0);
  const text = $.root().text();
  return {
    id: chunk.primaryId,
    aliasIds: chunk.ids.filter((i) => i !== chunk.primaryId),
    tocIds: [row.rowId],
    volume: volume.number,
    parentId,
    depth: row.depth,
    title: row.title,
    ...glossOf(row.title, chunk.body),
    status: statusOf(row.title, wordCount, text),
    isDialogue: /dialogue/i.test(row.title),
    wordCount,
    readMinutes: minutes(wordCount),
    canonicalUrl: CANON + '#' + chunk.primaryId,
    sourceFile: chunk.file,
    $h, $, lead, subItems,
    children: [],
  };
}

// Titles such as "p7" say nothing to a new reader. The book has a gloss for most of them.
const glossList = new Map([...read('index.md').matchAll(/^\* (p\d+) - ([^\[\n].*)$/gm)].map((m) => [m[1], m[2].trim()]));
function glossOf(title, body) {
  const name = title.match(/^p\d+\b/)?.[0];
  if (!name) return { gloss: null };
  if (glossList.has(name)) return { gloss: cleanTitle(glossList.get(name)), glossBy: 'collaborator' };
  const raw = body.map((l) => squash(cheerio.load(md.renderInline(keepAngleWords(l.replace(/^[\s*]+/, ''))), null, false).text())).filter(Boolean);
  const own = raw.slice(0, 12).map((l) => l.match(/^\[?(?:p\d+ |practice pith )?gloss: (.+?)\]?$/i)?.[1]).find(Boolean);
  const first = raw.findIndex((l) => l.length > 12 && !/^\[old names/i.test(l));
  const opening = first < 0 ? '' : raw[first].endsWith(':') ? `${raw[first]} ${raw[first + 1] ?? ''}` : raw[first];
  const text = (own ?? opening).replace(/^(?:the )?full\/complete [^:]{0,40}:\s*/i, '').replace(/^\[([^[\]]*)\]$/, '$1').replace(/^"([^"]*)"$/, '$1');
  return { gloss: text.length <= 90 ? text.replace(/\.$/, '') : text.slice(0, 84).replace(/[\s,;/("]+\S*$/, '') + ' …', glossBy: 'opening' };
}

const sections = new Map();
function buildNode(row, volume, parentId = null) {
  const found = locate(row);
  if (!found) {
    warn('toc', `The contents entry "${row.title}" (#${row.target}) has no section in any file.`);
    return null;
  }
  if (found.file) usedFiles.add(found.file);
  else usedChunks.add(found.chunk);
  const s = makeSection(row, found, volume, parentId);
  if (sections.has(s.id)) {
    warn('toc', `The contents list names #${s.id} two times. The second entry was left out.`);
    return null;
  }
  sections.set(s.id, s);
  s.children = row.children.map((c) => buildNode(c, volume, s.id)).filter(Boolean);
  s.isContainer = s.children.length > 0 && (s.depth === 0 || s.wordCount < INLINE_INTRO_WORDS);
  return s;
}

const volumes = volumesConfig.map((cfg) => ({ ...cfg, roots: [] }));
const moved = { number: 0, shelf: 'reference', anchorId: 'recently-moved', title: 'recently moved', roots: [] };
const firstVolumeRow = roots.findIndex((r) => volumesConfig.some((c) => matched(c, r)));
roots.forEach((row, i) => {
  const vol = volumes.find((v) => matched(v, row));
  if (vol) vol.roots.push(buildNode(row, vol));
  else if (i > firstVolumeRow || (locate(row) && !usedChunks.has(locate(row).chunk))) {
    warn('volume', `The top-level contents entry "${row.title}" (#${row.target}) belongs to no known volume.`);
    moved.roots.push(buildNode(row, moved));
  } else if (!locate(row) && !idsIn(read('index.md')).includes(row.target)) {
    warn('known', `The front-matter entry "${row.title}" (#${row.target}) has no target.`);
  }
});
for (const v of volumes) if (!v.roots.length) warn('volume', `Volume ${v.number} (#${v.anchorId}) is not in the contents list any more.`);

for (const c of index.chunks) {
  if (usedChunks.has(c)) continue;
  const title = cleanTitle(c.heading.replace(/^# /, ''));
  warn('orphan', `The section "${title}" (index.md line ${c.line}) is not in the contents list.`);
  if (!c.primaryId) c.primaryId = `line-${c.line}`;
  const s = makeSection({ rowId: '', depth: 0, title }, { chunk: c }, moved, null);
  s.isContainer = false;
  sections.set(s.id, s);
  moved.roots.push(s);
}
for (const f of appendices) {
  if (usedFiles.has(f)) continue;
  const c = f.chunks[0];
  const title = cleanTitle(c.heading.replace(/^# /, ''));
  warn('orphan', `The appendix file ${f.file} is not in the contents list. It was added to volume 9.`);
  const v9 = volumes.at(-1);
  const s = makeSection({ rowId: '', depth: 0, title }, { file: f }, v9, null);
  s.isContainer = false;
  sections.set(s.id, s);
  v9.roots.push(s);
}
if (moved.roots.length) volumes.push(moved);

for (const v of volumes) {
  v.roots = v.roots.filter(Boolean);
  v.intro = v.anchorId.endsWith('*') || !v.roots[0]?.isContainer ? null : v.roots[0];
  v.items = v.intro ? v.intro.children : v.roots;
  v.title ??= v.intro?.title ?? v.items[0]?.title;
}

// ---------- Routes and anchors ----------

const routeOf = (s) => `/v/${s.volume}/${s.id}/`;
const anchors = new Map();
const addAnchor = (id, a) => { if (id && !anchors.has(id)) anchors.set(id, a); };

function textAfter($, el) {
  const block = $(el).closest('p,li,blockquote,td,h1,h2,h3,h4,h5,h6');
  let node = block.length ? block : $(el);
  let out = squash(node.text());
  while (out.length < 220 && (node = node.next()).length) out = squash(out + ' ' + node.text());
  return out;
}
const snip = (s) => (s.length <= 230 ? s : s.slice(0, 220).replace(/\s+\S*$/, '') + ' …');

const front = frontChunks.map((c) => ({ $h: render([c.heading]), $: render(c.body), chunk: c }));
const progressNote = read('header.html').match(/<span id="work-in-progress-note">[\s\S]*?<\/em>/)?.[0];
front.unshift({ $h: render([]), $: render(index.lead), chunk: { ids: [] } });
front[1].$('p').last().after(progressNote ? `<p>${progressNote}</p>` : '');
const tocPage = { $h: render([tocChunk.heading]), $: render(tocChunk.body) };

const registerInner = ($, info) =>
  $('[id]').each((_, el) => addAnchor(el.attribs.id, { ...info, href: info.route + '#' + el.attribs.id, snippet: () => snip(textAfter($, el)) }));

for (const f of front) {
  const info = { route: '/start/', sectionId: null, title: 'Quick start guide' };
  registerInner(f.$h, { ...info, title: squash(f.$h.root().text()).replace(/:$/, '') || info.title });
  registerInner(f.$, info);
}
registerInner(tocPage.$h, { route: '/contents/', sectionId: null, title: 'Full table of contents' });
registerInner(tocPage.$, { route: '/contents/', sectionId: null, title: 'Full table of contents' });

const inBookOrder = [...volumes].sort((a, b) => (a.number || 99) - (b.number || 99));
const walk = (nodes, fn) => nodes.forEach((n) => { fn(n); walk(n.children, fn); });
for (const v of inBookOrder) {
  walk(v.roots, (s) => {
    const onVolumePage = s.isContainer;
    const route = onVolumePage ? `/v/${v.number}/` : routeOf(s);
    const base = { route, sectionId: s.id, title: s.title };
    const bodyText = squash(s.$.root().text());
    for (const id of [s.id, ...s.aliasIds]) {
      addAnchor(id, {
        ...base,
        href: onVolumePage && s !== v.intro ? `${route}#${id}` : route,
        exact: `${route}#${id}`,
        snippet: () => snip(bodyText || s.children.map((c) => c.title).join(' · ')),
      });
    }
    if (s.lead) registerInner(s.lead, base);
    registerInner(s.$h, base);
    registerInner(s.$, base);
    for (const item of s.subItems) {
      const text = squash(item.$.root().text());
      for (const el of item.$h('[id]').toArray()) {
        addAnchor(el.attribs.id, { ...base, title: item.title, href: `${route}#${el.attribs.id}`, snippet: () => snip(text), minutes: minutes(item.wordCount) });
      }
      registerInner(item.$, { ...base, title: item.title, minutes: minutes(item.wordCount) });
    }
  });
}

// ---------- Guided tour ----------

const quick = frontChunks.find((c) => c.ids.includes('quick-start-guide'));
const guidedTour = [];
if (quick) {
  const from = quick.body.findIndex((l) => l.includes('id="qq"'));
  for (const l of quick.body.slice(from + 1)) {
    const q = l.match(/^\* \*\*(.+)\*\*\s*$/);
    if (q) { guidedTour.push({ question: cleanTitle(q[1]), targets: [] }); continue; }
    const m = l.match(/^(\t+)\* (?:<a id="([^"]+)" )?/);
    if (!m || !guidedTour.length) continue;
    const a = l.match(/<a id="([^"]+)" href="#([^"]+)">/);
    if (!a) continue;
    const hit = anchors.get(a[2]) ?? anchors.get(numberFromLink(a[1])) ?? null;
    if (!hit?.sectionId) { warn('tour', `The guided tour link #${a[2]} has no section.`); continue; }
    guidedTour.at(-1).targets.push(hit.sectionId);
  }
}
if (guidedTour.length !== 5) warn('tour', `The guided tour has ${guidedTour.length} questions, not 5.`);
const leaves = (s) => { const out = []; walk([s], (n) => { if (!n.isContainer) out.push(n.id); }); return out; };
for (const g of guidedTour) {
  // A link to a group heading means the whole group.
  g.sectionIds = [...new Set(g.targets.flatMap((id) => (sections.get(id).isContainer ? leaves(sections.get(id)) : [id])))];
  g.totalMinutes = minutes(g.sectionIds.reduce((n, id) => n + sections.get(id).wordCount, 0));
  delete g.targets;
}

// ---------- Links ----------

const inLinks = new Map();
const deadLinks = [];
const goodTargetOfLink = new Map();
for (const f of files) {
  for (const m of read(f).matchAll(/<a id="([^"]+)" href="#([^"]+)">/g)) if (anchors.has(m[2])) goodTargetOfLink.set(m[1], m[2]);
}

function rewrite($, from, { countLinks = true, selfHeading = false } = {}) {
  const previews = new Set();
  $('a[href]').each((_, el) => {
    const $el = $(el);
    const href = el.attribs.href;
    if (!href.startsWith('#')) { $el.attr('rel', 'noopener'); return; }
    let id = decodeURIComponent(href.slice(1));
    if (id === el.attribs.id) { if (selfHeading) $el.removeAttr('href'); return; }
    if ('data-bare' in el.attribs) {
      $el.removeAttr('data-bare');
      if (anchors.has(numberFromLink(id))) id = numberFromLink(id);
      deadLinks.push({ href: href.slice(1), text: squash($el.text()).slice(0, 60), from: from.id ?? from.route, repaired: anchors.has(id) ? id : null });
    }
    if (!anchors.has(id)) {
      const heading = $el.closest('h1,h2,h3,h4,h5,h6').length && anchors.has(el.attribs.id);
      const number = numberFromLink(el.attribs.id);
      const repaired = heading ? el.attribs.id : anchors.has(number) && number !== el.attribs.id ? number : goodTargetOfLink.get(el.attribs.id) ?? null;
      deadLinks.push({ href, text: squash($el.text()).slice(0, 60), from: from.id ?? from.route, repaired });
      if (!repaired) { $el.removeAttr('href').addClass('dead'); return; }
      id = repaired;
    }
    const a = anchors.get(id);
    $el.attr('href', a.href).attr('data-preview', id);
    previews.add(id);
    if (countLinks && a.sectionId && a.sectionId !== from.id) {
      const m = inLinks.get(a.sectionId) ?? new Map();
      m.set(from.id, (m.get(from.id) ?? 0) + 1);
      inLinks.set(a.sectionId, m);
    }
  });
  return previews;
}

function decorate($) {
  for (let n = 5; n >= 1; n--) $('h' + n).each((_, el) => { el.tagName = el.name = 'h' + (n + 1); });
  $('blockquote').each((_, el) => { if (!squash($(el).text()) && !$(el).parent().is('blockquote')) $(el).addClass('opens'); });
  $('p').each((_, el) => { if (squash($(el).text()) === '<<<') $(el).addClass('closes'); });
  $('*').contents().each((_, n) => {
    if (n.type !== 'text' || !/\[ed\. note:/.test(n.data)) return;
    const html = $('<i>').text(n.data).html().replace(/\[ed\. note:[^\]]*\]/g, (m) => `<span class="ednote">${m}</span>`);
    $(n).replaceWith(html);
  });
  $('table').wrap('<div class="scroll"></div>');
  $('a[href^="http"], p, li').each((_, el) => { if (/\S{40,}/.test($(el).clone().children().remove().end().text())) $(el).addClass('long'); });
}

function dedupeIds(docs) {
  const seen = new Set();
  for (const $ of docs) $('[id]').each((_, el) => { if (seen.has(el.attribs.id)) $(el).removeAttr('id'); else seen.add(el.attribs.id); });
}

const headingHtml = ($) => {
  const inner = $('h1').html() ?? '';
  return inner.replace(/<br>\s*:\s*<br>/, '<br><span class="colon"> : </span>').replace(/:(\s*(?:<\/[^>]+>\s*)*)$/, '<span class="colon">:</span>$1').trim();
};

const previewsOf = (ids) => Object.fromEntries([...ids].map((id) => {
  const a = anchors.get(id);
  const s = a.sectionId && sections.get(a.sectionId);
  return [id, {
    title: a.title,
    place: s ? (s.volume ? `Volume ${s.volume}` : 'Recently moved') : 'Front matter',
    minutes: a.minutes ?? (s && !s.isContainer ? s.readMinutes : null),
    status: s && s.status !== 'standard' ? s.status : null,
    snippet: a.snippet(),
  }];
}));

const snippets = new Map();
for (const [id, a] of anchors) { const t = a.snippet(); snippets.set(id, t); a.snippet = () => snippets.get(id); }

const out = new Map();
for (const s of sections.values()) {
  const isNames = s.sourceFile === 'auxiliary_names.md';
  const previews = new Set();
  const docs = [s.lead, s.$h, s.$, ...s.subItems.flatMap((i) => [i.$h, i.$])].filter(Boolean);
  for (const $ of docs) {
    const heading = $ === s.$h || s.subItems.some((i) => i.$h === $);
    for (const id of rewrite($, s, { countLinks: !isNames, selfHeading: $ === s.$h })) previews.add(id);
    if (!heading) decorate($);
  }
  dedupeIds(docs);
  out.set(s.id, {
    headingHtml: headingHtml(s.$h),
    html: (s.lead ? s.lead.html() : '') + s.$.html(),
    subItems: s.subItems.map((i) => ({ id: i.id, title: i.title, wordCount: i.wordCount, headingHtml: headingHtml(i.$h), html: i.$.html() })),
    previews: previewsOf(previews),
  });
}
const frontPreviews = new Set();
const frontHtml = front.map((f) => {
  for (const $ of [f.$h, f.$]) for (const id of rewrite($, { route: '/start/' }, { countLinks: false, selfHeading: $ === f.$h })) frontPreviews.add(id);
  decorate(f.$);
  dedupeIds([f.$h, f.$]);
  return { id: f.chunk.primaryId ?? null, headingHtml: headingHtml(f.$h), html: f.$.html() };
});
for (const $ of [tocPage.$h, tocPage.$]) rewrite($, { route: '/contents/' }, { countLinks: false, selfHeading: $ === tocPage.$h });
dedupeIds([tocPage.$h, tocPage.$]);

// ---------- Output ----------

const tourIn = (id) => guidedTour.flatMap((g, i) => (g.sectionIds.includes(id) ? [i] : []));
const node = (s) => {
  const refs = inLinks.get(s.id) ?? new Map();
  return {
    id: s.id, aliasIds: s.aliasIds, volume: s.volume, parentId: s.parentId, depth: s.depth, title: s.title, gloss: s.gloss, glossBy: s.glossBy,
    isContainer: s.isContainer, status: s.status, isDialogue: s.isDialogue, wordCount: s.wordCount, readMinutes: s.readMinutes,
    inLinkCount: [...refs.values()].reduce((a, b) => a + b, 0),
    referencedBy: [...refs.keys()],
    guidedTourGroups: tourIn(s.id), canonicalUrl: s.canonicalUrl, route: s.isContainer ? `/v/${s.volume}/#${s.id}` : routeOf(s),
    sourceFile: s.sourceFile, ...out.get(s.id),
    children: s.children.map(node),
  };
};

const volumeOut = inBookOrder.map((v) => {
  const all = [];
  walk(v.items, (s) => { if (!s.isContainer) all.push(s); });
  const sum = (list) => list.reduce((n, s) => n + s.wordCount, 0);
  const introWords = v.intro ? v.intro.wordCount : 0;
  let groupWords = 0;
  walk(v.items, (s) => { if (s.isContainer) groupWords += s.wordCount; });
  const totalWords = sum(all) + introWords + groupWords;
  return {
    number: v.number, shelf: v.shelf, title: v.title, anchorId: v.intro?.id ?? v.items[0]?.id,
    aliasIds: v.intro?.aliasIds ?? [], introHtml: v.intro ? out.get(v.intro.id) : null,
    canonicalUrl: CANON + '#' + (v.intro?.id ?? v.items[0]?.id),
    totalWords, totalMinutes: minutes(totalWords),
    finishedWords: sum(all.filter((s) => s.status === 'standard')),
    sectionCount: all.length, unfinishedCount: all.filter((s) => s.status !== 'standard').length,
    items: v.items.map(node),
  };
});

const total = volumeOut.reduce((n, v) => n + v.totalWords, 0);
const core = volumeOut.filter((v) => v.shelf === 'core').reduce((n, v) => n + v.totalWords, 0);
const tourIds = new Set(guidedTour.flatMap((g) => g.sectionIds));
const tourWords = [...tourIds].reduce((n, id) => n + sections.get(id).wordCount, 0);
const [sha, date] = git('log', '-1', '--format=%H%n%cI').split('\n');

const book = {
  upstream: {
    repoUrl: 'https://github.com/meditationstuff/protocol_1', canonicalUrl: CANON,
    commitSha: sha, commitShortSha: sha.slice(0, 7), commitDate: date,
    recentCommits: git('log', '-20', '--format=%H%x09%cI%x09%s').split('\n').map((l) => { const [h, d, ...m] = l.split('\t'); return { sha: h, date: d, message: m.join(' ') }; }),
  },
  stats: {
    totalWords: total, totalMinutes: minutes(total), coreWords: core, coreSharePct: +((100 * core) / total).toFixed(1),
    sectionCount: volumeOut.reduce((n, v) => n + v.sectionCount, 0),
    guidedTourCount: tourIds.size, guidedTourWords: tourWords, guidedTourSharePct: +((100 * tourWords) / total).toFixed(1),
  },
  guidedTour,
  front: { sections: frontHtml, previews: previewsOf(frontPreviews) },
  contents: { headingHtml: headingHtml(tocPage.$h), html: tocPage.$.html() },
  volumes: volumeOut,
};

mkdirSync(OUT, { recursive: true });
const write = (f, data) => writeFileSync(join(OUT, f), JSON.stringify(data));
write('book.json', book);
write('anchors.json', Object.fromEntries([...anchors].map(([id, a]) => [id, a.exact ?? a.href])));
write('warnings.json', { commit: sha, warnings, deadLinks });

const shown = warnings.filter((w) => w.kind !== 'known');
console.log(`${book.upstream.commitShortSha} ${date.slice(0, 10)}: ${volumeOut.length} volumes, ${book.stats.sectionCount} sections, ${total} words, core ${book.stats.coreSharePct}%, tour ${tourIds.size} sections ${book.stats.guidedTourSharePct}%, ${anchors.size} anchors`);
console.log(`links with a wrong target upstream: ${deadLinks.length}, repaired ${deadLinks.filter((d) => d.repaired).length}`);
for (const w of shown) console.log(`warning [${w.kind}] ${w.message}`);
