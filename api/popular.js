import { handlePopular } from '../lib/popular.js';
import { blobStore } from '../lib/store.js';

// The list of real keys comes from the site's own file, once for each running copy of the function. A failed load is tried again at the next request.
let keys = null;
async function valid(request) {
  keys ??= fetch(new URL('/hl-keys.json', request.url), { signal: AbortSignal.timeout(3000) }).then(async (r) => {
    if (!r.ok) throw new Error('hl-keys.json');
    return new Map(Object.entries(await r.json()).map(([s, list]) => [s, new Set(list)]));
  }).catch(() => { keys = null; return null; });
  return keys;
}

export async function POST(request) { return handlePopular(request, await blobStore(), await valid(request)); }
export async function GET(request) { return handlePopular(request, await blobStore(), await valid(request)); }
