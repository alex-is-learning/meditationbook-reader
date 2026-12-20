# meditationbook-reader

A static reader for *Meditation from Cold Start to Complete Mastery* by “meditationstuff” and collaborators (https://meditationbook.page/, source https://github.com/meditationstuff/protocol_1). Every build pulls his Markdown and compiles the site from it. Run record: `BAKE.md`.

## Rules

- The site's own sentences call the author "Mark", never "the author". Alex and Mark are in the same online community, and most readers know Mark. The line under the title and the rights line keep “meditationstuff”, the name on the book.
- Never copy or edit his prose in this repo. `.upstream/` and `src/generated/` are git-ignored.
- Never reorder, rename or summarise his sections. The only change to his page is that words his page hides are visible (see "Traps").
- Licence: non-commercial, and each page links to the original. `npm run check:notice` tests this. Do not add payment or adverts. A visitor counter is live on the production site since 20 Dec 2026 (the owner's decision): GoatCounter, with no cookies. Its site code is the variable `GOATCOUNTER` on the host, for Production only, read at build time by `Base.astro`. A build without the variable has no counter script, and the About page then has no sentence about a counter. PDF links carry `data-goatcounter-click`, so downloads are counted by name. The login of the counter is the owner's and is not in this repo.
- The site knows a reader only by a sync code that the reader's browser makes. Do not add accounts, names or email addresses. See "Sync code".
- The site is public since 19 Dec 2026 (Alex's decision). It keeps `noindex`, so search engines do not list it, until Alex says that they can.
- The GitHub repo is public since 19 Dec 2026. Put nothing private in it: no payment or owner details, no paths on Alex's computer, no ticket ids, no secrets.
- Alex's name is at the foot of the home page and on the About page. It is on no other page, with one exception: the label "Alex's version" on `/pdf/` (his decision, 20 Dec 2026). His reason: the author did nearly all of the work. `check:pages` tests this.
- The About page (`src/pages/about.astro`, `/about/`, linked from the foot of each page) is Alex's own text (20 Dec 2026). Do not rewrite it or tidy its voice. Correct a typing error only. It is not in the search index. The list under “A few more things you can do here” is a draft that Alex approved as it was on 20 Dec 2026: keep each line true when a feature changes, and the PDFs line shows only when the build has PDFs. One more part is not his own text: the sentence about the counter at the end of the privacy paragraph is the site's own, and it shows only when `GOATCOUNTER` is set, so that the page and the script always agree. The same is true of the line about highlights in the list (`data-about-hl`) and of the two sentences about highlights in the privacy paragraph (`data-hl-note`): they are the site's own.
- The credit at the foot of the home page is Alex's own wording (20 Dec 2026): “Site built by Alexander Large (but you know, by Claude really). GitHub code here. Suggest features here.” His name links to his own site. Do not rewrite it. Each other page has only “Suggest features here.”
- The line under the title links “meditationstuff” to Mark's X account, https://x.com/meditationstuff. Mark's own page links to that account.
- Write the site's own sentences as a relaxed person talks to friends, with contractions. Do not write them in a controlled English or in the voice of an institution: Alex found the first version clunky and the second too formal. Alex reads each new sentence before it goes live.

## Address

- https://meditationbookdotpage.beauty/ (`www` redirects to it). The older https://meditationbook-reader.vercel.app/ also works.
- The name is registered through Vercel, and Vercel holds its DNS. The renewal details are in Alex's private notes, not in this repo.
- Each address is open to all visitors. Alex had the Vercel login turned off on 19 Dec 2026 (`vercel project protection disable --sso`). `vercel project protection enable --sso` puts the login back.

## Commands

| Command | Does |
|---|---|
| `npm run build` | fetch the book version in `upstream-state.json`, compile, make the PDFs (both sets), Astro, Pagefind. About one minute |
| `SYNC=1 npm run build` | the same with the newest book. Run the checks, then `node scripts/write-state.mjs` |
| `npm run dev` | the same data with live reload (search needs a full build) |
| `npm run check` | text, links and notice against his own built `index.html`, then `check:altered`. Run after each change to the compiler. The sync runs it too |
| `npm run check:pages` | the real pages in Chrome: widths, ticks, filters, cards, search. Run after each change to the interface |
| `npm run check:older` | compiles an older version of the book too |
| `npm run check:altered` | changes a copy of the book (new files, moved volumes, code in the text) and makes sure that no word is lost and no code gets in |
| `npm run check:pdf` | both PDF sets (A4 and Alex's version): the ten PDFs, the appendix parts and the guided tour against his own built `index.html`: files, outline, no PayPal or tag manager, notice on page 1, same words (the tour file against the sections of the built `dist/tour/index.html`). For the second set also the page size, the title and the font. Part of `npm run check`. It says which proofs ran (`pdftotext`, `pdfinfo` and `pdffonts` may be missing on a runner) |
| `npm run pdf` | only the PDF step, then the two zips (`scripts/make-zip.mjs`). `SKIP_PDF=1` skips it in a build, and the pages then show no PDF link |
| `npm run check:sync` | the sync endpoint with a store in memory: input that the page never sends, and two devices at one moment. Run after each change in `lib/` |
| `npm run check:highlights` | highlights and notes: the counter endpoint with a store in memory, then four Chrome journeys (section page, list page, two browsers with a sync code, the count). Run after each change to a `hl-*.js` file or to `lib/popular.js` |
| `node --env-file=.env.local scripts/checks/hl-live.mjs [address]` | a deployed site (the live one by default, or a preview address): a highlight through the sync endpoint and back, the stored copy, and two counts for a test paragraph. It removes its test data. No Chrome |
| `node --env-file=.env.local scripts/checks/sync-live.mjs` | the live site: stores a test set, reads it from a second "device", reads the stored file, deletes it. Needs `vercel env pull` once, and the Vercel login |
| `gh workflow run checks.yml` | every check above on a GitHub machine, with Chrome. Use it in place of a run on the owner's computer: the Chrome checks load it. Then `gh run view <id> --log` and read the line `RESULT: success` or `RESULT: failure`. The run itself always ends green, so no failure email goes out |
| `node scripts/checks/self-test.mjs` | breaks a fake site in 20 ways and makes sure that the checks see it |
| `node scripts/make-card.mjs` | draws `public/card.png`, the picture that X and chat apps show for a link (1200 by 630). Run it after `npm run build` when the look of the home page or the line under the title changes. Needs Chrome: on a Linux server set `CHROME`, on a Mac set `LOCAL_CHROME_OK=1` (one screenshot) |

The checks in `scripts/checks/` must not import from `scripts/compile-book.mjs`. They are the second opinion.

Run the build and the checks on a GitHub machine or on a Linux server, not on the owner's computer: the PDF step and the Chrome checks load it. A Linux server needs Node 22 or newer, Chrome or Chromium (`CHROME=/usr/bin/chromium`, and `CI=1` adds `--no-sandbox`) and `poppler-utils`. On a server, use a folder that no other session or person builds in: the PDF step deletes `public/pdf/` at its start, so two builds in one folder break each other, and the checks then read a mixed result. The scripts hold this rule themselves: on macOS `npm run build` makes no PDFs (as with `SKIP_PDF=1`, light, no Chrome), and `check:pages` and `make-card.mjs` stop with a message. `LOCAL_CHROME_OK=1` turns that off for one command.

On the home page the header tools sit beside the title, and `.title h1` keeps a `padding-right` as wide as the tools (460 px). If you add a tool, raise it: `check:pages` tests that the tools do not cover the title. The foot of the home page is one block with one rule.

The home page list starts with row 0, “quick start guide” (`/start/`, all of Mark's text before his table of contents: his book list, and the reviews by other people). It is not a volume: it has no `data-vol`, no bar and no tick. “Reviews and takes by other people” (the owner's approved words, 20 Dec 2026) links to that list from the home page and from volume 1.

Home page bars: one full line is two hours of reading (`LINE` in `src/pages/index.astro`), so a long volume takes more lines. A section that crosses a line end has two pieces with one `data-id`, and the second piece has `data-part`. Count sections with `:not([data-part])`.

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

## Lens

The home page and each volume page have the same four buttons: All, Guided tour, No drafts or stubs, Unread (`data-lens` = `all`, `tour`, `done`, `unread`). The owner asked for the same ones on both (20 Dec 2026).

- On the home page a lens fades the other bars (`data-lens-now` on `.front`, CSS). On a volume page it hides the other rows (`LENS_OUT` and `filterRows()` in `src/scripts/app.js`), then each group with no row left, then the link to that group in `.jumps`.
- The choice is one for the tab: `sessionStorage` `mfcstcm_lens_v1`. `lensNow()` puts it on the page after a load and after Back. A new tab starts with All. It is not in `localStorage`, so a reader who comes back another day does not find rows missing.
- A volume page shows the lens buttons when it has more than 1 section, and the length buttons when it has more than 12. A page with no `.filters` block hides no row, so `/tour/` and `/starred/` do not change.
- Keep the words of the four buttons the same on both pages. `check:pages` compares them (block `lens on a volume page`).

## Reader settings and place

- The "Aa" box in the header sets Colours (Auto, Light, Dark), Size, Font and Width. The Width row is hidden on a narrow screen, where the text is as wide as the screen. The choice is in `localStorage` under `mfcstcm_look_v1`, for this device only. It is not in the sync record, and `lib/` and `api/` do not know it.
- Colours go on `<html>` as `data-theme` (only for Light and Dark). Size, font and width go on it as `data-size`, `data-font` and `data-width`, and they change `.prose` and `.page` only, so the home page keeps its one-screen layout. Sizes are factors of the prose size (`--r`), so a section keeps its place when the size changes.
- A small inline script in the `<head>` of `Base.astro` reads the key and sets those attributes before the first paint, so a forced theme does not flash. It also sets both `theme-color` metas for a forced theme.
- The dark colours are written twice in `site.css`: once for `:root[data-theme=dark]` and once for `prefers-color-scheme: dark` with `:root:not([data-theme=light])`. Change both together. The CSS function `light-dark()` is not used, because older iPhones lack it.
- A section page writes the reader's place to `mfcstcm_place_v1` as `{ id, at, time }`, where `at` is the scroll position as a fraction from 0 to 1. This device only. The home page "Continue reading" link takes the last section opened, or the next unread one if that is ticked, or the next unread after the newest tick when there is no place. The link sets a `sessionStorage` flag, and the section page then scrolls to the fraction. It does not do this when the address has a `#` part.

## Sync code

A reader can keep the same ticks on each device with no account. Alex chose this on 18 Dec 2026.

- The header has "Save your progress". It opens the box with "Make a sync code", as "N of 296 read" does. The button says "Progress saved" when the browser has a code, and "Not saved yet" after a sync that failed. Below 900 px only the home page shows it. The browser makes 16 random characters (no I, L, O or U). The reader types the code on a second device, or opens a link that carries it after the `#` sign. The link only fills the box, and the reader clicks "Use this code". Do not make a link join a device by itself: a link from a stranger then takes the ticks of the reader.
- `api/sync.js` is the only server code: one POST endpoint at `/api/sync/`. The logic is `handle()` in `lib/sync.js`. The store is a private Vercel Blob store, `meditationbook-ticks`, in London (`lib/store.js`, token `BLOB_READ_WRITE_TOKEN` on the host and in the git-ignored `.env.local`).
- The store holds one file for each reader: `sync/<hash of the code>.json` with `{ read, unread, star, unstar }`, each a list of section ids with a time, and when the reader has highlights `hl` and `hlGone` (see "Highlights and notes": the highlights are encrypted in the browser). It holds no code, name, email or address. Do not add a field to it without a new line in the box that tells the reader.
- `lib/merge.js` is the one rule for the page and the server: for each section the newest mark wins. `unread` holds the time of each un-tick, so that an un-tick reaches the other devices. Do not write a second copy of this rule. `okId` in the same file is the one test of a section id.
- The server changes a time in the future to its own time. When no tick changed in the browser during the request, the page takes the answer as its new ticks and does not merge it. Keep this: a device with a fast clock otherwise wins each later conflict. A device with a slow clock can lose its own newer un-tick. That is the limit of "the newest time wins".
- Only the device that made a code can start a record (`make: true`). A code with a typing error finds nothing, and the box says so.
- "Delete the copy on the site" removes the file. Each browser keeps its own ticks in `localStorage` (`mfcstcm_read_v1`) and its code and un-tick times in `mfcstcm_sync_v1`.
- `npm run dev` has no endpoint. Test sync with `npm run check:pages`, which serves `/api/sync/` from memory, or on the deployed site.
- The Vercel Firewall has one rule, "Sync request limit": 30 requests a minute from one address to `/api/sync`, then HTTP 429 (`vercel firewall rules list`). The rule is a project setting and is not in the repo. A record never expires. Each page view by a reader with a code makes one request. Use above the included Blob amounts of the Vercel plan costs money.

## Stars

A reader can star a section. The star is for this reader and goes with the sync code. A reader can share the list by a link.

- Key: `localStorage` `mfcstcm_star_v1` = `{ star: { id: time }, unstar: { id: time } }`. A star sets `star[id]` and deletes `unstar[id]`. An un-star does the reverse. Read it defensively (`stars()` in `src/scripts/app.js`). Never change the shape or name of `mfcstcm_read_v1`, `mfcstcm_sync_v1`, `mfcstcm_place_v1` or `mfcstcm_look_v1`: a browser with old data must keep its ticks and its code.
- Where the mark shows: a `button.star` at the right end of each `Row` (faint until hover or focus, always visible on a touch screen, solid when on); a `data-star` button beside "Mark as read" on a section page (in the header, hidden below 700 px, and at the end); a small ★ on the first piece of a home page bar (a shape, because colour already means tour, draft and stub); the header link `data-stars` with the count; the `/starred/` page (`src/pages/starred.astro`), which lists the starred rows in book order and is not in the search index. A line "Starred" is in the list under the tour on the home page.
- `paint()` sets `is-starred` on each `[data-id]`, the pressed state of each star button, the number in the header link, and the attribute `data-starred` on `<html>`. The inline script in the `<head>` of `Base.astro` sets that attribute before the first paint, so the header link does not jump. CSS shows the link only with that attribute and raises the home title's `padding-right` for it (above 1060 px). Change both when you add a tool.
- Sync: `snapshot()` sends `star` and `unstar` with the ticks, and `canon()` covers all four lists. The answer is handled by the same rule as the ticks (the answer replaces the stars when nothing changed during the request, else merge and sync again). An answer with no star lists means empty lists. `merge()` in `lib/merge.js` is the one rule. "Stop sync" and "Delete the copy on the site" leave the stars in the browser.
- Share link: on `/starred/` the button "Copy a link to this list" copies `<origin>/starred/#list=<ids>` (book order, each id through `encodeURIComponent`). A link only shows a list: `sharedIds()` in `app.js` keeps ids that pass `okId` and match a row, and the page then reads "A list someone sent you". The link never changes the reader's stars by itself, like the sync link. Only the button "Add these to my stars" stars the rows (by `toggleStar`, so sync runs) and removes the `#list` part. Never write text from the link into the page.
- Test: `npm run check:pages` has one block marked `stars (begin)` to `stars (end)` in `scripts/checks/pages.mjs`.

## Highlights and notes

A reader can highlight words in three colours, add a note, see them all on `/highlights/`, send a link to one passage, and see the paragraphs that readers highlight most. Alex asked for this on 20 Dec 2026.

- Store: `localStorage` `mfcstcm_hl_v1` = `{ hl: { id: entry }, gone: { id: time } }`. The shape is in the first comment of `src/scripts/hl-store.js`, and every page reads and writes through that file. Limits: 1,000 highlights, 2,000 characters of words, 2,000 characters of note. Never change the shape or the name of the key.
- A highlight is tied to its words and not to a position, because the book changes each day. `src/scripts/hl-text.js` makes one string of a section's own text (the `[data-book]` elements, each run of white space as one space) and finds the words again at each page view (`locate`): first the exact words, with the 32 characters on each side to choose between two places, then, for a passage of 80 characters or more, its first and last 40 characters. A highlight whose words are gone is not drawn, stays in the store, and has the tag "Text changed" on the list.
- The marks are `<mark class="hl">` elements that `src/scripts/hl-page.js` adds at run time. The built HTML has none, so the text checks do not know them. An element that the site adds inside Mark's text must have `data-hl-ui`, or it becomes part of the text index.
- Colours: `--hl1`, `--hl2`, `--hl3` in `src/styles/hl-page.css` (blue, violet, pink), with the dark values in both dark blocks. They are apart from the state colours on purpose: yellow is in the hue of the draft amber, and cyan is near the tour green.
- Section page: the bar on a selection (`#hl-bar`), the box of a highlight (`<dialog id="hl-pop">`, opened with `show()` so that `app.js` leaves the arrow keys alone), the `h` key, and the address `#hl=<id>` (scroll and flash).
- `/highlights/` (`src/pages/highlights.astro`, `src/scripts/hl-list.js`): book order, keys (arrows, `j`, `k`, Enter, `r`), Random, a colour filter, a Markdown export, and the part "Most highlighted". It is not in the search index. The header link `data-hls` shows with `data-highlighted` on `<html>` (`src/scripts/hl-link.js` and the inline head script), as the stars link does. Below 700 px the header has no room: there the home page has the link in the list under the tour, and the box of a highlight has the link "All highlights".
- Sync: `src/scripts/hl-sync.js` and `hl-crypto.js`. An entry goes to the site as `{ t, d }`: `t` is its time, and `d` is the rest, encrypted in the browser (AES-GCM, with a key from the code by HKDF). The stored copy cannot be read without the code. Each request carries the code, so never write that the site cannot read the highlights. `mergeHl()` in `lib/merge.js` is the one rule: the newest `t` wins, and a delete wins only if it is later. A device with a slow clock can bring back a highlight that another device deleted, as with ticks. A page from before highlights sends no `hlHave`: its request changes no highlight and its answer is as before. A fault in the highlights part never stops ticks and stars: the answer is 200 with `hlError`. The page sends in batches by size, and a long answer comes in pages (`hlMore`).
- Share link: `<address of the section>#hlq=<base64url>` (`src/scripts/hl-share.js`). It holds the passage (whole up to 160 characters, else its first 60, its last 60 and its length) and the colour, never the note. The page that gets a link marks words that it already has, with a dashed outline, and adds nothing to the reader's highlights until the reader clicks the button. Never write text from a link into the page.
- Most highlighted: `api/popular.js` with `lib/popular.js`, and one file, `popular/v1.json`, in the same Blob store: `{ section id: { paragraph key: count } }`. A paragraph key is a hash of the paragraph's own words (`src/scripts/hl-blocks.js`), so the file holds no text and nothing about a reader. When Mark changes a paragraph, its count starts again. `src/scripts/hl-count.js` sends one count for a highlight that is 10 minutes old, so that a highlight made by accident is not counted, and at most 3 for each page view. The list shows counts of 2 or more, with words that it reads from the site's own pages and never from the endpoint. Anyone can send a count, so one person can push a paragraph to the top: the owner accepted that. The limits keep the file under 1 MB: a section id must match `/^[A-Za-z0-9_-]{1,80}$/`, with at most 1,000 sections and 20,000 keys, and a full file drops each count of 1 before it refuses (507). The sender marks a highlight as handled after 200, 400, 413 and 507, so it never sends one highlight for ever. Two requests at one moment can lose one count. The list page reads at most 60 rows and loads at most 24 section pages for them.
- The Vercel Firewall has a second rule, "Popular request limit": 30 requests a minute from one address to `/api/popular`. As the sync rule, it is a project setting and is not in the repo.
- Checks: `npm run check:highlights`. `check:sync` holds the highlight cases of the sync endpoint. A new Chrome check starts with `chrome()` from `scripts/checks/chrome.mjs`.
- Words: each label and sentence that a reader sees is in a `WORDS` object at the top of its script, or is plain text in `highlights.astro`.

## How it works

1. `scripts/fetch-upstream.mjs` gets the book into `.upstream/`. Vercel and local builds get the commit in `upstream-state.json`, which passed the checks. Only the daily sync sets `SYNC` and gets the newest one.
2. `scripts/compile-book.mjs` reads the file list from `m.sh`, the tree from his Full Table of Contents, and writes `src/generated/book.json`, `anchors.json` and `warnings.json`.
3. `src/pages/` renders it. `src/config/volumes.json` is the only hand-made data: which contents entry is which volume.
4. `.github/workflows/sync.yml` runs each day at 06:17 UTC. If the book changed and the checks pass, it commits `upstream-state.json`, and the push makes Vercel deploy. If something needs a person, it keeps one open GitHub issue. A failed sync leaves the old version live.

A new top-level contents entry that matches no volume goes to volume 0, "recently moved". An appendix file with no heading id gets its file name as the address. Nothing is dropped.

The repo is public, so GitHub stops the daily schedule after 60 days with no commit. Start it again in the Actions tab.

## PDFs

Ten files for a reader on a tablet: the front matter and each volume, at `/pdf/` (`public/pdf/`, list in `src/generated/pdfs.json`, both git-ignored). Each file is printed twice: on A4, and in Alex's version, a second layout for his reMarkable 2 (see "Alex's version" below). Volume 9 is also cut into one file for each appendix (14 now), because its whole file is long for an e-ink tablet. One more file holds Mark's guided tour. Never commit one.

- `scripts/make-pdfs.mjs` cuts the top-level nodes of his built `index.html` into ten ranges, each volume from the node that holds its `anchorId` in `src/config/volumes.json` (volume 9: the first id that starts with `appendix-`). An empty `p` with only `span` ids just before a heading goes with that heading. A missing anchor fails the build. Each range becomes a standalone page with his own `<style>`, then Chrome prints it (A4, outline, tagged, footer with the page number). In the same loaded page the script then adds the style of Alex's version and prints the second file. There is one set of slice files, and the checks prove the words on those.
- His `@media print` rules sit inside `.paypal-button { }` because of a missing brace, so browsers ignore them. Our small style block sets light colours, no fixed widgets and a full-width body. Script, noscript, the dark-mode button and the PayPal form are removed, which removes the tag manager.
- Words that his page hides are shown, with the rule in `scripts/lib/tags.mjs` that the compiler uses too. The rule runs only on the page from his first `h1`, because the notes above it hold his real markup.
- The appendix parts are the top-level sections of volume 9 in `src/generated/book.json`. The script finds each one by its heading id in his page. A start that it cannot find, or one that is out of order, fails the build. It also asserts that the parts, in order, are exactly the nodes of volume 9. Nodes before the first appendix heading, if there are any, go in part 1.
- A part is named `meditationbook-9-NN-<slug of the appendix title>.pdf`, with its title `<book name>, volume 9, part N: <appendix title>`. Its cover line is `Volume 9 of 9, part N of 14`. In `pdfs.json` a part has `part`, `of` and `section` (the section id). `pdfOf(9)` still gives the whole volume. `partsOf(9)` and `pdfOfSection(id)` in `src/lib/pdfs.js` give the parts. A part's counter name is `pdf-9-N`.
- The guided tour file is `meditationbook-guided-tour.pdf` (title `<book name>, guided tour`, cover line `Guided tour: Mark’s own picks, in his order`). It holds the section of his page that has the anchor `qq` (his own tour list, whole, as a contents page), then each section of `guidedTour` in `book.json` once, at its first place in the order of the tour, minus the `qq` section if it is in the list. A section runs from the node of its heading id to the node before the next section start in document order, over every section in `book.json` (the order of his page differs a little from the order of `book.json`). The nodes are read again from before the other files rewrote their links, so a link between two tour sections stays a link. In `pdfs.json` the entry is first and has `tour: true` and no `volume`. `tourPdf()` gives it, its counter name is `pdf-tour`, and `/pdf/` shows it as the first row. The tour page links to it in the first line.
- The header of each page has a `PDFs` link (`data-pdfs` in `Base.astro`). The owner did not find the PDFs before the header had it (20 Dec 2026). Below 700 px the header has no room: there the home page has the link in the list under the tour, and a volume page has it in its first line.
- `/pdf/` shows the parts as indented rows under volume 9. The page of an appendix section links to its part in the first line. With `SKIP_PDF=1` there are no PDFs, no part rows and no links.
- `/pdf/` is one table with the columns File, A4 and Alex's version. A row has the title as plain text, then one download link in each of the last two columns, with the text `N pages · N.N MB` (a narrow screen hides the size). The A4 link carries the counter name above, and the second link has the same name plus `-alex` (`pdf-5-alex`, `pdf-9-2-alex`, `pdf-tour-alex`). Under each of the two column headings is a “Download all (zip, N.N MB)” button, with the names `pdf-all` and `pdf-all-alex` (the owner asked for it on 20 Dec 2026). `scripts/make-zip.mjs` makes both zips as the last step of `npm run pdf`, with one function called twice: `meditationbook-pdfs.zip` holds every `.pdf` in `public/pdf/`, and `alex/meditationbook-pdfs-alex.zip` every `.pdf` in `public/pdf/alex/`. Each zip has one folder, with the appendix parts in `volume-9-by-appendix/`. A new PDF in either folder goes into its zip by itself if it is made before that step. `check:pdf` opens each zip with `unzip` and compares each file with its PDF. `src/lib/pdfs.js` exports `zip` and `zipAlex`.
- Alex's version (20 Dec 2026): page 157.8 by 210.4 mm, margins 22.9 mm at the sides and 10.6 mm at the top and bottom (65 and 30 pt, the template of his reMarkable 2), body text 10 pt (the style in `ALEX_CSS` in `scripts/make-pdfs.mjs` overrides the `1.2em` of his own `body` rule). The font is EB Garamond, with the fonts of the A4 set after it in the same order. The cover block, the notice, the footer (with side padding 22.9 mm), the outline and the tags are as in the A4 file. The file is `public/pdf/alex/<A4 name without .pdf>-alex.pdf`, and its title is the A4 title plus `, Alex’s version`. Each entry of `pdfs.json` has `alex: { file, pages, bytes }`, with `file` relative to `public/pdf/`.
- The tour page and the appendix section pages link to the A4 file only.
- A link to an id in the same file stays. A link to an id in another file goes to `https://meditationbook.page/#id`.
- Every PDF starts with the title, the volume line and the site's own notice, with a link to the original and the version. Write no other new sentence there.
- Chrome: `CHROME`, then Chrome on this Mac, then `/usr/bin/google-chrome` (GitHub runner, `--no-sandbox` when `CI` is set). On Vercel the build machine has no Chrome, so `@sparticuz/chromium` (a dev dependency) unpacks its own, and it finds its libraries by itself when `VERCEL` is set. Its Chromium is the headless shell. The outline and the tags are in its PDFs.
- Fonts: `scripts/pdf-fonts/` holds Tinos (the metric twin of Times, SIL Open Font Licence) and small subsets of Noto Serif JP, Noto Emoji and Noto Music, each with its licence. It also holds the two variable files of EB Garamond (`EBGaramond-VF.ttf`, `EBGaramond-Italic-VF.ttf`, weights 400 to 800, from the Google Fonts repository, SIL Open Font Licence in `OFL-EBGaramond.txt`) for Alex's version only. The build leaves them out of the set of covered characters, so the warning below keeps its meaning for the A4 set. His page sets no font, so a reader sees Times, and the build machines have few fonts. The build prints `WARNING: no glyph …` for a character that no bundled font has, and does not fail. To add one, subset the full font with `pyftsubset` (fonttools) with that code point added, and replace the file.
- The PDF title comes from the HTML `<title>`. File names are `meditationbook-<number>-<slug of his title>.pdf`.
- Traps: `page.pdf` needs `document.fonts.ready` first. A page tree in Skia PDFs has nodes of 8 pages, so the page count is the largest `/Count`. `pdftotext` drops a hyphen at a line end and reads glyphs with an overline in another order, so `check:pdf` counts characters and proves the order on the slices (`src/generated/pdf-slices/`). It also proves that the appendix parts hold the same words as the whole volume 9 file, and counts the appendix headings in his page itself. Bullets are not text, but the numbers of an ordered list are.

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
