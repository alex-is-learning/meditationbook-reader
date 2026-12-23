import { existsSync, readFileSync, statSync } from 'node:fs';

export const epubs = existsSync('src/generated/epubs.json') ? JSON.parse(readFileSync('src/generated/epubs.json', 'utf8')) : [];
export const bookEpub = () => epubs.find((e) => e.book);
export const tourEpub = () => epubs.find((e) => e.tour);
export const epubOf = (volume) => epubs.find((e) => e.volume === volume && !e.part);
export const epubPartsOf = (volume) => epubs.filter((e) => e.volume === volume && e.part).sort((a, b) => a.part - b.part);
export const epubOfSection = (id) => epubs.find((e) => e.part && e.section === id);
export const epubHref = (e) => `/epub/${e.file}`;
export const epubClickName = (e) => (e.book ? 'epub-book' : e.tour ? 'epub-tour' : e.part ? `epub-${e.volume}-${e.part}` : `epub-${e.volume}`);
const zipFile = 'public/epub/meditationbook-epubs.zip';
export const epubZip = epubs.length && existsSync(zipFile) ? { href: '/epub/meditationbook-epubs.zip', bytes: statSync(zipFile).size } : null;
// A small appendix is under 0.1 MB, and “0.0 MB” says nothing.
export const epubSize = (bytes) => (bytes < 104858 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
