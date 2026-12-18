import { handle } from '../lib/sync.js';
import { blobStore } from '../lib/store.js';

export async function POST(request) { return handle(request, await blobStore()); }
