---
paths:
  - "src/pages/index.astro"
  - "src/layouts/Base.astro"
  - "src/styles/site.css"
  - "scripts/make-card.mjs"
  - "scripts/checks/pages.mjs"
---

# Home page

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them. These paragraphs were the last part of the section "Commands".

On the home page the header tools sit beside the title, and `.title h1` keeps a `padding-right` as wide as the tools (520 px, with the header link “PDFs & EPUBs”). If you add a tool, raise it: `check:pages` tests that the tools do not cover the title. The foot of the home page is one block with one rule. When "Continue reading" shows, the right column is tighter (less space around the link, in the tour list and between the lines of links, above 1060 px only): without that, the last line of links under the tour (Starred, Highlights, Random section) was under the edge of a 1409 by 749 window for each returning reader. Two more rules keep that line in the window, above 1060 px only: the title in "Continue reading" takes two lines at most (the longest title of the book takes five, and the end of a longer one is cut with “…”), and the links under the tour are 15 px, so the seven of them take three lines. The line of `/practices/` stands between the tour and those links (24 Dec 2026). It is one more line, so with "Continue reading" a tour row has 4 px of padding, and the gaps under "Continue reading" and above that line are 8 px. A new link there, or a longer label, can make a fourth line: `check:pages` tests the page with the longest title, a star and a highlight.

Above 1060 px the right column of the home page (`.begin`) is a panel: a shade of the page colour behind it (`--aside` in `src/styles/site.css`, written once for the light colours and in both dark blocks), with no border and no rule. The owner asked for it on 21 Dec 2026: without it the column read as more rows of the list of volumes, and the page was heavy to look at. Keep these points:

- The shade is not a hue, because green, amber, red and grey mean the state of a section. A new set of colours needs its own `--aside`.
- The right edge of the panel is in line with the top band. The column is 348 px with 16 px of padding at each side and a gap of 28 px, so the list of volumes keeps the width that it had with a column of 320 px and a gap of 56 px.
- In the panel "Continue reading" has the look of the tour below it: the label has the style of the `h2`, and the title and the time make one row, as a tour row does. The link is still one `a`, and the HTML is the same at each width: only the CSS changes.
- At 1060 px and below there is no panel, and "Continue reading" keeps its black rule and its small label.
- The panel is as tall as its own content (`align-self: start`). The picture for links (`scripts/make-card.mjs`) hides the column, so the panel does not change it.
- `check:pages` tests that the shade is near the page colour (a little darker on light, a little lighter on dark, for the Dark choice and for the dark setting of the computer), and tests the edge, the gap, the heading and the phone.

The home page list starts with row 0, “quick start guide” (`/start/`, all of Mark's text before his table of contents: his book list, and the reviews by other people). It is not a volume: it has no `data-vol`, no bar and no tick. “Reviews and takes by other people” (the owner's approved words, 20 Dec 2026) links to that list from the home page and from volume 1.

Home page bars: one full line is two hours of reading (`LINE` in `src/pages/index.astro`), so a long volume takes more lines. A section that crosses a line end has two pieces with one `data-id`, and the second piece has `data-part`. Count sections with `:not([data-part])`.
