---
paths:
  - "src/pages/starred.astro"
  - "src/components/Row.astro"
  - "src/scripts/app.js"
  - "lib/merge.js"
  - "src/layouts/Base.astro"
  - "src/styles/site.css"
  - "scripts/checks/pages.mjs"
---

# Stars

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

A reader can star a section. The star is for this reader and goes with the sync code. A reader can share the list by a link.

- Key: `localStorage` `mfcstcm_star_v1` = `{ star: { id: time }, unstar: { id: time } }`. A star sets `star[id]` and deletes `unstar[id]`. An un-star does the reverse. Read it defensively (`stars()` in `src/scripts/app.js`). Never change the shape or name of `mfcstcm_read_v1`, `mfcstcm_sync_v1`, `mfcstcm_place_v1` or `mfcstcm_look_v1`: a browser with old data must keep its ticks and its code.
- Where the mark shows: a `button.star` at the right end of each `Row` (faint until hover or focus, always visible on a touch screen, solid when on); a `data-star` button beside "Mark as read" on a section page (in the header, hidden below 700 px, and at the end); a small ★ on the first piece of a home page bar (a shape, because colour already means tour, draft and stub); the header link `data-stars` with the count; the `/starred/` page (`src/pages/starred.astro`), which lists the starred rows in book order and is not in the search index. Below 700 px the header has no room for the link: there the home page has the link "Starred" in a line under the tour (see "Home page").
- `paint()` sets `is-starred` on each `[data-id]`, the pressed state of each star button, the number in the header link, and the attribute `data-starred` on `<html>`. The inline script in the `<head>` of `Base.astro` sets that attribute before the first paint, so the header link does not jump. CSS shows the link only with that attribute and raises the home title's `padding-right` for it (above 1060 px). Change both when you add a tool.
- Sync: `snapshot()` sends `star` and `unstar` with the ticks, and `canon()` covers all four lists. The answer is handled by the same rule as the ticks (the answer replaces the stars when nothing changed during the request, else merge and sync again). An answer with no star lists means empty lists. `merge()` in `lib/merge.js` is the one rule. "Stop sync" and "Delete the copy on the site" leave the stars in the browser.
- Share link: on `/starred/` the button "Copy a link to this list" copies `<origin>/starred/#list=<ids>` (book order, each id through `encodeURIComponent`). A link only shows a list: `sharedIds()` in `app.js` keeps ids that pass `okId` and match a row, and the page then reads "A list someone sent you". The link never changes the reader's stars by itself, like the sync link. Only the button "Add these to my stars" stars the rows (by `toggleStar`, so sync runs) and removes the `#list` part. Never write text from the link into the page.
- Test: `npm run check:pages` has one block marked `stars (begin)` to `stars (end)` in `scripts/checks/pages.mjs`.
