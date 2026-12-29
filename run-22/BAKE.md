# BAKE — run 22, fold toggles (2026-12-29)
Goal: on a section page, each real heading and each all-bold lead line has a small toggle that folds the text below it. Each part is open by default, and the page keeps a reader's folds on that device. The owner asked: he wants to skip the notes at the start of the meta protocol page, and a bold lead line there must act as a real heading does.
Budget: 3 hours, started 2026-12-29T01:55:55Z
Lead: Fable 5.2; workers: Sonnet (the checks), a fresh Sonnet reviewer
This record is apart from the main `BAKE.md` because run 21 (quote cards) is live in another session, with its own record on its own branch.
Paste this before you walk away: /goal fold toggles live on meditationbookdotpage.beauty: check:folds, check:folds:page and each old check pass, the live meta protocol page keeps a fold after a reload, a fresh reviewer passes the look
Your call: the headings of the parts of an appendix page fold too. Paragraph mode ignores folds, because its hard rule is that a reader misses no text. Folds stay on the device and do not go through the sync code. The site adds no visible word, and the About page gets no line until the owner reads one.
Don't touch: Mark's words, the quote-cards branches of run 21, the key `mfcstcm_read_v1`, the About page.

## Rubric
- [ ] Each fold line in the built pages is a real heading or an all-bold paragraph at the top level of Mark's text, none is a speaker name, none is in a list, on a dialogue page or on the page of the small practices, and fold lines are on 25 pages or more (mechanical: `npm run check:folds` on a full build, with the list of all lines as its output)
- [ ] In Chrome at 1409 px and at 390 px: a click on a toggle hides the part below its line and no other part, a reload keeps the fold, another section is not changed, and a fresh reader finds each part open (mechanical: `npm run check:folds:page`)
- [ ] A `#` link, a footnote mark, a link to a highlight, a find-in-page match and Esc from Paragraph mode each open the fold that hides their target (mechanical: steps of `npm run check:folds:page`)
- [ ] No word of Mark's changes and the older checks pass: text, links, notice, altered, glossary, footnotes, pdf, epub, pages, para, highlights, the footnote page, sync and the self-test. Paragraph mode gives the same chunks with a fold closed (mechanical: the commands on a server, or `checks.yml` says `RESULT: success`)
- [ ] The live site has the toggles on the meta protocol page, and a journey against the live address folds its first lead line and finds it folded after a reload (mechanical: the lead's script against the live address)
- [ ] The look of a toggle is one of three or four compared looks. A fresh reader sees which lines fold and which line is folded, and no word of Mark's moves when the toggle comes (judgement: the pictures of the looks at 1409 px and 390 px, the pick and the reason in Decisions, and a fresh reviewer)
- [ ] The feature has a topic file in `.claude/rules/`, a row in the table "Topics" and its commands in `AGENTS.md`, and a toggle holds no visible word (mechanical: the files, and a step of `check:folds:page` that reads the text of each toggle)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The rule, the page script, the styles, the hooks | lead | `src/lib/folds.js`, `src/scripts/fold.js`, `src/styles/fold.css`, the section page, `Base.astro`, one line each in `para.js`, `hl-page.js` | a build on a server, the list of lines | started |
| The checks | Sonnet worker | `scripts/checks/folds.mjs`, `scripts/checks/fold-page.mjs`, `package.json`, `checks.yml`, the self-test | both pass on a server, and fail on a broken copy | not started |
| The looks of a toggle | lead | pictures on a server | 3 or 4 looks at 1409 px and 390 px | not started |
| Review | fresh Sonnet reviewer | none | each rubric line with evidence | not started |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 2026-12-29T01:55:55Z Run started. Ticket made. Worktree `meditationbook-reader-folds`, branch `folds` from main at `afc3ce0`.
