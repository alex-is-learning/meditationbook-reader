import { hlAll, onHl } from './hl-store.js';

const paint = () => {
  const n = hlAll().length;
  document.documentElement.toggleAttribute('data-highlighted', n > 0);
  for (const el of document.querySelectorAll('[data-hl-total]')) el.textContent = n;
};
paint();
onHl(paint);
