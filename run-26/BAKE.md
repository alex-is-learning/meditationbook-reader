# BAKE — run 26, home page panel and foot (2026-12-30)
Goal: the panel of the home page and the foot of each page do less at once. The owner found both hard to read: the panel held 18 links of four kinds, and the foot read as two footers. He picked option 1 of three sketches ("Tidy in place"). The panel is "Continue reading", the tour, three rows of doors of one shape, and one line of news. The foot is one row of links, then the notice as small print.
Budget: 2 hours, started 2026-12-30T02:41:00Z
Lead: Fable 5.2; workers: Sonnet; a fresh Sonnet reviewer
This record is apart from the main `BAKE.md`, as the records of runs 20 to 25 are.
Paste this before you walk away: /goal home panel and foot have the option 1 layout, the GitHub gate passes, the live site shows it
Your call: Glossary stays in the foot. The credit line stays at the right of the foot of the home page. The news line opens Mark's list of changes and shows the date of the newest one. No new sentence goes on the site: each label is one that the site had. At 700 px and below the header hides the links to the PDFs, the stars and the highlights, so the home page keeps those three in one line there.
Don't touch: Mark's text, the header, the words of the notice, the credit and the donation line. Sketches of options 2 and 3 come later and are not in this run.

## Rubric
- [x] On the home page above 700 px the panel holds, in this order: "Continue reading" (when the reader has a place), the tour, three rows (the practice page with "Random practice", "Full table of contents" with "Random section", "Reviews and takes by other people"), and one line "Mark's latest changes" with a date; no link to `/starred/`, `/highlights/`, `/pdf/` or `/glossary/` shows in the panel (mechanical: lines of `npm run check:pages`) Pass: second reviewer at 701, 1061 and 1409 px with and without a place; gate lines of `check:pages`.
- [x] At 700 px and below, where the header hides them, the home page shows the links to the PDFs, "Starred" and "Highlights" in one line under the rows, and the page has no sideways scroll at 390 px (mechanical: lines of `npm run check:pages`) Pass: second reviewer at 700, 699, 390 and 320 px, and one link to the PDFs at each of 698 to 702 px; gate lines.
- [x] The foot of each page is one row of links and then the notice in smaller type with no rule between them; the words of the notice, the credit and the donation line are the same as before, and the credit is on the home page only (mechanical: `npm run check:notice`, lines of `npm run check:pages`, and a diff of the text of the foot against the live site) Pass: first reviewer compared the foot of 13 pages with the live site (only the order and three full stops differ); fifth reviewer; `PASS notice`.
- [x] At 1409 by 749 px, with "Continue reading" and the longest title, a star and a highlight, the three rows of doors and the nine volumes are in the window (mechanical: lines of `npm run check:pages`) Pass: gate line `{"title":151,"lines":2,"end":739,"vols":743}`; first and third reviewers measured 673.9, 706.3 and 738.6 px.
- [x] Each check passes on the candidate commit (mechanical: `gh workflow run checks.yml` on the branch says `RESULT: success`) Pass: run 52671334180 on the merged commit `add2e6e` says `RESULT: success`, with 1,451 `ok` lines and no `FAIL` line.
- [x] The look agrees with the owner's pick: each door row has the shape of a tour row, and the foot reads as one foot (judgement: pictures of the preview at 1409 px and 390 px, a fresh reviewer) Pass: first reviewer (pictures, light and dark); fourth reviewer compared the three rows with the sketch (the third row has no note there too).
- [x] The rules files say what is true now: the home page, the practice page, the stars, the highlights, the PDFs, the random section, and the glossary sentence in `AGENTS.md` (mechanical: the files, read by the reviewer) Pass: fourth reviewer passed each changed sentence but one, and the fifth reviewer passed that paragraph after the correction.
- [x] The change is live on the production site (mechanical: the panel and the foot read from the live address) Pass: the live address serves the new panel and foot since 03:47 UTC, with the same measurements as the preview.

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| Markup and styles | lead | `src/pages/index.astro`, `src/layouts/Base.astro`, `src/styles/site.css` | a local build, pictures at 1409 px and 390 px | done at `bbb9a62`, with a space between two links at `1687d87` |
| Checks | lead | `scripts/checks/pages.mjs` | `checks.yml` on the branch | done at `1687d87`: 8 lines changed and 8 new lines |
| Rules files | lead | `.claude/rules/*.md`, `AGENTS.md` | the reviewer reads them | done at `7be5716` |
| Review | five fresh Sonnet reviewers, one after each correction | none | a report for each rubric line | done: each line has a pass |
| Merge and live check | lead | none | the live address | done: `main` is `add2e6e`, live since 03:47 UTC on 30 Dec 2026 |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Where the links to the PDFs, the stars and the highlights go | Above 700 px the panel has none, as in the sketch. At 700 px and below the header hides the three, so the home page shows them in one line under the rows (`p.also`). Three more rows there make the block 80 px taller on a phone, above the list of volumes | Put the links back as rows of `ul.doors` in `index.astro` |
| A reader with no star and no highlight, above 700 px | The home page has no link to `/starred/` or `/highlights/` for that reader, because the header shows each link only to a reader with a star or a highlight. An empty list of stars is no loss. The part "Most highlighted" of that page is of use to a reader with none. The Features page has the link. The owner hears this in the return | One more row in `ul.doors`: "Highlights" |
| The line of news in a 749 px window | With "Continue reading" and a title of two lines the line is 22 px under the edge, and the three rows are in the window. For a new reader the whole panel ends at 746 px, 3 px above the edge, since a row has 7 px of padding (it had 8 px). With a title of one line the line of news ends at 747 px and the bottom padding of the panel is under the edge. No check tests the line's place: a check with so little to spare stops the daily sync on a longer tour question | Make each row 3 px of padding with "Continue reading" (it is 4 px) |
| The practice page in the panel | A row like the others, not a link with the look of a heading: the owner picked "one shape of row" | The old block is in git before `bbb9a62` |
| The glossary | It stays in the foot of each page, and the panel has no link to it | One more row in `ul.doors` |
| The size of the notice | 0.82rem (13 px), under the row of links at 0.92rem (14.7 px), in the grey of the foot | `.notice .fine` in `site.css` |
| Rubric line 4 | The first wording asked for the whole panel in the window. Measured: the three rows fit, and the line of news does not with a title of two lines. The line now names the rows, as the old check named the links under the tour | none |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| The header and the line under the rows changed at two widths in the lead's head ("from 700 px"), and the rules, the sketch and the check names said so | 2, a check | `check:pages` loads the home page at 701 px and at 700 px and wants one link to the PDFs at each width |
| A rules sentence gave a place or a size that was true at one width only (700 px, "as high as its row", "at the right end", "on a phone"): four reviews found one each | 3, a rule. No check can read a sentence | `AGENTS.md`, section "Topics": a sentence names its window or gives the rule of the stylesheet |

