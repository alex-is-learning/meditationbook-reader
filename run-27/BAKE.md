# BAKE — run 27, the random buttons (2026-12-30)
Goal: a random button keeps the reader in the same kind of page. An audit of each random control found five faults: "Random practice" on a section page took the reader to one small practice in 94 of 100 picks, the practice page showed on the way on a weak signal, one random small practice turned Paragraph mode on for the whole tab, two screens had two random buttons with two results, a filter of the practice page steered the pick on each other page, and the `r` key gave a section on the practice page. The owner said: fix them.
Budget: 2.5 hours, started 2026-12-30T03:14:00Z
Lead: Fable 5.2; a fresh Sonnet reviewer
This record is apart from the main `BAKE.md`, as the records of runs 20 to 26 are.
Paste this before you walk away: /goal random buttons: the five faults of the audit are gone on the live site and checks.yml passes
Your call: no new word goes on the site. From the home page "Random practice" still gives a small practice in most picks, as before. The die for sections keeps its pool. "Continue reading" keeps its rule.
Don't touch: Mark's text, the labels of the buttons, the branch `panel-tidy` of run 26.

## Rubric
- [x] On a section page, "Random practice" opens a section page that has a row on the practice page: never a stub, never the same page, never a small practice, in 30 of 30 picks, and `/practices/` does not load on the way (mechanical: a Chrome journey with the list of requests, and lines of `npm run check:pages`)
- [x] A random small practice, and a click on a small practice, show one practice on its own page and leave Paragraph mode off: after it, a section at 1409 px opens as a normal page, and p3 at 390 px opens as a normal page (mechanical: a Chrome journey, and lines of `npm run check:pages` and `npm run check:para`)
- [x] No screen has two random controls with two results: p3 and p8 at 1409 px with one item on the screen show one random control at the top, and the last step of the small practices, p3 and p8 at 390 px shows one "Random" (mechanical: a Chrome journey that counts the visible controls, and lines of `npm run check:para`)
- [x] A filter of the practice page steers the pick only on that page: with "Starred" on and no star, "Random practice" on the home page and on a section page opens a practice in 10 of 10 picks, and on the practice page the `r` key opens a row that the filters show (mechanical: a Chrome journey, and lines of `npm run check:pages`)
- [x] Each check passes on the candidate commit (mechanical: `gh workflow run checks.yml` on the branch says `RESULT: success`)
- [x] The rules files say what is true now: the practices, Paragraph mode, the header path and the random section (mechanical: the files, read by the reviewer)
- [x] The change is live: the journeys of lines 1 to 4 pass against the production site (mechanical: the journeys with the live address)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The hop page for a random practice, and the links to it | lead | `src/pages/practices/random.astro`, `src/pages/index.astro`, `src/pages/v/**`, `src/pages/practices.astro`, `src/scripts/app.js`, `src/styles/site.css` | a build on a server, journeys in Chrome | done at `7061be4` |
| A switch of its own for the one-at-a-time view | lead | `src/scripts/para.js`, `src/scripts/app.js`, `src/layouts/Base.astro`, `src/styles/para.css` | journeys in Chrome | done at `7061be4` |
| Checks | lead | `scripts/checks/pages.mjs`, `scripts/checks/para.mjs`, `scripts/checks/self-test.mjs` | `checks.yml` on the branch | open |
| Rules files | lead | `.claude/rules/*.md`, `AGENTS.md` | the reviewer reads them | done at `90cf053` |
| Review | fresh Sonnet reviewer | none | a report for each rubric line | open |
| Merge and live check | lead | none | the live address | open |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| What "Random practice" means on a section page | A section that has a row on the practice page, and no stub: 45 pages today. The reader stays in the same kind of page. Before, each of the 1,018 rows had the same chance, so 94 of 100 picks were one small practice alone on the screen | In `src/pages/practices/random.astro`, take `asked` out of the count `all` |
| What it means on the home page | As before: a small practice has the chance of a row, so most picks are a small practice alone on the screen. The home page is no reading page, and the owner made that view for a quick idea of what to practise. New: no stub is in the pool | Add the stub rows to `sections` in the same file |
| Where the pick is made | A new small page, `/practices/random/`, with only addresses (39 KB, 14 KB on the line). The practice page (600 KB of HTML) no longer loads on the way, so it can no longer show before the jump | none: the old way is in git before this run |
| The filters of the practice page | They steer only the button and the `r` key on that page. A filter that the tab kept no longer steers "Random practice" on other pages, and the dead end on "Nothing matches" is gone. Lost: a reader with "Starred" on can no longer walk random starred practices from a section page. That reader uses the button on the practice page | Read `show`, `len`, `tag` and `name` of `mfcstcm_ppage_v1` in the new page. It then needs the words and the tag of each row |
| The switch of the one-at-a-time view | A second key, `mfcstcm_one_v1`, with one entry for each page. A random practice or item, a click on a small practice and each start on a phone set it. `p` and the button of the mode on a wide screen are Paragraph mode for the tab, as before | In `para.js`, make `start()` set `mfcstcm_para_v1` in each case |
| A page keeps its switch for the tab | A reader who left the page of small practices with one practice on the screen gets that view again on a later visit in the same tab, until Esc or the close button there | Clear the entry in `pagehide` |
| Two random controls on one screen | With one item on the screen, p3 and p8 hide "Random practice" above the title at each width. Under the thumb the end panel has no link "Random section". On a wide screen the end panel keeps the link: its words differ from "Random R" | The two lines of `para.css` |
| The `r` key on the practice page | It presses the page's own button. The label of the die there, and on the highlights page, is "Random section" with no key | The key handler in `app.js`, and `ownR` in `Base.astro` |
| The left arrow on the first step, in the own view of a page | It opens the previous section as a normal page at its top. With Paragraph mode on for the tab, it opens that section at its last chunk, as before | In `para.js`, take the test of `mfcstcm_para_v1` out of `leave()` |
| A key letter on the button "Random practice" | None. The run adds no word and no letter to a page | Add `<kbd>R</kbd>` in `practices.astro` |
| "Continue reading" after a random jump, a nearly empty section in the pool of the die, the whole page of small practices after Esc | Not changed. Each is a choice about another feature, and none sends the reader to another kind of page | none |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| A state key that one page writes for the next page, and that the next page no longer reads. Seen once in this run (a reviewer found it: `mfcstcm_para_back_v1` stayed after the left arrow), and the audit before the run found the same kind (`mfcstcm_para_v1` and the filters of the practice page) | 2, a check fails: three lines in `check:para` (“the left arrow on the first step …”). The lines pass on the fix and fail on the code before it | `scripts/checks/para.mjs`, Part G |

