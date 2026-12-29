// Draws a quote card on a canvas. The browser (the maker) and the server (the link card) use this one file, so the two pictures agree.
// It uses only the 2D canvas API: fillRect, fillText, measureText, gradients, clip. It reads no page and loads no font: the caller has the fonts ready.

// The size of the canvas for each shape, in px. "link" is the picture of a link card: X puts the site name on its lower left corner, so its foot is taller.
export const SHAPES = { wide: [1200, 675], square: [1080, 1080], tall: [1080, 1350], link: [1200, 630] };
// The looks, the first one is the default: the map of the nine volumes, highlighter lines on paper, light words on dark, the words in their page.
export const LOOKS = ['map', 'pen', 'ink', 'page'];
export const HANDLE = '@meditationstuff';
export const SITE = 'meditationbookdotpage.beauty';
export const BOOK = 'Meditation from Cold Start to Complete Mastery';

// Padding, the largest and the smallest quote size, and the map rows (height and gap) for each shape. Below the smallest size a phone reader cannot read it.
const SPEC = {
  wide: { px: 96, pt: 64, pb: 44, max: 72, min: 26, row: 10, gap: 7 },
  link: { px: 96, pt: 48, pb: 84, max: 64, min: 26, row: 8, gap: 6 },
  square: { px: 100, pt: 100, pb: 64, max: 86, min: 28, row: 12, gap: 8 },
  tall: { px: 100, pt: 120, pb: 76, max: 94, min: 30, row: 14, gap: 9 },
};
const PAPER = '#fffff8', INK = '#1a1a1a', MUTE = '#6b6b63', RULE = '#dcdcd0', DARK = '#161613', LIGHT = '#e6e4d9', DARK_MUTE = '#a09e92';
const TINT = { 1: '#cfe3ff', 2: '#e4d6ff', 3: '#ffd3e6' };
const MID = { 1: '#86b3f2', 2: '#b49cf0', 3: '#f08fb9' };
const STATE = { t: '#91b9a6', p: '#cdcbc5', d: '#f4d6a3', s: '#f5a598' };
const LEADING = { map: 1.36, pen: 1.5, ink: 1.36, page: 1.52 };
// ET Book has few characters. The others fill in the rest of the book's: arrows, accented letters, Japanese, music, emoji. A browser skips a name it does not have.
const FALLBACK = '"Tinos", "Noto Serif JP", "Noto Emoji", "Noto Music", Palatino, "Palatino Linotype", Georgia, serif';
// Characters with no width by design. A server with no system fonts draws each as an empty box, so they are never drawn or measured.
const UNSEEN = /[\u200B-\u200D\u2060\uFEFF\uFE00-\uFE0F]/g;

