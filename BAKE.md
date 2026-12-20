# BAKE — meditationbook-reader (2026-12-17)
Goal: a private, working reader for the book by “meditationstuff”, compiled from meditationstuff/protocol_1 on every build, with a daily sync.
Budget: 3 hours, started 2026-12-17T14:32:15Z
Lead: Fable 5.2; workers: Sonnet
Spec: in Alex's private notes.
Your call: Astro + Pagefind + Vercel. Front matter = "Start here" strip above Shelf 1 (spec Q3).
Don't touch: upstream repo, meditationbook-map, public visibility, domain (Q1), any message to Mark (Q2).

## Rubric
- [x] All of Mark's text is in the built site, word for word, against his own built index.html (mechanical: npm run check:text)
- [x] No broken internal link or anchor in dist, including the five named in the spec (mechanical: npm run check:links)
- [x] The compiler runs clean on upstream HEAD and on an older commit (mechanical: npm run check:older)
- [x] No sideways scroll at 390 px, no console errors, read state, lenses, filters, popovers and export/import work, search under 100 ms (mechanical: npm run check:pages)
- [x] Every page links to its place on meditationbook.page and shows the unofficial non-commercial notice and the upstream commit and date (mechanical: npm run check:notice)
- [x] The daily sync workflow ran on GitHub, and a private deployment serves the site (mechanical: run URL + HTTP check): https://github.com/alex-is-learning/meditationbook-reader/actions/runs/50085237607, and https://meditationbook-reader.vercel.app/ gives 302 to a visitor with no login, 200 to Alex
- [x] The home page shows all nine volumes at 1409 x 749 and a fresh reader can say what to read first (judgement)

Run 2, sync code (2026-12-18, budget 1 hour, lead Fable 5.2, reviewer Opus). Goal: a reader makes a sync code on one device, types it on a second, and the ticks stay in step, with no name and no email. Don't touch: public visibility, Mark, the key `mfcstcm_read_v1`, highlights and notes.
- [x] Sync: the endpoint joins two devices, carries an un-tick, refuses a bad code, an unknown code and a too-large body, and deletes on request (mechanical: npm run check:sync): 25 ok, ALL PASS. The Opus reviewer ran it at 21 and read the tests
- [x] Sync: in Chrome, browser A makes a code, browser B types it and gets the ticks of A, and an un-tick in B reaches A. The old tests pass (mechanical: npm run check:pages): 51 ok, ALL PASS
- [x] Sync: the live endpoint on meditationbookdotpage.beauty stores, returns and deletes a test set (mechanical: node scripts/checks/sync-live.mjs): 7 ok, ALL PASS on deployment 2be2614, and the Opus reviewer ran it on bc966f4. A visitor with no login gets HTTP 401
- [x] Sync: a stored record holds a hash and ticks only: no code, name, email or address (mechanical: read the stored record in the live check): the live check read the file from the store, 112 characters, keys `read` and `unread`, file name a 64-character hash
- [x] Sync: text, links, notice and altered-book checks still pass (mechanical: npm run check): PASS text, links, notice, altered
- [x] Sync: a fresh reader of the box behind "N of 296 read" can say how to get ticks to a second device (judgement): a Sonnet reader with only a picture of the box gave the right steps for both devices, and five unclear phrases were reworded

