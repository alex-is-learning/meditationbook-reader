// Highlights and notes with the sync code: two browsers, each with its own localStorage, one stored record that cannot be read.
import { chrome } from './chrome.mjs';
import { handle } from '../../lib/sync.js';
import { memoryStore } from '../../lib/store.js';

// The endpoint counts the requests that carry highlights, and can be slow, so that a change can happen while a request is on the way.
const kept = memoryStore();
const log = [];
let slow = 0, inflight = false;
const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser, open, ok, wait, finish } = await chrome({
  api: {
    '/api/sync/': async (request) => {
      const body = await request.clone().json().catch(() => ({}));
      log.push({ ids: Object.keys(body.hl ?? {}), have: body.hlHave !== undefined, haveN: Object.keys(body.hlHave ?? {}).length });
      inflight = true;
      if (slow) await waitMs(slow);
      const answer = await handle(request, kept);
      inflight = false;
      return answer;
    },
  },
});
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
const sentWith = (id) => log.filter((r) => r.ids.includes(id)).length;
const record = () => { const [[, text]] = [...kept.map]; return text; };
const join = async (p, code) => { await p.click('[data-open=progress]'); await p.type('[data-sync-code]', code); await p.click('[data-sync-use]'); return synced(p); };
const base = { s: 'some-section', q: QUOTE, p: '', x: '', o: 0, c: 2, n: NOTE };

const one = await open('/');
await one.click('[data-open=progress]');
await one.click('[data-sync-make]');
ok('browser 1 makes a sync code', await synced(one));
const code = await one.$eval('[data-sync-shown]', (e) => e.textContent.replaceAll('-', ''));

await put(one, ID, base);
ok('a highlight with a note reaches the site, with no reload', await until(() => kept.map.size === 1 && record().includes(`"${ID}"`)));
ok('the stored record holds no word of the quote and no word of the note', ['zephyrquartz', 'harbour', 'drifts', 'marmaladeglacier', 'reminds'].every((w) => !record().includes(w)));
const asText = (d) => Buffer.from(d, 'base64').toString('latin1') + Buffer.from(d, 'base64').toString('utf8');
ok('read as base64 text, the stored copy holds no word of the quote or the note', Object.values(JSON.parse(record()).hl).every((w) => !/zephyrquartz|harbour|marmaladeglacier|reminds/.test(asText(w.d))));
ok('the site keeps t and d for the highlight, and nothing else', Object.keys(JSON.parse(record()).hl[ID]).sort().join() === 'd,t');

const two = await open('', { context: await browser.createBrowserContext() });
await two.goto(one.url());
ok('browser 2 uses the code', await join(two, code));
ok('browser 2 gets the highlight and the note', await until(async () => (await hlOf(two)).hl?.[ID]?.q === QUOTE));
const got = (await hlOf(two)).hl[ID];
ok('the highlight has the same section, colour and note', got.s === base.s && got.c === 2 && got.n === NOTE);
ok('browser 2 holds the same t as browser 1', got.t === (await hlOf(one)).hl[ID].t);
await wait(1500);
ok('browser 2 does not send back what it just got: one request in all carried it', sentWith(ID) === 1, String(sentWith(ID)));

await put(two, ID, { n: 'an edited note', c: 3 });
ok('an edit in browser 2 reaches the site', await until(() => JSON.parse(record()).hl[ID].t > got.t));
await one.reload({ waitUntil: 'load' });
ok('and then browser 1, when the page loads', await until(async () => (await hlOf(one)).hl[ID]?.n === 'an edited note' && (await hlOf(one)).hl[ID].c === 3));
ok('the stored record still holds no word of the note', !record().includes('edited'));

await put(one, ID2, { ...base, q: 'second quote', n: '' });
await until(() => JSON.parse(record()).hl?.[ID2]);
await remove(one, ID);
ok('a delete in browser 1 reaches the site', await until(() => { const r = JSON.parse(record()); return !r.hl?.[ID] && r.hlGone?.[ID]; }));
await two.reload({ waitUntil: 'load' });
ok('and then browser 2: the highlight is gone, the other stays', await until(async () => { const h = await hlOf(two); return !h.hl[ID] && h.hl[ID2] && h.gone[ID]; }));

// A highlight made while a request is on the way is kept, and goes with the next request.
const ID3 = 'cdefghjkmnpq', ID4 = 'rstuvwxy2345';
slow = 900;
await put(one, ID3, { ...base, q: 'slow first', n: '' });
ok('a request is on the way', await until(() => inflight));
await put(one, ID4, { ...base, q: 'made during the request', n: '' });
slow = 0;
ok('a highlight made during a request is kept in the browser', await until(async () => !!(await hlOf(one)).hl[ID4]) && !!(await hlOf(one)).hl[ID3]);
ok('and it reaches the site with the next request', await until(() => { const r = JSON.parse(record()); return r.hl?.[ID3] && r.hl?.[ID4]; }));

