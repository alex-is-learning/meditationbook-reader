// Footnote marks in Chrome: the card with a mouse, with keys, with a finger, and in Paragraph mode.
// The test pages are picked from the built site, because the book changes each day.
import puppeteer from 'puppeteer-core';
import { chrome } from './chrome.mjs';
import { htmlPages, readPage, textOf, norm } from './footnotes.mjs';

const { browser, open, ok, wait, errors, finish, DIST } = await chrome();

const notes = [];
let side = null;
for (const { route, html } of htmlPages(DIST)) {
  if (!html.includes('fn-back')) continue;
  const { links, directory } = readPage(html);
  // "[1],[2]" with no space between is the hard case, so it comes first.
  if (!directory) for (const l of links) {
    const gap = l.back ? null : /^[,;]?( ?)\[\d+\]/.exec(l.after ?? '');
    if (gap && (!side || (side.space && !gap[1]))) side = { route, id: l.id, space: !!gap[1] };
  }
  for (const b of links.filter((l) => l.back)) {
    const marks = links.filter((l) => !l.back && l.n === b.n);
    if (!marks.length) continue;
    notes.push({
      route, directory, n: b.n, key: b.key, line: b.line.text, list: b.list ? textOf(b.list) : null,
      br: b.lines > 1, inner: links.find((l) => !l.back && l.start >= b.end && l.end <= b.line.b)?.n ?? null,
      far: b.blockNo - marks[0].blockNo, practice: marks[0].sub?.attrs.find((a) => a.name === 'data-p')?.value,
    });
  }
}
const section = notes.filter((x) => !x.directory);
const plain = (x) => !x.br && !x.inner && !x.list;
const pick = (label, list, test) => {
  const found = list.find(test) ?? null;
  console.log(found ? `     ${label}: ${found.route} note ${found.n}` : `note: the book has no page for "${label}", so that case is skipped`);
  return found;
};
const star = pick('asterisk note', section, (x) => x.key.startsWith('*') && plain(x));
const numbered = pick('numbered note', section, (x) => /^\d/.test(x.key) && !x.list);
const multi = pick('one line of a block with <br>', section, (x) => x.br && !x.list && !x.inner);
const nested = pick('a line that holds another mark', section, (x) => x.inner && notes.some((y) => y.route === x.route && y.n === x.inner));
const listed = pick('a line that ends with a colon before a list', section, (x) => x.list);
const far = pick('mark and line far apart', [...section].sort((a, b) => b.far - a.far), (x) => x.far > 8);
const practice = pick('a footnote in a small practice', notes, (x) => x.directory && x.practice);
console.log(side ? `     two marks side by side: ${side.route} ${side.id}` : 'note: the book has no page for "two marks side by side", so that case is skipped');
ok('the book has a page for an asterisk note', !!star);
// The mark after `id` in the text, when both are on one line of the screen.
const pairOf = (p, id) => p.evaluate((id) => {
  const all = [...document.querySelectorAll('.prose a.fn')];
  const a = document.getElementById(id), b = all[all.indexOf(a) + 1];
  if (!a || !b) return null;
  a.scrollIntoView({ block: 'center', behavior: 'instant' });
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  if (Math.abs(ra.top - rb.top) > 4) return null;
  return { b: b.id, y: (ra.top + ra.bottom) / 2, a1: ra.left + 1, a2: ra.right - 1, b1: rb.left + 1, b2: rb.right - 1 };
}, id);
const owner = (p) => p.evaluate(() => document.querySelector('.prose a.fn[aria-expanded]')?.id ?? null);

