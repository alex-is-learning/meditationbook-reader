# BAKE — run 25, corrections (2026-12-29)
Goal: the site, the PDFs and the EPUBs show Mark's book with the owner's list of small corrections (misspelt words, doubled words, missed or wrong words, link addresses). The same corrections wait as pull requests on Mark's repo, and the owner does not expect an answer for months. The text has no mark at a corrected place. The About page and the title page of each PDF and EPUB say that typos are corrected.
Budget: 5 hours, started 2026-12-29T09:11:07Z
Lead: Fable 5.2; workers: Sonnet; a fresh Opus reviewer (the change reaches readers)
This record is apart from the main `BAKE.md` because runs 23 and 24 are live in other sessions, each with its own record on its own branch.
Paste this before you walk away: /goal corrections list holds no text of Mark; each build applies it to pages, PDFs and EPUBs; a check proves no other character differs; all checks green; highlights keep their place; reviewer passes
Your call: a place is a fingerprint of its bytes, and a correction goes into his `.md` file and into his built page together or not at all. A place that Mark changes drops out and the build goes on. The private tool that makes the list is not in this repo.
Don't touch: nothing goes to Mark. No word of the owner's About text changes without him. Nothing goes live before the owner gives his About sentence and reads the title-page sentence. No text of Mark in a tracked file.

## Rubric
- [ ] `src/config/corrections.json` holds no sentence and no context of the book: each record has only the kind, the file name, two fingerprints, two byte counts and the new letters, 40 bytes at most or the address of a link (mechanical: `npm run check:corrections` reads the shape of each record)
- [ ] A build applies the list before the compile step, and the corrected words are in the section pages, the search index, the quote text, the PDFs and the EPUBs (mechanical: a build on a server, then a word of each kind is read from `dist/`, from a PDF and from an EPUB)
- [ ] The corrected files differ from Mark's original only at the places of the list: a second-opinion check finds each place again in the original bytes and gets the same files byte for byte, and each used record is in his `.md` file and in his page (mechanical: `npm run check:corrections`, part of `npm run check`)
- [ ] Each old check passes with the list on: `npm run check`, `npm run check:chrome`, `npm run check:sync` and the self-test (mechanical: `gh workflow run checks.yml` on the branch, `RESULT: success`)
- [ ] A place that Mark changes drops out and the build goes on, and a build with `SYNC=1` passes (mechanical: a step of `check:corrections` on a changed copy, and the log of a sync-mode build)
- [ ] No section id, route, tour entry or anchor changes when the list goes on (mechanical: `book.json` and `anchors.json` of a compile with `CORRECTIONS=0` against one with the list)
- [ ] A highlight of less than 80 characters that holds a corrected word keeps its place on the page (mechanical: a step of `npm run check:highlights` in Chrome)
- [ ] The title page of each PDF and EPUB has the sentence about the corrections with the count of the build, and the owner reads the sentence and writes his own About sentence before the change is live (judgement: three or four compared sentences, the pick in Decisions, the owner's yes)
- [ ] The feature has a topic file, a row in "Topics" and its command in `AGENTS.md` and `CLAUDE.md`, and the rules that said "no word changes" are true again (mechanical: the files)
- [ ] A fresh reviewer passes each line above (judgement and mechanical: the reviewer's report)
- [ ] The change is live on the production site with the owner's sentences (mechanical: a corrected word and the About sentence read from the live address)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The contract | lead | `.claude/rules/corrections.md` | both workers build to it | done |
| The list | Sonnet worker, in the owner's private tool | `src/config/corrections.json` | each fingerprint matches the original once, on both sides | started |
| The apply step, the check, the notice | Sonnet worker | `scripts/apply-corrections.mjs`, `scripts/checks/corrections.mjs`, `package.json`, `scripts/lib/notice.mjs`, the notice lines of the PDF and EPUB checks, the self-test, the rules files | `npm run check` on a server | started |
| Highlights | Sonnet worker, branch `corrections-hl` | `src/scripts/hl-text.js`, the highlight checks, the highlights topic file | `npm run check:highlights` and `npm run check:quote` on a server | started |
| The full gate | lead | none | `checks.yml` on the branch | |
| Review | fresh Opus reviewer | none | each rubric line with evidence | |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which corrections | All four lists, with no mark in the text (the owner's pick, 29 Dec 2026). The other choices were: each one marked with a hover, only the mechanical ones, or none | `"fixes": []` in `src/config/corrections.json` takes each one off |
| Where a correction is made | In the fetched files, before the compile step, and in his `.md` file and his built page together | `CORRECTIONS=0` |
| What the public list holds | A fingerprint of 32 bytes on each side of the place, a byte count and the new letters. No old word and no context | none: the repo is public |
| When Mark changes a place | The record drops out on both sides, and the build goes on. His newest text wins | the rule of the apply step in `.claude/rules/corrections.md` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 09:11 The owner's pick, the worktree `corrections` from `origin/main`, the contract, this record.