// More highlights than one request holds: each reaches browser 2.
const bulk = Array.from({ length: 45 }, (_, i) => `bulkword${i} ` + 'x'.repeat(1980));
await one.evaluate((quotes) => {
  const s = JSON.parse(localStorage.getItem('mfcstcm_hl_v1'));
  quotes.forEach((q, i) => {
    const L = 'abcdefghjkmnpqrstuvwxyz', id = 'bk' + L[Math.floor(i / 23)] + L[i % 23] + 'mnpqrstu';
    const t = new Date(Date.now() + i).toISOString();
    s.hl[id] = { s: 'some-section', q, p: '', x: '', o: i, c: 1, n: 'n'.repeat(1900), at: t, t };
  });
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet: false } }));
}, bulk);
const before = log.filter((r) => r.ids.length).length;
ok('45 big highlights all reach the site', await until(() => Object.keys(JSON.parse(record()).hl).length >= 47, 20000), String(Object.keys(JSON.parse(record()).hl).length));
ok('in more than one request', log.filter((r) => r.ids.length).length - before >= 2);
ok('and the site holds no word of them', !record().includes('bulkword'));
const late = await open('', { context: await browser.createBrowserContext() });
const bulkRequests = () => log.filter((r) => r.ids.some((id) => id.startsWith('bk'))).length;
const bulkBefore = bulkRequests();
await late.goto(one.url());
ok('browser 3 joins', await join(late, code));
ok('and has each of the 45', await until(async () => Object.keys((await hlOf(late)).hl).filter((id) => id.startsWith('bk')).length === 45, 20000));
await wait(1500);
ok('and it sends none of them back', bulkRequests() === bulkBefore);

// A time of the right form that is not a date (month 13) gets the time now before it is sent.
const ID5 = 'dfghjkmnpqrs';
await one.evaluate((id) => {
  const s = JSON.parse(localStorage.getItem('mfcstcm_hl_v1'));
  s.hl[id] = { s: 'some-section', q: 'odd time', p: '', x: '', o: 0, c: 1, n: '', at: '2026-13-01T00:00:00.000Z', t: '2026-13-01T00:00:00.000Z' };
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet: false } }));
}, ID5);
ok('an entry with a time that is not a date reaches the site with a real time', await until(() => JSON.parse(record()).hl?.[ID5]) && !Number.isNaN(Date.parse(JSON.parse(record()).hl[ID5].t)) && !Number.isNaN(Date.parse((await hlOf(one)).hl[ID5].t)));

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
await one.click('[data-open=progress]');
await one.click('[data-sync-stop]');
ok('"Stop sync" leaves the highlights in the browser, and empties the confirmed list', (await hlOf(one)).hl[ID2]?.q === 'second quote' && (await sentKey()) === null);

// Many highlights, in batches: the batches go once each, and then nothing is sent again.
const carried = () => log.filter((r) => r.ids.length).length;
const storedHl = () => Object.keys(JSON.parse(record()).hl ?? {}).length;
// Writes n highlights straight into localStorage, as a browser that had them before the code.
const seed = (p, n, quote) => p.evaluate((n, quote) => {
  const L = 'abcdefghjkmnpqrstuvwxyz';
  const s = { hl: {}, gone: {} };
  for (let i = 0; i < n; i++) {
    const t = new Date(Date.now() - (n - i) * 1000).toISOString();
    s.hl['q' + L[Math.floor(i / 529)] + L[Math.floor(i / 23) % 23] + L[i % 23] + 'mnpqrstu'] = { s: 'some-section', q: `w${i} ` + quote, p: '', x: '', o: i, c: 1, n: 'note', at: t, t };
  }
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
}, n, quote);
const codeOf = async (p) => { await p.waitForFunction(() => document.querySelector('[data-sync-shown]').textContent !== '', { timeout: 20000 }).catch(() => {}); return p.$eval('[data-sync-shown]', (e) => e.textContent.replaceAll('-', '')); };
const fresh = async () => { const p = await open('', { context: await browser.createBrowserContext() }); await p.goto(one.url()); return p; };