const mark = (x) => `#fnr-${x.n}`;
const back = (x) => `.prose a.fn-back#fn-${x.n}`;
const front = async (p) => { await p.bringToFront(); return p; };
const hidden = (p) => p.$eval('#fn-card', (c) => c.hidden);
const up = (p) => p.waitForSelector('#fn-card:not([hidden])', { timeout: 2000 }).then(() => true, () => false);
const words = (p) => p.$eval('#fn-card', (c) => c.textContent).then(norm);
const hash = (p) => p.evaluate(() => location.hash);
const scrolled = (p) => p.evaluate(() => scrollY);
const inWindow = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; });
const noSideways = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const centre = async (p, sel) => {
  await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await wait(200);
  return p.$eval(sel, (e) => { const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
};
const same = (got, x) => (x.list ? got.replace(/\s/g, '') === (x.line + x.list).replace(/[\s\u200b]/g, '') : got === x.line);
const diff = (got, x) => (same(got, x) ? '' : `card "${got.slice(0, 80)}" (${got.length}), line "${x.line.slice(0, 80)}" (${x.line.length})`);

// ---------- A: a mouse at 1409 by 749 ----------
const mouse = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: 'new', args: [...(process.env.CI ? ['--no-sandbox'] : []), '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'] });
const desk = async (route) => front(await open(route, { context: await mouse.createBrowserContext() }));
const hover = async (p, sel) => {
  await p.mouse.move(2, 2);
  const at = await centre(p, sel);
  await p.mouse.move(at.x, at.y);
  return at;
};

async function hoverJourney(label, x) {
  const p = await desk(x.route);
  ok(`${label}: the card is hidden at first`, await hidden(p));
  await hover(p, mark(x));
  ok(`${label}: a mouse on the mark shows the card`, await up(p));
  const got = await words(p);
  ok(`${label}: the card holds exactly the words of the line${x.list ? ' and the list' : ''}`, same(got, x), diff(got, x));
  ok(`${label}: the card is inside the window, with no sideways scroll`, (await inWindow(p, '#fn-card')) && (await noSideways(p)));
  await p.mouse.move(2, 2);
  await wait(600);
  ok(`${label}: the card hides when the mouse goes away`, await hidden(p));
  return p;
}

for (const [label, x] of [['asterisk note', star], ['numbered note', numbered]]) {
  if (!x) continue;
  const p = await hoverJourney(label, x);
  const at = await hover(p, mark(x));
  await up(p);
  await p.mouse.click(at.x, at.y);
  await wait(500);
  ok(`${label}: a click goes to the line, and the card hides`, (await hash(p)) === `#fn-${x.n}` && (await inWindow(p, back(x))) && (await hidden(p)), `${await hash(p)}`);
  await p.mouse.move(2, 2);
  const home = await centre(p, back(x));
  await p.mouse.click(home.x, home.y);
  await wait(500);
  ok(`${label}: a click on the mark of the line goes back`, (await hash(p)) === `#fnr-${x.n}` && (await inWindow(p, mark(x))), await hash(p));

  // Tab comes to the mark from the link before it. The second time the page is at the top, so the browser scrolls to the mark.
  for (const [where, away] of [['a mark on the screen', false], ['a mark out of view', true]]) {
    const k = await desk(x.route);
    await k.focus(mark(x));
    await k.keyboard.down('Shift');
    await k.keyboard.press('Tab');
    await k.keyboard.up('Shift');
    if (away) await k.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    else await centre(k, mark(x));
    await wait(300);
    if (away && (await inWindow(k, mark(x)))) { console.log(`note: ${label}: the mark is on the first screen, so "${where}" is skipped`); continue; }
    await k.keyboard.press('Tab');
    await wait(500);
    const focused = await k.$eval(mark(x), (e) => e === document.activeElement);
    ok(`${label}: keyboard focus on ${where} shows the card`, focused && !(await hidden(k)) && same(await words(k), x), `focus ${focused}, card ${(await hidden(k)) ? 'hidden' : 'shown'}`);
    if (!away && !(await hidden(k))) {
      await k.keyboard.press('Escape');
      await wait(100);
      ok(`${label}: Escape hides the card`, await hidden(k));
    }
  }
}

