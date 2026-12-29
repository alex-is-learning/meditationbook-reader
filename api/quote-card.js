import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { handleQuoteCard, siteLoader } from '../lib/quote.js';
import { FONT_FILES, SERVER_FONTS } from '../lib/quote-fonts.js';

// A function has no fonts of its own. vercel.json puts these files beside the function (includeFiles), and each is registered once for each running copy.
for (const [file, name] of FONT_FILES) GlobalFonts.register(readFileSync(join(process.cwd(), file)), name);
const load = siteLoader((url) => fetch(url, { signal: AbortSignal.timeout(3000) }));

export async function GET(request) { return handleQuoteCard(request, load(request), { createCanvas, fonts: SERVER_FONTS }); }
export const HEAD = GET;
