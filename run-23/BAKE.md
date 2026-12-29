# BAKE — run 23: one item at a time for p3 and p8 (2026-12-29)
Goal: the section pages of p3 and p8 have a one-at-a-time view with a random pick, on a phone too, made from Mark's current text. It takes the place of two out-of-date tools that his page still points to (random samplers of an older copy of the book). The small practices have this view since run 12 and run 17.
Budget: 4 hours, started 2026-12-29T05:55:28Z
Lead: Fable 5.2; workers: Sonnet
Your call: p3 and p8 only, by id. Steps go in page order, and Random is a jump. No stars or ticks on a single item. The owner picked the words of the two buttons at the start of the run: "One at a time" and "Random one".
Don't touch: Mark's words, the storage keys, the page of small practices and the normal section pages (same behaviour as before), the About page, any message to Mark.

## Rubric
- [ ] A1: on the built site of branch `items`, each top-level list item of p3 and p8 is one step with its whole text, in page order, no text is lost, at 1409 px with keys and at 390 px with touch, and Random goes to another item (mechanical: `npm run check:para` with the new cases)
- [ ] A2: the full gate passes on the candidate commit (mechanical: `gh workflow run checks.yml --ref items`, line `RESULT: success`)
- [ ] A3: the view is live on the site with the owner's words on the two buttons (mechanical: the live p8 page has `data-items` and both buttons)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| Code: item view for p3 and p8 | Sonnet worker, branch `items` | `src/**`, `.claude/rules/**`, `AGENTS.md` (not the Commands table) | builds on a server, screenshots at 1409 px and 390 px | done, `05d548f` |
| Checks from the contract | Sonnet worker, branch `items-checks` | `scripts/checks/**`, `package.json` scripts, the Commands table | new cases pass on the merged code, the self-test sees a broken page | done, `5de47f7` |
| Merge, full gate, preview, review, live | lead | — | A1 to A3 | gate green on `63e31e6`; review 1 found 3 defects; fix round 1 is merged; gate 2 and review 2 run |

## Contract (item view)
1. Pages: the section pages of `p3` and `p8` (`ITEM_SECTIONS` in `src/lib/items.js`). A page qualifies only when its section text has 50 or more top-level list items. A listed section that does not qualify is a normal section page and the build prints `WARNING`.
2. A qualifying page has `data-one` and `data-items` on `<html>`. No other page has `data-items`.
3. First line of the page: `button[data-para]` ("One at a time") and `button[data-item-random]` ("Random one"). Both show at each width, with no key letter on a narrow or touch screen.
4. The mode runs at each width there. Each top-level list item of the section text is one step: its whole text with its nested lists, and no text of another top-level item. The steps hold the whole text of the page in page order.
5. In the mode `[data-para-random]` ("Random", key `r`) goes to a random step that holds a list item, never the one on the screen, each with the same chance. No "Tried", "Star" or "Starred only" there.
6. `button[data-item-random]` starts the mode on a random list item.
7. Narrow or touch screen: the foot bar has previous, "Random" and next, each 52 px high or more; a swipe left is next and a swipe right is previous; previous is off on the first step and next is off on the end step; an arrow never opens another section there.
8. A reload keeps the step. No new store, no key for an item, no change to the sync record.
9. A numbered list keeps its numbers.
10. The only new words on the site are the two button labels.
11. (added after review 1) The place that the mode stores on these pages is a fraction of the page height, as on each section page, so "Continue reading" from another page shows the item that the reader was on. In the mode a reload still gives the same step.
12. (added after review 1) Esc or the close button, and then a new start with no scroll between, gives the same step.
13. (added after review 1) If the book changes and a listed section is a normal page, each check passes and says so in a note, so the daily sync goes on.

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which sections get the view | p3 and p8 only, by id: the old tools covered these two and the small practices | Add an id to `ITEM_SECTIONS` |
| Order of steps | Page order, with Random as a jump (the old tools shuffled the list). The hard rule of the mode says that a reader must never miss a part of a section | — |
| Marks on single items | None: an item has no key, and the sync record has a limit of 4,000 marks | Give items keys in a later run |
| A change of the book and `check:items` | A listed section with fewer than 50 items, or with no page, is a note and no fault. The first version of the check failed there, and the daily sync runs the check, so one changed list would have stopped each update of the book | Make the two notes faults again in `scripts/checks/items.mjs` |
| The place on a page of list items | A fraction of the page height, measured on the normal page, so that "Continue reading" from another page shows the item. In the mode a reload takes the step with the nearest value. The first version stored step/total, which a normal page cannot read | `placeItems()`, `nearest()` and `fracOf()` in `src/scripts/para.js` |
| Words of the two buttons | "One at a time" and "Random one", the owner's pick from three options (the others: a name for each page, "One question at a time" and "Random question" for p8 with "One item at a time" and "Random item" for p3; or a read on a preview first) | Two constants in `src/lib/items.js` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| Seen once, fixed at rung 2 because it was one line: the rule of `check:para` against a short chunk never got the height that it tests, so it could not fail on any page. The code worker found it, the checks worker proved it, and with the height no page of 296 fails | 2, a check that can fail | `scripts/checks/para.mjs`, commit `621f2b2` |

