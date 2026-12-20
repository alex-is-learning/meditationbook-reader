// Tells the site once that a highlight exists, so that "most highlighted" can count it. The request holds a section id and paragraph keys, never words or a reader.
import { textOf, locate } from './hl-text.js';
import { keysOf } from './hl-blocks.js';
import { hlOf, hlSet } from './hl-store.js';

const section = document.querySelector('[data-mark]')?.dataset.mark;
const WAIT = 10 * 60 * 1000;

async function count() {
  const old = hlOf(section).filter((e) => !e.k && Date.now() - Date.parse(e.at) > WAIT).slice(0, 3);
  if (!old.length) return;
  const index = textOf(document.querySelector('article.page'));
  for (const e of old) {
    const at = locate(index.text, e);
    if (!at) continue;
    const k = keysOf(index, at.start, at.end);
    if (!k.length) continue;
    let status;
    try {
      status = (await fetch('/api/popular/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ s: section, k }) })).status;
    } catch { return; }
    // 400, 413 and 507 will not change on a second try, so the highlight is handled. Another status (429, 5xx) is tried again at a later page view.
    if (![200, 400, 413, 507].includes(status)) return;
    hlSet(e.id, { k: 1 });
    if (status === 507) return;
  }
}

if (document.querySelector('article.page') && section) setTimeout(() => count().catch(() => {}), 1500);