if (multi) await hoverJourney('line of a <br> block', multi);
if (listed) await hoverJourney('colon and list', listed);
if (nested) {
  const inner = notes.find((y) => y.route === nested.route && y.n === nested.inner);
  const p = await desk(nested.route);
  await hover(p, mark(nested));
  await up(p);
  const before = await hash(p);
  const at = await p.$eval(`#fn-card a.fn[data-fn="${nested.inner}"]`, (e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => null);
  ok('nested: the card holds the mark that its line holds', !!at);
  if (at) {
    await p.mouse.move(at.x, at.y);
    await wait(100);
    await p.mouse.click(at.x, at.y);
    await wait(400);
    const got = (await hidden(p)) ? '' : await words(p);
    ok('nested: a click on it changes the words of the card to the other line', same(got, inner), diff(got, inner));
    ok('nested: and the address does not change', (await hash(p)) === before, await hash(p));
  }
}
if (side) {
  const p = await desk(side.route);
  const at = await pairOf(p, side.id);
  if (!at) console.log('note: the two marks are not on one line at 1409 px, so the mouse case is skipped');
  else {
    await p.mouse.move(2, 2);
    await p.mouse.move((at.a1 + at.a2) / 2, at.y);
    ok('two marks: a mouse on the first one shows its card', (await up(p)) && (await owner(p)) === side.id, await owner(p));
    await p.mouse.move((at.b1 + at.b2) / 2, at.y);
    await wait(40);
    await p.mouse.move(2, 2);
    await wait(900);
    ok('two marks: a mouse that goes across the second one and away leaves no card', await hidden(p), await owner(p));
  }
}
await mouse.close();

// ---------- B: a finger at 390 by 844 ----------
const phone = async (route) => front(await open(route, { w: 390, h: 844, touch: true, context: await browser.createBrowserContext() }));
const tap = async (p, at) => { await p.touchscreen.tap(at.x, at.y); await wait(400); };
const where = (p, sel) => p.$eval(sel, (e) => { const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
// A point at the side of the window that is neither the card nor anything that a tap would open.
const bare = (p) => p.evaluate(() => {
  for (let y = 80; y < innerHeight - 80; y += 20) {
    const el = document.elementFromPoint(6, y);
    if (el && !el.closest('a, button, #fn-card, input, label')) return { x: 6, y };
  }
});

for (const [label, x] of [['finger, asterisk note', star], ['finger, numbered note', numbered], ['finger, line of a <br> block', multi], ['finger, colon and list', listed]]) {
  if (!x) continue;
  const p = await phone(x.route);
  await centre(p, mark(x));
  const y = await scrolled(p), address = await hash(p);
  const stays = async () => (await hash(p)) === address && Math.abs((await scrolled(p)) - y) < 1;
  await tap(p, await where(p, mark(x)));
  ok(`${label}: a tap shows the card`, !(await hidden(p)) && same(await words(p), x), (await hidden(p)) ? 'hidden' : diff(await words(p), x));
  ok(`${label}: the address and the scroll position do not change`, await stays(), `${await hash(p)}, ${y} to ${await scrolled(p)}`);
  ok(`${label}: the card is inside the window, with no sideways scroll`, !(await hidden(p)) && (await inWindow(p, '#fn-card')) && (await noSideways(p)));
  await tap(p, await where(p, mark(x)));
  ok(`${label}: a second tap on the mark hides it`, (await hidden(p)) && (await stays()));
  await tap(p, await where(p, mark(x)));
  const out = await bare(p);
  if (out) await tap(p, out);
  ok(`${label}: a tap outside hides it`, !!out && (await hidden(p)) && (await stays()));
  await tap(p, await where(p, mark(x)));
  const own = `#fn-card a.fn-back[data-fn="${x.n}"]`;
  const href = await p.$eval(own, (e) => e.getAttribute('href')).catch(() => null);
  ok(`${label}: on the card, the mark of the line links to the line`, href === `#fn-${x.n}`, href);
  if (href) {
    await p.$eval(own, (e) => e.scrollIntoView({ block: 'nearest' }));
    await tap(p, await where(p, own));
    await wait(300);
    ok(`${label}: a tap on it goes to the line and hides the card`, (await hash(p)) === `#fn-${x.n}` && (await inWindow(p, back(x))) && (await hidden(p)), await hash(p));
  }
}

if (side) {
  const p = await phone(side.route);
  const at = await pairOf(p, side.id);
  if (!at) console.log('note: the two marks are not on one line at 390 px, so the finger case is skipped');
  else {
    await wait(200);
    await tap(p, { x: at.a2, y: at.y });
    ok('two marks: a tap on the last letter of the first one shows the card of the first', (await owner(p)) === side.id, await owner(p));
    await tap(p, { x: at.b1, y: at.y });
    ok('two marks: a tap on the first letter of the second one shows the card of the second', (await owner(p)) === at.b, await owner(p));
  }
}

// ---------- C: Paragraph mode ----------
const shown = (p, sel) => p.$eval(sel, (e) => !e.closest('.pm-off') && e.getClientRects().length > 0);
if (far) {
  const p = await front(await open(far.route, { context: await browser.createBrowserContext() }));
  await p.keyboard.press('p');
  await p.waitForSelector('html.pm-ready', { timeout: 5000 }).catch(() => {});
  const found = await p.evaluate((sel) => {
    const m = window.mfPara;
    if (!m?.on) return false;
    for (let i = 0; i < m.n; i++) { m.go(i); if (!document.querySelector(sel).closest('.pm-off')) return true; }
    return false;
  }, mark(far));
  ok('paragraph mode: it is on, and one chunk holds the mark', found && (await shown(p, mark(far))));
  ok('paragraph mode: the line is in another chunk', found && !(await shown(p, back(far))), `${far.far} blocks apart`);
  if (found) {
    const at = await centre(p, mark(far));
    await p.mouse.click(at.x, at.y);
    await wait(500);
    ok('paragraph mode: a click on the mark shows the chunk of the line, and the mode stays on', (await p.evaluate(() => window.mfPara.on)) && (await shown(p, back(far))) && (await hidden(p)), await hash(p));
    if (await shown(p, back(far))) {
      const home = await centre(p, back(far));
      await p.mouse.click(home.x, home.y);
      await wait(500);
      ok('paragraph mode: a click on the mark of the line shows the chunk of the first mark again', (await p.evaluate(() => window.mfPara.on)) && (await shown(p, mark(far))), await hash(p));
    }
  }
}

// ---------- D: one practice at a time, under the thumb ----------
if (practice) {
  const p = await phone(`${practice.route}#${practice.practice.replace(/^aux:/, '')}`);
  await wait(500);
  // A click from inside the page does not scroll up to the button, so the practice in the address stays on the screen.
  if (!(await p.evaluate(() => window.mfPara?.on))) await p.$eval('button[data-para]', (b) => b.click());
  await p.waitForSelector('html.pm-ready .pm-hud', { timeout: 5000 }).catch(() => {});
  await wait(300);
  const there = await shown(p, mark(practice));
  ok('practice: the mode shows the practice with the mark', there && (await p.evaluate(() => window.mfPara.on)));
  if (there) {
    await centre(p, mark(practice));
    await tap(p, await where(p, mark(practice)));
    const edges = await p.evaluate(() => ({ card: document.querySelector('#fn-card').getBoundingClientRect().bottom, bar: document.querySelector('.pm-hud')?.getBoundingClientRect().top }));
    ok('practice: a tap shows the card above the bar', !(await hidden(p)) && same(await words(p), practice) && edges.card <= edges.bar + 0.5, JSON.stringify(edges));
  }
}

await finish();
