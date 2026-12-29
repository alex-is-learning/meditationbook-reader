---
paths:
  - "scripts/make-epubs.mjs"
  - "scripts/lib/zip.mjs"
  - "scripts/make-zip.mjs"
  - "src/lib/epubs.js"
  - "scripts/checks/epub.mjs"
  - "src/pages/pdf/index.astro"
  - "vercel.json"
  - "scripts/make-pdfs.mjs"
  - "scripts/lib/notice.mjs"
---

# EPUBs

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

A reader on X asked for EPUBs on 22 Dec 2026. `/pdf/` has a fourth column, “EPUB”, with one file for each row, a first row “The whole book” (an EPUB only: all nine volumes and the front matter, about 2 MB), and a “Download all” zip. A volume page, the tour page and an appendix page of volume 9 link to their EPUB after the PDF link. The header link reads “PDFs & EPUBs”, and the page title “PDFs and EPUBs”.

- `scripts/make-epubs.mjs` runs after the PDF step and before the zips (`npm run pdf`). Its input is `src/generated/epub-parts.json`, which `scripts/make-pdfs.mjs` writes: the top-level nodes of his page with his own links, the node ranges of each file, the lines of each contents page, and the data for the rule of "Links that leave a file". So an EPUB has the same cut as its PDF. A build with no PDFs has no EPUBs.
- Output: `public/epub/*.epub` (26 files, git-ignored), `src/generated/epubs.json` (`src/lib/epubs.js` reads it) and `public/epub/meditationbook-epubs.zip`. File names are the PDF names with `.epub`, and `meditationbook-whole-book.epub`. Counter names: `epub-book`, `epub-tour`, `epub-<volume>`, `epub-<volume>-<part>`, `epub-all`.
- Each file is EPUB 3 with an `toc.ncx` for older readers: a cover picture (drawn by Chrome, words only), the title page (the words of `scripts/lib/notice.mjs`, with “this EPUB”), a contents page that is also the navigation of the e-reader (the same lines as the contents page of the PDF; the whole book lists its sections only), then the text in chapter files. A chapter file starts only where a section or a volume starts, and a long one is cut again before a heading, because an e-reader is slow with one large file.
- There is one layout: an e-reader sets the font, the size and the margins. The site sets no font and no colour for the text. A long address breaks at the edge of the page (`overflow-wrap`, as on his own page): without it 19 chapters of the whole book were wider than a 480 px page.
- The cover is a picture of words: the name of the book, the line under it, the line of the file (“Volume 4 of 9”), for a volume or an appendix its own title, and at the foot “Unofficial copy” and the name of the site. The title of an appendix is there because 14 covers with only “Volume 9 of 9, part N of 14” look the same in the library of an e-reader.
- An EPUB has `noindex` (`vercel.json`, as the PDFs), and `/epub/` sends a visitor to `/pdf/`.
- Mark's text has no pictures and no tables now. If he adds a picture, the EPUB step must put the file in the EPUB: `check:epub` and EPUBCheck then fail until it does.
- EPUBCheck (`epubcheck`, a Java program by the W3C) proves that each file follows the EPUB rules. The two GitHub workflows install it. `check:epub` runs without it and then says that this proof did not run.
- The About page has a line about the PDFs and a sentence about the counter of PDF downloads. Both are the owner's approved words, so they do not name the EPUBs until he changes them.
