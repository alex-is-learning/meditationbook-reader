import { handlePopular } from '../lib/popular.js';
import { blobStore } from '../lib/store.js';

export async function POST(request) { return handlePopular(request, await blobStore()); }
export async function GET(request) { return handlePopular(request, await blobStore()); }
