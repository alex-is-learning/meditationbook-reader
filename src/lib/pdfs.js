import { existsSync, readFileSync, statSync } from 'node:fs';

export const pdfs = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : [];
export const pdfOf = (volume) => pdfs.find((p) => p.volume === volume && !p.part);
export const partsOf = (volume) => pdfs.filter((p) => p.volume === volume && p.part).sort((a, b) => a.part - b.part);
export const pdfOfSection = (id) => pdfs.find((p) => p.part && p.section === id);
export const tourPdf = () => pdfs.find((p) => p.tour);
export const clickName = (p) => (p.tour ? 'pdf-tour' : p.part ? `pdf-${p.volume}-${p.part}` : `pdf-${p.volume}`);
export const pdfHref = (p) => `/pdf/${p.file}`;
export const megabytes = (bytes) => (bytes / 1048576).toFixed(1);
const ZIP = 'meditationbook-pdfs.zip';
export const zip = existsSync(`public/pdf/${ZIP}`) ? { href: `/pdf/${ZIP}`, bytes: statSync(`public/pdf/${ZIP}`).size } : null;
