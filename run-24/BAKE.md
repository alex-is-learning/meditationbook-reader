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
| The list of features with the control of each | Sonnet worker (read only) | none (a report file outside the repo) | each feature has its label, its selector and the way to start it | started |
| The page, the demo targets, the `try` parameter, the foot link | lead | `src/config/features.json`, `src/lib/features.js`, `src/pages/features.astro`, `src/styles/features.css`, `src/scripts/try.js`, `src/layouts/Base.astro`, `src/pages/about.astro` | a build, the preview address | |
| The checks | Sonnet worker, own worktree, no sight of the feature code | `scripts/checks/features.mjs`, `scripts/checks/features-page.mjs`, `package.json`, the self-test, lines of `scripts/checks/pages.mjs` | both pass on a server, and fail on a broken copy | |
| Review | fresh Opus reviewer | none | each rubric line with evidence | |
| The records and the review page | lead | `.claude/rules/features-page.md`, `AGENTS.md`, `README.md`, this record, the vault note | the files | |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
- 06:57 UTC. Run 24 starts. Worktree `meditationbook-reader-features`, branch `features` from `cfa657d`. Run 23 (the items view) is live in its own worktree and is not touched.
