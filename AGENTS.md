# meditationbook-reader

A static reader for Mark Lippmann's *Meditation from Cold Start to Complete Mastery* (https://meditationbook.page/, source https://github.com/meditationstuff/protocol_1). Every build pulls his Markdown and compiles the site from it. Run record: `BAKE.md`. Ticket: ADM-133.

## Rules

- Never copy or edit his prose in this repo. `.upstream/` and `src/generated/` are git-ignored.
- Never reorder, rename or summarise his sections. The only change to his page is that words his page hides are visible (see "Traps").
- Licence: non-commercial, and each page links to the original. `npm run check:notice` tests this. Do not add payment, adverts or tracking.
- The site is private and `noindex` until Alex makes it public.

## Address

- https://meditationbookdotpage.beauty/ (`www` redirects to it). The older https://meditationbook-reader.vercel.app/ also works.
- Alex bought the name through Vercel on 18 Dec 2026. The owner record is A Large Company Ltd. It expires on 18 Dec each year, and Vercel takes the renewal payment (US$16.99) 30 days before, on 18 Nov. To stop a renewal, turn off auto-renew by 17 Nov: `vercel domains auto-renew disable meditationbookdotpage.beauty`. Alex has a calendar event with two email alerts for 17 Nov 2027. Vercel holds its DNS.
- Each address asks for Alex's Vercel login (project setting `ssoProtection: all`). Only Alex makes the site public.

## Commands

| Command | Does |
|---|---|
| `npm run build` | fetch the book version in `upstream-state.json`, compile, Astro, Pagefind. About 10 seconds |
| `SYNC=1 npm run build` | the same with the newest book. Run the checks, then `node scripts/write-state.mjs` |
| `npm run dev` | the same data with live reload (search needs a full build) |
| `npm run check` | text, links and notice against his own built `index.html`, then `check:altered`. Run after each change to the compiler. The sync runs it too |
| `npm run check:pages` | the real pages in Chrome: widths, ticks, filters, cards, search. Run after each change to the interface |
| `npm run check:older` | compiles an older version of the book too |
| `npm run check:altered` | changes a copy of the book (new files, moved volumes, code in the text) and makes sure that no word is lost and no code gets in |
| `node scripts/checks/self-test.mjs` | breaks a fake site in 20 ways and makes sure that the checks see it |

The checks in `scripts/checks/` must not import from `scripts/compile-book.mjs`. They are the second opinion.

Home page bars: one full line is two hours of reading (`LINE` in `src/pages/index.astro`), so a long volume takes more lines. A section that crosses a line end has two pieces with one `data-id`, and the second piece has `data-part`. Count sections with `:not([data-part])`.

## How it works

1. `scripts/fetch-upstream.mjs` gets the book into `.upstream/`. Vercel and local builds get the commit in `upstream-state.json`, which passed the checks. Only the daily sync sets `SYNC` and gets the newest one.
2. `scripts/compile-book.mjs` reads the file list from `m.sh`, the tree from his Full Table of Contents, and writes `src/generated/book.json`, `anchors.json` and `warnings.json`.
3. `src/pages/` renders it. `src/config/volumes.json` is the only hand-made data: which contents entry is which volume.
4. `.github/workflows/sync.yml` runs each day at 06:17 UTC. If the book changed and the checks pass, it commits `upstream-state.json`, and the push makes Vercel deploy. If something needs a person, it keeps one open GitHub issue. A failed sync leaves the old version live.

A new top-level contents entry that matches no volume goes to volume 0, "recently moved". An appendix file with no heading id gets its file name as the address. Nothing is dropped.

If the repo becomes public, GitHub stops the daily schedule after 60 days with no commit. Start it again in the Actions tab.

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
