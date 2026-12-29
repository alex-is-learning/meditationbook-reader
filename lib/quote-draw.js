// Draws a quote card on a canvas. The browser (the maker) and the server (the link card) use this one file, so the two pictures agree.
// It uses only the 2D canvas API: fillRect, fillText, measureText, gradients. It reads no page and loads no font: the caller has the font "ET Book" ready.
// THIS IS A FIRST VERSION WITH ONE PLAIN LOOK, so that the other parts can run. The contract (what goes in, what comes back) is final.

// The size of the canvas for each shape, in px. "link" is the picture of a link card: X puts the site name on its lower left corner, so its foot is taller.
export const SHAPES = { wide: [1200, 675], square: [1080, 1080], tall: [1080, 1350], link: [1200, 630] };
// The looks, the first one is the default: the map of the nine volumes, highlighter lines on paper, light words on dark, the words in their page.
export const LOOKS = ['map', 'pen', 'ink', 'page'];
export const HANDLE = '@meditationstuff';
export const SITE = 'meditationbookdotpage.beauty';
export const BOOK = 'Meditation from Cold Start to Complete Mastery';
const TINT = { 1: '#cfe3ff', 2: '#e4d6ff', 3: '#ffd3e6' };
const FAMILY = '"ET Book", Palatino, "Palatino Linotype", Georgia, serif';
const font = (px, italic = false) => `${italic ? 'italic ' : ''}400 ${px}px ${FAMILY}`;

// card = {
//   look: one of LOOKS, shape: a key of SHAPES, c: 1 | 2 | 3 (the colour of the highlight),
//   runs: [{ t: 'words', i: true | false }, ...]   the quote in order; i is italic. The text of the runs, joined, is the quote.
//   before: '...', after: '...'                     the words of the section around the quote, for the look "page" only (up to 600 characters each, or '')
//   title: 'the title of the section', vol: 5      vol is 0 for a section in no volume: then the card names no volume
//   map: { rows: [[[words, state], ...], ... one row for each of the nine volumes], at: [row, index] or null }   for the look "map" only; state is t, d, s or p
// }
// The canvas of ctx has the size SHAPES[card.shape]. Returns { ok, size, text, boxes }:
//   ok: the whole quote is on the card at a size that a person can read. When it is false, the caller shows no card.
//   size: the font size of the quote in px. text: the characters drawn as the quote, the lines joined by one space.
//   boxes: [[x, y, w, h], ...] for each line of the quote and each line of the credit, to prove that no text is outside the card.
export function drawCard(ctx, card) {
  const [W, H] = SHAPES[card.shape] ?? SHAPES.wide;
  const quote = card.runs.map((r) => r.t).join('');
  const boxes = [];
  ctx.fillStyle = '#fffff8'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = TINT[card.c] ?? TINT[1]; ctx.fillRect(0, 0, 12, H);
  ctx.textBaseline = 'alphabetic';
  let size = 72, lines = [];
  for (; size >= 26; size -= 2) {
    ctx.font = font(size);
    lines = [];
    let line = '';
    for (const w of quote.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && ctx.measureText(next).width > W - 112) { lines.push(line); line = w; } else line = next; }
    if (line) lines.push(line);
    if (lines.length * size * 1.3 <= H - 200) break;
  }
  const ok = size >= 26;
  ctx.fillStyle = '#1a1a1a';
  if (ok) lines.forEach((l, k) => { const y = 60 + (k + 1) * size * 1.3; ctx.fillText(l, 56, y); boxes.push([56, y - size, ctx.measureText(l).width, size * 1.3]); });
  ctx.font = font(42); ctx.fillText(HANDLE, 56, H - 80); boxes.push([56, H - 122, ctx.measureText(HANDLE).width, 50]);
  ctx.font = font(22, true); const second = `${BOOK} · ${card.title}${card.vol ? ` · volume ${card.vol}` : ''}`;
  ctx.fillText(second, 56, H - 46); boxes.push([56, H - 68, ctx.measureText(second).width, 28]);
  return { ok, size, text: ok ? lines.join(' ') : '', boxes };
}