## Log
- 02:41 UTC. The owner picked option 1 from the sketch in `wireframes/home-structure/` (not in git). The lead read each rule and each check that names the panel or the foot.
- The sketch said that the header holds the links to the stars, the highlights and the PDFs. That is true from 700 px, and for the stars and the highlights only when the reader has one. Below 700 px the header hides the three. So the build keeps the three links in one line below 700 px. From 700 px a reader with no highlight has no link to `/highlights/` on the home page: the owner hears this in the return.
- 02:46 UTC. A build on the owner's computer (no PDFs, by the rule of the scripts) and six pictures with a small script of the lead: the panel at 1409 by 749 px for a new reader and for the worst case (the longest title, a star, a highlight), the home page at 390 px, and the foot of the home page, of a section page and of a section page at 390 px. Measured at 1409 by 749 px: the rows end at 712 px (new reader) and 739 px (worst case), the line of news at 748 px and 771 px, the volumes at 743 px. No sideways scroll at 390 px.
- 02:48 UTC. `checks.yml` started on the branch at `1687d87` (run 52665738185).
- 03:04 UTC. Gate on `1687d87`: `RESULT: success`. First reviewer: lines 2, 3, 4 and 6 pass. Faults: the line of three links also shows at exactly 700 px ("from 700 px" was off by one in the rules and the check names), the old panel had 12 links under the tour and not 18, a die link was 18 px high for a finger. Corrected at `24edf61`: the words, a check at 700 px and 701 px, and a touch area of 32 px.
- 03:12 UTC. Second reviewer on `24edf61`: the panel, the boundary, the dice and the new check lines pass. Faults: "as high as its row" was false for the touch area, and a new reader's panel was cut by the edge of a 749 px window. Corrected at `602aca3`: a row has 7 px of padding (it had 8 px), and the news check compares its date with the line under the title.
- 03:20 UTC. Gate on `24edf61`: `RESULT: success`. Third reviewer on `602aca3`: each number is confirmed, and four sentences in the rules were imprecise. Corrected at `3747d5e`.
- 03:27 UTC. Fourth reviewer: the look agrees with the sketch, and one sentence about the foot on a phone was true at 390 px and false at 430 px. Corrected at `166b2d4`, with one rule for such sentences in `AGENTS.md`. Fifth reviewer: that paragraph passes.
- 03:29 UTC. `main` had five new commits of another session (glossary words). Merge into the branch at `add2e6e`, with one conflict in `AGENTS.md` (the glossary sentence: both changes are kept). Gate on `602aca3`: `RESULT: success`.
- 03:44 UTC. Gate on `add2e6e` (run 52671334180): `RESULT: success`. Fast-forward of `main` to `add2e6e`, and Vercel deployed it by 03:47 UTC.
- 03:49 UTC. The live home page, measured at 1409 by 749 px: a new reader's panel ends at 746 px, the rows end at 739 px in the worst case, the volumes at 743 px. At 390 px there is no sideways scroll, and the three links are in one line. The foot text of `/` and `/v/4/` has the same words as before.
- Not done in this run, by the owner's word: fuller wireframes of option 2 (a nav bar in the header) and option 3 (a map of the site in the foot). The choice of a row "Highlights" for a reader with no highlight on a wide screen went to the owner, and he said "leave it" (30 Dec 2026).

