# BAKE — run 24, a features page (2026-12-29)
Goal: `/features/` on a preview address: each feature of the site with a name, one sentence and a "Try it" link that opens the feature on the real pages. The owner asked for a page that gives a reader (for example Mark) a high-level view of each feature, with links to see things in action.
Budget: 2.5 hours, started 2026-12-29T06:57:00Z
Lead: Fable 5.2; workers: Sonnet (the list of features, the checks), a fresh Opus reviewer (the page is public and Mark reads it)
This record is apart from the main `BAKE.md` because run 23 (the items view) is live in another session, with its own record on its own branch.
Paste this before you walk away: /goal features page on a preview: try-links proven by check:features, Chrome demo check passes, full gate RESULT: success, reviewer passes each sentence, review page open
Your call: the page keeps `noindex` until the owner says otherwise. Nothing goes to `main` before the owner reads the sentences on the preview. The items view of run 23 is not on the page, because it is not live. The page speaks as the site and does not carry the owner's name.
Don't touch: Mark's words, the owner's text on the About page (one new line only, for his read), the worktrees and branches of run 23, `main`, the key `mfcstcm_read_v1`.

## Rubric
- [ ] Each "Try it" link on `/features/` goes to a page of the build that holds the element of its feature, and the build picks each demo section from the book data: no section id is in `src/config/features.json` (mechanical: `npm run check:features`, and a broken copy fails it in the self-test)
- [ ] In Chrome at 1409 px and at 390 px: the demo links turn on Paragraph mode, set the lens to the tour and open the quote card maker, each other `try` value opens its control, an unknown value does nothing, and `/features/` has no sideways scroll and no console error (mechanical: `npm run check:features:page`, in the list of `check:chrome`)
- [ ] `/features/` holds no text of the book, no picture and not the owner's name, keeps `noindex`, and is not in the search index. The foot of each page links to it, and the home page still shows nine volumes at 1409 px (mechanical: `npm run check:features` and `npm run check:pages`)
- [ ] The full gate passes on a GitHub machine at the head of the branch `features`: `checks.yml` says `RESULT: success`, with the self-test (mechanical: `gh workflow run checks.yml --ref features`, then the log)
- [ ] Each sentence on the page is true: a fresh reviewer does each feature on the preview address as its sentence says, and reports pass or fail for each feature (judgement: a fresh Opus reviewer with Chrome on a server)
- [ ] A fresh reader with only pictures of the page at 1409 px and at 390 px names the groups and finds a named feature without a read of the whole page. The layout is one of three compared layouts (judgement: the pick and the reason in Decisions, and the fresh reviewer)
- [ ] The owner has a review page: a local HTML file with the preview address, each new sentence, the new line of the About page and the open choices. The feature has a topic file, a row in "Topics" and its commands in `AGENTS.md`. Nothing is on `main` (mechanical: the files, `git log origin/main`)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The list of features with the control of each | Sonnet worker (read only) | none (a report file outside the repo) | each feature has its label, its selector and the way to start it | done: 69 things |
| The page, the demo targets, the `try` parameter, the foot link | lead | `src/config/features.json`, `src/lib/features.js`, `src/pages/features.astro`, `src/styles/features.css`, `src/scripts/try.js`, `src/layouts/Base.astro`, `src/pages/about.astro` | a build, the preview address | done |
| The checks | Sonnet worker, own worktree, no sight of the feature code | `scripts/checks/features.mjs`, `scripts/checks/features-page.mjs`, `package.json`, the self-test, lines of `scripts/checks/pages.mjs` | both pass on a server, and fail on a broken copy | done, merged in `155bd7c` |
| Review | fresh Opus reviewer | none | each rubric line with evidence | |
| The records and the review page | lead | `.claude/rules/features-page.md`, `AGENTS.md`, `README.md`, this record, the vault note | the files | |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which features are on the page | 32 cards in five groups, from a list of 69 things that a reader can see or use (a Sonnet worker made the list from the 16 topic files and the page code). Small things (the header path, tooltips, the print rules, the skip link) are not cards | Add or remove an entry in `src/config/features.json`, and a proof line in `scripts/checks/features.mjs` |
| The layout | Four filled columns side by side from 1100 px, the last group as a row below. Three layouts were compared as pictures at 1409 px and 390 px: A cards in a grid (2,402 px tall, one group on the first screen), B a ledger of rows (2,742 px, names in one column), C four columns (2,005 px, all four groups on the first screen). C won on "the structure shows before a reader reads". The pictures of A and B are in the review page | The block `@media (min-width: 1100px)` at the end of `src/styles/features.css` |
| The colours of the groups | The three colours of the highlights (blue, violet, pink), the shade `--aside` for the fourth group, none for the last. Green, amber, red and grey mean the state of a section, so they are not a group colour | The five lines with `--g-tint` in `src/styles/features.css` |
| The demo section | The first section in the order of Mark's guided tour with 400 words or more and a paragraph of 12 words or more. On 29 Dec 2026 that is "more compressed pith instructions" (volume 7), which also has the first footnote mark. A limit of 600 words gave "manipulation-themed pith instructions", a less central page for a first look | `rules.long` in `src/lib/features.js` |
| How a link starts a control | `?try=<name>`, which `src/scripts/try.js` reads and takes out of the address. It clicks the real control, so no second code path starts a feature. No name changes a reader's data | Remove the import of `try.js` from `Base.astro`, and each `do` from `features.json` |
| Search engines | The page keeps `noindex`. The rule of the repo says that each page other than the home page and the About page keeps it until the owner says otherwise. The page holds none of Mark's text, so the owner can list it with one word | `listed` on `<Base>` in `src/pages/features.astro`, and the line in `check:pages` |
| The line on the About page | One sentence under the owner's list, with `data-about-feats`: "There’s a full list on the features page, with a link to try each one." The owner's own text is not changed | Remove the `<p data-about-feats>` |
| A feature that needs a wide screen | The card stays on a phone and its link does not show (Paragraph mode on a section page, the keys) | `wide` in `features.json` |
| The label of a link in the last group | “See for yourself”, a label of the group (`try` on the group in `features.json`). A first-time reader said that “Try it” has no sense for a thing that the site does not do | Remove `try` from the group `not` |
| The title of the fourth group | “Take it with you, or share it”. The first title was “Take it with you”, and the first-time reader looked for the quote cards in “Keep track” first | The `title` of the group `take` |
| The Keys card on a touch screen | It does not show (`pointer: coarse`), as the site shows no key hint there | The last line of the block of `a[data-try]` rules in `src/styles/features.css` |
| The link colour in the two groups with no hue | The colour of the text. A blue link there read as a part of the first group | The rule with `var(--ink)` in `src/styles/features.css` |
| What is not on the page | The items view of run 23 (not live). The possible fault that the first worker saw in the link previews of volume pages and `/contents/` is not examined in this run | Add a card when run 23 is live |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 06:57 UTC. Run 24 starts. Worktree `meditationbook-reader-features`, branch `features` from `cfa657d`. Run 23 (the items view) is live in its own worktree and is not touched.
- 07:02 UTC. A Sonnet worker made a list of 69 reader-facing things from the 16 topic files and the page code (a file outside the repo). The lead chose 32 for the page and wrote the sentences from that list.
- 07:06 UTC. First commit `a52409f`. A build on a server (no PDFs) passed, and each link had a real page. The limit of the demo section went from 600 to 400 words (`0aa83a1`).
- 07:12 UTC. The lead's own journey (a script that is not in the repo) against the preview of `3779270`: 8 of 8 `try` links do their thing at 1409 px, 7 of 7 at 390 px with touch (the link of Paragraph mode is hidden there), 5 odd addresses do nothing, no page error. The owner got the preview address at this point.
- 07:16 UTC. Three layouts as pictures; C (four columns) is in `d3be210` and `dd629f3`. Glyph faults seen in the first pictures and corrected: a `kbd` glyph was empty on a touch screen, the squares of the highlights did not show on a pink chip, and one symbol had no shape in the font.
- 07:24 UTC. `npm run check` on a server against the build of `f49bb07` (with PDFs and EPUBs): text, links, notice, altered, glossary, footnotes, folds, PDF and EPUB all pass, so the new page and the foot link break no older check.
- 07:27 UTC. The lead's journey again, against the preview of `e58033b`: all pass. At 390 px with touch the links of Paragraph mode and of the keys do not show, as designed.
- 07:28 UTC. A first-time reader (Sonnet, only pictures of the page at 1409 px and 390 px) named the five groups from the first screen and found four named cards with 5 to 10 titles read each. Verdict pass. Its five remarks gave four changes (`c983b09`): the label of the last group, the link colour, the Keys card on touch, the title of the fourth group. Its remark on the die is not a change: on a phone the die is in the end panel of each section page, and the link of the card opens `/random/` at each width.
- 07:30 UTC. The checks of the Sonnet worker are merged (`155bd7c`), with one edit by the lead for the label of a group (`4d331a1`). On a server at `4d331a1`: `check:features` passes (32 features, 27 links, 319 feet, 365,617 words of the book compared), `check:features:page` passes (58 lines), `check:pages` passes (344 lines, the nine volumes end at 743 of 749 px), and the self-test passes with four new broken copies.
- 07:46 UTC. The full gate on a GitHub machine at `4d331a1` (run 52473469325): `RESULT: success`, with `PASS features`, 16 times `ALL PASS` and `SELF-TEST PASS`.
- 07:48 UTC. The worker found that the first commit had put the `node_modules` link of the worktree in the repo: the ignore line `node_modules/` does not match a link. `e14affc` takes it out and the ignore line is now `node_modules`. The worktree of the worker and its folder on the server are removed.
- Found on the way, not corrected here: on `/contents/` of the live site the first tap on a link does nothing on a phone, and a hover gives a console error (the links have `data-preview`, and the page has no previews file). It is in the owner's ticket list.

