# BAKE — run 20, footnote marks (2026-12-28)
Goal: a footnote mark in the book text (`*`, `**`, `***`, `[*]`, `[7]`) is a link to its footnote line. A mouse over it, a tap on it or keyboard focus shows the line on a card. A click goes to the line, and the mark of the line goes back. The owner asked: “make asterisk footnotes (and maybe others?) clickable / hoverable (mobile too)”.
Budget: 2.5 hours, started 2026-12-27T23:50:00Z
Lead: Fable 5.2; workers: Sonnet (the checks), a fresh Sonnet reviewer
This record is apart from the main `BAKE.md` because run 18 has that file open in another session. Run 19 (glossary cards on a tap) has `run-19/BAKE.md` on its own branch.
Your call: a mark gets a link only when a footnote line with the same mark is in its own section, so a mark with no line stays plain text. Numbered notes go in too. The site adds no word. The PDFs and the EPUBs do not change. A mark in a heading gets no link.
Don't touch: Mark's words, the About page, the block “preview card” of `app.js` and the `.gl` rules (run 19), the main `BAKE.md` (run 18).

## Rubric
- [x] Each footnote mark that is a link points at a footnote line on its own page with the same mark, each such line links back to a mark, and no id is there twice (mechanical: `npm run check:footnotes` on the built pages, with the list of all pairs as its output)
- [x] No word of Mark's changes, and the older checks pass: text, links, notice, altered, glossary, pdf, epub, pages, para, highlights, sync and the self-test (mechanical: the commands on a server, or `checks.yml` says `RESULT: success`)
- [x] In Chrome at 1409 px with a mouse: the card shows the words of the footnote line on hover, a click goes to the line, and the mark of the line goes back. At 390 px with touch: a tap shows the card inside the window with no sideways scroll, and a tap outside closes it (mechanical: the Chrome journey of `check:footnotes` on a server)
- [x] Paragraph mode still shows each word, and a click on a mark there goes to the chunk of the footnote line (mechanical: `check:para`, and one step of the Chrome journey)
- [x] The live site passes the same journey from a fresh reviewer's own script (mechanical: the reviewer's run against the live address)
- [x] No pair in the list is wrong: a fresh reader of the list finds no mark that points at a line that is not its footnote (judgement: a fresh reviewer with the list and the pages)
- [x] The look of a mark is one of three or four compared looks, it reads as a thing to tap on a phone, and it uses no hue of a section's state (judgement: the pictures of the looks, the pick and the reason in Decisions)

## Tasks
| Task | Owner | Owned files | Acceptance check | Status |
|---|---|---|---|---|
| The marker, the card, the styles, the three pages | lead | `src/lib/footnotes.js`, `src/scripts/fn.js`, `src/styles/fn.css`, the pages, `Base.astro` | a build on a server, the pair list | built on the server: 98 footnote lines and 112 marks on 38 pages |
| The checks | Sonnet worker | `scripts/checks/footnotes.mjs`, `scripts/checks/fn-page.mjs`, `package.json` | both pass on a server, and fail on a broken copy | done: both pass on the server (38 pages, 98 lines, 112 marks, and 69 steps in Chrome), and each of five broken copies failed |
| The looks of a mark | lead | pictures on a server | 3 or 4 looks at 1409 px and 390 px, light and dark | done: four looks, look A picked |
| Review | fresh Sonnet reviewer | none | each rubric line with evidence | two rounds done: six lines pass, and the live line waits for the deploy |

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Which marks | Asterisks (1 to 6, also `[*]` and `(*)`) and numbers in square brackets | Take a form out of `marksOf()` in `src/lib/footnotes.js` |
| A mark with no footnote line | Plain text, no link | None needed |
| An asterisk and a heading | An asterisk finds its line only under its own heading. Without this rule, appendix 5 tied a mark to a line under a later heading that starts with `(*` | Remove the test of `under` in `footnoteMarker()` |
| Two notes with one number | The note right under its paragraph takes only a number in the three lines before it, and the list at the end takes the others. The neuroscience section has `[1]` twice | `NEAR` in `footnoteMarker()` |
| An element for the mark | An `a` with an `href`, so that the link works with no script and with the keyboard | Change the two templates in `footnoteMarker()` and the pattern `added` |
| Own card | A second element `#fn-card` with its own script, because run 19 changes the preview card at the same time | Fold `fn.js` into the preview card of `app.js` later |
| Touch | A tap shows the card and does not go to the line. On the card, the mark of the line is the link to the line | The click listener in `src/scripts/fn.js` |
| The look of a mark | Look A of four: a blue mark (`--link`) with no underline, and a pale blue ground on hover and while its card is open. Blue is already the colour of each link in the text that is not a section. Not picked: B, an ink mark on a grey chip, and D, a blue mark on a blue chip (a chip puts a gap between the mark and the comma after it, and five chips in the one sentence of p21 are heavy). C, an ink mark with a dotted line (the look of a glossary word, and hard to see under an asterisk) | The first two rules of `src/styles/fn.css` |
| A fault in the marker | The section gets no links and the build prints a `WARNING`. The glossary marker fails the build in the same case, but a footnote link must not stop the daily sync | Throw in place of the warning in `footnoteMarker()` |
| The width of the card | As wide as its line, 380 px at most. A footnote of three words in a box of 380 px looked empty | `width` of `#fn-card` in `src/styles/fn.css` |
| A tap outside the card | The card closes on `pointerdown`, not on `click`: Safari on an iPhone sends no click for a tap on plain text (run 19 said so, and it is a known fault of that browser) | The `pointerdown` listener in `src/scripts/fn.js` |
| Text is selected | No card on hover, so that the bar for a highlight stays usable. The glossary card has the same rule | `quiet()` in `src/scripts/fn.js` |
| The order of the merges | Run 19 merges first. This run then merges `main` into its branch and runs both check sets before its own merge | None needed |
| Two marks side by side | The mark whose text is nearer to the finger gets the tap. The touch area of each mark stays 7 px wider than its text at each side | `hit()` in `src/scripts/fn.js` |
| A line that starts with two numbers | `[1], [2]` at the start of a line is the footnote line of `[1]` only. The book has one such line, and a second mark at the start of a line needs a wider rule in the marker and in the check | A follow-up, not built |
| A new window height | The card moves and stays open. A phone changes its height when its address bar hides | The `resize` listener in `src/scripts/fn.js` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| The card closed on an event that was not an action of the reader: a resize of the window (a phone does that when its address bar hides), then the scroll that the browser makes after the Tab key | Rung 1 for both, in code: only a new width closes the card, and a scroll in the first half second after focus moves it. Rung 2 for the Tab case: a step in the Chrome check | `src/scripts/fn.js`, `scripts/checks/fn-page.mjs` |
| A time in this log was a guess, and it was wrong (two times) | No rung in code. The lead now reads the clock before each log line | This file |

