// Changes a copy of the book in the ways that can break the compiler, then makes sure that no word is lost and no code gets in.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const UP = process.env.UPSTREAM_DIR ?? '.upstream';
const dir = join(tmpdir(), 'meditationbook-altered-text');
const up = join(dir, 'up');
const out = join(dir, 'out');
let bad = 0;

function run(name, changes, test) {
  cpSync(UP, up, { recursive: true, filter: (f) => !f.endsWith('.git') });
  for (const [file, change] of Object.entries(changes)) {
    const before = typeof change === 'string' ? '' : readFileSync(join(up, file), 'utf8');
    const after = typeof change === 'string' ? change : change(before);
    if (after === before) throw new Error(`${name}: the change to ${file} did nothing`);
    writeFileSync(join(up, file), after);
  }
  execFileSync('node', ['scripts/compile-book.mjs'], { env: { ...process.env, UPSTREAM_DIR: up, OUT_DIR: out, GIT_DIR: resolve(UP, '.git') } });
  const book = JSON.parse(readFileSync(join(out, 'book.json'), 'utf8'));
  const { warnings } = JSON.parse(readFileSync(join(out, 'warnings.json'), 'utf8'));
  const flat = (nodes) => nodes.flatMap((n) => [n, ...flat(n.children)]);
  const sections = book.volumes.flatMap((v) => flat(v.items));
  const html = sections.flatMap((s) => [s.headingHtml, s.html, ...s.subItems.flatMap((i) => [i.headingHtml, i.html])]).join('\n');
  const faults = test({ book, sections, html, warned: (kind, text) => warnings.some((w) => w.kind === kind && w.message.includes(text)) }).filter(([, good]) => !good).map(([what]) => what);
  if (faults.length) bad++;
  console.log(`${faults.length ? 'FAIL' : 'ok  '} ${name}${faults.length ? `: ${faults.join('; ')}` : ''}`);
}

const addFile = (name) => (s) => s.replace(' footer.md', ` ${name} footer.md`);
const afterHeading = (id, text) => (s) => s.replace(new RegExp(`^# .*id="${id}".*$`, 'm'), (l) => `${l}\n\n${text}\n`);

const hostile = ['<script>alert(1)</script>', '\\\\<script>alert(2)//\\\\</script>', '\\\\<iframe src="https://example.com">', '\\\\<base href="https://example.com/">', '<b onclick="alert(3)">zebra-b</b>', '[zebra-link](javascript:alert(4))', '<a href=" javascript:alert(5)">zebra-a</a>', '\\\\<svg onload=alert(6)>', '<img src=x onerror=alert(7)>', 'zebra-end'];
run('code in the text stays text', { 'index.md': afterHeading('p2', hostile.join('\n\n')) }, ({ html }) => [
  ['an element outside the list', !/<(script|iframe|base|svg|img|style|link|meta|object|embed|form)\b/i.test(html)],
  ['an event attribute', !/<[^>]+\son\w+=/i.test(html)],
  ['a javascript link', !/href="\s*javascript:/i.test(html)],
  ['text after the code is gone', ['zebra-b', 'zebra-link', 'zebra-a', 'zebra-end'].every((w) => html.includes(w))],
]);

run('an appendix file with no id', { 'm.sh': addFile('new_one.md'), 'new_one.md': '# a new appendix\n\nzebra-one\n' }, ({ html, sections, warned }) => [
  ['lost', html.includes('zebra-one')], ['no page', sections.some((s) => s.id === 'new_one')], ['no warning', warned('file', 'new_one.md')],
]);
run('an appendix file with no heading', { 'm.sh': addFile('new_two.md'), 'new_two.md': 'zebra-two\n' }, ({ html, warned }) => [
  ['lost', html.includes('zebra-two')], ['no warning', warned('file', 'new_two.md')],
]);

const row = '* <a id="zh" href="#zebra-part">zebra part</a>\n';
const part = '\n# <a id="zebra-part" href="#zebra-part">zebra part:</a>\n\nzebra-text\n';
const firstVolume = /^\* <a id="[^"]+" href="#preliminary-and-introductory-things">/m;
run('a new contents entry before volume 1', { 'index.md': (s) => s.replace(firstVolume, (l) => row + l) + part }, ({ html, warned }) => [
  ['lost', html.includes('zebra-text')], ['wrong warning', warned('volume', 'zebra part') && !warned('orphan', 'zebra part')],
]);
run('a new contents entry after volume 1', { 'index.md': (s) => s.replace(/^\* <a id="[^"]+" href="#practice-preliminaries">/m, (l) => row + l) + part }, ({ html, warned }) => [
  ['lost', html.includes('zebra-text')], ['no warning', warned('volume', 'zebra part')],
]);
run('a section that left the contents list', { 'index.md': (s) => s.replace(/^\t+\* <a id="[^"]+" href="#p39">.*\n/m, '') }, ({ sections, warned }) => [
  ['lost', sections.some((s) => s.id === 'p39')], ['no warning', warned('orphan', 'p39')],
]);
run('a volume with a new address', { 'index.md': (s) => s.replaceAll('practice-preliminaries', 'zebra-preliminaries') }, ({ sections, warned }) => [
  ['lost', sections.some((s) => s.volume === 0)], ['no warning', warned('volume', 'Volume 3')],
]);

console.log(bad ? `${bad} failed` : 'PASS altered');
process.exit(bad ? 1 : 0);
