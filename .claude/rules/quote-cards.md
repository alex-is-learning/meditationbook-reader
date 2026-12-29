---
paths:
  - "lib/quote*.js"
  - "api/quote*.js"
  - "src/scripts/qc.js"
  - "src/styles/qc.css"
  - "src/pages/quote/**"
  - "scripts/make-quote-data.mjs"
  - "scripts/quote-samples.mjs"
  - "scripts/checks/quote*.mjs"
  - "src/scripts/hl-page.js"
  - "src/scripts/hl-list.js"
  - "src/scripts/hl-share.js"
  - "src/scripts/hl-text.js"
  - "vercel.json"
---

# Quote cards

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

A reader can make a picture of a passage of the book, to post on X or to send to a friend. The purpose is that more people find the book. Alex asked for this on 28 Dec 2026 and picked the looks on 29 Dec 2026.

- Three places open the maker, each with the button “Quote card”: the bar on a selection (`#hl-bar [data-quote]`), the box of a highlight (`#hl-pop [data-quote]`) and each row of `/highlights/` (`[data-act=quote]`). A row with the tag "Text changed" shows no button, because a card holds words of the book. The maker makes no highlight.
- The maker is `<dialog id="qc">` in `src/scripts/qc.js` with `src/styles/qc.css`. A page loads it at the first click (`import('./qc.js')`), so a page view without a card pays nothing. `openMaker({ id, article, start, end, c, focus })` gets places in `textOf(article).text`, never words.
- Four looks, in this order: `map` (the nine volumes as bars, with a black mark at the section), `pen` (highlighter lines), `ink` (light words on dark), `page` (the words in their page, the words around them pale). `map` is the first one because Alex likes it most. The wireframes had a fifth look, a tint, and Alex took it out: do not add it again.
- Three shapes for the reader: `wide` (1200 by 675), `square` (1080 by 1080), `tall` (1080 by 1350). A fourth, `link` (1200 by 630), is only for the picture of a link: X puts the name of the site on its lower left corner, so its foot is taller.
- The colour of a card is one of the three highlight colours (see "Highlights and notes"). The bars of the map have the pale state colours of `src/styles/site.css` (see "Colours"): if a value changes there, change `STATE` in `lib/quote-draw.js`.
- One file draws each card: `lib/quote-draw.js`, with the 2D canvas API only. The browser and the server use it, so the picture of a link and the picture in the maker agree. It reads no page and loads no font. Change a look there, and nowhere else.
- The words of a card are the characters of the book and no other: `drawCard` returns the text that it drew, and the checks compare it with the passage. The credit is the same on each card: `@meditationstuff` first and large, then the title of the book, the section, the volume and the address of the site. Alex chose this order.
- A card never starts or ends inside a word, because half a word can say the opposite of the whole one. A word with a hyphen, a slash, a full stop or a comma inside it is one word ("non-effort", "good/bad", "10,000"). The maker makes a selection wider to whole words (`wholeWords` in `lib/quote-code.js`), and the server gives no card to a link that cuts a word (`insideWord`). A reader can still pick words that leave out a "not": no rule can stop that.
- A passage that does not fit at the smallest size (26 to 30 px) gets no card: `drawCard` returns `ok: false` and draws nothing. The maker then shows one line in place of the card and turns each action off. Never cut a passage and never make the words smaller than that. A card holds about 650 to 1,650 characters, by look and shape.
- The picture of a link holds less than a tall card: about 650 characters in the look `map`. A reader can make a longer card, and its link then shows the general picture of the site. The maker does not say so, and the `alt` text of the small page still holds the passage: a known limit. A post with the picture in it shows the picture and not the link, so few readers meet this.
- If `/quote/map.json` or `qc.js` does not load, the button does nothing, and the next click tries again. No sentence for this case exists yet.
- A card has a link: `/q/<look>/<section id>/<passage>/`, and its picture is at the same address with `card.png` at the end (`quotePath` and `readQuote` in `lib/quote-code.js`). The passage is the same code as in a share link (`shareHash`). A `#hlq` part never reaches a server, so the link of a card needs this form.
- The server side is `api/quote.js` (the small page that X reads, which sends a person on to the section page with the `#hlq` part), `api/quote-card.js` (the picture) and `lib/quote.js`. The one rule: the text of a link finds a passage in the book, and it is never written into a page or a picture. The picture, the title and the `alt` text hold only characters of the built book. A link whose words are not in the book gets the general picture of the site (`/card.png`). A passage of 80 to 160 characters is found by its two ends when its middle is not in the book, as with a share link, so such a link still shows the words of the book. A longer passage goes as its two ends and its length, and it gets a card only when the stretch between the ends has that length: in a section that says one thing many times, the ends can find another stretch. A link with a wrong look, a wrong id or a section that is not in the book gets a redirect to the home page.
- The server reads the book from files of its own build: `dist/quote/s/<section id>.json` (the text of the section and its italic parts) and `/quote/map.json` (each volume with the id, the length, the state and the title of each section). `scripts/make-quote-data.mjs` writes the first after `astro build`, with the same rule as `textOf` in the browser. `quote-text.mjs` proves on each section page that the two texts are the same. Both addresses have `noindex`, as each page with Mark's text has.
- Fonts on the server: the host has no system fonts, and `@napi-rs/canvas` has two traps. Under one family name it draws one file for roman and for italic. A file that is registered twice changes what its first name draws. So `lib/quote-fonts.js` lists each file once with a name of its own, and `vercel.json` puts the files beside the function (`includeFiles`). ET Book has about 230 characters. The fonts of the PDF step fill in the others that the book has: arrows, accented letters, Japanese, music, emoji. `drawCard` never draws or measures a character with no width (U+200B and its kind): the host draws each as an empty box.
- “Post on X” is a real link to `https://x.com/intent/post`, not `window.open`, so no browser stops it. The text of the post is the link, a space, then `@meditationstuff`. Never put the name first: X shows a post that starts with a name to few people. The same click copies the picture, and one line tells the reader to paste it. The PNG is made before the click, because a browser lets a page copy or share only at once after a click.
- On a phone the first button is “Share” (`navigator.share` with the picture as a file), when the browser can share a file.
- The last look and shape stay on the device in `localStorage` `mfcstcm_qc_v1` = `{ look, shape }`. They are not part of a sync code.
- A link of a card holds the passage and the colour, never the note. A person who opens the link sends that passage to the site, as each address does, and X reads it when a reader posts it. The site stores nothing about a card. The small page has `referrer` set to `no-referrer`, so the visitor counter of the section page does not get the address with the passage.
- The Vercel Firewall has two more rules. "Quote card request limit": 120 requests a minute from one address to `/q/` and to `/api/quote`. "Quote card picture limit": 30 requests a minute from one address to a `card.png` address, because each new picture is a run of the function. As the other two, they are project settings and are not in the repo. A reader's own cards are drawn in the browser and send no request. A query at the end of an address makes a second address for the same picture, and the cache of the host does not know it: accepted, because the limit holds the cost.
- Checks: `npm run check:quote`, four scripts. `quote-draw.mjs` (Node): each look and shape holds its words inside the canvas, and a measured width is the width of the pixels. `quote.mjs` (Node): the page and the picture of a link, with links that the page never makes. `quote-text.mjs` (Chrome): the text files against each section page. `quote-page.mjs` (Chrome): the three starts, each look, shape and colour, each action, the keys, 390 px and 320 px. `QC_SHOTS=<folder>` saves pictures of the maker. `node scripts/quote-samples.mjs <folder>` draws 64 sample cards to look at, with only the fonts of the server. A check picks each passage by its place in a section, so no words of the book are in the repo.
- Not proved by a check: a real post on X (the paste of the picture, and the picture of the link in a post), the clipboard when X opens in a new tab, and Safari on an iPhone.
- Words: each label and sentence of the maker is in `WORDS` at the top of `src/scripts/qc.js`. “Quote card” is also in `WORDS` of `hl-page.js` and `hl-list.js`.