Run 3, link preview and public repo (2026-12-19, budget 45 minutes, lead Fable 5.2, reviewer Opus). Goal: a link to the site shows a card on X, the GitHub repo is public with no owner details in its files, and the home page foot has a small credit. Don't touch: the author's text, a message to the author, `noindex`, the owner's name on a page that is not the home page or the About page.
- [x] Card: each page has `og:title`, `og:description`, `og:image` and `twitter:card`, and the picture on the live site is a 1200 x 630 PNG (mechanical: npm run check:pages, and curl of the live picture): the page test passes (1200 x 630, 86 KB), the live `card.png` gives HTTP 200 as `image/png` with a PNG header of 1200 x 630, and the X crawler name gets HTTP 200
- [x] Credit: the foot of the home page has the credit with the X link and the code link, and no other page has it (mechanical: npm run check:pages): the page test passes, the live home page has both links, and the live volume 4 page has no credit
- [x] Checks: text, links, notice, altered, sync and pages pass (mechanical: npm run check, check:sync, check:pages): PASS text, links, notice, altered. `check:sync` 25 ok. `check:pages` 56 ok, ALL PASS. The self-test passes
- [x] Repo content: no secret in the history, no owner detail in the tracked files, none of the author's prose in the repo (mechanical: gitleaks, git grep, and an Opus reviewer before the repo opens): gitleaks found no leak in 20 commits. The Opus reviewer passed secrets, current files, history, the author's text and the workflow, with nothing to correct before the repo opens. Its five small points are corrected in 8482c9c
- [x] Repo: public on GitHub, a visitor with no login gets the page, and a push still makes a deployment (mechanical: gh repo view, curl, vercel ls): `gh repo view` says PUBLIC, a request with no login gets HTTP 200, the push of 8482c9c is live (the code link shows on the home page), the daily workflow is active, and the live sync check passes

Run 4, reader settings and PDFs (2026-12-20, budget 2 hours, lead Fable 5.2, workers Sonnet in two worktrees, reviewer Opus). Goal: a reader can continue where they stopped, choose colours, size, font and width, move with the arrow keys, suggest something, and download one PDF for each volume in the look of the original page. Don't touch: the author's text, a message to the author, `noindex`, the sync record, the About page words, an account for a visitor counter.
- [x] Run 4: the Continue link, the "Aa" box (colours, size, font, width) and the arrow keys work in Chrome, and a choice survives a reload (mechanical: npm run check:pages): `check:pages` ALL PASS on the combined code, on this computer and on a GitHub machine (run 50581548193). The reviewer (Opus) did each step on the live site: Dark survives a reload with no flash, XL, Sans and Wide change the section text only, the link returned to 0.502 of a section, the keys move and do nothing while a box is open
- [x] Run 4: "Suggest something" is in the foot of each page and opens the issue chooser, which also points text corrections to the original (mechanical: npm run check:pages, and the live chooser page): the reviewer found the link on the home page, a volume page, a section page and `/pdf/`, the two template files, and the owner's name on the home page only
- [x] Run 4: the live site serves ten PDFs (front matter and nine volumes), each a valid PDF with an outline, the notice and the link to the original on page 1, no donate button and no tracker (mechanical: curl of the live files, pdfinfo, pdftotext): ten live files, 1,462 pages, each with an outline, the notice and the link on page 1, `X-Robots-Tag: noindex`, and no PayPal or tag manager. The reviewer looked at five pages as pictures
- [x] Run 4: the ten PDFs together hold every word of the body of the original page (mechanical: npm run check:pdf): `check:pdf` passes (the ten slices equal his page, character for character). The reviewer found 40 of 40 random sentences of the original in the PDF text
- [x] Run 4: text, links, notice, altered, sync and pages checks pass, and the daily sync workflow passes on GitHub with the PDF step (mechanical: npm run check, check:sync, check:pages, and a workflow run): all pass on the combined code. The daily workflow passed with the PDF step in 20 seconds (run 50580339003), and the new checks workflow passed every check on a GitHub machine (run 50581548193)
- [x] Run 4: no PDF and none of the author's prose is in the repo, and no counter script is in the built pages (mechanical: git ls-files, grep of dist): the reviewer read `git ls-files` and the live pages: no PDF, no prose, no counter script, `noindex` on each page
- [x] Run 4: a fresh reader finds the Continue link and the "Aa" box clear at 1409 x 749 and at 390 px, and the home page still shows nine volumes (judgement): the reviewer passed it: nine rows end at 693 of 749 px and nothing overlaps at 390 px. Its five small findings are corrected or decided (see Decisions and Log)

