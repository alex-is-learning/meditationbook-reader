// Highlights and notes with the sync code: two browsers, each with its own localStorage, one stored record that cannot be read.
import { chrome } from './chrome.mjs';

const { browser, kept, open, ok, wait, finish } = await chrome();
const ID = 'abcdefghjkmn', ID2 = 'pqrstuvwxy23';
const QUOTE = 'zephyrquartz drifts over the harbour', NOTE = 'marmaladeglacier is what this reminds me of';

const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await fn()) return true; await wait(150); } return false; };
const synced = (p) => p.waitForFunction(() => document.querySelector('[data-sync-said]').textContent === 'Synced.', { timeout: 8000 }).then(() => true, () => false);
const hlOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mfcstcm_hl_v1') ?? '{}'));
// Writes the way hlWrite() in the store does: the key, then the event that the page listens to.
const put = (p, id, entry) => p.evaluate((id, entry) => {
  const s = JSON.parse(localStorage.getItem('mfcstcm_hl_v1') ?? '{"hl":{},"gone":{}}');
  const t = new Date(Math.max(Date.now(), Date.parse(s.hl[id]?.t ?? 0) + 1)).toISOString();
  s.hl[id] = { ...(s.hl[id] ?? { at: t }), ...entry, t };
  delete s.gone[id];
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet: false } }));
}, id, entry);
const remove = (p, id) => p.evaluate((id) => {
  const s = JSON.parse(localStorage.getItem('mfcstcm_hl_v1'));
  const t = new Date(Math.max(Date.now(), Date.parse(s.hl[id].t) + 1)).toISOString();
  delete s.hl[id]; s.gone[id] = t;
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet: false } }));
}, id);
const record = () => { const [[, text]] = [...kept.map]; return text; };
const join = async (p, code) => { await p.click('[data-sync-open]'); await p.type('[data-sync-code]', code); await p.click('[data-sync-use]'); return synced(p); };
const base = { s: 'some-section', q: QUOTE, p: '', x: '', o: 0, c: 2, n: NOTE };

const one = await open('/');
await one.click('[data-sync-open]');
await one.click('[data-sync-make]');
ok('browser 1 makes a sync code', await synced(one));
const code = await one.$eval('[data-sync-shown]', (e) => e.textContent.replaceAll('-', ''));

await put(one, ID, base);
ok('a highlight with a note reaches the site, with no reload', await until(() => kept.map.size === 1 && record().includes(`"${ID}"`)));
ok('the stored record holds no word of the quote and no word of the note', ['zephyrquartz', 'harbour', 'drifts', 'marmaladeglacier', 'reminds'].every((w) => !record().includes(w)));
ok('the site keeps t and d for the highlight, and nothing else', Object.keys(JSON.parse(record()).hl[ID]).sort().join() === 'd,t');

const two = await open('', { context: await browser.createBrowserContext() });
await two.goto(one.url());
ok('browser 2 uses the code', await join(two, code));
ok('browser 2 gets the highlight and the note', await until(async () => (await hlOf(two)).hl?.[ID]?.q === QUOTE));
const got = (await hlOf(two)).hl[ID];
ok('the highlight has the same section, colour and note', got.s === base.s && got.c === 2 && got.n === NOTE);
ok('browser 2 does not send it back (the site t is the one that browser 2 holds)', got.t === (await hlOf(one)).hl[ID].t);

await put(two, ID, { n: 'an edited note', c: 3 });
ok('an edit in browser 2 reaches the site', await until(() => !record().includes('"hlGone"') && JSON.parse(record()).hl[ID].t === undefined === false && JSON.parse(record()).hl[ID].t > got.t));
await one.reload({ waitUntil: 'load' });
ok('and then browser 1, when the page loads', await until(async () => (await hlOf(one)).hl[ID]?.n === 'an edited note' && (await hlOf(one)).hl[ID].c === 3));
ok('the stored record still holds no word of the note', !record().includes('edited'));

await put(one, ID2, { ...base, q: 'second quote', n: '' });
await until(() => JSON.parse(record()).hl?.[ID2]);
await remove(one, ID);
ok('a delete in browser 1 reaches the site', await until(() => { const r = JSON.parse(record()); return !r.hl?.[ID] && r.hlGone?.[ID]; }));
await two.reload({ waitUntil: 'load' });
ok('and then browser 2: the highlight is gone, the other stays', await until(async () => { const h = await hlOf(two); return !h.hl[ID] && h.hl[ID2] && h.gone[ID]; }));

await one.evaluate(() => localStorage.setItem('mfcstcm_read_v1', JSON.stringify({ 'a-section': { readAt: new Date().toISOString() } })));
await one.reload({ waitUntil: 'load' });
await until(() => JSON.parse(record()).read?.['a-section']);
const old = await open('', { context: await browser.createBrowserContext() });
await old.evaluateOnNewDocument(() => Object.defineProperty(crypto, 'subtle', { value: undefined }));
await old.goto(one.url());
ok('a browser with no crypto.subtle still syncs ticks', await join(old, code) && await until(() => old.evaluate(() => !!JSON.parse(localStorage.getItem('mfcstcm_read_v1') ?? '{}')['a-section'])));
ok('and it has no highlights, and the site keeps the ones that it has', !(await hlOf(old)).hl && JSON.parse(record()).hl[ID2] && JSON.parse(record()).hlGone[ID]);

const sentKey = () => one.evaluate(() => localStorage.getItem('mfcstcm_hlsent_v1'));
ok('browser 1 keeps what the site confirmed, for its code', (await sentKey())?.includes('"ids"'));
await one.click('[data-sync-open]');
await one.click('[data-sync-stop]');
ok('"Stop sync" leaves the highlights in the browser, and empties the confirmed list', (await hlOf(one)).hl[ID2]?.q === 'second quote' && (await sentKey()) === null);

await finish();