// card = {
//   look: one of LOOKS, shape: a key of SHAPES, c: 1 | 2 | 3 (the colour of the highlight),
//   runs: [{ t: 'words', i: true | false }, ...]   the quote in order; i is italic. The text of the runs, joined, is the quote.
//   before: '...', after: '...'                     the words of the section around the quote, for the look "page" only (up to 600 characters each, or '')
//   title: 'the title of the section', vol: 5      vol is 0 for a section in no volume: then the card names no volume
//   map: { rows: [[[words, state], ...], ... one row for each of the nine volumes], at: [row, index] or null }   for the look "map" only; state is t, d, s or p
//   fonts: { roman, italic }                        optional CSS font-family names to put before the fallbacks, in place of "ET Book". @napi-rs/canvas needs them: under
//                                                   one family name it draws one of the two files for both styles. So the server registers the italic files as
//                                                   "ET Book Italic" and "Tinos Italic" only, and passes { italic: '"ET Book Italic", "Tinos Italic"' }.
// }
// The canvas of ctx has the size SHAPES[card.shape]. Returns { ok, size, text, boxes }:
//   ok: the whole quote is on the card at a size that a person can read. When it is false, nothing is drawn and the caller shows no card.
//   size: the font size of the quote in px. text: the characters drawn as the quote, the lines joined by one space.
//   boxes: [[x, y, w, h], ...] for each line of the quote, then the two lines of the credit, to prove that no text is outside the card.
export function drawCard(ctx, card) {
  const shape = SHAPES[card.shape] ? card.shape : 'wide';
  const look = LOOKS.includes(card.look) ? card.look : LOOKS[0];
  const [W, H] = SHAPES[shape], S = SPEC[shape], { px, pb } = S;
  const dark = look === 'ink';
  const paper = dark ? DARK : PAPER, ink = dark ? LIGHT : INK, mute = dark ? DARK_MUTE : MUTE;
  const fonts = { roman: '"ET Book"', italic: '"ET Book"', ...card.fonts };
  const font = (size, italic = false) => `${italic ? 'italic ' : ''}400 ${size}px ${italic ? fonts.italic : fonts.roman}, ${FALLBACK}`;
  const width = (s, size, italic) => { ctx.font = font(size, italic); return ctx.measureText(s.replace(UNSEEN, '')).width; };
  const write = (s, x, y, size, colour, italic) => { const w = width(s, size, italic); ctx.fillStyle = colour; ctx.fillText(s.replace(UNSEEN, ''), x, y); return w; };
  const rect = (x, y, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  const cut = (s, max, size) => {
    if (width(s, size) <= max) return s;
    const c = Array.from(s);
    while (c.length && width(`${c.join('').trimEnd()}…`, size) > max) c.pop();
    return `${c.join('').trimEnd()}…`;
  };

  // One entry for each character: the character, italic, and part of the quote.
  const chars = [];
  const add = (s, italic, q) => { for (const ch of s) chars.push({ ch, italic, q }); };
  if (look === 'page') add(card.before ?? '', false, false);
  for (const r of card.runs) add(r.t, !!r.i, true);
  if (look === 'page') add(card.after ?? '', false, false);

  // The stretches of one style in [a, b).
  const segments = (a, b) => {
    const out = [];
    for (let k = a; k < b; k++) {
      const { ch, italic, q } = chars[k], last = out.at(-1);
      if (last && last.italic === italic && last.q === q) { last.s += ch; last.b = k + 1; } else out.push({ s: ch, italic, q, a: k, b: k + 1 });
    }
    return out;
  };
  const span = (a, b, size) => segments(a, b).reduce((w, g) => w + width(g.s, size, g.italic), 0);

  // A line can end at a space, which it takes, or after a hyphen, a dash or a zero width space (the book puts one in long words with slashes).
  const atoms = [];
  let from = 0;
  for (let k = 0; k < chars.length; k++) {
    const { ch } = chars[k];
    if (ch === ' ') { atoms.push({ a: from, b: k, sp: true }); from = k + 1; }
    else if ((ch === '\u200B' || ('-–—'.includes(ch) && k > from)) && k + 1 < chars.length && chars[k + 1].ch !== ' ') { atoms.push({ a: from, b: k + 1, sp: false }); from = k + 1; }
  }
  if (from < chars.length) atoms.push({ a: from, b: chars.length, sp: false });

  // Lines { a, b, sp, n } for one size and width. broke: a word was cut that would be whole at the smallest size, so this size is too large.
  const wrap = (size, max) => {
    const lines = [];
    let line = null, broke = false;
    for (const atom of atoms) {
      if (line && span(line.a, atom.b, size) <= max) { line.b = atom.b; line.sp = atom.sp; line.n++; continue; }
      if (line) lines.push(line);
      let a = atom.a;
      const w = span(a, atom.b, size);
      if (w > max) {
        // Only the words of the quote count: a long address in the faded page around it must not make the quote small.
        if ((w * S.min) / size <= max && chars.slice(a, atom.b).some((c) => c.q)) broke = true;
        for (let k = a + 1; k < atom.b; k++) if (span(a, k + 1, size) > max) { lines.push({ a, b: k, sp: false, n: 1 }); a = k; }
      }
      line = { a, b: atom.b, sp: atom.sp, n: 1 };
    }
    if (line) lines.push(line);
    return { lines, broke };
  };

  // No single word on the last line, where the line above can spare one.
  const noOrphan = (lines, size, max) => {
    const last = lines.at(-1), up = lines.at(-2);
    if (!up || last.n !== 1 || up.n < 4 || !up.sp) return lines;
    let k = up.b - 1;
    while (k > up.a && chars[k].ch !== ' ') k--;
    if (k <= up.a || span(k + 1, last.b, size) > max) return lines;
    return [...lines.slice(0, -2), { ...up, b: k, n: up.n - 1 }, { ...last, a: k + 1, n: 2 }];
  };
  const balance = (size, max) => {
    const count = wrap(size, max).lines.length;
    let lo = Math.floor(max / 2), hi = max;
    while (hi - lo > 4) {
      const mid = (lo + hi) / 2, t = wrap(size, mid);
      if (t.lines.length > count || t.broke) lo = mid; else hi = mid;
    }
    return wrap(size, hi).lines;
  };

  // The foot first: its height says how much room the quote has.
  const hs = look === 'map' ? 36 : 42;
  const b2 = H - pb - 9, b1 = H - pb - (look === 'map' ? 41 : 43);
  const creditTop = b1 - 0.85 * hs;
  const rowsTop = b1 - (shape === 'link' ? 40 : 46) - (9 * S.row + 8 * S.gap);
  const labelBase = rowsTop - (shape === 'link' ? 10 : 14);
  const bottom = look === 'map' ? labelBase - (shape === 'link' ? 25 : 31)
    : look === 'pen' ? creditTop - 36
      : look === 'ink' ? creditTop - 16
        // A whole number: a clip and a fill that end inside a pixel leave a faint line of the text below.
        : Math.floor(creditTop - 14);
  const top = look === 'map' && shape === 'wide' ? 56 : look === 'map' && shape === 'link' ? 40 : look === 'page' ? 0 : S.pt;

  const left = look === 'ink' ? px + 78 : px;
  const room = (size) => W - px - left - (look === 'pen' ? 0.28 * size : 0);
  const lead = LEADING[look];
  const quoteLines = (lines) => lines.map((l, k) => ({ ...l, k })).filter((l) => chars.slice(l.a, l.b).some((c) => c.q));
  const max = look === 'page' ? (W === 1200 ? 42 : 54) : S.max;
  const fits = (size) => {
    const { lines, broke } = wrap(size, room(size));
    if (broke) return false;
    if (look !== 'page') return lines.length * lead * size <= bottom - top;
    // A long quote takes more of the page and leaves less of the words around it.
    const own = quoteLines(lines);
    return own.length > 0 && (own.at(-1).k - own[0].k + 1) * lead * size <= (bottom - top) * (size > 32 ? 0.6 : 0.8);
  };
  if (!card.runs.some((r) => r.t) || !fits(S.min)) return { ok: false, size: S.min, text: '', boxes: [] };
  let lo = S.min, hi = max;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
  const size = lo, lh = lead * size;
  const lines = look === 'ink' ? balance(size, room(size)) : look === 'page' ? wrap(size, room(size)).lines : noOrphan(wrap(size, room(size)).lines, size, room(size));

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  rect(0, 0, W, H, paper);

  // y is the top of the first line.
  let y;
  if (look === 'page') {
    const own = quoteLines(lines);
    y = bottom / 2 - ((own[0].k + own.at(-1).k + 1) / 2) * lh;
  } else if (look === 'map' && (shape === 'wide' || shape === 'link')) y = top;
  else y = top + (bottom - top - lines.length * lh) / 2;
  const x0 = left + (look === 'pen' ? 0.14 * size : 0);
  const baseline = (k) => y + k * lh + size * (lead / 2 + 0.32);
  const boxes = [];
  let text = '';

  const drawLine = (l, k, part) => {
    let x = x0, first = null, end = x0;
    for (const g of segments(l.a, l.b)) {
      const w = width(g.s, size, g.italic);
      if (g.q === part) {
        ctx.globalAlpha = part || look !== 'page' ? 1 : 0.24;
        write(g.s, x, baseline(k), size, ink, g.italic);
        ctx.globalAlpha = 1;
        if (part) { first ??= x; end = x + w; text += g.s; }
      }
      x += w;
    }
    if (part && first !== null && l.sp && chars[l.b]?.q && chars[l.b + 1]?.q) text += ' ';
    return first === null ? null : [first, end];
  };
  // Where the quote starts and ends in a line.
  const extent = (l) => {
    let x = x0, first = null, end = x0;
    for (const g of segments(l.a, l.b)) {
      const w = width(g.s, size, g.italic);
      if (g.q) { first ??= x; end = x + w; }
      x += w;
    }
    return [first, end];
  };

  if (look === 'page') {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, bottom); ctx.clip();
    lines.forEach((l, k) => { if (y + (k + 1) * lh > 0 && y + k * lh < bottom) drawLine(l, k, false); });
    ctx.restore();
    // The fades stay outside the lines of the quote.
    const own = quoteLines(lines), qTop = y + own[0].k * lh, qBottom = y + (own.at(-1).k + 1) * lh;
    const fade = (from, to, stop, y0, h) => {
      if (h <= 0) return;
      const g = ctx.createLinearGradient(0, from, 0, to);
      g.addColorStop(0, 'rgba(255,255,248,0)'); g.addColorStop(stop, PAPER);
      rect(0, y0, W, h, g);
    };
    const up = Math.min(150, qTop - 4), down = Math.min(150, bottom - qBottom - 4);
    if (up > 0) fade(up, 0, 1, 0, up);
    fade(bottom - down, bottom, 0.82, bottom - down, down);
  }

  if (look === 'ink') {
    const big = 2.7 * size;
    ctx.font = font(big, true);
    const m = ctx.measureText('“');
    ctx.fillStyle = MID[card.c] ?? MID[1];
    // A gap, so that the mark does not touch the first letter.
    ctx.fillText('“', left - m.width - 0.14 * size, baseline(0) - 0.8 * size + m.actualBoundingBoxAscent);
  }

  lines.forEach((l, k) => {
    const [a, b] = extent(l);
    if (a === null) return;
    const pad = look === 'pen' || look === 'page' ? (look === 'pen' ? 0.14 : 0.1) * size : 0;
    if (pad) rect(a - pad, baseline(k) - 0.98 * size, b - a + 2 * pad, 1.35 * size, TINT[card.c] ?? TINT[1]);
    drawLine(l, k, true);
    boxes.push([a - pad, y + k * lh, b - a + 2 * pad, lh]);
  });

  if (look === 'pen') rect(px, creditTop - 16, W - 2 * px, 1, RULE);

  if (look === 'map') {
    const { rows, at } = card.map ?? { rows: [], at: null };
    const name = `${card.title ?? ''}`, tail = card.vol ? ` · volume ${card.vol} of 9` : '';
    const indent = at ? 23 : 0;
    if (at) rect(px, labelBase - 12, 13, 13, INK);
    const label = cut(name, W - 2 * px - indent - width(tail, 19), 19) + tail;
    write(label, px + indent, labelBase, 19, MUTE);

    const full = W - 2 * px - 20, totals = rows.map((r) => r.reduce((n, p) => n + p[0], 0)), most = Math.max(1, ...totals);
    rows.forEach((pieces, r) => {
      const ry = rowsTop + r * (S.row + S.gap), here = at?.[0] === r ? at[1] : -1;
      const n = `${r + 1}`, big = here >= 0 ? 15 : 13;
      write(n, px, ry + S.row / 2 + big * 0.34, big, here >= 0 ? INK : MUTE);
      const rowW = (totals[r] / most) * full, gap = pieces.length * 2 < rowW ? 1 : 0;
      const free = rowW - gap * Math.max(0, pieces.length - 1);
      // A short section still needs a marker that the eye finds: the others give up the room.
      const mark = here >= 0 ? Math.max(8, (pieces[here][0] / totals[r]) * free) : 0;
      const each = here >= 0 ? Math.max(0, free - mark) / Math.max(1, totals[r] - pieces[here][0]) : free / Math.max(1, totals[r]);
      let x = px + 20, marker = null;
      pieces.forEach(([words, state], k) => {
        const w = k === here ? mark : words * each;
        if (k === here) marker = x; else rect(x, ry, w, S.row, STATE[state] ?? STATE.p);
        x += w + gap;
      });
      if (marker !== null) {
        const over = Math.round(S.row * 0.3);
        rect(marker - 2, ry - over, mark + 4, S.row + 2 * over, PAPER);
        rect(marker, ry - over, mark, S.row + 2 * over, INK);
      }
    });
  }

  // The credit: the author first and large, then the book and the section. On the dark card it starts under the words.
  const cx = left;
  write(HANDLE, cx, b1, hs, ink);
  write(SITE, W - px - width(SITE, 19), b1, 19, mute);
  boxes.push([cx, creditTop, W - px - cx, 1.1 * hs]);
  let x = cx + write(BOOK, cx, b2, 22, ink, true);
  if (look !== 'map') {
    const tail = card.vol ? ` · volume ${card.vol}` : '';
    x += 9;
    const rest = `· ${cut(`${card.title ?? ''}`, W - px - x - width(`· ${tail}`, 19), 19)}${tail}`;
    x += write(rest, x, b2, 19, mute);
  }
  boxes.push([cx, b2 - 22, x - cx, 29]);
  ctx.restore();
  return { ok: true, size, text, boxes };
}
