// The highlights and notes are scrambled in the browser before they go to the site, with a key made from the sync code.
// The site gets only the scrambled text, so it cannot read a quote or a note.
const enc = new TextEncoder(), dec = new TextDecoder();
const keys = new Map();

export const canSeal = () => !!globalThis.crypto?.subtle;

const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function keyOf(code) {
  if (!keys.has(code)) {
    keys.set(code, (async () => {
      const base = await crypto.subtle.importKey('raw', enc.encode(code), 'HKDF', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('mfcstcm-hl-v1'), info: enc.encode('highlights') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    })().catch((e) => { keys.delete(code); throw e; }));
  }
  return keys.get(code);
}

// base64 of a random 12-byte iv and the ciphertext
export async function seal(code, object) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(code), enc.encode(JSON.stringify(object))));
  const out = new Uint8Array(12 + data.length);
  out.set(iv); out.set(data, 12);
  return toBase64(out);
}

// The object, or null when the text is not ours or the code is another one.
export async function unseal(code, text) {
  try {
    const bytes = fromBase64(text);
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await keyOf(code), bytes.slice(12));
    const v = JSON.parse(dec.decode(data));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

// The most characters that seal() makes for an object: base64 of the iv, the text and the 16-byte tag.
export const sealedSize = (object) => Math.ceil((12 + enc.encode(JSON.stringify(object)).length + 16) / 3) * 4;
