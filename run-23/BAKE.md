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
| Checks from the contract | Sonnet worker, branch `items-checks` | `scripts/checks/**`, `package.json` scripts, the Commands table | new cases pass on the merged code, the self-test sees a broken page | running |
| Merge, full gate, preview, review, live | lead | — | A1 to A3 | waits |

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

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which sections get the view | p3 and p8 only, by id: the old tools covered these two and the small practices | Add an id to `ITEM_SECTIONS` |
| Order of steps | Page order, with Random as a jump (the old tools shuffled the list). The hard rule of the mode says that a reader must never miss a part of a section | — |
| Marks on single items | None: an item has no key, and the sync record has a limit of 4,000 marks | Give items keys in a later run |
| Words of the two buttons | "One at a time" and "Random one", the owner's pick from three options (the others: a name for each page, "One question at a time" and "Random question" for p8 with "One item at a time" and "Random item" for p3; or a read on a preview first) | Two constants in `src/lib/items.js` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 05:40Z Read the three old tools: random samplers for the small practices (585 items in that copy), p3 (328) and p8 (243), each a shuffled list that shows one item. The reader covers the small practices already.
- 05:55Z Branches `items` and `items-checks` from main 7f26daf. Two workers started: code, and checks from the contract.
- 06:20Z The owner picked the button words. A second piece of work that started in this run (a recorder for the meta protocol) went to a chat of its own and is not part of this record.
- 06:45Z Code worker done at `05d548f`: p3 has 462 steps (461 items) and p8 has 291 (290 items). On a server: `npm run check` passes, `check:para` passes on p3, p8, three normal pages and the page of small practices. The lead looked at five screenshots (item step at 1409 px and 390 px, the first line with both buttons at both widths, a one-word item of p3 on a phone): no overlap, the number of a question shows, the foot bar is clear of the text. The book builds p8 as one list of 290: its loose line sits inside item 54, as on Mark's own page.
- 06:45Z Finding of the code worker, outside this run: the rule against a short chunk in `check:para` may never fire. The checks worker verifies it and reports. A correction is a separate piece of work, so the gate of this run stays main plus the new cases.
