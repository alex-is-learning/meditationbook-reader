// The deployed site: store a test set, read it back from a second "device", read the stored file, then delete it.
// Run: node --env-file=.env.local scripts/checks/sync-live.mjs
// `vercel curl` passes the Vercel login of the site. The token in .env.local reads the store (get it with `vercel env pull`).
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { get, list } from '@vercel/blob';
import { keyOf } from '../../lib/sync.js';

let bad = 0;
const ok = (name, pass, detail = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const call = (body) => {
  const out = execFileSync('vercel', ['curl', '/api/sync/', '--', '-s', '-X', 'POST', '-H', 'content-type: application/json', '-d', JSON.stringify(body), '-w', '\n%{http_code}'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const lines = out.trim().split('\n');
  return { status: +lines.at(-1), body: JSON.parse(lines.at(-2)) };
};
const token = process.env.BLOB_READ_WRITE_TOKEN;
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const code = [...randomBytes(16)].map((n) => letters[n % 32]).join('');
const at = new Date(Date.now() - 60_000).toISOString();

try {
  ok('an unknown code finds nothing', call({ code, read: { 'zz-live-check-1': at } }).status === 404);
  const first = call({ code, make: true, read: { 'zz-live-check-1': at } });
  ok('the first device stores a tick', first.status === 200 && first.body.read['zz-live-check-1'] === at);
  const second = call({ code, read: { 'zz-live-check-2': at } });
  ok('a second device gets it and adds its own', second.status === 200 && Object.keys(second.body.read).sort().join() === 'zz-live-check-1,zz-live-check-2');

  const found = await get(keyOf(code), { access: 'private', useCache: false, token });
  const text = found?.statusCode === 200 ? await new Response(found.stream).text() : '';
  const files = (await list({ prefix: 'sync/', token })).blobs.map((b) => b.pathname);
  ok('the stored file is named by a hash, and holds the ticks, the stars and nothing else', files.includes(keyOf(code)) && files.every((f) => /^sync\/[0-9a-f]{64}\.json$/.test(f)) && !files.join().includes(code) && !text.includes(code) && Object.keys(JSON.parse(text)).join() === 'read,unread,star,unstar' && Object.keys(JSON.parse(text).read).every((id) => /^zz-live-check-\d$/.test(id)), `${files.length} file(s) in the store, ${text.length} characters`);
} finally {
  ok('"forget" deletes it', call({ code, forget: true }).body.forgotten === true);
  ok('the file is gone from the store', !(await list({ prefix: 'sync/', token })).blobs.some((b) => b.pathname === keyOf(code)));
  ok('the code then finds nothing', call({ code, read: {} }).status === 404);
}
console.log(bad ? `${bad} failed` : 'ALL PASS');
process.exit(bad ? 1 : 0);
