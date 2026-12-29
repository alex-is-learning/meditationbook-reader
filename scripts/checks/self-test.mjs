import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { buildFakeDist, makeMiniUpstream } from './fake-dist.mjs';
import { ITEM_IDS, PARA_TEXT, RANDOM_TEXT } from './items.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const full = process.argv.includes('--full');
const upstream = path.resolve(process.env.UPSTREAM_DIR || '.upstream');
const srcHtml = fs.readFileSync(path.join(upstream, 'index.html'), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checks-self-'));
let bad = 0;

const run = (script, env) => {
  const r = spawnSync(process.execPath, [path.join(here, script)], { env: { ...process.env, ...env }, encoding: 'utf8', cwd: process.cwd() });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const rd = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const wr = (d, f, c) => fs.writeFileSync(path.join(d, f), c);
const find = (d, re) => {
  const walk = (x) => fs.readdirSync(x, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(x, e.name)) : [path.join(x, e.name)]));
  return walk(d).map((f) => path.relative(d, f)).filter((f) => re.test(f)).sort();
};
const must = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'BAD '} ${label}${ok ? '' : ' ' + detail}`);
  if (!ok) bad++;
};

const mini = path.join(tmp, 'upstream');
makeMiniUpstream(srcHtml, mini, ['95', '194', '1auxiliary']);
const dist = path.join(tmp, 'dist');
buildFakeDist(mini, dist);
const env = (d) => ({ UPSTREAM_DIR: mini, DIST_DIR: d });

for (const c of ['text', 'links', 'notice']) {
  const r = run(`${c}.mjs`, env(dist));
  must(`baseline ${c} passes`, r.status === 0, '\n' + r.out.slice(-800));
}

const sectionPages = find(dist, /^v\/\d+\/[^/]+\/index\.html$/);
const pageOf = (slug) => sectionPages.find((f) => f.split('/')[2] === slug);
const bigPage = sectionPages.find((f) => rd(dist, f).length > 3000 && /<p>\w+ \w+/.test(rd(dist, f)));

const mutations = [
  ['drop one word', 'text', (d) => wr(d, bigPage, rd(d, bigPage).replace(/(<div data-book>[\s\S]*?<p>)\S+ /, '$1')), /missing|not found/],
  ['add one word', 'text', (d) => wr(d, bigPage, rd(d, bigPage).replace(/(<div data-book>[\s\S]*?<p>)/, '$1zzextra ')), /not in Mark/],
  ['drop a section', 'text', (d) => fs.rmSync(path.join(d, pageOf('95'))), /not found as one run/],
  ['show a section twice', 'text', (d) => { const a = rd(d, pageOf('95')).match(/<div data-book>[\s\S]*<\/div>/)[0]; wr(d, bigPage, rd(d, bigPage).replace('</body>', a + '</body>')); }, /shown 2 times|not in Mark/],
  ['nest data-book', 'text', (d) => wr(d, bigPage, rd(d, bigPage).replace('<div data-book>', '<div data-book><div data-book>').replace(/<\/div>\n?<\/body>/, '</div></div></body>')), /nested/],
  ['break a link', 'links', (d) => wr(d, bigPage, rd(d, bigPage).replace(/href="(\/v\/[^"#]*)#[^"]*"/, 'href="$1#nowhere"')), /\(a\)/],
  ['link to missing page', 'links', (d) => wr(d, bigPage, rd(d, bigPage).replace(/href="\/v\/\d+\/[^"#/]*\/#/, 'href="/v/1/gone/#')), /\(a\).*no file/],
  ['remove an id', 'links', (d) => { const f = pageOf('95'); wr(d, f, rd(d, f).replace(/ id="95"/, '')); }, /\(b\)/],
  ['move id to wrong page', 'links', (d) => { const f = pageOf('95'); wr(d, f, rd(d, f).replace(/ id="95"/, '')); wr(d, 'start/index.html', rd(d, 'start/index.html').replace('</body>', '<span id="95"></span></body>')); }, /\(c\)/],
  ['duplicate id in a page', 'links', (d) => { const f = pageOf('95'); wr(d, f, rd(d, f).replace('</body>', '<span id="95"></span><span id="95"></span></body>')); }, /\(e\)/],
  ['change an external href', 'links', (d) => { const f = find(d, /^v\//).find((x) => /<a (?!data-donate)[^>]*href="https:\/\/(?!meditationbook)/.test(rd(d, x))); wr(d, f, rd(d, f).replace(/(<a (?!data-donate)[^>]*href=")https:\/\/(?!meditationbook)/, '$1https://changed.example/')); }, /\(f\)/],
  ['bad anchors.json route', 'links', (d) => wr(d, 'anchors.json', JSON.stringify({ '1auxiliary': '/v/9/nothing/#do-less' })), /anchors\.json/],
  ['anchors.json removed', 'links', (d) => { fs.rmSync(path.join(d, 'anchors.json')); }, /\(b\)/],
  ['remove the notice', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(' data-notice', '')), /no \[data-notice\]/],
  ['notice loses non-commercial', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace('non-commercial', 'free')), /unofficial and non-commercial/],
  ['remove canonical link', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(' data-canonical', '')), /data-canonical/],
  ['canonical points at another section', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(/data-canonical href="[^"]*"/, 'data-canonical href="https://meditationbook.page/#95"')), /belongs to oracle section/],
  ['canonical id not in the oracle', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(/data-canonical href="[^"]*"/, 'data-canonical href="https://meditationbook.page/#nope"')), /not an id/],
  ['wrong commit sha', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(/(<p data-commit>)\w{7}/, '$1abcdef0')), /short SHA/],
  ['donation link goes somewhere else', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(/(<a data-donate href="https:\/\/www\.paypal\.com\/donate\/\?hosted_button_id=)\w+/, '$1SOMEONEELSE')), /a\[data-donate\] links/],
  ['no donation links', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace(/<a data-donate /g, '<a ')), /a\[data-donate\] links/],
  ['wrong commit date', 'notice', (d) => wr(d, bigPage, rd(d, bigPage).replace('2026-12-03', '2026-01-01')), /commit date/],
];

let n = 0;
for (const [label, checker, fn, expect] of mutations) {
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(dist, d, { recursive: true });
  fn(d);
  const r = run(`${checker}.mjs`, env(d));
  must(`${checker} catches: ${label}`, r.status === 1 && expect.test(r.out), `(status ${r.status}) ${r.out.slice(-500)}`);
}

// The fake site above has no section pages with fold lines, so check:folds gets its own: 26 pages of 7 lines each.
const folds = path.join(tmp, 'folds');
for (let s = 0; s < 26; s++) {
  const line = (tag, k, words) => `<${tag} data-fold="${tag === 'p' ? 7 : tag[1]}" data-fk="fold000${s}x${k}">${words}</${tag}>`;
  const body = [1, 2, 3, 4, 5].map((k) => `${line('h3', k, `Part ${k}`)}<p>some words here</p>`).join('')
    + `${line('p', 6, '<strong>A bold title:</strong>')}<ul><li><strong>Bold item</strong></li></ul><p><strong>S:</strong></p><p>more words</p><p><em>PK:</em></p><h3>---</h3><p>more words</p>`
    + `${line('p', 7, '<em>An italic title</em>').replace('data-fold="7"', 'data-fold="8"')}<p>more words</p><h2>Nothing below</h2>`;
  fs.mkdirSync(path.join(folds, `v/1/s${s}`), { recursive: true });
  wr(folds, `v/1/s${s}/index.html`, `<!doctype html><html><body><article class="page"><h1 data-book>Title ${s}</h1><div class="prose" data-book>${body}</div></article></body></html>`);
}
let r = run('folds.mjs', { DIST_DIR: folds });
must('baseline folds passes', r.status === 0, '\n' + r.out.slice(-800));
const foldPage = 'v/1/s0/index.html';
const foldMutations = [
  ['a fold line on a list item', '<li>', '<li data-fold="7" data-fk="fold0000x9">', /<li>.*not a direct child/],
  ['a fold line on a speaker name', '<p><strong>S:', '<p data-fold="7" data-fk="fold0000x9"><strong>S:', /a speaker name/],
  ['a key twice on one page', 'data-fk="fold0000x2"', 'data-fk="fold0000x1"', /more than once/],
  ['a fold line with an empty range', '<h2>Nothing', '<h2 data-fold="2" data-fk="fold0000x9">Nothing', /no letter or digit/],
  ['a fold line on an italic speaker name', '<p><em>PK:', '<p data-fold="8" data-fk="fold0000x9"><em>PK:', /a speaker name/],
  ['a fold line on a heading of dashes', '<h3>---', '<h3 data-fold="3" data-fk="fold0000x9">---', /the line has no letter or digit/],
];
for (const [label, from, to, expect] of foldMutations) {
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(folds, d, { recursive: true });
  wr(d, foldPage, rd(d, foldPage).replace(from, to));
  const x = run('folds.mjs', { DIST_DIR: d });
  must(`folds catches: ${label}`, x.status === 1 && expect.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}

// check:features gets a small site of its own, with a short features file: one link to a fixed page, one picked section and one feature with no link.
const feats = path.join(tmp, 'feats');
const featFile = path.join(tmp, 'features.json');
const featList = {
  title: 'Features', intro: 'What the site adds.', try: 'Try it',
  groups: [{ id: 'find', title: 'Find', features: [
    { id: 'tour', name: 'Tour', line: 'A list of picks.', href: '/tour/' },
    { id: 'folds', name: 'Folds', line: 'Fold a part away.', pick: 'folds' },
    { id: 'words', name: 'Words', line: 'No word changes.' },
    { id: 'items', name: 'Items', line: 'Long lists ({items}) go step by step.', pick: 'items' },
  ] }],
};
const featPage = (body, head = '', root = '') => `<!doctype html><html${root}><head>${head}</head><body><main>${body}</main><footer data-notice><a data-feats href="/features/">Features</a></footer></body></html>`;
const featItem = (f, href) => `<li data-feature="${f.id}"><h3 data-name>${f.name}</h3><p data-line>${f.line}</p>${href ? `<a data-try href="${href}">Try it</a>` : ''}</li>`;
const [fTour, fFolds, fWords, fItems] = featList.groups[0].features;
for (const [rel, html] of [
  ['features/index.html', featPage(`<div data-features><h1>Features</h1><p data-intro>What the site adds.</p><nav class="feat-jump"><a href="#find">Find</a></nav><section data-group="find" id="find"><h2>Find</h2><ul>${featItem(fTour, '/tour/')}${featItem(fFolds, '/v/1/s0/')}${featItem(fWords)}${featItem({ ...fItems, line: 'Long lists (s1) go step by step.' }, '/v/1/s1/')}</ul></section></div>`, '<meta name="robots" content="noindex">')],
  ['tour/index.html', featPage('<section class="tour" id="q1"></section>')],
  ['v/1/s0/index.html', featPage(`<button data-mark="s0"></button><article><div data-book>${[1, 2, 3].map((k) => `<h3 data-fold="3" data-fk="k${k}">Part ${k}</h3><p>some words of the book here</p>`).join('')}</div></article>`)],
  ['v/1/s1/index.html', featPage('<button data-mark="s1"></button><button data-para></button><button data-item-random></button><article><div data-book><ul><li>one item of a list</li></ul></div></article>', '', ' data-one data-items')],
  ['about/index.html', featPage('<p data-about-feats><a href="/features/">features page</a></p>')],
]) {
  fs.mkdirSync(path.dirname(path.join(feats, rel)), { recursive: true });
  wr(feats, rel, html);
}
fs.writeFileSync(featFile, JSON.stringify(featList));
r = run('features.mjs', { DIST_DIR: feats, FEATURES_FILE: featFile });
must('baseline features passes', r.status === 0, '\n' + r.out.slice(-800));
const featMutations = [
  ['a "Try it" link whose page lacks the proof', 'tour/index.html', 'class="tour"', 'class="other"', /tour: \/tour\/ does not hold the proof/],
  ['a feature of the file that is missing from the page', 'features/index.html', featItem(fWords), '', /features of the group "find"/],
  ['a sentence that differs from the file', 'features/index.html', 'Fold a part away.', 'Fold any part away.', /folds: \[data-line\]/],
  ['a section address in features.json', null, '"href":"/tour/"', '"href":"/v/1/s0/"', /names a section address/],
  ['the id of a section in a sentence of features.json', null, 'A list of picks.', 'A list of picks, as in s0.', /names the section "s0"/],
  ['a sentence that names a section that is not an items page', 'features/index.html', 'Long lists (s1) go', 'Long lists (s0 and s1) go', /items: \[data-line\] names "s0 and s1"/],
];
for (const [label, rel, from, to, expect] of featMutations) {
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(feats, d, { recursive: true });
  let list = featFile;
  if (rel) wr(d, rel, rd(d, rel).replace(from, to));
  else { list = path.join(d, 'features.json'); fs.writeFileSync(list, JSON.stringify(featList).replace(from, to)); }
  const x = run('features.mjs', { DIST_DIR: d, FEATURES_FILE: list });
  must(`features catches: ${label}`, x.status === 1 && expect.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}
// A change of the book: no section is a page of list items any more. The card with {items} is then gone, and that is a note, not a fault.
{
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(feats, d, { recursive: true });
  wr(d, 'v/1/s1/index.html', rd(d, 'v/1/s1/index.html').replace(' data-one data-items', ''));
  wr(d, 'features/index.html', rd(d, 'features/index.html').replace(featItem({ ...fItems, line: 'Long lists (s1) go step by step.' }, '/v/1/s1/'), ''));
  const x = run('features.mjs', { DIST_DIR: d, FEATURES_FILE: featFile });
  must('features passes with a note when no section is a page of list items', x.status === 0 && /note: items: not on the page/.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}

// check:items gets its own small site: the two listed pages, one normal section page and the page of the small practices.
const items = path.join(tmp, 'items');
const itemsPage = (route, htmlAttrs, buttons, count) => {
  fs.mkdirSync(path.join(items, route), { recursive: true });
  wr(items, `${route}/index.html`, `<!doctype html><html${htmlAttrs}><body><article class="page"><p class="lede">${buttons}</p><div class="prose" data-book><ol>${'<li>some words</li>'.repeat(count)}</ol></div></article></body></html>`);
};
const itemButtons = `<button data-para>${PARA_TEXT}<kbd>P</kbd></button><button data-item-random>${RANDOM_TEXT}</button>`;
for (const id of ITEM_IDS) itemsPage(`v/4/${id}`, ' data-one data-items', itemButtons, 60);
itemsPage('v/4/other', '', '<button data-para>Paragraph mode</button>', 60);
itemsPage('v/9/small', ' data-one', '<button data-para>One practice at a time</button>', 60);
r = run('items.mjs', { DIST_DIR: items });
must('baseline items passes', r.status === 0, '\n' + r.out.slice(-800));
const first = `v/4/${ITEM_IDS[0]}/index.html`;
const swap = (file, from, to) => (d) => wr(d, file, rd(d, file).replace(from, to));
const itemMutations = [
  ['a page that qualifies and lacks data-items', swap(first, ' data-items', ''), /no data-items/],
  ['a page that qualifies and lacks data-one', swap(first, ' data-one', ''), /no data-one/],
  ['the random button gone', swap(first, /<button data-item-random>[^<]*<\/button>/, ''), /0 of button\[data-item-random\]/],
  ['other words on the mode button', swap(first, PARA_TEXT, 'Paragraph mode'), /reads "Paragraph mode"/],
  ['data-items on a page that is not listed', swap('v/4/other/index.html', '<html', '<html data-one data-items'), /v\/4\/other\/: has data-items/],
  ['data-items on the page of the small practices', swap('v/9/small/index.html', ' data-one', ' data-one data-items'), /v\/9\/small\/: has data-items/],
  ['a listed page with too few items that keeps data-items', swap(first, /(<li>some words<\/li>){11}/, ''), /has data-items, and it is not an items page/],
];
// A change of the book is no fault: a listed page that is gone, or a normal page with too few items, passes with a note.
for (const [label, fn, expect] of [
  ['a listed page gone', (d) => fs.rmSync(path.join(d, first)), /note: no built section page/],
  ['a listed page with too few items as a normal page', (d) => wr(d, first, rd(d, first).replace(/(<li>some words<\/li>){11}/, '').replace(' data-items', '').replace(/<button data-item-random>[^<]*<\/button>/, '')), /note: .* 49 top-level list items/],
]) {
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(items, d, { recursive: true });
  fn(d);
  const x = run('items.mjs', { DIST_DIR: d });
  must(`items passes with a note: ${label}`, x.status === 0 && expect.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}
for (const [label, fn, expect] of itemMutations) {
  const d = path.join(tmp, `m${n++}`);
  fs.cpSync(items, d, { recursive: true });
  fn(d);
  const x = run('items.mjs', { DIST_DIR: d });
  must(`items catches: ${label}`, x.status === 1 && expect.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}

const repo = path.join(tmp, 'repo');
fs.mkdirSync(repo);
const genv = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const g = (...a) => execFileSync('git', ['-C', repo, ...a], { env: genv, encoding: 'utf8', stdio: 'pipe' }).trim();
g('init', '-q');
const secs = [{ id: 'a', words: 10 }, { id: 'b', words: 20 }];
const save = (m) => { fs.writeFileSync(path.join(repo, 'sections.json'), JSON.stringify(secs)); g('add', '.'); g('commit', '-q', '-m', m); };
save('one');
secs[1].words = 25; secs.push({ id: 'c', words: 5 }); save('two');
secs.shift(); save('three');
const compiler = path.join(tmp, 'compile.mjs');
fs.writeFileSync(compiler, `import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const up=process.env.UPSTREAM_DIR;const s=JSON.parse(fs.readFileSync(up+'/sections.json','utf8'));
const sha=execFileSync('git',['-C',up,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.FAIL)process.exit(3);
const vols=Array.from({length:process.env.VOLS?+process.env.VOLS:9},(_,i)=>({number:i+1,title:'v',items:i?[]:s.map(x=>({id:x.id,aliasIds:[],title:x.id,isContainer:false,wordCount:x.words,status:'ok',children:[]}))}));
fs.mkdirSync(process.env.OUT_DIR,{recursive:true});
fs.writeFileSync(process.env.OUT_DIR+'/book.json',JSON.stringify({upstream:{commitSha:sha,commitShortSha:sha.slice(0,7),commitDate:'x'},volumes:vols}));`);
const cur = path.join(tmp, 'cur');
spawnSync(process.execPath, [compiler], { env: { ...process.env, UPSTREAM_DIR: repo, OUT_DIR: cur } });
const oenv = { UPSTREAM_DIR: repo, COMPILE_SCRIPT: compiler, CURRENT_BOOK: path.join(cur, 'book.json') };
r = spawnSync(process.execPath, [path.join(here, 'older.mjs'), 'HEAD~2'], { env: { ...process.env, ...oenv }, encoding: 'utf8' });
const o1 = r.stdout + r.stderr;
must('older reports added, removed and changed', r.status === 0 && /added 1\n\s+c/.test(o1) && /removed 1\n\s+a/.test(o1) && /word count changed 1\n\s+b/.test(o1), o1);
must('older leaves no worktree behind', g('worktree', 'list').split('\n').length === 1);
r = spawnSync(process.execPath, [path.join(here, 'older.mjs'), 'HEAD~2'], { env: { ...process.env, ...oenv, FAIL: '1' }, encoding: 'utf8' });
must('older fails when the compiler fails', r.status === 1 && /exited 3/.test(r.stdout));
r = spawnSync(process.execPath, [path.join(here, 'older.mjs'), 'HEAD~2'], { env: { ...process.env, ...oenv, VOLS: '8' }, encoding: 'utf8' });
must('older fails on 8 volumes', r.status === 1 && /8 volumes/.test(r.stdout));
r = spawnSync(process.execPath, [path.join(here, 'older.mjs'), 'HEAD~40'], { env: { ...process.env, ...oenv }, encoding: 'utf8' });
must('older fails on an unknown commit', r.status === 1 && /cannot resolve/.test(r.stdout));

// check:corrections gets its own small book: one misspelt word in index.md and index.html, a list of one record, and the real apply step.
const fixBook = path.join(tmp, 'fixbook');
fs.mkdirSync(fixBook);
const bookGit = (...a) => execFileSync('git', ['-C', fixBook, ...a], { env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }, stdio: 'pipe' });
const place = (file) => {
  const bytes = Buffer.from(file);
  const p = bytes.indexOf('wrod');
  let a = 0x811c9dc5;
  for (const c of bytes.subarray(Math.max(0, p - 32), p)) a = Math.imul(a ^ c, 0x01000193) >>> 0;
  return { a, h: createHash('sha256').update(bytes.subarray(Math.max(0, p - 32), p + 36)).digest('hex').slice(0, 24), d: 4, i: 'word' };
};
const fixMd = '# a title\n\nhere is one wrod in a line of text\n';
const fixHtml = '<h1 id="a">a title</h1>\n<p>here is one wrod in a line of text</p>\n';
wr(fixBook, 'index.md', fixMd);
wr(fixBook, 'index.html', fixHtml);
wr(fixBook, 'other.md', 'another file\n');
bookGit('init', '-q');
bookGit('add', '.');
bookGit('commit', '-q', '-m', 'book');
const fixList = path.join(tmp, 'fix-list.json');
const record = { t: 'misspelt', f: 'index.md', md: place(fixMd), html: place(fixHtml) };
const writeList = (r) => fs.writeFileSync(fixList, JSON.stringify({ v: 1, base: '', window: 32, fixes: [r] }));
writeList(record);
const fenv = { UPSTREAM_DIR: fixBook, CORRECTIONS_FILE: fixList, CORRECTIONS_OUT: path.join(tmp, 'fix-counts.json'), CORRECTIONS: '1' };
const applyFix = () => spawnSync(process.execPath, ['scripts/apply-corrections.mjs'], { env: { ...process.env, ...fenv } });
applyFix();
r = run('corrections.mjs', fenv);
must('baseline corrections passes', r.status === 0 && /1 applied/.test(r.out), '\n' + r.out.slice(-800));
for (const [label, fn, expect] of [
  ['one more changed byte in a working file', () => wr(fixBook, 'index.html', rd(fixBook, 'index.html').replace('line', 'lime')), /not the original with the corrections/],
  ['a file outside the list changed', () => wr(fixBook, 'other.md', 'another pile\n'), /other\.md is not the original/],
  ['old words in a record', () => writeList({ ...record, old: 'wrod' }), /has the key\(s\) old/],
  ['a wrong count', () => wr(tmp, 'fix-counts.json', rd(tmp, 'fix-counts.json').replace('"applied":1', '"applied":2')), /the counts file says applied 2/],
]) {
  writeList(record);
  applyFix();
  fn();
  const x = run('corrections.mjs', fenv);
  must(`corrections catches: ${label}`, x.status === 1 && expect.test(x.out), `(status ${x.status}) ${x.out.slice(-500)}`);
}

if (full) {
  const fd = path.join(tmp, 'fulldist');
  buildFakeDist(upstream, fd);
  for (const c of ['text', 'links', 'notice']) {
    const x = run(`${c}.mjs`, { UPSTREAM_DIR: upstream, DIST_DIR: fd });
    must(`full oracle baseline ${c} passes`, x.status === 0, '\n' + x.out.slice(-800));
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `SELF-TEST FAIL: ${bad} problem(s)` : 'SELF-TEST PASS');
process.exit(bad ? 1 : 0);