## Log
- 23:55Z (27 Dec) The survey of the book (version of 21 Dec): about 40 asterisk footnote lines and 58 numbered ones have a mark that points at them. Lines that start with `*` are often something else: a rule between parts (`*`, `***`), a list written with `(*)`, a correction in a chat.
- 00:10Z The marker gives 98 footnote lines and 112 marks on 38 pages. Two wrong pairs of the first version are gone (see Decisions).
- 00:20Z The first build on the server: 98 footnote lines and 112 marks on 38 pages, no warning. A tap at 390 px with touch shows the card inside the window (12 to 378 px), the address does not change, and `(pointer: coarse)` is true there.
- 00:22Z A picture with a clip made the card close: Chrome changes the window for such a picture, and the card closed on each resize. Now only a new width closes it.
- 00:27Z The worker's checks came back with two points. One was a fault of the card: the Tab key on a mark outside the window showed the card, and the scroll of the browser closed it at once. Now a scroll in the first half second after focus moves the card. The other was a rule of the check that was too strict: two footnote lines start with `(*`.
- 00:33Z Both footnote checks pass on the server at `062daa2`: `PASS footnotes (38 pages, 98 footnote lines, 112 marks)` and 69 steps with `ALL PASS`.
- 00:34Z The fresh reviewer has the rubric, its own folder on the server and the pictures of the looks.
- 00:44Z The full run on GitHub at `062daa2`: `RESULT: success` (run 52195760923). The older checks also passed on the server at `33559f6`.
- 00:46Z The reviewer's first round: lines 1, 2, 3, 4, 6 and 7 pass, line 5 waits for the deploy. It read all 112 pairs and found none wrong. It found two faults in the card: a mouse that went across a second mark for a moment left the first card open, and at 390 px a tap on the last letter of `[1]` in `[1],[2]` opened note 2.
- 00:48Z Both faults corrected in `b3e9677`, each with a step in the Chrome check. The new steps fail on the build of `33559f6` (5 failures) and pass on `b3e9677` (73 steps, `ALL PASS`).
- 00:59Z The full run on GitHub at `b3e9677`: `RESULT: success` (run 52197595333).
- 01:02Z A build on the server that holds this branch and the branch of run 19: both footnote checks pass, and a tap on a footnote mark closes an open glossary card (and the reverse) on two pages.
- 01:06Z The reviewer's second round on `b3e9677`: both faults are gone (seven hover paths, and taps at 390 px and 320 px), its own journey passes, and its pass on the lines of the journey and of Paragraph mode stands.
- 01:07Z Run 19 said "go first". This branch takes `main` (one commit, the record of run 18) and goes to `main`.
- 01:07Z `main` is at `a78ebb6`, and the live site had the links at 01:09Z.
- 01:12Z The reviewer's own journey against the live site: 27 steps, `ALL PASS`. Six more live pages showed a card with no page error and no failed request. At 390 px a tap on the last letter of the first `[1]` of `[1],[2]` opened note 1. Chrome on a server did this with a made-up touch screen, not Safari on a real iPhone.
- 01:12Z A build that holds this run and the branch of run 19: `check:pages` and `check:para` pass. Run 19 merges after this run.

## What stays open
- Safari on a real iPhone did not test the card. The owner's tap on one mark is the proof.
- A mark in the title of a section has no link, and a line that starts with two numbers is the footnote line of its first number only (section "Footnotes" of `AGENTS.md`, known limits).
- The PDFs and the EPUBs have no footnote links.
- The About page has no line about footnotes: a new line there needs the owner's read.
- The card is apart from the preview card of `app.js`. After run 19 is on `main`, one card for both is possible.
