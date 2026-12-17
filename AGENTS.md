# meditationbook-reader

A static reader for Mark Lippmann's *Meditation from Cold Start to Complete Mastery* (https://meditationbook.page/, source https://github.com/meditationstuff/protocol_1). Every build pulls his Markdown and compiles the site from it. Run record: `BAKE.md`. Ticket: ADM-133.

## Rules

- Never copy or edit his prose in this repo. `.upstream/` and `src/generated/` are git-ignored.
- Never reorder, rename or summarise his sections. The only change to his page is that words his page hides are visible (see "Traps").
- Licence: non-commercial, and each page links to the original. `npm run check:notice` tests this. Do not add payment, adverts or tracking.
- The site is private and `noindex` until Alex makes it public.

## Commands

| Command | Does |
|---|---|
| `npm run build` | fetch, compile, Astro, Pagefind. About 10 seconds |
| `npm run dev` | the same data with live reload (search needs a full build) |
| `npm run check` | text, links and notice against his own built `index.html`. Run after each change to the compiler |
| `npm run check:pages` | the real pages in Chrome: widths, ticks, filters, cards, search. Run after each change to the interface |
| `npm run check:older` | compiles an older version of the book too |
| `node scripts/checks/self-test.mjs` | breaks a fake site in 20 ways and makes sure that the checks see it |

The checks in `scripts/checks/` must not import from `scripts/compile-book.mjs`. They are the second opinion.

## How it works

1. `scripts/fetch-upstream.mjs` clones the book into `.upstream/`.
2. `scripts/compile-book.mjs` reads the file list from `m.sh`, the tree from his Full Table of Contents, and writes `src/generated/book.json`, `anchors.json` and `warnings.json`.
3. `src/pages/` renders it. `src/config/volumes.json` is the only hand-made data: which contents entry is which volume.
4. `.github/workflows/sync.yml` runs each day at 06:17 UTC. If the book changed and the checks pass, it commits `upstream-state.json`, and the push makes Vercel deploy. If something needs a person, it keeps one open GitHub issue. A failed sync leaves the old version live.

A new top-level contents entry that matches no volume goes to volume 0, "recently moved". Nothing is dropped.

## Traps

- `markdown-it` in `commonmark` mode drops text below 20 levels of nesting without a warning. `maxNesting` is raised for that reason.
- He writes `<this other person>` in prose. Browsers hide it as an unknown tag. The compiler escapes unknown tags.
- About 24 of his links have a wrong slug. The number in the link's own id (`96q`, `158dbh`, `233auxiliary_names`) finds the target.
- "Experimental" in a title describes a practice, not the state of the writing, so it does not count as a draft.
- Read state is in `localStorage` under `mfcstcm_read_v1`, keyed by section id. Do not change the key.
