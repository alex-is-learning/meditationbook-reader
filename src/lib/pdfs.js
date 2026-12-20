import { existsSync, readFileSync, statSync } from 'node:fs';

export const pdfs = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : [];
export const sectionPdfs = existsSync('src/generated/section-pdfs.json') ? JSON.parse(readFileSync('src/generated/section-pdfs.json', 'utf8')) : [];
export const pdfOf = (volume) => pdfs.find((p) => p.volume === volume && !p.part);
export const partsOf = (volume) => pdfs.filter((p) => p.volume === volume && p.part).sort((a, b) => a.part - b.part);
export const pdfOfSection = (id) => pdfs.find((p) => p.part && p.section === id) ?? sectionPdfs.find((p) => p.section === id);
export const tourPdf = () => pdfs.find((p) => p.tour);
export const clickName = (p) => (p.tour ? 'pdf-tour' : p.part ? `pdf-${p.volume}-${p.part}` : p.section ? `pdf-s-${p.section}` : `pdf-${p.volume}`);
export const pdfHref = (p) => `/pdf/${p.file}`;
export const wideHref = (p) => `/pdf/${p.wide.file}`;
export const megabytes = (bytes) => (bytes / 1048576).toFixed(1);
const zipAt = (name) => (existsSync(`public/pdf/${name}`) ? { href: `/pdf/${name}`, bytes: statSync(`public/pdf/${name}`).size } : null);
export const zip = zipAt('meditationbook-pdfs.zip');
export const zipWide = zipAt('wide-margins/meditationbook-pdfs-wide-margins.zip');
