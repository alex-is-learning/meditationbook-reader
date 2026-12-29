# meditationbook-reader

A static reader for *Meditation from Cold Start to Complete Mastery* by “meditationstuff” and collaborators (https://meditationbook.page/, source https://github.com/meditationstuff/protocol_1). Every build pulls his Markdown and compiles the site from it. Run record: `BAKE.md`.

## Rules

- The site's own sentences call the author "Mark", never "the author". Alex and Mark are in the same online community, and most readers know Mark. The line under the title and the rights line keep “meditationstuff”, the name on the book.
- Never copy or edit his prose in this repo. `.upstream/` and `src/generated/` are git-ignored. The one exception is the three pictures in `public/wider-margins/` (see "PDFs"): each shows a page of the book with the owner's handwritten notes, so it holds a few paragraphs as an image. Do not add more.
- Never reorder, rename or summarise his sections. The only change to his page is that words his page hides are visible (see "Traps"). The site also puts a `span` around each glossary word in his text, which changes no word (see "Glossary hover cards"). It also puts a link around each footnote mark that has a footnote line, which changes no character (see "Footnotes"). It also puts two attributes on each heading and each bold or italic lead line that a reader can fold, which changes no character (see "Folds"): each part is open until the reader folds it.
- Licence: non-commercial, and each page links to the original. `npm run check:notice` tests this. Do not add payment or adverts. The one exception is the donation line for Mark (see the next rule): the money goes to Mark, and the site takes none. A visitor counter is live on the production site since 20 Dec 2026 (the owner's decision): GoatCounter, with no cookies. Its site code is the variable `GOATCOUNTER` on the host, for Production only, read at build time by `Base.astro`. A build without the variable has no counter script, and the About page then has no sentence about a counter. PDF links carry `data-goatcounter-click`, so downloads are counted by name. The login of the counter is the owner's and is not in this repo.
- Each page asks for a donation to Mark (the owner's decision, 20 Dec 2026): “Please consider donating to Mark: Patreon or PayPal.” The home page has the line at the right end of the row under the title (`.by`), and each other page has it at the top of its foot (`.give`, links `a[data-donate]`). On the home page the line must add no height at 1409 px: the nine volumes fit one screen there with a few pixels to spare, and `check:pages` tests it. Below about 1180 px the line goes under the first one. The title page of each PDF has the same line with the Patreon address as text, because a tablet cannot follow a link. The two addresses are in `src/config/donate.json`: Mark's Patreon link, and his PayPal donate button as a link (`https://www.paypal.com/donate/?hosted_button_id=<the id in the form on his page>`). The checks read both addresses from his own built page (`donateOf` in `scripts/checks/lib.mjs`), so if he changes one, `check:notice` fails until `donate.json` has the new address. The sentence is the owner's wording. Do not add a button, a sum or a second sentence, and do not copy Mark's own funding paragraph.
- The site knows a reader only by a sync code that the reader's browser makes. Do not add accounts, names or email addresses. See "Sync code".
- The site is public since 19 Dec 2026 (Alex's decision). Since 20 Dec 2026 search engines can list the home page and the About page (Alex's decision): `listed` on `Base` takes `noindex` off and makes the page its own canonical address. Each other page, and each PDF, keeps `noindex` until Alex says otherwise, because it holds Mark's text. `check:pages` tests this.
- The GitHub repo is public since 19 Dec 2026. Put nothing private in it: no payment or owner details, no paths on Alex's computer, no ticket ids, no secrets.
- The code is under the MIT licence since 21 Dec 2026 (Alex's decision). `LICENSE` holds the standard text: do not change a word of it, because GitHub reads the licence from that text. The section "Licence" in `README.md` lists what the licence does not cover: the book, Alex's own words on the About page and on `/pdf/wider-margins/`, the three pictures, and the fonts. Keep that list true: if a new tracked file holds Alex's own words or a part of the book, add it to the list. The section "A copy of your own" lists the parts of the live site that use Alex's accounts: keep it true when the site gets a new service.
- Alex's name is at the foot of the home page and on the About page. His first name is also in his own text on `/pdf/wider-margins/` (“Hello! Alex here”). It is on no other page, and in no file name or PDF title. His reason: the author did nearly all of the work. The second PDF layout had the label "Alex's version" for one hour on 20 Dec 2026. He changed it to "Wider margins", because the first label read as if he had rewritten the book. `check:pages` tests this.
- The About page (`src/pages/about.astro`, `/about/`, linked from the foot of each page) is Alex's own text (20 Dec 2026). Do not rewrite it or tidy its voice. Correct a typing error only. The link on “The reason I made this” goes to his scrapbook note about the site (he asked for it on 24 Dec 2026). It is not in the search index. The list under “A few more things you can do here” is a draft that Alex approved as it was on 20 Dec 2026: keep each line true when a feature changes, and the PDFs line shows only when the build has PDFs. One more part is not his own text: the sentence about the counter at the end of the privacy paragraph is the site's own, and it shows only when `GOATCOUNTER` is set, so that the page and the script always agree. The same is true of the line about highlights in the list (`data-about-hl`) and of the two sentences about highlights in the privacy paragraph (`data-hl-note`): they are the site's own, and Alex read them before they went live (20 Dec 2026). The line under the list with the link to `/features/` (`data-about-feats`) is the site's own too (see "Features page").
- The Glossary page (`src/pages/glossary.astro`, `/glossary/`, data in `src/config/glossary.json`) holds unofficial plain-English definitions for recurring math, philosophy, Latin, medical, and contemplative words, plus links to Mark's own definitions and concept notes (`bySection.get(id)`). It is not in the search index, holds no copied book prose, and does not carry Alex's name. Linked from the home page list under the tour, the foot of each page, and the About page. A glossary word in Mark's text shows its definition on a mouse-over, with a link to this page (see "Glossary hover cards"). The page shows 25 terms first, then the rest from A to Z. The build counts each term in the text of each section (the term and its `also` forms, a plain word match): the 25 are the terms in the most sections, so the list follows the book and no list is kept by hand. “e.g.” and “i.e.” stay in the A to Z part (`everyday` in `glossary.astro`): Alex took them out of the 25 on 20 Dec 2026, because each reader knows them. Each term shows the two numbers (“87 sections · 236 uses”), because Alex asked for a list that explains its own order (20 Dec 2026). The order is by sections and not by uses, because one appendix can hold a word 60 times. The two headings (“Used in the most sections”, “The rest, A to Z”) are in `glossary.astro`, and Alex saw them on a preview before they went live. A heading hides when the filter leaves no term below it.
- The credit at the foot of the home page is Alex's own wording (20 Dec 2026): “Site built by Alex Large (but you know, by Claude really). GitHub code here. Suggest features here.” His name links to his own site. Do not rewrite it. Each other page has only “Suggest features here.”
- The line under the title links “meditationstuff” to Mark's X account, https://x.com/meditationstuff. Mark's own page links to that account.
- Write the site's own sentences as a relaxed person talks to friends, with contractions. Do not write them in a controlled English or in the voice of an institution: Alex found the first version clunky and the second too formal. Alex reads each new sentence before it goes live.

## Address

- https://meditationbookdotpage.beauty/ (`www` redirects to it). The older https://meditationbook-reader.vercel.app/ also works.
- The name is registered through Vercel, and Vercel holds its DNS. The renewal details are in Alex's private notes, not in this repo.
- Each address is open to all visitors. Alex had the Vercel login turned off on 19 Dec 2026 (`vercel project protection disable --sso`). `vercel project protection enable --sso` puts the login back.

## Commands

| Command | Does |
|---|---|
| `npm run build` | fetch the book version in `upstream-state.json`, compile, make the PDFs (both sets) and the EPUBs, Astro, the list of paragraph keys for "most highlighted" (`dist/hl-keys.json`), the text of each section for the quote cards (`dist/quote/s/`), Pagefind. About one minute |
| `SYNC=1 npm run build` | the same with the newest book. Run the checks, then `node scripts/write-state.mjs` |
| `npm run dev` | the same data with live reload (search needs a full build) |
| `npm run check` | text, links and notice against his own built `index.html`, then `check:altered`. Run after each change to the compiler. The sync runs it too |
| `npm run check:pages` | the real pages in Chrome: widths, ticks, filters, cards, search. Run after each change to the interface. It needs a build with PDFs: on a `SKIP_PDF=1` build it stops at the first PDF line with “failed to find element” |
| `npm run check:older` | compiles an older version of the book too |
| `npm run check:altered` | changes a copy of the book (new files, moved volumes, code in the text) and makes sure that no word is lost and no code gets in |
| `npm run check:glossary` | the glossary marks in `dist/`: no mark inside a link, a heading or code, one first mark for each word on a page, each id in `glossary-cards.json`, no mark for a term with `hover: false`, inside a `hoverNot` phrase or as a direct child of a prose block, and marks on 100 pages or more. Part of `npm run check` |
| `npm run check:footnotes` | the footnote links in `dist/`: each mark points at a footnote line with the same mark on its own page, each such line points back, the mark of a line starts its line, no id is there twice, no link in a heading, a link or code, and links on 20 pages or more. `--pairs` prints each pair with its words: read that list after each change to the pair rule. Part of `npm run check` |
| `npm run check:footnotes:page` | the footnote card in Chrome: hover, click, keys and the way back at 1409 px, a tap at 390 px, Paragraph mode, and the page of the small practices. Run after each change to `src/scripts/fn.js` or `src/styles/fn.css` |
| `npm run check:folds` | the fold lines in `dist/`: the check works the rule out again from the HTML (a real heading, or an all-bold or all-italic paragraph at the top level, with a letter or a digit, no speaker name, no line with nothing below it), then compares the attributes, the levels and the keys, and wants lines on 15 pages or more. `--list` prints each line with the words in its range: read that list after each change to the rule. Part of `npm run check` |
| `npm run check:folds:page` | the folds in Chrome at 1409 px and at 390 px: a click folds one part, a reload keeps it, a link, a footnote mark, a highlight link and a search in the page open a fold for the view, Paragraph mode shows each part, and the store has the shape of the topic file. Run after each change to `src/scripts/fold.js` or `src/styles/fold.css` |
| `npm run check:features` | the page `/features/` in `dist/`: each feature of `src/config/features.json` is on the page with its name and its sentence, each “Try it” link opens a page that holds the element of its feature (the check has its own table of proofs), no address of a section is in the file, no text of the book and no picture is on the page, and the foot of each page links to it. Part of `npm run check` |
| `npm run check:features:page` | the “Try it” links in Chrome at 1409 px and at 390 px: each `?try=` name starts its control and leaves the address, an unknown name does nothing, and the page has no sideways scroll. Run after each change to `src/scripts/try.js`, `src/styles/features.css` or to a control that a link starts |
| `npm run check:pdf` | both PDF sets (A4 and wide margins): the ten PDFs, the appendix parts and the guided tour against his own built `index.html`: files, outline, no PayPal form or tag manager, notice (with the sentence that names this site) and donation line on page 1, each link that leaves a file (see "Links that leave a file"), same words (the tour file against the sections of the built `dist/tour/index.html`), and the contents page: it works the lines out again from the headings of each slice and `book.json`, then reads the link annotations, the destinations and the printed page numbers from each PDF. For the second set also the page size, the title and the font. Part of `npm run check`. It says which proofs ran (`pdftotext`, `pdfinfo` and `pdffonts` may be missing on a runner) |
| `npm run check:epub` | the EPUBs: the 26 files, the list and the zip, the parts of each file, the title page with the notice, the contents lines, the same words as the PDF slice of the file (the whole book against his page), each link by the rule of "Links that leave a file", and EPUBCheck when the command `epubcheck` is there (`EPUBCHECK` can name it). Part of `npm run check`. It says which proofs ran |
| `npm run pdf` | only the PDF step, the EPUB step (`scripts/make-epubs.mjs`), then the three zips (`scripts/make-zip.mjs`). `SKIP_PDF=1` skips all of it in a build, and the pages then show no PDF link and no EPUB link |
| `npm run check:sync` | the sync endpoint with a store in memory: input that the page never sends, and two devices at one moment. Run after each change in `lib/` |
| `npm run check:highlights` | highlights and notes: the counter endpoint with a store in memory, then four Chrome journeys (section page, list page, two browsers with a sync code, the count). Run after each change to a `hl-*.js` file or to `lib/popular.js` |
| `npm run check:quote` | quote cards: each look and shape in Node, the page and the picture of a link with a loader of local files, the text files against each section page in Chrome, then the maker in Chrome (three starts, each action, 390 px and 320 px). Run after each change to a `quote*.js` file, to `src/scripts/qc.js` or to `src/scripts/hl-text.js`. About two minutes |
| `npm run check:para` | Paragraph mode in Chrome: on every section page, each piece of text that the normal page shows is in a chunk, in book order, and no chunk is one short line. Then one journey with real keys. Run after each change to `src/scripts/para.js` or `src/styles/para.css`. About two minutes. `PARA_ONLY=id,id` walks only those sections |
| `node --env-file=.env.local scripts/checks/hl-live.mjs [address]` | a deployed site (the live one by default, or a preview address): a highlight through the sync endpoint and back, the stored copy, and two counts for one real paragraph. It removes its test data and takes the two counts out again. No Chrome, so it can run on the owner's computer |
| `node --env-file=.env.local scripts/checks/sync-live.mjs` | the live site: stores a test set, reads it from a second "device", reads the stored file, deletes it. Needs `vercel env pull` once, and the Vercel login |
| `npm run check:chrome` | each check that drives the real pages in Chrome: `check:pages`, `check:highlights`, `check:para`, `check:footnotes:page`, `check:folds:page`, `check:quote`, `check:features:page`. The sync and `checks.yml` run this one command, so put a new Chrome check in its list in `package.json`, or the sync does not run it. About ten minutes |
| `gh workflow run checks.yml` | every check above on a GitHub machine, with Chrome. Use it in place of a run on the owner's computer: the Chrome checks load it. Then `gh run view <id> --log` and read the line `RESULT: success` or `RESULT: failure`. The run itself always ends green, so no failure email goes out |
| `vercel ls --meta githubCommitSha=$(git rev-parse HEAD)` | the preview address of a pushed commit of a branch. It is open to all, so a Chrome journey on a server can run against it before a merge |
| `node scripts/checks/self-test.mjs` | breaks a fake site in 22 ways and makes sure that the checks see it |
| `node scripts/make-card.mjs` | draws `public/card.png`, the picture that X and chat apps show for a link (1200 by 630). Run it after `npm run build` when the look of the home page or the line under the title changes. Needs Chrome: on a Linux server set `CHROME`, on a Mac set `LOCAL_CHROME_OK=1` (one screenshot) |

The checks in `scripts/checks/` must not import from `scripts/compile-book.mjs`. They are the second opinion.

Run the build and the checks on a GitHub machine or on a Linux server, not on the owner's computer: the PDF step and the Chrome checks load it. A Linux server needs Node 22 or newer, Chrome or Chromium (`CHROME=/usr/bin/chromium`, and `CI=1` adds `--no-sandbox`) and `poppler-utils`. On a server, use a folder that no other session or person builds in: the PDF step deletes `public/pdf/` at its start, so two builds in one folder break each other, and the checks then read a mixed result. The scripts hold this rule themselves: on macOS `npm run build` makes no PDFs (as with `SKIP_PDF=1`, light, no Chrome), and `check:pages` and `make-card.mjs` stop with a message. `LOCAL_CHROME_OK=1` turns that off for one command.

## Topics

The rules of each feature are in `.claude/rules/`, one file for each topic. The text of each topic was in this file before, and the move changed no word of it.

- Claude Code loads a topic file by itself when it reads or edits a file of that topic (the `paths` list at the top of the topic file).
- Each other agent: before a change to a file in the last column, read the topic file of its row.
- Before a plan for a feature, read its topic file first, with no file open.
- A reference such as (see "PDFs") names a section of this file or a topic of this table.
- Keep this file short. A new feature gets a topic file and a row here, not a section here. When a rule changes, change its sentence in place, and do not add a dated paragraph. When a topic gets a new file, add the file to its `paths` list and to its row.

| Topic | File | Read it before a change to |
|---|---|---|
| Home page | `.claude/rules/home-page.md` | `src/pages/index.astro`, `src/layouts/Base.astro`, `src/styles/site.css`, `scripts/make-card.mjs`, `scripts/checks/pages.mjs` |
| Header path and random section | `.claude/rules/header-path-and-random-section.md` | `src/layouts/Base.astro`, `src/components/Die.astro`, `src/pages/random.astro`, `src/config/volumes.json`, `src/lib/book.js`, `src/scripts/app.js`, `src/styles/site.css`, `scripts/checks/pages.mjs` |
| Lens | `.claude/rules/lens.md` | `src/scripts/app.js`, `src/pages/index.astro`, `src/pages/v/**`, `scripts/checks/pages.mjs` |
| Reader settings and place | `.claude/rules/reader-settings-and-place.md` | `src/layouts/Base.astro`, `src/scripts/app.js`, `src/styles/site.css` |
| Paragraph mode | `.claude/rules/paragraph-mode.md` | `src/scripts/para.js`, `src/styles/para.css`, `scripts/checks/para.mjs`, `src/layouts/Base.astro`, `src/scripts/app.js` |
| Footnotes | `.claude/rules/footnotes.md` | `src/lib/footnotes.js`, `src/scripts/fn.js`, `src/styles/fn.css`, `scripts/checks/footnotes.mjs`, `scripts/checks/fn-page.mjs`, `src/layouts/Base.astro`, `src/scripts/para.js` |
| Folds | `.claude/rules/folds.md` | `src/lib/folds.js`, `src/scripts/fold.js`, `src/styles/fold.css`, `scripts/checks/folds.mjs`, `scripts/checks/fold-page.mjs`, `src/pages/v/**`, `src/layouts/Base.astro`, `src/scripts/para.js`, `src/scripts/hl-page.js`, `src/scripts/app.js` |
| Sync code | `.claude/rules/sync-code.md` | `api/sync.js`, `lib/sync.js`, `lib/store.js`, `lib/merge.js`, `scripts/checks/sync.mjs`, `scripts/checks/sync-live.mjs`, `src/scripts/app.js`, `src/layouts/Base.astro` |
| Stars | `.claude/rules/stars.md` | `src/pages/starred.astro`, `src/components/Row.astro`, `src/scripts/app.js`, `lib/merge.js`, `src/layouts/Base.astro`, `src/styles/site.css`, `scripts/checks/pages.mjs` |
| Practices | `.claude/rules/practices.md` | `src/pages/practices.astro`, `src/lib/practices.js`, `src/components/PracticeGroup.astro`, `src/components/Tree.astro`, `src/scripts/app.js`, `src/layouts/Base.astro`, `lib/sync.js`, `src/styles/para.css`, `scripts/checks/pages.mjs` |
| Highlights and notes | `.claude/rules/highlights-and-notes.md` | `src/scripts/hl-*.js`, `src/styles/hl-*.css`, `src/pages/highlights.astro`, `api/popular.js`, `lib/popular.js`, `lib/merge.js`, `scripts/make-hl-keys.mjs`, `scripts/checks/hl-*.mjs`, `scripts/checks/popular.mjs`, `src/layouts/Base.astro` |
| Quote cards | `.claude/rules/quote-cards.md` | `lib/quote*.js`, `api/quote*.js`, `src/scripts/qc.js`, `src/styles/qc.css`, `src/pages/quote/**`, `scripts/make-quote-data.mjs`, `scripts/quote-samples.mjs`, `scripts/checks/quote*.mjs`, `src/scripts/hl-page.js`, `src/scripts/hl-list.js`, `src/scripts/hl-share.js`, `src/scripts/hl-text.js`, `vercel.json` |
| Glossary hover cards | `.claude/rules/glossary-hover-cards.md` | `src/lib/glossary.js`, `src/config/glossary.json`, `src/pages/glossary-cards.json.js`, `src/pages/glossary.astro`, `scripts/checks/glossary.mjs`, `src/scripts/app.js`, `src/styles/site.css`, `src/layouts/Base.astro`, `src/components/Tree.astro`, `scripts/checks/pages.mjs` |
| PDFs | `.claude/rules/pdfs.md` | `scripts/make-pdfs.mjs`, `scripts/make-zip.mjs`, `scripts/lib/notice.mjs`, `scripts/lib/tags.mjs`, `scripts/pdf-fonts/**`, `scripts/checks/pdf.mjs`, `src/lib/pdfs.js`, `src/pages/pdf/**`, `src/layouts/Base.astro`, `src/config/volumes.json` |
| Links that leave a file | `.claude/rules/links-that-leave-a-file.md` | `scripts/make-pdfs.mjs`, `scripts/make-epubs.mjs`, `scripts/checks/pdf.mjs`, `scripts/checks/epub.mjs` |
| EPUBs | `.claude/rules/epubs.md` | `scripts/make-epubs.mjs`, `scripts/lib/zip.mjs`, `scripts/make-zip.mjs`, `src/lib/epubs.js`, `scripts/checks/epub.mjs`, `src/pages/pdf/index.astro`, `vercel.json`, `scripts/make-pdfs.mjs`, `scripts/lib/notice.mjs` |
| Features page | `.claude/rules/features-page.md` | `src/config/features.json`, `src/lib/features.js`, `src/pages/features.astro`, `src/styles/features.css`, `src/scripts/try.js`, `scripts/checks/features.mjs`, `scripts/checks/features-page.mjs`, `src/layouts/Base.astro`, `src/pages/about.astro` |

## Colours

The state of a section is its colour on every page. Alex chose this on 18 Dec 2026 ("tour, draft, stub", with "read fills").

| Colour | State | Variables in `src/styles/site.css` |
|---|---|---|
| Green | on the author's guided tour (`guidedTourGroups` is not empty) | `--tour`, `--tour-un` |
| Amber | a draft | `--rough`, `--rough-un` |
| Red | a stub or a placeholder | `--stub`, `--stub-un` |
| Grey | the rest. It has no label, because the site does not call a section "finished" | `--plain`, `--plain-un` |

- The tour wins the main colour. A draft or a stub on the tour is green with an amber or red top edge.
- A section is pale (the `-un` value) until the reader marks it as read. Then it has the full colour. A link in the text always has the full colour, so that a link stays easy to see.
- The colour is on the home page (bars, the top band, the key), on volume and tour rows (length bar, ring of the tick), and on section pages (squares in the first line, link underlines, Next and Previous).
- The values are plain hex. Each pale value is the full colour mixed 46% into the page colour. Green and grey differ in lightness, so a reader who cannot tell red from green can still tell the groups apart. If you change a value, check it in Chrome with a colour-blind simulation (`page.emulateVisionDeficiency`).
- `kindOf`, `onTour`, `to` and `withStates` in `src/lib/book.js` give each bar, row and link its state. `withStates` adds only attributes to the author's links.
- The wireframes and their builder are in `wireframes/` (git-ignored): `node wireframes/build-colour.mjs`.

## How it works

1. `scripts/fetch-upstream.mjs` gets the book into `.upstream/`. Vercel and local builds get the commit in `upstream-state.json`, which passed the checks. Only the daily sync sets `SYNC` and gets the newest one.
2. `scripts/compile-book.mjs` reads the file list from `m.sh`, the tree from his Full Table of Contents, and writes `src/generated/book.json`, `anchors.json` and `warnings.json`.
3. `src/pages/` renders it. `src/config/volumes.json` is the only hand-made data: which contents entry is which volume.
4. `.github/workflows/sync.yml` runs each day at 06:17 UTC. If the book changed and `npm run check` and `npm run check:chrome` pass, it commits `upstream-state.json`, and the push makes Vercel deploy. If something needs a person, it keeps one open GitHub issue. That issue is the only signal, so the owner's GitHub watch setting for this repo must stay "Watching" (it was "Ignore" until 29 Dec 2026): `gh api repos/{owner}/{repo}/subscription` must say `"subscribed": true`. A failed sync leaves the old version live.

A new top-level contents entry that matches no volume goes to volume 0, "recently moved". An appendix file with no heading id gets its file name as the address. Nothing is dropped.

The repo is public, so GitHub stops the daily schedule after 60 days with no commit. Start it again in the Actions tab.

## Traps

- `markdown-it` in `commonmark` mode drops text below 20 levels of nesting without a warning. `maxNesting` is raised for that reason.
- He writes `<this other person>` in prose. Browsers hide it as an unknown tag. The compiler escapes unknown tags.
- A tag after two backslashes is live markup in Markdown. `render()` escapes each element that is not in `TAGS`, after the Markdown step.
- The grey words after p1 to p9 are a collaborator's glosses (br), and the site says so. The others are cut from the opening lines with the punctuation kept. Do not write new ones.
- The site does not call a section "finished". He calls the whole book a work in progress. It shows only his own draft and stub marks.
- A guided tour link to a group heading means the whole group.
- About 24 of his links have a wrong slug. The number in the link's own id (`96q`, `158dbh`, `233auxiliary_names`) finds the target.
- "Experimental" in a title describes a practice, not the state of the writing, so it does not count as a draft.
- Read state is in `localStorage` under `mfcstcm_read_v1`, keyed by section id. Do not change the key.
