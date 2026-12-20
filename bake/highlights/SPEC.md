# Highlights and notes: the contract between the lanes

This file is for the workers of this run. The lead removes it when the run ends, and the lasting rules go into `AGENTS.md`.

Read `AGENTS.md` first. Its rules apply to each lane.

## Rules for each worker

- On the Mac: only read, edit, grep and git, in your own worktree. Never run `npm`, `node`, `astro` or Chrome on the Mac. Never touch the main checkout or a branch that is not yours.
- Build and check on the box, in your own clone. The loop:
  1. `git add -A && git commit -m "<what>" && git push -q origin <your branch>`
  2. `ssh box 'cd ~/coding/unfolding/<your clone> && git fetch -q origin && git checkout -q --detach origin/<your branch> && export CHROME=/usr/bin/chromium CI=1 SKIP_PDF=1 && npm run build > build.log 2>&1; tail -3 build.log; node scripts/checks/<your check>.mjs 2>&1 | tail -40'`
  3. For a look at a page: a small puppeteer script in the clone on the box writes a PNG, `scp box:<path> <your scratch folder>` brings it, and you read it. Do not commit such a script.
- `SKIP_PDF=1` is for speed. Do not use the other clones on the box (`meditationbook-reader`, `-lane`, `-lane2` belong to another run).
- Do not edit a file that another lane owns (table below). If you need a change there, say so in your receipt.
- A second run works in this repo at the same time. Keep each change to `app.js`, `Base.astro`, `site.css`, `lib/sync.js`, `lib/merge.js`, `package.json` and `checks.yml` as small as the task permits, and do not reformat lines that you do not change.
- Code style of the repo: no dependency, small functions, a comment only for a reason that the code cannot show, in plain sentences.
- Words that a reader sees: short, relaxed, with contractions ("isn't"), as a person talks to friends. Each one is a draft that the owner reads. Keep them together: one `const WORDS = { … }` at the top of your script, or plain text in your `.astro` file. List each one in your receipt.
- The author is "Mark" in the site's sentences. Never put a sentence of the book in the repo: a check uses text that it reads from the built page.
- No unit tests. Your acceptance is a Chrome journey (or the node sync check) that prints `ok` or `FAIL` lines and `ALL PASS`.
- Receipt, about 200 words: commit and scope, checks run with results, what fails or is uncertain, the reader-visible words, the next ready task.

## Shared code (the lead wrote it, do not change its contracts)

- `src/scripts/hl-store.js`: `hlState`, `hlWrite(state, quiet)`, `onHl(fn)`, `hlAll`, `hlOf(sectionId)`, `hlGet(id)`, `hlAdd`, `hlSet(id, { c, n, k })`, `hlRemove(id)`, `HL`, `MAX_QUOTE`, `MAX_NOTE`, `MAX_HL`. The shape of `localStorage` `mfcstcm_hl_v1` is in its first comment.
- `src/scripts/hl-text.js`: `textOf(root)`, `locate(text, entry)`, `quoteAt(index, start, end)`, `spanOf(index, range)`, `rangeOf(index, start, end)`, `pieces(index, spans)`, `squash`.
- `lib/merge.js`: `HL_ID`, the test of a highlight id.
- `scripts/checks/chrome.mjs`: `const { base, browser, kept, open, ok, wait, finish } = await chrome({ api })`.
- If one of these has a fault, correct it in your lane and name the change in your receipt.

The section id of a section page is `document.querySelector('[data-mark]').dataset.mark`. The root for `textOf` is `document.querySelector('article.page')`.

## Lanes and owned files

| Lane | Branch, worktree, box clone | Owns |
|---|---|---|
| A, the section page | `hl-a`, `.claude/worktrees/hl-a`, `mbr-hl-a` | `src/scripts/hl-page.js`, `src/styles/hl-page.css`, `scripts/checks/hl-page.mjs`, one import line in the script tag of `Base.astro` |
| B, sync | `hl-b`, `.claude/worktrees/hl-b`, `mbr-hl-b` | `lib/merge.js`, `lib/sync.js`, `src/scripts/hl-crypto.js`, `src/scripts/hl-sync.js`, the sync part of `src/scripts/app.js`, the sync box in `Base.astro`, `scripts/checks/sync.mjs`, `scripts/checks/hl-sync.mjs` |
| C, the list page | `hl-c`, `.claude/worktrees/hl-c`, `mbr-hl-c` | `src/pages/highlights.astro`, `src/scripts/hl-list.js`, `src/styles/hl-list.css`, `scripts/checks/hl-list.mjs`, the header link in `Base.astro` with its line in the inline head script and its CSS |

