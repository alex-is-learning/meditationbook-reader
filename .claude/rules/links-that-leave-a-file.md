---
paths:
  - "scripts/make-pdfs.mjs"
  - "scripts/make-epubs.mjs"
  - "scripts/checks/pdf.mjs"
  - "scripts/checks/epub.mjs"
---

# Links that leave a file

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

A PDF or an EPUB of one volume holds a part of Mark's page, so some of his links point at an id that is not in the file. The owner asked on 22 Dec 2026 that such a link says so, in few words. One rule covers the PDFs and the EPUBs. For a link with the target id T:

1. T is in the file: the link stays.
2. T is a line of one of his lists, and that line is for a heading of this file that has a line on the contents page of the file: the link opens that line of the contents page. A line of a list is an `a` of his page with an id of its own and a link to another id: a line of his table of contents, or a name in his list of the small practices. So “Go up to this section's line in the Full Table of Contents”, which is under each of his headings, works in each file with a contents page, and in the file of appendix 2 the link under each small practice opens the list of that file.
3. T is another id of his page: the link opens the original (`https://meditationbook.page/#id`), and a small mark after it names the file that holds T: “→ front matter”, “→ vol. 4”, “→ appendix 2”. The name of an appendix is the first words of its own title. If a title does not start with “appendix” and a number, the mark is “→ vol. 9, part N”.
4. T is not an id of his page (his own text has 24 such links, and the list of corrections gives each one its right address, so a build with the list has none): the link opens the original, with no mark.

- The whole-book EPUB has only cases 1 and 4.
- His page has 14 ids twice. A browser goes to the first one, so an id counts at its first place: for “T is in the file”, for the name in a mark, and for “T is a line of a list” (only the first element with an id can be that line).
- He wrote about 30 links to a place in his own page as a full address (`https://meditationbook.page/#148a`). The build reads each as a `#` link before the rule runs. Without that, the whole-book EPUB sent a reader to the web for a section that the file holds (a reviewer found 28).
- His link `185h` has no `#` and no scheme. It becomes `https://meditationbook.page/185h`, as in a browser on his page. Without that, a PDF held the address of the machine that made it.
- In a PDF the mark is an empty `span.pdf-out` with `data-out`, and CSS writes the arrow and the name, so the text of a slice stays his text. In an EPUB the mark is real text in `span.out` with the attribute `data-site`, because some e-readers do not show text that CSS writes. `check:epub` removes each `[data-site]` element before it compares words, so each element that the site adds inside the text of an EPUB must have it.
- The look of the mark: 0.82 of the text size, dark grey, never cut from its link at a line end. The owner's tablet shows grey as dots, so a smaller or lighter mark is hard to read there. Four other looks were compared on 22 Dec 2026 (smaller and lighter, raised, small capitals, a thin box): small capitals show the digit 1 as “I”, and a box is heavy in a list of 900 lines.
- The file of the front matter has a mark on each of the 364 lines of his table of contents, and the file of appendix 1 on each of its 942 names. That is on purpose: one rule, and the mark there says which file to open.
- `markOut()` in `scripts/make-pdfs.mjs` and the same rule in `scripts/make-epubs.mjs` do it. `check:pdf` and `check:epub` work the rule out again from his page, `volumes.json` and `book.json`.
