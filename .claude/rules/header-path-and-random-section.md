---
paths:
  - "src/layouts/Base.astro"
  - "src/components/Die.astro"
  - "src/pages/random.astro"
  - "src/config/volumes.json"
  - "src/lib/book.js"
  - "src/scripts/app.js"
  - "src/styles/site.css"
  - "scripts/checks/pages.mjs"
---

# Header path and random section

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

The owner asked for both on 20 Dec 2026, because the header was full.

- The path at the left of the header starts with “Home”, not with the name of the book. A volume shows as its number and one word (`short` in `src/config/volumes.json`), and the whole title is its label: the site's own tooltip (`data-tip`, see the die below), not a `title` attribute, which a browser shows only after 1 to 2 seconds and never on a touch screen. A word that is the whole title has no label (“4 practice”). “Home” has the name of the book as its label. The text of each path link is in a `span`, and the `span` cuts a long word with “…”: the link itself must not have `overflow: hidden`, or it cuts its own label off. Each word is a word of Mark's own title, so no volume gets a new name. `crumbOf()` in `src/lib/book.js` shows the whole title again if Mark changes a title and the word is gone from it. `check:pages` tests each word against the title on the home page.
- The die (`src/components/Die.astro`, a drawn shape, so no font can lack it) opens `/random/`. Each page but the home page has it in the header (`data-random`). The home page has it as “Random section” in the list under the tour (`.roll`): the home header has no room for one more tool, because with a star and a highlight the title then takes two lines at 1409 px and volume 9 leaves the screen. `check:pages` tests that case. The die opens `/random/` (`src/pages/random.astro`). That page holds the address of each section that is not a stub or a placeholder, and a script in its `<head>` sends the browser to one of them, never to the page that the reader came from. Each section has the same chance. It uses `location.replace`, so Back goes to the page before the die. The page is a real address so that a reader can open it in a new tab or keep it as a bookmark. With no JavaScript it shows a link to the contents.
- The `r` key does the same on each page but `/highlights/`, where `r` already opens a random highlight.
- Below 700 px the search box has a close button (“×”, the one of the progress box) beside the field. The box covers most of a phone screen there, and the “×” inside the field only clears the word. The button is last in the box in the HTML, so the field still gets the focus when the box opens. A tap outside the box closes it at each width, as before.
- The label of the die (“Random section (r)”) is the site's own tooltip, `data-tip` on the link with the `[data-tip]` rules in `src/styles/site.css`. It is not a `title` attribute: a browser shows a `title` only after 1 to 2 seconds, and the owner found that too slow to discover (20 Dec 2026). The label shows 0.15 seconds after the mouse arrives, and at once on keyboard focus. Do not add a `title` to an element with `data-tip`, or the browser shows a second label later. The path words, the header link to the starred list (“Starred”), the header link to the highlights (“Highlights”) and “Aa” (“Text and colours”, the name of its box) have the same kind of label (the owner's decision, 21 Dec 2026): after a first star and a first highlight the header had two icons that did not say what they were. A label under a path word starts at the left edge of the word and can take two lines. A label with `data-tip-end` ends at the right edge of its tool, so that a label at the end of the header does not leave the window and make a sideways scroll: a hidden label still has a box. `check:pages` tests the die and these labels in the block `glossary hover`, because that block has the Chrome with a mouse.
- Below 700 px the header has no die, so that the word of the volume stays whole on a phone. So the end panel of each section page has the link “Random section” with the die (`.end .roll`), after Next and Previous, at each width. The owner asked for it on 28 Dec 2026: on a phone he had to go to the home page for a random section. The link has no key letter, because in the one-practice view `r` is a random practice. It is 44 px high or more for a finger. Under the thumb (see "Paragraph mode") the end panel has the room of the bar at its foot, so the bar covers none of its rows. `check:pages` tests the link on each section page and with a tap at 390 px.
- `check:pages` skips `/random/` in its page-by-page loop, because the page sends the browser on at once. The block `header: Home, one word for each volume, the random section` tests it.