kept.map.clear();
const big1 = await fresh();
await seed(big1, 400, 'y'.repeat(1990));
const c0 = carried();
await big1.click('[data-open=progress]');
await big1.click('[data-sync-make]');
const bigCode = await codeOf(big1);
ok('400 big highlights all reach the site', await until(() => kept.map.size === 1 && storedHl() === 400, 60000), String(kept.map.size ? storedHl() : 0));
const batches = carried() - c0;
await wait(5000);
ok('each batch goes once: the count stops at the number of batches, and nothing goes out in the 5 seconds after', batches >= 4 && batches <= 12 && carried() - c0 === batches, `${batches} batches, ${carried() - c0} after the wait`);

const c1 = carried(), l1 = log.length;
await big1.reload({ waitUntil: 'load' });
await wait(3000);
ok('a reload sends no highlight, and names all 400 in hlHave', carried() === c1 && log.slice(l1).some((r) => r.haveN === 400 && r.ids.length === 0));

const c2 = carried();
const big2 = await fresh();
ok('browser 2 joins with the code', await join(big2, bigCode));
ok('and gets all 400 (the answer comes in pages)', await until(async () => Object.keys((await hlOf(big2)).hl).length === 400, 30000));
await wait(5000);
ok('browser 2 sends none of them back, in the 5 seconds after its last page', carried() === c2);

// More than 1,000: the site says so, the ticks still sync, and the highlights wait until one changes.
kept.map.clear();
const many = await fresh();
await seed(many, 1001, 'small quote');
await many.click('[data-open=progress]');
await many.click('[data-sync-make]');
const manyCode = await codeOf(many);
const LINE = 'That’s more highlights than the site can sync. The limit is 1,000.';
ok('with 1,001 highlights the sync box says the limit', await until(() => many.$eval('[data-sync-said]', (e) => e.textContent).then((t) => t === LINE), 20000));
await wait(1500);
const c3 = carried(), l3 = log.length;
await many.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<span data-id="tick-check"><button class="tick"></button></span>'); document.querySelector('[data-id=tick-check] .tick').click(); });
ok('a tick in that browser reaches the site', await until(() => Object.keys(JSON.parse(record()).read ?? {}).length === 1));
const sibling = await fresh();
ok('and a second browser', await join(sibling, manyCode) && await until(() => sibling.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mfcstcm_read_v1') ?? '{}')).length === 1)));
await wait(4000);
ok('no more request carries a highlight until one changes', carried() === c3, String(carried() - c3));
ok('the line stays while they are over the limit', (await many.$eval('[data-sync-said]', (e) => e.textContent)) === LINE);
await many.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('mfcstcm_hl_v1'));
  const t = new Date().toISOString();
  for (const id of Object.keys(s.hl).slice(0, 2)) { delete s.hl[id]; s.gone[id] = t; }
  localStorage.setItem('mfcstcm_hl_v1', JSON.stringify(s));
  document.dispatchEvent(new CustomEvent('mf:hl', { detail: { quiet: false } }));
});
ok('two deletes bring it under 1,000: the highlights sync and the line goes', await until(() => storedHl() === 999, 20000) && await until(() => many.$eval('[data-sync-said]', (e) => e.textContent).then((t) => t === 'Synced.'), 20000), String(storedHl()));

// A write that another request overwrote: the record lacks a highlight that the browser counts as sent. It goes again, once.
kept.map.clear();
const lostA = await fresh();
await seed(lostA, 3, 'lost write test');
await lostA.click('[data-open=progress]');
await lostA.click('[data-sync-make]');
const lostCode = await codeOf(lostA);
ok('three highlights reach the site', await until(() => kept.map.size === 1 && storedHl() === 3));
await wait(1500);
const [[lostKey, lostText]] = [...kept.map];
const lostRecord = JSON.parse(lostText);
const lostId = Object.keys(lostRecord.hl)[0];
delete lostRecord.hl[lostId];
kept.map.set(lostKey, JSON.stringify(lostRecord));
const lostFrom = log.length;
await lostA.reload({ waitUntil: 'load' });
ok('after a sync the lost highlight is in the store again', await until(() => !!JSON.parse(record()).hl?.[lostId], 10000));
await wait(1000);
ok('it took no more than two requests, and only one of them carried it', log.slice(lostFrom).filter((r) => r.ids.length).length === 1 && log.slice(lostFrom).length <= 3, String(log.slice(lostFrom).length));
const lostB = await fresh();
ok('a second browser joins', await join(lostB, lostCode));
ok('and gets all three, the lost one too', await until(async () => !!(await hlOf(lostB)).hl?.[lostId] && Object.keys((await hlOf(lostB)).hl).length === 3));
const lostC = carried();
await wait(4000);
ok('no request carries a highlight in the 4 seconds after', carried() === lostC);
await finish();
