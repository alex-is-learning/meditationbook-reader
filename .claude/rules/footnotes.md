---
paths:
  - "src/lib/footnotes.js"
  - "src/scripts/fn.js"
  - "src/styles/fn.css"
  - "scripts/checks/footnotes.mjs"
  - "scripts/checks/fn-page.mjs"
  - "src/layouts/Base.astro"
  - "src/scripts/para.js"
---

# Footnotes

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

Mark writes a footnote by hand: a mark after a word (`involution*`, `the better**`, `[*]`, `[7]`) and, later in the same section, a line that starts with the same mark. The site makes both marks links, and a card shows the line. The owner asked for it on 28 Dec 2026: “make asterisk footnotes (and maybe others?) clickable / hoverable (mobile too)”.

- The build makes the links. `footnoteMarker()` in `src/lib/footnotes.js` puts `<a class="fn" id="fnr-N" href="#fn-N" data-fn="N">` around a mark in the text and `<a class="fn-back" id="fn-N" href="#fnr-N" data-fn="N">` around the mark at the start of its footnote line. N counts from 1 on each page. A second mark for the same line has the id `fnr-N-2`. A link holds only the mark, so no character of Mark's changes.
- One marker is for one page. Each call takes the HTML strings of one section, and a mark finds its line only among them. On a section page the section and its parts are one call. On the page of the small practices each practice is its own call, and so is each intro on a volume page and each part of `/start/`. The footnote marker runs before the glossary marker.
- If the output without the links is not the input, the section gets no links and the build prints a `WARNING`. It does not fail the build: a fault in a footnote link must not stop the daily sync.
- A footnote line starts at the start of a block or after a `<br>`. It starts with 1 to 6 asterisks, the same in brackets (`(*)`, `[*]`, `(*as long as…`), or a number in square brackets, and a word comes after the mark. A line that is only `*` or `***` is Mark's rule between two parts, not a footnote line.
- A mark in the text is one of these, and it ends its word (a space, the end of the line or punctuation comes after it):
  - asterisks right after a word or a closing quote: `involution*`, `"tuned up"***`
  - asterisks before a closing bracket: `[but see **]`, `wrong.*]`, and `[*]` or `(*)` after some text
  - two asterisks or more after a space: `a word ** [Last accessed`
  - a number in square brackets that does not start its line
- These are not marks: one asterisk between two spaces (`stuck * inside * of`), the second asterisk of `*how*`, and an asterisk before a letter or a hyphen (`***deliberation`, `"*-ing away from"`).
- An asterisk mark takes the first later line with the same number of asterisks under the same heading. With no such line the mark stays plain text. The heading rule is there because a later line that starts with `*` is often something else (a correction in a chat, a line in brackets): without it, a quote that appendix 5 repeats got the line of another heading.
- A numbered mark takes the first later line with its number. Two lines can have one number (the neuroscience section has `[1]` right under a paragraph and `[1]` in the list at the end): then the line under the paragraph takes only a mark in the three lines before it (`NEAR`). With no later line, a numbered mark takes the last line before it.
- A footnote line that uses its own mark again (`* = empty* and impermanent*`) does not point at itself. Its other marks do point at their lines, so a footnote can hold a footnote.
- No link in a heading, in a link, in `code` or `pre`, and none for bare text at the top of a prose block (Paragraph mode takes each element there as one unit).
- Known limits. A mark in the title of a section has no link, because the title is inside an `a` (the section “an esoteric doctrine” has one). A note that Mark writes in the same line as its mark (after `// ...*, **`) has no link. A line that starts with two numbers (`[1], [2]`) is the footnote line of its first number only. 33 marks had no footnote line in the book on 28 Dec 2026 (27 asterisk marks, 6 numbers), and they stay plain text.
- The card is `#fn-card` in `Base.astro`, with `src/scripts/fn.js` and `src/styles/fn.css`. It is apart from the preview card of `app.js`: that card shows data, and this one shows a copy of a part of the page.
  - A mouse over a mark shows the card. A click goes to the line (the address gets `#fn-N`), and a click on the mark of the line goes back (`#fnr-N`). The line that a click went to has an amber flash (`.fn-at`). No card on hover while a mouse button is down or while text is selected, so that the bar for a highlight stays usable. Only the mark of the open card keeps the card open: a mouse that goes across another mark and away leaves no card.
  - Keyboard focus on a mark shows the card, Enter goes to the line, and Esc closes the card. The Esc listener is in the capture phase and stops the key, so Esc closes only the card and Paragraph mode stays on.
  - A finger has no hover: a tap shows the card and does not move the page, a tap on the same mark or outside the card closes it. On the card, the mark of the line is the link to the line in the text. The close for a tap outside is on `pointerdown`, because Safari on an iPhone sends no click for a tap on plain text.
  - The card holds a copy of the line: the nodes from the start of the line to the next `<br>` or the end of the block. When the line is the last one of its block, ends with a colon, and a list comes next (`* Restatements:`), the card holds that list too. The copy has no ids, no glossary marks, no highlights and no classes of Paragraph mode.
  - A mark inside the card changes the words of the card to that other line. The card stays where it is.
  - The card is as wide as its line, 380 px at most. It goes under its mark, or above it when there is more room, and scrolls inside when the line is long. Under the thumb (see "Paragraph mode") it stays above the bar at the foot. A scroll of the page closes it, and so does a new window width. A new height only moves it, because a phone changes its height when its address bar hides.
- The click listener of `fn.js` is in the capture phase, and `para.js` leaves a click alone that is already cancelled. Without these two, a tap on a mark in Paragraph mode also moved the page.
- The look: a mark is blue (`--link`), the colour of each link in the text that is not a section of the book, with no underline. On hover and while its card is open it has a pale blue ground. Three other looks were compared on 28 Dec 2026: an ink mark on a grey chip and a blue mark on a blue chip (a chip puts a gap between the mark and the comma after it, and five chips in one sentence are heavy), and an ink mark with a dotted line (that is the look of a glossary word, and it is hard to see under an asterisk). The hues of a section's state are not used.
- Under `(pointer: coarse)` a mark has a larger touch area (`::after`, 12 px above and below, 7 px at each side). The text does not move. Two marks side by side (`[1],[2]`) share a part of that area: `hit()` in `fn.js` gives the tap to the mark whose text is nearer to the finger.
- The site adds no word. The card holds only Mark's line. A new word on the card needs the owner's read first.
- The PDFs and the EPUBs come from Mark's own page, so they have no footnote links.
- Checks: `npm run check:footnotes` and `npm run check:footnotes:page` (see "Commands"). The first one must not import from `src/lib/footnotes.js`. `check:para` proves that Paragraph mode loses no text with the links.
