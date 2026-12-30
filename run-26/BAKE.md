# BAKE — run 26, home page panel and foot (2026-12-30)
Goal: the panel of the home page and the foot of each page do less at once. The owner found both hard to read: the panel held 18 links of four kinds, and the foot read as two footers. He picked option 1 of three sketches ("Tidy in place"). The panel is "Continue reading", the tour, three rows of doors of one shape, and one line of news. The foot is one row of links, then the notice as small print.
Budget: 2 hours, started 2026-12-30T02:41:00Z
Lead: Fable 5.2; workers: Sonnet; a fresh Sonnet reviewer
This record is apart from the main `BAKE.md`, as the records of runs 20 to 25 are.
Paste this before you walk away: /goal home panel and foot have the option 1 layout, the GitHub gate passes, the live site shows it
Your call: Glossary stays in the foot. The credit line stays at the right of the foot of the home page. The news line opens Mark's list of changes and shows the date of the newest one. No new sentence goes on the site: each label is one that the site had. Below 700 px the header hides the links to the PDFs, the stars and the highlights, so the home page keeps those three in one line there.
Don't touch: Mark's text, the header, the words of the notice, the credit and the donation line. Sketches of options 2 and 3 come later and are not in this run.

## Rubric
- [ ] On the home page from 700 px the panel holds, in this order: "Continue reading" (when the reader has a place), the tour, three rows (the practice page with "Random practice", "Full table of contents" with "Random section", "Reviews and takes by other people"), and one line "Mark's latest changes" with a date; no link to `/starred/`, `/highlights/`, `/pdf/` or `/glossary/` shows in the panel (mechanical: lines of `npm run check:pages`)
- [ ] Below 700 px, where the header hides them, the home page shows the links to the PDFs, "Starred" and "Highlights" in one line under the rows, and the page has no sideways scroll at 390 px (mechanical: lines of `npm run check:pages`)
- [ ] The foot of each page is one row of links and then the notice in smaller type with no rule between them; the words of the notice, the credit and the donation line are the same as before, and the credit is on the home page only (mechanical: `npm run check:notice`, lines of `npm run check:pages`, and a diff of the text of the foot against the live site)
- [ ] At 1409 by 749 px, with "Continue reading" and the longest title, a star and a highlight, the whole panel and the nine volumes are in the window (mechanical: lines of `npm run check:pages`)
- [ ] Each check passes on the candidate commit (mechanical: `gh workflow run checks.yml` on the branch says `RESULT: success`)
- [ ] The look agrees with the owner's pick: each door row has the shape of a tour row, and the foot reads as one foot (judgement: pictures of the preview at 1409 px and 390 px, a fresh reviewer)
- [ ] The rules files say what is true now: the home page, the practice page, the stars, the highlights, the PDFs, the random section, and the glossary sentence in `AGENTS.md` (mechanical: the files, read by the reviewer)
- [ ] The change is live on the production site (mechanical: the panel and the foot read from the live address)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| Markup and styles | lead | `src/pages/index.astro`, `src/layouts/Base.astro`, `src/styles/site.css` | a local build, pictures at 1409 px and 390 px | open |
| Checks | lead | `scripts/checks/pages.mjs` | `checks.yml` on the branch | open |
| Rules files | lead | `.claude/rules/*.md`, `AGENTS.md` | the reviewer reads them | open |
| Review | fresh Sonnet reviewer | none | a report for each rubric line | open |
| Merge and live check | lead | none | the live address | open |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 02:41 UTC. The owner picked option 1 from the sketch in `wireframes/home-structure/` (not in git). The lead read each rule and each check that names the panel or the foot.
- The sketch said that the header holds the links to the stars, the highlights and the PDFs. That is true from 700 px, and for the stars and the highlights only when the reader has one. Below 700 px the header hides the three. So the build keeps the three links in one line below 700 px. From 700 px a reader with no highlight has no link to `/highlights/` on the home page: the owner hears this in the return.
