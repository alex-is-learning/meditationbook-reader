// Applies src/config/corrections.json to the fetched book in .upstream, before the compile step. The rules are in .claude/rules/corrections.md.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const dir = process.env.UPSTREAM_DIR ?? '.upstream';
const listFile = process.env.CORRECTIONS_FILE ?? 'src/config/corrections.json';
const outFile = process.env.CORRECTIONS_OUT ?? 'src/generated/corrections.json';
const off = process.env.CORRECTIONS === '0';
const KINDS = ['doubled', 'misspelt', 'missed', 'link'];
const HTML = 'index.html';

const uint = (x, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(x) && x >= min && x <= max;
const sideOk = (s) => !!s && uint(s.a, 0, 0xffffffff) && /^[0-9a-f]{24}$/.test(s.h) && uint(s.d) && typeof s.i === 'string' && (s.n === undefined || uint(s.n, 1));
// The new letters of a link are a piece of an address inside the page (`#id`): no colon and no slash, so a record cannot make a link that leaves the page or runs a script.
const linkOk = (r) => r.t !== 'link' || [r.md.i, r.html.i].every((i) => /^[#\w-]*$/.test(i));
const recordOk = (r) => !!r && KINDS.includes(r.t) && /^[^./\\:][^/\\:]*\.md$/.test(r.f) && sideOk(r.md) && sideOk(r.html) && linkOk(r);

let list;
try {
  list = JSON.parse(readFileSync(listFile, 'utf8'));
  if (list?.v !== 1 || typeof list.base !== 'string' || list.window !== 32 || !Array.isArray(list.fixes)) throw new Error('need v 1, base, window 32 and fixes');
  const bad = list.fixes.findIndex((r) => !recordOk(r));
  if (bad >= 0) throw new Error(`record ${bad + 1} is not of the shape of the list`);
} catch (e) {
  console.error(`corrections: ${listFile}: ${e.message}`);
  process.exit(1);
}

const git = (...a) => execFileSync('git', ['-C', dir, ...a], { maxBuffer: 1 << 28 });
const names = git('ls-files', '-z').toString().split('\0').filter((f) => f === HTML || (f.endsWith('.md') && !f.includes('/')));
const originals = new Map(names.map((f) => [f, git('show', `HEAD:${f}`)]));

// The sides to look for in each file, by the hash of the 32 bytes before the place.
const wanted = new Map();
const records = off ? [] : list.fixes.map((r) => {
  const sides = [[r.f, r.md], [HTML, r.html]].map(([file, s]) => ({ ...s, file, i: Buffer.from(s.i), n: s.n ?? 1, at: [] }));
  for (const s of sides) {
    if (!wanted.has(s.file)) wanted.set(s.file, new Map());
    const byHash = wanted.get(s.file);
    if (!byHash.has(s.a)) byHash.set(s.a, []);
    byHash.get(s.a).push(s);
  }
  return { t: r.t, sides };
});

for (const [file, byHash] of wanted) {
  const bytes = originals.get(file);
  if (!bytes) continue;
  for (let p = 0; p <= bytes.length; p++) {
    const from = p > 32 ? p - 32 : 0;
    let a = 0x811c9dc5;
    for (let k = from; k < p; k++) a = Math.imul(a ^ bytes[k], 0x01000193);
    const sides = byHash.get(a >>> 0);
    if (!sides) continue;
    for (const s of sides) {
      if (p + s.d > bytes.length) continue;
      const h = createHash('sha256').update(bytes.subarray(from, Math.min(bytes.length, p + s.d + 32))).digest('hex');
      if (h.startsWith(s.h)) s.at.push(p);
    }
  }
}

const used = records.filter((r) => r.sides.every((s) => s.at.length === s.n));
const placesOf = new Map();
for (const r of used) for (const s of r.sides) for (const p of s.at) {
  if (!placesOf.has(s.file)) placesOf.set(s.file, []);
  placesOf.get(s.file).push({ p, end: p + s.d, i: s.i, record: r });
}
const clashed = new Set();
for (const places of placesOf.values()) {
  places.sort((x, y) => x.p - y.p || x.end - y.end);
  let reach = places[0];
  for (let k = 1; k < places.length; k++) {
    const x = places[k];
    if (x.p < reach.end || x.p === places[k - 1].p) {
      clashed.add(x.record);
      clashed.add(x.p < reach.end ? reach.record : places[k - 1].record);
    }
    if (x.end > reach.end) reach = x;
  }
}
const applied = used.filter((r) => !clashed.has(r));

for (const [file, bytes] of originals) {
  const places = (placesOf.get(file) ?? []).filter((x) => !clashed.has(x.record));
  const parts = [];
  let done = 0;
  for (const x of places) {
    parts.push(bytes.subarray(done, x.p), x.i);
    done = x.end;
  }
  parts.push(bytes.subarray(done));
  writeFileSync(join(dir, file), Buffer.concat(parts));
}

const counts = { total: list.fixes.length, applied: applied.length, dropped: off ? 0 : list.fixes.length - applied.length };
for (const t of KINDS) counts[t] = applied.filter((r) => r.t === t).length;
// What the title page says: the changed places of the book's text. One record can stand for the same slip in two places, and a link is no typo.
counts.typos = applied.filter((r) => r.t !== 'link').reduce((n, r) => n + r.sides[0].at.length, 0);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(counts)}\n`);
console.log(`corrections${off ? ' (off)' : ''}: ${counts.total} in the list, ${counts.applied} applied, ${counts.dropped} dropped; ${KINDS.map((t) => `${t} ${counts[t]}`).join(', ')}`);
