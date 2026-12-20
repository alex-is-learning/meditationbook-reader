import { readFileSync } from 'node:fs';

// The set of code points that a TrueType file maps to a glyph (cmap formats 4 and 12, the ones that subsetting produces).
export function codePointsOf(file) {
  const b = readFileSync(file);
  const tables = new Map();
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) {
    const at = 12 + i * 16;
    tables.set(b.toString('latin1', at, at + 4), b.readUInt32BE(at + 8));
  }
  const cmap = tables.get('cmap');
  const out = new Set();
  for (let i = 0, n = b.readUInt16BE(cmap + 2); i < n; i++) {
    const at = cmap + b.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = b.readUInt16BE(at);
    if (format === 4) {
      const segs = b.readUInt16BE(at + 6) / 2;
      const ends = at + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = b.readUInt16BE(ends + s * 2), start = b.readUInt16BE(starts + s * 2);
        const delta = b.readInt16BE(deltas + s * 2), offset = b.readUInt16BE(ranges + s * 2);
        for (let c = start; c <= end && c < 0xffff; c++) {
          let g = offset ? b.readUInt16BE(ranges + s * 2 + offset + (c - start) * 2) : c;
          if (!offset || g) g = (g + delta) & 0xffff;
          if (g !== 0) out.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0, n2 = b.readUInt32BE(at + 12); g < n2; g++) {
        const r = at + 16 + g * 12;
        const start = b.readUInt32BE(r), end = b.readUInt32BE(r + 4), first = b.readUInt32BE(r + 8);
        for (let c = start; c <= end; c++) if (first + (c - start) !== 0) out.add(c);
      }
    }
  }
  return out;
}
