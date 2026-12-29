// Draws sample quote cards to PNG files, to look at: node scripts/quote-samples.mjs <out folder>. It needs a build in dist/.
// Each passage is picked by its position in a section, so no words of the book are in the repo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { drawCard, LOOKS, SHAPES } from '../lib/quote-draw.js';
import { runsOf } from '../lib/quote-code.js';

// The host has no system fonts, so the pictures here use registered files only. The switch must be set before the package loads.
process.env.DISABLE_SYSTEM_FONTS_LOAD = '1';
export const { createCanvas, GlobalFonts, loadImage } = await import('@napi-rs/canvas');
// Each file has one name, and roman and italic never share one: under one name, this canvas draws one of the two files for both styles.
// Never register a file twice: the second name changes what the first one draws.
for (const [file, name] of [
  ['public/fonts/et-book-roman-line-figures.woff', 'ET Book'], ['public/fonts/et-book-display-italic-old-style-figures.woff', 'ET Book Italic'],
  ['scripts/pdf-fonts/Tinos-Regular.ttf', 'Tinos'], ['scripts/pdf-fonts/Tinos-Italic.ttf', 'Tinos Italic'],
  ['scripts/pdf-fonts/NotoSerifJP-Regular-subset.ttf', 'Noto Serif JP'], ['scripts/pdf-fonts/NotoEmoji-Regular-subset.ttf', 'Noto Emoji'],
  ['scripts/pdf-fonts/NotoMusic-Regular-subset.ttf', 'Noto Music'],
]) GlobalFonts.register(readFileSync(file), name);
export const FONTS = { italic: '"ET Book Italic", "Tinos Italic"' };

export const map = JSON.parse(readFileSync('dist/quote/map.json', 'utf8'));
export const section = (id) => JSON.parse(readFileSync(`dist/quote/s/${id}.json`, 'utf8'));
export const rows = map.v.map((v) => v.s.map(([, words, state]) => [words, state]));

// The card for the words from about character `from`, about `length` long, cut at word ends.
export function passage(id, from, length) {
  const { t, i } = section(id);
  const start = from ? t.indexOf(' ', from) + 1 : 0;
  const stop = start + length;
  const end = stop >= t.length ? t.length : t.lastIndexOf(' ', stop);
  const vol = map.v.find((v) => v.s.some((s) => s[0] === id));
  const index = vol?.s.findIndex((s) => s[0] === id);
  return {
    runs: runsOf(t, start, end, (k) => i.some(([a, b]) => k >= a && k < b)),
    before: t.slice(Math.max(0, start - 600), start), after: t.slice(end, end + 600),
    title: vol ? vol.s[index][3] : id, vol: vol?.n ?? 0,
    map: { rows, at: vol ? [map.v.indexOf(vol), index] : null }, fonts: FONTS,
  };
}

export function render(card) {
  const canvas = createCanvas(...SHAPES[card.shape]);
  const result = drawCard(canvas.getContext('2d'), card);
  return { canvas, ...result };
}

if (process.argv[1]?.endsWith('quote-samples.mjs')) {
  const out = process.argv[2];
  if (!out) throw new Error('node scripts/quote-samples.mjs <out folder>');
  mkdirSync(out, { recursive: true });
  // The first section with italic words gives the italic sample: the passage starts shortly before them.
  const italic = passage('more-on-undo', Math.max(0, section('more-on-undo').i[0][0] - 90), 190);
  const samples = {
    short: passage('technical-debt-and-inverse-operations', 600, 65),
    mid: passage('technical-debt-and-inverse-operations', 1500, 190),
    italic,
    long: passage('ok-ness-and-cosmology', 2000, 600),
  };
  let n = 0;
  for (const [name, card] of Object.entries(samples)) for (const look of LOOKS) for (const [k, shape] of Object.keys(SHAPES).entries()) {
    const { canvas, ok, size } = render({ ...card, look, shape, c: 1 + ((n++ + k) % 3) });
    writeFileSync(`${out}/${look}-${shape}-${name}.png`, canvas.toBuffer('image/png'));
    if (!ok) console.log(`not ok: ${look} ${shape} ${name} (${size})`);
  }
  console.log(`${n} cards in ${out}`);
}
