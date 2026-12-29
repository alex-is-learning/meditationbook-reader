# BAKE — run 25, corrections (2026-12-29)
Goal: the site, the PDFs and the EPUBs show Mark's book with the owner's list of small corrections (misspelt words, doubled words, missed or wrong words, link addresses). About half of them are also open pull requests on Mark's repo. The text has no mark at a corrected place. The About page and the title page of each PDF and EPUB say that typos are corrected.
Budget: 5 hours, started 2026-12-29T09:11:07Z
Lead: Fable 5.2; workers: Sonnet; a fresh Opus reviewer (the change reaches readers)
This record is apart from the main `BAKE.md` because runs 23 and 24 are live in other sessions, each with its own record on its own branch.
Paste this before you walk away: /goal corrections list holds no text of Mark; each build applies it to pages, PDFs and EPUBs; a check proves no other character differs; all checks green; highlights keep their place; reviewer passes
Your call: a place is a fingerprint of its bytes, and a correction goes into his `.md` file and into his built page together or not at all. A place that Mark changes drops out and the build goes on. The private tool that makes the list is not in this repo.
Don't touch: nothing goes to Mark. No word of the owner's About text changes without him. Nothing goes live before the owner gives his About sentence and reads the title-page sentence. No text of Mark in a tracked file.

