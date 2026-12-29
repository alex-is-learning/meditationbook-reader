import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { handleQuoteCard, siteLoader } from '../lib/quote.js';

const get = (url) => fetch(url, { signal: AbortSignal.timeout(3000) });
const load = siteLoader(get);

// A function has no fonts of its own: the site's own files are registered once for each running copy. A failed load is tried again.
const FONTS = [['/fonts/et-book-roman-line-figures.woff', 'ET Book'], ['/fonts/et-book-display-italic-old-style-figures.woff', 'ET Book']];
let fonts = null;
function ready(request) {
  return (fonts ??= Promise.all(FONTS.map(async ([path]) => {
    const r = await get(new URL(path, request.url));
    if (!r.ok) throw new Error(path);
    return Buffer.from(await r.arrayBuffer());
  })).then((files) => { files.forEach((file, k) => GlobalFonts.register(file, FONTS[k][1])); return true; })
    .catch(() => { fonts = null; return false; }));
}

export async function GET(request) {
  if (!(await ready(request))) return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  return handleQuoteCard(request, load(request), { createCanvas });
}
export const HEAD = GET;
