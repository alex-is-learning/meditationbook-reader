import glossary from '../config/glossary.json';
import { bySection } from '../lib/book.js';
import { guideOf } from '../lib/glossary.js';

const cards = {};
for (const t of glossary.terms) {
  if (t.hover === false) continue;
  const see = (t.see ?? []).map((id) => bySection.get(id)).filter(Boolean).map((s) => ({ href: s.route, title: s.title }));
  cards[t.id] = { term: t.term, def: t.def, ...(see.length ? { see } : {}), ...(guideOf(t) ? { guide: guideOf(t) } : {}) };
}
export const GET = () => Response.json(cards);
