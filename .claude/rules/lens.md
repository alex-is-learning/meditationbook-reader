---
paths:
  - "src/scripts/app.js"
  - "src/pages/index.astro"
  - "src/pages/v/**"
  - "scripts/checks/pages.mjs"
---

# Lens

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

The home page and each volume page have the same four buttons: All, Guided tour, No drafts or stubs, Unread (`data-lens` = `all`, `tour`, `done`, `unread`). The owner asked for the same ones on both (20 Dec 2026).

- On the home page a lens fades the other bars (`data-lens-now` on `.front`, CSS). On a volume page it hides the other rows (`LENS_OUT` and `filterRows()` in `src/scripts/app.js`), then each group with no row left, then the link to that group in `.jumps`.
- The choice is one for the tab: `sessionStorage` `mfcstcm_lens_v1`. `lensNow()` puts it on the page after a load and after Back. A new tab starts with All. It is not in `localStorage`, so a reader who comes back another day does not find rows missing.
- A volume page shows the lens buttons when it has more than 1 section, and the length buttons when it has more than 12. A page with no `.filters` block hides no row, so `/tour/` and `/starred/` do not change.
- Keep the words of the four buttons the same on both pages. `check:pages` compares them (block `lens on a volume page`).
