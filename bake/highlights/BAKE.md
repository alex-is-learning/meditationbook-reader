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
| B: sync and encryption | Sonnet, branch `hl-b` | see SPEC | `check:sync`, `hl-sync.mjs` | started |
| C: the list page | Sonnet, branch `hl-c` | see SPEC | `hl-list.mjs` | started |
| D: share link | after A and C | | Chrome check | waits |
| E: most highlighted | after B and C | `api/popular.js`, `lib/popular.js` | node check, Chrome journey | waits |
| Review, full gate on GitHub, preview, sentences to the owner | lead, fresh reviewers | | | waits |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Where a highlight holds | Its words (`q`) with 32 characters on each side, found again at each page view. A long passage with one changed word is found by its first and last 40 characters | `locate()` in `src/scripts/hl-text.js` |
| White space | Each run counts as one space, so new line breaks in Mark's source do not lose a highlight | `textOf()` |
| Marks in the page | `<mark>` elements added at run time. The built HTML is unchanged, so the text checks are unchanged | `hl-page.js` |
| A separate record and separate worktrees | Another run was live in the repo with its guard on the main `BAKE.md` | Fold this file into `BAKE.md` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 08:15 UTC: brief given. Lead wrote the shared code and the spec. Three lanes start side by side.
- 08:28 UTC: the lead tested the text matching in Chrome on all 296 section pages (index, quote, find again, wrap, unwrap). Two faults corrected: a passage with repeated last words got the first end, and a span could start on a join between two blocks. The slowest index took 31 ms (225,824 characters).
- 08:40 UTC: lane A slice 1 passed its check on the server after 5 minutes of work and is merged. The preview of the branch `highlights` serves it. The owner has the address.
- Astra (the first pass for site sentences) is not available today: Codex refuses the model for this account. The lead writes the drafts in a relaxed voice and the owner reads them.
