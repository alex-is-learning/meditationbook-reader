import { load } from 'cheerio';
import { bySection } from './book.js';

// The sections that are one long list, so their page can show one top-level list item at a time, as the page of small practices does (para.js).
export const ITEM_SECTIONS = ['p3', 'p8'];
export const ONE_LABEL = 'One at a time';
export const RANDOM_LABEL = 'Random one';
const MIN_ITEMS = 50;

const pages = new Set(ITEM_SECTIONS.filter((id) => {
  const $ = load(bySection.get(id)?.html ?? '', null, false);
  const n = $.root().children('ul, ol').children('li').length;
  if (n < MIN_ITEMS) console.warn(`WARNING: "${id}" has ${n} top-level list items, so it is a normal section page. See ITEM_SECTIONS in src/lib/items.js.`);
  return n >= MIN_ITEMS;
}));
export const hasItems = (s) => pages.has(s.id);
