---
paths:
  - "src/config/corrections.json"
  - "scripts/apply-corrections.mjs"
  - "scripts/checks/corrections.mjs"
  - "scripts/lib/notice.mjs"
  - "scripts/fetch-upstream.mjs"
  - "package.json"
---

# Corrections

The site shows Mark's book with a list of small corrections: a misspelt word, a word typed twice, a missed or wrong word, and the address of a link that opens no place or the wrong practice. The owner chose this on 29 Dec 2026. About half of them (the doubled words, the misspellings and the links) are also open pull requests on Mark's repo. The text has no mark at a corrected place. The About page and the title page of each PDF and EPUB say that typos are corrected.

- The list is `src/config/corrections.json`. It holds no sentence and no context of the book: each record has a fingerprint of the place, the number of bytes to take out, and the letters to put in (40 bytes at most, or the new address of a link). For a fix of word order, the letters are two or three of his words in their new order. Never add the old words, a line of the book or a piece of context to it, and never add a record by hand. A private tool of the owner makes the whole file. This repo has no part of that tool.
- A correction is never made in `scripts/compile-book.mjs`, in a page or in a check. The one place is `scripts/apply-corrections.mjs`, which changes the fetched files in `.upstream/` before the compile step. So the pages, the search, the quote cards, the PDFs and the EPUBs all get the same text, and the checks compare the site with the corrected copy of his page.
- No correction changes an `id`. A section keeps its address.

## The list

```json
{ "v": 1, "base": "<the commit of the book that the list was made for>", "window": 32,
  "fixes": [ { "t": "misspelt", "f": "index.md",
               "md":   { "a": 1234567890, "h": "<24 hex>", "d": 1, "i": "" },
               "html": { "a": 987654321,  "h": "<24 hex>", "d": 1, "i": "" } } ] }
```

- `t` is the kind: `doubled`, `misspelt`, `missed` or `link`. `f` is the `.md` file of the place. The `html` side is always for `index.html`, Mark's built page.
- A side (`md` or `html`) names a place in the original bytes of its file, as git has them (`git -C .upstream show HEAD:<file>`):
  - `p` is a byte offset. It is not stored. `d` is the number of bytes to take out at `p`, and `i` is the UTF-8 text to put in there.
  - `before` is the bytes `[max(0, p - 32), p)`, `old` is the bytes `[p, p + d)`, and `after` is the bytes `[p + d, min(length, p + d + 32))`.
  - `a` is the 32-bit FNV-1a hash of `before`, as an unsigned number (start `0x811c9dc5`, for each byte: xor, then multiply by `0x01000193` modulo 2^32).
  - `h` is the first 24 hex characters of the SHA-256 of `before`, `old` and `after` joined.
  - `n` is the number of places in the file that must match. It is 1 when it is absent.
- A place matches a side when its `a` and its `h` are equal to the stored ones. Each offset of the file is a candidate, also an offset with less than 32 bytes before it.

## The rule of the apply step

1. Read each file in its original bytes from git, so that a second run gives the same result.
2. For each record, count the places that match the `md` side in the file `f`, and the places that match the `html` side in `index.html`.
3. A record is used only when both counts are equal to their `n`. Then each of its places is changed, in the `.md` file and in `index.html`. If one side does not match, the record is dropped on both sides. So his `.md` text and his page never get a different word.
4. Each place is found in the original bytes. The changes of one file are then made from the last place to the first.
5. If two used records touch the same bytes of one file, both are dropped.
6. A dropped record is no fault. It means that Mark changed the place or merged the correction. The step prints the counts and writes `src/generated/corrections.json` (`total`, `applied`, `dropped`, and the count for each kind). The build goes on.
7. `CORRECTIONS=0` gives the original files and a count of 0.

When Mark merges his pull requests, the records match nothing and drop out by themselves. To take every correction off the site, set `"fixes": []`.

## The check and the commands

- `npm run fetch` gets the book and then applies the list (`scripts/apply-corrections.mjs`). `UPSTREAM_DIR` names another checkout, `CORRECTIONS_FILE` another list and `CORRECTIONS_OUT` another counts file. The step writes `index.html` and each `.md` file of the book on every run, so a second run, or a run with `CORRECTIONS=0`, leaves no old correction behind.
- The counts file is `{ "total", "applied", "dropped", "doubled", "misspelt", "missed", "link", "typos" }`. The four kinds count the applied records of each kind. `typos` is the number of changed places in the `.md` files for the three kinds that are not `link`: one record can stand for the same slip in two places.
- "Touch the same bytes" (rule 5): the byte ranges of two places overlap, or two places start at the same byte.
- `npm run check:corrections` (`scripts/checks/corrections.mjs`) is the second opinion. It has its own matcher: change both when a rule changes. It also asks that `i` holds no `<` or `>`. The new letters of a link can be only `#`, letters, digits, `_` and `-` (a piece of an address inside the page): the apply step refuses another list, and the check does too.
- The title page of each PDF and EPUB says the number `typos` of the counts file (`scripts/lib/notice.mjs`), and `check:pdf` and `check:epub` expect the same sentence. No corrected typo, no sentence.
- The daily sync keeps the GitHub issue “Many corrections no longer match the book” while more than a tenth of the records drop (`scripts/sync-issue.mjs`). The site is right in that state: it shows Mark's own words at those places. The issue says that the list is old.
- The corrected address of a link can be another place than the site's own repair gave. One link of his had no `#`: the site sent it to the section, and the corrected address opens the line of the contents page, as his link beside it does.
