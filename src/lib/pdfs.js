import { existsSync, readFileSync } from 'node:fs';

export const pdfs = existsSync('src/generated/pdfs.json') ? JSON.parse(readFileSync('src/generated/pdfs.json', 'utf8')) : [];
export const pdfOf = (volume) => pdfs.find((p) => p.volume === volume);
export const pdfHref = (p) => `/pdf/${p.file}`;
export const megabytes = (bytes) => (bytes / 1048576).toFixed(1);
