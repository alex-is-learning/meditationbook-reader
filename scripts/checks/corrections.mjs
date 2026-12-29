// Second opinion on the corrections. It finds each place of the list again in the original bytes, by the rules of .claude/rules/corrections.md, and imports nothing from the apply step or the compiler.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { report, upstreamDir } from './lib.mjs';

const up = upstreamDir();
const listFile = resolve(process.env.CORRECTIONS_FILE ?? 'src/config/corrections.json');
const countsFile = resolve(process.env.CORRECTIONS_OUT ?? 'src/generated/corrections.json');
const off = process.env.CORRECTIONS === '0';
const faults = [];
const notes = [];
const KINDS = ['doubled', 'misspelt', 'missed', 'link'];
const PAGE = 'index.html';

// a. The shape, which is the proof that the list holds no text of the book.
const list = JSON.parse(readFileSync(listFile, 'utf8'));
const only = (o, keys, what) => { const more = Object.keys(o).filter((k) => !keys.includes(k)); if (more.length) faults.push(`${what} has the key(s) ${more.join(', ')}`); };
const whole = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
only(list, ['v', 'base', 'window', 'fixes'], 'the list');
if (list.v !== 1 || list.window !== 32) faults.push('the list needs v 1 and window 32');
if (typeof list.base !== 'string' || !/^([0-9a-f]{7,40})?$/.test(list.base)) faults.push('base is not a commit id');
const fixes = Array.isArray(list.fixes) ? list.fixes : [];
if (!Array.isArray(list.fixes)) faults.push('fixes is not a list');
fixes.forEach((r, k) => {
  const who = `record ${k + 1}`;
  only(r, ['t', 'f', 'md', 'html'], who);
  if (!KINDS.includes(r.t)) faults.push(`${who}: t is not one of the four kinds`);
  if (typeof r.f !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,80}\.md$/.test(r.f)) faults.push(`${who}: f is not a plain .md file name`);
  for (const name of ['md', 'html']) {
    const s = r[name];
    if (!s || typeof s !== 'object') { faults.push(`${who}: no ${name} side`); continue; }
    only(s, ['a', 'h', 'd', 'i', 'n'], `${who}, ${name}`);
    if (!whole(s.a, 0, 0xffffffff)) faults.push(`${who}, ${name}: a is not an unsigned 32-bit integer`);
    if (typeof s.h !== 'string' || !/^[0-9a-f]{24}$/.test(s.h)) faults.push(`${who}, ${name}: h is not 24 hex characters`);
    if (!whole(s.d, 0, 120)) faults.push(`${who}, ${name}: d is not an integer from 0 to 120`);
    if (s.n !== undefined && !whole(s.n, 1, 1000)) faults.push(`${who}, ${name}: n is not a count`);
    const max = r.t === 'link' ? 120 : 40;
    if (typeof s.i !== 'string' || Buffer.byteLength(s.i) > max) faults.push(`${who}, ${name}: i is not a string of at most ${max} bytes`);
    else if (r.t === 'link' ? !/^[#\w-]*$/.test(s.i) : /[<>]/.test(s.i)) faults.push(`${who}, ${name}: i holds a character that can change the markup, or for a link a character that is not of an address in the page`);
  }
});
if (faults.length) {
  report('corrections', faults);
  process.exit(1);
}

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { maxBuffer: 1 << 28, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
const trackedOf = (dir) => git(dir, 'ls-files', '-z').toString().split('\0').filter(Boolean);
const originalsOf = (dir) => new Map(trackedOf(dir).map((f) => [f, git(dir, 'show', `HEAD:${f}`)]));

const fnv = (bytes, from, to) => {
  let x = 0x811c9dc5n;
  for (let k = from; k < to; k++) x = ((x ^ BigInt(bytes[k])) * 0x01000193n) & 0xffffffffn;
  return Number(x);
};
// The same FNV-1a in 32-bit arithmetic, for the pass over each offset. The BigInt one above proves it on each match.
const fnvFast = (bytes, from, to) => {
  let x = 0x811c9dc5;
  for (let k = from; k < to; k++) x = Math.imul(x ^ bytes[k], 0x01000193) >>> 0;
  return x;
};
const hashes = new Map();
const hashIndex = (bytes, asked) => {
  if (hashes.has(bytes)) return hashes.get(bytes);
  const at = new Map();
  for (let p = 0; p <= bytes.length; p++) {
    const x = fnvFast(bytes, Math.max(0, p - 32), p);
    if (!asked.has(x)) continue;
    if (!at.has(x)) at.set(x, []);
    at.get(x).push(p);
  }
  hashes.set(bytes, at);
  return at;
};
const askedHashes = new Set(fixes.flatMap((r) => [r.md.a, r.html.a]));

// The rule of the apply step, written again.
function ruled(originals) {
  const recs = (off ? [] : fixes).map((r, k) => {
    const sides = [[r.f, r.md], [PAGE, r.html]].map(([file, s]) => {
      const bytes = originals.get(file);
      const places = !bytes ? [] : (hashIndex(bytes, askedHashes).get(s.a) ?? []).filter((p) => {
        if (p + s.d > bytes.length) return false;
        const joined = Buffer.concat([bytes.subarray(Math.max(0, p - 32), p), bytes.subarray(p, p + s.d), bytes.subarray(p + s.d, p + s.d + 32)]);
        if (createHash('sha256').update(joined).digest('hex').slice(0, 24) !== s.h) return false;
        if (fnv(bytes, Math.max(0, p - 32), p) !== s.a) faults.push(`record ${k + 1}: the two FNV-1a functions differ`);
        return true;
      });
      return { file, d: s.d, add: Buffer.from(s.i), places, full: places.length === (s.n ?? 1) };
    });
    return { k, t: r.t, sides, used: sides.every((s) => s.full) };
  });
  const perFile = new Map();
  for (const r of recs.filter((x) => x.used)) for (const s of r.sides) for (const p of s.places) {
    if (!perFile.has(s.file)) perFile.set(s.file, []);
    perFile.get(s.file).push({ p, d: s.d, add: s.add, r });
  }
  const clashed = new Set();
  for (const all of perFile.values()) {
    all.sort((x, y) => x.p - y.p);
    all.forEach((x, i) => {
      for (let j = i + 1; j < all.length && all[j].p <= x.p + x.d; j++) {
        if (all[j].p < x.p + x.d || all[j].p === x.p) { clashed.add(x.r); clashed.add(all[j].r); }
      }
    });
  }
  const applied = recs.filter((r) => r.used && !clashed.has(r));
  const changes = new Map([...perFile].map(([f, all]) => [f, all.filter((x) => !clashed.has(x.r))]));
  const files = new Map();
  for (const [f, bytes] of originals) {
    let now = bytes;
    for (const x of [...(changes.get(f) ?? [])].reverse()) now = Buffer.concat([now.subarray(0, x.p), x.add, now.subarray(x.p + x.d)]);
    files.set(f, now);
  }
  return { recs, applied, changes, files };
}

// b. The working files are the original files with the rule applied, byte for byte.
const originals = originalsOf(up);
const want = ruled(originals);
for (const [f, bytes] of want.files) {
  const path = join(up, f);
  const have = existsSync(path) ? readFileSync(path) : null;
  if (!have?.equals(bytes)) {
    let at = 0;
    while (have && at < have.length && have[at] === bytes[at]) at++;
    faults.push(`${f} is not the original with the corrections of the list (${have ? `first difference at byte ${at}` : 'the file is gone'})`);
  }
}

// c. The counts.
const expectCounts = { total: fixes.length, applied: want.applied.length, dropped: off ? 0 : fixes.length - want.applied.length, ...Object.fromEntries(KINDS.map((t) => [t, want.applied.filter((r) => r.t === t).length])), typos: want.applied.filter((r) => r.t !== 'link').reduce((n, r) => n + r.sides[0].places.length, 0) };
const counts = existsSync(countsFile) ? JSON.parse(readFileSync(countsFile, 'utf8')) : null;
if (!counts) faults.push(`no counts file ${countsFile}`);
else for (const k of new Set([...Object.keys(expectCounts), ...Object.keys(counts)])) if (counts[k] !== expectCounts[k]) faults.push(`the counts file says ${k} ${counts[k]}, this check counts ${expectCounts[k]}`);

// d. No correction changes markup in his page, but for the address of a link, and no id changes.
const TAGS = new Set('a abbr b base blockquote body br button caption center cite code col colgroup dd del div dl dt em figure font footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins label li link main mark meta nav noscript ol option p pre q s script section small source span strong style sub summary sup svg path table tbody td textarea tfoot th thead title tr u ul'.split(' '));
const markup = (bytes) => {
  const text = bytes.toString('latin1');
  const tags = [];
  const hrefs = [];
  for (const m of text.matchAll(/<!--[\s\S]*?-->|<\/?([a-zA-Z][\w-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/g)) {
    if (m[1] !== undefined && !TAGS.has(m[1].toLowerCase())) continue;
    tags.push([m.index, m.index + m[0].length]);
    for (const h of m[0].matchAll(/(?<=\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/dg)) {
      const [from, to] = h.indices[1] ?? h.indices[2] ?? h.indices[3];
      hrefs.push([m.index + from, m.index + to]);
    }
  }
  return { tags, hrefs };
};
const page = originals.get(PAGE);
if (page && (want.changes.get(PAGE) ?? []).length) {
  const { tags, hrefs } = markup(page);
  for (const x of want.changes.get(PAGE)) {
    const end = x.p + x.d;
    if (x.r.t === 'link') {
      if (!hrefs.some(([from, to]) => x.p >= from && end <= to)) faults.push(`record ${x.r.k + 1}: a link correction at byte ${x.p} of ${PAGE} is not inside the value of an href`);
    } else if (tags.some(([from, to]) => x.p < to && end > from)) faults.push(`record ${x.r.k + 1}: the place at byte ${x.p} of ${PAGE} is inside a tag`);
  }
}
const idsOf = (bytes) => [...bytes.toString('utf8').matchAll(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((m) => m[1] ?? m[2] ?? m[3]).join('\n');
for (const f of originals.keys()) {
  if (f !== PAGE && !f.endsWith('.md')) continue;
  const path = join(up, f);
  if (existsSync(path) && idsOf(readFileSync(path)) !== idsOf(originals.get(f))) faults.push(`${f}: the list of id values changed`);
}

// e. A place that changes in the book drops out. A copy of the book gets one changed byte next to one place, and the real apply step runs on it.
const near = (x, y) => x.p <= y.p + y.d + 33 && y.p <= x.p + x.d + 33;
const all = want.recs.flatMap((r) => r.sides.flatMap((s) => s.places.map((p) => ({ file: s.file, p, d: s.d, r }))));
const alone = want.applied.find((r) => all.filter((x) => x.r === r).every((x) => all.every((y) => y === x || y.file !== x.file || !near(x, y))));
if (!fixes.length || off) notes.push('the step on a changed copy did not run: no record is in use');
else if (!alone) notes.push('the step on a changed copy did not run: each used record has another one next to it');
else if (!faults.length) {
  const tmp = mkdtempSync(join(tmpdir(), 'corrections-'));
  try {
    const copy = join(tmp, 'up');
    cpSync(up, copy, { recursive: true });
    const spot = all.find((x) => x.r === alone && x.file !== PAGE);
    const changed = Buffer.from(originals.get(spot.file));
    const at = spot.p > 0 ? spot.p - 1 : spot.p + spot.d;
    changed[at] = changed[at] === 0x7e ? 0x5e : 0x7e;
    for (const [f, bytes] of originals) writeFileSync(join(copy, f), f === spot.file ? changed : bytes);
    git(copy, 'commit', '-q', '-a', '-m', 'one changed byte');
    const out = join(tmp, 'counts.json');
    const r = spawnSync(process.execPath, ['scripts/apply-corrections.mjs'], { env: { ...process.env, UPSTREAM_DIR: copy, CORRECTIONS_OUT: out, CORRECTIONS_FILE: listFile }, encoding: 'utf8' });
    if (r.status !== 0) faults.push(`on a changed copy the apply step exited ${r.status}: ${r.stderr.trim()}`);
    else {
      const then = JSON.parse(readFileSync(out, 'utf8'));
      if (then.dropped !== expectCounts.dropped + 1 || then.applied !== expectCounts.applied - 1) faults.push(`on a changed copy: ${then.applied} applied and ${then.dropped} dropped, need ${expectCounts.applied - 1} and ${expectCounts.dropped + 1}`);
      for (const side of alone.sides) {
        const before = side.file === spot.file ? changed : originals.get(side.file);
        const now = readFileSync(join(copy, side.file));
        for (const p of side.places) {
          const shift = (want.changes.get(side.file) ?? []).filter((x) => x.r !== alone && x.p < p).reduce((n, x) => n + x.add.length - x.d, 0);
          if (!now.subarray(p + shift, p + shift + side.d + 32).equals(before.subarray(p, p + side.d + 32))) faults.push(`on a changed copy the record that dropped still changed ${side.file} at byte ${p}`);
        }
      }
      notes.push(`one changed byte in a copy of ${spot.file}: record ${alone.k + 1} dropped out of it and of ${PAGE}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
notes.push(`${fixes.length} records, ${want.applied.length} applied, ${off ? 0 : fixes.length - want.applied.length} dropped; ${originals.size} files of the book compared`);
report('corrections', faults, notes);
