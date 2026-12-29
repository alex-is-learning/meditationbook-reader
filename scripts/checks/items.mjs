// The pages where one top-level list item is one step. The rule is worked out again from dist/ alone:
// which section pages must carry data-one, data-items and the two buttons, and that no other page does.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { distDir, listFiles, kids, attr, hasAttr, routeOf, report } from './lib.mjs';

export const PARA_TEXT = 'One at a time';
export const RANDOM_TEXT = 'Random one';
export const ITEM_IDS = ['p3', 'p8'];
const MIN_ITEMS = 50;

const classes = (n) => (attr(n, 'class') ?? '').split(/\s+/);
// The key letter in a button is not part of its words.
const textOf = (n) => (n.nodeName === '#text' ? n.value : n.tagName === 'kbd' ? '' : kids(n).map(textOf).join(''));
const squash = (s) => s.replace(/\s+/g, ' ').trim();

export function readPage(html) {
  const page = { one: false, items: false, para: [], random: [], count: 0 };
  (function rec(n, up) {
    if (n.tagName) {
      if (n.tagName === 'html') { page.one = hasAttr(n, 'data-one'); page.items = hasAttr(n, 'data-items'); }
      const button = () => ({ text: squash(textOf(n)), lede: up.some((a) => classes(a).includes('lede')) });
      if (n.tagName === 'button' && hasAttr(n, 'data-para')) page.para.push(button());
      if (n.tagName === 'button' && hasAttr(n, 'data-item-random')) page.random.push(button());
      const [book, list] = up.slice(-2);
      if (n.tagName === 'li' && ['ul', 'ol'].includes(list?.tagName) && classes(book ?? {}).includes('prose') && hasAttr(book, 'data-book')) page.count++;
    }
    const next = n.tagName ? [...up, n] : up;
    kids(n).forEach((c) => rec(c, next));
  })(parse(html), []);
  return page;
}

function main() {
  const dir = distDir();
  const faults = [], counts = new Map();
  for (const rel of listFiles(dir).filter((f) => f.endsWith('.html') && !f.startsWith('pagefind/'))) {
    const html = fs.readFileSync(path.join(dir, rel), 'utf8');
    const id = /^v\/[^/]+\/([^/]+)\/index\.html$/.exec(rel)?.[1];
    const listed = ITEM_IDS.includes(id);
    if (!listed && !/data-items|data-item-random/.test(html)) continue;
    const route = routeOf(rel);
    const fault = (msg) => faults.push(`${route}: ${msg}`);
    const page = readPage(html);
    if (listed) counts.set(id, page.count);
    if (listed && page.count >= MIN_ITEMS) {
      if (!page.one) fault('has no data-one on <html>');
      if (!page.items) fault('has no data-items on <html>');
      for (const [name, got, want] of [['button[data-para]', page.para, PARA_TEXT], ['button[data-item-random]', page.random, RANDOM_TEXT]]) {
        if (got.length !== 1) fault(`has ${got.length} of ${name}, wants 1`);
        else if (got[0].text !== want) fault(`${name} reads "${got[0].text}", wants "${want}"`);
        else if (!got[0].lede) fault(`${name} is not in the first line of the page`);
      }
    } else {
      if (page.items) fault('has data-items, and it is not an items page');
      if (page.random.length) fault('has button[data-item-random], and it is not an items page');
    }
  }
  // A change of the book is no fault: the page is then a normal section page, and the daily sync goes on.
  const notes = ITEM_IDS.filter((id) => !(counts.get(id) >= MIN_ITEMS)).map((id) => (counts.has(id)
    ? `${id} has ${counts.get(id)} top-level list items, under ${MIN_ITEMS}, so it is a normal section page`
    : `no built section page ends with /${id}/`));
  report(`items (${ITEM_IDS.map((id) => `${id}: ${counts.get(id) ?? 'no page'}`).join(', ')})`, faults, notes);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
