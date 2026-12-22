// A small zip writer: the PDF zips, the EPUB containers and the EPUB zip.
import { crc32, deflateRawSync } from 'node:zlib';

const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
const now = new Date();
const time = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | (now.getUTCSeconds() >> 1);
const date = ((now.getUTCFullYear() - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate();

// files: { name, data, store }. A stored entry has no extra field, which the EPUB “mimetype” entry needs.
export function zipBytes(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const { name, data, store } of files) {
    const body = store ? data : deflateRawSync(data, { level: 9 });
    const entry = Buffer.from(name);
    // The 26 bytes that the local header and the central header share: version 2.0, UTF-8 names, stored or deflate.
    const shared = Buffer.concat([u16(20, 0x0800, store ? 0 : 8, time, date), u32(crc32(data), body.length, data.length), u16(entry.length, 0)]);
    locals.push(u32(0x04034b50), shared, entry, body);
    // Made on Unix, a plain file with mode 644.
    central.push(u32(0x02014b50), u16(0x0314), shared, u16(0, 0, 0), u32(0x81a40000, offset), entry);
    offset += 30 + entry.length + body.length;
  }
  const cd = Buffer.concat(central);
  return Buffer.concat([...locals, cd, u32(0x06054b50), u16(0, 0, files.length, files.length), u32(cd.length, offset), u16(0)]);
}
