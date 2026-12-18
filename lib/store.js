// The one place that knows where the ticks are kept: a private Vercel Blob store. A test gives handle() its own store.
let blobs = null;

export async function blobStore() {
  if (blobs) return blobs;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error('BLOB_READ_WRITE_TOKEN is not set on this host.');
  const blob = await import('@vercel/blob');
  blobs = {
    async put(key, text) { await blob.put(key, text, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', token }); },
    // A private blob has no public address. useCache: false reads the newest write.
    async get(key) {
      const found = await blob.get(key, { access: 'private', useCache: false, token });
      return found && found.statusCode === 200 ? await new Response(found.stream).text() : null;
    },
    async del(key) { await blob.del(key, { token }); },
  };
  return blobs;
}

export function memoryStore() {
  const map = new Map();
  return { map, async put(key, text) { map.set(key, text); }, async get(key) { return map.has(key) ? map.get(key) : null; }, async del(key) { map.delete(key); } };
}
