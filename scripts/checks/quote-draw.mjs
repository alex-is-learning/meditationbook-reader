// The quote cards, drawn in Node: every look and shape holds its words, inside the canvas. Run after a build.
import { readdirSync } from 'node:fs';
import { drawCard, LOOKS, SHAPES } from '../../lib/quote-draw.js';
import { createCanvas, loadImage, passage, render, section } from '../quote-samples.mjs';

let failed = 0;
const ok = (name, pass, detail = '') => { if (!pass) failed++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${!pass && detail ? `  (${detail})` : ''}`); };

// The passages: from every 20th section file long enough, at a place and with a length set by its turn. The same each run.
const ids = readdirSync('dist/quote/s').map((f) => f.replace(/\.json$/, '')).sort();
const long = ids.filter((id) => section(id).t.length >= 1500);
const LENGTHS = [15, 40, 65, 100, 140, 190, 250, 320, 400, 480, 540, 590];
const cards = LENGTHS.map((n, k) => passage(long[(k * 20) % long.length], 200 + k * 37, n));
cards.push(passage(long[0], 0, 600));
// The passages with the most italic words and the longest words are the hardest to fit.
const slanted = long.find((id) => section(id).i.length >= 3);
const at = section(slanted).i[0][0];
cards.push(passage(slanted, Math.max(0, at - 60), 200), passage(slanted, Math.max(0, at - 300), 600));
const worst = ids.map((id) => ({ id, m: /\S{40,}/.exec(section(id).t) })).find((x) => x.m);
if (worst) cards.push(passage(worst.id, Math.max(0, worst.m.index - 200), 600));

const quote = (c) => c.runs.map((r) => r.t).join('');
ok(`${cards.length} passages of 600 characters or fewer, the longest ${Math.max(...cards.map((c) => quote(c).length))}`, cards.every((c) => quote(c).length > 0 && quote(c).length <= 600));

const overlap = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax < bx + bw - 0.01 && bx < ax + aw - 0.01 && ay < by + bh - 0.01 && by < ay + ah - 0.01;
for (const look of LOOKS) for (const [shape, [W, H]] of Object.entries(SHAPES)) {
  const bad = { fit: [], text: [], inside: [], lines: [], credit: [] };
  let small = Infinity;
  cards.forEach((card, k) => {
    const r = render({ ...card, look, shape, c: 1 + (k % 3) });
    const who = `passage ${k}`;
    if (!r.ok) { bad.fit.push(who); return; }
    small = Math.min(small, r.size);
    if (r.text !== quote(card)) bad.text.push(who);
    if (!r.boxes.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= W && y + h <= H)) bad.inside.push(who);
    const lines = r.boxes.slice(0, -2), credit = r.boxes.slice(-2);
    if (lines.some((a, i) => lines.some((b, j) => j > i && overlap(a, b)))) bad.lines.push(who);
    if (lines.some((a) => credit.some((b) => overlap(a, b)))) bad.credit.push(who);
  });
  const name = `${look} ${shape}:`;
  ok(`${name} each passage fits (smallest size ${small} px)`, !bad.fit.length, bad.fit.join(', '));
  ok(`${name} the text drawn is the passage`, !bad.text.length, bad.text.join(', '));
  ok(`${name} each box is inside the canvas`, !bad.inside.length, bad.inside.join(', '));
  ok(`${name} no two quote lines overlap`, !bad.lines.length, bad.lines.join(', '));
  ok(`${name} the credit is clear of the quote`, !bad.credit.length, bad.credit.join(', '));

  const huge = render({ ...passage(long[0], 0, 4000), look, shape, c: 1 });
  ok(`${name} 4,000 characters give no card`, huge.ok === false && huge.text === '' && huge.canvas.getContext('2d').getImageData(0, 0, W, H).data.every((v) => v === 0), `ok ${huge.ok}`);

  const edge = [{ ...cards[5], vol: 0, map: { ...cards[5].map, at: null } }, { ...cards[5], map: { ...cards[5].map, at: null } }, { ...cards[5], vol: 0 }];
  let error = '';
  try { if (!edge.every((c) => render({ ...c, look, shape, c: 1 }).ok)) error = 'not ok'; } catch (e) { error = e.message; }
  ok(`${name} a section in no volume or with no place on the map draws`, !error, error);

  const png = await loadImage(render({ ...cards[5], look, shape, c: 1 }).canvas.toBuffer('image/png'));
  ok(`${name} the PNG is ${W} by ${H}`, png.width === W && png.height === H, `${png.width} by ${png.height}`);
}

// A word too long for any line breaks between characters and loses none.
const address = { ...cards[0], runs: [{ t: `a https://${'x'.repeat(150)}.org/b-c z`, i: false }] };
for (const look of LOOKS) {
  const r = render({ ...address, look, shape: 'square', c: 1 });
  ok(`${look}: a word wider than a line is whole on the card`, r.ok && r.text === address.runs[0].t && r.boxes.every(([x, , w]) => x >= 0 && x + w <= 1080), r.text);
}

// Characters with no width are in the text and never on the canvas, and a line can break at a zero width space.
const unseen = /[\u200B-\u200D\u2060\uFEFF\uFE00-\uFE0F]/;
const spaced = ids.find((id) => section(id).t.includes('\u200B'));
const zero = [passage(spaced, Math.max(0, section(spaced).t.indexOf('\u200B') - 100), 200), { ...cards[0], runs: [{ t: `a ${'word/\u200B'.repeat(30)}end \u2764\uFE0F\u200C\u200D\u2060\uFEFF`, i: false }] }];
for (const look of LOOKS) {
  const drawn = [];
  const results = zero.map((card) => {
    const c = { ...card, look, shape: 'square', c: 1 };
    const ctx = createCanvas(...SHAPES.square).getContext('2d'), fill = ctx.fillText.bind(ctx);
    ctx.fillText = (s, x, y) => { drawn.push(s); fill(s, x, y); };
    return { ...drawCard(ctx, c), want: quote(c) };
  });
  ok(`${look}: zero width characters stay in the text and are not drawn`, quote(zero[0]).includes('\u200B') && results.every((r) => r.ok && r.text === r.want) && !drawn.some((s) => unseen.test(s)));
  ok(`${look}: a line breaks at a zero width space`, drawn.some((s) => s.endsWith('word/')), 'no line ends with "word/"');
}

// The trap of this canvas: under one family name for two files, it measures one and draws the other. So compare the measure with the pixels.
const probe = createCanvas(1400, 70).getContext('2d');
const set = (font, s) => {
  probe.clearRect(0, 0, 1400, 70); probe.font = font; probe.fillText(s, 20, 50);
  const { data } = probe.getImageData(0, 0, 1400, 70);
  let right = 0;
  for (let k = 3; k < data.length; k += 4) if (data[k] > 40) right = Math.max(right, ((k - 3) / 4) % 1400);
  return { width: probe.measureText(s).width, drawn: right + 1 - 20 };
};
const words = 'minimum minimum minimum minimum minimum minimum minimum mill';
const tail = ', "Tinos", "Noto Serif JP", "Noto Emoji", "Noto Music"';
const measured = [
  ['roman', `400 44px "ET Book"${tail}`, words],
  ['italic', `italic 400 44px "ET Book Italic", "Tinos Italic"${tail}`, words],
  ['fallback roman', `400 44px "ET Book"${tail}`, `${'\u0101\u0161\u010d\u2192'.repeat(12)} mill`],
  ['fallback italic', `italic 400 44px "ET Book Italic", "Tinos Italic"${tail}`, `${'\u0101\u0161\u010d\u2192'.repeat(12)} mill`],
].map(([name, font, s]) => ({ name, ...set(font, s) }));
for (const m of measured) ok(`${m.name}: the measured width is the drawn width (${m.width.toFixed(1)} and ${m.drawn} px)`, Math.abs(m.width - m.drawn) <= 6);
ok('the italic run has its own width, not the roman one', Math.abs(measured[0].width - measured[1].width) > 20);

ok('an empty quote gives no card', drawCard(render({ ...cards[0], look: 'map', shape: 'wide' }).canvas.getContext('2d'), { ...cards[0], look: 'map', shape: 'wide', runs: [] }).ok === false);

console.log(failed ? `\n${failed} failed` : '\nALL PASS');
process.exit(failed ? 1 : 0);