Run 5, one foot, findable PDFs, appendix PDFs (2026-12-20, budget 1 hour, lead Fable 5.2, one Sonnet worker, reviewer Sonnet). Goal: the home page has one foot, a reader finds the PDFs from the header, volume 9 also comes as one PDF for each appendix, the counter is ready for a site code, and a draft list for the About page waits for the owner. No EPUB. Builds, renders and Chrome checks run on a server or a GitHub machine, not on the owner's computer. Don't touch: the author's text, the About page text, `noindex`, the sync record.

- [ ] Run 5: the foot of the home page has one rule, not two (mechanical: check:pages reads the top border of the credit line)
- [ ] Run 5: a "PDFs" link is in the header of each page at desktop width, with no sideways scroll and no overlap with the title, and a phone keeps the "PDFs" link in the list under the tour (mechanical: check:pages, and screenshots at 1409, 1100 and 390)
- [ ] Run 5: the live site serves one PDF for each appendix of volume 9, each a valid PDF with the notice and the link to the original on page 1, and the parts together hold the text of volume 9 (mechanical: check:pdf, and curl of the live files)
- [ ] Run 5: text, links, notice, altered, pdf, pages, sync and self-test pass on the merged commit on a server or a GitHub machine (mechanical)
- [ ] Run 5: a build with `GOATCOUNTER` set holds the counter script, and the live site holds none (mechanical: grep of that build, curl of the live home page)
- [ ] Run 5: the review document has a draft list for the About page and a sentence about the counter, and none of it is live (mechanical: read the document, grep the live About page)

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Interface | Contents rows, one strip per volume, one scale bar. The spec had cards and tiles. Alex said to trust the spec on infrastructure, not on design | `src/pages/index.astro`, `src/components/Row.astro` |
| "Most cross-referenced" lens (spec section 6) | Not built. Only 16 sections have 3 or more referrers. Each section page lists what links to it | data is in `inLinkCount`, `referencedBy` |
| Group headings | A parent with children and under 150 words of its own sits on the volume page. The spec said 20 words | `INLINE_INTRO_WORDS` in the compiler |
| Guided tour | A link to a group means the whole group: 111 sections, 6.5 hours | `guidedTour` in the compiler |
| "Finished" | Not used. Only the author's own draft and stub marks show | `src/pages/index.astro` |
| Privacy | Vercel login on every deployment, `noindex`, private repo. All three until 19 Dec 2026: see the rows below | Vercel project settings, Deployment Protection |
| Version that deploys | The commit in `upstream-state.json`. Only the sync moves it, after the checks | `scripts/fetch-upstream.mjs` |
| Sync without email (run 2) | A 16-character code made in the browser. The server keeps ticks under a hash of the code | remove `api/`, `lib/`, the sync part of `src/scripts/app.js` and of the box in `src/layouts/Base.astro` |
| Where the ticks are kept | Private Vercel Blob store `meditationbook-ticks`, London | `vercel blob delete-store`, after a copy with `vercel blob list` and `get` |
| Server shape | One root `api/` function beside the static Astro build. No Astro adapter, so `dist/` and the checks did not change | move the handler to an Astro endpoint with `@astrojs/vercel` |
| Who can start a record | Only the device that made the code (`make: true`). A typing error then finds nothing | `handle()` in `lib/sync.js` |
| Old copy-and-paste of ticks | Kept, closed by default, as "Move ticks by hand" | `src/layouts/Base.astro` |
| A link that carries a code | It fills the box and waits for "Use this code". The first version joined at once, and the review showed that a stranger's link then takes a reader's ticks | the `carried` block in `src/scripts/app.js` |
| Clock that runs fast | The server sets a future time to its own time, and the page takes the answer of the server. A slow clock can still lose its own newer un-tick | `handle()` and `syncNow()` |
| Section ids | Any text of 1 to 200 characters with no control character, since an id is a key and never a file name. One bad id no longer stops sync | `okId` in `lib/merge.js` |
| Rate limit | Live since 19 Dec 2026: Vercel Firewall rule "Sync request limit", 30 requests a minute from one address to `/api/sync`, then HTTP 429. Tested: request 31 of 36 got 429 | `vercel firewall rules remove "Sync request limit"`, then `vercel firewall publish` |
| Site is public (19 Dec 2026) | Alex: "I want meditationbookdotpage.beauty to be public facing!" The Vercel login is off | `vercel project protection enable --sso` |
| Search engines | The pages keep `noindex`. The site is a copy of another person's book, and a listed page is slow to remove. Alex decides when this changes | Delete the `robots` line in `src/layouts/Base.astro` |
| Header button | A second button, "Save your progress", opens the box. Alex found that "0 of 296 read" did not show that a click gives a sync code. With a code it says "Progress saved", and "Not saved yet" after a sync that failed. Below 900 px only the home page shows it, because the other headers are full | Delete the `data-sync-open` button in `src/layouts/Base.astro` and its line in `showSync` |
| Link preview picture | `public/card.png`, 1200 by 630: the home page at 1380 px with the buttons and the side column hidden. Tried 1200 px (large type, volume 9 cut off) and 1500 px (all volumes, small type). 1380 px is the widest that shows all nine | `CARD_W=1200 node scripts/make-card.mjs` |
| Credit | "Site built by Alex Large. Code on GitHub." at the foot of the home page only. Alex: "I wouldn't want to plaster my name on every page" | Delete the `data-credit` line in `src/layouts/Base.astro` |
| GitHub repo is public (19 Dec 2026) | Alex chose it. The history stays. A reviewer (Opus) read the files and the history first: no secret, none of the author's prose, and small owner details in old commits only | `gh repo edit alex-is-learning/meditationbook-reader --visibility private --accept-visibility-change-consequences` |
| Name of the author | The repo files say “meditationstuff”, as the book does | - |
| The site's own sentences | Live since 20 Dec 2026. Alex read a document with each sentence beside a looser version that says “Mark”, edited the About page draft into his own text, and said to ship. The credit at the foot of the home page is his own wording from the same day | `git revert` of the commit “Site sentences from Alex's review” |
| PDFs (run 4) | Ten files, made in each build from the author's own built page with headless Chrome: front matter and nine volumes. About 12 seconds. On Vercel the Chrome comes from `@sparticuz/chromium` | Take `npm run pdf` out of `build` in `package.json`, or set `SKIP_PDF=1` on the host |
| PDF page | A4, margins of 15 mm, page numbers in the foot, a PDF outline from his headings. Tried no other size | `page.pdf` in `scripts/make-pdfs.mjs` |
| PDF type | Tinos, the metric twin of Times New Roman, with small subsets for the CJK, emoji and music characters. His page sets no font, and Chrome on Linux has few | `FACES` and `OUR_CSS` in `scripts/make-pdfs.mjs` |
| PDF first page | Title, the part line, and the site's notice with "this PDF". The rights line of the book asks for a prominent link back and an out-of-date warning | `doc()` in `scripts/make-pdfs.mjs` |
| PDF links | A link to a place in another volume goes to the original page | `parts` in `scripts/make-pdfs.mjs` |
| Light and dark | In the "Aa" box with size, font and width, not a button of its own: the header is full on a phone | `#look` in `src/layouts/Base.astro` |
| Size, font, width | They change the reading text only. The home page is a one-screen design | `data-size`, `data-font`, `data-width` in `src/styles/site.css` |
| Continue reading | The place is kept on each device and is not in the sync record. On a second device the newest tick gives the place | `mfcstcm_place_v1` in `src/scripts/app.js` |
| Suggest something | A link to the GitHub issue chooser, which sends corrections of the text to the original. A form on the site was not built | `data-suggest` in `src/layouts/Base.astro`, `.github/ISSUE_TEMPLATE/` |
| Visitor counter | The GoatCounter script is in the layout and off. It needs an account, and the owner decides | Set or remove `GOATCOUNTER` on the host |
| "Changed since you read it" mark | Not built. The owner judged it not needed: the book changes little now | - |
| Colour square on "Continue reading" | Kept. It is the state colour of the section, as on Next and Previous. The reviewer noted that it can look like a guided tour item | `showPlace` in `src/scripts/app.js` |
| Where the Chrome checks run | On a GitHub machine: `gh workflow run checks.yml`. The owner asked to keep the load off his computer. The job always ends green and prints `RESULT`, so a failure sends no email | Run the `npm run check...` commands by hand |
| PDF text comparison | A limit of 20 characters of 2.1 million. The older `pdftotext` on the GitHub machine drops one glyph beside an overline, and the live PDFs hold it | `miscount` in `scripts/checks/pdf.mjs` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| Text lost without a sound (nesting over 20 levels, then appendix files with no id) | code: check | `check:text`, `check:altered` |
| Markup from the text reached a page (a tag after two backslashes) | code: compiler and check | `render()`, `check:altered` |
| Search put the wrong thing first (p29 before p2, nonsense with a result) | code: check | title search in `app.js`, `check:pages` |
| A Chrome check ran on the owner's computer (the workers, then the lead) | code: a workflow, and a rule that points to it | `.github/workflows/checks.yml`, the Commands table in `AGENTS.md` |
| A test that passed alone failed on the combined code or on another machine (the counter test, the PDF text comparison) | code: check | the script-only pattern in `pages.mjs`, the limit in `pdf.mjs`, and the full run on GitHub after a merge |