## Lane A: the section page

A reader selects words, picks a colour, and the words stay marked.

- Scope: every page that has `article.page` and `[data-mark]` (a section page). Only text inside `[data-book]` can be marked.
- The bar: when the selection is not empty and both ends are inside `[data-book]`, show a small box (`#hl-bar`, `role="toolbar"`) with three round colour buttons (`data-c="1"`, `2`, `3`, each with an `aria-label`) and a `Note` button. Take the span (`spanOf`) when the bar shows, so that a tap that clears the selection still has it. With a mouse the bar sits above the first line when there is room. On a touch screen it sits below the last line, because the system menu is above the selection. Hide it on Escape, on scroll, and when the selection is empty.
- A colour button: `hlAdd` with `quoteAt`, clear the selection, paint. The `Note` button does the same with the last colour used (`localStorage` `mfcstcm_hlc_v1`, this device only) and opens the box of the new highlight with the cursor in the note.
- Key: with a selection in the text, `h` makes a highlight in the last colour used. Not in an input or textarea, not with a modifier key.
- Marks: `<mark class="hl" data-hl="<id>" data-c="<1|2|3>">`, one for each piece from `pieces()`. Where highlights overlap, `data-hl` holds the ids with a space between them and the colour is that of the newest. The last piece of a highlight with a note has the class `has-note`, and CSS shows a small sign there with `::after` (no element, so the text index stays the same). Unpaint = replace each mark with its children, then `normalize()`. Paint all highlights of the section from one fresh index, from the last piece to the first. Paint again after each `onHl`.
- The marks exist only at run time. The built HTML does not change.
- The box of a highlight: a click on a mark opens `<dialog id="hl-pop">` with `show()` (not modal: `app.js` leaves the arrow keys alone while a dialog is open). It holds the three colour buttons (the current one pressed), a textarea for the note (saved by `hlSet` when the reader stops typing for 600 ms, and when the box closes), `Delete`, and a link `All highlights` to `/highlights/`. Leave room for one more button, `Copy link` (a later task). It closes on Escape and on a click outside it. The first piece of each highlight has `tabindex="0"`, and Enter opens the box.
- A highlight whose words are not on the page (`locate` gives null) is not painted. It stays in the store.
- A link from the list: the address `…#hl=<id>` scrolls the first piece of that highlight to the middle of the screen and gives it the class `flash` for 2 seconds. Do it after the paint.
- Colours: variables `--hl1`, `--hl2`, `--hl3` in `hl-page.css`, with dark values in both dark blocks (see "Reader settings and place" in `AGENTS.md`: the dark colours are written twice). Start with blue `#cfe3ff`, violet `#e4d6ff`, pink `#ffd3e6`, and dark `#27456b`, `#46357a`, `#6b2d4b`. The lead chooses the last values from screenshots. The text on a mark keeps the page's ink colour, and a link inside a mark keeps its underline.
- CSS in its own file, imported in `hl-page.js` (`import '../styles/hl-page.css'`) or in `Base.astro`, whichever the build takes.
- Export for the other lanes from `hl-page.js`: nothing. The other lanes use the store and the address.
- Check `scripts/checks/hl-page.mjs` (Chrome, with `chrome()`): on a real section page at 1409 x 749 and at 390 x 844 with touch: select words inside one paragraph with a real mouse drag or `Selection` API plus the event that your code listens to, see the bar inside the screen, click colour 2, see a mark with the same words; reload, the mark is there; a selection over two paragraphs and over a link gives marks with the same words in total; two highlights that overlap both survive a reload and a delete of one leaves the other; a note is saved, shown after a reload, edited and emptied; each of the three colours; `Delete` removes the marks and the page text is as before (compare `textOf` text before and after: the same string); `#hl=<id>` scrolls to the mark; the `h` key; no sideways scroll at 390 px with the bar open; a highlight whose stored words are not on the page does not break the others; the arrow keys do not leave the page while the box is open. The page text (`article.page` `textContent`) is the same with and without marks.

