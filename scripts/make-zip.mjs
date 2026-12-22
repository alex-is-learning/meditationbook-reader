// Makes the zips for the "Download all" links: every PDF of public/pdf and of public/pdf/wide-margins, and every EPUB of public/epub, with the appendix parts in a folder.
// Run it after the last file is made. With no files it does nothing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipBytes } from './lib/zip.mjs';

const isPart = (f) => /^meditationbook-9-\d\d-/.test(f);

function makeZip(dir, name, ext = '.pdf') {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort() : [];
  if (!files.length) return;
  // An EPUB is a zip already, so it is stored as it is.
  const zip = zipBytes(files.map((f) => ({ name: `${name}/${isPart(f) ? 'volume-9-by-appendix/' : ''}${f}`, data: readFileSync(join(dir, f)), store: ext === '.epub' })));
  writeFileSync(join(dir, `${name}.zip`), zip);
  console.log(`${name}.zip: ${files.length} files, ${(zip.length / 1048576).toFixed(1)} MB`);
}

makeZip('public/pdf', 'meditationbook-pdfs');
makeZip('public/pdf/wide-margins', 'meditationbook-pdfs-wide-margins');
makeZip('public/epub', 'meditationbook-epubs', '.epub');