## Rubric
- [x] `src/config/corrections.json` holds no sentence and no context of the book: each record has only the kind, the file name, two fingerprints, two byte counts and the new letters, 40 bytes at most or the address of a link (mechanical: `npm run check:corrections` reads the shape of each record)
- [x] A build applies the list before the compile step, and the corrected words are in the section pages, the search index, the quote text, the PDFs and the EPUBs (mechanical: a build on a server, then a word of each kind is read from `dist/`, from a PDF and from an EPUB)
- [x] The corrected files differ from Mark's original only at the places of the list: a second-opinion check finds each place again in the original bytes and gets the same files byte for byte, and each used record is in his `.md` file and in his page (mechanical: `npm run check:corrections`, part of `npm run check`)
- [x] Each old check passes with the list on: `npm run check`, `npm run check:chrome`, `npm run check:sync` and the self-test (mechanical: `gh workflow run checks.yml` on the branch, `RESULT: success`)
- [x] A place that Mark changes drops out and the build goes on, and a build with `SYNC=1` passes (mechanical: a step of `check:corrections` on a changed copy, and the log of a sync-mode build)
- [x] No section id, route, tour entry or anchor changes when the list goes on (mechanical: `book.json` and `anchors.json` of a compile with `CORRECTIONS=0` against one with the list)
- [x] A highlight that holds a corrected word keeps its place in most cases, the change rarely moves a highlight that the old code placed right, and the measured numbers are in this record (mechanical: steps of `npm run check:highlights` in Chrome, and the reviewer's measurement on the 1,027 corrected slips)
- [x] The title page of each PDF and EPUB has the sentence about the corrections with the count of the build, and the owner reads the sentence and writes his own About sentence before the change is live (judgement: three or four compared sentences, the pick in Decisions, the owner's yes)
- [x] The feature has a topic file, a row in "Topics" and its command in `AGENTS.md` and `CLAUDE.md`, and the rules that said "no word changes" are true again (mechanical: the files)
- [x] A fresh reviewer passes each line above (judgement and mechanical: the reviewer's report)
- [ ] The change is live on the production site with the owner's sentences (mechanical: a corrected word and the About sentence read from the live address)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The contract | lead | `.claude/rules/corrections.md` | both workers build to it | done |
| The list | Sonnet worker, in the owner's private tool | `src/config/corrections.json` | each fingerprint matches the original once, on both sides | done at `76bf17a`: 1,171 records for 1,183 fixes (34 doubled, 511 misspelt, 606 missed, 32 links), 5 fixes left out, five proofs pass in the private tool |
| The apply step, the check, the notice | Sonnet worker | `scripts/apply-corrections.mjs`, `scripts/checks/corrections.mjs`, `package.json`, `scripts/lib/notice.mjs`, the notice lines of the PDF and EPUB checks, the self-test, the rules files | `npm run check` on a server | done at `8f00760`: build and `npm run check` pass on a server with the real list, 1,171 applied, 0 dropped |
| Highlights | Sonnet worker, branch `corrections-hl` | `src/scripts/hl-text.js`, the highlight checks, the highlights topic file | `npm run check:highlights` and `npm run check:quote` on a server | done at `e6e3043`, both pass on a server |
| The full gate | lead | none | `checks.yml` on the branch | first green on `5c3ad99` (run 52492070817), green again on `3a7146e` (run 52520389065), and the last run is on the final candidate (see the log) |
| Review | fresh Opus reviewer | none | each rubric line with evidence | five passes: lines 1 to 6 passed at the first, line 8 at the second, line 7 at the fifth, line 9 after the two record sentences of the fifth |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which corrections | All four lists, with no mark in the text (the owner's pick, 29 Dec 2026). The other choices were: each one marked with a hover, only the mechanical ones, or none | `"fixes": []` in `src/config/corrections.json` takes each one off |
| Where a correction is made | In the fetched files, before the compile step, and in his `.md` file and his built page together | `CORRECTIONS=0` |
| What the public list holds | A fingerprint of 32 bytes on each side of the place, a byte count and the new letters. No old word and no context | none: the repo is public |
| When Mark changes a place | The record drops out on both sides, and the build goes on. His newest text wins | the rule of the apply step in `.claude/rules/corrections.md` |
| 5 fixes are not in the list | 1 misspelling that a second reader doubted. 4 missed-word fixes (two titles, each in two files): the two places have the same bytes in his page and other bytes in the `.md` files, and one record cannot name that | a record with a list of `md` sides, in the contract and in both matchers |
| 13 records hold two or three of his words | A fix of word order must name the words. No record holds a sentence: the check refuses new letters of more than 40 bytes | leave those 13 fixes out in the private tool |
| The number on the title page | The changed places of the three word kinds (`typos`, 1,151), not the records (1,171): one record can stand for one slip in two places, and a link is no typo | `fixedLine()` in `scripts/lib/notice.mjs` |
| The sentence on the title page | The owner's pick of 29 Dec 2026, his second: "Across the whole book, this edition fixes 1,151 typos that are still in the original (misspellings, doubled words, missed or wrong words). Mark hasn’t checked the fixes." His first pick said "This copy also fixes 1,151 typos", and the reviewer showed that it is false in a file of one volume (three appendix files hold no fix). The other choices were the same sentence with the name of the site, and a sentence with no number | `fixedLine()` in `scripts/lib/notice.mjs`, and the same words in `check:pdf` and `check:epub` |
| The owner's sentences | The About page: "I haven’t cut or reordered a word. The one change → I had Claude fix about 1,150 typos (misspellings, doubled words, missed or wrong words) that are still in the original. Mark hasn’t checked those." (his pick of two drafts). The tooltip of "Original typesetting" on the PDFs page: "Mark’s own layout, printed on A4." (his pick of three) | the two files |
| One corrected link opens another place than before | His link had no `#`. The site's own repair sent it to the section, and the corrected address opens the line of the contents page, as his link beside it does. Kept: it is what he typed, with the `#` | take that record out in the private tool |
| Many records drop at one time | The sync keeps a GitHub issue while more than a tenth of the records match nothing. The checks stay green, because the site is right in that state | `scripts/sync-issue.mjs` |
| The new letters of a link | Only `#`, letters, digits, `_` and `-`, in the apply step and in the check. So a record cannot make a link that leaves the page | `linkOk` in `scripts/apply-corrections.mjs` |
| A highlight on a corrected word | `locate()` has a third step: the 32 characters before and after a passage find it, when each has 16 or more and the length is within 12 characters or 15% of the old one. That span also wins over exact words that have neither all of the characters before them nor all of those after them (the slip word can stand elsewhere in the section). When the exact words are nowhere, the 16 characters next to the passage on each side can find it. The reviewer measured four versions. Of 55,231 unchanged passages next to a corrected slip, the first moved 0, the second 1,214, the third 36 and the fourth 0. The fourth is the one in the code | the last block of `locate()` in `src/scripts/hl-text.js` |
| Rubric line 7 has new words | It said "keeps its place". The measurement shows "in most cases", so the line now says that and names the numbers. Measured by the reviewer on 1,027 corrected slips (the ones that its sample could match, of the 1,151 corrected places), for a highlight of 1, 3 and 6 words over the slip: kept 953 (92.8%), 991 (96.5%) and 987 (96.1%); at a wrong place 51, 0 and 0; lost (tag "Text changed") 23, 36 and 40. A shared link: wrong 65, 2 and 0; lost 31, 47 and 51. Of 55,231 unchanged passages next to a corrected slip, 0 move. A simulation of later edits by Mark (one word changed on each side of a passage, only cases that the old code placed right): 44 of 56,702 highlights and 76 of 56,683 shared links go to a wrong place. Before this run the old code kept 343 of those one-word highlights, 2 of the 3-word ones and 2 of the 6-word ones, and it lost 475, 1,021 and 1,025 | the rubric line |
| The About sentences about the corrections | They are the owner's own text and his pick (29 Dec 2026). The lead put in his words and changed none | `src/pages/about.astro` |
| The count of "most highlighted" | 1,161 of 15,251 paragraph keys change. The live store has 4 counted paragraphs, and 1 of them (count 1) changes: the lead sends one count for its new key after the change is live | none needed |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 09:11 The owner's pick, the worktree `corrections` from `origin/main`, the contract, this record.
- 09:35 The list: 1,171 records. The private tool proves each lane against its own patch, each fingerprint against the original, and the words of the corrected page against a pandoc build of the corrected `.md` files.
- 10:05 The apply step, the check, the self-test ways and the title-page sentence. A compile with and without the list: each section id, alias, volume, parent, tour entry and anchor is identical. One section title changes (a misspelt word), and the 24 wrong link targets of the original are 0.
- 10:10 The highlights branch is in. `origin/main` is in.
- 10:20 The title page counts typos (1,151), not records.
- 10:45 Gate: `checks.yml` run 52492070817 on `5c3ad99`, `RESULT: success`. A build with `SYNC=1` on a server: 1,171 applied, 0 dropped, `PASS corrections`.
- 14:05 The full gate on the final candidate: `checks.yml` run 52525366945 on `c612da8`, `RESULT: success` (each Chrome check, `check:pdf`, `check:epub`, the self-test). Only this record and one README sentence changed after it. The Vercel preview of the final commit shows the owner's About sentence, the new tooltip, a corrected title in the contents page and the new sentence on page 1 of a PDF. The reviewer's fifth pass: line 7 passes, and line 9 passes with the two record sentences corrected. Lines 1 to 10 are ticked.
- 12:10 The first review (a fresh Opus reader): it read each of the about 1,170 changes in its sentence and found none wrong, and its own diff found no change without a record. It failed three lines: the title-page sentence was false in a file of one volume, a one-word highlight on a slip went to another place in 209 of 1,027 cases, and four doc lines were stale. The title-page sentence and the doc lines are corrected, and the owner picked the new sentences. The highlight rule took three more versions and three more passes of the same reviewer: the numbers are in Decisions.
- 10:50 Sample words, counted in his page, the corrected page, the site pages, the PDFs, the whole-book EPUB and the quote text files: a misspelt word 3, 0, 0, 0, 0, 0; its right spelling 11, 14, 14, 27, 14, 7; the placeholder address of one link 1, 0, 0, 0, 0, 0; an added word 2, 4, 4, 8, 4, 1.