## Lane B: sync

Highlights and notes go with the sync code. The stored copy cannot be read without the code.

- `src/scripts/hl-crypto.js`: a key from the code with HKDF-SHA-256 (salt `mfcstcm-hl-v1`, info `highlights`) for AES-GCM 256. `seal(code, object)` gives base64 of a random 12-byte iv and the ciphertext. `unseal(code, text)` gives the object, or null. Cache the key for each code. If `crypto.subtle` is missing, highlights do not sync and nothing else breaks.
- The wire, as more fields of the request that `syncNow` already sends:
  - `hl`: `{ id: { t, d } }`. `t` is the entry's `t`. `d` is `seal(code, entry without t)`. Only the entries that the site does not have in this version (see `sent` below), at most 40 in one request. If more wait, sync again.
  - `hlGone`: `{ id: time }`, each delete that this browser knows.
  - `hlHave`: `{ id: t }`, each highlight in this browser. Its presence says that this page knows highlights.
- `lib/merge.js`: `mergeHl(a, b)` with `a` and `b` as `{ hl: { id: { t, … } }, gone: { id: time } }`. For each id the entry with the newest `t` wins (same `t`: the entry of `a`). A delete wins only if its time is later than the entry's `t`. The result has an id in `hl` or in `gone`, never in both. The page uses it with full entries, the server with `{ t, d }`. This is the one rule, as `merge()` is for ticks. Do not change `merge()`.
- `lib/sync.js`: the record gets `hl` and `hlGone`. Validate: id by `HL_ID`, `t` by `TIME`, `d` a base64 string of at most 16,000 characters, at most 1,000 highlights and 5,000 deletes in a record, a time in the future becomes now (as `marks()` does). Raise `MAX_BYTES` to 300,000. `MAX_MARKS` still counts only ticks and stars. A request with no `hlHave` changes no highlight, and its answer has no `hl` and no `hlGone` (an older page gets the answer that it got before). A request with `hlHave` gets `hlGone` (all) and `hl` with each stored entry whose `t` is not the `t` in `hlHave` for that id. `forget` deletes all, as now. The store must hold no readable word of a quote or a note: the check reads the stored record and looks for a word of the quote.
- `src/scripts/hl-sync.js`: `hlOut(code)` (async) gives the three request fields. `hlIn(code, answer, same)` (async) takes the answer: `same` is true when the highlights of this browser did not change during the request, and then the answer replaces what it covers (the server's `t` wins, because it corrects a fast clock), else `mergeHl` and sync again. It writes with `hlWrite(state, true)`. It keeps `sent`, the `{ id: t }` that the site confirmed, in `localStorage` `mfcstcm_hlsent_v1` with the code that it belongs to. A new code, "Stop sync", "Delete the copy on the site" and a 404 ("gone") empty it. An entry that does not unseal is skipped and stays on the site.
- `app.js`: call `hlOut` and `hlIn` in `syncNow`, start a sync on `onHl` when the change is not quiet (`soon()`), and empty `sent` at stop, forget and gone. The `sendBeacon` at `pagehide` stays as it is (it cannot wait for the encryption): a highlight made in the last second goes with the next page view. Never change the shape or the name of an existing `localStorage` key.
- The sync box (`Base.astro`): the sentence "The site keeps your ticks and stars under this code…" must be true for highlights and notes. Draft the change, as few words as possible, and list it in the receipt. `AGENTS.md` says: no new field in the store without a line in the box that tells the reader.
- Checks: more cases in `scripts/checks/sync.mjs` (node, no Chrome): two devices add, edit and delete; the newest wins; a delete wins over an older edit and loses to a newer one; a future time; a bad id, a bad `d`, too many; a request with no `hlHave` changes nothing and gets no `hl`; an old record with no `hl` still works; the stored text holds no quote word. `scripts/checks/hl-sync.mjs` (Chrome, two browser contexts): browser 1 makes a code, a highlight with a note is written to `localStorage` in the shape of the store and the event `mf:hl` is sent (lane A's interface is not needed), browser 2 uses the code and gets the same highlight and note; an edit in 2 reaches 1; a delete in 1 reaches 2; the stored record in `kept.map` holds no word of the quote and no word of the note; "Stop sync" leaves the highlights in the browser. The old `check:pages` sync journey must still pass: run `node scripts/checks/pages.mjs` once before your receipt.

## Lane C: the list page

`/highlights/` shows the reader's highlights and notes.

- `src/pages/highlights.astro` with `Base` (title `Highlights`, crumb as `starred.astro` has). Not in the search index. It holds the heading, the controls, a line for "nothing yet", an empty `<ol data-hl-list>`, and `<script type="application/json" data-hl-sections>` with one row for each section in book order: `[id, title, route, volume number, volume title]` (from `inOrder` and `volumeOf` in `src/lib/book.js`).
- `src/scripts/hl-list.js` fills the list from `hlAll()`: one group for each section, in book order, with the section title as the group heading (a link to the section). In a group the highlights are in the order of `o`. A highlight whose section is not in the book any more goes in a last group.
- One highlight: the words in a `blockquote` with a bar in its colour at the left, the note under it, and small controls: the three colours, `Edit note` (a textarea in place, saved as in lane A), `Open in the book` (to `<route>#hl=<id>`), `Delete`. Leave room for one more button, `Copy link` (a later task). Each item is `<li data-hl-item="<id>" tabindex="-1">`.
- "Text changed": after the first paint, for each section that has highlights, fetch its page (`route`), parse it with `DOMParser`, and run `locate(textOf(doc.querySelector('article.page')).text, entry)`. If it gives null, the item gets the tag `Text changed` and keeps its stored words. At most 4 fetches at one time.
- Keys, when no input or textarea has the focus and no dialog is open: ArrowDown, ArrowRight and `j` go to the next visible item, ArrowUp, ArrowLeft and `k` to the previous one, Enter opens it in the book, `r` is the Random button. The item that the keys are on has the class `is-on`, the focus, and is scrolled to the middle of the screen.
- `Random`: goes to a visible item chosen at random, not the current one when there are two or more.
- Colour filter: `All` and the three colours, as a `role="radiogroup"` like the other filters of the site. Hidden items are skipped by the keys and by Random. The export takes what is visible.
- Export: `Copy as Markdown` and `Save as a file` (`meditationbook-highlights.md`). Form: `# Highlights: <book name>`, then `## <volume>`, `### <section title>`, then for each highlight a `>` quote, the note as a paragraph when there is one, and the full address of the section page.
- The header link: `<a data-hls href="/highlights/">` with a small coloured square and the count, shown only when the reader has a highlight. Follow the pattern of the stars link exactly (`data-starred` on `<html>` from the inline head script, CSS that shows the link, `padding-right` of the home title): the attribute is `data-highlighted`. `npm run check:pages` tests that the tools do not cover the home title: run `node scripts/checks/pages.mjs` once with a highlight and a star in the browser, or add that case to your own check.
- Repaint after each `onHl`.
- Check `scripts/checks/hl-list.mjs` (Chrome): put highlights in `localStorage` in the shape of the store, with words that the check reads from two built section pages (so that they are real) and one with words that are not in the book; the list is in book order; the fake one has the tag and the real ones do not; the keys move the `is-on` item and Enter goes to the right address; Random moves; the colour filter hides and the keys skip; a note edit and a delete reach `localStorage`; the Markdown holds each visible quote, note and address; the header link shows the count on the home page and the tools do not cover the title; nothing yet shows the line; no sideways scroll at 390 px.

## Later tasks (after lanes A and C are merged)

- Share link: `<route>#hlq=<base64url of JSON>` with `{ q, p, x, c }` for a quote of at most 160 characters, else `{ a, z, l, p, x, c }` (first 60, last 60, length). The page that receives it marks the words with a dashed outline (not in the store), scrolls there, and shows a small bar with one button that adds it to the reader's own highlights. A link never changes the reader's highlights by itself, and no text from the link is written into the page. The note is not in the link.
- Most highlighted: a counter for each paragraph, with no link to a reader. `POST /api/popular/` adds one, `GET` gives the top paragraphs. The list page shows them with text that it reads from the site's own pages.
