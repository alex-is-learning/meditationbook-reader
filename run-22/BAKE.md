# BAKE — run 22, fold toggles (2026-12-29)
Goal: on a section page, each real heading and each all-bold lead line has a small toggle that folds the text below it. Each part is open by default, and the page keeps a reader's folds on that device. The owner asked: he wants to skip the notes at the start of the meta protocol page, and a bold lead line there must act as a real heading does.
Budget: 3 hours, started 2026-12-29T01:55:55Z
Lead: Fable 5.2; workers: Sonnet (the checks), a fresh Sonnet reviewer
This record is apart from the main `BAKE.md` because run 21 (quote cards) is live in another session, with its own record on its own branch.
Paste this before you walk away: /goal fold toggles live on meditationbookdotpage.beauty: check:folds, check:folds:page and each old check pass, the live meta protocol page keeps a fold after a reload, a fresh reviewer passes the look
Your call: the headings of the parts of an appendix page fold too. Paragraph mode ignores folds, because its hard rule is that a reader misses no text. Folds stay on the device and do not go through the sync code. The site adds no visible word, and the About page gets no line until the owner reads one.
Don't touch: Mark's words, the quote-cards branches of run 21, the key `mfcstcm_read_v1`, the About page.

## Rubric
- [ ] Each fold line in the built pages is a real heading, or an all-bold or all-italic paragraph at the top level of Mark's text, none is a speaker name, none is in a list, on a dialogue page or on the page of the small practices, and fold lines are on 15 pages or more (mechanical: `npm run check:folds` on a full build, with the list of all lines as its output)
- [ ] In Chrome at 1409 px and at 390 px: a click on a toggle hides the part below its line and no other part, a reload keeps the fold, another section is not changed, and a fresh reader finds each part open (mechanical: `npm run check:folds:page`)
- [ ] A `#` link, a footnote mark, a link to a highlight, a find-in-page match and Esc from Paragraph mode each open the fold that hides their target (mechanical: steps of `npm run check:folds:page`)
- [ ] No word of Mark's changes and the older checks pass: text, links, notice, altered, glossary, footnotes, pdf, epub, pages, para, highlights, the footnote page, sync and the self-test. Paragraph mode gives the same chunks with a fold closed (mechanical: the commands on a server, or `checks.yml` says `RESULT: success`)
- [ ] The live site has the toggles on the meta protocol page, and a journey against the live address folds its first lead line and finds it folded after a reload (mechanical: the lead's script against the live address)
- [ ] The look of a toggle is one of three or four compared looks. A fresh reader sees which lines fold and which line is folded, and no word of Mark's moves when the toggle comes (judgement: the pictures of the looks at 1409 px and 390 px, the pick and the reason in Decisions, and a fresh reviewer)
- [ ] The feature has a topic file in `.claude/rules/`, a row in the table "Topics" and its commands in `AGENTS.md`, and a toggle holds no visible word (mechanical: the files, and a step of `check:folds:page` that reads the text of each toggle)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The rule, the page script, the styles, the hooks | lead | `src/lib/folds.js`, `src/scripts/fold.js`, `src/styles/fold.css`, the section page, `Base.astro`, one line each in `para.js`, `hl-page.js` | a build on a server, the list of lines | built on the server at `79df26d`: 219 fold lines on 26 pages, and the lead's first page test passes |
| The checks | Sonnet worker | `scripts/checks/folds.mjs`, `scripts/checks/fold-page.mjs`, `package.json`, `checks.yml`, the self-test | both pass on a server, and fail on a broken copy | merged at `2c5b6e9`: 219 lines on 26 pages, 74 page steps, 35 self-test ways. Second round for the rule change is under way |
| The looks of a toggle | lead | pictures on a server | 3 or 4 looks at 1409 px and 390 px | done: four looks, look A picked |
| Review | fresh Sonnet reviewer | none | each rubric line with evidence | not started |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which lines fold | A real heading (`h2` to `h6`), an all-bold paragraph of 20 words at most, and the heading of a part of an appendix page. On 29 Dec 2026: 219 lines on 26 pages (84 real headings, 70 bold lines, 63 part headings and 2 more after a book update) | `levelOf()` in `src/lib/folds.js` |
| An all-italic lead line | A fold line too, at level 8, below a bold one. The reviewer found it: in three sections Mark writes each heading as an italic paragraph (29 lines), and each of the 29 is a heading. The first rubric text said bold only, and the owner's words were “treated like real headings” | `leadLine()` in `src/lib/folds.js` |
| A heading that is only dashes | Not a fold line (9 part headings of the bibliography appendix). It is a rule between parts, and a screen reader got “-” as the name of its button | `levelOf()` and the test of `p.heading` in `src/lib/folds.js` |
| A heading where only the number is bold | No rule. One line of the book has this shape (part 4 of the page of the narrow investigations), and the same shape is 79 speaker lines with a time. So that part has no toggle, and a fold of part 3 hides it too. The cure is one pair of asterisks in Mark's text | A pull request to Mark from the typo project, with the owner's yes |
| A speaker name | Not a fold line. Three rules and no list kept by hand: the word “dialogue” in the title, 40% of the bold lines of a section repeat, and a line that is 1 to 3 capital letters, `Mark` or a clock time. The owner heard of a short list of section ids. The rules do the same and also cover a dialogue that Mark writes next month | `speaker()` and `talk` in `src/lib/folds.js` |
| A short plain line that ends with a colon above a list | Not a fold line (140 lines in 92 sections). It is a lead-in sentence, and a toggle on each is noise | Add the shape to `levelOf()` |
| A heading with nothing below it | Not a fold line, and it ends no range. One rule on the build side and on the page side, and the case is rare | `mark()` in `src/lib/folds.js` |
| The floor of `check:folds` | 15 pages and 100 lines, not the 25 pages of the first rubric text. The real number is 26 pages, the check is a part of the daily sync, and one changed heading must not stop the sync | The two numbers in `scripts/checks/folds.mjs` |
| What opens a fold | A click stores. A link, a footnote mark, a highlight link, the browser's find-in-page and Esc from Paragraph mode open a fold for the view only, and a reload folds it again. Without that, a search for a common word opens the reader's fold for good | `peek` in `src/scripts/fold.js` |
| Paragraph mode | It ignores folds and shows each part. It starts at the text on the screen: a folded element keeps a place in the layout for the browser's search and its contents report positions there, so the mode asks `mfFold.hides()` (the reviewer found a start inside the folded part). Its hard rule is that a reader misses no text, and a reader in the mode sees no sign of a folded part | The `paused()` test in `src/scripts/fold.js` and the two `sync()` calls in `para.js` |
| Find-in-page | A folded element has `hidden="until-found"` where the browser knows it, so the browser's own search looks in folded text. A text fragment in the address, which is the same path in Chrome, opened the fold on a server | `FINDABLE` and `until` in `src/scripts/fold.js` |
| No flash of the folded text at load | The inline script in the `<head>` hides the stored ranges before the first paint, and takes that style away after 4 seconds when the page script is not there | The block in `Base.astro` |
| Sync code | Folds stay on the device. The sync endpoint takes only the shapes it knows, and a fold is a choice for one screen | Add a `fold` part to `lib/sync.js` and `lib/merge.js` |
| The look of a toggle | Look A of four: a grey chevron in the margin that always shows, down for open and right for folded, and “…” after a folded line. B (the chevron only on hover) does not show which lines fold. C (a plus or minus in a box) is heavy and touches the text at 390 px. D (the chevron in the line) moves Mark's words. Pictures: `wireframes/folds/out/` on the server (not in git) | `src/styles/fold.css` |
| No word on a toggle | The button holds no text. A screen reader gets the words of its line and the state. The About page gets no line until the owner reads one | — |
| No fold of all lines at once | Not built. The need was to skip one part of one page | A key or a modifier click in `src/scripts/fold.js` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 2026-12-29T01:55:55Z Run started. Ticket made. Worktree `meditationbook-reader-folds`, branch `folds` from main at `afc3ce0`.
- The lead wrote the topic file first, as the contract for the worker, then the rule, the page script and the styles (`79df26d`). A build on the server takes 2 minutes. The lead's page test there: a fold hides its list with `hidden="until-found"`, the gap to the next line is the same as on the open page (18.97 px), no text leaves the page, a text fragment in the address opens the fold for the view, and a reload folds it again.
- The worker's checks and the code agreed on each case. Two failures of the first run were a fault of the check (an empty end key read as “not stored”). The worker asked one question that changed the code: a tap on a footnote mark only shows the card, so it must open no fold. The click listener now leaves a cancelled click alone (`2c5b6e9`).
- A hit of the site's own search opens a section at its top, so a folded part that holds a word of the search is open for that view (`e58061a`). The words go through `sessionStorage`, and the item is read once.
- Full set on the server at `2c5b6e9`, each exit 0: `check` (text, links, notice, altered, glossary, footnotes, folds, pdf, epub), `check:folds:page` 74 steps, `check:para` 97, `check:pages` 344, `check:highlights` 259, `check:footnotes:page` 73, `check:sync` 83, the self-test 35.
- A fresh Sonnet reviewer passed lines 1, 2, 3, 4, 6 and 7 at `2c5b6e9`: all 296 section articles equal the live ones after the two attributes are taken out, and the largest move of a block against the live site is 0.00 px. It found four faults outside the lines. Three are corrected in `c4fbc0f` (the start of Paragraph mode with a part folded, italic lead lines, headings of dashes), and one is a known limit (a heading where only the number is bold). After the change: 239 fold lines on 28 pages. The lead's test on the new preview: with the first part folded, Paragraph mode starts at chunk 11 of 18, the same as with no fold, and Esc leaves the fold as it was.
