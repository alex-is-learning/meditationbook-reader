---
paths:
  - "src/lib/folds.js"
  - "src/scripts/fold.js"
  - "src/styles/fold.css"
  - "scripts/checks/folds.mjs"
  - "scripts/checks/fold-page.mjs"
  - "src/pages/v/**"
  - "src/layouts/Base.astro"
  - "src/scripts/para.js"
  - "src/scripts/hl-page.js"
  - "src/scripts/app.js"
---

# Folds

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

On a section page a reader can fold the text below a heading. The owner asked for it on 29 Dec 2026: he wanted to skip the notes at the start of the meta protocol page, where Mark writes each heading as a bold paragraph, and he wanted such a line to act as a real heading does. In three sections Mark writes each heading as an italic paragraph, and those lines fold too. Each part is open until the reader folds it, so the site hides no word of Mark's by itself.

## What the build does

- `markFolds()` in `src/lib/folds.js` puts two attributes on each fold line: `data-fold` (its level) and `data-fk` (its key). It changes no character of Mark's text. One marker is for one page, as with the footnote marker.
- A fold line is one of these:
  - a real heading (`h2` to `h6`) that is a direct child of a `div.prose[data-book]`. Its level is the number of its tag.
  - a lead paragraph that is a direct child of a `div.prose[data-book]`. An all-bold one has level 7, below each real heading. An all-italic one has level 8, below each bold one.
  - the `h2[data-book]` of a part of a page (`section.sub`). Its level is 2.
- A lead paragraph is a `p` of 20 words at most where each character that is not white space and not a colon is inside a `strong` or a `b` (all-bold), or each such character is inside an `em` or an `i` (all-italic). A paragraph that is both is all-bold.
- A fold line has a letter or a digit. A heading that is only dashes is a rule between parts, and it is not a fold line.
- A speaker name is not a fold line. Mark also writes the name of a speaker in a dialogue as an all-bold paragraph, and a toggle on each turn of a talk is noise. The rules:
  - A section with the word “dialogue” in its title has no lead paragraph as a fold line.
  - A section where 40% or more of the lead paragraphs have the same text as another lead paragraph of that section has no lead paragraph as a fold line. The count takes each lead paragraph that is a direct child of a prose block of the page, with or without a letter in it.
  - A lead paragraph is a speaker name when its text, without a colon at its end, is 1 to 3 capital letters (also in round or square brackets: `S`, `PK`, `(L)`, `[A]`), is the word `Mark`, or holds a clock time (`11:55`).
  - A real heading in such a section still folds.
- The range of a fold line is each element after it in its parent, up to the next fold line that has its level or a higher one (a lower number). The range of the `h2` of a part is each element after it in its `section.sub`. A heading or a lead paragraph is a fold line only when its range has a letter or a digit. One with an empty range (the next element is a fold line of its level or a higher one, or it is the last element) has no attributes, ends no range, and is a part of the range of the fold line before it. So work the lines out from the last one of a block to the first.
- No fold line: on the page of the small practices (a section with more than 100 parts), in a list, a quote or a table, on the `h1`, and in a prose block that has bare text at its top level.
- The key is a short hash of the words of the line (`/^[0-9a-z]{8,13}(-\d+)?$/`). The second line with the same words on a page ends with `-2`. A key is on a page once. When Mark changes the words of a heading, its key changes and that fold is open again.
- If the output without the attributes is not the input, the section gets no fold lines and the build prints a `WARNING`. It does not fail the build: a fault in a fold must not stop the daily sync.

## What the page does

