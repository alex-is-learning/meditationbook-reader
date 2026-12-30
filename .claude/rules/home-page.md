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

On the home page the header tools sit beside the title, and `.title h1` keeps a `padding-right` as wide as the tools (520 px, with the header link “PDFs & EPUBs”). If you add a tool, raise it: `check:pages` tests that the tools do not cover the title.

Under the tour the right column has three rows of doors (`ul.doors` in `index.astro`) and one line of news (`p.changes`). The owner picked this on 30 Dec 2026 from three sketches. Before it the column held 17 links of four kinds (18 with "Continue reading"), 12 of them under the tour (a link with the look of a heading and its die, a cloud of seven links, a list of three changes), and he found it hard to read. Keep these points:

- A row of doors has the shape of a tour row: a name at the left and room for a small grey note at the right, with a thin rule under it. The third row has no note, as in the sketch that the owner picked. The rows are the practice page (`li.pp`), “Full table of contents” and “Reviews and takes by other people”. A die is at the right end of the row of its own list, where a tour row has its time: “Random practice” with the practice page, and “Random section” with the table of contents. A new door is a new row, not a link in a line.
- The line of news is the link “Mark’s latest changes” to his list of changes on GitHub, with the date of the newest one. It does not show at 1060 px and below.
- One door has one place on a screen. Above 700 px the header has the links to the PDFs, the stars and the highlights, and the foot has the glossary, so the column has none of the four. At 700 px and below the header hides the three, so the home page shows them in one line under the rows (`p.also`). The two rules in `site.css` have the same width, and `check:pages` tests 700 px and 701 px. The header shows the link to the stars or to the highlights only to a reader who has one. So above 700 px a reader with no star and no highlight has no link to `/starred/` or to `/highlights/` on the home page, and reaches both from the Features page. The owner saw this and chose to leave it so (30 Dec 2026): do not add a row for it.
- A die link is 18 px high, so padding with the same negative margin makes its touch area 32 px high (in `site.css`). The area stays inside its own row, and the text does not move.
- A row has 7 px of padding. With it the whole column ends 3 px above the edge of a 1409 by 749 window for a new reader. No check tests that, because a longer tour question is no fault.
- When "Continue reading" shows, the column is tighter, above 1060 px only: a row has 4 px of padding, and the gaps under "Continue reading", above the rows of doors and above the line of news are 8 px. The title in "Continue reading" takes two lines at most (the longest title of the book takes five, and the end of a longer one is cut with “…”). So the three rows of doors are in a 1409 by 749 window for each returning reader, and `check:pages` tests the page with the longest title, a star and a highlight. The line of news is under the edge of that window when the title takes two lines. A fourth row of doors can put the last row under the edge.

The foot of each page is one block with one rule at its top (`footer.notice` in `Base.astro`): the donation line (not on the home page, which has it under the title), a row of links (`p.more`: “About this site”, “Features”, “Glossary”, and then the credit on the home page or “Suggest features here.” on each other page: at the right end of the row when the two fit in one line, and under the links when they do not), then the notice in smaller type (`p.fine`). Before 30 Dec 2026 the foot was two paragraphs of the same weight with the links inside sentences, and the owner read it as two footers. `check:pages` tests the order, the one rule, the words of the notice and the smaller type. No word of the notice, the credit or the donation line changed.

Above 1060 px the right column of the home page (`.begin`) is a panel: a shade of the page colour behind it (`--aside` in `src/styles/site.css`, written once for the light colours and in both dark blocks), with no border and no rule. The owner asked for it on 21 Dec 2026: without it the column read as more rows of the list of volumes, and the page was heavy to look at. Keep these points:

- The shade is not a hue, because green, amber, red and grey mean the state of a section. A new set of colours needs its own `--aside`.
- The right edge of the panel is in line with the top band. The column is 348 px with 16 px of padding at each side and a gap of 28 px, so the list of volumes keeps the width that it had with a column of 320 px and a gap of 56 px.
- In the panel "Continue reading" has the look of the tour below it: the label has the style of the `h2`, and the title and the time make one row, as a tour row does. The link is still one `a`, and the HTML is the same at each width: only the CSS changes.
- At 1060 px and below there is no panel, and "Continue reading" keeps its black rule and its small label.
- The panel is as tall as its own content (`align-self: start`). The picture for links (`scripts/make-card.mjs`) hides the column, so the panel does not change it.
- `check:pages` tests that the shade is near the page colour (a little darker on light, a little lighter on dark, for the Dark choice and for the dark setting of the computer), and tests the edge, the gap, the heading and the phone.

The home page list starts with row 0, “quick start guide” (`/start/`, all of Mark's text before his table of contents: his book list, and the reviews by other people). It is not a volume: it has no `data-vol`, no bar and no tick. “Reviews and takes by other people” (the owner's approved words, 20 Dec 2026) links to that list from the home page and from volume 1.

Home page bars: one full line is two hours of reading (`LINE` in `src/pages/index.astro`), so a long volume takes more lines. A section that crosses a line end has two pieces with one `data-id`, and the second piece has `data-part`. Count sections with `:not([data-part])`.
