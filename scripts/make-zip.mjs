// Makes public/pdf/meditationbook-pdfs.zip and public/pdf/wide-margins/meditationbook-pdfs-wide-margins.zip for the "Download all" links: every PDF of each folder, with the appendix parts in a folder.
// Run it after the last PDF is made. With no PDFs it does nothing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const isPart = (f) => /^meditationbook-9-\d\d-/.test(f);
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
const now = new Date();
const time = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | (now.getUTCSeconds() >> 1);
const date = ((now.getUTCFullYear() - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate();

function makeZip(dir, name) {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.pdf')).sort() : [];
  if (!files.length) return;
  const locals = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const data = readFileSync(join(dir, f));
    const body = deflateRawSync(data, { level: 9 });
    const entry = Buffer.from(`${name}/${isPart(f) ? 'volume-9-by-appendix/' : ''}${f}`);
    // The 26 bytes that the local header and the central header share: version 2.0, UTF-8 names, deflate.
    const shared = Buffer.concat([u16(20, 0x0800, 8, time, date), u32(crc32(data), body.length, data.length), u16(entry.length, 0)]);
    locals.push(u32(0x04034b50), shared, entry, body);
    // Made on Unix, a plain file with mode 644.
    central.push(u32(0x02014b50), u16(0x0314), shared, u16(0, 0, 0), u32(0x81a40000, offset), entry);
    offset += 30 + entry.length + body.length;
  }
  const cd = Buffer.concat(central);
  const zip = Buffer.concat([...locals, cd, u32(0x06054b50), u16(0, 0, files.length, files.length), u32(cd.length, offset), u16(0)]);
  writeFileSync(join(dir, `${name}.zip`), zip);
  console.log(`${name}.zip: ${files.length} files, ${(zip.length / 1048576).toFixed(1)} MB`);
}

makeZip('public/pdf', 'meditationbook-pdfs');
makeZip('public/pdf/wide-margins', 'meditationbook-pdfs-wide-margins');
