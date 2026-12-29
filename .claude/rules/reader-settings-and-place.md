---
paths:
  - "src/layouts/Base.astro"
  - "src/scripts/app.js"
  - "src/styles/site.css"
---

# Reader settings and place

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

- The "Aa" box in the header sets Colours (Auto, Light, Dark), Size, Font, Width and Glossary hints (On, Off: see "Glossary hover cards"). The Width row is hidden on a narrow screen, where the text is as wide as the screen. The choice is in `localStorage` under `mfcstcm_look_v1`, for this device only. It is not in the sync record, and `lib/` and `api/` do not know it.
- Colours go on `<html>` as `data-theme` (only for Light and Dark). Size, font and width go on it as `data-size`, `data-font` and `data-width`, and they change `.prose` and `.page` only, so the home page keeps its one-screen layout. Sizes are factors of the prose size (`--r`), so a section keeps its place when the size changes.
- A small inline script in the `<head>` of `Base.astro` reads the key and sets those attributes before the first paint, so a forced theme does not flash. It also sets both `theme-color` metas for a forced theme.
- The dark colours are written twice in `site.css`: once for `:root[data-theme=dark]` and once for `prefers-color-scheme: dark` with `:root:not([data-theme=light])`. Change both together. The CSS function `light-dark()` is not used, because older iPhones lack it.
- A section page writes the reader's place to `mfcstcm_place_v1` as `{ id, at, time }`, where `at` is the scroll position as a fraction from 0 to 1. This device only. The home page "Continue reading" link takes the last section opened, or the next unread one if that is ticked, or the next unread after the newest tick when there is no place. The link sets a `sessionStorage` flag, and the section page then scrolls to the fraction. It does not do this when the address has a `#` part.
