---
paths:
  - "src/config/features.json"
  - "src/lib/features.js"
  - "src/pages/features.astro"
  - "src/styles/features.css"
  - "src/scripts/try.js"
  - "scripts/checks/features.mjs"
  - "scripts/checks/features-page.mjs"
  - "src/layouts/Base.astro"
  - "src/pages/about.astro"
---

# Features page

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

`/features/` shows each feature of the site with a name, one sentence and a link “Try it” that opens the feature on a real page. The owner asked for it on 29 Dec 2026: a reader (for example Mark) gets a high-level view of the site and sees each thing in action.

- The page is the site's own. It does not carry the owner's name, it holds no text of the book and no picture of a page of the book, it keeps `noindex`, and it is not in the search index. The foot of each page links to it (`a[data-feats]`). The About page has one line with a link to it under the list (`[data-about-feats]`): that line is the site's own, as the line about highlights is.
- `src/config/features.json` is the only list: the title, the line under it, the label of a link, and five groups (`find`, `read`, `keep`, `take`, `not`). A feature has `id`, `glyph`, `name`, `line`, and optionally `href` or `pick`, `do`, `wide`, `needs`. A group can have its own label `try`: the last group has “See for yourself”, because “Try it” has no sense for a thing that the site does not do. The owner reads each new sentence before it goes live. Keep each line true when a feature changes: a change to a feature of another topic file can make a sentence here false.
- No address of a section is in that file. `href` is a fixed page of the site. `pick` is a rule in `src/lib/features.js`, and the build finds the section for it in the book of that day: the first section in the order of Mark's guided tour that has the thing, then each other section in book order. So a change of Mark's cannot leave a link with nothing to show. The rules: `long` (a normal section page of 400 words or more, with a paragraph of 12 words or more), `folds` (3 fold lines or more), `footnote` (a footnote mark, and the address ends in `#fnr-1`), `glossary` (3 glossary marks or more), `preview` (2 links with a preview or more), `small` (the page of small practices), `volume` (the first volume page). A rule that finds no section gives no link, and the card stays.
- `needs` is `pdfs` or `epubs`: the card shows only in a build that has them, as the PDF links of the other pages do.
- `do` puts `?try=<name>` in the address, before a `#` part. `src/scripts/try.js` (the last script of `Base.astro`) reads the name on each page, takes it out of the address at once (so a reload or a copied address does not start it again), and starts one control the way a reader's own click does. `search`, `progress` and `look` click the header button of that box. `tour` clicks the lens button “Guided tour”. `para` clicks the button of Paragraph mode when the mode is off. `select` selects the first sentence of the first paragraph of 12 words or more, and the bar of highlights then shows by itself. `quote` opens the maker of quote cards on that sentence. A name that the script does not know does nothing, and so does a name on a page without its control. A new name needs a line in `DO` of `src/lib/features.js`, a way in `try.js` and a line in `check:features:page`.
- A link never changes a reader's data: no name makes a tick, a star, a highlight or a sync code. `tour` and `para` set the choice of the tab, as the reader's own click does. Keep this rule for each new name.
- `wide: true` is for a feature that needs a wide screen with no touch (Paragraph mode on a section page, the keys). The card stays, and its link does not show at 899 px and below or on a touch screen, the rule of `para.js`. The card of the keys does not show at all on a touch screen (`pointer: coarse`), where the site shows no key hint.
- The look. On a screen of 1100 px or more the four groups stand side by side as four filled columns, so one screen shows the whole map, and the group “What it doesn’t do” is a row below them. Below 1100 px each group is a filled area with its cards. The hues of the first three groups are the colours of the highlights (blue, violet, pink), the fourth has the shade `--aside`, and the last has none: green, amber, red and grey mean the state of a section, so they are not the colour of a group. A link in a group with no hue has the colour of the text, because a blue link there reads as a part of the first group. A glyph is the look of the real control where it has one (a key, the squares of a state or of a highlight, the die, the fold sign). A key glyph is a `span.feat-key` and not a `kbd`, because the site hides each `kbd` on a touch screen. Three layouts were compared as pictures on 29 Dec 2026 (cards in a grid, a ledger of rows, four columns).
- Checks: `npm run check:features` (part of `npm run check`) and `npm run check:features:page` (in the list of `npm run check:chrome`). The first one has its own table of proofs, one line for each feature id, so a new feature fails until the table has its line.
