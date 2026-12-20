# BAKE — highlights and notes (2026-12-20)

This is the record of run 7. It is apart from the main `BAKE.md` because another run works in this repo at the same time. The lead folds it into the main record when the run ends.

Goal: a reader can highlight words in three colours, add a note, see all highlights on one page, move through them with the keys, get a random one, keep them on each device with the sync code, send a link to one, and see the paragraphs that readers highlight most.
Budget: 5 hours, started 2026-12-20T08:15:00Z
Lead: the session model; workers: Sonnet; reviewer of the sync and the new endpoint: Opus
Your call: a highlight is tied to its words and not to a position. The stored copy is encrypted with the sync code. A share link carries the passage and not the note. "Most highlighted" counts paragraphs with no link to a reader. Highlight colours are apart from the state colours (tour, draft, stub).
Don't touch: Mark's text, the About page words, the other run's branches and clones, the keys `mfcstcm_read_v1`, `mfcstcm_sync_v1`, `mfcstcm_place_v1`, `mfcstcm_look_v1`, `mfcstcm_star_v1`. Each build and Chrome check runs on a server or a GitHub machine.
Gate at the end: the owner reads the new sentences of the site before they go live.

## Rubric
- [ ] Run 7: a reader selects words on a section page, picks one of three colours, adds, edits and empties a note, and deletes the highlight, and each state is there after a reload (mechanical: scripts/checks/hl-page.mjs in Chrome)
- [ ] Run 7: `/highlights/` lists the highlights in book order with their notes, the arrow keys move from one to the next, Random picks one, the Markdown export holds each quote, note and address, and a highlight whose words left the book has the tag "Text changed" (mechanical: scripts/checks/hl-list.mjs)
- [ ] Run 7: highlights and notes travel with a sync code in both directions (add, edit, delete), the stored record holds no readable word of a quote or a note, and a request from an older page changes no highlight (mechanical: check:sync, and two browsers in scripts/checks/hl-sync.mjs)
- [ ] Run 7: a share link opens the section at the passage with the words marked, and adds nothing to the second reader's highlights until that reader clicks the button (mechanical: Chrome check)
- [ ] Run 7: the counter endpoint adds one for a paragraph, refuses input of the wrong shape, and `/highlights/` shows the most highlighted paragraphs with text read from the site's own pages (mechanical: node check with a store in memory, and a Chrome journey)
- [ ] Run 7: every old check and each new one passes on a GitHub machine at the head of the branch (checks.yml says RESULT: success), and a preview deployment serves the feature (mechanical: run id, and curl of the preview)
- [ ] Run 7: the three highlight colours do not read as tour, draft or stub in light and in dark, and the bar and the box are usable at 390 px (judgement: screenshots from the server, a fresh reviewer)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| Shared code: text matching, store, check helper, spec | lead | `src/scripts/hl-text.js`, `hl-store.js`, `scripts/checks/chrome.mjs`, `bake/highlights/SPEC.md` | used by each lane | done |
| A: the section page | Sonnet, branch `hl-a` | see SPEC | `hl-page.mjs` | slice 1 merged (bar, marks, box with colours and Delete), slice 2 started (note, `h` key, `#hl=`, share link) |
| B: sync and encryption | Sonnet, branch `hl-b` | see SPEC | `check:sync`, `hl-sync.mjs` | merged, then back to the worker with the reviewer's faults |
| C: the list page | Sonnet, branch `hl-c` | see SPEC | `hl-list.mjs` | merged. Second task started: Copy link, share address in the export, the Most highlighted part |
| D: share link | worker A (section page, done and merged), worker C (list) | `src/scripts/hl-share.js` (lead) | `hl-page.mjs`, `hl-list.mjs` | section page done |
| E: most highlighted | a fourth Sonnet worker, branch `hl-e` (endpoint and count), worker C (the list) | `api/popular.js`, `lib/popular.js`, `src/scripts/hl-count.js`, `src/scripts/hl-blocks.js` (lead) | `popular.mjs`, `hl-count.mjs`, `hl-list.mjs` | started |
| Review, full gate on GitHub, preview, sentences to the owner | lead, fresh reviewers | | | waits |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Where a highlight holds | Its words (`q`) with 32 characters on each side, found again at each page view. A long passage with one changed word is found by its first and last 40 characters | `locate()` in `src/scripts/hl-text.js` |
| White space | Each run counts as one space, so new line breaks in Mark's source do not lose a highlight | `textOf()` |
| Marks in the page | `<mark>` elements added at run time. The built HTML is unchanged, so the text checks are unchanged | `hl-page.js` |
| The three colours | Blue `#cfe3ff`, violet `#e4d6ff`, pink `#ffd3e6` (dark: `#27456b`, `#46357a`, `#6b2d4b`). Four palettes were drawn beside draft and stub links, light and dark. Rejected: two with yellow (in the hue of the draft amber, and olive in dark mode, so the amber underline is hard to see on it) and one with cyan (near the tour green) | `--hl1` to `--hl3` in `src/styles/hl-page.css` |
| The counter accepts real paragraphs only | Each build writes the list of real paragraph keys (`dist/hl-keys.json`), and the endpoint refuses a section or a key that is not in it. Rejected: limits on sections and keys with eviction (20 requests still made the list empty) | `scripts/make-hl-keys.mjs`, `lib/popular.js` |
| What the site can read | The stored copy is encrypted with a key from the code. Each request carries the code, so the site's own sentence says only that the stored copy cannot be read without the code | the sync box in `Base.astro` |
| A fault in the highlights part of a request | It never stops ticks and stars: the answer is 200 with `hlError` (after the reviewer's finding) | `lib/sync.js` |
| Edit on one device, delete on another | The newest wins, as for ticks. A device with a slow clock can bring back a deleted highlight | `mergeHl()` |
| A separate record and separate worktrees | Another run was live in the repo with its guard on the main `BAKE.md` | Fold this file into `BAKE.md` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| A public endpoint with limits in place of a test of its input (review 2: the counter file could reach 24 MB; review 3: made-up keys still made the list empty) | Rung 1, code: the endpoint accepts only a section and a key of the built book, so a made-up row cannot exist | `scripts/make-hl-keys.mjs`, `lib/popular.js`, proof in `scripts/checks/hl-keys.mjs` |
| A check that proved the small case only (review 1: 40 highlights of 6,000 characters passed while 16,000 failed; review 3: two batches passed while four went round for ever) | Rung 2, checks: the sync journey has 400 highlights in 8 batches, counts the requests after the last batch, and has the 1,001 case | `scripts/checks/hl-sync.mjs`, `scripts/checks/sync.mjs` |
| A site sentence that claimed more than the code does (the sync box: "It can’t read your highlights"; the counter: "doesn’t know who you are") | Rung 3, a rule, because no check can judge if a sentence is true: the section "Highlights and notes" says what each sentence can claim | `AGENTS.md` |

## Log
- Step 1: Brief given. Lead wrote the shared code and the spec. Three lanes start side by side.
- Step 2: The lead tested the text matching in Chrome on all 296 section pages (index, quote, find again, wrap, unwrap). Two faults corrected: a passage with repeated last words got the first end, and a span could start on a join between two blocks. The slowest index took 31 ms (225,824 characters).
- Step 3: Lane A slice 1 passed its check on the server after 5 minutes of work and is merged. The preview of the branch `highlights` serves it. The owner has the address.
- Astra (the first pass for site sentences) is not available today: Codex refuses the model for this account. The lead writes the drafts in a relaxed voice and the owner reads them.
- Step 4: Lane B (sync) passed its checks and is merged. Lane A slice 2 (note, `h` key, `#hl=`, share link in and out) passed and is merged. Lane C (list page) passed and is merged, with one conflict in the script tag of `Base.astro`.
- Step 5: Fresh Opus review of the sync, with experiments against `handle()`. The encryption holds and older pages get the old answer. Two must-fix faults: a highlights batch that the server refuses stopped ticks and stars for good (40 entries of 16,000 characters gave 413 on each try), and the sentence in the sync box said that the site cannot read the highlights, but each request carries the code. Also: a 14 MB answer for a new device is over the host's limit. All went back to worker B with the checks that the reviewer found missing.
- Step 6: The fixes of the sync are merged (a fault in the highlights part gives 200 with `hlError`, batches by size, a paged answer, limits that fit together). All five highlight checks pass on the server on the merged branch. Main is merged in (lenses on volume pages, the stars link, the second PDF set).
- Step 7: Fresh Opus review of the counter endpoint and the share link, with experiments against `handlePopular`. The share link and the `#hl=` link pass: no text from a link reaches the page, and nothing is added without a click. Two must-fix faults in the counter: the stored file had no real size limit (a 24 MB file was possible, because any section id up to 200 characters was accepted), and the sender sent again at each page view for ever when the file was full. Also: the list loaded up to 60 section pages for hostile rows, and the sentence under "Most highlighted" claimed more than is true. All went back to workers E and C.
- The clock times in the first version of this log were estimates and did not agree with the clock, so the log now gives the order only.
- The Vercel Firewall has the new rule "Popular request limit" (30 requests a minute from one address to `/api/popular`), published before the endpoint is live.
- Step 7: The fixes of the counter and the list are merged (a size limit, a sender that stops, at most 24 page loads). Main is merged in again. At `010a25d`: the seven checks pass on the server with a full build, the GitHub run 50603190476 says `RESULT: success`, and the new live check `scripts/checks/hl-live.mjs` passes against the preview (a highlight through the sync endpoint and back, the stored copy, two counts for a test paragraph, test data removed).
- Step 8: A fresh Sonnet reviewer passed all 7 rubric lines at `010a25d`, with its own build and check runs on the server and its own reading of each check.
- Step 9: A second fresh Opus review of the fixes said "not safe to put live". One real sync fault: the list of ids that the page knows as sent was written again from each request alone, so a set of more than two batches went round in a loop and only part reached the site (experiment: 400 highlights, 200 in the store). One real weakness of the counter: made-up keys in real sections. 20 requests put 60 false rows at the top and the list showed nothing, and about 2,000 requests filled the file. Both went back to the workers. The counter fix is rung 1 of the ladder: the server accepts only a section and a key that are in the built book, so the limits and the eviction are not needed.
- A "Highlights" link is in the home page list under the tour (as "Starred" is), so that a phone reader finds the list. The sentence under "Most highlighted" now says when a count is sent.
- Step 10: Both faults of step 9 are corrected and merged. Sync: the map of sent ids now starts from the stored map, and the new checks failed on the old code (400 highlights: only 106 reached the site, and the requests never stopped). Counter: each build writes `dist/hl-keys.json` (296 sections, 15,239 keys, 217 KB), Chrome and the build script agree on every section page, and the endpoint refuses each other section and key. The live check passes against the preview with the new endpoint, so the function can load the list from the site's own address on the host.

