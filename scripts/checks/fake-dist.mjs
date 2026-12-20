import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { donateOf } from './lib.mjs';

const BOILER = [
  /^<p>\[<a href="[^"]*">Go up to this (?:section's|appendix') line in the (?:Full|Appendix) Table of Contents<\/a>\]\[<a href="[^"]*">Go to the Partial Guided Tour \(in the Quick Start Guide\)<\/a>\]<\/p>$/,
  /^<p>\[<a href="[^"]*">Click to go back to the corresponding entry in the "auxiliary names" appendix<\/a>\]<\/p>$/,
  /^<p>\[This \(super\)section intentionally left blank\. Scroll down for the contentful subsections!\]<\/p>$/,
];

export function splitRaw(html) {
  const first = html.indexOf('<center>');
  const header = html.slice(0, first);
  const end = html.lastIndexOf('</body>');
  const re = /^<h1/gm;
  re.lastIndex = first;
  const cuts = [];
  let m;
  while ((m = re.exec(html))) cuts.push(m.index);
  const sections = cuts.map((c, i) => {
    const s = i === 0 ? first : c;
    const e = i + 1 < cuts.length ? cuts[i + 1] : end;
    const raw = html.slice(s, e);
    const own = (raw.match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0].match(/id="([^"]+)"/) || [])[1];
    const any = (raw.match(/<[a-zA-Z][^<>]*?\sid="([^"]+)"/) || [])[1];
    return { raw, slug: own || any || `s${i}`, hasId: !!(own || any) };
  });
  return { header, sections, tail: html.slice(end) };
}

export function makeMiniUpstream(srcHtml, outDir, picks) {
  const { header, sections, tail } = splitRaw(srcHtml);
  const chosen = sections.filter((s, i) => i < 30 || picks.includes(s.slug));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), header + chosen.map((s) => s.raw).join('') + tail);
  const env = { ...process.env, GIT_AUTHOR_DATE: '2026-12-03T10:00:00Z', GIT_COMMITTER_DATE: '2026-12-03T10:00:00Z', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const g = (...a) => execFileSync('git', ['-C', outDir, ...a], { env, stdio: 'pipe' });
  g('init', '-q');
  g('add', '.');
  g('commit', '-q', '-m', 'mini');
}

export function buildFakeDist(upstreamDir, outDir, { aliases = true } = {}) {
  const html = fs.readFileSync(path.join(upstreamDir, 'index.html'), 'utf8');
  const { sections } = splitRaw(html);
  const git = (...a) => execFileSync('git', ['-C', upstreamDir, ...a], { encoding: 'utf8' }).trim();
  const sha = git('log', '-1', '--format=%H').slice(0, 7);
  const date = git('log', '-1', '--format=%cs');
  const tocIdx = sections.findIndex((s) => s.slug === '11');
  const used = new Set();
  const place = sections.map((s, i) => {
    if (i < tocIdx) return { route: '/start/', file: 'start/index.html' };
    if (i === tocIdx) return { route: '/contents/', file: 'contents/index.html' };
    const k = i - tocIdx - 1;
    const n = 1 + Math.floor((k * 9) / Math.max(1, sections.length - tocIdx - 1));
    let slug = s.slug.replace(/[^A-Za-z0-9_-]/g, '_');
    while (used.has(slug.toLowerCase())) slug += 'x';
    used.add(slug.toLowerCase());
    return { route: `/v/${n}/${slug}/`, file: `v/${n}/${slug}/index.html`, n, slug };
  });
  const firstRoute = new Map();
  sections.forEach((s, i) => {
    for (const m of s.raw.matchAll(/<[a-zA-Z][^<>]*?\sid="([^"]*)"/g)) if (!firstRoute.has(m[1])) firstRoute.set(m[1], place[i].route);
  });
  const pageHtml = new Map();
  const pageIds = new Map();
  const canonicalOf = new Map();
  sections.forEach((s, i) => {
    const pl = place[i];
    const seen = pageIds.get(pl.file) || new Set();
    pageIds.set(pl.file, seen);
    let raw = s.raw.split('\n').filter((l) => !BOILER.some((r) => r.test(l))).join('\n');
    raw = raw.replace(/(<[a-zA-Z][^<>]*?\s)id="([^"]*)"/g, (all, pre, id) => {
      if (aliases && id === '1auxiliary') return pre + 'data-oid="1auxiliary"';
      if (seen.has(id)) return pre + `data-oid="${id}"`;
      seen.add(id);
      return all;
    });
    raw = raw.replace(/<a ([^<>]*?)href=(?:"([^"]*)"|([^\s<>"]+))([^<>]*)>/g, (all, a, h1, h2, b) => {
      const href = h1 ?? h2;
      if (href.startsWith('#')) {
        const id = href.slice(1);
        const route = firstRoute.get(id);
        if (!route) return `<a ${a}${b}>`;
        return `<a ${a}href="${route}#${id}"${b}>`;
      }
      if (/^(https?:|mailto:)/.test(href)) return all;
      return `<a ${a}${b}>`;
    });
    const prev = pageHtml.get(pl.file) || '';
    pageHtml.set(pl.file, prev + `<div data-book>${raw}</div>\n`);
    if (!canonicalOf.has(pl.file)) canonicalOf.set(pl.file, s.hasId ? s.slug : null);
  });
  const chrome = (title, canon, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body>
<header><a href="/">Home</a> <a data-canonical href="${canon}">Read on meditationbook.page</a></header>
<p data-notice>This is an unofficial, non-commercial reader for a book by meditationstuff.</p>
<p>${donateOf(html).map((h) => `<a data-donate href="${h}">Donate</a>`).join(' ')}</p>
<p data-commit>${sha} · ${date}</p>
${body}
</body></html>`;
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(outDir, file)), { recursive: true });
    fs.writeFileSync(path.join(outDir, file), content);
  };
  const vols = new Map();
  for (const [file, body] of pageHtml) {
    const slug = canonicalOf.get(file);
    const canon = file === 'start/index.html' || slug === null ? 'https://meditationbook.page/' : `https://meditationbook.page/#${slug}`;
    write(file, chrome(file, canon, body + (file === 'start/index.html' ? '<span id="work-in-progress-note"></span>' : '')));
    const m = file.match(/^v\/(\d+)\/([^/]+)\//);
    if (m) { if (!vols.has(m[1])) vols.set(m[1], []); vols.get(m[1]).push(m[2]); }
  }
  for (const [n, slugs] of vols) {
    write(`v/${n}/index.html`, chrome(`Volume ${n}`, 'https://meditationbook.page/', `<h1>Volume ${n}</h1><ul>${slugs.map((s) => `<li><a href="/v/${n}/${s}/">${s}</a></li>`).join('')}</ul>`));
  }
  write('index.html', chrome('Home', 'https://meditationbook.page/', `<ul>${[...vols.keys()].map((n) => `<li><a href="/v/${n}/">Volume ${n}</a></li>`).join('')}</ul><a href="/start/">Start</a> <a href="/contents/">Contents</a>`));
  const anchors = {};
  if (aliases) {
    const i = sections.findIndex((s) => /id="1auxiliary"/.test(s.raw));
    if (i >= 0) anchors['1auxiliary'] = `${place[i].route}#do-less`;
  }
  write('anchors.json', JSON.stringify(anchors));
}
