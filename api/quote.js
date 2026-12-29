import { handleQuote, siteLoader } from '../lib/quote.js';

const load = siteLoader((url) => fetch(url, { signal: AbortSignal.timeout(3000) }));

export async function GET(request) { return handleQuote(request, load(request)); }
export const HEAD = GET;