## Log
- 03:14 The run starts in a worktree of its own, on the branch `random-fixes` from `main` at `b9ece43`.
- 03:27 The code is at `7061be4`, and the checks and the rules at `90cf053`. A build on a server passes. `check:pages` and `check:para` run there.
- 03:36 A fresh reviewer passes lines 1 to 4 on the preview of `7e70162` and fails line 6: four rule sentences, and one bug (the key for the last chunk stayed after the left arrow in a page's own view).
- 03:40 The bug and the four sentences are corrected at `276a092`. `check:para` on a server: 179 lines pass.
- 03:42 The first gate fails on one line of `check:features:page`: at 390 px it wanted the switch of the tab after the link of “One item at a time”. The line now wants the switch of the page there. The new lines of `check:para` fail on the code before the correction (p3 opens at step 462 of 462) and pass on the correction.
- 03:46 The second review passes line 6. The home page run is on `main`, so `main` is merged into the branch at `6f82a79`: the new panel of the home page is whole, and its link “Random practice” has the new address.
- 03:52 The third review, of the merged commit `6f82a79`: lines 1 to 4 and 6 pass (18 of 18 journey lines on its preview, and 10 of 10 presses on the new home page panel).
- 04:05 The gate says `RESULT: success` on `6f82a79` (run 52673669855 of `checks.yml`).
- 04:06 `main` is at `9576b42` and the site is live with the change. The commits after `6f82a79` change only notes.
- 04:09 The journeys of lines 1 to 4 pass on the live site: 18 of 18 lines. A fresh reviewer runs them again and passes line 7, with 12 of 12 presses in a journey of its own.
