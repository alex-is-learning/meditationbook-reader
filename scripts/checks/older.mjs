import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { upstreamDir, report } from './lib.mjs';

const rev = process.argv[2] || 'HEAD~10';
const up = upstreamDir();
const compiler = path.resolve(process.env.COMPILE_SCRIPT || 'scripts/compile-book.mjs');
const currentFile = path.resolve(process.env.CURRENT_BOOK || 'src/generated/book.json');
const faults = [];
const notes = [];
const git = (...a) => execFileSync('git', ['-C', up, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let older, olderSha;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'older-'));
const wt = path.join(tmp, 'wt');
const out = path.join(tmp, 'out');
let added = false;
try {
  try { olderSha = git('rev-parse', '--verify', `${rev}^{commit}`); } catch (e) {
    throw new Error(`cannot resolve ${rev} in ${up} (shallow clone too short?): ${String(e.stderr || e.message).trim()}`);
  }
  git('worktree', 'add', '--detach', wt, olderSha);
  added = true;
  fs.mkdirSync(out, { recursive: true });
  const r = spawnSync(process.execPath, [compiler], { env: { ...process.env, UPSTREAM_DIR: wt, OUT_DIR: out }, cwd: process.cwd(), encoding: 'utf8' });
  if (r.status !== 0) {
    faults.push(`compiler exited ${r.status} on ${olderSha.slice(0, 7)}: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-6).join(' / ')}`);
  } else {
    const f = path.join(out, 'book.json');
    if (!fs.existsSync(f)) faults.push(`compiler wrote no ${f}`);
    else older = JSON.parse(fs.readFileSync(f, 'utf8'));
  }
} catch (e) {
  faults.push(e.message);
} finally {
  if (added) { try { git('worktree', 'remove', '--force', wt); } catch { fs.rmSync(wt, { recursive: true, force: true }); } try { git('worktree', 'prune'); } catch {} }
  fs.rmSync(tmp, { recursive: true, force: true });
}

const flat = (book) => {
  const m = new Map();
  const dup = [];
  const rec = (n, vol) => {
    if (m.has(n.id)) dup.push(n.id);
    m.set(n.id, { words: n.wordCount, title: n.title, vol });
    (n.children || []).forEach((c) => rec(c, vol));
  };
  for (const v of book.volumes) v.items.forEach((n) => rec(n, v.number));
  return { m, dup };
};

if (older) {
  if (!fs.existsSync(currentFile)) faults.push(`no current ${currentFile}; run the compiler first`);
  else {
    const cur = JSON.parse(fs.readFileSync(currentFile, 'utf8'));
    for (const [name, b] of [['older', older], ['current', cur]]) {
      if (b.volumes?.length !== 9) faults.push(`${name} book.json has ${b.volumes?.length} volumes, need 9`);
    }
    if (older.upstream?.commitSha !== olderSha) faults.push(`older book.json says upstream ${older.upstream?.commitSha?.slice(0, 7)}, but the compiler was pointed at ${olderSha.slice(0, 7)}`);
    let head = null;
    try { head = git('rev-parse', 'HEAD'); } catch {}
    if (head && cur.upstream?.commitSha !== head) notes.push(`current book.json is from ${cur.upstream?.commitSha?.slice(0, 7)}, upstream HEAD is ${head.slice(0, 7)} (stale)`);
    const a = flat(older), b = flat(cur);
    for (const [n, x] of [['older', a], ['current', b]]) if (x.dup.length) faults.push(`${n} book.json repeats section id(s): ${[...new Set(x.dup)].slice(0, 8).join(', ')}`);
    const add = [...b.m.keys()].filter((k) => !a.m.has(k));
    const rem = [...a.m.keys()].filter((k) => !b.m.has(k));
    const chg = [...b.m.keys()].filter((k) => a.m.has(k) && a.m.get(k).words !== b.m.get(k).words);
    const show = (xs, f) => xs.slice(0, 40).map(f).join('\n    ') + (xs.length > 40 ? `\n    ... and ${xs.length - 40} more` : '');
    console.log(`older ${olderSha.slice(0, 7)} (${rev}): ${a.m.size} sections; current ${cur.upstream?.commitShortSha}: ${b.m.size} sections`);
    console.log(`added ${add.length}${add.length ? '\n    ' + show(add, (k) => `${k} "${b.m.get(k).title}" ${b.m.get(k).words}w`) : ''}`);
    console.log(`removed ${rem.length}${rem.length ? '\n    ' + show(rem, (k) => `${k} "${a.m.get(k).title}" ${a.m.get(k).words}w`) : ''}`);
    console.log(`word count changed ${chg.length}${chg.length ? '\n    ' + show(chg, (k) => `${k} "${b.m.get(k).title}" ${a.m.get(k).words}w -> ${b.m.get(k).words}w`) : ''}`);
  }
}
report('older', faults, notes);