- The code is `src/scripts/fold.js` and `src/styles/fold.css`. The script puts a `button.fd` at the start of each fold line: `type="button"`, `data-hl-ui` (so a highlight and a paragraph key do not count it), `aria-expanded`, and `aria-label` with the words of its line. The button holds no text and no picture element, because Paragraph mode takes a unit with an `svg` as media. Its sign is CSS.
- A click on the button folds or opens the range of its line, and only a click changes what is stored. A folded line has the class `fd-shut`, and each element of each folded range has the class `fd-off` and no height on the screen. A range inside a folded range keeps its own state. A click with a mouse or a finger takes the focus off the button, so that Space scrolls the page after it.
- The site adds no word. A screen reader gets the words of the line and the state of the button.
- A reader's folds are in `localStorage` under `mfcstcm_fold_v1`: `{ "<section id>": { "<key>": "<key of the line that ends the range, or an empty string>" } }`. Only folded lines are in it. A section with no folded line has no entry, and with no entry the item is removed. The folds stay on the device: they do not go through the sync code.
- Before the first paint, the inline script in the `<head>` of `Base.astro` reads that item and writes a style element (`#fd-pre`) that hides the stored ranges of this section, so a page with a fold does not show its whole text first. It does not do so when Paragraph mode starts. `fold.js` removes that element when it has put the classes on the page. If `fold.js` is not there after 4 seconds, the inline script removes the element, so that no text stays hidden with no button to open it.
- A hidden element has `hidden="until-found"` where the browser knows it (the test is `'onbeforematch' in HTMLElement.prototype`), so the browser's own find-in-page looks in folded text. The browser then sends `beforematch`, and the script opens that fold. `site.css` hides each element that has the attribute `hidden` with `display: none !important`, so `fold.css` gives `.fd-off[hidden]` its display back and takes its height, its margin and its padding. This is only for the tags in `FINDABLE` of `fold.js`: a table or an inline element keeps its content on the screen with that attribute. Each other element, and each element in a browser without it, has only the class (`display: none`).
- These open a fold for this view of the page only: a `#` part in the address at load, a `hashchange`, a click on a link with a `#` address in the page that no script cancelled (a click on a footnote mark with a mouse is one, and a tap on it is not: the tap only shows the card), a link to a highlight and a shared passage (`hl-page.js` calls `reveal()` before it scrolls), `beforematch`, and Esc from Paragraph mode on a chunk in a folded range. The stored item does not change, so a reload folds the part again: a fold is the reader's own choice, and a search for a word must not undo it. A click on the button of such a line folds it again.
- The site's own search (`/`) opens a section at its top. When a reader opens a hit in the text of a section (`a[data-text]`, not a hit in a title), `app.js` puts the words of the search in `sessionStorage` under `mfcstcm_found_v1` (`{ at, q }`: the address of the page and the words). `fold.js` reads the item once and removes it. On the page with that address, each folded range that holds the start of a word of the search (3 letters or more, the first 70% of the word and 4 letters at least, as the search of `app.js` takes it) is open for this view.
- Paragraph mode ignores folds. Its hard rule is that a reader misses no part of a section, and a reader in the mode sees one chunk and no sign of a folded part. While `<html>` has the class `pm`, no element has `fd-off` or `hidden`, and the buttons do not show. `para.js` calls `window.mfFold?.sync()` after it adds the class and `window.mfFold?.sync(target)` after it removes it. The stored folds do not change, and they are on the page again when the mode ends. The mode starts at the text that the reader sees: an element with `hidden="until-found"` keeps a place in the layout and its contents report positions there, so `para.js` asks `window.mfFold?.hides(el)` and does not take a unit of a folded part as the one on the screen.
- A print shows each part (`beforeprint` and `afterprint`).
- `window.mfFold` (`closed()`, `set(key, shut)`, `reveal(node)`, `hides(el)`, `sync(target)`) is for `para.js`, `hl-page.js` and the checks. `hides(el)` says if the element is in a part that is folded on the screen now. `closed()` gives the keys of the lines that are folded on the screen now. `reveal(node)` opens, for this view, each fold that hides the node and says if it opened one.
- With no script, a page has no button and each part is open.
- The PDFs and the EPUBs come from Mark's own page, so they have no folds.

## Checks

- `npm run check:folds` reads the built pages and works the rule out again from the HTML. It must not import from `src/lib/folds.js`. `--list` prints each fold line with its section, its level and the words in its range: read that list after each change to the rule. Part of `npm run check`.
- `npm run check:folds:page` is the journey in Chrome at 1409 px and at 390 px. Run it after each change to `src/scripts/fold.js` or `src/styles/fold.css`.
- `check:para` proves that Paragraph mode loses no text with the buttons in the page.