## Log
The times are in UTC, from the commits and the run on GitHub. The first lines of this log have no commit, so they have no time.
- (early) Read the three old tools: random samplers for the small practices (585 items in that copy), p3 (328) and p8 (243), each a shuffled list that shows one item. The reader covers the small practices already.
- (early) Branches `items` and `items-checks` from main 7f26daf. Two workers started: code, and checks from the contract.
- (early) The owner picked the button words.
- 06:07Z Code worker done at `05d548f`: p3 has 462 steps (461 items) and p8 has 291 (290 items). On a server: `npm run check` passes, `check:para` passes on p3, p8, three normal pages and the page of small practices. The lead looked at five screenshots (item step at 1409 px and 390 px, the first line with both buttons at both widths, a one-word item of p3 on a phone): no overlap, the number of a question shows, the foot bar is clear of the text. The book builds p8 as one list of 290: its loose line sits inside item 54, as on Mark's own page.
- 06:07Z Finding of the code worker, outside this run: the rule against a short chunk in `check:para` may never fire. The checks worker verifies it and reports. A correction is a separate piece of work, so the gate of this run stays main plus the new cases.
- 06:08Z Checks worker done at `5de47f7` (holds the code): on a server `npm run check` passes with `PASS items (p3: 461, p8: 290)`, `check:para` ALL PASS on 296 pages, `check:pages` ALL PASS on a build with PDFs, the self-test passes. On a build of plain main the new checks fail, as they must. It changed no line of `check:pages`.
- 06:16Z Lead: merged the checks and main (one conflict in `package.json`: main got `check:chrome`, the branch got `check:items` in `check`; both kept). Two changes of the lead's own: the one-line correction of the short-chunk rule, and a change of the book is a note in `check:items`. Candidate `63e31e6`.
- 06:29Z Full gate on a GitHub machine for `63e31e6`: `RESULT: success` (run 52462945814). Preview of the candidate is up. A fresh reviewer tests the preview with its own probes.
- 06:35Z Review 1 (a fresh reviewer, own probes on the preview with real keys at 1409 px and real taps at 390 px): the rubric lines and the ten contract lines pass. Three defects, so no live step: (1) "Continue reading" from the home page lands on the wrong items, because the mode stored step/total and the normal page reads a fraction of the height (off the screen in 13 of 24 tries, and 0 of 12 on the live site); (2) Esc and then `p` goes back one item each time; (3) with p8 under the minimum, `check:items` passes with a note and `check:para` fails 10 lines, so the daily sync would still stop. Also two small points: a wrong direction word in the rules file, and a line of this record that named other work. Contract lines 11 to 13 added. Both workers get the defects back.
- 06:44Z Fix round 1, code worker, `fd6fdd5`. Cause of defect 1: the mode stored step/total. Now each step has a place that is a fraction of the page height, measured on the normal page, and a reload takes the step with the nearest value. Cause of defect 2: Esc puts the item under the header, and the start rule then found the item above it. Now a new start with no scroll between gives the step that the reader left. Its own probe on a server, p3 and p8 at 1409 px and at 390 px with touch: after "Continue reading" in a new tab the item is wholly in the window in 24 of 24 places, a reload keeps the step in 24 of 24, and five rounds of Esc and start at five places keep the step. The normal pages and the page of small practices give the same stored values as main.
- 07:13Z Fix round 1, checks worker, `41d2999` (holds the code). `check:para` and `check:pages` find the items pages from the built site and print a note for a listed page that is a normal page. Two new cases, for lines 11 and 12. On the code before the fix `check:para` has 8 failed lines, all from the new cases. The first case for line 11 was too loose (it passed with 20 px of the item in the window), so it now wants an item that fits wholly in the window, and it tries the three longest items too: that version fails on `33bede4` and passes on `fd6fdd5`. On a server with a full build: `npm run check` exit 0, `npm run check:chrome` exit 0 with no FAIL line, the self-test passes with 35 broken-site cases. Not proved by it: line 13 with a real shorter list (it raised the minimum instead), EPUBCheck, a real phone.