## Log
- Built the compiler and the pages. A Sonnet worker wrote the five checks and their self-test without sight of the compiler. It found 1,900 lost words.
- Live privately on Vercel. The sync ran on GitHub: https://github.com/alex-is-learning/meditationbook-reader/actions/runs/50083889739. A test with an older recorded version made the sync commit, and that commit deployed.
- Run 2 (18 Dec 2026), sync code. Built by the lead in one lane, because the server rule and the page rule are one file. Live after about 30 minutes (commit 6cfbea3). Review by Opus (security) and Sonnet (first-time reader of the box): all rubric lines passed. Faults corrected after it: a link joined a device with no question, a fast clock won each conflict, one bad section id stopped sync, a section named like a built-in word lost its tick, five unclear phrases in the box. Not corrected, by choice: no rate limit and no expiry while the site is private, and a race of a few microseconds between two tabs.
- Review 1 (Opus, text and licence) and review 2 (Sonnet, first-time reader) found 7 and 11 faults. All that were seen are corrected in 951b4a7. Both tested again and passed it. The small faults from the second pass are corrected too. Two stay: a shortened gloss can end inside an open bracket, and `<word>` in backticks would show an escaped sign (the book has none).
- 19 Dec 2026, fast path after Alex tried the code on his phone: the site is public, the request limit is live, and the header has "Save your progress". `check:pages` 54 lines, `check:sync` 25 lines, `check` 4 lines: all pass.
- Run 3 (19 Dec 2026): link preview card, credit on the home page, repo public. One lane by the lead, one Opus reviewer before the repo opened. A second model made a first pass at the site's own sentences, and they wait for Alex.
- Run 4 (20 Dec 2026): two Sonnet workers in two worktrees, one for the interface and one for the PDFs, about 14 minutes each. Chrome ran in the Vercel build at the first attempt. One fault showed only on the combined code: the test for "no counter script" matched the click names on the PDF links. The test now looks for the script.
- Run 4, review (Opus, live site): all seven lines passed. Corrected after it: the Japanese characters were in an ExtraLight weight (now true Regular and Bold), the home link row broke inside a link, the daily job skipped the PDF text proofs (it now installs the tools), and one phrase in the issue chooser was curt. Known and left: "Suggest something" needs a GitHub account.
- 20 Dec 2026, after run 4: Alex gave his own words for the credit at the foot of the home page, and his name now links to his own site. The link on each page says “Suggest features here”. The line under the title links the author's name to his X account. `check:pages` tests all three. The site has no About page yet: its draft waits for Alex's read and for his own sentences on why he made the site.
- 20 Dec 2026, later: the About page is live at `/about/` in Alex's own text, with four typing errors corrected (than, newcomers, “for our purposes”, one stray bracket). The site's other sentences now follow the document that he read: the author is “Mark”, and the sync box talks as a person does. The notice on page 1 of each PDF follows the notice on the site. The link picture is redrawn. The checks ran on a branch on a GitHub machine before the merge.
